-- CONTROL S HUB
-- Modulo Logistica - integracao banco a banco.

BEGIN;

INSERT INTO modulos (codigo, nome, descricao, icone, ordem, ativo)
VALUES ('LOGISTICA', 'Logistica', 'Montagem de cargas, notas fiscais, MDF-es, percursos e romaneio.', 'Truck', 45, TRUE)
ON CONFLICT (codigo) DO UPDATE SET
  nome = EXCLUDED.nome,
  descricao = EXCLUDED.descricao,
  icone = EXCLUDED.icone,
  ordem = EXCLUDED.ordem,
  ativo = TRUE;

INSERT INTO menus (modulo_id, codigo, nome, rota, icone, ordem, ativo)
SELECT m.id, item.codigo, item.nome, item.rota, item.icone, item.ordem, TRUE
FROM modulos m
CROSS JOIN (
  VALUES
    ('LOGISTICA_CARGAS', 'Cargas', '/Logistica/Cargas', 'Truck', 10),
    ('LOGISTICA_NOTAS', 'Notas Fiscais', '/Logistica/Notas', 'FileCode2', 20),
    ('LOGISTICA_MDFES', 'MDF-es', '/Logistica/MDFes', 'FileCode2', 30),
    ('LOGISTICA_PERCURSOS', 'Percursos por UF', '/Logistica/Percursos', 'Map', 40),
    ('LOGISTICA_VEICULOS', 'Veiculos', '/Logistica/Veiculos', 'Car', 50),
    ('LOGISTICA_MOTORISTAS', 'Motoristas', '/Logistica/Motoristas', 'Users', 60),
    ('LOGISTICA_TRANSPORTADORAS', 'Transportadoras', '/Logistica/Transportadoras', 'Building2', 70)
) AS item(codigo, nome, rota, icone, ordem)
WHERE m.codigo = 'LOGISTICA'
ON CONFLICT (codigo) DO UPDATE SET
  nome = EXCLUDED.nome,
  rota = EXCLUDED.rota,
  icone = EXCLUDED.icone,
  ordem = EXCLUDED.ordem,
  ativo = TRUE;

