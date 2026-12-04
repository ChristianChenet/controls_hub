BEGIN;
ALTER TABLE logistica_seminovos ALTER COLUMN barracao_id DROP NOT NULL;
DO $$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='ck_logistica_seminovos_barracao_ou_devolucao' AND conrelid='logistica_seminovos'::regclass) THEN
   ALTER TABLE logistica_seminovos ADD CONSTRAINT ck_logistica_seminovos_barracao_ou_devolucao CHECK (
     barracao_id IS NOT NULL OR (
       destino->>'finalidade'='DEVOLUCAO_ESTOQUE' AND destino->>'filial' ~ '^[0-9]+$'
       AND destino->>'codigo_local_decis'='9' AND destino->>'devolucao_saida' ~ '^[0-9]+:[0-9]+$'
       AND caracteristicas='[]'::jsonb
     ) IS TRUE
   );
 END IF;
END $$;
UPDATE menus SET nome='Entrada Devoluções e Semi Novos' WHERE codigo='LOGISTICA_SEMINOVOS';
UPDATE acoes SET nome='Entrada Devoluções e Semi Novos',
 descricao='Receber devoluções de pedidos no estoque ou apontar produtos para Semi Novos.'
 WHERE codigo='LOGISTICA_SEMINOVOS';
COMMIT;
