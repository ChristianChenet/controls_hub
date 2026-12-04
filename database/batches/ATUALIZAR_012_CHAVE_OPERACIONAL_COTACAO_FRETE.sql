-- CONTROL S HUB
-- BATCH 012 - REESTRUTURACAO DAS CHAVES OPERACIONAIS DE COTACAO DE FRETE
-- PADRAO: EMPRESA_ID, TIPO_DOCUMENTO, NUMERO_DOCUMENTO, CODIGO_CHAVE.
-- Este batch e chamado automaticamente pelo INSTALAR_OU_ATUALIZAR.ps1 via scripts/windows/aplicar-banco.ps1.
-- Ele preserva backup em schema manutencao e recria as tabelas operacionais no novo padrao.

CREATE SCHEMA IF NOT EXISTS manutencao;

DO $$
DECLARE
  v_tabela TEXT;
BEGIN
  FOREACH v_tabela IN ARRAY ARRAY[
    'cotacoes_frete_envios_fornecedores',
    'cotacoes_frete_envios_itens',
    'cotacoes_frete_envios',
    'cotacoes_frete_timeline',
    'cotacoes_frete_historicos',
    'cotacoes_frete_tokens',
    'cotacoes_frete_transportadoras',
    'cotacoes_frete_itens',
    'cotacoes_frete_notas_fiscais',
    'cotacoes_frete_ctes',
    'integracoes_erp',
    'cotacoes_frete'
  ]
  LOOP
    IF TO_REGCLASS('public.' || v_tabela) IS NOT NULL THEN
      EXECUTE FORMAT(
        'CREATE TABLE IF NOT EXISTS manutencao.backup_012_%I AS TABLE public.%I',
        v_tabela,
        v_tabela
      );
    END IF;
  END LOOP;
END $$;

DROP VIEW IF EXISTS vw_cotacoes_frete_pendentes_erp CASCADE;
DROP VIEW IF EXISTS vw_cotacoes_frete_transportadoras CASCADE;
DROP VIEW IF EXISTS vw_cotacoes_frete_resumo CASCADE;

DROP TABLE IF EXISTS cotacoes_frete_envios_fornecedores CASCADE;
DROP TABLE IF EXISTS cotacoes_frete_envios_itens CASCADE;
DROP TABLE IF EXISTS cotacoes_frete_envios CASCADE;
DROP TABLE IF EXISTS cotacoes_frete_timeline CASCADE;
DROP TABLE IF EXISTS cotacoes_frete_historicos CASCADE;
DROP TABLE IF EXISTS cotacoes_frete_tokens CASCADE;
DROP TABLE IF EXISTS cotacoes_frete_transportadoras CASCADE;
DROP TABLE IF EXISTS cotacoes_frete_itens CASCADE;
DROP TABLE IF EXISTS cotacoes_frete_notas_fiscais CASCADE;
DROP TABLE IF EXISTS cotacoes_frete_ctes CASCADE;
DROP TABLE IF EXISTS integracoes_erp CASCADE;
DROP TABLE IF EXISTS cotacoes_frete CASCADE;

CREATE TABLE cotacoes_frete (
  id BIGSERIAL NOT NULL,
  empresa_id BIGINT NOT NULL REFERENCES empresas(id),
  tipo_documento VARCHAR(30) NOT NULL,
  numero_documento VARCHAR(80) NOT NULL,
  codigo_chave VARCHAR(120) NOT NULL,
  etapa_kanban_id BIGINT REFERENCES etapas_kanban(id),
  numero_pedido VARCHAR(80),
  data_documento DATE,
  status VARCHAR(60) NOT NULL DEFAULT 'RECEBIDO',
  loja_origem VARCHAR(120),
  loja_destino VARCHAR(120),
  valor_mercadoria NUMERIC(15, 2) NOT NULL DEFAULT 0,
  peso_real NUMERIC(15, 4) NOT NULL DEFAULT 0,
  volumes_total NUMERIC(15, 4) NOT NULL DEFAULT 0,
  cubagem_total NUMERIC(15, 4) NOT NULL DEFAULT 0,
  percentual_sobre_nf NUMERIC(10, 4),
  valor_solicitado NUMERIC(15, 2),
  cep_destino VARCHAR(12),
  uf_destino CHAR(2),
  cidade_destino VARCHAR(120),
  endereco_destinatario TEXT,
  nome_destinatario VARCHAR(180),
  documento_destinatario VARCHAR(20),
  destino_zona_rural BOOLEAN NOT NULL DEFAULT FALSE,
  destinatario_pessoa_fisica BOOLEAN NOT NULL DEFAULT FALSE,
  bloqueado_para_alteracao BOOLEAN NOT NULL DEFAULT FALSE,
  transportadora_escolhida_id BIGINT REFERENCES transportadoras(id),
  escolhido_por_usuario_id BIGINT REFERENCES usuarios(id),
  escolhido_em TIMESTAMPTZ,
  origem_comercial VARCHAR(40) NOT NULL DEFAULT 'BANCO_BANCO',
  situacao_pedido VARCHAR(40) NOT NULL DEFAULT 'ATIVO',
  motivo_cancelamento_exclusao TEXT,
  cancelado_excluido_em TIMESTAMPTZ,
  cancelado_excluido_por_usuario_id BIGINT REFERENCES usuarios(id),
  transportadora_pedido_id BIGINT REFERENCES transportadoras(id),
  transportadora_pedido_codigo VARCHAR(80),
  transportadora_pedido_nome VARCHAR(180),
  valor_frete_pedido NUMERIC(15, 2),
  prazo_pedido_dias INTEGER,
  prazo_vendedor_dias INTEGER,
  prazo_informado_venda_dias INTEGER,
  prazo_final_dias INTEGER,
  transportadora_final_id BIGINT REFERENCES transportadoras(id),
  valor_frete_final NUMERIC(15, 2),
  prazo_final_origem VARCHAR(40),
  vendedor_codigo VARCHAR(80),
  vendedor_nome VARCHAR(180),
  retorno_banco_status VARCHAR(40) NOT NULL DEFAULT 'PENDENTE',
  retorno_banco_em TIMESTAMPTZ,
  idempotencia_origem VARCHAR(180),
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  criado_por_usuario_id BIGINT REFERENCES usuarios(id),
  alterado_em TIMESTAMPTZ,
  alterado_por_usuario_id BIGINT REFERENCES usuarios(id),
  excluido BOOLEAN NOT NULL DEFAULT FALSE,
  excluido_em TIMESTAMPTZ,
  excluido_por_usuario_id BIGINT REFERENCES usuarios(id),
  CONSTRAINT cotacoes_frete_pk PRIMARY KEY (
    empresa_id,
    tipo_documento,
    numero_documento,
    codigo_chave
  ),
  CONSTRAINT cotacoes_frete_id_uk UNIQUE (id),
  CONSTRAINT cotacoes_frete_idempotencia_uk UNIQUE (empresa_id, idempotencia_origem)
);

