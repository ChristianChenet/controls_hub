BEGIN;
CREATE TABLE IF NOT EXISTS logistica_compras_replicas (
 empresa_id bigint NOT NULL,
 conexao_id bigint NOT NULL,
 empresa_decis int NOT NULL,
 ano int NOT NULL CHECK(ano BETWEEN 1900 AND 2100),
 dados jsonb,
 atualizado_em timestamptz,
 solicitado_em timestamptz NOT NULL DEFAULT clock_timestamp(),
 iniciado_em timestamptz,
 proxima_tentativa_em timestamptz NOT NULL DEFAULT clock_timestamp(),
 erro text,
 PRIMARY KEY(empresa_id,conexao_id,empresa_decis,ano)
);
CREATE INDEX IF NOT EXISTS logistica_compras_replicas_fila ON logistica_compras_replicas(proxima_tentativa_em);
COMMIT;
