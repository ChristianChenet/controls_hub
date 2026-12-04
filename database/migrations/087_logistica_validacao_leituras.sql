BEGIN;
ALTER TABLE logistica_identificacoes_wms ADD COLUMN IF NOT EXISTS historico JSONB NOT NULL DEFAULT '[]'::jsonb;
INSERT INTO logistica_configuracoes(empresa_id,modulo_id,chave,valor,sensivel,alterado_em)
SELECT e.id,m.id,'IDENTIFICACAO_PRODUTOS','{"regras":{"epc_tamanho":24,"ean_tamanho":13,"ean_validar_digito":true,"serie_exigir_letra":true},"versao":"inicial-v1","historico":[]}'::jsonb,FALSE,NOW()
FROM empresas e CROSS JOIN modulos m WHERE m.codigo='LOGISTICA'
ON CONFLICT(empresa_id,modulo_id,chave) DO NOTHING;
COMMIT;
