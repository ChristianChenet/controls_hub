BEGIN;
CREATE TABLE IF NOT EXISTS logistica_regularizacoes_fluxo (
 id BIGSERIAL PRIMARY KEY,
 empresa_id BIGINT NOT NULL REFERENCES empresas(id),
 pedido_sequencial INTEGER NOT NULL,
 identidade TEXT NOT NULL,
 evidencia_hash TEXT NOT NULL,
 anterior_id BIGINT REFERENCES logistica_regularizacoes_fluxo(id),
 situacao TEXT NOT NULL CHECK(situacao IN('ATIVA','REVOGADA')),
 tipo TEXT NOT NULL CHECK(tipo IN('LEGADO','TRANSFERENCIA')),
 etapa TEXT NOT NULL CHECK(etapa IN('SEPARADO','ENTREGUE_RETIRADA')),
 regra TEXT NOT NULL,
 quantidade NUMERIC(28,6) NOT NULL CHECK(quantidade>=0),
 evidencia JSONB NOT NULL,
 descricao TEXT NOT NULL,
 criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS ix_regularizacoes_fluxo_pedido ON logistica_regularizacoes_fluxo(empresa_id,pedido_sequencial,id DESC);
CREATE INDEX IF NOT EXISTS ix_regularizacoes_fluxo_identidade ON logistica_regularizacoes_fluxo(empresa_id,identidade,id DESC);
COMMIT;
