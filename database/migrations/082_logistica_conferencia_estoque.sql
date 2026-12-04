BEGIN;
ALTER TABLE logistica_jobs_wms DROP CONSTRAINT IF EXISTS logistica_jobs_wms_rotina_check;
ALTER TABLE logistica_jobs_wms ADD CONSTRAINT logistica_jobs_wms_rotina_check CHECK(rotina IN ('SALDOS','CADASTROS','CONCILIACAO','CONFERENCIA'));
CREATE TABLE IF NOT EXISTS logistica_conferencia_decis (
 empresa_id BIGINT NOT NULL REFERENCES empresas(id),empresa_decis INTEGER NOT NULL,filial TEXT NOT NULL,codigo TEXT NOT NULL,
 tipo VARCHAR(12) NOT NULL CHECK(tipo IN ('SERIE','DIFERENCA')),numero_serie TEXT NOT NULL DEFAULT '',produto_id BIGINT REFERENCES produtos(id),
 descricao TEXT NOT NULL,epc TEXT NOT NULL DEFAULT '',localizacao TEXT NOT NULL DEFAULT '',entrada NUMERIC(28,6),saida NUMERIC(28,6),quantidade NUMERIC(28,6) NOT NULL,
 alteracao_origem TIMESTAMP,atualizado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),ativo BOOLEAN NOT NULL DEFAULT TRUE,
 PRIMARY KEY(empresa_id,empresa_decis,filial,codigo,tipo,numero_serie)
);
CREATE INDEX IF NOT EXISTS idx_conferencia_produto ON logistica_conferencia_decis(empresa_id,ativo,codigo,filial);
CREATE INDEX IF NOT EXISTS idx_conferencia_epc ON logistica_conferencia_decis(empresa_id,epc) WHERE ativo;
INSERT INTO menus(modulo_id,codigo,nome,rota,icone,ordem,ativo)
 SELECT id,'LOGISTICA_CONFERENCIA','Conferência de estoque','/Logistica/ConferenciaEstoque','ClipboardList',94,TRUE FROM modulos WHERE codigo='LOGISTICA'
 ON CONFLICT(codigo) DO UPDATE SET nome=EXCLUDED.nome,rota=EXCLUDED.rota,ativo=TRUE;
COMMIT;
