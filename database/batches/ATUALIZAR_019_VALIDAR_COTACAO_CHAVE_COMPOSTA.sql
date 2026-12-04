-- PATCH 019 - VALIDACAO DE ESTRUTURA PARA COTACAO COM CHAVE COMPOSTA
-- Este batch nao recria tabelas. Apenas valida colunas obrigatorias para evitar erro silencioso.

DO $$
BEGIN
  IF TO_REGCLASS('public.cotacoes_frete') IS NULL THEN
    RAISE EXCEPTION 'Tabela cotacoes_frete nao encontrada.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'cotacoes_frete'
      AND column_name IN ('empresa_id', 'tipo_documento', 'numero_documento', 'codigo_chave')
    GROUP BY table_name
    HAVING COUNT(*) = 4
  ) THEN
    RAISE EXCEPTION 'Tabela cotacoes_frete ainda nao esta no padrao de chave composta.';
  END IF;

  RAISE NOTICE 'PATCH 019 validado: cotacoes_frete possui chave operacional.';
END $$;
