const API_BASE = import.meta.env.VITE_API_BASE ?? '';

export function requisitarWms<T = RegistroGenerico[]>(recurso: string, dados?: unknown) {
  return requisitar<T>(`/api/logistica/wms/${recurso}`, dados === undefined ? undefined : { method: 'POST', body: JSON.stringify(dados) });
}

export type UsuarioLogado = {
  id: number;
  nome: string;
  email: string;
  administrador: boolean;
  superadmin: boolean;
  empresaAtivaId?: number;
  alterar_senha_proximo_login?: boolean;
  permissoes?: string[];
  preferencias_interface?: Record<string, unknown>;
};

export type EmpresaUsuario = {
  id: number;
  codigo_empresa: string;
  razao_social: string;
  nome_fantasia: string;
  nome_exibido: string;
  caminho_logo?: string;
  caminho_imagem_fundo?: string;
  dominio_publico?: string;
  padrao: boolean;
};

export type FonteTela = {
  codigo: string;
  nome: string;
  rota: string;
  arquivo_fonte: string;
  componentes_principais?: string;
  endpoints_usados?: string;
  tabelas_principais?: string;
  rotinas_relacionadas?: string;
};

export type RegistroGenerico = Record<string, any>;

async function requisitar<T>(caminho: string, opcoes?: RequestInit): Promise<T> {
  const token = localStorage.getItem('controlSHubToken');
  let resposta: Response;
  const cabecalhos = {
    ...(opcoes?.body ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(opcoes?.headers ?? {})
  };

  try {
    resposta = await fetch(`${API_BASE}${caminho}`, {
      ...opcoes,
      headers: cabecalhos
    });
  } catch (erro) {
    throw new Error(`Falha de comunicacao com a API. Endpoint: ${caminho}. URL: ${API_BASE}${caminho}. Erro: ${erro instanceof Error ? erro.message : String(erro)}`);
  }

  const texto = await resposta.text();
  const payload = texto ? (() => {
    try {
      return JSON.parse(texto);
    } catch {
      return { sucesso: false, erro: { mensagem: texto } };
    }
  })() : null;

  if (!resposta.ok || payload?.sucesso === false) {
    throw new Error(payload?.erro?.mensagem ?? payload?.message ?? `Erro HTTP ${resposta.status} ao chamar ${caminho}.`);
  }

  return payload?.dados ?? payload;
}

async function requisitarPortalTransportadora<T>(caminho: string, opcoes?: RequestInit): Promise<T> {
  const token = localStorage.getItem('controlSHubTransportadoraToken');
  const resposta = await fetch(`${API_BASE}${caminho}`, {
    ...opcoes,
    headers: {
      ...(opcoes?.body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(opcoes?.headers ?? {})
    }
  });
  const texto = await resposta.text();
  const payload = texto ? (() => {
    try { return JSON.parse(texto); } catch { return { sucesso: false, erro: { mensagem: texto } }; }
  })() : null;
  if (!resposta.ok || payload?.sucesso === false) {
    throw new Error(payload?.erro?.mensagem ?? `Erro HTTP ${resposta.status}.`);
  }
  return payload?.dados ?? payload;
}

export async function entrar(email: string, senha: string) {
  return requisitar<{
    token: string;
    usuario: UsuarioLogado;
    empresas: EmpresaUsuario[];
    permissoes: string[];
  }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, senha })
  });
}

export async function validarCredenciaisLogin(email: string, senha: string) {
  return requisitar<RegistroGenerico>('/api/auth/validar-credenciais', {
    method: 'POST',
    body: JSON.stringify({ email, senha })
  });
}

export async function alterarSenhaLogin(email: string, senha_atual: string, nova_senha: string) {
  return requisitar<RegistroGenerico>('/api/auth/alterar-senha-login', {
    method: 'POST',
    body: JSON.stringify({ email, senha_atual, nova_senha })
  });
}


export async function obterSessaoAtual() {
  return requisitar<{
    usuario: UsuarioLogado;
    empresas: EmpresaUsuario[];
    permissoes: string[];
  }>('/api/auth/sessao');
}

export async function obterStatusN8n() {
  return requisitar<RegistroGenerico>('/api/integracoes/n8n/status');
}

export async function obterStatusIntegracaoFrota() {
  return requisitar<RegistroGenerico>('/api/frota/integracao/status');
}

export async function trocarEmpresa(empresa_id: number) {
  return requisitar<{ token: string; empresa: EmpresaUsuario; permissoes: string[] }>('/api/auth/trocar-empresa', {
    method: 'POST',
    body: JSON.stringify({ empresa_id })
  });
}

export async function obterPreferenciasInterface() {
  return requisitar<Record<string, unknown>>('/api/usuarios/preferencias-interface');
}

export async function salvarPreferenciasInterface(preferencias: Record<string, unknown>) {
  return requisitar<Record<string, unknown>>('/api/usuarios/preferencias-interface', {
    method: 'POST',
    body: JSON.stringify({ preferencias })
  });
}

export async function buscarFonteDasTelas() {
  return requisitar<FonteTela[]>('/api/telas/fonte');
}

export async function buscarIndicadoresCotacao(filtros?: Record<string, string | number | boolean | undefined>) {
  return requisitar<Record<string, any>>(`/api/cotacao-frete/dashboard${montarQuery(filtros)}`);
}

export async function buscarFiltrosDashboardCotacao() {
  return requisitar<{ ufs: string[]; departamentos: string[] }>('/api/cotacao-frete/dashboard/filtros');
}

export async function listarEmpresas() {
  return requisitar<RegistroGenerico[]>('/api/admin/empresas');
}

export async function salvarEmpresa(dados: RegistroGenerico) {
  return requisitar<RegistroGenerico>('/api/admin/empresas', {
    method: 'POST',
    body: JSON.stringify(dados)
  });
}

export async function excluirEmpresa(id: number) {
  return requisitar<RegistroGenerico>(`/api/admin/empresas/${id}`, { method: 'DELETE' });
}

export async function listarPerfis() {
  return requisitar<RegistroGenerico[]>('/api/admin/perfis');
}

export async function salvarPerfil(dados: RegistroGenerico) {
  return requisitar<RegistroGenerico>('/api/admin/perfis', {
    method: 'POST',
    body: JSON.stringify(dados)
  });
}

export async function excluirPerfil(id: number) {
  return requisitar<RegistroGenerico>(`/api/admin/perfis/${id}`, { method: 'DELETE' });
}

export async function listarUsuarios() {
  return requisitar<RegistroGenerico[]>('/api/admin/usuarios');
}

export async function salvarUsuario(dados: RegistroGenerico) {
  return requisitar<RegistroGenerico>('/api/admin/usuarios', {
    method: 'POST',
    body: JSON.stringify(dados)
  });
}

export async function excluirUsuario(id: number) {
  return requisitar<RegistroGenerico>(`/api/admin/usuarios/${id}`, { method: 'DELETE' });
}

export async function listarTransportadoras() {
  return requisitar<RegistroGenerico[]>('/api/cotacao-frete/transportadoras');
}

export async function salvarTransportadora(dados: RegistroGenerico) {
  return requisitar<RegistroGenerico>('/api/cotacao-frete/transportadoras', {
    method: 'POST',
    body: JSON.stringify(dados)
  });
}

export async function excluirTransportadora(id: number) {
  return requisitar<RegistroGenerico>(`/api/cotacao-frete/transportadoras/${id}`, { method: 'DELETE' });
}

export async function gerarAcessoPortalTransportadora(id: number) {
  return requisitar<RegistroGenerico>(`/api/cotacao-frete/transportadoras/${id}/gerar-acesso-portal`, {
    method: 'POST',
    body: JSON.stringify({})
  });
}

export async function listarPendenciasPortalTransportadoraInterno(id: number) {
  return requisitar<RegistroGenerico[]>(`/api/cotacao-frete/transportadoras/${id}/portal-pendencias`);
}

