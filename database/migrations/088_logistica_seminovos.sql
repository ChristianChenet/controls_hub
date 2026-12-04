BEGIN;
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS codigo_usuario_decis INTEGER CHECK(codigo_usuario_decis>0);
ALTER TABLE logistica_identificacoes_wms ADD COLUMN IF NOT EXISTS codigo_usuario_decis INTEGER CHECK(codigo_usuario_decis>0);
CREATE TABLE IF NOT EXISTS logistica_avarias (
 id BIGSERIAL PRIMARY KEY,empresa_id BIGINT NOT NULL REFERENCES empresas(id),codigo VARCHAR(30) NOT NULL,descricao VARCHAR(180) NOT NULL,
 desconto_percentual NUMERIC(7,4) NOT NULL DEFAULT 0 CHECK(desconto_percentual BETWEEN 0 AND 100),
 custo_fixo NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK(custo_fixo>=0),acrescimo_custo_percentual NUMERIC(9,4) NOT NULL DEFAULT 0 CHECK(acrescimo_custo_percentual>=0),
 observacao TEXT NOT NULL DEFAULT '',ativo BOOLEAN NOT NULL DEFAULT TRUE,criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),alterado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 criado_por BIGINT REFERENCES usuarios(id),alterado_por BIGINT REFERENCES usuarios(id),UNIQUE(empresa_id,codigo));
ALTER TABLE logistica_avarias ADD COLUMN IF NOT EXISTS preco_base VARCHAR(15) NOT NULL DEFAULT 'PRECO_VENDA' CHECK(preco_base IN('PRECO_VENDA','CUSTO'));
CREATE TABLE IF NOT EXISTS logistica_barracoes (
 id BIGSERIAL PRIMARY KEY,empresa_id BIGINT NOT NULL REFERENCES empresas(id),filial VARCHAR(30) NOT NULL,codigo VARCHAR(30) NOT NULL,descricao VARCHAR(180) NOT NULL,
 tipo_local_decis VARCHAR(20) NOT NULL DEFAULT 'NAO_DEFINIDO' CHECK(tipo_local_decis IN('NAO_DEFINIDO','LOCAL_ERP','CELULA_WMS')),
 codigo_local_decis INTEGER CHECK(codigo_local_decis>0),destinacao VARCHAR(15) NOT NULL DEFAULT 'REGULAR' CHECK(destinacao IN('REGULAR','SEMINOVOS','CEMITERIO')),seminovos BOOLEAN NOT NULL DEFAULT FALSE,ativo BOOLEAN NOT NULL DEFAULT TRUE,
 criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),alterado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),criado_por BIGINT REFERENCES usuarios(id),alterado_por BIGINT REFERENCES usuarios(id),
 UNIQUE(empresa_id,filial,codigo));
INSERT INTO logistica_barracoes(empresa_id,filial,codigo,descricao)
 SELECT empresa_id,filial,barracao,COALESCE(NULLIF(configuracao->>'descricao_barracao',''),'Barracão '||barracao) FROM logistica_layouts_wms
 ON CONFLICT(empresa_id,filial,codigo) DO NOTHING;
INSERT INTO logistica_barracoes(empresa_id,filial,codigo,descricao)
 SELECT empresa_id,filial,barracao,COALESCE(NULLIF(MAX(descricao_barracao),''),'Barracão '||barracao) FROM logistica_enderecos_wms WHERE ativo AND barracao<>'' GROUP BY empresa_id,filial,barracao
 ON CONFLICT(empresa_id,filial,codigo) DO NOTHING;
INSERT INTO logistica_avarias(empresa_id,codigo,descricao)
 SELECT DISTINCT b.empresa_id,v.codigo,v.descricao FROM logistica_barracoes b CROSS JOIN(VALUES
 ('EMBALAGEM_AVARIADA','Embalagem avariada'),('JA_INSTALADO','Já instalado'),('PEQUENOS_DETALHES','Pequenos detalhes'),
 ('MEDIOS_DETALHES','Médios detalhes'),('RECONDICIONADO','Recondicionado'),('DESCASADO','Descasado')) AS v(codigo,descricao)
 ON CONFLICT(empresa_id,codigo) DO NOTHING;
