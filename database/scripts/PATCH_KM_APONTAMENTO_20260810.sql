ALTER TABLE IF EXISTS frota_apontamentos_km
  ADD COLUMN IF NOT EXISTS ajudante_motorista2_id BIGINT REFERENCES frota_motoristas(id),
  ADD COLUMN IF NOT EXISTS cancelado BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS motivo_cancelamento_id BIGINT REFERENCES frota_motivos_cancelamento(id),
  ADD COLUMN IF NOT EXISTS motivo_cancelamento_texto TEXT,
  ADD COLUMN IF NOT EXISTS usuario_cancelamento_id BIGINT REFERENCES usuarios(id),
  ADD COLUMN IF NOT EXISTS data_hora_cancelamento TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_frota_apontamentos_km_cancelado ON frota_apontamentos_km(cancelado);
CREATE INDEX IF NOT EXISTS idx_frota_apontamentos_km_ajudante2 ON frota_apontamentos_km(ajudante_motorista2_id);
