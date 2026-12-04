-- CONTROL S HUB
-- Ajustes incrementais do modulo Logistica: descricao da carga, configuracoes e menu administrativo.

BEGIN;

ALTER TABLE logistica_cargas
  ADD COLUMN IF NOT EXISTS descricao VARCHAR(180);

CREATE TABLE IF NOT EXISTS logistica_configuracoes (
  id BIGSERIAL PRIMARY KEY,
  empresa_id BIGINT NOT NULL REFERENCES empresas(id),
  modulo_id BIGINT NOT NULL REFERENCES modulos(id),
  chave VARCHAR(80) NOT NULL,
  valor JSONB NOT NULL DEFAULT '{}'::JSONB,
  sensivel BOOLEAN NOT NULL DEFAULT FALSE,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  alterado_em TIMESTAMPTZ,
  alterado_por_usuario_id BIGINT REFERENCES usuarios(id),
  CONSTRAINT logistica_configuracoes_chave_unica UNIQUE (empresa_id, modulo_id, chave)
);

INSERT INTO menus (modulo_id, codigo, nome, rota, icone, ordem, ativo)
SELECT m.id, 'LOGISTICA_CONFIGURACOES', 'Configuracoes', '/Logistica/Configuracoes', 'Settings', 80, TRUE
FROM modulos m
WHERE m.codigo = 'LOGISTICA'
ON CONFLICT (codigo) DO UPDATE SET
  nome = EXCLUDED.nome,
  rota = EXCLUDED.rota,
  icone = EXCLUDED.icone,
  ordem = EXCLUDED.ordem,
  ativo = TRUE;

INSERT INTO telas (modulo_id, menu_id, codigo, nome, rota, arquivo_fonte, componentes_principais, endpoints_usados, tabelas_principais, rotinas_relacionadas, ativo)
SELECT m.id, me.id, 'LOGISTICA_CONFIGURACOES_TELA', me.nome, me.rota, 'apps/frontend/src/modulos/logistica/Logistica.tsx', 'ConfiguracoesLogistica, ModalLogistica', '/api/logistica/configuracoes', 'logistica_configuracoes, parametros_sistema', 'repositorioLogistica', TRUE
FROM modulos m
INNER JOIN menus me ON me.modulo_id = m.id AND me.codigo = 'LOGISTICA_CONFIGURACOES'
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
  ('LOGISTICA_CONFIGURAR', 'Configurar Logistica', 'Permite acessar e salvar configuracoes do modulo Logistica.', TRUE)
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
  AND a.codigo = 'LOGISTICA_CONFIGURAR'
ON CONFLICT DO NOTHING;

INSERT INTO logistica_configuracoes (empresa_id, modulo_id, chave, valor, sensivel)
SELECT e.id, m.id, 'LOGISTICA_GERAL', '{"QUANTIDADE_DIAS_EMISSAO_MDFE":"30"}'::JSONB, FALSE
FROM empresas e
CROSS JOIN modulos m
WHERE m.codigo = 'LOGISTICA'
ON CONFLICT (empresa_id, modulo_id, chave) DO NOTHING;

COMMIT;
