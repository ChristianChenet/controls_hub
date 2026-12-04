import {chaveIdentidadeSaida,identidadeSaida,registrarSerieSaida} from './identificacaoSaida.js';
import {consultarSaldosSerieSaidaLote,type CacheSaldoSaida} from './saldoSaidaEquipamentos.js';
import {prepararEstoqueLeituraSaida} from './regularizarEstoqueSaida.js';
import sql from 'mssql';
import {randomUUID} from 'node:crypto';
import {abrirDecisIdentificacao,gravarCodigosDecisNaTransacao} from './identificacaoDecis.js';
import {validarUsuarioDecis} from './usuarioDecis.js';
export type LeituraSaida={pedido_sequencial:number;lote:number;sequencia:number;produto:number;epc:string|null;numero_serie:string|null;ean:string;quantidade:number};
const esc=(s:unknown)=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');
export async function integrarSaidaDecis(empresa:number,operador:number,sessao:Record<string,any>,leituras:LeituraSaida[],destinos:Record<string,any>[],simular=false,progresso?:(concluidos:number,total:number,pedido:number)=>Promise<void>){
 // Normaliza também leituras que já estavam aguardando integração.
 leituras=leituras.map(l=>({...l,numero_serie:l.numero_serie?l.numero_serie.trim().toUpperCase():null}));
 if(leituras.some(l=>!chaveIdentidadeSaida(l)))throw new Error('Equipamento sem série e sem EPC. Nenhuma saída foi realizada.');
 if(leituras.some(l=>String(l.numero_serie??l.epc).length>50))throw new Error('A série ou identificação do equipamento excede os 50 caracteres aceitos pelo romaneio do Decis. Nenhuma saída foi realizada.');
 const identidades=leituras.map(l=>String(l.numero_serie??l.epc).trim().toUpperCase());if(new Set(identidades).size!==identidades.length)throw new Error('Uma mesma série foi informada mais de uma vez na conferência. Confira os equipamentos antes de finalizar.');
 const pedidos=[...new Set([...leituras,...destinos].map(l=>Number(l.pedido_sequencial)))].sort((a,b)=>a-b);
 if(!pedidos.length||pedidos.some(i=>!Number.isSafeInteger(i)||i<=0))throw new Error('Pedidos inválidos para integração.');
 const a=await abrirDecisIdentificacao(empresa,{conexao_id:Number(sessao.conexao_id),empresa_decis:Number(sessao.empresa_decis)});
 const romaneios:Record<string,any>[]=[],regularizacoes:Record<string,any>[]=[];let reconciliada=true,concluidos=0;
 try{
  for(const pedido of pedidos){
   const r=await integrarPedidoSaidaDecis(empresa,a,operador,sessao,leituras.filter(l=>l.pedido_sequencial===pedido),destinos.filter(d=>Number(d.pedido_sequencial)===pedido),simular,pedido);
   romaneios.push(...r.romaneios);regularizacoes.push(...(r.regularizacoes??[]));reconciliada=reconciliada&&r.reconciliada;
   await progresso?.(++concluidos,pedidos.length,pedido);
  }
  return {romaneios,reconciliada,regularizacoes};
 }finally{await a.pool.close();}
}
// Cada pedido confirma numa transação curta e independente. Uma retomada reconhece
// os pedidos já confirmados e continua nos demais, sem reter locks do lote inteiro.
async function integrarPedidoSaidaDecis(empresaHub:number,a:Awaited<ReturnType<typeof abrirDecisIdentificacao>>,operador:number,sessao:Record<string,any>,leituras:LeituraSaida[],destinos:Record<string,any>[],simular:boolean,pedidoAtual:number){
 const t=new sql.Transaction(a.pool);let aberta=false;
 try{
  await t.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);aberta=true;
  const lock=await new sql.Request(t).input('recurso',sql.NVarChar(255),'CSH:Saida:'+a.empresa).query("DECLARE @r INT;EXEC @r=sys.sp_getapplock @Resource=@recurso,@LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=10000;SELECT @r resultado;");
  if(lock.recordset[0]?.resultado<0)throw new Error('Outra conferência está sendo finalizada. Aguarde e tente novamente.');
  const marcador='[CSH-SAIDA:'+sessao.id+':'+pedidoAtual+']',legado='[CSH-SAIDA:'+sessao.id+']';
  const ids=[...new Set([...leituras,...destinos].map(l=>Number(l.pedido_sequencial)))];
  if(!ids.length||ids.some(i=>!Number.isSafeInteger(i)||i<=0))throw new Error('Pedidos inválidos para integração.');
  const filtro=ids.join(','); // Apenas inteiros validados; nunca conteúdo livre da requisição.
  const anteriores=(await new sql.Request(t).input('empresa',sql.Int,a.empresa).input('marcador',sql.VarChar(100),marcador).input('legado',sql.VarChar(100),legado).query(`SELECT C.PEDIDO AS pedido_sequencial,C.FILIAL AS filial,C.ORCAMENTO AS romaneio,CONVERT(NVARCHAR(MAX),O.Comentario) AS comentario FROM dbo.VDORCAMENTOC C JOIN dbo.VDORCAMENTOOBS O ON C.EMPRESA=O.EMPRESA AND C.FILIAL=O.FILIAL AND C.ORCAMENTO=O.ORCAMENTO WHERE C.EMPRESA=@empresa AND C.PEDIDO IN(${filtro}) AND (LEFT(CONVERT(VARCHAR(MAX),O.Comentario),LEN(@marcador))=@marcador OR LEFT(CONVERT(VARCHAR(MAX),O.Comentario),LEN(@legado))=@legado);`)).recordset;
  const historia=(await new sql.Request(t).input('empresa',sql.Int,a.empresa).input('marcador',sql.VarChar(100),marcador).input('legado',sql.VarChar(100),legado).query(`SELECT TOP 1 H.Lote FROM dbo.VDPVendaLoteItem I JOIN dbo.VDPVENDALOTE L ON L.Lote=I.Lote AND L.Empresa=@empresa JOIN dbo.VDPVendaLoteHistorico H ON H.Lote=I.Lote AND H.SequenciaLoteItem=I.Sequencia WHERE I.PedidoSequencial IN(${filtro}) AND (LEFT(H.Observacao,LEN(@marcador))=@marcador OR LEFT(H.Observacao,LEN(@legado))=@legado);`)).recordset;
  if(anteriores.length||historia.length){await t.rollback();aberta=false;const recuperadas=anteriores.flatMap(r=>{const texto=String(r.comentario??''),pos=texto.indexOf('CSH-REGULARIZACOES:');if(pos<0)return [];try{return JSON.parse(texto.slice(pos+'CSH-REGULARIZACOES:'.length));}catch{throw new Error('Histórico de regularizações inválido no romaneio. Confira antes de retomar.');}});return {romaneios:anteriores.map(({comentario,...r})=>r),reconciliada:true,regularizacoes:[...new Map(recuperadas.map(r=>[[r.filial,r.numero??r.romaneio,r.tipo].join(':'),r])).values()] as Record<string,any>[]};}
  await validarUsuarioDecis(t,operador);
  const origens=new Map<string,number>(),regularizacoes:Record<string,any>[]=[],cacheSaldo:CacheSaldoSaida=new Map();
  for(const produto of [...new Set(leituras.map(l=>Number(l.produto)))])cacheSaldo.set(produto,{diretas:await consultarSaldosSerieSaidaLote(t,a.empresa,produto,leituras.filter(l=>Number(l.produto)===produto).map(chaveIdentidadeSaida))});
  for(const l of [...leituras].sort((x,y)=>chaveIdentidadeSaida(x).localeCompare(chaveIdentidadeSaida(y)))){
   const estoque=await prepararEstoqueLeituraSaida(t,empresaHub,a.empresa,operador,Number(sessao.filial),sessao.filiais_permitidas??[Number(sessao.filial)],{...l,ean:l.ean||String(sessao.produtos?.find((i:Record<string,any>)=>Number(i.codigo)===Number(l.produto))?.ean??'').split(',')[0].trim()},marcador,cacheSaldo,Number(sessao.produtos?.find((i:Record<string,any>)=>Number(i.pedido_sequencial)===l.pedido_sequencial)?.pedido)||undefined);
   origens.set(chaveIdentidadeSaida(l),estoque.plano.filial);regularizacoes.push(...estoque.movimentos);
   await registrarSerieSaida(t,a.empresa,identidadeSaida.parse({...l,codigo_produto:String(l.produto)}),operador);
  }
  const romaneios:Record<string,any>[]=[];
  const pedidos=[...new Set([...leituras.map(l=>l.pedido_sequencial),...destinos.map(d=>Number(d.pedido_sequencial))])].sort((x,y)=>x-y);
  for(const pedido of pedidos){
   const filiais=[...new Set([...leituras.filter(l=>l.pedido_sequencial===pedido).map(l=>origens.get(chaveIdentidadeSaida(l))!),...(destinos.some(d=>Number(d.pedido_sequencial)===pedido)?[Number(sessao.filial)]:[])])].sort((a,b)=>a-b);
   for(const filial of filiais){
   const ls=leituras.filter(l=>l.pedido_sequencial===pedido&&origens.get(chaveIdentidadeSaida(l))===filial),ds=filial===Number(sessao.filial)?destinos.filter(d=>Number(d.pedido_sequencial)===pedido):[];
   const xml='<v>'+ls.map((l,i)=>`<i n="${i+1}" lote="${l.lote}" seq="${l.sequencia}" item="${l.produto}" q="${l.quantidade}" serie="${esc(l.numero_serie??l.epc)}"/>`).join('')+'</v>';
   const alvos=[...new Map([...ls,...ds].map(l=>[[l.lote,l.sequencia,l.produto].join(':'),l])).values()];
   const xmlAlvos='<v>'+alvos.map(l=>`<i lote="${l.lote}" seq="${l.sequencia}" item="${l.produto}"/>`).join('')+'</v>';
   const observacao=(marcador+' Conferência pelo Control S Hub. '+ds.map(d=>`Produto ${d.produto}: ${d.quantidade} un. aguardando conferência/entrega pela filial ${d.filial_destino}. ${d.observacao??''}`).join(' ')).slice(0,1900);
   const r=await Object.assign(new sql.Request(t),{overrides:{requestTimeout:120000}}).input('empresa',sql.Int,a.empresa).input('usuario',sql.Int,operador).input('pedido',sql.Int,pedido).input('filial',sql.Int,filial)
    .input('volumes',sql.NVarChar(sql.MAX),xml).input('alvos',sql.NVarChar(sql.MAX),xmlAlvos).input('obs',sql.VarChar(2000),observacao).input('marcador',sql.VarChar(100),marcador).input('rastreio',sql.NVarChar(sql.MAX),JSON.stringify(regularizacoes))
    .query(sqlIntegrarSaida);
   romaneios.push(...r.recordset);
   }
  }
  if(simular)await t.rollback();else await t.commit();aberta=false;
  return {romaneios,reconciliada:false,regularizacoes};
 }catch(e){if(aberta)await t.rollback().catch(()=>{});throw e;}
}

