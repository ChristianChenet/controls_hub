-- CONTROL S HUB
-- Ajustes MDF-e: serie fiscal, historico de notas removidas e dados de cancelamento na DAMDFE.

BEGIN;

ALTER TABLE logistica_solicitacoes_mdfe
  ADD COLUMN IF NOT EXISTS data_hora_cancelamento TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS protocolo_cancelamento VARCHAR(80);

UPDATE logistica_mdfes
SET serie = '1',
    alterado_em = NOW()
WHERE UPPER(TRIM(serie)) = 'Y';

UPDATE logistica_mdfe_notas
SET serie_mdfe = '1',
    alterado_em = NOW()
WHERE UPPER(TRIM(serie_mdfe)) = 'Y';

UPDATE logistica_solicitacoes_mdfe
SET serie_mdfe = '1',
    alterado_em = NOW()
WHERE UPPER(TRIM(serie_mdfe)) = 'Y';

ALTER TABLE logistica_cargas_notas
  DROP CONSTRAINT IF EXISTS logistica_cargas_notas_unico;

CREATE UNIQUE INDEX IF NOT EXISTS idx_logistica_cargas_notas_unico_ativo
  ON logistica_cargas_notas (carga_id, nota_id)
  WHERE excluido = FALSE AND bloqueada = FALSE;

COMMIT;
