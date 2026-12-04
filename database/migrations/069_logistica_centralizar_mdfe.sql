-- CONTROL S HUB
-- Logistica: centraliza a rotina operacional de MDF-e na tabela logistica_mdfes.

BEGIN;

ALTER TABLE logistica_mdfes
  ADD COLUMN IF NOT EXISTS carga_id BIGINT REFERENCES logistica_cargas(id),
  ADD COLUMN IF NOT EXISTS uf_destino VARCHAR(2),
  ADD COLUMN IF NOT EXISTS numero_mdfe VARCHAR(30),
  ADD COLUMN IF NOT EXISTS serie_mdfe VARCHAR(20),
  ADD COLUMN IF NOT EXISTS situacao VARCHAR(40),
  ADD COLUMN IF NOT EXISTS percurso_ufs JSONB NOT NULL DEFAULT '[]'::JSONB,
  ADD COLUMN IF NOT EXISTS notas_selecionadas JSONB NOT NULL DEFAULT '[]'::JSONB,
  ADD COLUMN IF NOT EXISTS retorno_integracao JSONB,
  ADD COLUMN IF NOT EXISTS ambiente_transmissao VARCHAR(20) NOT NULL DEFAULT 'NAO',
  ADD COLUMN IF NOT EXISTS xml_mdfe TEXT,
  ADD COLUMN IF NOT EXISTS xml_assinado TEXT,
  ADD COLUMN IF NOT EXISTS status_transmissao VARCHAR(40),
  ADD COLUMN IF NOT EXISTS mensagem_transmissao TEXT,
  ADD COLUMN IF NOT EXISTS retorno_sefaz JSONB,
  ADD COLUMN IF NOT EXISTS liberado_erp BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS enviado_erp BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS enviado_erp_em TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS payload_erp JSONB;

UPDATE logistica_mdfes
SET numero_mdfe = COALESCE(numero_mdfe, numero),
    serie_mdfe = COALESCE(serie_mdfe, serie),
    uf_destino = COALESCE(uf_destino, uf_descarga),
    situacao = COALESCE(situacao, situacao_mdfe),
    status_transmissao = COALESCE(status_transmissao, situacao_mdfe),
    xml_mdfe = COALESCE(xml_mdfe, conteudo_xml),
    ambiente_transmissao = COALESCE(NULLIF(ambiente_transmissao, ''), 'NAO')
WHERE excluido = FALSE;

