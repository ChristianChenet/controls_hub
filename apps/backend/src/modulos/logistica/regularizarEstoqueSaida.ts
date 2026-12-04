import {eanNumericoSaida} from './eanLeituraSaida.js';
import sql from 'mssql';
import {randomUUID} from 'node:crypto';
import {banco} from '../../banco/conexao.js';
import {consultarSaldosSerieSaida,consultarSaldosSerieSaidaLote,planejarSaldoSaida,type CacheSaldoSaida} from './saldoSaidaEquipamentos.js';
import {consultarSaidaDevolucao,registrarDevolucaoSeminovos} from './devolucaoSeminovos.js';
import {registrarAjusteSerieSaida} from './ajusteSerieSaida.js';
import type {LeituraSaida} from './saidaEquipamentosDecis.js';
import type {MovimentoSeminovos} from './estoqueSeminovosDecis.js';

type R=Record<string,any>;
export async function prepararEstoqueLeituraSaida(t:sql.Transaction,empresaHub:number,empresa:number,usuario:number,filial:number,permitidas:number[],leitura:LeituraSaida,marcador:string,cache?:CacheSaldoSaida,pedidoAtual?:number){
 const identidade=leitura.numero_serie??leitura.epc!,produto=Number(leitura.produto),q=Number(leitura.quantidade);
 const entradaCache=cache?.get(produto),direto=entradaCache?.diretas??await consultarSaldosSerieSaida(t,empresa,produto,identidade);
 const saldoDireto=direto.series.some(s=>s.serie.trim().toUpperCase()===identidade.toUpperCase()&&Number(s.quantidade)+0.000001>=q);
 async function transferirParaFilialSelecionada(plano:ReturnType<typeof planejarSaldoSaida>,movimentos:R[]){
  if(plano.filial===filial)return {plano,movimentos};
  if(!permitidas.includes(filial)||!permitidas.includes(plano.filial))throw new Error('A transferência exige acesso às filiais de origem e de conferência.');
  const origem=plano.filial,obs=marcador+' Transferência interna para conferência de saída. Produto '+produto+'; série '+identidade+'; EPC '+(leitura.epc||'não informado')+'; filial origem '+origem+'; filial destino '+filial+(pedidoAtual?'; pedido '+pedidoAtual:'')+'.';
  // Os dois romaneios e a saída do pedido usam a mesma transação nativa: uma falha reverte tudo.
  const saida=await registrarAjusteSerieSaida(t,{empresa,filial:origem,produto,serie:identidade,quantidade:q,direcao:'S',usuario,observacao:obs});
  const entrada=await registrarAjusteSerieSaida(t,{empresa,filial,produto,serie:identidade,quantidade:q,direcao:'E',usuario,observacao:obs});
  for(const dados of new Set([direto,entradaCache?.completo].filter((x):x is NonNullable<typeof x>=>Boolean(x)))){
   const a=dados.series.find(s=>Number(s.filial)===origem&&s.serie.trim().toUpperCase()===identidade.toUpperCase());if(a)a.quantidade=Number(a.quantidade)-q;
   const b=dados.series.find(s=>Number(s.filial)===filial&&s.serie.trim().toUpperCase()===identidade.toUpperCase());if(b)b.quantidade=Number(b.quantidade)+q;else dados.series.push({filial,serie:identidade,quantidade:q});
   for(const [f,delta]of [[origem,-q],[filial,q]]){const total=dados.totais.find(v=>Number(v.filial)===f);if(total)total.quantidade=Number(total.quantidade)+delta;else dados.totais.push({filial:f,quantidade:delta});}
  }
  return {plano:{tipo:'DIRETO' as const,filial,quantidade:q},movimentos:[...movimentos,...[saida,entrada].map(m=>({...m,tipo:'TRANSFERENCIA_FILIAL',filial_origem:origem,filial_destino:filial,produto,numero_serie:identidade,epc:leitura.epc,quantidade:q}))]};
 }
 if(saldoDireto)return transferirParaFilialSelecionada(planejarSaldoSaida(direto.series,direto.totais,filial,q,identidade,leitura.ean,permitidas),[]);

 if(direto.series.some(s=>s.serie.trim().toUpperCase()===identidade.toUpperCase()&&Number(s.quantidade_seminovos)>0.000001))throw new Error('A série '+identidade+' possui saldo em Semi Novos. Conclua a transferência para o estoque físico antes de conferir a saída. Nenhuma entrada de regularização foi criada.');
 // Pesquisas complementares só acontecem sem saldo da identidade exata.
 const anterior=await consultarSaidaDevolucao(t,empresa,String(produto),identidade,q,filial);
 if(anterior.motivo&&/em andamento|ambígu/i.test(anterior.motivo))throw new Error(anterior.motivo);
 if(anterior.saida?.pedido===leitura.pedido_sequencial)throw new Error('Esta série já foi conferida neste pedido. Nenhuma nova saída foi realizada.');
 if(anterior.saida){
  const s=anterior.saida;
  const {sqlCardsTrocasECancelados}=await import('./trocasExpedicao.js');
  const efetivos=sqlCardsTrocasECancelados.replace(/\$6\b/g,'NULL').replace(/\$28\b/g,'FALSE');
  const aguardando=(await banco.query(`WITH ${efetivos} SELECT 1 FROM cards_base C WHERE C.empresa_id=$1 AND C.etapa=$2 AND ((C.dados->>'pedido_sequencial')::bigint=$3 OR C.dados->'pedidos_origem' @> jsonb_build_array($4::bigint)) LIMIT 1`,[empresaHub,'AGUARDANDO_RETORNO',s.pedido,s.pedido_exibicao])).rowCount;
  if(aguardando){
   const retorno=await registrarDevolucaoSeminovos(t,{empresa,chave:randomUUID(),produto:String(produto),epc:leitura.epc??'',serie:leitura.numero_serie,filialDestino:String(filial),filialOrigem:String(s.filial),localDestino:9,operacao:'AUTO',observacao:marcador+' Retorno identificado na conferência'+(pedidoAtual?' do pedido '+pedidoAtual:' de saída')+'.',caracteristicas:[],usuario} as MovimentoSeminovos,s,q);
   const doc=retorno.documento;
   await new sql.Request(t).input('empresa',sql.Int,empresa).input('filial',sql.Int,Number(doc.filial)).input('romaneio',sql.Int,Number(doc.numero)).input('obs',sql.VarChar(2000),marcador+' Retorno recebido durante conferência de outro pedido. Pedido anterior '+s.pedido_exibicao+'; saída '+s.romaneio+'; série '+identidade+(pedidoAtual?'; conferência do pedido '+pedidoAtual:'')+'.').query('UPDATE dbo.VDORCAMENTOOBS SET OBSERVACAO=@obs,Comentario=@obs WHERE EMPRESA=@empresa AND FILIAL=@filial AND ORCAMENTO=@romaneio;');
   await new sql.Request(t).input('empresa',sql.Int,empresa).input('filial',sql.Int,filial).input('romaneio',sql.Int,Number(doc.numero)).input('filial_saida',sql.Int,s.filial).input('saida',sql.Int,s.romaneio).input('pedido',sql.Int,s.pedido).input('item',sql.Int,produto).input('serie',sql.VarChar(50),identidade).input('q',sql.Decimal(28,6),q).input('usuario',sql.Int,usuario).input('obs',sql.VarChar(2000),marcador+' Retorno recebido e conferido: produto '+produto+', série '+identidade+', quantidade '+q+'. Romaneio de retorno '+doc.numero+(pedidoAtual?'. Nova conferência no pedido '+pedidoAtual:'')+'.').query(sqlVincularRetornoSaida);
   if(entradaCache?.completo){entradaCache.completo.series.push({filial,serie:identidade,quantidade:q});const total=entradaCache.completo.totais.find(t=>Number(t.filial)===filial);if(total)total.quantidade=Number(total.quantidade)+q;else entradaCache.completo.totais.push({filial,quantidade:q});}
   return {plano:{tipo:'RETORNO_PENDENTE',filial,quantidade:q},movimentos:[{...doc,tipo:'RETORNO_PENDENTE',pedido_origem:s.pedido,pedido_origem_numero:s.pedido_exibicao,pedido_atual:pedidoAtual,numero_serie:identidade,produto,quantidade:q}]};
  }
 }
 if(anterior.saida)throw new Error('A série '+identidade+' já saiu no pedido '+(anterior.saida.pedido_exibicao??anterior.saida.pedido)+', sem retorno/estorno confirmado. Nenhuma entrada de regularização ou nova saída foi realizada.');
 // Saldo registrado pelo EAN: identifica a unidade sem varrer todas as séries do SKU.
 if(leitura.ean&&eanNumericoSaida(leitura.ean)){
  const rapido=(entradaCache as R|undefined),porEan:Record<string,Awaited<ReturnType<typeof consultarSaldosSerieSaidaLote>>>=rapido?.saldos_ean??{};
  const dados=porEan[leitura.ean]??await consultarSaldosSerieSaidaLote(t,empresa,produto,[leitura.ean]);
  porEan[leitura.ean]=dados;if(rapido)rapido.saldos_ean=porEan;
  const origem=dados.series.find(s=>Number(s.filial)===filial&&s.serie===leitura.ean&&Number(s.quantidade)+0.000001>=q);
  const total=Number(dados.totais.find(s=>Number(s.filial)===filial)?.quantidade??0);
  if(origem&&total+0.000001>=q&&permitidas.includes(filial)){
   const obs=marcador+' Identificação do estoque registrado pelo EAN '+leitura.ean+' para a série correta '+identidade+'. Produto '+produto+'.';
   const saida=await registrarAjusteSerieSaida(t,{empresa,filial,produto,serie:leitura.ean,quantidade:q,direcao:'S',usuario,observacao:obs});
   const entrada=await registrarAjusteSerieSaida(t,{empresa,filial,produto,serie:identidade,quantidade:q,direcao:'E',usuario,observacao:obs});
   origem.quantidade=Number(origem.quantidade)-q;
   return {plano:{tipo:'IDENTIFICAR_GENERICO',filial,serie_origem:leitura.ean,quantidade:q},movimentos:[saida,entrada].map(m=>({...m,tipo:'IDENTIFICAR_GENERICO',produto,epc:leitura.epc,numero_serie:identidade,serie_origem:leitura.ean}))};
  }
 }
 const todos=entradaCache?.completo??await consultarSaldosSerieSaida(t,empresa,produto,null);if(entradaCache)entradaCache.completo=todos;
 let ean=leitura.ean;
 if(!ean||!todos.series.some(s=>s.serie===ean&&Number(s.quantidade)+0.000001>=q)){
  let eans=(entradaCache as {eans?:string[]}|undefined)?.eans;
  if(!eans){const rows=(await new sql.Request(t).input('empresa_ean',sql.Int,empresa).input('produto_ean',sql.Int,produto).query(`SELECT DISTINCT LTRIM(RTRIM(CODIGOBARRAS)) ean FROM dbo.CECODIGOBARRAS WHERE EMPRESA=@empresa_ean AND ITEM=@produto_ean AND LEN(LTRIM(RTRIM(CODIGOBARRAS))) IN(8,12,13,14) AND LTRIM(RTRIM(CODIGOBARRAS)) NOT LIKE '%[^0-9]%';`)).recordset;eans=rows.map(r=>String(r.ean)).filter(eanNumericoSaida);if(entradaCache)Object.assign(entradaCache,{eans});}
  ean=eans.find(e=>todos.series.some(s=>s.serie===e&&Number(s.filial)===filial&&Number(s.quantidade)+0.000001>=q))??eans.find(e=>todos.series.some(s=>s.serie===e&&Number(s.quantidade)+0.000001>=q))??ean;
 }
 const plano=planejarSaldoSaida(todos.series,todos.totais,filial,q,identidade,ean,permitidas),movimentos:R[]=[];
 const obs=marcador+' '+(plano.tipo==='IDENTIFICAR_GENERICO'?'Identificação de estoque sem série ou com EAN como série.':'Entrada de regularização: equipamento lido fisicamente sem saldo por série nem estoque genérico.')+' Produto '+produto+(leitura.epc?'; EPC '+leitura.epc:'; sem EPC')+'; série '+identidade+'.';
 if(plano.tipo==='DIRETO')return transferirParaFilialSelecionada(plano,movimentos);
 if(plano.tipo==='IDENTIFICAR_GENERICO')movimentos.push(await registrarAjusteSerieSaida(t,{empresa,filial:plano.filial,produto,serie:plano.serie_origem??null,quantidade:q,direcao:'S',usuario,observacao:obs}));
 movimentos.push(await registrarAjusteSerieSaida(t,{empresa,filial:plano.filial,produto,serie:identidade,quantidade:q,direcao:'E',usuario,observacao:obs}));
 const novo=todos.series.find(s=>Number(s.filial)===plano.filial&&s.serie===identidade);if(novo)novo.quantidade=Number(novo.quantidade)+q;else todos.series.push({filial:plano.filial,serie:identidade,quantidade:q});
 if(plano.tipo==='IDENTIFICAR_GENERICO'&&plano.serie_origem){const antigo=todos.series.find(s=>Number(s.filial)===plano.filial&&s.serie===plano.serie_origem);if(antigo)antigo.quantidade=Number(antigo.quantidade)-q;}
 if(plano.tipo==='REGULARIZAR_ENTRADA'){const total=todos.totais.find(s=>Number(s.filial)===plano.filial);if(total)total.quantidade=Number(total.quantidade)+q;else todos.totais.push({filial:plano.filial,quantidade:q});}
 return transferirParaFilialSelecionada(plano,movimentos.map(m=>({...m,tipo:plano.tipo,produto,epc:leitura.epc})));
}

