SET NOCOUNT ON;

DECLARE
  @Empresa INT,
  @Filial INT,
  @Item INT,
  @NumeroSerie VARCHAR(100),
  @SomenteSaldoPositivo BIT;

SELECT
  @Empresa = 1,
  @Filial = 11,
  @Item = 34575,
  @NumeroSerie = NULL,
  @SomenteSaldoPositivo = 0;

IF OBJECT_ID('TEMPDB..#DOC') IS NOT NULL
  DROP TABLE #DOC;

IF OBJECT_ID('TEMPDB..#SER') IS NOT NULL
  DROP TABLE #SER;

SELECT
  CAB.EMPRESA,
  ISNULL(CAB.FilialEstoque, CAB.FILIAL) AS Filial,
  ITM.ITEM AS Codigo,
  COALESCE(CAB.DATA_ALTERACAO, CAB.DataHoraInclusao) AS [Data Alteracao],
  LTRIM(RTRIM(ITM.NO_SERIE)) AS NumeroSerie,
  CAB.FILIAL AS FilialDocumento,
  CAB.ORCAMENTO AS Romaneio,
  CAB.SITUACAO AS Situacao,
  CAB.INSTRUCAO AS Instrucao,
  INS.ENTRADA_SAIDA AS Direcao,
  CAST(ISNULL(ITM.QUANTIDADE, 0) AS DECIMAL(28,6)) AS QuantidadeDocumento,
  CAST(
    CASE
      WHEN INS.ENTRADA_SAIDA = 'E' THEN ISNULL(ITM.QUANTIDADE, 0)
      ELSE 0
    END AS DECIMAL(28,6)
  ) AS Entrada,
  CAST(
    CASE
      WHEN INS.ENTRADA_SAIDA = 'S' THEN ISNULL(ITM.QUANTIDADE, 0)
      ELSE 0
    END AS DECIMAL(28,6)
  ) AS Saida,
  CASE
    WHEN INS.ENTRADA_SAIDA IN ('E', 'S') THEN 0
    ELSE 1
  END AS DirecaoIndefinida
INTO #DOC
FROM dbo.VDORCAMENTOI ITM
INNER JOIN dbo.VDORCAMENTOC CAB
  ON CAB.EMPRESA = ITM.EMPRESA
 AND CAB.FILIAL = ITM.FILIAL
 AND CAB.ORCAMENTO = ITM.ORCAMENTO
LEFT JOIN dbo.VDINSTRUCAO INS
  ON INS.EMPRESA = CAB.EMPRESA
 AND INS.INSTRUCAO = CAB.INSTRUCAO
WHERE CAB.EMPRESA = @Empresa
  AND (CAB.SITUACAO IS NULL OR CAB.SITUACAO <> 'C')
  AND (@Filial IS NULL OR ISNULL(CAB.FilialEstoque, CAB.FILIAL) = @Filial)
  AND (@Item IS NULL OR ITM.ITEM = @Item)
  AND NULLIF(LTRIM(RTRIM(ITM.NO_SERIE)), '') IS NOT NULL
  AND (@NumeroSerie IS NULL OR LTRIM(RTRIM(ITM.NO_SERIE)) = @NumeroSerie)
  AND CAB.INSTRUCAO NOT IN (10800);

SELECT
  DOC.EMPRESA,
  DOC.Filial,
  DOC.Codigo,
  DOC.NumeroSerie,
  MAX(DOC.[Data Alteracao]) AS [Data Alteracao],
  SUM(DOC.Entrada) AS Entrada,
  SUM(DOC.Saida) AS Saida,
  SUM(DOC.Entrada) - SUM(DOC.Saida) AS Quantidade,
  SUM(DOC.DirecaoIndefinida) AS DocumentosDirecaoIndefinida,
  COUNT(*) AS LinhasDocumentais
INTO #SER
FROM #DOC DOC
GROUP BY
  DOC.EMPRESA,
  DOC.Filial,
  DOC.Codigo,
  DOC.NumeroSerie;

