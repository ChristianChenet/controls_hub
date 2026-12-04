import {sqlEntregasIntegracaoExpedicao} from './entregasIntegracaoExpedicao.js';
import {sqlDevolucoesFiscais} from './devolucoesFiscaisSql.js';
export const sqlDocumentosHubExpedicao=`
DECLARE @doc_hub XML=TRY_CAST(@documentos_hub AS XML);
SELECT
 D.value('@filial','INT') AS filial,D.value('@serie','VARCHAR(60)') AS serie,D.value('@numero','VARCHAR(60)') AS numero,
 NULLIF(D.value('@carga_id','VARCHAR(30)'),'') AS carga_id,
 CAST(NULLIF(D.value('@carga_em','VARCHAR(40)'),'') AS DATETIMEOFFSET) AS carga_em,
 D.value('@carga_encerrada','VARCHAR(5)') AS carga_encerrada,
 NULLIF(D.value('@mdfe_id','VARCHAR(30)'),'') AS mdfe_id,
 CAST(NULLIF(D.value('@mdfe_em','VARCHAR(40)'),'') AS DATETIMEOFFSET) AS mdfe_em,
 D.value('@mdfe_autorizado','VARCHAR(5)') AS mdfe_autorizado,
 NULLIF(D.value('@edi_id','VARCHAR(30)'),'') AS edi_id,
 CAST(NULLIF(D.value('@edi_em','VARCHAR(40)'),'') AS DATETIMEOFFSET) AS edi_em,
 D.value('@edi_status','VARCHAR(40)') AS edi_status,
 D.value('@tipo_entrega','VARCHAR(80)') AS tipo_entrega,
 D.value('@passou_carga','VARCHAR(5)') AS passou_carga,
 D.value('@passou_mdfe','VARCHAR(5)') AS passou_mdfe,
 D.value('@passou_mdfe_emitido','VARCHAR(5)') AS passou_mdfe_emitido,
 D.value('@passou_edi','VARCHAR(5)') AS passou_edi,
 D.value('@exige_mdfe','VARCHAR(5)') AS exige_mdfe
INTO #EXP_DOCUMENTOS_HUB FROM @doc_hub.nodes('/documentos/d') X(D);
CREATE INDEX IX_EXP_DOCUMENTOS_HUB ON #EXP_DOCUMENTOS_HUB(filial,serie,numero);

`;
export const sqlEtapasPosterioresExpedicao=`
-- Notas e romaneios possuem vínculo explícito ao lote e à sequência do item.
SELECT LI.PedidoSequencial,LI.Lote,LI.Sequencia,CAST(LI.Quantidade AS DECIMAL(28,6)) AS quantidade_lote,
  N.FILIAL,N.PESSOA,N.SERIE,CONVERT(VARCHAR(60),N.NOTA_FISCAL) AS documento,SUM(CAST(NI.QUANTIDADE AS DECIMAL(28,6))) AS quantidade,
  N.DATA_INCLUSAO AS documento_em,N.TRANSPORTADORA,N.MOVIMENTACAO_FISCAL AS cfop,LI.FlagOperacao AS operacao_lote,CASE WHEN N.FLAG_CANCELADO='S' THEN 1 ELSE 0 END AS cancelada
INTO #EXP_DOC_ITENS
FROM (SELECT DISTINCT PedidoSequencial FROM #EXP_ALOCACOES) PD
INNER LOOP JOIN dbo.VDNOTAC N ON N.EMPRESA=@empresa_contexto AND N.PEDIDO=PD.PedidoSequencial AND N.ENTRADA_SAIDA='S'
INNER LOOP JOIN dbo.VDNOTAI NI ON NI.EMPRESA=N.EMPRESA AND NI.FILIAL=N.FILIAL AND NI.ENTRADA_SAIDA=N.ENTRADA_SAIDA AND NI.PESSOA=N.PESSOA AND NI.NOTA_FISCAL=N.NOTA_FISCAL AND NI.SERIE=N.SERIE
INNER HASH JOIN #EXP_ALOCACOES LI ON LI.PedidoSequencial=PD.PedidoSequencial AND LI.Lote=NI.LotePedidoVenda AND LI.Sequencia=NI.SequenciaLotePedidoVenda AND LI.Item=NI.ITEM
WHERE (@etapa<>'AGUARDANDO_ALOCACAO' OR @nao_etapas<>'' OR LI.FlagOperacao IS NULL) AND NI.QUANTIDADE>0
GROUP BY LI.PedidoSequencial,LI.Lote,LI.Sequencia,LI.Quantidade,N.FILIAL,N.PESSOA,N.SERIE,N.NOTA_FISCAL,N.DATA_INCLUSAO,N.TRANSPORTADORA,N.MOVIMENTACAO_FISCAL,LI.FlagOperacao,N.FLAG_CANCELADO
UNION ALL
SELECT LI.PedidoSequencial,LI.Lote,LI.Sequencia,CAST(LI.Quantidade AS DECIMAL(28,6)),N.FILIAL,N.PESSOA,N.SERIE,CONVERT(VARCHAR(60),N.NOTA_FISCAL),SUM(CAST(O.Quantidade AS DECIMAL(28,6))),N.DATA_INCLUSAO,N.TRANSPORTADORA,N.MOVIMENTACAO_FISCAL,LI.FlagOperacao,CASE WHEN N.FLAG_CANCELADO='S' THEN 1 ELSE 0 END
FROM (SELECT DISTINCT PedidoSequencial FROM #EXP_ALOCACOES) PD
INNER LOOP JOIN dbo.VDNOTAC N ON N.EMPRESA=@empresa_contexto AND N.PEDIDO=PD.PedidoSequencial AND N.ENTRADA_SAIDA='S'
INNER LOOP JOIN dbo.VDORCAMENTOIORIGEM O ON O.Empresa=N.EMPRESA AND O.Filial=N.FILIAL AND O.Orcamento=N.ROMANEIO AND O.TipoDocumentoOrigem='L'
INNER HASH JOIN #EXP_ALOCACOES LI ON LI.PedidoSequencial=PD.PedidoSequencial AND LI.Lote=O.Documento AND LI.Sequencia=O.SequenciaOrigem AND LI.Item=O.Item
WHERE (@etapa<>'AGUARDANDO_ALOCACAO' OR @nao_etapas<>'' OR LI.FlagOperacao IS NULL) AND O.Quantidade>0

 AND EXISTS(SELECT 1 FROM dbo.VDNOTAI NI WHERE NI.EMPRESA=N.EMPRESA AND NI.FILIAL=N.FILIAL AND NI.PESSOA=N.PESSOA AND NI.NOTA_FISCAL=N.NOTA_FISCAL AND NI.SERIE=N.SERIE AND NI.ENTRADA_SAIDA=N.ENTRADA_SAIDA AND NI.ITEM=LI.Item AND NI.LotePedidoVenda IS NULL)
 AND NOT EXISTS(SELECT 1 FROM dbo.VDNOTAI NI WHERE NI.EMPRESA=N.EMPRESA AND NI.FILIAL=N.FILIAL AND NI.PESSOA=N.PESSOA AND NI.NOTA_FISCAL=N.NOTA_FISCAL AND NI.SERIE=N.SERIE AND NI.ENTRADA_SAIDA=N.ENTRADA_SAIDA AND NI.ITEM=LI.Item AND NI.LotePedidoVenda=LI.Lote AND NI.SequenciaLotePedidoVenda=LI.Sequencia)
GROUP BY LI.PedidoSequencial,LI.Lote,LI.Sequencia,LI.Quantidade,N.FILIAL,N.PESSOA,N.SERIE,N.NOTA_FISCAL,N.DATA_INCLUSAO,N.TRANSPORTADORA,N.MOVIMENTACAO_FISCAL,LI.FlagOperacao,N.FLAG_CANCELADO
UNION ALL
SELECT LI.PedidoSequencial,LI.Lote,LI.Sequencia,CAST(LI.Quantidade AS DECIMAL(28,6)),C.FILIAL,C.PESSOA,'R',CONVERT(VARCHAR(60),C.ORCAMENTO),SUM(CAST(O.Quantidade AS DECIMAL(28,6))),C.DataHoraInclusao,C.TRANSPORTADORA,CAST(NULL AS INT),LI.FlagOperacao,0
FROM (SELECT DISTINCT PedidoSequencial FROM #EXP_ALOCACOES) PD
INNER LOOP JOIN dbo.VDORCAMENTOC C ON C.EMPRESA=@empresa_contexto AND C.PEDIDO=PD.PedidoSequencial AND C.INSTRUCAO=2902 AND C.SITUACAO='E'
INNER LOOP JOIN dbo.VDORCAMENTOIORIGEM O ON O.Empresa=C.EMPRESA AND O.Filial=C.FILIAL AND O.Orcamento=C.ORCAMENTO AND O.TipoDocumentoOrigem='L'
INNER HASH JOIN #EXP_ALOCACOES LI ON LI.PedidoSequencial=PD.PedidoSequencial AND LI.Lote=O.Documento AND LI.Sequencia=O.SequenciaOrigem AND LI.Item=O.Item
JOIN dbo.VDORCAMENTOI I ON I.EMPRESA=O.Empresa AND I.FILIAL=O.Filial AND I.ORCAMENTO=O.Orcamento AND I.SEQUENCIA=O.Sequencia AND I.ITEM=O.Item
WHERE @etapa NOT IN('AGUARDANDO_ALOCACAO','EM_SEPARACAO') AND C.INSTRUCAO=2902 AND C.SITUACAO='E' AND O.Quantidade>0
GROUP BY LI.PedidoSequencial,LI.Lote,LI.Sequencia,CAST(LI.Quantidade AS DECIMAL(28,6)),C.FILIAL,C.PESSOA,C.ORCAMENTO,C.DataHoraInclusao,C.TRANSPORTADORA,LI.FlagOperacao OPTION (RECOMPILE);
CREATE INDEX IX_EXP_DOC_ITENS ON #EXP_DOC_ITENS(Lote,Sequencia);
${sqlDevolucoesFiscais('#EXP_DOC_ITENS','#EXP_ALOCACOES','#EXP_DEV_FISCAL','A.Quantidade')}
${sqlEntregasIntegracaoExpedicao('#EXP_DOC_ITENS','#EXP_ENTREGA_INTEGRACAO')}
-- CT-e do Decis: referência fiscal completa da nota transportada, sem associação por número de pedido apenas.
SELECT D.Lote,D.Sequencia,MAX(COALESCE(CO.DATA_INCLUSAO,CO.DATA_EMISSAO)) AS cte_em
INTO #EXP_CTE_LOTE
FROM #EXP_DOC_ITENS D
JOIN dbo.VDNOTADEVOLUCAO REF ON REF.EmpresaDevolucao=@empresa_contexto AND REF.FilialDevolucao=D.FILIAL AND REF.Entrada_SaidaDevolucao='S' AND REF.PessoaDevolucao=D.PESSOA AND REF.Nota_FiscalDevolucao=TRY_CAST(D.documento AS BIGINT) AND REF.SerieDevolucao=D.SERIE
JOIN dbo.VDNOTAC CO ON CO.EMPRESA=REF.Empresa AND CO.FILIAL=REF.Filial AND CO.ENTRADA_SAIDA=REF.Entrada_Saida AND CO.PESSOA=REF.Pessoa AND CO.NOTA_FISCAL=REF.Nota_Fiscal AND CO.SERIE=REF.Serie
WHERE @etapa<>'AGUARDANDO_ALOCACAO' AND D.cancelada=0 AND D.SERIE<>'R' AND CO.ENTRADA_SAIDA='E' AND CO.MOVIMENTACAO_FISCAL IN(1353,2353) AND ISNULL(CO.FLAG_CANCELADO,'N')<>'S'
GROUP BY D.Lote,D.Sequencia OPTION (RECOMPILE);

;WITH FATOS AS (
 SELECT D.*,H.carga_id,H.carga_em,H.carga_encerrada,H.mdfe_id,H.mdfe_em,H.mdfe_autorizado,H.edi_id,H.edi_em,H.edi_status,H.tipo_entrega,H.exige_mdfe,
  C.cte_em,EI.confirmado_em AS confirmado_integracao,COALESCE(EI.confirmado_em,EH.DataHoraInclusao) AS entregue_em,(CASE WHEN D.cancelada=1 AND D.quantidade>D.quantidade_lote THEN D.quantidade ELSE D.quantidade_lote END)-ISNULL(DEV.quantidade_devolvida,0) AS quantidade_disponivel,COALESCE(A.FlagSituacao,HX.FlagEstagioAtual) AS estagio_nativo
 FROM #EXP_DOC_ITENS D
 LEFT JOIN #EXP_ENTREGA_INTEGRACAO EI ON EI.PedidoSequencial=D.PedidoSequencial AND EI.FILIAL=D.FILIAL AND EI.PESSOA=D.PESSOA AND EI.SERIE=D.SERIE AND EI.documento=D.documento
 LEFT JOIN #EXP_ALOCACOES A ON A.Lote=D.Lote AND A.Sequencia=D.Sequencia
 LEFT JOIN #EXP_HISTORICO HX ON HX.Lote=D.Lote AND HX.SequenciaLoteItem=D.Sequencia AND HX.ordem=1
 LEFT JOIN #EXP_DOCUMENTOS_HUB H ON H.filial=D.FILIAL AND LTRIM(RTRIM(H.serie))=LTRIM(RTRIM(D.SERIE)) AND H.numero=D.documento
 LEFT JOIN #EXP_CTE_LOTE C ON C.Lote=D.Lote AND C.Sequencia=D.Sequencia
 LEFT JOIN #EXP_HISTORICO EH ON EH.Lote=D.Lote AND EH.SequenciaLoteItem=D.Sequencia AND EH.ordem=1 AND EH.FlagEstagioAtual=701
 LEFT JOIN #EXP_DEVOLUCOES DEV ON DEV.Lote=D.Lote AND DEV.Sequencia=D.Sequencia
 WHERE ISNULL(DEV.quantidade_devolvida,0)<CASE WHEN D.cancelada=1 AND D.quantidade>D.quantidade_lote THEN D.quantidade ELSE D.quantidade_lote END
), ETAPAS AS (
 SELECT F.*,
 CASE WHEN cancelada=1 THEN CASE WHEN NOT EXISTS(SELECT 1 FROM #EXP_DOC_ITENS V WHERE V.Lote=F.Lote AND V.Sequencia=F.Sequencia AND V.cancelada=0 AND V.SERIE<>'R') THEN 'ESTORNO_INTERNO' END
  WHEN cfop IN(5922,6922) THEN 'NF_VENDA_FUTURA'
  WHEN entregue_em IS NOT NULL THEN 'ENTREGUE_RETIRADA'
  WHEN DOC.etapa IS NOT NULL THEN CASE WHEN DOC.etapa IN('MDFE_EMITIDO','EM_EDI') THEN 'EM_CARGA' ELSE DOC.etapa END
  WHEN mdfe_id IS NOT NULL OR (carga_id IS NOT NULL AND carga_encerrada='1' AND exige_mdfe='1') THEN 'EM_CARGA'
  WHEN carga_id IS NOT NULL THEN 'EM_CARGA'
  WHEN UPPER(tipo_entrega)='RETIRADA' AND estagio_nativo>=501 THEN 'AGUARDANDO_RETIRADA'
 END AS etapa,
 COALESCE(entregue_em,DOC.emitido_em,CAST(SWITCHOFFSET(mdfe_em,'-03:00') AS DATETIME2),CAST(SWITCHOFFSET(carga_em,'-03:00') AS DATETIME2),documento_em) AS entrou_em
 FROM FATOS F
 OUTER APPLY(SELECT TOP(1) V.etapa,V.emitido_em FROM (
 SELECT 'CTE_EMITIDO' AS etapa,CAST(F.cte_em AS DATETIME2) AS emitido_em,3 AS desempate WHERE F.cte_em IS NOT NULL
 UNION ALL SELECT CASE WHEN UPPER(F.edi_status) IN('ENVIADO','TRANSMITIDO','PROCESSADO') THEN 'AGUARDANDO_RETIRADA' ELSE 'EM_EDI' END,CAST(SWITCHOFFSET(F.edi_em,'-03:00') AS DATETIME2),2 WHERE F.edi_id IS NOT NULL
 UNION ALL SELECT 'MDFE_EMITIDO',CAST(SWITCHOFFSET(F.mdfe_em,'-03:00') AS DATETIME2),1 WHERE F.mdfe_id IS NOT NULL AND F.mdfe_autorizado='1'
 ) V ORDER BY V.emitido_em DESC,V.desempate DESC) DOC
), LIMITADOS AS (
 SELECT E.*,SUM(quantidade) OVER(PARTITION BY Lote,Sequencia ORDER BY entrou_em DESC,FILIAL,SERIE,documento ROWS UNBOUNDED PRECEDING)-quantidade AS quantidade_anterior
 FROM ETAPAS E WHERE etapa IS NOT NULL
)
SELECT PedidoSequencial,Lote,Sequencia,etapa,entrou_em,
 CASE WHEN quantidade_anterior+quantidade>quantidade_disponivel THEN quantidade_disponivel-quantidade_anterior ELSE quantidade END AS quantidade,
 CASE WHEN etapa='ENTREGUE_RETIRADA' AND confirmado_integracao IS NOT NULL THEN 'ENTREGA CONFIRMADA · INTELIPOST' WHEN etapa='AGUARDANDO_RETIRADA' THEN CASE WHEN TRANSPORTADORA>0 THEN 'TRANSPORTADORA' ELSE 'CLIENTE' END WHEN etapa='EM_CARGA' THEN CASE WHEN mdfe_id IS NOT NULL AND mdfe_autorizado='1' AND edi_id IS NOT NULL THEN 'MDF-e emitido|EDI' WHEN edi_id IS NOT NULL THEN 'EDI' WHEN mdfe_id IS NOT NULL AND mdfe_autorizado='1' THEN 'MDF-e emitido' WHEN mdfe_id IS NOT NULL OR exige_mdfe='1' THEN 'Aguardando MDF-e' END END AS etiqueta
INTO #EXP_POSTERIORES FROM LIMITADOS WHERE quantidade_anterior<quantidade_disponivel
UNION ALL
SELECT A.PedidoSequencial,A.Lote,A.Sequencia,'ESTORNO_INTERNO',D.devolvido_em,
 CASE WHEN A.Quantidade>0 AND D.quantidade_devolvida>A.Quantidade THEN A.Quantidade ELSE D.quantidade_devolvida END,'DEVOLUÇÃO'
FROM #EXP_ALOCACOES A JOIN #EXP_DEVOLUCOES D ON D.Lote=A.Lote AND D.Sequencia=A.Sequencia WHERE D.quantidade_devolvida>0;
CREATE INDEX IX_EXP_POSTERIORES ON #EXP_POSTERIORES(Lote,Sequencia);
`;


