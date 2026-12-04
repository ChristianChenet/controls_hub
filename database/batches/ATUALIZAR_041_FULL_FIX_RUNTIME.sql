
-- ATUALIZAR_041_FULL_FIX_RUNTIME.sql
-- Ajustes de compatibilidade operacional para chave composta sem quebrar código legado.
-- Mantém a chave operacional como padrão, mas adiciona colunas técnicas de apoio
-- utilizadas pelo backend para envio, tokens e rastreabilidade.


-- Fonte da tela / documentação operacional
-- Versão robusta para tabelas TELAS legadas com MODULO_ID obrigatório.

CREATE TABLE IF NOT EXISTS public.telas (
  id BIGSERIAL PRIMARY KEY,
  codigo VARCHAR(120) NOT NULL
);

ALTER TABLE public.telas
  ADD COLUMN IF NOT EXISTS nome VARCHAR(180);

ALTER TABLE public.telas
  ADD COLUMN IF NOT EXISTS rota VARCHAR(220);

ALTER TABLE public.telas
  ADD COLUMN IF NOT EXISTS arquivo_fonte TEXT;

ALTER TABLE public.telas
  ADD COLUMN IF NOT EXISTS componentes_principais TEXT;

ALTER TABLE public.telas
  ADD COLUMN IF NOT EXISTS endpoints_usados TEXT;

ALTER TABLE public.telas
  ADD COLUMN IF NOT EXISTS tabelas_principais TEXT;

ALTER TABLE public.telas
  ADD COLUMN IF NOT EXISTS rotinas_relacionadas TEXT;

ALTER TABLE public.telas
  ADD COLUMN IF NOT EXISTS ativo BOOLEAN DEFAULT TRUE;

ALTER TABLE public.telas
  ADD COLUMN IF NOT EXISTS criado_em TIMESTAMPTZ DEFAULT NOW();

ALTER TABLE public.telas
  ADD COLUMN IF NOT EXISTS alterado_em TIMESTAMPTZ DEFAULT NOW();

CREATE UNIQUE INDEX IF NOT EXISTS IDX_TELAS_CODIGO_UNQ
ON public.telas (codigo);

DO $$
DECLARE
  V_MODULO_ID BIGINT;
