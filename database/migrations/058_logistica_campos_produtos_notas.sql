-- CONTROL S HUB
-- Logistica: campos complementares para produtos das notas na conferencia de carregamento.

BEGIN;

ALTER TABLE logistica_notas_itens
  ADD COLUMN IF NOT EXISTS unidade_medida VARCHAR(20),
  ADD COLUMN IF NOT EXISTS ean_gtin VARCHAR(30),
  ADD COLUMN IF NOT EXISTS ncm VARCHAR(20),
  ADD COLUMN IF NOT EXISTS peso_unitario NUMERIC(15, 6) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS observacoes TEXT;

COMMIT;
