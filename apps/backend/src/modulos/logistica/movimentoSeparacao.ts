import sql from 'mssql';
import {createHash} from 'node:crypto';
import {consultarSeparacaoNoDecis,type PedidoSeparacao} from './consultaSeparacao.js';
import {validarUsuarioDecis} from './usuarioDecis.js';

export function assinaturaSeparacao(pedidos:PedidoSeparacao[]){
  const linhas=pedidos.flatMap(p=>p.itens.map(i=>[
    Number(p.pedido_sequencial),Number(i.Lote),Number(i.Sequencia),Number(i.SequenciaItem),Number(i.Item),
    Number(i.quantidade_lote),Number(i.quantidade),Number(i.estagio),i.estagio_item??null,i.alterado_em??null
  ])).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));
  return createHash('sha256').update(JSON.stringify(linhas)).digest('hex');
}

export type MudancaSeparacao={id:string;tipo:'INICIAR'|'RETIRAR';pedidos:PedidoSeparacao[];observacao:string};
export class ConflitoSeparacao extends Error{}

// O chamador controla a transação SERIALIZABLE. Esta rotina nunca altera saldo ou quantidade.
export async function aplicarMudancaSeparacao(tx:sql.Transaction,empresa:number,usuario:number,op:MudancaSeparacao,notasXml:string){
  if(!/^[0-9a-f-]{36}$/i.test(op.id))throw new Error('Identificador da operação inválido.');
  if(!op.pedidos.length||op.pedidos.length>100)throw new Error('Selecione de 1 a 100 pedidos.');
  const itens:(Record<string,any>&{pid:number})[]=op.pedidos.flatMap(p=>p.itens.map(i=>({...i,pid:p.pedido_sequencial})));
  if(!itens.length)throw new Error('A separação não possui itens.');
  const chaves=new Set(itens.map(i=>`${i.Lote}:${i.Sequencia}`));
  if(chaves.size!==itens.length)throw new Error('Há itens de lote duplicados na impressão.');
  if(itens.some(i=>![i.pid,i.Lote,i.Sequencia,i.SequenciaItem,i.Item].every(n=>Number.isSafeInteger(n)&&n>0)
    ||!Number.isFinite(Number(i.quantidade_lote))||Number(i.quantidade_lote)<=0))throw new Error('Os itens da impressão são inválidos.');
  if(op.tipo==='RETIRAR'&&itens.some(i=>![301,351,352,401,501].includes(Number(i.estagio_origem))))
    throw new Error('Não foi possível identificar a etapa anterior de todos os itens. Confira o histórico do pedido antes de retirar a separação.');
  const alvo=(i:Record<string,any>)=>op.tipo==='INICIAR'?451:Number(i.estagio_origem);
  const xml='<itens>'+itens.map(i=>`<i pid="${i.pid}" lote="${i.Lote}" seq="${i.Sequencia}" item="${i.Item}" seqitem="${i.SequenciaItem}" quantidade="${Number(i.quantidade_lote).toFixed(6)}" anterior="${i.estagio}" destino="${alvo(i)}" origemitem="${Number(i.estagio_item_origem??i.estagio_item??i.estagio_origem??301)}"/>`).join('')+'</itens>';
  const marcador='[CSH-SEP:'+op.id+']';
  await validarUsuarioDecis(tx,usuario);
  // Locks por pedido e lote, sempre na mesma ordem. O marcador permite retomar uma confirmação sem duplicá-la.
  for(const pid of [...new Set(itens.map(i=>i.pid))].sort((a,b)=>a-b)){
    const lock=await new sql.Request(tx).input('recurso',sql.NVarChar(255),`CSH:Separacao:${empresa}:${pid}`)
      .query("DECLARE @r INT; EXEC @r=sys.sp_getapplock @Resource=@recurso,@LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=10000; SELECT @r AS resultado;");
    if(Number(lock.recordset[0]?.resultado)<0)throw new Error('Outro usuário está operando este pedido. Atualize a tela e tente novamente.');
  }
  const conferir=await new sql.Request(tx).input('marcador',sql.VarChar(100),marcador)
    .input('xml',sql.NVarChar(sql.MAX),xml).query(`
    DECLARE @x XML=CAST(@xml AS XML);
    SELECT COUNT(*) AS quantidade FROM @x.nodes('/itens/i') X(N)
    WHERE EXISTS(SELECT 1 FROM dbo.VDPVendaLoteHistorico H
      WHERE H.Lote=N.value('@lote','INT') AND H.SequenciaLoteItem=N.value('@seq','INT')
        AND H.FlagEstagioAtual=N.value('@destino','INT') AND LEFT(H.Observacao,LEN(@marcador))=@marcador);`);
  const jaAplicados=Number(conferir.recordset[0]?.quantidade??0);
  if(jaAplicados===itens.length)return {reconciliada:true,itens:itens.length};
  if(jaAplicados>0)throw new Error('O histórico desta operação está inconsistente. Nenhum novo item foi alterado.');
  const atual=await consultarSeparacaoNoDecis(tx,empresa,{aba:op.tipo==='INICIAR'?'AGUARDANDO':'EM_SEPARACAO'},op.pedidos.map(p=>p.pedido_sequencial),notasXml);
  if(atual.pedidos.length!==op.pedidos.length||assinaturaSeparacao(atual.pedidos)!==assinaturaSeparacao(op.pedidos))
    throw new ConflitoSeparacao('Os pedidos ou seus lotes mudaram depois da impressão. Atualize e gere uma nova separação. Nenhum pedido foi alterado.');

  const r=await new sql.Request(tx).input('empresa',sql.Int,empresa).input('usuario',sql.Int,usuario)
    .input('tipo',sql.VarChar(12),op.tipo).input('xml',sql.NVarChar(sql.MAX),xml)
    .input('observacao',sql.NVarChar(2000),(marcador+' '+op.observacao).slice(0,2000)).query(`
    SET XACT_ABORT ON;
    DECLARE @x XML=CAST(@xml AS XML),@agora DATETIME=GETDATE();
    SELECT N.value('@pid','INT') AS pid,N.value('@lote','INT') AS lote,N.value('@seq','INT') AS seq,
      N.value('@item','INT') AS item,N.value('@seqitem','INT') AS seqitem,
      N.value('@quantidade','DECIMAL(28,6)') AS quantidade,N.value('@anterior','INT') AS anterior,
      N.value('@destino','INT') AS destino,N.value('@origemitem','INT') AS origemitem
    INTO #SEP_MUDANCA FROM @x.nodes('/itens/i') X(N);
    IF EXISTS(SELECT 1 FROM #SEP_MUDANCA S
      LEFT JOIN dbo.VDPVendaLoteItem A WITH(UPDLOCK,HOLDLOCK) ON A.Lote=S.lote AND A.Sequencia=S.seq AND A.PedidoSequencial=S.pid AND A.Item=S.item AND A.SequenciaItem=S.seqitem
      LEFT JOIN dbo.VDPVENDAC P WITH(UPDLOCK,HOLDLOCK) ON P.PEDIDOSEQUENCIAL=S.pid AND P.EMPRESA=@empresa
      WHERE A.Lote IS NULL OR P.PEDIDOSEQUENCIAL IS NULL OR P.STATUS LIKE 'C%' OR A.FlagSituacao<>S.anterior OR A.Quantidade<>S.quantidade)
      THROW 51001,'O pedido mudou durante a operação. Atualize a tela.',1;
    SELECT L.lote,ISNULL(MAX(H.Sequencia),0) AS base INTO #SEP_SEQUENCIAS
    FROM (SELECT DISTINCT lote FROM #SEP_MUDANCA) L
    LEFT JOIN dbo.VDPVendaLoteHistorico H WITH(UPDLOCK,HOLDLOCK) ON H.Lote=L.lote GROUP BY L.lote;
    UPDATE A SET FlagSituacao=S.destino,UsuarioAlteracao=@usuario,DataHoraAlteracao=@agora
    FROM dbo.VDPVendaLoteItem A JOIN #SEP_MUDANCA S ON S.lote=A.Lote AND S.seq=A.Sequencia;
    UPDATE I SET FlagEstagio=CASE WHEN EXISTS(
        SELECT 1 FROM dbo.VDPVendaLoteItem A JOIN dbo.VDPVENDALOTE L ON L.Lote=A.Lote AND L.Situacao=1 AND L.Empresa=@empresa
        WHERE A.PedidoSequencial=P.PEDIDOSEQUENCIAL AND A.Item=I.ITEM AND A.SequenciaItem=I.SEQUENCIA AND A.FlagSituacao=451
      ) THEN 451 ELSE COALESCE(S.origemitem,S.destino) END,USUARIO_ALTERACAO=@usuario,DATA_ALTERACAO=@agora
    FROM dbo.VDPVENDAI I JOIN dbo.VDPVENDAC P ON P.EMPRESA=I.EMPRESA AND P.FILIAL=I.FILIAL AND P.COLECAO=I.COLECAO AND P.PESSOA=I.PESSOA AND P.PEDIDO=I.PEDIDO
    JOIN (SELECT pid,item,seqitem,MIN(NULLIF(origemitem,451)) AS origemitem,MIN(destino) AS destino FROM #SEP_MUDANCA GROUP BY pid,item,seqitem) S
      ON S.pid=P.PEDIDOSEQUENCIAL AND S.item=I.ITEM AND S.seqitem=I.SEQUENCIA WHERE P.EMPRESA=@empresa;
    UPDATE L SET UsuarioAlteracao=@usuario,DataHoraAlteracao=@agora,
      DataHoraEntradaEtapaAtual=CASE WHEN (SELECT MIN(A.FlagSituacao) FROM dbo.VDPVendaLoteItem A WHERE A.Lote=L.Lote)=(SELECT MAX(A.FlagSituacao) FROM dbo.VDPVendaLoteItem A WHERE A.Lote=L.Lote) THEN @agora ELSE L.DataHoraEntradaEtapaAtual END
    FROM dbo.VDPVENDALOTE L WHERE L.Empresa=@empresa AND EXISTS(SELECT 1 FROM #SEP_MUDANCA S WHERE S.lote=L.Lote);
    INSERT INTO dbo.VDPVendaLoteHistorico(Lote,Sequencia,SequenciaLoteItem,FlagEvento,FlagEstagioAnterior,FlagEstagioAtual,
      InstrucaoAnterior,InstrucaoAtual,ResponsavelAnterior,ResponsavelAtual,DepartamentoAnterior,DepartamentoAtual,
      QuantidadeAnterior,QuantidadeAtual,Observacao,UsuarioInclusao,DataHoraInclusao)
    SELECT S.lote,B.base+ROW_NUMBER() OVER(PARTITION BY S.lote ORDER BY S.seq),S.seq,200,S.anterior,S.destino,
      L.Instrucao,L.Instrucao,L.ResponsavelAtual,L.ResponsavelAtual,L.DepartamentoAtual,L.DepartamentoAtual,
      S.quantidade,S.quantidade,@observacao,@usuario,@agora
    FROM #SEP_MUDANCA S JOIN #SEP_SEQUENCIAS B ON B.lote=S.lote JOIN dbo.VDPVENDALOTE L ON L.Lote=S.lote;
    SELECT COUNT(*) AS itens FROM #SEP_MUDANCA;`);
  if(Number(r.recordset[0]?.itens)!==itens.length)throw new Error('Não foi possível confirmar todos os itens.');
  return {reconciliada:false,itens:itens.length};
}
