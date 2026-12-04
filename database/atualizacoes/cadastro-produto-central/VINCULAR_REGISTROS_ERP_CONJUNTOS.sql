-- Corrige o vínculo dos registros ERP usando o ITEM/SKU Cj como chave primária.
-- O Modelo permanece a chave normalizada de comparação, mas não é usado para
-- escolher o produto quando existem modelos iguais em vários Conjuntos.
-- Escopo exclusivo do Cadastro de Produto Central.
BEGIN;

UPDATE pim_comparacao_registros r
SET produto_id = p.id,
    alterado_em = NOW()
FROM produtos p
WHERE r.origem = 'ATRIBUTOS_ERP'
  AND p.tipo_produto = 'CONJUNTO_ERP'
  AND p.origem = 'IMPORTACAO_PLANILHA_ERP'
  AND p.excluido = FALSE
  AND p.codigo_erp_decis IS NOT NULL
  AND r.dados ->> 'SKU_CJ' = p.codigo_erp_decis::TEXT;

COMMIT;