INSERT INTO logistica_mdfes (
  empresa_id, carga_id, uf_destino, loja_emitente, serie, numero, modelo, chave_acesso,
  nome_loja_emitente, data_hora_emissao, uf_carregamento, uf_descarga, placa_veiculo,
  motorista, cpf_motorista, valor_total, peso_total, cubagem_total, quantidade_volumes,
  situacao_mdfe, situacao, status_transmissao, percurso_ufs, notas_selecionadas,
  payload_integracao, retorno_integracao, ambiente_transmissao, serie_mdfe, numero_mdfe,
  xml_mdfe, xml_assinado, protocolo_autorizacao, data_hora_autorizacao,
  data_hora_cancelamento, protocolo_cancelamento, data_hora_encerramento,
  protocolo_encerramento, retorno_sefaz, liberado_erp, enviado_erp, enviado_erp_em,
  payload_erp, origem_integracao, conteudo_xml, observacoes, criado_em,
  criado_por_usuario_id, alterado_em, alterado_por_usuario_id, excluido,
  excluido_em, excluido_por_usuario_id
)
SELECT
  s.empresa_id,
  s.carga_id,
  s.uf_destino,
  COALESCE(NULLIF((s.payload_integracao->>'loja_emitente'), ''), '11') AS loja_emitente,
  COALESCE(NULLIF(s.serie_mdfe, ''), '1') AS serie,
  COALESCE(NULLIF(s.numero_mdfe, ''), s.id::TEXT) AS numero,
  '58' AS modelo,
  s.chave_acesso,
  NULL AS nome_loja_emitente,
  COALESCE(s.data_hora_autorizacao, s.criado_em) AS data_hora_emissao,
  NULL AS uf_carregamento,
  s.uf_destino AS uf_descarga,
  v.placa AS placa_veiculo,
  m.nome AS motorista,
  m.cpf AS cpf_motorista,
  COALESCE((
    SELECT SUM(COALESCE((nota->>'valor_total')::NUMERIC, 0))
    FROM jsonb_array_elements(COALESCE(s.notas_selecionadas, '[]'::JSONB)) nota
  ), 0) AS valor_total,
  COALESCE((
    SELECT SUM(COALESCE((nota->>'peso_total')::NUMERIC, 0))
    FROM jsonb_array_elements(COALESCE(s.notas_selecionadas, '[]'::JSONB)) nota
  ), 0) AS peso_total,
  COALESCE((
    SELECT SUM(COALESCE((nota->>'cubagem_total')::NUMERIC, 0))
    FROM jsonb_array_elements(COALESCE(s.notas_selecionadas, '[]'::JSONB)) nota
  ), 0) AS cubagem_total,
  COALESCE((
    SELECT SUM(COALESCE((nota->>'quantidade_volumes')::NUMERIC, 0))
    FROM jsonb_array_elements(COALESCE(s.notas_selecionadas, '[]'::JSONB)) nota
  ), 0) AS quantidade_volumes,
  COALESCE(s.status_transmissao, s.situacao) AS situacao_mdfe,
  s.situacao,
  s.status_transmissao,
  s.percurso_ufs,
  s.notas_selecionadas,
  s.payload_integracao,
  s.retorno_integracao,
  s.ambiente_transmissao,
  s.serie_mdfe,
  s.numero_mdfe,
  s.xml_mdfe,
  s.xml_assinado,
  s.protocolo_autorizacao,
  s.data_hora_autorizacao,
  s.data_hora_cancelamento,
  s.protocolo_cancelamento,
  s.data_hora_encerramento,
  s.protocolo_encerramento,
  s.retorno_sefaz,
  s.liberado_erp,
  s.enviado_erp,
  s.enviado_erp_em,
  s.payload_erp,
  'PORTAL',
  COALESCE(s.xml_assinado, s.xml_mdfe),
  s.mensagem_transmissao,
  s.criado_em,
  s.criado_por_usuario_id,
  s.alterado_em,
  s.alterado_por_usuario_id,
  s.excluido,
  s.excluido_em,
  s.excluido_por_usuario_id
FROM logistica_solicitacoes_mdfe s
LEFT JOIN logistica_cargas c ON c.id = s.carga_id
LEFT JOIN frota_veiculos v ON v.id = c.veiculo_id
LEFT JOIN frota_motoristas m ON m.id = c.motorista_id
WHERE NOT EXISTS (
  SELECT 1
  FROM logistica_mdfes md
  WHERE md.empresa_id = s.empresa_id
    AND (
      (s.chave_acesso IS NOT NULL AND s.chave_acesso <> '' AND md.chave_acesso = s.chave_acesso)
      OR (md.carga_id = s.carga_id AND md.uf_destino = s.uf_destino AND md.numero_mdfe = s.numero_mdfe)
    )
);

