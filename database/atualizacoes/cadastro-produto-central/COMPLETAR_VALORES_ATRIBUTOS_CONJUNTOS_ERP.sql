-- Garante um cadastro completo por Conjunto: todos os atributos mestres da planilha
-- ficam materializados no produto, preservando NULL quando a planilha não tem valor.
-- Escopo exclusivo do Cadastro de Produto Central.
BEGIN;

DELETE FROM atributos_valores av
USING produtos p
WHERE av.produto_id = p.id
  AND p.tipo_produto = 'CONJUNTO_ERP'
  AND p.origem = 'IMPORTACAO_PLANILHA_ERP';

INSERT INTO atributos_valores (produto_id, atributo_id, valor_texto, alterado_em)
SELECT
  p.id,
  a.id,
  NULLIF(er.dados ->> a.codigo, ''),
  NOW()
FROM produtos p
INNER JOIN pim_comparacao_registros er
  ON er.produto_id = p.id
 AND er.origem = 'ATRIBUTOS_ERP'
INNER JOIN atributos a
  ON a.empresa_id = p.empresa_id
 AND a.ativo = TRUE
WHERE p.tipo_produto = 'CONJUNTO_ERP'
  AND p.origem = 'IMPORTACAO_PLANILHA_ERP';

COMMIT;
