import {ampliarBuscaPedidoEcommerce} from './filtrosAdicionaisExpedicao.js';
import {visibilidadeSeparacaoWorkflow} from './visibilidadeSeparacaoWorkflow.js';
import {filtrosDaAbaSeparacao} from './escopoFiltrosSeparacao.js';
import {limitarRequestDecis} from './limiteConsultaDecis.js';
import {vinculoProdutoPorPosicao} from './posicoesFluxo.js';
import {sqlPrecoLiquidoPedido} from './valoresPedidoExpedicao.js';
import {filtrarFretePendenteSql} from './fretePendenteExpedicao.js';
import {aplicarTipoPedidoExpedicao} from './tipoPedidoExpedicao.js';
import {sqlEntregasIntegracaoExpedicao} from './entregasIntegracaoExpedicao.js';
import {sqlDevolucoesFiscais} from './devolucoesFiscaisSql.js';
import {regularizacoesFluxo,regularizacoesPainelExpedicao,xmlRegularizacoesFluxo} from './regularizacaoFluxo.js';
import {sqlTabelaRegularizacoes} from './regularizacaoFluxoSql.js';
import {cacheConsultaSeparacao} from './cacheConsultaSeparacao.js';
import {comVagaLeituraExpedicao} from './filaLeiturasExpedicao.js';
import {sqlLoteComNotaCancelada} from './encerramentosExpedicaoSql.js';
import sql from 'mssql';
import {z} from 'zod';
import {abrirDecisIdentificacao} from './identificacaoDecis.js';
import {sqlCodigoMarketplaceExpedicao,sqlFiltroMarketplaceExpedicao,sqlFiltroPedidoExpedicao,literalLikeExpedicao} from './filtrosAdicionaisExpedicao.js';
import {banco} from '../../banco/conexao.js';
import {sqlMdfeNaoCancelado} from './regrasVinculoMdfe.js';
import type {PoolClient} from 'pg';

const vazio=(v:unknown)=>v===''||v===undefined?null:v;
const codigo=z.preprocess(vazio,z.coerce.number().int().positive().max(2147483647).nullable().default(null));
const data=z.preprocess(vazio,z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().default(null));
const lista=z.string().max(1200).default('').refine(v=>!v||v.split(',').length<=100&&v.split(',').every(c=>/^[1-9]\d*$/.test(c)&&Number(c)<=2147483647),'Seleção inválida.');
export const filtrosSeparacao=z.preprocess(v=>v&&typeof v==='object'&&!Array.isArray(v)?filtrosDaAbaSeparacao(v as Record<string,any>,String((v as any).aba??'AGUARDANDO')):v,z.object({
  atualizar:z.enum(['0','1']).default('0'),aba:z.enum(['AGUARDANDO','EM_SEPARACAO']).default('AGUARDANDO'),pedido:codigo,
  data_inicial:data,data_final:data,fluxo_inicial:data,fluxo_final:data,separacao_inicial:data,separacao_final:data,coleta_inicial:data,coleta_final:data,origem_separacao:z.enum(['','HUB','DECIS']).default(''),separador:z.string().trim().max(120).transform(v=>v.toUpperCase()).default(''),cliente:z.string().trim().max(120).default(''),
  produto:z.string().trim().max(160).default(''),vendedor:z.string().trim().max(120).default(''),departamentos:lista,transportadoras:lista,
  pagina:z.coerce.number().int().min(0).max(10000).default(0)
}).refine(v=>!v.fluxo_inicial||!v.fluxo_final||v.fluxo_inicial<=v.fluxo_final,'Confira o período de liberação do lote.').refine(v=>!v.coleta_inicial||!v.coleta_final||v.coleta_inicial<=v.coleta_final,'Confira o período da coleta.').refine(v=>!v.data_inicial||!v.data_final||v.data_inicial<=v.data_final,'Confira o período do pedido.').refine(v=>!v.separacao_inicial||!v.separacao_final||v.separacao_inicial<=v.separacao_final,'Confira o período da separação.'));
export type ItemSeparacao=Record<string,any>;
export type PedidoSeparacao=Record<string,any>&{pedido_sequencial:number;itens:ItemSeparacao[]};

const cacheNotas=new Map<number,{expira:number;valor:Promise<string>}>();
export async function notasAvancadasSeparacao(empresa:number,cliente:PoolClient|typeof banco=banco,forcar=false){
  const salvo=cacheNotas.get(empresa);if(!forcar&&salvo&&salvo.expira>Date.now())return salvo.valor;
  const valor=(async()=>{
    const {rows}=await cliente.query(`WITH VINCULADAS AS (
      SELECT CN.nota_id FROM logistica_cargas_notas CN JOIN logistica_cargas C ON C.id=CN.carga_id
        WHERE C.empresa_id=$1 AND NOT C.excluido AND NOT CN.excluido AND NOT COALESCE(CN.bloqueada,FALSE)
      UNION SELECT MN.nota_id FROM logistica_mdfe_notas MN JOIN logistica_mdfes M ON M.id=MN.mdfe_id
        WHERE M.empresa_id=$1 AND NOT M.excluido AND NOT MN.excluido AND ${sqlMdfeNaoCancelado('M')}
      UNION SELECT EN.nota_id FROM logistica_edi_notas EN JOIN logistica_edis_transportadora E ON E.id=EN.edi_id
        WHERE E.empresa_id=$1 AND NOT E.excluido AND NOT EN.excluido AND EN.ativo AND UPPER(COALESCE(E.status,'')) NOT LIKE 'CANCEL%'
    ) SELECT DISTINCT N.loja_emitente AS filial,BTRIM(N.serie) AS serie,N.numero
      FROM VINCULADAS V JOIN logistica_notas_fiscais N ON N.id=V.nota_id
      WHERE N.empresa_id=$1 AND NOT N.excluido AND N.loja_emitente ~ '^[0-9]{1,8}$'
        AND UPPER(COALESCE(N.situacao_documento,'')) NOT LIKE 'CANCEL%'`,[empresa]);
    const esc=(v:unknown)=>String(v??'').replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
    return '<notas>'+rows.map(n=>`<n filial="${esc(n.filial)}" serie="${esc(n.serie)}" numero="${esc(n.numero)}"/>`).join('')+'</notas>';
  })().catch(e=>{cacheNotas.delete(empresa);throw e;});
  if(!forcar)cacheNotas.set(empresa,{expira:Date.now()+5000,valor});return valor;
}