export const sqlIntegrarSaida=`SET NOCOUNT ON;SET XACT_ABORT ON;
 DECLARE @agora DATETIME=GETDATE(),@dia DATETIME=CONVERT(DATE,GETDATE()),@numero INT,@numeracao INT,@pessoa INT,@vendedor INT,@forma INT,@transp INT,@frete INT,@sequencial INT;
 SELECT @pessoa=PESSOA,@vendedor=VENDEDOR,@forma=FORMA_PGTO,@transp=TRANSPORTADORA,@frete=TIPO_FRETE FROM dbo.VDPVENDAC WITH(UPDLOCK,HOLDLOCK) WHERE EMPRESA=@empresa AND PEDIDOSEQUENCIAL=@pedido AND STATUS NOT LIKE 'C%';
 IF @pessoa IS NULL THROW 51001,'Pedido não encontrado na empresa do Decis.',1;
 IF NOT EXISTS(SELECT 1 FROM dbo.CGFILIAL WHERE EMPRESA=@empresa AND FILIAL=@filial AND FlagSituacao=1) THROW 51001,'Filial de saída inválida ou inativa.',1;
 IF NOT EXISTS(SELECT 1 FROM dbo.VDINSTRUCAO WHERE EMPRESA=@empresa AND INSTRUCAO=2902 AND ENTRADA_SAIDA='S' AND FLAG_ESTOQUE=1 AND ISNULL(FLAG_FISCAL,0)=0 AND ISNULL(FLAG_FINANCEIRO,0)=0)
 OR (SELECT COUNT(*) FROM dbo.VDINSTRUCAO_MOVIMENTACAO WHERE EMPRESA=@empresa AND INSTRUCAO=2902)<>2
 OR (SELECT COUNT(*) FROM dbo.VDINSTRUCAO_MOVIMENTACAO M JOIN dbo.CEHISTQTDE H ON H.EMPRESA=M.EMPRESA AND H.HIST_QTDE=M.HISTORICO WHERE M.EMPRESA=@empresa AND M.INSTRUCAO=2902 AND ((M.TIPOQUANTIDADE=1 AND M.HISTORICO=400) OR(M.TIPOQUANTIDADE=9 AND M.HISTORICO=403)) AND H.ENTRADA_SAIDA='S')<>2
 THROW 51001,'A instrução 2902 diverge da configuração validada. Nenhuma saída foi realizada.',1;
 DECLARE @x XML=CAST(@volumes AS XML);
 DECLARE @lidos TABLE(n INT PRIMARY KEY,lote INT,seq INT,item INT,q DECIMAL(28,6),serie VARCHAR(50));
 INSERT INTO @lidos SELECT I.N.value('@n','INT'),I.N.value('@lote','INT'),I.N.value('@seq','INT'),I.N.value('@item','INT'),I.N.value('@q','DECIMAL(28,6)'),I.N.value('@serie','VARCHAR(50)') FROM @x.nodes('/v/i') I(N);
 IF EXISTS(SELECT 1 FROM @lidos X LEFT JOIN dbo.VDPVendaLoteItem LI WITH(UPDLOCK,HOLDLOCK) ON LI.Lote=X.lote AND LI.Sequencia=X.seq AND LI.PedidoSequencial=@pedido AND LI.Item=X.item WHERE LI.Lote IS NULL OR LI.FlagSituacao<>451 OR X.q<=0)
 THROW 51001,'O lote não está em separação ou seus produtos mudaram. Atualize a conferência.',1;
 IF EXISTS(SELECT 1 FROM(SELECT lote,seq,item,SUM(q) q FROM @lidos GROUP BY lote,seq,item) X JOIN dbo.VDPVendaLoteItem LI ON LI.Lote=X.lote AND LI.Sequencia=X.seq OUTER APPLY(
 SELECT SUM(CASE WHEN C.INSTRUCAO=2902 THEN 1 ELSE -1 END*O.Quantidade) q FROM dbo.VDORCAMENTOIORIGEM O JOIN dbo.VDORCAMENTOC C ON C.EMPRESA=O.Empresa AND C.FILIAL=O.Filial AND C.ORCAMENTO=O.Orcamento AND C.INSTRUCAO IN(2902,2908) AND C.SITUACAO='E' AND C.STATUS_ESTOQUE='E' WHERE O.Empresa=@empresa AND O.TipoDocumentoOrigem='L' AND O.Documento=X.lote AND O.SequenciaOrigem=X.seq AND O.Item=X.item) A WHERE X.q+ISNULL(A.q,0)>LI.Quantidade+0.000001)
 THROW 51001,'Outro operador já conferiu parte destes produtos. Atualize antes de finalizar.',1;
 SELECT LI.SequenciaItem AS seqitem,X.item,SUM(X.q) AS q INTO #SAIDA_QUANTIDADES FROM @lidos X JOIN dbo.VDPVendaLoteItem LI ON LI.Lote=X.lote AND LI.Sequencia=X.seq GROUP BY LI.SequenciaItem,X.item;
 IF EXISTS(SELECT 1 FROM #SAIDA_QUANTIDADES Q LEFT JOIN dbo.VDPVENDAC P ON P.EMPRESA=@empresa AND P.PEDIDOSEQUENCIAL=@pedido
  LEFT JOIN dbo.VDPVENDAI I WITH(UPDLOCK,HOLDLOCK) ON I.EMPRESA=P.EMPRESA AND I.FILIAL=P.FILIAL AND I.COLECAO=P.COLECAO AND I.PESSOA=P.PESSOA AND I.PEDIDO=P.PEDIDO AND I.ITEM=Q.item AND I.SEQUENCIA=Q.seqitem
  WHERE I.ITEM IS NULL OR ISNULL(I.QTDE_ENTREGUE,0)+Q.q>I.QTDE_PEDIDA+0.000001 OR ISNULL(I.QuantidadeAutorizacaoEntrega,0)+0.000001<Q.q)
 THROW 51001,'O produto ou saldo autorizado para entrega mudou no pedido. Regularize a liberação no Decis antes de conferir.',1;
 IF EXISTS(SELECT 1 FROM(SELECT item,SUM(q) q FROM @lidos GROUP BY item) X CROSS JOIN(SELECT 9 tipo) T OUTER APPLY(SELECT TOP(1) M.QTDE_SALDO FROM dbo.CEMOVQTDE M WITH(UPDLOCK,HOLDLOCK) WHERE M.EMPRESA=@empresa AND M.FILIAL=@filial AND M.ITEM=X.item AND M.TIPO_QTDE=T.tipo AND M.DATA<=@dia ORDER BY M.DATA DESC,M.SEQUENCIA DESC) S WHERE ISNULL(S.QTDE_SALDO,0)+0.000001<X.q)
 THROW 51001,'Estoque físico insuficiente na filial de saída.',1;
 IF EXISTS(SELECT 1 FROM @lidos)
 BEGIN
 SET @numeracao=CASE WHEN EXISTS(SELECT 1 FROM dbo.SGPARAMETRO WHERE EMPRESA=@empresa AND FILIAL=@filial AND PARAMETRO=3 AND LEN(LTRIM(RTRIM(VALOR))) BETWEEN 1 AND 9 AND LTRIM(RTRIM(VALOR)) NOT LIKE '%[^0-9]%') THEN @filial ELSE 1 END;
 IF EXISTS(SELECT 1 FROM dbo.SGPARAMETRO WHERE EMPRESA=@empresa AND FILIAL=@numeracao AND PARAMETRO=2024 AND VALOR='S') THROW 51001,'Numeração por instrução requer configuração específica no Decis.',1;
 SELECT @numero=CASE WHEN LEN(LTRIM(RTRIM(VALOR))) BETWEEN 1 AND 9 AND LTRIM(RTRIM(VALOR)) NOT LIKE '%[^0-9]%' THEN CONVERT(INT,VALOR) END FROM dbo.SGPARAMETRO WITH(UPDLOCK,HOLDLOCK) WHERE EMPRESA=@empresa AND FILIAL=@numeracao AND PARAMETRO=3;
 IF @numero IS NULL OR @numero<1 THROW 51001,'Numeração de romaneio indisponível.',1;
 WHILE EXISTS(SELECT 1 FROM dbo.VDORCAMENTOC WHERE EMPRESA=@empresa AND FILIAL=@filial AND ORCAMENTO=@numero) SET @numero=@numero+1;
 SELECT @sequencial=ISNULL(MAX(NOSEQUENCIAL),0)+1 FROM dbo.VDORCAMENTOC WITH(UPDLOCK,HOLDLOCK) WHERE EMPRESA=@empresa AND FILIAL=@filial AND INSTRUCAO=2902;
 INSERT INTO dbo.VDORCAMENTOC(EMPRESA,FILIAL,ORCAMENTO,DATA_ORCAMENTO,DATA_ESTOQUE,INSTRUCAO,PESSOA,STATUS_ESTOQUE,SITUACAO,FilialEstoque,TIPO_FRETE,Vendedor,FORMA_PGTO,TRANSPORTADORA,PEDIDO,DataHoraInclusao,UsuarioInclusao,DATA_ALTERACAO,USUARIO_ALTERACAO,FLAG_BLOQUEADO,VALOR_TOTAL,PERC_DESCONTO,VALOR_DESCONTO,VALOR_DESCONTO_ITEM,VALOR_BASE_DESCONTO,VALOR_DESC_TOTAL,VALOR_DESCONTO_SERVICO,NOSEQUENCIAL,Revisao)
 VALUES(@empresa,@filial,@numero,@dia,@dia,2902,@pessoa,'E','E',@filial,@frete,@vendedor,@forma,@transp,@pedido,@agora,@usuario,@agora,@usuario,0,0,0,0,0,0,0,0,@sequencial,1);
 INSERT INTO dbo.VDORCAMENTOI(EMPRESA,FILIAL,ORCAMENTO,ITEM,SEQUENCIA,QUANTIDADE,NO_SERIE,DATA_ALTERACAO,USUARIO_ALTERACAO,PRECO_UNITARIO,VALORCUSTO,PERC_DESCONTO,VALOR_DESCONTO,VALOR_DESC_TOTAL,PERC_DESC_TOTAL,unidade,Descricao)
 SELECT @empresa,@filial,@numero,X.item,X.n,X.q,X.serie,@agora,@usuario,ISNULL(PI.PRECO_UNITARIO,0),ISNULL(PI.VALOR_CUSTO,0),0,0,0,0,I.UNIDADE,LEFT(I.DESCRICAO,250)
 FROM @lidos X JOIN dbo.CEITEM I ON I.EMPRESA=@empresa AND I.ITEM=X.item JOIN dbo.VDPVendaLoteItem LI ON LI.Lote=X.lote AND LI.Sequencia=X.seq JOIN dbo.VDPVENDAC P ON P.EMPRESA=@empresa AND P.PEDIDOSEQUENCIAL=@pedido
 JOIN dbo.VDPVENDAI PI ON PI.EMPRESA=P.EMPRESA AND PI.FILIAL=P.FILIAL AND PI.COLECAO=P.COLECAO AND PI.PESSOA=P.PESSOA AND PI.PEDIDO=P.PEDIDO AND PI.ITEM=X.item AND PI.SEQUENCIA=LI.SequenciaItem;
 INSERT INTO dbo.VDOrcamentoINumeroSerie(Empresa,Filial,Orcamento,Item,Sequencia,SequenciaNumeroSerie,NumeroSerie,Quantidade,QuantidadeMovimentada,UsuarioInclusao,DataHoraInclusao)
 SELECT @empresa,@filial,@numero,X.item,X.n,1,X.serie,X.q,X.q,@usuario,@agora FROM @lidos X;
 INSERT INTO dbo.VDORCAMENTOIORIGEM(Empresa,Filial,Orcamento,Item,Sequencia,SequenciaImportacao,TipoDocumentoOrigem,Documento,Quantidade,UsuarioInclusao,DataHoraInclusao,SequenciaOrigem)
 SELECT @empresa,@filial,@numero,X.item,X.n,1,'P',@pedido,X.q,@usuario,@agora,LI.SequenciaItem FROM @lidos X JOIN dbo.VDPVendaLoteItem LI ON LI.Lote=X.lote AND LI.Sequencia=X.seq
 UNION ALL SELECT @empresa,@filial,@numero,X.item,X.n,2,'L',X.lote,X.q,@usuario,@agora,X.seq FROM @lidos X;
 INSERT INTO dbo.VDORCAMENTOOBS(EMPRESA,FILIAL,ORCAMENTO,DATA_ALTERACAO,USUARIO_ALTERACAO,OBSERVACAO,Comentario) VALUES(@empresa,@filial,@numero,@agora,@usuario,@obs,@marcador+' Conferência pelo Control S Hub'+CHAR(10)+'CSH-REGULARIZACOES:'+@rastreio);
 DECLARE @item INT,@tipo INT,@hist INT,@q DECIMAL(28,6),@seq INT,@saldo FLOAT,@antes FLOAT,@depois FLOAT;
 DECLARE mov CURSOR LOCAL FAST_FORWARD FOR SELECT X.item,M.TIPOQUANTIDADE,M.HISTORICO,X.q FROM @lidos X CROSS JOIN dbo.VDINSTRUCAO_MOVIMENTACAO M WHERE M.EMPRESA=@empresa AND M.INSTRUCAO=2902 ORDER BY X.item,M.TIPOQUANTIDADE,X.n;
 OPEN mov;FETCH NEXT FROM mov INTO @item,@tipo,@hist,@q;
 WHILE @@FETCH_STATUS=0 BEGIN
 SELECT @seq=ISNULL(MAX(SEQUENCIA),0)+1 FROM dbo.CEMOVQTDE WITH(UPDLOCK,HOLDLOCK) WHERE EMPRESA=@empresa AND FILIAL=@filial AND ITEM=@item AND TIPO_QTDE=@tipo AND DATA=@dia;
 SET @saldo=ISNULL((SELECT TOP 1 QTDE_SALDO FROM dbo.CEMOVQTDE WHERE EMPRESA=@empresa AND FILIAL=@filial AND ITEM=@item AND TIPO_QTDE=@tipo AND DATA<=@dia ORDER BY DATA DESC,SEQUENCIA DESC),0);
 SET @antes=ISNULL(dbo.BUSCASALDO(@empresa,@filial,@item,@tipo,@agora),0);
 INSERT INTO dbo.CEMOVQTDE(EMPRESA,FILIAL,ITEM,TIPO_QTDE,DATA,SEQUENCIA,HIST_QTDE,QTDE_MOVIMENTO,QTDE_SALDO,DATA_ALTERACAO,USUARIO_ALTERACAO,DOCUMENTO) VALUES(@empresa,@filial,@item,@tipo,@dia,@seq,@hist,@q,@saldo-@q,@agora,@usuario,CONVERT(VARCHAR(10),@numero));
 SET @depois=ISNULL(dbo.BUSCASALDO(@empresa,@filial,@item,@tipo,@agora),0);
 IF ABS(@depois-@antes+@q)>0.000001 THROW 51001,'Saldo após saída divergente. A operação foi revertida.',1;
 FETCH NEXT FROM mov INTO @item,@tipo,@hist,@q;END;CLOSE mov;DEALLOCATE mov;
 UPDATE dbo.SGPARAMETRO SET VALOR=CONVERT(VARCHAR(20),@numero+1),DATAHORAALTERACAO=@agora,USUARIOALTERACAO=@usuario WHERE EMPRESA=@empresa AND FILIAL=@numeracao AND PARAMETRO=3;
 UPDATE I SET QTDE_ENTREGUE=ISNULL(I.QTDE_ENTREGUE,0)+Q.q,QuantidadeAutorizacaoEntrega=ISNULL(I.QuantidadeAutorizacaoEntrega,0)-Q.q,DATA_ALTERACAO=@agora,USUARIO_ALTERACAO=@usuario
 FROM #SAIDA_QUANTIDADES Q JOIN dbo.VDPVENDAC P ON P.EMPRESA=@empresa AND P.PEDIDOSEQUENCIAL=@pedido JOIN dbo.VDPVENDAI I ON I.EMPRESA=P.EMPRESA AND I.FILIAL=P.FILIAL AND I.COLECAO=P.COLECAO AND I.PESSOA=P.PESSOA AND I.PEDIDO=P.PEDIDO AND I.ITEM=Q.item AND I.SEQUENCIA=Q.seqitem;
 UPDATE P SET STATUS=CASE WHEN EXISTS(SELECT 1 FROM dbo.VDPVENDAI I WHERE I.EMPRESA=P.EMPRESA AND I.FILIAL=P.FILIAL AND I.COLECAO=P.COLECAO AND I.PESSOA=P.PESSOA AND I.PEDIDO=P.PEDIDO AND I.QTDE_PEDIDA>0 AND (ISNULL(I.QTDE_ENTREGUE,0)+0.000001<I.QTDE_PEDIDA OR ISNULL(I.QuantidadeFaturada,0)+0.000001<I.QTDE_PEDIDA)) THEN 'P' ELSE 'E' END,DATA_ALTERACAO=@agora,USUARIO_ALTERACAO=@usuario
 FROM dbo.VDPVENDAC P WHERE P.EMPRESA=@empresa AND P.PEDIDOSEQUENCIAL=@pedido AND P.STATUS NOT LIKE 'C%';
 END;
 DECLARE @xa XML=CAST(@alvos AS XML);
 SELECT LI.Lote,LI.Sequencia,LI.SequenciaItem,LI.Item,LI.Quantidade,LI.FlagSituacao AS anterior,
 CASE WHEN LI.FlagSituacao>=501 THEN LI.FlagSituacao WHEN ISNULL(Q.conferido,0)+0.000001>=LI.Quantidade THEN 501 ELSE 451 END AS destino
 INTO #SAIDA_ALVOS FROM @xa.nodes('/v/i') X(N)
 JOIN dbo.VDPVendaLoteItem LI WITH(UPDLOCK,HOLDLOCK) ON LI.Lote=X.N.value('@lote','INT') AND LI.Sequencia=X.N.value('@seq','INT') AND LI.Item=X.N.value('@item','INT') AND LI.PedidoSequencial=@pedido
 OUTER APPLY(SELECT SUM(CASE WHEN C.INSTRUCAO=2902 THEN 1 ELSE -1 END*O.Quantidade) conferido FROM dbo.VDORCAMENTOIORIGEM O JOIN dbo.VDORCAMENTOC C ON C.EMPRESA=O.Empresa AND C.FILIAL=O.Filial AND C.ORCAMENTO=O.Orcamento AND C.PEDIDO=@pedido AND C.INSTRUCAO IN(2902,2908) AND C.SITUACAO='E' AND C.STATUS_ESTOQUE='E' WHERE O.Empresa=@empresa AND O.TipoDocumentoOrigem='L' AND O.Documento=LI.Lote AND O.SequenciaOrigem=LI.Sequencia AND O.Item=LI.Item) Q;
 IF EXISTS(SELECT 1 FROM #SAIDA_ALVOS A WHERE A.anterior<>451 AND (A.anterior<501 OR EXISTS(SELECT 1 FROM @lidos X WHERE X.lote=A.Lote AND X.seq=A.Sequencia))) THROW 51001,'A situação do lote mudou. Nenhuma conferência foi alterada.',1;
 UPDATE LI SET FlagSituacao=A.destino,UsuarioAlteracao=@usuario,DataHoraAlteracao=@agora FROM dbo.VDPVendaLoteItem LI JOIN #SAIDA_ALVOS A ON A.Lote=LI.Lote AND A.Sequencia=LI.Sequencia;
 UPDATE I SET FlagEstagio=CASE WHEN EXISTS(SELECT 1 FROM dbo.VDPVendaLoteItem LI JOIN dbo.VDPVENDALOTE L ON L.Lote=LI.Lote AND L.Empresa=@empresa AND L.Situacao=1 WHERE LI.PedidoSequencial=@pedido AND LI.Item=I.ITEM AND LI.SequenciaItem=I.SEQUENCIA AND LI.FlagSituacao=451) THEN 451 ELSE CASE WHEN I.FlagEstagio>=501 THEN I.FlagEstagio ELSE 501 END END,DATA_ALTERACAO=@agora,USUARIO_ALTERACAO=@usuario
 FROM dbo.VDPVENDAI I JOIN dbo.VDPVENDAC P ON P.EMPRESA=I.EMPRESA AND P.FILIAL=I.FILIAL AND P.COLECAO=I.COLECAO AND P.PESSOA=I.PESSOA AND P.PEDIDO=I.PEDIDO
 WHERE P.EMPRESA=@empresa AND P.PEDIDOSEQUENCIAL=@pedido AND EXISTS(SELECT 1 FROM #SAIDA_ALVOS A WHERE A.Item=I.ITEM AND A.SequenciaItem=I.SEQUENCIA);
 SELECT A.Lote,ISNULL(MAX(H.Sequencia),0) AS base INTO #SAIDA_HIST FROM(SELECT DISTINCT Lote FROM #SAIDA_ALVOS) A LEFT JOIN dbo.VDPVendaLoteHistorico H WITH(UPDLOCK,HOLDLOCK) ON H.Lote=A.Lote GROUP BY A.Lote;
 INSERT INTO dbo.VDPVendaLoteHistorico(Lote,Sequencia,SequenciaLoteItem,FlagEvento,FlagEstagioAnterior,FlagEstagioAtual,InstrucaoAnterior,InstrucaoAtual,ResponsavelAnterior,ResponsavelAtual,DepartamentoAnterior,DepartamentoAtual,QuantidadeAnterior,QuantidadeAtual,Observacao,UsuarioInclusao,DataHoraInclusao)
 SELECT A.Lote,H.base+ROW_NUMBER() OVER(PARTITION BY A.Lote ORDER BY A.Sequencia),A.Sequencia,200,A.anterior,A.destino,L.Instrucao,L.Instrucao,L.ResponsavelAtual,L.ResponsavelAtual,L.DepartamentoAtual,L.DepartamentoAtual,A.Quantidade,A.Quantidade,@obs,@usuario,@agora FROM #SAIDA_ALVOS A JOIN #SAIDA_HIST H ON H.Lote=A.Lote JOIN dbo.VDPVENDALOTE L ON L.Lote=A.Lote;
 UPDATE L SET UsuarioAlteracao=@usuario,DataHoraAlteracao=@agora FROM dbo.VDPVENDALOTE L WHERE L.Empresa=@empresa AND EXISTS(SELECT 1 FROM #SAIDA_ALVOS A WHERE A.Lote=L.Lote);
 DROP TABLE #SAIDA_ALVOS;DROP TABLE #SAIDA_HIST;DROP TABLE #SAIDA_QUANTIDADES;
 SELECT @pedido AS pedido_sequencial,@filial AS filial,@numero AS romaneio;
`;