CREATE TABLE IF NOT EXISTS logistica_seminovos (
 id BIGSERIAL PRIMARY KEY,empresa_id BIGINT NOT NULL REFERENCES empresas(id),conexao_id BIGINT NOT NULL REFERENCES pim_conexoes_sqlserver(id),empresa_decis INTEGER NOT NULL,
 chave UUID NOT NULL,epc VARCHAR(100) NOT NULL,numero_serie VARCHAR(100),codigo_produto VARCHAR(80) NOT NULL,descricao TEXT NOT NULL,
 barracao_id BIGINT NOT NULL REFERENCES logistica_barracoes(id),destino JSONB NOT NULL DEFAULT '{}',caracteristicas JSONB NOT NULL,regra_desconto VARCHAR(15) NOT NULL CHECK(regra_desconto IN('SOMA','MAIOR','SUCESSIVOS')),
 desconto_percentual NUMERIC(7,4) NOT NULL,custo_fixo NUMERIC(18,2) NOT NULL,acrescimo_custo_percentual NUMERIC(9,4) NOT NULL,
 operacao VARCHAR(24) NOT NULL DEFAULT 'AUTO',filial_origem VARCHAR(30),tentativas INTEGER NOT NULL DEFAULT 0,erro TEXT,proxima_tentativa TIMESTAMPTZ NOT NULL DEFAULT NOW(),observacao TEXT NOT NULL DEFAULT '',origem JSONB NOT NULL DEFAULT '[]',pedidos JSONB NOT NULL DEFAULT '[]',
 status VARCHAR(25) NOT NULL DEFAULT 'AGUARDANDO_INTEGRACAO' CHECK(status IN('AGUARDANDO_INTEGRACAO','INTEGRADO','CONFLITO','ERRO')),
 usuario_id BIGINT NOT NULL REFERENCES usuarios(id),codigo_usuario_decis INTEGER NOT NULL CHECK(codigo_usuario_decis>0),
 criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),alterado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),integrado_em TIMESTAMPTZ,retorno_decis JSONB,
 UNIQUE(empresa_id,chave));
ALTER TABLE logistica_seminovos ADD COLUMN IF NOT EXISTS avaliacao JSONB;
CREATE INDEX IF NOT EXISTS ix_logistica_seminovos_epc ON logistica_seminovos(empresa_id,epc,id DESC);
INSERT INTO acoes(codigo,nome,descricao,ativo) VALUES('LOGISTICA_SEMINOVOS','Classificar produtos Seminovos','Identificar EPC, registrar avarias e encaminhar produtos ao estoque de Seminovos.',TRUE) ON CONFLICT(codigo) DO NOTHING;
INSERT INTO menus(modulo_id,codigo,nome,rota,icone,ordem,ativo)
 SELECT id,'LOGISTICA_SEMINOVOS','Triagem','/Logistica/Seminovos','PackageCheck',98,TRUE FROM modulos WHERE codigo='LOGISTICA' ON CONFLICT(codigo) DO NOTHING;
INSERT INTO menus(modulo_id,codigo,nome,rota,icone,ordem,ativo)
 SELECT id,'LOGISTICA_AVARIAS','Características de avaria','/Logistica/Avarias','Tags',112,TRUE FROM modulos WHERE codigo='LOGISTICA' ON CONFLICT(codigo) DO NOTHING;
INSERT INTO menus(modulo_id,codigo,nome,rota,icone,ordem,ativo)
 SELECT id,'LOGISTICA_BARRACOES','Barracões','/Logistica/Barracoes','Warehouse',113,TRUE FROM modulos WHERE codigo='LOGISTICA' ON CONFLICT(codigo) DO NOTHING;
COMMIT;
