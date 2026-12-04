CREATE TABLE IF NOT EXISTS logistica_mdfe_eventos (
  id BIGSERIAL PRIMARY KEY,
  empresa_id BIGINT NOT NULL REFERENCES empresas(id),
  solicitacao_mdfe_id BIGINT REFERENCES logistica_solicitacoes_mdfe(id) ON DELETE SET NULL,
  mdfe_id BIGINT REFERENCES logistica_mdfes(id) ON DELETE SET NULL,
  chave_acesso VARCHAR(44) NOT NULL,
  tipo_evento VARCHAR(40) NOT NULL,
  codigo_evento VARCHAR(20),
  descricao_evento TEXT,
  cstat VARCHAR(10),
  xmotivo TEXT,
  protocolo VARCHAR(80),
  data_hora_evento TIMESTAMPTZ,
  origem VARCHAR(30) NOT NULL DEFAULT 'PORTAL',
  payload JSONB,
  xml_evento TEXT,
  excluido BOOLEAN NOT NULL DEFAULT FALSE,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  criado_por_usuario_id BIGINT REFERENCES usuarios(id),
  alterado_em TIMESTAMPTZ,
  alterado_por_usuario_id BIGINT REFERENCES usuarios(id)
);

CREATE INDEX IF NOT EXISTS idx_logistica_mdfe_eventos_empresa_chave
  ON logistica_mdfe_eventos (empresa_id, chave_acesso, data_hora_evento DESC);

CREATE INDEX IF NOT EXISTS idx_logistica_mdfe_eventos_solicitacao
  ON logistica_mdfe_eventos (solicitacao_mdfe_id, data_hora_evento DESC)
  WHERE excluido = FALSE;

CREATE INDEX IF NOT EXISTS idx_logistica_mdfe_eventos_mdfe
  ON logistica_mdfe_eventos (mdfe_id, data_hora_evento DESC)
  WHERE excluido = FALSE;