export async function entrarPortalTransportadora(email: string, senha: string) {
  return requisitarPortalTransportadora<{ token: string; transportadora: RegistroGenerico }>('/api/portal-transportadora/login', {
    method: 'POST',
    body: JSON.stringify({ email, senha })
  });
}

export async function buscarIdentidadePortalTransportadora() {
  return requisitarPortalTransportadora<RegistroGenerico>('/api/portal-transportadora/identidade');
}

export async function obterSessaoPortalTransportadora() {
  return requisitarPortalTransportadora<{ transportadora: RegistroGenerico }>('/api/portal-transportadora/sessao');
}

export async function listarCotacoesPortalTransportadora() {
  return requisitarPortalTransportadora<RegistroGenerico[]>('/api/portal-transportadora/cotacoes');
}

function codificarChaveCotacao(id: string | number) {
  return encodeURIComponent(String(id));
}

function montarQuery(filtros?: Record<string, string | number | boolean | undefined>) {
  const parametros = new URLSearchParams();
  Object.entries(filtros ?? {}).forEach(([chave, valor]) => {
    if (valor !== undefined && valor !== null && valor !== '') {
      parametros.set(chave, String(valor));
    }
  });
  const query = parametros.toString();
  return query ? `?${query}` : '';
}

export async function listarCotacoes(filtros?: {
  data_inicial?: string;
  data_final?: string;
  etapa_codigo?: string;
  busca?: string;
  numero_documento?: string;
  numero_nfe?: string;
  cliente?: string;
  cidade?: string;
  codigo_chave?: string;
  vendedor?: string;
  transportadora?: string;
  bloqueado?: string;
  faturado?: string;
  multiplas_cotacoes?: string;
  fluxo_logistico?: string;
  frete_gratis?: string;
  pagina?: string;
  limite?: string;
}) {
  return requisitar<RegistroGenerico[]>(`/api/cotacao-frete/cotacoes${montarQuery(filtros)}`);
}

export async function listarPedidosEnvioMassa(filtros: {
  situacao?: string;
  busca?: string;
  envio?: string;
  status?: string;
  vendedor?: string;
  transportadora?: string;
  faturado?: string;
  fluxo_logistico?: string;
  frete_gratis?: string;
  cotacao_criada_inicio?: string;
  cotacao_criada_fim?: string;
  data_documento_inicio?: string;
  data_documento_fim?: string;
  somente_top3?: string | boolean;
}) {
  const parametros = new URLSearchParams();
  Object.entries(filtros).forEach(([chave, valor]) => {
    if (valor !== undefined && valor !== null && valor !== '') {
      parametros.set(chave, String(valor));
    }
  });
  return requisitar<RegistroGenerico[]>(`/api/cotacao-frete/envio-massa/pedidos?${parametros.toString()}`);
}

export async function prepararEnvioMassa(cotacoes_ids: Array<string | number>) {
  return requisitar<RegistroGenerico[]>('/api/cotacao-frete/envio-massa/preparar', {
    method: 'POST',
    body: JSON.stringify({ cotacoes_ids })
  });
}

export async function enviarCotacoesMassa(dados: {
  cotacoes_ids: Array<string | number>;
  transportadoras_ids?: Array<string | number>;
  grupos?: Array<{
    transportadora_id: string | number;
    cotacoes_ids: Array<string | number>;
    assunto?: string;
    html?: string;
  }>;
  reenviar: boolean;
  itens_por_cotacao?: Record<string, number[]>;
}) {
  return requisitar<RegistroGenerico>('/api/cotacao-frete/envio-massa/enviar', {
    method: 'POST',
    body: JSON.stringify(dados)
  });
}

export async function listarKanbanCotacoes(filtros?: { data_inicial?: string; data_final?: string; etapa_codigo?: string; busca?: string; cidade?: string; faturado?: string; multiplas_cotacoes?: string; fluxo_logistico?: string; frete_gratis?: string; cte_diferente_escolhido?: string; somente_pendentes?: string }) {
  return requisitar<RegistroGenerico[]>(`/api/cotacao-frete/kanban${montarQuery(filtros)}`);
}

export async function alterarEtapaCotacao(cotacaoId: string | number, etapa_kanban_id: number, feedback?: string) {
  return requisitar<RegistroGenerico>(`/api/cotacao-frete/cotacoes/${codificarChaveCotacao(cotacaoId)}/alterar-etapa`, {
    method: 'POST',
    body: JSON.stringify({ etapa_kanban_id, feedback })
  });
}

export async function obterCotacao(id: string | number) {
  return requisitar<{ cotacao: RegistroGenerico; itens: RegistroGenerico[]; transportadoras: RegistroGenerico[]; historicos: RegistroGenerico[]; timeline?: RegistroGenerico[]; notasFiscais?: RegistroGenerico[]; ctes?: RegistroGenerico[]; outrasCotacoes?: RegistroGenerico[] }>(`/api/cotacao-frete/cotacoes/${codificarChaveCotacao(id)}`);
}

export async function escolherTransportadora(
  cotacaoId: string | number,
  cotacao_transportadora_id: string | number,
  dados?: { motivo_id?: number | null; motivo_descricao?: string | null }
) {
  return requisitar<RegistroGenerico>(`/api/cotacao-frete/cotacoes/${codificarChaveCotacao(cotacaoId)}/escolher-transportadora`, {
    method: 'POST',
    body: JSON.stringify({
      cotacao_transportadora_id,
      motivo_id: dados?.motivo_id ?? null,
      motivo_descricao: dados?.motivo_descricao ?? null
    })
  });
}

export async function reprocessarEscolhaAutomaticaCotacao(cotacaoId: string | number) {
  return requisitar<RegistroGenerico>('/api/cotacao-frete/reprocessar-escolha-automatica', {
    method: 'POST',
    body: JSON.stringify({ cotacao_id: cotacaoId })
  });
}

export async function reprocessarEscolhaAutomaticaEtapa(codigo: string) {
  return requisitar<RegistroGenerico>('/api/cotacao-frete/reprocessar-escolha-automatica', {
    method: 'POST',
    body: JSON.stringify({ etapa_codigo: codigo })
  });
}

export async function bloquearCotacaoErp(cotacaoId: string | number) {
  return requisitar<RegistroGenerico>(`/api/cotacao-frete/cotacoes/${codificarChaveCotacao(cotacaoId)}/bloquear-erp`, {
    method: 'POST',
    body: JSON.stringify({ payload_retorno: { origem: 'PORTAL_CONTROL_S_HUB' } })
  });
}

export async function alterarValorFreteManual(cotacaoTransportadoraId: string | number, valor_frete: number, observacao: string, prazo_dias?: number | null) {
  return requisitar<RegistroGenerico>(`/api/cotacao-frete/cotacoes/transportadoras/${codificarChaveCotacao(cotacaoTransportadoraId)}/valor-manual`, {
    method: 'POST',
    body: JSON.stringify({ valor_frete, prazo_dias, observacao })
  });
}

export async function gerarNovoLinkCotacao(cotacaoId: string | number, transportadora_id: number) {
  return requisitar<RegistroGenerico>(`/api/cotacao-frete/cotacoes/${codificarChaveCotacao(cotacaoId)}/tokens`, {
    method: 'POST',
    body: JSON.stringify({ transportadora_id })
  });
}

export async function adicionarTransportadoraCotacao(cotacaoId: string | number, transportadora_id: number, observacao?: string) {
  return requisitar<RegistroGenerico>(`/api/cotacao-frete/cotacoes/${codificarChaveCotacao(cotacaoId)}/transportadoras`, {
    method: 'POST',
    body: JSON.stringify({ transportadora_id, observacao })
  });
}

export async function excluirTransportadoraCotacao(cotacaoId: string | number, cotacaoTransportadoraId: string | number) {
  const idTransportadoraCotacao = encodeURIComponent(String(cotacaoTransportadoraId ?? ''));
  return requisitar<RegistroGenerico>(`/api/cotacao-frete/cotacoes/${codificarChaveCotacao(cotacaoId)}/transportadoras/${idTransportadoraCotacao}`, {
    method: 'DELETE'
  });
}

