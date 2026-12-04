INSERT INTO acoes (codigo, nome, descricao, ativo)
VALUES
  ('FROTA_VISUALIZAR_DASHBOARD', 'Visualizar Dashboard Frota', 'Permite visualizar o dashboard do modulo Frota.', TRUE),
  ('FROTA_CONSULTAR_CADASTROS', 'Consultar Cadastros Frota', 'Permite consultar os cadastros administrativos do modulo Frota.', TRUE),
  ('FROTA_CONSULTAR_PEDIDOS_KM', 'Consultar Pedidos de KM', 'Permite consultar a tela de pedidos de venda usada no apontamento de KM.', TRUE)
ON CONFLICT (codigo) DO UPDATE SET
  nome = EXCLUDED.nome,
  descricao = EXCLUDED.descricao,
  ativo = TRUE;

INSERT INTO perfis_permissoes (perfil_id, empresa_id, modulo_id, acao_id, permitido)
SELECT p.id, e.id, m.id, a.id, TRUE
FROM perfis p
CROSS JOIN empresas e
CROSS JOIN modulos m
CROSS JOIN acoes a
WHERE p.administrador = TRUE
  AND m.codigo IN ('FROTA', 'KM_MOBILE')
  AND a.codigo IN ('FROTA_VISUALIZAR_DASHBOARD', 'FROTA_CONSULTAR_CADASTROS', 'FROTA_CONSULTAR_PEDIDOS_KM')
ON CONFLICT DO NOTHING;
