-- CONSULTA 5 - ERP BUSCAR MDF-E GERADO/AUTORIZADO NO HUB
-- Origem: Control S Hub
-- Versao ajustada: resolve a carga pelo MDF-e e, se necessario, pelas notas vinculadas ao MDF-e.
-- O ERP deve importar registros liberados ou eventos fiscais pendentes.
-- Depois de importar com sucesso, marcar enviado_erp = TRUE no HUB.
-- ============================================================

WITH configuracao AS (
  SELECT empresa_id, valor
  FROM public.logistica_configuracoes
  WHERE chave = 'LOGISTICA_GERAL'
),
filtros AS (
  SELECT
    DATE '2026-09-16' AS data_inicial,
    DATE '2026-09-23' AS data_final,
    NULL::TEXT AS numero_mdfe
),
notas_manifesto AS (
  SELECT
    mdf.id AS mdfe_id,
    JSONB_AGG(
      JSONB_BUILD_OBJECT(
        'nota_id', nf.id,
        'empresa_documento', COALESCE(NULLIF(nf.payload_integracao->>'EMPRESA_ID', '')::BIGINT, nf.empresa_id),
        'filial_documento', COALESCE(NULLIF(nf.payload_integracao->>'FILIAL_DECIS', ''), NULLIF(nf.loja_emitente, ''), '11'),
        'entrada_saida_documento', COALESCE(NULLIF(nf.payload_integracao->>'ENTRADA_SAIDA_DECIS', ''), 'S'),
        'pessoa_documento', NULLIF(nf.payload_integracao->>'PESSOA_DECIS', '')::BIGINT,
        'nota_fiscal_documento', COALESCE(NULLIF(nf.payload_integracao->>'NOTA_FISCAL_DECIS', '')::BIGINT, NULLIF(REGEXP_REPLACE(COALESCE(nf.numero, ''), '\D', '', 'g'), '')::BIGINT),
        'serie_documento', COALESCE(NULLIF(nf.payload_integracao->>'SERIE_DECIS', ''), NULLIF(nf.serie, ''), '1'),
        'chave_acesso', nf.chave_acesso,
        'peso_carga', COALESCE(nf.peso_total, 0),
        'valor_total', COALESCE(nf.valor_total, 0),
        'volumes', COALESCE(nf.quantidade_volumes, 0),
        'municipio_descarregamento', NULLIF(COALESCE(nf.codigo_municipio_local_entrega, nf.codigo_municipio_cliente, ''), '')::BIGINT,
        'numero', nf.numero,
        'cliente', nf.nome_cliente,
        'cidade_destino', COALESCE(NULLIF(nf.cidade_local_entrega, ''), nf.municipio_cliente),
        'uf_destino', COALESCE(NULLIF(nf.uf_local_entrega, ''), nf.uf_cliente)
      )
      ORDER BY NULLIF(REGEXP_REPLACE(COALESCE(nf.numero, ''), '\D', '', 'g'), '')::BIGINT NULLS LAST, nf.numero
    ) FILTER (WHERE nf.id IS NOT NULL) AS notas,
    COUNT(nf.id) FILTER (WHERE nf.id IS NOT NULL) AS quantidade_notas,
    SUM(COALESCE(nf.valor_total, 0)) FILTER (WHERE nf.id IS NOT NULL) AS valor_total,
    SUM(COALESCE(nf.peso_total, 0)) FILTER (WHERE nf.id IS NOT NULL) AS peso_total,
    SUM(COALESCE(nf.cubagem_total, 0)) FILTER (WHERE nf.id IS NOT NULL) AS cubagem_total,
    SUM(COALESCE(nf.quantidade_volumes, 0)) FILTER (WHERE nf.id IS NOT NULL) AS quantidade_volumes,
    MIN(NULLIF(nf.loja_emitente, '')) FILTER (WHERE nf.id IS NOT NULL) AS filial_decis
  FROM public.logistica_mdfes mdf
  LEFT JOIN public.logistica_mdfe_notas mn
    ON mn.mdfe_id = mdf.id
   AND mn.ativo_operacional = TRUE
   AND mn.excluido = FALSE
  LEFT JOIN public.logistica_notas_fiscais nf
    ON nf.id = mn.nota_id
   AND nf.excluido = FALSE
  WHERE mdf.excluido = FALSE
  GROUP BY mdf.id
),
carga_manifesto AS (
  SELECT
    mdf.id AS mdfe_id,
    COALESCE(mdf.carga_id, MIN(cn.carga_id) FILTER (WHERE cn.carga_id IS NOT NULL)) AS carga_id,
    CASE
      WHEN mdf.carga_id IS NOT NULL THEN 'MDFE'
      WHEN MIN(cn.carga_id) FILTER (WHERE cn.carga_id IS NOT NULL) IS NOT NULL THEN 'NOTAS'
      ELSE 'SEM_CARGA'
    END AS origem_carga
  FROM public.logistica_mdfes mdf
  LEFT JOIN public.logistica_mdfe_notas mn
    ON mn.mdfe_id = mdf.id
   AND mn.ativo_operacional = TRUE
   AND mn.excluido = FALSE
  LEFT JOIN public.logistica_cargas_notas cn
    ON cn.nota_id = mn.nota_id
   AND cn.excluido = FALSE
   AND COALESCE(cn.bloqueada, FALSE) = FALSE
  WHERE mdf.excluido = FALSE
  GROUP BY mdf.id, mdf.carga_id
),
descarregamentos AS (
  SELECT
    mdfe_id,
    JSONB_AGG(DISTINCT JSONB_BUILD_OBJECT('municipio', nota->>'municipio_descarregamento')) FILTER (
      WHERE NULLIF(nota->>'municipio_descarregamento', '') IS NOT NULL
    ) AS municipios
  FROM notas_manifesto nm
  CROSS JOIN LATERAL JSONB_ARRAY_ELEMENTS(COALESCE(nm.notas, '[]'::JSONB)) nota
  GROUP BY mdfe_id
),
eventos_manifesto AS (
  SELECT
    mdf.id AS mdfe_id,
    CASE
      WHEN BOOL_OR(UPPER(ev.tipo_evento) = 'ENCERRAMENTO') THEN 'ENCERRADO'
      WHEN BOOL_OR(UPPER(ev.tipo_evento) = 'CANCELAMENTO') THEN 'CANCELADO'
      WHEN BOOL_OR(UPPER(ev.tipo_evento) = 'PASSAGEM') THEN 'PASSOU_FISCALIZACAO'
      WHEN BOOL_OR(UPPER(ev.tipo_evento) = 'AUTORIZACAO') THEN 'AUTORIZADO'
    END AS status_evento_prioritario,
    CASE
      WHEN BOOL_OR(UPPER(ev.tipo_evento) = 'ENCERRAMENTO') THEN 'ENCERRADO'
      WHEN BOOL_OR(UPPER(ev.tipo_evento) = 'CANCELAMENTO') THEN 'CANCELADO'
      WHEN BOOL_OR(UPPER(ev.tipo_evento) = 'PASSAGEM') THEN 'AUTORIZADO'
      WHEN BOOL_OR(UPPER(ev.tipo_evento) = 'AUTORIZACAO') THEN 'AUTORIZADO'
    END AS status_envio_erp
  FROM public.logistica_mdfes mdf
  LEFT JOIN public.logistica_mdfe_eventos ev
    ON ev.empresa_id = mdf.empresa_id
   AND ev.excluido = FALSE
   AND (
     ev.mdfe_id = mdf.id
     OR (ev.chave_acesso IS NOT NULL AND ev.chave_acesso = mdf.chave_acesso)
   )
  WHERE mdf.excluido = FALSE
  GROUP BY mdf.id
)
SELECT
  mdf.id AS "MDFE_ID",
  mdf.id AS "SOLICITACAO_ID",
  mdf.empresa_id AS "EMPRESA_ID",
  COALESCE(NULLIF(nm.filial_decis, '')::INT, NULLIF(mdf.loja_emitente, '')::INT, 11) AS "FILIAL_DECIS",
  24065 AS "PESSOA_DECIS",
  cm.carga_id AS "IDCARGAINT",
  cm.carga_id AS "CARGA_ID",
  c.numero_carga AS "NUMERO_CARGA",
  cm.origem_carga AS "ORIGEM_CARGA_HUB",
  COALESCE(NULLIF(mdf.uf_destino, ''), NULLIF(mdf.uf_descarga, '')) AS "UF_DESTINO",
  COALESCE(NULLIF(mdf.ambiente_transmissao, ''), 'PRODUCAO') AS "AMBIENTE_TRANSMISSAO",
  COALESCE(NULLIF(mdf.serie_mdfe, ''), NULLIF(mdf.serie, ''), '1') AS "SERIE_MDFE_PORTAL",
  CASE WHEN COALESCE(NULLIF(mdf.serie_mdfe, ''), NULLIF(mdf.serie, ''), '1') = '1' THEN 'Y' ELSE COALESCE(NULLIF(mdf.serie_mdfe, ''), NULLIF(mdf.serie, ''), 'Y') END AS "SERIE_MDFE_DECIS",
  NULLIF(REGEXP_REPLACE(COALESCE(mdf.numero, ''), '\D', '', 'g'), '')::BIGINT AS "NUMERO_INTERNO_PORTAL",
  NULLIF(REGEXP_REPLACE(COALESCE(NULLIF(mdf.numero_mdfe, ''), NULLIF(mdf.numero, ''), SUBSTRING(REGEXP_REPLACE(COALESCE(mdf.chave_acesso, ''), '\D', '', 'g') FROM 26 FOR 9)), '\D', '', 'g'), '')::BIGINT AS "NUMERO_MDFE",
  NULLIF(SUBSTRING(REGEXP_REPLACE(COALESCE(mdf.chave_acesso, ''), '\D', '', 'g') FROM 26 FOR 9), '')::BIGINT AS "NUMERO_MDFE_CHAVE",
  NULLIF(REGEXP_REPLACE(COALESCE(mdf.chave_acesso, ''), '\D', '', 'g'), '') AS "CHAVE_ACESSO_MDFE",
  COALESCE(em.status_evento_prioritario, UPPER(COALESCE(NULLIF(mdf.status_transmissao, ''), NULLIF(mdf.situacao_mdfe, ''), NULLIF(mdf.situacao, '')))) AS "STATUS_EVENTO_PORTAL",
  COALESCE(em.status_envio_erp, UPPER(COALESCE(NULLIF(mdf.status_transmissao, ''), NULLIF(mdf.situacao_mdfe, ''), NULLIF(mdf.situacao, '')))) AS "STATUS_ENVIO_ERP",
  CASE COALESCE(em.status_envio_erp, UPPER(COALESCE(NULLIF(mdf.status_transmissao, ''), NULLIF(mdf.situacao_mdfe, ''), NULLIF(mdf.situacao, ''))))
    WHEN 'AUTORIZADO' THEN '100: Autorizado o uso do MDF-e'
    WHEN 'CANCELADO' THEN '101: Cancelamento de MDF-e homologado'
    WHEN 'ENCERRADO' THEN '132: Encerramento de MDF-e homologado'
  END AS "RESPOSTARECEITA",
  mdf.protocolo_autorizacao AS "PROTOCOLO_AUTORIZACAO",
  mdf.data_hora_autorizacao AS "DATA_HORA_AUTORIZACAO_MDFE",
  TO_CHAR((mdf.data_hora_autorizacao AT TIME ZONE 'America/Sao_Paulo'), 'YYYY-MM-DD HH24:MI:SS') AS "DATA_HORA_AUTORIZACAO_DECIS",
  mdf.data_hora_emissao AS "DATA_HORA_EMISSAO_MDFE",
  TO_CHAR((COALESCE(mdf.data_hora_emissao, mdf.data_hora_autorizacao) AT TIME ZONE 'America/Sao_Paulo'), 'YYYY-MM-DD HH24:MI:SS') AS "DATA_HORA_EMISSAO_DECIS",
  CASE COALESCE(em.status_envio_erp, UPPER(COALESCE(NULLIF(mdf.status_transmissao, ''), NULLIF(mdf.situacao_mdfe, ''), NULLIF(mdf.situacao, ''))))
    WHEN 'AUTORIZADO' THEN '100: Autorizado o uso do MDF-e'
    WHEN 'CANCELADO' THEN '101: Cancelamento de MDF-e homologado'
    WHEN 'ENCERRADO' THEN '132: Encerramento de MDF-e homologado'
  END AS "STATUS_TRANSMISSAO_ATUAL",
  mdf.data_hora_cancelamento AS "DATA_HORA_CANCELAMENTO",
  mdf.protocolo_cancelamento AS "PROTOCOLO_CANCELAMENTO",
  mdf.data_hora_encerramento AS "DATA_HORA_ENCERRAMENTO",
  mdf.protocolo_encerramento AS "PROTOCOLO_ENCERRAMENTO",
  COALESCE(NULLIF(mdf.xml_assinado, ''), NULLIF(mdf.xml_mdfe, ''), NULLIF(mdf.conteudo_xml, '')) AS "XML_AUTORIZADO_MDFE",
  mdf.retorno_sefaz AS "XML_RETORNO_SEFAZ",
  CASE COALESCE(em.status_envio_erp, UPPER(COALESCE(NULLIF(mdf.status_transmissao, ''), NULLIF(mdf.situacao_mdfe, ''), NULLIF(mdf.situacao, ''))))
    WHEN 'AUTORIZADO' THEN '100'
    WHEN 'CANCELADO' THEN '101'
    WHEN 'ENCERRADO' THEN '132'
    ELSE COALESCE(mdf.retorno_sefaz->>'cStat', mdf.retorno_sefaz->'retorno'->>'cStat', '100')
  END AS "CSTAT_SEFAZ",
  CASE COALESCE(em.status_envio_erp, UPPER(COALESCE(NULLIF(mdf.status_transmissao, ''), NULLIF(mdf.situacao_mdfe, ''), NULLIF(mdf.situacao, ''))))
    WHEN 'AUTORIZADO' THEN 'Autorizado o uso do MDF-e'
    WHEN 'CANCELADO' THEN 'Cancelamento de MDF-e homologado'
    WHEN 'ENCERRADO' THEN 'Encerramento de MDF-e homologado'
    ELSE COALESCE(mdf.retorno_sefaz->>'xMotivo', mdf.retorno_sefaz->'retorno'->>'xMotivo', mdf.mensagem_transmissao, 'Autorizado o uso do MDF-e')
  END AS "MOTIVO_SEFAZ",
  c.data_carga AS "DATA_CARGA",
  c.previsao_saida AS "PREVISAO_SAIDA",
  COALESCE(cfg.valor->>'MDFE_TIPO_EMITENTE', '2') AS "TIPO_EMITENTE",
  COALESCE(cfg.valor->>'MDFE_MODAL', '1') AS "MODALIDADE_TRANSPORTE",
  COALESCE(CASE WHEN cfg.valor->>'MDFE_TIPO_CARGA' = '05' THEN '4' ELSE cfg.valor->>'MDFE_TIPO_CARGA' END, '4') AS "TIPO_CARGA",
  COALESCE(cfg.valor->>'MDFE_UF_CARREGAMENTO', cfg.valor->>'MDFE_EMITENTE_UF') AS "UF_CARREGAMENTO",
  NULLIF(REGEXP_REPLACE(COALESCE(cfg.valor->>'MDFE_CODIGO_MUNICIPIO_CARREGAMENTO', ''), '\D', '', 'g'), '')::BIGINT AS "CODIGO_MUNICIPIO_CARREGAMENTO",
  NULLIF(REGEXP_REPLACE(COALESCE(cfg.valor->>'MDFE_CEP_ORIGEM', ''), '\D', '', 'g'), '') AS "CEP_ORIGEM",
  NULLIF(REGEXP_REPLACE(COALESCE(cfg.valor->>'MDFE_CEP_DESTINO', ''), '\D', '', 'g'), '') AS "CEP_DESTINO",
  NULLIF(cfg.valor->>'MDFE_RNTRC', '') AS "RNTRC",
  NULLIF(cfg.valor->>'MDFE_APOLICE_SEGURO', '') AS "APOLICE_SEGURO",
  NULLIF(cfg.valor->>'MDFE_CIOT', '') AS "CIOT",
  NULLIF(v.codigo_decis, '') AS "VEICULO_DECIS",
  v.placa AS "PLACA_VEICULO",
  COALESCE(NULLIF(v.uf_licenciamento_mdfe, ''), cfg.valor->>'MDFE_UF_LICENCIAMENTO', cfg.valor->>'MDFE_EMITENTE_UF') AS "UF_VEICULO",
  NULLIF(m.codigo_decis, '') AS "CONDUTOR_DECIS",
  m.nome AS "NOME_CONDUTOR",
  NULLIF(REGEXP_REPLACE(COALESCE(mdf.cpf_motorista, m.cpf, ''), '\D', '', 'g'), '') AS "CPF_CONDUTOR",
  COALESCE(nm.quantidade_notas, 0) AS "QUANTIDADE_NOTAS",
  COALESCE(nm.valor_total, mdf.valor_total, 0) AS "VALOR_TOTAL",
  COALESCE(nm.peso_total, mdf.peso_total, 0) AS "PESO_TOTAL",
  COALESCE(nm.cubagem_total, mdf.cubagem_total, 0) AS "CUBAGEM_TOTAL",
  COALESCE(nm.quantidade_volumes, mdf.quantidade_volumes, 0) AS "QUANTIDADE_VOLUMES",
  COALESCE(nm.notas, '[]'::JSONB) AS "NOTAS_DECIS",
  COALESCE(d.municipios, '[]'::JSONB) AS "DESCARREGAMENTOS_DECIS",
  COALESCE(mdf.percurso_ufs, '[]'::JSONB) AS "PERCURSO_UFS",
  mdf.notas_selecionadas AS "NOTAS_SELECIONADAS",
  mdf.payload_integracao AS "PAYLOAD_INTEGRACAO",
  COALESCE(mdf.alterado_em, mdf.criado_em) AS "DATA_HORA_ULTIMA_ALTERACAO",
  COALESCE(mdf.alterado_em, mdf.criado_em) AS "ULTIMA_ALTERACAO_PORTAL"