;WITH ResultadoBase AS (
  SELECT
    SER.Filial AS [Filial],
    SER.Codigo AS [Codigo],
    ITE.DESCRICAO AS [Descricao],
    SER.NumeroSerie AS [Numero de Serie],
    WMS.EPC AS [EPC],
    CASE
      WHEN WMS.Sequencia IS NULL THEN 'SEM LOCALIZACAO WMS'
      WHEN WMS.FilialWMS IS NOT NULL
       AND WMS.FilialWMS <> SER.Filial
        THEN 'OUTRA FILIAL: '
          + ISNULL(CONVERT(VARCHAR(12), WMS.FilialWMS), '?')
          + ' / '
          + ISNULL(WMS.Localizacao, 'SEM CELULA')
      ELSE ISNULL(REPLACE(WMS.Descricao, '-', ''), 'SEM CELULA')
    END AS [Localizacao],
    SER.Entrada,
    SER.Saida,
    SER.Quantidade,
    COALESCE(
      WMS.DataHoraAlteracao,
      WMS.DataHoraInclusao,
      SER.[Data Alteracao]
    ) AS [Ultima Alteracao]
  FROM #SER SER
  LEFT JOIN dbo.CEITEM ITE
    ON ITE.EMPRESA = SER.EMPRESA
   AND ITE.ITEM = SER.Codigo
  OUTER APPLY (
    SELECT TOP (1)
      MOV.Sequencia,
      MOV.EPC,
      ARM.Filial AS FilialWMS,
      MOV.DataHoraAlteracao,
      MOV.DataHoraInclusao,
      CEL.Descricao,
      CASE
        WHEN CEL.CodigoReduzido IS NULL
          THEN 'CELULA '
            + CONVERT(VARCHAR(20), MOV.CodigoReduzido)
            + ' (NAO CADASTRADA)'
        ELSE 'ARM '
          + CONVERT(VARCHAR(20), CEL.Armazem)
          + ' / ZONA '
          + CONVERT(VARCHAR(20), CEL.Zona)
          + ' / COR '
          + CONVERT(VARCHAR(20), CEL.Corredor)
          + ' / PRAT '
          + CONVERT(VARCHAR(20), CEL.Prateleira)
          + ' / CEL '
          + CONVERT(VARCHAR(20), CEL.Celula)
          + ' ('
          + CONVERT(VARCHAR(20), CEL.CodigoReduzido)
          + ')'
          + CASE
              WHEN CEL.Descricao IS NULL THEN ''
              ELSE ' - ' + CEL.Descricao
            END
      END AS Localizacao
    FROM dbo.CEMovimentacaoCelula MOV
    LEFT JOIN dbo.CECelula CEL
      ON CEL.CodigoReduzido = MOV.CodigoReduzido
    LEFT JOIN dbo.CEArmazem ARM
      ON ARM.Armazem = CEL.Armazem
    WHERE MOV.Item = SER.Codigo
      AND LTRIM(RTRIM(MOV.NumeroSerie)) = SER.NumeroSerie
    ORDER BY
      CASE
        WHEN ARM.Filial = SER.Filial THEN 0
        ELSE 1
      END,
      CASE
        WHEN MOV.FlagSituacao = 1 THEN 0
        ELSE 1
      END,
      MOV.DataHoraInclusao DESC,
      MOV.Sequencia DESC
  ) WMS
  WHERE @SomenteSaldoPositivo = 0
    AND SER.Quantidade <> 0

  UNION ALL

  SELECT
    FIL.FILIAL AS [Filial],
    ITE.ITEM AS [Codigo],
    ITE.DESCRICAO AS [Descricao],
    NULL AS [Numero de Serie],
    NULL AS [EPC],
    'DIFERENÇA ESTOQUE' AS [Localizacao],
    NULL AS Entrada,
    NULL AS Saida,
    DBO.BUSCASALDO(1, 11, ITE.ITEM, 9, GETDATE()) - SUM(SER.Quantidade) AS Quantidade,
    ALT.DATA_ALTERACAO
  FROM CEITEM ITE WITH (NOLOCK)
  LEFT JOIN CGFILIAL FIL WITH (NOLOCK)
    ON FIL.FILIAL IN (11, 18, 1, 6, 8, 5)
  LEFT JOIN #SER SER
    ON SER.Filial = FIL.FILIAL
   AND SER.Codigo = ITE.ITEM
  INNER JOIN (
    SELECT
      M.EMPRESA,
      M.ITEM,
      MAX(M.DATA_ALTERACAO) AS DATA_ALTERACAO
    FROM CEMOVQTDE M WITH (NOLOCK)
    WHERE M.EMPRESA = 1
      AND M.FILIAL IN (11, 18, 1, 6, 8, 5)
      AND M.TIPO_QTDE IN (1, 2, 8, 9)
    GROUP BY
      M.EMPRESA,
      M.ITEM
  ) ALT
    ON ALT.EMPRESA = ITE.EMPRESA
   AND ALT.ITEM = ITE.ITEM
  LEFT JOIN CEESTRUTURA EST WITH (NOLOCK)
    ON EST.EMPRESA = ITE.EMPRESA
   AND EST.ITEM = ITE.ITEM
  INNER JOIN CEITEMARCONDICIONADO IAR WITH (NOLOCK)
    ON IAR.EMPRESA = ITE.EMPRESA
   AND IAR.ITEM = ITE.ITEM
  WHERE EST.REFERENCIA IS NOT NULL
    AND ITE.DATAINATIVACAO IS NULL
    AND EST.NIVEL01 = 1
    AND ITE.EMPRESA = @Empresa
    AND (@Filial IS NULL OR FIL.FILIAL = @Filial)
    AND (@Item IS NULL OR ITE.ITEM = @Item)
  GROUP BY
    ITE.EMPRESA,
    FIL.FILIAL,
    ITE.ITEM,
    ITE.DESCRICAO,
    ITE.UNIDADE,
    EST.REFERENCIA,
    ALT.DATA_ALTERACAO,
    ITE.DATAINATIVACAO
  HAVING (
    DBO.BUSCASALDO(1, 11, ITE.ITEM, 9, GETDATE()) - SUM(SER.Quantidade)
  ) <> 0
)
SELECT
  [Filial],
  [Codigo],
  [Descricao],
  [Numero de Serie],
  [EPC],
  [Localizacao],
  [Entrada],
  [Saida],
  [Quantidade],
  [Ultima Alteracao]
FROM ResultadoBase
WHERE [Localizacao] NOT LIKE '%BALAN%'
ORDER BY
  6,
  10;