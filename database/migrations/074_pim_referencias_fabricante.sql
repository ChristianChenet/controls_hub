BEGIN;

UPDATE atributos
SET nome_exibido = CASE codigo
  WHEN 'CODIGO_FABRICANTE_UE' THEN 'Referência do Fabricante para Unidade Externa'
  WHEN 'CODIGO_FABRICANTE_PAINEL_UI' THEN 'Referência do Fabricante do Painel da Unidade Interna'
END
WHERE codigo IN ('CODIGO_FABRICANTE_UE', 'CODIGO_FABRICANTE_PAINEL_UI');

UPDATE pim_comparacao_atributos
SET nome = CASE codigo
  WHEN 'CODIGO_FABRICANTE_UE' THEN 'Referência do Fabricante para Unidade Externa'
  WHEN 'CODIGO_FABRICANTE_PAINEL_UI' THEN 'Referência do Fabricante do Painel da Unidade Interna'
END
WHERE codigo IN ('CODIGO_FABRICANTE_UE', 'CODIGO_FABRICANTE_PAINEL_UI');

COMMIT;
