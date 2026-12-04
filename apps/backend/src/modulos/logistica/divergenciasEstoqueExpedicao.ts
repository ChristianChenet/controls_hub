import {salvarConferenciasProcessadas} from './sinaisPedidoWorkflow.js';
import {quantidadeRegistradaConferencia,anotarMovimentoConferenciaDecis} from './quantidadeConferenciaDecis.js';
import {estruturaIdentificacoesAceitas,lerIdentificacoesAceitas,aplicarIdentificacoesAceitas} from './identificacoesConferencia.js';
import {apurarConferenciaPedido} from './conferenciaPedido.js';
import sql from 'mssql';
import {banco} from '../../banco/conexao.js';
import {abrirDecisIdentificacao} from './identificacaoDecis.js';
import {produtosSemSerie} from './excecoesSerie.js';
type L=Record<string,any>;
export const etapaDivergencias='PENDENCIAS_ESTOQUE';
export const nomesDivergencias:Record<string,string>={ESTORNO_SEM_REGULARIZACAO:'ESTORNO SEM REGULARIZAÇÃO',CONFERENCIA_SEM_VINCULO_LOTE:'CONFERÊNCIA SEM VÍNCULO DO LOTE',CONFERENCIA_ACIMA_PEDIDO:'CONFERÊNCIA ACIMA DO PEDIDO',CARGA_CONFERENCIA_INCOMPLETA:'EM CARGA COM CONFERÊNCIA INCOMPLETA',ENVIO_CONFERENCIA_INCOMPLETA:'ENVIO COM CONFERÊNCIA INCOMPLETA',TROCA_SEM_NUMERO_SERIE:'PEDIDO DE TROCA SEM NÚMERO DE SÉRIE'};
export const estruturaDivergencias=`${estruturaIdentificacoesAceitas}

CREATE TABLE IF NOT EXISTS logistica_expedicao_divergencias_estoque(
 empresa_id bigint NOT NULL,pedido_sequencial bigint NOT NULL,lote bigint NOT NULL DEFAULT 0,
 pedido bigint NOT NULL,ativa boolean NOT NULL,dados jsonb NOT NULL,verificado_em timestamptz NOT NULL,
 PRIMARY KEY(empresa_id,pedido_sequencial,lote));
CREATE INDEX IF NOT EXISTS exp_divergencias_ativas_idx ON logistica_expedicao_divergencias_estoque(empresa_id,pedido,lote) WHERE ativa;
CREATE TABLE IF NOT EXISTS logistica_expedicao_divergencias_eventos(
 id bigserial PRIMARY KEY,empresa_id bigint NOT NULL,pedido_sequencial bigint NOT NULL,lote bigint NOT NULL,
 anterior jsonb,atual jsonb NOT NULL,registrado_em timestamptz NOT NULL DEFAULT clock_timestamp());
CREATE TABLE IF NOT EXISTS logistica_expedicao_divergencias_controle(empresa_id bigint PRIMARY KEY,atualizado_em timestamptz NOT NULL,completa_em timestamptz NOT NULL);
CREATE INDEX IF NOT EXISTS exp_divergencias_eventos_pedido_idx ON logistica_expedicao_divergencias_eventos(empresa_id,pedido_sequencial,lote,id DESC);
`;
const n=(v:any)=>Number(v)||0;
const momento=(v:any)=>v instanceof Date?v.toLocaleString('sv-SE',{timeZone:'America/Sao_Paulo'}).replace(' ','T'):String(v??'').slice(0,23);
export function avaliarDivergenciasEstoque(pedido:L,esperados:L[],movimentos:L[],notas:L[],dispensados:ReadonlySet<string>=new Set()):L[]{
 if(String(pedido.status_pedido??'').startsWith('C'))return [];
 const troca=[0.01,0.1].some(v=>Math.abs(n(pedido.valor_pedido)-v)<0.000001);
 const lotes=[...new Set(esperados.map(i=>n(i.lote)))];
 const validos=movimentos.filter(m=>m.situacao==='E'&&m.status_estoque==='E');
 const resultados=lotes.map(lote=>{
  const agrupados=new Map<number,L>();for(const i of esperados.filter(i=>n(i.lote)===lote)){const codigo=n(i.codigo),v=agrupados.get(codigo);if(!v)agrupados.set(codigo,{...i});else{const q=n(v.quantidade)+n(i.quantidade);v.valor_unitario=q?(n(v.quantidade)*n(v.valor_unitario)+n(i.quantidade)*n(i.valor_unitario))/q:0;v.quantidade=q;}}
  const entregaInformada=(pedido.entregas_informadas??[]).find((e:L)=>n(e.lote)===lote)?.evidencia??null;
  const origem=[...agrupados.values()],fiscais=notas.filter(i=>n(i.lote)===lote||lotes.length===1&&n(i.lote)===0).map(f=>({...f}));
  const integracoes=(pedido.integracoes??[]).filter((i:L)=>[801,802].includes(n(i.perfil))&&[811,812,813,814,821,822,831,832,841,842,843,844].includes(n(i.codigo)));
  const documentos=new Set(fiscais.map(f=>[f.filial,f.serie,f.numero].join(':')));
  for(const f of fiscais){const datas=integracoes.filter((i:L)=>String(i.referencia)==='PV'+pedido.pedido+'-NF'+f.numero||!i.referencia&&lotes.length===1&&documentos.size===1).map((i:L)=>momento(i.alterado_em||i.incluido_em)).filter(Boolean);for(const r of (pedido.regularizacoes_estoque??[]).filter((r:L)=>r.tipo==='LEGADO'&&[9,11].includes(n(r.tipo_saida))&&n(r.item)===n(f.codigo)&&n(r.NOTA_FISCAL)===n(f.numero)&&n(r.FILIAL)===n(f.filial)&&String(r.SERIE).trim()===String(f.serie).trim()))if(r.saida_em_local)datas.push(momento(r.saida_em_local));if(f.enviado_em)datas.push(momento(f.enviado_em));f.enviado_em=datas.sort()[0]||null;}
  if(entregaInformada)for(const f of fiscais)f.enviado_em=f.enviado_em||momento(entregaInformada.registrado_em);
  const envios=fiscais.map(f=>f.enviado_em).filter(Boolean).map(momento).sort();
  // Uma integração de outra nota (inclusive venda futura) não comprova o envio desta remessa.
  if(entregaInformada&&!envios.length)envios.push(momento(entregaInformada.registrado_em));
  const enviado_em=envios.sort()[0]||null,datasEnvio=[...new Set(envios)].sort();
  const itens=origem.map(i=>{
   const ms=validos.filter(m=>n(m.codigo)===n(i.codigo)&&(n(m.lote)===lote||n(m.lote)===0&&lotes.length===1));
   const identificado=(m:L)=>quantidadeRegistradaConferencia(m,!troca&&dispensados.has(String(i.codigo)));
   const saldo=(lista:L[],bipado=false)=>Math.max(0,lista.reduce((q,m)=>q+(n(m.instrucao)===2902?1:-1)*(bipado?identificado(m):Math.abs(n(m.quantidade))),0));
   const porNota=new Map<string,number>();for(const f of fiscais.filter(f=>n(f.codigo)===n(i.codigo)))porNota.set([f.filial,f.pessoa,f.serie,f.numero,f.codigo].join(':'),n(f.quantidade_devolvida));
   const quantidade=n(i.quantidade),devolvida=[...porNota.values()].reduce((q,v)=>q+v,0);
   const esperadaLote=Math.max(0,quantidade-Math.min(quantidade,devolvida));
   const fs=fiscais.filter(f=>n(f.codigo)===n(i.codigo));
   const esperadaNoEnvio=(data:string)=>entregaInformada?esperadaLote:Math.max(0,Math.min(quantidade,fs.length?fs.filter(f=>f.enviado_em&&momento(f.enviado_em)<=data).reduce((q,f)=>q+(f.quantidade==null?quantidade:n(f.quantidade)),0):fiscais.length===0?quantidade:0)-devolvida);
   const ultimaEntrada=ms.filter(m=>n(m.instrucao)===2908).map(m=>momento(m.ocorreu_em)).sort().at(-1)||'';
   const regs=(pedido.regularizacoes_estoque??[]).filter((r:L)=>n(r.item)===n(i.codigo)&&(n(r.lote)===lote||!n(r.lote)&&lotes.length===1));
   const credito=(data?:string)=>(troca?[]:regs.filter((r:L)=>r.tipo!=='LEGADO')).filter((r:L)=>momento(r.saida_em_local)>ultimaEntrada&&(!data||momento(r.saida_em_local)<=data)).reduce((q:number,r:L)=>q+n(r.quantidade),0);
   const atual=Math.max(saldo(ms),credito()),conferida=troca?Math.min(n(i.quantidade),ms.filter(m=>n(m.instrucao)===2902&&(m.serie||m.series)).reduce((q,m)=>q+Math.abs(n(m.quantidade_identificada)),0)):Math.min(atual,Math.max(saldo(ms,true),credito()));
   const conferenciaNaData=(data:string)=>{const antes=ms.filter(m=>momento(m.ocorreu_em)<=data);return Math.min(Math.max(saldo(antes),credito(data)),Math.max(saldo(antes,true),credito(data)));};
   const pontos=datasEnvio.map(data=>({data,esperada:esperadaNoEnvio(data),conferida:conferenciaNaData(data)}));
   const falta=pontos.find(p=>p.esperada>p.conferida+0.000001),referencia=falta||pontos.at(-1);
   const esperadaEnvio=enviado_em?esperadaNoEnvio(datasEnvio.at(-1)!):0,esperada=troca?esperadaLote:enviado_em?esperadaEnvio:esperadaLote;
   return {...i,quantidade:quantidade,esperada,esperada_lote:esperadaLote,esperada_envio:esperadaEnvio,devolvida,regularizada_por_regra:credito(),conferencia_sem_vinculo:lotes.length>1&&validos.some(m=>n(m.codigo)===n(i.codigo)&&!n(m.lote)),conferencias_sem_vinculo:validos.filter(m=>n(m.codigo)===n(i.codigo)&&!n(m.lote)),conferida_atual:conferida,registrada_atual:atual,
    conferida_no_envio:referencia?.conferida??null,esperada_no_envio:referencia?.esperada??null,envio_com_pendencia_em:falta?.data??null,faltante_atual:Math.max(0,esperada-conferida),
    faltante_no_envio:referencia?Math.max(0,referencia.esperada-referencia.conferida):0,
    quantidade_sem_identificacao:Math.max(0,atual-conferida),
    ultima_conferencia:ms.filter(m=>n(m.instrucao)===2902).map(m=>momento(m.ocorreu_em)).sort().at(-1)||null,
    movimentos:ms};
  });
  const teveSaida=itens.some(i=>i.movimentos.some((m:L)=>n(m.instrucao)===2902&&Math.abs(n(m.quantidade))>0.000001));
  const teveEstorno=itens.some(i=>i.movimentos.some((m:L)=>n(m.instrucao)===2908&&Math.abs(n(m.quantidade))>0.000001));
  const total=itens.reduce((q,i)=>q+i.esperada_lote,0),registrada=itens.reduce((q,i)=>q+i.registrada_atual,0);
  const fiscalDevolvido=itens.every(i=>i.esperada_lote<=0);
  const carga_em=fiscais.map(f=>f.carga_alocada_em).filter(Boolean).sort()[0]||null;
  const motivos:string[]=[];
  if(carga_em&&itens.some(i=>i.faltante_atual>0.000001)&&!fiscalDevolvido)motivos.push('CARGA_CONFERENCIA_INCOMPLETA');
  if(itens.some(i=>i.conferencia_sem_vinculo&&i.faltante_atual>0.000001))motivos.push('CONFERENCIA_SEM_VINCULO_LOTE');
  if(troca&&itens.some(i=>i.faltante_atual>0.000001))motivos.push('TROCA_SEM_NUMERO_SERIE');
  if((teveSaida||fiscais.length>0)&&teveEstorno&&itens.some(i=>i.esperada_lote>i.registrada_atual+0.000001)&&total>0&&!fiscalDevolvido)motivos.push('ESTORNO_SEM_REGULARIZACAO');
  if(enviado_em&&itens.some(i=>i.faltante_no_envio>0.000001&&!i.conferencia_sem_vinculo)&&itens.some(i=>i.faltante_atual>0.000001&&!i.conferencia_sem_vinculo)&&!fiscalDevolvido)motivos.push('ENVIO_CONFERENCIA_INCOMPLETA');
  if(motivos.includes('ESTORNO_SEM_REGULARIZACAO'))for(const i of itens){i.esperada=i.esperada_lote;i.faltante_atual=Math.max(0,i.esperada-i.conferida_atual);}
  const ocorreu=troca?momento(pedido.ultima_alteracao_em||pedido.aberto_em||pedido.data_pedido):motivos.includes('ESTORNO_SEM_REGULARIZACAO')?validos.filter(m=>n(m.instrucao)===2908&&(n(m.lote)===lote||lotes.length===1)).map(m=>momento(m.ocorreu_em)).sort().at(-1):itens.map(i=>i.envio_com_pendencia_em).filter(Boolean).sort()[0]||enviado_em;
  return {pedido:n(pedido.pedido),pedido_sequencial:n(pedido.pedido_sequencial),lote:lote||null,
   ativa:motivos.length>0,motivos,carga_alocada_em:carga_em,entrega_informada:entregaInformada,
   situacao_logistica:entregaInformada?(itens.some(i=>i.faltante_atual>0.000001)?itens.some(i=>i.conferida_atual>0)?'Entregue — conferido parcial':'Entregue — sem conferência':'Entregue — conferência completa'):null,
   etiquetas:[...motivos.map(m=>nomesDivergencias[m]),...(entregaInformada&&motivos.length?[(itens.some(i=>i.conferida_atual>0)?'ENTREGUE · CONFERÊNCIA PARCIAL':'ENTREGUE · SEM CONFERÊNCIA')]:[])],
   enviado_em:troca?enviado_em:motivos.includes('ESTORNO_SEM_REGULARIZACAO')?enviado_em:ocorreu||enviado_em,ocorreu_em:ocorreu||carga_em||null,itens,
   quantidade:itens.reduce((q,i)=>q+i.esperada,0),quantidade_conferida:itens.reduce((q,i)=>q+i.conferida_atual,0),
   quantidade_faltante:itens.reduce((q,i)=>q+i.faltante_atual,0),valor:troca?n(pedido.valor_pedido):origem.reduce((q,i)=>q+n(i.quantidade)*n(i.valor_unitario),0),
   ocorrencia_historica:!!enviado_em&&itens.some(i=>i.faltante_no_envio>0.000001&&!i.conferencia_sem_vinculo),
   regularizado:motivos.length===0&&!!enviado_em&&itens.some(i=>i.faltante_no_envio>0.000001&&!i.conferencia_sem_vinculo)};
 });
 if(!pedido.itens_pedido?.length)return resultados;
 const resumo=apurarConferenciaPedido(pedido.itens_pedido,validos,troca?new Set():dispensados);
 if(resumo.fechado)return resultados.map(r=>({...r,ativa:false,motivos:[],etiquetas:[],regularizado:true,pedido_completo_fechado:true}));
 const envio=resultados.map(r=>r.enviado_em).filter(Boolean).sort()[0]||null;
 const retornoFiscal=notas.some(f=>n(f.quantidade_devolvida)>0);
 const faltante=resumo.entrega_completa&&!!envio&&!retornoFiscal&&resumo.faltante>0.000001;
 const excedente=resumo.excedente>0.000001;
 if(!faltante&&!excedente)return resultados;
 const motivos=[...(faltante?['ENVIO_CONFERENCIA_INCOMPLETA']:[]),...(excedente?['CONFERENCIA_ACIMA_PEDIDO']:[])];
 const itens=resumo.produtos.filter(p=>p.faltante>0.000001||p.excedente>0.000001).map(p=>({...p,esperada:p.quantidade,esperada_lote:p.quantidade,conferida_atual:p.conferida,registrada_atual:p.conferida,faltante_atual:p.faltante,excedente_atual:p.excedente}));
 return [...resultados.filter(r=>r.lote!=null),{pedido:n(pedido.pedido),pedido_sequencial:n(pedido.pedido_sequencial),lote:null,escopo:'PEDIDO_COMPLETO',ativa:true,motivos,etiquetas:motivos.map(m=>nomesDivergencias[m]),enviado_em:envio,ocorreu_em:envio||validos.map(m=>momento(m.ocorreu_em)).sort().at(-1)||null,itens,quantidade:resumo.quantidade,quantidade_conferida:resumo.conferida,quantidade_faltante:resumo.faltante,quantidade_excedente:resumo.excedente,valor:resumo.produtos.reduce((s,p)=>s+p.valor,0),ocorrencia_historica:false,regularizado:false}];
}

