ALTER TABLE logistica_conferencia_decis ADD COLUMN IF NOT EXISTS localizacao_mapa TEXT GENERATED ALWAYS AS (
CASE WHEN tipo='SERIE' AND upper(regexp_replace(localizacao,'[^a-zA-Z0-9]','','g')) ~ '^F[0-9]+B' THEN upper(regexp_replace(localizacao,'[^a-zA-Z0-9]','','g'))
WHEN tipo='SERIE' AND upper(regexp_replace(localizacao,'[^a-zA-Z0-9]','','g')) ~ '^B[0-9]+' THEN 'F'||filial||upper(regexp_replace(localizacao,'[^a-zA-Z0-9]','','g')) ELSE NULL END) STORED;
CREATE INDEX IF NOT EXISTS ix_conferencia_posicao ON logistica_conferencia_decis(empresa_id,filial,localizacao_mapa) WHERE ativo AND tipo='SERIE';
ALTER TABLE logistica_contagem_itens_wms ALTER COLUMN estoque_id DROP NOT NULL;
ALTER TABLE logistica_contagem_itens_wms ADD COLUMN IF NOT EXISTS retrato_decis JSONB;
ALTER TABLE logistica_contagens_wms ADD COLUMN IF NOT EXISTS chave_origem UUID;
CREATE UNIQUE INDEX IF NOT EXISTS ux_balanco_origem ON logistica_contagens_wms(empresa_id,filial,chave_origem) WHERE chave_origem IS NOT NULL;
ALTER TABLE logistica_contagens_wms ADD COLUMN IF NOT EXISTS itag_enviado_em TIMESTAMPTZ;
ALTER TABLE logistica_contagens_wms ADD COLUMN IF NOT EXISTS itag_resumo JSONB;
UPDATE menus SET nome='Análise de Estoque' WHERE codigo='LOGISTICA_CONFERENCIA';

ALTER TABLE logistica_contagem_itens_wms ALTER COLUMN esperado TYPE NUMERIC(28,6);
ALTER TABLE logistica_contagem_itens_wms ALTER COLUMN contado TYPE NUMERIC(28,6);
