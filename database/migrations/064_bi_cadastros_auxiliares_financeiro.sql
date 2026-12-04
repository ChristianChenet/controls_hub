ALTER TABLE frota_departamentos
  ADD COLUMN IF NOT EXISTS email_gerente TEXT,
  ADD COLUMN IF NOT EXISTS email_financeiro TEXT;

ALTER TABLE frota_motoristas
  ADD COLUMN IF NOT EXISTS email TEXT,
  ADD COLUMN IF NOT EXISTS email_notificacao TEXT,
  ADD COLUMN IF NOT EXISTS vendedor BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS financeiro_receber (
  empresa_id BIGINT NOT NULL REFERENCES empresas(id),
  loja_emitente VARCHAR(60) NOT NULL,
  duplicata VARCHAR(100) NOT NULL,
  pedido_id VARCHAR(100),
  vendedor VARCHAR(180),
  vendedor1_id VARCHAR(60),
  nome_vendedor1 VARCHAR(180),
  departamento_vend1_id BIGINT REFERENCES frota_departamentos(id),
  vendedor2_id VARCHAR(60),
  nome_vendedor2 VARCHAR(180),
  departamento_vend2_id BIGINT REFERENCES frota_departamentos(id),
  parceiro VARCHAR(180),
  parceiro1_id VARCHAR(80),
  sccat_parceiro1 VARCHAR(80),
  nome_parceiro1 VARCHAR(220),
  parceiro2_id VARCHAR(80),
  nome_parceiro2 VARCHAR(220),
  sccat_parceiro2 VARCHAR(80),
  cliente_id VARCHAR(80),
  nome_cliente VARCHAR(220),
  titulo VARCHAR(120),
  parcela VARCHAR(40),
  portador VARCHAR(120),
  data_emissao DATE,
  data_vencimento DATE,
  dias_atraso INTEGER,
  aliquota_juros NUMERIC(10, 4),
  valor_titulo NUMERIC(15, 2) NOT NULL DEFAULT 0,
  data_pagamento DATE,
  valor_pago NUMERIC(15, 2) NOT NULL DEFAULT 0,
  valor_desconto NUMERIC(15, 2) NOT NULL DEFAULT 0,
  valor_multa NUMERIC(15, 2) NOT NULL DEFAULT 0,
  valor_juros NUMERIC(15, 2) NOT NULL DEFAULT 0,
  valor_aberto NUMERIC(15, 2) NOT NULL DEFAULT 0,
  observacao TEXT,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  alterado_em TIMESTAMPTZ,
  origem_integracao VARCHAR(80) NOT NULL DEFAULT 'CONTROL_S_HUB',
  dados_origem JSONB NOT NULL DEFAULT '{}'::JSONB,
  CONSTRAINT financeiro_receber_pk PRIMARY KEY (empresa_id, loja_emitente, duplicata)
);

ALTER TABLE financeiro_receber
  ADD COLUMN IF NOT EXISTS pedido_id VARCHAR(100),
  ADD COLUMN IF NOT EXISTS vendedor VARCHAR(180),
  ADD COLUMN IF NOT EXISTS vendedor1_id VARCHAR(60),
  ADD COLUMN IF NOT EXISTS nome_vendedor1 VARCHAR(180),
  ADD COLUMN IF NOT EXISTS departamento_vend1_id BIGINT,
  ADD COLUMN IF NOT EXISTS vendedor2_id VARCHAR(60),
  ADD COLUMN IF NOT EXISTS nome_vendedor2 VARCHAR(180),
  ADD COLUMN IF NOT EXISTS departamento_vend2_id BIGINT,
  ADD COLUMN IF NOT EXISTS parceiro VARCHAR(180),
  ADD COLUMN IF NOT EXISTS parceiro1_id VARCHAR(80),
  ADD COLUMN IF NOT EXISTS sccat_parceiro1 VARCHAR(80),
  ADD COLUMN IF NOT EXISTS nome_parceiro1 VARCHAR(220),
  ADD COLUMN IF NOT EXISTS parceiro2_id VARCHAR(80),
  ADD COLUMN IF NOT EXISTS nome_parceiro2 VARCHAR(220),
  ADD COLUMN IF NOT EXISTS sccat_parceiro2 VARCHAR(80),
  ADD COLUMN IF NOT EXISTS cliente_id VARCHAR(80),
  ADD COLUMN IF NOT EXISTS nome_cliente VARCHAR(220),
  ADD COLUMN IF NOT EXISTS titulo VARCHAR(120),
  ADD COLUMN IF NOT EXISTS parcela VARCHAR(40),
  ADD COLUMN IF NOT EXISTS portador VARCHAR(120),
  ADD COLUMN IF NOT EXISTS data_emissao DATE,
  ADD COLUMN IF NOT EXISTS data_vencimento DATE,
  ADD COLUMN IF NOT EXISTS dias_atraso INTEGER,
  ADD COLUMN IF NOT EXISTS aliquota_juros NUMERIC(10, 4),
  ADD COLUMN IF NOT EXISTS valor_titulo NUMERIC(15, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS data_pagamento DATE,
  ADD COLUMN IF NOT EXISTS valor_pago NUMERIC(15, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS valor_desconto NUMERIC(15, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS valor_multa NUMERIC(15, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS valor_juros NUMERIC(15, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS valor_aberto NUMERIC(15, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS observacao TEXT,
  ADD COLUMN IF NOT EXISTS criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS alterado_em TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS origem_integracao VARCHAR(80) NOT NULL DEFAULT 'CONTROL_S_HUB',
  ADD COLUMN IF NOT EXISTS dados_origem JSONB NOT NULL DEFAULT '{}'::JSONB;

DO $$
DECLARE
  restricao RECORD;
BEGIN
  FOR restricao IN
    SELECT con.conname
    FROM pg_constraint con
    INNER JOIN pg_attribute att
      ON att.attrelid = con.conrelid
      AND att.attnum = ANY(con.conkey)
    WHERE con.conrelid = 'financeiro_receber'::regclass
      AND con.contype = 'f'
      AND att.attname IN ('vendedor1_id', 'vendedor2_id')
  LOOP
    EXECUTE FORMAT('ALTER TABLE financeiro_receber DROP CONSTRAINT IF EXISTS %I', restricao.conname);
  END LOOP;
END $$;

ALTER TABLE financeiro_receber
  ALTER COLUMN vendedor1_id TYPE VARCHAR(60) USING NULLIF(vendedor1_id::TEXT, ''),
  ALTER COLUMN vendedor2_id TYPE VARCHAR(60) USING NULLIF(vendedor2_id::TEXT, '');

CREATE INDEX IF NOT EXISTS idx_financeiro_receber_vencimento ON financeiro_receber(empresa_id, data_vencimento);
CREATE INDEX IF NOT EXISTS idx_financeiro_receber_cliente ON financeiro_receber(empresa_id, nome_cliente);
CREATE INDEX IF NOT EXISTS idx_financeiro_receber_vendedor1 ON financeiro_receber(vendedor1_id);
CREATE INDEX IF NOT EXISTS idx_financeiro_receber_vendedor2 ON financeiro_receber(vendedor2_id);
CREATE INDEX IF NOT EXISTS idx_financeiro_receber_departamento1 ON financeiro_receber(departamento_vend1_id);
CREATE INDEX IF NOT EXISTS idx_financeiro_receber_departamento2 ON financeiro_receber(departamento_vend2_id);
CREATE INDEX IF NOT EXISTS idx_financeiro_receber_aberto ON financeiro_receber(empresa_id, valor_aberto)
WHERE valor_aberto > 0;
