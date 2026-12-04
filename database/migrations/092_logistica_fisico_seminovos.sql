BEGIN;
ALTER TABLE logistica_conferencia_decis ADD COLUMN IF NOT EXISTS barracao VARCHAR(30);
ALTER TABLE logistica_conferencia_decis ADD COLUMN IF NOT EXISTS quantidade_fisico NUMERIC(28,6),ADD COLUMN IF NOT EXISTS quantidade_seminovos NUMERIC(28,6) NOT NULL DEFAULT 0,ADD COLUMN IF NOT EXISTS sem_serie BOOLEAN NOT NULL DEFAULT FALSE;
UPDATE logistica_conferencia_decis SET quantidade_fisico=quantidade WHERE quantidade_fisico IS NULL;
ALTER TABLE logistica_conferencia_decis ALTER COLUMN quantidade_fisico SET DEFAULT 0,ALTER COLUMN quantidade_fisico SET NOT NULL;
COMMIT;