export async function registrarTimelineCotacao(cotacaoId: string | number, dados: RegistroGenerico) {
  return requisitar<RegistroGenerico>(`/api/cotacao-frete/cotacoes/${codificarChaveCotacao(cotacaoId)}/timeline`, {
    method: 'POST',
    body: JSON.stringify(dados)
  });
}

export async function atualizarFluxoErpCotacao(cotacaoId: string | number, dados: RegistroGenerico) {
  return requisitar<RegistroGenerico>(`/api/cotacao-frete/cotacoes/${codificarChaveCotacao(cotacaoId)}/fluxo-erp`, {
    method: 'POST',
    body: JSON.stringify(dados)
  });
}

export async function listarEtapas() {
  return requisitar<RegistroGenerico[]>('/api/cotacao-frete/etapas');
}

export async function salvarEtapa(dados: RegistroGenerico) {
  return requisitar<RegistroGenerico>('/api/cotacao-frete/etapas', {
    method: 'POST',
    body: JSON.stringify(dados)
  });
}

export async function excluirEtapa(id: number) {
  return requisitar<RegistroGenerico>(`/api/cotacao-frete/etapas/${id}`, { method: 'DELETE' });
}

export async function listarAuditorias() {
  return requisitar<RegistroGenerico[]>('/api/admin/auditorias');
}

export async function listarPermissoesPerfil(perfilId: number) {
  return requisitar<RegistroGenerico[]>(`/api/admin/perfis/${perfilId}/permissoes`);
}

export async function salvarPermissoesPerfil(perfilId: number, itens: { tipo: string; referencia_id: number }[]) {
  return requisitar<RegistroGenerico>(`/api/admin/perfis/${perfilId}/permissoes`, {
    method: 'POST',
    body: JSON.stringify({ itens })
  });
}

export async function listarParametrosSistema() {
  return requisitar<RegistroGenerico[]>('/api/admin/parametros-sistema');
}

export async function salvarParametrosSistema(parametros: { chave: string; valor: string }[]) {
  return requisitar<RegistroGenerico[]>('/api/admin/parametros-sistema', {
    method: 'POST',
    body: JSON.stringify({ parametros })
  });
}

export async function listarOrigensComerciaisCotacao() {
  return requisitar<RegistroGenerico[]>('/api/admin/origens-comerciais-cotacao');
}

export async function listarMotivosEscolhaTransportadora() {
  return requisitar<RegistroGenerico[]>('/api/admin/motivos-escolha-transportadora');
}

export async function salvarMotivoEscolhaTransportadora(dados: RegistroGenerico) {
  return requisitar<RegistroGenerico>('/api/admin/motivos-escolha-transportadora', {
    method: 'POST',
    body: JSON.stringify(dados)
  });
}

export async function listarMotivosPrejuizoLogistico() {
  return requisitar<RegistroGenerico[]>('/api/admin/motivos-prejuizo-logistico');
}

export async function salvarMotivoPrejuizoLogistico(dados: RegistroGenerico) {
  return requisitar<RegistroGenerico>('/api/admin/motivos-prejuizo-logistico', {
    method: 'POST',
    body: JSON.stringify(dados)
  });
}

export async function salvarMotivoPrejuizoCotacao(cotacaoId: string, dados: RegistroGenerico) {
  return requisitar<RegistroGenerico>(`/api/cotacao-frete/cotacoes/${codificarChaveCotacao(cotacaoId)}/motivo-prejuizo-logistico`, {
    method: 'POST',
    body: JSON.stringify(dados)
  });
}

export async function obterMinhaConfiguracaoEmail() {
  return requisitar<RegistroGenerico>('/api/usuarios/minha-configuracao-email');
}

export async function salvarMinhaConfiguracaoEmail(dados: RegistroGenerico) {
  return requisitar<RegistroGenerico>('/api/usuarios/minha-configuracao-email', {
    method: 'POST',
    body: JSON.stringify(dados)
  });
}

export async function testarMinhaConfiguracaoEmail() {
  return requisitar<RegistroGenerico>('/api/usuarios/minha-configuracao-email/testar', {
    method: 'POST',
    body: JSON.stringify({})
  });
}

export async function listarConfiguracoesEmail() {
  return requisitar<RegistroGenerico[]>('/api/admin/configuracoes-email');
}

export async function salvarConfiguracaoEmail(dados: RegistroGenerico) {
  return requisitar<RegistroGenerico>('/api/admin/configuracoes-email', {
    method: 'POST',
    body: JSON.stringify(dados)
  });
}

export async function testarConfiguracaoEmail(id: number) {
  return requisitar<RegistroGenerico>(`/api/admin/configuracoes-email/${id}/testar`, {
    method: 'POST',
    body: JSON.stringify({})
  });
}

export async function buscarCotacaoPublica(token: string) {
  return requisitar<{ resumo: RegistroGenerico; itens: RegistroGenerico[] }>(`/api/publico/cotacao/${token}`);
}

export async function responderCotacaoPublica(token: string, valor_frete: number, observacao: string, prazo_dias?: number | null, numero_cotacao_transportadora?: string | null) {
  return requisitar<{ mensagem: string }>(`/api/publico/cotacao/${token}/responder`, {
    method: 'POST',
    body: JSON.stringify({ valor_frete, prazo_dias, numero_cotacao_transportadora, observacao })
  });
}

export async function buscarDashboardPim() {
  return requisitar<Record<string, any>>('/api/cadastro-produto-central/dashboard');
}

export async function listarProdutosPim(filtros?: { busca?: string; status?: string }) {
  return requisitar<RegistroGenerico[]>(`/api/cadastro-produto-central/produtos${montarQuery(filtros)}`);
}

export async function obterProdutoPim(id: number) {
  return requisitar<{
    produto: RegistroGenerico;
    skus: RegistroGenerico[];
    componentes: RegistroGenerico[];
    atributos: RegistroGenerico[];
    canais: RegistroGenerico[];
    assets: RegistroGenerico[];
    historico: RegistroGenerico[];
    aprovacoes: RegistroGenerico[];
  }>(`/api/cadastro-produto-central/produtos/${id}`);
}

export async function salvarProdutoPim(dados: RegistroGenerico) {
  return requisitar<RegistroGenerico>('/api/cadastro-produto-central/produtos', {
    method: 'POST',
    body: JSON.stringify(dados)
  });
}

export async function excluirProdutoPim(id: number) {
  return requisitar<RegistroGenerico>(`/api/cadastro-produto-central/produtos/${id}`, { method: 'DELETE' });
}

export async function restaurarProdutoPim(id: number) {
  return requisitar<RegistroGenerico>(`/api/cadastro-produto-central/produtos/${id}/restaurar`, { method: 'POST' });
}

export async function duplicarProdutoPim(id: number) {
  return requisitar<RegistroGenerico>(`/api/cadastro-produto-central/produtos/${id}/duplicar`, { method: 'POST' });
}

export async function exportarProdutosPim() {
  return requisitar<RegistroGenerico[]>('/api/cadastro-produto-central/produtos-exportacao');
}

export async function alterarStatusProdutoPim(id: number, status: string, comentario?: string) {
  return requisitar<RegistroGenerico>(`/api/cadastro-produto-central/produtos/${id}/status`, {
    method: 'POST',
    body: JSON.stringify({ status, comentario })
  });
}

export async function listarComponentesPim() {
  return requisitar<RegistroGenerico[]>('/api/cadastro-produto-central/componentes');
}

export async function salvarComponentePim(dados: RegistroGenerico) {
  return requisitar<RegistroGenerico>('/api/cadastro-produto-central/componentes', {
    method: 'POST',
    body: JSON.stringify(dados)
  });
}

export async function listarAtributosPim() {
  return requisitar<{ atributos: RegistroGenerico[]; grupos: RegistroGenerico[] }>('/api/cadastro-produto-central/atributos');
}

