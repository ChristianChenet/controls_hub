-- CONTROL S HUB
-- Logistica: configuracao e fila fiscal para transmissao de MDF-e.

BEGIN;

ALTER TABLE logistica_solicitacoes_mdfe
  ADD COLUMN IF NOT EXISTS ambiente_transmissao VARCHAR(20) NOT NULL DEFAULT 'NAO',
  ADD COLUMN IF NOT EXISTS serie_mdfe VARCHAR(20),
  ADD COLUMN IF NOT EXISTS numero_mdfe VARCHAR(30),
  ADD COLUMN IF NOT EXISTS chave_acesso VARCHAR(80),
  ADD COLUMN IF NOT EXISTS xml_mdfe TEXT,
  ADD COLUMN IF NOT EXISTS xml_assinado TEXT,
  ADD COLUMN IF NOT EXISTS protocolo_autorizacao VARCHAR(80),
  ADD COLUMN IF NOT EXISTS data_hora_autorizacao TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS status_transmissao VARCHAR(40) NOT NULL DEFAULT 'NAO_TRANSMITE',
  ADD COLUMN IF NOT EXISTS mensagem_transmissao TEXT,
  ADD COLUMN IF NOT EXISTS retorno_sefaz JSONB,
  ADD COLUMN IF NOT EXISTS liberado_erp BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS enviado_erp BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS enviado_erp_em TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS payload_erp JSONB;

CREATE INDEX IF NOT EXISTS idx_logistica_solicitacoes_mdfe_transmissao
  ON logistica_solicitacoes_mdfe (empresa_id, ambiente_transmissao, status_transmissao, criado_em);

UPDATE logistica_configuracoes
SET valor = valor
  || '{
    "TRANSMISSAO_MDFE":"NAO",
    "SERIE_MDFE":"1",
    "MDFE_UF_AUTORIZADORA":"RS",
    "MDFE_IE_EMITENTE":"",
    "MDFE_UF_CARREGAMENTO":"",
    "MDFE_CODIGO_MUNICIPIO_CARREGAMENTO":"",
    "MDFE_MUNICIPIO_CARREGAMENTO":"",
    "MDFE_CERTIFICADO_A1_CAMINHO":"",
    "MDFE_CERTIFICADO_A1_SENHA":"",
    "MDFE_WS_RECEPCAO_HOMOLOGACAO":"https://mdfe-homologacao.svrs.rs.gov.br/ws/MDFeRecepcaoSinc/MDFeRecepcaoSinc.asmx",
    "MDFE_WS_RECEPCAO_PRODUCAO":"https://mdfe.svrs.rs.gov.br/ws/MDFeRecepcaoSinc/MDFeRecepcaoSinc.asmx"
  }'::JSONB
WHERE chave = 'LOGISTICA_GERAL';

COMMIT;