UPDATE logistica_mdfes md
SET carga_id = COALESCE(md.carga_id, s.carga_id),
    uf_destino = COALESCE(md.uf_destino, s.uf_destino),
    numero_mdfe = COALESCE(md.numero_mdfe, s.numero_mdfe, md.numero),
    serie_mdfe = COALESCE(md.serie_mdfe, s.serie_mdfe, md.serie),
    situacao = COALESCE(md.situacao, s.situacao, md.situacao_mdfe),
    status_transmissao = COALESCE(md.status_transmissao, s.status_transmissao, md.situacao_mdfe),
    notas_selecionadas = CASE WHEN md.notas_selecionadas = '[]'::JSONB THEN COALESCE(s.notas_selecionadas, md.notas_selecionadas) ELSE md.notas_selecionadas END,
    percurso_ufs = CASE WHEN md.percurso_ufs = '[]'::JSONB THEN COALESCE(s.percurso_ufs, md.percurso_ufs) ELSE md.percurso_ufs END,
    ambiente_transmissao = COALESCE(NULLIF(md.ambiente_transmissao, ''), s.ambiente_transmissao, 'NAO'),
    xml_mdfe = COALESCE(md.xml_mdfe, s.xml_mdfe),
    xml_assinado = COALESCE(md.xml_assinado, s.xml_assinado),
    mensagem_transmissao = COALESCE(md.mensagem_transmissao, s.mensagem_transmissao),
    retorno_sefaz = COALESCE(md.retorno_sefaz, s.retorno_sefaz),
    liberado_erp = COALESCE(md.liberado_erp, s.liberado_erp, FALSE),
    enviado_erp = COALESCE(md.enviado_erp, s.enviado_erp, FALSE),
    enviado_erp_em = COALESCE(md.enviado_erp_em, s.enviado_erp_em),
    payload_erp = COALESCE(md.payload_erp, s.payload_erp),
    conteudo_xml = COALESCE(md.conteudo_xml, s.xml_assinado, s.xml_mdfe),
    observacoes = COALESCE(md.observacoes, s.mensagem_transmissao)
FROM logistica_solicitacoes_mdfe s
WHERE md.empresa_id = s.empresa_id
  AND (
    (s.chave_acesso IS NOT NULL AND s.chave_acesso <> '' AND md.chave_acesso = s.chave_acesso)
    OR (md.carga_id = s.carga_id AND md.uf_destino = s.uf_destino AND md.numero_mdfe = s.numero_mdfe)
  );

INSERT INTO logistica_mdfe_notas (
  mdfe_id, nota_id, loja_emitente_mdfe, serie_mdfe, numero_mdfe,
  loja_emitente_nota, serie_nota, numero_nota, criado_por_usuario_id
)
SELECT DISTINCT
  md.id,
  nf.id,
  md.loja_emitente,
  md.serie,
  md.numero,
  nf.loja_emitente,
  nf.serie,
  nf.numero,
  md.criado_por_usuario_id
FROM logistica_mdfes md
CROSS JOIN LATERAL jsonb_array_elements(COALESCE(md.notas_selecionadas, '[]'::JSONB)) item
INNER JOIN logistica_notas_fiscais nf
  ON nf.empresa_id = md.empresa_id
 AND nf.id::TEXT = COALESCE(item->>'id', item->>'nota_id')
WHERE md.excluido = FALSE
  AND NOT EXISTS (
    SELECT 1
    FROM logistica_mdfe_notas mn
    WHERE mn.mdfe_id = md.id
      AND mn.nota_id = nf.id
      AND mn.excluido = FALSE
  );

UPDATE logistica_mdfe_eventos ev
SET mdfe_id = md.id
FROM logistica_mdfes md
WHERE ev.mdfe_id IS NULL
  AND ev.empresa_id = md.empresa_id
  AND ev.chave_acesso = md.chave_acesso
  AND ev.chave_acesso IS NOT NULL
  AND ev.chave_acesso <> '';

CREATE INDEX IF NOT EXISTS idx_logistica_mdfes_carga_uf
  ON logistica_mdfes (empresa_id, carga_id, uf_destino, criado_em)
  WHERE excluido = FALSE;

CREATE INDEX IF NOT EXISTS idx_logistica_mdfes_transmissao
  ON logistica_mdfes (empresa_id, ambiente_transmissao, status_transmissao, criado_em)
  WHERE excluido = FALSE;

CREATE INDEX IF NOT EXISTS idx_logistica_mdfes_pendentes_decis
  ON logistica_mdfes (empresa_id, status_transmissao, enviado_erp, data_hora_autorizacao)
  WHERE excluido = FALSE AND liberado_erp = TRUE;

COMMIT;