// A devolução física mantém vínculo com a posição original do pedido e, quando
// documentado na saída, com o lote. Não cancela pedido nem emite nota fiscal.
export const sqlVincularRetornoSaida=`
 SET NOCOUNT ON;SET XACT_ABORT ON;
 DECLARE @agora DATETIME=GETDATE(),@sequencia INT,@lote INT,@sequenciaLote INT,@status VARCHAR(5);
 SELECT @status=STATUS FROM dbo.VDPVENDAC WITH(UPDLOCK,HOLDLOCK) WHERE EMPRESA=@empresa AND PEDIDOSEQUENCIAL=@pedido;
 SELECT O.TipoDocumentoOrigem,O.Documento,O.SequenciaOrigem INTO #RET_ORIGENS
 FROM dbo.VDORCAMENTOIORIGEM O JOIN dbo.VDORCAMENTOI I ON I.EMPRESA=O.Empresa AND I.FILIAL=O.Filial AND I.ORCAMENTO=O.Orcamento AND I.ITEM=O.Item AND I.SEQUENCIA=O.Sequencia
 WHERE O.Empresa=@empresa AND O.Filial=@filial_saida AND O.Orcamento=@saida AND O.Item=@item AND O.TipoDocumentoOrigem IN('P','L')
 AND (LTRIM(RTRIM(I.NO_SERIE))=@serie OR EXISTS(SELECT 1 FROM dbo.VDOrcamentoINumeroSerie N WHERE N.Empresa=I.EMPRESA AND N.Filial=I.FILIAL AND N.Orcamento=I.ORCAMENTO AND N.Item=I.ITEM AND N.Sequencia=I.SEQUENCIA AND LTRIM(RTRIM(N.NumeroSerie))=@serie));
 IF (SELECT COUNT(*) FROM #RET_ORIGENS WHERE TipoDocumentoOrigem='P' AND Documento=@pedido)>1 OR (SELECT COUNT(*) FROM #RET_ORIGENS WHERE TipoDocumentoOrigem='L')>1 THROW 51001,'A série está vinculada a mais de uma posição/lote na saída anterior. Confira a origem antes de receber.',1;
 SELECT @sequencia=SequenciaOrigem FROM #RET_ORIGENS WHERE TipoDocumentoOrigem='P' AND Documento=@pedido;
 IF @sequencia IS NULL BEGIN
  SELECT I.SEQUENCIA INTO #RET_POSICOES FROM dbo.VDPVENDAC P JOIN dbo.VDPVENDAI I ON I.EMPRESA=P.EMPRESA AND I.FILIAL=P.FILIAL AND I.COLECAO=P.COLECAO AND I.PESSOA=P.PESSOA AND I.PEDIDO=P.PEDIDO WHERE P.EMPRESA=@empresa AND P.PEDIDOSEQUENCIAL=@pedido AND I.ITEM=@item;
  IF (SELECT COUNT(*) FROM #RET_POSICOES)<>1 THROW 51001,'Não foi possível identificar a posição original do equipamento devolvido. Nenhuma saída nova foi realizada.',1;
  SELECT @sequencia=SEQUENCIA FROM #RET_POSICOES;DROP TABLE #RET_POSICOES;
 END;
 INSERT INTO dbo.VDORCAMENTOIORIGEM(Empresa,Filial,Orcamento,Item,Sequencia,SequenciaImportacao,TipoDocumentoOrigem,Documento,Quantidade,UsuarioInclusao,DataHoraInclusao,SequenciaOrigem)
 VALUES(@empresa,@filial,@romaneio,@item,1,1,'P',@pedido,@q,@usuario,@agora,@sequencia);
 SELECT @lote=Documento,@sequenciaLote=SequenciaOrigem FROM #RET_ORIGENS WHERE TipoDocumentoOrigem='L';
 IF @lote IS NOT NULL BEGIN
  INSERT INTO dbo.VDORCAMENTOIORIGEM(Empresa,Filial,Orcamento,Item,Sequencia,SequenciaImportacao,TipoDocumentoOrigem,Documento,Quantidade,UsuarioInclusao,DataHoraInclusao,SequenciaOrigem)
  VALUES(@empresa,@filial,@romaneio,@item,1,2,'L',@lote,@q,@usuario,@agora,@sequenciaLote);
  DECLARE @h INT;SELECT @h=ISNULL(MAX(Sequencia),0)+1 FROM dbo.VDPVendaLoteHistorico WITH(UPDLOCK,HOLDLOCK) WHERE Lote=@lote;
  INSERT INTO dbo.VDPVendaLoteHistorico(Lote,Sequencia,SequenciaLoteItem,FlagEvento,FlagEstagioAnterior,FlagEstagioAtual,InstrucaoAnterior,InstrucaoAtual,ResponsavelAnterior,ResponsavelAtual,DepartamentoAnterior,DepartamentoAtual,QuantidadeAnterior,QuantidadeAtual,Observacao,UsuarioInclusao,DataHoraInclusao)
  SELECT @lote,@h,I.Sequencia,200,I.FlagSituacao,I.FlagSituacao,L.Instrucao,L.Instrucao,L.ResponsavelAtual,L.ResponsavelAtual,L.DepartamentoAtual,L.DepartamentoAtual,I.Quantidade,I.Quantidade,@obs,@usuario,@agora FROM dbo.VDPVendaLoteItem I JOIN dbo.VDPVENDALOTE L ON L.Lote=I.Lote WHERE I.Lote=@lote AND I.Sequencia=@sequenciaLote AND I.PedidoSequencial=@pedido;
 END;
 UPDATE dbo.VDPVENDAC SET DATA_ALTERACAO=@agora,USUARIO_ALTERACAO=@usuario WHERE EMPRESA=@empresa AND PEDIDOSEQUENCIAL=@pedido;
 DROP TABLE #RET_ORIGENS;
`;
