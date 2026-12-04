-- CONTROL S HUB
-- BATCH 013 - REMOVER ID TECNICO DAS COTACOES DE FRETE E FILHAS
-- PADRAO DEFINITIVO: EMPRESA_ID, TIPO_DOCUMENTO, NUMERO_DOCUMENTO, CODIGO_CHAVE
-- Banco: PostgreSQL
-- Observacao: este batch deve rodar apos os batches 011 e 012.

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
    'cotacoes_frete'
  ]
  LOOP
    IF TO_REGCLASS('public.' || v_tabela) IS NOT NULL THEN
      EXECUTE FORMAT('DROP TABLE IF EXISTS manutencao.backup_013_%I', v_tabela);
      EXECUTE FORMAT('CREATE TABLE manutencao.backup_013_%I AS TABLE public.%I', v_tabela, v_tabela);
    END IF;
  END LOOP;
END $$;

DROP VIEW IF EXISTS vw_cotacoes_frete_pendentes_banco CASCADE;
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
DROP TABLE IF EXISTS cotacoes_frete CASCADE;

CREATE TABLE cotacoes_frete (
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
  CONSTRAINT cotacoes_frete_idempotencia_uk UNIQUE (empresa_id, idempotencia_origem)
);

CREATE TABLE cotacoes_frete_itens (
  empresa_id BIGINT NOT NULL,
  tipo_documento VARCHAR(30) NOT NULL,
  numero_documento VARCHAR(80) NOT NULL,
  codigo_chave VARCHAR(120) NOT NULL,
  item_sequencia INTEGER NOT NULL,
  codigo_item VARCHAR(80),
  descricao_item VARCHAR(260) NOT NULL,
  quantidade NUMERIC(15, 4) NOT NULL DEFAULT 0,
  cubagem_item NUMERIC(15, 4) NOT NULL DEFAULT 0,
  largura NUMERIC(15, 4) NOT NULL DEFAULT 0,
  altura NUMERIC(15, 4) NOT NULL DEFAULT 0,
  comprimento NUMERIC(15, 4) NOT NULL DEFAULT 0,
  peso_item NUMERIC(15, 4) NOT NULL DEFAULT 0,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT cotacoes_frete_itens_pk PRIMARY KEY (
    empresa_id,
    tipo_documento,
    numero_documento,
    codigo_chave,
    item_sequencia
  ),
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

CREATE TABLE cotacoes_frete_transportadoras (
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
  solicitada_por_link BOOLEAN NOT NULL DEFAULT FALSE,
  resposta_obrigatoria_prazo BOOLEAN NOT NULL DEFAULT FALSE,
  sla_limite_em TIMESTAMPTZ,
  respondida_em TIMESTAMPTZ,
  cotada_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  validada_por_usuario_id BIGINT REFERENCES usuarios(id),
  validada_em TIMESTAMPTZ,
  criada_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT cotacoes_frete_transportadoras_pk PRIMARY KEY (
    empresa_id,
    tipo_documento,
    numero_documento,
    codigo_chave,
    transportadora_id,
    origem_cotacao
  ),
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
  ) ON DELETE CASCADE
);

