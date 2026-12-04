INSERT INTO acoes (codigo, nome, descricao, ativo)
VALUES ('FROTA_CONSULTAR_KM_COORDENADOR', 'Consultar KM da Coordenacao', 'Permite ao coordenador consultar apontamentos vinculados aos pedidos da sua coordenacao.', TRUE)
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
  AND a.codigo = 'FROTA_CONSULTAR_KM_COORDENADOR'
ON CONFLICT DO NOTHING;