export const consultaDivergenciasEstoque=`SET NOCOUNT ON;SET TRANSACTION ISOLATION LEVEL READ UNCOMMITTED;SET LOCK_TIMEOUT 1000;SET DEADLOCK_PRIORITY LOW;
DECLARE @x xml=CAST(@pedidos AS xml);
SELECT P.EMPRESA,P.FILIAL,P.COLECAO,P.PESSOA,P.PEDIDO,P.PEDIDOSEQUENCIAL,P.STATUS INTO #AUD_PEDIDOS FROM @x.nodes('/p/i') X(N) JOIN dbo.VDPVENDAC P ON P.PEDIDOSEQUENCIAL=X.N.value('@id','int') AND P.EMPRESA=@empresa AND P.DATA_EMISSAO>='20250101';
CREATE UNIQUE CLUSTERED INDEX IX_AUD_PEDIDOS ON #AUD_PEDIDOS(PEDIDOSEQUENCIAL);
SELECT P.PEDIDOSEQUENCIAL AS pedido_sequencial,LI.Lote AS lote,LI.Item AS codigo,LI.SequenciaItem AS sequencia,
 SUM(LI.Quantidade) AS quantidade,MAX(I.DESCRICAO) AS descricao,
 MAX(ISNULL(I.PRECO_UNITARIO,0)-CASE WHEN I.QTDE_PEDIDA>0 THEN ISNULL(I.VALORDESCONTO,0)/I.QTDE_PEDIDA ELSE 0 END) AS valor_unitario
INTO #AUD_ITENS FROM #AUD_PEDIDOS P JOIN dbo.VDPVendaLoteItem LI ON LI.PedidoSequencial=P.PEDIDOSEQUENCIAL
JOIN dbo.VDPVENDALOTE L ON L.Lote=LI.Lote AND (L.Empresa=P.EMPRESA OR L.Empresa IS NULL AND P.EMPRESA=1)
JOIN dbo.VDPVENDAI I ON I.EMPRESA=P.EMPRESA AND I.FILIAL=P.FILIAL AND I.COLECAO=P.COLECAO AND I.PESSOA=P.PESSOA AND I.PEDIDO=P.PEDIDO AND I.ITEM=LI.Item AND I.SEQUENCIA=LI.SequenciaItem
WHERE (L.FlagOperacao IN(0,2) OR L.FlagOperacao IS NULL) AND LI.Quantidade>0 AND L.Situacao=1
 AND NOT EXISTS(SELECT 1 FROM dbo.VDNOTAC FN JOIN dbo.VDNOTAI FI ON FI.EMPRESA=FN.EMPRESA AND FI.FILIAL=FN.FILIAL AND FI.PESSOA=FN.PESSOA AND FI.ENTRADA_SAIDA=FN.ENTRADA_SAIDA AND FI.NOTA_FISCAL=FN.NOTA_FISCAL AND FI.SERIE=FN.SERIE WHERE FN.EMPRESA=P.EMPRESA AND FN.PEDIDO=P.PEDIDOSEQUENCIAL AND FN.ENTRADA_SAIDA='S' AND ISNULL(FN.FLAG_CANCELADO,'N')<>'S' AND FN.MOVIMENTACAO_FISCAL IN(5922,6922) AND FI.LotePedidoVenda=LI.Lote AND FI.SequenciaLotePedidoVenda=LI.Sequencia AND FI.ITEM=LI.Item)
GROUP BY P.PEDIDOSEQUENCIAL,LI.Lote,LI.Item,LI.SequenciaItem;
CREATE INDEX IX_AUD_ITENS ON #AUD_ITENS(pedido_sequencial,lote,codigo,sequencia);
INSERT INTO #AUD_ITENS SELECT P.PEDIDOSEQUENCIAL,0,I.ITEM,I.SEQUENCIA,I.QTDE_PEDIDA,I.DESCRICAO,
 ISNULL(I.PRECO_UNITARIO,0)-CASE WHEN I.QTDE_PEDIDA>0 THEN ISNULL(I.VALORDESCONTO,0)/I.QTDE_PEDIDA ELSE 0 END
 FROM #AUD_PEDIDOS P JOIN dbo.VDPVENDAI I ON I.EMPRESA=P.EMPRESA AND I.FILIAL=P.FILIAL AND I.COLECAO=P.COLECAO AND I.PESSOA=P.PESSOA AND I.PEDIDO=P.PEDIDO
 WHERE I.QTDE_PEDIDA>0 AND NOT EXISTS(SELECT 1 FROM #AUD_ITENS A WHERE A.pedido_sequencial=P.PEDIDOSEQUENCIAL AND A.codigo=I.ITEM AND A.sequencia=I.SEQUENCIA);
-- Lotes encerrados continuam ligados à nota; não desaparecem da auditoria por L.Situacao<>1.
INSERT INTO #AUD_ITENS
 SELECT P.PEDIDOSEQUENCIAL,NI.LotePedidoVenda,NI.ITEM,LI.SequenciaItem,SUM(NI.QUANTIDADE),MAX(I.DESCRICAO),MAX(NI.VALOR_UNITARIO)
 FROM #AUD_PEDIDOS P JOIN dbo.VDNOTAC N ON N.EMPRESA=P.EMPRESA AND N.PEDIDO=P.PEDIDOSEQUENCIAL AND N.ENTRADA_SAIDA='S'
 JOIN dbo.VDNOTAI NI ON NI.EMPRESA=N.EMPRESA AND NI.FILIAL=N.FILIAL AND NI.PESSOA=N.PESSOA AND NI.ENTRADA_SAIDA=N.ENTRADA_SAIDA AND NI.NOTA_FISCAL=N.NOTA_FISCAL AND NI.SERIE=N.SERIE
 JOIN dbo.VDPVendaLoteItem LI ON LI.PedidoSequencial=P.PEDIDOSEQUENCIAL AND LI.Lote=NI.LotePedidoVenda AND LI.Sequencia=NI.SequenciaLotePedidoVenda AND LI.Item=NI.ITEM
 JOIN dbo.VDPVENDAI I ON I.EMPRESA=P.EMPRESA AND I.FILIAL=P.FILIAL AND I.COLECAO=P.COLECAO AND I.PESSOA=P.PESSOA AND I.PEDIDO=P.PEDIDO AND I.ITEM=LI.Item AND I.SEQUENCIA=LI.SequenciaItem
 WHERE ISNULL(N.FLAG_CANCELADO,'N')<>'S' AND N.MOVIMENTACAO_FISCAL NOT IN(5922,6922,5933,6933) AND NI.QUANTIDADE>0 AND NI.LotePedidoVenda>0
 AND NOT EXISTS(SELECT 1 FROM #AUD_ITENS A WHERE A.pedido_sequencial=P.PEDIDOSEQUENCIAL AND A.lote=NI.LotePedidoVenda AND A.codigo=NI.ITEM AND A.sequencia=LI.SequenciaItem)
 GROUP BY P.PEDIDOSEQUENCIAL,NI.LotePedidoVenda,NI.ITEM,LI.SequenciaItem;
UPDATE A SET quantidade=CASE WHEN A.quantidade>ISNULL(O.quantidade,0) THEN A.quantidade-ISNULL(O.quantidade,0) ELSE 0 END
 FROM #AUD_ITENS A OUTER APPLY(SELECT SUM(B.quantidade) AS quantidade FROM #AUD_ITENS B WHERE B.pedido_sequencial=A.pedido_sequencial AND B.codigo=A.codigo AND B.sequencia=A.sequencia AND B.lote>0) O WHERE A.lote=0;
DELETE FROM #AUD_ITENS WHERE quantidade<=0;
SELECT * FROM #AUD_ITENS ORDER BY pedido_sequencial,lote,codigo,sequencia;
SELECT P.PEDIDOSEQUENCIAL AS pedido_sequencial,C.FILIAL AS filial,C.ORCAMENTO AS romaneio,C.INSTRUCAO AS instrucao,
 C.SITUACAO AS situacao,C.STATUS_ESTOQUE AS status_estoque,I.ITEM AS codigo,I.SEQUENCIA AS sequencia,I.QUANTIDADE AS quantidade,
 CASE WHEN NULLIF(LTRIM(RTRIM(I.NO_SERIE)),'') IS NOT NULL THEN CASE WHEN LEN(RTRIM(I.NO_SERIE))=13 AND I.NO_SERIE NOT LIKE '%[^0-9]%' AND EXISTS(SELECT 1 FROM dbo.CECODIGOBARRAS EB WHERE EB.EMPRESA=I.EMPRESA AND EB.ITEM=I.ITEM AND RTRIM(EB.CODIGOBARRAS)=RTRIM(I.NO_SERIE) AND (EB.FlagTipo=2 OR EB.FlagTipo=3 AND NULLIF(LTRIM(RTRIM(EB.Referencia)),'') IS NULL)) THEN 0 ELSE I.QUANTIDADE END ELSE ISNULL(S.quantidade,0) END AS quantidade_identificada,
 NULLIF(LTRIM(RTRIM(I.NO_SERIE)),'') AS serie,S.series,
 CONVERT(VARCHAR(23),COALESCE(I.DATA_ALTERACAO,C.DataHoraInclusao),126) AS ocorreu_em,
 COALESCE(I.USUARIO_ALTERACAO,C.UsuarioInclusao) AS usuario_decis,COALESCE(NULLIF(RTRIM(U.NOME),''),RTRIM(SG.USUARIO)) AS usuario,
 COALESCE(O.lote,UNICO.lote) AS lote,CASE WHEN O.lote IS NULL AND UNICO.lote IS NOT NULL THEN 'Único lote do produto neste pedido' ELSE 'Origem do romaneio' END AS vinculo_lote
FROM #AUD_PEDIDOS P INNER LOOP JOIN dbo.VDORCAMENTOC C ON C.EMPRESA=P.EMPRESA AND C.PEDIDO=P.PEDIDOSEQUENCIAL AND C.INSTRUCAO IN(2902,2908)
JOIN dbo.VDORCAMENTOI I ON I.EMPRESA=C.EMPRESA AND I.FILIAL=C.FILIAL AND I.ORCAMENTO=C.ORCAMENTO
LEFT JOIN dbo.SGUSUARIO SG ON SG.MATRICULA=COALESCE(I.USUARIO_ALTERACAO,C.UsuarioInclusao)
LEFT JOIN dbo.CGPESSOA U ON U.PESSOA=SG.Pessoa
OUTER APPLY(SELECT SUM(N.Quantidade) AS quantidade,STRING_AGG(CONVERT(VARCHAR(MAX),N.NumeroSerie),', ') AS series FROM dbo.VDOrcamentoINumeroSerie N WHERE N.Empresa=I.EMPRESA AND N.Filial=I.FILIAL AND N.Orcamento=I.ORCAMENTO AND N.Item=I.ITEM AND N.Sequencia=I.SEQUENCIA AND NULLIF(LTRIM(RTRIM(N.NumeroSerie)),'') IS NOT NULL) S
OUTER APPLY(SELECT CASE WHEN MIN(X.Documento)=MAX(X.Documento) THEN MIN(X.Documento) END AS lote FROM dbo.VDORCAMENTOIORIGEM X JOIN dbo.VDPVendaLoteItem LI ON LI.Lote=X.Documento AND LI.Sequencia=X.SequenciaOrigem AND LI.Item=X.Item AND LI.PedidoSequencial=P.PEDIDOSEQUENCIAL WHERE X.Empresa=C.EMPRESA AND X.Filial=C.FILIAL AND X.Orcamento=C.ORCAMENTO AND X.Sequencia=I.SEQUENCIA AND X.Item=I.ITEM AND X.TipoDocumentoOrigem='L') O
OUTER APPLY(SELECT CASE WHEN COUNT(DISTINCT A.lote)=1 THEN MIN(A.lote) END AS lote FROM #AUD_ITENS A WHERE A.pedido_sequencial=P.PEDIDOSEQUENCIAL AND A.codigo=I.ITEM AND A.lote>0) UNICO
WHERE C.SITUACAO='E' AND C.STATUS_ESTOQUE='E' ORDER BY P.PEDIDOSEQUENCIAL,C.ORCAMENTO,I.SEQUENCIA OPTION(RECOMPILE,MAXDOP 1);
SELECT P.PEDIDOSEQUENCIAL AS pedido_sequencial,COALESCE(LOTEDIRETO.lote,LOTEUNICO.lote,NI.LotePedidoVenda) AS lote,NI.ITEM AS codigo,N.FILIAL AS filial,RTRIM(N.SERIE) AS serie,N.NOTA_FISCAL AS numero,
 NI.QUANTIDADE AS quantidade,CONVERT(VARCHAR(23),CTE.data_envio,126) AS enviado_em,CTE.numero_cte,
 ISNULL(D.quantidade,0) AS quantidade_devolvida
FROM #AUD_PEDIDOS P JOIN dbo.VDNOTAC N ON N.EMPRESA=P.EMPRESA AND N.PEDIDO=P.PEDIDOSEQUENCIAL AND N.ENTRADA_SAIDA='S'
JOIN dbo.VDNOTAI NI ON NI.EMPRESA=N.EMPRESA AND NI.FILIAL=N.FILIAL AND NI.PESSOA=N.PESSOA AND NI.ENTRADA_SAIDA=N.ENTRADA_SAIDA AND NI.NOTA_FISCAL=N.NOTA_FISCAL AND NI.SERIE=N.SERIE
OUTER APPLY(SELECT MIN(A.lote) AS lote FROM #AUD_ITENS A WHERE A.pedido_sequencial=P.PEDIDOSEQUENCIAL AND A.lote=NI.LotePedidoVenda AND A.codigo=NI.ITEM) LOTEDIRETO
OUTER APPLY(SELECT CASE WHEN COUNT(DISTINCT A.lote)=1 THEN MIN(A.lote) END AS lote FROM #AUD_ITENS A WHERE A.pedido_sequencial=P.PEDIDOSEQUENCIAL AND A.codigo=NI.ITEM AND A.lote>0) LOTEUNICO
OUTER APPLY(SELECT MIN(C.DATA_EMISSAO) AS data_envio,MIN(C.NOTA_FISCAL) AS numero_cte FROM dbo.VDNOTADEVOLUCAO X JOIN dbo.VDNOTAC C ON C.EMPRESA=X.Empresa AND C.FILIAL=X.Filial AND C.PESSOA=X.Pessoa AND C.ENTRADA_SAIDA=X.Entrada_Saida AND C.NOTA_FISCAL=X.Nota_Fiscal AND C.SERIE=X.Serie WHERE X.EmpresaDevolucao=N.EMPRESA AND X.FilialDevolucao=N.FILIAL AND X.PessoaDevolucao=N.PESSOA AND X.Entrada_SaidaDevolucao=N.ENTRADA_SAIDA AND X.Nota_FiscalDevolucao=N.NOTA_FISCAL AND X.SerieDevolucao=N.SERIE AND C.ENTRADA_SAIDA='E' AND C.MOVIMENTACAO_FISCAL IN(1353,2353) AND ISNULL(C.FLAG_CANCELADO,'N')<>'S') CTE
OUTER APPLY(SELECT SUM(RI.QUANTIDADE) AS quantidade FROM dbo.VDNOTAC R JOIN dbo.VDNOTAI RI ON RI.EMPRESA=R.EMPRESA AND RI.FILIAL=R.FILIAL AND RI.PESSOA=R.PESSOA AND RI.ENTRADA_SAIDA=R.ENTRADA_SAIDA AND RI.NOTA_FISCAL=R.NOTA_FISCAL AND RI.SERIE=R.SERIE WHERE R.EMPRESA=N.EMPRESA AND R.ENTRADA_SAIDA='E' AND ISNULL(R.FLAG_CANCELADO,'N')<>'S' AND R.MOVIMENTACAO_FISCAL IN(1201,1202,1410,1411,2201,2202,2410,2411) AND RI.ITEM=NI.ITEM AND EXISTS(SELECT 1 FROM dbo.VDNOTADEVOLUCAO X WHERE X.Empresa=R.EMPRESA AND X.Filial=R.FILIAL AND X.Pessoa=R.PESSOA AND X.Entrada_Saida=R.ENTRADA_SAIDA AND X.Nota_Fiscal=R.NOTA_FISCAL AND X.Serie=R.SERIE AND X.EmpresaDevolucao=N.EMPRESA AND X.FilialDevolucao=N.FILIAL AND X.PessoaDevolucao=N.PESSOA AND X.Entrada_SaidaDevolucao=N.ENTRADA_SAIDA AND X.Nota_FiscalDevolucao=N.NOTA_FISCAL AND X.SerieDevolucao=N.SERIE)) D
WHERE ISNULL(N.FLAG_CANCELADO,'N')<>'S' AND N.MOVIMENTACAO_FISCAL NOT IN(5922,6922,5933,6933) AND NI.QUANTIDADE>0 ORDER BY P.PEDIDOSEQUENCIAL,N.FILIAL,N.NOTA_FISCAL,N.SERIE,NI.SEQUENCIA OPTION(RECOMPILE,MAXDOP 1);
SELECT PEDIDOSEQUENCIAL AS pedido_sequencial,STATUS AS status_pedido FROM #AUD_PEDIDOS;
SELECT P.PEDIDOSEQUENCIAL AS pedido_sequencial,I.ITEM AS codigo,I.SEQUENCIA AS sequencia,I.DESCRICAO AS descricao,I.QTDE_PEDIDA AS quantidade_pedida,I.QTDE_ENTREGUE AS quantidade_entregue,ISNULL(I.PRECO_UNITARIO,0)-CASE WHEN I.QTDE_PEDIDA>0 THEN ISNULL(I.VALORDESCONTO,0)/I.QTDE_PEDIDA ELSE 0 END AS valor_unitario FROM #AUD_PEDIDOS P JOIN dbo.VDPVENDAI I ON I.EMPRESA=P.EMPRESA AND I.FILIAL=P.FILIAL AND I.COLECAO=P.COLECAO AND I.PESSOA=P.PESSOA AND I.PEDIDO=P.PEDIDO WHERE I.QTDE_PEDIDA>0;
`;

