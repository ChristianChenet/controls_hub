ALTER TABLE logistica_notas_fiscais
  ADD COLUMN IF NOT EXISTS transportadora_id BIGINT REFERENCES transportadoras(id),
  ADD COLUMN IF NOT EXISTS transportadora_codigo VARCHAR(80),
  ADD COLUMN IF NOT EXISTS transportadora_nome VARCHAR(180);

CREATE TABLE IF NOT EXISTS logistica_edis_transportadora (
  id BIGSERIAL PRIMARY KEY,
  empresa_id BIGINT NOT NULL REFERENCES empresas(id),
  numero_edi BIGINT NOT NULL,
  transportadora_id BIGINT REFERENCES transportadoras(id),
  transportadora_codigo VARCHAR(80),
  transportadora_nome VARCHAR(180),
  status VARCHAR(40) NOT NULL DEFAULT 'GERADO',
  origem VARCHAR(40) NOT NULL DEFAULT 'CARGA',
  observacao TEXT,
  criado_em TIMESTAMPTZ DEFAULT NOW(),
  criado_por_usuario_id BIGINT REFERENCES usuarios(id),
  alterado_em TIMESTAMPTZ,
  alterado_por_usuario_id BIGINT REFERENCES usuarios(id),
  excluido BOOLEAN DEFAULT FALSE,
  excluido_em TIMESTAMPTZ,
  excluido_por_usuario_id BIGINT REFERENCES usuarios(id),
  CONSTRAINT logistica_edis_transportadora_empresa_numero UNIQUE (empresa_id, numero_edi)
);

CREATE TABLE IF NOT EXISTS logistica_edi_notas (
  id BIGSERIAL PRIMARY KEY,
  edi_id BIGINT NOT NULL REFERENCES logistica_edis_transportadora(id),
  carga_id BIGINT REFERENCES logistica_cargas(id),
  nota_id BIGINT NOT NULL REFERENCES logistica_notas_fiscais(id),
  origem VARCHAR(40) NOT NULL DEFAULT 'AUTOMATICO',
  ativo BOOLEAN DEFAULT TRUE,
  criado_em TIMESTAMPTZ DEFAULT NOW(),
  criado_por_usuario_id BIGINT REFERENCES usuarios(id),
  alterado_em TIMESTAMPTZ,
  alterado_por_usuario_id BIGINT REFERENCES usuarios(id),
  excluido BOOLEAN DEFAULT FALSE,
  excluido_em TIMESTAMPTZ,
  excluido_por_usuario_id BIGINT REFERENCES usuarios(id),
  CONSTRAINT logistica_edi_notas_unico UNIQUE (edi_id, nota_id)
);

CREATE INDEX IF NOT EXISTS idx_logistica_edi_notas_nota ON logistica_edi_notas(nota_id);
CREATE INDEX IF NOT EXISTS idx_logistica_edi_notas_carga ON logistica_edi_notas(carga_id);
CREATE INDEX IF NOT EXISTS idx_logistica_edis_transportadora_empresa ON logistica_edis_transportadora(empresa_id, excluido, criado_em);
