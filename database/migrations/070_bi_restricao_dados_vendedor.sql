-- Permissao para limitar visualizacoes do Business Intelligence aos dados do vendedor
-- vinculado ao usuario no cadastro Motorista / Pessoa.

INSERT INTO acoes (codigo, nome, descricao, ativo)
VALUES
  (
    'BI_VISUALIZAR_SOMENTE_PROPRIOS_DADOS',
    'BI - Visualizar somente próprios dados',
    'Limita dashboards e Contas a Receber aos dados do vendedor vinculado ao usuário no cadastro Motorista / Pessoa.',
    TRUE
  ),
  (
    'BI_VISUALIZAR_CONTAS_RECEBER',
    'BI - Visualizar Contas a Receber',
    'Permite acessar somente a tela Financeiro > Contas a Receber dentro do Business Intelligence.',
    TRUE
  )
ON CONFLICT (codigo) DO UPDATE SET
  nome = EXCLUDED.nome,
  descricao = EXCLUDED.descricao,
  ativo = TRUE;

INSERT INTO menus (modulo_id, codigo, nome, rota, icone, ordem, ativo)
SELECT m.id, item.codigo, item.nome, item.rota, item.icone, item.ordem, TRUE
FROM modulos m
CROSS JOIN (
  VALUES
    ('BI_DEPARTAMENTOS', 'Departamento', '/Business_Intelligence/Cadastros_Auxiliares/Departamento', 'Layers', 60),
    ('BI_MOTORISTAS_PESSOAS', 'Motorista / Pessoa', '/Business_Intelligence/Cadastros_Auxiliares/Motorista_Pessoa', 'Users', 70),
    ('BI_CONTAS_RECEBER', 'Contas a Receber', '/Business_Intelligence/Financeiro/Contas_a_Receber', 'WalletCards', 80),
    ('BI_USUARIOS', 'Usuários', '/Business_Intelligence/Usuarios', 'Users', 90),
    ('BI_PERFIS_DIREITOS', 'Perfis e Direitos', '/Business_Intelligence/Perfis_Direitos', 'ShieldCheck', 100),
    ('BI_MATRIZ_PERMISSOES', 'Permissões', '/Business_Intelligence/Matriz_Permissoes', 'ShieldCheck', 110)
) AS item(codigo, nome, rota, icone, ordem)
WHERE m.codigo = 'BUSINESS_INTELLIGENCE'
ON CONFLICT (codigo) DO UPDATE SET nome = EXCLUDED.nome, rota = EXCLUDED.rota, icone = EXCLUDED.icone, ordem = EXCLUDED.ordem, ativo = TRUE;

INSERT INTO telas (modulo_id, menu_id, codigo, nome, rota, arquivo_fonte, componentes_principais, endpoints_usados, tabelas_principais, rotinas_relacionadas, ativo)
SELECT m.id, me.id, me.codigo || '_TELA', me.nome, me.rota, 'apps/frontend/src/modulos/business_intelligence/BusinessIntelligence.tsx',
  'BusinessIntelligence, cadastros auxiliares, financeiro e administracao compartilhada',
  '/api/business-intelligence/*, /api/admin/*',
  'bi_dashboards, frota_motoristas, frota_departamentos, financeiro_receber, usuarios, perfis, perfis_permissoes',
  'repositorioBusinessIntelligence, repositorioFrota, repositorioAdministracao', TRUE
FROM modulos m
INNER JOIN menus me ON me.modulo_id = m.id
WHERE m.codigo = 'BUSINESS_INTELLIGENCE'
  AND me.codigo IN ('BI_DEPARTAMENTOS', 'BI_MOTORISTAS_PESSOAS', 'BI_CONTAS_RECEBER', 'BI_USUARIOS', 'BI_PERFIS_DIREITOS', 'BI_MATRIZ_PERMISSOES')
ON CONFLICT (codigo) DO UPDATE SET nome = EXCLUDED.nome, rota = EXCLUDED.rota, ativo = TRUE;

INSERT INTO perfis_permissoes (perfil_id, empresa_id, modulo_id, acao_id, permitido)
SELECT p.id, e.id, m.id, a.id, TRUE
FROM perfis p
CROSS JOIN empresas e
CROSS JOIN modulos m
CROSS JOIN acoes a
WHERE p.codigo = 'ADMINISTRADOR_GERAL'
  AND m.codigo = 'BUSINESS_INTELLIGENCE'
  AND a.codigo IN ('BI_VISUALIZAR_CONTAS_RECEBER', 'BI_VISUALIZAR_SOMENTE_PROPRIOS_DADOS')
  AND NOT EXISTS (
    SELECT 1 FROM perfis_permissoes pp
    WHERE pp.perfil_id = p.id AND pp.empresa_id = e.id AND pp.modulo_id = m.id AND pp.acao_id = a.id
  );

CREATE INDEX IF NOT EXISTS idx_frota_motoristas_usuario_bi
  ON frota_motoristas (usuario_id)
  WHERE excluido = FALSE;

CREATE INDEX IF NOT EXISTS idx_financeiro_receber_vendedor1_bi
  ON financeiro_receber (empresa_id, vendedor1_id);

CREATE INDEX IF NOT EXISTS idx_financeiro_receber_vendedor2_bi
  ON financeiro_receber (empresa_id, vendedor2_id);
