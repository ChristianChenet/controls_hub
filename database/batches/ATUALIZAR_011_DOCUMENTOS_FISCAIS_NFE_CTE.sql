-- ATUALIZAR_011_DOCUMENTOS_FISCAIS_NFE_CTE.sql
-- Versao robusta/idempotente.
-- Objetivo:
--   1) Garantir tabelas separadas de NF-e e CT-e.
--   2) Migrar dados legados somente se as colunas antigas existirem.
--   3) Nao quebrar quando a base ja estiver no modelo novo.

CREATE TABLE IF NOT EXISTS cotacoes_frete_notas_fiscais (
  empresa_id BIGINT NOT NULL,
  tipo_documento VARCHAR(50) NOT NULL,
  numero_documento VARCHAR(100) NOT NULL,
  codigo_chave VARCHAR(200) NOT NULL,
  numero_nfe VARCHAR(100) NOT NULL,
  chave_nfe VARCHAR(200) NOT NULL DEFAULT '',
  data_nfe TIMESTAMPTZ NULL,
  finalidade_nfe VARCHAR(50) NULL,
  valorfrete_nfe NUMERIC(18, 4) NULL,
  alterado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (
    empresa_id,
    tipo_documento,
    numero_documento,
    codigo_chave,
    numero_nfe,
    chave_nfe
  )
);

CREATE TABLE IF NOT EXISTS cotacoes_frete_ctes (
  empresa_id BIGINT NOT NULL,
  tipo_documento VARCHAR(50) NOT NULL,
  numero_documento VARCHAR(100) NOT NULL,
  codigo_chave VARCHAR(200) NOT NULL,
  numero_cte VARCHAR(100) NOT NULL,
  chave_cte VARCHAR(200) NOT NULL DEFAULT '',
  data_cte TIMESTAMPTZ NULL,
  finalidade_cte VARCHAR(50) NULL,
  valorfrete_cte NUMERIC(18, 4) NULL,
  alterado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (
    empresa_id,
    tipo_documento,
    numero_documento,
    codigo_chave,
    numero_cte,
    chave_cte
  )
);

ALTER TABLE cotacoes_frete_notas_fiscais
  ADD COLUMN IF NOT EXISTS alterado_em TIMESTAMPTZ NOT NULL DEFAULT NOW();

ALTER TABLE cotacoes_frete_ctes
  ADD COLUMN IF NOT EXISTS alterado_em TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE INDEX IF NOT EXISTS idx_cotacoes_frete_nfes_chave_operacional
ON cotacoes_frete_notas_fiscais (
  empresa_id,
  tipo_documento,
  numero_documento,
  codigo_chave
);

CREATE INDEX IF NOT EXISTS idx_cotacoes_frete_ctes_chave_operacional
ON cotacoes_frete_ctes (
  empresa_id,
  tipo_documento,
  numero_documento,
  codigo_chave
);

DO $$
DECLARE
  v_sql TEXT;
  v_data_nfe_expr TEXT;
  v_valor_nfe_expr TEXT;
  v_alterado_expr TEXT;
  v_chave_nfe_expr TEXT;