export async function salvarAtributoPim(dados: RegistroGenerico) {
  return requisitar<RegistroGenerico>('/api/cadastro-produto-central/atributos', {
    method: 'POST',
    body: JSON.stringify(dados)
  });
}

export async function excluirAtributoPim(id: number) {
  return requisitar<RegistroGenerico>(`/api/cadastro-produto-central/atributos/${id}`, { method: 'DELETE' });
}

export async function listarMapeamentosAtributosCanaisPim() {
  return requisitar<RegistroGenerico[]>('/api/cadastro-produto-central/atributos-canais-mapeamentos');
}

export async function salvarMapeamentoAtributoCanalPim(dados: RegistroGenerico) {
  return requisitar<RegistroGenerico[]>('/api/cadastro-produto-central/atributos-canais-mapeamentos', {
    method: 'POST',
    body: JSON.stringify(dados)
  });
}

export async function excluirMapeamentoAtributoCanalPim(id: number) {
  return requisitar<RegistroGenerico>(`/api/cadastro-produto-central/atributos-canais-mapeamentos/${id}`, { method: 'DELETE' });
}

export async function listarCanaisPim() {
  return requisitar<RegistroGenerico[]>('/api/cadastro-produto-central/canais');
}

export async function salvarCanalPim(dados: RegistroGenerico) {
  return requisitar<RegistroGenerico>('/api/cadastro-produto-central/canais', {
    method: 'POST',
    body: JSON.stringify(dados)
  });
}

export async function listarFontesComparacaoPim() {
  return requisitar<RegistroGenerico[]>('/api/cadastro-produto-central/concorrentes');
}

export async function salvarFonteComparacaoPim(dados: RegistroGenerico) {
  return requisitar<RegistroGenerico>('/api/cadastro-produto-central/concorrentes', {
    method: 'POST',
    body: JSON.stringify(dados)
  });
}

export async function excluirFonteComparacaoPim(id: number) {
  return requisitar<RegistroGenerico>(`/api/cadastro-produto-central/concorrentes/${id}`, { method: 'DELETE' });
}

export async function listarAtributosComparacaoPim(fonteId: number) {
  return requisitar<RegistroGenerico[]>(`/api/cadastro-produto-central/concorrentes/${fonteId}/atributos`);
}

export async function obterDeParaConcorrentePim(fonteId: number) {
  return requisitar<RegistroGenerico>(`/api/cadastro-produto-central/concorrentes/${fonteId}/depara`);
}

export async function salvarAtributosComparacaoPim(fonteId: number, dados: RegistroGenerico) {
  return requisitar<RegistroGenerico[]>(`/api/cadastro-produto-central/concorrentes/${fonteId}/atributos`, {
    method: 'POST',
    body: JSON.stringify(dados)
  });
}

export async function carregarFonteComparacaoPim(fonteId: number, dados: RegistroGenerico) {
  return requisitar<RegistroGenerico>(`/api/cadastro-produto-central/concorrentes/${fonteId}/carregar`, {
    method: 'POST',
    body: JSON.stringify(dados)
  });
}

export async function extrairAnuncioComparacaoPim(dados: RegistroGenerico) {
  return requisitar<RegistroGenerico>('/api/cadastro-produto-central/concorrentes/anuncios/extrair', {
    method: 'POST',
    body: JSON.stringify(dados)
  });
}

export async function salvarComparacaoAnuncioPim(dados: RegistroGenerico) {
  return requisitar<RegistroGenerico>('/api/cadastro-produto-central/concorrentes/anuncios', {
    method: 'POST',
    body: JSON.stringify(dados)
  });
}

export async function listarComparacoesProdutoPim(produtoId?: number) {
  return requisitar<RegistroGenerico[]>(`/api/cadastro-produto-central/concorrentes/anuncios${montarQuery({ produto_id: produtoId })}`);
}

export async function listarCoberturaConcorrentesPim() {
  return requisitar<RegistroGenerico[]>('/api/cadastro-produto-central/concorrentes/cobertura');
}

export async function obterMatrizComparacaoProdutoPim(produtoId: number) {
  return requisitar<{ produto: RegistroGenerico; fontes: RegistroGenerico[]; atributos: RegistroGenerico[]; consolidado?: RegistroGenerico }>(`/api/cadastro-produto-central/comparacao-matriz/${produtoId}`);
}

export const listarEstadosRevisaoPim = () => requisitar<RegistroGenerico[]>('/api/cadastro-produto-central/revisoes/estados');
export const prepararRevisaoPim = (id: number) => requisitar<RegistroGenerico>(`/api/cadastro-produto-central/revisoes/${id}/preparar`);
export const buscarFontesOficiaisPim=(id:number)=>requisitar<RegistroGenerico>(`/api/cadastro-produto-central/fontes-oficiais/${id}/buscar`,{method:'POST'});
export const historicoRevisaoPim = (id: number, revisao?: number, antes?: number) => requisitar<RegistroGenerico>(`/api/cadastro-produto-central/revisoes/${id}/historico?${new URLSearchParams({...(revisao?{revisao_id:String(revisao)}:{}),...(antes?{antes_id:String(antes)}:{})})}`);
export const confirmarRevisaoPim = (id: number,dados: RegistroGenerico) => requisitar<RegistroGenerico>(`/api/cadastro-produto-central/revisoes/${id}/confirmar`,{method:'POST',body:JSON.stringify(dados)});
export const reabrirRevisaoPim = (id: number,dados: RegistroGenerico) => requisitar<RegistroGenerico>(`/api/cadastro-produto-central/revisoes/${id}/reabrir`,{method:'POST',body:JSON.stringify(dados)});
export const listarAprovacaoCadastroPim = () => requisitar<RegistroGenerico[]>('/api/cadastro-produto-central/aprovacao-cadastro');
export const moverAprovacaoCadastroPim = (id: number,dados: RegistroGenerico) => requisitar<RegistroGenerico>(`/api/cadastro-produto-central/aprovacao-cadastro/${id}${dados.etapa==='NAO_APROVADO'?'/nao-autorizar':''}`,{method:'POST',body:JSON.stringify(dados)});

export async function salvarConsolidadoComparacaoPim(produtoId: number, dados: { codigo: string; valor?: string; validado?: boolean; priorizar_erp?: boolean; fonte_prioritaria_id?:number|null }) {
  return requisitar<RegistroGenerico>(`/api/cadastro-produto-central/comparacao-consolidado/${produtoId}`, {
    method: 'POST',
    body: JSON.stringify(dados)
  });
}

export async function listarScoreCanaisPim() {
  return requisitar<RegistroGenerico[]>('/api/cadastro-produto-central/score-canais');
}

export async function listarCandidatosMidiaProdutoPim(produtoId: number) {
  return requisitar<RegistroGenerico[]>(`/api/cadastro-produto-central/assets/candidatos/${produtoId}`);
}

export async function listarAssetsPim(busca?: string) {
  return requisitar<RegistroGenerico[]>(`/api/cadastro-produto-central/assets${montarQuery({ busca })}`);
}

export async function salvarAssetPim(dados: RegistroGenerico) {
  return requisitar<RegistroGenerico>('/api/cadastro-produto-central/assets', {
    method: 'POST',
    body: JSON.stringify(dados)
  });
}

export async function vincularAssetsProdutosPim(dados: RegistroGenerico) {
  return requisitar<RegistroGenerico>('/api/cadastro-produto-central/assets/vinculos', {
    method: 'POST',
    body: JSON.stringify(dados)
  });
}

export async function desvincularAssetProdutoPim(produtoId: number, assetId: number) {
  return requisitar<RegistroGenerico>(`/api/cadastro-produto-central/produtos/${produtoId}/assets/${assetId}`, { method: 'DELETE' });
}

export async function listarImportacoesPim() {
  return requisitar<RegistroGenerico[]>('/api/cadastro-produto-central/importacoes');
}