CREATE TABLE IF NOT EXISTS logistica_notas_fiscais (
  id BIGSERIAL PRIMARY KEY,
  empresa_id BIGINT NOT NULL REFERENCES empresas(id),
  loja_emitente VARCHAR(60) NOT NULL,
  serie VARCHAR(20) NOT NULL,
  numero VARCHAR(30) NOT NULL,
  chave_acesso VARCHAR(80),
  nome_loja_emitente VARCHAR(180),
  numero_pedido VARCHAR(80),
  data_emissao TIMESTAMPTZ,
  data_hora_autorizacao TIMESTAMPTZ,
  situacao_documento VARCHAR(80),
  cnpj_loja_emitente VARCHAR(20),
  nome_cliente VARCHAR(180),
  documento_cliente VARCHAR(30),
  cep_cliente VARCHAR(20),
  municipio_cliente VARCHAR(120),
  bairro_cliente VARCHAR(120),
  uf_cliente VARCHAR(2),
  cep_local_entrega VARCHAR(20),
  bairro_local_entrega VARCHAR(120),
  uf_local_entrega VARCHAR(2),
  cidade_local_entrega VARCHAR(120),
  tipo_entrega VARCHAR(80),
  nome_vendedor VARCHAR(180),
  valor_total NUMERIC(15, 2) NOT NULL DEFAULT 0,
  peso_total NUMERIC(15, 4) NOT NULL DEFAULT 0,
  cubagem_total NUMERIC(15, 6) NOT NULL DEFAULT 0,
  quantidade_volumes NUMERIC(15, 4) NOT NULL DEFAULT 0,
  origem_integracao VARCHAR(80),
  payload_integracao JSONB,
  conteudo_xml TEXT,
  data_integracao_xml TIMESTAMPTZ,
  observacoes TEXT,
  status_logistico VARCHAR(80),
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  criado_por_usuario_id BIGINT REFERENCES usuarios(id),
  alterado_em TIMESTAMPTZ,
  alterado_por_usuario_id BIGINT REFERENCES usuarios(id),
  excluido BOOLEAN NOT NULL DEFAULT FALSE,
  excluido_em TIMESTAMPTZ,
  excluido_por_usuario_id BIGINT REFERENCES usuarios(id),
  CONSTRAINT logistica_notas_fiscais_unica UNIQUE (empresa_id, loja_emitente, serie, numero)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_logistica_notas_chave_unica
ON logistica_notas_fiscais (empresa_id, chave_acesso)
WHERE chave_acesso IS NOT NULL AND chave_acesso <> '' AND excluido = FALSE;

CREATE TABLE IF NOT EXISTS logistica_notas_itens (
  id BIGSERIAL PRIMARY KEY,
  nota_id BIGINT NOT NULL REFERENCES logistica_notas_fiscais(id),
  loja_emitente VARCHAR(60) NOT NULL,
  serie VARCHAR(20) NOT NULL,
  numero VARCHAR(30) NOT NULL,
  sequencia_item INTEGER NOT NULL,
  codigo_produto VARCHAR(80),
  descricao_produto VARCHAR(260),
  cfop VARCHAR(12),
  quantidade NUMERIC(15, 4) NOT NULL DEFAULT 0,
  valor_total_item NUMERIC(15, 2) NOT NULL DEFAULT 0,
  peso_total_item NUMERIC(15, 4) NOT NULL DEFAULT 0,
  cubagem_total_item NUMERIC(15, 6) NOT NULL DEFAULT 0,
  payload_integracao JSONB,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  criado_por_usuario_id BIGINT REFERENCES usuarios(id),
  alterado_em TIMESTAMPTZ,
  alterado_por_usuario_id BIGINT REFERENCES usuarios(id),
  excluido BOOLEAN NOT NULL DEFAULT FALSE,
  excluido_em TIMESTAMPTZ,
  excluido_por_usuario_id BIGINT REFERENCES usuarios(id),
  CONSTRAINT logistica_notas_itens_unico UNIQUE (nota_id, sequencia_item)
);

CREATE TABLE IF NOT EXISTS logistica_mdfes (
  id BIGSERIAL PRIMARY KEY,
  empresa_id BIGINT NOT NULL REFERENCES empresas(id),
  loja_emitente VARCHAR(60) NOT NULL,
  serie VARCHAR(20) NOT NULL,
  numero VARCHAR(30) NOT NULL,
  modelo VARCHAR(20) NOT NULL DEFAULT '58',
  chave_acesso VARCHAR(80),
  nome_loja_emitente VARCHAR(180),
  data_hora_emissao TIMESTAMPTZ,
  uf_carregamento VARCHAR(2),
  uf_descarga VARCHAR(2),
  placa_veiculo VARCHAR(12),
  motorista VARCHAR(180),
  cpf_motorista VARCHAR(20),
  valor_total NUMERIC(15, 2) NOT NULL DEFAULT 0,
  peso_total NUMERIC(15, 4) NOT NULL DEFAULT 0,
  cubagem_total NUMERIC(15, 6) NOT NULL DEFAULT 0,
  quantidade_volumes NUMERIC(15, 4) NOT NULL DEFAULT 0,
  situacao_mdfe VARCHAR(80),
  data_hora_autorizacao TIMESTAMPTZ,
  protocolo_autorizacao VARCHAR(80),
  data_hora_cancelamento TIMESTAMPTZ,
  protocolo_cancelamento VARCHAR(80),
  data_hora_encerramento TIMESTAMPTZ,
  protocolo_encerramento VARCHAR(80),
  origem_integracao VARCHAR(80),
  payload_integracao JSONB,
  conteudo_xml TEXT,
  data_integracao_xml TIMESTAMPTZ,
  observacoes TEXT,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  criado_por_usuario_id BIGINT REFERENCES usuarios(id),
  alterado_em TIMESTAMPTZ,
  alterado_por_usuario_id BIGINT REFERENCES usuarios(id),
  excluido BOOLEAN NOT NULL DEFAULT FALSE,
  excluido_em TIMESTAMPTZ,
  excluido_por_usuario_id BIGINT REFERENCES usuarios(id),
  CONSTRAINT logistica_mdfes_unico UNIQUE (empresa_id, loja_emitente, serie, numero, modelo)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_logistica_mdfes_chave_unica
ON logistica_mdfes (empresa_id, chave_acesso)
WHERE chave_acesso IS NOT NULL AND chave_acesso <> '' AND excluido = FALSE;

CREATE TABLE IF NOT EXISTS logistica_mdfe_notas (
  id BIGSERIAL PRIMARY KEY,
  mdfe_id BIGINT NOT NULL REFERENCES logistica_mdfes(id),
  nota_id BIGINT NOT NULL REFERENCES logistica_notas_fiscais(id),
  loja_emitente_mdfe VARCHAR(60),
  serie_mdfe VARCHAR(20),
  numero_mdfe VARCHAR(30),
  loja_emitente_nota VARCHAR(60),
  serie_nota VARCHAR(20),
  numero_nota VARCHAR(30),
  ativo_operacional BOOLEAN NOT NULL DEFAULT TRUE,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  criado_por_usuario_id BIGINT REFERENCES usuarios(id),
  alterado_em TIMESTAMPTZ,
  alterado_por_usuario_id BIGINT REFERENCES usuarios(id),
  excluido BOOLEAN NOT NULL DEFAULT FALSE,
  excluido_em TIMESTAMPTZ,
  excluido_por_usuario_id BIGINT REFERENCES usuarios(id),
  CONSTRAINT logistica_mdfe_notas_unico UNIQUE (mdfe_id, nota_id)
);

CREATE TABLE IF NOT EXISTS logistica_cargas (
  id BIGSERIAL PRIMARY KEY,
  empresa_id BIGINT NOT NULL REFERENCES empresas(id),
  numero_carga BIGSERIAL NOT NULL,
  data_carga DATE NOT NULL DEFAULT CURRENT_DATE,
  previsao_saida DATE NOT NULL DEFAULT CURRENT_DATE,
  veiculo_id BIGINT REFERENCES frota_veiculos(id),
  motorista_id BIGINT REFERENCES frota_motoristas(id),
  observacao TEXT,
  usuario_responsavel_id BIGINT REFERENCES usuarios(id),
  status_consolidado VARCHAR(80) NOT NULL DEFAULT 'Em edicao',
  encerrada BOOLEAN NOT NULL DEFAULT FALSE,
  data_hora_encerramento TIMESTAMPTZ,
  motivo_reabertura TEXT,
  data_hora_reabertura TIMESTAMPTZ,
  reaberto_por_usuario_id BIGINT REFERENCES usuarios(id),
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  criado_por_usuario_id BIGINT REFERENCES usuarios(id),
  alterado_em TIMESTAMPTZ,
  alterado_por_usuario_id BIGINT REFERENCES usuarios(id),
  excluido BOOLEAN NOT NULL DEFAULT FALSE,
  excluido_em TIMESTAMPTZ,
  excluido_por_usuario_id BIGINT REFERENCES usuarios(id)
);

CREATE TABLE IF NOT EXISTS logistica_cargas_notas (
  id BIGSERIAL PRIMARY KEY,
  carga_id BIGINT NOT NULL REFERENCES logistica_cargas(id),
  nota_id BIGINT NOT NULL REFERENCES logistica_notas_fiscais(id),
  status_logistico VARCHAR(80) NOT NULL DEFAULT 'Adicionada a carga',
  motivo_impedimento TEXT,
  confirmado_outra_carga BOOLEAN NOT NULL DEFAULT FALSE,
  confirmado_mdfe_ativo BOOLEAN NOT NULL DEFAULT FALSE,
  bloqueada BOOLEAN NOT NULL DEFAULT FALSE,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  criado_por_usuario_id BIGINT REFERENCES usuarios(id),
  alterado_em TIMESTAMPTZ,
  alterado_por_usuario_id BIGINT REFERENCES usuarios(id),
  excluido BOOLEAN NOT NULL DEFAULT FALSE,
  excluido_em TIMESTAMPTZ,
  excluido_por_usuario_id BIGINT REFERENCES usuarios(id),
  CONSTRAINT logistica_cargas_notas_unico UNIQUE (carga_id, nota_id)
);

CREATE TABLE IF NOT EXISTS logistica_solicitacoes_mdfe (
  id BIGSERIAL PRIMARY KEY,
  empresa_id BIGINT NOT NULL REFERENCES empresas(id),
  carga_id BIGINT NOT NULL REFERENCES logistica_cargas(id),
  uf_destino VARCHAR(2) NOT NULL,
  mdfe_id BIGINT REFERENCES logistica_mdfes(id),
  situacao VARCHAR(40) NOT NULL DEFAULT 'PENDENTE',
  percurso_ufs JSONB NOT NULL DEFAULT '[]'::JSONB,
  notas_selecionadas JSONB NOT NULL DEFAULT '[]'::JSONB,
  payload_integracao JSONB,
  retorno_integracao JSONB,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  criado_por_usuario_id BIGINT REFERENCES usuarios(id),
  alterado_em TIMESTAMPTZ,
  alterado_por_usuario_id BIGINT REFERENCES usuarios(id),
  excluido BOOLEAN NOT NULL DEFAULT FALSE,
  excluido_em TIMESTAMPTZ,
  excluido_por_usuario_id BIGINT REFERENCES usuarios(id)
);

CREATE TABLE IF NOT EXISTS logistica_percursos_uf (
  id BIGSERIAL PRIMARY KEY,
  empresa_id BIGINT NOT NULL REFERENCES empresas(id),
  uf_destino VARCHAR(2) NOT NULL,
  uf_percurso VARCHAR(2) NOT NULL,
  ordem INTEGER NOT NULL,
  gera_mdfe BOOLEAN NOT NULL DEFAULT TRUE,
  ativo BOOLEAN NOT NULL DEFAULT TRUE,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  criado_por_usuario_id BIGINT REFERENCES usuarios(id),
  alterado_em TIMESTAMPTZ,
  alterado_por_usuario_id BIGINT REFERENCES usuarios(id),
  excluido BOOLEAN NOT NULL DEFAULT FALSE,
  excluido_em TIMESTAMPTZ,
  excluido_por_usuario_id BIGINT REFERENCES usuarios(id),
  CONSTRAINT logistica_percursos_uf_unico UNIQUE (empresa_id, uf_destino, ordem)
);

CREATE INDEX IF NOT EXISTS idx_logistica_notas_empresa_data ON logistica_notas_fiscais(empresa_id, data_emissao DESC);
CREATE INDEX IF NOT EXISTS idx_logistica_mdfes_empresa_data ON logistica_mdfes(empresa_id, data_hora_emissao DESC);
CREATE INDEX IF NOT EXISTS idx_logistica_cargas_empresa_numero ON logistica_cargas(empresa_id, numero_carga DESC);
CREATE INDEX IF NOT EXISTS idx_logistica_cargas_notas_carga ON logistica_cargas_notas(carga_id, status_logistico);
CREATE INDEX IF NOT EXISTS idx_logistica_solicitacoes_situacao ON logistica_solicitacoes_mdfe(empresa_id, situacao, criado_em);
CREATE INDEX IF NOT EXISTS idx_logistica_percursos_destino ON logistica_percursos_uf(empresa_id, uf_destino, ordem);

INSERT INTO telas (modulo_id, menu_id, codigo, nome, rota, arquivo_fonte, componentes_principais, endpoints_usados, tabelas_principais, rotinas_relacionadas, ativo)
SELECT m.id, me.id, me.codigo || '_TELA', me.nome, me.rota, 'apps/frontend/src/modulos/logistica/Logistica.tsx', 'ModuloLogistica, TabelaLogistica, ModalLogistica', '/api/logistica/*', 'logistica_cargas, logistica_notas_fiscais, logistica_mdfes, logistica_percursos_uf', 'repositorioLogistica', TRUE
FROM modulos m
INNER JOIN menus me ON me.modulo_id = m.id
WHERE m.codigo = 'LOGISTICA'
ON CONFLICT (codigo) DO UPDATE SET
  nome = EXCLUDED.nome,
  rota = EXCLUDED.rota,
  arquivo_fonte = EXCLUDED.arquivo_fonte,
  componentes_principais = EXCLUDED.componentes_principais,
  endpoints_usados = EXCLUDED.endpoints_usados,
  tabelas_principais = EXCLUDED.tabelas_principais,
  rotinas_relacionadas = EXCLUDED.rotinas_relacionadas,
  ativo = TRUE;

INSERT INTO acoes (codigo, nome, descricao, ativo)
VALUES
  ('LOGISTICA_ACESSAR', 'Acessar Logistica', 'Permite acessar o modulo Logistica.', TRUE),
  ('LOGISTICA_CONSULTAR', 'Consultar Logistica', 'Permite consultar cargas, notas, MDF-es e auxiliares.', TRUE),
  ('LOGISTICA_INCLUIR', 'Incluir Logistica', 'Permite incluir cargas e cadastros do modulo.', TRUE),
  ('LOGISTICA_ALTERAR', 'Alterar Logistica', 'Permite alterar cargas, percursos e cadastros auxiliares.', TRUE),
  ('LOGISTICA_EXCLUIR', 'Excluir Logistica', 'Permite excluir cargas, percursos e cadastros auxiliares.', TRUE),
  ('LOGISTICA_GERAR_MDFE', 'Gerar MDF-e Logistica', 'Permite gerar solicitacoes de MDF-e.', TRUE),
  ('LOGISTICA_FINALIZAR_CARGA', 'Finalizar Carga Logistica', 'Permite finalizar cargas.', TRUE)
ON CONFLICT (codigo) DO UPDATE SET
  nome = EXCLUDED.nome,
  descricao = EXCLUDED.descricao,
  ativo = TRUE;

INSERT INTO perfis_permissoes (perfil_id, empresa_id, modulo_id, acao_id, permitido)
SELECT p.id, e.id, m.id, a.id, TRUE
FROM perfis p
CROSS JOIN empresas e
CROSS JOIN modulos m
CROSS JOIN acoes a
WHERE p.administrador = TRUE
  AND m.codigo = 'LOGISTICA'
  AND a.codigo LIKE 'LOGISTICA_%'
ON CONFLICT DO NOTHING;

INSERT INTO logistica_percursos_uf (empresa_id, uf_destino, uf_percurso, ordem, gera_mdfe, ativo)
SELECT e.id, dados.uf_destino, dados.uf_percurso, dados.ordem, dados.gera_mdfe, TRUE
FROM empresas e
CROSS JOIN (
  VALUES
    ('SP', 'SP', 1, FALSE),
    ('RJ', 'SP', 1, TRUE),
    ('MG', 'SP', 1, TRUE),
    ('PR', 'SP', 1, TRUE),
    ('SC', 'SP', 1, TRUE),
    ('SC', 'PR', 2, TRUE),
    ('RS', 'SP', 1, TRUE),
    ('RS', 'PR', 2, TRUE),
    ('RS', 'SC', 3, TRUE),
    ('GO', 'SP', 1, TRUE),
    ('GO', 'MG', 2, TRUE),
    ('DF', 'SP', 1, TRUE),
    ('DF', 'MG', 2, TRUE),
    ('DF', 'GO', 3, TRUE)
) AS dados(uf_destino, uf_percurso, ordem, gera_mdfe)
ON CONFLICT (empresa_id, uf_destino, ordem) DO NOTHING;

COMMIT;
