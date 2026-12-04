-- ATUALIZAR_025_COMPATIBILIDADE_LISTAGEM_COTACAO.sql
-- Garante indices da listagem de cotacoes por chave operacional.
CREATE INDEX IF NOT EXISTS IDX_COTACOES_FRETE_LISTAGEM_EMPRESA
ON cotacoes_frete (
  empresa_id,
  situacao_pedido,
  data_documento,
  alterado_em
);

CREATE INDEX IF NOT EXISTS IDX_COTACOES_FRETE_NFES_CHAVE
ON cotacoes_frete_notas_fiscais (
  empresa_id,
  tipo_documento,
  numero_documento,
  codigo_chave
);

CREATE INDEX IF NOT EXISTS IDX_COTACOES_FRETE_CTES_CHAVE
ON cotacoes_frete_ctes (
  empresa_id,
  tipo_documento,
  numero_documento,
  codigo_chave
);
