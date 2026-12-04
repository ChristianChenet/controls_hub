BEGIN;
CREATE TABLE IF NOT EXISTS logistica_layouts_wms (
 empresa_id BIGINT NOT NULL REFERENCES empresas(id), filial VARCHAR(30) NOT NULL,
 barracao VARCHAR(30) NOT NULL, configuracao JSONB NOT NULL,
 alterado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(), alterado_por BIGINT REFERENCES usuarios(id),
 PRIMARY KEY(empresa_id,filial,barracao)
);
COMMIT;
