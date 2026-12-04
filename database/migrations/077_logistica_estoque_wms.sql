BEGIN;

CREATE TABLE IF NOT EXISTS logistica_produtos_wms (
  empresa_id BIGINT NOT NULL REFERENCES empresas(id),
  produto_id BIGINT NOT NULL REFERENCES produtos(id),
  obriga_epc BOOLEAN NOT NULL DEFAULT FALSE,
  alterado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  alterado_por BIGINT REFERENCES usuarios(id),
  PRIMARY KEY (empresa_id, produto_id)
);
CREATE TABLE IF NOT EXISTS logistica_enderecos_wms (
  id BIGSERIAL PRIMARY KEY, empresa_id BIGINT NOT NULL REFERENCES empresas(id),
  filial VARCHAR(30) NOT NULL, nome_filial VARCHAR(180) NOT NULL,
  barracao VARCHAR(30) NOT NULL, descricao_barracao VARCHAR(180) NOT NULL DEFAULT '',
  corredor VARCHAR(30) NOT NULL, descricao_corredor VARCHAR(180) NOT NULL DEFAULT '',
  prateleira VARCHAR(30) NOT NULL, descricao_prateleira VARCHAR(180) NOT NULL DEFAULT '',
  celula CHAR(4) NOT NULL CHECK (celula ~ '^[12][0-9][0-9]{2}$'),
  lado SMALLINT NOT NULL CHECK(lado IN (1,2)), andar SMALLINT NOT NULL CHECK(andar BETWEEN 0 AND 9),
  apartamento SMALLINT NOT NULL CHECK(apartamento BETWEEN 0 AND 99),
  descricao_posicao VARCHAR(180) NOT NULL DEFAULT '', localizacao VARCHAR(180) NOT NULL,
  capacidade NUMERIC(18,4) CHECK(capacidade > 0), ativo BOOLEAN NOT NULL DEFAULT TRUE,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(), alterado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(empresa_id, localizacao), UNIQUE(empresa_id,id)
);
CREATE INDEX IF NOT EXISTS idx_wms_endereco_filial ON logistica_enderecos_wms(empresa_id,filial,barracao,prateleira,andar,apartamento);
CREATE TABLE IF NOT EXISTS logistica_estoque_wms (
  id BIGSERIAL PRIMARY KEY, empresa_id BIGINT NOT NULL REFERENCES empresas(id),
  produto_id BIGINT NOT NULL REFERENCES produtos(id), filial VARCHAR(30) NOT NULL,
  endereco_id BIGINT, numero_serie VARCHAR(180) NOT NULL DEFAULT '', epc VARCHAR(128),
  quantidade NUMERIC(18,4) NOT NULL CHECK(quantidade >= 0),
  origem VARCHAR(30) NOT NULL DEFAULT 'DECIS', identificador_origem VARCHAR(180) NOT NULL,
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK(epc IS NULL OR (epc ~ '^[A-F0-9]+$' AND quantidade IN (0,1))),
  FOREIGN KEY(empresa_id,endereco_id) REFERENCES logistica_enderecos_wms(empresa_id,id),
  UNIQUE(empresa_id,origem,identificador_origem), UNIQUE(empresa_id,id)
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_wms_epc_unico ON logistica_estoque_wms(empresa_id,epc) WHERE epc IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_wms_estoque_consulta ON logistica_estoque_wms(empresa_id,filial,produto_id,endereco_id);
CREATE TABLE IF NOT EXISTS logistica_movimentos_wms (
  id BIGSERIAL PRIMARY KEY, empresa_id BIGINT NOT NULL REFERENCES empresas(id), chave UUID NOT NULL,
  estoque_id BIGINT NOT NULL, origem_id BIGINT, destino_id BIGINT NOT NULL,
  quantidade NUMERIC(18,4) NOT NULL CHECK(quantidade > 0), motivo TEXT NOT NULL,
  usuario_id BIGINT NOT NULL REFERENCES usuarios(id), criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  FOREIGN KEY(empresa_id,estoque_id) REFERENCES logistica_estoque_wms(empresa_id,id),
  FOREIGN KEY(empresa_id,origem_id) REFERENCES logistica_enderecos_wms(empresa_id,id),
  FOREIGN KEY(empresa_id,destino_id) REFERENCES logistica_enderecos_wms(empresa_id,id),
  UNIQUE(empresa_id,chave)
);
CREATE TABLE IF NOT EXISTS logistica_contagens_wms (
  id BIGSERIAL PRIMARY KEY, empresa_id BIGINT NOT NULL REFERENCES empresas(id),
  tipo VARCHAR(20) NOT NULL CHECK(tipo IN ('INVENTARIO','BALANCO')), filial VARCHAR(30) NOT NULL,
  descricao VARCHAR(180) NOT NULL, status VARCHAR(20) NOT NULL DEFAULT 'ABERTO' CHECK(status IN ('ABERTO','FINALIZADO')),
  usuario_id BIGINT NOT NULL REFERENCES usuarios(id), criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(), finalizado_em TIMESTAMPTZ,
  UNIQUE(empresa_id,id)
);
CREATE TABLE IF NOT EXISTS logistica_contagem_itens_wms (
  id BIGSERIAL PRIMARY KEY, empresa_id BIGINT NOT NULL, sessao_id BIGINT NOT NULL, estoque_id BIGINT NOT NULL,
  esperado NUMERIC(18,4) NOT NULL, contado NUMERIC(18,4) CHECK(contado >= 0), chave UUID,
  usuario_id BIGINT REFERENCES usuarios(id), contado_em TIMESTAMPTZ,
  FOREIGN KEY(empresa_id,sessao_id) REFERENCES logistica_contagens_wms(empresa_id,id),
  FOREIGN KEY(empresa_id,estoque_id) REFERENCES logistica_estoque_wms(empresa_id,id),
  UNIQUE(sessao_id,estoque_id), UNIQUE(empresa_id,chave)
);
CREATE TABLE IF NOT EXISTS logistica_itag_eventos_wms (
  id BIGSERIAL PRIMARY KEY, empresa_id BIGINT NOT NULL REFERENCES empresas(id),
  filial VARCHAR(30) NOT NULL, epc VARCHAR(128) NOT NULL, situacao INTEGER, payload JSONB NOT NULL,
  recebido_em TIMESTAMPTZ NOT NULL DEFAULT NOW(), UNIQUE(empresa_id,filial,epc)
);

INSERT INTO acoes(codigo,nome,descricao,ativo) VALUES
 ('LOGISTICA_WMS_CONSULTAR','Consultar estoque e armazem','Consulta de produtos, estoque e mapa WMS.',TRUE),
 ('LOGISTICA_WMS_ALTERAR','Operar armazenagem','Enderecamento, transferencias e contagens.',TRUE),
 ('LOGISTICA_WMS_INTEGRAR','Integrar estoque e RFID','Importacao de estoque e sincronizacao ITAG.',TRUE)
ON CONFLICT(codigo) DO NOTHING;
INSERT INTO menus(modulo_id,codigo,nome,rota,icone,ordem,ativo)
SELECT m.id,v.codigo,v.nome,v.rota,v.icone,v.ordem,TRUE FROM modulos m CROSS JOIN (VALUES
 ('LOGISTICA_PRODUTOS','Produtos','/Logistica/Produtos','PackageSearch',90),
 ('LOGISTICA_ESTOQUE','Estoque fisico','/Logistica/Estoque','Boxes',91),
 ('LOGISTICA_ENDERECOS','Enderecos','/Logistica/Enderecos','MapPin',92),
 ('LOGISTICA_ENDERECAMENTO','Enderecamento','/Logistica/Enderecamento','MapPin',93),
 ('LOGISTICA_MOVIMENTOS','Movimentacoes internas','/Logistica/Movimentacoes','ArrowLeftRight',94),
 ('LOGISTICA_CONTAGENS','Inventario e Balanco','/Logistica/Contagens','ClipboardList',95),
 ('LOGISTICA_MAPA','Mapa 3D','/Logistica/Mapa','Box',96)
) v(codigo,nome,rota,icone,ordem) WHERE m.codigo='LOGISTICA' ON CONFLICT(codigo) DO NOTHING;
COMMIT;
