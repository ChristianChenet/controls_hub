-- CONTROL S HUB
-- Logistica: normaliza e bloqueia duplicidade de MDF-e pela chave fiscal.

UPDATE logistica_mdfes
SET chave_acesso = REGEXP_REPLACE(TRIM(chave_acesso), '\D', '', 'g')
WHERE chave_acesso IS NOT NULL
  AND chave_acesso <> REGEXP_REPLACE(TRIM(chave_acesso), '\D', '', 'g');

CREATE UNIQUE INDEX IF NOT EXISTS idx_logistica_mdfes_chave_normalizada_unica
  ON logistica_mdfes (empresa_id, (REGEXP_REPLACE(TRIM(chave_acesso), '\D', '', 'g')))
  WHERE excluido = FALSE
    AND NULLIF(REGEXP_REPLACE(TRIM(COALESCE(chave_acesso, '')), '\D', '', 'g'), '') IS NOT NULL;