export async function registrarImportacaoPim(dados: RegistroGenerico) {
  return requisitar<RegistroGenerico>('/api/cadastro-produto-central/importacoes', {
    method: 'POST',
    body: JSON.stringify(dados)
  });
}

export async function listarConexoesSqlServerPim() {
  return requisitar<RegistroGenerico[]>('/api/cadastro-produto-central/sqlserver/conexoes');
}

export async function salvarConexaoSqlServerPim(dados: RegistroGenerico) {
  return requisitar<RegistroGenerico>('/api/cadastro-produto-central/sqlserver/conexoes', {
    method: 'POST',
    body: JSON.stringify(dados)
  });
}

export async function testarConexaoSqlServerPim(id: number) {
  return requisitar<RegistroGenerico>(`/api/cadastro-produto-central/sqlserver/conexoes/${id}/testar`, {
    method: 'POST',
    body: JSON.stringify({})
  });
}

export async function listarConsultasSqlServerPim() {
  return requisitar<RegistroGenerico[]>('/api/cadastro-produto-central/sqlserver/consultas');
}

export async function salvarConsultaSqlServerPim(dados: RegistroGenerico) {
  return requisitar<RegistroGenerico>('/api/cadastro-produto-central/sqlserver/consultas', {
    method: 'POST',
    body: JSON.stringify(dados)
  });
}

export async function excluirConsultaSqlServerPim(id: number) {
  return requisitar<RegistroGenerico>(`/api/cadastro-produto-central/sqlserver/consultas/${id}`, {
    method: 'DELETE'
  });
}

export async function consultarSqlServerPim(dados: RegistroGenerico) {
  return requisitar<{ colunas: string[]; previa: RegistroGenerico[]; total_linhas: number }>('/api/cadastro-produto-central/sqlserver/consultar', {
    method: 'POST',
    body: JSON.stringify(dados)
  });
}

export async function executarCargaSqlServerPim(dados: RegistroGenerico) {
  return requisitar<RegistroGenerico>('/api/cadastro-produto-central/sqlserver/cargas', {
    method: 'POST',
    body: JSON.stringify(dados)
  });
}

export async function listarCargasSqlServerPim() {
  return requisitar<RegistroGenerico[]>('/api/cadastro-produto-central/sqlserver/cargas');
}

export async function listarWorkflowsPim() {
  return requisitar<{ workflows: RegistroGenerico[]; aprovacoes: RegistroGenerico[] }>('/api/cadastro-produto-central/workflows');
}

export async function listarConfiguracoesPim() {
  return requisitar<RegistroGenerico>('/api/cadastro-produto-central/configuracoes');
}

export async function salvarConfiguracoesPim(dados: RegistroGenerico) {
  return requisitar<RegistroGenerico>('/api/cadastro-produto-central/configuracoes', {
    method: 'POST',
    body: JSON.stringify(dados)
  });
}

export async function testarIaPim(dados: RegistroGenerico) {
  return requisitar<RegistroGenerico>('/api/cadastro-produto-central/ia/testar', {
    method: 'POST',
    body: JSON.stringify(dados)
  });
}

export async function compararProdutoIaPim(produtoId: number, dados: RegistroGenerico) {
  return requisitar<RegistroGenerico>(`/api/cadastro-produto-central/produtos/${produtoId}/ia/comparar`, {
    method: 'POST',
    body: JSON.stringify(dados)
  });
}

export async function listarAuditoriaPim() {
  return requisitar<RegistroGenerico[]>('/api/cadastro-produto-central/auditoria');
}

export async function listarDashboardsBi() {
  return requisitar<RegistroGenerico[]>('/api/business-intelligence/dashboards');
}

export async function obterDashboardBi(id: number) {
  return requisitar<{ dashboard: RegistroGenerico; paginas: RegistroGenerico[]; widgets: RegistroGenerico[]; filtros: RegistroGenerico[]; permissoes: RegistroGenerico[] }>(`/api/business-intelligence/dashboards/${id}`);
}

export async function salvarDashboardBi(dados: RegistroGenerico) {
  return requisitar<RegistroGenerico>('/api/business-intelligence/dashboards', {
    method: 'POST',
    body: JSON.stringify(dados)
  });
}

export async function excluirDashboardBi(id: number) {
  return requisitar<RegistroGenerico>(`/api/business-intelligence/dashboards/${id}`, { method: 'DELETE' });
}

export async function publicarDashboardBi(id: number) {
  return requisitar<RegistroGenerico>(`/api/business-intelligence/dashboards/${id}/publicar`, { method: 'POST' });
}

export async function duplicarDashboardBi(id: number) {
  return requisitar<RegistroGenerico>(`/api/business-intelligence/dashboards/${id}/duplicar`, { method: 'POST' });
}

export async function exportarDashboardBi(id: number) {
  return requisitar<RegistroGenerico>(`/api/business-intelligence/dashboards/${id}/exportar`);
}

export async function importarDashboardBi(dados: RegistroGenerico) {
  return requisitar<RegistroGenerico>('/api/business-intelligence/dashboards/importar', {
    method: 'POST',
    body: JSON.stringify(dados)
  });
}

export async function salvarPermissaoDashboardBi(dashboardId: number, dados: RegistroGenerico) {
  return requisitar<RegistroGenerico[]>(`/api/business-intelligence/dashboards/${dashboardId}/permissoes`, {
    method: 'POST',
    body: JSON.stringify(dados)
  });
}

export async function excluirPermissaoDashboardBi(dashboardId: number, permissaoId: number) {
  return requisitar<RegistroGenerico>(`/api/business-intelligence/dashboards/${dashboardId}/permissoes/${permissaoId}`, { method: 'DELETE' });
}

export async function salvarPaginaBi(dashboardId: number, dados: RegistroGenerico) {
  return requisitar<RegistroGenerico>(`/api/business-intelligence/dashboards/${dashboardId}/paginas`, {
    method: 'POST',
    body: JSON.stringify(dados)
  });
}

export async function salvarWidgetBi(dashboardId: number, dados: RegistroGenerico) {
  return requisitar<RegistroGenerico>(`/api/business-intelligence/dashboards/${dashboardId}/widgets`, {
    method: 'POST',
    body: JSON.stringify(dados)
  });
}

export async function excluirWidgetBi(dashboardId: number, widgetId: number) {
  return requisitar<RegistroGenerico>(`/api/business-intelligence/dashboards/${dashboardId}/widgets/${widgetId}`, { method: 'DELETE' });
}

export async function executarWidgetBi(widgetId: number, filtros?: RegistroGenerico) {
  return requisitar<RegistroGenerico>(`/api/business-intelligence/widgets/${widgetId}/executar`, {
    method: 'POST',
    body: JSON.stringify({ filtros: filtros ?? {} })
  });
}

export async function listarFontesDadosBi() {
  return requisitar<RegistroGenerico[]>('/api/business-intelligence/fontes-dados');
}

export async function salvarFonteDadosBi(dados: RegistroGenerico) {
  return requisitar<RegistroGenerico>('/api/business-intelligence/fontes-dados', {
    method: 'POST',
    body: JSON.stringify(dados)
  });
}

export async function excluirFonteDadosBi(id: number) {
  return requisitar<RegistroGenerico>(`/api/business-intelligence/fontes-dados/${id}`, { method: 'DELETE' });
}

export async function testarFonteDadosBi(id: number) {
  return requisitar<RegistroGenerico>(`/api/business-intelligence/fontes-dados/${id}/testar`, { method: 'POST' });
}

export async function listarConsultasBi() {
  return requisitar<RegistroGenerico[]>('/api/business-intelligence/consultas');
}

export async function salvarConsultaBi(dados: RegistroGenerico) {
  return requisitar<RegistroGenerico>('/api/business-intelligence/consultas', {
    method: 'POST',
    body: JSON.stringify(dados)
  });
}

export async function excluirConsultaBi(id: number) {
  return requisitar<RegistroGenerico>(`/api/business-intelligence/consultas/${id}`, { method: 'DELETE' });
}