BEGIN
  IF TO_REGCLASS('public.modulos') IS NOT NULL THEN
    EXECUTE '
      INSERT INTO public.modulos (codigo, nome, ativo)
      VALUES (''COTACAO_FRETE'', ''Cotação de Frete'', TRUE)
      ON CONFLICT (codigo) DO UPDATE SET
        nome = EXCLUDED.nome,
        ativo = TRUE
      RETURNING id
    ' INTO V_MODULO_ID;
  ELSE
    V_MODULO_ID := 1;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = 'public'
      AND TABLE_NAME = 'telas'
      AND COLUMN_NAME = 'modulo_id'
  ) THEN
    EXECUTE FORMAT($SQL$
      INSERT INTO public.telas (
        modulo_id,
        codigo,
        nome,
        rota,
        arquivo_fonte,
        componentes_principais,
        endpoints_usados,
        tabelas_principais,
        rotinas_relacionadas,
        ativo,
        alterado_em
      )
      VALUES
        (
          %s,
          'DASHBOARD',
          'Dashboard',
          '/Dashboard',
          'apps/frontend/src/App.tsx | apps/frontend/src/servicos/api.ts | apps/backend/src/app.ts | apps/backend/src/modulos/cotacao_frete/repositorioCotacaoFrete.ts',
          'Dashboard, BotaoAtualizar, FonteDaTela',
          'GET /api/cotacao-frete/dashboard; GET /api/auth/sessao',
          'cotacoes_frete, cotacoes_frete_transportadoras, transportadoras, etapas_kanban',
          'obterIndicadoresCotacao',
          TRUE,
          NOW()
        ),
        (
          %s,
          'COTACAO_FRETE',
          'Cotações de Frete',
          '/Cotacao_Frete',
          'apps/frontend/src/App.tsx | apps/frontend/src/servicos/api.ts | apps/backend/src/app.ts | apps/backend/src/modulos/cotacao_frete/repositorioCotacaoFrete.ts',
          'CotacoesOperacional, TabelaOperacional, ComparativoFases, DetalhamentoCompletoCotacao, TabelaDocumentosFiscais',
          'GET /api/cotacao-frete/cotacoes; GET /api/cotacao-frete/cotacoes/:id; POST /api/cotacao-frete/cotacoes/:id/alterar-etapa; POST /api/cotacao-frete/cotacoes/:id/tokens',
          'cotacoes_frete, cotacoes_frete_itens, cotacoes_frete_transportadoras, cotacoes_frete_notas_fiscais, cotacoes_frete_ctes, cotacoes_frete_historicos, cotacoes_frete_timeline, cotacoes_frete_tokens',
          'listarCotacoesFrete, obterCotacaoFrete, registrarTimelineCotacao, escolherTransportadora, adicionarTransportadoraCotacao',
          TRUE,
          NOW()
        ),
        (
          %s,
          'COTACAO_FRETE_ENVIO_MASSA',
          'Envio em Massa',
          '/Cotacao_Frete/Envio_Massa',
          'apps/frontend/src/App.tsx | apps/frontend/src/servicos/api.ts | apps/backend/src/app.ts | apps/backend/src/modulos/cotacao_frete/repositorioEnvioMassa.ts',
          'EnvioMassaCotacoes',
          'GET /api/cotacao-frete/envio-massa/pedidos; POST /api/cotacao-frete/envio-massa/preparar; POST /api/cotacao-frete/envio-massa/enviar',
          'cotacoes_frete, cotacoes_frete_transportadoras, cotacoes_frete_envios, cotacoes_frete_envios_fornecedores, cotacoes_frete_envios_itens, cotacoes_frete_tokens',
          'listarPedidosAptosEnvioMassa, prepararEnvioMassa, criarEnvioCotacao, registrarFornecedorEnvio',
          TRUE,
          NOW()
        ),
        (
          %s,
          'COTACAO_FRETE_KANBAN',
          'Kanban de Cotações',
          '/Cotacao_Frete/Kanban',
          'apps/frontend/src/App.tsx | apps/frontend/src/servicos/api.ts | apps/backend/src/app.ts | apps/backend/src/modulos/cotacao_frete/repositorioCotacaoFrete.ts',
          'KanbanCotacoes',
          'GET /api/cotacao-frete/kanban; POST /api/cotacao-frete/cotacoes/:id/alterar-etapa',
          'cotacoes_frete, etapas_kanban, cotacoes_frete_transportadoras, cotacoes_frete_envios_fornecedores',
          'listarKanbanCotacao, alterarEtapaCotacao',
          TRUE,
          NOW()
        ),
        (
          %s,
          'CONFIGURACOES_EMAIL',
          'Configurações de E-mail',
          '/Configuracoes_Email',
          'apps/frontend/src/App.tsx | apps/frontend/src/servicos/api.ts | apps/backend/src/app.ts | apps/backend/src/modulos/administracao/repositorioEmailUsuario.ts | apps/backend/src/servicos/email.ts',
          'ConfiguracaoEmailUsuario, ConfiguracoesEmailAdmin',
          'GET/POST /api/usuarios/minha-configuracao-email; POST /api/usuarios/minha-configuracao-email/testar; GET/POST /api/admin/configuracoes-email; POST /api/admin/configuracoes-email/:id/testar',
          'usuarios_configuracoes_email, usuarios, empresas',
          'salvarConfiguracaoEmailUsuario, testarConfiguracaoEmail',
          TRUE,
          NOW()
        )
      ON CONFLICT (codigo) DO UPDATE SET
        modulo_id = COALESCE(public.telas.modulo_id, EXCLUDED.modulo_id),
        nome = EXCLUDED.nome,
        rota = EXCLUDED.rota,
        arquivo_fonte = EXCLUDED.arquivo_fonte,
        componentes_principais = EXCLUDED.componentes_principais,
        endpoints_usados = EXCLUDED.endpoints_usados,
        tabelas_principais = EXCLUDED.tabelas_principais,
        rotinas_relacionadas = EXCLUDED.rotinas_relacionadas,
        ativo = TRUE,
        alterado_em = NOW()
    $SQL$, V_MODULO_ID, V_MODULO_ID, V_MODULO_ID, V_MODULO_ID, V_MODULO_ID);
  ELSE
    INSERT INTO public.telas (
      codigo,
      nome,
      rota,
      arquivo_fonte,
      componentes_principais,
      endpoints_usados,
      tabelas_principais,
      rotinas_relacionadas,
      ativo,
      alterado_em
    )
    VALUES
      ('DASHBOARD', 'Dashboard', '/Dashboard', 'apps/frontend/src/App.tsx | apps/frontend/src/servicos/api.ts | apps/backend/src/app.ts | apps/backend/src/modulos/cotacao_frete/repositorioCotacaoFrete.ts', 'Dashboard, BotaoAtualizar, FonteDaTela', 'GET /api/cotacao-frete/dashboard; GET /api/auth/sessao', 'cotacoes_frete, cotacoes_frete_transportadoras, transportadoras, etapas_kanban', 'obterIndicadoresCotacao', TRUE, NOW()),
      ('COTACAO_FRETE', 'Cotações de Frete', '/Cotacao_Frete', 'apps/frontend/src/App.tsx | apps/frontend/src/servicos/api.ts | apps/backend/src/app.ts | apps/backend/src/modulos/cotacao_frete/repositorioCotacaoFrete.ts', 'CotacoesOperacional, TabelaOperacional, ComparativoFases, DetalhamentoCompletoCotacao, TabelaDocumentosFiscais', 'GET /api/cotacao-frete/cotacoes; GET /api/cotacao-frete/cotacoes/:id; POST /api/cotacao-frete/cotacoes/:id/alterar-etapa; POST /api/cotacao-frete/cotacoes/:id/tokens', 'cotacoes_frete, cotacoes_frete_itens, cotacoes_frete_transportadoras, cotacoes_frete_notas_fiscais, cotacoes_frete_ctes, cotacoes_frete_historicos, cotacoes_frete_timeline, cotacoes_frete_tokens', 'listarCotacoesFrete, obterCotacaoFrete, registrarTimelineCotacao, escolherTransportadora, adicionarTransportadoraCotacao', TRUE, NOW()),
      ('COTACAO_FRETE_ENVIO_MASSA', 'Envio em Massa', '/Cotacao_Frete/Envio_Massa', 'apps/frontend/src/App.tsx | apps/frontend/src/servicos/api.ts | apps/backend/src/app.ts | apps/backend/src/modulos/cotacao_frete/repositorioEnvioMassa.ts', 'EnvioMassaCotacoes', 'GET /api/cotacao-frete/envio-massa/pedidos; POST /api/cotacao-frete/envio-massa/preparar; POST /api/cotacao-frete/envio-massa/enviar', 'cotacoes_frete, cotacoes_frete_transportadoras, cotacoes_frete_envios, cotacoes_frete_envios_fornecedores, cotacoes_frete_envios_itens, cotacoes_frete_tokens', 'listarPedidosAptosEnvioMassa, prepararEnvioMassa, criarEnvioCotacao, registrarFornecedorEnvio', TRUE, NOW()),
      ('COTACAO_FRETE_KANBAN', 'Kanban de Cotações', '/Cotacao_Frete/Kanban', 'apps/frontend/src/App.tsx | apps/frontend/src/servicos/api.ts | apps/backend/src/app.ts | apps/backend/src/modulos/cotacao_frete/repositorioCotacaoFrete.ts', 'KanbanCotacoes', 'GET /api/cotacao-frete/kanban; POST /api/cotacao-frete/cotacoes/:id/alterar-etapa', 'cotacoes_frete, etapas_kanban, cotacoes_frete_transportadoras, cotacoes_frete_envios_fornecedores', 'listarKanbanCotacao, alterarEtapaCotacao', TRUE, NOW()),
      ('CONFIGURACOES_EMAIL', 'Configurações de E-mail', '/Configuracoes_Email', 'apps/frontend/src/App.tsx | apps/frontend/src/servicos/api.ts | apps/backend/src/app.ts | apps/backend/src/modulos/administracao/repositorioEmailUsuario.ts | apps/backend/src/servicos/email.ts', 'ConfiguracaoEmailUsuario, ConfiguracoesEmailAdmin', 'GET/POST /api/usuarios/minha-configuracao-email; POST /api/usuarios/minha-configuracao-email/testar; GET/POST /api/admin/configuracoes-email; POST /api/admin/configuracoes-email/:id/testar', 'usuarios_configuracoes_email, usuarios, empresas', 'salvarConfiguracaoEmailUsuario, testarConfiguracaoEmail', TRUE, NOW())
    ON CONFLICT (codigo) DO UPDATE SET
      nome = EXCLUDED.nome,
      rota = EXCLUDED.rota,
      arquivo_fonte = EXCLUDED.arquivo_fonte,
      componentes_principais = EXCLUDED.componentes_principais,
      endpoints_usados = EXCLUDED.endpoints_usados,
      tabelas_principais = EXCLUDED.tabelas_principais,
      rotinas_relacionadas = EXCLUDED.rotinas_relacionadas,
      ativo = TRUE,
      alterado_em = NOW();
  END IF;
END $$;
