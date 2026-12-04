ALTER TABLE frota_motoristas
  ADD COLUMN IF NOT EXISTS prioriza_coordenador_padrao BOOLEAN NOT NULL DEFAULT FALSE;

COMMENT ON COLUMN frota_motoristas.prioriza_coordenador_padrao IS
  'Quando marcado, o coordenador padrao do motorista tem prioridade sobre o coordenador informado no pedido.';
