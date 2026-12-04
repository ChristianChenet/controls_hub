import {sqlPrecoLiquidoPedido} from './valoresPedidoExpedicao.js';
import {sqlTabelaRegularizacoes} from './regularizacaoFluxoSql.js';
import {sqlLoteLegadoFisico,sqlAlocacaoHistoricaCompleta} from './operacaoLoteLegado.js';
import {sqlLoteComNotaCancelada} from './encerramentosExpedicaoSql.js';
import {sqlCodigoMarketplaceExpedicao,sqlFiltroMarketplaceExpedicao,sqlFiltroPedidoExpedicao,sqlPassagensExpedicao} from './filtrosAdicionaisExpedicao.js';
import {sqlSaldoAlocacaoExpedicao} from './saldoAlocacaoExpedicao.js';

export const consultaDetalheExpedicao=`SET NOCOUNT ON;
${sqlTabelaRegularizacoes('#DET_REGULARIZACOES')}
SELECT
  P.PEDIDOSEQUENCIAL AS pedido_sequencial,
  P.PEDIDO AS pedido,P.STATUS AS situacao_pedido,
  ${sqlCodigoMarketplaceExpedicao} AS codigo_marketplace,
  CONVERT(VARCHAR(10),P.DATA_ENTREGA,23) AS data_encerramento_obra,
  CAST(CASE WHEN P.DATA_ENTREGA<CONVERT(DATE,GETDATE()) THEN 1 ELSE 0 END AS BIT) AS obra_encerrada,
  P.FILIAL AS filial,
  P.PESSOA AS pessoa,
  P.COLECAO AS colecao,
  P.DEPARTAMENTOVENDEDOR AS departamento_id,
  DEP.DESCRICAO AS departamento,
  CLI.NOME AS cliente,
  VEN.NOME AS vendedor,
  P.TRANSPORTADORA AS transportadora_codigo,
  RTRIM(TRANSP.NOME) AS transportadora_nome,
  CAST(P.VALOR_FRETE AS DECIMAL(28,2)) AS frete_cobrado,
  P.CidadeObra AS cidade,
  P.UFObra AS uf,
  P.LogradouroObra AS endereco,
  CONVERT(VARCHAR(10), P.DATA_EMISSAO, 23) AS data_pedido,
  CONVERT(VARCHAR(23), P.DATA_INCLUSAO, 126) AS aberto_em,
  CONVERT(VARCHAR(23), P.DATA_ALTERACAO, 126) AS ultima_alteracao_em,
  P.USUARIO_ALTERACAO AS usuario_alteracao_decis,
  CAST(P.VALOR_TOTAL AS DECIMAL(28, 4)) AS valor_pedido,
  CAST(P.VALOR_TOTAL_PRODUTOS AS DECIMAL(28,4)) AS valor_produtos_pedido,
  CAST(P.VALOR_TOTAL_SERVICOS AS DECIMAL(28, 4)) AS total_servicos,
  COT.codigo_chave AS cotacao_chave,
  COT.Filial AS filial_cotacao
FROM dbo.VDPVENDAC P
LEFT JOIN dbo.CGPESSOA CLI
  ON CLI.PESSOA = P.PESSOA
LEFT JOIN dbo.CGPESSOA VEN
  ON VEN.PESSOA = P.VENDEDOR
LEFT JOIN dbo.CGPESSOA TRANSP
  ON TRANSP.PESSOA = P.TRANSPORTADORA
LEFT JOIN dbo.CGDEPTO DEP
  ON DEP.EMPRESA = P.EMPRESA
  AND DEP.DEPARTAMENTO = P.DEPARTAMENTOVENDEDOR
OUTER APPLY (
  SELECT TOP (1)
    CONCAT(P.PEDIDO, '-', C.Cotacao) AS codigo_chave,
    C.Filial
  FROM dbo.GFCOTACAO C
  WHERE C.EmpresaPedido = P.EMPRESA
    AND C.FilialPedido = P.FILIAL
    AND C.ColecaoPedido = P.COLECAO
    AND C.PessoaPedido = P.PESSOA
    AND C.Pedido = P.PEDIDO
    AND C.Lote = @lote
    AND C.Situacao <> 5
    AND C.DataHoraExclusao IS NULL
  ORDER BY C.DataHoraInclusao DESC, C.Cotacao DESC
) COT
WHERE P.EMPRESA = @empresa_contexto AND P.DATA_EMISSAO>=CONVERT(DATE,'20250101',112)
  AND P.PEDIDOSEQUENCIAL = @pedido_sequencial
  AND P.STATUS NOT LIKE 'C%'
  AND (@lote IS NULL OR EXISTS (
    SELECT 1
    FROM dbo.VDPVendaLoteItem LI
    INNER JOIN dbo.VDPVENDALOTE L ON L.Lote = LI.Lote AND (L.Empresa = P.EMPRESA OR (L.Empresa IS NULL AND P.EMPRESA=1))
    WHERE LI.PedidoSequencial = P.PEDIDOSEQUENCIAL AND LI.Lote = @lote
  ));

SELECT
  PI.ITEM AS codigo,
  PI.SEQUENCIA AS sequencia,
  PI.DESCRICAO AS descricao,
  CASE WHEN @lote IS NULL THEN PI.QTDE_PEDIDA - PEND.quantidade_comprometida
    ELSE LI.Quantidade END AS quantidade,
  ${sqlPrecoLiquidoPedido('PI')} AS valor_unitario,
  PI.QTDE_PEDIDA AS quantidade_pedida,
  PI.QTDE_ENTREGUE AS quantidade_entregue,
  CASE WHEN E.AlturaEmbalado > 0 AND E.LarguraEmbalado > 0 AND E.ProfundidadeEmbalado > 0
    THEN CAST(E.AlturaEmbalado AS FLOAT) * E.LarguraEmbalado * E.ProfundidadeEmbalado / 1000000000.0 END AS cubagem_unitaria,
  COALESCE(PI.FlagEstagio, LI.FlagSituacao, H.FlagEstagioAtual) AS estagio
FROM dbo.VDPVENDAC P
INNER JOIN dbo.VDPVENDAI PI
  ON PI.EMPRESA = P.EMPRESA
  AND PI.FILIAL = P.FILIAL
  AND PI.COLECAO = P.COLECAO
  AND PI.PESSOA = P.PESSOA
  AND PI.PEDIDO = P.PEDIDO
LEFT JOIN dbo.CEITEM E ON E.EMPRESA = P.EMPRESA AND E.ITEM = PI.ITEM
LEFT JOIN dbo.VDPVendaLoteItem LI
  ON LI.PedidoSequencial = P.PEDIDOSEQUENCIAL
  AND LI.Lote = @lote
  AND LI.SequenciaItem = PI.SEQUENCIA
OUTER APPLY (
  SELECT TOP (1)
    H.FlagEstagioAtual
  FROM dbo.VDPVendaLoteHistorico H
  WHERE H.Lote = LI.Lote
    AND H.SequenciaLoteItem = LI.Sequencia
    AND H.FlagEstagioAtual IS NOT NULL
  ORDER BY
    H.DataHoraInclusao DESC,
    H.Sequencia DESC
) H
OUTER APPLY (
  SELECT SUM(CASE WHEN LEG_OP.fisico=1 THEN A.Quantidade ELSE 0 END) AS quantidade
  FROM dbo.VDPVendaLoteItem A
  INNER JOIN dbo.VDPVENDALOTE L ON L.Lote = A.Lote AND (L.Empresa = P.EMPRESA OR (L.Empresa IS NULL AND P.EMPRESA=1))
  OUTER APPLY(SELECT CASE WHEN ${sqlLoteLegadoFisico('A','L','P.EMPRESA','P.PEDIDOSEQUENCIAL')} THEN 1 ELSE 0 END AS fisico) LEG_OP
  WHERE NOT ${sqlLoteComNotaCancelada('A','P.EMPRESA','P.PEDIDOSEQUENCIAL')} AND A.PedidoSequencial = P.PEDIDOSEQUENCIAL
    AND A.SequenciaItem = PI.SEQUENCIA
    AND L.Situacao = 1
    AND A.Quantidade > 0
) ALOC
OUTER APPLY(SELECT SUM(comprometida_adicional) AS quantidade FROM #DET_REGULARIZACOES REG WHERE REG.pedido_sequencial=P.PEDIDOSEQUENCIAL AND REG.item=PI.ITEM AND REG.sequencia=PI.SEQUENCIA) REG_ALOC
${sqlAlocacaoHistoricaCompleta('PI','P')}
${sqlSaldoAlocacaoExpedicao('PI','PEND','CASE WHEN ISNULL(HIST_ALOC.quantidade,0)>ISNULL(REG_ALOC.quantidade,0) THEN HIST_ALOC.quantidade ELSE REG_ALOC.quantidade END')}
WHERE P.EMPRESA = @empresa_contexto AND P.DATA_EMISSAO>=CONVERT(DATE,'20250101',112)
  AND P.PEDIDOSEQUENCIAL = @pedido_sequencial
  AND P.STATUS NOT LIKE 'C%'
  AND ((@lote IS NOT NULL AND LI.Sequencia IS NOT NULL)
    OR (@lote IS NULL AND PI.QTDE_PEDIDA > PEND.quantidade_comprometida))
ORDER BY
  PI.SEQUENCIA;

SELECT
  CONVERT(VARCHAR(23), H.DataHoraInclusao, 126) AS ocorreu_em,
  H.UsuarioInclusao AS usuario_decis,
  H.FlagEstagioAnterior AS estagio_anterior,
  H.FlagEstagioAtual AS estagio,
  CONVERT(VARCHAR(MAX), H.Observacao) COLLATE DATABASE_DEFAULT AS observacao,
  H.Sequencia AS sequencia,
  LI.Lote AS lote,
  LI.Item AS item,
  COALESCE(H.QuantidadeAtual, LI.Quantidade) AS quantidade,
  LI.SequenciaItem AS sequencia_item,
  CONVERT(VARCHAR(23), LI.DataHoraInclusao, 126) AS alocado_em,
  LI.UsuarioInclusao AS usuario_alocacao_decis,
  'LOTE' AS escopo,
  'DECIS' AS origem
FROM dbo.VDPVendaLoteItem LI
INNER JOIN dbo.VDPVENDALOTE L
  ON L.Lote = LI.Lote
INNER JOIN dbo.VDPVendaLoteHistorico H
  ON H.Lote = LI.Lote
  AND H.SequenciaLoteItem = LI.Sequencia
INNER JOIN dbo.VDPVENDAC P
  ON P.PEDIDOSEQUENCIAL = LI.PedidoSequencial
WHERE P.EMPRESA = @empresa_contexto AND P.DATA_EMISSAO>=CONVERT(DATE,'20250101',112)
  AND (L.Empresa = P.EMPRESA OR (L.Empresa IS NULL AND P.EMPRESA=1))
  AND P.PEDIDOSEQUENCIAL = @pedido_sequencial
  AND LI.Lote = @lote
  AND H.FlagEstagioAtual IS NOT NULL
  AND (H.FlagEstagioAnterior IS NULL OR H.FlagEstagioAnterior <> H.FlagEstagioAtual)
UNION ALL
SELECT
  CONVERT(VARCHAR(23), H.DataHoraInclusao, 126),
  H.UsuarioInclusao,
  NULL,
  0,
  CONVERT(VARCHAR(MAX), H.OBSERVACAO) COLLATE DATABASE_DEFAULT,
  H.Sequencia,
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  'PEDIDO',
  'DECIS'
FROM dbo.VDPVENDAC P
INNER JOIN dbo.VDPVENDAHISTORICO H
  ON H.EMPRESA = P.EMPRESA
  AND H.FILIAL = P.FILIAL
  AND H.COLECAO = P.COLECAO
  AND H.PESSOA = P.PESSOA
  AND H.PEDIDO = P.PEDIDO
WHERE P.EMPRESA = @empresa_contexto AND P.DATA_EMISSAO>=CONVERT(DATE,'20250101',112)
  AND P.PEDIDOSEQUENCIAL = @pedido_sequencial
  AND H.FlagTipoAlteracao = 16
ORDER BY
  ocorreu_em,
  sequencia;

SELECT
  CONVERT(VARCHAR(MAX), O.OBSERVACAO) AS observacao,
  CONVERT(VARCHAR(MAX), O.COMENTARIO) AS observacao_interna
FROM dbo.VDPVENDAC P
INNER JOIN dbo.VDPVENDAOBS O
  ON O.EMPRESA = P.EMPRESA
  AND O.FILIAL = P.FILIAL
  AND O.COLECAO = P.COLECAO
  AND O.PESSOA = P.PESSOA
  AND O.PEDIDO = P.PEDIDO
WHERE P.EMPRESA = @empresa_contexto AND P.DATA_EMISSAO>=CONVERT(DATE,'20250101',112)
  AND P.PEDIDOSEQUENCIAL = @pedido_sequencial;

-- Complementa escolhas importadas que não possuem autoria no Hub.
SELECT TOP (1)
  CONCAT(P.PEDIDO, '-', C.Cotacao) AS cotacao_chave,
  COALESCE(AP.UsuarioAprovacao, AP.UsuarioAlteracao, AP.UsuarioInclusao) AS usuario_decis,
  CONVERT(VARCHAR(23), COALESCE(AP.DataHoraAprovacao, AP.DataHoraAlteracao, AP.DataHoraInclusao), 126) AS ocorreu_em,
  RTRIM(T.NOME) AS transportadora
FROM dbo.VDPVENDAC P
INNER JOIN dbo.GFCOTACAO C
  ON C.EmpresaPedido = P.EMPRESA
  AND C.FilialPedido = P.FILIAL
  AND C.ColecaoPedido = P.COLECAO
  AND C.PessoaPedido = P.PESSOA
  AND C.Pedido = P.PEDIDO
  AND C.Lote = @lote
INNER JOIN dbo.GFCOTACAOAPROVACAO AP
  ON AP.Empresa = C.Empresa AND AP.Filial = C.Filial AND AP.Cotacao = C.Cotacao
INNER JOIN dbo.GFCOTACAOOFERTA O
  ON O.Empresa = AP.Empresa AND O.Filial = AP.Filial AND O.Cotacao = AP.Cotacao AND O.Sequencia = AP.OfertaEscolhida
INNER JOIN dbo.CGPESSOA T ON T.PESSOA = O.Transportadora
WHERE P.EMPRESA = @empresa_contexto AND P.DATA_EMISSAO>=CONVERT(DATE,'20250101',112)
  AND P.PEDIDOSEQUENCIAL = @pedido_sequencial
  AND C.Situacao <> 5
  AND C.DataHoraExclusao IS NULL
ORDER BY C.DataHoraInclusao DESC, AP.Sequencia DESC;
SELECT
  LI.Lote AS lote,
  LI.Item AS item,
  LI.SequenciaItem AS sequencia_item,
  O.Quantidade AS quantidade,
  LI.Quantidade AS quantidade_lote,
  COALESCE(FISCAL.valor_unitario,I.PRECO_UNITARIO,0) AS valor_unitario,
  E.DESCRICAO AS descricao,
  CASE WHEN E.AlturaEmbalado>0 AND E.LarguraEmbalado>0 AND E.ProfundidadeEmbalado>0 THEN CAST(E.AlturaEmbalado AS FLOAT)*E.LarguraEmbalado*E.ProfundidadeEmbalado/1000000000.0 END AS cubagem_unitaria,
  C.FILIAL AS filial,
  C.ORCAMENTO AS romaneio,
  CONVERT(VARCHAR(23), COALESCE(C.DataHoraInclusao, C.DATA_ALTERACAO), 126) AS ocorreu_em,
  COALESCE(C.UsuarioInclusao, C.USUARIO_ALTERACAO) AS usuario_decis,
  CASE WHEN EXISTS (
  SELECT 1 FROM dbo.VDORCAMENTOIORIGEM OS
  INNER JOIN dbo.VDORCAMENTOC CS ON CS.EMPRESA=OS.Empresa AND CS.FILIAL=OS.Filial AND CS.ORCAMENTO=OS.Orcamento
  INNER JOIN dbo.VDORCAMENTOI ISAI ON ISAI.EMPRESA=OS.Empresa AND ISAI.FILIAL=OS.Filial AND ISAI.ORCAMENTO=OS.Orcamento AND ISAI.SEQUENCIA=OS.Sequencia AND ISAI.ITEM=OS.Item
  WHERE OS.Empresa=@empresa_contexto AND OS.TipoDocumentoOrigem='L' AND OS.Documento=LI.Lote AND OS.SequenciaOrigem=LI.Sequencia AND OS.Item=LI.Item
    AND CS.PEDIDO=LI.PedidoSequencial AND CS.INSTRUCAO=2902 AND CS.SITUACAO='E'
    AND COALESCE(CS.DataHoraInclusao,CS.DATA_ALTERACAO)<=COALESCE(C.DataHoraInclusao,C.DATA_ALTERACAO)
) AND ISNULL(PAROU.estagio,0)<501 THEN 501 ELSE PAROU.estagio END AS etapa_parou
FROM dbo.VDPVendaLoteItem LI
INNER JOIN dbo.VDPVENDALOTE L ON L.Lote = LI.Lote AND (L.Empresa = @empresa_contexto OR (L.Empresa IS NULL AND @empresa_contexto=1))
INNER JOIN dbo.VDORCAMENTOIORIGEM O
  ON O.Empresa = @empresa_contexto AND O.TipoDocumentoOrigem = 'L'
  AND O.Documento = LI.Lote AND O.SequenciaOrigem = LI.Sequencia AND O.Item = LI.Item
INNER JOIN dbo.VDORCAMENTOC C
  ON C.EMPRESA = O.Empresa AND C.FILIAL = O.Filial AND C.ORCAMENTO = O.Orcamento
  AND C.PEDIDO = LI.PedidoSequencial
INNER JOIN dbo.VDORCAMENTOI I
  ON I.EMPRESA = O.Empresa AND I.FILIAL = O.Filial AND I.ORCAMENTO = O.Orcamento
  AND I.SEQUENCIA = O.Sequencia AND I.ITEM = O.Item
OUTER APPLY (
  SELECT TOP (1) HX.FlagEstagioAtual AS estagio
  FROM dbo.VDPVendaLoteHistorico HX
  WHERE HX.Lote = LI.Lote AND HX.SequenciaLoteItem = LI.Sequencia AND HX.FlagEstagioAtual > 0
    AND HX.DataHoraInclusao <= COALESCE(C.DataHoraInclusao, C.DATA_ALTERACAO)
  ORDER BY HX.DataHoraInclusao DESC, HX.Sequencia DESC
) PAROU
OUTER APPLY (
  SELECT TOP (1) NI.VALOR_UNITARIO AS valor_unitario
  FROM dbo.VDNOTAI NI
  INNER JOIN dbo.VDNOTAC NC ON NC.EMPRESA=NI.EMPRESA AND NC.FILIAL=NI.FILIAL AND NC.ENTRADA_SAIDA=NI.ENTRADA_SAIDA AND NC.PESSOA=NI.PESSOA AND NC.NOTA_FISCAL=NI.NOTA_FISCAL AND NC.SERIE=NI.SERIE
  WHERE NI.EMPRESA=@empresa_contexto AND NI.LotePedidoVenda=LI.Lote AND NI.SequenciaLotePedidoVenda=LI.Sequencia AND NI.ITEM=LI.Item
    AND NI.ENTRADA_SAIDA='S' AND ISNULL(NC.FLAG_CANCELADO,'N')<>'S'
  ORDER BY NI.DATA_INCLUSAO,NI.NOTA_FISCAL
) FISCAL
LEFT JOIN dbo.CEITEM E ON E.EMPRESA=@empresa_contexto AND E.ITEM=LI.Item
WHERE LI.PedidoSequencial = @pedido_sequencial AND LI.Lote = @lote
  AND C.INSTRUCAO = 2908 AND C.SITUACAO = 'E' AND O.Quantidade > 0;

-- Todas as liberações do mesmo pedido, sem limitar às etapas visíveis do Kanban.
SELECT LI.Lote AS lote,MAX(L.Descricao) AS descricao,MAX(L.FlagOperacao) AS operacao_lote,MIN(LI.FlagSituacao) AS estagio_minimo,MAX(LI.FlagSituacao) AS estagio_maximo,COUNT(*) AS itens,
  SUM(LI.Quantidade) AS quantidade,SUM(LI.Quantidade*${sqlPrecoLiquidoPedido('PI')}) AS valor,CONVERT(VARCHAR(23),MIN(L.DataHoraInclusao),126) AS liberado_em
FROM dbo.VDPVENDAC P
INNER JOIN dbo.VDPVendaLoteItem LI ON LI.PedidoSequencial=P.PEDIDOSEQUENCIAL
INNER JOIN dbo.VDPVENDAI PI ON PI.EMPRESA=P.EMPRESA AND PI.FILIAL=P.FILIAL AND PI.COLECAO=P.COLECAO AND PI.PESSOA=P.PESSOA AND PI.PEDIDO=P.PEDIDO AND PI.SEQUENCIA=LI.SequenciaItem AND PI.ITEM=LI.Item
INNER JOIN dbo.VDPVENDALOTE L ON L.Lote=LI.Lote AND (L.Empresa=P.EMPRESA OR (L.Empresa IS NULL AND P.EMPRESA=1))
WHERE P.EMPRESA=@empresa_contexto AND P.DATA_EMISSAO>=CONVERT(DATE,'20250101',112) AND P.PEDIDOSEQUENCIAL=@pedido_sequencial
  AND P.STATUS NOT LIKE 'C%' AND L.Situacao=1 AND LI.Quantidade>0
GROUP BY LI.Lote ORDER BY LI.Lote;

SELECT COALESCE(SUM(CASE WHEN PI.QTDE_PEDIDA>Q.quantidade_comprometida THEN PI.QTDE_PEDIDA-Q.quantidade_comprometida ELSE 0 END),0) AS quantidade,
  COALESCE(SUM((CASE WHEN PI.QTDE_PEDIDA>Q.quantidade_comprometida THEN PI.QTDE_PEDIDA-Q.quantidade_comprometida ELSE 0 END)*${sqlPrecoLiquidoPedido('PI')}),0) AS valor,
  COALESCE(SUM(CASE WHEN PI.QTDE_PEDIDA>Q.quantidade_comprometida THEN 1 ELSE 0 END),0) AS itens,
  COALESCE(MAX(CASE WHEN PI.QTDE_ENTREGUE>0 AND PI.QTDE_PEDIDA>PI.QTDE_ENTREGUE THEN 1 ELSE 0 END),0) AS entrega_parcial
FROM dbo.VDPVENDAC P
INNER JOIN dbo.VDPVENDAI PI ON PI.EMPRESA=P.EMPRESA AND PI.FILIAL=P.FILIAL AND PI.COLECAO=P.COLECAO AND PI.PESSOA=P.PESSOA AND PI.PEDIDO=P.PEDIDO
OUTER APPLY (
  SELECT SUM(CASE WHEN LEG_OP.fisico=1 THEN A.Quantidade ELSE 0 END) AS quantidade
  FROM dbo.VDPVendaLoteItem A
  INNER JOIN dbo.VDPVENDALOTE L ON L.Lote=A.Lote AND (L.Empresa=P.EMPRESA OR (L.Empresa IS NULL AND P.EMPRESA=1))
  OUTER APPLY(SELECT CASE WHEN ${sqlLoteLegadoFisico('A','L','P.EMPRESA','P.PEDIDOSEQUENCIAL')} THEN 1 ELSE 0 END AS fisico) LEG_OP
  WHERE NOT ${sqlLoteComNotaCancelada('A','P.EMPRESA','P.PEDIDOSEQUENCIAL')} AND A.PedidoSequencial=P.PEDIDOSEQUENCIAL AND A.SequenciaItem=PI.SEQUENCIA AND L.Situacao=1 AND A.Quantidade>0
) ALOC
OUTER APPLY(SELECT SUM(comprometida_adicional) AS quantidade FROM #DET_REGULARIZACOES REG WHERE REG.pedido_sequencial=P.PEDIDOSEQUENCIAL AND REG.item=PI.ITEM AND REG.sequencia=PI.SEQUENCIA) REG_ALOC
${sqlAlocacaoHistoricaCompleta('PI','P')}
${sqlSaldoAlocacaoExpedicao('PI','Q','CASE WHEN ISNULL(HIST_ALOC.quantidade,0)>ISNULL(REG_ALOC.quantidade,0) THEN HIST_ALOC.quantidade ELSE REG_ALOC.quantidade END')}
WHERE P.EMPRESA=@empresa_contexto AND P.DATA_EMISSAO>=CONVERT(DATE,'20250101',112) AND P.PEDIDOSEQUENCIAL=@pedido_sequencial AND P.STATUS NOT LIKE 'C%';

-- Pedido completo: saldo de entrega, independentemente do lote e das autorizações.
SELECT PI.SEQUENCIA AS sequencia,PI.ITEM AS codigo,${sqlPrecoLiquidoPedido('PI')} AS valor_unitario,PI.FlagEstagio AS estagio,
  COALESCE(NULLIF(RTRIM(PI.DESCRICAO),''),RTRIM(E.DESCRICAO)) AS descricao,
  ISNULL(PI.QTDE_PEDIDA,0) AS quantidade_pedida,
  ISNULL(PI.QTDE_ENTREGUE,0) AS quantidade_entregue,
  CASE WHEN ISNULL(PI.QTDE_PEDIDA,0)>ISNULL(PI.QTDE_ENTREGUE,0)
    THEN ISNULL(PI.QTDE_PEDIDA,0)-ISNULL(PI.QTDE_ENTREGUE,0) ELSE 0 END AS quantidade_pendente
FROM dbo.VDPVENDAC P
INNER JOIN dbo.VDPVENDAI PI ON PI.EMPRESA=P.EMPRESA AND PI.FILIAL=P.FILIAL AND PI.COLECAO=P.COLECAO AND PI.PESSOA=P.PESSOA AND PI.PEDIDO=P.PEDIDO
LEFT JOIN dbo.CEITEM E ON E.EMPRESA=PI.EMPRESA AND E.ITEM=PI.ITEM
WHERE P.EMPRESA=@empresa_contexto AND P.DATA_EMISSAO>=CONVERT(DATE,'20250101',112) AND P.PEDIDOSEQUENCIAL=@pedido_sequencial AND P.STATUS NOT LIKE 'C%'
ORDER BY PI.SEQUENCIA;

SELECT DISTINCT N.FILIAL AS filial,RTRIM(N.SERIE) AS serie,CONVERT(VARCHAR(60),N.NOTA_FISCAL) AS numero
FROM dbo.VDPVendaLoteItem LI JOIN dbo.VDPVENDALOTE L ON L.Lote=LI.Lote AND (L.Empresa=@empresa_contexto OR (L.Empresa IS NULL AND @empresa_contexto=1))
JOIN dbo.VDNOTAI NI ON NI.EMPRESA=@empresa_contexto AND NI.LotePedidoVenda=LI.Lote AND NI.SequenciaLotePedidoVenda=LI.Sequencia AND NI.ITEM=LI.Item AND NI.ENTRADA_SAIDA='S'
JOIN dbo.VDNOTAC N ON N.EMPRESA=NI.EMPRESA AND N.FILIAL=NI.FILIAL AND N.ENTRADA_SAIDA=NI.ENTRADA_SAIDA AND N.PESSOA=NI.PESSOA AND N.NOTA_FISCAL=NI.NOTA_FISCAL AND N.SERIE=NI.SERIE
WHERE LI.PedidoSequencial=@pedido_sequencial AND LI.Lote=@lote AND ISNULL(N.FLAG_CANCELADO,'N')<>'S'
UNION
SELECT DISTINCT C.FILIAL,'R',CONVERT(VARCHAR(60),C.ORCAMENTO)
FROM dbo.VDPVendaLoteItem LI JOIN dbo.VDPVENDALOTE L ON L.Lote=LI.Lote AND (L.Empresa=@empresa_contexto OR (L.Empresa IS NULL AND @empresa_contexto=1))
JOIN dbo.VDORCAMENTOIORIGEM O ON O.Empresa=@empresa_contexto AND O.TipoDocumentoOrigem='L' AND O.Documento=LI.Lote AND O.SequenciaOrigem=LI.Sequencia AND O.Item=LI.Item
JOIN dbo.VDORCAMENTOC C ON C.EMPRESA=O.Empresa AND C.FILIAL=O.Filial AND C.ORCAMENTO=O.Orcamento AND C.PEDIDO=LI.PedidoSequencial
WHERE LI.PedidoSequencial=@pedido_sequencial AND LI.Lote=@lote AND C.INSTRUCAO=2902 AND C.SITUACAO='E';

SELECT DISTINCT 'CT-e lançado' AS descricao,CONVERT(VARCHAR(23),CO.DATA_INCLUSAO,126) AS ocorreu_em,CO.USUARIO_INCLUSAO AS usuario_decis,
 CONCAT('CT-e ',CO.NOTA_FISCAL,'/',RTRIM(CO.SERIE),' · Filial ',CO.FILIAL) AS observacao,RTRIM(T.NOME) AS transportadora,CO.VALOR_TOTAL AS valor_frete,'DECIS' AS origem,'LOTE' AS escopo
FROM dbo.VDPVendaLoteItem LI JOIN dbo.VDPVENDALOTE L ON L.Lote=LI.Lote AND (L.Empresa=@empresa_contexto OR (L.Empresa IS NULL AND @empresa_contexto=1))
JOIN dbo.VDNOTAI NI ON NI.EMPRESA=@empresa_contexto AND NI.LotePedidoVenda=LI.Lote AND NI.SequenciaLotePedidoVenda=LI.Sequencia AND NI.ITEM=LI.Item AND NI.ENTRADA_SAIDA='S'
JOIN dbo.VDNOTAC NT ON NT.EMPRESA=NI.EMPRESA AND NT.FILIAL=NI.FILIAL AND NT.ENTRADA_SAIDA=NI.ENTRADA_SAIDA AND NT.PESSOA=NI.PESSOA AND NT.NOTA_FISCAL=NI.NOTA_FISCAL AND NT.SERIE=NI.SERIE AND ISNULL(NT.FLAG_CANCELADO,'N')<>'S'
JOIN dbo.VDNOTADEVOLUCAO REF ON REF.EmpresaDevolucao=NI.EMPRESA AND REF.FilialDevolucao=NI.FILIAL AND REF.Entrada_SaidaDevolucao=NI.ENTRADA_SAIDA AND REF.PessoaDevolucao=NI.PESSOA AND REF.Nota_FiscalDevolucao=NI.NOTA_FISCAL AND REF.SerieDevolucao=NI.SERIE
JOIN dbo.VDNOTAC CO ON CO.EMPRESA=REF.Empresa AND CO.FILIAL=REF.Filial AND CO.ENTRADA_SAIDA=REF.Entrada_Saida AND CO.PESSOA=REF.Pessoa AND CO.NOTA_FISCAL=REF.Nota_Fiscal AND CO.SERIE=REF.Serie
LEFT JOIN dbo.CGPESSOA T ON T.PESSOA=CO.PESSOA
WHERE LI.PedidoSequencial=@pedido_sequencial AND LI.Lote=@lote AND CO.ENTRADA_SAIDA='E' AND CO.MOVIMENTACAO_FISCAL IN(1353,2353) AND ISNULL(CO.FLAG_CANCELADO,'N')<>'S';
`;

