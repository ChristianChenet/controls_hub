BEGIN;
CREATE TABLE IF NOT EXISTS logistica_identificacoes_wms (
 id BIGSERIAL PRIMARY KEY,empresa_id BIGINT NOT NULL REFERENCES empresas(id),conexao_id BIGINT NOT NULL REFERENCES pim_conexoes_sqlserver(id),
 empresa_decis INTEGER NOT NULL,chave UUID NOT NULL,epc VARCHAR(100) NOT NULL,numero_serie VARCHAR(100),sem_serie BOOLEAN NOT NULL,
 ean VARCHAR(100) NOT NULL,codigo_produto VARCHAR(80) NOT NULL,descricao TEXT NOT NULL,referencia TEXT,produto_id BIGINT REFERENCES produtos(id),
 status VARCHAR(20) NOT NULL DEFAULT 'PENDENTE' CHECK(status IN ('PENDENTE','INTEGRADO','CONFLITO','ERRO')),
 usuario_id BIGINT NOT NULL REFERENCES usuarios(id),criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),alterado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 integrado_em TIMESTAMPTZ,tentativas INTEGER NOT NULL DEFAULT 0,proxima_tentativa TIMESTAMPTZ NOT NULL DEFAULT NOW(),erro TEXT,retorno_decis JSONB,
 CHECK((sem_serie AND numero_serie IS NULL) OR (NOT sem_serie AND numero_serie IS NOT NULL)),
 UNIQUE(empresa_id,chave),UNIQUE(empresa_id,conexao_id,empresa_decis,epc)
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_identificacao_serie ON logistica_identificacoes_wms(empresa_id,conexao_id,empresa_decis,upper(numero_serie)) WHERE numero_serie IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_identificacao_fila ON logistica_identificacoes_wms(proxima_tentativa,id) WHERE status='PENDENTE';
CREATE INDEX IF NOT EXISTS ix_identificacao_historico ON logistica_identificacoes_wms(empresa_id,id DESC);
INSERT INTO acoes(codigo,nome,descricao,ativo) VALUES('LOGISTICA_WMS_IDENTIFICAR','Identificar produtos e vincular EPC','Consultar e cadastrar EPC, série e EAN no Decis pelo fluxo de identificação.',TRUE) ON CONFLICT(codigo) DO NOTHING;
INSERT INTO menus(modulo_id,codigo,nome,rota,icone,ordem,ativo) SELECT id,'LOGISTICA_IDENTIFICACAO','Vincular EPC','/Logistica/Identificacao','Barcode',97,TRUE FROM modulos WHERE codigo='LOGISTICA' ON CONFLICT(codigo) DO NOTHING;
COMMIT;