export async function sincronizarDivergenciasEstoque(empresa:number,forcar=false,pedidos?:number[]){
 const trava=await banco.connect();try{
 const {rows:[lock]}=await trava.query('SELECT pg_try_advisory_lock(hashtextextended($1,0)) AS obtida',['divergencias-estoque-'+empresa]);
 if(!lock.obtida)return null;
 return await executarSincronizacaoDivergencias(empresa,forcar,pedidos);
 }finally{await trava.query('SELECT pg_advisory_unlock(hashtextextended($1,0))',['divergencias-estoque-'+empresa]).catch(()=>{});trava.release();}
}
async function executarSincronizacaoDivergencias(empresa:number,forcar:boolean,pedidos?:number[]){
 const {rows:[controle]}=await banco.query("SELECT atualizado_em,completa_em,atualizado_em>now()-interval '15 minutes' AS recente,completa_em>now()-interval '1 day' AS diaria FROM logistica_expedicao_divergencias_controle WHERE empresa_id=$1",[empresa]);
 if(!forcar&&controle?.recente)return null;
 let {rows:busca}=await banco.query('SELECT pedido_sequencial,dados FROM logistica_expedicao_pedidos_busca WHERE empresa_id=$1 AND ($2::bigint[] IS NULL OR (dados->>\'pedido\')::bigint=ANY($2))',[empresa,pedidos??null]);
 const {rows:entregasInformadas}=await banco.query("SELECT pedido_sequencial,lote,dados->'entrega_informada' AS evidencia FROM logistica_expedicao_divergencias_estoque WHERE empresa_id=$1 AND dados->'entrega_informada' IS NOT NULL AND dados->'entrega_informada'<>'null'::jsonb",[empresa]);
 const a=await abrirDecisIdentificacao(empresa);let avaliados:L[]=[];
 const inicio=new Date(),hora=Number(inicio.toLocaleTimeString('en-GB',{hour:'2-digit',hour12:false,timeZone:'America/Sao_Paulo'}));
 const completa=forcar||!controle||(!controle.diaria&&hora<5);
 try{
  if(!completa&&!pedidos){
   const desde=new Date(new Date(controle.atualizado_em).getTime()-120000);
   const mudancas=await a.pool.request().input('empresa',sql.Int,a.empresa).input('desde',sql.VarChar(23),momento(desde)).query(`SET TRANSACTION ISOLATION LEVEL READ UNCOMMITTED;SET LOCK_TIMEOUT 1000;
    SELECT DISTINCT C.PEDIDO AS pedido_sequencial FROM dbo.VDORCAMENTOC C WHERE C.EMPRESA=@empresa AND C.INSTRUCAO IN(2902,2908) AND (C.DATA_ALTERACAO>=@desde OR C.DataHoraInclusao>=@desde)
    UNION SELECT P.PEDIDOSEQUENCIAL FROM dbo.VDPVENDAC P WHERE P.EMPRESA=@empresa AND (P.DATA_ALTERACAO>=@desde OR P.DATA_INCLUSAO>=@desde)
    UNION SELECT N.PEDIDO FROM dbo.VDNOTAC N WHERE N.EMPRESA=@empresa AND (N.DATA_INCLUSAO>=@desde OR N.DATA_EMISSAO>=@desde) OPTION(RECOMPILE,MAXDOP 1);`);
   const {rows:ativos}=await banco.query('SELECT pedido_sequencial FROM logistica_expedicao_divergencias_estoque WHERE empresa_id=$1 AND ativa',[empresa]);
   const ids=new Set([...mudancas.recordset,...ativos].map(r=>n(r.pedido_sequencial)));
   const {rows:novasCargas}=await banco.query(`SELECT DISTINCT N.numero_pedido FROM logistica_notas_fiscais N JOIN logistica_cargas_notas CN ON CN.nota_id=N.id AND NOT CN.excluido JOIN logistica_cargas C ON C.id=CN.carga_id AND C.empresa_id=N.empresa_id AND NOT C.excluido WHERE N.empresa_id=$1 AND NOT N.excluido AND (C.data_hora_encerramento>=$2 OR EXISTS(SELECT 1 FROM logistica_expedicao_cards MC WHERE MC.empresa_id=N.empresa_id AND MC.pedido=N.numero_pedido AND MC.etapa='EM_CARGA'))`,[empresa,desde]);
   const numeros=new Set(novasCargas.map(c=>n(c.numero_pedido)));
   busca=busca.filter(b=>ids.has(n(b.pedido_sequencial))||numeros.has(n(b.dados.pedido))||momento(b.dados.ultima_alteracao_em)>=momento(desde)||(b.dados.integracoes??[]).some((i:L)=>momento(i.alterado_em||i.incluido_em)>=momento(desde)));
  }
  if(completa&&!pedidos){
   const {recordset:conferencias}=await a.pool.request().input('empresa',sql.Int,a.empresa).query(`SET TRANSACTION ISOLATION LEVEL READ UNCOMMITTED;SET LOCK_TIMEOUT 1000;SELECT DISTINCT C.PEDIDO AS pedido_sequencial FROM dbo.VDORCAMENTOC C JOIN dbo.VDPVENDAC P ON P.EMPRESA=C.EMPRESA AND P.PEDIDOSEQUENCIAL=C.PEDIDO WHERE C.EMPRESA=@empresa AND C.INSTRUCAO IN(2902,2908) AND C.SITUACAO='E' AND C.STATUS_ESTOQUE='E' AND P.DATA_EMISSAO>='20250101' OPTION(RECOMPILE,MAXDOP 1);`);
   const {rows:pendentes}=await banco.query('SELECT pedido_sequencial FROM logistica_expedicao_divergencias_estoque WHERE empresa_id=$1 AND ativa',[empresa]);
   const {rows:avancados}=await banco.query("SELECT DISTINCT (dados->>'pedido_sequencial')::bigint pedido_sequencial FROM logistica_expedicao_cards WHERE empresa_id=$1 AND etapa IN('EM_CARGA','CTE_EMITIDO','ENTREGUE_RETIRADA')",[empresa]);
   const candidatos=new Set([...conferencias,...pendentes,...avancados].map(p=>n(p.pedido_sequencial)));busca=busca.filter(p=>candidatos.has(n(p.pedido_sequencial))||[0.01,0.1].includes(n(p.dados.valor_pedido)));
  }
  const aceitas=await lerIdentificacoesAceitas(empresa,busca.map(p=>Number(p.pedido_sequencial)));
  const dispensados=await produtosSemSerie(empresa,{conexao:a.conexao,empresa:a.empresa});
  const {rows:cargas}=await banco.query(`SELECT N.loja_emitente,N.numero,BTRIM(N.serie) AS serie,MIN(C.data_hora_encerramento) AS enviado_em,MIN(C.data_carga) AS alocado_em FROM logistica_notas_fiscais N JOIN logistica_cargas_notas CN ON CN.nota_id=N.id AND NOT CN.excluido AND NOT COALESCE(CN.bloqueada,false) JOIN logistica_cargas C ON C.id=CN.carga_id AND C.empresa_id=N.empresa_id AND NOT C.excluido WHERE N.empresa_id=$1 AND NOT N.excluido AND UPPER(COALESCE(N.situacao_documento,'')) NOT LIKE 'CANCEL%' GROUP BY N.loja_emitente,N.numero,BTRIM(N.serie)`,[empresa]);
  const cargasPorNota=new Map(cargas.map(c=>[[c.loja_emitente,c.serie,c.numero].join(':'),{enviado_em:c.enviado_em?momento(c.enviado_em):null,alocado_em:momento(c.alocado_em)}]));
  const {rows:regularizacoes}=await banco.query(`SELECT pedido_sequencial,evidencia FROM (SELECT DISTINCT ON(identidade) pedido_sequencial,evidencia,situacao FROM logistica_regularizacoes_fluxo WHERE empresa_id=$1 ORDER BY identidade,id DESC) R WHERE situacao='ATIVA'`,[empresa]);
  const regsPorPedido=new Map<number,L[]>();for(const r of regularizacoes){const k=n(r.pedido_sequencial);regsPorPedido.set(k,[...(regsPorPedido.get(k)??[]),r.evidencia]);}
  const consultar=async(grupo:L[]):Promise<sql.IResult<any>>=>{
   const xml='<p>'+grupo.map(p=>'<i id="'+Number(p.pedido_sequencial)+'"/>').join('')+'</p>';
   const req=a.pool.request().input('empresa',sql.Int,a.empresa).input('pedidos',sql.NVarChar(sql.MAX),xml),timer=setTimeout(()=>req.cancel(),25000);
   try{return await req.query(consultaDivergenciasEstoque);}catch(e){clearTimeout(timer);const erro=e as {code?:string;message?:string};if(grupo.length<2||!(/cancel|timeout|timed out/i.test(erro.message??'')||['ECANCEL','ETIMEOUT'].includes(erro.code??'')))throw e;
    const meio=Math.ceil(grupo.length/2),um=await consultar(grupo.slice(0,meio)),dois=await consultar(grupo.slice(meio));
    return {...um,recordsets:(um.recordsets as any[]).map((s,i)=>[...s,...((dois.recordsets as any[])[i]??[])])} as sql.IResult<any>;
   }finally{clearTimeout(timer);}
  };
  // Lotes pequenos limitam duração e memória; nenhuma consulta é feita ao abrir filtros.
  for(let pos=0;pos<busca.length;pos+=300){
   if(busca.length>300&&pos%3000===0)console.info('CONCILIACAO_ESTOQUE_PROGRESSO',pos,busca.length);
   const grupo=busca.slice(pos,pos+300),r=await consultar(grupo);
   const sets=r.recordsets as sql.IRecordSet<any>[];
   const agrupar=(linhas:L[])=>{const m=new Map<number,L[]>();for(const l of linhas){const k=n(l.pedido_sequencial);m.set(k,[...(m.get(k)??[]),l]);}return m;};
   const itens=agrupar(sets[0]??[]),mov=agrupar(aplicarIdentificacoesAceitas(sets[1]??[],aceitas).map(anotarMovimentoConferenciaDecis)),notas=agrupar(sets[2]??[]);
   for(const ns of notas.values())for(const f of ns){const carga=cargasPorNota.get([f.filial,String(f.serie).trim(),f.numero].join(':'));if(carga){f.carga_alocada_em=carga.alocado_em;if(carga.enviado_em&&(!f.enviado_em||carga.enviado_em<f.enviado_em))f.enviado_em=carga.enviado_em;}}
   const status=new Map((sets[3]??[]).map(s=>[n(s.pedido_sequencial),s.status_pedido]));
   for(const p of grupo)avaliados.push(...avaliarDivergenciasEstoque({...p.dados,itens_pedido:(sets[4]??[]).filter(i=>n(i.pedido_sequencial)===n(p.pedido_sequencial)),entregas_informadas:entregasInformadas.filter(e=>n(e.pedido_sequencial)===n(p.pedido_sequencial)),regularizacoes_estoque:regsPorPedido.get(n(p.pedido_sequencial))??[],status_pedido:status.get(n(p.pedido_sequencial))??p.dados.status_pedido,pedido_sequencial:n(p.pedido_sequencial)},itens.get(n(p.pedido_sequencial))??[],mov.get(n(p.pedido_sequencial))??[],notas.get(n(p.pedido_sequencial))??[],dispensados));
  }
 }finally{await a.pool.close();}
 const c=await banco.connect();try{
  await c.query('BEGIN');await c.query("SET LOCAL lock_timeout='2s'");
  await c.query('CREATE TEMP TABLE aud_nova(pedido_sequencial bigint,lote bigint,dados jsonb,PRIMARY KEY(pedido_sequencial,lote)) ON COMMIT DROP');
  for(let i=0;i<avaliados.length;i+=300)await c.query("INSERT INTO aud_nova SELECT (D->>'pedido_sequencial')::bigint,COALESCE((D->>'lote')::bigint,0),D FROM jsonb_array_elements($1::jsonb) D",[JSON.stringify(avaliados.slice(i,i+300))]);
  await c.query(`INSERT INTO logistica_expedicao_divergencias_eventos(empresa_id,pedido_sequencial,lote,anterior,atual) SELECT $1,N.pedido_sequencial,N.lote,A.dados,N.dados FROM aud_nova N LEFT JOIN logistica_expedicao_divergencias_estoque A ON A.empresa_id=$1 AND A.pedido_sequencial=N.pedido_sequencial AND A.lote=N.lote WHERE A.dados IS DISTINCT FROM N.dados AND (N.dados->>'ativa'='true' OR A.ativa OR N.dados->>'ocorrencia_historica'='true')`,[empresa]);
  await c.query(`INSERT INTO logistica_expedicao_divergencias_estoque SELECT $1,N.pedido_sequencial,N.lote,(N.dados->>'pedido')::bigint,(N.dados->>'ativa')::boolean,N.dados,clock_timestamp() FROM aud_nova N WHERE N.dados->>'ativa'='true' OR N.dados->>'ocorrencia_historica'='true' OR EXISTS(SELECT 1 FROM logistica_expedicao_divergencias_estoque A WHERE A.empresa_id=$1 AND A.pedido_sequencial=N.pedido_sequencial AND A.lote=N.lote) ON CONFLICT(empresa_id,pedido_sequencial,lote) DO UPDATE SET ativa=excluded.ativa,dados=excluded.dados,verificado_em=excluded.verificado_em`,[empresa]);
  await c.query(`INSERT INTO logistica_expedicao_passagens_busca(empresa_id,pedido_sequencial,lote,etapa) SELECT $1,pedido_sequencial,lote,'PENDENCIAS_ESTOQUE' FROM aud_nova WHERE dados->>'ativa'='true' ON CONFLICT DO NOTHING`,[empresa]);
  // Pedidos cancelados/sem itens físicos deixam a pendência ativa na mesma conciliação bem-sucedida.
  const chaves=new Set(avaliados.map(d=>d.pedido_sequencial+':'+(d.lote??0)));
  const {rows:anteriores}=await c.query('SELECT pedido_sequencial,lote,dados FROM logistica_expedicao_divergencias_estoque WHERE empresa_id=$1 AND ativa AND pedido_sequencial=ANY($2::bigint[])',[empresa,busca.map(p=>n(p.pedido_sequencial))]);
  for(const v of anteriores)if(!chaves.has(v.pedido_sequencial+':'+v.lote)){const atual={...v.dados,ativa:false,regularizado:true,motivos:[],etiquetas:[]};await c.query('UPDATE logistica_expedicao_divergencias_estoque SET ativa=false,dados=$4,verificado_em=clock_timestamp() WHERE empresa_id=$1 AND pedido_sequencial=$2 AND lote=$3',[empresa,v.pedido_sequencial,v.lote,atual]);await c.query('INSERT INTO logistica_expedicao_divergencias_eventos(empresa_id,pedido_sequencial,lote,anterior,atual) VALUES($1,$2,$3,$4,$5)',[empresa,v.pedido_sequencial,v.lote,v.dados,atual]);}
  await c.query(`INSERT INTO logistica_expedicao_sincronizacoes(empresa_id,etapa,versao,atualizado_em,totais) SELECT $1,'PENDENCIAS_ESTOQUE',versao,clock_timestamp(),'{}'::jsonb FROM logistica_expedicao_sincronizacoes WHERE empresa_id=$1 AND etapa='EM_APROVACAO' ON CONFLICT(empresa_id,etapa) DO UPDATE SET versao=excluded.versao,atualizado_em=excluded.atualizado_em,ultima_tentativa_em=excluded.atualizado_em`,[empresa]);
  await salvarConferenciasProcessadas(c,empresa,avaliados,busca.map(p=>n(p.pedido_sequencial)));
  if(!pedidos)await c.query('INSERT INTO logistica_expedicao_divergencias_controle VALUES($1,$2,$3) ON CONFLICT(empresa_id) DO UPDATE SET atualizado_em=excluded.atualizado_em,completa_em=excluded.completa_em',[empresa,inicio,completa?inicio:controle.completa_em]);
  await c.query('COMMIT');return {avaliados:avaliados.length,pendencias:avaliados.filter(a=>a.ativa).length};
 }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
}

