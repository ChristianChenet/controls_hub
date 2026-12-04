BEGIN;
CREATE TABLE IF NOT EXISTS logistica_compras_unidades(
 empresa_id bigint NOT NULL REFERENCES empresas(id),filial integer NOT NULL CHECK(filial>0),
 descricao text NOT NULL CHECK(length(trim(descricao))>0),ativo boolean NOT NULL DEFAULT true,
 alterado_por bigint REFERENCES usuarios(id),alterado_em timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(empresa_id,filial));
INSERT INTO logistica_compras_unidades(empresa_id,filial,descricao)
 SELECT e.id,v.filial,v.descricao FROM empresas e CROSS JOIN(VALUES(1,'Maringá'),(11,'CD Bataguassu'),(18,'Bataguassu - Depósito 2'))v(filial,descricao)
 ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS logistica_compras_recebimentos(
 id bigserial PRIMARY KEY,entrada_id bigint NOT NULL REFERENCES logistica_entradas_compras(id),
 divergencias jsonb NOT NULL DEFAULT '[]',avarias jsonb NOT NULL DEFAULT '[]',
 filial_estoque integer NOT NULL,conferido_por bigint NOT NULL REFERENCES usuarios(id),
 criado_em timestamptz NOT NULL DEFAULT now(),integrado_em timestamptz,retorno_decis jsonb,
 resolvido_por bigint REFERENCES usuarios(id),resolvido_em timestamptz,resolucao text,
 versao integer NOT NULL DEFAULT 0);
ALTER TABLE logistica_entradas_compras ADD COLUMN IF NOT EXISTS recebimento_atual bigint REFERENCES logistica_compras_recebimentos(id);
ALTER TABLE logistica_entradas_compras_leituras ADD COLUMN IF NOT EXISTS avariada boolean NOT NULL DEFAULT false;
ALTER TABLE logistica_entradas_compras_leituras ADD COLUMN IF NOT EXISTS recebimento_id bigint REFERENCES logistica_compras_recebimentos(id);
CREATE INDEX IF NOT EXISTS ix_compras_recebimentos_entrada ON logistica_compras_recebimentos(entrada_id,id DESC);
CREATE INDEX IF NOT EXISTS ix_compras_leituras_pendentes ON logistica_entradas_compras_leituras(entrada_id,id) WHERE recebimento_id IS NULL;
-- Preserva a integração única anterior; leituras legadas não serão lançadas novamente.
INSERT INTO logistica_compras_recebimentos(entrada_id,filial_estoque,conferido_por,criado_em,integrado_em,retorno_decis)
 SELECT e.id,COALESCE((e.retorno_decis->>'filial')::int,(e.nota->>'filial_estoque')::int,e.filial),
 COALESCE(e.encerrado_por,e.iniciado_por),COALESCE(e.encerrado_em,e.alterado_em),e.alterado_em,e.retorno_decis
 FROM logistica_entradas_compras e WHERE e.status='INTEGRADA'
 AND NOT EXISTS(SELECT 1 FROM logistica_compras_recebimentos r WHERE r.entrada_id=e.id);
UPDATE logistica_entradas_compras_leituras l SET recebimento_id=r.id
 FROM logistica_compras_recebimentos r JOIN logistica_entradas_compras e ON e.id=r.entrada_id
 WHERE l.entrada_id=e.id AND l.recebimento_id IS NULL AND e.status='INTEGRADA';
INSERT INTO menus(modulo_id,codigo,nome,rota,icone,ordem,ativo)
 SELECT id,'LOGISTICA_WORKFLOW_COMPRAS','Workflow - Entrada Compras','/Logistica/Workflow_Entrada_Compras','PackageCheck',12,true
 FROM modulos WHERE codigo='LOGISTICA' ON CONFLICT(codigo) DO NOTHING;
INSERT INTO acoes(codigo,nome,descricao,ativo) VALUES
 ('LOGISTICA_WORKFLOW_COMPRAS_CONSULTAR','Consultar Workflow de Entrada - Compras','Acompanhar notas de compra, recebimentos e divergências.',true)
 ON CONFLICT(codigo) DO NOTHING;
-- Mesmos usuários autorizados à conferência de compras recebem o novo acompanhamento.
INSERT INTO perfis_permissoes(perfil_id,empresa_id,menu_id,permitido)
 SELECT DISTINCT p.perfil_id,p.empresa_id,m.id,true FROM perfis_permissoes p
 LEFT JOIN acoes a ON a.id=p.acao_id LEFT JOIN menus o ON o.id=p.menu_id
 CROSS JOIN menus m WHERE p.permitido AND (a.codigo='LOGISTICA_ENTRADA_COMPRAS' OR o.codigo='LOGISTICA_ENTRADA_COMPRAS')
 AND m.codigo='LOGISTICA_WORKFLOW_COMPRAS'
 AND NOT EXISTS(SELECT 1 FROM perfis_permissoes x WHERE x.perfil_id=p.perfil_id AND x.empresa_id IS NOT DISTINCT FROM p.empresa_id AND x.menu_id=m.id);
ALTER TABLE logistica_entradas_compras ADD COLUMN IF NOT EXISTS recebido_liberado_em timestamptz;
ALTER TABLE logistica_entradas_compras ADD COLUMN IF NOT EXISTS recebido_liberado_por bigint REFERENCES usuarios(id);
CREATE TABLE IF NOT EXISTS logistica_compras_termos(
 id bigserial PRIMARY KEY,empresa_id bigint NOT NULL REFERENCES empresas(id),recebimento_id bigint NOT NULL UNIQUE REFERENCES logistica_compras_recebimentos(id),
 dados jsonb NOT NULL,pdf bytea NOT NULL,gerado_por bigint NOT NULL REFERENCES usuarios(id),criado_em timestamptz NOT NULL DEFAULT now());
INSERT INTO acoes(codigo,nome,descricao,ativo) VALUES('LOGISTICA_COMPRAS_RESOLVER','Resolver ocorrências de compras','Registrar a solução de faltas e avarias e liberar o recebimento.',true) ON CONFLICT(codigo) DO NOTHING;
COMMIT;