export async function testarConsultaBi(consulta: number | RegistroGenerico, filtros?: RegistroGenerico, limite?: number) {
  const corpo = typeof consulta === 'number'
    ? { id: consulta, filtros: filtros ?? {}, limite: limite ?? 5 }
    : { ...consulta, filtros: filtros ?? {}, limite: limite ?? 5 };
  return requisitar<RegistroGenerico>('/api/business-intelligence/consultas/testar', {
    method: 'POST',
    body: JSON.stringify(corpo)
  });
}

export async function listarLogsBi() {
  return requisitar<RegistroGenerico[]>('/api/business-intelligence/logs');
}

export async function listarTemplatesBi() {
  return requisitar<RegistroGenerico[]>('/api/business-intelligence/templates');
}

export async function listarDepartamentosBi() {
  return requisitar<RegistroGenerico[]>('/api/business-intelligence/departamentos');
}

export async function salvarDepartamentoBi(dados: RegistroGenerico) {
  return requisitar<RegistroGenerico>('/api/business-intelligence/departamentos', { method: 'POST', body: JSON.stringify(dados) });
}

export async function excluirDepartamentoBi(id: number) {
  return requisitar<RegistroGenerico>(`/api/business-intelligence/departamentos/${id}`, { method: 'DELETE' });
}

export async function listarMotoristasBi() {
  return requisitar<RegistroGenerico[]>('/api/business-intelligence/motoristas');
}

export async function listarUsuariosVinculoBi() {
  return requisitar<RegistroGenerico[]>('/api/business-intelligence/usuarios-vinculo');
}

export async function salvarMotoristaBi(dados: RegistroGenerico) {
  return requisitar<RegistroGenerico>('/api/business-intelligence/motoristas', { method: 'POST', body: JSON.stringify(dados) });
}

export async function excluirMotoristaBi(id: number) {
  return requisitar<RegistroGenerico>(`/api/business-intelligence/motoristas/${id}`, { method: 'DELETE' });
}

export async function gerarUsuarioMotoristaPessoaBi(id: number, perfil_id: number) {
  return requisitar<RegistroGenerico>(`/api/business-intelligence/motoristas/${id}/gerar-usuario`, {
    method: 'POST',
    body: JSON.stringify({ perfil_id })
  });
}

export async function listarOpcoesFiltrosFinanceiroReceberBi() {
  return requisitar<{ departamentos: RegistroGenerico[]; motoristas: RegistroGenerico[] }>('/api/business-intelligence/financeiro/receber/opcoes-filtros');
}

export async function listarFinanceiroReceberBi(filtros?: RegistroGenerico) {
  return requisitar<RegistroGenerico>(`/api/business-intelligence/financeiro/receber${montarQuery(filtros)}`);
}

export async function listarVendedoresReceberSemEmailBi() {
  return requisitar<RegistroGenerico[]>('/api/business-intelligence/financeiro/receber/vendedores-sem-email');
}

export async function atualizarEmailNotificacaoVendedorBi(id: number, email_notificacao: string) {
  return requisitar<RegistroGenerico>(`/api/business-intelligence/financeiro/receber/vendedores/${id}/email-notificacao`, {
    method: 'POST',
    body: JSON.stringify({ email_notificacao })
  });
}

export async function buscarDashboardFrota(filtros?: RegistroGenerico) {
  return requisitar<RegistroGenerico>(`/api/frota/dashboard${montarQuery(filtros)}`);
}

export async function listarDepartamentosFrota() {
  return requisitar<RegistroGenerico[]>('/api/frota/departamentos');
}

export async function salvarDepartamentoFrota(dados: RegistroGenerico) {
  return requisitar<RegistroGenerico>('/api/frota/departamentos', { method: 'POST', body: JSON.stringify(dados) });
}

export async function excluirDepartamentoFrota(id: number) {
  return requisitar<RegistroGenerico>(`/api/frota/departamentos/${id}`, { method: 'DELETE' });
}

export async function listarMotoristasFrota() {
  return requisitar<RegistroGenerico[]>('/api/frota/motoristas');
}

export async function salvarMotoristaFrota(dados: RegistroGenerico) {
  return requisitar<RegistroGenerico>('/api/frota/motoristas', { method: 'POST', body: JSON.stringify(dados) });
}

export async function gerarUsuarioMotoristaFrota(id: number) {
  return requisitar<RegistroGenerico>(`/api/frota/motoristas/${id}/gerar-usuario`, {
    method: 'POST',
    body: JSON.stringify({})
  });
}

export async function excluirMotoristaFrota(id: number) {
  return requisitar<RegistroGenerico>(`/api/frota/motoristas/${id}`, { method: 'DELETE' });
}

export async function listarVeiculosFrota() {
  return requisitar<RegistroGenerico[]>('/api/frota/veiculos');
}

export async function salvarVeiculoFrota(dados: RegistroGenerico) {
  return requisitar<RegistroGenerico>('/api/frota/veiculos', { method: 'POST', body: JSON.stringify(dados) });
}

export async function excluirVeiculoFrota(id: number) {
  return requisitar<RegistroGenerico>(`/api/frota/veiculos/${id}`, { method: 'DELETE' });
}

export async function listarTiposDespesasFrota() {
  return requisitar<RegistroGenerico[]>('/api/frota/tipos-despesas');
}

export async function salvarTipoDespesaFrota(dados: RegistroGenerico) {
  return requisitar<RegistroGenerico>('/api/frota/tipos-despesas', { method: 'POST', body: JSON.stringify(dados) });
}

export async function excluirTipoDespesaFrota(id: number) {
  return requisitar<RegistroGenerico>(`/api/frota/tipos-despesas/${id}`, { method: 'DELETE' });
}

export async function listarFornecedoresFrota() {
  return requisitar<RegistroGenerico[]>('/api/frota/fornecedores');
}

export async function salvarFornecedorFrota(dados: RegistroGenerico) {
  return requisitar<RegistroGenerico>('/api/frota/fornecedores', { method: 'POST', body: JSON.stringify(dados) });
}

export async function excluirFornecedorFrota(id: number) {
  return requisitar<RegistroGenerico>(`/api/frota/fornecedores/${id}`, { method: 'DELETE' });
}

export async function listarDespesasTiposFrota() {
  return requisitar<RegistroGenerico[]>('/api/frota/despesas-tipos');
}

export async function salvarDespesaTipoFrota(dados: RegistroGenerico) {
  return requisitar<RegistroGenerico>('/api/frota/despesas-tipos', { method: 'POST', body: JSON.stringify(dados) });
}

export async function excluirDespesaTipoFrota(id: number) {
  return requisitar<RegistroGenerico>(`/api/frota/despesas-tipos/${id}`, { method: 'DELETE' });
}

export async function listarMotivosCancelamentoFrota() {
  return requisitar<RegistroGenerico[]>('/api/frota/motivos-cancelamento');
}

export async function salvarMotivoCancelamentoFrota(dados: RegistroGenerico) {
  return requisitar<RegistroGenerico>('/api/frota/motivos-cancelamento', { method: 'POST', body: JSON.stringify(dados) });
}

export async function excluirMotivoCancelamentoFrota(id: number) {
  return requisitar<RegistroGenerico>(`/api/frota/motivos-cancelamento/${id}`, { method: 'DELETE' });
}

export async function listarMotivosSemPedidoFrota() {
  return requisitar<RegistroGenerico[]>('/api/frota/motivos-sem-pedido');
}

export async function salvarMotivoSemPedidoFrota(dados: RegistroGenerico) {
  return requisitar<RegistroGenerico>('/api/frota/motivos-sem-pedido', { method: 'POST', body: JSON.stringify(dados) });
}

export async function excluirMotivoSemPedidoFrota(id: number) {
  return requisitar<RegistroGenerico>(`/api/frota/motivos-sem-pedido/${id}`, { method: 'DELETE' });
}

