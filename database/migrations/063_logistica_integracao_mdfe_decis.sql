-- CONTROL S HUB
-- Logistica: controle de integracao MDF-e autorizado para Decis.

BEGIN;

ALTER TABLE logistica_solicitacoes_mdfe
  ADD COLUMN IF NOT EXISTS liberado_erp BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS enviado_erp BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS enviado_erp_em TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS payload_erp JSONB;

CREATE INDEX IF NOT EXISTS idx_logistica_solicitacoes_mdfe_pendentes_decis
  ON logistica_solicitacoes_mdfe (empresa_id, status_transmissao, enviado_erp, data_hora_autorizacao)
  WHERE excluido = FALSE AND liberado_erp = TRUE;

COMMIT;