export const sqlCardsDivergenciasEstoque=`, cards_divergentes AS (
 SELECT A.empresa_id,'PENDENCIAS_ESTOQUE'::text AS etapa,'DIVERGENCIA:'||A.pedido_sequencial||':'||A.lote AS id,A.pedido,NULLIF(A.lote,0) AS lote,
  B.dados||COALESCE(C.dados,'{}'::jsonb)||jsonb_build_object('id','DIVERGENCIA:'||A.pedido_sequencial||':'||A.lote,
   'pedido',A.pedido,'pedido_sequencial',A.pedido_sequencial,'lote',NULLIF(A.lote,0),'etapa','PENDENCIAS_ESTOQUE','divergencia_estoque',true,
   'consulta_pedido',CASE WHEN A.lote=0 THEN '1' ELSE '0' END,'servico_documento','','regularizacao_documento','','servico',false,'etapa_origem',C.dados->'etapa','valor',COALESCE(A.dados->'valor',C.dados->'valor'),'quantidade',A.dados->'quantidade',
   'itens',jsonb_array_length(A.dados->'itens'),'cubagem',COALESCE(C.dados->'cubagem','0'::jsonb),
   'etiquetas',COALESCE(NULLIF(C.dados->'etiquetas','null'::jsonb),'[]'::jsonb)||(A.dados->'etiquetas'),'entrou_em',A.dados->'ocorreu_em',
   'identificacao_lote',CASE WHEN A.lote=0 THEN 'Pendência do pedido' ELSE 'Lote '||A.lote END,
   'divergencias_resumo',jsonb_build_object('conferida',A.dados->'quantidade_conferida','esperada',A.dados->'quantidade','faltante',A.dados->'quantidade_faltante')) AS dados,
  A.verificado_em AS dados_atualizados_em,0 AS ordem
 FROM logistica_expedicao_divergencias_estoque A JOIN logistica_expedicao_pedidos_busca B ON B.empresa_id=A.empresa_id AND B.pedido_sequencial=A.pedido_sequencial
 LEFT JOIN LATERAL(SELECT C.dados FROM logistica_expedicao_cards C WHERE C.empresa_id=A.empresa_id AND C.pedido=A.pedido AND (C.dados->>'pedido_sequencial')::bigint=A.pedido_sequencial AND (A.lote=0 OR C.lote=A.lote) AND C.etapa NOT IN('AGUARDANDO_NFSE','NFSE_EMITIDA','NF_VENDA_FUTURA') ORDER BY C.dados_atualizados_em DESC LIMIT 1) C ON true
 WHERE A.empresa_id=$1 AND A.ativa AND $2='PENDENCIAS_ESTOQUE' AND (A.dados->'motivos' @> '["TROCA_SEM_NUMERO_SERIE"]'::jsonb OR NOT EXISTS(SELECT 1 FROM logistica_expedicao_cards RET WHERE RET.empresa_id=A.empresa_id AND RET.pedido=A.pedido AND RET.lote IS NOT DISTINCT FROM NULLIF(A.lote,0) AND RET.etapa IN('AGUARDANDO_RETORNO','AGUARDANDO_CANCELAMENTO_DEVOLUCAO')))
), cards_base AS (
 SELECT C.empresa_id,C.etapa,C.id,C.pedido,C.lote,
  C.dados||CASE WHEN ALERTA.etiquetas IS NOT NULL THEN jsonb_build_object('pendencia_estoque',true,'etiquetas',COALESCE(C.dados->'etiquetas','[]'::jsonb)||ALERTA.etiquetas) ELSE '{}'::jsonb END AS dados,
  C.dados_atualizados_em,C.ordem FROM cards_originais C
  LEFT JOIN LATERAL(
   SELECT jsonb_agg(DISTINCT E.etiqueta) etiquetas
   FROM logistica_expedicao_divergencias_estoque A CROSS JOIN LATERAL jsonb_array_elements(COALESCE(A.dados->'etiquetas','[]'::jsonb)) E(etiqueta)
   WHERE C.etapa IN('AGUARDANDO_SEPARACAO','EM_SEPARACAO','EM_CARGA') AND A.empresa_id=C.empresa_id AND A.ativa
    AND A.pedido_sequencial=(C.dados->>'pedido_sequencial')::bigint AND (A.lote=0 OR A.lote=C.lote)
  ) ALERTA ON true
  WHERE (C.etapa IN('AGUARDANDO_SEPARACAO','EM_SEPARACAO','EM_CARGA','AGUARDANDO_NFSE','NFSE_EMITIDA','NF_VENDA_FUTURA','DEVOLUCAO','AGUARDANDO_RETORNO','AGUARDANDO_CANCELAMENTO_DEVOLUCAO') OR NOT EXISTS(
  SELECT 1 FROM logistica_expedicao_divergencias_estoque A WHERE A.empresa_id=C.empresa_id AND A.ativa AND A.pedido_sequencial=(C.dados->>'pedido_sequencial')::bigint AND (A.lote=0 OR A.lote=C.lote)))
 AND (C.etapa NOT IN('AGUARDANDO_SEPARACAO','EM_SEPARACAO','AGUARDANDO_RETIRADA','CTE_EMITIDO','ENTREGUE_RETIRADA') OR NOT EXISTS(SELECT 1 FROM logistica_expedicao_cards RET WHERE RET.empresa_id=C.empresa_id AND RET.pedido=C.pedido AND RET.lote IS NOT DISTINCT FROM C.lote AND RET.etapa IN('AGUARDANDO_RETORNO','AGUARDANDO_CANCELAMENTO_DEVOLUCAO')))
 AND (C.etapa IN('EM_CARGA','AGUARDANDO_NFSE','NFSE_EMITIDA','NF_VENDA_FUTURA') OR NOT EXISTS(SELECT 1 FROM logistica_expedicao_divergencias_estoque A WHERE A.empresa_id=C.empresa_id AND A.ativa
  AND A.pedido_sequencial=(C.dados->>'pedido_sequencial')::bigint AND (A.lote=0 OR A.lote=C.lote)
  AND (A.dados->'motivos' @> '["TROCA_SEM_NUMERO_SERIE"]'::jsonb OR (C.etapa NOT IN('AGUARDANDO_RETORNO','AGUARDANDO_CANCELAMENTO_DEVOLUCAO') AND (A.dados->'motivos' @> '["CONFERENCIA_ACIMA_PEDIDO"]'::jsonb OR A.dados->'motivos' @> '["CONFERENCIA_SEM_VINCULO_LOTE"]'::jsonb OR (A.dados->>'enviado_em' IS NOT NULL AND (A.dados->'motivos' @> '["ENVIO_CONFERENCIA_INCOMPLETA"]'::jsonb OR A.dados->'motivos' @> '["ESTORNO_SEM_REGULARIZACAO"]'::jsonb))))))
 )
 UNION ALL SELECT * FROM cards_divergentes
)`;

