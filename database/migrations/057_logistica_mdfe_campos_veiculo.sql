-- CONTROL S HUB
-- Frota/Logistica: dados fiscais do veiculo para MDF-e.

BEGIN;

ALTER TABLE frota_veiculos
  ADD COLUMN IF NOT EXISTS rntrc VARCHAR(20),
  ADD COLUMN IF NOT EXISTS tipo_rodado_mdfe VARCHAR(2),
  ADD COLUMN IF NOT EXISTS tipo_carroceria_mdfe VARCHAR(2),
  ADD COLUMN IF NOT EXISTS uf_licenciamento_mdfe VARCHAR(2),
  ADD COLUMN IF NOT EXISTS tara_kg_mdfe NUMERIC(15, 4) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS capacidade_kg_mdfe NUMERIC(15, 4) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS capacidade_m3_mdfe NUMERIC(15, 4) NOT NULL DEFAULT 0;

ALTER TABLE logistica_notas_fiscais
  ADD COLUMN IF NOT EXISTS codigo_municipio_cliente VARCHAR(10),
  ADD COLUMN IF NOT EXISTS codigo_municipio_local_entrega VARCHAR(10);

UPDATE logistica_configuracoes
SET valor = valor - 'MDFE_CODIGO_MUNICIPIO_DESCARGA_PADRAO' - 'MDFE_MUNICIPIO_DESCARGA_PADRAO'
WHERE chave = 'LOGISTICA_GERAL';

COMMIT;
