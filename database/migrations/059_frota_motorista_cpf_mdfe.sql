-- CONTROL S HUB
-- Frota/Logistica: CPF do condutor para emissao de MDF-e.

BEGIN;

ALTER TABLE frota_motoristas
  ADD COLUMN IF NOT EXISTS cpf VARCHAR(14);

COMMIT;