export const consultaSeparacao=`SET NOCOUNT ON;
${sqlTabelaRegularizacoes('#SEP_REGULARIZACOES')}
DECLARE @selecionados_xml XML=TRY_CAST(@selecionados AS XML);
DECLARE @separadores_xml XML=TRY_CAST(@ids_separador AS XML);
DECLARE @avancadas_xml XML=TRY_CAST(@notas_avancadas AS XML);
SELECT N.value('@filial','INT') AS filial,N.value('@serie','VARCHAR(60)') AS serie,N.value('@numero','VARCHAR(60)') AS numero
INTO #SEP_NOTAS_AVANCADAS FROM @avancadas_xml.nodes('/notas/n') X(N);
CREATE INDEX IX_SEP_NOTAS_AVANCADAS ON #SEP_NOTAS_AVANCADAS(filial,serie,numero);
SELECT X.N.value('@id','INT') AS id INTO #SEP_IDS FROM @selecionados_xml.nodes('/pedidos/p') X(N);
CREATE UNIQUE CLUSTERED INDEX IX_SEP_IDS ON #SEP_IDS(id);
SELECT P.EMPRESA,P.FILIAL,P.COLECAO,P.PESSOA,P.PEDIDO,P.PEDIDOSEQUENCIAL,P.DATA_EMISSAO,
  P.TRANSPORTADORA AS transportadora_codigo,P.FilialEstoque,P.CidadeObra,P.UFObra,
  RTRIM(C.NOME) AS cliente,RTRIM(V.NOME) AS vendedor,RTRIM(D.DESCRICAO) AS departamento,
  RTRIM(T.NOME) AS transportadora_nome
INTO #SEP_PEDIDOS
FROM dbo.VDPVENDAC P
LEFT JOIN dbo.CGPESSOA C ON C.PESSOA=P.PESSOA
LEFT JOIN dbo.CGPESSOA V ON V.PESSOA=P.VENDEDOR
LEFT JOIN dbo.CGPESSOA T ON T.PESSOA=P.TRANSPORTADORA
LEFT JOIN dbo.CGDEPTO D ON D.EMPRESA=P.EMPRESA AND D.DEPARTAMENTO=P.DEPARTAMENTOVENDEDOR
WHERE P.EMPRESA=@empresa_contexto AND P.DATA_EMISSAO>=CONVERT(DATE,'20250101',112) AND P.STATUS NOT LIKE 'C%'
  AND EXISTS(
    SELECT 1 FROM dbo.VDPVendaLoteItem CAND
    JOIN dbo.VDPVENDALOTE LC ON LC.Lote=CAND.Lote AND (LC.Empresa=P.EMPRESA OR (P.EMPRESA=1 AND LC.Empresa IS NULL AND (@aba='AGUARDANDO' OR ((LC.FlagOperacao IN(0,2) OR LC.FlagOperacao IS NULL) AND EXISTS(SELECT 1 FROM dbo.VDPVENDAI PN WHERE PN.EMPRESA=P.EMPRESA AND PN.FILIAL=P.FILIAL AND PN.COLECAO=P.COLECAO AND PN.PESSOA=P.PESSOA AND PN.PEDIDO=P.PEDIDO AND PN.SEQUENCIA=CAND.SequenciaItem AND ${vinculoProdutoPorPosicao('CAND','PN')} AND PN.QTDE_PEDIDA>ISNULL(PN.QTDE_ENTREGUE,0)))))) AND LC.Situacao=1
    LEFT JOIN dbo.VDPVENDAI ATUAL ON ATUAL.EMPRESA=P.EMPRESA AND ATUAL.FILIAL=P.FILIAL AND ATUAL.COLECAO=P.COLECAO AND ATUAL.PESSOA=P.PESSOA AND ATUAL.PEDIDO=P.PEDIDO AND ATUAL.SEQUENCIA=CAND.SequenciaItem AND ${vinculoProdutoPorPosicao('CAND','ATUAL')}
    WHERE CAND.PedidoSequencial=P.PEDIDOSEQUENCIAL AND (
      (@detalhar=0 AND @aba='EM_SEPARACAO' AND ATUAL.FlagEstagio=451 AND CAND.Quantidade>=0)
      OR (CAND.Quantidade>0 AND ((@aba='AGUARDANDO' AND NOT(LC.FlagOperacao=2 AND CAND.FlagSituacao IN(251,261,262)) AND CAND.FlagSituacao<>451 AND COALESCE(ATUAL.FlagEstagio,CAND.FlagSituacao) IN(301,351,352,401)) OR (@aba='EM_SEPARACAO' AND CAND.FlagSituacao=451)))
    )
  )
  AND (@detalhar=0 OR EXISTS(SELECT 1 FROM #SEP_IDS X WHERE X.id=P.PEDIDOSEQUENCIAL))
  AND (@pedido IS NULL OR P.PEDIDO=@pedido)
  AND (@filtrar_separador=0 OR EXISTS(SELECT 1 FROM @separadores_xml.nodes('/pedidos/p') X(N) WHERE X.N.value('@id','INT')=P.PEDIDOSEQUENCIAL))
  AND (@data_inicial IS NULL OR P.DATA_EMISSAO>=@data_inicial)
  AND (@data_final IS NULL OR P.DATA_EMISSAO<DATEADD(DAY,1,@data_final))
  AND (@cliente='' OR CONVERT(VARCHAR(20),P.PESSOA)=@cliente OR C.NOME COLLATE Latin1_General_CI_AI LIKE @cliente_like)
  AND (@vendedor='' OR CONVERT(VARCHAR(20),P.VENDEDOR)=@vendedor OR V.NOME COLLATE Latin1_General_CI_AI LIKE @vendedor_like)
  AND (@departamentos='' OR CHARINDEX(','+CONVERT(VARCHAR(12),P.DEPARTAMENTOVENDEDOR)+',',','+@departamentos+',')>0)
  AND (@transportadoras='' OR CHARINDEX(','+CONVERT(VARCHAR(12),P.TRANSPORTADORA)+',',','+@transportadoras+',')>0)
OPTION(RECOMPILE);
CREATE UNIQUE CLUSTERED INDEX IX_SEP_PEDIDOS ON #SEP_PEDIDOS(PEDIDOSEQUENCIAL);
SELECT N.* INTO #SEP_NOTAS_CANDIDATAS FROM #SEP_PEDIDOS P INNER LOOP JOIN dbo.VDNOTAC N ON N.EMPRESA=P.EMPRESA AND N.PEDIDO=P.PEDIDOSEQUENCIAL;
CREATE INDEX IX_SEP_NOTAS_CANDIDATAS ON #SEP_NOTAS_CANDIDATAS(EMPRESA,PEDIDO,ENTRADA_SAIDA,FLAG_CANCELADO);
SELECT A.* INTO #SEP_CANDIDATOS FROM #SEP_PEDIDOS P JOIN dbo.VDPVendaLoteItem A ON A.PedidoSequencial=P.PEDIDOSEQUENCIAL
LEFT JOIN dbo.VDPVENDAI ATUAL ON ATUAL.EMPRESA=P.EMPRESA AND ATUAL.FILIAL=P.FILIAL AND ATUAL.COLECAO=P.COLECAO AND ATUAL.PESSOA=P.PESSOA AND ATUAL.PEDIDO=P.PEDIDO AND ATUAL.SEQUENCIA=A.SequenciaItem AND ${vinculoProdutoPorPosicao('A','ATUAL')}
WHERE (@detalhar=0 AND @aba='EM_SEPARACAO' AND A.Quantidade>=0 AND ATUAL.FlagEstagio=451)
  OR (A.Quantidade>0 AND ((@aba='AGUARDANDO' AND A.FlagSituacao<>451 AND COALESCE(ATUAL.FlagEstagio,A.FlagSituacao) IN(301,351,352,401)) OR (@aba='EM_SEPARACAO' AND A.FlagSituacao=451)));
CREATE CLUSTERED INDEX IX_SEP_CANDIDATOS ON #SEP_CANDIDATOS(PedidoSequencial,Lote,Sequencia);


SELECT P.PEDIDOSEQUENCIAL,A.Lote,A.Sequencia,A.SequenciaItem,A.Item,I.ITEM AS item_atual,
  CAST(A.Quantidade AS DECIMAL(28,6)) AS quantidade_lote,
  CAST(A.Quantidade-ISNULL(R.quantidade,0)-ISNULL(REG_FIM.quantidade,0) AS DECIMAL(28,6)) AS quantidade,
  A.FlagSituacao AS estagio,I.FlagEstagio AS estagio_item,CASE WHEN I.QTDE_PEDIDA>ISNULL(I.QTDE_ENTREGUE,0) THEN 1 ELSE 0 END AS tem_entrega_pendente,
  CONVERT(VARCHAR(23),A.DataHoraAlteracao,126) AS alterado_em,
  H.FlagEstagioAnterior AS origem_historico,
  H.DataHoraInclusao AS entrada_separacao,
  H.Observacao AS observacao_entrada,
  COALESCE(NULLIF(I.FilialEstoque,0),NULLIF(P.FilialEstoque,0),P.FILIAL) AS filial_estoque
INTO #SEP_BASE
FROM #SEP_PEDIDOS P
JOIN #SEP_CANDIDATOS A ON A.PedidoSequencial=P.PEDIDOSEQUENCIAL
JOIN dbo.VDPVENDALOTE L ON L.Lote=A.Lote AND (L.Empresa=P.EMPRESA OR (P.EMPRESA=1 AND L.Empresa IS NULL AND (@aba='AGUARDANDO' OR ((L.FlagOperacao IN(0,2) OR L.FlagOperacao IS NULL) AND EXISTS(SELECT 1 FROM dbo.VDPVENDAI PN WHERE PN.EMPRESA=P.EMPRESA AND PN.FILIAL=P.FILIAL AND PN.COLECAO=P.COLECAO AND PN.PESSOA=P.PESSOA AND PN.PEDIDO=P.PEDIDO AND PN.SEQUENCIA=A.SequenciaItem AND ${vinculoProdutoPorPosicao('A','PN')} AND PN.QTDE_PEDIDA>ISNULL(PN.QTDE_ENTREGUE,0)))))) AND L.Situacao=1
 AND (@fluxo_inicial IS NULL OR L.DataHoraInclusao>=@fluxo_inicial) AND (@fluxo_final IS NULL OR L.DataHoraInclusao<DATEADD(DAY,1,@fluxo_final))
JOIN dbo.VDPVENDAI I ON I.EMPRESA=P.EMPRESA AND I.FILIAL=P.FILIAL AND I.COLECAO=P.COLECAO
  AND I.PESSOA=P.PESSOA AND I.PEDIDO=P.PEDIDO AND I.SEQUENCIA=A.SequenciaItem AND ${vinculoProdutoPorPosicao('A','I')}
OUTER APPLY (
  SELECT TOP(1) H.FlagEstagioAtual,H.FlagEstagioAnterior,H.Observacao,H.DataHoraInclusao
  FROM dbo.VDPVendaLoteHistorico H
  WHERE H.Lote=A.Lote AND H.SequenciaLoteItem=A.Sequencia AND H.FlagEstagioAtual IS NOT NULL AND (@aba<>'EM_SEPARACAO' OR H.FlagEstagioAtual=451)
    AND (H.FlagEstagioAnterior IS NULL OR H.FlagEstagioAnterior<>H.FlagEstagioAtual)
  ORDER BY H.DataHoraInclusao DESC,H.Sequencia DESC
) H
OUTER APPLY (
  SELECT SUM(O.Quantidade) AS quantidade
  FROM dbo.VDORCAMENTOIORIGEM O
  JOIN dbo.VDORCAMENTOC C ON C.EMPRESA=O.Empresa AND C.FILIAL=O.Filial AND C.ORCAMENTO=O.Orcamento
  WHERE O.Empresa=P.EMPRESA AND O.TipoDocumentoOrigem='L' AND O.Documento=A.Lote
    AND O.SequenciaOrigem=A.Sequencia AND O.Item=A.Item AND C.PEDIDO=P.PEDIDOSEQUENCIAL
    AND C.INSTRUCAO=2908 AND C.SITUACAO='E'
) R
OUTER APPLY(SELECT SUM(quantidade) AS quantidade FROM #SEP_REGULARIZACOES RF WHERE RF.pedido_sequencial=P.PEDIDOSEQUENCIAL AND RF.item=A.Item AND RF.sequencia=A.SequenciaItem AND (RF.lote=A.Lote OR RF.lote IS NULL)) REG_FIM
WHERE (ISNULL(REG_FIM.quantidade,0)=0 OR ISNULL(REG_FIM.quantidade,0)<A.Quantidade)
 AND (@detalhar=0 OR I.QTDE_PEDIDA>ISNULL(I.QTDE_ENTREGUE,0))
 AND (A.Quantidade>ISNULL(R.quantidade,0)+ISNULL(REG_FIM.quantidade,0) OR (@detalhar=0 AND @aba='EM_SEPARACAO' AND A.Quantidade=0))
  AND (@origem_separacao='' OR (@origem_separacao='HUB' AND H.Observacao LIKE '[[]CSH-SEP:%') OR (@origem_separacao='DECIS' AND (H.Observacao IS NULL OR H.Observacao NOT LIKE '[[]CSH-SEP:%')))
  AND NOT ${sqlLoteComNotaCancelada('A','P.EMPRESA','P.PEDIDOSEQUENCIAL').replace(/dbo\.VDNOTAC/g,'#SEP_NOTAS_CANDIDATAS')}
  AND NOT(EXISTS(SELECT 1 FROM dbo.VDNOTAI NI JOIN dbo.VDNOTAC N ON N.EMPRESA=NI.EMPRESA AND N.FILIAL=NI.FILIAL AND N.PESSOA=NI.PESSOA AND N.ENTRADA_SAIDA=NI.ENTRADA_SAIDA AND N.NOTA_FISCAL=NI.NOTA_FISCAL AND N.SERIE=NI.SERIE WHERE NI.EMPRESA=P.EMPRESA AND NI.LotePedidoVenda=A.Lote AND NI.SequenciaLotePedidoVenda=A.Sequencia AND NI.ITEM=A.Item AND N.ENTRADA_SAIDA='S' AND N.MOVIMENTACAO_FISCAL IN(5922,6922) AND ISNULL(N.FLAG_CANCELADO,'N')<>'S'))
  AND NOT(EXISTS(SELECT 1 FROM dbo.VDORCAMENTOIORIGEM O JOIN dbo.VDNOTAC N ON N.EMPRESA=O.Empresa AND N.FILIAL=O.Filial AND N.ROMANEIO=O.Orcamento AND N.PEDIDO=P.PEDIDOSEQUENCIAL WHERE O.Empresa=P.EMPRESA AND O.TipoDocumentoOrigem='L' AND O.Documento=A.Lote AND O.SequenciaOrigem=A.Sequencia AND O.Item=A.Item AND N.ENTRADA_SAIDA='S' AND N.MOVIMENTACAO_FISCAL IN(5922,6922) AND ISNULL(N.FLAG_CANCELADO,'N')<>'S'))
  AND (@aba<>'EM_SEPARACAO' OR ((@separacao_inicial IS NULL OR COALESCE(H.DataHoraInclusao,A.DataHoraAlteracao,A.DataHoraInclusao)>=@separacao_inicial) AND (@separacao_final IS NULL OR COALESCE(H.DataHoraInclusao,A.DataHoraAlteracao,A.DataHoraInclusao)<DATEADD(DAY,1,@separacao_final))))
  AND ((@aba='AGUARDANDO' AND NOT(L.FlagOperacao=2 AND A.FlagSituacao IN(251,261,262)) AND A.FlagSituacao<>451 AND COALESCE(I.FlagEstagio,A.FlagSituacao) IN(301,351,352,401) )
    OR (@aba='EM_SEPARACAO' AND ((@detalhar=0 AND (I.FlagEstagio=451 OR A.FlagSituacao=451)) OR (@detalhar=1 AND A.FlagSituacao=451))))
  AND NOT EXISTS (
    SELECT 1 FROM dbo.GFCOTACAO COT
    JOIN dbo.VDNOTAC N ON N.EMPRESA=COT.EmpresaNotaFiscal AND N.FILIAL=COT.FilialNotaFiscal
      AND N.ENTRADA_SAIDA=COT.EntradaSaidaNotaFiscal AND N.PESSOA=COT.PessoaNotaFiscal
      AND N.NOTA_FISCAL=COT.NotaFiscal AND N.SERIE=COT.SerieNotaFiscal
    WHERE COT.EmpresaPedido=P.EMPRESA AND COT.FilialPedido=P.FILIAL AND COT.ColecaoPedido=P.COLECAO
      AND COT.PessoaPedido=P.PESSOA AND COT.Pedido=P.PEDIDO AND COT.Lote=A.Lote AND N.FLAG_CANCELADO='S'
      AND COT.Situacao<>5 AND COT.DataHoraExclusao IS NULL
      AND NOT EXISTS(SELECT 1 FROM dbo.VDNOTAC V WHERE V.EMPRESA=N.EMPRESA AND V.FILIAL=N.FILIAL
        AND V.PEDIDO=N.PEDIDO AND V.ROMANEIO=N.ROMANEIO AND ISNULL(V.FLAG_CANCELADO,'N')<>'S')
  )
OPTION(RECOMPILE);
CREATE INDEX IX_SEP_BASE ON #SEP_BASE(Lote,Sequencia);
SELECT B.Lote,B.Sequencia,N.FILIAL,N.PESSOA,N.SERIE,CONVERT(VARCHAR(60),N.NOTA_FISCAL) AS documento,SUM(CAST(NI.QUANTIDADE AS DECIMAL(28,6))) AS quantidade
INTO #SEP_DOCUMENTOS FROM (SELECT DISTINCT PEDIDOSEQUENCIAL FROM #SEP_BASE) PIDS
INNER LOOP JOIN dbo.VDNOTAC N ON N.EMPRESA=@empresa_contexto AND N.PEDIDO=PIDS.PEDIDOSEQUENCIAL AND N.ENTRADA_SAIDA='S'
INNER LOOP JOIN dbo.VDNOTAI NI ON NI.EMPRESA=N.EMPRESA AND NI.FILIAL=N.FILIAL AND NI.ENTRADA_SAIDA=N.ENTRADA_SAIDA AND NI.PESSOA=N.PESSOA AND NI.NOTA_FISCAL=N.NOTA_FISCAL AND NI.SERIE=N.SERIE
INNER HASH JOIN #SEP_BASE B ON B.PEDIDOSEQUENCIAL=PIDS.PEDIDOSEQUENCIAL AND NI.LotePedidoVenda=B.Lote AND NI.SequenciaLotePedidoVenda=B.Sequencia AND NI.ITEM=B.Item
WHERE ISNULL(N.FLAG_CANCELADO,'N')<>'S' AND NI.QUANTIDADE>0
GROUP BY B.Lote,B.Sequencia,N.FILIAL,N.PESSOA,N.SERIE,N.NOTA_FISCAL
UNION ALL
SELECT B.Lote,B.Sequencia,C.FILIAL,C.PESSOA,'R',CONVERT(VARCHAR(60),C.ORCAMENTO),SUM(CAST(O.Quantidade AS DECIMAL(28,6)))
FROM #SEP_BASE B JOIN dbo.VDORCAMENTOIORIGEM O ON O.Empresa=@empresa_contexto AND O.TipoDocumentoOrigem='L' AND O.Documento=B.Lote AND O.SequenciaOrigem=B.Sequencia AND O.Item=B.Item
JOIN dbo.VDORCAMENTOC C ON C.EMPRESA=O.Empresa AND C.FILIAL=O.Filial AND C.ORCAMENTO=O.Orcamento AND C.PEDIDO=B.PEDIDOSEQUENCIAL
JOIN dbo.VDORCAMENTOI I ON I.EMPRESA=O.Empresa AND I.FILIAL=O.Filial AND I.ORCAMENTO=O.Orcamento AND I.SEQUENCIA=O.Sequencia AND I.ITEM=O.Item
WHERE C.INSTRUCAO=2902 AND C.SITUACAO='E' AND O.Quantidade>0 GROUP BY B.Lote,B.Sequencia,C.FILIAL,C.PESSOA,C.ORCAMENTO
OPTION(RECOMPILE);
CREATE INDEX IX_SEP_DOCUMENTOS ON #SEP_DOCUMENTOS(Lote,Sequencia);
${sqlDevolucoesFiscais('#SEP_DOCUMENTOS','#SEP_BASE','#SEP_DEV_FISCAL','A.quantidade_lote')}
SELECT DISTINCT D.Lote,D.Sequencia INTO #SEP_CTE FROM #SEP_DOCUMENTOS D
JOIN dbo.VDNOTADEVOLUCAO R ON R.EmpresaDevolucao=@empresa_contexto AND R.FilialDevolucao=D.FILIAL AND R.Entrada_SaidaDevolucao='S' AND R.PessoaDevolucao=D.PESSOA AND CONVERT(VARCHAR(60),R.Nota_FiscalDevolucao)=D.documento AND R.SerieDevolucao=D.SERIE
JOIN dbo.VDNOTAC C ON C.EMPRESA=R.Empresa AND C.FILIAL=R.Filial AND C.ENTRADA_SAIDA=R.Entrada_Saida AND C.PESSOA=R.Pessoa AND C.NOTA_FISCAL=R.Nota_Fiscal AND C.SERIE=R.Serie
WHERE D.SERIE<>'R' AND C.ENTRADA_SAIDA='E' AND C.MOVIMENTACAO_FISCAL IN(1353,2353) AND ISNULL(C.FLAG_CANCELADO,'N')<>'S'
OPTION(RECOMPILE);
${sqlEntregasIntegracaoExpedicao('(SELECT D.*,B.PEDIDOSEQUENCIAL AS PedidoSequencial FROM #SEP_DOCUMENTOS D JOIN #SEP_BASE B ON B.Lote=D.Lote AND B.Sequencia=D.Sequencia)','#SEP_ENTREGAS')}
SELECT D.Lote,D.Sequencia,SUM(D.quantidade) AS quantidade INTO #SEP_JA_AVANCADOS FROM #SEP_DOCUMENTOS D
WHERE EXISTS(SELECT 1 FROM #SEP_ENTREGAS E WHERE E.FILIAL=D.FILIAL AND E.PESSOA=D.PESSOA AND E.SERIE=D.SERIE AND E.documento=D.documento)
 OR EXISTS(SELECT 1 FROM #SEP_CTE C WHERE C.Lote=D.Lote AND C.Sequencia=D.Sequencia)
  OR EXISTS(SELECT 1 FROM #SEP_NOTAS_AVANCADAS H WHERE H.filial=D.FILIAL AND H.serie=RTRIM(D.SERIE) AND H.numero=D.documento)
GROUP BY D.Lote,D.Sequencia;
SELECT B.PEDIDOSEQUENCIAL,B.Lote,B.Sequencia,B.SequenciaItem,B.Item,B.item_atual,B.quantidade_lote,
  CAST(B.quantidade-ISNULL(A.quantidade,0) AS DECIMAL(28,6)) AS quantidade,
  CASE WHEN B.Item=B.item_atual AND B.tem_entrega_pendente=1 AND ((@aba='EM_SEPARACAO' AND B.estagio=451) OR (@aba='AGUARDANDO' AND B.estagio IN(301,351,352,401) AND B.tem_entrega_pendente=1)) AND B.quantidade>ISNULL(A.quantidade,0) THEN 1 ELSE 0 END AS operavel,
  B.estagio,B.estagio_item,B.alterado_em,B.origem_historico,B.entrada_separacao,B.observacao_entrada,B.filial_estoque
INTO #SEP_ITENS FROM #SEP_BASE B LEFT JOIN #SEP_JA_AVANCADOS A ON A.Lote=B.Lote AND A.Sequencia=B.Sequencia
WHERE (B.quantidade>ISNULL(A.quantidade,0) OR (@detalhar=0 AND @aba='EM_SEPARACAO' AND ISNULL(A.quantidade,0)=0))
 AND (@aba<>'AGUARDANDO' OR B.tem_entrega_pendente=1)
 AND NOT EXISTS(SELECT 1 FROM #SEP_DEV_FISCAL DF WHERE DF.Lote=B.Lote AND DF.Sequencia=B.Sequencia);
DELETE FROM #SEP_ITENS WHERE operavel=0;
CREATE INDEX IX_SEP_ITENS ON #SEP_ITENS(PEDIDOSEQUENCIAL,Lote,Sequencia);

SELECT P.PEDIDOSEQUENCIAL AS pedido_sequencial,P.PEDIDO AS pedido,P.FILIAL AS filial,
  CONVERT(VARCHAR(10),P.DATA_EMISSAO,23) AS data_pedido,P.cliente,P.vendedor,P.departamento,
  P.transportadora_codigo,P.transportadora_nome AS transportadora,P.CidadeObra AS cidade,P.UFObra AS uf,
  CONVERT(VARCHAR(23),MIN(A.entrada_separacao),126) AS entrada_separacao,CASE WHEN MIN(A.operavel)=0 THEN 1 ELSE 0 END AS apenas_consulta,MAX(CASE WHEN A.Item<>A.item_atual THEN 1 ELSE 0 END) AS produto_alterado,MIN(A.Lote) AS lote_detalhe,COUNT(DISTINCT A.Lote) AS lotes,COUNT(DISTINCT A.Item) AS produtos,SUM(A.quantidade) AS quantidade
INTO #SEP_RESULTADO FROM #SEP_PEDIDOS P JOIN #SEP_ITENS A ON A.PEDIDOSEQUENCIAL=P.PEDIDOSEQUENCIAL
GROUP BY P.PEDIDOSEQUENCIAL,P.PEDIDO,P.FILIAL,P.DATA_EMISSAO,P.cliente,P.vendedor,P.departamento,
  P.transportadora_codigo,P.transportadora_nome,P.CidadeObra,P.UFObra;
SELECT * FROM #SEP_RESULTADO ORDER BY data_pedido,pedido,pedido_sequencial
OFFSET @deslocamento ROWS FETCH NEXT @limite ROWS ONLY;
SELECT COUNT(*) AS total,COALESCE(SUM(quantidade),0) AS quantidade,COALESCE(SUM(lotes),0) AS lotes,COALESCE(SUM(CASE WHEN apenas_consulta=1 THEN 1 ELSE 0 END),0) AS somente_consulta FROM #SEP_RESULTADO;
SELECT A.*,RTRIM(E.DESCRICAO) AS descricao,M.modelo,B.ean,COALESCE(SB.saldo,0) AS saldo_bataguassu
FROM #SEP_ITENS A
JOIN dbo.CEITEM E ON E.EMPRESA=@empresa_contexto AND E.ITEM=A.Item
OUTER APPLY(SELECT SUM(S.QTDE_SALDO) AS saldo FROM dbo.CEMOVQTDEITEM S WHERE S.EMPRESA=@empresa_contexto AND S.FILIAL=11 AND S.ITEM=A.Item AND S.TIPO_QTDE=9) SB
OUTER APPLY(SELECT MAX(NULLIF(RTRIM(X.REFERENCIA),'')) AS modelo FROM dbo.CEESTRUTURA X WHERE X.EMPRESA=E.EMPRESA AND X.ITEM=E.ITEM) M
OUTER APPLY(
  SELECT TOP(1) RTRIM(CODIGOBARRAS) AS ean FROM dbo.CECODIGOBARRAS B
  WHERE B.EMPRESA=E.EMPRESA AND B.ITEM=E.ITEM
    AND (B.FlagTipo=2 OR (B.FlagTipo=3 AND NULLIF(LTRIM(RTRIM(B.Referencia)),'') IS NULL AND LEN(RTRIM(B.CODIGOBARRAS))=13 AND B.CODIGOBARRAS NOT LIKE '%[^0-9]%'))
  ORDER BY CASE WHEN B.FlagTipo=2 THEN 0 ELSE 1 END,B.CODIGOBARRAS
) B
WHERE @detalhar=1 ORDER BY A.PEDIDOSEQUENCIAL,A.Item,A.Lote,A.Sequencia
OPTION(RECOMPILE);`;

