ALTER TABLE transportadoras
  ADD COLUMN IF NOT EXISTS possui_deducao_redespacho BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS valor_deducao_redespacho NUMERIC(18, 4) NOT NULL DEFAULT 0;

ALTER TABLE cotacoes_frete_transportadoras
  ADD COLUMN IF NOT EXISTS valor_frete_transportadora NUMERIC(18, 2),
  ADD COLUMN IF NOT EXISTS valor_redespacho NUMERIC(18, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS valor_base_transportadora NUMERIC(18, 2);

COMMENT ON COLUMN transportadoras.valor_deducao_redespacho IS
  'Valor unitario da deducao de redespacho por metro cubico.';

COMMENT ON COLUMN cotacoes_frete_transportadoras.valor_frete_transportadora IS
  'Valor puro informado pela transportadora, sem o redespacho.';

COMMENT ON COLUMN cotacoes_frete_transportadoras.valor_redespacho IS
  'Valor de redespacho calculado no momento do envio: valor unitario x cubagem.';

COMMENT ON COLUMN cotacoes_frete_transportadoras.valor_base_transportadora IS
  'Valor automatico integral menos o redespacho, apresentado como base no link.';
