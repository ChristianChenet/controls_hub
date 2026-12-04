BEGIN;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM information_schema.columns WHERE table_name='logistica_avarias' AND column_name='codigo' AND data_type<>'integer') THEN
  WITH normal AS(SELECT id,empresa_id,CASE WHEN codigo ~ '^[0-9]{1,10}$' THEN CASE WHEN codigo::numeric BETWEEN 1 AND 2147483647 THEN codigo::integer END END AS n FROM logistica_avarias),
  ordem AS(SELECT *,ROW_NUMBER() OVER(PARTITION BY empresa_id,n ORDER BY id) rn,COALESCE(MAX(n) OVER(PARTITION BY empresa_id),0) maior FROM normal),
  novos AS(SELECT *,CASE WHEN n IS NOT NULL AND rn=1 THEN n ELSE maior+SUM(CASE WHEN n IS NULL OR rn>1 THEN 1 ELSE 0 END) OVER(PARTITION BY empresa_id ORDER BY id) END AS novo FROM ordem)
  UPDATE logistica_avarias a SET codigo=novos.novo::text FROM novos WHERE a.id=novos.id;
  ALTER TABLE logistica_avarias ALTER COLUMN codigo TYPE INTEGER USING codigo::integer;
  ALTER TABLE logistica_avarias ADD CONSTRAINT ck_avaria_codigo_positivo CHECK(codigo>0);
 END IF;
END $$;
ALTER TABLE logistica_barracoes ADD COLUMN IF NOT EXISTS codigo_armazem_decis INTEGER;
ALTER TABLE logistica_barracoes ADD COLUMN IF NOT EXISTS descricao_decis TEXT;
ALTER TABLE logistica_barracoes ADD COLUMN IF NOT EXISTS nome_filial TEXT;
CREATE TABLE IF NOT EXISTS logistica_filiais_decis(empresa_id BIGINT NOT NULL REFERENCES empresas(id),codigo INTEGER NOT NULL,descricao TEXT NOT NULL,ativo BOOLEAN NOT NULL DEFAULT TRUE,sincronizado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),PRIMARY KEY(empresa_id,codigo));
CREATE TABLE IF NOT EXISTS logistica_locais_estoque_decis(empresa_id BIGINT NOT NULL REFERENCES empresas(id),codigo INTEGER NOT NULL,descricao TEXT NOT NULL,sincronizado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),PRIMARY KEY(empresa_id,codigo));
UPDATE menus SET nome='Apontamento Semi Novos' WHERE codigo='LOGISTICA_SEMINOVOS';
UPDATE acoes SET nome='Apontamento Semi Novos',descricao='Identificar EPC, registrar características e apontar estoque no local 11 — Semi Novos.' WHERE codigo='LOGISTICA_SEMINOVOS';
COMMIT;