CREATE TABLE cotacoes_frete_tokens (
  token_hash TEXT NOT NULL,
  empresa_id BIGINT NOT NULL,
  tipo_documento VARCHAR(30) NOT NULL,
  numero_documento VARCHAR(80) NOT NULL,
  codigo_chave VARCHAR(120) NOT NULL,
  transportadora_id BIGINT NOT NULL REFERENCES transportadoras(id),
  numero_envio INTEGER,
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
  ambiente_link VARCHAR(40),
  visualizado_em TIMESTAMPTZ,
  respondido_em TIMESTAMPTZ,
  ultimo_acesso_em TIMESTAMPTZ,
  total_acessos INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT cotacoes_frete_tokens_pk PRIMARY KEY (token_hash),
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
  empresa_id BIGINT NOT NULL,
  tipo_documento VARCHAR(30) NOT NULL,
  numero_documento VARCHAR(80) NOT NULL,
  codigo_chave VARCHAR(120) NOT NULL,
  historico_sequencia BIGINT GENERATED BY DEFAULT AS IDENTITY,
  usuario_id BIGINT REFERENCES usuarios(id),
  numero_envio INTEGER,
  tipo_evento VARCHAR(80) NOT NULL,
  descricao TEXT NOT NULL,
  etapa_origem_id BIGINT REFERENCES etapas_kanban(id),
  etapa_destino_id BIGINT REFERENCES etapas_kanban(id),
  dados_evento JSONB,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT cotacoes_frete_historicos_pk PRIMARY KEY (
    empresa_id,
    tipo_documento,
    numero_documento,
    codigo_chave,
    historico_sequencia
  ),
  CONSTRAINT cotacoes_frete_historicos_cotacao_fk FOREIGN KEY (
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

CREATE TABLE cotacoes_frete_timeline (
  empresa_id BIGINT NOT NULL,
  tipo_documento VARCHAR(30) NOT NULL,
  numero_documento VARCHAR(80) NOT NULL,
  codigo_chave VARCHAR(120) NOT NULL,
  timeline_sequencia BIGINT GENERATED BY DEFAULT AS IDENTITY,
  transportadora_id BIGINT REFERENCES transportadoras(id),
  usuario_id BIGINT REFERENCES usuarios(id),
  tipo_evento VARCHAR(60) NOT NULL,
  titulo VARCHAR(180) NOT NULL,
  descricao TEXT,
  tipo_midia VARCHAR(40),
  midia_base64 TEXT,
  transcricao_audio TEXT,
  dados_evento JSONB,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT cotacoes_frete_timeline_pk PRIMARY KEY (
    empresa_id,
    tipo_documento,
    numero_documento,
    codigo_chave,
    timeline_sequencia
  ),
  CONSTRAINT cotacoes_frete_timeline_cotacao_fk FOREIGN KEY (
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
  empresa_id BIGINT NOT NULL,
  tipo_documento VARCHAR(30) NOT NULL,
  numero_documento VARCHAR(80) NOT NULL,
  codigo_chave VARCHAR(120) NOT NULL,
  numero_envio INTEGER NOT NULL,
  parcial BOOLEAN NOT NULL DEFAULT FALSE,
  primeiro_envio BOOLEAN NOT NULL DEFAULT FALSE,
  status_envio VARCHAR(40) NOT NULL DEFAULT 'PENDENTE',
  enviado_em TIMESTAMPTZ,
  concluido_em TIMESTAMPTZ,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  criado_por_usuario_id BIGINT REFERENCES usuarios(id),
  CONSTRAINT cotacoes_frete_envios_pk PRIMARY KEY (
    empresa_id,
    tipo_documento,
    numero_documento,
    codigo_chave,
    numero_envio
  ),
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
  empresa_id BIGINT NOT NULL,
  tipo_documento VARCHAR(30) NOT NULL,
  numero_documento VARCHAR(80) NOT NULL,
  codigo_chave VARCHAR(120) NOT NULL,
  numero_envio INTEGER NOT NULL,
  item_sequencia INTEGER NOT NULL,
  quantidade_enviada NUMERIC(15, 4) NOT NULL DEFAULT 0,
  CONSTRAINT cotacoes_frete_envios_itens_pk PRIMARY KEY (
    empresa_id,
    tipo_documento,
    numero_documento,
    codigo_chave,
    numero_envio,
    item_sequencia
  ),
  CONSTRAINT cotacoes_frete_envios_itens_envio_fk FOREIGN KEY (
    empresa_id,
    tipo_documento,
    numero_documento,
    codigo_chave,
    numero_envio
  ) REFERENCES cotacoes_frete_envios (
    empresa_id,
    tipo_documento,
    numero_documento,
    codigo_chave,
    numero_envio
  ) ON DELETE CASCADE,
  CONSTRAINT cotacoes_frete_envios_itens_item_fk FOREIGN KEY (
    empresa_id,
    tipo_documento,
    numero_documento,
    codigo_chave,
    item_sequencia
  ) REFERENCES cotacoes_frete_itens (
    empresa_id,
    tipo_documento,
    numero_documento,
    codigo_chave,
    item_sequencia
  ) ON DELETE CASCADE
);

CREATE TABLE cotacoes_frete_envios_fornecedores (
  empresa_id BIGINT NOT NULL,
  tipo_documento VARCHAR(30) NOT NULL,
  numero_documento VARCHAR(80) NOT NULL,
  codigo_chave VARCHAR(120) NOT NULL,
  numero_envio INTEGER NOT NULL,
  transportadora_id BIGINT NOT NULL REFERENCES transportadoras(id),
  status_envio VARCHAR(40) NOT NULL DEFAULT 'PENDENTE',
  email_destino VARCHAR(180),
  url_publica TEXT,
  token_hash TEXT REFERENCES cotacoes_frete_tokens(token_hash),
  sla_limite_em TIMESTAMPTZ,
  primeiro_envio BOOLEAN NOT NULL DEFAULT FALSE,
  reenvio BOOLEAN NOT NULL DEFAULT FALSE,
  tentativas INTEGER NOT NULL DEFAULT 0,
  enviado_em TIMESTAMPTZ,
  visualizado_em TIMESTAMPTZ,
  respondido_em TIMESTAMPTZ,
  erro_envio TEXT,
  CONSTRAINT cotacoes_frete_envios_fornecedores_pk PRIMARY KEY (
    empresa_id,
    tipo_documento,
    numero_documento,
    codigo_chave,
    numero_envio,
    transportadora_id
  ),
  CONSTRAINT cotacoes_frete_envios_fornecedores_envio_fk FOREIGN KEY (
    empresa_id,
    tipo_documento,
    numero_documento,
    codigo_chave,
    numero_envio
  ) REFERENCES cotacoes_frete_envios (
    empresa_id,
    tipo_documento,
    numero_documento,
    codigo_chave,
    numero_envio
  ) ON DELETE CASCADE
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

CREATE TEMP TABLE tmp_013_cotacoes_map AS
SELECT
  b.id AS antigo_id,
  b.empresa_id,
  b.tipo_documento,
  b.numero_documento,
  b.codigo_chave
FROM manutencao.backup_013_cotacoes_frete b
WHERE TO_REGCLASS('manutencao.backup_013_cotacoes_frete') IS NOT NULL;

INSERT INTO cotacoes_frete (
  empresa_id, tipo_documento, numero_documento, codigo_chave, etapa_kanban_id,
  numero_pedido, data_documento, status, loja_origem, loja_destino, valor_mercadoria,
  peso_real, volumes_total, cubagem_total, percentual_sobre_nf, valor_solicitado,
  cep_destino, uf_destino, cidade_destino, endereco_destinatario, nome_destinatario,
  documento_destinatario, destino_zona_rural, destinatario_pessoa_fisica,
  bloqueado_para_alteracao, transportadora_escolhida_id, escolhido_por_usuario_id,
  escolhido_em, origem_comercial, situacao_pedido, motivo_cancelamento_exclusao,
  cancelado_excluido_em, cancelado_excluido_por_usuario_id, transportadora_pedido_id,
  transportadora_pedido_codigo, transportadora_pedido_nome, valor_frete_pedido,
  prazo_pedido_dias, prazo_vendedor_dias, prazo_informado_venda_dias, prazo_final_dias,
  transportadora_final_id, valor_frete_final, prazo_final_origem, vendedor_codigo,
  vendedor_nome, retorno_banco_status, retorno_banco_em, idempotencia_origem,
  criado_em, criado_por_usuario_id, alterado_em, alterado_por_usuario_id,
  excluido, excluido_em, excluido_por_usuario_id
)
SELECT
  empresa_id, tipo_documento, numero_documento, codigo_chave, etapa_kanban_id,
  numero_pedido, data_documento, COALESCE(status, 'RECEBIDO'), loja_origem, loja_destino, COALESCE(valor_mercadoria, 0),
  COALESCE(peso_real, 0), COALESCE(volumes_total, 0), COALESCE(cubagem_total, 0), percentual_sobre_nf, valor_solicitado,
  cep_destino, uf_destino, cidade_destino, endereco_destinatario, nome_destinatario,
  documento_destinatario, COALESCE(destino_zona_rural, FALSE), COALESCE(destinatario_pessoa_fisica, FALSE),
  COALESCE(bloqueado_para_alteracao, FALSE), transportadora_escolhida_id, escolhido_por_usuario_id,
  escolhido_em, COALESCE(origem_comercial, 'BANCO_BANCO'), COALESCE(situacao_pedido, 'ATIVO'), motivo_cancelamento_exclusao,
  cancelado_excluido_em, cancelado_excluido_por_usuario_id, transportadora_pedido_id,
  transportadora_pedido_codigo, transportadora_pedido_nome, valor_frete_pedido,
  prazo_pedido_dias, prazo_vendedor_dias, prazo_informado_venda_dias, prazo_final_dias,
  transportadora_final_id, valor_frete_final, prazo_final_origem, vendedor_codigo,
  vendedor_nome, COALESCE(retorno_banco_status, 'PENDENTE'), retorno_banco_em, idempotencia_origem,
  COALESCE(criado_em, NOW()), criado_por_usuario_id, alterado_em, alterado_por_usuario_id,
  COALESCE(excluido, FALSE), excluido_em, excluido_por_usuario_id
FROM manutencao.backup_013_cotacoes_frete
WHERE TO_REGCLASS('manutencao.backup_013_cotacoes_frete') IS NOT NULL
ON CONFLICT DO NOTHING;

CREATE TEMP TABLE tmp_013_itens_map AS
SELECT
  i.id AS antigo_item_id,
  i.empresa_id,
  i.tipo_documento,
  i.numero_documento,
  i.codigo_chave,
  ROW_NUMBER() OVER (
    PARTITION BY i.empresa_id, i.tipo_documento, i.numero_documento, i.codigo_chave
    ORDER BY i.id
  )::INTEGER AS item_sequencia
FROM manutencao.backup_013_cotacoes_frete_itens i
WHERE TO_REGCLASS('manutencao.backup_013_cotacoes_frete_itens') IS NOT NULL;

INSERT INTO cotacoes_frete_itens (
  empresa_id, tipo_documento, numero_documento, codigo_chave, item_sequencia,
  codigo_item, descricao_item, quantidade, cubagem_item, largura, altura,
  comprimento, peso_item, criado_em
)
SELECT
  i.empresa_id, i.tipo_documento, i.numero_documento, i.codigo_chave, m.item_sequencia,
  i.codigo_item, COALESCE(i.descricao_item, 'ITEM'), COALESCE(i.quantidade, 0),
  COALESCE(i.cubagem_item, 0), COALESCE(i.largura, 0), COALESCE(i.altura, 0),
  COALESCE(i.comprimento, 0), COALESCE(i.peso_item, 0), COALESCE(i.criado_em, NOW())
FROM manutencao.backup_013_cotacoes_frete_itens i
INNER JOIN tmp_013_itens_map m ON m.antigo_item_id = i.id
ON CONFLICT DO NOTHING;

INSERT INTO cotacoes_frete_transportadoras (
  empresa_id, tipo_documento, numero_documento, codigo_chave, transportadora_id,
  codigo_transportadora, valor_frete, percentual_frete, prazo_dias, prazo_origem,
  ranking_frete, origem_cotacao, origem_detalhada, observacao, validada, selecionada,
  status, solicitada_por_link, resposta_obrigatoria_prazo, sla_limite_em,
  respondida_em, cotada_em, validada_por_usuario_id, validada_em, criada_em
)
SELECT
  cft.empresa_id, cft.tipo_documento, cft.numero_documento, cft.codigo_chave, cft.transportadora_id,
  cft.codigo_transportadora, COALESCE(cft.valor_frete, 0), cft.percentual_frete, cft.prazo_dias, cft.prazo_origem,
  cft.ranking_frete, COALESCE(cft.origem_cotacao, 'BANCO_BANCO'), cft.origem_detalhada, cft.observacao, COALESCE(cft.validada, FALSE), COALESCE(cft.selecionada, FALSE),
  COALESCE(cft.status, 'RECEBIDA'), FALSE, FALSE, NULL,
  NULL, COALESCE(cft.cotada_em, NOW()), cft.validada_por_usuario_id, cft.validada_em, COALESCE(cft.criada_em, NOW())
FROM manutencao.backup_013_cotacoes_frete_transportadoras cft
WHERE TO_REGCLASS('manutencao.backup_013_cotacoes_frete_transportadoras') IS NOT NULL
ON CONFLICT DO NOTHING;

CREATE TEMP TABLE tmp_013_envios_map AS
SELECT
  e.id AS antigo_envio_id,
  e.empresa_id,
  e.tipo_documento,
  e.numero_documento,
  e.codigo_chave,
  ROW_NUMBER() OVER (
    PARTITION BY e.empresa_id, e.tipo_documento, e.numero_documento, e.codigo_chave
    ORDER BY e.id
  )::INTEGER AS numero_envio
FROM manutencao.backup_013_cotacoes_frete_envios e
WHERE TO_REGCLASS('manutencao.backup_013_cotacoes_frete_envios') IS NOT NULL;

INSERT INTO cotacoes_frete_envios (
  empresa_id, tipo_documento, numero_documento, codigo_chave, numero_envio,
  parcial, primeiro_envio, status_envio, enviado_em, concluido_em, criado_em,
  criado_por_usuario_id
)
SELECT
  e.empresa_id, e.tipo_documento, e.numero_documento, e.codigo_chave, m.numero_envio,
  COALESCE(e.parcial, FALSE), COALESCE(e.primeiro_envio, FALSE), COALESCE(e.status_envio, 'PENDENTE'),
  e.enviado_em, e.concluido_em, COALESCE(e.criado_em, NOW()), e.criado_por_usuario_id
FROM manutencao.backup_013_cotacoes_frete_envios e
INNER JOIN tmp_013_envios_map m ON m.antigo_envio_id = e.id
ON CONFLICT DO NOTHING;

ALTER TABLE manutencao.backup_013_cotacoes_frete_tokens
  ADD COLUMN IF NOT EXISTS id BIGINT;

ALTER TABLE manutencao.backup_013_cotacoes_frete_tokens
  ADD COLUMN IF NOT EXISTS envio_id BIGINT;

ALTER TABLE manutencao.backup_013_cotacoes_frete_envios_fornecedores
  ADD COLUMN IF NOT EXISTS envio_id BIGINT;

ALTER TABLE manutencao.backup_013_cotacoes_frete_envios_fornecedores
  ADD COLUMN IF NOT EXISTS token_id BIGINT;
  
INSERT INTO cotacoes_frete_tokens (
  token_hash, empresa_id, tipo_documento, numero_documento, codigo_chave,
  transportadora_id, numero_envio, status, utilizado, gerado_em, expira_em,
  utilizado_em, ip_geracao, ip_utilizacao, agente_usuario_utilizacao,
  gerado_por_usuario_id, url_publica, ambiente_link, visualizado_em,
  respondido_em, ultimo_acesso_em, total_acessos
)
SELECT
  tok.token_hash, tok.empresa_id, tok.tipo_documento, tok.numero_documento, tok.codigo_chave,
  tok.transportadora_id, em.numero_envio, COALESCE(tok.status, 'ATIVO'), COALESCE(tok.utilizado, FALSE),
  COALESCE(tok.gerado_em, NOW()), tok.expira_em, tok.utilizado_em, tok.ip_geracao,
  tok.ip_utilizacao, tok.agente_usuario_utilizacao, tok.gerado_por_usuario_id,
  tok.url_publica, NULL, tok.visualizado_em, tok.respondido_em,
  NULL, 0
FROM manutencao.backup_013_cotacoes_frete_tokens tok
LEFT JOIN tmp_013_envios_map em ON em.antigo_envio_id = tok.envio_id
WHERE TO_REGCLASS('manutencao.backup_013_cotacoes_frete_tokens') IS NOT NULL
  AND tok.token_hash IS NOT NULL
ON CONFLICT DO NOTHING;

INSERT INTO cotacoes_frete_envios_itens (
  empresa_id, tipo_documento, numero_documento, codigo_chave, numero_envio,
  item_sequencia, quantidade_enviada
)
SELECT
  ei.empresa_id, ei.tipo_documento, ei.numero_documento, ei.codigo_chave,
  em.numero_envio, im.item_sequencia, COALESCE(ei.quantidade_enviada, 0)
FROM manutencao.backup_013_cotacoes_frete_envios_itens ei
INNER JOIN tmp_013_envios_map em ON em.antigo_envio_id = ei.envio_id
INNER JOIN tmp_013_itens_map im ON im.antigo_item_id = ei.cotacao_frete_item_id
WHERE TO_REGCLASS('manutencao.backup_013_cotacoes_frete_envios_itens') IS NOT NULL
ON CONFLICT DO NOTHING;

INSERT INTO cotacoes_frete_envios_fornecedores (
  empresa_id, tipo_documento, numero_documento, codigo_chave, numero_envio,
  transportadora_id, status_envio, email_destino, url_publica, token_hash,
  sla_limite_em, primeiro_envio, reenvio, tentativas, enviado_em,
  visualizado_em, respondido_em, erro_envio
)
SELECT
  ef.empresa_id, ef.tipo_documento, ef.numero_documento, ef.codigo_chave, em.numero_envio,
  ef.transportadora_id, COALESCE(ef.status_envio, 'PENDENTE'), ef.email_destino, ef.url_publica,
  COALESCE(ef.token_hash, tok.token_hash), ef.sla_limite_em, COALESCE(ef.primeiro_envio, FALSE),
  COALESCE(ef.reenvio, FALSE), COALESCE(ef.tentativas, 0), ef.enviado_em,
  ef.visualizado_em, ef.respondido_em, ef.erro_envio
FROM manutencao.backup_013_cotacoes_frete_envios_fornecedores ef
INNER JOIN tmp_013_envios_map em ON em.antigo_envio_id = ef.envio_id
LEFT JOIN manutencao.backup_013_cotacoes_frete_tokens tok ON tok.id = ef.token_id
WHERE TO_REGCLASS('manutencao.backup_013_cotacoes_frete_envios_fornecedores') IS NOT NULL
ON CONFLICT DO NOTHING;

INSERT INTO cotacoes_frete_historicos (
  empresa_id, tipo_documento, numero_documento, codigo_chave, usuario_id,
  numero_envio, tipo_evento, descricao, etapa_origem_id, etapa_destino_id,
  dados_evento, criado_em
)
SELECT
  h.empresa_id, COALESCE(h.tipo_documento, m.tipo_documento), COALESCE(h.numero_documento, m.numero_documento),
  COALESCE(h.codigo_chave, m.codigo_chave), h.usuario_id, em.numero_envio,
  h.tipo_evento, h.descricao, h.etapa_origem_id, h.etapa_destino_id,
  h.dados_evento, COALESCE(h.criado_em, NOW())
FROM manutencao.backup_013_cotacoes_frete_historicos h
LEFT JOIN tmp_013_cotacoes_map m ON m.antigo_id = h.cotacao_frete_id
LEFT JOIN tmp_013_envios_map em ON em.antigo_envio_id = h.envio_id
WHERE TO_REGCLASS('manutencao.backup_013_cotacoes_frete_historicos') IS NOT NULL
  AND COALESCE(h.tipo_documento, m.tipo_documento) IS NOT NULL
ON CONFLICT DO NOTHING;

INSERT INTO cotacoes_frete_timeline (
  empresa_id, tipo_documento, numero_documento, codigo_chave, transportadora_id,
  usuario_id, tipo_evento, titulo, descricao, tipo_midia, midia_base64,
  transcricao_audio, dados_evento, criado_em
)
SELECT
  tl.empresa_id, COALESCE(tl.tipo_documento, m.tipo_documento), COALESCE(tl.numero_documento, m.numero_documento),
  COALESCE(tl.codigo_chave, m.codigo_chave), tl.transportadora_id,
  tl.usuario_id, tl.tipo_evento, tl.titulo, tl.descricao, NULL, NULL,
  NULL, tl.dados_evento, COALESCE(tl.criado_em, NOW())
FROM manutencao.backup_013_cotacoes_frete_timeline tl
LEFT JOIN tmp_013_cotacoes_map m ON m.antigo_id = tl.cotacao_frete_id
WHERE TO_REGCLASS('manutencao.backup_013_cotacoes_frete_timeline') IS NOT NULL
  AND COALESCE(tl.tipo_documento, m.tipo_documento) IS NOT NULL
ON CONFLICT DO NOTHING;

INSERT INTO cotacoes_frete_notas_fiscais (
  empresa_id, tipo_documento, numero_documento, codigo_chave,
  numero_nfe, chave_nfe, data_nfe, finalidade_nfe, valorfrete_nfe, alterado_em
)
SELECT
  empresa_id, tipo_documento, numero_documento, codigo_chave,
  numero_nfe, COALESCE(chave_nfe, ''), data_nfe, finalidade_nfe, valorfrete_nfe,
  COALESCE(alterado_em, NOW())
FROM manutencao.backup_013_cotacoes_frete_notas_fiscais
WHERE TO_REGCLASS('manutencao.backup_013_cotacoes_frete_notas_fiscais') IS NOT NULL
ON CONFLICT DO NOTHING;

INSERT INTO cotacoes_frete_ctes (
  empresa_id, tipo_documento, numero_documento, codigo_chave,
  numero_cte, chave_cte, data_cte, finalidade_cte, valorfrete_cte, alterado_em
)
SELECT
  empresa_id, tipo_documento, numero_documento, codigo_chave,
  numero_cte, COALESCE(chave_cte, ''), data_cte, finalidade_cte, valorfrete_cte,
  COALESCE(alterado_em, NOW())
FROM manutencao.backup_013_cotacoes_frete_ctes
WHERE TO_REGCLASS('manutencao.backup_013_cotacoes_frete_ctes') IS NOT NULL
ON CONFLICT DO NOTHING;

CREATE INDEX IF NOT EXISTS ix_cotacoes_frete_alterado_em
  ON cotacoes_frete (alterado_em);

CREATE INDEX IF NOT EXISTS ix_cotacoes_frete_status
  ON cotacoes_frete (empresa_id, status, excluido);

CREATE INDEX IF NOT EXISTS ix_cotacoes_frete_data_documento
  ON cotacoes_frete (empresa_id, data_documento);

CREATE INDEX IF NOT EXISTS ix_cotacoes_frete_notas_alterado_em
  ON cotacoes_frete_notas_fiscais (alterado_em);

CREATE INDEX IF NOT EXISTS ix_cotacoes_frete_ctes_alterado_em
  ON cotacoes_frete_ctes (alterado_em);

CREATE INDEX IF NOT EXISTS ix_cotacoes_frete_transportadoras_frete
  ON cotacoes_frete_transportadoras (
    empresa_id,
    tipo_documento,
    numero_documento,
    codigo_chave,
    valor_frete
  );

CREATE OR REPLACE VIEW vw_cotacoes_frete_resumo AS
SELECT
  c.empresa_id,
  c.tipo_documento,
  c.numero_documento,
  c.codigo_chave,
  CONCAT_WS('|', c.empresa_id::TEXT, c.tipo_documento, c.numero_documento, c.codigo_chave) AS chave_cotacao,
  c.numero_pedido,
  c.data_documento,
  c.status,
  c.situacao_pedido,
  c.nome_destinatario,
  c.cidade_destino,
  c.uf_destino,
  c.valor_mercadoria,
  c.valor_frete_final,
  c.prazo_final_dias,
  nfes.numeros_nfe,
  nfes.total_nfes,
  ctes.numeros_cte,
  ctes.total_ctes,
  c.alterado_em
FROM cotacoes_frete c
LEFT JOIN LATERAL (
  SELECT
    STRING_AGG(nf.numero_nfe, ', ' ORDER BY nf.data_nfe DESC NULLS LAST, nf.numero_nfe) AS numeros_nfe,
    COUNT(*) AS total_nfes
  FROM cotacoes_frete_notas_fiscais nf
  WHERE nf.empresa_id = c.empresa_id
    AND nf.tipo_documento = c.tipo_documento
    AND nf.numero_documento = c.numero_documento
    AND nf.codigo_chave = c.codigo_chave
) nfes ON TRUE
LEFT JOIN LATERAL (
  SELECT
    STRING_AGG(cte.numero_cte, ', ' ORDER BY cte.data_cte DESC NULLS LAST, cte.numero_cte) AS numeros_cte,
    COUNT(*) AS total_ctes
  FROM cotacoes_frete_ctes cte
  WHERE cte.empresa_id = c.empresa_id
    AND cte.tipo_documento = c.tipo_documento
    AND cte.numero_documento = c.numero_documento
    AND cte.codigo_chave = c.codigo_chave
) ctes ON TRUE;