CREATE TABLE cotacoes_frete_itens (
  id BIGSERIAL PRIMARY KEY,
  cotacao_frete_id BIGINT REFERENCES cotacoes_frete(id) ON DELETE CASCADE,
  empresa_id BIGINT NOT NULL,
  tipo_documento VARCHAR(30) NOT NULL,
  numero_documento VARCHAR(80) NOT NULL,
  codigo_chave VARCHAR(120) NOT NULL,
  codigo_item VARCHAR(80),
  descricao_item VARCHAR(260) NOT NULL,
  quantidade NUMERIC(15, 4) NOT NULL DEFAULT 0,
  cubagem_item NUMERIC(15, 4) NOT NULL DEFAULT 0,
  largura NUMERIC(15, 4) NOT NULL DEFAULT 0,
  altura NUMERIC(15, 4) NOT NULL DEFAULT 0,
  comprimento NUMERIC(15, 4) NOT NULL DEFAULT 0,
  peso_item NUMERIC(15, 4) NOT NULL DEFAULT 0,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  alterado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT cotacoes_frete_itens_cotacao_fk FOREIGN KEY (
    empresa_id,
    tipo_documento,
    numero_documento,
    codigo_chave
  ) REFERENCES cotacoes_frete (
    empresa_id,
    tipo_documento,
    numero_documento,
    codigo_chave
  ) ON DELETE CASCADE
);

ALTER TABLE cotacoes_frete_itens
  ADD COLUMN IF NOT EXISTS alterado_em TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE TABLE cotacoes_frete_transportadoras (
  id BIGSERIAL PRIMARY KEY,
  cotacao_frete_id BIGINT REFERENCES cotacoes_frete(id) ON DELETE CASCADE,
  empresa_id BIGINT NOT NULL,
  tipo_documento VARCHAR(30) NOT NULL,
  numero_documento VARCHAR(80) NOT NULL,
  codigo_chave VARCHAR(120) NOT NULL,
  transportadora_id BIGINT NOT NULL REFERENCES transportadoras(id),
  codigo_transportadora VARCHAR(80),
  valor_frete NUMERIC(15, 2) NOT NULL DEFAULT 0,
  percentual_frete NUMERIC(10, 4),
  prazo_dias INTEGER,
  prazo_origem VARCHAR(40),
  ranking_frete INTEGER,
  origem_cotacao VARCHAR(40) NOT NULL DEFAULT 'BANCO_BANCO',
  origem_detalhada VARCHAR(80),
  observacao TEXT,
  validada BOOLEAN NOT NULL DEFAULT FALSE,
  selecionada BOOLEAN NOT NULL DEFAULT FALSE,
  status VARCHAR(60) NOT NULL DEFAULT 'RECEBIDA',
  cotada_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  validada_por_usuario_id BIGINT REFERENCES usuarios(id),
  validada_em TIMESTAMPTZ,
  criada_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  alterado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT cotacoes_frete_transportadoras_cotacao_fk FOREIGN KEY (
    empresa_id,
    tipo_documento,
    numero_documento,
    codigo_chave
  ) REFERENCES cotacoes_frete (
    empresa_id,
    tipo_documento,
    numero_documento,
    codigo_chave
  ) ON DELETE CASCADE,
  CONSTRAINT cotacoes_frete_transportadoras_unico UNIQUE (
    empresa_id,
    tipo_documento,
    numero_documento,
    codigo_chave,
    transportadora_id,
    origem_cotacao
  )
);

ALTER TABLE cotacoes_frete_transportadoras
  ADD COLUMN IF NOT EXISTS alterado_em TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE TABLE cotacoes_frete_tokens (
  id BIGSERIAL PRIMARY KEY,
  cotacao_frete_id BIGINT REFERENCES cotacoes_frete(id) ON DELETE CASCADE,
  empresa_id BIGINT NOT NULL,
  tipo_documento VARCHAR(30) NOT NULL,
  numero_documento VARCHAR(80) NOT NULL,
  codigo_chave VARCHAR(120) NOT NULL,
  transportadora_id BIGINT NOT NULL REFERENCES transportadoras(id),
  token_hash TEXT NOT NULL,
  status VARCHAR(40) NOT NULL DEFAULT 'ATIVO',
  utilizado BOOLEAN NOT NULL DEFAULT FALSE,
  gerado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expira_em TIMESTAMPTZ,
  utilizado_em TIMESTAMPTZ,
  ip_geracao INET,
  ip_utilizacao INET,
  agente_usuario_utilizacao TEXT,
  gerado_por_usuario_id BIGINT REFERENCES usuarios(id),
  url_publica TEXT,
  visualizado_em TIMESTAMPTZ,
  respondido_em TIMESTAMPTZ,
  CONSTRAINT cotacoes_frete_tokens_hash_unico UNIQUE (token_hash),
  CONSTRAINT cotacoes_frete_tokens_cotacao_fk FOREIGN KEY (
    empresa_id,
    tipo_documento,
    numero_documento,
    codigo_chave
  ) REFERENCES cotacoes_frete (
    empresa_id,
    tipo_documento,
    numero_documento,
    codigo_chave
  ) ON DELETE CASCADE
);

