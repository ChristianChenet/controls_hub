import {sqlPrecoLiquidoPedido} from './valoresPedidoExpedicao.js';
import {sqlTabelaRegularizacoes} from './regularizacaoFluxoSql.js';
import {sqlLoteFisicoMaterializado,sqlAlocacaoHistoricaCompleta} from './operacaoLoteLegado.js';
import {sqlCodigoMarketplaceExpedicao,sqlFiltroMarketplaceExpedicao,sqlFiltroPedidoExpedicao,sqlPassagensExpedicao} from './filtrosAdicionaisExpedicao.js';
import {sqlEtapasPosterioresExpedicao,sqlDocumentosHubExpedicao} from './etapasPosterioresExpedicaoSql.js';
import {sqlSaldoAlocacaoExpedicao} from './saldoAlocacaoExpedicao.js';
export const consultaDecisExpedicao=`-- Fase 1. A etapa solicitada é carregada sob demanda.
-- Empresa/filial/pedido sequencial/lote/item mantêm liberações parciais separadas.
SET NOCOUNT ON;
${sqlTabelaRegularizacoes('#EXP_REGULARIZACOES')}
DECLARE @hub XML = TRY_CAST(@cotacoes_hub AS XML);

SELECT
  N.value('@cotacao_id', 'VARCHAR(180)') AS cotacao_id,
  N.value('@codigo_chave', 'VARCHAR(80)') AS codigo_chave,
  N.value('@pedido', 'INT') AS pedido,
  N.value('@lote', 'INT') AS lote,
  N.value('@filial_cotacao', 'INT') AS filial_cotacao,
  CAST(NULLIF(N.value('@criado_em', 'VARCHAR(30)'), '') AS DATETIME2) AS criado_em,
  CAST(NULLIF(N.value('@escolhido_em', 'VARCHAR(30)'), '') AS DATETIME2) AS escolhido_em,
  N.value('@pendente', 'BIT') AS pendente
INTO #EXP_HUB
FROM @hub.nodes('/cotacoes/c') X(N);
CREATE INDEX IX_EXP_HUB ON #EXP_HUB (pedido, lote, filial_cotacao, codigo_chave);
SELECT
  N.value('@cotacao_id', 'VARCHAR(180)') AS cotacao_id,
  I.value('@codigo', 'INT') AS codigo,
  I.value('@cubagem', 'DECIMAL(28, 8)') AS cubagem_unitaria
INTO #EXP_HUB_CUBAGEM
FROM @hub.nodes('/cotacoes/c') X(N)
CROSS APPLY N.nodes('i') Y(I);
CREATE INDEX IX_EXP_HUB_CUBAGEM ON #EXP_HUB_CUBAGEM (cotacao_id, codigo);

${sqlDocumentosHubExpedicao}
SELECT DISTINCT N.PEDIDO AS pedido_sequencial INTO #EXP_PEDIDOS_OPERACAO FROM dbo.VDNOTAC N
INNER HASH JOIN #EXP_DOCUMENTOS_HUB H ON H.filial=N.FILIAL AND H.serie=RTRIM(N.SERIE) AND TRY_CAST(H.numero AS BIGINT)=N.NOTA_FISCAL
WHERE @etapa IN('EM_CARGA','AGUARDANDO_RETIRADA') AND N.EMPRESA=@empresa_contexto AND N.ENTRADA_SAIDA='S' AND ISNULL(N.FLAG_CANCELADO,'N')<>'S' AND N.PEDIDO IS NOT NULL
 AND (@pedido IS NULL OR @pedido_observacao=1 OR EXISTS(SELECT 1 FROM dbo.VDPVENDAC BP WHERE BP.EMPRESA=N.EMPRESA AND BP.PEDIDOSEQUENCIAL=N.PEDIDO AND BP.PEDIDO=@pedido))
 AND (H.carga_id IS NOT NULL OR H.mdfe_id IS NOT NULL OR H.edi_id IS NOT NULL OR UPPER(H.tipo_entrega)='RETIRADA') OPTION(RECOMPILE);
CREATE UNIQUE CLUSTERED INDEX IX_EXP_PEDIDOS_OPERACAO ON #EXP_PEDIDOS_OPERACAO(pedido_sequencial);
-- O CT-e só entra na coluna se houver documento emitido no período.
SELECT DISTINCT N.PEDIDO AS pedido_sequencial INTO #EXP_PEDIDOS_CTE
FROM dbo.VDNOTAC C
JOIN dbo.VDNOTADEVOLUCAO R ON R.Empresa=C.EMPRESA AND R.Filial=C.FILIAL AND R.Pessoa=C.PESSOA AND R.Entrada_Saida=C.ENTRADA_SAIDA AND R.Nota_Fiscal=C.NOTA_FISCAL AND R.Serie=C.SERIE
JOIN dbo.VDNOTAC N ON N.EMPRESA=R.EmpresaDevolucao AND N.FILIAL=R.FilialDevolucao AND N.PESSOA=R.PessoaDevolucao AND N.ENTRADA_SAIDA=R.Entrada_SaidaDevolucao AND N.NOTA_FISCAL=R.Nota_FiscalDevolucao AND N.SERIE=R.SerieDevolucao
WHERE @etapa='CTE_EMITIDO' AND @entrada_inicial IS NOT NULL AND @nao_etapas=''
 AND N.EMPRESA=@empresa_contexto AND N.ENTRADA_SAIDA='S'
 AND C.ENTRADA_SAIDA='E' AND C.MOVIMENTACAO_FISCAL IN(1353,2353)
 AND ISNULL(C.FLAG_CANCELADO,'N')<>'S'
 AND (C.DATA_INCLUSAO>=@entrada_inicial OR (C.DATA_INCLUSAO IS NULL AND C.DATA_EMISSAO>=@entrada_inicial))
OPTION(RECOMPILE);
CREATE UNIQUE CLUSTERED INDEX IX_EXP_PEDIDOS_CTE ON #EXP_PEDIDOS_CTE(pedido_sequencial);
SELECT
  P.EMPRESA,
  P.FILIAL,
  P.COLECAO,
  P.PESSOA,
  P.PEDIDO,
  P.PEDIDOSEQUENCIAL,
  P.DATA_EMISSAO,
  P.DATA_INCLUSAO,
  P.DATA_ENTREGA,P.VALOR_TOTAL_SERVICOS,
  ${sqlCodigoMarketplaceExpedicao} AS codigo_marketplace,
  P.VENDEDOR,
  P.DEPARTAMENTOVENDEDOR,
  P.TRANSPORTADORA,
  P.CidadeObra,
  P.UFObra
INTO #EXP_PEDIDOS
FROM dbo.VDPVENDAC P
WHERE P.EMPRESA = @empresa_contexto AND P.DATA_EMISSAO>=CONVERT(DATE,'20250101',112)
  AND P.STATUS NOT LIKE 'C%'
  AND (@etapa<>'CTE_EMITIDO' OR @entrada_inicial IS NULL OR @nao_etapas<>'' OR EXISTS(SELECT 1 FROM #EXP_PEDIDOS_CTE C WHERE C.pedido_sequencial=P.PEDIDOSEQUENCIAL))
  AND (@etapa NOT IN('EM_CARGA','AGUARDANDO_RETIRADA') OR EXISTS(SELECT 1 FROM #EXP_PEDIDOS_OPERACAO OP WHERE OP.pedido_sequencial=P.PEDIDOSEQUENCIAL))
  AND (@etapa<>'NF_VENDA_FUTURA' OR EXISTS(SELECT 1 FROM dbo.VDNOTAC VF WHERE VF.EMPRESA=P.EMPRESA AND VF.PEDIDO=P.PEDIDOSEQUENCIAL AND VF.ENTRADA_SAIDA='S' AND VF.MOVIMENTACAO_FISCAL IN(5922,6922) AND ISNULL(VF.FLAG_CANCELADO,'N')<>'S'))
  AND (@etapa<>'AGUARDANDO_ALOCACAO' OR EXISTS(SELECT 1 FROM dbo.VDPVENDAI PEND_ATUAL WHERE PEND_ATUAL.EMPRESA=P.EMPRESA AND PEND_ATUAL.FILIAL=P.FILIAL AND PEND_ATUAL.COLECAO=P.COLECAO AND PEND_ATUAL.PESSOA=P.PESSOA AND PEND_ATUAL.PEDIDO=P.PEDIDO AND ISNULL(PEND_ATUAL.QTDE_PEDIDA,0)>ISNULL(PEND_ATUAL.QTDE_ENTREGUE,0)))
  AND (@etapa NOT IN('EM_FATURAMENTO','EM_COTACAO') OR @nao_etapas<>'' OR P.PEDIDOSEQUENCIAL IN(
    SELECT LI.PedidoSequencial FROM dbo.VDPVendaLoteItem LI
    WHERE LI.FlagSituacao IN(251,261,262)
  ))
  AND (@etapa<>'EM_APROVACAO' OR @nao_etapas<>'' OR EXISTS(SELECT 1 FROM dbo.VDPVENDAI APR WHERE APR.EMPRESA=P.EMPRESA AND APR.FILIAL=P.FILIAL AND APR.COLECAO=P.COLECAO AND APR.PESSOA=P.PESSOA AND APR.PEDIDO=P.PEDIDO AND APR.FlagEstagio IN(0,51,101,151,181,201,211,212,281,291,292)) OR EXISTS(SELECT 1 FROM dbo.VDPVendaLoteItem APR_L LEFT JOIN dbo.VDPVENDAI AI ON AI.EMPRESA=P.EMPRESA AND AI.FILIAL=P.FILIAL AND AI.COLECAO=P.COLECAO AND AI.PESSOA=P.PESSOA AND AI.PEDIDO=P.PEDIDO AND AI.ITEM=APR_L.Item AND AI.SEQUENCIA=APR_L.SequenciaItem WHERE APR_L.PedidoSequencial=P.PEDIDOSEQUENCIAL AND AI.FlagEstagio IS NULL AND APR_L.FlagSituacao IN(0,51,101,151,181,201,211,212,281,291,292)))
  AND (@etapa<>'AGUARDANDO_SEPARACAO' OR @nao_etapas<>'' OR EXISTS(SELECT 1 FROM dbo.VDPVENDAI ATUAL_AG WHERE ATUAL_AG.EMPRESA=P.EMPRESA AND ATUAL_AG.FILIAL=P.FILIAL AND ATUAL_AG.COLECAO=P.COLECAO AND ATUAL_AG.PESSOA=P.PESSOA AND ATUAL_AG.PEDIDO=P.PEDIDO AND ATUAL_AG.FlagEstagio IN(301,351,352,401)))
  AND (@etapa<>'EM_SEPARACAO' OR @nao_etapas<>'' OR EXISTS(SELECT 1 FROM dbo.VDPVENDAI SEP_ATUAL WHERE SEP_ATUAL.EMPRESA=P.EMPRESA AND SEP_ATUAL.FILIAL=P.FILIAL AND SEP_ATUAL.COLECAO=P.COLECAO AND SEP_ATUAL.PESSOA=P.PESSOA AND SEP_ATUAL.PEDIDO=P.PEDIDO AND SEP_ATUAL.FlagEstagio=451))
  AND (@data_inicial IS NULL OR P.DATA_EMISSAO >= @data_inicial)
  AND (@data_final IS NULL OR P.DATA_EMISSAO < DATEADD(DAY, 1, @data_final))
  AND (@departamentos = '' OR CHARINDEX(',' + CONVERT(VARCHAR(12), P.DEPARTAMENTOVENDEDOR) + ',', ',' + @departamentos + ',') > 0)
  AND (@filiais = '' OR CHARINDEX(',' + CONVERT(VARCHAR(12), P.FILIAL) + ',', ',' + @filiais + ',') > 0)
  AND (@transportadoras = '' OR CHARINDEX(',' + CONVERT(VARCHAR(12), P.TRANSPORTADORA) + ',', ',' + @transportadoras + ',') > 0)
  AND (@departamento IS NULL OR P.DEPARTAMENTOVENDEDOR = @departamento)
  AND ${sqlFiltroPedidoExpedicao}
  AND ${sqlFiltroMarketplaceExpedicao}
  AND (@filial IS NULL OR P.FILIAL = @filial)
  AND (@cliente_busca = '' OR CONVERT(VARCHAR(20), P.PESSOA) = @cliente_busca OR EXISTS (
    SELECT 1 FROM dbo.CGPESSOA C WHERE C.PESSOA = P.PESSOA
      AND C.NOME COLLATE Latin1_General_CI_AI LIKE '%' + @cliente_busca + '%'))
  AND (@vendedor_busca = '' OR CONVERT(VARCHAR(20), P.VENDEDOR) = @vendedor_busca OR EXISTS (
    SELECT 1 FROM dbo.CGPESSOA V WHERE V.PESSOA = P.VENDEDOR
      AND V.NOME COLLATE Latin1_General_CI_AI LIKE '%' + @vendedor_busca + '%')) OPTION(RECOMPILE);

CREATE UNIQUE CLUSTERED INDEX IX_EXP_PEDIDOS ON #EXP_PEDIDOS (PEDIDOSEQUENCIAL);

-- Materializa as liberações uma vez. O histórico é lido só para a etapa solicitada.
SELECT
  LI.PedidoSequencial,
  LI.Lote,
  LI.Sequencia,
  LI.SequenciaItem,
  LI.Item,
  LI.Quantidade,
  LI.FlagSituacao,
  CASE WHEN @etapa IN('EM_FATURAMENTO','EM_COTACAO') AND LI.FlagSituacao NOT IN(251,261,262) THEN LI.FlagSituacao ELSE CASE WHEN @etapa='EM_APROVACAO' AND LI.FlagSituacao>=251 AND PI_ATUAL.FlagEstagio IN(0,51,101,151,181,201,211,212,281,291,292) THEN LI.FlagSituacao ELSE COALESCE(PI_ATUAL.FlagEstagio,LI.FlagSituacao) END END AS estagio_pedido,
  LI.DataHoraInclusao,
  LI.UsuarioInclusao,
  L.Descricao,
  L.FlagOperacao,
  L.DataHoraInclusao AS data_lote,
  L.UsuarioInclusao AS usuario_lote
INTO #EXP_ALOCACOES
FROM #EXP_PEDIDOS P
INNER JOIN dbo.VDPVendaLoteItem LI
  ON LI.PedidoSequencial = P.PEDIDOSEQUENCIAL
INNER JOIN dbo.VDPVENDALOTE L
  ON L.Lote = LI.Lote
  AND (L.Empresa = P.EMPRESA OR (P.EMPRESA=1 AND L.Empresa IS NULL AND (@etapa<>'EM_SEPARACAO' OR (L.FlagOperacao IN(0,2) AND EXISTS(SELECT 1 FROM dbo.VDPVENDAI PN WHERE PN.EMPRESA=P.EMPRESA AND PN.FILIAL=P.FILIAL AND PN.COLECAO=P.COLECAO AND PN.PESSOA=P.PESSOA AND PN.PEDIDO=P.PEDIDO AND PN.ITEM=LI.Item AND PN.SEQUENCIA=LI.SequenciaItem AND PN.QTDE_PEDIDA>ISNULL(PN.QTDE_ENTREGUE,0))))))
LEFT JOIN dbo.VDPVENDAI PI_ATUAL ON PI_ATUAL.EMPRESA=P.EMPRESA AND PI_ATUAL.FILIAL=P.FILIAL AND PI_ATUAL.COLECAO=P.COLECAO AND PI_ATUAL.PESSOA=P.PESSOA AND PI_ATUAL.PEDIDO=P.PEDIDO AND PI_ATUAL.ITEM=LI.Item AND PI_ATUAL.SEQUENCIA=LI.SequenciaItem
WHERE L.Situacao = 1
  AND (@etapa<>'ENTREGUE_RETIRADA' OR @entrada_inicial IS NULL OR @nao_etapas<>'' OR
    (COALESCE(PI_ATUAL.FlagEstagio,LI.FlagSituacao)=701 AND (
      COALESCE(LI.DataHoraInclusao,L.DataHoraInclusao)>=@entrada_inicial OR EXISTS(
       SELECT 1 FROM dbo.VDPVendaLoteHistorico H WHERE H.Lote=LI.Lote AND H.SequenciaLoteItem=LI.Sequencia AND H.DataHoraInclusao>=@entrada_inicial
      )
    )) OR EXISTS(
      SELECT 1 FROM dbo.VDPVendaLoteHistorico H WHERE H.Lote=LI.Lote AND H.SequenciaLoteItem=LI.Sequencia AND H.FlagEstagioAtual=701 AND H.DataHoraInclusao>=@entrada_inicial
    ) OR EXISTS(
      SELECT 1 FROM dbo.VDPVendaCodigoAuxiliar X WHERE X.Empresa=P.EMPRESA AND X.Filial=P.FILIAL AND X.Colecao=P.COLECAO AND X.Pessoa=P.PESSOA AND X.Pedido=P.PEDIDO
       AND X.FlagPerfilCodigo IN(801,802) AND X.FlagSituacao=831 AND COALESCE(X.DataHoraAlteracao,X.DataHoraInclusao)>=@entrada_inicial
    ))
  AND (LI.Quantidade>0 OR (@etapa='EM_SEPARACAO' AND PI_ATUAL.FlagEstagio=451 AND LI.Quantidade=0))
  AND (@etapa<>'EM_SEPARACAO' OR @nao_etapas<>'' OR COALESCE(PI_ATUAL.FlagEstagio,LI.FlagSituacao)=451)
  AND (@nao_etapas<>'' OR @etapa NOT IN('EM_APROVACAO','EM_COTACAO','EM_FATURAMENTO') OR
    (@etapa='EM_APROVACAO' AND COALESCE(PI_ATUAL.FlagEstagio,LI.FlagSituacao) IN(0,51,101,151,181,201,211,212,281,291,292)) OR
    (@etapa IN('EM_COTACAO','EM_FATURAMENTO') AND LI.FlagSituacao IN(251,261,262) AND COALESCE(PI_ATUAL.FlagEstagio,LI.FlagSituacao) IN(251,261,262))) OPTION(RECOMPILE);
CREATE INDEX IX_EXP_ALOCACOES ON #EXP_ALOCACOES (PedidoSequencial, Lote, SequenciaItem);


CREATE INDEX IX_EXP_ALOCACOES_ORIGEM ON #EXP_ALOCACOES(Lote,Sequencia,Item);
SELECT C.EMPRESA,C.FILIAL,C.ORCAMENTO,C.PEDIDO,C.DataHoraInclusao,C.DATA_ALTERACAO
INTO #EXP_DOC_DEV
FROM dbo.VDORCAMENTOC C
INNER JOIN (SELECT DISTINCT PedidoSequencial FROM #EXP_ALOCACOES) P ON P.PedidoSequencial=C.PEDIDO
WHERE C.EMPRESA=@empresa_contexto AND C.INSTRUCAO=2908 AND C.SITUACAO='E' OPTION(RECOMPILE);
CREATE UNIQUE CLUSTERED INDEX IX_EXP_DOC_DEV ON #EXP_DOC_DEV(EMPRESA,FILIAL,ORCAMENTO);
-- Devoluções efetivadas vinculadas explicitamente ao lote e à sequência original.
SELECT LI.Lote,LI.Sequencia,LI.Item,LI.PedidoSequencial,
  SUM(O.Quantidade) AS quantidade_devolvida,
  MAX(I.PRECO_UNITARIO) AS preco_devolucao,
  MAX(COALESCE(C.DataHoraInclusao,C.DATA_ALTERACAO)) AS devolvido_em
INTO #EXP_DEV_ORIGEM
FROM #EXP_DOC_DEV C
INNER JOIN dbo.VDORCAMENTOIORIGEM O ON O.Empresa=C.EMPRESA AND O.Filial=C.FILIAL AND O.Orcamento=C.ORCAMENTO AND O.TipoDocumentoOrigem='L'
INNER JOIN #EXP_ALOCACOES LI ON LI.Lote=O.Documento AND LI.Sequencia=O.SequenciaOrigem AND LI.Item=O.Item AND LI.PedidoSequencial=C.PEDIDO
INNER JOIN dbo.VDORCAMENTOI I ON I.EMPRESA=O.Empresa AND I.FILIAL=O.Filial AND I.ORCAMENTO=O.Orcamento AND I.SEQUENCIA=O.Sequencia AND I.ITEM=O.Item
WHERE O.Quantidade>0
GROUP BY LI.Lote,LI.Sequencia,LI.Item,LI.PedidoSequencial
OPTION (FORCE ORDER);
CREATE UNIQUE CLUSTERED INDEX IX_EXP_DEV_ORIGEM ON #EXP_DEV_ORIGEM(Lote,Sequencia);

-- Lê documentos fiscais uma única vez para os poucos itens efetivamente devolvidos.
SELECT D.Lote,D.Sequencia,NI.VALOR_UNITARIO,
  ROW_NUMBER() OVER(PARTITION BY D.Lote,D.Sequencia ORDER BY NI.DATA_INCLUSAO,NI.NOTA_FISCAL) AS ordem
INTO #EXP_FISCAL_DEV
FROM dbo.VDNOTAI NI
INNER HASH JOIN #EXP_DEV_ORIGEM D ON NI.LotePedidoVenda=D.Lote AND NI.SequenciaLotePedidoVenda=D.Sequencia AND NI.ITEM=D.Item
INNER JOIN dbo.VDNOTAC NC ON NC.EMPRESA=NI.EMPRESA AND NC.FILIAL=NI.FILIAL AND NC.ENTRADA_SAIDA=NI.ENTRADA_SAIDA AND NC.PESSOA=NI.PESSOA AND NC.NOTA_FISCAL=NI.NOTA_FISCAL AND NC.SERIE=NI.SERIE
WHERE @etapa='SEPARADO' AND NI.EMPRESA=@empresa_contexto AND NI.ENTRADA_SAIDA='S' AND ISNULL(NC.FLAG_CANCELADO,'N')<>'S'
OPTION (RECOMPILE);
CREATE INDEX IX_EXP_FISCAL_DEV ON #EXP_FISCAL_DEV(Lote,Sequencia,ordem);

SELECT HX.Lote,HX.SequenciaLoteItem,HX.FlagEstagioAtual AS estagio,HX.DataHoraInclusao AS ocorreu_em,
  ROW_NUMBER() OVER (PARTITION BY HX.Lote,HX.SequenciaLoteItem ORDER BY HX.DataHoraInclusao DESC,HX.Sequencia DESC) AS ordem
INTO #EXP_PAROU
FROM #EXP_DEV_ORIGEM D
INNER JOIN dbo.VDPVendaLoteHistorico HX ON HX.Lote=D.Lote AND HX.SequenciaLoteItem=D.Sequencia
WHERE HX.FlagEstagioAtual > 0 AND HX.DataHoraInclusao <= D.devolvido_em;
CREATE INDEX IX_EXP_PAROU ON #EXP_PAROU(Lote,SequenciaLoteItem,ordem);
SELECT D.Lote,D.Sequencia,MAX(COALESCE(C.DataHoraInclusao,C.DATA_ALTERACAO)) AS saiu_em
INTO #EXP_SAIDA_DEV
FROM #EXP_DEV_ORIGEM D
LEFT JOIN #EXP_PAROU HP ON HP.Lote=D.Lote AND HP.SequenciaLoteItem=D.Sequencia AND HP.ordem=1
INNER JOIN dbo.VDORCAMENTOC C ON C.EMPRESA=@empresa_contexto AND C.PEDIDO=D.PedidoSequencial
INNER JOIN dbo.VDORCAMENTOIORIGEM O ON O.Empresa=C.EMPRESA AND O.Filial=C.FILIAL AND O.Orcamento=C.ORCAMENTO AND O.TipoDocumentoOrigem='L'
  AND O.Documento=D.Lote AND O.SequenciaOrigem=D.Sequencia AND O.Item=D.Item
INNER JOIN dbo.VDORCAMENTOI I ON I.EMPRESA=O.Empresa AND I.FILIAL=O.Filial AND I.ORCAMENTO=O.Orcamento AND I.SEQUENCIA=O.Sequencia AND I.ITEM=O.Item
WHERE (HP.estagio IS NULL OR HP.estagio<501) AND C.INSTRUCAO=2902 AND C.SITUACAO='E' AND COALESCE(C.DataHoraInclusao,C.DATA_ALTERACAO)<=D.devolvido_em
GROUP BY D.Lote,D.Sequencia
OPTION (FORCE ORDER);
CREATE UNIQUE CLUSTERED INDEX IX_EXP_SAIDA_DEV ON #EXP_SAIDA_DEV(Lote,Sequencia);

SELECT D.Lote,D.Sequencia,D.quantidade_devolvida,D.devolvido_em,
  COALESCE(F.VALOR_UNITARIO,D.preco_devolucao,0) AS preco_original,
  CASE WHEN S.saiu_em IS NOT NULL THEN 1 ELSE 0 END AS teve_saida
INTO #EXP_DEVOLUCOES
FROM #EXP_DEV_ORIGEM D
LEFT JOIN #EXP_FISCAL_DEV F ON F.Lote=D.Lote AND F.Sequencia=D.Sequencia AND F.ordem=1
LEFT JOIN #EXP_SAIDA_DEV S ON S.Lote=D.Lote AND S.Sequencia=D.Sequencia;
CREATE UNIQUE CLUSTERED INDEX IX_EXP_DEVOLUCOES ON #EXP_DEVOLUCOES(Lote,Sequencia);


SELECT
  H.Lote,
  H.SequenciaLoteItem,
  H.FlagEstagioAtual,
  H.DataHoraInclusao,
  H.UsuarioInclusao,
  MAX(CASE WHEN GA.codigo <> GP.codigo OR H.FlagEstagioAnterior IS NULL
    THEN H.DataHoraInclusao END) OVER (
    PARTITION BY H.Lote, H.SequenciaLoteItem, GA.codigo) AS entrada_grupo,
  ROW_NUMBER() OVER (PARTITION BY H.Lote, H.SequenciaLoteItem
    ORDER BY H.DataHoraInclusao DESC, H.Sequencia DESC) AS ordem
INTO #EXP_HISTORICO
FROM #EXP_ALOCACOES A
INNER JOIN dbo.VDPVendaLoteHistorico H
  ON H.Lote = A.Lote
  AND H.SequenciaLoteItem = A.Sequencia
CROSS APPLY (
  SELECT CASE
    WHEN H.FlagEstagioAtual IN (0, 51, 101, 151, 181, 201, 211, 212, 281, 291, 292) THEN 'APROVACAO'
    WHEN H.FlagEstagioAtual IN (251, 261, 262) THEN 'FATURAMENTO'
    WHEN H.FlagEstagioAtual IN (301, 351, 352, 401) THEN 'AGUARDANDO_SEPARACAO'
    ELSE CONVERT(VARCHAR(30), H.FlagEstagioAtual) END AS codigo
) GA
CROSS APPLY (
  SELECT CASE
    WHEN H.FlagEstagioAnterior IN (0, 51, 101, 151, 181, 201, 211, 212, 281, 291, 292) THEN 'APROVACAO'
    WHEN H.FlagEstagioAnterior IN (251, 261, 262) THEN 'FATURAMENTO'
    WHEN H.FlagEstagioAnterior IN (301, 351, 352, 401) THEN 'AGUARDANDO_SEPARACAO'
    ELSE CONVERT(VARCHAR(30), H.FlagEstagioAnterior) END AS codigo
) GP
WHERE H.FlagEstagioAtual IS NOT NULL
  AND @etapa <> 'AGUARDANDO_ALOCACAO'
  AND (H.FlagEstagioAnterior IS NULL OR H.FlagEstagioAnterior <> H.FlagEstagioAtual);
CREATE INDEX IX_EXP_HISTORICO ON #EXP_HISTORICO (Lote, SequenciaLoteItem, ordem);

${sqlEtapasPosterioresExpedicao}
${sqlPassagensExpedicao}

SELECT
  P.PEDIDOSEQUENCIAL,
  LI.Lote,
  LI.Descricao AS descricao_lote,
  LI.FlagOperacao,
  LI.Sequencia AS sequencia_lote_item,
  LI.SequenciaItem,
  LI.Item,
  FASE.quantidade AS Quantidade,
  FASE.etapa AS etapa_final,
  FASE.etiqueta AS etiqueta_final,
  COALESCE(CASE WHEN DEV.quantidade_devolvida >= LI.Quantidade AND FASE.etapa IS NULL AND LI.estagio_pedido<>451 THEN CASE WHEN DEV.teve_saida=1 AND ISNULL(PAROU.estagio,0)<501 THEN 501 ELSE COALESCE(PAROU.estagio,-2908) END END, LI.estagio_pedido, LI.FlagSituacao, H.FlagEstagioAtual) AS estagio,
  COALESCE(FASE.entrou_em,CASE WHEN DEV.quantidade_devolvida >= LI.Quantidade AND FASE.etapa IS NULL AND LI.estagio_pedido<>451 THEN COALESCE(PAROU.ocorreu_em, DEV.devolvido_em) ELSE COALESCE(H.entrada_grupo, H.DataHoraInclusao, LI.DataHoraInclusao, LI.data_lote) END) AS entrou_em,
  CASE WHEN FASE.etapa IS NULL THEN CASE WHEN ISNULL(DEV.quantidade_devolvida,0)>FASE.quantidade THEN FASE.quantidade ELSE ISNULL(DEV.quantidade_devolvida,0) END ELSE 0 END AS quantidade_devolvida,
  COALESCE(DEV.preco_original,FP.preco_fiscal) AS preco_original,
  COALESCE(H.UsuarioInclusao, LI.UsuarioInclusao, LI.usuario_lote) AS usuario_decis,
  COALESCE(COT.Cotacao, 0) AS cotacao_decis,
  COT.Filial AS filial_cotacao,
  HUB.cotacao_id,
  HUB.criado_em AS cotacao_aberta_em,
  HUB.escolhido_em,
  HUB.pendente AS cotacao_pendente
INTO #EXP_LIBERACOES
FROM #EXP_PEDIDOS P
INNER JOIN #EXP_ALOCACOES LI
  ON LI.PedidoSequencial = P.PEDIDOSEQUENCIAL
LEFT JOIN #EXP_HISTORICO H
  ON H.Lote = LI.Lote
  AND H.SequenciaLoteItem = LI.Sequencia
  AND H.ordem = 1
LEFT JOIN #EXP_DEVOLUCOES DEV ON DEV.Lote = LI.Lote AND DEV.Sequencia = LI.Sequencia
LEFT JOIN #EXP_PAROU PAROU ON PAROU.Lote = LI.Lote AND PAROU.SequenciaLoteItem = LI.Sequencia AND PAROU.ordem = 1
CROSS APPLY (
 SELECT PS.quantidade,PS.etapa,PS.etiqueta,PS.entrou_em
 FROM #EXP_POSTERIORES PS WHERE PS.Lote=LI.Lote AND PS.Sequencia=LI.Sequencia AND (LI.estagio_pedido<>451 OR PS.etapa IN('NF_VENDA_FUTURA','ESTORNO_INTERNO','EM_CARGA','AGUARDANDO_MDFE','MDFE_EMITIDO','EM_EDI','AGUARDANDO_RETIRADA','CTE_EMITIDO') OR (PS.etapa='ENTREGUE_RETIRADA' AND PS.etiqueta='ENTREGA CONFIRMADA · INTELIPOST'))
 UNION ALL
 SELECT CAST(LI.Quantidade AS DECIMAL(28,6))-ISNULL(SUM(PS.quantidade),0),CAST(NULL AS VARCHAR(60)),CAST(NULL AS VARCHAR(80)),CAST(NULL AS DATETIME2)
 FROM #EXP_POSTERIORES PS WHERE PS.Lote=LI.Lote AND PS.Sequencia=LI.Sequencia AND (LI.estagio_pedido<>451 OR PS.etapa IN('NF_VENDA_FUTURA','ESTORNO_INTERNO','EM_CARGA','AGUARDANDO_MDFE','MDFE_EMITIDO','EM_EDI','AGUARDANDO_RETIRADA','CTE_EMITIDO') OR (PS.etapa='ENTREGUE_RETIRADA' AND PS.etiqueta='ENTREGA CONFIRMADA · INTELIPOST'))
 HAVING CAST(LI.Quantidade AS DECIMAL(28,6))>ISNULL(SUM(PS.quantidade),0) OR (@etapa='EM_SEPARACAO' AND LI.estagio_pedido=451 AND LI.Quantidade=0)
) FASE
OUTER APPLY (
  SELECT TOP (1)
    C.Empresa,
    C.Cotacao,
    C.Filial
  FROM dbo.GFCOTACAO C
  WHERE C.EmpresaPedido = P.EMPRESA
    AND C.FilialPedido = P.FILIAL
    AND C.ColecaoPedido = P.COLECAO
    AND C.PessoaPedido = P.PESSOA
    AND C.Pedido = P.PEDIDO
    AND C.Lote = LI.Lote
    AND C.Situacao <> 5
    AND C.DataHoraExclusao IS NULL
  ORDER BY
    C.DataHoraInclusao DESC,
    C.Cotacao DESC
) COT
OUTER APPLY (
  SELECT TOP (1)
    J.cotacao_id,
    J.criado_em,
    J.escolhido_em,
    J.pendente
  FROM #EXP_HUB J
  WHERE J.pedido = P.PEDIDO
    AND J.lote = LI.Lote
    AND J.filial_cotacao = COT.Filial
    AND J.codigo_chave = CONCAT(P.PEDIDO, '-', COT.Cotacao)
  ORDER BY
    J.criado_em DESC
) HUB
OUTER APPLY(SELECT MAX(NI.VALOR_UNITARIO) AS preco_fiscal FROM dbo.VDNOTAC N JOIN dbo.VDNOTAI NI ON NI.EMPRESA=N.EMPRESA AND NI.FILIAL=N.FILIAL AND NI.PESSOA=N.PESSOA AND NI.NOTA_FISCAL=N.NOTA_FISCAL AND NI.SERIE=N.SERIE AND NI.ENTRADA_SAIDA=N.ENTRADA_SAIDA WHERE @etapa='NF_VENDA_FUTURA' AND FASE.etapa='NF_VENDA_FUTURA' AND N.EMPRESA=P.EMPRESA AND N.PEDIDO=P.PEDIDOSEQUENCIAL AND NI.ITEM=LI.Item AND N.MOVIMENTACAO_FISCAL IN(5922,6922) AND ISNULL(N.FLAG_CANCELADO,'N')<>'S' AND ((NI.LotePedidoVenda=LI.Lote AND NI.SequenciaLotePedidoVenda=LI.Sequencia) OR EXISTS(SELECT 1 FROM dbo.VDORCAMENTOIORIGEM O WHERE O.Empresa=N.EMPRESA AND O.Filial=N.FILIAL AND O.Orcamento=N.ROMANEIO AND O.TipoDocumentoOrigem='L' AND O.Documento=LI.Lote AND O.SequenciaOrigem=LI.Sequencia AND O.Item=LI.Item))) FP
WHERE (FASE.etapa=@etapa OR (FASE.etapa IS NULL AND (
 (@etapa='EM_APROVACAO' AND COALESCE(CASE WHEN DEV.quantidade_devolvida >= LI.Quantidade AND FASE.etapa IS NULL AND LI.estagio_pedido<>451 THEN CASE WHEN DEV.teve_saida=1 AND ISNULL(PAROU.estagio,0)<501 THEN 501 ELSE COALESCE(PAROU.estagio,-2908) END END, LI.estagio_pedido, LI.FlagSituacao, H.FlagEstagioAtual) IN(0,51,101,151,181,201,211,212,281,291,292))
 OR (@etapa IN('EM_COTACAO','EM_FATURAMENTO') AND COALESCE(CASE WHEN DEV.quantidade_devolvida >= LI.Quantidade AND FASE.etapa IS NULL AND LI.estagio_pedido<>451 THEN CASE WHEN DEV.teve_saida=1 AND ISNULL(PAROU.estagio,0)<501 THEN 501 ELSE COALESCE(PAROU.estagio,-2908) END END, LI.estagio_pedido, LI.FlagSituacao, H.FlagEstagioAtual) IN(251,261,262))
 OR (@etapa='AGUARDANDO_SEPARACAO' AND COALESCE(CASE WHEN DEV.quantidade_devolvida >= LI.Quantidade AND FASE.etapa IS NULL AND LI.estagio_pedido<>451 THEN CASE WHEN DEV.teve_saida=1 AND ISNULL(PAROU.estagio,0)<501 THEN 501 ELSE COALESCE(PAROU.estagio,-2908) END END, LI.estagio_pedido, LI.FlagSituacao, H.FlagEstagioAtual) IN(301,351,352,401))
 OR (@etapa='EM_SEPARACAO' AND COALESCE(CASE WHEN DEV.quantidade_devolvida >= LI.Quantidade AND FASE.etapa IS NULL AND LI.estagio_pedido<>451 THEN CASE WHEN DEV.teve_saida=1 AND ISNULL(PAROU.estagio,0)<501 THEN 501 ELSE COALESCE(PAROU.estagio,-2908) END END, LI.estagio_pedido, LI.FlagSituacao, H.FlagEstagioAtual)=451)
 OR (@etapa='ENTREGUE_RETIRADA' AND COALESCE(LI.estagio_pedido,LI.FlagSituacao,H.FlagEstagioAtual)=701)
 OR (@etapa='SEPARADO' AND COALESCE(CASE WHEN DEV.quantidade_devolvida >= LI.Quantidade AND FASE.etapa IS NULL AND LI.estagio_pedido<>451 THEN CASE WHEN DEV.teve_saida=1 AND ISNULL(PAROU.estagio,0)<501 THEN 501 ELSE COALESCE(PAROU.estagio,-2908) END END, LI.estagio_pedido, LI.FlagSituacao, H.FlagEstagioAtual)=501))))
 AND NOT EXISTS(SELECT 1 FROM #EXP_DEV_FISCAL DF WHERE DF.Lote=LI.Lote AND DF.Sequencia=LI.Sequencia)
 AND (@lote IS NULL OR LI.Lote = @lote)
  -- A chave completa da nota evita confundir notas de filiais diferentes.
  AND NOT EXISTS (
    SELECT 1
    FROM dbo.GFCOTACAO NC
    INNER JOIN dbo.VDNOTAC NF
      ON NF.EMPRESA = NC.EmpresaNotaFiscal
      AND NF.FILIAL = NC.FilialNotaFiscal
      AND NF.ENTRADA_SAIDA = NC.EntradaSaidaNotaFiscal
      AND NF.PESSOA = NC.PessoaNotaFiscal
      AND NF.NOTA_FISCAL = NC.NotaFiscal
      AND NF.SERIE = NC.SerieNotaFiscal
    WHERE NC.EmpresaPedido = P.EMPRESA
      AND NC.FilialPedido = P.FILIAL
      AND NC.ColecaoPedido = P.COLECAO
      AND NC.PessoaPedido = P.PESSOA
      AND NC.Pedido = P.PEDIDO
      AND NC.Lote = LI.Lote
      AND NC.Cotacao = COT.Cotacao
      AND NC.Empresa = COT.Empresa
      AND NC.Filial = COT.Filial
      AND NF.FLAG_CANCELADO = 'S'
      AND NOT EXISTS (
        SELECT 1
        FROM dbo.VDNOTAC V
        WHERE V.EMPRESA = NF.EMPRESA
          AND V.FILIAL = NF.FILIAL
          AND V.PEDIDO = NF.PEDIDO
          AND V.ROMANEIO = NF.ROMANEIO
          AND ISNULL(V.FLAG_CANCELADO, 'N') <> 'S'
      )
  ) OPTION (RECOMPILE, FORCE ORDER);

CREATE CLUSTERED INDEX IX_EXP_LIBERACOES
  ON #EXP_LIBERACOES (PEDIDOSEQUENCIAL, Lote, SequenciaItem);

;WITH CLASSIFICADOS AS (
  SELECT
    R.PEDIDOSEQUENCIAL,
    R.Lote,
    R.descricao_lote,
    R.FlagOperacao,
    R.sequencia_lote_item,
    R.SequenciaItem,
    R.Item,
    R.Quantidade,
    R.quantidade_devolvida,
    R.preco_original,
    R.estagio,
    R.entrou_em,
    R.usuario_decis,
    R.cotacao_decis,
    R.filial_cotacao,
    R.cotacao_id,
    R.cotacao_aberta_em,
    R.escolhido_em,
    R.cotacao_pendente,
    COALESCE(R.etapa_final,CASE
      WHEN R.estagio IN (0, 51, 101, 151, 181, 201, 211, 212, 281, 291, 292) THEN 'EM_APROVACAO'
      WHEN R.estagio IN (251, 261, 262)
        AND R.cotacao_decis > 0
        AND ISNULL(R.cotacao_pendente, 1) = 1 THEN 'EM_COTACAO'
      WHEN R.estagio IN (251, 261, 262) THEN 'EM_FATURAMENTO'
      WHEN R.estagio IN (301, 351, 352, 401) THEN 'AGUARDANDO_SEPARACAO'
      WHEN R.estagio = 451 THEN 'EM_SEPARACAO'
      WHEN R.estagio = 501 THEN 'SEPARADO'
      WHEN R.estagio = 701 THEN 'ENTREGUE_RETIRADA'
    END) AS etapa,
    COALESCE(R.etiqueta_final,CASE
      WHEN R.Quantidade=0 THEN 'LOTE SEM SALDO'
      WHEN R.quantidade_devolvida >= R.Quantidade THEN NULL
      WHEN R.estagio = 0 THEN 'AGUARD. APROVAÇÃO COMERCIAL'
      WHEN R.estagio IN (51, 181) THEN 'ESTOQUE REPROVADO'
      WHEN R.estagio = 101 THEN 'AGUARD. APROVAÇÃO ESTOQUE'
      WHEN R.estagio IN (151, 201, 211, 212, 281, 291, 292) THEN 'AGUARD. APROVAÇÃO FINANCEIRO / FATURAMENTO'
    END) AS etiqueta
  FROM #EXP_LIBERACOES R
),
REG_CONTROLES AS (
 SELECT R.*,ISNULL(K.quantidade,0) AS reg_conhecida,ISNULL(U.quantidade,0) AS reg_sem_lote,D.disponivel,O.ordem_etapa,
  SUM(D.disponivel) OVER(PARTITION BY R.PEDIDOSEQUENCIAL,R.Item,R.SequenciaItem,R.Lote ORDER BY O.ordem_etapa DESC,R.entrou_em DESC,R.sequencia_lote_item ROWS UNBOUNDED PRECEDING)-D.disponivel AS antes_lote
 FROM CLASSIFICADOS R
 OUTER APPLY(SELECT SUM(quantidade) AS quantidade FROM #EXP_REGULARIZACOES G WHERE G.pedido_sequencial=R.PEDIDOSEQUENCIAL AND G.item=R.Item AND G.sequencia=R.SequenciaItem AND G.lote=R.Lote) K
 OUTER APPLY(SELECT SUM(quantidade) AS quantidade FROM #EXP_REGULARIZACOES G WHERE G.pedido_sequencial=R.PEDIDOSEQUENCIAL AND G.item=R.Item AND G.sequencia=R.SequenciaItem AND G.lote IS NULL) U
 CROSS APPLY(SELECT CASE WHEN R.etapa<>'NF_VENDA_FUTURA' AND R.Quantidade>0 THEN R.Quantidade ELSE 0 END AS disponivel) D
 CROSS APPLY(SELECT CASE R.etapa WHEN 'ENTREGUE_RETIRADA' THEN 100 WHEN 'CTE_EMITIDO' THEN 90 WHEN 'AGUARDANDO_RETIRADA' THEN 80 WHEN 'EM_EDI' THEN 70 WHEN 'MDFE_EMITIDO' THEN 60 WHEN 'AGUARDANDO_MDFE' THEN 55 WHEN 'EM_CARGA' THEN 50 WHEN 'SEPARADO' THEN 40 WHEN 'EM_SEPARACAO' THEN 30 WHEN 'AGUARDANDO_SEPARACAO' THEN 20 WHEN 'EM_FATURAMENTO' THEN 10 ELSE 0 END AS ordem_etapa) O
),
REG_APLICADA AS (
 SELECT R.*,K.quantidade AS reg_deduzida,R.disponivel-K.quantidade AS disponivel_restante FROM REG_CONTROLES R
 CROSS APPLY(SELECT CASE WHEN R.reg_conhecida>R.antes_lote THEN CASE WHEN R.reg_conhecida-R.antes_lote<R.disponivel THEN R.reg_conhecida-R.antes_lote ELSE R.disponivel END ELSE 0 END AS quantidade) K
),
REG_SALDOS AS (
 SELECT R.*,SUM(R.disponivel_restante) OVER(PARTITION BY R.PEDIDOSEQUENCIAL,R.Item,R.SequenciaItem ORDER BY R.ordem_etapa DESC,R.entrou_em DESC,R.Lote,R.sequencia_lote_item ROWS UNBOUNDED PRECEDING)-R.disponivel_restante AS antes_pedido FROM REG_APLICADA R
),
ITENS_ETAPA AS (
  SELECT
    P.PEDIDOSEQUENCIAL,
    R.Lote AS lote,
    R.descricao_lote,
    R.FlagOperacao AS operacao_lote,
    R.sequencia_lote_item,
    R.Item AS item,
    R.SequenciaItem AS sequencia_item,
    CASE WHEN R.Quantidade>ISNULL(REG_SALDO.quantidade,0) THEN R.Quantidade-ISNULL(REG_SALDO.quantidade,0) ELSE 0 END AS quantidade,
    R.quantidade_devolvida,
    (CASE WHEN R.Quantidade>ISNULL(REG_SALDO.quantidade,0) THEN R.Quantidade-ISNULL(REG_SALDO.quantidade,0) ELSE 0 END) * CASE WHEN R.etapa='NF_VENDA_FUTURA' THEN COALESCE(R.preco_original,${sqlPrecoLiquidoPedido('I')},0) ELSE CASE WHEN I.ITEM IS NOT NULL THEN ${sqlPrecoLiquidoPedido('I')} ELSE COALESCE(R.preco_original,0) END END AS valor,
    CASE
      WHEN R.etapa = 'EM_COTACAO' THEN COALESCE(R.cotacao_aberta_em, R.entrou_em)
      WHEN R.etapa = 'EM_FATURAMENTO' THEN
        CASE WHEN R.escolhido_em > R.entrou_em THEN R.escolhido_em ELSE R.entrou_em END
      ELSE R.entrou_em
    END AS entrou_em,
    R.usuario_decis,
    CASE WHEN @etapa='EM_SEPARACAO' AND I.QTDE_PEDIDA>0 AND ISNULL(I.QTDE_ENTREGUE,0)>=I.QTDE_PEDIDA THEN 'ENTREGA REGISTRADA' ELSE R.etiqueta END AS etiqueta,
    R.cotacao_id,
    R.cotacao_decis,
    R.estagio,
    (CASE WHEN R.Quantidade>ISNULL(REG_SALDO.quantidade,0) THEN R.Quantidade-ISNULL(REG_SALDO.quantidade,0) ELSE 0 END) * COALESCE(CUBA.unitaria, 0) AS cubagem,
    CASE WHEN CUBA.unitaria IS NULL THEN 1 ELSE 0 END AS itens_sem_cubagem
  FROM #EXP_PEDIDOS P
  INNER JOIN REG_SALDOS R
    ON R.PEDIDOSEQUENCIAL = P.PEDIDOSEQUENCIAL
  CROSS APPLY(SELECT R.reg_deduzida+CASE WHEN R.reg_sem_lote>R.antes_pedido THEN CASE WHEN R.reg_sem_lote-R.antes_pedido<R.disponivel_restante THEN R.reg_sem_lote-R.antes_pedido ELSE R.disponivel_restante END ELSE 0 END AS quantidade) REG_SALDO
  LEFT JOIN dbo.VDPVENDAI I
    ON I.EMPRESA = P.EMPRESA
    AND I.FILIAL = P.FILIAL
    AND I.COLECAO = P.COLECAO
    AND I.PESSOA = P.PESSOA
    AND I.PEDIDO = P.PEDIDO
    AND I.ITEM = R.Item
    AND I.SEQUENCIA = R.SequenciaItem
  LEFT JOIN dbo.CEITEM E ON E.EMPRESA = P.EMPRESA AND E.ITEM = R.Item
  OUTER APPLY (
    SELECT MAX(HC.cubagem_unitaria) AS unitaria
    FROM #EXP_HUB_CUBAGEM HC
    WHERE HC.cotacao_id = R.cotacao_id AND HC.codigo = R.Item
  ) HUBC
  CROSS APPLY (SELECT COALESCE(HUBC.unitaria, CASE WHEN E.AlturaEmbalado > 0 AND E.LarguraEmbalado > 0 AND E.ProfundidadeEmbalado > 0
      THEN CAST(E.AlturaEmbalado AS FLOAT) * E.LarguraEmbalado * E.ProfundidadeEmbalado / 1000000000.0 END) AS unitaria) CUBA
  WHERE (I.ITEM IS NOT NULL OR R.quantidade_devolvida>0 OR R.etapa='NF_VENDA_FUTURA')
    AND R.etapa = @etapa
    AND NOT (@etapa='EM_APROVACAO' AND R.estagio IN(51,181))
    AND (R.Quantidade>ISNULL(REG_SALDO.quantidade,0) OR (@etapa='EM_SEPARACAO' AND R.Quantidade=0 AND ISNULL(REG_SALDO.quantidade,0)=0))
    AND @etapa <> 'AGUARDANDO_ALOCACAO'
    AND (@lote IS NULL OR R.Lote = @lote)
  UNION ALL
  SELECT
    P.PEDIDOSEQUENCIAL,
    NULL,
    NULL,
    NULL,
    NULL,
    I.ITEM,
    I.SEQUENCIA,
    I.QTDE_PEDIDA - PEND.quantidade_comprometida,
    CAST(0 AS DECIMAL(28, 4)),
    (I.QTDE_PEDIDA - PEND.quantidade_comprometida) * ${sqlPrecoLiquidoPedido('I')},
    COALESCE(I.DATA_ALTERACAO, I.DataHoraInclusao, P.DATA_INCLUSAO),
    COALESCE(I.USUARIO_ALTERACAO, I.UsuarioInclusao),
    NULL,
    NULL,
    0,
    0,
    (I.QTDE_PEDIDA - PEND.quantidade_comprometida) * COALESCE(CUBA.unitaria, 0),
    CASE WHEN CUBA.unitaria IS NULL THEN 1 ELSE 0 END
  FROM #EXP_PEDIDOS P
  INNER JOIN dbo.VDPVENDAI I
    ON I.EMPRESA = P.EMPRESA
    AND I.FILIAL = P.FILIAL
    AND I.COLECAO = P.COLECAO
    AND I.PESSOA = P.PESSOA
    AND I.PEDIDO = P.PEDIDO
  LEFT JOIN dbo.CEITEM E ON E.EMPRESA = P.EMPRESA AND E.ITEM = I.ITEM
  CROSS APPLY (SELECT CASE WHEN E.AlturaEmbalado > 0 AND E.LarguraEmbalado > 0 AND E.ProfundidadeEmbalado > 0
      THEN CAST(E.AlturaEmbalado AS FLOAT) * E.LarguraEmbalado * E.ProfundidadeEmbalado / 1000000000.0 END AS unitaria) CUBA
  OUTER APPLY (
    SELECT SUM(CASE WHEN LEG_OP.fisico=1 THEN A.Quantidade ELSE 0 END) AS quantidade
    FROM #EXP_ALOCACOES A
    OUTER APPLY(SELECT CASE WHEN ${sqlLoteFisicoMaterializado('A')} THEN 1 ELSE 0 END AS fisico) LEG_OP
    OUTER APPLY(SELECT SUM(X.quantidade) AS quantidade FROM #EXP_POSTERIORES X WHERE X.Lote=A.Lote AND X.Sequencia=A.Sequencia AND X.etapa='ESTORNO_INTERNO') FIM
    WHERE A.PedidoSequencial = P.PEDIDOSEQUENCIAL
      AND A.SequenciaItem = I.SEQUENCIA
  ) ALOC
  OUTER APPLY(SELECT SUM(comprometida_adicional) AS quantidade FROM #EXP_REGULARIZACOES REG WHERE REG.pedido_sequencial=P.PEDIDOSEQUENCIAL AND REG.item=I.ITEM AND REG.sequencia=I.SEQUENCIA) REG_ALOC
  ${sqlAlocacaoHistoricaCompleta('I','P')}
${sqlSaldoAlocacaoExpedicao('I','PEND','CASE WHEN ISNULL(HIST_ALOC.quantidade,0)>ISNULL(REG_ALOC.quantidade,0) THEN HIST_ALOC.quantidade ELSE REG_ALOC.quantidade END')}
  WHERE @etapa = 'AGUARDANDO_ALOCACAO'
    AND @lote IS NULL
    AND I.QTDE_PEDIDA > PEND.quantidade_comprometida

  UNION ALL
  SELECT P.PEDIDOSEQUENCIAL,REG.lote,CASE WHEN REG.tipo='LEGADO' THEN 'Pedido antigo regularizado' ELSE 'Transferência entre lojas' END,0,NULL,
   REG.item,REG.sequencia,REG.quantidade,CAST(0 AS DECIMAL(28,4)),REG.quantidade*REG.valor_unitario,REG.entrou_em,NULL,
   CASE WHEN REG.tipo='LEGADO' THEN 'PEDIDO ANTIGO' WHEN REG.etapa='ENTREGUE_RETIRADA' THEN 'TRANSFERÊNCIA RECEBIDA' ELSE 'TRANSFERÊNCIA ENTRE LOJAS' END,
   NULL,0,CASE WHEN REG.etapa='ENTREGUE_RETIRADA' THEN 701 ELSE 501 END,
   REG.quantidade*COALESCE(CASE WHEN E.AlturaEmbalado>0 AND E.LarguraEmbalado>0 AND E.ProfundidadeEmbalado>0 THEN CAST(E.AlturaEmbalado AS FLOAT)*E.LarguraEmbalado*E.ProfundidadeEmbalado/1000000000.0 END,0),
   CASE WHEN E.AlturaEmbalado>0 AND E.LarguraEmbalado>0 AND E.ProfundidadeEmbalado>0 THEN 0 ELSE 1 END
  FROM #EXP_REGULARIZACOES REG JOIN #EXP_PEDIDOS P ON P.PEDIDOSEQUENCIAL=REG.pedido_sequencial
  LEFT JOIN dbo.CEITEM E ON E.EMPRESA=P.EMPRESA AND E.ITEM=REG.item
  WHERE REG.etapa=@etapa AND (@lote IS NULL OR REG.lote=@lote)
)
SELECT * INTO #EXP_ITENS_ETAPA FROM ITENS_ETAPA OPTION(RECOMPILE);
CREATE INDEX IX_EXP_ITENS_ETAPA ON #EXP_ITENS_ETAPA(PEDIDOSEQUENCIAL,lote,sequencia_item);

;WITH GRUPOS AS (
  SELECT
    I.PEDIDOSEQUENCIAL,
    I.lote,
    MAX(I.descricao_lote) AS descricao_lote,
    MAX(I.operacao_lote) AS operacao_lote,
    COUNT(DISTINCT I.sequencia_item) AS itens,
    SUM(I.quantidade) AS quantidade,
    SUM(I.quantidade_devolvida) AS quantidade_devolvida,
    CAST(SUM(I.valor) AS DECIMAL(28, 2)) AS valor,
    SUM(I.cubagem) AS cubagem,
    SUM(I.itens_sem_cubagem) AS itens_sem_cubagem,
    MIN(I.entrou_em) AS entrou_em,
    MAX(I.cotacao_id) AS cotacao_id,
    MAX(I.cotacao_decis) AS cotacao_decis,
    MAX(I.etiqueta) AS etiqueta,
    MIN(I.estagio) AS estagio_minimo,
    MAX(I.estagio) AS estagio_maximo
  FROM #EXP_ITENS_ETAPA I
  GROUP BY
    I.PEDIDOSEQUENCIAL,
    I.lote
)
SELECT
  P.EMPRESA AS empresa_decis,
  P.FILIAL AS filial,
  P.PEDIDO AS pedido,
  P.codigo_marketplace,
  P.PEDIDOSEQUENCIAL AS pedido_sequencial,
  P.PESSOA AS pessoa,
  P.COLECAO AS colecao,
  CONVERT(VARCHAR(10), P.DATA_EMISSAO, 23) AS data_pedido,
  CONVERT(VARCHAR(10),CASE WHEN P.VALOR_TOTAL_SERVICOS>0 THEN P.DATA_ENTREGA END,23) AS data_encerramento_obra,
  CAST(CASE WHEN P.VALOR_TOTAL_SERVICOS>0 THEN 1 ELSE 0 END AS BIT) AS tem_servico,
  CAST(CASE WHEN P.VALOR_TOTAL_SERVICOS>0 AND P.DATA_ENTREGA<CONVERT(DATE,GETDATE()) THEN 1 ELSE 0 END AS BIT) AS obra_encerrada,
  P.DEPARTAMENTOVENDEDOR AS departamento_id,
  P.TRANSPORTADORA AS transportadora_id,
  DEP.DESCRICAO AS departamento,
  CLI.NOME AS cliente,
  VEN.NOME AS vendedor,
  P.CidadeObra AS cidade,
  P.UFObra AS uf,
  G.lote,
  G.descricao_lote,
  G.operacao_lote,
  G.itens,
  G.quantidade,
  G.valor,
  G.cubagem,
  G.itens_sem_cubagem,
  CONVERT(VARCHAR(23), G.entrou_em, 126) AS entrou_em,
  G.cotacao_id,
  G.cotacao_decis,
  G.etiqueta,
  G.quantidade_devolvida,
  STUFF((
    SELECT DISTINCT
      '|' + E.etiqueta
    FROM #EXP_ITENS_ETAPA E
    WHERE E.PEDIDOSEQUENCIAL = G.PEDIDOSEQUENCIAL
      AND E.lote = G.lote
      AND E.etiqueta IS NOT NULL
    FOR XML PATH(''), TYPE
  ).value('.', 'NVARCHAR(MAX)'), 1, 1, '') AS etiquetas_texto,
  G.estagio_minimo,
  G.estagio_maximo,
  CAST(CASE WHEN EXISTS(SELECT 1 FROM #EXP_POSTERIORES PS WHERE PS.PedidoSequencial=P.PEDIDOSEQUENCIAL AND PS.Lote=G.lote AND PS.etapa<>@etapa) OR (
    SELECT COUNT(DISTINCT R.Lote)
    FROM #EXP_ALOCACOES R
    WHERE R.PEDIDOSEQUENCIAL = P.PEDIDOSEQUENCIAL AND R.Quantidade>ISNULL((SELECT SUM(F.quantidade) FROM #EXP_POSTERIORES F WHERE F.Lote=R.Lote AND F.Sequencia=R.Sequencia AND F.etapa='ESTORNO_INTERNO'),0)
  ) > 1 OR (G.lote IS NULL AND EXISTS (
    SELECT 1
    FROM #EXP_ALOCACOES R
    WHERE R.PEDIDOSEQUENCIAL = P.PEDIDOSEQUENCIAL
  )) OR EXISTS (
    SELECT 1
    FROM dbo.VDPVENDAI PI
    WHERE PI.EMPRESA = P.EMPRESA
      AND PI.FILIAL = P.FILIAL
      AND PI.COLECAO = P.COLECAO
      AND PI.PESSOA = P.PESSOA
      AND PI.PEDIDO = P.PEDIDO
      AND PI.QTDE_ENTREGUE > 0
      AND PI.QTDE_PEDIDA > PI.QTDE_ENTREGUE
  ) OR (
    G.lote IS NOT NULL AND EXISTS (
      SELECT 1
      FROM dbo.VDPVENDAI PI
      WHERE PI.EMPRESA = P.EMPRESA
        AND PI.FILIAL = P.FILIAL
        AND PI.COLECAO = P.COLECAO
        AND PI.PESSOA = P.PESSOA
        AND PI.PEDIDO = P.PEDIDO
        AND PI.QTDE_PEDIDA > ISNULL(PI.QTDE_ENTREGUE, 0)
        AND PI.QTDE_PEDIDA > ISNULL(PI.QTDE_ENTREGUE,0) + ISNULL(PI.QuantidadeAutorizacaoEntrega,0)
        AND PI.QTDE_PEDIDA > ISNULL((
          SELECT SUM(CASE WHEN LEG_OP.fisico=1 THEN A.Quantidade ELSE 0 END)
          FROM #EXP_ALOCACOES A
    OUTER APPLY(SELECT CASE WHEN ${sqlLoteFisicoMaterializado('A')} THEN 1 ELSE 0 END AS fisico) LEG_OP
          WHERE A.PedidoSequencial=P.PEDIDOSEQUENCIAL AND A.SequenciaItem=PI.SEQUENCIA
        ),0)
    )
  ) THEN 1 ELSE 0 END AS BIT) AS parcial,
  COUNT(*) OVER () AS total,
  SUM(G.valor) OVER () AS valor_total_etapa,
  SUM(G.quantidade) OVER () AS quantidade_total_etapa,
  SUM(G.cubagem) OVER () AS cubagem_total_etapa,
  SUM(G.itens_sem_cubagem) OVER () AS itens_sem_cubagem_total
INTO #EXP_RESULTADO
FROM GRUPOS G
INNER JOIN #EXP_PEDIDOS P
  ON P.PEDIDOSEQUENCIAL = G.PEDIDOSEQUENCIAL
LEFT JOIN dbo.CGPESSOA CLI
  ON CLI.PESSOA = P.PESSOA
LEFT JOIN dbo.CGPESSOA VEN
  ON VEN.PESSOA = P.VENDEDOR
LEFT JOIN dbo.CGDEPTO DEP
  ON DEP.EMPRESA = P.EMPRESA
  AND DEP.DEPARTAMENTO = P.DEPARTAMENTOVENDEDOR
WHERE (@nao_etapas='' OR (CHARINDEX(','+@etapa+',',','+@nao_etapas+',')=0 AND NOT EXISTS(
  SELECT 1 FROM #EXP_PASSAGENS V WHERE V.Lote=G.lote AND CHARINDEX(','+V.etapa+',',','+@nao_etapas+',')>0
)))
  AND (@valor_minimo IS NULL OR G.valor >= @valor_minimo)
  AND (@valor_maximo IS NULL OR G.valor <= @valor_maximo)
  AND (@entrada_inicial IS NULL OR G.entrou_em >= @entrada_inicial)
  AND (@entrada_final IS NULL OR G.entrou_em < DATEADD(DAY, 1, @entrada_final))
OPTION (RECOMPILE);

SELECT
  R.empresa_decis,
  R.filial,
  R.pedido,
  R.codigo_marketplace,
  R.pedido_sequencial,
  R.pessoa,
  R.colecao,
  R.data_pedido,
  R.data_encerramento_obra,
  R.obra_encerrada,
  R.departamento_id,
  R.transportadora_id,
  R.departamento,
  R.cliente,
  R.vendedor,
  R.cidade,
  R.uf,
  R.lote,
  R.descricao_lote,
  CASE WHEN EXISTS(SELECT 1 FROM #EXP_REGULARIZACOES REG WHERE REG.pedido_sequencial=R.pedido_sequencial AND ISNULL(REG.lote,0)=ISNULL(R.lote,0) AND REG.etapa=@etapa)
   THEN CONCAT('REG:',R.pedido_sequencial,':',@etapa,':',ISNULL(R.lote,0)) END AS regularizacao_documento,
  R.operacao_lote,
  R.itens,
  R.quantidade,
  R.valor,
  R.cubagem,
  R.itens_sem_cubagem,
  CONVERT(VARCHAR(23),R.entrou_em,126) AS entrou_em,
  R.cotacao_id,
  R.cotacao_decis,
  R.etiqueta,
  R.etiquetas_texto,
  R.quantidade_devolvida,
  R.estagio_minimo,
  R.estagio_maximo,
  R.parcial,
  R.total,
  R.valor_total_etapa,
  R.quantidade_total_etapa,
  R.cubagem_total_etapa,
  R.itens_sem_cubagem_total
FROM #EXP_RESULTADO R
ORDER BY
  CASE WHEN @priorizar_etiqueta = 1 THEN COALESCE(NULLIF(CONCAT(CASE WHEN R.quantidade_devolvida > 0 THEN 'DEVOLVIDO|' ELSE '' END, CASE WHEN R.parcial = 1 THEN 'ENT. PARCIAL|' ELSE '' END, COALESCE(R.etiquetas_texto, R.etiqueta, '')), ''), '~') END ASC,
  CASE WHEN @ordenacao = 'DATA_ASC' THEN R.entrou_em END ASC,
  CASE WHEN @ordenacao = 'DATA_DESC' THEN R.entrou_em END DESC,
  CASE WHEN @ordenacao='VALOR_ASC' THEN R.valor END ASC,CASE WHEN @ordenacao='VALOR_DESC' THEN R.valor END DESC,
 CASE WHEN @ordenacao = 'PEDIDO_ASC' THEN R.pedido END ASC,
  CASE WHEN @ordenacao = 'PEDIDO_DESC' THEN R.pedido END DESC,
  R.entrou_em,
  R.pedido,
  R.lote,
  R.pedido_sequencial
OFFSET @deslocamento ROWS FETCH NEXT @limite ROWS ONLY;

SELECT
  COUNT(*) AS total,
  COALESCE(SUM(R.valor), 0) AS valor_total_etapa,
  COALESCE(SUM(R.quantidade), 0) AS quantidade_total_etapa,
  COALESCE(SUM(R.cubagem), 0) AS cubagem_total_etapa,
  COALESCE(SUM(R.itens_sem_cubagem), 0) AS itens_sem_cubagem_total
FROM #EXP_RESULTADO R;
`;

