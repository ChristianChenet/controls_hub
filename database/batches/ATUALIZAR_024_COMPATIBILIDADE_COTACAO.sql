-- ATUALIZAR_024_COMPATIBILIDADE_COTACAO.sql
-- Correção PATCH 027
-- Objetivo:
-- 1) Corrigir erro "referência inválida para tabela c na cláusula FROM".
-- 2) Garantir colunas legadas de compatibilidade sem apagar dados.
-- 3) Preencher campos legados usando NF-e/CT-e das tabelas novas.

DO $$
BEGIN
  ALTER TABLE IF EXISTS cotacoes_frete
    ADD COLUMN IF NOT EXISTS numero_nfe_faturada VARCHAR(60);

  ALTER TABLE IF EXISTS cotacoes_frete
    ADD COLUMN IF NOT EXISTS chave_nfe VARCHAR(80);

  ALTER TABLE IF EXISTS cotacoes_frete
    ADD COLUMN IF NOT EXISTS faturado_em TIMESTAMPTZ;

  ALTER TABLE IF EXISTS cotacoes_frete
    ADD COLUMN IF NOT EXISTS numero_cte VARCHAR(60);

  ALTER TABLE IF EXISTS cotacoes_frete
    ADD COLUMN IF NOT EXISTS chave_cte VARCHAR(80);

  ALTER TABLE IF EXISTS cotacoes_frete
    ADD COLUMN IF NOT EXISTS cte_recebido_em TIMESTAMPTZ;

  ALTER TABLE IF EXISTS cotacoes_frete
    ADD COLUMN IF NOT EXISTS valor_frete_cte NUMERIC(15, 2);

  ALTER TABLE IF EXISTS cotacoes_frete
    ADD COLUMN IF NOT EXISTS valor_frete_venda NUMERIC(15, 2);

  -- Compatibilidade temporária para fontes ainda legados.
  ALTER TABLE IF EXISTS cotacoes_frete
    ADD COLUMN IF NOT EXISTS id BIGSERIAL;
END $$;

-- Preenche campos legados da NF-e usando subquery materializada.
WITH primeira_nfe AS (
  SELECT DISTINCT ON (
    n.empresa_id,
    n.tipo_documento,
    n.numero_documento,
    n.codigo_chave
  )
    n.empresa_id,
    n.tipo_documento,
    n.numero_documento,
    n.codigo_chave,
    n.numero_nfe,
    n.chave_nfe,
    n.data_nfe,
    n.valorfrete_nfe
  FROM cotacoes_frete_notas_fiscais n
  ORDER BY
    n.empresa_id,
    n.tipo_documento,
    n.numero_documento,
    n.codigo_chave,
    n.data_nfe DESC NULLS LAST,
    n.alterado_em DESC NULLS LAST,
    n.numero_nfe
)
UPDATE cotacoes_frete c
SET
  numero_nfe_faturada = COALESCE(c.numero_nfe_faturada, primeira_nfe.numero_nfe),
  chave_nfe = COALESCE(c.chave_nfe, primeira_nfe.chave_nfe),
  faturado_em = COALESCE(c.faturado_em, primeira_nfe.data_nfe),
  valor_frete_venda = COALESCE(
    c.valor_frete_venda,
    primeira_nfe.valorfrete_nfe,
    c.valor_solicitado,
    c.valor_frete_pedido,
    c.valor_frete_final,
    0
  )
FROM primeira_nfe
WHERE primeira_nfe.empresa_id = c.empresa_id
  AND primeira_nfe.tipo_documento = c.tipo_documento
  AND primeira_nfe.numero_documento = c.numero_documento
  AND primeira_nfe.codigo_chave = c.codigo_chave
  AND (
    c.numero_nfe_faturada IS NULL
    OR c.chave_nfe IS NULL
    OR c.faturado_em IS NULL
    OR c.valor_frete_venda IS NULL
  );

-- Preenche campos legados do CT-e usando subquery materializada.
WITH primeiro_cte AS (
  SELECT DISTINCT ON (
    t.empresa_id,
    t.tipo_documento,
    t.numero_documento,
    t.codigo_chave
  )
    t.empresa_id,
    t.tipo_documento,
    t.numero_documento,
    t.codigo_chave,
    t.numero_cte,
    t.chave_cte,
    t.data_cte,
    t.valorfrete_cte
  FROM cotacoes_frete_ctes t
  ORDER BY
    t.empresa_id,
    t.tipo_documento,
    t.numero_documento,
    t.codigo_chave,
    t.data_cte DESC NULLS LAST,
    t.alterado_em DESC NULLS LAST,
    t.numero_cte
)
UPDATE cotacoes_frete c
SET
  numero_cte = COALESCE(c.numero_cte, primeiro_cte.numero_cte),
  chave_cte = COALESCE(c.chave_cte, primeiro_cte.chave_cte),
  cte_recebido_em = COALESCE(c.cte_recebido_em, primeiro_cte.data_cte),
  valor_frete_cte = COALESCE(c.valor_frete_cte, primeiro_cte.valorfrete_cte)
FROM primeiro_cte
WHERE primeiro_cte.empresa_id = c.empresa_id
  AND primeiro_cte.tipo_documento = c.tipo_documento
  AND primeiro_cte.numero_documento = c.numero_documento
  AND primeiro_cte.codigo_chave = c.codigo_chave
  AND (
    c.numero_cte IS NULL
    OR c.chave_cte IS NULL
    OR c.cte_recebido_em IS NULL
    OR c.valor_frete_cte IS NULL
  );

UPDATE cotacoes_frete
SET valor_frete_venda = COALESCE(valor_frete_venda, valor_solicitado, valor_frete_pedido, valor_frete_final, 0)
WHERE valor_frete_venda IS NULL;

CREATE INDEX IF NOT EXISTS idx_cotacoes_frete_chave_operacional_024
ON cotacoes_frete (
  empresa_id,
  tipo_documento,
  numero_documento,
  codigo_chave
);

CREATE INDEX IF NOT EXISTS idx_cotacoes_frete_nfe_cte_024
ON cotacoes_frete (
  empresa_id,
  numero_nfe_faturada,
  numero_cte
);

DO $$
BEGIN
  RAISE NOTICE 'PATCH 024 corrigido pelo PATCH 027 aplicado com sucesso.';
END $$;
