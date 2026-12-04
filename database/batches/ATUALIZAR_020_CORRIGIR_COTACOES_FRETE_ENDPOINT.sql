-- PATCH 020
-- Garante indices e tabelas auxiliares utilizadas pela tela de cotacoes.
-- Nao recria o banco e nao apaga dados.

CREATE TABLE IF NOT EXISTS cotacoes_frete_notas_fiscais (
  empresa_id BIGINT NOT NULL,
  tipo_documento VARCHAR(30) NOT NULL,
  numero_documento VARCHAR(80) NOT NULL,
  codigo_chave VARCHAR(120) NOT NULL,
  numero_nfe VARCHAR(80) NOT NULL,
  chave_nfe VARCHAR(80) NOT NULL DEFAULT '',
  data_nfe TIMESTAMPTZ,
  finalidade_nfe VARCHAR(40) NOT NULL DEFAULT 'REVENDA',
  valorfrete_nfe NUMERIC(15, 2),
  alterado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT cotacoes_frete_notas_fiscais_pk PRIMARY KEY (
    empresa_id,
    tipo_documento,
    numero_documento,
    codigo_chave,
    numero_nfe,
    chave_nfe
  )
);

CREATE TABLE IF NOT EXISTS cotacoes_frete_ctes (
  empresa_id BIGINT NOT NULL,
  tipo_documento VARCHAR(30) NOT NULL,
  numero_documento VARCHAR(80) NOT NULL,
  codigo_chave VARCHAR(120) NOT NULL,
  numero_cte VARCHAR(80) NOT NULL,
  chave_cte VARCHAR(80) NOT NULL DEFAULT '',
  data_cte TIMESTAMPTZ,
  finalidade_cte VARCHAR(40) NOT NULL DEFAULT 'ENTREGA',
  valorfrete_cte NUMERIC(15, 2),
  alterado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT cotacoes_frete_ctes_pk PRIMARY KEY (
    empresa_id,
    tipo_documento,
    numero_documento,
    codigo_chave,
    numero_cte,
    chave_cte
  )
);

CREATE INDEX IF NOT EXISTS cotacoes_frete_notas_fiscais_cotacao_idx
  ON cotacoes_frete_notas_fiscais (
    empresa_id,
    tipo_documento,
    numero_documento,
    codigo_chave
  );

CREATE INDEX IF NOT EXISTS cotacoes_frete_ctes_cotacao_idx
  ON cotacoes_frete_ctes (
    empresa_id,
    tipo_documento,
    numero_documento,
    codigo_chave
  );

CREATE INDEX IF NOT EXISTS cotacoes_frete_listagem_idx
  ON cotacoes_frete (
    empresa_id,
    excluido,
    situacao_pedido,
    data_documento
  );

ALTER TABLE cotacoes_frete_itens
  ADD COLUMN IF NOT EXISTS alterado_em TIMESTAMPTZ NOT NULL DEFAULT NOW();
  
ALTER TABLE cotacoes_frete_transportadoras
  ADD COLUMN IF NOT EXISTS alterado_em TIMESTAMPTZ NOT NULL DEFAULT NOW();