// O Workflow acompanha a situação física do lote mesmo quando a NF já registrou entrega fiscal.
// A consulta operacional e suas validações permanecem em consultaSeparacao.
const separacaoWorkflowSql=visibilidadeSeparacaoWorkflow(consultaSeparacao.slice(0,consultaSeparacao.indexOf('SELECT P.PEDIDOSEQUENCIAL AS pedido_sequencial'))).replace('AND (@pedido IS NULL OR P.PEDIDO=@pedido)', 'AND '+sqlFiltroPedidoExpedicao)+`
;WITH LOTES AS (
 SELECT P.PEDIDOSEQUENCIAL AS pedido_sequencial,P.PEDIDO AS pedido,P.FILIAL AS filial,
  RTRIM(P.cliente) AS cliente,RTRIM(P.vendedor) AS vendedor,P.departamento,V.DEPARTAMENTOVENDEDOR AS departamento_id,V.TRANSPORTADORA AS transportadora_id,P.CidadeObra AS cidade,P.UFObra AS uf,
  CONVERT(VARCHAR(10),P.DATA_EMISSAO,23) AS data_pedido,A.Lote AS lote,
  SUM(A.quantidade) AS quantidade,COUNT(*) AS itens,SUM(A.quantidade*${sqlPrecoLiquidoPedido('I')}) AS valor,
  SUM(A.quantidade*ISNULL(D.cubagem,0)) AS cubagem,SUM(CASE WHEN D.cubagem IS NULL THEN 1 ELSE 0 END) AS itens_sem_cubagem,
  MIN(COALESCE(A.entrada_separacao,TRY_CAST(A.alterado_em AS DATETIME2),L.DataHoraInclusao)) AS entrou_em,
  CONVERT(VARCHAR(23),MIN(L.DataHoraInclusao),126) AS liberado_em,
  MAX(V.VALOR_TOTAL_SERVICOS) AS total_servicos,MAX(V.DATA_ENTREGA) AS data_entrega,
  CAST(MAX(CASE WHEN I.QTDE_PEDIDA>A.quantidade_lote THEN 1 ELSE 0 END) AS BIT) AS parcial,
  MAX(CASE WHEN A.observacao_entrada LIKE '[[]CSH-SEP:%' THEN 'HUB' ELSE 'DECIS' END) AS origem_separacao,MAX(P.transportadora_nome) AS transportadora,
  (SELECT STRING_AGG(X.documento,',') FROM(SELECT DISTINCT D.documento FROM #SEP_DOCUMENTOS D WHERE D.Lote=A.Lote AND D.SERIE<>'R') X) AS notas_lote,
  MAX(CASE WHEN A.Item<>A.item_atual THEN 1 ELSE 0 END) AS produto_alterado,MAX(M.codigo_marketplace) AS codigo_marketplace
 FROM #SEP_ITENS A JOIN #SEP_PEDIDOS P ON P.PEDIDOSEQUENCIAL=A.PEDIDOSEQUENCIAL
 JOIN dbo.VDPVENDAC V ON V.EMPRESA=P.EMPRESA AND V.PEDIDOSEQUENCIAL=P.PEDIDOSEQUENCIAL
 JOIN dbo.VDPVENDALOTE L ON L.Lote=A.Lote
 JOIN dbo.VDPVENDAI I ON I.EMPRESA=P.EMPRESA AND I.FILIAL=P.FILIAL AND I.COLECAO=P.COLECAO AND I.PESSOA=P.PESSOA AND I.PEDIDO=P.PEDIDO AND I.SEQUENCIA=A.SequenciaItem AND ${vinculoProdutoPorPosicao('A','I')}
 LEFT JOIN dbo.CEITEM E ON E.EMPRESA=P.EMPRESA AND E.ITEM=A.Item
 OUTER APPLY(SELECT CASE WHEN E.AlturaEmbalado>0 AND E.LarguraEmbalado>0 AND E.ProfundidadeEmbalado>0 THEN CAST(E.AlturaEmbalado AS FLOAT)*E.LarguraEmbalado*E.ProfundidadeEmbalado/1000000000.0 END AS cubagem) D
 OUTER APPLY(SELECT ${sqlCodigoMarketplaceExpedicao} AS codigo_marketplace) M
 WHERE (@lote IS NULL OR A.Lote=@lote) AND (@filial IS NULL OR P.FILIAL=@filial)
 AND (@filiais='' OR CHARINDEX(','+CONVERT(VARCHAR(12),P.FILIAL)+',',','+@filiais+',')>0)
 AND (@departamento IS NULL OR V.DEPARTAMENTOVENDEDOR=@departamento)
 AND ${sqlFiltroMarketplaceExpedicao}
 GROUP BY P.PEDIDOSEQUENCIAL,P.PEDIDO,P.FILIAL,P.cliente,P.vendedor,P.departamento,V.DEPARTAMENTOVENDEDOR,V.TRANSPORTADORA,P.CidadeObra,P.UFObra,P.DATA_EMISSAO,A.Lote
)
SELECT * INTO #SEP_CARDS FROM LOTES
WHERE (@valor_minimo IS NULL OR valor>=@valor_minimo) AND (@valor_maximo IS NULL OR valor<=@valor_maximo)
 AND (@entrada_inicial IS NULL OR entrou_em>=@entrada_inicial) AND (@entrada_final IS NULL OR entrou_em<DATEADD(DAY,1,@entrada_final));
SELECT *,CONVERT(VARCHAR(23),entrou_em,126) AS entrada_local,CONVERT(VARCHAR(10),data_entrega,23) AS data_encerramento_obra
FROM #SEP_CARDS ORDER BY
 CASE WHEN @priorizar_etiqueta=1 THEN parcial END DESC,
 CASE WHEN @ordenacao='DATA_ASC' THEN entrou_em END ASC,CASE WHEN @ordenacao='DATA_DESC' THEN entrou_em END DESC,
 CASE WHEN @ordenacao='VALOR_ASC' THEN valor END ASC,CASE WHEN @ordenacao='VALOR_DESC' THEN valor END DESC,
 CASE WHEN @ordenacao='PEDIDO_ASC' THEN pedido END ASC,CASE WHEN @ordenacao='PEDIDO_DESC' THEN pedido END DESC,
 entrou_em,pedido_sequencial,lote OFFSET @deslocamento ROWS FETCH NEXT @limite ROWS ONLY;
SELECT COUNT(*) AS total,COUNT(DISTINCT pedido_sequencial) AS pedidos,SUM(quantidade) AS quantidade,SUM(valor) AS valor,SUM(cubagem) AS cubagem,SUM(itens_sem_cubagem) AS itens_sem_cubagem FROM #SEP_CARDS;
`;

