CREATE TABLE IF NOT EXISTS logistica_tipos_veiculo_transportadora(id BIGSERIAL PRIMARY KEY,empresa_id BIGINT NOT NULL,descricao VARCHAR(100) NOT NULL,ativo BOOLEAN NOT NULL DEFAULT TRUE,criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),criado_por_usuario_id BIGINT);
CREATE UNIQUE INDEX IF NOT EXISTS ux_tipos_veiculo_transportadora ON logistica_tipos_veiculo_transportadora(empresa_id,lower(descricao));
ALTER TABLE logistica_cargas ADD COLUMN IF NOT EXISTS tipo_veiculo_transportadora_id BIGINT REFERENCES logistica_tipos_veiculo_transportadora(id);
ALTER TABLE logistica_tipos_veiculo_transportadora ADD COLUMN IF NOT EXISTS capacidade_m3 NUMERIC(12,3);
INSERT INTO logistica_tipos_veiculo_transportadora(empresa_id,descricao,capacidade_m3,criado_por_usuario_id) VALUES(1,'Carreta MF10',67.000,1) ON CONFLICT(empresa_id,lower(descricao)) DO UPDATE SET capacidade_m3=COALESCE(logistica_tipos_veiculo_transportadora.capacidade_m3,67.000);
UPDATE logistica_cargas C SET tipo_veiculo_transportadora_id=T.id,alterado_em=NOW(),alterado_por_usuario_id=1 FROM logistica_tipos_veiculo_transportadora T WHERE C.id=161 AND C.empresa_id=1 AND C.carga_transportadora AND NOT C.encerrada AND NOT C.excluido AND C.tipo_veiculo_transportadora_id IS NULL AND T.empresa_id=C.empresa_id AND lower(T.descricao)='carreta mf10';

ALTER TABLE frota_veiculos ADD COLUMN IF NOT EXISTS capacidade_expedicao_m3 NUMERIC(12,3);