export const consultaHistoricoHubExpedicao=`WITH COTACAO AS (
  SELECT
    C.empresa_id,
    C.tipo_documento,
    C.numero_documento,
    C.codigo_chave,
    C.criado_em,
    C.criado_por_usuario_id,
    C.escolhido_em,
    C.escolhido_por_usuario_id,
    C.transportadora_escolhida_id,
    COALESCE(NULLIF(T.nome_fantasia, ''), T.razao_social) AS transportadora
  FROM cotacoes_frete C
  LEFT JOIN transportadoras T ON T.id = C.transportadora_escolhida_id
  WHERE C.empresa_id = $1
    AND CONCAT_WS('|', C.empresa_id, C.tipo_documento, C.numero_documento, C.codigo_chave) = $2
    AND NOT C.excluido
),
ESCOLHAS AS (
  SELECT
    H.criado_em AS ocorreu_em,
    H.usuario_id AS usuario_hub,
    COALESCE(NULLIF(T.nome_fantasia, ''), T.razao_social) AS transportadora,
    EXISTS (
      SELECT 1
      FROM cotacoes_frete_timeline A
      WHERE A.empresa_id = H.empresa_id
        AND A.tipo_documento = H.tipo_documento
        AND A.numero_documento = H.numero_documento
        AND A.codigo_chave = H.codigo_chave
        AND A.transportadora_id = H.transportadora_id
        AND A.tipo_evento = 'ESCOLHA_AUTOMATICA_TRANSPORTADORA_PEDIDO'
        AND A.criado_em BETWEEN H.criado_em - INTERVAL '5 seconds' AND H.criado_em + INTERVAL '30 seconds'
    ) AS automatica
  FROM COTACAO C
  INNER JOIN cotacoes_frete_timeline H
    ON H.empresa_id = C.empresa_id
    AND H.tipo_documento = C.tipo_documento
    AND H.numero_documento = C.numero_documento
    AND H.codigo_chave = C.codigo_chave
  LEFT JOIN transportadoras T ON T.id = H.transportadora_id
  WHERE H.tipo_evento = 'APROVACAO_ANALISTA'
),
EVENTOS AS (
  SELECT
    'COTAÇÃO DE FRETE ABERTA'::TEXT AS descricao,
    C.criado_em AS ocorreu_em,
    C.criado_por_usuario_id AS usuario_hub,
    'Cotação recebida pelo Hub.'::TEXT AS observacao,
    NULL::TEXT AS transportadora,
    FALSE AS automatica,
    NULL::NUMERIC AS valor_frete
  FROM COTACAO C
  UNION ALL
  SELECT
    'TRANSPORTADORA ESCOLHIDA',
    E.ocorreu_em,
    E.usuario_hub,
    NULL::TEXT,
    E.transportadora,
    E.automatica,
    NULL::NUMERIC
  FROM ESCOLHAS E
  UNION ALL
  SELECT
    'TRANSPORTADORA ESCOLHIDA',
    C.escolhido_em,
    C.escolhido_por_usuario_id,
    NULL::TEXT,
    C.transportadora,
    EXISTS (
      SELECT 1
      FROM cotacoes_frete_timeline A
      WHERE A.empresa_id = C.empresa_id
        AND A.tipo_documento = C.tipo_documento
        AND A.numero_documento = C.numero_documento
        AND A.codigo_chave = C.codigo_chave
        AND A.transportadora_id = C.transportadora_escolhida_id
        AND A.tipo_evento = 'ESCOLHA_AUTOMATICA_TRANSPORTADORA_PEDIDO'
        AND A.criado_em BETWEEN C.escolhido_em - INTERVAL '5 seconds' AND C.escolhido_em + INTERVAL '30 seconds'
    ),
    NULL::NUMERIC
  FROM COTACAO C
  WHERE C.escolhido_em IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM ESCOLHAS E WHERE E.transportadora = C.transportadora)
  UNION ALL
  SELECT
    H.tipo_evento,
    H.criado_em,
    H.usuario_id,
    H.descricao,
    COALESCE(NULLIF(TR.nome_fantasia,''),TR.razao_social,NULLIF(H.dados_evento->>'transportadora_nome','')),
    FALSE,
    CASE WHEN H.dados_evento->>'valor_frete' ~ '^[0-9]+([.][0-9]+)?$' THEN (H.dados_evento->>'valor_frete')::NUMERIC
      WHEN H.dados_evento->>'valor_frete_transportadora' ~ '^[0-9]+([.][0-9]+)?$' THEN (H.dados_evento->>'valor_frete_transportadora')::NUMERIC END
  FROM COTACAO C
  INNER JOIN cotacoes_frete_historicos H
    ON H.empresa_id = C.empresa_id
    AND H.tipo_documento = C.tipo_documento
    AND H.numero_documento = C.numero_documento
    AND H.codigo_chave = C.codigo_chave
  LEFT JOIN transportadoras TR ON TR.id=CASE WHEN H.dados_evento->>'transportadora_id' ~ '^[0-9]{1,18}$' THEN (H.dados_evento->>'transportadora_id')::BIGINT END
)
SELECT
  E.descricao,
  E.ocorreu_em,
  E.observacao,
  E.usuario_hub,
  CASE WHEN E.automatica THEN 'Escolha automática' WHEN E.descricao='RESPOSTA_TRANSPORTADORA' THEN COALESCE(U.nome,'Resposta da transportadora') ELSE U.nome END AS usuario,
  E.transportadora,
  E.valor_frete,
  E.automatica,
  'CONTROL S HUB' AS origem,
  'LOTE' AS escopo
FROM EVENTOS E
LEFT JOIN usuarios U ON U.id = E.usuario_hub
ORDER BY E.ocorreu_em;`;


