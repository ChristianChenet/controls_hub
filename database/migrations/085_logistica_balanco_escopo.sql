BEGIN;
CREATE TABLE IF NOT EXISTS logistica_usuario_locais_wms (
 empresa_id BIGINT NOT NULL REFERENCES empresas(id), usuario_id BIGINT NOT NULL REFERENCES usuarios(id),
 filial VARCHAR(30) NOT NULL, barracao VARCHAR(30) NOT NULL,
 alterado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(), alterado_por BIGINT NOT NULL REFERENCES usuarios(id),
 PRIMARY KEY(empresa_id,usuario_id,filial,barracao)
);
CREATE TABLE IF NOT EXISTS logistica_usuario_locais_auditoria_wms (
 id BIGSERIAL PRIMARY KEY,empresa_id BIGINT NOT NULL REFERENCES empresas(id),usuario_id BIGINT NOT NULL REFERENCES usuarios(id),
 alterado_por BIGINT NOT NULL REFERENCES usuarios(id),alterado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),antes JSONB NOT NULL,depois JSONB NOT NULL
);
ALTER TABLE logistica_contagens_wms ADD COLUMN IF NOT EXISTS barracao VARCHAR(30);
ALTER TABLE logistica_contagens_wms ADD COLUMN IF NOT EXISTS filtros JSONB;
ALTER TABLE logistica_contagens_wms ADD COLUMN IF NOT EXISTS fluxo_versao SMALLINT;
CREATE TABLE IF NOT EXISTS logistica_contagem_importacoes_wms (
 id BIGSERIAL PRIMARY KEY,empresa_id BIGINT NOT NULL,sessao_id BIGINT NOT NULL,chave UUID NOT NULL,
 usuario_id BIGINT NOT NULL REFERENCES usuarios(id),origem VARCHAR(20) NOT NULL,resumo JSONB NOT NULL,
 criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),FOREIGN KEY(empresa_id,sessao_id) REFERENCES logistica_contagens_wms(empresa_id,id),
 UNIQUE(empresa_id,chave)
);
CREATE INDEX IF NOT EXISTS ix_contagem_retrato_fonte ON logistica_contagem_itens_wms(empresa_id,sessao_id,((retrato_decis->>'fonte_id')));
COMMIT;