FROM public.logistica_mdfes mdf
CROSS JOIN filtros f
LEFT JOIN carga_manifesto cm ON cm.mdfe_id = mdf.id
LEFT JOIN public.logistica_cargas c ON c.id = cm.carga_id AND c.excluido = FALSE
LEFT JOIN public.frota_veiculos v ON v.id = c.veiculo_id
LEFT JOIN public.frota_motoristas m ON m.id = c.motorista_id
LEFT JOIN configuracao cfg ON cfg.empresa_id = mdf.empresa_id
LEFT JOIN notas_manifesto nm ON nm.mdfe_id = mdf.id
LEFT JOIN descarregamentos d ON d.mdfe_id = mdf.id
LEFT JOIN eventos_manifesto em ON em.mdfe_id = mdf.id
WHERE mdf.excluido = FALSE
  AND CAST(COALESCE(mdf.data_hora_emissao, mdf.data_hora_autorizacao, mdf.criado_em) AS DATE) BETWEEN f.data_inicial AND f.data_final
  AND (
    f.numero_mdfe IS NULL
    OR NULLIF(REGEXP_REPLACE(COALESCE(mdf.numero_mdfe, ''), '\D', '', 'g'), '') = f.numero_mdfe
    OR NULLIF(REGEXP_REPLACE(COALESCE(mdf.numero, ''), '\D', '', 'g'), '') = f.numero_mdfe
    OR NULLIF(SUBSTRING(REGEXP_REPLACE(COALESCE(mdf.chave_acesso, ''), '\D', '', 'g') FROM 26 FOR 9), '') = LPAD(f.numero_mdfe, 9, '0')
  )
  --AND COALESCE(mdf.alterado_em, mdf.criado_em) BETWEEN (CURRENT_DATE - INTERVAL '1 day') AND NOW()
  --AND COALESCE(em.status_envio_erp, UPPER(COALESCE(NULLIF(mdf.status_transmissao, ''), NULLIF(mdf.situacao_mdfe, ''), NULLIF(mdf.situacao, '')))) IN ('AUTORIZADO', 'CANCELADO', 'ENCERRADO')
  AND (
    COALESCE(mdf.enviado_erp, FALSE) = FALSE
    OR COALESCE(mdf.payload_integracao->>'statusIntegradoDecis', '') <> CASE COALESCE(em.status_envio_erp, UPPER(COALESCE(NULLIF(mdf.status_transmissao, ''), NULLIF(mdf.situacao_mdfe, ''), NULLIF(mdf.situacao, ''))))
      WHEN 'AUTORIZADO' THEN '100: Autorizado o uso do MDF-e'
      WHEN 'CANCELADO' THEN '101: Cancelamento de MDF-e homologado'
      WHEN 'ENCERRADO' THEN '132: Encerramento de MDF-e homologado'
    END
    OR COALESCE(mdf.payload_integracao->>'protocoloCancelamentoIntegradoDecis', '') <> COALESCE(mdf.protocolo_cancelamento, '')
    OR COALESCE(mdf.payload_integracao->>'protocoloEncerramentoIntegradoDecis', '') <> COALESCE(mdf.protocolo_encerramento, '')
  )
  AND NULLIF(REGEXP_REPLACE(COALESCE(mdf.chave_acesso, ''), '\D', '', 'g'), '') IS NOT NULL
  AND NULLIF(COALESCE(mdf.xml_assinado, mdf.xml_mdfe, mdf.conteudo_xml, ''), '') IS NOT NULL
  AND NULLIF(v.codigo_decis, '') IS NOT NULL
  AND NULLIF(m.codigo_decis, '') IS NOT NULL
  AND COALESCE(nm.quantidade_notas, 0) > 0
ORDER BY mdf.data_hora_autorizacao NULLS LAST, mdf.id;
