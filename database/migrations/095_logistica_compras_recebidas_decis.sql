CREATE TABLE IF NOT EXISTS logistica_compras_recebidas_decis (
 empresa_id bigint NOT NULL REFERENCES empresas(id),
 conexao_id bigint NOT NULL REFERENCES pim_conexoes_sqlserver(id),
 empresa_decis int NOT NULL,
 filial int NOT NULL,
 fornecedor int NOT NULL,
 numero bigint NOT NULL,
 serie text NOT NULL,
 romaneio int,
 recebido_em date,
 origem text NOT NULL CHECK (origem IN ('HUB','NOTA_CONFERIDA','ROMANEIO_FISCAL','ROMANEIO_LEGADO')),
 importado_em timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (empresa_id, conexao_id, empresa_decis, filial, fornecedor, numero, serie)
);