export async function listarDespesasFrota(filtros?: RegistroGenerico) {
  return requisitar<{ linhas: RegistroGenerico[]; totalizadores: RegistroGenerico }>(`/api/frota/despesas${montarQuery(filtros)}`);
}

export async function salvarDespesaFrota(dados: RegistroGenerico) {
  return requisitar<RegistroGenerico>('/api/frota/despesas', { method: 'POST', body: JSON.stringify(dados) });
}

export async function validarDespesasFrota(ids: number[], validado = true) {
  return requisitar<RegistroGenerico>('/api/frota/despesas/validar-lote', { method: 'POST', body: JSON.stringify({ ids, validado }) });
}

export async function cancelarDespesasFrota(ids: number[], motivo_id: number, observacao?: string) {
  return requisitar<RegistroGenerico>('/api/frota/despesas/cancelar-lote', { method: 'POST', body: JSON.stringify({ ids, motivo_id, observacao }) });
}

export async function listarHistoricoDespesaFrota(id: number) {
  return requisitar<RegistroGenerico[]>(`/api/frota/despesas/${id}/historico`);
}

export async function listarHistoricoApontamentoKmFrota(id: number) {
  return requisitar<RegistroGenerico[]>(`/api/frota/km/apontamentos/${id}/historico`);
}

export async function obterMapeamentoImportacaoFrota(fornecedorId: number) {
  return requisitar<RegistroGenerico>(`/api/frota/importacoes/mapeamento/${fornecedorId}`);
}

export async function salvarMapeamentoImportacaoFrota(fornecedorId: number, mapeamento: RegistroGenerico) {
  return requisitar<RegistroGenerico>(`/api/frota/importacoes/mapeamento/${fornecedorId}`, {
    method: 'POST',
    body: JSON.stringify({ mapeamento })
  });
}

export async function importarDespesasFrota(dados: RegistroGenerico) {
  return requisitar<RegistroGenerico>('/api/frota/importacoes', { method: 'POST', body: JSON.stringify(dados) });
}

export async function listarConfiguracoesFrota() {
  return requisitar<RegistroGenerico>('/api/frota/configuracoes');
}

export async function salvarConfiguracoesFrota(dados: RegistroGenerico) {
  return requisitar<RegistroGenerico>('/api/frota/configuracoes', { method: 'POST', body: JSON.stringify(dados) });
}

export async function listarNotasLogistica(filtros?: RegistroGenerico) {
  return requisitar<RegistroGenerico[]>(`/api/logistica/notas${montarQuery(filtros)}`);
}

export async function listarProdutosNotaLogistica(id: number) {
  return requisitar<{ nota: RegistroGenerico; itens: RegistroGenerico[] }>(`/api/logistica/notas/${id}/produtos`);
}

export async function listarMdfesLogistica(filtros?: RegistroGenerico) {
  return requisitar<RegistroGenerico[]>(`/api/logistica/mdfes${montarQuery(filtros)}`);
}

export async function obterMdfeLogistica(id: number) {
  return requisitar<RegistroGenerico>(`/api/logistica/mdfes/${id}`);
}

export async function listarEventosMdfeLogistica(id: number) {
  return requisitar<RegistroGenerico[]>(`/api/logistica/mdfes/${id}/eventos`);
}

export async function sincronizarEventosMdfeLogistica(id: number) {
  return requisitar<RegistroGenerico>(`/api/logistica/mdfes/${id}/sincronizar-eventos`, { method: 'POST', body: JSON.stringify({}) });
}

export async function listarNotasComCargaMdfeLogistica(filtros?: RegistroGenerico) {
  return requisitar<RegistroGenerico[]>(`/api/logistica/notas-com-carga-mdfe${montarQuery(filtros)}`);
}

export async function listarSolicitacoesMdfeParaEncerrarLogistica() {
  return requisitar<RegistroGenerico[]>('/api/logistica/solicitacoes-mdfe/para-encerrar');
}

export async function listarPercursosLogistica() {
  return requisitar<RegistroGenerico[]>('/api/logistica/percursos');
}

export async function listarConfiguracoesLogistica() {
  return requisitar<RegistroGenerico>('/api/logistica/configuracoes');
}

export async function salvarConfiguracoesLogistica(dados: RegistroGenerico) {
  return requisitar<RegistroGenerico>('/api/logistica/configuracoes', { method: 'POST', body: JSON.stringify(dados) });
}

export async function salvarPercursoLogistica(dados: RegistroGenerico) {
  return requisitar<RegistroGenerico>('/api/logistica/percursos', { method: 'POST', body: JSON.stringify(dados) });
}

export async function excluirPercursoLogistica(id: number) {
  return requisitar<RegistroGenerico>(`/api/logistica/percursos/${id}`, { method: 'DELETE' });
}

export async function listarCargasLogistica(filtros?: RegistroGenerico) {
  return requisitar<RegistroGenerico[]>(`/api/logistica/cargas${montarQuery(filtros)}`);
}

export async function salvarCargaLogistica(dados: RegistroGenerico) {
  return requisitar<RegistroGenerico>('/api/logistica/cargas', { method: 'POST', body: JSON.stringify(dados) });
}

export async function excluirCargaLogistica(id: number) {
  return requisitar<RegistroGenerico>(`/api/logistica/cargas/${id}`, { method: 'DELETE' });
}

export async function obterCargaLogistica(id: number) {
  return requisitar<RegistroGenerico>(`/api/logistica/cargas/${id}`);
}

export async function adicionarNotaCargaLogistica(id: number, dados: RegistroGenerico) {
  return requisitar<RegistroGenerico>(`/api/logistica/cargas/${id}/notas`, { method: 'POST', body: JSON.stringify(dados) });
}

export async function removerNotaCargaLogistica(cargaId: number, notaId: number, dados: RegistroGenerico = {}) {
  return requisitar<RegistroGenerico>(`/api/logistica/cargas/${cargaId}/notas/${notaId}`, { method: 'DELETE', body: JSON.stringify(dados) });
}

export async function prepararGeracaoMdfeLogistica(id: number) {
  return requisitar<RegistroGenerico>(`/api/logistica/cargas/${id}/preparar-mdfe`, { method: 'POST', body: JSON.stringify({}) });
}

export async function gerarMdfeLogistica(id: number, dados: RegistroGenerico) {
  return requisitar<RegistroGenerico>(`/api/logistica/cargas/${id}/gerar-mdfe`, { method: 'POST', body: JSON.stringify(dados) });
}

export async function transmitirMdfeLogistica(id: number) {
  return requisitar<RegistroGenerico>(`/api/logistica/solicitacoes-mdfe/${id}/transmitir`, { method: 'POST', body: JSON.stringify({}) });
}

export async function removerNotaSolicitacaoMdfeLogistica(id: number, notaId: number) {
  return requisitar<RegistroGenerico>(`/api/logistica/solicitacoes-mdfe/${id}/notas/${notaId}`, { method: 'DELETE' });
}

export async function registrarAutorizacaoMdfeLogistica(id: number, dados: RegistroGenerico) {
  return requisitar<RegistroGenerico>(`/api/logistica/solicitacoes-mdfe/${id}/registrar-autorizacao`, { method: 'POST', body: JSON.stringify(dados) });
}

export async function cancelarSolicitacaoMdfeLogistica(id: number, motivo: string) {
  return requisitar<RegistroGenerico>(`/api/logistica/solicitacoes-mdfe/${id}/cancelar`, { method: 'POST', body: JSON.stringify({ motivo }) });
}

export async function encerrarSolicitacaoMdfeLogistica(id: number, motivo: string) {
  return requisitar<RegistroGenerico>(`/api/logistica/solicitacoes-mdfe/${id}/encerrar`, { method: 'POST', body: JSON.stringify({ motivo }) });
}

export async function listarEventosSolicitacaoMdfeLogistica(id: number) {
  return requisitar<RegistroGenerico[]>(`/api/logistica/solicitacoes-mdfe/${id}/eventos`);
}

