BEGIN;
CREATE TABLE IF NOT EXISTS logistica_saldos_decis_wms (
  empresa_id BIGINT NOT NULL REFERENCES empresas(id), produto_id BIGINT NOT NULL REFERENCES produtos(id),
  empresa_decis INTEGER NOT NULL, filial VARCHAR(30) NOT NULL, saldo NUMERIC(18,4) NOT NULL,
  consultado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY(empresa_id,produto_id,empresa_decis,filial)
);
CREATE TABLE IF NOT EXISTS logistica_sincronizacoes_wms (
  id BIGSERIAL PRIMARY KEY, empresa_id BIGINT NOT NULL REFERENCES empresas(id), usuario_id BIGINT NOT NULL REFERENCES usuarios(id),
  escopo VARCHAR(20) NOT NULL, resumo JSONB NOT NULL, criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_wms_sync_empresa_data ON logistica_sincronizacoes_wms(empresa_id,criado_em DESC);
CREATE INDEX IF NOT EXISTS idx_wms_estoque_endereco ON logistica_estoque_wms(empresa_id,endereco_id);
UPDATE menus SET ativo=FALSE WHERE codigo='LOGISTICA_MOVIMENTOS';
COMMIT;