BEGIN
  IF to_regclass('public.cotacoes_frete') IS NULL THEN
    RAISE NOTICE 'Tabela cotacoes_frete nao existe. Migracao 011 ignorada.';
    RETURN;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'cotacoes_frete'
      AND column_name = 'numero_nfe_faturada'
  ) THEN
    v_chave_nfe_expr := CASE
      WHEN EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'cotacoes_frete'
          AND column_name = 'chave_nfe'
      )
      THEN 'COALESCE(c.chave_nfe::TEXT, '''')'
      ELSE ''''''
    END;

    v_data_nfe_expr := CASE
      WHEN EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'cotacoes_frete'
          AND column_name = 'faturado_em'
      )
      THEN 'c.faturado_em'
      ELSE 'NULL::TIMESTAMPTZ'
    END;

    v_valor_nfe_expr := CASE
      WHEN EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'cotacoes_frete'
          AND column_name = 'valor_frete_venda'
      )
      THEN 'c.valor_frete_venda'
      WHEN EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'cotacoes_frete'
          AND column_name = 'valor_solicitado'
      )
      THEN 'c.valor_solicitado'
      ELSE 'NULL::NUMERIC'
    END;

    v_alterado_expr := CASE
      WHEN EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'cotacoes_frete'
          AND column_name = 'alterado_em'
      )
      THEN 'COALESCE(c.alterado_em, c.criado_em, NOW())'
      WHEN EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'cotacoes_frete'
          AND column_name = 'atualizado_em'
      )
      THEN 'COALESCE(c.atualizado_em, c.criado_em, NOW())'
      WHEN EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'cotacoes_frete'
          AND column_name = 'criado_em'
      )
      THEN 'COALESCE(c.criado_em, NOW())'
      ELSE 'NOW()'
    END;

    v_sql := FORMAT($SQL$
      INSERT INTO cotacoes_frete_notas_fiscais (
        empresa_id,
        tipo_documento,
        numero_documento,
        codigo_chave,
        numero_nfe,
        chave_nfe,
        data_nfe,
        finalidade_nfe,
        valorfrete_nfe,
        alterado_em
      )
      SELECT
        c.empresa_id,
        c.tipo_documento,
        c.numero_documento,
        c.codigo_chave,
        c.numero_nfe_faturada::TEXT,
        %s,
        %s,
        'REVENDA',
        %s,
        %s
      FROM cotacoes_frete c
      WHERE c.numero_nfe_faturada IS NOT NULL
        AND NOT EXISTS (
          SELECT 1
          FROM cotacoes_frete_notas_fiscais nf
          WHERE nf.empresa_id = c.empresa_id
            AND nf.tipo_documento = c.tipo_documento
            AND nf.numero_documento = c.numero_documento
            AND nf.codigo_chave = c.codigo_chave
            AND nf.numero_nfe = c.numero_nfe_faturada::TEXT
            AND nf.chave_nfe = %s
        )
    $SQL$, v_chave_nfe_expr, v_data_nfe_expr, v_valor_nfe_expr, v_alterado_expr, v_chave_nfe_expr);

    EXECUTE v_sql;
  ELSE
    RAISE NOTICE 'Coluna cotacoes_frete.numero_nfe_faturada nao existe. Migracao legado NF-e ignorada.';
  END IF;
END $$;

DO $$
DECLARE
  v_sql TEXT;
  v_data_cte_expr TEXT;
  v_valor_cte_expr TEXT;
  v_alterado_expr TEXT;
  v_chave_cte_expr TEXT;
BEGIN
  IF to_regclass('public.cotacoes_frete') IS NULL THEN
    RAISE NOTICE 'Tabela cotacoes_frete nao existe. Migracao 011 CT-e ignorada.';
    RETURN;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'cotacoes_frete'
      AND column_name = 'numero_cte'
  ) THEN
    v_chave_cte_expr := CASE
      WHEN EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'cotacoes_frete'
          AND column_name = 'chave_cte'
      )
      THEN 'COALESCE(c.chave_cte::TEXT, '''')'
      ELSE ''''''
    END;

    v_data_cte_expr := CASE
      WHEN EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'cotacoes_frete'
          AND column_name = 'cte_recebido_em'
      )
      THEN 'c.cte_recebido_em'
      WHEN EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'cotacoes_frete'
          AND column_name = 'data_cte'
      )
      THEN 'c.data_cte'
      ELSE 'NULL::TIMESTAMPTZ'
    END;

    v_valor_cte_expr := CASE
      WHEN EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'cotacoes_frete'
          AND column_name = 'valor_frete_cte'
      )
      THEN 'c.valor_frete_cte'
      WHEN EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'cotacoes_frete'
          AND column_name = 'valor_frete_final'
      )
      THEN 'c.valor_frete_final'
      ELSE 'NULL::NUMERIC'
    END;

    v_alterado_expr := CASE
      WHEN EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'cotacoes_frete'
          AND column_name = 'alterado_em'
      )
      THEN 'COALESCE(c.alterado_em, c.criado_em, NOW())'
      WHEN EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'cotacoes_frete'
          AND column_name = 'atualizado_em'
      )
      THEN 'COALESCE(c.atualizado_em, c.criado_em, NOW())'
      WHEN EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'cotacoes_frete'
          AND column_name = 'criado_em'
      )
      THEN 'COALESCE(c.criado_em, NOW())'
      ELSE 'NOW()'
    END;

    v_sql := FORMAT($SQL$
      INSERT INTO cotacoes_frete_ctes (
        empresa_id,
        tipo_documento,
        numero_documento,
        codigo_chave,
        numero_cte,
        chave_cte,
        data_cte,
        finalidade_cte,
        valorfrete_cte,
        alterado_em
      )
      SELECT
        c.empresa_id,
        c.tipo_documento,
        c.numero_documento,
        c.codigo_chave,
        c.numero_cte::TEXT,
        %s,
        %s,
        'ENTREGA',
        %s,
        %s
      FROM cotacoes_frete c
      WHERE c.numero_cte IS NOT NULL
        AND NOT EXISTS (
          SELECT 1
          FROM cotacoes_frete_ctes ct
          WHERE ct.empresa_id = c.empresa_id
            AND ct.tipo_documento = c.tipo_documento
            AND ct.numero_documento = c.numero_documento
            AND ct.codigo_chave = c.codigo_chave
            AND ct.numero_cte = c.numero_cte::TEXT
            AND ct.chave_cte = %s
        )
    $SQL$, v_chave_cte_expr, v_data_cte_expr, v_valor_cte_expr, v_alterado_expr, v_chave_cte_expr);

    EXECUTE v_sql;
  ELSE
    RAISE NOTICE 'Coluna cotacoes_frete.numero_cte nao existe. Migracao legado CT-e ignorada.';
  END IF;
END $$;
