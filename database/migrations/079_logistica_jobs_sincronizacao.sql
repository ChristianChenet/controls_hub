BEGIN;
CREATE TABLE IF NOT EXISTS logistica_jobs_wms (
  empresa_id BIGINT NOT NULL REFERENCES empresas(id), rotina VARCHAR(20) NOT NULL CHECK(rotina IN ('SALDOS','CADASTROS','CONCILIACAO')),
  conexao_id BIGINT NOT NULL REFERENCES pim_conexoes_sqlserver(id), empresa_decis INTEGER NOT NULL CHECK(empresa_decis>0),
  usuario_id BIGINT NOT NULL REFERENCES usuarios(id), ativo BOOLEAN NOT NULL DEFAULT FALSE,
  intervalo_minutos INTEGER NOT NULL CHECK(intervalo_minutos>0),
  ultimo_inicio TIMESTAMPTZ, ultimo_fim TIMESTAMPTZ, ultimo_status VARCHAR(32) NOT NULL DEFAULT 'NUNCA_EXECUTADO',
  ultimo_resumo JSONB, ultimo_erro TEXT, falhas_consecutivas INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(empresa_id,rotina)
);
CREATE TABLE IF NOT EXISTS logistica_jobs_execucoes_wms (
  id BIGSERIAL PRIMARY KEY, empresa_id BIGINT NOT NULL, rotina VARCHAR(20) NOT NULL,
  inicio TIMESTAMPTZ NOT NULL DEFAULT NOW(), fim TIMESTAMPTZ, status VARCHAR(32) NOT NULL DEFAULT 'EXECUTANDO',
  resumo JSONB, erro TEXT,
  FOREIGN KEY(empresa_id,rotina) REFERENCES logistica_jobs_wms(empresa_id,rotina)
);
CREATE INDEX IF NOT EXISTS idx_wms_jobs_execucoes ON logistica_jobs_execucoes_wms(empresa_id,inicio DESC);
CREATE TABLE IF NOT EXISTS logistica_pendencias_decis_wms (
  empresa_id BIGINT NOT NULL REFERENCES empresas(id), empresa_decis INTEGER NOT NULL,
  codigo_produto VARCHAR(80) NOT NULL, filial VARCHAR(30) NOT NULL, motivo VARCHAR(50) NOT NULL,
  saldo_decis NUMERIC(18,4), saldo_portal NUMERIC(18,4), ativo BOOLEAN NOT NULL DEFAULT TRUE,
  detectada_em TIMESTAMPTZ NOT NULL DEFAULT NOW(), alterado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY(empresa_id,empresa_decis,codigo_produto,filial,motivo)
);
CREATE INDEX IF NOT EXISTS idx_wms_pendencias_ativas ON logistica_pendencias_decis_wms(empresa_id,ativo);
UPDATE menus SET nome='Balanço' WHERE codigo='LOGISTICA_CONTAGENS';
COMMIT;
