-- Reativa perfis que foram salvos novamente pelo mesmo codigo.
-- Sem isso, um perfil recriado podia continuar invisivel por estar marcado como excluido.

UPDATE perfis
SET excluido = FALSE,
    excluido_em = NULL,
    excluido_por_usuario_id = NULL,
    alterado_em = NOW()
WHERE codigo = 'COMERCIAL'
  AND excluido = TRUE;