CREATE TABLE cotacoes_frete_historicos (
  id BIGSERIAL PRIMARY KEY,
  cotacao_frete_id BIGINT REFERENCES cotacoes_frete(id) ON DELETE CASCADE,
  empresa_id BIGINT NOT NULL,
  tipo_documento VARCHAR(30),
  numero_documento VARCHAR(80),
  codigo_chave VARCHAR(120),
  usuario_id BIGINT REFERENCES usuarios(id),
  envio_id BIGINT,
  tipo_evento VARCHAR(80) NOT NULL,
  descricao TEXT NOT NULL,
  etapa_origem_id BIGINT REFERENCES etapas_kanban(id),
  etapa_destino_id BIGINT REFERENCES etapas_kanban(id),
  dados_evento JSONB,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE cotacoes_frete_timeline (
  id BIGSERIAL PRIMARY KEY,
  cotacao_frete_id BIGINT REFERENCES cotacoes_frete(id) ON DELETE CASCADE,
  empresa_id BIGINT NOT NULL,
  tipo_documento VARCHAR(30),
  numero_documento VARCHAR(80),
  codigo_chave VARCHAR(120),
  transportadora_id BIGINT REFERENCES transportadoras(id),
  usuario_id BIGINT REFERENCES usuarios(id),
  tipo_evento VARCHAR(60) NOT NULL,
  titulo VARCHAR(180) NOT NULL,
  descricao TEXT,
  dados_evento JSONB,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE cotacoes_frete_notas_fiscais (
  empresa_id BIGINT NOT NULL REFERENCES empresas(id),
  tipo_documento VARCHAR(30) NOT NULL,
  numero_documento VARCHAR(80) NOT NULL,
  codigo_chave VARCHAR(120) NOT NULL,
  numero_nfe VARCHAR(80) NOT NULL,
  chave_nfe VARCHAR(80) NOT NULL DEFAULT '',
  data_nfe TIMESTAMPTZ,
  finalidade_nfe VARCHAR(40),
  valorfrete_nfe NUMERIC(15, 2),
  alterado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT cotacoes_frete_notas_fiscais_pk PRIMARY KEY (
    empresa_id,
    tipo_documento,
    numero_documento,
    codigo_chave,
    numero_nfe,
    chave_nfe
  ),
  CONSTRAINT cotacoes_frete_notas_fiscais_cotacao_fk FOREIGN KEY (
    empresa_id,
    tipo_documento,
    numero_documento,
    codigo_chave
  ) REFERENCES cotacoes_frete (
    empresa_id,
    tipo_documento,
    numero_documento,
    codigo_chave
  ) ON DELETE CASCADE
);

CREATE TABLE cotacoes_frete_ctes (
  empresa_id BIGINT NOT NULL REFERENCES empresas(id),
  tipo_documento VARCHAR(30) NOT NULL,
  numero_documento VARCHAR(80) NOT NULL,
  codigo_chave VARCHAR(120) NOT NULL,
  numero_cte VARCHAR(80) NOT NULL,
  chave_cte VARCHAR(80) NOT NULL DEFAULT '',
  data_cte TIMESTAMPTZ,
  finalidade_cte VARCHAR(40),
  valorfrete_cte NUMERIC(15, 2),
  alterado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT cotacoes_frete_ctes_pk PRIMARY KEY (
    empresa_id,
    tipo_documento,
    numero_documento,
    codigo_chave,
    numero_cte,
    chave_cte
  ),
  CONSTRAINT cotacoes_frete_ctes_cotacao_fk FOREIGN KEY (
    empresa_id,
    tipo_documento,
    numero_documento,
    codigo_chave
  ) REFERENCES cotacoes_frete (
    empresa_id,
    tipo_documento,
    numero_documento,
    codigo_chave
  ) ON DELETE CASCADE
);

CREATE TABLE cotacoes_frete_envios (
  id BIGSERIAL PRIMARY KEY,
  cotacao_frete_id BIGINT REFERENCES cotacoes_frete(id) ON DELETE CASCADE,
  empresa_id BIGINT NOT NULL,
  tipo_documento VARCHAR(30) NOT NULL,
  numero_documento VARCHAR(80) NOT NULL,
  codigo_chave VARCHAR(120) NOT NULL,
  parcial BOOLEAN NOT NULL DEFAULT FALSE,
  primeiro_envio BOOLEAN NOT NULL DEFAULT FALSE,
  status_envio VARCHAR(40) NOT NULL DEFAULT 'PENDENTE',
  enviado_em TIMESTAMPTZ,
  concluido_em TIMESTAMPTZ,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  criado_por_usuario_id BIGINT REFERENCES usuarios(id),
  CONSTRAINT cotacoes_frete_envios_cotacao_fk FOREIGN KEY (
    empresa_id,
    tipo_documento,
    numero_documento,
    codigo_chave
  ) REFERENCES cotacoes_frete (
    empresa_id,
    tipo_documento,
    numero_documento,
    codigo_chave
  ) ON DELETE CASCADE
);

CREATE TABLE cotacoes_frete_envios_itens (
  envio_id BIGINT NOT NULL REFERENCES cotacoes_frete_envios(id) ON DELETE CASCADE,
  cotacao_frete_item_id BIGINT NOT NULL REFERENCES cotacoes_frete_itens(id) ON DELETE CASCADE,
  empresa_id BIGINT NOT NULL,
  tipo_documento VARCHAR(30) NOT NULL,
  numero_documento VARCHAR(80) NOT NULL,
  codigo_chave VARCHAR(120) NOT NULL,
  quantidade_enviada NUMERIC(15, 4) NOT NULL DEFAULT 0,
  PRIMARY KEY (envio_id, cotacao_frete_item_id)
);

CREATE TABLE cotacoes_frete_envios_fornecedores (
  id BIGSERIAL PRIMARY KEY,
  envio_id BIGINT NOT NULL REFERENCES cotacoes_frete_envios(id) ON DELETE CASCADE,
  empresa_id BIGINT NOT NULL,
  tipo_documento VARCHAR(30) NOT NULL,
  numero_documento VARCHAR(80) NOT NULL,
  codigo_chave VARCHAR(120) NOT NULL,
  transportadora_id BIGINT NOT NULL REFERENCES transportadoras(id),
  status_envio VARCHAR(40) NOT NULL DEFAULT 'PENDENTE',
  email_destino VARCHAR(180),
  url_publica TEXT,
  token_hash TEXT,
  token_id BIGINT REFERENCES cotacoes_frete_tokens(id),
  sla_limite_em TIMESTAMPTZ,
  primeiro_envio BOOLEAN NOT NULL DEFAULT FALSE,
  reenvio BOOLEAN NOT NULL DEFAULT FALSE,
  tentativas INTEGER NOT NULL DEFAULT 0,
  enviado_em TIMESTAMPTZ,
  visualizado_em TIMESTAMPTZ,
  respondido_em TIMESTAMPTZ,
  erro_envio TEXT,
  CONSTRAINT cotacoes_frete_envios_fornecedores_unico UNIQUE (
    envio_id,
    transportadora_id
  )
);


DO $$
DECLARE
  v_sql TEXT;
BEGIN
  IF TO_REGCLASS('manutencao.backup_012_cotacoes_frete') IS NULL THEN
    CREATE TEMP TABLE tmp_backup_012_cotacoes_frete AS
    SELECT
      NULL::BIGINT AS id,
      NULL::BIGINT AS empresa_id,
      NULL::BIGINT AS etapa_kanban_id,
      'PEDIDO'::VARCHAR(30) AS tipo_documento,
      NULL::VARCHAR(80) AS numero_documento,
      NULL::VARCHAR(120) AS codigo_chave,
      NULL::VARCHAR(80) AS numero_pedido,
      NULL::DATE AS data_documento,
      NULL::VARCHAR(60) AS status,
      NULL::VARCHAR(120) AS loja_origem,
      NULL::VARCHAR(120) AS loja_destino,
      NULL::NUMERIC(15, 2) AS valor_mercadoria,
      NULL::NUMERIC(15, 4) AS peso_real,
      NULL::NUMERIC(15, 4) AS volumes_total,
      NULL::NUMERIC(15, 4) AS cubagem_total,
      NULL::NUMERIC(10, 4) AS percentual_sobre_nf,
      NULL::NUMERIC(15, 2) AS valor_solicitado,
      NULL::VARCHAR(12) AS cep_destino,
      NULL::CHAR(2) AS uf_destino,
      NULL::VARCHAR(120) AS cidade_destino,
      NULL::TEXT AS endereco_destinatario,
      NULL::VARCHAR(180) AS nome_destinatario,
      NULL::VARCHAR(20) AS documento_destinatario,
      NULL::BOOLEAN AS destino_zona_rural,
      NULL::BOOLEAN AS destinatario_pessoa_fisica,
      NULL::BOOLEAN AS bloqueado_para_alteracao,
      NULL::BIGINT AS transportadora_escolhida_id,
      NULL::BIGINT AS escolhido_por_usuario_id,
      NULL::TIMESTAMPTZ AS escolhido_em,
      'BANCO_BANCO'::VARCHAR(40) AS origem_comercial,
      'ATIVO'::VARCHAR(40) AS situacao_pedido,
      NULL::TEXT AS motivo_cancelamento_exclusao,
      NULL::TIMESTAMPTZ AS cancelado_excluido_em,
      NULL::BIGINT AS cancelado_excluido_por_usuario_id,
      NULL::BIGINT AS transportadora_pedido_id,
      NULL::VARCHAR(80) AS transportadora_pedido_codigo,
      NULL::VARCHAR(180) AS transportadora_pedido_nome,
      NULL::NUMERIC(15, 2) AS valor_frete_pedido,
      NULL::INTEGER AS prazo_pedido_dias,
      NULL::INTEGER AS prazo_vendedor_dias,
      NULL::INTEGER AS prazo_informado_venda_dias,
      NULL::INTEGER AS prazo_final_dias,
      NULL::BIGINT AS transportadora_final_id,
      NULL::NUMERIC(15, 2) AS valor_frete_final,
      NULL::VARCHAR(40) AS prazo_final_origem,
      NULL::VARCHAR(80) AS vendedor_codigo,
      NULL::VARCHAR(180) AS vendedor_nome,
      NULL::VARCHAR(40) AS retorno_erp_status,
      NULL::TIMESTAMPTZ AS retorno_erp_em,
      NULL::VARCHAR(180) AS idempotencia_origem,
      NULL::TIMESTAMPTZ AS criado_em,
      NULL::BIGINT AS criado_por_usuario_id,
      NULL::TIMESTAMPTZ AS alterado_em,
      NULL::BIGINT AS alterado_por_usuario_id,
      NULL::BOOLEAN AS excluido,
      NULL::TIMESTAMPTZ AS excluido_em,
      NULL::BIGINT AS excluido_por_usuario_id
    WHERE FALSE;
  ELSE
    SELECT
      'CREATE TEMP TABLE tmp_backup_012_cotacoes_frete AS SELECT ' ||
      STRING_AGG(
        CASE
          WHEN c.coluna = 'numero_documento'
           AND EXISTS (
             SELECT 1
             FROM information_schema.columns ic
             WHERE ic.table_schema = 'manutencao'
               AND ic.table_name = 'backup_012_cotacoes_frete'
               AND ic.column_name = 'numero_documento'
           ) THEN FORMAT('%I::%s AS %I', 'numero_documento', c.tipo, c.coluna)
          WHEN c.coluna = 'numero_documento'
           AND EXISTS (
             SELECT 1
             FROM information_schema.columns ic
             WHERE ic.table_schema = 'manutencao'
               AND ic.table_name = 'backup_012_cotacoes_frete'
               AND ic.column_name = 'numero_pedido'
           ) THEN FORMAT('%I::%s AS %I', 'numero_pedido', c.tipo, c.coluna)
          WHEN EXISTS (
             SELECT 1
             FROM information_schema.columns ic
             WHERE ic.table_schema = 'manutencao'
               AND ic.table_name = 'backup_012_cotacoes_frete'
               AND ic.column_name = c.coluna
          ) THEN FORMAT('%I::%s AS %I', c.coluna, c.tipo, c.coluna)
          ELSE FORMAT('%s AS %I', c.valor_padrao, c.coluna)
        END,
        ', '
        ORDER BY c.ordem
      ) ||
      ' FROM manutencao.backup_012_cotacoes_frete'
    INTO v_sql
    FROM (
      VALUES
      (1, 'id', 'BIGINT', 'NULL::BIGINT'),
      (2, 'empresa_id', 'BIGINT', 'NULL::BIGINT'),
      (3, 'etapa_kanban_id', 'BIGINT', 'NULL::BIGINT'),
      (4, 'tipo_documento', 'VARCHAR(30)', '''PEDIDO''::VARCHAR(30)'),
      (5, 'numero_documento', 'VARCHAR(80)', ''),
      (6, 'codigo_chave', 'VARCHAR(120)', 'NULL::VARCHAR(120)'),
      (7, 'numero_pedido', 'VARCHAR(80)', 'NULL::VARCHAR(80)'),
      (8, 'data_documento', 'DATE', 'NULL::DATE'),
      (9, 'status', 'VARCHAR(60)', 'NULL::VARCHAR(60)'),
      (10, 'loja_origem', 'VARCHAR(120)', 'NULL::VARCHAR(120)'),
      (11, 'loja_destino', 'VARCHAR(120)', 'NULL::VARCHAR(120)'),
      (12, 'valor_mercadoria', 'NUMERIC(15, 2)', 'NULL::NUMERIC(15, 2)'),
      (13, 'peso_real', 'NUMERIC(15, 4)', 'NULL::NUMERIC(15, 4)'),
      (14, 'volumes_total', 'NUMERIC(15, 4)', 'NULL::NUMERIC(15, 4)'),
      (15, 'cubagem_total', 'NUMERIC(15, 4)', 'NULL::NUMERIC(15, 4)'),
      (16, 'percentual_sobre_nf', 'NUMERIC(10, 4)', 'NULL::NUMERIC(10, 4)'),
      (17, 'valor_solicitado', 'NUMERIC(15, 2)', 'NULL::NUMERIC(15, 2)'),
      (18, 'cep_destino', 'VARCHAR(12)', 'NULL::VARCHAR(12)'),
      (19, 'uf_destino', 'CHAR(2)', 'NULL::CHAR(2)'),
      (20, 'cidade_destino', 'VARCHAR(120)', 'NULL::VARCHAR(120)'),
      (21, 'endereco_destinatario', 'TEXT', 'NULL::TEXT'),
      (22, 'nome_destinatario', 'VARCHAR(180)', 'NULL::VARCHAR(180)'),
      (23, 'documento_destinatario', 'VARCHAR(20)', 'NULL::VARCHAR(20)'),
      (24, 'destino_zona_rural', 'BOOLEAN', 'NULL::BOOLEAN'),
      (25, 'destinatario_pessoa_fisica', 'BOOLEAN', 'NULL::BOOLEAN'),
      (26, 'bloqueado_para_alteracao', 'BOOLEAN', 'NULL::BOOLEAN'),
      (27, 'transportadora_escolhida_id', 'BIGINT', 'NULL::BIGINT'),
      (28, 'escolhido_por_usuario_id', 'BIGINT', 'NULL::BIGINT'),
      (29, 'escolhido_em', 'TIMESTAMPTZ', 'NULL::TIMESTAMPTZ'),
      (30, 'origem_comercial', 'VARCHAR(40)', '''BANCO_BANCO''::VARCHAR(40)'),
      (31, 'situacao_pedido', 'VARCHAR(40)', '''ATIVO''::VARCHAR(40)'),
      (32, 'motivo_cancelamento_exclusao', 'TEXT', 'NULL::TEXT'),
      (33, 'cancelado_excluido_em', 'TIMESTAMPTZ', 'NULL::TIMESTAMPTZ'),
      (34, 'cancelado_excluido_por_usuario_id', 'BIGINT', 'NULL::BIGINT'),
      (35, 'transportadora_pedido_id', 'BIGINT', 'NULL::BIGINT'),
      (36, 'transportadora_pedido_codigo', 'VARCHAR(80)', 'NULL::VARCHAR(80)'),
      (37, 'transportadora_pedido_nome', 'VARCHAR(180)', 'NULL::VARCHAR(180)'),
      (38, 'valor_frete_pedido', 'NUMERIC(15, 2)', 'NULL::NUMERIC(15, 2)'),
      (39, 'prazo_pedido_dias', 'INTEGER', 'NULL::INTEGER'),
      (40, 'prazo_vendedor_dias', 'INTEGER', 'NULL::INTEGER'),
      (41, 'prazo_informado_venda_dias', 'INTEGER', 'NULL::INTEGER'),
      (42, 'prazo_final_dias', 'INTEGER', 'NULL::INTEGER'),
      (43, 'transportadora_final_id', 'BIGINT', 'NULL::BIGINT'),
      (44, 'valor_frete_final', 'NUMERIC(15, 2)', 'NULL::NUMERIC(15, 2)'),
      (45, 'prazo_final_origem', 'VARCHAR(40)', 'NULL::VARCHAR(40)'),
      (46, 'vendedor_codigo', 'VARCHAR(80)', 'NULL::VARCHAR(80)'),
      (47, 'vendedor_nome', 'VARCHAR(180)', 'NULL::VARCHAR(180)'),
      (48, 'retorno_erp_status', 'VARCHAR(40)', 'NULL::VARCHAR(40)'),
      (49, 'retorno_erp_em', 'TIMESTAMPTZ', 'NULL::TIMESTAMPTZ'),
      (50, 'idempotencia_origem', 'VARCHAR(180)', 'NULL::VARCHAR(180)'),
      (51, 'criado_em', 'TIMESTAMPTZ', 'NULL::TIMESTAMPTZ'),
      (52, 'criado_por_usuario_id', 'BIGINT', 'NULL::BIGINT'),
      (53, 'alterado_em', 'TIMESTAMPTZ', 'NULL::TIMESTAMPTZ'),
      (54, 'alterado_por_usuario_id', 'BIGINT', 'NULL::BIGINT'),
      (55, 'excluido', 'BOOLEAN', 'NULL::BOOLEAN'),
      (56, 'excluido_em', 'TIMESTAMPTZ', 'NULL::TIMESTAMPTZ'),
      (57, 'excluido_por_usuario_id', 'BIGINT', 'NULL::BIGINT')
    ) AS c(ordem, coluna, tipo, valor_padrao);

    EXECUTE v_sql;
  END IF;
END $$;

INSERT INTO cotacoes_frete (
  id,
  empresa_id,
  etapa_kanban_id,
  tipo_documento,
  numero_documento,
  codigo_chave,
  numero_pedido,
  data_documento,
  status,
  loja_origem,
  loja_destino,
  valor_mercadoria,
  peso_real,
  volumes_total,
  cubagem_total,
  percentual_sobre_nf,
  valor_solicitado,
  cep_destino,
  uf_destino,
  cidade_destino,
  endereco_destinatario,
  nome_destinatario,
  documento_destinatario,
  destino_zona_rural,
  destinatario_pessoa_fisica,
  bloqueado_para_alteracao,
  transportadora_escolhida_id,
  escolhido_por_usuario_id,
  escolhido_em,
  origem_comercial,
  situacao_pedido,
  motivo_cancelamento_exclusao,
  cancelado_excluido_em,
  cancelado_excluido_por_usuario_id,
  transportadora_pedido_id,
  transportadora_pedido_codigo,
  transportadora_pedido_nome,
  valor_frete_pedido,
  prazo_pedido_dias,
  prazo_vendedor_dias,
  prazo_informado_venda_dias,
  prazo_final_dias,
  transportadora_final_id,
  valor_frete_final,
  prazo_final_origem,
  vendedor_codigo,
  vendedor_nome,
  retorno_banco_status,
  retorno_banco_em,
  idempotencia_origem,
  criado_em,
  criado_por_usuario_id,
  alterado_em,
  alterado_por_usuario_id,
  excluido,
  excluido_em,
  excluido_por_usuario_id
)
SELECT DISTINCT ON (
  b.empresa_id,
  b.tipo_documento,
  b.numero_documento,
  COALESCE(NULLIF(b.codigo_chave, ''), CONCAT(b.numero_documento, '-P001'))
)
  b.id,
  b.empresa_id,
  b.etapa_kanban_id,
  b.tipo_documento,
  b.numero_documento,
  COALESCE(NULLIF(b.codigo_chave, ''), CONCAT(b.numero_documento, '-P001')),
  b.numero_pedido,
  b.data_documento,
  b.status,
  b.loja_origem,
  b.loja_destino,
  COALESCE(b.valor_mercadoria, 0),
  COALESCE(b.peso_real, 0),
  COALESCE(b.volumes_total, 0),
  COALESCE(b.cubagem_total, 0),
  b.percentual_sobre_nf,
  b.valor_solicitado,
  b.cep_destino,
  b.uf_destino,
  b.cidade_destino,
  b.endereco_destinatario,
  b.nome_destinatario,
  b.documento_destinatario,
  COALESCE(b.destino_zona_rural, FALSE),
  COALESCE(b.destinatario_pessoa_fisica, FALSE),
  COALESCE(b.bloqueado_para_alteracao, FALSE),
  b.transportadora_escolhida_id,
  b.escolhido_por_usuario_id,
  b.escolhido_em,
  COALESCE(b.origem_comercial, 'BANCO_BANCO'),
  COALESCE(b.situacao_pedido, 'ATIVO'),
  b.motivo_cancelamento_exclusao,
  b.cancelado_excluido_em,
  b.cancelado_excluido_por_usuario_id,
  b.transportadora_pedido_id,
  b.transportadora_pedido_codigo,
  b.transportadora_pedido_nome,
  b.valor_frete_pedido,
  b.prazo_pedido_dias,
  b.prazo_vendedor_dias,
  b.prazo_informado_venda_dias,
  b.prazo_final_dias,
  b.transportadora_final_id,
  b.valor_frete_final,
  b.prazo_final_origem,
  b.vendedor_codigo,
  b.vendedor_nome,
  COALESCE(b.retorno_erp_status, 'PENDENTE'),
  b.retorno_erp_em,
  b.idempotencia_origem,
  COALESCE(b.criado_em, NOW()),
  b.criado_por_usuario_id,
  b.alterado_em,
  b.alterado_por_usuario_id,
  COALESCE(b.excluido, FALSE),
  b.excluido_em,
  b.excluido_por_usuario_id
FROM tmp_backup_012_cotacoes_frete b
WHERE b.empresa_id IS NOT NULL
ON CONFLICT DO NOTHING;

SELECT SETVAL(
  PG_GET_SERIAL_SEQUENCE('cotacoes_frete', 'id'),
  GREATEST(COALESCE((SELECT MAX(id) FROM cotacoes_frete), 0), 1),
  TRUE
);

INSERT INTO cotacoes_frete_notas_fiscais (
  empresa_id,
  tipo_documento,
  numero_documento,
  codigo_chave,
  numero_nfe,
  chave_nfe,
  data_nfe,
  finalidade_nfe,
  valorfrete_nfe,
  alterado_em
)
SELECT
  c.empresa_id,
  c.tipo_documento,
  c.numero_documento,
  c.codigo_chave,
  nf.numero_nfe,
  COALESCE(nf.chave_nfe, ''),
  nf.data_nfe,
  nf.finalidade_nfe,
  nf.valorfrete_nfe,
  COALESCE(nf.alterado_em, NOW())
FROM manutencao.backup_012_cotacoes_frete_notas_fiscais nf
INNER JOIN cotacoes_frete c
  ON c.empresa_id = nf.empresa_id
 AND c.tipo_documento = nf.tipo_documento
 AND c.numero_documento = nf.numero_documento
 AND c.codigo_chave = nf.codigo_chave
WHERE TO_REGCLASS('manutencao.backup_012_cotacoes_frete_notas_fiscais') IS NOT NULL
ON CONFLICT DO NOTHING;

INSERT INTO cotacoes_frete_ctes (
  empresa_id,
  tipo_documento,
  numero_documento,
  codigo_chave,
  numero_cte,
  chave_cte,
  data_cte,
  finalidade_cte,
  valorfrete_cte,
  alterado_em
)
SELECT
  c.empresa_id,
  c.tipo_documento,
  c.numero_documento,
  c.codigo_chave,
  ct.numero_cte,
  COALESCE(ct.chave_cte, ''),
  ct.data_cte,
  ct.finalidade_cte,
  ct.valorfrete_cte,
  COALESCE(ct.alterado_em, NOW())
FROM manutencao.backup_012_cotacoes_frete_ctes ct
INNER JOIN cotacoes_frete c
  ON c.empresa_id = ct.empresa_id
 AND c.tipo_documento = ct.tipo_documento
 AND c.numero_documento = ct.numero_documento
 AND c.codigo_chave = ct.codigo_chave
WHERE TO_REGCLASS('manutencao.backup_012_cotacoes_frete_ctes') IS NOT NULL
ON CONFLICT DO NOTHING;


CREATE OR REPLACE FUNCTION fn_cotacoes_frete_preencher_chave_por_cotacao()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.cotacao_frete_id IS NOT NULL THEN
    SELECT
      c.empresa_id,
      c.tipo_documento,
      c.numero_documento,
      c.codigo_chave
    INTO
      NEW.empresa_id,
      NEW.tipo_documento,
      NEW.numero_documento,
      NEW.codigo_chave
    FROM cotacoes_frete c
    WHERE c.id = NEW.cotacao_frete_id;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION fn_cotacoes_frete_preencher_chave_por_envio()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.envio_id IS NOT NULL THEN
    SELECT
      env.empresa_id,
      env.tipo_documento,
      env.numero_documento,
      env.codigo_chave
    INTO
      NEW.empresa_id,
      NEW.tipo_documento,
      NEW.numero_documento,
      NEW.codigo_chave
    FROM cotacoes_frete_envios env
    WHERE env.id = NEW.envio_id;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION fn_cotacoes_frete_preencher_chave_por_item()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.cotacao_frete_item_id IS NOT NULL THEN
    SELECT
      i.empresa_id,
      i.tipo_documento,
      i.numero_documento,
      i.codigo_chave
    INTO
      NEW.empresa_id,
      NEW.tipo_documento,
      NEW.numero_documento,
      NEW.codigo_chave
    FROM cotacoes_frete_itens i
    WHERE i.id = NEW.cotacao_frete_item_id;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_cotacoes_frete_itens_chave
BEFORE INSERT OR UPDATE ON cotacoes_frete_itens
FOR EACH ROW
EXECUTE FUNCTION fn_cotacoes_frete_preencher_chave_por_cotacao();

CREATE TRIGGER trg_cotacoes_frete_transportadoras_chave
BEFORE INSERT OR UPDATE ON cotacoes_frete_transportadoras
FOR EACH ROW
EXECUTE FUNCTION fn_cotacoes_frete_preencher_chave_por_cotacao();

CREATE TRIGGER trg_cotacoes_frete_tokens_chave
BEFORE INSERT OR UPDATE ON cotacoes_frete_tokens
FOR EACH ROW
EXECUTE FUNCTION fn_cotacoes_frete_preencher_chave_por_cotacao();

CREATE TRIGGER trg_cotacoes_frete_historicos_chave
BEFORE INSERT OR UPDATE ON cotacoes_frete_historicos
FOR EACH ROW
EXECUTE FUNCTION fn_cotacoes_frete_preencher_chave_por_cotacao();

CREATE TRIGGER trg_cotacoes_frete_timeline_chave
BEFORE INSERT OR UPDATE ON cotacoes_frete_timeline
FOR EACH ROW
EXECUTE FUNCTION fn_cotacoes_frete_preencher_chave_por_cotacao();

CREATE TRIGGER trg_cotacoes_frete_envios_chave
BEFORE INSERT OR UPDATE ON cotacoes_frete_envios
FOR EACH ROW
EXECUTE FUNCTION fn_cotacoes_frete_preencher_chave_por_cotacao();

CREATE TRIGGER trg_cotacoes_frete_envios_fornecedores_chave
BEFORE INSERT OR UPDATE ON cotacoes_frete_envios_fornecedores
FOR EACH ROW
EXECUTE FUNCTION fn_cotacoes_frete_preencher_chave_por_envio();

CREATE TRIGGER trg_cotacoes_frete_envios_itens_chave
BEFORE INSERT OR UPDATE ON cotacoes_frete_envios_itens
FOR EACH ROW
EXECUTE FUNCTION fn_cotacoes_frete_preencher_chave_por_item();

CREATE INDEX idx_cotacoes_frete_id ON cotacoes_frete(id);
CREATE INDEX idx_cotacoes_frete_empresa_status ON cotacoes_frete(empresa_id, status);
CREATE INDEX idx_cotacoes_frete_chave ON cotacoes_frete(empresa_id, tipo_documento, numero_documento, codigo_chave);
CREATE INDEX idx_cotacoes_frete_etapa ON cotacoes_frete(etapa_kanban_id);
CREATE INDEX idx_cotacoes_frete_data ON cotacoes_frete(empresa_id, data_documento);
CREATE INDEX idx_cotacoes_frete_notas_alterado ON cotacoes_frete_notas_fiscais(alterado_em);
CREATE INDEX idx_cotacoes_frete_ctes_alterado ON cotacoes_frete_ctes(alterado_em);
CREATE INDEX idx_cotacoes_frete_transportadoras_chave ON cotacoes_frete_transportadoras(empresa_id, tipo_documento, numero_documento, codigo_chave);
CREATE INDEX idx_cotacoes_frete_envios_chave ON cotacoes_frete_envios(empresa_id, tipo_documento, numero_documento, codigo_chave);

CREATE OR REPLACE VIEW vw_cotacoes_frete_resumo AS
SELECT
  c.id AS cotacao_frete_id,
  c.empresa_id,
  e.codigo_empresa,
  e.nome_fantasia AS empresa_nome,
  c.tipo_documento,
  c.numero_documento,
  c.codigo_chave,
  c.numero_pedido,
  c.status,
  ek.codigo AS etapa_codigo,
  ek.nome AS etapa_nome,
  c.valor_mercadoria,
  c.peso_real,
  c.volumes_total,
  c.cubagem_total,
  c.cep_destino,
  c.uf_destino,
  c.cidade_destino,
  c.nome_destinatario,
  c.documento_destinatario,
  c.transportadora_escolhida_id,
  te.codigo_interno AS transportadora_escolhida_codigo,
  te.nome_fantasia AS transportadora_escolhida_nome,
  c.escolhido_em,
  c.retorno_banco_status,
  c.retorno_banco_em,
  c.bloqueado_para_alteracao,
  c.criado_em,
  c.alterado_em
FROM cotacoes_frete c
INNER JOIN empresas e
  ON e.id = c.empresa_id
LEFT JOIN etapas_kanban ek
  ON ek.id = c.etapa_kanban_id
LEFT JOIN transportadoras te
  ON te.id = c.transportadora_escolhida_id
WHERE c.excluido = FALSE;

CREATE OR REPLACE VIEW vw_cotacoes_frete_transportadoras AS
SELECT
  cft.id AS cotacao_transportadora_id,
  cft.cotacao_frete_id,
  cft.empresa_id,
  e.codigo_empresa,
  cft.tipo_documento,
  cft.numero_documento,
  cft.codigo_chave,
  t.codigo_interno AS transportadora_codigo,
  t.razao_social AS transportadora_razao_social,
  t.nome_fantasia AS transportadora_nome_fantasia,
  cft.valor_frete,
  cft.percentual_frete,
  cft.prazo_dias,
  cft.ranking_frete,
  cft.origem_cotacao,
  cft.observacao,
  cft.validada,
  cft.selecionada,
  cft.status,
  cft.cotada_em,
  cft.validada_em
FROM cotacoes_frete_transportadoras cft
INNER JOIN empresas e
  ON e.id = cft.empresa_id
INNER JOIN cotacoes_frete c
  ON c.empresa_id = cft.empresa_id
 AND c.tipo_documento = cft.tipo_documento
 AND c.numero_documento = cft.numero_documento
 AND c.codigo_chave = cft.codigo_chave
INNER JOIN transportadoras t
  ON t.id = cft.transportadora_id
WHERE c.excluido = FALSE;

CREATE OR REPLACE VIEW vw_cotacoes_frete_pendentes_banco AS
SELECT
  *
FROM vw_cotacoes_frete_resumo
WHERE transportadora_escolhida_id IS NOT NULL
  AND retorno_banco_status = 'PENDENTE'
  AND bloqueado_para_alteracao = FALSE;

COMMENT ON TABLE cotacoes_frete IS 'Tabela principal de cotacao de frete. Chave operacional: EMPRESA_ID, TIPO_DOCUMENTO, NUMERO_DOCUMENTO, CODIGO_CHAVE.';
COMMENT ON TABLE cotacoes_frete_notas_fiscais IS 'NF-e vinculadas por chave operacional da cotacao. Permite N notas por pedido/cotacao.';
COMMENT ON TABLE cotacoes_frete_ctes IS 'CT-e vinculados por chave operacional da cotacao. Permite N CT-es por pedido/cotacao.';
