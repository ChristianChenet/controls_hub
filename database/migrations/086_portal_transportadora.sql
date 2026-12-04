CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS transportadoras_acessos (
  id BIGSERIAL PRIMARY KEY,
  transportadora_id BIGINT NOT NULL REFERENCES transportadoras(id),
  email VARCHAR(180) NOT NULL,
  senha_hash TEXT NOT NULL,
  ativo BOOLEAN NOT NULL DEFAULT TRUE,
  ultimo_acesso_em TIMESTAMPTZ,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  criado_por_usuario_id BIGINT REFERENCES usuarios(id),
  alterado_em TIMESTAMPTZ,
  alterado_por_usuario_id BIGINT REFERENCES usuarios(id),
  CONSTRAINT transportadoras_acessos_transportadora_unico UNIQUE (transportadora_id),
  CONSTRAINT transportadoras_acessos_email_unico UNIQUE (email)
);

CREATE INDEX IF NOT EXISTS idx_transportadoras_acessos_email_ativo
  ON transportadoras_acessos (LOWER(email), ativo);

CREATE INDEX IF NOT EXISTS idx_cotacoes_frete_tokens_portal_transportadora
  ON cotacoes_frete_tokens (transportadora_id, utilizado, status, expira_em);

