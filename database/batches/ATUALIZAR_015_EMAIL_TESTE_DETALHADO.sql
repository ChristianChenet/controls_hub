-- ============================================================
-- CONTROL S HUB - PATCH 015
-- Ajustes de infraestrutura para teste detalhado de e-mail
-- ============================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

ALTER TABLE usuarios_configuracoes_email
  ADD COLUMN IF NOT EXISTS teste_status VARCHAR(30);

ALTER TABLE usuarios_configuracoes_email
  ADD COLUMN IF NOT EXISTS teste_mensagem TEXT;

ALTER TABLE usuarios_configuracoes_email
  ADD COLUMN IF NOT EXISTS testado_em TIMESTAMPTZ;

ALTER TABLE usuarios_configuracoes_email
  ADD COLUMN IF NOT EXISTS alterado_em TIMESTAMPTZ DEFAULT NOW();

UPDATE usuarios_configuracoes_email
SET alterado_em = COALESCE(alterado_em, NOW())
WHERE alterado_em IS NULL;
