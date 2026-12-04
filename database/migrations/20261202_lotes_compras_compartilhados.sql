BEGIN;
CREATE TABLE IF NOT EXISTS logistica_compras_lotes (
 id bigserial PRIMARY KEY,empresa_id bigint NOT NULL,filial int NOT NULL,
 status text NOT NULL DEFAULT 'ABERTO' CHECK(status IN('ABERTO','ENCERRADO','EXCLUIDO')),chave_legada text,
 conferindo boolean NOT NULL DEFAULT false,criado_por bigint NOT NULL,excluido_por bigint,excluido_em timestamptz,
 criado_em timestamptz NOT NULL DEFAULT now(),alterado_em timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS compras_lotes_filial ON logistica_compras_lotes(empresa_id,filial,status);
CREATE UNIQUE INDEX IF NOT EXISTS compras_lote_legado ON logistica_compras_lotes(empresa_id,filial,chave_legada) WHERE status='ABERTO' AND chave_legada IS NOT NULL;
CREATE TABLE IF NOT EXISTS logistica_compras_lote_notas (
 lote_id bigint NOT NULL REFERENCES logistica_compras_lotes(id),
 entrada_id bigint NOT NULL REFERENCES logistica_entradas_compras(id),
 adicionado_por bigint NOT NULL,adicionado_em timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(lote_id,entrada_id)
);
CREATE TABLE IF NOT EXISTS logistica_compras_rascunhos (
 entrada_id bigint NOT NULL REFERENCES logistica_entradas_compras(id),coletor uuid NOT NULL,
 usuario_id bigint NOT NULL,etapa text NOT NULL DEFAULT 'EAN',leitura jsonb,
 versao int NOT NULL DEFAULT 0,alterado_em timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(entrada_id,coletor)
);
CREATE INDEX IF NOT EXISTS compras_rascunhos_pendentes ON logistica_compras_rascunhos(entrada_id) WHERE leitura IS NOT NULL;
COMMIT;
