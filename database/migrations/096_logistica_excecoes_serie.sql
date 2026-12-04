BEGIN;
CREATE TABLE IF NOT EXISTS logistica_excecoes_serie (
 id bigserial PRIMARY KEY,
 empresa_id bigint NOT NULL REFERENCES empresas(id),
 trecho varchar(120) NOT NULL,
 normalizado varchar(120) NOT NULL,
 alterado_por bigint REFERENCES usuarios(id),
 alterado_em timestamptz NOT NULL DEFAULT now(),
 UNIQUE (empresa_id,normalizado)
);
CREATE TABLE IF NOT EXISTS logistica_excecoes_serie_inicializadas (
 empresa_id bigint PRIMARY KEY REFERENCES empresas(id)
);
WITH empresa AS (
 INSERT INTO logistica_excecoes_serie_inicializadas(empresa_id)
 SELECT id FROM empresas WHERE id=1 ON CONFLICT DO NOTHING RETURNING empresa_id
)
INSERT INTO logistica_excecoes_serie(empresa_id,trecho,normalizado)
SELECT e.empresa_id,v.trecho,lower(v.trecho)
FROM empresa e CROSS JOIN (VALUES ('Cortina de Ar'),('Controle'),('Flauta'),('Refinet'),('Kit Junta')) v(trecho)
ON CONFLICT DO NOTHING;
INSERT INTO acoes(codigo,nome,descricao,ativo)
VALUES ('LOGISTICA_CONFIGURAR_EXCECOES_SERIE','Gerenciar exceções de número de série','Configurar trechos de descrição de produtos identificados somente por EPC.',TRUE)
ON CONFLICT(codigo) DO NOTHING;
INSERT INTO menus(modulo_id,codigo,nome,rota,icone,ordem,ativo)
SELECT id,'LOGISTICA_CONFIGURAR_EXCECOES_SERIE','Exceções de número de série','/Logistica/ExcecoesSerie','Settings',114,TRUE
FROM modulos WHERE codigo='LOGISTICA' ON CONFLICT(codigo) DO NOTHING;
COMMIT;
