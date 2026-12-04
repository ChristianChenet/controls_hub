ALTER TABLE logistica_solicitacoes_mdfe
  ADD COLUMN IF NOT EXISTS data_hora_encerramento TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS protocolo_encerramento VARCHAR(80);

