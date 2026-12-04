BEGIN;

CREATE TABLE IF NOT EXISTS logistica_separacao_impressoes (
  id BIGSERIAL PRIMARY KEY,
  empresa_id BIGINT NOT NULL REFERENCES empresas(id),
  chave UUID NOT NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('INICIAR','REIMPRIMIR')),
  status TEXT NOT NULL DEFAULT 'PREPARADA' CHECK (status IN ('PREPARADA','CONFIRMANDO','CONFIRMADA','CANCELADA','EXPIRADA')),
  separadores JSONB NOT NULL,
  previsao_coleta DATE,
  pedidos JSONB NOT NULL,
  empresa JSONB NOT NULL,
  usuario_nome TEXT NOT NULL,
  criado_por BIGINT NOT NULL REFERENCES usuarios(id),
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  confirmado_em TIMESTAMPTZ,
  UNIQUE(empresa_id,chave)
);
CREATE INDEX IF NOT EXISTS ix_separacao_impressoes_empresa ON logistica_separacao_impressoes(empresa_id,id DESC);

CREATE TABLE IF NOT EXISTS logistica_separacao_pedidos (
  empresa_id BIGINT NOT NULL REFERENCES empresas(id),
  pedido_sequencial INTEGER NOT NULL,
  impressao_id BIGINT REFERENCES logistica_separacao_impressoes(id),
  ativo BOOLEAN NOT NULL DEFAULT TRUE,
  separadores JSONB NOT NULL DEFAULT '[]',
  previsao_coleta DATE,
  originais JSONB NOT NULL DEFAULT '[]',
  versao INTEGER NOT NULL DEFAULT 1,
  alterado_por BIGINT NOT NULL REFERENCES usuarios(id),
  alterado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY(empresa_id,pedido_sequencial)
);

CREATE TABLE IF NOT EXISTS logistica_separacao_operacoes (
  id UUID PRIMARY KEY,
  empresa_id BIGINT NOT NULL REFERENCES empresas(id),
  tipo TEXT NOT NULL CHECK (tipo IN ('INICIAR','RETIRAR')),
  impressao_id BIGINT REFERENCES logistica_separacao_impressoes(id),
  pedidos JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDENTE' CHECK (status IN ('PENDENTE','CONCLUIDA','REJEITADA')),
  observacao TEXT NOT NULL,
  retorno JSONB,
  usuario_id BIGINT NOT NULL REFERENCES usuarios(id),
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  concluido_em TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS logistica_separacao_eventos (
  id BIGSERIAL PRIMARY KEY,
  empresa_id BIGINT NOT NULL REFERENCES empresas(id),
  pedido_sequencial INTEGER NOT NULL,
  lotes INTEGER[] NOT NULL,
  evento TEXT NOT NULL,
  impressao_id BIGINT REFERENCES logistica_separacao_impressoes(id),
  operacao_id UUID REFERENCES logistica_separacao_operacoes(id),
  dados JSONB NOT NULL,
  usuario_id BIGINT NOT NULL REFERENCES usuarios(id),
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS ix_separacao_eventos_pedido ON logistica_separacao_eventos(empresa_id,pedido_sequencial,id);
CREATE UNIQUE INDEX IF NOT EXISTS ux_separacao_evento_operacao ON logistica_separacao_eventos(operacao_id,pedido_sequencial,evento) WHERE operacao_id IS NOT NULL;

INSERT INTO acoes(codigo,nome,descricao,ativo) VALUES
 ('LOGISTICA_SEPARACAO_CONSULTAR','Consultar separação','Consultar pedidos, relatórios e histórico da separação.',TRUE),
 ('LOGISTICA_SEPARACAO_OPERAR','Operar separação','Imprimir, iniciar, retirar e alterar separadores de pedidos.',TRUE)
ON CONFLICT(codigo) DO NOTHING;
INSERT INTO menus(modulo_id,codigo,nome,rota,icone,ordem,ativo)
 SELECT id,'LOGISTICA_SEPARACAO','Separação','/Logistica/Separacao','PackageCheck',98,TRUE
 FROM modulos WHERE codigo='LOGISTICA' ON CONFLICT(codigo) DO NOTHING;

-- A nova rotina segue os direitos existentes de consulta e alteração de estoque.
INSERT INTO perfis_permissoes(perfil_id,empresa_id,acao_id,permitido)
 SELECT DISTINCT P.perfil_id,P.empresa_id,N.id,TRUE
 FROM perfis_permissoes P JOIN acoes A ON A.id=P.acao_id
 JOIN acoes N ON N.codigo=CASE WHEN A.codigo='LOGISTICA_WMS_ALTERAR' THEN 'LOGISTICA_SEPARACAO_OPERAR' ELSE 'LOGISTICA_SEPARACAO_CONSULTAR' END
 WHERE P.permitido AND A.codigo IN('LOGISTICA_CONSULTAR','LOGISTICA_WMS_CONSULTAR','LOGISTICA_WMS_ALTERAR')
 AND NOT EXISTS(SELECT 1 FROM perfis_permissoes X WHERE X.perfil_id=P.perfil_id AND X.empresa_id IS NOT DISTINCT FROM P.empresa_id AND X.acao_id=N.id);

COMMIT;