export async function colunaSeparacaoWorkflow(empresa:number,d:Record<string,any>,limite=60,analise=false){
 const inicio=Date.now();
 const [reg,notas]=await Promise.all([regularizacoesPainelExpedicao(empresa,d),notasAvancadasSeparacao(empresa)]);
 const a=await abrirDecisIdentificacao(empresa);
 try{
  const req=limitarRequestDecis(a.pool.request(),45000);
  if(limite>=50000)Object.assign(req,{overrides:{requestTimeout:45000}});
  req.input('empresa_contexto',sql.Int,a.empresa).input('aba',sql.VarChar(20),d.etapa==='EM_SEPARACAO'?'EM_SEPARACAO':'AGUARDANDO');
  req.input('regularizacoes_hub',sql.NVarChar(sql.MAX),xmlRegularizacoesFluxo(reg)).input('notas_avancadas',sql.NVarChar(sql.MAX),notas);
  req.input('filtrar_separador',sql.Bit,false).input('detalhar',sql.Bit,false).input('ids_separador',sql.NVarChar(sql.MAX),'<pedidos/>').input('selecionados',sql.NVarChar(sql.MAX),'<pedidos/>');
  req.input('origem_separacao',sql.VarChar(10),'').input('separacao_inicial',sql.Date,null).input('separacao_final',sql.Date,null);
  for(const k of ['pedido','filial','departamento','lote'])req.input(k,sql.Int,d[k]??null);
  for(const k of ['data_inicial','data_final','entrada_inicial','entrada_final','fluxo_inicial','fluxo_final'])req.input(k,sql.Date,d[k]??null);
  for(const k of ['transportadoras','departamentos','filiais'])req.input(k,sql.VarChar(1200),d[k]??'');
  for(const [k,v] of [['cliente',d.cliente_busca],['vendedor',d.vendedor_busca],['codigo_marketplace',d.codigo_marketplace],['pedido_busca',d.pedido_busca]]){
   req.input(k,sql.NVarChar(120),v??'').input(k+'_like',sql.NVarChar(500),literalLikeExpedicao(v??''));
  }
  req.input('pedido_observacao',sql.Bit,d.pedido_observacao==='1').input('priorizar_etiqueta',sql.Bit,d.priorizar_etiqueta==='1').input('ordenacao',sql.VarChar(20),d.ordenacao);
  req.input('valor_minimo',sql.Decimal(28,4),d.valor_minimo).input('valor_maximo',sql.Decimal(28,4),d.valor_maximo);
  req.input('deslocamento',sql.Int,d.pagina*20).input('limite',sql.Int,limite);
  const sqlAnalise=analise?separacaoWorkflowSql.replace('SELECT *,CONVERT(VARCHAR(23),entrou_em,126)',`SELECT *,
 (SELECT A.Item AS codigo,A.SequenciaItem AS sequencia_item,A.Sequencia AS sequencia_lote_item,A.quantidade,
 A.quantidade*${sqlPrecoLiquidoPedido('I')} AS valor,
 A.quantidade*ISNULL(D.cubagem,0) AS cubagem
 FROM #SEP_ITENS A JOIN #SEP_PEDIDOS P ON P.PEDIDOSEQUENCIAL=A.PEDIDOSEQUENCIAL
 JOIN dbo.VDPVENDAC V ON V.PEDIDOSEQUENCIAL=P.PEDIDOSEQUENCIAL AND V.EMPRESA=P.EMPRESA
 JOIN dbo.VDPVENDAI I ON I.EMPRESA=P.EMPRESA AND I.FILIAL=P.FILIAL AND I.COLECAO=P.COLECAO AND I.PESSOA=P.PESSOA AND I.PEDIDO=P.PEDIDO AND I.SEQUENCIA=A.SequenciaItem AND ${vinculoProdutoPorPosicao('A','I')}
 LEFT JOIN dbo.CEITEM E ON E.EMPRESA=V.EMPRESA AND E.ITEM=A.Item
 OUTER APPLY(SELECT CASE WHEN E.AlturaEmbalado>0 AND E.LarguraEmbalado>0 AND E.ProfundidadeEmbalado>0 THEN CAST(E.AlturaEmbalado AS FLOAT)*E.LarguraEmbalado*E.ProfundidadeEmbalado/1000000000.0 END AS cubagem) D
 WHERE A.PedidoSequencial=#SEP_CARDS.pedido_sequencial AND A.Lote=#SEP_CARDS.lote AND P.FILIAL=#SEP_CARDS.filial AND A.quantidade>0 FOR JSON PATH) AS analise_itens,
 CONVERT(VARCHAR(23),entrou_em,126)`):separacaoWorkflowSql;
  const r=await req.query('SET TRANSACTION ISOLATION LEVEL READ UNCOMMITTED;SET LOCK_TIMEOUT 1500;SET DEADLOCK_PRIORITY LOW;'+filtrarFretePendenteSql(aplicarTipoPedidoExpedicao(ampliarBuscaPedidoEcommerce(sqlAnalise),d.tipo_pedido),d.vinculosFrete,'#SEP_CARDS'));

  const total=(r.recordsets as sql.IRecordSet<any>[])[1]?.[0]??{};
  return {etapa:d.etapa,linhas:r.recordset.map(x=>({...x,id:[a.empresa,x.filial,x.pedido_sequencial,x.lote,d.etapa].join(':'),etapa:d.etapa,entrou_em:x.entrada_local,tem_servico:Number(x.total_servicos)>0,obra_encerrada:false,etiquetas:Number(x.produto_alterado)===1?['PRODUTO ALTERADO APÓS LIBERAÇÃO']:[]})),
   total:Number(total.total??0),pedidos:Number(total.pedidos??0),quantidade:Number(total.quantidade??0),valor:Number(total.valor??0),cubagem:Number(total.cubagem??0),itens_sem_cubagem:Number(total.itens_sem_cubagem??0),consulta_ms:Date.now()-inicio,atualizado_em:new Date().toISOString()};
 }finally{await a.pool.close();}
}

