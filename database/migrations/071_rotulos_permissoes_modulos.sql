-- Padroniza nomes exibidos na tela de Permissoes sem alterar codigos internos.

UPDATE menus
SET nome = 'Permissões'
WHERE codigo IN ('BI_MATRIZ_PERMISSOES')
   OR nome = 'Matriz de Permissões';

UPDATE telas
SET nome = 'Permissões'
WHERE codigo IN ('BI_MATRIZ_PERMISSOES_TELA')
   OR nome = 'Matriz de Permissões';

UPDATE modulos
SET nome = 'Cadastro Centralizado'
WHERE codigo = 'CADASTRO_PRODUTO_CENTRAL';

UPDATE modulos
SET nome = 'KM - Mobile'
WHERE codigo = 'KM_MOBILE';

UPDATE modulos
SET nome = 'Transportadora'
WHERE codigo = 'PUBLICO_TRANSPORTADORA'
   OR UPPER(nome) IN ('PUBLICO TRANSPORTADORA', 'PÚBLICO TRANSPORTADORA');
