CREATE TABLE IF NOT EXISTS logistica_produtos_sem_serie (
 id bigserial PRIMARY KEY,
 empresa_id bigint NOT NULL REFERENCES empresas(id),
 conexao_id bigint NOT NULL REFERENCES pim_conexoes_sqlserver(id),
 empresa_decis integer NOT NULL,
 codigo_produto integer NOT NULL CHECK (codigo_produto>0),
 descricao text NOT NULL,
 referencia text,
 cadastrado_por bigint REFERENCES usuarios(id),
 cadastrado_em timestamptz NOT NULL DEFAULT now(),
 UNIQUE (empresa_id,conexao_id,empresa_decis,codigo_produto)
);
CREATE TABLE IF NOT EXISTS logistica_produtos_sem_serie_cargas (
 empresa_id bigint NOT NULL REFERENCES empresas(id),
 conexao_id bigint NOT NULL REFERENCES pim_conexoes_sqlserver(id),
 empresa_decis integer NOT NULL,
 carregado_em timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (empresa_id,conexao_id,empresa_decis)
);
UPDATE acoes SET descricao='Adicionar e remover produtos identificados apenas pelo EPC nas rotinas que exigem número de série.'
 WHERE codigo='LOGISTICA_CONFIGURAR_EXCECOES_SERIE';