export async function enriquecerDivergenciasDetalhe(empresa:number,base:L,d:L){
 const {rows:todos}=await banco.query("SELECT dados,verificado_em FROM logistica_expedicao_divergencias_estoque WHERE empresa_id=$1 AND pedido_sequencial=$2 AND (ativa OR dados->>'ocorrencia_historica'='true' OR dados->'entrega_informada'<>'null'::jsonb) ORDER BY lote",[empresa,base.pedido.pedido_sequencial]);
 const rows=todos.filter(r=>d.lote==null||[0,n(d.lote)].includes(n(r.dados.lote)));
 base.lotes_relacionados=(base.lotes_relacionados??[]).map((l:L)=>{const a=todos.find(r=>n(r.dados.lote)===n(l.lote))?.dados;return a?{...l,pendencia_estoque:!!a.ativa,conferencia_sem_vinculo:a.motivos?.includes('CONFERENCIA_SEM_VINCULO_LOTE'),etapa:a.ativa&&(!String(l.etapa??'').startsWith('Aguardando Retorno')&&!String(l.etapa??'').startsWith('Aguardando Cancelamento')||a.motivos?.includes('TROCA_SEM_NUMERO_SERIE'))?'Problemas de estoque':l.etapa,situacao_logistica:a.situacao_logistica,conferencia_resumo:{conferida:a.quantidade_conferida,esperada:a.quantidade,faltante:a.quantidade_faltante}}:l;});
 base.situacao_logistica=rows.find(r=>r.dados.situacao_logistica)?.dados.situacao_logistica;
 base.divergencias_estoque=rows.map(r=>({...r.dados,verificado_em:r.verificado_em}));
 base.divergencias_estoque_pedido=todos.filter(r=>r.dados.ativa).map(r=>({...r.dados,verificado_em:r.verificado_em}));
 const {rows:outrosRetornos}=await banco.query("SELECT DISTINCT ON(etapa,lote) dados FROM logistica_expedicao_cards WHERE empresa_id=$1 AND pedido=$3 AND (dados->>'pedido_sequencial')::bigint=$2 AND etapa IN('AGUARDANDO_RETORNO','AGUARDANDO_CANCELAMENTO_DEVOLUCAO') ORDER BY etapa,lote,dados_atualizados_em DESC",[empresa,base.pedido.pedido_sequencial,base.pedido.pedido]);
 base.alertas_outros_lotes=outrosRetornos.map(r=>r.dados).filter(l=>String(l.lote??'')!==String(d.lote??''));
 const {rows:eventos}=await banco.query('SELECT atual,registrado_em FROM logistica_expedicao_divergencias_eventos WHERE empresa_id=$1 AND pedido_sequencial=$2 AND ($3::bigint IS NULL OR lote IN(0,$3)) ORDER BY id DESC LIMIT 20',[empresa,base.pedido.pedido_sequencial,d.lote??null]);
 base.historico=[...(base.historico??[]),...eventos.map(e=>({descricao:e.atual.ativa?'Pendência de estoque identificada':'Pendência de estoque regularizada',ocorreu_em:e.registrado_em,origem:'CONTROL S HUB',usuario:'Conciliação automática',escopo:e.atual.lote?'LOTE':'PEDIDO',lote:e.atual.lote,observacao:[...(e.atual.etiquetas??[]),'Conferência comprovada: '+e.atual.quantidade_conferida+' / '+e.atual.quantidade].join(' · ')}))];
 for(const r of rows.filter(r=>r.dados.ativa))base.etiquetas=[...new Set([...(base.etiquetas??[]),...r.dados.etiquetas])];
 if(base.etapa_atual!=='Em carga'&&rows.some(r=>r.dados.ativa)&&(!base.devolucao?.ativa||rows.some(r=>r.dados.motivos?.includes('TROCA_SEM_NUMERO_SERIE'))))base.etapa_atual='Problemas de estoque';
 const original=base.lotes_relacionados?.find((l:L)=>n(l.lote)===n(d.lote));
 if(base.devolucao?.ativa&&original){base.estagio_decis=original.estagio_minimo===451?'Em separação':original.estagio_minimo===501?'Equipamento Conferido':null;base.retorno_resumo={pendente:(base.devolucao.produtos??[]).reduce((q:number,p:L)=>q+n(p.quantidade_pendente),0),produtos:base.devolucao.produtos??[],outros_lotes:(base.lotes_relacionados??[]).filter((l:L)=>n(l.lote)!==n(d.lote)).map((l:L)=>({lote:l.lote,etapa:l.etapa,quantidade:l.quantidade}))};}
 return base;
}
