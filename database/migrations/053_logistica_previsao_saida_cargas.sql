ALTER TABLE logistica_cargas
  ADD COLUMN IF NOT EXISTS previsao_saida DATE;

UPDATE logistica_cargas
SET previsao_saida = COALESCE(previsao_saida, data_carga, CURRENT_DATE)
WHERE previsao_saida IS NULL;

ALTER TABLE logistica_cargas
  ALTER COLUMN previsao_saida SET DEFAULT CURRENT_DATE,
  ALTER COLUMN previsao_saida SET NOT NULL;
