BEGIN;

CREATE TABLE IF NOT EXISTS logistica_entradas_compras (
 id BIGSERIAL PRIMARY KEY,
 empresa_id BIGINT NOT NULL REFERENCES empresas(id),
 conexao_id BIGINT NOT NULL REFERENCES pim_conexoes_sqlserver(id),
 empresa_decis INTEGER NOT NULL,
 filial INTEGER NOT NULL,
 fornecedor INTEGER NOT NULL,
 numero BIGINT NOT NULL,
 serie TEXT NOT NULL,
 chave_nfe VARCHAR(44),
 nota JSONB NOT NULL,
 produtos JSONB NOT NULL,
 etapa VARCHAR(12) NOT NULL DEFAULT 'EAN' CHECK (etapa IN ('EAN','PRODUTO','SERIE','EPC','REVISAO')),
 leitura JSONB,
 versao INTEGER NOT NULL DEFAULT 0,
 status VARCHAR(24) NOT NULL DEFAULT 'EM_CONFERENCIA'
   CHECK (status IN ('EM_CONFERENCIA','AGUARDANDO_INTEGRACAO','INTEGRADA')),
 iniciado_por BIGINT NOT NULL REFERENCES usuarios(id),
 encerrado_por BIGINT REFERENCES usuarios(id),
 iniciado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 alterado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 encerrado_em TIMESTAMPTZ,
 retorno_decis JSONB,
 UNIQUE (empresa_id, conexao_id, empresa_decis, filial, fornecedor, numero, serie)
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_entrada_compras_nfe
 ON logistica_entradas_compras (empresa_id, conexao_id, empresa_decis, chave_nfe)
 WHERE chave_nfe IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_entrada_compras_empresa
 ON logistica_entradas_compras (empresa_id, alterado_em DESC, id DESC);

CREATE TABLE IF NOT EXISTS logistica_entradas_compras_leituras (
 id BIGSERIAL PRIMARY KEY,
 entrada_id BIGINT NOT NULL REFERENCES logistica_entradas_compras(id),
 produto INTEGER NOT NULL,
 ean VARCHAR(100) NOT NULL,
 numero_serie VARCHAR(100),
 epc VARCHAR(100) NOT NULL,
 usuario_id BIGINT NOT NULL REFERENCES usuarios(id),
 criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 UNIQUE (entrada_id, epc)
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_entrada_compras_leitura_serie
 ON logistica_entradas_compras_leituras (entrada_id, UPPER(numero_serie))
 WHERE numero_serie IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_entrada_compras_leituras_epc
 ON logistica_entradas_compras_leituras (epc);

CREATE TABLE IF NOT EXISTS logistica_entradas_compras_eventos (
 id BIGSERIAL PRIMARY KEY,
 entrada_id BIGINT NOT NULL REFERENCES logistica_entradas_compras(id),
 evento VARCHAR(24) NOT NULL,
 detalhe TEXT NOT NULL,
 usuario_id BIGINT NOT NULL REFERENCES usuarios(id),
 criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS ix_entrada_compras_historico
 ON logistica_entradas_compras_eventos (entrada_id,id DESC);

INSERT INTO acoes(codigo,nome,descricao,ativo)
 VALUES ('LOGISTICA_ENTRADA_COMPRAS','Conferir entrada de compras','Conferir notas de entrada e consultar o histórico de leituras.',TRUE)
 ON CONFLICT(codigo) DO NOTHING;
INSERT INTO menus(modulo_id,codigo,nome,rota,icone,ordem,ativo)
 SELECT id,'LOGISTICA_ENTRADA_COMPRAS','Entrada Compras','/Logistica/EntradaCompras','PackageCheck',99,TRUE
 FROM modulos WHERE codigo='LOGISTICA' ON CONFLICT(codigo) DO NOTHING;

COMMIT;
