-- PATCH 018
-- Correcoes de diagnostico e compatibilidade para ambientes que ainda executam consultas antigas.
-- Este batch nao recria tabelas. Ele apenas adiciona coluna de compatibilidade quando ainda houver codigo antigo referenciando o campo.

ALTER TABLE IF EXISTS cotacoes_frete
  ADD COLUMN IF NOT EXISTS valor_frete_venda NUMERIC(15, 2);

UPDATE cotacoes_frete
SET valor_frete_venda = COALESCE(valor_frete_venda, valor_frete_pedido, valor_solicitado, valor_frete_final, 0)
WHERE valor_frete_venda IS NULL;

SELECT 'PATCH 018 APLICADO - ERROS DETALHADOS E COMPATIBILIDADE VALOR_FRETE_VENDA' AS status;
