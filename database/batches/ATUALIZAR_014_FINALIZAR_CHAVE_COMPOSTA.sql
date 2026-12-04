
-- ATUALIZAR_014_FINALIZAR_CHAVE_COMPOSTA.sql

-- Remover dependencias antigas
ALTER TABLE IF EXISTS cotacoes_frete_transportadoras
  DROP COLUMN IF EXISTS cotacao_frete_id;

ALTER TABLE IF EXISTS cotacoes_frete_historicos
  DROP COLUMN IF EXISTS cotacao_frete_id;

ALTER TABLE IF EXISTS cotacoes_frete_timeline
  DROP COLUMN IF EXISTS cotacao_frete_id;

-- Garantir chave composta
CREATE INDEX IF NOT EXISTS idx_cotacao_operacional
ON cotacoes_frete (
  empresa_id,
  tipo_documento,
  numero_documento,
  codigo_chave
);