export async function consultarSeparacaoNoDecis(pool:sql.ConnectionPool|sql.Transaction,empresa:number,query:unknown,ids:number[]=[],notasXml='',idsSeparador:number[]|null=null,limiteListagem=30,regularizacoesXml=''){
  const f=filtrosSeparacao.parse(query),detalhar=ids.length>0;f.data_inicial=f.data_inicial&&f.data_inicial>='2025-01-01'?f.data_inicial:'2025-01-01';
  const req=pool instanceof sql.Transaction?new sql.Request(pool):new sql.Request(pool);
  limitarRequestDecis(req,45000);
  const r=await req.input('empresa_contexto',sql.Int,empresa).input('aba',sql.VarChar(20),f.aba)
    .input('fluxo_inicial',sql.Date,f.fluxo_inicial).input('fluxo_final',sql.Date,f.fluxo_final)
    .input('regularizacoes_hub',sql.NVarChar(sql.MAX),regularizacoesXml).input('notas_avancadas',sql.NVarChar(sql.MAX),notasXml)
    .input('separacao_inicial',sql.Date,f.separacao_inicial).input('separacao_final',sql.Date,f.separacao_final)
    .input('filtrar_separador',sql.Bit,idsSeparador!==null).input('ids_separador',sql.NVarChar(sql.MAX),'<pedidos>'+(idsSeparador??[]).map(id=>`<p id="${id}"/>`).join('')+'</pedidos>')
    .input('origem_separacao',sql.VarChar(10),f.origem_separacao).input('pedido',sql.Int,f.pedido).input('data_inicial',sql.Date,f.data_inicial).input('data_final',sql.Date,f.data_final)
    .input('cliente',sql.NVarChar(120),f.cliente).input('cliente_like',sql.NVarChar(500),literalLikeExpedicao(f.cliente))
    .input('vendedor',sql.NVarChar(120),f.vendedor).input('vendedor_like',sql.NVarChar(500),literalLikeExpedicao(f.vendedor))
    .input('departamentos',sql.VarChar(1200),f.departamentos).input('transportadoras',sql.VarChar(1200),f.transportadoras)
    .input('detalhar',sql.Bit,detalhar).input('selecionados',sql.NVarChar(sql.MAX),'<pedidos>'+ids.map(id=>`<p id="${id}"/>`).join('')+'</pedidos>')
    .input('deslocamento',sql.Int,detalhar?0:f.pagina*30).input('limite',sql.Int,detalhar?100:limiteListagem).query((pool instanceof sql.Transaction?'':'SET TRANSACTION ISOLATION LEVEL READ UNCOMMITTED;SET LOCK_TIMEOUT 1500;SET DEADLOCK_PRIORITY LOW;')+consultaSeparacao);
  const conjuntos=r.recordsets as sql.IRecordSet<any>[];
  const itens=conjuntos[2]??[];
  const pedidos:PedidoSeparacao[]=r.recordset.map(p=>({...p,itens:itens.filter(i=>i.PEDIDOSEQUENCIAL===p.pedido_sequencial)}));
  return {pedidos,somente_consulta:Number(conjuntos[1]?.[0]?.somente_consulta??0),total:Number(conjuntos[1]?.[0]?.total??0),quantidade:Number(conjuntos[1]?.[0]?.quantidade??0),lotes:Number(conjuntos[1]?.[0]?.lotes??0)};
}