export async function sincronizarEventosSolicitacaoMdfeLogistica(id: number) {
  return requisitar<RegistroGenerico>(`/api/logistica/solicitacoes-mdfe/${id}/sincronizar-eventos`, { method: 'POST', body: JSON.stringify({}) });
}

export async function obterDamdfeHtmlLogistica(id: number) {
  const token = localStorage.getItem('controlSHubToken');
  const resposta = await fetch(`${API_BASE}/api/logistica/solicitacoes-mdfe/${id}/damdfe`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {}
  });
  const textoResposta = await resposta.text();
  if (!resposta.ok) {
    try {
      const payload = JSON.parse(textoResposta);
      throw new Error(payload?.erro?.mensagem ?? 'Falha ao gerar DAMDFE.');
    } catch (error) {
      if (error instanceof Error && error.message !== 'Unexpected end of JSON input') throw error;
      throw new Error(textoResposta || 'Falha ao gerar DAMDFE.');
    }
  }
  return textoResposta;
}

export function urlDamdfeLogistica(id: number) {
  return `${API_BASE}/api/logistica/solicitacoes-mdfe/${id}/damdfe`;
}

export async function listarEdisTransportadoraLogistica(filtros?: RegistroGenerico) {
  return requisitar<RegistroGenerico[]>(`/api/logistica/edis-transportadora${montarQuery(filtros)}`);
}

export async function obterEdiTransportadoraLogistica(id: number) {
  return requisitar<RegistroGenerico>(`/api/logistica/edis-transportadora/${id}`);
}

export async function gerarEdisTransportadoraLogistica(dados: RegistroGenerico) {
  return requisitar<RegistroGenerico>('/api/logistica/edis-transportadora/gerar', { method: 'POST', body: JSON.stringify(dados) });
}

export async function adicionarNotaEdiTransportadoraLogistica(id: number, dados: RegistroGenerico) {
  return requisitar<RegistroGenerico>(`/api/logistica/edis-transportadora/${id}/notas`, { method: 'POST', body: JSON.stringify(dados) });
}

export async function removerNotaEdiTransportadoraLogistica(id: number, notaId: number) {
  return requisitar<RegistroGenerico>(`/api/logistica/edis-transportadora/${id}/notas/${notaId}`, { method: 'DELETE' });
}

export async function trocarTransportadoraNotasEdiLogistica(id: number, dados: RegistroGenerico) {
  return requisitar<RegistroGenerico>(`/api/logistica/edis-transportadora/${id}/trocar-transportadora`, { method: 'POST', body: JSON.stringify(dados) });
}

export async function excluirEdiTransportadoraLogistica(id: number) {
  return requisitar<RegistroGenerico>(`/api/logistica/edis-transportadora/${id}`, { method: 'DELETE' });
}

export async function obterEdiTransportadoraHtmlLogistica(id: number) {
  const token = localStorage.getItem('controlSHubToken');
  const resposta = await fetch(`${API_BASE}/api/logistica/edis-transportadora/${id}/impressao`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {}
  });
  const textoResposta = await resposta.text();
  if (!resposta.ok) {
    try {
      const payload = JSON.parse(textoResposta);
      throw new Error(payload?.erro?.mensagem ?? 'Falha ao gerar impressao do EDI.');
    } catch (error) {
      if (error instanceof Error && error.message !== 'Unexpected end of JSON input') throw error;
      throw new Error(textoResposta || 'Falha ao gerar impressao do EDI.');
    }
  }
  return textoResposta;
}

export async function finalizarCargaLogistica(id: number) {
  return requisitar<RegistroGenerico>(`/api/logistica/cargas/${id}/finalizar`, { method: 'POST', body: JSON.stringify({}) });
}

export async function reabrirCargaLogistica(id: number, motivo: string) {
  return requisitar<RegistroGenerico>(`/api/logistica/cargas/${id}/reabrir`, { method: 'POST', body: JSON.stringify({ motivo }) });
}

export async function obterRomaneioLogistica(id: number) {
  return requisitar<RegistroGenerico>(`/api/logistica/cargas/${id}/romaneio`);
}

export async function obterContextoKmFrota() {
  return requisitar<RegistroGenerico>('/api/frota/km/contexto');
}

export async function listarPedidosVendaFrota() {
  return requisitar<RegistroGenerico[]>('/api/frota/pedidos-venda');
}

export async function salvarPedidoVendaFrota(dados: RegistroGenerico) {
  return requisitar<RegistroGenerico>('/api/frota/pedidos-venda', { method: 'POST', body: JSON.stringify(dados) });
}

export async function excluirPedidoVendaFrota(id: number) {
  return requisitar<RegistroGenerico>(`/api/frota/pedidos-venda/${id}`, { method: 'DELETE' });
}

export async function obterCalendarioKmFrota(filtros?: RegistroGenerico) {
  return requisitar<RegistroGenerico>(`/api/frota/km/calendario${montarQuery(filtros)}`);
}

export async function listarApontamentosKmFrota(filtros?: RegistroGenerico) {
  return requisitar<{ linhas: RegistroGenerico[]; totalizadores: RegistroGenerico }>(`/api/frota/km/apontamentos${montarQuery(filtros)}`);
}

export async function salvarApontamentoKmFrota(dados: RegistroGenerico) {
  return requisitar<RegistroGenerico>('/api/frota/km/apontamentos', { method: 'POST', body: JSON.stringify(dados) });
}

export async function excluirApontamentoKmFrota(id: number) {
  return requisitar<RegistroGenerico>(`/api/frota/km/apontamentos/${id}`, { method: 'DELETE' });
}

export async function validarApontamentosKmFrota(ids: number[], validado = true) {
  return requisitar<RegistroGenerico>('/api/frota/km/validar-lote', { method: 'POST', body: JSON.stringify({ ids, validado }) });
}

export async function cancelarApontamentosKmFrota(ids: number[], motivo_id: number, observacao?: string) {
  return requisitar<RegistroGenerico>('/api/frota/km/cancelar-lote', { method: 'POST', body: JSON.stringify({ ids, motivo_id, observacao }) });
}

export async function listarIntegracaoAmazon(status: string, busca: string, pagina: number) {
  return requisitar<RegistroGenerico>('/api/dashboard/amazon?' + new URLSearchParams({ status, busca, pagina: String(pagina) }));
}

export async function detalharIntegracaoAmazon(id: string) {
  return requisitar<RegistroGenerico>('/api/dashboard/amazon/' + encodeURIComponent(id));
}

export async function lerConfiguracaoIntegracaoAmazon() {
  return requisitar<RegistroGenerico>('/api/dashboard/amazon/configuracao');
}

export async function salvarConfiguracaoIntegracaoAmazon(dados: Record<string, unknown>) {
  return requisitar<RegistroGenerico>('/api/dashboard/amazon/configuracao', { method: 'POST', body: JSON.stringify(dados) });
}

export async function testarConfiguracaoIntegracaoAmazon() {
  return requisitar<RegistroGenerico>('/api/dashboard/amazon/configuracao/testar',{method:'POST',body:'{}'});
}

export async function listarIntegracaoMarketplace(canal: string, status: string, busca: string, pagina: number) {
  return requisitar<RegistroGenerico>('/api/dashboard/marketplace?' + new URLSearchParams({canal,status,busca,pagina:String(pagina)}));
}
export async function detalharIntegracaoMarketplace(chave: string) {
  const [canal,id]=chave.split(':');
  if(!['AMAZON','MERCADO_LIVRE'].includes(canal)||!/^\d+$/.test(id??''))throw new Error('Registro inválido');
  return requisitar<RegistroGenerico>('/api/dashboard/marketplace/'+encodeURIComponent(canal)+'/'+encodeURIComponent(id));
}

export async function obterEdiTransportadoraPdfLogistica(id:number){
  return requisitar<{pdf_base64:string;nome_arquivo:string}>(`/api/logistica/edis-transportadora/${id}/pdf`);
}