export const consultaHubExpedicao=`SELECT
  CONCAT_WS('|', C.empresa_id, C.tipo_documento, C.numero_documento, C.codigo_chave) AS cotacao_id,
  C.codigo_chave,
  C.numero_documento AS pedido,
  C.lote_fluxo_logistico AS lote,
  C.filialcotacao AS filial_cotacao,
  TO_CHAR(C.criado_em AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM-DD"T"HH24:MI:SS.MS') AS criado_em,
  TO_CHAR(C.escolhido_em AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM-DD"T"HH24:MI:SS.MS') AS escolhido_em,
  C.transportadora_escolhida_id IS NULL AS pendente,
  COALESCE((
    SELECT JSONB_AGG(JSONB_BUILD_OBJECT('codigo', Q.codigo, 'cubagem', Q.cubagem))
    FROM (
      SELECT
        CI.codigo_item AS codigo,
        SUM(CI.cubagem_item * CI.quantidade) / NULLIF(SUM(CI.quantidade), 0) AS cubagem
      FROM cotacoes_frete_itens CI
      WHERE CI.empresa_id = C.empresa_id
        AND CI.tipo_documento = C.tipo_documento
        AND CI.numero_documento = C.numero_documento
        AND CI.codigo_chave = C.codigo_chave
        AND CI.cubagem_item > 0 AND CI.quantidade > 0
      GROUP BY CI.codigo_item
    ) Q
  ), '[]'::JSONB) AS itens_cubagem
FROM cotacoes_frete C
WHERE C.empresa_id = $1
  AND C.tipo_documento = 'PEDIDO'
  AND NOT C.excluido
  AND UPPER(COALESCE(C.situacao_pedido, 'ATIVO')) NOT LIKE 'CANCEL%'
  AND C.numero_documento ~ '^[0-9]+$'
  AND C.lote_fluxo_logistico ~ '^[0-9]+$'
  AND ($2::DATE IS NULL OR C.data_documento >= $2::DATE)
  AND ($3::DATE IS NULL OR C.data_documento < $3::DATE + INTERVAL '1 day')
  AND ($4::TEXT IS NULL OR C.numero_documento = $4::TEXT)
  AND ($5::TEXT IS NULL OR C.lote_fluxo_logistico = $5::TEXT)
ORDER BY
  C.criado_em DESC;`;