async function consultarFonteSeparacao(empresa:number,query:unknown,ids:number[]=[],limiteListagem=30,forcarNotas=false){
  const f=filtrosSeparacao.parse(query);
  const idsSeparador=f.aba==='EM_SEPARACAO'&&(f.separador||f.coleta_inicial||f.coleta_final)?(await banco.query(`SELECT M.pedido_sequencial FROM logistica_separacao_pedidos M WHERE M.empresa_id=$1 AND M.ativo AND ($2='' OR EXISTS(SELECT 1 FROM JSONB_ARRAY_ELEMENTS_TEXT(M.separadores) N(nome) WHERE POSITION(UPPER($2) IN UPPER(N.nome))>0)) AND ($3::DATE IS NULL OR M.previsao_coleta>=$3::DATE) AND ($4::DATE IS NULL OR M.previsao_coleta<=$4::DATE)`,[empresa,f.separador,f.coleta_inicial,f.coleta_final])).rows.map(v=>Number(v.pedido_sequencial)):null;
  const reg=ids.length||forcarNotas?await regularizacoesFluxo(empresa,{...f,pedidos_sequenciais:ids}):await regularizacoesPainelExpedicao(empresa,f);
  const a=await abrirDecisIdentificacao(empresa);
  try{return await consultarSeparacaoNoDecis(a.pool,a.empresa,f,ids,await notasAvancadasSeparacao(empresa,banco,forcarNotas),idsSeparador,limiteListagem,xmlRegularizacoesFluxo(reg));}finally{await a.pool.close();}
}

export async function fonteSeparacao(empresa:number,query:unknown,ids:number[]=[]){
 const f=filtrosSeparacao.parse(query);
 // Operacoes e impressao sempre releem o Decis; somente a listagem usa cache.
 if(ids.length)return consultarFonteSeparacao(empresa,f,ids,30,true);
 const pagina=f.pagina,bloco=Math.floor(pagina/3)*3,parametros={...f,pagina:bloco,atualizar:'0' as const};
 const chave=JSON.stringify([empresa,parametros]);
 const r=await cacheConsultaSeparacao.ler(empresa,chave,()=>comVagaLeituraExpedicao(empresa,async()=>({...await consultarFonteSeparacao(empresa,parametros,[],90,f.atualizar==='1'),consultado_em:new Date().toISOString()})),f.atualizar==='1');
 return {...r,pedidos:r.pedidos.slice((pagina-bloco)*30,(pagina-bloco+1)*30)};
}

