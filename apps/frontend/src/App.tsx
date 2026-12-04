import {requisitarWms as consultarWmsCadastro} from './servicos/api';
import './usuarios-cadastro.css';
import {filtrarExatoOuContem as filtrarUsuariosExato} from './servicos/pesquisa';
import {ModalWms} from './componentes/ModalWms';
import {LocaisUsuarioBalanco} from './modulos/logistica/BalancoWms';
import {configurarNavegacaoMobile,podeVerConfiguracoesLogistica} from './modulos/logistica/navegacaoMobile';
import './logistica-mobile.css';
import {ExportarExcel} from './componentes/ExportarExcel';
import {
    BarChart3,
  Boxes,
  Building2,
  Columns3,
  FileCode2,
  FileUp,
  Globe2,
  LayoutDashboard,
  PackageSearch,

  LogOut,
    RefreshCw,
  Settings,
  SlidersHorizontal,
  Sparkles,

  ShieldCheck,
  Truck,
  Users,
  WalletCards
} from 'lucide-react';
import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, ReactNode, UIEvent } from 'react';
import * as XLSX from 'xlsx';



async function obterSessaoAtualLocal() {
  const token = localStorage.getItem('controlSHubToken');
  const apiBase = import.meta.env.VITE_API_BASE ?? '';

  const resposta = await fetch(`${apiBase}/api/auth/sessao`, {
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    }
  });

  const payload = await resposta.json().catch(() => null);

  if (!resposta.ok || payload?.sucesso === false) {
    throw Object.assign(new Error(payload?.erro?.mensagem ?? payload?.message ?? 'Sessão inválida ou expirada.'),{status:resposta.status});
  }

  return payload?.dados ?? payload;
}


import {
  buscarFonteDasTelas,
  buscarFiltrosDashboardCotacao,
  buscarIndicadoresCotacao,
  buscarIdentidadePortalTransportadora,
  buscarCotacaoPublica,
  adicionarTransportadoraCotacao,
  alterarEtapaCotacao,
  alterarValorFreteManual,
  EmpresaUsuario,
  alterarSenhaLogin,
  entrar,
  entrarPortalTransportadora,
  excluirEmpresa,
  excluirEtapa,
  excluirPerfil,
  excluirTransportadoraCotacao,
  excluirTransportadora,
  excluirUsuario,
  escolherTransportadora,
  FonteTela,
  validarCredenciaisLogin,
  gerarNovoLinkCotacao,
  gerarAcessoPortalTransportadora,
  enviarCotacoesMassa,
  listarAuditorias,
  listarConfiguracoesEmail,
  listarCotacoes,
  listarEmpresas,
  listarEtapas,
  listarKanbanCotacoes,
  listarMotivosEscolhaTransportadora,
  listarMotivosPrejuizoLogistico,
  listarOrigensComerciaisCotacao,
  listarPedidosEnvioMassa,
  listarParametrosSistema,
  listarPermissoesPerfil,
  listarPerfis,
  listarTransportadoras,
  listarCotacoesPortalTransportadora,
  listarPendenciasPortalTransportadoraInterno,
  listarUsuarios,
  obterCotacao,
  obterMinhaConfiguracaoEmail,
  obterSessaoPortalTransportadora,
  obterStatusN8n,
  obterStatusIntegracaoFrota,
  prepararEnvioMassa,
  RegistroGenerico,
  registrarTimelineCotacao,
  reprocessarEscolhaAutomaticaCotacao,
  reprocessarEscolhaAutomaticaEtapa,
  responderCotacaoPublica,
  salvarEmpresa,
  salvarConfiguracaoEmail,
  salvarEtapa,
  salvarPerfil,
  salvarPermissoesPerfil,
  salvarPreferenciasInterface,
  salvarMotivoEscolhaTransportadora,
  salvarMotivoPrejuizoCotacao,
  salvarMotivoPrejuizoLogistico,
  salvarParametrosSistema,
  salvarTransportadora,
  salvarUsuario,
  salvarMinhaConfiguracaoEmail,
  testarConfiguracaoEmail,
  testarMinhaConfiguracaoEmail,
  trocarEmpresa,
  UsuarioLogado
} from './servicos/api';
import {
  AtributosPim,
  CargaSqlServerPim,
    ConfiguracoesPim,
  ComparacaoConcorrentesPim,
  ConcorrentesDeParaPim,
  ConexoesSqlServerPim,

  DashboardPim,
  ImportacaoPim,
  LogoProdutoCentral,
  PainelPimGenerico,
  ProdutosPim
} from './modulos/cadastro_produto_central/Pim';
import { AprovacaoCadastro } from './modulos/cadastro_produto_central/AprovacaoCadastro';

const CHAVE_FILTROS_KANBAN = 'controlSHubKanbanFiltros';

function lerFiltrosKanbanSalvos(): Record<string, any> {
  try {
    return JSON.parse(localStorage.getItem(CHAVE_FILTROS_KANBAN) ?? '{}');
  } catch {
    return {};
  }
}
import {
  BiConsultasEditor,
  BiContasReceberFinanceiro,
  BiDepartamentosAuxiliares,
  BiFontesDados,
  BiLogsExecucao,
  BiMotoristasPessoas,
  BiSemPermissao,
  BiTemplates,
  BusinessIntelligenceDashboards,
  menusBusinessIntelligence,
  permissoesMenuBi,
  usuarioPodeBi
} from './modulos/business_intelligence/BusinessIntelligence';
import {
  ApontamentoKmMobileFrota,
  LogoFrota,
  LogoKm,
  menusFrota,
  ModuloFrota,
  permissoesMenuFrota,
  TelaFrota
} from './modulos/frota/Frota';
import {
  LogoLogistica,
  menusLogistica,
  ModuloLogistica,
  permissoesMenuLogistica,
  TelaLogistica
} from './modulos/logistica/Logistica';

import './menu-lateral.css';
import { DashboardMarketplace } from './DashboardMarketplace';
import { ConfiguracaoAmazon } from './ConfiguracaoAmazon';


type TelaAtual =
  | 'dashboard'
  | 'cotacoes'
  | 'envioMassa'
  | 'kanban'
  | 'transportadoras'
  | 'empresas'
  | 'usuarios'
  | 'perfis'
  | 'direitos'
  | 'etapas'
  | 'auditoria'
  | 'emailConfiguracoes'
  | 'configuracoes'
  | 'pimDashboard'
  | 'pimProdutos'
  | 'pimConjuntos'
  | 'pimComponentes'
  | 'pimSkus'
  | 'pimAtributos'
  | 'pimCanais'
  | 'pimConcorrentesDePara'
  | 'pimConcorrentes'
  | 'pimImportacao'

  | 'pimSqlConexoes'
  | 'pimSqlCargas'
  | 'pimAssets'
  | 'pimWorkflows'
  | 'pimAprovacoes'
  | 'pimIa'
  | 'pimIntegracoes'
  | 'pimAuditoria'
  | 'pimConfiguracoes'
  | 'pimUsuarios'
  | 'pimPerfis'
  | 'pimDireitos'
  | 'biWorkflow'
  | 'biDashboards'
  | 'biFontesDados'
  | 'biConsultas'
  | 'biTemplates'
  | 'biLogs'
  | 'biDepartamento'
  | 'biMotoristaPessoa'
  | 'biContasReceber'
  | 'biAmazon'
  | 'biAmazonConfig'
  | 'biUsuarios'
  | 'biPerfis'
  | 'biDireitos'
  | TelaFrota
  | TelaLogistica;

type ModuloAtual = 'cotacao_frete' | 'cadastro_produto_central' | 'business_intelligence' | 'frota' | 'km_mobile' | 'logistica';

type DetalheCotacaoNormalizado = {
  cotacao: RegistroGenerico;
  itens: RegistroGenerico[];
  transportadoras: RegistroGenerico[];
  historicos: RegistroGenerico[];
  timeline?: RegistroGenerico[];
  notasFiscais?: RegistroGenerico[];
  ctes?: RegistroGenerico[];
  outrasCotacoes?: RegistroGenerico[];
};

const menus: { id: TelaAtual; nome: string; icone: typeof LayoutDashboard }[] = [
  { id: 'dashboard' as TelaAtual, nome: 'Dashboard', icone: LayoutDashboard },
  { id: 'cotacoes' as TelaAtual, nome: 'Cotações', icone: Truck },
  { id: 'envioMassa' as TelaAtual, nome: 'Envio Cotação', icone: Truck },
  { id: 'kanban' as TelaAtual, nome: 'Kanban', icone: Columns3 },
  { id: 'transportadoras' as TelaAtual, nome: 'Transportadoras', icone: Truck },
  { id: 'etapas' as TelaAtual, nome: 'Etapas Kanban', icone: Columns3 },
  { id: 'empresas' as TelaAtual, nome: 'Empresas', icone: Building2 },
  { id: 'usuarios' as TelaAtual, nome: 'Usuários', icone: Users },
  { id: 'perfis' as TelaAtual, nome: 'Perfis e Direitos', icone: ShieldCheck },
  { id: 'direitos' as TelaAtual, nome: 'Permissões', icone: ShieldCheck },
  { id: 'auditoria' as TelaAtual, nome: 'Auditoria', icone: FileCode2 },
  { id: 'emailConfiguracoes' as TelaAtual, nome: 'Config. E-mail', icone: Settings },
  { id: 'configuracoes' as TelaAtual, nome: 'Configurações', icone: Settings }
];

const menusAdminModulo: { id: TelaAtual; nome: string; icone: typeof LayoutDashboard }[] = [
  { id: 'usuarios' as TelaAtual, nome: 'Usuários', icone: Users },
  { id: 'perfis' as TelaAtual, nome: 'Perfis e Direitos', icone: ShieldCheck },
  { id: 'direitos' as TelaAtual, nome: 'Permissões', icone: ShieldCheck }
];

const menusCadastroProduto: { id: TelaAtual; nome: string; icone: typeof LayoutDashboard; grupo?: string }[] = [
  { id: 'pimDashboard' as TelaAtual, nome: 'Dashboard', icone: LayoutDashboard },
  { id: 'pimConjuntos' as TelaAtual, nome: 'Conjuntos', icone: Boxes },
  { id: 'pimAtributos' as TelaAtual, nome: 'Atributos', icone: SlidersHorizontal },
  { id: 'pimCanais' as TelaAtual, nome: 'Plataformas', icone: Globe2 },
  { id: 'pimConcorrentesDePara' as TelaAtual, nome: 'Concorrentes', icone: Globe2 },
  { id: 'pimConcorrentes' as TelaAtual, nome: 'Enriquecimento', icone: Sparkles },
  { id: 'pimAprovacoes' as TelaAtual, nome: 'Aprovação', icone: ShieldCheck },
  { id: 'pimUsuarios' as TelaAtual, nome: 'Usuários', icone: Users, grupo: 'Configurações' },
  { id: 'pimPerfis' as TelaAtual, nome: 'Perfis e Direitos', icone: ShieldCheck, grupo: 'Configurações' },
  { id: 'pimDireitos' as TelaAtual, nome: 'Permissões', icone: ShieldCheck, grupo: 'Configurações' },
  { id: 'pimConfiguracoes' as TelaAtual, nome: 'Parâmetros', icone: Settings, grupo: 'Configurações' }
];

const permissoesPorMenu: Partial<Record<TelaAtual, string[]>> = {
  dashboard: ['UTILIZA_COTACAO_FRETE'],
  cotacoes: ['UTILIZA_COTACAO_FRETE'],
  envioMassa: ['UTILIZA_COTACAO_FRETE'],
  kanban: ['UTILIZA_COTACAO_FRETE'],
  transportadoras: ['UTILIZA_COTACAO_FRETE'],
  etapas: ['UTILIZA_COTACAO_FRETE'],
  empresas: ['ADMINISTRAR_EMPRESAS'],
  usuarios: ['ADMINISTRAR_USUARIOS'],
  perfis: ['ADMINISTRAR_PERFIS'],
  direitos: ['ADMINISTRAR_PERFIS'],
  auditoria: ['VISUALIZAR_AUDITORIA'],
  emailConfiguracoes: ['CONFIGURAR_EMAIL'],
  configuracoes: ['ADMINISTRAR_EMPRESAS']
};

const permissoesMenuPim: Partial<Record<TelaAtual, string[]>> = {
  pimDashboard: ['PIM_VISUALIZAR_DASHBOARD', 'VISUALIZAR_CADASTRO_PRODUTO_CENTRAL'],
  pimProdutos: ['PIM_VISUALIZAR_PRODUTOS', 'VISUALIZAR_CADASTRO_PRODUTO_CENTRAL'],
  pimConjuntos: ['PIM_VISUALIZAR_CONJUNTOS', 'PIM_VISUALIZAR_PRODUTOS', 'VISUALIZAR_CADASTRO_PRODUTO_CENTRAL'],
  pimComponentes: ['PIM_VISUALIZAR_COMPONENTES', 'VISUALIZAR_CADASTRO_PRODUTO_CENTRAL'],
  pimSkus: ['PIM_VISUALIZAR_SKUS', 'PIM_VISUALIZAR_PRODUTOS', 'VISUALIZAR_CADASTRO_PRODUTO_CENTRAL'],
  pimAtributos: ['PIM_VISUALIZAR_ATRIBUTOS', 'CONFIGURAR_ATRIBUTOS_PIM'],
    pimCanais: ['PIM_VISUALIZAR_INTEGRACOES', 'CONFIGURAR_CANAIS_PIM'],
  pimConcorrentesDePara: ['PIM_VISUALIZAR_INTEGRACOES', 'CONFIGURAR_CANAIS_PIM', 'VISUALIZAR_CADASTRO_PRODUTO_CENTRAL'],
  pimConcorrentes: ['PIM_VISUALIZAR_INTEGRACOES', 'CONFIGURAR_CANAIS_PIM', 'VISUALIZAR_CADASTRO_PRODUTO_CENTRAL'],
  pimImportacao: ['PIM_VISUALIZAR_IMPORTACAO', 'PIM_IMPORTAR', 'IMPORTAR_PLANILHA_PIM'],

  pimSqlConexoes: ['PIM_VISUALIZAR_IMPORTACAO', 'PIM_IMPORTAR', 'GERENCIAR_INTEGRACOES_PIM'],
  pimSqlCargas: ['PIM_VISUALIZAR_IMPORTACAO', 'PIM_IMPORTAR', 'IMPORTAR_PLANILHA_PIM'],
  pimAssets: ['PIM_VISUALIZAR_ASSETS', 'GERENCIAR_IMAGENS_PIM'],
  pimWorkflows: ['PIM_VISUALIZAR_WORKFLOW', 'VISUALIZAR_CADASTRO_PRODUTO_CENTRAL'],
  pimAprovacoes: ['PIM_VISUALIZAR_APROVACAO', 'PIM_APROVAR', 'PIM_REJEITAR', 'APROVAR_PRODUTO_PIM'],
  pimIa: ['PIM_VISUALIZAR_INTEGRACOES', 'CONFIGURAR_CANAIS_PIM', 'VISUALIZAR_CADASTRO_PRODUTO_CENTRAL'],
  pimIntegracoes: ['PIM_VISUALIZAR_INTEGRACOES', 'GERENCIAR_INTEGRACOES_PIM'],
  pimAuditoria: ['PIM_VISUALIZAR_AUDITORIA', 'VISUALIZAR_AUDITORIA_PIM'],
  pimConfiguracoes: ['PIM_VISUALIZAR_CONFIGURACOES', 'CONFIGURAR_MODULO_PIM'],
  pimUsuarios: ['ADMINISTRAR_USUARIOS'],
  pimPerfis: ['ADMINISTRAR_PERFIS'],
  pimDireitos: ['ADMINISTRAR_PERFIS'],
  empresas: ['ADMINISTRAR_EMPRESAS'],
  usuarios: ['ADMINISTRAR_USUARIOS'],
  perfis: ['ADMINISTRAR_PERFIS'],
  direitos: ['ADMINISTRAR_PERFIS'],
  configuracoes: ['ADMINISTRAR_EMPRESAS']
};

const permissoesMenuFrotaTela: Partial<Record<TelaAtual, string[]>> = permissoesMenuFrota as Partial<Record<TelaAtual, string[]>>;

function usuarioPodeVerMenu(usuario: UsuarioLogado, telaMenu: TelaAtual) {
  if (usuario.superadmin || usuario.administrador) {
    return true;
  }
  const permissoesNecessarias = permissoesPorMenu[telaMenu] ?? [];
  if (!permissoesNecessarias.length) {
    return true;
  }
  const permissoesUsuario = new Set(usuario.permissoes ?? []);
  return permissoesNecessarias.some((permissao) => permissoesUsuario.has(permissao));
}

function usuarioPodeVerMenuPim(usuario: UsuarioLogado, telaMenu: TelaAtual) {
  if (usuario.superadmin || usuario.administrador) {
    return true;
  }
  const permissoesNecessarias = permissoesMenuPim[telaMenu] ?? [];
  if (!permissoesNecessarias.length) {
    return true;
  }
  const permissoesUsuario = new Set(usuario.permissoes ?? []);
  return permissoesNecessarias.some((permissao) => permissoesUsuario.has(permissao));
}

function usuarioPodeVerMenuBi(usuario: UsuarioLogado, telaMenu: TelaAtual) {
  if (telaMenu === 'biAmazonConfig') return usuario.superadmin || Boolean(usuario.permissoes?.includes('BI_CONFIGURAR_AMAZON'));
  if (telaMenu === 'biAmazon') return usuario.superadmin || Boolean(usuario.permissoes?.includes('BI_VISUALIZAR_AMAZON'));
  if (usuario.superadmin || usuario.administrador) {
    return true;
  }
  const permissoesNecessarias = permissoesMenuBi[String(telaMenu)] ?? [];
  if (!permissoesNecessarias.length) {
    return true;
  }
  const permissoesUsuario = new Set(usuario.permissoes ?? []);
  return permissoesNecessarias.some((permissao) => permissoesUsuario.has(permissao));
}

function usuarioPodeVerMenuFrota(usuario: UsuarioLogado, telaMenu: TelaAtual) {
  if (usuario.superadmin || usuario.administrador) {
    return true;
  }
  const permissoesNecessarias = permissoesMenuFrotaTela[telaMenu] ?? [];
  if (!permissoesNecessarias.length) {
    return true;
  }
  const permissoesUsuario = new Set(usuario.permissoes ?? []);
  return permissoesNecessarias.some((permissao) => permissoesUsuario.has(permissao));
}

function usuarioPodeVerMenuLogistica(usuario: UsuarioLogado, telaMenu: TelaAtual) {
  if (usuario.superadmin || usuario.administrador) {
    return true;
  }
  const permissoesNecessarias = permissoesMenuLogistica[telaMenu as TelaLogistica] ?? [];
  if (!permissoesNecessarias.length) {
    return true;
  }
  const permissoesUsuario = new Set(usuario.permissoes ?? []);
  return permissoesNecessarias.some((permissao) => permissoesUsuario.has(permissao));
}


const rotasPorTela: Record<TelaAtual, string> = {
  dashboard: '/Dashboard',
  cotacoes: '/Cotacao_Frete',
  envioMassa: '/Cotacao_Frete/Envio_Massa',
  kanban: '/Cotacao_Frete/Kanban',
  transportadoras: '/Cotacao_Frete/Transportadoras',
  empresas: '/Empresas',
  usuarios: '/Usuarios',
  perfis: '/Perfis_Direitos',
  direitos: '/Matriz_Permissoes',
  etapas: '/Cotacao_Frete/Etapas_Kanban',
  auditoria: '/Auditoria',
  emailConfiguracoes: '/Configuracoes_Email',
  configuracoes: '/Configuracoes',
  pimDashboard: '/Cadastro_Produto_Central/Dashboard',
  pimProdutos: '/Cadastro_Produto_Central/Produtos',
  pimConjuntos: '/Cadastro_Produto_Central/Conjuntos',
  pimComponentes: '/Cadastro_Produto_Central/Componentes',
  pimSkus: '/Cadastro_Produto_Central/SKUs',
  pimAtributos: '/Cadastro_Produto_Central/Atributos',
    pimCanais: '/Cadastro_Produto_Central/Canais',
  pimConcorrentesDePara: '/Cadastro_Produto_Central/Concorrentes_DePara',
  pimConcorrentes: '/Cadastro_Produto_Central/Concorrentes',
  pimImportacao: '/Cadastro_Produto_Central/Importacao',

  pimSqlConexoes: '/Cadastro_Produto_Central/Conexoes_SQL',
  pimSqlCargas: '/Cadastro_Produto_Central/Carga_SQL',
  pimAssets: '/Cadastro_Produto_Central/Assets',
  pimWorkflows: '/Cadastro_Produto_Central/Workflows',
  pimAprovacoes: '/Cadastro_Produto_Central/Aprovacoes',
  pimIa: '/Cadastro_Produto_Central/IA',
  pimIntegracoes: '/Cadastro_Produto_Central/Integracoes',
  pimAuditoria: '/Cadastro_Produto_Central/Auditoria',
  pimConfiguracoes: '/Cadastro_Produto_Central/Configuracoes',
  pimUsuarios: '/Cadastro_Produto_Central/Usuarios',
  pimPerfis: '/Cadastro_Produto_Central/Perfis_Direitos',
  pimDireitos: '/Cadastro_Produto_Central/Matriz_Permissoes',
  biWorkflow: '/Business_Intelligence/Workflow',
  biDashboards: '/Business_Intelligence/Dashboards',
  biFontesDados: '/Business_Intelligence/Fontes_Dados',
  biConsultas: '/Business_Intelligence/Consultas',
  biTemplates: '/Business_Intelligence/Templates',
  biLogs: '/Business_Intelligence/Logs',
  biDepartamento: '/Business_Intelligence/Cadastros_Auxiliares/Departamento',
  biMotoristaPessoa: '/Business_Intelligence/Cadastros_Auxiliares/Motorista_Pessoa',
  biContasReceber: '/Business_Intelligence/Financeiro/Contas_a_Receber',
  biAmazon: '/Business_Intelligence/Ecommerce/Amazon',
  biAmazonConfig: '/Business_Intelligence/Configuracoes/Amazon',
  biUsuarios: '/Business_Intelligence/Usuarios',
  biPerfis: '/Business_Intelligence/Perfis_Direitos',
  biDireitos: '/Business_Intelligence/Matriz_Permissoes',
  frotaDashboard: '/Frota/Dashboard',
  frotaDepartamentos: '/Frota/Departamentos',
  frotaMotoristas: '/Frota/Motoristas',
  frotaVeiculos: '/Frota/Veiculos',
  frotaTiposDespesas: '/Frota/Tipos_Despesas',
  frotaFornecedores: '/Frota/Fornecedores',
  frotaDespesaTipo: '/Frota/Despesa_Tipo',
  frotaMotivosCancelamento: '/Frota/Motivos_Cancelamento',
  frotaMotivosSemPedido: '/Frota/Motivos_Sem_Pedido',
  frotaPedidosVenda: '/Frota/Pedidos_Venda',
  frotaKmApontamento: '/Frota/KM_Apontamento',
  frotaKmMobile: '/KM_Mobile',
  frotaKmValidacao: '/Frota/KM_Validacao',
  frotaImportacao: '/Frota/Importacao',
  frotaValidacao: '/Frota/Validacao',
  frotaConfiguracoes: '/Frota/Configuracoes',
  logisticaCargas: '/Logistica/Cargas',
  logisticaProdutos: '/Logistica/Produtos',
  logisticaSeparacao: '/Logistica/Separacao',
  logisticaEstoque: '/Logistica/Estoque',
  logisticaConferencia: '/Logistica/ConferenciaEstoque',
  logisticaBuscaProduto: '/Logistica/BuscaProduto',
  logisticaIdentificacao: '/Logistica/Identificacao',
  logisticaEnderecamentoProduto: '/Logistica/EnderecamentoProduto',
  logisticaSeminovos:'/Logistica/Seminovos',
  logisticaEntradaCompras:'/Logistica/EntradaCompras',
  logisticaPrioridadesSeparacao:'/Logistica/PrioridadesSeparacao',
  logisticaSaidaConferencia:'/Logistica/SaidaConferencia',
  logisticaExpedicao:'/Logistica/Expedicao',
  logisticaWorkflowCompras:'/Logistica/Workflow_Entrada_Compras',
  logisticaUnidadesCompras:'/Logistica/Unidades_Recebimento_Compras',
  logisticaAvarias:'/Logistica/Avarias',
  logisticaExcecoesSerie:'/Logistica/ExcecoesSerie',
  logisticaBarracoes:'/Logistica/Barracoes',
  logisticaEnderecos: '/Logistica/Enderecos',
  logisticaEnderecamento: '/Logistica/Enderecamento',
  logisticaMovimentos: '/Logistica/Movimentacoes',
  logisticaContagens: '/Logistica/Contagens',
  logisticaMapa: '/Logistica/Mapa',
  logisticaNotas: '/Logistica/Notas',
  logisticaMdfes: '/Logistica/MDFes',
  logisticaPercursos: '/Logistica/Percursos',
  logisticaVeiculosTransportadora:'/Logistica/Veiculos_Transportadora',
  logisticaVeiculos: '/Logistica/Veiculos',
  logisticaMotoristas: '/Logistica/Motoristas',
  logisticaTransportadoras: '/Logistica/Transportadoras',
  logisticaConfiguracoes: '/Logistica/Configuracoes'
};

const MODELO_EMAIL_TRANSPORTADORA_PADRAO = `<div style="font-family:Arial,sans-serif;color:#172033">
  <p>Olá, TRANSPORTADORA.</p>
  <p>Solicitamos a cotação de frete dos documentos abaixo:</p>
  <p>DOCUMENTOS</p>
  <br></br>
  <p>Atenciosamente.</p>
</div>`;

const etapasFluxoAtivas = new Set([
  'COTACAO_PENDENTE',
  'COTACAO_AUTOMATICA',
  'COTACAO_TRANSPORTADORA',
  'EM_ANALISE',
  'TRANSPORTADORA_ESCOLHIDA',
  'CTE_EMITIDO',
  'COTACAO_CANCELADA'
]);

const telasPorRota = Object.entries(rotasPorTela).reduce((acumulador, [tela, rota]) => {
  acumulador[rota.toLowerCase()] = tela as TelaAtual;
  return acumulador;
}, {} as Record<string, TelaAtual>);

function obterTelaPelaRota(): TelaAtual {
  if (/^\/business_intelligence\/dashboards\/\d+\/tv$/i.test(window.location.pathname)) {
    return 'biDashboards';
  }
  if (window.location.pathname.toLowerCase() === '/frota/km_mobile') {
    return 'frotaKmMobile';
  }
  return telasPorRota[window.location.pathname.toLowerCase()] ?? 'dashboard';
}

function obterModuloPelaRota(): ModuloAtual {
  const rota = window.location.pathname.toLowerCase();
  if (rota === '/km_mobile' || rota === '/frota/km_mobile') {
    return 'km_mobile';
  }
  if (rota.startsWith('/cadastro_produto_central')) {
    return 'cadastro_produto_central';
  }
  if (rota.startsWith('/business_intelligence')) {
    return 'business_intelligence';
  }
  if (rota.startsWith('/frota')) {
    return 'frota';
  }
  if (rota.startsWith('/logistica')) {
    return 'logistica';
  }
  return 'cotacao_frete';
}

function navegarParaTela(tela: TelaAtual, substituir = false) {
  const rota = rotasPorTela[tela] ?? '/Dashboard';
  if (window.location.pathname !== rota) {
    substituir ? window.history.replaceState(null, '', rota) : window.history.pushState(null, '', rota);
  }
}


function BotaoAtualizar({ carregando, aoAtualizar }: { carregando: boolean; aoAtualizar: () => void | Promise<unknown> }) {
  return (
    <button className={`botaoAtualizar${carregando ? ' carregando' : ''}`} type="button" onClick={() => aoAtualizar()} disabled={carregando}>
      <span className="gaugeAtualizacao">
        <RefreshCw size={16} />
      </span>
      {carregando ? 'Atualizando...' : 'Atualizar'}
    </button>
  );
}

function ModalCarregamento({ aberto, mensagem = 'Carregando dados...' }: { aberto: boolean; mensagem?: string }) {
  if (!aberto) {
    return null;
  }

  const estiloFundo: CSSProperties = {
    alignItems: 'center',
    background: 'rgba(9, 18, 32, 0.48)',
    backdropFilter: 'blur(3px)',
    display: 'flex',
    inset: 0,
    justifyContent: 'center',
    position: 'fixed',
    zIndex: 9999
  };
  const estiloCaixa: CSSProperties = {
    alignItems: 'center',
    background: '#FFFFFF',
    border: '1px solid #D7E2EF',
    borderRadius: 10,
    boxShadow: '0 18px 52px rgba(15, 23, 42, 0.28)',
    color: '#172033',
    display: 'flex',
    flexDirection: 'column',
    gap: 10,
    minWidth: 280,
    padding: '24px 28px',
    textAlign: 'center'
  };
  const estiloGauge: CSSProperties = {
    alignItems: 'center',
    animation: 'girarGaugeAtualizacao 1s linear infinite',
    border: '4px solid #DDE9F6',
    borderTopColor: '#16A34A',
    borderRadius: '999px',
    display: 'flex',
    height: 54,
    justifyContent: 'center',
    width: 54
  };

  return (
    <div style={estiloFundo} role="alert" aria-live="assertive" aria-busy="true">
      <div style={estiloCaixa}>
        <span style={estiloGauge}>
          <RefreshCw size={24} color="#16A34A" />
        </span>
        <strong>{mensagem}</strong>
        <small>Aguarde enquanto o Control S Hub atualiza as informacoes.</small>
      </div>
    </div>
  );
}

function PainelContextual({
  aberto,
  titulo,
  subtitulo,
  largura = 'amplo',
  aoFechar,
  children
}: {
  aberto: boolean;
  titulo: string;
  subtitulo?: string;
  largura?: 'medio' | 'amplo';
  aoFechar: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!aberto) {
      return;
    }
    const aoTeclar = (evento: KeyboardEvent) => {
      if (evento.key === 'Escape') {
        aoFechar();
      }
    };
    document.body.classList.add('painelContextualAberto');
    window.addEventListener('keydown', aoTeclar);
    return () => {
      document.body.classList.remove('painelContextualAberto');
      window.removeEventListener('keydown', aoTeclar);
    };
  }, [aberto, aoFechar]);

  if (!aberto) {
    return null;
  }

  return (
    <div className="painelContextualOverlay" role="dialog" aria-modal="true" aria-label={titulo}>
      <button className="painelContextualFundo" type="button" aria-label="Fechar detalhe" onClick={aoFechar} />
      <aside className={`painelContextual ${largura}`}>
        <header className="painelContextualTopo">
          <div>
            <span>Detalhe da seleção</span>
            <h2>{titulo}</h2>
            {subtitulo && <p>{subtitulo}</p>}
          </div>
          <button className="ghost" type="button" onClick={aoFechar}>Fechar</button>
        </header>
        <div className="painelContextualConteudo">
          {children}
        </div>
      </aside>
    </div>
  );
}

function ModalConfirmacaoEscolha({
  aberto,
  transportadora,
  titulo = 'Confirmar escolha da transportadora',
  mensagem,
  checklist,
  erro,
  aoConfirmar,
  aoCancelar
}: {
  aberto: boolean;
  transportadora?: RegistroGenerico | null;
  titulo?: string;
  mensagem?: string;
  checklist?: string;
  erro?: string;
  aoConfirmar: () => void;
  aoCancelar: () => void;
}) {
  if (!aberto || !transportadora) {
    return null;
  }

  return (
    <div className="painelContextualOverlay confirmacaoOverlay" role="dialog" aria-modal="true" aria-label={titulo}>
      <button className="painelContextualFundo" type="button" aria-label="Cancelar confirmação" onClick={aoCancelar} />
      <aside className="modalConfirmacao">
        <header>
          <span>Confirmação operacional</span>
          <h2>{titulo}</h2>
          <p>{mensagem ?? 'Confirme para gravar a transportadora escolhida e avançar o fluxo.'}</p>
        </header>
        <section className="modalConfirmacaoResumo">
          <small>Transportadora</small>
          <strong>{String(transportadora.nome_fantasia ?? transportadora.razao_social ?? '-')}</strong>
          <small>Valor</small>
          <strong>{formatarMoeda(transportadora.valor_frete)}</strong>
          <small>Prazo</small>
          <strong>{String(transportadora.prazo_dias ?? 0)} dia(s)</strong>
        </section>
        {checklist?.trim() && (
          <section className="checklistTrocaTransportadora">
            <strong>Checklist após a alteração</strong>
            <p>{checklist}</p>
          </section>
        )}
        {erro && <div className="alerta alertaModal">{erro}</div>}
        <footer>
          <button className="ghost" type="button" onClick={aoCancelar}>Cancelar</button>
          <button className="primary" type="button" disabled={Boolean(erro)} onClick={aoConfirmar}>Confirmar escolha</button>
        </footer>
      </aside>
    </div>
  );
}

function ModalSelecaoMotivoEscolha({
  aberto,
  transportadora,
  motivos,
  aoSelecionar,
  aoCancelar
}: {
  aberto: boolean;
  transportadora?: RegistroGenerico | null;
  motivos: RegistroGenerico[];
  aoSelecionar: (motivo: RegistroGenerico) => void;
  aoCancelar: () => void;
}) {
  if (!aberto || !transportadora) {
    return null;
  }

  return (
    <div className="painelContextualOverlay confirmacaoOverlay" role="dialog" aria-modal="true" aria-label="Selecionar motivo da escolha">
      <button className="painelContextualFundo" type="button" aria-label="Cancelar seleção de motivo" onClick={aoCancelar} />
      <aside className="modalConfirmacao">
        <header>
          <span>Motivo obrigatório</span>
          <h2>Selecionar motivo da escolha</h2>
          <p>A transportadora selecionada não é a menor oferta. Escolha o motivo para continuar.</p>
        </header>
        <section className="modalConfirmacaoResumo">
          <small>Transportadora</small>
          <strong>{String(transportadora.nome_fantasia ?? transportadora.razao_social ?? '-')}</strong>
          <small>Valor</small>
          <strong>{formatarMoeda(transportadora.valor_frete)}</strong>
        </section>
        <strong className="instrucaoMotivoEscolha">Selecione um dos Motivos Abaixo:</strong>
        <div className="listaMotivosEscolha">
          {motivos.filter((item) => item.ativo !== false).map((motivo) => (
            <button key={String(motivo.id)} type="button" className="ghost" onClick={() => aoSelecionar(motivo)}>
              {String(motivo.descricao)}
            </button>
          ))}
          {motivos.filter((item) => item.ativo !== false).length === 0 && (
            <p>Nenhum motivo cadastrado. Cadastre um motivo em Configurações antes de continuar.</p>
          )}
        </div>
        <footer>
          <button className="ghost" type="button" onClick={aoCancelar}>Cancelar</button>
        </footer>
      </aside>
    </div>
  );
}

function SeletorTransportadoraModal({
  aberto,
  titulo,
  transportadoras,
  idsBloqueados,
  sugestaoId,
  erro,
  aoSelecionar,
  aoFechar
}: {
  aberto: boolean;
  titulo: string;
  transportadoras: RegistroGenerico[];
  idsBloqueados?: Array<string | number>;
  sugestaoId?: string | number | null;
  erro?: string;
  aoSelecionar: (transportadora: RegistroGenerico) => void | Promise<void>;
  aoFechar: () => void;
}) {
  const [busca, setBusca] = useState('');
  const bloqueados = new Set((idsBloqueados ?? []).map((item) => String(item)));
  const termo = busca.trim().toUpperCase();
  const lista = transportadoras
    .filter((item) => item.aceita_cotacao_externa !== false)
    .filter((item) => {
      const idReal = obterTransportadoraId(item);
      return !bloqueados.has(String(item.id)) && !bloqueados.has(String(item.transportadora_id)) && !bloqueados.has(String(idReal));
    })
    .filter((item) => {
      if (!termo) {
        return true;
      }
      return [
        item.codigo_interno,
        item.nome_fantasia,
        item.razao_social,
        item.documento,
        item.cnpj_cpf
      ].some((valor) => String(valor ?? '').toUpperCase().includes(termo));
    });
  const sugerida = lista.find((item) => String(item.id) === String(sugestaoId) || String(obterTransportadoraId(item)) === String(sugestaoId));

  return (
    <PainelContextual
      aberto={aberto}
      largura="medio"
      titulo={titulo}
      subtitulo="Consulte transportadoras cadastradas e liberadas para cotação externa."
      aoFechar={aoFechar}
    >
      <section className="seletorTransportadora">
        <input
          autoFocus
          placeholder="Código ou nome da transportadora"
          value={busca}
          onChange={(evento) => setBusca(evento.target.value)}
        />
        {erro && <div className="alerta alertaModal">{erro}</div>}
        {sugerida && (
          <button className="transportadoraOpcao sugerida" onClick={() => aoSelecionar(sugerida)}>
            <span>Sugestão</span>
            <strong>{String(sugerida.nome_fantasia ?? sugerida.razao_social)}</strong>
            <small>Código {String(sugerida.codigo_interno ?? sugerida.id)}</small>
          </button>
        )}
        <div className="listaTransportadorasConsulta">
          {lista.map((transportadora) => (
            <button
              key={String(transportadora.id)}
              className="transportadoraOpcao"
              onClick={() => aoSelecionar(transportadora)}
            >
              <span>{String(transportadora.codigo_interno ?? transportadora.id)}</span>
              <strong>{String(transportadora.nome_fantasia ?? transportadora.razao_social)}</strong>
              <small>{String(transportadora.documento ?? transportadora.cnpj_cpf ?? '')}</small>
            </button>
          ))}
          {!lista.length && <p>Nenhuma transportadora liberada para cotação externa encontrada.</p>}
        </div>
      </section>
    </PainelContextual>
  );
}




function obterDataIso(data: Date) {
  const ano = data.getFullYear();
  const mes = String(data.getMonth() + 1).padStart(2, '0');
  const dia = String(data.getDate()).padStart(2, '0');
  return `${ano}-${mes}-${dia}`;
}

function obterDataDiasAtras(dias: number) {
  const data = new Date();
  data.setDate(data.getDate() - dias);
  return obterDataIso(data);
}

async function copiarTexto(texto: unknown) {
  const conteudo = String(texto ?? '').trim();
  if (!conteudo) {
    throw new Error('Nenhum link disponível para copiar.');
  }

  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(conteudo);
      return;
    } catch {
      // Alguns navegadores bloqueiam clipboard em HTTP; usa fallback abaixo.
    }
  }

  const area = document.createElement('textarea');
  area.value = conteudo;
  area.setAttribute('readonly', 'true');
  area.style.position = 'fixed';
  area.style.left = '-9999px';
  area.style.top = '0';
  document.body.appendChild(area);
  area.focus();
  area.select();
  const copiou = document.execCommand('copy');
  document.body.removeChild(area);

  if (!copiou) {
    throw new Error('Não foi possível copiar o link neste navegador.');
  }
}

const moduloCotacao = {
  id: 'cotacao_frete',
  nome: 'Cotação de Frete',
  descricao: 'Cotações por documento, transportadoras, kanban, tokens e integração banco x banco.'
};

function LogoCotacaoFrete({ pequeno = false }: { pequeno?: boolean }) {
  return (
    <span className={pequeno ? 'pimLogoAsset pequeno cotacaoLogoAsset' : 'pimLogoAsset cotacaoLogoAsset'} aria-hidden="true">
      <img src="/brand/logo-cotacao-frete.png" alt="" />
    </span>
  );
}

const moduloCadastroProduto = {
  id: 'cadastro_produto_central',
  nome: 'Cadastro Centralizado',
  descricao: 'Cadastro mestre de produtos, atributos, imagens, documentos e integracao multicanal.'
};

const moduloBusinessIntelligence = {
  id: 'business_intelligence',
  nome: 'Business Intelligence',
  descricao: 'Dashboards premium, consultas SQL, filtros, cache, logs e modo TV para decisões em tempo real.'
};

function LogoModuloTopo({ moduloAtual }: { moduloAtual: ModuloAtual }) {
  if (moduloAtual === 'cadastro_produto_central') {
    return <LogoProdutoCentral />;
  }
  if (moduloAtual === 'business_intelligence') {
    return <span className="pimLogoAsset biLogoAsset" aria-hidden="true"><BarChart3 size={44} /></span>;
  }
  if (moduloAtual === 'frota') {
    return <LogoFrota />;
  }
  if (moduloAtual === 'logistica') {
    return <LogoLogistica />;
  }
  return <LogoCotacaoFrete />;
}

function nomeModuloTopo(moduloAtual: ModuloAtual) {
  if (moduloAtual === 'cadastro_produto_central') return 'Cadastro Centralizado';
  if (moduloAtual === 'business_intelligence') return 'Business Intelligence';
  if (moduloAtual === 'frota') return 'Frota';
  if (moduloAtual === 'logistica') return 'Logistica';
  return 'Cotacao de Frete';
}

function Login({ aoEntrar }: { aoEntrar: (usuario: UsuarioLogado, empresas: EmpresaUsuario[]) => void }) {
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [novaSenha, setNovaSenha] = useState('');
  const [confirmacaoSenha, setConfirmacaoSenha] = useState('');
  const [modoSenha, setModoSenha] = useState(false);
  const [credenciaisValidadas, setCredenciaisValidadas] = useState(false);
  const [mensagem, setMensagem] = useState('');
  const [erro, setErro] = useState('');

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    setErro('');
    setMensagem('');

    if (modoSenha) {
      try {
        if (!credenciaisValidadas) {
          await validarCredenciaisLogin(email, senha);
          setCredenciaisValidadas(true);
          setMensagem('Senha atual confirmada. Informe a nova senha.');
          return;
        }
        if (novaSenha.length < 6) {
          setErro('A nova senha deve ter pelo menos 6 caracteres.');
          return;
        }
        if (novaSenha !== confirmacaoSenha) {
          setErro('A confirmacao da senha nao confere.');
          return;
        }
        await alterarSenhaLogin(email, senha, novaSenha);
        setMensagem('Senha alterada. Entre novamente com a nova senha.');
        setModoSenha(false);
        setCredenciaisValidadas(false);
        setSenha('');
        setNovaSenha('');
        setConfirmacaoSenha('');
      } catch (error) {
        setErro(error instanceof Error ? error.message : 'Falha ao alterar senha.');
      }
      return;
    }

    try {
      const dados = await entrar(email, senha);
      if (dados.usuario.alterar_senha_proximo_login) {
        setModoSenha(true);
        setCredenciaisValidadas(true);
        setMensagem('Primeiro acesso confirmado. Defina sua nova senha para continuar.');
        return;
      }
      localStorage.setItem('controlSHubToken', dados.token);
      aoEntrar({ ...dados.usuario, permissoes: dados.permissoes }, dados.empresas);
    } catch (error) {
      setErro(error instanceof Error ? error.message : 'Falha ao entrar.');
    }
  }

  return (
    <main className="loginScreen">
      <form className="loginPanel" onSubmit={enviar}>
        <div className="loginBrand">
          <img src="/brand/logo-s-novo.jpg" alt="Control S" />
          <span>Plataforma modular corporativa</span>
        </div>
        <h1>Control S Hub</h1>
        <label>
          E-mail ou usuario
          <input value={email} onChange={(evento) => { setEmail(evento.target.value); setCredenciaisValidadas(false); }} />
        </label>
        <label>
          Senha atual
          <input type="password" value={senha} onChange={(evento) => { setSenha(evento.target.value); setCredenciaisValidadas(false); }} />
        </label>
        {modoSenha && credenciaisValidadas && (
          <>
            <label>
              Nova senha
              <input type="password" value={novaSenha} onChange={(evento) => setNovaSenha(evento.target.value)} />
            </label>
            <label>
              Confirmar nova senha
              <input type="password" value={confirmacaoSenha} onChange={(evento) => setConfirmacaoSenha(evento.target.value)} />
            </label>
          </>
        )}
        {mensagem && <div className="sucesso">{mensagem}</div>}
        {erro && <div className="alerta">{erro}</div>}
        <button className="primary">{modoSenha ? (credenciaisValidadas ? 'Salvar nova senha' : 'Validar senha atual') : 'Entrar'}</button>
        <button type="button" className="ghost" onClick={() => { setModoSenha(!modoSenha); setCredenciaisValidadas(false); setErro(''); setMensagem(''); }}>{modoSenha ? 'Voltar ao login' : 'Alterar senha'}</button>
      </form>
    </main>
  );
}

function FonteDaTela({ tela, usuario }: { tela: TelaAtual; usuario: UsuarioLogado }) {
  const [aberto, setAberto] = useState(false);
  const [fontes, setFontes] = useState<FonteTela[]>([]);
  const [erroFonte, setErroFonte] = useState('');

  async function abrir() {
    if (!aberto && fontes.length === 0) {
      try {
        setErroFonte('');
        setFontes(await buscarFonteDasTelas());
      } catch (error) {
        setErroFonte(error instanceof Error ? error.message : 'Não foi possível carregar os detalhes técnicos.');
      }
    }
    setAberto(!aberto);
  }

  useEffect(() => {
    function aoTeclar(evento: KeyboardEvent) {
      if (usuario.superadmin && evento.ctrlKey && evento.key === 'F3') {
        evento.preventDefault();
        abrir();
      }
    }

    window.addEventListener('keydown', aoTeclar);
    return () => window.removeEventListener('keydown', aoTeclar);
  }, [aberto, fontes.length, usuario.superadmin]);

  if (!usuario.superadmin) {
    return null;
  }

  const rotaAtual = rotasPorTela[tela];
  const fonte =
    fontes.find((item: any) => String(item.rota ?? '').toLowerCase() === String(rotaAtual ?? '').toLowerCase()) ??
    fontes.find((item: any) => String(item.codigo ?? '').toUpperCase().includes(String(tela).toUpperCase())) ??
    fontes[0] ??
    {
      codigo: String(tela),
      nome: String(tela),
      rota: rotaAtual,
      arquivo_fonte: 'apps/frontend/src/App.tsx',
      componentes_principais: 'Layout, FonteDaTela e componente principal da tela',
      endpoints_usados: '/api/auth/sessao, /api/cotacao-frete/*, /api/admin/*',
      tabelas_principais: 'cotacoes_frete, cotacoes_frete_transportadoras, empresas, usuarios, permissoes',
      rotinas_relacionadas: 'Carregamento da tela, permissões, filtros e ações operacionais.'
    };

  return (
    <div className="fonteTela">
      <button className="ghost" onClick={abrir}>
        <FileCode2 size={15} />
        FONTE DA TELA
      </button>
      {aberto && (
        <section className="fontePainel">
          <strong>{fonte?.nome ?? tela}</strong>
          {erroFonte && <small><strong>Aviso:</strong> {erroFonte}</small>}
          <small><strong>Técnico:</strong> {fonte?.codigo ?? tela}</small>
          <small><strong>Rota:</strong> {fonte?.rota ?? rotaAtual}</small>
          <small><strong>Frontend:</strong> {fonte?.arquivo_fonte ?? 'apps/frontend/src/App.tsx'}</small>
          <small><strong>Componentes:</strong> {fonte?.componentes_principais ?? 'Layout, FonteDaTela, Dashboard'}</small>
          <small><strong>Endpoints:</strong> {fonte?.endpoints_usados ?? '/api/cotacao-frete/dashboard'}</small>
          <small><strong>Tabelas:</strong> {fonte?.tabelas_principais ?? 'cotacoes_frete, etapas_kanban'}</small>
          <small><strong>Rotinas:</strong> {fonte?.rotinas_relacionadas ?? 'Carregamento da tela, permissões e ações principais.'}</small>
        </section>
      )}
    </div>
  );
}

const unidadesFederativasBrasil = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS',
  'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC',
  'SP', 'SE', 'TO'
];

function FiltroMultiSelecao({
  rotulo,
  opcoes,
  selecionados,
  aoAlterar
}: {
  rotulo: string;
  opcoes: string[];
  selecionados: string[];
  aoAlterar: (valores: string[]) => void;
}) {
  const detalhesRef = useRef<HTMLDetailsElement>(null);
  const resumo = selecionados.length === 0
    ? rotulo
    : selecionados.length <= 2
      ? `${rotulo}: ${selecionados.join(', ')}`
      : `${rotulo}: ${selecionados.length} selecionados`;

  useEffect(() => {
    const fecharAoClicarFora = (evento: MouseEvent) => {
      if (detalhesRef.current?.open && !detalhesRef.current.contains(evento.target as Node)) {
        detalhesRef.current.removeAttribute('open');
      }
    };
    document.addEventListener('mousedown', fecharAoClicarFora);
    return () => document.removeEventListener('mousedown', fecharAoClicarFora);
  }, []);

  return (
    <details className="filtroMultiSelecao" ref={detalhesRef}>
      <summary title={selecionados.join(', ')}>{resumo}</summary>
      <div className="filtroMultiSelecaoMenu">
        <header>
          <strong>{rotulo}</strong>
          {selecionados.length > 0 && <button type="button" onClick={() => aoAlterar([])}>Limpar</button>}
        </header>
        <div>
          {opcoes.length === 0 && <small>Nenhuma opção disponível.</small>}
          {opcoes.map((opcao) => (
            <label key={opcao}>
              <input
                type="checkbox"
                checked={selecionados.includes(opcao)}
                onChange={(evento) => aoAlterar(
                  evento.target.checked
                    ? [...selecionados, opcao]
                    : selecionados.filter((valor) => valor !== opcao)
                )}
              />
              <span>{opcao}</span>
            </label>
          ))}
        </div>
        <footer>
          <button type="button" onClick={() => detalhesRef.current?.removeAttribute('open')}>Concluir</button>
        </footer>
      </div>
    </details>
  );
}

function Dashboard() {
  const [indicadores, setIndicadores] = useState<Record<string, any>>({ itens: [] });
  const [carregando, setCarregando] = useState(false);
  const [documentacaoAberta, setDocumentacaoAberta] = useState(false);
  const [dataInicial, setDataInicial] = useState(obterDataDiasAtras(30));
  const [dataFinal, setDataFinal] = useState(obterDataIso(new Date()));
  const [vendedorFiltro, setVendedorFiltro] = useState('');
  const [clienteFiltro, setClienteFiltro] = useState('');
  const [cidadeFiltro, setCidadeFiltro] = useState('');
  const [ufsFiltro, setUfsFiltro] = useState<string[]>([]);
  const [departamentosFiltro, setDepartamentosFiltro] = useState<string[]>([]);
  const [opcoesDepartamentos, setOpcoesDepartamentos] = useState<string[]>([]);
  const [transportadoraFiltro, setTransportadoraFiltro] = useState('');
  const [statusFiltro, setStatusFiltro] = useState('');
  const [valorPedidoMin, setValorPedidoMin] = useState('');
  const [valorPedidoMax, setValorPedidoMax] = useState('');
  const [percentualFreteMin, setPercentualFreteMin] = useState('');
  const [percentualFreteMax, setPercentualFreteMax] = useState('');
  const [freteGratisFiltro, setFreteGratisFiltro] = useState('');
  const [somenteTrocaTransportadora, setSomenteTrocaTransportadora] = useState(false);
  const [somenteDivergenciaValor, setSomenteDivergenciaValor] = useState(false);
  const [somenteDivergenciaPrazo, setSomenteDivergenciaPrazo] = useState(false);
  const [somenteComFreteCte, setSomenteComFreteCte] = useState(false);
  const [limiteAlertaPercentual, setLimiteAlertaPercentual] = useState('5');
  const [paginaAnalisePedido, setPaginaAnalisePedido] = useState(1);
  const [abaDashboard, setAbaDashboard] = useState<'GERAL' | 'GANHO_LOGISTICO'>('GERAL');
  const [diaGanhoSelecionado, setDiaGanhoSelecionado] = useState('');
  const [somentePrejuizoLogistico, setSomentePrejuizoLogistico] = useState(false);
  const [motivoPrejuizoSelecionado, setMotivoPrejuizoSelecionado] = useState('');
  const [transportadoraGanhoSelecionada, setTransportadoraGanhoSelecionada] = useState('');
  const [motivosPrejuizoLogistico, setMotivosPrejuizoLogistico] = useState<RegistroGenerico[]>([]);
  const [detalheDashboard, setDetalheDashboard] = useState<DetalheCotacaoNormalizado | null>(null);
  const [detalheAgrupamento, setDetalheAgrupamento] = useState<{ titulo: string; subtitulo: string; pedidos: RegistroGenerico[] } | null>(null);
  const [motivosGanhoLogistico, setMotivosGanhoLogistico] = useState<Record<string, string>>(() => {
    try {
      return JSON.parse(localStorage.getItem('controlSHubMotivosGanhoLogistico') ?? '{}');
    } catch {
      return {};
    }
  });

  async function carregarDashboard() {
    document.querySelectorAll<HTMLDetailsElement>('.filtroMultiSelecao[open]').forEach((elemento) => elemento.removeAttribute('open'));
    setCarregando(true);
    try {
      setIndicadores(await buscarIndicadoresCotacao({
        data_inicial: dataInicial,
        data_final: dataFinal,
        vendedor: vendedorFiltro || undefined,
        cliente: clienteFiltro || undefined,
        cidade: cidadeFiltro || undefined,
        ufs: ufsFiltro.length ? ufsFiltro.join(',') : undefined,
        departamentos: departamentosFiltro.length ? departamentosFiltro.join(',') : undefined,
        transportadora: transportadoraFiltro || undefined,
        status: statusFiltro || undefined,
        valor_pedido_min: valorPedidoMin || undefined,
        valor_pedido_max: valorPedidoMax || undefined,
        percentual_frete_min: percentualFreteMin || undefined,
        percentual_frete_max: percentualFreteMax || undefined,
        frete_gratis: freteGratisFiltro || undefined,
        com_troca_transportadora: somenteTrocaTransportadora || undefined,
        com_divergencia_valor: somenteDivergenciaValor || undefined,
        com_divergencia_prazo: somenteDivergenciaPrazo || undefined,
        somente_com_frete_cte: somenteComFreteCte || undefined
      }));
    } catch {
      setIndicadores({ itens: [] });
    } finally {
      setCarregando(false);
    }
  }

  useEffect(() => {
    listarMotivosPrejuizoLogistico().then(setMotivosPrejuizoLogistico).catch(() => setMotivosPrejuizoLogistico([]));
    buscarFiltrosDashboardCotacao()
      .then((opcoes) => setOpcoesDepartamentos(Array.isArray(opcoes.departamentos) ? opcoes.departamentos : []))
      .catch(() => setOpcoesDepartamentos([]));
  }, []);

  const pedidos = useMemo(() => Array.isArray(indicadores.itens) ? indicadores.itens : [], [indicadores]);
  const totalPaginasAnalisePedido = Math.max(1, Math.ceil(pedidos.length / 40));
  const paginaAnaliseCorrigida = Math.min(paginaAnalisePedido, totalPaginasAnalisePedido);
  const pedidosAnalisePagina = pedidos.slice((paginaAnaliseCorrigida - 1) * 40, paginaAnaliseCorrigida * 40);
  const statusDisponiveis = useMemo(
    () => [...new Set(pedidos.map((item: RegistroGenerico) => String(item.status ?? '')).filter(Boolean))].sort(),
    [pedidos]
  );

  useEffect(() => {
    setPaginaAnalisePedido(1);
  }, [pedidos.length]);

  const dashboard = useMemo(() => {
    const totalPedidos = pedidos.length;
    const valorTotalPedidos = pedidos.reduce((total: number, item: RegistroGenerico) => total + Number(item.valor_pedido ?? 0), 0);
    const valorTotalFreteCte = pedidos.reduce((total: number, item: RegistroGenerico) => total + Number(item.valor_cte ?? 0), 0);
    const percentualMedioFretePedido = totalPedidos
      ? pedidos.reduce((total: number, item: RegistroGenerico) => total + Number(item.percentual_frete_final ?? 0), 0) / totalPedidos
      : 0;
    const economiaAutomatica = pedidos.reduce((total: number, item: RegistroGenerico) => total + (Number(item.valor_cotacao_automatica ?? 0) - Number(item.valor_cte ?? 0)), 0);
    const economiaEscolhida = pedidos.reduce((total: number, item: RegistroGenerico) => total + (Number(item.valor_transportadora_escolhida ?? 0) - Number(item.valor_cte ?? 0)), 0);
    const prazoMedioFinal = totalPedidos
      ? pedidos.reduce((total: number, item: RegistroGenerico) => total + Number(item.prazo_final ?? 0), 0) / totalPedidos
      : 0;
    const trocasTransportadora = pedidos.filter((item: RegistroGenerico) => Boolean(item.houve_troca_transportadora)).length;
    const divergencias = pedidos.filter((item: RegistroGenerico) =>
      Number(item.diferenca_automatica_cte ?? 0) > 0
      || Number(item.diferenca_escolhida_cte ?? 0) > 0
      || Boolean(item.houve_troca_transportadora)
      || Boolean(item.divergencia_prazo)
    );

    const rankingMapa = new Map<string, {
      nome: string;
      cotada: number;
      escolhida: number;
      cte: number;
      totalFrete: number;
      totalPrazo: number;
      percentualTotal: number;
      mantida: number;
      substituida: number;
    }>();

    pedidos.forEach((item: RegistroGenerico) => {
      const registrar = (nomeBruto: unknown, campo: 'cotada' | 'escolhida' | 'cte') => {
        const nome = String(nomeBruto ?? '').trim();
        if (!nome || nome.startsWith('Sem ')) {
          return;
        }
        const atual = rankingMapa.get(nome) ?? {
          nome,
          cotada: 0,
          escolhida: 0,
          cte: 0,
          totalFrete: 0,
          totalPrazo: 0,
          percentualTotal: 0,
          mantida: 0,
          substituida: 0
        };
        atual[campo] += 1;
        atual.totalFrete += Number(
          campo === 'cotada' ? item.valor_cotacao_automatica
            : campo === 'escolhida' ? item.valor_transportadora_escolhida
            : item.valor_cte
        );
        atual.totalPrazo += Number(
          campo === 'cotada' ? item.prazo_cotacao_automatica
            : campo === 'escolhida' ? item.prazo_transportadora_escolhida
            : item.prazo_cte
        );
        atual.percentualTotal += Number(item.percentual_frete_final ?? 0);
        if (campo === 'cte') {
          if (Boolean(item.houve_troca_transportadora)) {
            atual.substituida += 1;
          } else {
            atual.mantida += 1;
          }
        }
        rankingMapa.set(nome, atual);
      };

      registrar(item.transportadora_cotacao_automatica, 'cotada');
      registrar(item.transportadora_escolhida, 'escolhida');
      registrar(item.transportadora_cte, 'cte');
    });

    const rankingTransportadoras = [...rankingMapa.values()]
      .map((item) => ({
        ...item,
        freteMedio: item.cte + item.escolhida + item.cotada > 0 ? item.totalFrete / (item.cte + item.escolhida + item.cotada) : 0,
        prazoMedio: item.cte + item.escolhida + item.cotada > 0 ? item.totalPrazo / (item.cte + item.escolhida + item.cotada) : 0,
        percentualMedio: item.cte + item.escolhida + item.cotada > 0 ? item.percentualTotal / (item.cte + item.escolhida + item.cotada) : 0
      }))
      .sort((a, b) => b.cte - a.cte || b.escolhida - a.escolhida || b.cotada - a.cotada);

    const evolucaoMensalMapa = new Map<string, number>();
    pedidos.forEach((item: RegistroGenerico) => {
      const data = String(item.data_cotacao ?? item.data_pedido ?? '').slice(0, 7);
      if (!data) {
        return;
      }
      evolucaoMensalMapa.set(data, (evolucaoMensalMapa.get(data) ?? 0) + Number(item.valor_cte ?? 0));
    });

    const distribuicaoPrazosMapa = new Map<string, number>();
    pedidos.forEach((item: RegistroGenerico) => {
      const prazo = Number(item.prazo_final ?? 0);
      const faixa = prazo <= 2 ? '0-2 dias' : prazo <= 5 ? '3-5 dias' : prazo <= 10 ? '6-10 dias' : '11+ dias';
      distribuicaoPrazosMapa.set(faixa, (distribuicaoPrazosMapa.get(faixa) ?? 0) + 1);
    });

    const criarMediaPercentualPor = (campo: 'departamento' | 'uf', naoInformado: string) => {
      const agrupado = new Map<string, { nome: string; totalPercentual: number; totalPedidos: number; pedidos: RegistroGenerico[] }>();
      pedidos.forEach((item: RegistroGenerico) => {
        const nome = String(item[campo] ?? '').trim() || naoInformado;
        const atual = agrupado.get(nome) ?? { nome, totalPercentual: 0, totalPedidos: 0, pedidos: [] };
        atual.totalPercentual += Number(item.percentual_frete_final ?? 0);
        atual.totalPedidos += 1;
        atual.pedidos.push(item);
        agrupado.set(nome, atual);
      });
      return [...agrupado.values()]
        .map((item) => ({
          ...item,
          percentualMedio: item.totalPedidos > 0 ? item.totalPercentual / item.totalPedidos : 0
        }))
        .sort((a, b) => b.percentualMedio - a.percentualMedio || b.totalPedidos - a.totalPedidos || a.nome.localeCompare(b.nome));
    };

    const mediaPercentualPorDepartamento = criarMediaPercentualPor('departamento', 'Não informado');
    const mediaPercentualPorUf = criarMediaPercentualPor('uf', 'Sem UF');

    return {
      totalPedidos,
      valorTotalPedidos,
      valorTotalFreteCte,
      percentualMedioFretePedido,
      economiaAutomatica,
      economiaEscolhida,
      prazoMedioFinal,
      trocasTransportadora,
      divergencias,
      rankingTransportadoras,
      mediaPercentualPorDepartamento,
      mediaPercentualPorUf,
      evolucaoMensalLista: [...evolucaoMensalMapa.entries()].map(([mes, valor]) => ({ mes, valor })),
      distribuicaoPrazosLista: [...distribuicaoPrazosMapa.entries()].map(([faixa, total]) => ({ faixa, total }))
    };
  }, [pedidos]);

  function classeDivergencia(valorPercentual: number) {
    const limite = Number(limiteAlertaPercentual || 5);
    if (valorPercentual <= 0) {
      return 'ok';
    }
    if (valorPercentual <= limite) {
      return 'alerta';
    }
    return 'critico';
  }

  function exportarCsvDashboard() {
    const linhas = [
      [
        'Pedido',
        'Cliente',
        'Cidade/UF',
        'Valor pedido',
        'Frete pedido',
        'Cotação automática',
        'Cotação transportadora',
        'Transportadora escolhida',
        'CT-e final',
        'Diferença R$ automática x CT-e',
        'Diferença % automática x CT-e',
        'Diferença R$ escolhida x CT-e',
        'Diferença % escolhida x CT-e',
        'Prazo cotado',
        'Prazo final',
        'Transportadora inicial',
        'Transportadora final',
        'Houve troca'
      ].join(';'),
      ...pedidos.map((item: RegistroGenerico) => [
        item.numero_pedido,
        item.cliente,
        `${String(item.cidade ?? '')}/${String(item.uf ?? '')}`,
        Number(item.valor_pedido ?? 0).toFixed(2).replace('.', ','),
        Number(item.valor_frete_pedido ?? 0).toFixed(2).replace('.', ','),
        Number(item.valor_cotacao_automatica ?? 0).toFixed(2).replace('.', ','),
        Number(item.valor_cotacao_transportadora ?? 0).toFixed(2).replace('.', ','),
        Number(item.valor_transportadora_escolhida ?? 0).toFixed(2).replace('.', ','),
        Number(item.valor_cte ?? 0).toFixed(2).replace('.', ','),
        Number(item.diferenca_automatica_cte ?? 0).toFixed(2).replace('.', ','),
        Number(item.diferenca_automatica_cte_percentual ?? 0).toFixed(2).replace('.', ','),
        Number(item.diferenca_escolhida_cte ?? 0).toFixed(2).replace('.', ','),
        Number(item.diferenca_escolhida_cte_percentual ?? 0).toFixed(2).replace('.', ','),
        Number(item.prazo_cotado ?? 0),
        Number(item.prazo_final ?? 0),
        item.transportadora_escolhida,
        item.transportadora_cte,
        item.houve_troca_transportadora ? 'Sim' : 'Não'
      ].join(';'))
    ].join('\n');

    const blob = new Blob([linhas], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `dashboard_fretes_${obterDataIso(new Date())}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  function exportarPedidosAgrupamento() {
    if (!detalheAgrupamento?.pedidos.length) {
      return;
    }
    const dados = detalheAgrupamento.pedidos.map((item) => ({
      Pedido: String(item.numero_pedido ?? ''),
      Cliente: String(item.cliente ?? ''),
      Departamento: String(item.departamento ?? 'Não informado'),
      Cidade: String(item.cidade ?? ''),
      UF: String(item.uf ?? ''),
      'Valor do Pedido': Number(item.valor_pedido ?? 0),
      'Frete CT-e': Number(item.valor_cte ?? 0),
      '% Frete': Number(item.percentual_frete_final ?? 0) / 100
    }));
    const planilha = XLSX.utils.json_to_sheet(dados);
    planilha['!cols'] = [
      { wch: 14 }, { wch: 34 }, { wch: 28 }, { wch: 24 },
      { wch: 8 }, { wch: 18 }, { wch: 16 }, { wch: 12 }
    ];
    for (let linha = 2; linha <= dados.length + 1; linha += 1) {
      if (planilha[`F${linha}`]) planilha[`F${linha}`].z = 'R$ #,##0.00';
      if (planilha[`G${linha}`]) planilha[`G${linha}`].z = 'R$ #,##0.00';
      if (planilha[`H${linha}`]) planilha[`H${linha}`].z = '0.00%';
    }
    const pasta = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(pasta, planilha, 'Pedidos');
    const nome = detalheAgrupamento.titulo
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_|_$/g, '')
      .toLowerCase();
    XLSX.writeFile(pasta, `pedidos_${nome}_${obterDataIso(new Date())}.xlsx`);
  }

  const ganhoLogistico = useMemo(() => {
    const linhas = pedidos
      .map((item: RegistroGenerico) => {
        const valorAutomatico = Number(item.valor_cotacao_automatica ?? 0);
        const valorEscolhido = Number(item.valor_transportadora_escolhida ?? 0);
        const ganho = valorAutomatico > 0 && valorEscolhido > 0 ? valorAutomatico - valorEscolhido : 0;
        const dataBase = String(item.data_cotacao ?? item.data_pedido ?? '').slice(0, 10) || 'Sem data';

        return {
          ...item,
          data_ganho: dataBase,
          ganho_logistico: ganho,
          tipo_ganho_logistico: ganho > 0 ? 'GANHO' : ganho < 0 ? 'PREJUIZO' : 'NEUTRO'
        };
      })
      .filter((item: RegistroGenerico) => Number(item.valor_cotacao_automatica ?? 0) > 0 && Number(item.valor_transportadora_escolhida ?? 0) > 0)
      .filter((item: RegistroGenerico) => !somentePrejuizoLogistico || Number(item.ganho_logistico ?? 0) < 0);

    const totalGanho = linhas.filter((item: RegistroGenerico) => Number(item.ganho_logistico) > 0).reduce((total: number, item: RegistroGenerico) => total + Number(item.ganho_logistico), 0);
    const totalPrejuizo = linhas.filter((item: RegistroGenerico) => Number(item.ganho_logistico) < 0).reduce((total: number, item: RegistroGenerico) => total + Math.abs(Number(item.ganho_logistico)), 0);
    const totalComparado = totalGanho + totalPrejuizo;
    const percentualGanho = totalComparado > 0 ? (totalGanho / totalComparado) * 100 : 0;
    const percentualPrejuizo = totalComparado > 0 ? (totalPrejuizo / totalComparado) * 100 : 0;

    const diasMapa = new Map<string, { dia: string; ganho: number; prejuizo: number; saldo: number; total: number; pedidos: RegistroGenerico[] }>();
    linhas.forEach((item: RegistroGenerico) => {
      const dia = String(item.data_ganho);
      const atual = diasMapa.get(dia) ?? { dia, ganho: 0, prejuizo: 0, saldo: 0, total: 0, pedidos: [] };
      const valor = Number(item.ganho_logistico ?? 0);
      if (valor > 0) {
        atual.ganho += valor;
      }
      if (valor < 0) {
        atual.prejuizo += Math.abs(valor);
      }
      atual.saldo += valor;
      atual.total += 1;
      atual.pedidos.push(item);
      diasMapa.set(dia, atual);
    });

    const transportadorasMapa = new Map<string, { nome: string; ganho: number; prejuizo: number; saldo: number; total: number }>();
    linhas.forEach((item: RegistroGenerico) => {
      const nome = String(item.transportadora_escolhida ?? 'Sem transportadora');
      const atual = transportadorasMapa.get(nome) ?? { nome, ganho: 0, prejuizo: 0, saldo: 0, total: 0 };
      const valor = Number(item.ganho_logistico ?? 0);
      if (valor > 0) {
        atual.ganho += valor;
      }
      if (valor < 0) {
        atual.prejuizo += Math.abs(valor);
      }
      atual.saldo += valor;
      atual.total += 1;
      transportadorasMapa.set(nome, atual);
    });

    const motivosMapa = new Map<string, { motivo: string; valor: number; total: number; pedidos: RegistroGenerico[] }>();
    linhas
      .filter((item: RegistroGenerico) => Number(item.ganho_logistico ?? 0) < 0)
      .forEach((item: RegistroGenerico) => {
        const motivo = String(item.motivo_prejuizo_logistico ?? '').trim() || 'Sem motivo informado';
        const atual = motivosMapa.get(motivo) ?? { motivo, valor: 0, total: 0, pedidos: [] };
        atual.valor += Math.abs(Number(item.ganho_logistico ?? 0));
        atual.total += 1;
        atual.pedidos.push(item);
        motivosMapa.set(motivo, atual);
      });

    const dias = [...diasMapa.values()].sort((a, b) => b.dia.localeCompare(a.dia));
    const transportadoras = [...transportadorasMapa.values()].sort((a, b) => b.saldo - a.saldo);
    const motivosPrejuizo = [...motivosMapa.values()].sort((a, b) => b.valor - a.valor);
    const diaSelecionado = diaGanhoSelecionado || dias[0]?.dia || '';
    let tipoDetalhe: 'DIA' | 'MOTIVO' | 'TRANSPORTADORA' = 'DIA';
    let rotuloDetalhe = diaSelecionado;
    let detalhesDia: RegistroGenerico[] = dias.find((item) => item.dia === diaSelecionado)?.pedidos ?? [];

    if (motivoPrejuizoSelecionado) {
      tipoDetalhe = 'MOTIVO';
      rotuloDetalhe = motivoPrejuizoSelecionado;
      detalhesDia = linhas.filter((item: RegistroGenerico) =>
        Number(item.ganho_logistico ?? 0) < 0
        && (String(item.motivo_prejuizo_logistico ?? '').trim() || 'Sem motivo informado') === motivoPrejuizoSelecionado
      );
    } else if (transportadoraGanhoSelecionada) {
      tipoDetalhe = 'TRANSPORTADORA';
      rotuloDetalhe = transportadoraGanhoSelecionada;
      detalhesDia = linhas.filter((item: RegistroGenerico) =>
        String(item.transportadora_escolhida ?? 'Sem transportadora') === transportadoraGanhoSelecionada
      );
    }

    return {
      linhas,
      totalGanho,
      totalPrejuizo,
      saldo: totalGanho - totalPrejuizo,
      percentualGanho,
      percentualPrejuizo,
      dias,
      transportadoras,
      motivosPrejuizo,
      diaSelecionado,
      tipoDetalhe,
      rotuloDetalhe,
      detalhesDia
    };
  }, [pedidos, diaGanhoSelecionado, somentePrejuizoLogistico, motivoPrejuizoSelecionado, transportadoraGanhoSelecionada]);

  async function abrirDetalheDashboard(cotacaoId: string) {
    const detalhe = await obterCotacao(cotacaoId);
    setDetalheDashboard(normalizarDetalheCotacao(detalhe));
  }

  async function salvarMotivoGanhoLogistico(cotacaoId: string, motivoId: string) {
    const motivoSelecionado = motivosPrejuizoLogistico.find((item) => String(item.id) === String(motivoId));
    await salvarMotivoPrejuizoCotacao(cotacaoId, {
      motivo_id: motivoId ? Number(motivoId) : null,
      motivo_descricao: motivoSelecionado?.descricao ?? ''
    });

    setIndicadores((atual: Record<string, any>) => ({
      ...atual,
      itens: Array.isArray(atual.itens)
        ? atual.itens.map((item: RegistroGenerico) => String(item.cotacao_id) === cotacaoId
          ? {
              ...item,
              motivo_prejuizo_logistico_id: motivoId ? Number(motivoId) : null,
              motivo_prejuizo_logistico: motivoSelecionado?.descricao ?? ''
            }
          : item)
        : []
    }));

    const proximo = { ...motivosGanhoLogistico, [cotacaoId]: motivoId };
    setMotivosGanhoLogistico(proximo);
    localStorage.setItem('controlSHubMotivosGanhoLogistico', JSON.stringify(proximo));
  }

  function exportarCsvGanhoLogistico() {
    const linhas = [
      [
        'Pedido',
        'Chave',
        'Cliente',
        'Destino',
        'Data cotacao',
        'Automatica',
        'Escolhida',
        'Transportadora',
        'Ganho/Perda',
        '% Ganho/Perda',
        'Observacao transportadora',
        'Motivo da perda'
      ].join(';'),
      ...ganhoLogistico.linhas.map((item: RegistroGenerico) => [
        item.numero_pedido,
        item.codigo_chave,
        item.cliente,
        `${String(item.cep_destino ?? '')} ${String(item.cidade ?? '')}/${String(item.uf ?? '')}`.trim(),
        item.data_cotacao,
        Number(item.valor_cotacao_automatica ?? 0).toFixed(2).replace('.', ','),
        Number(item.valor_transportadora_escolhida ?? 0).toFixed(2).replace('.', ','),
        item.transportadora_escolhida,
        Number(item.ganho_logistico ?? 0).toFixed(2).replace('.', ','),
        (Number(item.valor_cotacao_automatica ?? 0) > 0 ? (Number(item.ganho_logistico ?? 0) / Number(item.valor_cotacao_automatica ?? 0)) * 100 : 0).toFixed(2).replace('.', ','),
        String(item.observacao_transportadora ?? item.observacao ?? '').replace(/[\r\n;]+/g, ' '),
        String(item.motivo_prejuizo_logistico ?? '').replace(/[\r\n;]+/g, ' ')
      ].join(';'))
    ].join('\n');

    const blob = new Blob([linhas], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `dashboard_ganho_logistico_${obterDataIso(new Date())}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <section>
      <ModalCarregamento aberto={carregando} mensagem="Carregando dashboard..." />
      <div className="barraAcoesTela">
        <div>
          <span>Dashboard</span>
          <h2>Gestão de Fretes</h2>
        </div>
        <div className="acoesDashboard">
          <button className="ghost" onClick={() => setDocumentacaoAberta(true)}>Documentação</button>
          <button className="ghost" onClick={exportarCsvDashboard}>Exportar Excel</button>
          <BotaoAtualizar carregando={carregando} aoAtualizar={carregarDashboard} />
        </div>
      </div>
      <div className="filtrosLinha dashboardFiltros">
        <input type="date" value={dataInicial} onChange={(evento) => setDataInicial(evento.target.value)} />
        <input type="date" value={dataFinal} onChange={(evento) => setDataFinal(evento.target.value)} />
        <input placeholder="Vendedor" value={vendedorFiltro} onChange={(evento) => setVendedorFiltro(evento.target.value)} />
        <input placeholder="Cliente" value={clienteFiltro} onChange={(evento) => setClienteFiltro(evento.target.value)} />
        <input placeholder="Cidade" value={cidadeFiltro} onChange={(evento) => setCidadeFiltro(evento.target.value)} />
        <FiltroMultiSelecao rotulo="UF" opcoes={unidadesFederativasBrasil} selecionados={ufsFiltro} aoAlterar={setUfsFiltro} />
        <FiltroMultiSelecao rotulo="Departamento" opcoes={opcoesDepartamentos} selecionados={departamentosFiltro} aoAlterar={setDepartamentosFiltro} />
        <input placeholder="Transportadora" value={transportadoraFiltro} onChange={(evento) => setTransportadoraFiltro(evento.target.value)} />
        <select value={statusFiltro} onChange={(evento) => setStatusFiltro(evento.target.value)}>
          <option value="">Todos os status</option>
          {statusDisponiveis.map((status) => <option key={status} value={status}>{status}</option>)}
        </select>
        <input placeholder="Pedido mín." type="number" value={valorPedidoMin} onChange={(evento) => setValorPedidoMin(evento.target.value)} />
        <input placeholder="Pedido máx." type="number" value={valorPedidoMax} onChange={(evento) => setValorPedidoMax(evento.target.value)} />
        <input placeholder="% frete mín." type="number" value={percentualFreteMin} onChange={(evento) => setPercentualFreteMin(evento.target.value)} />
        <input placeholder="% frete máx." type="number" value={percentualFreteMax} onChange={(evento) => setPercentualFreteMax(evento.target.value)} />
        <select value={freteGratisFiltro} onChange={(evento) => setFreteGratisFiltro(evento.target.value)} title="Filtra pedidos conforme o frete cobrado no pedido.">
          <option value="">Frete: todos</option>
          <option value="SIM">Frete grátis</option>
          <option value="NAO">Com frete</option>
        </select>
        <label className="toggleLinha toggleFreteCte"><input type="checkbox" checked={somenteComFreteCte} onChange={(evento) => setSomenteComFreteCte(evento.target.checked)} />Somente com frete CT-e</label>
        <label className="toggleLinha"><input type="checkbox" checked={somenteTrocaTransportadora} onChange={(evento) => setSomenteTrocaTransportadora(evento.target.checked)} />Troca de transportadora</label>
        <label className="toggleLinha"><input type="checkbox" checked={somenteDivergenciaValor} onChange={(evento) => setSomenteDivergenciaValor(evento.target.checked)} />Divergência de valor</label>
        <label className="toggleLinha"><input type="checkbox" checked={somenteDivergenciaPrazo} onChange={(evento) => setSomenteDivergenciaPrazo(evento.target.checked)} />Divergência de prazo</label>
      </div>
      <nav className="abasCotacao abasDashboard">
        <button className={abaDashboard === 'GERAL' ? 'active' : ''} onClick={() => setAbaDashboard('GERAL')}>Visão Geral</button>
        <button className={abaDashboard === 'GANHO_LOGISTICO' ? 'active' : ''} onClick={() => setAbaDashboard('GANHO_LOGISTICO')}>Análise de Ganho Logístico</button>
      </nav>
      {abaDashboard === 'GERAL' && (
        <>
      <div className="metrics metricsDashboardExecutivo">
        <article><span>Total de pedidos cotados</span><strong>{formatarNumero(dashboard.totalPedidos)}</strong></article>
        <article><span>Valor total dos pedidos</span><strong>{formatarMoeda(dashboard.valorTotalPedidos)}</strong></article>
        <article><span>Frete final CT-e</span><strong>{formatarMoeda(dashboard.valorTotalFreteCte)}</strong></article>
        <article><span>% médio do frete sobre o pedido</span><strong>{formatarPercentual(dashboard.percentualMedioFretePedido)}</strong></article>
        <article><span>Automática x CT-e</span><strong>{formatarMoeda(dashboard.economiaAutomatica)}</strong></article>
        <article><span>Escolhida x CT-e</span><strong>{formatarMoeda(dashboard.economiaEscolhida)}</strong></article>
        <article><span>Prazo médio final</span><strong>{dashboard.prazoMedioFinal.toFixed(1)} dias</strong></article>
        <article><span>Trocas até o CT-e</span><strong>{formatarNumero(dashboard.trocasTransportadora)}</strong></article>
      </div>
      <div className="dashboardPercentuaisGrid">
        <div className="rankingPainel dashboardPainel dashboardPercentualPainel">
          <div className="dashboardAgrupamentoCabecalho">
            <div>
              <span>Eficiência por área comercial</span>
              <h3>Média do % de frete por Departamento</h3>
            </div>
            <strong>{formatarNumero(dashboard.mediaPercentualPorDepartamento.length)} áreas</strong>
          </div>
          <div className="dashboardRankingPercentual">
            {dashboard.mediaPercentualPorDepartamento.length === 0 && <p>Nenhum dado no período selecionado.</p>}
            {dashboard.mediaPercentualPorDepartamento.map((item: RegistroGenerico, indice: number) => (
              <button
                type="button"
                className="dashboardRankingLinha"
                key={String(item.nome)}
                onClick={() => setDetalheAgrupamento({
                  titulo: `Departamento: ${String(item.nome)}`,
                  subtitulo: `${formatarNumero(item.totalPedidos)} pedidos · média ${formatarPercentual(item.percentualMedio)}`,
                  pedidos: item.pedidos
                })}
              >
                <b>{String(indice + 1).padStart(2, '0')}</b>
                <div>
                  <strong title={String(item.nome)}>{String(item.nome)}</strong>
                  <small>{formatarNumero(item.totalPedidos)} pedidos</small>
                </div>
                <span><i style={{ width: `${Math.max(3, (Number(item.percentualMedio ?? 0) / Math.max(0.01, ...dashboard.mediaPercentualPorDepartamento.map((linha: RegistroGenerico) => Number(linha.percentualMedio ?? 0)))) * 100)}%` }} /></span>
                <em>{formatarPercentual(item.percentualMedio)}</em>
              </button>
            ))}
          </div>
        </div>
        <div className="rankingPainel dashboardPainel dashboardPercentualPainel dashboardPercentualUf">
          <div className="dashboardAgrupamentoCabecalho">
            <div>
              <span>Distribuição geográfica</span>
              <h3>Média do % de frete por UF</h3>
            </div>
            <strong>{formatarNumero(dashboard.mediaPercentualPorUf.length)} UFs</strong>
          </div>
          <div className="dashboardRankingPercentual">
            {dashboard.mediaPercentualPorUf.length === 0 && <p>Nenhum dado no período selecionado.</p>}
            {dashboard.mediaPercentualPorUf.map((item: RegistroGenerico, indice: number) => (
              <button
                type="button"
                className="dashboardRankingLinha"
                key={String(item.nome)}
                onClick={() => setDetalheAgrupamento({
                  titulo: `UF: ${String(item.nome)}`,
                  subtitulo: `${formatarNumero(item.totalPedidos)} pedidos · média ${formatarPercentual(item.percentualMedio)}`,
                  pedidos: item.pedidos
                })}
              >
                <b>{String(indice + 1).padStart(2, '0')}</b>
                <div>
                  <strong>{String(item.nome)}</strong>
                  <small>{formatarNumero(item.totalPedidos)} pedidos</small>
                </div>
                <span><i style={{ width: `${Math.max(3, (Number(item.percentualMedio ?? 0) / Math.max(0.01, ...dashboard.mediaPercentualPorUf.map((linha: RegistroGenerico) => Number(linha.percentualMedio ?? 0)))) * 100)}%` }} /></span>
                <em>{formatarPercentual(item.percentualMedio)}</em>
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="dashboardExecutivoGrid">
        <div className="painelOperacional dashboardPainel">
          <div>
            <span>Visão geral</span>
            <h2>Resumo executivo</h2>
            <p>Comparativo entre pedido, cotação automática, resposta da transportadora, transportadora escolhida e CT-e final.</p>
          </div>
        </div>
        <div className="rankingPainel dashboardPainel">
          <span>Análise financeira do frete</span>
          <p>Diferença acumulada automática x CT-e: <strong>{formatarMoeda(dashboard.economiaAutomatica)}</strong></p>
          <p>Diferença acumulada escolhida x CT-e: <strong>{formatarMoeda(dashboard.economiaEscolhida)}</strong></p>
          <p>Pedidos com divergência: <strong>{formatarNumero(dashboard.divergencias.length)}</strong></p>
        </div>
        <div className="rankingPainel dashboardPainel">
          <span>Análise de prazo</span>
          <p>Prazo médio final: <strong>{dashboard.prazoMedioFinal.toFixed(1)} dias</strong></p>
          <p>Pedidos com prazo final maior que o cotado: <strong>{formatarNumero(pedidos.filter((item: RegistroGenerico) => Boolean(item.divergencia_prazo)).length)}</strong></p>
          <p>Trocas de transportadora até CT-e: <strong>{formatarNumero(dashboard.trocasTransportadora)}</strong></p>
        </div>
      </div>
      <div className="dashboardExecutivoGrid">
        <div className="rankingPainel dashboardPainel">
          <span>Ranking de transportadoras</span>
          {dashboard.rankingTransportadoras.slice(0, 8).map((item: RegistroGenerico) => (
            <div className="barraDashboard" key={String(item.nome)}>
              <strong>{String(item.nome)}</strong>
              <span style={{ width: `${Math.max(8, (Number(item.cte ?? 0) / Math.max(1, ...dashboard.rankingTransportadoras.map((linha: RegistroGenerico) => Number(linha.cte ?? 0)))) * 100)}%` }} />
              <small>{formatarNumero(item.cte)} CT-es</small>
            </div>
          ))}
        </div>
        <div className="rankingPainel dashboardPainel">
          <span>Evolução mensal do custo de frete</span>
          {dashboard.evolucaoMensalLista.length === 0 && <p>Nenhum dado no período selecionado.</p>}
          {dashboard.evolucaoMensalLista.map((item: RegistroGenerico) => (
            <div className="barraDashboard resposta" key={String(item.mes)}>
              <strong>{String(item.mes)}</strong>
              <span style={{ width: `${Math.max(8, (Number(item.valor ?? 0) / Math.max(1, ...dashboard.evolucaoMensalLista.map((linha: RegistroGenerico) => Number(linha.valor ?? 0)))) * 100)}%` }} />
              <small>{formatarMoeda(item.valor)}</small>
            </div>
          ))}
        </div>
        <div className="rankingPainel dashboardPainel">
          <span>Distribuição de prazos</span>
          {dashboard.distribuicaoPrazosLista.length === 0 && <p>Nenhum dado no período selecionado.</p>}
          {dashboard.distribuicaoPrazosLista.map((item: RegistroGenerico) => (
            <div className="barraDashboard" key={String(item.faixa)}>
              <strong>{String(item.faixa)}</strong>
              <span style={{ width: `${Math.max(8, (Number(item.total ?? 0) / Math.max(1, ...dashboard.distribuicaoPrazosLista.map((linha: RegistroGenerico) => Number(linha.total ?? 0)))) * 100)}%` }} />
              <small>{formatarNumero(item.total)} pedidos</small>
            </div>
          ))}
        </div>
      </div>
      <div className="dashboardExecutivoGrid">
        <div className="rankingPainel dashboardPainel dashboardPainelLargo">
          <span>Análise de divergências</span>
          <div className="tabelaWrap">
            <table>
              <thead>
                <tr>
                  <th>Pedido</th>
                  <th>Cliente</th>
                  <th>Automática</th>
                  <th>Escolhida</th>
                  <th>CT-e</th>
                  <th>Dif. automática</th>
                  <th>Dif. escolhida</th>
                  <th>Prazo final</th>
                  <th>Troca</th>
                </tr>
              </thead>
              <tbody>
                {dashboard.divergencias.slice(0, 20).map((item: RegistroGenerico) => (
                  <tr key={String(item.cotacao_id)}>
                    <td>{String(item.numero_pedido ?? '-')}</td>
                    <td>{String(item.cliente ?? '-')}</td>
                    <td>{formatarMoeda(item.valor_cotacao_automatica)}</td>
                    <td>{formatarMoeda(item.valor_transportadora_escolhida)}</td>
                    <td>{formatarMoeda(item.valor_cte)}</td>
                    <td><span className={`pillDivergencia ${classeDivergencia(Number(item.diferenca_automatica_cte_percentual ?? 0))}`}>{formatarPercentual(item.diferenca_automatica_cte_percentual)}</span></td>
                    <td><span className={`pillDivergencia ${classeDivergencia(Number(item.diferenca_escolhida_cte_percentual ?? 0))}`}>{formatarPercentual(item.diferenca_escolhida_cte_percentual)}</span></td>
                    <td>{formatarNumero(item.prazo_final)} dias</td>
                    <td>{item.houve_troca_transportadora ? 'Sim' : 'Não'}</td>
                  </tr>
                ))}
                {dashboard.divergencias.length === 0 && (
                  <tr><td colSpan={9}>Nenhuma divergência encontrada com os filtros atuais.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
      <div className="rankingPainel dashboardPainel dashboardPainelLargo">
        <div className="cabecalhoTabelaDashboard">
          <span>Análise por pedido</span>
          <small>{pedidos.length} registro(s) · página {paginaAnaliseCorrigida}/{totalPaginasAnalisePedido}</small>
        </div>
        <div className="tabelaWrap">
          <table>
            <thead>
              <tr>
                <th>Pedido</th>
                <th>Cliente</th>
                <th>Cidade/UF</th>
                <th>Valor do pedido</th>
                <th>Frete pedido</th>
                <th>Cotação aut.</th>
                <th>Cotação transp.</th>
                <th>Transp. escolhida</th>
                <th>CT-e final</th>
                <th>Dif. R$ aut. x CT-e</th>
                <th>Dif. % aut. x CT-e</th>
                <th>Dif. R$ escolhida x CT-e</th>
                <th>Dif. % escolhida x CT-e</th>
                <th>Prazo cotado</th>
                <th>Prazo final</th>
                <th>Inicial</th>
                <th>Final</th>
                <th>Troca</th>
              </tr>
            </thead>
            <tbody>
              {pedidosAnalisePagina.map((item: RegistroGenerico) => (
                <tr key={String(item.cotacao_id)}>
                  <td>{String(item.numero_pedido ?? '-')}</td>
                  <td>{String(item.cliente ?? '-')}</td>
                  <td>{String(item.cidade ?? '-')}/{String(item.uf ?? '-')}</td>
                  <td>{formatarMoeda(item.valor_pedido)}</td>
                  <td>{formatarMoeda(item.valor_frete_pedido)}</td>
                  <td>{formatarMoeda(item.valor_cotacao_automatica)}</td>
                  <td>{formatarMoeda(item.valor_cotacao_transportadora)}</td>
                  <td>{formatarMoeda(item.valor_transportadora_escolhida)}</td>
                  <td>{formatarMoeda(item.valor_cte)}</td>
                  <td className={Number(item.diferenca_automatica_cte ?? 0) > 0 ? 'economiaNegativa' : Number(item.diferenca_automatica_cte ?? 0) < 0 ? 'economiaPositiva' : ''}>{formatarMoeda(item.diferenca_automatica_cte)}</td>
                  <td className={Number(item.diferenca_automatica_cte_percentual ?? 0) > 0 ? 'economiaNegativa' : Number(item.diferenca_automatica_cte_percentual ?? 0) < 0 ? 'economiaPositiva' : ''}>{formatarPercentual(item.diferenca_automatica_cte_percentual)}</td>
                  <td className={Number(item.diferenca_escolhida_cte ?? 0) > 0 ? 'economiaNegativa' : Number(item.diferenca_escolhida_cte ?? 0) < 0 ? 'economiaPositiva' : ''}>{formatarMoeda(item.diferenca_escolhida_cte)}</td>
                  <td className={Number(item.diferenca_escolhida_cte_percentual ?? 0) > 0 ? 'economiaNegativa' : Number(item.diferenca_escolhida_cte_percentual ?? 0) < 0 ? 'economiaPositiva' : ''}>{formatarPercentual(item.diferenca_escolhida_cte_percentual)}</td>
                  <td>{formatarNumero(item.prazo_cotado)} dias</td>
                  <td>{formatarNumero(item.prazo_final)} dias</td>
                  <td>{String(item.transportadora_escolhida ?? '-')}</td>
                  <td>{String(item.transportadora_cte ?? '-')}</td>
                  <td>{item.houve_troca_transportadora ? 'Sim' : 'Não'}</td>
                </tr>
              ))}
              {pedidos.length === 0 && (
                <tr><td colSpan={18}>Nenhum pedido encontrado para os filtros selecionados.</td></tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="paginacaoLinha">
          <button className="ghost" disabled={paginaAnaliseCorrigida <= 1} onClick={() => setPaginaAnalisePedido((atual) => Math.max(1, atual - 1))}>Anterior</button>
          <button className="ghost" disabled={paginaAnaliseCorrigida >= totalPaginasAnalisePedido} onClick={() => setPaginaAnalisePedido((atual) => Math.min(totalPaginasAnalisePedido, atual + 1))}>Próxima</button>
        </div>
      </div>
        </>
      )}
      {abaDashboard === 'GANHO_LOGISTICO' && (
        <section className="ganhoLogisticoPainel">
          <div className="linhaFiltroGanhoLogistico">
            <label className="toggleLinha">
              <input
                type="checkbox"
                checked={somentePrejuizoLogistico}
                onChange={(evento) => setSomentePrejuizoLogistico(evento.target.checked)}
              />
              Somente com prejuízo
            </label>
            <button className="ghost" onClick={exportarCsvGanhoLogistico}>Exportar Excel</button>
          </div>
          <div className="metrics metricsDashboardExecutivo">
            <article><span>Total comparado</span><strong>{formatarNumero(ganhoLogistico.linhas.length)}</strong></article>
            <article><span>Ganho logístico</span><strong className="economiaPositiva">{formatarMoeda(ganhoLogistico.totalGanho)}</strong></article>
            <article><span>Perda logística</span><strong className="economiaNegativa">{formatarMoeda(ganhoLogistico.totalPrejuizo)}</strong></article>
            <article><span>Saldo logístico</span><strong className={ganhoLogistico.saldo >= 0 ? 'economiaPositiva' : 'economiaNegativa'}>{formatarMoeda(ganhoLogistico.saldo)}</strong></article>
          </div>
          <div className="dashboardExecutivoGrid">
            <div className="rankingPainel dashboardPainel">
              <span>Distribuição ganho x perda</span>
              <div
                className="graficoPizzaLogistico"
                style={{
                  background: `conic-gradient(#22c55e 0 ${ganhoLogistico.percentualGanho}%, #ef4444 ${ganhoLogistico.percentualGanho}% 100%)`
                }}
              >
                <strong>{formatarPercentual(ganhoLogistico.percentualGanho)}</strong>
                <small>ganho</small>
              </div>
              <p><strong className="economiaPositiva">{formatarPercentual(ganhoLogistico.percentualGanho)}</strong> de ganho e <strong className="economiaNegativa">{formatarPercentual(ganhoLogistico.percentualPrejuizo)}</strong> de perda sobre os pedidos comparados.</p>
            </div>
            <div className="rankingPainel dashboardPainel">
              <span>Ganho por dia</span>
              {ganhoLogistico.dias.length === 0 && <p>Nenhum pedido com automática e transportadora escolhida nos filtros atuais.</p>}
              {ganhoLogistico.dias.map((item) => (
                <button
                  type="button"
                  className={!motivoPrejuizoSelecionado && !transportadoraGanhoSelecionada && ganhoLogistico.diaSelecionado === item.dia ? 'linhaGanhoDia ativo' : 'linhaGanhoDia'}
                  key={item.dia}
                  onClick={() => {
                    setDiaGanhoSelecionado(item.dia);
                    setMotivoPrejuizoSelecionado('');
                    setTransportadoraGanhoSelecionada('');
                  }}
                >
                  <span>{formatarDataBrasileira(item.dia)}</span>
                  <strong className={item.saldo >= 0 ? 'economiaPositiva' : 'economiaNegativa'}>{formatarMoeda(item.saldo)}</strong>
                  <small>{item.total} pedido(s)</small>
                </button>
              ))}
            </div>
            <div className="rankingPainel dashboardPainel">
              <div className="cabecalhoMotivosPrejuizo">
                <span>Ganho por transportadora</span>
                <button
                  type="button"
                  className={transportadoraGanhoSelecionada ? 'botaoMini' : 'botaoMini ativo'}
                  onClick={() => setTransportadoraGanhoSelecionada('')}
                >
                  Todos
                </button>
              </div>
              {ganhoLogistico.transportadoras.length === 0 && <p>Nenhuma transportadora comparada no período.</p>}
              {ganhoLogistico.transportadoras.slice(0, 10).map((item) => {
                const maiorSaldo = Math.max(1, ...ganhoLogistico.transportadoras.map((linha) => Math.abs(linha.saldo)));
                const ativo = transportadoraGanhoSelecionada === item.nome;
                return (
                  <button
                    type="button"
                    className={ativo ? 'barraDashboard ganhoTransportadora ativo' : 'barraDashboard ganhoTransportadora'}
                    key={item.nome}
                    onClick={() => {
                      setTransportadoraGanhoSelecionada(ativo ? '' : item.nome);
                      setMotivoPrejuizoSelecionado('');
                      if (!ativo) {
                        setDiaGanhoSelecionado('');
                      }
                    }}
                    title="Clique para ver os pedidos desta transportadora"
                  >
                    <strong>{item.nome}</strong>
                    <span style={{ width: `${Math.max(8, (Math.abs(item.saldo) / maiorSaldo) * 100)}%` }} />
                    <small className={item.saldo >= 0 ? 'economiaPositiva' : 'economiaNegativa'}>{formatarMoeda(item.saldo)} · {item.total} pedido(s)</small>
                    <small className="resumoGanhoTransportadora">
                      <b className="economiaPositiva">Ganho {formatarMoeda(item.ganho)}</b>
                      <b className="economiaNegativa">Perda {formatarMoeda(item.prejuizo)}</b>
                    </small>
                  </button>
                );
              })}
            </div>
            <div className="rankingPainel dashboardPainel painelMotivosPrejuizo">
              <div className="cabecalhoMotivosPrejuizo">
                <span>Prejuízo por motivo</span>
                <button
                  type="button"
                  className={motivoPrejuizoSelecionado || transportadoraGanhoSelecionada ? 'botaoMini' : 'botaoMini ativo'}
                  onClick={() => {
                    setMotivoPrejuizoSelecionado('');
                    setTransportadoraGanhoSelecionada('');
                  }}
                >
                  Todos
                </button>
              </div>
              {ganhoLogistico.motivosPrejuizo.length === 0 && <p>Nenhum prejuízo com motivo nos filtros atuais.</p>}
              {ganhoLogistico.motivosPrejuizo.map((item) => {
                const maiorValor = Math.max(1, ...ganhoLogistico.motivosPrejuizo.map((linha) => Number(linha.valor ?? 0)));
                const ativo = motivoPrejuizoSelecionado === item.motivo;
                return (
                  <button
                    type="button"
                    className={ativo ? 'linhaMotivoPrejuizo ativo' : 'linhaMotivoPrejuizo'}
                    key={item.motivo}
                    onClick={() => {
                      setMotivoPrejuizoSelecionado(ativo ? '' : item.motivo);
                      setTransportadoraGanhoSelecionada('');
                      if (!ativo) {
                        setDiaGanhoSelecionado('');
                      }
                    }}
                    title="Clique para filtrar os pedidos por este motivo"
                  >
                    <div>
                      <strong>{item.motivo}</strong>
                      <small>{item.total} pedido(s)</small>
                    </div>
                    <span>
                      <i style={{ width: `${Math.max(5, (Number(item.valor ?? 0) / maiorValor) * 100)}%` }} />
                    </span>
                    <b>{formatarMoeda(item.valor)}</b>
                  </button>
                );
              })}
            </div>
          </div>
          <div className="rankingPainel dashboardPainel dashboardPainelLargo">
            <div className="cabecalhoTabelaDashboard">
              <span>
                {ganhoLogistico.tipoDetalhe === 'MOTIVO'
                  ? `Pedidos com motivo: ${ganhoLogistico.rotuloDetalhe}`
                  : ganhoLogistico.tipoDetalhe === 'TRANSPORTADORA'
                    ? `Pedidos da transportadora: ${ganhoLogistico.rotuloDetalhe}`
                    : `Detalhe do dia ${ganhoLogistico.diaSelecionado ? formatarDataBrasileira(ganhoLogistico.diaSelecionado) : '-'}`}
              </span>
              <small>
                {ganhoLogistico.detalhesDia.length} pedido(s)
                {ganhoLogistico.tipoDetalhe === 'MOTIVO' ? ' · motivo selecionado' : ''}
                {ganhoLogistico.tipoDetalhe === 'TRANSPORTADORA' ? ' · transportadora selecionada' : ''}
              </small>
            </div>
            <div className="tabelaWrap">
              <table>
                <thead>
                  <tr>
                    <th>Pedido</th>
                    <th>Chave</th>
                    <th>Ação</th>
                    <th>Data cotação</th>
                    <th>Cliente</th>
                    <th>Destino</th>
                    <th>Automática</th>
                    <th>Escolhida</th>
                    <th>Transportadora</th>
                    <th>Ganho/Perda</th>
                    <th>% Ganho/Perda</th>
                    <th>Observação transportadora</th>
                    <th>Motivo da perda</th>
                  </tr>
                </thead>
                <tbody>
                  {ganhoLogistico.detalhesDia.map((item: RegistroGenerico) => {
                    const ganho = Number(item.ganho_logistico ?? 0);
                    const percentualGanho = Number(item.valor_cotacao_automatica ?? 0) > 0
                      ? (ganho / Number(item.valor_cotacao_automatica ?? 0)) * 100
                      : 0;
                    const cotacaoId = String(item.cotacao_id ?? `${item.numero_pedido}-${item.codigo_chave}`);
                    const motivoSelecionado = String(item.motivo_prejuizo_logistico_id ?? motivosGanhoLogistico[cotacaoId] ?? '');
                    return (
                      <tr key={cotacaoId}>
                        <td>{String(item.numero_pedido ?? '-')}</td>
                        <td
                          className="celulaChaveClicavel"
                          title="Duplo clique para abrir o detalhe"
                          onDoubleClick={() => abrirDetalheDashboard(cotacaoId)}
                        >
                          {String(item.codigo_chave ?? item.chave ?? '-')}
                        </td>
                        <td><button className="botaoMini" onClick={() => abrirDetalheDashboard(cotacaoId)}>Detalhe</button></td>
                        <td>{formatarDataHoraBrasileira(item.data_cotacao)}</td>
                        <td>{String(item.cliente ?? '-')}</td>
                        <td>
                          <strong>{String(item.cep_destino ?? '-')}</strong>
                          <small className="destinoTabelaGanho">{String(item.cidade ?? '-')}/{String(item.uf ?? '-')}</small>
                        </td>
                        <td>{formatarMoeda(item.valor_cotacao_automatica)}</td>
                        <td>{formatarMoeda(item.valor_transportadora_escolhida)}</td>
                        <td>{String(item.transportadora_escolhida ?? '-')}</td>
                        <td className={ganho >= 0 ? 'economiaPositiva' : 'economiaNegativa'}>{formatarMoeda(ganho)}</td>
                        <td className={ganho >= 0 ? 'economiaPositiva' : 'economiaNegativa'}>{formatarPercentual(percentualGanho)}</td>
                        <td>{String(item.observacao_transportadora ?? item.observacao ?? '-')}</td>
                        <td>
                          {ganho < 0 ? (
                            <select
                              className="inputMotivoGanho"
                              value={motivoSelecionado}
                              onChange={(evento) => salvarMotivoGanhoLogistico(cotacaoId, evento.target.value)}
                            >
                              <option value="">{item.motivo_prejuizo_logistico ? String(item.motivo_prejuizo_logistico) : 'Selecionar motivo'}</option>
                              {motivosPrejuizoLogistico.filter((motivo) => motivo.ativo !== false).map((motivo) => (
                                <option key={String(motivo.id)} value={String(motivo.id)}>{String(motivo.descricao)}</option>
                              ))}
                            </select>
                          ) : (
                            <span className="pillDivergencia ok">Ganho</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {ganhoLogistico.detalhesDia.length === 0 && (
                    <tr><td colSpan={13}>Nenhum pedido encontrado para o filtro selecionado.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}
      <PainelContextual
        aberto={Boolean(detalheAgrupamento)}
        titulo={detalheAgrupamento?.titulo ?? 'Pedidos do agrupamento'}
        subtitulo={detalheAgrupamento?.subtitulo}
        largura="amplo"
        aoFechar={() => setDetalheAgrupamento(null)}
      >
        <section className="dashboardConferenciaPedidos">
          <div className="dashboardConferenciaAcoes">
            <div>
              <strong>Pedidos que compõem a média</strong>
              <small>Valores exportados conforme os filtros aplicados no Dashboard.</small>
            </div>
            <button className="ghost" type="button" onClick={exportarPedidosAgrupamento}>Exportar Excel</button>
          </div>
          <div className="tabelaWrap">
            <table>
              <thead>
                <tr>
                  <th>Pedido</th>
                  <th>Cliente</th>
                  <th>Departamento</th>
                  <th>Destino</th>
                  <th>Valor do pedido</th>
                  <th>Frete CT-e</th>
                  <th>% Frete</th>
                  <th>Ação</th>
                </tr>
              </thead>
              <tbody>
                {(detalheAgrupamento?.pedidos ?? []).map((item: RegistroGenerico) => (
                  <tr key={String(item.cotacao_id)}>
                    <td>{String(item.numero_pedido ?? '-')}</td>
                    <td>{String(item.cliente ?? '-')}</td>
                    <td>{String(item.departamento ?? 'Não informado')}</td>
                    <td>{String(item.cidade ?? '-')}/{String(item.uf ?? '-')}</td>
                    <td>{formatarMoeda(item.valor_pedido)}</td>
                    <td>{formatarMoeda(item.valor_cte)}</td>
                    <td><strong>{formatarPercentual(item.percentual_frete_final)}</strong></td>
                    <td>
                      <button
                        className="botaoMini"
                        type="button"
                        onClick={() => {
                          const cotacaoId = String(item.cotacao_id);
                          setDetalheAgrupamento(null);
                          abrirDetalheDashboard(cotacaoId).catch(() => undefined);
                        }}
                      >
                        Detalhe
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </PainelContextual>
      <PainelContextual
        aberto={Boolean(detalheDashboard)}
        titulo={detalheDashboard ? `${String(detalheDashboard.cotacao.tipo_documento ?? 'PEDIDO')} ${String(detalheDashboard.cotacao.numero_documento ?? '')}` : 'Detalhe da cotação'}
        subtitulo={detalheDashboard ? `Chave ${String(detalheDashboard.cotacao.codigo_chave ?? '-')} · ${String(detalheDashboard.cotacao.nome_destinatario ?? '-')}` : undefined}
        largura="amplo"
        aoFechar={() => setDetalheDashboard(null)}
      >
        {detalheDashboard && <DetalheCotacaoConteudo detalhe={detalheDashboard} usuario={null} aoAtualizar={async () => {
          const cotacaoId = String((detalheDashboard.cotacao as any).cotacao_id ?? `${String(detalheDashboard.cotacao.empresa_id)}|${String(detalheDashboard.cotacao.tipo_documento)}|${String(detalheDashboard.cotacao.numero_documento)}|${String(detalheDashboard.cotacao.codigo_chave)}`);
          const detalheAtualizado = await obterCotacao(cotacaoId);
          setDetalheDashboard(normalizarDetalheCotacao(detalheAtualizado));
          await carregarDashboard();
        }} />}
      </PainelContextual>
      <PainelContextual
        aberto={documentacaoAberta}
        titulo="Documentação do Dashboard"
        subtitulo="Regras de cálculo, interpretação dos indicadores e orientação de uso."
        largura="amplo"
        aoFechar={() => setDocumentacaoAberta(false)}
      >
        <section className="historicoPainel documentacaoDashboard">
          <div className="documentacaoBloco">
            <h3>Objetivo</h3>
            <p>Dar visão gerencial do frete desde o valor do pedido até o CT-e final, destacando divergências de valor, prazo e troca de transportadora.</p>
          </div>
          <div className="documentacaoBloco">
            <h3>Métricas</h3>
            <ul>
              <li>% Frete sobre Pedido = valor_cte / valor_pedido * 100</li>
              <li>Diferença Cotação Automática x CT-e = valor_cte - valor_cotacao_automatica</li>
              <li>Diferença % Cotação Automática x CT-e = diferença / valor_cotacao_automatica * 100</li>
              <li>Diferença Escolhida x CT-e = valor_cte - valor_transportadora_escolhida</li>
              <li>Troca de Transportadora = transportadora_escolhida diferente de transportadora_cte</li>
              <li>Divergência de Prazo = prazo_cte maior que prazo_transportadora_escolhida</li>
            </ul>
          </div>
          <div className="documentacaoBloco">
            <h3>Como interpretar</h3>
            <ul>
              <li>Visão Geral acompanha o desempenho global.</li>
              <li>Divergências destaca perdas e inconsistências.</li>
              <li>Ranking de Transportadoras ajuda a medir competitividade e retenção até o CT-e.</li>
              <li>Verde: CT-e menor ou igual ao valor escolhido.</li>
              <li>Amarelo: diferença positiva até o limite configurado.</li>
              <li>Vermelho: diferença acima do limite configurado.</li>
            </ul>
          </div>
          <div className="documentacaoBloco">
            <h3>Filtros</h3>
            <p>Use período, cliente, cidade, UF, transportadora, status, faixa de valor e faixa percentual para reduzir a massa de análise. Os toggles isolam troca de transportadora, divergência de valor e divergência de prazo.</p>
          </div>
          <div className="documentacaoBloco">
            <h3>Exemplos práticos</h3>
            <ul>
              <li>Quando o CT-e sobe acima da automática, você identifica perda financeira.</li>
              <li>Quando a transportadora escolhida difere da do CT-e, você enxerga ruptura de execução.</li>
              <li>Quando o prazo final aumenta, você enxerga impacto operacional.</li>
            </ul>
          </div>
          <label>
            Limite percentual do alerta
            <input type="number" value={limiteAlertaPercentual} onChange={(evento) => setLimiteAlertaPercentual(evento.target.value)} />
          </label>
        </section>
      </PainelContextual>
    </section>
  );
}

function KanbanCotacoes({
  aoAbrirCotacao,
  ordemInicial,
  aoSalvarOrdem
}: {
  aoAbrirCotacao: (cotacaoId: string | number) => void;
  ordemInicial?: string[];
  aoSalvarOrdem?: (ordem: string[]) => void;
}) {
  const filtrosKanbanSalvos = useMemo(() => lerFiltrosKanbanSalvos(), []);
  const [linhas, setLinhas] = useState<RegistroGenerico[]>([]);
  const [etapasDisponiveis, setEtapasDisponiveis] = useState<RegistroGenerico[]>([]);
  const [erro, setErro] = useState('');
  const [mensagem, setMensagem] = useState('');
  const [etapaReprocessando, setEtapaReprocessando] = useState('');
  const [carregando, setCarregando] = useState(false);
  const [arrastandoId, setArrastandoId] = useState<string | null>(null);
  const [colunaArrastada, setColunaArrastada] = useState('');
  const [dataInicial, setDataInicial] = useState(String(filtrosKanbanSalvos.dataInicial ?? ''));
  const [dataFinal, setDataFinal] = useState(String(filtrosKanbanSalvos.dataFinal ?? ''));
  const [chaveFiltro, setChaveFiltro] = useState(String(filtrosKanbanSalvos.chaveFiltro ?? ''));
  const [cidadeFiltro, setCidadeFiltro] = useState(String(filtrosKanbanSalvos.cidadeFiltro ?? ''));
  const [faturadoFiltro, setFaturadoFiltro] = useState(String(filtrosKanbanSalvos.faturadoFiltro ?? ''));
  const [multiplasCotacoesFiltro, setMultiplasCotacoesFiltro] = useState(Boolean(filtrosKanbanSalvos.multiplasCotacoesFiltro));
  const [fluxoLogisticoFiltro, setFluxoLogisticoFiltro] = useState(String(filtrosKanbanSalvos.fluxoLogisticoFiltro ?? 'SOMENTE'));
  const [freteGratisFiltro, setFreteGratisFiltro] = useState(String(filtrosKanbanSalvos.freteGratisFiltro ?? ''));
  const [cteDiferenteEscolhidoFiltro, setCteDiferenteEscolhidoFiltro] = useState(Boolean(filtrosKanbanSalvos.cteDiferenteEscolhidoFiltro));
  const [somentePendentes, setSomentePendentes] = useState(filtrosKanbanSalvos.somentePendentes === undefined ? true : Boolean(filtrosKanbanSalvos.somentePendentes));
  const [limitesKanbanPorEtapa, setLimitesKanbanPorEtapa] = useState<Record<string, number>>({});
  const [kanbanAtualizadoNoDetalhe, setKanbanAtualizadoNoDetalhe] = useState(false);
  const requisicaoKanbanRef = useRef(0);
  const carregandoKanbanRef = useRef(false);
  const linhasKanbanRef = useRef<RegistroGenerico[]>([]);
  const assinaturaFiltrosKanbanRef = useRef('');
  const [etapasSelecionadas, setEtapasSelecionadas] = useState<string[]>(() => {
    if (Array.isArray(filtrosKanbanSalvos.etapasSelecionadas)) {
      return filtrosKanbanSalvos.etapasSelecionadas.map((item: unknown) => String(item));
    }
    const salvas = localStorage.getItem('controlSHubKanbanEtapas');
    return salvas ? JSON.parse(salvas) : [];
  });
  const [detalheKanban, setDetalheKanban] = useState<DetalheCotacaoNormalizado | null>(null);
  const [ordemColunas, setOrdemColunas] = useState<string[]>(() => {
    const salva = localStorage.getItem('controlSHubKanbanOrdem');
    return ordemInicial?.length ? ordemInicial : salva ? JSON.parse(salva) : [];
  });

  function atualizarLinhasKanban(novasLinhas: RegistroGenerico[]) {
    linhasKanbanRef.current = novasLinhas;
    setLinhas(novasLinhas);
  }

  function possuiCardsKanban(lista: RegistroGenerico[]) {
    return lista.some((linha: any) => Boolean(linha.cotacao_id));
  }

  async function carregarKanban() {
    if (carregandoKanbanRef.current) {
      return;
    }
    carregandoKanbanRef.current = true;
    const numeroRequisicao = requisicaoKanbanRef.current + 1;
    requisicaoKanbanRef.current = numeroRequisicao;
    setCarregando(true);
    setErro('');
    try {
      const filtrosConsulta = {
        data_inicial: dataInicial,
        data_final: dataFinal,
        etapa_codigo: etapasSelecionadas.length ? etapasSelecionadas.join(',') : undefined,
        busca: chaveFiltro.trim() || undefined,
        faturado: faturadoFiltro || undefined,
        cidade: cidadeFiltro || undefined,
        multiplas_cotacoes: multiplasCotacoesFiltro ? 'true' : undefined,
        fluxo_logistico: fluxoLogisticoFiltro || undefined,
        frete_gratis: freteGratisFiltro || undefined,
        cte_diferente_escolhido: cteDiferenteEscolhidoFiltro ? 'true' : undefined,
        somente_pendentes: somentePendentes ? 'true' : undefined
      };
      localStorage.setItem(CHAVE_FILTROS_KANBAN, JSON.stringify({
        dataInicial,
        dataFinal,
        chaveFiltro,
        cidadeFiltro,
        faturadoFiltro,
        multiplasCotacoesFiltro,
        fluxoLogisticoFiltro,
        freteGratisFiltro,
        cteDiferenteEscolhidoFiltro,
        somentePendentes,
        etapasSelecionadas
      }));
      const dados = await listarKanbanCotacoes(filtrosConsulta);
      if (numeroRequisicao !== requisicaoKanbanRef.current) {
        return;
      }

      const linhasRecebidas = Array.isArray(dados) ? dados : [];
      assinaturaFiltrosKanbanRef.current = JSON.stringify(filtrosConsulta);
      atualizarLinhasKanban(linhasRecebidas as RegistroGenerico[]);
      setLimitesKanbanPorEtapa({});
    } catch (error) {
      if (numeroRequisicao === requisicaoKanbanRef.current) {
        setErro(error instanceof Error ? error.message : 'Falha ao carregar kanban.');
      }
    } finally {
      if (numeroRequisicao === requisicaoKanbanRef.current) {
        setCarregando(false);
      }
      carregandoKanbanRef.current = false;
    }
  }

  useEffect(() => {
    listarEtapas()
      .then((dados) => {
        const ativas = dados.filter((item: any) => Boolean(item.ativa) && etapasFluxoAtivas.has(String(item.codigo ?? '')));
        setEtapasDisponiveis(ativas);
        if (!etapasSelecionadas.length) {
          const codigos = ativas.map((item: any) => String(item.codigo));
          setEtapasSelecionadas(codigos);
          localStorage.setItem('controlSHubKanbanEtapas', JSON.stringify(codigos));
        }
      })
      .catch(() => setEtapasDisponiveis([]));
  }, []);

  function alternarEtapaKanban(codigo: string) {
    setEtapasSelecionadas((atuais) => {
      const nova = atuais.includes(codigo) ? atuais.filter((item) => item !== codigo) : [...atuais, codigo];
      localStorage.setItem('controlSHubKanbanEtapas', JSON.stringify(nova));
      return nova;
    });
  }

  async function moverCotacao(cotacaoId: string | number, etapaId: number) {
    const etapaDestino = etapasDisponiveis.find((item: any) => Number(item.id) === etapaId);
    let feedback = '';

    if (etapaDestino?.obriga_feedback) {
      feedback = window.prompt('Informe o feedback obrigatório para movimentar esta cotação:') ?? '';
      if (!feedback.trim()) {
        setErro('Feedback obrigatório para esta etapa.');
        return;
      }
    }

    setErro('');
    await alterarEtapaCotacao(cotacaoId, etapaId, feedback);
    await carregarKanban();
  }

  async function reprocessarEtapaKanban(codigoEtapa: string, nomeEtapa: string) {
    const confirmar = window.confirm(`Reprocessar escolhas automáticas pendentes da etapa "${nomeEtapa}"?`);
    if (!confirmar) {
      return;
    }

    setErro('');
    setMensagem('');
    setEtapaReprocessando(codigoEtapa);
    try {
      const resultado = await reprocessarEscolhaAutomaticaEtapa(codigoEtapa);
      const totalEscolhido = Number(resultado.total_escolhido ?? 0);
      const totalAnalisado = Number(resultado.total_analisado ?? 0);
      const totalErros = Number(resultado.total_erros ?? 0);
      setMensagem(`Reprocessamento concluído: ${totalEscolhido} escolha(s) aplicada(s), ${totalAnalisado} cotação(ões) analisada(s)${totalErros ? `, ${totalErros} erro(s)` : ''}.`);
      await carregarKanban();
    } catch (error) {
      setErro(error instanceof Error ? error.message : 'Falha ao reprocessar a etapa.');
    } finally {
      setEtapaReprocessando('');
    }
  }

  async function abrirDetalheKanban(cotacaoId: string | number) {
    setErro('');
    try {
      const detalheNormalizado = normalizarDetalheCotacao(await obterCotacao(String(cotacaoId)));
      if (!detalheNormalizado) {
        setErro('Cotação não encontrada para abrir os detalhes.');
        return;
      }
      setKanbanAtualizadoNoDetalhe(false);
      setDetalheKanban(detalheNormalizado);
    } catch (error) {
      setErro(error instanceof Error ? error.message : 'Falha ao abrir detalhe da cotação.');
    }
  }

  async function atualizarDetalheKanban() {
    if (!detalheKanban) {
      await carregarKanban();
      return;
    }

    const detalheNormalizado = normalizarDetalheCotacao(await obterCotacao(String(detalheKanban.cotacao.id)));
    setDetalheKanban(detalheNormalizado);
    setKanbanAtualizadoNoDetalhe(true);
    await carregarKanban();
  }

  function fecharDetalheKanban() {
    setDetalheKanban(null);
    setKanbanAtualizadoNoDetalhe(false);
  }

  const linhasFiltradas = useMemo(() => linhas.filter((linha: any) => {
    const codigoEtapa = String(linha.etapa_codigo ?? '');
    if (etapasSelecionadas.length && !etapasSelecionadas.includes(codigoEtapa)) {
      return false;
    }
    if (somentePendentes && ['CTE_EMITIDO', 'COTACAO_CANCELADA'].includes(codigoEtapa)) {
      return false;
    }
    const buscaChave = chaveFiltro.trim().toUpperCase();
    if (buscaChave) {
      const valores = [
        linha.codigo_chave,
        linha.numero_documento,
        linha.nome_destinatario,
        linha.cidade_destino,
        linha.numeros_nfe,
        linha.numero_nfe_faturada,
        linha.numeros_cte,
        linha.numero_cte,
        linha.transportadora_vencedora_nome,
        linha.transportadora_pedido_nome,
        linha.transportadora_cte_nome,
        linha.vendedor_nome
      ]
        .map((item: unknown) => String(item ?? '').toUpperCase());
      if (!valores.some((valor) => valor.includes(buscaChave))) {
        return false;
      }
    }
    return true;
  }), [linhas, etapasSelecionadas, somentePendentes, chaveFiltro]);

  const etapas = useMemo(() => linhasFiltradas.reduce<Record<string, { etapa: RegistroGenerico; cards: RegistroGenerico[] }>>((acc, linha) => {
    const codigo = String(linha.etapa_codigo);
    if (!acc[codigo]) {
      acc[codigo] = { etapa: linha, cards: [] };
    }
    if (linha.cotacao_id) {
      acc[codigo].cards.push(linha);
    }
    return acc;
  }, {}), [linhasFiltradas]);
  const listaEtapas = useMemo(() => Object.values(etapas).sort((a, b) => {
    const ia = ordemColunas.indexOf(String(a.etapa.etapa_codigo));
    const ib = ordemColunas.indexOf(String(b.etapa.etapa_codigo));
    if (ia === -1 && ib === -1) {
      return Number(a.etapa.etapa_ordem ?? 0) - Number(b.etapa.etapa_ordem ?? 0);
    }
    return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
  }), [etapas, ordemColunas]);

  function carregarMaisCardsKanban(codigoEtapa: string, evento: UIEvent<HTMLDivElement>) {
    const alvo = evento.currentTarget;
    if (alvo.scrollHeight - alvo.scrollTop - alvo.clientHeight > 180) {
      return;
    }
    setLimitesKanbanPorEtapa((atuais) => ({
      ...atuais,
      [codigoEtapa]: (atuais[codigoEtapa] ?? 50) + 50
    }));
  }

  function reordenarColuna(destino: string) {
    if (!colunaArrastada || colunaArrastada === destino) {
      return;
    }
    const codigos = listaEtapas.map((item: any) => String(item.etapa.etapa_codigo));
    const nova = codigos.filter((codigo) => codigo !== colunaArrastada);
    nova.splice(nova.indexOf(destino), 0, colunaArrastada);
    setOrdemColunas(nova);
    localStorage.setItem('controlSHubKanbanOrdem', JSON.stringify(nova));
    aoSalvarOrdem?.(nova);
    setColunaArrastada('');
  }

  return (
    <>
      <ModalCarregamento aberto={carregando} mensagem="Carregando Kanban..." />
      {erro && <div className="alerta">{erro}</div>}
      {mensagem && <div className="sucesso">{mensagem}</div>}
      <div className="filtrosLinha kanbanFiltros kanbanFiltrosPremium">
        <input type="date" value={dataInicial} onChange={(evento) => setDataInicial(evento.target.value)} />
        <input type="date" value={dataFinal} onChange={(evento) => setDataFinal(evento.target.value)} />
        <input placeholder="Pedido, chave, cliente, NF-e, CT-e, transportadora ou vendedor" value={chaveFiltro} onChange={(evento) => setChaveFiltro(evento.target.value)} />
        <input className="inputFiltroCidadeKanban" placeholder="Cidade entrega" value={cidadeFiltro} onChange={(evento) => setCidadeFiltro(evento.target.value)} />
        <label className="toggleLinha compacto" title="Mostra somente etapas em aberto, ocultando CT-e emitido e cotações canceladas.">
          <input type="checkbox" checked={somentePendentes} onChange={(evento) => setSomentePendentes(evento.target.checked)} />
          Pendentes
        </label>
        <label className="toggleLinha compacto" title="Mostra pedidos que possuem mais de uma chave de cotação.">
          <input type="checkbox" checked={multiplasCotacoesFiltro} onChange={(evento) => setMultiplasCotacoesFiltro(evento.target.checked)} />
          Mais de uma cotação
        </label>
        <label className="toggleLinha compacto" title="Mostra somente cotações com valor escolhido maior que zero e valor CT-e diferente do valor escolhido.">
          <input type="checkbox" checked={cteDiferenteEscolhidoFiltro} onChange={(evento) => setCteDiferenteEscolhidoFiltro(evento.target.checked)} />
          CT-e difere
        </label>
        <select value={fluxoLogisticoFiltro} onChange={(evento) => setFluxoLogisticoFiltro(evento.target.value)} title="Filtra cotações conforme o lote de fluxo logístico do pedido.">
          <option value="">Fluxo: todos</option>
          <option value="SOMENTE">Somente com fluxo</option>
          <option value="SEM_PEDIDO">Pedidos sem fluxo</option>
        </select>
        <select className="selectFiltroCompacto" value={faturadoFiltro} onChange={(evento) => setFaturadoFiltro(evento.target.value)} title="Filtra o Kanban por cotações faturadas ou não faturadas.">
          <option value="">Todos</option>
          <option value="SOMENTE">Faturados</option>
          <option value="EXCETO">Não faturados</option>
        </select>
        <select className="selectFiltroCompacto" value={freteGratisFiltro} onChange={(evento) => setFreteGratisFiltro(evento.target.value)} title="Filtra pedidos conforme o frete cobrado no pedido.">
          <option value="">Frete: todos</option>
          <option value="SIM">Frete grátis</option>
          <option value="NAO">Com frete</option>
        </select>
        <button className="ghost" onClick={carregarKanban} disabled={carregando}>{carregando ? 'Filtrando...' : 'Filtrar'}</button>
      </div>
      <div className="etapasFiltroChips">
        <button className="ghost" onClick={() => {
          const todas = etapasDisponiveis.map((item: any) => String(item.codigo));
          setEtapasSelecionadas(todas);
          localStorage.setItem('controlSHubKanbanEtapas', JSON.stringify(todas));
        }}>Todas</button>
        {etapasDisponiveis.map((item: any) => {
          const codigo = String(item.codigo);
          const ativo = etapasSelecionadas.includes(codigo);
          return (
            <button
              className={`chipEtapaFiltro${ativo ? ' ativo' : ''}`}
              key={codigo}
              onClick={() => alternarEtapaKanban(codigo)}
              style={{ borderColor: String(item.cor ?? '#22c55e') }}
            >
              <span style={{ background: String(item.cor ?? '#22c55e') }} />
              {String(item.nome)}
            </button>
          );
        })}
      </div>
      {!carregando && linhas.length === 0 && !erro && (
        <div className="alertaInfo">Kanban sem dados carregados. Revise os filtros e clique em Filtrar para consultar.</div>
      )}
      <section className="kanban kanbanPremium">
        {listaEtapas.map(({ etapa, cards }) => {
          const codigoEtapa = String(etapa.etapa_codigo);
          const limiteEtapa = limitesKanbanPorEtapa[codigoEtapa] ?? 50;
          const cardsRenderizados = cards.slice(0, limiteEtapa);
          return (
          <div
          className="coluna"
          style={{ '--cor-etapa': String(etapa.etapa_cor ?? '#22c55e') } as CSSProperties}
          draggable
          key={codigoEtapa}
          onScroll={(evento) => carregarMaisCardsKanban(codigoEtapa, evento)}
          onDragStart={(evento) => {
            if ((evento.target as HTMLElement).className === 'coluna') {
              setColunaArrastada(codigoEtapa);
            }
          }}
          onDragOver={(evento) => evento.preventDefault()}
          onDrop={() => {
            if (colunaArrastada) {
              reordenarColuna(codigoEtapa);
            } else if (arrastandoId && etapa.etapa_id) {
              moverCotacao(arrastandoId, Number(etapa.etapa_id));
            }
          }}
          >
          <header>
            <div>
              <strong>{String(etapa.etapa_nome)}</strong>
              <small>Total R$ {cards.reduce((total, card) => total + Number(card.valor_mercadoria ?? 0), 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</small>
            </div>
            <div className="kanbanCabecalhoAcoes">
              <button
                className="botaoReprocessarEtapa"
                title="Reprocessar escolhas automáticas pendentes desta etapa"
                disabled={etapaReprocessando === String(etapa.etapa_codigo)}
                onClick={(evento) => {
                  evento.stopPropagation();
                  reprocessarEtapaKanban(String(etapa.etapa_codigo), String(etapa.etapa_nome)).catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao reprocessar etapa.'));
                }}
              >
                Auto
              </button>
              <span>{cards.length}</span>
            </div>
          </header>
          {cardsRenderizados.map((card) => (
            <article
              className="cartao"
              style={{ '--cor-etapa': String(card.etapa_cor ?? etapa.etapa_cor ?? '#22c55e') } as CSSProperties}
              key={String(card.cotacao_id)}
              draggable={!card.bloqueado_para_alteracao}
              onClick={() => abrirDetalheKanban(String(card.cotacao_id))}
              onDragStart={() => setArrastandoId(String(card.cotacao_id))}
            >
              <small>{String(card.tipo_documento)} {String(card.numero_documento)}</small>
              <small className="chaveKanban">Chave {String(card.codigo_chave ?? '-')}</small>
              <small>{String(card.origem_comercial ?? 'Banco')} · {String(card.situacao_pedido ?? 'ATIVO')}</small>
              <strong>{String(card.nome_destinatario ?? 'Destinatario')}</strong>
              <p>{String(card.cidade_destino ?? '')}/{String(card.uf_destino ?? '')}</p>
              <span>{formatarMoeda(card.valor_mercadoria ?? 0)}</span>
              <small>Pedido: {formatarMoeda(card.valor_frete_pedido ?? card.valor_frete_venda ?? 0)} · Prazo pedido: {String(card.prazo_pedido_dias ?? card.prazo_informado_venda_dias ?? 0)} dias</small>
              <b>{String(card.transportadora_vencedora_nome ?? 'Sem vencedora')}</b>
              <small>
                Menor frete {formatarMoeda(card.menor_frete ?? 0)}
                {formatarPercentualFreteSobreNota(card.menor_frete, card.valor_mercadoria)}
              </small>
              {Number(card.total_transportadoras ?? 0) > 0 && (
                <div
                  className="statusRespostasKanban"
                  title={`Respondidas: ${String(card.total_respostas ?? 0)}. Pendentes no SLA: ${String(card.total_pendentes_sla ?? 0)}. Fora do SLA: ${String(card.total_sla_vencido ?? 0)}.`}
                >
                  {Array.from({ length: Number(card.total_respostas ?? 0) }).map((_, indice) => <span className="respondida" key={`r-${indice}`} />)}
                  {Array.from({ length: Number(card.total_pendentes_sla ?? 0) }).map((_, indice) => <span className="pendente" key={`p-${indice}`} />)}
                  {Array.from({ length: Number(card.total_sla_vencido ?? 0) }).map((_, indice) => <span className="vencida" key={`v-${indice}`} />)}
                </div>
              )}
              {Number(card.total_transportadoras ?? 0) > Number(card.total_respostas ?? 0) && <em>Pendência externa</em>}
              {String(card.etapa_codigo) === 'EM_ANALISE' && <em>Ação interna: definir vencedor</em>}
              {(card.numeros_nfe || card.numero_nfe_faturada || Number(card.total_nfes ?? 0) > 0 || card.faturado_em) && <em className="tagFaturadoKanban">Faturado</em>}
              {card.lote_fluxo_logistico && <em className="tagFluxoLogisticoKanban">Fluxo {String(card.lote_fluxo_logistico)}</em>}
              {Number(card.total_outras_cotacoes ?? 0) > 0 && <em className="tagOutrasCotacoesKanban">Outras cotações</em>}
              {card.numeros_nfe && <small>NF-e {String(card.numeros_nfe)}</small>}
              {card.numeros_cte && <small>CTe {String(card.numeros_cte)}</small>}
              {card.bloqueado_para_alteracao && <em>Bloqueada Banco</em>}
            </article>
          ))}
          {cards.length > cardsRenderizados.length && <small className="hintCarregamentoKanban">Carregando mais conforme a rolagem...</small>}
          </div>
        );
        })}
      </section>
      <PainelContextual
        aberto={Boolean(detalheKanban)}
        largura="amplo"
        titulo={detalheKanban ? `${String(detalheKanban.cotacao.tipo_documento)} ${String(detalheKanban.cotacao.numero_documento)}` : 'Detalhe da seleção'}
        subtitulo={detalheKanban ? `Chave ${String(detalheKanban.cotacao.codigo_chave ?? '-')} · ${String(detalheKanban.cotacao.nome_destinatario ?? '-')}` : undefined}
        aoFechar={fecharDetalheKanban}
      >
        {detalheKanban && <DetalheCotacaoConteudo detalhe={detalheKanban} usuario={null} aoAtualizar={atualizarDetalheKanban} />}
      </PainelContextual>
    </>
  );
}

function FormularioOperacional({modal,titulo,fechar,children}:{modal:boolean;titulo:string;fechar:()=>void;children:ReactNode}){return modal?<ModalWms titulo={titulo} fechar={fechar}>{children}</ModalWms>:<>{children}</>;}

function TabelaOperacional({
  titulo,
  subtitulo,
  carregar,
  colunas,
  camposFormulario,
  salvar,
  excluir,
  aoSelecionar,
  acoesLinha,
  locaisBalanco=false,
  formularioModal=false,
  filtrosUsuarios=false,
  colunasConfiguraveis=false,
  chavePreferenciaColunas,
  colunasExportacao,
  carregarExportacao
}: {
  titulo: string;
  subtitulo: string;
  carregar: () => Promise<RegistroGenerico[]>;
  colunas: string[];
  camposFormulario?: { nome: string; rotulo: string; tipo?: 'text' | 'number' | 'checkbox' | 'select'; opcoes?: RegistroGenerico[]; valorOpcao?: string; textoOpcao?: string; dica?: string; habilitadoQuando?: (formulario: RegistroGenerico) => boolean; passo?: string }[];
  salvar?: (dados: RegistroGenerico) => Promise<RegistroGenerico>;
  excluir?: (id: number) => Promise<RegistroGenerico>;
  aoSelecionar?: (linha: RegistroGenerico) => void;
  acoesLinha?: (linha: RegistroGenerico, recarregar: () => Promise<void>) => ReactNode;
  locaisBalanco?: boolean;
  formularioModal?: boolean;
  filtrosUsuarios?: boolean;
  colunasConfiguraveis?: boolean;
  chavePreferenciaColunas?: string;
  colunasExportacao?: string[];
  carregarExportacao?: () => Promise<RegistroGenerico[]>;
}) {
  const [linhas, setLinhas] = useState<RegistroGenerico[]>([]);
  const [erro, setErro] = useState('');
  const [mensagem, setMensagem] = useState('');
  const [formularioAberto, setFormularioAberto] = useState(false);
  const [formulario, setFormulario] = useState<RegistroGenerico>({});
  const [registroEditando, setRegistroEditando] = useState<RegistroGenerico | null>(null);
  const [usuarioLocaisBalanco,setUsuarioLocaisBalanco]=useState<RegistroGenerico|null>(null);
  const [seletorColunasAberto, setSeletorColunasAberto] = useState(false);
  const chaveColunas = chavePreferenciaColunas ? `controlSHubColunas:${chavePreferenciaColunas}` : '';
  const [preferenciasColunas, setPreferenciasColunas] = useState<Record<string, { visivel: boolean; largura: number }>>(() => {
    if (!chaveColunas) return {};
    try { return JSON.parse(localStorage.getItem(chaveColunas) ?? '{}'); } catch { return {}; }
  });

  const [buscaUsuario,setBuscaUsuario]=useState(''),[grupoUsuario,setGrupoUsuario]=useState(''),[paginaUsuario,setPaginaUsuario]=useState(0);
  const gruposUsuario=[...new Map(linhas.map(l=>[String(l.perfil_id??'SEM'),String(l.perfil_nome||'Sem grupo')])).entries()].sort((a,b)=>a[1].localeCompare(b[1],'pt-BR'));
  const filtradasUsuario=filtrosUsuarios?filtrarUsuariosExato(linhas.filter(l=>!grupoUsuario||String(l.perfil_id??'SEM')===grupoUsuario),buscaUsuario,['nome','email']):linhas;
  const linhasVisiveis=filtrosUsuarios?filtradasUsuario.slice(paginaUsuario*25,(paginaUsuario+1)*25):linhas;
  const colunasVisiveis = colunas.filter((coluna) => preferenciasColunas[coluna]?.visivel !== false);

  function atualizarPreferenciaColuna(coluna: string, dados: Partial<{ visivel: boolean; largura: number }>) {
    setPreferenciasColunas((atuais) => {
      const novas = { ...atuais, [coluna]: { visivel: atuais[coluna]?.visivel !== false, largura: atuais[coluna]?.largura ?? 150, ...dados } };
      if (chaveColunas) localStorage.setItem(chaveColunas, JSON.stringify(novas));
      return novas;
    });
  }

  function iniciarRedimensionamentoColuna(evento: any, coluna: string) {
    evento.preventDefault();
    evento.stopPropagation();
    const inicioX = evento.clientX;
    const larguraInicial = preferenciasColunas[coluna]?.largura ?? evento.currentTarget.parentElement?.offsetWidth ?? 150;
    const mover = (movimento: MouseEvent) => atualizarPreferenciaColuna(coluna, { largura: Math.max(70, Math.min(600, larguraInicial + movimento.clientX - inicioX)) });
    const finalizar = () => {
      document.removeEventListener('mousemove', mover);
      document.removeEventListener('mouseup', finalizar);
    };
    document.addEventListener('mousemove', mover);
    document.addEventListener('mouseup', finalizar);
  }
  function recarregar() {
    return carregar()
      .then(setLinhas)
      .catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao carregar dados.'));
  }

  useEffect(() => {
    recarregar();
  }, []);

  async function enviarFormulario(evento: FormEvent) {
    evento.preventDefault();
    if (!salvar) {
      return;
    }

    setErro('');
    setMensagem('');

    try {
      await salvar(formulario);
      setMensagem('Registro salvo com sucesso.');
      setFormulario({});
      setRegistroEditando(null);
      setFormularioAberto(false);
      await recarregar();
    } catch (error) {
      setErro(error instanceof Error ? error.message : 'Falha ao salvar registro.');
    }
  }

  function editarRegistro(linha: RegistroGenerico) {
    setRegistroEditando(linha);
    setFormulario(linha);
    setFormularioAberto(true);
  }

  async function excluirRegistro(linha: RegistroGenerico) {
    if (!excluir || !linha.id) {
      return;
    }

    setErro('');
    setMensagem('');

    try {
      await excluir(Number(linha.id));
      setMensagem('Registro excluido com sucesso.');
      await recarregar();
    } catch (error) {
      setErro(error instanceof Error ? error.message : 'Falha ao excluir registro.');
    }
  }

  return (
    <section className={`painelTabela ${filtrosUsuarios?'usuariosCadastro':''}`}>
      <header>
        <div>
          <span>Cadastro e controle</span>
          <h2>{titulo}</h2>
          <p>{subtitulo}</p>
        </div>
        <div className="acoesTabelaConfiguravel">
          {colunasConfiguraveis && <div className="seletorColunasTabela">
            <button className="ghost" type="button" onClick={() => setSeletorColunasAberto((aberto) => !aberto)}><Columns3 size={16} /> Colunas</button>
            {seletorColunasAberto && <div className="menuColunasTabela">
              <header><strong>Colunas da grade</strong><button type="button" onClick={() => { setPreferenciasColunas({}); if (chaveColunas) localStorage.removeItem(chaveColunas); }}>Restaurar</button></header>
              {colunas.map((coluna) => <label key={coluna}><input type="checkbox" checked={preferenciasColunas[coluna]?.visivel !== false} onChange={(evento) => atualizarPreferenciaColuna(coluna, { visivel: evento.target.checked })} />{rotuloCampo(coluna)}</label>)}
            </div>}
          </div>}
          <ExportarExcel nome={titulo} linhas={filtradasUsuario} carregar={carregarExportacao} colunas={(colunasExportacao ?? colunas).map(chave=>({chave,titulo:rotuloCampo(chave)}))}/>
        </div>
        {camposFormulario && salvar && (
          <button className="primary" onClick={() => setFormularioAberto(!formularioAberto)}>
            {registroEditando ? 'Editando registro' : filtrosUsuarios?'Novo usuário':'Novo registro'}
          </button>
        )}
      </header>
      {filtrosUsuarios&&<div className="usuariosFiltros"><label>Usuário<input type="search" placeholder="Nome ou e-mail" value={buscaUsuario} onChange={e=>{setBuscaUsuario(e.target.value);setPaginaUsuario(0);}}/></label><label>Grupo / perfil<select value={grupoUsuario} onChange={e=>{setGrupoUsuario(e.target.value);setPaginaUsuario(0);}}><option value="">Todos os grupos</option>{gruposUsuario.map(([id,nome])=><option key={id} value={id}>{nome}</option>)}</select></label><button className="ghost" onClick={()=>{setBuscaUsuario('');setGrupoUsuario('');setPaginaUsuario(0);}}>Limpar filtros</button><span>{filtradasUsuario.length} de {linhas.length} usuários</span></div>}
      {erro && <div className="alerta">{erro}</div>}
      {mensagem && <div className="sucesso">{mensagem}</div>}
      {formularioAberto && camposFormulario && (
        <FormularioOperacional modal={formularioModal} titulo={`${registroEditando?'Editar':'Novo'} · ${titulo}`} fechar={()=>{setFormularioAberto(false);setRegistroEditando(null);setFormulario({});setErro('');}}><form className="formCadastro" onSubmit={enviarFormulario}>
          {formularioModal&&erro&&<div className="alerta" role="alert">{erro}</div>}
          {camposFormulario.map((campo) => {
            const habilitado = campo.habilitadoQuando ? campo.habilitadoQuando(formulario) : true;
            return (
            <label key={campo.nome} className={!habilitado ? 'campoDesabilitado' : undefined}>
              {campo.rotulo}
              {campo.dica && <small className="dicaCampo">{campo.dica}</small>}
              {campo.tipo === 'checkbox' ? (
                <input
                  type="checkbox"
                  checked={Boolean(formulario[campo.nome])}
                  disabled={!habilitado}
                  onChange={(evento) => setFormulario({ ...formulario, [campo.nome]: evento.target.checked })}
                />
              ) : campo.tipo === 'select' ? (
                <select value={String(formulario[campo.nome] ?? '')} onChange={(evento) => setFormulario({ ...formulario, [campo.nome]: evento.target.value===''?null:Number(evento.target.value) })}>
                  <option value="">Selecione</option>
                  {(campo.opcoes ?? []).map((opcao) => (
                    <option key={String(opcao[campo.valorOpcao ?? 'id'])} value={String(opcao[campo.valorOpcao ?? 'id'])}>
                      {String(opcao[campo.textoOpcao ?? 'nome'])}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type={campo.tipo ?? 'text'}
                  step={campo.passo}
                  disabled={!habilitado}
                  value={String(formulario[campo.nome] ?? '')}
                  onChange={(evento) => setFormulario({ ...formulario, [campo.nome]: campo.tipo === 'number' ? (evento.target.value===''?null:Number(evento.target.value)) : evento.target.value })}
                />
              )}
            </label>
            );
          })}
          <button className="primary">Salvar</button>
          {registroEditando && (
            <button className="ghost" type="button" onClick={() => { setRegistroEditando(null); setFormulario({}); setFormularioAberto(false); }}>
              Cancelar
            </button>
          )}
        </form></FormularioOperacional>
      )}
      <div className="tabelaWrap">
        <table>
          <thead>
            <tr>
              {colunasVisiveis.map((coluna) => <th className={colunasConfiguraveis ? 'colunaConfiguravel' : undefined} style={colunasConfiguraveis ? { minWidth: preferenciasColunas[coluna]?.largura ?? 150, width: preferenciasColunas[coluna]?.largura ?? 150 } : undefined} key={coluna}><span>{filtrosUsuarios&&coluna==='perfil_nome'?'Grupo / perfil':filtrosUsuarios&&coluna==='codigo_usuario_decis'?'Usuário Decis':rotuloCampo(coluna)}</span>{colunasConfiguraveis && <><button type="button" className="ocultarColunaTabela" title="Ocultar coluna" onClick={(evento) => { evento.stopPropagation(); atualizarPreferenciaColuna(coluna, { visivel: false }); }}>×</button><span className="redimensionarColunaTabela" title="Arraste para ajustar a largura" onMouseDown={(evento) => iniciarRedimensionamentoColuna(evento, coluna)} /></>}</th>)}
              {(salvar || excluir || acoesLinha) && <th>Ações</th>}
            </tr>
          </thead>
          <tbody>
            {linhasVisiveis.map((linha, indice) => (
              <tr key={String(linha.id ?? indice)} onClick={() => aoSelecionar?.(linha)}>
                {colunasVisiveis.map((coluna) => (
                  <td style={colunasConfiguraveis ? { minWidth: preferenciasColunas[coluna]?.largura ?? 150, width: preferenciasColunas[coluna]?.largura ?? 150 } : undefined} key={coluna} data-label={coluna==='perfil_nome'?'Grupo / perfil':rotuloCampo(coluna)}>{filtrosUsuarios&&coluna==='ativo'?<span className={`usuarioSituacao ${linha.ativo?'ativo':'inativo'}`}>{linha.ativo?'Ativo':'Inativo'}</span>:filtrosUsuarios&&coluna==='codigo_usuario_decis'?(Number(linha[coluna])>0?String(linha[coluna]):<span className="usuarioSemDecis">Não vinculado</span>):renderizarValorCampo(coluna, linha[coluna], { semMoeda: true })}</td>
                ))}
                {(salvar || excluir || acoesLinha) && (
                  <td className="acoesTabela" data-label="Ações">
                    {salvar && <button className="ghost" onClick={(evento) => { evento.stopPropagation(); editarRegistro(linha); }}>Alterar</button>}
                    {acoesLinha?.(linha, recarregar)}
                    {locaisBalanco&&<button className="ghost" onClick={evento=>{evento.stopPropagation();setUsuarioLocaisBalanco(linha);}}>Filiais e barracões</button>}
                    {excluir && <button className="ghost danger" onClick={(evento) => { evento.stopPropagation(); excluirRegistro(linha); }}>Excluir</button>}
                  </td>
                )}
              </tr>
            ))}
            {linhasVisiveis.length === 0 && !erro && (
              <tr>
                <td colSpan={colunasVisiveis.length + (salvar || excluir || acoesLinha ? 1 : 0)}>Nenhum registro encontrado.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {filtrosUsuarios&&<footer className="usuariosPaginacao"><span>Página {paginaUsuario+1} de {Math.max(1,Math.ceil(filtradasUsuario.length/25))} · {filtradasUsuario.length} usuários</span><button className="ghost" disabled={!paginaUsuario} onClick={()=>setPaginaUsuario(p=>p-1)}>Anterior</button><button className="ghost" disabled={(paginaUsuario+1)*25>=filtradasUsuario.length} onClick={()=>setPaginaUsuario(p=>p+1)}>Próxima</button></footer>}
      {usuarioLocaisBalanco&&<LocaisUsuarioBalanco usuarioId={Number(usuarioLocaisBalanco.id)} nome={String(usuarioLocaisBalanco.nome)} fechar={()=>setUsuarioLocaisBalanco(null)}/>}
    </section>
  );
}

const colunasCotacoesFrete = [
  'tipo_documento',
  'numero_documento',
  'codigo_chave',
  'emitente',
  'cnpj_emitente',
  'endereco_coleta',
  'cep_coleta',
  'cidade_coleta',
  'uf_coleta',
  'nome_destinatario',
  'documento_destinatario',
  'endereco_destinatario',
  'cep_destino',
  'cidade_destino',
  'uf_destino',
  'destinatario_pessoa_fisica',
  'valor_mercadoria',
  'peso_real',
  'volumes_total',
  'cubagem_total',
  'lote_fluxo_logistico',
  'data_documento',
  'origem_comercial',
  'situacao_pedido',
  'status',
  'etapa_nome',
  'prazo_informado_venda_dias',
  'prazo_final_dias',
  'valor_frete_venda',
  'valor_frete_final',
  'vendedor_nome',
  'transportadora_pedido_nome',
  'transportadora_escolhida',
  'numeros_nfe',
  'numero_cte',
  'bloqueado_para_alteracao'
];

function CotacoesOperacional({
  cotacaoInicialId,
  aoCotacaoInicialAberta,
  usuario
}: {
  cotacaoInicialId?: string | number | null;
  aoCotacaoInicialAberta?: () => void;
  usuario: UsuarioLogado;
}) {
  const [cotacoes, setCotacoes] = useState<RegistroGenerico[]>([]);
  const [carregando, setCarregando] = useState(false);
  const [detalhe, setDetalhe] = useState<DetalheCotacaoNormalizado | null>(null);
  const [mensagem, setMensagem] = useState('');
  const [erro, setErro] = useState('');
  const [busca, setBusca] = useState('');
  const [vendedorFiltro, setVendedorFiltro] = useState('');
  const [transportadoraFiltro, setTransportadoraFiltro] = useState('');
  const [bloqueadoFiltro, setBloqueadoFiltro] = useState('');
  const [faturadoFiltro, setFaturadoFiltro] = useState('');
  const [multiplasCotacoesFiltro, setMultiplasCotacoesFiltro] = useState(false);
  const [fluxoLogisticoFiltro, setFluxoLogisticoFiltro] = useState('SOMENTE');
  const [freteGratisFiltro, setFreteGratisFiltro] = useState('');
  const [filtrosAbertos, setFiltrosAbertos] = useState(false);
  const [dataInicial, setDataInicial] = useState(() => obterDataDiasAtras(30));
  const [dataFinal, setDataFinal] = useState(() => obterDataIso(new Date()));
  const [etapaFiltro, setEtapaFiltro] = useState('');
  const [etapasCadastro, setEtapasCadastro] = useState<RegistroGenerico[]>([]);
  const [abaCotacao, setAbaCotacao] = useState('VENDAS');
  const [timelineTexto, setTimelineTexto] = useState('');
  const [timelineImagem, setTimelineImagem] = useState('');
  const [timelineTranscricao, setTimelineTranscricao] = useState('');
  const [transportadorasCadastro, setTransportadorasCadastro] = useState<RegistroGenerico[]>([]);
  const [parametrosEscolha, setParametrosEscolha] = useState<Record<string, string>>({});
  const [motivosEscolha, setMotivosEscolha] = useState<RegistroGenerico[]>([]);
  const [transportadoraConfirmacao, setTransportadoraConfirmacao] = useState<RegistroGenerico | null>(null);
  const [transportadoraMotivo, setTransportadoraMotivo] = useState<RegistroGenerico | null>(null);
  const [motivoEscolhaManual, setMotivoEscolhaManual] = useState<RegistroGenerico | null>(null);
  const [erroEscolhaModal, setErroEscolhaModal] = useState('');
  const [historicoAberto, setHistoricoAberto] = useState(false);
  const [ultimoLinkGerado, setUltimoLinkGerado] = useState('');
  const [paginaCotacao, setPaginaCotacao] = useState(1);
  const [limiteCotacao, setLimiteCotacao] = useState(15);
  const [totalCotacoes, setTotalCotacoes] = useState(0);
  const [numeroDocumentoFiltro, setNumeroDocumentoFiltro] = useState('');
  const [numeroNfeFiltro, setNumeroNfeFiltro] = useState('');
  const [clienteFiltro, setClienteFiltro] = useState('');
  const [cidadeFiltro, setCidadeFiltro] = useState('');
  const [codigoChaveFiltro, setCodigoChaveFiltro] = useState('');
  const [versaoTabelaCotacao, setVersaoTabelaCotacao] = useState(0);
  const pode = (codigo: string) => Boolean(usuario.superadmin || usuario.administrador || usuario.permissoes?.includes(codigo));

  function montarFiltrosCotacoes(pagina = paginaCotacao, limite = limiteCotacao) {
    return {
      data_inicial: dataInicial,
      data_final: dataFinal,
      etapa_codigo: etapaFiltro,
      busca: busca || undefined,
      numero_documento: numeroDocumentoFiltro || undefined,
      numero_nfe: numeroNfeFiltro || undefined,
      cliente: clienteFiltro || undefined,
      cidade: cidadeFiltro || undefined,
      codigo_chave: codigoChaveFiltro || undefined,
      vendedor: vendedorFiltro || undefined,
      transportadora: transportadoraFiltro || undefined,
      bloqueado: bloqueadoFiltro || undefined,
      faturado: faturadoFiltro || undefined,
      multiplas_cotacoes: multiplasCotacoesFiltro ? 'true' : undefined,
      fluxo_logistico: fluxoLogisticoFiltro || undefined,
      frete_gratis: freteGratisFiltro || undefined,
      pagina: String(pagina),
      limite: String(limite)
    };
  }

  async function carregar() {
    setCarregando(true);
    try {
      const retorno = await listarCotacoes(montarFiltrosCotacoes());
      const dados = Array.isArray(retorno) ? retorno : ((retorno as any).itens ?? []);
      setTotalCotacoes(Array.isArray(retorno) ? dados.length : Number((retorno as any).total ?? dados.length));
      setCotacoes(dados);
      return dados.filter((item: any) => {
        const texto = `${item.numero_documento ?? ''} ${item.numero_pedido ?? ''} ${item.codigo_chave ?? ''} ${item.nome_destinatario ?? ''} ${item.cidade_destino ?? ''} ${item.numeros_nfe ?? ''} ${item.numeros_cte ?? ''}`.toLowerCase();
        const bateBusca = !busca || texto.includes(busca.toLowerCase());
        return bateBusca;
      });
    } finally {
      setCarregando(false);
    }
  }

  async function carregarTodasCotacoesExportacao() {
    const todas: RegistroGenerico[] = [];
    let pagina = 1;
    let total = Number.MAX_SAFE_INTEGER;
    while (todas.length < total) {
      const retorno = await listarCotacoes(montarFiltrosCotacoes(pagina, 200));
      const itens = Array.isArray(retorno) ? retorno : ((retorno as any).itens ?? []);
      total = Array.isArray(retorno) ? itens.length : Number((retorno as any).total ?? itens.length);
      todas.push(...itens);
      if (!itens.length || itens.length < 200 || pagina >= 500) break;
      pagina += 1;
    }
    return todas;
  }

  async function abrir(linha: RegistroGenerico) {
    setErro('');
    setMensagem('');
    setHistoricoAberto(false);
    setUltimoLinkGerado('');
    setDetalhe(normalizarDetalheCotacao(await obterCotacao(String(linha.id))));
  }

  useEffect(() => {
    listarTransportadoras().then(setTransportadorasCadastro).catch(() => setTransportadorasCadastro([]));
    listarParametrosSistema().then((dados: any) => {
      const mapa: Record<string, string> = {};
      dados.forEach((item: any) => {
        mapa[String(item.chave)] = String(item.valor ?? '');
      });
      setParametrosEscolha(mapa);
    }).catch(() => setParametrosEscolha({}));
    listarMotivosEscolhaTransportadora().then(setMotivosEscolha).catch(() => setMotivosEscolha([]));
    listarEtapas()
      .then((dados) => setEtapasCadastro(dados.filter((item: any) => Boolean(item.ativa) && etapasFluxoAtivas.has(String(item.codigo ?? '')))))
      .catch(() => setEtapasCadastro([]));
  }, []);

  function obterBloqueioEscolha(transportadora: RegistroGenerico) {
    if (!detalhe?.cotacao || !cotacaoObrigaTransportadoraPedido(detalhe.cotacao, parametrosEscolha)) {
      return null;
    }

    if (!mesmaTransportadoraDoPedido(detalhe.cotacao, transportadora)) {
      return 'Origem obriga a transportadora do pedido.';
    }

    return null;
  }

  function montarMotivoEscolha(transportadora: RegistroGenerico, motivoSelecionado?: RegistroGenerico | null): { motivo_id?: number | null; motivo_descricao?: string | null } {
    if (!detalhe?.cotacao) {
      return {};
    }

    if (cotacaoObrigaTransportadoraPedido(detalhe.cotacao, parametrosEscolha)) {
      return {
        motivo_id: obterMotivoPadraoTransportadoraPedido(parametrosEscolha),
        motivo_descricao: 'Transportadora definida no pedido/origem comercial.'
      };
    }

    if (motivoEscolhaTransportadoraNaoVencedora(transportadora, detalhe.transportadoras)) {
      if (motivoSelecionado?.id || motivoSelecionado?.descricao) {
        return {
          motivo_id: motivoSelecionado.id ? Number(motivoSelecionado.id) : null,
          motivo_descricao: String(motivoSelecionado.descricao ?? '').trim()
        };
      }
      throw new Error('Selecione o motivo para escolher uma transportadora que não venceu a cotação.');
    }

    return {};
  }

  async function executarEscolhaTransportadora(transportadora: RegistroGenerico) {
    if (!detalhe?.cotacao.id) {
      return;
    }

    let dadosMotivo: { motivo_id?: number | null; motivo_descricao?: string | null } = montarMotivoEscolha(transportadora, motivoEscolhaManual);

    if (detalhe.cotacao.transportadora_escolhida_id || detalhe.cotacao.transportadora_escolhida) {
      await registrarTimelineCotacao(String(detalhe.cotacao.id), {
        transportadora_id: transportadora.transportadora_id ?? null,
        tipo_evento: 'ALTERACAO_TRANSPORTADORA_ESCOLHIDA',
        titulo: 'Alteração da transportadora escolhida',
        descricao: dadosMotivo.motivo_descricao ?? 'Transportadora escolhida alterada pelo usuário.'
      });
    }

    await escolherTransportadora(String(detalhe.cotacao.id), String(transportadora.id), dadosMotivo);
    setMensagem('Transportadora escolhida com sucesso.');
    setTransportadoraConfirmacao(null);
    setMotivoEscolhaManual(null);
    setErroEscolhaModal('');
    setDetalhe(normalizarDetalheCotacao(await obterCotacao(String(detalhe.cotacao.id))));
  }

  useEffect(() => {
    if (cotacaoInicialId) {
      abrir({ id: String(cotacaoInicialId) });
      aoCotacaoInicialAberta?.();
    }
  }, [cotacaoInicialId]);

  async function acao(tipo: 'escolher' | 'link', transportadora?: RegistroGenerico) {
    if (!detalhe?.cotacao.id) {
      return;
    }

    try {
      let linkGerado = '';
      let transportadoraLinkGerado = '';
      if (tipo === 'escolher' && transportadora?.id) {
        if (String(detalhe.cotacao.status ?? '').toUpperCase() === 'CTE_EMITIDO' || String(detalhe.cotacao.etapa_codigo ?? '').toUpperCase() === 'CTE_EMITIDO') {
          setErro('Cotação com CT-e emitido não permite alteração da transportadora escolhida.');
          return;
        }

        const origemAutomatica = ehCotacaoAutomatica(transportadora);
        const existeCotacaoTransportadora = detalhe.transportadoras.some((item: any) => ehCotacaoTransportadora(item) && Number(item.valor_frete ?? 0) > 0);

        if (origemAutomatica && existeCotacaoTransportadora) {
          const seguir = window.confirm('Esta cotação já possui cotação transportadora respondida. Deseja escolher a cotação automática mesmo assim?');
          if (!seguir) {
            return;
          }
        } else if (origemAutomatica && detalhe.cotacao.sugestao_cotacao) {
          const seguir = window.confirm('Esta cotação possui sugestão de cotação adicional. Deseja escolher a transportadora mesmo assim?');
          if (!seguir) {
            return;
          }
        }

        const bloqueioEscolha = obterBloqueioEscolha(transportadora);
        if (bloqueioEscolha) {
          setErroEscolhaModal(bloqueioEscolha);
          setTransportadoraConfirmacao(transportadora);
          return;
        }

        if (!cotacaoObrigaTransportadoraPedido(detalhe.cotacao, parametrosEscolha) && motivoEscolhaTransportadoraNaoVencedora(transportadora, detalhe.transportadoras)) {
          setTransportadoraMotivo(transportadora);
          return;
        }

        setTransportadoraConfirmacao(transportadora);
        return;
      }
      if (tipo === 'link') {
        const transportadoraId = Number(transportadora?.transportadora_id ?? String(transportadora?.id ?? '').split('|')[4] ?? 0);
        if (!transportadoraId) {
          setErro('Transportadora não identificada para gerar o link.');
          return;
        }
        const retorno = await gerarNovoLinkCotacao(String(detalhe.cotacao.id), transportadoraId);
        const urlGerada = String(retorno.url_publica ?? '');
        linkGerado = urlGerada;
        transportadoraLinkGerado = String(transportadoraId);
        setUltimoLinkGerado(urlGerada);
        setMensagem(`Novo link gerado: ${urlGerada}`);
        setDetalhe((atual) => atual ? {
          ...atual,
          transportadoras: atual.transportadoras.map((item) => (
            String(item.transportadora_id) === String(transportadoraId)
              ? { ...item, url_publica: urlGerada, token_status: 'ATIVO', status_envio: item.status_envio ?? 'ENVIADO' }
              : item
          ))
        } : atual);
      }
      const detalheAtualizado = normalizarDetalheCotacao(await obterCotacao(String(detalhe.cotacao.id)));
      if (!detalheAtualizado) {
        setDetalhe(null);
        return;
      }
      setDetalhe(linkGerado ? {
        ...detalheAtualizado,
        transportadoras: detalheAtualizado.transportadoras.map((item) => (
          String(item.transportadora_id) === transportadoraLinkGerado
            ? { ...item, url_publica: String(item.url_publica ?? linkGerado), token_status: item.token_status ?? 'ATIVO', status_envio: item.status_envio ?? 'ENVIADO' }
            : item
        ))
      } : detalheAtualizado);
    } catch (error) {
      setErro(error instanceof Error ? error.message : 'Falha na operação.');
    }
  }

  async function editarValorManual(transportadora: RegistroGenerico) {
    if (!detalhe?.cotacao.id) {
      return;
    }

    const valor = window.prompt('Informe o novo valor do frete:', String(transportadora.valor_frete ?? ''));
    if (!valor) {
      return;
    }
    const prazo = window.prompt('Informe o prazo em dias, se houver:', String(transportadora.prazo_dias ?? '')) ?? '';
    const prazoNumero = normalizarPrazoDiasTela(prazo);
    if (Number.isNaN(prazoNumero)) {
      setErro('Informe um prazo em dias entre 0 e 999.');
      return;
    }
    const observacao = window.prompt('Observacao da alteracao manual:', 'Ajuste manual pelo usuario') ?? '';

    try {
      await alterarValorFreteManual(String(transportadora.id), Number(valor.replace(',', '.')), observacao, prazoNumero);
      setMensagem('Valor alterado manualmente com rastreabilidade.');
      setDetalhe(normalizarDetalheCotacao(await obterCotacao(String(detalhe.cotacao.id))));
    } catch (error) {
      setErro(error instanceof Error ? error.message : 'Falha ao alterar valor.');
    }
  }

  async function copiarLink(link?: unknown) {
    if (!link) {
      return;
    }
    await copiarTexto(link);
    setMensagem('Link copiado para a área de transferência.');
  }

  async function adicionarTransportadora() {
    if (!detalhe?.cotacao.id) {
      return;
    }

    const opcoes = transportadorasCadastro
      .map((item: RegistroGenerico) => `${String(item.id)} - ${String(item.nome_fantasia ?? item.razao_social)}`)
      .join('\n');
    const resposta = window.prompt(`Informe o ID da transportadora para adicionar:\n${opcoes}`);
    const transportadoraId = Number(resposta);

    if (!transportadoraId) {
      return;
    }

    const observacao = window.prompt('Observação para inclusão da transportadora:', 'Transportadora adicionada para ampliar a concorrência.') ?? '';
    await adicionarTransportadoraCotacao(String(detalhe.cotacao.id), transportadoraId, observacao);
    setMensagem('Transportadora adicionada na cotação.');
    setDetalhe(normalizarDetalheCotacao(await obterCotacao(String(detalhe.cotacao.id))));
  }

  async function registrarObservacaoTimeline(transportadoraId?: number) {
    if (!detalhe?.cotacao.id) {
      return;
    }

    const descricao = window.prompt('Observação operacional da cotação:') ?? '';
    if (!descricao.trim()) {
      return;
    }

    await registrarTimelineCotacao(String(detalhe.cotacao.id), {
      transportadora_id: transportadoraId ?? null,
      tipo_evento: 'OBSERVACAO_OPERACIONAL',
      titulo: 'Observação operacional',
      descricao
    });
    setDetalhe(normalizarDetalheCotacao(await obterCotacao(String(detalhe.cotacao.id))));
    setMensagem('Observação registrada na timeline.');
  }

  function carregarImagemTimeline(arquivo?: File) {
    if (!arquivo) {
      return;
    }
    const leitor = new FileReader();
    leitor.onload = () => setTimelineImagem(String(leitor.result ?? ''));
    leitor.readAsDataURL(arquivo);
  }

  function iniciarDitadoTimeline() {
    const Reconhecimento = (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition;
    if (!Reconhecimento) {
      setErro('Este navegador não suporta transcrição de áudio.');
      return;
    }
    const reconhecimento = new Reconhecimento();
    reconhecimento.lang = 'pt-BR';
    reconhecimento.interimResults = false;
    reconhecimento.onresult = (evento: any) => {
      const texto = String(evento.results?.[0]?.[0]?.transcript ?? '');
      setTimelineTranscricao(texto);
      setTimelineTexto((atual) => `${atual}${atual ? '\n' : ''}${texto}`);
    };
    reconhecimento.start();
  }

  async function enviarTimelineRica() {
    if (!detalhe?.cotacao.id || (!timelineTexto.trim() && !timelineImagem && !timelineTranscricao)) {
      return;
    }
    await registrarTimelineCotacao(String(detalhe.cotacao.id), {
      tipo_evento: 'OBSERVACAO_OPERACIONAL',
      titulo: 'Observação operacional',
      descricao: timelineTexto,
      tipo_midia: timelineImagem ? 'IMAGEM' : timelineTranscricao ? 'AUDIO_TRANSCRITO' : 'TEXTO',
      midia_base64: timelineImagem || null,
      transcricao_audio: timelineTranscricao || null
    });
    setTimelineTexto('');
    setTimelineImagem('');
    setTimelineTranscricao('');
    setDetalhe(normalizarDetalheCotacao(await obterCotacao(String(detalhe.cotacao.id))));
    setMensagem('Timeline atualizada.');
  }

  return (
    <>
      <ModalCarregamento aberto={carregando} mensagem="Carregando cotacoes..." />
      <div className="barraAcoesTela">
        <div>
          <span>Cotação de Frete</span>
          <h2>Consulta operacional</h2>
        </div>
        <div className="acoesDashboard">
          <button className="ghost" onClick={() => setFiltrosAbertos(!filtrosAbertos)}>{filtrosAbertos ? 'Recolher filtros' : 'Filtros'}</button>
          <BotaoAtualizar carregando={carregando} aoAtualizar={() => setVersaoTabelaCotacao((atual) => atual + 1)} />
        </div>
      </div>
      <div className="filtrosLinha">
        <input placeholder="Busca geral" value={busca} onChange={(evento) => { setBusca(evento.target.value); setPaginaCotacao(1); }} />
        <input type="date" value={dataInicial} onChange={(evento) => setDataInicial(evento.target.value)} />
        <input type="date" value={dataFinal} onChange={(evento) => setDataFinal(evento.target.value)} />
        <select value={etapaFiltro} onChange={(evento) => setEtapaFiltro(evento.target.value)}>
          <option value="">Todas as etapas</option>
          {etapasCadastro.map((item: RegistroGenerico) => <option key={String(item.codigo)} value={String(item.codigo)}>{String(item.nome)}</option>)}
        </select>
        <select value={bloqueadoFiltro} onChange={(evento) => setBloqueadoFiltro(evento.target.value)}>
          <option value="">Bloqueado: todos</option>
          <option value="NAO">Bloqueado: não</option>
          <option value="SIM">Bloqueado: sim</option>
        </select>
        <select value={faturadoFiltro} onChange={(evento) => { setFaturadoFiltro(evento.target.value); setPaginaCotacao(1); }}>
          <option value="">Faturamento: todos</option>
          <option value="SOMENTE">Somente faturados</option>
          <option value="EXCETO">Exceto faturados</option>
        </select>
        <label className="toggleLinha compacto" title="Mostra pedidos que possuem mais de uma chave de cotação.">
          <input type="checkbox" checked={multiplasCotacoesFiltro} onChange={(evento) => { setMultiplasCotacoesFiltro(evento.target.checked); setPaginaCotacao(1); }} />
          Mais de uma cotação
        </label>
        <select value={fluxoLogisticoFiltro} onChange={(evento) => { setFluxoLogisticoFiltro(evento.target.value); setPaginaCotacao(1); }} title="Filtra cotações conforme o lote de fluxo logístico do pedido.">
          <option value="">Fluxo: todos</option>
          <option value="SOMENTE">Somente com fluxo</option>
          <option value="SEM_PEDIDO">Pedidos sem fluxo</option>
        </select>
        <select value={freteGratisFiltro} onChange={(evento) => { setFreteGratisFiltro(evento.target.value); setPaginaCotacao(1); }} title="Filtra pedidos conforme o frete cobrado no pedido.">
          <option value="">Frete: todos</option>
          <option value="SIM">Frete grátis</option>
          <option value="NAO">Com frete</option>
        </select>
      </div>
      {filtrosAbertos && (
        <div className="filtrosLinha">
          <input placeholder="Pedido/documento" value={numeroDocumentoFiltro} onChange={(evento) => { setNumeroDocumentoFiltro(evento.target.value); setPaginaCotacao(1); }} />
          <input placeholder="Número NF-e" value={numeroNfeFiltro} onChange={(evento) => { setNumeroNfeFiltro(evento.target.value); setPaginaCotacao(1); }} />
          <input placeholder="Cliente" value={clienteFiltro} onChange={(evento) => { setClienteFiltro(evento.target.value); setPaginaCotacao(1); }} />
          <input placeholder="Cidade" value={cidadeFiltro} onChange={(evento) => { setCidadeFiltro(evento.target.value); setPaginaCotacao(1); }} />
          <input placeholder="Chave" value={codigoChaveFiltro} onChange={(evento) => { setCodigoChaveFiltro(evento.target.value); setPaginaCotacao(1); }} />
          <input placeholder="Vendedor" value={vendedorFiltro} onChange={(evento) => setVendedorFiltro(evento.target.value)} />
          <input placeholder="Transportadora" value={transportadoraFiltro} onChange={(evento) => setTransportadoraFiltro(evento.target.value)} />
        </div>
      )}
      <TabelaOperacional
        key={`${busca}-${numeroDocumentoFiltro}-${numeroNfeFiltro}-${clienteFiltro}-${cidadeFiltro}-${codigoChaveFiltro}-${bloqueadoFiltro}-${faturadoFiltro}-${multiplasCotacoesFiltro}-${fluxoLogisticoFiltro}-${freteGratisFiltro}-${vendedorFiltro}-${transportadoraFiltro}-${dataInicial}-${dataFinal}-${etapaFiltro}-${paginaCotacao}-${limiteCotacao}-${versaoTabelaCotacao}`}
        titulo="Cotações de Frete"
        subtitulo="Clique em uma cotação para abrir o detalhe operacional, comparar transportadoras e acompanhar o fluxo completo."
        carregar={carregar}
        colunas={colunasCotacoesFrete}
        colunasConfiguraveis
        chavePreferenciaColunas="cotacoes-frete"
        colunasExportacao={colunasCotacoesFrete}
        carregarExportacao={carregarTodasCotacoesExportacao}
        aoSelecionar={abrir}
      />
      <div className="paginacaoLinha">
        <span>{totalCotacoes} registro(s) · página {paginaCotacao}/{Math.max(1, Math.ceil(totalCotacoes / limiteCotacao))}</span>
        <select value={limiteCotacao} onChange={(evento) => { setLimiteCotacao(Number(evento.target.value)); setPaginaCotacao(1); }}>
          <option value={15}>15 por página</option>
          <option value={25}>25 por página</option>
          <option value={50}>50 por página</option>
          <option value={100}>100 por página</option>
          <option value={200}>200 por página</option>
        </select>
        <button className="ghost" disabled={paginaCotacao <= 1} onClick={() => setPaginaCotacao((atual) => Math.max(1, atual - 1))}>Anterior</button>
        <button className="ghost" disabled={paginaCotacao >= Math.max(1, Math.ceil(totalCotacoes / limiteCotacao))} onClick={() => setPaginaCotacao((atual) => Math.min(Math.max(1, Math.ceil(totalCotacoes / limiteCotacao)), atual + 1))}>Próxima</button>
      </div>
      {erro && <div className="alerta">{erro}</div>}
      {mensagem && <div className="sucesso">{mensagem}</div>}
      {ultimoLinkGerado && (
        <div className="sucesso linkValidacao">
          <span>Link interno de validação disponível.</span>
          <button className="ghost" onClick={() => copiarLink(ultimoLinkGerado)}>Copiar link</button>
          <button className="ghost" onClick={() => window.open(ultimoLinkGerado, '_blank')}>Visualizar link enviado</button>
        </div>
      )}
      <PainelContextual
        aberto={Boolean(detalhe)}
        largura="amplo"
        titulo={detalhe ? `${String(detalhe.cotacao.tipo_documento)} ${String(detalhe.cotacao.numero_documento)}` : 'Detalhe da cotação'}
        subtitulo={detalhe ? `Chave ${String(detalhe.cotacao.codigo_chave ?? '-')} · ${String(detalhe.cotacao.nome_destinatario ?? '-')}` : undefined}
        aoFechar={() => {
          setDetalhe(null);
          setVersaoTabelaCotacao((atual) => atual + 1);
        }}
      >
        {detalhe && <DetalheCotacaoConteudo detalhe={detalhe} usuario={usuario} aoAtualizar={async () => {
          setDetalhe(normalizarDetalheCotacao(await obterCotacao(String(detalhe.cotacao.id))));
          setVersaoTabelaCotacao((atual) => atual + 1);
        }} />}
        {false && null}
      </PainelContextual>
      <ModalConfirmacaoEscolha
        aberto={Boolean(transportadoraConfirmacao)}
        transportadora={transportadoraConfirmacao}
        erro={erroEscolhaModal}
        aoCancelar={() => {
          setTransportadoraConfirmacao(null);
          setErroEscolhaModal('');
        }}
        aoConfirmar={() => transportadoraConfirmacao ? executarEscolhaTransportadora(transportadoraConfirmacao).catch((error) => setErroEscolhaModal(error instanceof Error ? error.message : 'Falha ao escolher transportadora.')) : undefined}
      />
      <ModalSelecaoMotivoEscolha
        aberto={Boolean(transportadoraMotivo)}
        transportadora={transportadoraMotivo}
        motivos={motivosEscolha}
        aoCancelar={() => setTransportadoraMotivo(null)}
        aoSelecionar={(motivo) => {
          const transportadora = transportadoraMotivo;
          setMotivoEscolhaManual(motivo);
          setErroEscolhaModal('');
          setTransportadoraMotivo(null);
          setTransportadoraConfirmacao(transportadora);
        }}
      />
    </>
  );
}

function formatarMoeda(valor: unknown) {
  const numero = Number(valor ?? 0);
  return numero.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function interpretarMoedaBrasileira(valor: unknown) {
  const texto = String(valor ?? '').trim();
  if (!texto) {
    return 0;
  }
  const normalizado = texto
    .replace(/[^\d,.-]/g, '')
    .replace(/\.(?=\d{3}(\D|$))/g, '')
    .replace(',', '.');
  const numero = Number(normalizado);
  return Number.isFinite(numero) ? numero : NaN;
}

function normalizarPrazoDiasTela(valor: unknown) {
  const texto = String(valor ?? '').trim();
  if (!texto) {
    return null;
  }

  const numero = Number(texto.replace(',', '.'));
  if (!Number.isFinite(numero) || numero < 0 || numero > 999) {
    return NaN;
  }

  return Math.trunc(numero);
}

function compararValorFreteRanking(a: RegistroGenerico, b: RegistroGenerico) {
  const valorA = Number(a.valor_frete ?? 0);
  const valorB = Number(b.valor_frete ?? 0);
  const validoA = valorA > 0;
  const validoB = valorB > 0;
  if (validoA !== validoB) {
    return validoA ? -1 : 1;
  }
  return valorA - valorB;
}

function formatarNumero(valor: unknown, casas = 0) {
  return Number(valor ?? 0).toLocaleString('pt-BR', {
    minimumFractionDigits: casas,
    maximumFractionDigits: casas
  });
}

function lerNumeroOperacional(valor: unknown) {
  if (valor === null || valor === undefined || valor === '') {
    return 0;
  }
  if (typeof valor === 'number') {
    return Number.isFinite(valor) ? valor : 0;
  }
  const texto = String(valor).trim();
  if (!texto) {
    return 0;
  }
  const normalizado = texto.includes(',')
    ? texto.replace(/\./g, '').replace(',', '.')
    : texto;
  const numero = Number(normalizado);
  return Number.isFinite(numero) ? numero : 0;
}

function calcularCubagemTotal(cotacao: RegistroGenerico, itens: RegistroGenerico[] = []) {
  const cubagemCabecalho = lerNumeroOperacional(cotacao.cubagem_total);
  if (cubagemCabecalho > 0) {
    return cubagemCabecalho;
  }

  return itens.reduce((total, item) => {
    const cubagemItem = lerNumeroOperacional(item.cubagem_item ?? item.cubagem_por_item ?? item.cubagem);
    const quantidade = Math.max(lerNumeroOperacional(item.quantidade), 1);
    return total + (cubagemItem * quantidade);
  }, 0);
}

function formatarPercentual(valor: unknown) {
  const numero = Number(valor ?? 0);
  return `${numero.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
}

function formatarDataBrasileira(valor: unknown) {
  if (!valor) {
    return '0';
  }
  const partes = obterPartesDataOperacional(valor);
  if (partes) {
    return `${partes.dia}/${partes.mes}/${partes.ano}`;
  }
  const data = new Date(String(valor));
  if (Number.isNaN(data.getTime())) {
    return String(valor);
  }
  return data.toLocaleDateString('pt-BR');
}

function formatarDataHoraBrasileira(valor: unknown) {
  if (!valor) {
    return '0';
  }
  const textoValor = String(valor);
  const possuiFusoExplicito = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(textoValor.trim());
  if (valor instanceof Date || possuiFusoExplicito) {
    const dataComFuso = valor instanceof Date ? valor : new Date(textoValor);
    if (!Number.isNaN(dataComFuso.getTime())) {
      return dataComFuso.toLocaleString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
        timeZone: 'America/Sao_Paulo'
      });
    }
  }
  const partes = obterPartesDataOperacional(valor);
  if (partes) {
    return `${partes.dia}/${partes.mes}/${partes.ano}, ${partes.hora}:${partes.minuto}:${partes.segundo}`;
  }
  const data = new Date(String(valor));
  if (Number.isNaN(data.getTime())) {
    return String(valor);
  }
  return data.toLocaleString('pt-BR');
}

function formatarDataHoraComFusoBrasileiro(valor: unknown) {
  if (!valor) {
    return '0';
  }
  const data = new Date(String(valor));
  if (Number.isNaN(data.getTime())) {
    return String(valor);
  }
  return data.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
    timeZone: 'America/Sao_Paulo'
  });
}

function formatarDataHoraOperacionalComAjuste(valor: unknown, horas: number) {
  const data = obterDataOperacional(valor);
  if (!data || Number.isNaN(data.getTime())) {
    return valor ? String(valor) : '0';
  }
  data.setHours(data.getHours() + horas);
  return data.toLocaleString('pt-BR');
}

function obterPartesDataOperacional(valor: unknown) {
  const texto = String(valor ?? '').trim();
  const partes = texto.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T\s](\d{2}):(\d{2})(?::(\d{2}))?)?/);
  if (!partes) {
    return null;
  }
  return {
    ano: partes[1],
    mes: partes[2],
    dia: partes[3],
    hora: partes[4] ?? '00',
    minuto: partes[5] ?? '00',
    segundo: partes[6] ?? '00'
  };
}

function obterDataOperacional(valor: unknown) {
  const partes = obterPartesDataOperacional(valor);
  if (partes) {
    return new Date(
      Number(partes.ano),
      Number(partes.mes) - 1,
      Number(partes.dia),
      Number(partes.hora),
      Number(partes.minuto),
      Number(partes.segundo)
    );
  }
  const data = new Date(String(valor ?? ''));
  return Number.isNaN(data.getTime()) ? null : data;
}

function obterMinutosHorario(valor: unknown, padrao: string) {
  const texto = String(valor ?? padrao).trim() || padrao;
  const partes = texto.split(':').map((parte) => Number(parte));
  const horas = Number.isFinite(partes[0]) ? partes[0] : Number(padrao.split(':')[0]);
  const minutos = Number.isFinite(partes[1]) ? partes[1] : Number(padrao.split(':')[1] ?? 0);
  return Math.max(0, Math.min(1439, (horas * 60) + minutos));
}

function ajustarHorario(data: Date, minutos: number) {
  const nova = new Date(data);
  nova.setHours(Math.floor(minutos / 60), minutos % 60, 0, 0);
  return nova;
}

function codigoDiaExpediente(data: Date) {
  return ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SAB'][data.getDay()];
}

function proximoDiaExpediente(data: Date, diasExpediente: Set<string>) {
  const nova = new Date(data);
  do {
    nova.setDate(nova.getDate() + 1);
  } while (!diasExpediente.has(codigoDiaExpediente(nova)));
  return nova;
}

function calcularSemaforoSlaCotacao(cotacao: RegistroGenerico | null | undefined, parametros: Record<string, string>) {
  const criadoEm = cotacao?.criado_em;
  if (!criadoEm) {
    return { cor: 'cinza', titulo: 'SLA não calculado: cotação sem data de criação.', prazo: null as Date | null };
  }

  const criado = obterDataOperacional(criadoEm);
  if (!criado || Number.isNaN(criado.getTime())) {
    return { cor: 'cinza', titulo: 'SLA não calculado: data de criação inválida.', prazo: null as Date | null };
  }

  const diasTexto = String(parametros.DIAS_EXPEDIENTE_COTACAO ?? 'SEG,TER,QUA,QUI,SEX,SAB');
  const diasExpediente = new Set(diasTexto.split(',').map((dia) => dia.trim().toUpperCase()).filter(Boolean));
  const inicio = obterMinutosHorario(parametros.HORA_INICIAL_EXPEDIENTE_COTACAO, '08:00');
  const fim = obterMinutosHorario(parametros.HORA_FINAL_EXPEDIENTE_COTACAO, '17:30');
  const corte = obterMinutosHorario(parametros.HORA_CORTE_DIARIA_COTACAO, '09:00');
  const minutosCriacao = (criado.getHours() * 60) + criado.getMinutes();
  const diaCriacaoEhExpediente = diasExpediente.has(codigoDiaExpediente(criado));
  const base = diaCriacaoEhExpediente && minutosCriacao <= fim
    ? proximoDiaExpediente(criado, diasExpediente)
    : proximoDiaExpediente(proximoDiaExpediente(criado, diasExpediente), diasExpediente);
  const prazo = ajustarHorario(base, corte);
  const escolhidoEm = cotacao?.escolhido_em ? obterDataOperacional(cotacao.escolhido_em) : null;
  const referencia = escolhidoEm && !Number.isNaN(escolhidoEm.getTime()) ? escolhidoEm : new Date();
  const horasRestantes = (prazo.getTime() - referencia.getTime()) / 36e5;
  const cor = horasRestantes < 0 ? 'vermelho' : horasRestantes <= 2 ? 'amarelo' : 'verde';
  const titulo = `SLA de envio/retorno: ${cor === 'vermelho' ? 'vencido' : cor === 'amarelo' ? 'próximo do corte' : 'dentro do prazo'}. Prazo: ${formatarDataHoraBrasileira(prazo)}. ${escolhidoEm ? `Apurado até a escolha: ${formatarDataHoraBrasileira(escolhidoEm)}. ` : ''}Expediente: ${String(parametros.HORA_INICIAL_EXPEDIENTE_COTACAO ?? '08:00')} às ${String(parametros.HORA_FINAL_EXPEDIENTE_COTACAO ?? '17:30')}. Corte: ${String(parametros.HORA_CORTE_DIARIA_COTACAO ?? '09:00')}.`;
  return { cor, titulo, prazo };
}

function SemaforoSlaCotacao({ cotacao, parametros, compacto = false }: { cotacao: RegistroGenerico; parametros: Record<string, string>; compacto?: boolean }) {
  const semaforo = calcularSemaforoSlaCotacao(cotacao, parametros);
  return (
    <span className={`semaforoSla ${semaforo.cor}${compacto ? ' compacto' : ''}`} title={semaforo.titulo}>
      <i />
      {!compacto && <small>{semaforo.cor === 'vermelho' ? 'SLA vencido' : semaforo.cor === 'amarelo' ? 'SLA próximo' : semaforo.cor === 'verde' ? 'SLA ok' : 'SLA'}</small>}
    </span>
  );
}

function SemaforoN8n({ moduloAtual }: { moduloAtual: ModuloAtual }) {
  const [status, setStatus] = useState<RegistroGenerico | null>(null);
  const [erro, setErro] = useState('');

  useEffect(() => {
    let cancelado = false;
    let timeoutId: number | undefined;
    setStatus(null);
    setErro('');

    async function consultar() {
      try {
        const retorno = moduloAtual === 'frota' ? await obterStatusIntegracaoFrota() : await obterStatusN8n();
        if (cancelado) {
          return;
        }
        setStatus(retorno);
        setErro('');
        const intervalo = moduloAtual === 'frota'
          ? 3
          : Math.max(1, Number(retorno.intervalo_monitor_minutos ?? 15) || 15);
        timeoutId = window.setTimeout(consultar, intervalo * 60000);
      } catch (error) {
        if (cancelado) {
          return;
        }
        setErro(error instanceof Error ? error.message : 'Falha ao consultar o monitor n8n.');
        timeoutId = window.setTimeout(consultar, (moduloAtual === 'frota' ? 3 : 15) * 60000);
      }
    }

    consultar();
    return () => {
      cancelado = true;
      if (timeoutId) {
        window.clearTimeout(timeoutId);
      }
    };
  }, [moduloAtual]);

  const cor = erro ? 'vermelho' : String(status?.cor ?? 'CINZA').toLowerCase();
  const tituloFrota = erro
    ? `Monitor Frota: falha na consulta. ${erro}`
    : [
        `Integração Frota: ${status?.mensagem ?? 'consultando...'}`,
        `Workflow: ${status?.workflow_nome ?? 'CONTROL S - Integração DECIS x Control S Hub - Frota'}`,
        `URL n8n: ${status?.url_monitor ?? '-'}`,
        `Última consulta: ${formatarDataHoraBrasileira(status?.ultima_consulta_em)}`,
        `Última integração Frota: ${status?.ultima_integracao_em ? formatarDataHoraBrasileira(status.ultima_integracao_em) : 'sem registro'}`,
        `Despesas validadas pendentes: ${status?.despesas_validadas_pendentes ?? '-'}`,
        `Integradas hoje: ${status?.despesas_integradas_hoje ?? '-'}`,
        `Status workflow: ${status?.status_workflow ?? '-'}`,
        `Detalhe: ${status?.detalhe_tecnico ?? '-'}`
      ].join('\n');
  const titulo = erro
    ? `Monitor n8n: falha na consulta. ${erro}`
    : [
        `Monitor n8n: ${status?.mensagem ?? 'consultando...'}`,
        `URL: ${status?.url_monitor ?? '-'}`,
        `Última consulta: ${formatarDataHoraBrasileira(status?.ultima_consulta_em)}`,
        `Última integração cotação frete: ${status?.ultima_integracao_em ? formatarDataHoraBrasileira(status.ultima_integracao_em) : 'sem registro'}`,
        `Minutos sem integração: ${status?.minutos_sem_integracao ?? '-'}`,
        `Detalhe: ${status?.detalhe_tecnico ?? '-'}`
      ].join('\n');

  return (
    <span className={`semaforoN8n ${cor}`} title={moduloAtual === 'frota' ? tituloFrota : titulo} aria-label={moduloAtual === 'frota' ? 'Monitor integração Frota' : 'Monitor n8n'}>
      <i />
    </span>
  );
}

const rotulosCampos: Record<string, string> = {
  origem_comercial: 'Origem comercial',
  lote_fluxo_logistico: 'Lote Fluxo Logístico',
  total_outras_cotacoes: 'Outras cotações',
  criado_em: 'Cotação criada em',
  vendedor_nome: 'Vendedor',
  data_documento: 'Data do documento',
  valor_frete_venda: 'Frete pedido',
  valor_frete_pedido: 'Frete pedido',
  prazo_informado_venda_dias: 'Prazo pedido',
  prazo_pedido_dias: 'Prazo pedido',
  valor_mercadoria: 'Valor mercadoria',
  nome_destinatario: 'Destinatário',
  cidade_destino: 'Cidade destino',
  uf_destino: 'UF destino',
  transportadora_pedido_nome: 'Transportadora pedido',
  transportadora_escolhida: 'Transportadora escolhida',
  valor_frete_final: 'Frete escolhido',
  possui_deducao_redespacho: 'Dedução redespacho',
  valor_deducao_redespacho: 'Valor por m³',
  valor_frete_transportadora: 'Resposta transportadora',
  valor_redespacho: 'Redespacho',
  valor_redespacho_calculado: 'Redespacho',
  valor_base_transportadora: 'Base transportadora',
  valor_base_transportadora_calculado: 'Base transportadora',
  prazo_final_dias: 'Prazo escolhido',
  motivo_escolha_transportadora_descricao: 'Motivo da escolha',
  aprovado_em: 'Escolhido em',
  escolhido_em: 'Escolhido em',
  observacao_analista: 'Observação',
  transportadora_cte_nome: 'Transportadora CT-e',
  numeros_cte: 'Números CT-e',
  total_ctes: 'Total CT-e',
  valor_frete_cte_total: 'Frete CT-e',
  ultimo_cte_em: 'Último CT-e em',
  data_nfe: 'Data/Hora faturamento',
  data_cte: 'Data/Hora CT-e',
  tipo_documento: 'Tipo documento',
  numero_documento: 'Documento',
  numero_pedido: 'Número pedido',
  codigo_chave: 'Cotação',
  emitente: 'Emitente',
  cnpj_emitente: 'CNPJ emitente',
  endereco_coleta: 'Endereço coleta',
  cep_coleta: 'CEP coleta',
  cidade_coleta: 'Cidade coleta',
  uf_coleta: 'UF coleta',
  status: 'Status',
  loja_origem: 'Loja faturamento',
  loja_destino: 'Loja coleta',
  peso_real: 'Peso real',
  volumes_total: 'Volumes total',
  cubagem_total: 'Cubagem total',
  percentual_sobre_nf: 'Percentual sobre o total',
  cep_destino: 'CEP destino',
  numeros_nfe: 'Notas fiscais',
  numero_cte: 'CT-e',
  endereco_destinatario: 'Endereço destinatário',
  documento_destinatario: 'Documento destinatário',
  destino_zona_rural: 'Destino zona rural',
  destinatario_pessoa_fisica: 'Destinatário pessoa física',
  bloqueado_para_alteracao: 'Bloqueado',
  etapa_nome: 'Etapa',
  ativa: 'Ativa',
  administrador: 'Administrador',
  superadmin: 'Superadmin',
  aceita_cotacao_externa: 'Aceita cotação externa',
  apresenta_menor_cotacao: 'Mostrar menor cotação',
  apresenta_cubagem: 'Mostrar cubagem',
  apresenta_peso: 'Mostrar peso',
  apresenta_valor_tabela: 'Mostrar valor tabela',
  recebe_prazo_solicitado: 'Mostrar prazo pedido',
  exige_prazo_resposta: 'Solicitar prazo',
  prazo_resposta_obrigatorio: 'Prazo obrigatório',
  apresenta_lista_produtos: 'Mostrar produtos',
  permite_arrastar: 'Permite arrastar',
  etapa_final: 'Etapa final',
  etapa_bloqueada: 'Etapa bloqueada',
  obriga_feedback: 'Obriga feedback'
};

const camposMoeda = new Set([
  'valor_mercadoria',
  'valor_frete_venda',
  'valor_frete_pedido',
  'valor_frete_final',
  'valor_frete_cte_total',
  'valorfrete_cte',
  'valorfrete_nfe',
  'valor_solicitado',
  'valor_frete',
  'valor_tabela',
  'valor_cte',
  'valor_cotacao_automatica',
  'valor_cotacao_transportadora',
  'valor_transportadora_escolhida',
  'diferenca_automatica_cte',
  'diferenca_escolhida_cte',
  'diferenca_valor_cotacao'
]);

const camposPercentuais = new Set([
  'percentual_sobre_nf',
  'percentual_frete_pedido',
  'percentual_frete_cotacao_automatica',
  'diferenca_percentual_cotacao',
  'diferenca_automatica_cte_percentual',
  'diferenca_escolhida_cte_percentual'
]);

const camposData = new Set(['data_documento', 'data_pedido', 'data_nfe', 'data_cte']);
const camposDataHora = new Set(['criado_em', 'alterado_em', 'aprovado_em', 'escolhido_em', 'ultimo_cte_em', 'respondida_em', 'enviado_em']);
const camposDataHoraOperacional = new Set(['data_nfe', 'data_cte']);
const camposDataHoraComFuso = new Set(['aprovado_em', 'escolhido_em', 'respondida_em', 'cotada_em', 'enviado_em', 'ultimo_cte_em']);
const camposDecimais = new Set(['peso_real', 'cubagem_total', 'cubagem_item', 'largura', 'altura', 'comprimento', 'volumes_total']);
const camposDias = new Set(['prazo_informado_venda_dias', 'prazo_pedido_dias', 'prazo_final_dias', 'prazo_dias', 'prazo_cte', 'prazo_cotado', 'prazo_final']);

function rotuloCampo(campo: string) {
  return rotulosCampos[campo] ?? campo.replace(/_/g, ' ');
}

function renderizarValorCampo(campo: string, valor: unknown, opcoes?: { semMoeda?: boolean }) {
  if (typeof valor === 'boolean') {
    return <input type="checkbox" checked={valor} readOnly disabled />;
  }

  if (valor === null || valor === undefined || valor === '') {
    return camposMoeda.has(campo) ? (opcoes?.semMoeda ? '0,00' : formatarMoeda(0)) : '0';
  }

  if (camposDataHoraOperacional.has(campo)) {
    return formatarDataHoraBrasileira(valor);
  }

  if (campo === 'criada_em') {
    return formatarDataHoraOperacionalComAjuste(valor, -3);
  }

  if (camposDataHoraComFuso.has(campo)) {
    return formatarDataHoraComFusoBrasileiro(valor);
  }

  if (camposDataHora.has(campo)) {
    return formatarDataHoraBrasileira(valor);
  }

  if (camposData.has(campo)) {
    return formatarDataBrasileira(valor);
  }

  if (camposPercentuais.has(campo)) {
    return formatarPercentual(valor);
  }

  if (camposMoeda.has(campo)) {
    return opcoes?.semMoeda ? formatarNumero(valor, 2) : formatarMoeda(valor);
  }

  if (camposDias.has(campo)) {
    return `${formatarNumero(valor)} dia(s)`;
  }

  if (camposDecimais.has(campo)) {
    return formatarNumero(valor, 2);
  }

  return String(valor);
}

function percentualContraBase(valor: unknown, base: unknown) {
  const valorNumero = Number(valor ?? 0);
  const baseNumero = Number(base ?? 0);
  if (!valorNumero || !baseNumero) {
    return '-';
  }
  const percentual = ((valorNumero / baseNumero) - 1) * 100;
  return `${percentual > 0 ? '+' : ''}${percentual.toFixed(2)}%`;
}

function obterTotalNotaCotacao(cotacao: RegistroGenerico) {
  return lerNumeroOperacional(
    cotacao.valor_mercadoria
    ?? cotacao.valor_total_nota
    ?? cotacao.valor_total_nf
    ?? cotacao.valor_nota
    ?? 0
  );
}

function formatarPercentualFreteSobreNota(valorFrete: unknown, totalNota: unknown) {
  const frete = lerNumeroOperacional(valorFrete);
  const nota = lerNumeroOperacional(totalNota);
  if (frete <= 0 || nota <= 0) {
    return '';
  }
  return ` (${formatarNumero((frete / nota) * 100, 1)}%)`;
}

function formatarFreteComPercentualNota(valorFrete: unknown, totalNota: unknown) {
  return `${formatarMoeda(valorFrete)}${formatarPercentualFreteSobreNota(valorFrete, totalNota)}`;
}

function origemCotacaoAutomatica(origem: unknown) {
  const texto = String(origem ?? '').trim().toUpperCase();
  return ['BANCO', 'AUTOMATICA', 'ERP'].includes(texto);
}

function origemCotacaoTransportadora(origem: unknown) {
  return !origemCotacaoAutomatica(origem);
}

function statusCotacaoTransportadora(status: unknown) {
  const texto = String(status ?? '').trim().toUpperCase();
  return ['COTACAO_TRANSPORTADORA_RECEBIDA', 'RESPONDIDA', 'ALTERADA_MANUALMENTE'].includes(texto);
}

function ehCotacaoTransportadora(item: RegistroGenerico) {
  const origemDetalhada = String(item.origem_detalhada ?? '').trim().toUpperCase();
  return origemDetalhada === 'DIGITACAO_ERP' || origemCotacaoTransportadora(item.origem_cotacao) || statusCotacaoTransportadora(item.status);
}

function ehCotacaoAutomatica(item: RegistroGenerico) {
  const origemDetalhada = String(item.origem_detalhada ?? '').trim().toUpperCase();
  if (origemDetalhada === 'DIGITACAO_ERP') {
    return false;
  }
  return (origemDetalhada === 'COTACAO_AUTOMATICA' || origemCotacaoAutomatica(item.origem_cotacao)) && !statusCotacaoTransportadora(item.status);
}

function obterTransportadoraEscolhidaReal(cotacao: RegistroGenerico, transportadoras: RegistroGenerico[]) {
  if (!cotacao) {
    return null;
  }

  if (cotacao.escolhido_em || cotacao.escolhido_por_usuario_id || cotacao.transportadora_escolhida_id) {
    const escolhidaCabecalho = transportadoras.find((item: any) =>
      Number(item.transportadora_id ?? 0) === Number(cotacao.transportadora_escolhida_id ?? 0)
    );

    if (escolhidaCabecalho) {
      return escolhidaCabecalho;
    }
  }

  const selecionada = transportadoras.find((item: any) =>
    Boolean(item.selecionada)
    || ['SELECIONADA', 'ESCOLHIDA'].includes(String(item.status ?? '').toUpperCase())
  );

  if (selecionada) {
    return selecionada;
  }

  return null;
}

function obterTransportadoraId(item?: RegistroGenerico | null) {
  const candidatos = [
    item?.transportadora_id,
    item?.id && String(item.id).includes('|') ? String(item.id).split('|')[4] : null,
    item?.id
  ];

  for (const candidato of candidatos) {
    const numero = Number(candidato);
    if (Number.isFinite(numero) && numero > 0) {
      return numero;
    }
  }

  return 0;
}

function normalizarComparacaoTransportadora(valor: unknown) {
  return String(valor ?? '')
    .trim()
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

function cotacaoTemTransportadoraPedido(cotacao?: RegistroGenerico | null) {
  if (!cotacao) {
    return false;
  }

  return Boolean(
    Number(cotacao.transportadora_pedido_id ?? 0) > 0
    || normalizarComparacaoTransportadora(cotacao.transportadora_pedido_codigo || cotacao.codigo_transportadora_pedido)
    || normalizarComparacaoTransportadora(cotacao.transportadora_pedido_nome)
  );
}

function mesmaTransportadoraDoPedido(cotacao: RegistroGenerico, transportadora: RegistroGenerico) {
  const idPedido = Number(cotacao.transportadora_pedido_id ?? 0);
  const idTransportadora = obterTransportadoraId(transportadora);
  if (idPedido > 0 && idTransportadora === idPedido) {
    return true;
  }

  const codigoPedido = normalizarComparacaoTransportadora(cotacao.transportadora_pedido_codigo || cotacao.codigo_transportadora_pedido);
  const codigoTransportadora = normalizarComparacaoTransportadora(transportadora.codigo_transportadora || transportadora.codigo_interno);
  if (codigoPedido && codigoTransportadora && codigoPedido === codigoTransportadora) {
    return true;
  }

  const nomePedido = normalizarComparacaoTransportadora(cotacao.transportadora_pedido_nome);
  const nomeTransportadora = normalizarComparacaoTransportadora(
    transportadora.nome_fantasia || transportadora.razao_social || transportadora.nome_transportadora
  );

  return Boolean(nomePedido && nomeTransportadora && nomePedido === nomeTransportadora);
}

function podeRemoverTransportadoraCotacao(item?: RegistroGenerico | null) {
  if (!item) {
    return false;
  }

  const valor = Number(item.valor_frete ?? 0);
  const status = String(item.status ?? '').toUpperCase();
  const origem = String(item.origem_cotacao ?? '').toUpperCase();

  return valor === 0
    && !item.respondida_em
    && !item.validada
    && !item.selecionada
    && !item.escolhida_plataforma
    && ['MANUAL', 'EXTERNA'].includes(origem)
    && !['RESPONDIDA', 'SELECIONADA', 'ALTERADA_MANUALMENTE', 'COTACAO_TRANSPORTADORA_RECEBIDA'].includes(status);
}

function obterAutomaticaReferenciaEscolhida(cotacao: RegistroGenerico, transportadoras: RegistroGenerico[]) {
  const automaticas = transportadoras
    .filter((item) => ehCotacaoAutomatica(item) && Number(item.valor_frete ?? 0) > 0)
    .sort((a, b) => Number(a.valor_frete ?? 0) - Number(b.valor_frete ?? 0));

  return automaticas[0] ?? null;
}

function listarOrigensObrigatorias(parametros: Record<string, string>) {
  return String(parametros.ORIGENS_OBRIGAM_TRANSPORTADORA_PEDIDO ?? '')
    .split(',')
    .map((item) => item.trim().toUpperCase())
    .filter(Boolean);
}

function cotacaoObrigaTransportadoraPedido(cotacao: RegistroGenerico, parametros: Record<string, string>) {
  const origem = String(cotacao.origem_comercial ?? '').trim().toUpperCase();
  return cotacaoTemTransportadoraPedido(cotacao) && listarOrigensObrigatorias(parametros).includes(origem);
}

function obterMotivoPadraoTransportadoraPedido(parametros: Record<string, string>) {
  const motivoId = Number(parametros.MOTIVO_PADRAO_TRANSPORTADORA_PEDIDO_ID ?? 0);
  return motivoId > 0 ? motivoId : null;
}

function obterMenorValorCotacao(transportadoras: RegistroGenerico[]) {
  const valores = transportadoras
    .map((item) => Number(item.valor_frete ?? 0))
    .filter((valor) => valor > 0);
  return valores.length ? Math.min(...valores) : 0;
}

function consolidarCotacoesTransportadora(
  cotacao: RegistroGenerico,
  transportadoras: RegistroGenerico[]
) {
  const grupos = new Map<string, RegistroGenerico[]>();

  transportadoras.forEach((item) => {
    const transportadoraId = Number(item.transportadora_id ?? 0);
    const nome = String(item.nome_fantasia ?? item.razao_social ?? item.nome_transportadora ?? '')
      .trim()
      .toUpperCase();
    const chave = transportadoraId > 0 ? `id:${transportadoraId}` : `nome:${nome}`;
    grupos.set(chave, [...(grupos.get(chave) ?? []), item]);
  });

  const escolhidaId = Number(cotacao.transportadora_escolhida_id ?? 0);
  const valorEscolhido = Number(cotacao.valor_frete_final ?? 0);
  const pontuar = (item: RegistroGenerico) => {
    const status = String(item.status ?? '').trim().toUpperCase();
    const origem = String(item.origem_cotacao ?? '').trim().toUpperCase();
    const itemId = Number(item.transportadora_id ?? 0);
    const valor = Number(item.valor_frete ?? 0);
    let pontos = 0;
    if (item.selecionada || item.escolhida_plataforma || ['SELECIONADA', 'ESCOLHIDA'].includes(status)) pontos += 1000;
    if (escolhidaId > 0 && itemId === escolhidaId && valorEscolhido > 0 && Math.abs(valor - valorEscolhido) < 0.01) pontos += 500;
    if (origem === 'EXTERNA') pontos += 50;
    if (item.respondida_em || item.cotada_em) pontos += 10;
    return pontos;
  };

  return Array.from(grupos.values()).map((itens) =>
    [...itens].sort((a, b) => pontuar(b) - pontuar(a))[0]
  );
}

function motivoEscolhaTransportadoraNaoVencedora(transportadora: RegistroGenerico, transportadoras: RegistroGenerico[]) {
  const menorValor = obterMenorValorCotacao(transportadoras);
  const valorAtual = Number(transportadora.valor_frete ?? 0);
  return menorValor > 0 && valorAtual > menorValor;
}

function classeComparacaoFrete(valor: unknown, base: unknown) {
  const valorNumero = Number(valor ?? 0);
  const baseNumero = Number(base ?? 0);
  if (valorNumero === 0 && baseNumero === 0) {
    return 'comparacaoNeutra';
  }
  return valorNumero > baseNumero ? 'economiaNegativa' : 'economiaPositiva';
}

function ComposicaoRedespacho({ item, modo = 'detalhe' }: { item?: RegistroGenerico | null; modo?: 'detalhe' | 'compacto' }) {
  if (!item?.possui_deducao_redespacho && Number(item?.valor_redespacho ?? item?.valor_redespacho_calculado ?? 0) <= 0) {
    return null;
  }
  const registro = item as RegistroGenerico;
  const redespacho = Number(registro.valor_redespacho ?? registro.valor_redespacho_calculado ?? 0);
  const resposta = Number(registro.valor_frete_transportadora ?? 0);
  const base = Number(registro.valor_base_transportadora ?? registro.valor_base_transportadora_calculado ?? 0);
  const externa = ehCotacaoTransportadora(registro) && resposta > 0;

  return (
    <div className={`composicaoRedespacho ${modo}`}>
      <small>{externa ? 'Resposta da transportadora' : 'Parte da transportadora'} <strong>{formatarMoeda(externa ? resposta : base)}</strong></small>
      <small>Redespacho <strong>{formatarMoeda(redespacho)}</strong></small>
      {modo === 'detalhe' && <small className="composicaoTotal">Total analisado <strong>{formatarMoeda(registro.valor_frete ?? 0)}</strong></small>}
    </div>
  );
}

function montarIdCotacaoLocal(cotacao?: RegistroGenerico | null) {
  if (!cotacao) {
    return '';
  }

  const idAtual = cotacao.id;
  if (idAtual && String(idAtual).includes('|')) {
    return String(idAtual);
  }

  const empresaId = cotacao.empresa_id ?? cotacao.empresaId ?? 1;
  const tipoDocumento = cotacao.tipo_documento;
  const numeroDocumento = cotacao.numero_documento;
  const codigoChave = cotacao.codigo_chave;

  if (empresaId && tipoDocumento && numeroDocumento && codigoChave) {
    return `${String(empresaId)}|${String(tipoDocumento)}|${String(numeroDocumento)}|${String(codigoChave)}`;
  }

  return idAtual ? String(idAtual) : '';
}

function normalizarDetalheCotacao(detalhe: {
  cotacao: RegistroGenerico;
  itens: RegistroGenerico[];
  transportadoras: RegistroGenerico[];
  historicos: RegistroGenerico[];
  timeline?: RegistroGenerico[];
  notasFiscais?: RegistroGenerico[];
  ctes?: RegistroGenerico[];
  outrasCotacoes?: RegistroGenerico[];
} | null) {
  if (!detalhe?.cotacao) {
    return null;
  }

  const transportadoras = Array.isArray(detalhe.transportadoras) ? detalhe.transportadoras : [];
  const ctes = Array.isArray(detalhe.ctes) ? detalhe.ctes : [];
  const escolhidaReal = obterTransportadoraEscolhidaReal(detalhe.cotacao, transportadoras);
  const ctePrincipal = [...ctes]
    .sort((a: any, b: any) => {
      const valorB = Number(b.valorfrete_cte ?? 0);
      const valorA = Number(a.valorfrete_cte ?? 0);
      if (valorB !== valorA) {
        return valorB - valorA;
      }
      return String(b.numero_cte ?? '').localeCompare(String(a.numero_cte ?? ''));
    })[0];

  return {
    ...detalhe,
    cotacao: {
      ...detalhe.cotacao,
      id: montarIdCotacaoLocal(detalhe.cotacao),
      transportadora_escolhida: escolhidaReal?.nome_fantasia ?? detalhe.cotacao.transportadora_escolhida ?? null,
      valor_frete_final: escolhidaReal
        ? Number(detalhe.cotacao.valor_frete_final ?? escolhidaReal.valor_frete ?? 0)
        : 0,
      prazo_final_dias: escolhidaReal
        ? Number(detalhe.cotacao.prazo_final_dias ?? escolhidaReal.prazo_dias ?? 0)
        : 0,
      transportadora_cte_nome: ctePrincipal?.transportadora_cte_nome ?? detalhe.cotacao.transportadora_cte_nome ?? null,
      total_outras_cotacoes: Number(detalhe.cotacao.total_outras_cotacoes ?? detalhe.outrasCotacoes?.length ?? 0),
      prazo_cte_dias: Number(detalhe.cotacao.prazo_cte_dias ?? 0) || 0
    }
  };
}

function ComparativoFases({ cotacao, transportadoras }: { cotacao: RegistroGenerico; transportadoras: RegistroGenerico[] }) {
  const valorPedido = Number(cotacao.valor_frete_pedido ?? cotacao.valor_frete_venda ?? cotacao.valor_solicitado ?? 0);
  const totalNotaBase = obterTotalNotaCotacao(cotacao);
  const prazoPedido = Number(cotacao.prazo_pedido_dias ?? cotacao.prazo_informado_venda_dias ?? cotacao.prazo_vendedor_dias ?? 0);
  const automatica = obterAutomaticaReferenciaEscolhida(cotacao, transportadoras);
  const resposta = transportadoras.find((item: any) => ehCotacaoTransportadora(item) && Number(item.valor_frete ?? 0) > 0);
  const valorCte = Number(cotacao.valor_frete_cte_total ?? 0);
  const economiaPedidoCte = valorPedido - valorCte;
  const economiaAutomaticaCte = Number(automatica?.valor_frete ?? 0) - valorCte;
  const fases = [
    {
      titulo: 'Pedido',
      detalhe: String(cotacao.transportadora_pedido_nome ?? 'Sem transportadora definida'),
      valor: cotacao.valor_frete_pedido,
      prazo: cotacao.prazo_pedido_dias,
      composicao: null
    },
    {
      titulo: 'Cotação automática',
      detalhe: String(automatica?.nome_fantasia ?? '-'),
      valor: automatica?.valor_frete,
      prazo: automatica?.prazo_dias,
      composicao: automatica
    },
    {
      titulo: 'Cotação transportadora',
      detalhe: String(resposta?.nome_fantasia ?? '-'),
      valor: resposta?.valor_frete,
      prazo: resposta?.prazo_dias,
      composicao: resposta
    },
    {
      titulo: 'Transportadora escolhida',
      detalhe: String(cotacao.transportadora_escolhida ?? '-'),
      valor: cotacao.valor_frete_final,
      prazo: cotacao.prazo_final_dias,
      composicao: null
    },
    {
      titulo: 'CT-e',
      detalhe: String(cotacao.transportadora_cte_nome ?? cotacao.numeros_cte ?? 'Sem CT-e'),
      valor: cotacao.valor_frete_cte_total,
      prazo: cotacao.prazo_cte_dias,
      composicao: null
    }
  ];

  return (
    <section className="comparativoFases">
      {fases.map((fase) => {
        const prazo = Number(fase.prazo ?? 0);
        const diferencaPrazo = prazo && prazoPedido ? prazo - prazoPedido : null;
        const valorFase = Number(fase.valor ?? 0);
        const economiaEscolhidaAut = Number(automatica?.valor_frete ?? 0) - valorFase;
        const semCte = fase.titulo === 'CT-e' && valorCte <= 0;
        return (
          <article key={fase.titulo}>
            <span>{fase.titulo}</span>
            <strong>{formatarFreteComPercentualNota(fase.valor, totalNotaBase)}</strong>
            <ComposicaoRedespacho item={fase.composicao} modo="compacto" />
            <small className={semCte ? 'semCteDestaque' : undefined}>{fase.detalhe}</small>
            {!semCte && <em className={fase.titulo === 'Pedido' ? undefined : classeComparacaoFrete(fase.valor, valorPedido)}>
              {percentualContraBase(fase.valor, valorPedido)} vs Pedido
            </em>}
            {!semCte && fase.titulo !== 'Pedido' && valorPedido === 0 && valorFase > 0 && (
              <em className="economiaNegativa">Prejuízo Pedido: {formatarMoeda(valorFase)}</em>
            )}
            {!semCte && fase.titulo !== 'Pedido' && valorPedido > 0 && valorFase !== valorPedido && (
              <em className={valorFase > valorPedido ? 'economiaNegativa' : 'economiaPositiva'}>
                {valorFase > valorPedido ? 'Prejuízo Pedido' : 'Ganho Pedido'}: {formatarMoeda(Math.abs(valorPedido - valorFase))}
              </em>
            )}
            {!semCte && <b>{fase.prazo ? `${String(fase.prazo)} dias` : '0 dia(s)'}{diferencaPrazo !== null ? ` · ${diferencaPrazo > 0 ? '+' : ''}${diferencaPrazo} dia(s) vs Pedido` : ''}</b>}
            {fase.titulo === 'CT-e' && !semCte && (
              <>
                <em className={economiaPedidoCte >= 0 ? 'economiaPositiva' : 'economiaNegativa'}>Economia Pedido: {formatarMoeda(economiaPedidoCte)}</em>
                <em>vs Cotação Aut.</em>
                <em className={economiaAutomaticaCte >= 0 ? 'economiaPositiva' : 'economiaNegativa'}>Economia Cotação Aut: {formatarMoeda(economiaAutomaticaCte)}</em>
              </>
            )}
            {!semCte && fase.titulo === 'Transportadora escolhida' && Number(automatica?.valor_frete ?? 0) > 0 && (
              <em className={`comparacaoCotacaoAutomatica ${economiaEscolhidaAut >= 0 ? 'economiaPositiva' : 'economiaNegativa'}`}>
                <span>vs Cotação Aut.</span>
                <strong>{formatarMoeda(economiaEscolhidaAut)}</strong>
              </em>
            )}
          </article>
        );
      })}
    </section>
  );
}

function ResumoInicialCotacao({ cotacao }: { cotacao: RegistroGenerico }) {
  return (
    <section className="resumoInicialCotacao">
      <article><span>Origem</span><strong>{String(cotacao.origem_comercial ?? '-')}</strong></article>
      <article><span>Pedido</span><strong>{formatarMoeda(cotacao.valor_frete_pedido)}</strong><small>{String(cotacao.prazo_pedido_dias ?? 0)} dias · {String(cotacao.transportadora_pedido_nome ?? '-')}</small></article>
      <article><span>Escolhido</span><strong>{formatarMoeda(cotacao.valor_frete_final)}</strong><small>{String(cotacao.prazo_final_dias ?? 0)} dias · {String(cotacao.transportadora_escolhida ?? '-')}</small></article>
      <article><span>CT-e</span><strong>{formatarMoeda(cotacao.valor_frete_cte_total)}</strong><small>{String(cotacao.transportadora_cte_nome ?? cotacao.numeros_cte ?? 'Sem CT-e')}</small></article>
    </section>
  );
}

function AbaCampos({ titulo, cotacao, campos }: { titulo: string; cotacao: RegistroGenerico; campos: string[] }) {
  return (
    <section className="abaPainel">
      <h3>{titulo}</h3>
      <div className="dadosCotacaoGrid compacto">
        {campos.map((campo) => (
          <div key={campo}>
            <small>{rotuloCampo(campo)}</small>
            <strong>{renderizarValorCampo(campo, cotacao[campo])}</strong>
          </div>
        ))}
      </div>
    </section>
  );
}

function AbaTransportadoras({
  titulo,
  cotacao,
  itens,
  transportadoras,
  pode,
  copiarLink,
  acao,
  editarValorManual,
  registrarObservacaoTimeline,
  removerTransportadora,
  bloqueioEscolha,
  escolhaBloqueada
}: {
  titulo: string;
  cotacao: RegistroGenerico;
  itens?: RegistroGenerico[];
  transportadoras: RegistroGenerico[];
  pode: (codigo: string) => boolean;
  copiarLink: (link?: unknown) => Promise<void>;
  acao: (tipo: 'escolher' | 'link', transportadora: RegistroGenerico) => Promise<void>;
  editarValorManual: (transportadora: RegistroGenerico, valorManual?: number, prazoManual?: number | null, observacaoManual?: string | null) => Promise<void>;
  registrarObservacaoTimeline: (transportadoraId?: number) => Promise<void>;
  removerTransportadora?: (transportadora: RegistroGenerico) => Promise<void>;
  bloqueioEscolha?: (transportadora: RegistroGenerico) => string | null;
  escolhaBloqueada?: boolean;
}) {
  const [verTodas, setVerTodas] = useState(false);
  const [linkLocal, setLinkLocal] = useState<RegistroGenerico | null>(null);
  const [valorLinkLocal, setValorLinkLocal] = useState('');
  const [prazoLinkLocal, setPrazoLinkLocal] = useState('');
  const [observacaoLinkLocal, setObservacaoLinkLocal] = useState('');
  const ordenadas = [...transportadoras].sort(compararValorFreteRanking);
  const exibidas = verTodas ? ordenadas : ordenadas.slice(0, 3);
  const valorPedidoBase = cotacao.valor_frete_pedido ?? cotacao.valor_frete_venda ?? cotacao.valor_solicitado;
  const totalNotaBase = obterTotalNotaCotacao(cotacao);
  const cubagemTotalLinkLocal = calcularCubagemTotal(cotacao, itens ?? []);

  return (
    <section className="abaPainel">
      <header>
        <div>
          <small>Ranking da etapa</small>
          <h3>{titulo}</h3>
        </div>
        {ordenadas.length > 3 && <button className="ghost" onClick={() => setVerTodas(!verTodas)}>{verTodas ? 'Ver Top 3' : 'Ver todas'}</button>}
      </header>
      <PodioCotacao transportadoras={ordenadas} totalNota={totalNotaBase} />
      <div className="comparativo compacto listaRankingAba">
        {exibidas.map((transportadora, indice) => {
          const motivoBloqueioRegra = bloqueioEscolha?.(transportadora) ?? null;
          const motivoBloqueio = escolhaBloqueada
            ? 'CT-e emitido. A escolha da transportadora está bloqueada.'
            : motivoBloqueioRegra;
          return (
            <article className={`${indice === 0 ? 'primeiro' : indice === 1 ? 'segundo' : indice === 2 ? 'terceiro' : ''} ${motivoBloqueioRegra ? 'cotacaoCardBloqueada' : ''}`} key={`${String(transportadora.id ?? transportadora.transportadora_id ?? transportadora.nome_fantasia ?? 'transportadora')}-${String(transportadora.origem_cotacao ?? indice)}-${indice}`}>
              <small>{indice + 1}º lugar · {String(transportadora.origem_cotacao ?? '-')}</small>
              <strong>{String(transportadora.nome_fantasia ?? '-')}</strong>
              <span>{formatarFreteComPercentualNota(transportadora.valor_frete, totalNotaBase)}</span>
              <ComposicaoRedespacho item={transportadora} />
              <small>{percentualContraBase(transportadora.valor_frete, valorPedidoBase)} vs Pedido</small>
              <small>Prazo {String(transportadora.prazo_dias ?? 0)} dias</small>
              <small>Status: {String(transportadora.status ?? transportadora.status_envio ?? '-')}</small>
              {indice === 0 && Number(transportadora.valor_frete ?? 0) > 0 && <small className="pillDivergencia ok">Melhor oferta</small>}
              {motivoBloqueio && <small className="pillDivergencia neutro">{motivoBloqueio}</small>}
              <div className="metadadosRetornoTransportadora">
                {transportadora.numero_cotacao_transportadora && <small className="numeroCotacaoTransportadora">Nº cotação transportadora: {String(transportadora.numero_cotacao_transportadora)}</small>}
                {(transportadora.cotada_em || transportadora.respondida_em || transportadora.data_hora_cotacao) && (
                  <small className="dataRespostaTransportadora">
                    Resposta em: {ehCotacaoAutomatica(transportadora)
                      ? formatarDataHoraBrasileira(transportadora.cotada_em ?? transportadora.respondida_em ?? transportadora.data_hora_cotacao)
                      : formatarDataHoraComFusoBrasileiro(transportadora.cotada_em ?? transportadora.respondida_em ?? transportadora.data_hora_cotacao)}
                  </small>
                )}
                {transportadora.observacao && <small className="observacaoTransportadoraDestaque" title={String(transportadora.observacao)}>Observação: {String(transportadora.observacao)}</small>}
                {transportadora.url_publica && <small className="linkQuebra">Link: {String(transportadora.url_publica)}</small>}
              </div>
              <div>
                {transportadora.url_publica && pode('COPIAR_LINK_COTACAO') && <button className="ghost" onClick={() => copiarLink(transportadora.url_publica)}>Copiar link</button>}
                {transportadora.url_publica && (
                  <button
                    className="ghost"
                    onClick={() => {
                      setLinkLocal(transportadora);
                      setValorLinkLocal(String(transportadora.valor_frete ?? '').replace('.', ','));
                      setPrazoLinkLocal(String(transportadora.prazo_dias ?? ''));
                      setObservacaoLinkLocal(String(transportadora.observacao ?? ''));
                    }}
                  >
                    Visualizar link
                  </button>
                )}
                {pode('GERAR_TOKEN_COTACAO_FRETE') && <button className="ghost" onClick={() => acao('link', transportadora)}>Gerar novo link</button>}
                {pode('ALTERAR_COTACAO_MANUAL') && ehCotacaoTransportadora(transportadora) && (
                  <button className="ghost" onClick={() => editarValorManual(transportadora)}>Alterar valor</button>
                )}
                {removerTransportadora && podeRemoverTransportadoraCotacao(transportadora) && (
                  <button className="ghost danger" onClick={() => removerTransportadora(transportadora)}>Remover</button>
                )}
                {pode('REGISTRAR_TIMELINE_COTACAO') && <button className="ghost" onClick={() => registrarObservacaoTimeline(Number(transportadora.transportadora_id))}>Observação</button>}
                {pode('ESCOLHER_TRANSPORTADORA') && <button className="primary" disabled={Boolean(motivoBloqueio)} onClick={() => acao('escolher', transportadora)}>Escolher</button>}
              </div>
            </article>
          );
        })}
      </div>
      {linkLocal && (
        <div className="painelContextualOverlay confirmacaoOverlay" role="dialog" aria-modal="true" aria-label="Visualização local do link">
          <button className="painelContextualFundo" type="button" aria-label="Fechar visualização" onClick={() => setLinkLocal(null)} />
          <aside className="modalConfirmacao modalLinkLocal">
            <section className="fichaLinkPrint">
              <header>
                <img src={String(cotacao.empresa_logo ?? cotacao.caminho_logo ?? '/brand/logo-s-novo.jpg')} alt="Empresa" />
                <strong>{String(cotacao.empresa_nome_exibido ?? cotacao.empresa_nome ?? cotacao.emitente ?? cotacao.razao_social ?? 'Empresa')}</strong>
                <span>Cotação de frete</span>
              </header>
              <div className="fichaLinkTitulo">
                <small>COTAÇÃO DE FRETE</small>
                <h2>{String(linkLocal.nome_fantasia ?? linkLocal.razao_social ?? 'Transportadora')}</h2>
                <p>Documento {String(cotacao.numero_documento ?? '-')} · Chave {String(cotacao.codigo_chave ?? '-')}</p>
              </div>
              <article className="fichaTransportadoraBox">
                <strong>{String(linkLocal.nome_fantasia ?? linkLocal.razao_social ?? 'Transportadora')}</strong>
                <span>{String(cotacao.nome_destinatario ?? '-')} · {String(cotacao.cidade_destino ?? '-')}/{String(cotacao.uf_destino ?? '-')}</span>
              </article>
              <div className="fichaLinkGrid">
                {[
                  ['Tipo do Documento', cotacao.tipo_documento],
                  ['Documento', cotacao.numero_documento],
                  ['Cotação', cotacao.codigo_chave],
                  ['Emitente', cotacao.emitente ?? cotacao.empresa_nome_exibido ?? cotacao.empresa_nome ?? cotacao.razao_social ?? 'Empresa'],
                  ['CNPJ Emitente', cotacao.cnpj_emitente ?? cotacao.cnpj_remetente ?? 'Não informado'],
                  ['Endereço Coleta', cotacao.endereco_coleta ?? 'Não informado'],
                  ['CEP', cotacao.cep_coleta ?? 'Não informado'],
                  ['Cidade Coleta', cotacao.cidade_coleta ?? cotacao.loja_destino ?? cotacao.loja_origem ?? 'Não informado'],
                  ['UF Coleta', cotacao.uf_coleta ?? 'Não informado'],
                  ['Destinatário', cotacao.nome_destinatario ?? 'Não informado'],
                  ['CNPJ Destinatário', cotacao.documento_destinatario ?? 'Não informado'],
                  ['Endereço Destinatário', cotacao.endereco_destinatario ?? 'Não informado'],
                  ['CEP Destinatário', cotacao.cep_destino ?? 'Não informado'],
                  ['Cidade Destinatário', cotacao.cidade_destino ?? 'Não informado'],
                  ['UF', cotacao.uf_destino ?? 'Não informado'],
                  ['Dest. Pessoa Física', cotacao.destinatario_pessoa_fisica ? 'Sim' : 'Não'],
                  ['Valor da Mercadoria', formatarMoeda(cotacao.valor_mercadoria ?? 0)],
                  ['Peso Real', formatarNumero(cotacao.peso_real ?? 0)],
                  ['Volumes Total', formatarNumero(cotacao.volumes_total ?? 0)],
                  ['Cubagem Total', formatarNumero(cubagemTotalLinkLocal, 4)],
                  ...(linkLocal.possui_deducao_redespacho ? [
                    ['Cotação automática integral', formatarMoeda(linkLocal.valor_frete ?? 0)],
                    ['(-) Redespacho', formatarMoeda(linkLocal.valor_redespacho ?? linkLocal.valor_redespacho_calculado ?? 0)],
                    ['Valor base para cotação', formatarMoeda(linkLocal.valor_base_transportadora ?? linkLocal.valor_base_transportadora_calculado ?? 0)]
                  ] : [['Total do Frete', formatarMoeda(linkLocal.valor_frete ?? 0)]]),
                  ['Prazo informado na venda', `${formatarNumero(cotacao.prazo_informado_venda_dias ?? cotacao.prazo_pedido_dias ?? 0)} dias`],
                  ['Prazo tabela', `${formatarNumero(linkLocal.prazo_dias ?? 0)} dias`],
                  ['Tomador do Frete', cotacao.tomador_frete ?? cotacao.nome_destinatario ?? 'Não informado']
                ].map(([rotulo, valor]) => (
                  <div key={String(rotulo)}>
                    <small>{String(rotulo)}</small>
                    <strong>{String(valor ?? 'Não informado')}</strong>
                  </div>
                ))}
              </div>
              <div className="fichaItensTabela">
                <table>
                  <thead>
                    <tr>
                      <th>Item</th>
                      <th>Descrição</th>
                      <th>Quantidade</th>
                      <th>Cubagem</th>
                      <th>Largura</th>
                      <th>Altura</th>
                      <th>Comprimento</th>
                      <th>Peso</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(itens ?? []).slice(0, 12).map((item, indice) => (
                      <tr key={`${String(item.codigo_item ?? item.codigo ?? indice)}-${indice}`}>
                        <td>{String(item.codigo_item ?? item.codigo ?? indice + 1)}</td>
                        <td>{String(item.descricao_item ?? item.descricao ?? 'Material não informado')}</td>
                        <td>{formatarNumero(item.quantidade ?? 0)}</td>
                        <td>{formatarNumero(item.cubagem_item ?? item.cubagem_por_item ?? item.cubagem ?? 0, 4)}</td>
                        <td>{formatarNumero(item.largura ?? 0)}</td>
                        <td>{formatarNumero(item.altura ?? 0)}</td>
                        <td>{formatarNumero(item.comprimento ?? 0)}</td>
                        <td>{formatarNumero(item.peso_por_item ?? item.peso ?? 0)}</td>
                      </tr>
                    ))}
                    {(itens ?? []).length === 0 && <tr><td colSpan={8}>Nenhum item encontrado na cotação.</td></tr>}
                  </tbody>
                </table>
              </div>
            </section>
            <div className="rodapeLinkLocal">
              <div className="formCadastro formLinkLocal">
                <label>Valor manual<input value={valorLinkLocal} onChange={(evento) => setValorLinkLocal(evento.target.value)} placeholder="0,00" /></label>
                <label>Prazo em dias<input type="number" min="0" max="999" step="1" value={prazoLinkLocal} onChange={(evento) => setPrazoLinkLocal(evento.target.value)} /></label>
                <label className="campoLargo">Observação<input value={observacaoLinkLocal} onChange={(evento) => setObservacaoLinkLocal(evento.target.value)} /></label>
              </div>
              <footer>
                <button className="ghost" type="button" onClick={() => copiarLink(linkLocal.url_publica)}>Copiar link</button>
                <button className="ghost" type="button" onClick={() => setLinkLocal(null)}>Fechar</button>
                <button
                  className="primary"
                  type="button"
                  onClick={async () => {
                    const valor = Number(valorLinkLocal.replace(/\./g, '').replace(',', '.'));
                    if (!valor || valor <= 0) {
                      return;
                    }
                    const prazoValidado = normalizarPrazoDiasTela(prazoLinkLocal);
                    if (Number.isNaN(prazoValidado)) {
                      window.alert('Informe um prazo em dias entre 0 e 999.');
                      return;
                    }
                    await editarValorManual(linkLocal, valor, prazoValidado, observacaoLinkLocal || 'Valor informado manualmente pela visualização local do link.');
                    setLinkLocal(null);
                  }}
                >
                  Atualizar valor manual
                </button>
              </footer>
            </div>
          </aside>
        </div>
      )}
    </section>
  );
}

function DetalhamentoCompletoCotacao({ cotacao, itens, notasFiscais, ctes, outrasCotacoes }: { cotacao: RegistroGenerico; itens: RegistroGenerico[]; notasFiscais?: RegistroGenerico[]; ctes?: RegistroGenerico[]; outrasCotacoes?: RegistroGenerico[] }) {
  const cotacaoComCubagem: RegistroGenerico = {
    ...cotacao,
    cubagem_total: calcularCubagemTotal(cotacao, itens)
  };
  const campos = [
    'origem_comercial', 'lote_fluxo_logistico', 'vendedor_nome', 'tipo_documento', 'numero_documento',
    'numero_pedido', 'data_documento', 'status', 'valor_mercadoria',
    'loja_origem', 'loja_destino', 'peso_real', 'volumes_total', 'cubagem_total',
    'nome_destinatario', 'documento_destinatario', 'endereco_destinatario',
    'cep_destino', 'cidade_destino', 'uf_destino',
    'destino_zona_rural', 'destinatario_pessoa_fisica', 'bloqueado_para_alteracao'
  ];

  return (
    <details className="detalhamentoCompleto">
      <summary>Dados completos e produtos da cotação</summary>
      <div className="dadosCotacaoGrid compacto">
        {campos.map((campo) => (
          <div key={campo}>
            <small>{rotuloCampo(campo)}</small>
            <strong>{renderizarValorCampo(campo, cotacaoComCubagem[campo])}</strong>
          </div>
        ))}
      </div>
      <div className="itensCotacaoPainel">
        <span>Produtos da cotação</span>
        <div className="tabelaWrap">
          <table>
            <thead>
              <tr>
                <th>Código</th>
                <th>Descrição</th>
                <th>Quantidade</th>
                <th>Cubagem</th>
                <th>Largura</th>
                <th>Altura</th>
                <th>Comprimento</th>
                <th>Peso</th>
              </tr>
            </thead>
            <tbody>
              {itens.map((item, indice) => (
                <tr key={indice}>
                  <td>{String(item.codigo_item ?? '-')}</td>
                  <td>{String(item.descricao_item ?? '-')}</td>
                  <td>{String(item.quantidade ?? '-')}</td>
                  <td>{formatarNumero(item.cubagem_item ?? item.cubagem_por_item ?? item.cubagem ?? 0, 4)}</td>
                  <td>{String(item.largura ?? '-')}</td>
                  <td>{String(item.altura ?? '-')}</td>
                  <td>{String(item.comprimento ?? '-')}</td>
                  <td>{String(item.peso_item ?? '-')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <TabelaDocumentosFiscais titulo="Notas fiscais vinculadas" dados={notasFiscais ?? []} colunas={['numero_nfe', 'chave_nfe', 'data_nfe', 'finalidade_nfe', 'valorfrete_nfe']} />
      <TabelaDocumentosFiscais titulo="CT-es vinculados" dados={ctes ?? []} colunas={['numero_cte', 'chave_cte', 'transportadora_cte_nome', 'data_cte', 'finalidade_cte', 'valorfrete_cte']} />
      <TabelaDocumentosFiscais titulo="Outras cotações do Pedido" dados={outrasCotacoes ?? []} colunas={['tipo_documento', 'numero_documento', 'codigo_chave', 'lote_fluxo_logistico', 'criado_em', 'status', 'etapa_nome', 'valor_mercadoria']} />
    </details>
  );
}

function montarTextoSugestaoCotacao(cotacao: RegistroGenerico, linhaEnvio?: RegistroGenerico) {
  const base = linhaEnvio ?? cotacao;
  const motivoCalculado = String(base.motivo_sugestao_cotacao ?? cotacao.motivo_sugestao_cotacao ?? '').trim();
  if (motivoCalculado) {
    return motivoCalculado;
  }
  if (!Boolean(base.sugestao_cotacao)) {
    return 'Sem sugestão crítica calculada para esta cotação.';
  }

  const motivos: string[] = [];
  const fretePedido = Number(base.valor_frete_pedido ?? cotacao.valor_frete_pedido ?? 0);
  const freteAutomatico = Number(base.valor_cotacao_automatica ?? cotacao.valor_cotacao_automatica ?? 0);
  const diferencaValor = Number(base.diferenca_valor_cotacao ?? (freteAutomatico - fretePedido));
  const diferencaPercentual = Number(base.diferenca_percentual_cotacao ?? (fretePedido > 0 ? ((freteAutomatico - fretePedido) / fretePedido) * 100 : 0));
  const prazoPedido = Number(base.prazo_pedido_dias ?? cotacao.prazo_pedido_dias ?? 0);
  const prazoAutomatico = Number(base.prazo_cotacao_automatica ?? 0);

  if (freteAutomatico > 0 && fretePedido > 0 && freteAutomatico > fretePedido) {
    motivos.push(`Diferença frete cotado: cotação automática ${formatarMoeda(freteAutomatico)} contra pedido ${formatarMoeda(fretePedido)}.`);
  }
  if (diferencaValor > 0) {
    motivos.push(`Diferença em valor: ${formatarMoeda(diferencaValor)} acima do pedido.`);
  }
  if (diferencaPercentual > 0) {
    motivos.push(`Diferença percentual: ${formatarPercentual(diferencaPercentual)} acima do pedido.`);
  }
  if (prazoAutomatico > prazoPedido && prazoPedido > 0) {
    motivos.push(`Diferença no prazo: cotação automática ${prazoAutomatico} dia(s), pedido ${prazoPedido} dia(s).`);
  }

  return motivos.length ? motivos.join(' ') : 'Sem sugestão crítica calculada para esta cotação.';
}

function agruparPreparacaoPorTransportadora(preparacao: RegistroGenerico[]) {
  const mapa = new Map<string, { chave: string; transportadoraId: number; nome: string; email: string; itens: RegistroGenerico[] }>();

  for (const item of preparacao) {
    const transportadoraId = Number(item.transportadora_id ?? 0);
    const chave = String(transportadoraId || item.nome_fantasia || 'SEM_TRANSPORTADORA');
    if (!mapa.has(chave)) {
      mapa.set(chave, {
        chave,
        transportadoraId,
        nome: String(item.nome_fantasia ?? 'Transportadora'),
        email: String(item.email ?? ''),
        itens: []
      });
    }
    mapa.get(chave)!.itens.push(item);
  }

  return [...mapa.values()].sort((a, b) => a.nome.localeCompare(b.nome));
}

function criarEmailsPadraoPorTransportadora(preparacao: RegistroGenerico[]) {
  const grupos = agruparPreparacaoPorTransportadora(preparacao);
  return grupos.reduce<Record<string, string>>((acc, grupo) => {
    acc[grupo.chave] = `
      <div style="font-family:Arial,sans-serif;color:#172033">
        <p>Olá, ${grupo.nome}.</p>
        <p>Solicitamos a cotação de frete dos documentos abaixo:</p>
        <p>DOCUMENTOS</p>
        <br></br>
        <p>Atenciosamente.</p>
      </div>
    `.trim();
    return acc;
  }, {});
}

function montarTabelaDocumentosPreview(itens: RegistroGenerico[]) {
  return `
    <table style="width:100%;border-collapse:collapse;font-family:Arial,sans-serif;color:#172033" border="1" cellpadding="6">
      <thead>
        <tr>
          <th align="left">Documento</th>
          <th align="left">Chave</th>
          <th align="right">Valor referência</th>
          <th align="left">Validade do Link</th>
          <th align="left">Link</th>
        </tr>
      </thead>
      <tbody>
        ${itens.map((item) => (
          `<tr><td>${String(item.numero_documento)}</td><td>${String(item.codigo_chave)}</td><td align="right">${formatarMoeda(item.valor_frete ?? 0)}</td><td>será definida no envio</td><td>O link será gerado no envio.</td></tr>`
        )).join('')}
      </tbody>
    </table>
  `;
}

function DetalheCotacaoExpedicao({id,usuario}:{id:string;usuario:UsuarioLogado|null}){
  const [detalhe,D]=useState<DetalheCotacaoNormalizado|null>(null),[erro,E]=useState('');
  async function atualizar(){D(normalizarDetalheCotacao(await obterCotacao(id)));}
  useEffect(()=>{let ativo=true;obterCotacao(id).then(r=>{if(ativo)D(normalizarDetalheCotacao(r));}).catch(e=>{if(ativo)E(e.message);});return()=>{ativo=false;};},[id]);
  if(erro)return <p role="alert">{erro}</p>;
  return detalhe?<DetalheCotacaoConteudo detalhe={detalhe} usuario={usuario} aoAtualizar={atualizar}/>:<p role="status">Carregando detalhes da cotação…</p>;
}

function DetalheCotacaoConteudo({
  detalhe,
  usuario,
  aoAtualizar
}: {
  detalhe: DetalheCotacaoNormalizado;
  usuario: UsuarioLogado | null;
  aoAtualizar: () => Promise<void>;
}) {
  const [aba, setAba] = useState('VENDAS');
  const [mensagemLink, setMensagemLink] = useState('');
  const [erroLink, setErroLink] = useState('');
  const [transportadorasCadastro, setTransportadorasCadastro] = useState<RegistroGenerico[]>([]);
  const [seletorTransportadoraAberto, setSeletorTransportadoraAberto] = useState(false);
  const [erroSeletorTransportadora, setErroSeletorTransportadora] = useState('');
  const [parametrosEscolha, setParametrosEscolha] = useState<Record<string, string>>({});
  const [motivosEscolha, setMotivosEscolha] = useState<RegistroGenerico[]>([]);
  const [transportadoraConfirmacao, setTransportadoraConfirmacao] = useState<RegistroGenerico | null>(null);
  const [transportadoraMotivo, setTransportadoraMotivo] = useState<RegistroGenerico | null>(null);
  const [motivoEscolhaManual, setMotivoEscolhaManual] = useState<RegistroGenerico | null>(null);
  const [erroEscolhaModal, setErroEscolhaModal] = useState('');
  const [reprocessandoEscolha, setReprocessandoEscolha] = useState(false);
  const pode = (codigo: string) => Boolean(!usuario || usuario.superadmin || usuario.administrador || usuario.permissoes?.includes(codigo));

  useEffect(() => {
    listarTransportadoras().then(setTransportadorasCadastro).catch(() => setTransportadorasCadastro([]));
    listarParametrosSistema().then((dados: any) => {
      const mapa: Record<string, string> = {};
      dados.forEach((item: any) => {
        mapa[String(item.chave)] = String(item.valor ?? '');
      });
      setParametrosEscolha(mapa);
    }).catch(() => setParametrosEscolha({}));
    listarMotivosEscolhaTransportadora().then(setMotivosEscolha).catch(() => setMotivosEscolha([]));
  }, []);

  function obterBloqueioEscolha(transportadora: RegistroGenerico) {
    if (!cotacaoObrigaTransportadoraPedido(detalhe.cotacao, parametrosEscolha)) {
      return null;
    }

    if (!mesmaTransportadoraDoPedido(detalhe.cotacao, transportadora)) {
      return 'Origem obriga a transportadora do pedido.';
    }

    return null;
  }

  function montarMotivoEscolha(transportadora: RegistroGenerico, motivoSelecionado?: RegistroGenerico | null): { motivo_id?: number | null; motivo_descricao?: string | null } {
    if (cotacaoObrigaTransportadoraPedido(detalhe.cotacao, parametrosEscolha)) {
      return {
        motivo_id: obterMotivoPadraoTransportadoraPedido(parametrosEscolha),
        motivo_descricao: 'Transportadora definida no pedido/origem comercial.'
      };
    }

    if (motivoEscolhaTransportadoraNaoVencedora(transportadora, detalhe.transportadoras)) {
      if (motivoSelecionado?.id || motivoSelecionado?.descricao) {
        return {
          motivo_id: motivoSelecionado.id ? Number(motivoSelecionado.id) : null,
          motivo_descricao: String(motivoSelecionado.descricao ?? '').trim()
        };
      }
      throw new Error('Selecione o motivo para escolher uma transportadora que não venceu a cotação.');
    }

    return {};
  }

  async function copiarLink(link?: unknown) {
    if (!link) {
      return;
    }
    await copiarTexto(link);
  }

  async function escolher(transportadora: RegistroGenerico) {
    if (String(detalhe.cotacao.status ?? '').toUpperCase() === 'CTE_EMITIDO' || String(detalhe.cotacao.etapa_codigo ?? '').toUpperCase() === 'CTE_EMITIDO') {
      setErroEscolhaModal('Cotação com CT-e emitido não permite alteração da transportadora escolhida.');
      setTransportadoraConfirmacao(transportadora);
      return;
    }

    const bloqueioEscolha = obterBloqueioEscolha(transportadora);
    if (bloqueioEscolha) {
      setErroEscolhaModal(bloqueioEscolha);
      setTransportadoraConfirmacao(transportadora);
      return;
    }

    if (!cotacaoObrigaTransportadoraPedido(detalhe.cotacao, parametrosEscolha) && motivoEscolhaTransportadoraNaoVencedora(transportadora, detalhe.transportadoras)) {
      setTransportadoraMotivo(transportadora);
      return;
    }

    setTransportadoraConfirmacao(transportadora);
  }

  async function confirmarEscolhaTransportadora(transportadora: RegistroGenerico) {
    if (String(detalhe.cotacao.status ?? '').toUpperCase() === 'CTE_EMITIDO' || String(detalhe.cotacao.etapa_codigo ?? '').toUpperCase() === 'CTE_EMITIDO') {
      setErroEscolhaModal('Cotação com CT-e emitido não permite alteração da transportadora escolhida.');
      return;
    }

    let dadosMotivo: { motivo_id?: number | null; motivo_descricao?: string | null } = montarMotivoEscolha(transportadora, motivoEscolhaManual);

    if (detalhe.cotacao.transportadora_escolhida_id || detalhe.cotacao.transportadora_escolhida) {
      await registrarTimelineCotacao(String(detalhe.cotacao.id), {
        transportadora_id: transportadora.transportadora_id ?? null,
        tipo_evento: 'ALTERACAO_TRANSPORTADORA_ESCOLHIDA',
        titulo: 'Alteração da transportadora escolhida',
        descricao: dadosMotivo.motivo_descricao ?? 'Transportadora escolhida alterada pelo usuário.'
      });
    }

    await escolherTransportadora(String(detalhe.cotacao.id), String(transportadora.id), dadosMotivo);
    setTransportadoraConfirmacao(null);
    setMotivoEscolhaManual(null);
    setErroEscolhaModal('');
    await aoAtualizar();
  }

  async function acaoTransportadora(tipo: 'escolher' | 'link', transportadora: RegistroGenerico) {
    if (tipo === 'escolher') {
      await escolher(transportadora);
      return;
    }

    setErroLink('');
    setMensagemLink('');
    const transportadoraId = Number(transportadora.transportadora_id ?? String(transportadora.id ?? '').split('|')[4] ?? 0);
    if (!transportadoraId) {
      setErroLink('Transportadora não identificada para gerar o link.');
      return;
    }

    try {
      const retorno = await gerarNovoLinkCotacao(String(detalhe.cotacao.id), transportadoraId);
      const urlPublica = String(retorno.url_publica ?? '');
      setMensagemLink(`Novo link gerado: ${urlPublica}`);
      await aoAtualizar();
    } catch (error) {
      setErroLink(error instanceof Error ? error.message : 'Falha ao gerar link da transportadora.');
    }
  }

  async function vincularTransportadoraDetalhe(transportadora: RegistroGenerico) {
    const transportadoraId = obterTransportadoraId(transportadora);
    if (!transportadoraId) {
      setErroSeletorTransportadora('Transportadora sem identificador válido para vincular.');
      return;
    }

    const jaVinculada = detalhe.transportadoras.some((item: RegistroGenerico) => String(item.transportadora_id ?? item.id) === String(transportadoraId));
    if (jaVinculada) {
      setErroSeletorTransportadora('Essa transportadora já está vinculada na cotação.');
      return;
    }

    try {
      await adicionarTransportadoraCotacao(String(detalhe.cotacao.id), transportadoraId, 'Transportadora adicionada pela aba Cotação Transportadora.');
      setSeletorTransportadoraAberto(false);
      setErroSeletorTransportadora('');
      setMensagemLink('Transportadora vinculada para cotação.');
      await aoAtualizar();
    } catch (error) {
      setErroSeletorTransportadora(error instanceof Error ? error.message : 'Falha ao vincular transportadora.');
    }
  }

  async function reprocessarEscolhaAutomaticaDetalhe() {
    const confirmar = window.confirm('Reprocessar a escolha automática da transportadora do pedido para esta cotação?');
    if (!confirmar) {
      return;
    }

    setErroLink('');
    setMensagemLink('');
    setReprocessandoEscolha(true);
    try {
      const resultado = await reprocessarEscolhaAutomaticaCotacao(String(detalhe.cotacao.id));
      const totalEscolhido = Number(resultado.total_escolhido ?? 0);
      const totalAnalisado = Number(resultado.total_analisado ?? 0);
      const totalErros = Number(resultado.total_erros ?? 0);
      setMensagemLink(totalEscolhido > 0
        ? `Escolha automática reprocessada: ${totalEscolhido} escolha(s) aplicada(s).`
        : `Escolha automática reprocessada: nenhuma escolha aplicada em ${totalAnalisado} cotação(ões) analisada(s)${totalErros ? `, ${totalErros} erro(s)` : ''}.`);
      await aoAtualizar();
    } catch (error) {
      setErroLink(error instanceof Error ? error.message : 'Falha ao reprocessar escolha automática.');
    } finally {
      setReprocessandoEscolha(false);
    }
  }

  async function editarValorManualDetalhe(transportadora: RegistroGenerico, valorManual?: number, prazoManual?: number | null, observacaoManual?: string | null) {
    let valorNumero = valorManual;
    let prazoNumero = prazoManual;
    let observacao = observacaoManual;

    if (valorNumero === undefined) {
      const valor = window.prompt('Informe o novo valor do frete:', String(transportadora.valor_frete ?? ''));
      if (!valor) {
        return;
      }
      valorNumero = Number(valor.replace(/\./g, '').replace(',', '.'));
      const prazo = window.prompt('Informe o prazo em dias, se houver:', String(transportadora.prazo_dias ?? '')) ?? '';
      prazoNumero = normalizarPrazoDiasTela(prazo);
      if (Number.isNaN(prazoNumero)) {
        setErroLink('Informe um prazo em dias entre 0 e 999.');
        return;
      }
      observacao = window.prompt('Observação da alteração manual:', 'Ajuste manual pelo usuário') ?? '';
    }

    if (!valorNumero || valorNumero <= 0) {
      setErroLink('Informe um valor válido para atualizar manualmente.');
      return;
    }

    await alterarValorFreteManual(String(transportadora.id), valorNumero, observacao || 'Ajuste manual pelo usuário', prazoNumero ?? null);
    setMensagemLink('Valor/prazo alterado manualmente com rastreabilidade.');
    await aoAtualizar();
  }

  async function removerTransportadoraDetalhe(transportadora: RegistroGenerico) {
    if (!podeRemoverTransportadoraCotacao(transportadora)) {
      setErroSeletorTransportadora('Somente transportadoras adicionadas sem valor e sem resposta podem ser removidas.');
      return;
    }

    const confirmar = window.confirm('Remover esta transportadora adicionada sem valor da cotação?');
    if (!confirmar) {
      return;
    }

    try {
      await excluirTransportadoraCotacao(String(detalhe.cotacao.id), String(transportadora.id));
      setMensagemLink('Transportadora removida da cotação.');
      setErroSeletorTransportadora('');
      await aoAtualizar();
    } catch (error) {
      setErroSeletorTransportadora(error instanceof Error ? error.message : 'Falha ao remover transportadora.');
    }
  }

  async function registrarObservacaoTimelineDetalhe(transportadoraId?: number) {
    const descricao = window.prompt('Observação operacional da cotação:') ?? '';
    if (!descricao.trim()) {
      return;
    }

    await registrarTimelineCotacao(String(detalhe.cotacao.id), {
      transportadora_id: transportadoraId ?? null,
      tipo_evento: 'OBSERVACAO_OPERACIONAL',
      titulo: 'Observação operacional',
      descricao
    });
    setMensagemLink('Observação registrada na timeline.');
    await aoAtualizar();
  }

  const cotacaoJaEscolhida = Boolean(detalhe.cotacao.transportadora_escolhida_id || detalhe.cotacao.transportadora_escolhida || String(detalhe.cotacao.status ?? '').toUpperCase() === 'TRANSPORTADORA_ESCOLHIDA');
  const cotacaoFaturada = Boolean(detalhe.cotacao.numeros_nfe || detalhe.cotacao.numero_nfe_faturada || Number(detalhe.cotacao.total_nfes ?? 0) > 0 || detalhe.cotacao.faturado_em);
  const checklistTrocaTransportadora = cotacaoJaEscolhida && cotacaoFaturada ? String(parametrosEscolha.CHECKLIST_TROCA_TRANSPORTADORA_FATURADA ?? '').trim() : '';

  return (
    <section className="detalheCotacao detalheCotacaoContextual">
      <header>
        <div>
          <span>Detalhe operacional</span>
          <h2>{String(detalhe.cotacao.tipo_documento)} {String(detalhe.cotacao.numero_documento)}</h2>
          <p>{String(detalhe.cotacao.nome_destinatario ?? '')} - {String(detalhe.cotacao.cidade_destino ?? '')}/{String(detalhe.cotacao.uf_destino ?? '')}</p>
          <p className="metaDetalheCotacao">Cotação criada em: {formatarDataHoraBrasileira(detalhe.cotacao.criado_em)}</p>
        </div>
        <div className="statusRapidoDetalhe">
          <button
            className="miniBotao botaoReprocessarDetalhe"
            disabled={reprocessandoEscolha}
            title="Reprocessa a escolha automática da transportadora do pedido para esta cotação"
            onClick={reprocessarEscolhaAutomaticaDetalhe}
          >
            {reprocessandoEscolha ? 'Reprocessando...' : 'Reprocessar escolha auto.'}
          </button>
          <SemaforoSlaCotacao cotacao={detalhe.cotacao} parametros={parametrosEscolha} />
          {String(detalhe.cotacao.etapa_nome ?? detalhe.cotacao.status ?? '').trim() && <i className="tagStatusDetalhe etapaKanban">{String(detalhe.cotacao.etapa_nome ?? detalhe.cotacao.status)}</i>}
          {(detalhe.cotacao.numeros_nfe || detalhe.cotacao.numero_nfe_faturada || Number(detalhe.cotacao.total_nfes ?? 0) > 0 || detalhe.cotacao.faturado_em) && <i className="tagStatusDetalhe faturado">Faturado</i>}
          {detalhe.cotacao.lote_fluxo_logistico && <i className="tagStatusDetalhe fluxoLogistico">Fluxo {String(detalhe.cotacao.lote_fluxo_logistico)}</i>}
          {Number(detalhe.cotacao.total_outras_cotacoes ?? detalhe.outrasCotacoes?.length ?? 0) > 0 && <i className="tagStatusDetalhe outrasCotacoes">Outras cotações do pedido</i>}
        </div>
      </header>
      <ComparativoFases cotacao={detalhe.cotacao} transportadoras={detalhe.transportadoras} />
      <ResumoInicialCotacao cotacao={detalhe.cotacao} />
      {mensagemLink && (
        <div className="sucesso linkGeradoPainel">
          <span>{mensagemLink}</span>
          {mensagemLink.startsWith('Novo link gerado: ') && (
            <>
              <button className="ghost" onClick={() => copiarLink(mensagemLink.replace('Novo link gerado: ', ''))}>Copiar link</button>
              <button className="ghost" onClick={() => window.open(mensagemLink.replace('Novo link gerado: ', ''), '_blank')}>Visualizar link</button>
            </>
          )}
        </div>
      )}
      {erroLink && <div className="alerta">{erroLink}</div>}
      <nav className="abasCotacao">
        {[
          { id: 'VENDAS', nome: 'Vendas' },
          { id: 'AUTOMATICA', nome: 'Cotação Aut.' },
          { id: 'TRANSPORTADORA', nome: 'Cotação Trasp.' },
          { id: 'APROVADA', nome: 'Transp. Escolhida' },
          { id: 'CTE', nome: 'CT-e' }
        ].map((item) => <button key={item.id} className={aba === item.id ? 'active' : ''} onClick={() => setAba(item.id)}>{item.nome}</button>)}
      </nav>
      {aba === 'VENDAS' && <AbaCampos titulo="Vendas" cotacao={detalhe.cotacao} campos={['origem_comercial', 'vendedor_nome', 'data_documento', 'transportadora_pedido_nome', 'valor_frete_pedido', 'prazo_pedido_dias', 'valor_mercadoria', 'nome_destinatario', 'cidade_destino', 'uf_destino']} />}
      {aba === 'AUTOMATICA' && <AbaTransportadoras titulo="Cotação Automática" cotacao={detalhe.cotacao} itens={detalhe.itens ?? []} transportadoras={detalhe.transportadoras.filter((item: any) => ehCotacaoAutomatica(item))} pode={pode} copiarLink={copiarLink} acao={acaoTransportadora} editarValorManual={async () => undefined} registrarObservacaoTimeline={async () => undefined} removerTransportadora={removerTransportadoraDetalhe} bloqueioEscolha={obterBloqueioEscolha} escolhaBloqueada={String(detalhe.cotacao.status ?? '').toUpperCase() === 'CTE_EMITIDO' || String(detalhe.cotacao.etapa_codigo ?? '').toUpperCase() === 'CTE_EMITIDO'} />}
      {aba === 'TRANSPORTADORA' && (
        <>
          <div className="abaAcaoInline">
            <button className="ghost" onClick={() => setSeletorTransportadoraAberto(true)}>+ Vincular transportadora</button>
          </div>
          <AbaTransportadoras titulo="Cotação Transportadora" cotacao={detalhe.cotacao} itens={detalhe.itens ?? []} transportadoras={consolidarCotacoesTransportadora(detalhe.cotacao, detalhe.transportadoras.filter((item: any) => ehCotacaoTransportadora(item)))} pode={pode} copiarLink={copiarLink} acao={acaoTransportadora} editarValorManual={editarValorManualDetalhe} registrarObservacaoTimeline={registrarObservacaoTimelineDetalhe} removerTransportadora={removerTransportadoraDetalhe} bloqueioEscolha={obterBloqueioEscolha} escolhaBloqueada={String(detalhe.cotacao.status ?? '').toUpperCase() === 'CTE_EMITIDO' || String(detalhe.cotacao.etapa_codigo ?? '').toUpperCase() === 'CTE_EMITIDO'} />
        </>
      )}
      {aba === 'APROVADA' && <AbaCampos titulo="Transportadora Escolhida" cotacao={detalhe.cotacao} campos={['transportadora_escolhida', 'valor_frete_final', 'prazo_final_dias', 'motivo_escolha_transportadora_descricao', 'escolhido_em', 'observacao_analista']} />}
      {aba === 'CTE' && <AbaCampos titulo="CT-e" cotacao={detalhe.cotacao} campos={['transportadora_cte_nome', 'numeros_cte', 'valor_frete_cte_total', 'ultimo_cte_em']} />}
      <DetalhamentoCompletoCotacao cotacao={detalhe.cotacao} itens={detalhe.itens} notasFiscais={detalhe.notasFiscais ?? []} ctes={detalhe.ctes ?? []} outrasCotacoes={detalhe.outrasCotacoes ?? []} />
      <SeletorTransportadoraModal
        aberto={seletorTransportadoraAberto}
        titulo="Vincular transportadora"
        transportadoras={transportadorasCadastro}
        idsBloqueados={detalhe.transportadoras.map((item: RegistroGenerico) => item.transportadora_id ?? item.id)}
        sugestaoId={transportadorasCadastro.find((item) => String(item.codigo_interno ?? '') === String(detalhe.cotacao.transportadora_pedido_codigo ?? ''))?.id}
        erro={erroSeletorTransportadora}
        aoSelecionar={vincularTransportadoraDetalhe}
        aoFechar={() => {
          setSeletorTransportadoraAberto(false);
          setErroSeletorTransportadora('');
        }}
      />
      <ModalConfirmacaoEscolha
        aberto={Boolean(transportadoraConfirmacao)}
        transportadora={transportadoraConfirmacao}
        mensagem={checklistTrocaTransportadora ? 'Esta cotação já possui transportadora escolhida e faturamento. Confirme somente após revisar o checklist operacional.' : undefined}
        checklist={checklistTrocaTransportadora}
        erro={erroEscolhaModal}
        aoCancelar={() => {
          setTransportadoraConfirmacao(null);
          setErroEscolhaModal('');
        }}
        aoConfirmar={() => transportadoraConfirmacao ? confirmarEscolhaTransportadora(transportadoraConfirmacao).catch((error) => setErroEscolhaModal(error instanceof Error ? error.message : 'Falha ao escolher transportadora.')) : undefined}
      />
      <ModalSelecaoMotivoEscolha
        aberto={Boolean(transportadoraMotivo)}
        transportadora={transportadoraMotivo}
        motivos={motivosEscolha}
        aoCancelar={() => setTransportadoraMotivo(null)}
        aoSelecionar={(motivo) => {
          const transportadora = transportadoraMotivo;
          setMotivoEscolhaManual(motivo);
          setErroEscolhaModal('');
          setTransportadoraMotivo(null);
          setTransportadoraConfirmacao(transportadora);
        }}
      />
    </section>
  );
}

function TabelaDocumentosFiscais({ titulo, dados, colunas }: { titulo: string; dados: RegistroGenerico[]; colunas: string[] }) {
  return (
    <div className="itensCotacaoPainel">
      <span>{titulo}</span>
      <ExportarExcel nome={titulo} linhas={dados} colunas={colunas.map(chave=>({chave,titulo:rotuloCampo(chave)}))}/>
      {dados.length === 0 ? (
        <p>Nenhum documento fiscal vinculado.</p>
      ) : (
        <div className="tabelaWrap">
          <table>
            <thead>
              <tr>{colunas.map((coluna) => <th key={coluna}>{rotuloCampo(coluna)}</th>)}</tr>
            </thead>
            <tbody>
              {dados.map((item, indice) => (
                <tr key={indice}>
                  {colunas.map((coluna) => <td key={coluna}>{renderizarValorCampo(coluna, item[coluna])}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function PodioCotacao({ transportadoras, totalNota }: { transportadoras: RegistroGenerico[]; totalNota: unknown }) {
  const top = [...transportadoras]
    .filter((transportadora) => Number(transportadora.valor_frete ?? 0) > 0)
    .sort(compararValorFreteRanking)
    .slice(0, 3);

  if (!top.length) {
    return null;
  }

  return (
    <section className="podioCotacao">
      {top.map((transportadora, indice) => (
        <article className={indice === 0 ? 'ouro' : indice === 1 ? 'prata' : 'bronze'} key={`${String(transportadora.id ?? transportadora.transportadora_id ?? transportadora.nome_fantasia ?? 'transportadora')}-${String(transportadora.origem_cotacao ?? indice)}-${indice}`}>
          <small>{indice === 0 ? '1º lugar · melhor oferta' : `${indice + 1}º lugar`}</small>
          <strong>{String(transportadora.nome_fantasia)}</strong>
          <span>{formatarFreteComPercentualNota(transportadora.valor_frete, totalNota)}</span>
          <ComposicaoRedespacho item={transportadora} modo="compacto" />
          <em>{Number(transportadora.diferenca_percentual ?? 0) === 0 ? 'Vencendo agora' : `+${String(transportadora.diferenca_percentual)}% acima`}</em>
          <b>{String(transportadora.prazo_dias ?? 0)} dias</b>
        </article>
      ))}
    </section>
  );
}

function PreviewTransportadora({ cotacao, itens }: { cotacao: RegistroGenerico; itens: RegistroGenerico[] }) {
  const [aberto, setAberto] = useState(false);
  const cubagemTotal = calcularCubagemTotal(cotacao, itens);
  const campos = [
    ['Documento', cotacao.numero_documento],
    ['CNPJ Remetente', cotacao.cnpj_remetente ?? '-'],
    ['Cidade Coleta', cotacao.loja_origem ?? '-'],
    ['CNPJ Destinatário', cotacao.documento_destinatario],
    ['Nome Destinatário', cotacao.nome_destinatario],
    ['Endereço Destinatário', cotacao.endereco_destinatario],
    ['CEP', cotacao.cep_destino],
    ['Destino', cotacao.cidade_destino],
    ['UF', cotacao.uf_destino],
    ['Destino Zona Rural?', cotacao.destino_zona_rural],
    ['Dest. Pessoa física', cotacao.destinatario_pessoa_fisica],
    ['Valor Da Mercadoria', formatarMoeda(cotacao.valor_mercadoria ?? 0)],
    ['Peso Real', formatarNumero(cotacao.peso_real ?? 0, 2)],
    ['Volumes Total', formatarNumero(cotacao.volumes_total ?? 0, 2)],
    ['Cubagem Total', formatarNumero(cubagemTotal, 4)],
    ['Total do Frete', formatarMoeda(cotacao.valor_solicitado ?? 0)],
    ['% Tabela sobre o Total', formatarPercentual(cotacao.percentual_sobre_nf ?? 0)]
  ];

  return (
    <div className="previewBloco">
      <button className="ghost" onClick={() => setAberto(!aberto)}>Ver tela enviada para transportadora</button>
      {aberto && (
        <section className="previewTransportadora">
          <h3>Visualização interna do resumo enviado</h3>
          <table>
            <tbody>
              {campos.map(([rotulo, valor]) => (
                <tr key={String(rotulo)}>
                  <th>{String(rotulo)}</th>
                  <td>{String(valor ?? '-')}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="tabelaWrap">
            <table>
              <thead>
                <tr>
                  <th>Código</th>
                  <th>Descrição</th>
                  <th>Quantidade</th>
                  <th>Cubagem</th>
                  <th>Largura</th>
                  <th>Altura</th>
                  <th>Comprimento</th>
                  <th>Peso</th>
                </tr>
              </thead>
              <tbody>
                {itens.map((item, indice) => (
                  <tr key={indice}>
                    <td>{String(item.codigo_item ?? '-')}</td>
                    <td>{String(item.descricao_item ?? '-')}</td>
                    <td>{String(item.quantidade ?? '-')}</td>
                    <td>{formatarNumero(item.cubagem_item ?? item.cubagem_por_item ?? item.cubagem ?? 0, 4)}</td>
                    <td>{String(item.largura ?? '-')}</td>
                    <td>{String(item.altura ?? '-')}</td>
                    <td>{String(item.comprimento ?? '-')}</td>
                    <td>{String(item.peso_item ?? '-')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

const nomesModulosPermissao: Record<string, string> = {
  BUSINESS_INTELLIGENCE: 'Business Intelligence',
  COTACAO_FRETE: 'Cotação de Frete',
  CADASTRO_PRODUTO_CENTRAL: 'Cadastro Centralizado',
  FROTA: 'Frota',
  KM_MOBILE: 'KM - Mobile',
  LOGISTICA: 'Logística',
  PUBLICO_TRANSPORTADORA: 'Transportadora',
  ADMINISTRACAO: 'Administração',
  SISTEMA: 'Sistema'
};

function moduloPermissao(item: RegistroGenerico) {
  const tipo = String(item.tipo ?? '').toUpperCase();
  const codigo = String(item.codigo ?? '').toUpperCase();
  const moduloCodigo = String(item.modulo_codigo ?? '').toUpperCase();
  if (tipo === 'MODULO') return codigo || 'SISTEMA';
  if (moduloCodigo) return moduloCodigo;
  if (codigo.startsWith('BI_') || codigo.includes('BUSINESS_INTELLIGENCE')) return 'BUSINESS_INTELLIGENCE';
  if (codigo.startsWith('PIM_') || codigo.includes('PRODUTO_CENTRAL') || codigo.includes('_PIM')) return 'CADASTRO_PRODUTO_CENTRAL';
  if (codigo.startsWith('FROTA_')) return 'FROTA';
  if (codigo.startsWith('LOGISTICA_')) return 'LOGISTICA';
  if (codigo.includes('COTACAO') || codigo.includes('FRETE') || codigo.includes('TRANSPORTADORA')) return 'COTACAO_FRETE';
  if (codigo.includes('USUARIO') || codigo.includes('PERFIL') || codigo.includes('EMPRESA') || codigo.includes('AUDITORIA') || codigo.includes('EMAIL')) return 'ADMINISTRACAO';
  return 'SISTEMA';
}

function MatrizPermissoes({ moduloInicial = 'BUSINESS_INTELLIGENCE' }: { moduloInicial?: string } = {}) {
  const [perfis, setPerfis] = useState<RegistroGenerico[]>([]);
  const [perfilId, setPerfilId] = useState<number>(0);
  const [permissoes, setPermissoes] = useState<RegistroGenerico[]>([]);
  const [abaModulo, setAbaModulo] = useState(moduloInicial);
  const [mensagem, setMensagem] = useState('');

  const permissoesPorModulo = useMemo(() => {
    const grupos = new Map<string, RegistroGenerico[]>();
    permissoes.forEach((permissao) => {
      const modulo = moduloPermissao(permissao);
      grupos.set(modulo, [...(grupos.get(modulo) ?? []), permissao]);
    });
    return Array.from(grupos.entries())
      .map(([codigo, itens]) => ({
        codigo,
        nome: nomesModulosPermissao[codigo] ?? codigo.replace(/_/g, ' '),
        itens: itens.sort((a, b) => {
          const pesoTipo = (tipo: unknown) => String(tipo).toUpperCase() === 'MODULO' ? 0 : String(tipo).toUpperCase() === 'MENU' ? 1 : 2;
          const peso = pesoTipo(a.tipo) - pesoTipo(b.tipo);
          if (peso !== 0) return peso;
          return String(a.nome ?? '').localeCompare(String(b.nome ?? ''), 'pt-BR', { numeric: true });
        })
      }))
      .sort((a, b) => {
        const ordem = ['BUSINESS_INTELLIGENCE', 'COTACAO_FRETE', 'PUBLICO_TRANSPORTADORA', 'LOGISTICA', 'FROTA', 'KM_MOBILE', 'CADASTRO_PRODUTO_CENTRAL', 'ADMINISTRACAO', 'SISTEMA'];
        return (ordem.indexOf(a.codigo) === -1 ? 999 : ordem.indexOf(a.codigo)) - (ordem.indexOf(b.codigo) === -1 ? 999 : ordem.indexOf(b.codigo));
      });
  }, [permissoes]);

  const permissoesAba = permissoesPorModulo.find((grupo) => grupo.codigo === abaModulo)?.itens ?? permissoesPorModulo[0]?.itens ?? [];

  useEffect(() => {
    listarPerfis().then((dados: any) => {
      setPerfis(dados);
      setPerfilId(Number(dados[0]?.id ?? 0));
    });
  }, []);

  useEffect(() => {
    if (perfilId) {
      listarPermissoesPerfil(perfilId).then(setPermissoes);
    }
  }, [perfilId]);

  useEffect(() => {
    if (permissoesPorModulo.length && !permissoesPorModulo.some((grupo) => grupo.codigo === abaModulo)) {
      setAbaModulo(permissoesPorModulo[0].codigo);
    }
  }, [permissoesPorModulo, abaModulo]);

  async function salvar() {
    const itens = permissoes
      .filter((item: any) => item.permitido)
      .map((item: any) => ({ tipo: String(item.tipo), referencia_id: Number(item.referencia_id) }));
    await salvarPermissoesPerfil(perfilId, itens);
    setMensagem('Permissões salvas.');
  }

  return (
    <section className="painelTabela">
      <header>
        <div>
          <span>Direitos de acesso</span>
          <h2>Permissões</h2>
          <p>Controle por perfil/setor organizado por módulo, menu e ação.</p>
        </div>
        <select value={perfilId} onChange={(evento) => setPerfilId(Number(evento.target.value))}>
          {perfis.map((perfil) => <option key={String(perfil.id)} value={Number(perfil.id)}>{String(perfil.nome)}</option>)}
        </select>
      </header>
      {mensagem && <div className="sucesso">{mensagem}</div>}
      <div className="permissoesAbas" role="tablist" aria-label="Módulos de permissões">
        {permissoesPorModulo.map((grupo) => (
          <button
            key={grupo.codigo}
            className={abaModulo === grupo.codigo ? 'active' : ''}
            type="button"
            onClick={() => setAbaModulo(grupo.codigo)}
          >
            <span>{grupo.nome}</span>
            <small>{grupo.itens.length}</small>
          </button>
        ))}
      </div>
      <div className="permissoesGrid">
        {permissoesAba.map((permissao) => (
          <label className={`permissao${String(permissao.tipo).toLowerCase()}`} key={`${String(permissao.tipo)}-${String(permissao.referencia_id)}`}>
            <input
              type="checkbox"
              checked={Boolean(permissao.permitido)}
              onChange={(evento) => {
                setPermissoes((atuais) => atuais.map((item) => (
                  String(item.tipo) === String(permissao.tipo) && Number(item.referencia_id) === Number(permissao.referencia_id)
                    ? { ...item, permitido: evento.target.checked }
                    : item
                )));
              }}
            />
            <strong>{String(permissao.nome)}</strong>
            <small>{String(permissao.tipo)} · {String(permissao.codigo)}</small>
          </label>
        ))}
      </div>
      <div className="rodapeAcoes">
        <button className="primary" onClick={salvar}>Salvar permissoes</button>
      </div>
    </section>
  );
}

function PortalTransportadora() {
  const [transportadora, setTransportadora] = useState<RegistroGenerico | null>(null);
  const [cotacoes, setCotacoes] = useState<RegistroGenerico[]>([]);
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [carregando, setCarregando] = useState(true);
  const [enviando, setEnviando] = useState(false);
  const [identidade, setIdentidade] = useState<RegistroGenerico>({});
  const [filtroPedido, setFiltroPedido] = useState('');
  const [filtroCidade, setFiltroCidade] = useState('');
  const [filtroUf, setFiltroUf] = useState('');
  const [cotacaoAberta, setCotacaoAberta] = useState<RegistroGenerico | null>(null);
  const [detalheCotacao, setDetalheCotacao] = useState<{ resumo: RegistroGenerico; itens: RegistroGenerico[] } | null>(null);
  const [valorFrete, setValorFrete] = useState('');
  const [prazoDias, setPrazoDias] = useState('');
  const [numeroCotacao, setNumeroCotacao] = useState('');
  const [observacao, setObservacao] = useState('');
  const [erroCotacao, setErroCotacao] = useState('');
  const [carregandoCotacao, setCarregandoCotacao] = useState(false);
  const [enviandoCotacao, setEnviandoCotacao] = useState(false);

  async function carregarCotacoes() {
    const dados = await listarCotacoesPortalTransportadora();
    setCotacoes(dados);
  }

  useEffect(() => {
    buscarIdentidadePortalTransportadora().then(setIdentidade).catch(() => undefined);
    const token = localStorage.getItem('controlSHubTransportadoraToken');
    if (!token) {
      setCarregando(false);
      return;
    }
    Promise.all([obterSessaoPortalTransportadora(), listarCotacoesPortalTransportadora()])
      .then(([sessao, lista]) => {
        setTransportadora(sessao.transportadora);
        setCotacoes(lista);
      })
      .catch(() => localStorage.removeItem('controlSHubTransportadoraToken'))
      .finally(() => setCarregando(false));
  }, []);

  useEffect(() => {
    if (!transportadora) return;
    const atualizar = () => carregarCotacoes().catch(() => undefined);
    const intervalo = window.setInterval(atualizar, 60000);
    window.addEventListener('focus', atualizar);
    return () => {
      window.clearInterval(intervalo);
      window.removeEventListener('focus', atualizar);
    };
  }, [transportadora]);

  async function entrarPortal(evento: FormEvent) {
    evento.preventDefault();
    setErro('');
    setEnviando(true);
    try {
      const retorno = await entrarPortalTransportadora(email.trim(), senha);
      localStorage.setItem('controlSHubTransportadoraToken', retorno.token);
      setTransportadora(retorno.transportadora);
      setCotacoes(await listarCotacoesPortalTransportadora());
      setSenha('');
    } catch (error) {
      setErro(error instanceof Error ? error.message : 'Não foi possível acessar o portal.');
    } finally {
      setEnviando(false);
    }
  }

  function sairPortal() {
    localStorage.removeItem('controlSHubTransportadoraToken');
    setTransportadora(null);
    setCotacoes([]);
    setEmail('');
  }

  function obterTokenCotacao(item: RegistroGenerico) {
    const caminho = new URL(String(item.url_publica), window.location.origin).pathname;
    return decodeURIComponent(caminho.split('/').filter(Boolean).pop() ?? '');
  }

  async function abrirCotacao(item: RegistroGenerico) {
    if (String(item.situacao) !== 'PENDENTE' || !item.url_publica) return;
    setCotacaoAberta(item);
    setDetalheCotacao(null);
    setValorFrete('');
    setPrazoDias('');
    setNumeroCotacao('');
    setObservacao('');
    setErroCotacao('');
    setCarregandoCotacao(true);
    try {
      setDetalheCotacao(await buscarCotacaoPublica(obterTokenCotacao(item)));
    } catch (error) {
      setErroCotacao(error instanceof Error ? error.message : 'Não foi possível abrir esta cotação.');
    } finally {
      setCarregandoCotacao(false);
    }
  }

  async function enviarCotacaoPortal(evento: FormEvent) {
    evento.preventDefault();
    if (!cotacaoAberta) return;
    setErroCotacao('');
    const valor = interpretarMoedaBrasileira(valorFrete);
    const prazo = normalizarPrazoDiasTela(prazoDias);
    if (!Number.isFinite(valor) || valor <= 0) {
      setErroCotacao('Informe um valor de frete válido.');
      return;
    }
    if (Number.isNaN(prazo)) {
      setErroCotacao('Informe um prazo entre 0 e 999 dias.');
      return;
    }
    setEnviandoCotacao(true);
    try {
      await responderCotacaoPublica(obterTokenCotacao(cotacaoAberta), valor, observacao, prazo, numeroCotacao.trim() || null);
      setCotacaoAberta(null);
      setDetalheCotacao(null);
      await carregarCotacoes();
    } catch (error) {
      setErroCotacao(error instanceof Error ? error.message : 'Falha ao enviar a cotação.');
    } finally {
      setEnviandoCotacao(false);
    }
  }

  if (carregando) {
    return <main className="portalTransportadora"><div className="portalTransportadoraLoading"><RefreshCw className="girando" /> Carregando portal...</div></main>;
  }

  if (!transportadora) {
    return (
      <main className="portalTransportadora portalLogin" style={identidade.fundo ? { backgroundImage: `linear-gradient(120deg, rgba(6, 23, 38, .96), rgba(8, 55, 48, .88)), url(${String(identidade.fundo)})` } : undefined}>
        <section className="portalLoginPainel">
          <div className="portalMarca"><img src={String(identidade.logo ?? '/brand/logo-monvizo-m-transparente.png')} alt={String(identidade.nome ?? 'Monvizo')} /><div><span>{String(identidade.nome ?? 'MONVIZO')}</span><strong>Portal da Transportadora</strong></div></div>
          <div className="portalLoginTexto">
            <small>ACESSO EXCLUSIVO</small>
            <h1>Suas cotações em um só lugar</h1>
            <p>Consulte solicitações pendentes e envie suas propostas com rapidez e segurança.</p>
          </div>
          <form onSubmit={entrarPortal}>
            <label>E-mail<input type="email" autoComplete="username" value={email} onChange={(evento) => setEmail(evento.target.value)} required /></label>
            <label>Senha<input type="password" autoComplete="current-password" value={senha} onChange={(evento) => setSenha(evento.target.value)} required /></label>
            {erro && <div className="alerta">{erro}</div>}
            <button className="primary" disabled={enviando}>{enviando ? 'Entrando...' : 'Entrar no portal'}</button>
          </form>
          <small className="portalAjuda">O acesso é fornecido pela equipe responsável pelas cotações.</small>
        </section>
      </main>
    );
  }

  const ufsDisponiveis = [...new Set(cotacoes.map((item) => String(item.uf_destino ?? '').trim().toUpperCase()).filter(Boolean))].sort();
  const cotacoesFiltradas = cotacoes.filter((item) => {
    const pedido = String(item.numero_pedido ?? item.numero_documento ?? '').toLowerCase();
    const cidade = String(item.cidade_destino ?? '').toLowerCase();
    const uf = String(item.uf_destino ?? '').toUpperCase();
    return (!filtroPedido.trim() || pedido.includes(filtroPedido.trim().toLowerCase()))
      && (!filtroCidade.trim() || cidade.includes(filtroCidade.trim().toLowerCase()))
      && (!filtroUf || uf === filtroUf);
  });
  const pendentesTotal = cotacoes.filter((item) => String(item.situacao) === 'PENDENTE');
  const pendentes = cotacoesFiltradas.filter((item) => String(item.situacao) === 'PENDENTE');
  const expiradas = cotacoesFiltradas.filter((item) => String(item.situacao) === 'EXPIRADA');
  const resumoModal = detalheCotacao?.resumo ?? {};
  const cubagemModal = detalheCotacao ? calcularCubagemTotal(resumoModal, detalheCotacao.itens) : 0;
  const camposModal = detalheCotacao ? [
    ['Tipo do documento', resumoModal.tipo_documento],
    ['Documento', resumoModal.numero_documento],
    ['Cotação', resumoModal.codigo_chave],
    ['Emitente', resumoModal.empresa_nome_exibido ?? resumoModal.empresa_nome],
    ['CNPJ emitente', resumoModal.cnpj_emitente ?? '-'],
    ['Endereço coleta', resumoModal.endereco_coleta ?? resumoModal.loja_origem ?? '-'],
    ['CEP coleta', resumoModal.cep_coleta ?? '-'],
    ['Cidade coleta', resumoModal.cidade_coleta ?? '-'],
    ['UF coleta', resumoModal.uf_coleta ?? '-'],
    ['Destinatário', resumoModal.nome_destinatario],
    ['CNPJ destinatário', resumoModal.documento_destinatario ?? '-'],
    ['Endereço destinatário', resumoModal.endereco_destinatario ?? '-'],
    ['CEP destinatário', resumoModal.cep_destino ?? '-'],
    ['Cidade destinatário', resumoModal.cidade_destino ?? '-'],
    ['UF destino', resumoModal.uf_destino ?? '-'],
    ['Pessoa física', resumoModal.destinatario_pessoa_fisica ? 'Sim' : 'Não'],
    ['Valor da mercadoria', formatarMoeda(resumoModal.valor_mercadoria ?? 0)],
    ...(resumoModal.apresenta_peso === false ? [] : [['Peso real', `${formatarNumero(resumoModal.peso_real ?? 0, 2)} kg`]]),
    ['Volumes', resumoModal.volumes_total ?? 0],
    ...(resumoModal.apresenta_cubagem === false ? [] : [['Cubagem total', `${formatarNumero(cubagemModal, 4)} m³`]]),
    ...(resumoModal.recebe_prazo_solicitado === false ? [] : [['Prazo da venda', `${String(resumoModal.prazo_informado_venda_dias ?? resumoModal.prazo_pedido_dias ?? 0)} dias`]]),
    ...(resumoModal.possui_deducao_redespacho ? [
      ['Cotação automática integral', formatarMoeda(resumoModal.valor_tabela_transportadora ?? 0)],
      ['Redespacho', formatarMoeda(resumoModal.valor_redespacho ?? 0)],
      ['Valor base da cotação', formatarMoeda(resumoModal.valor_base_transportadora ?? 0)]
    ] : [])
  ] : [];
  return (
    <main className="portalTransportadora portalFila">
      <header className="portalTopo">
        <div className="portalMarca"><img src={String(identidade.logo ?? '/brand/logo-monvizo-m-transparente.png')} alt={String(identidade.nome ?? 'Monvizo')} /><div><span>Portal da Transportadora</span><strong>{String(transportadora.nome)}</strong></div></div>
        <div className="portalUsuario"><span>{String(transportadora.email)}</span><button className="ghost" onClick={sairPortal}><LogOut size={16} /> Sair</button></div>
      </header>
      <section className="portalConteudo">
        <div className="portalBoasVindas">
          <div><small>COTAÇÕES DISPONÍVEIS</small><h1>Olá, {String(transportadora.nome)}</h1><p>Preencha as propostas pendentes. A lista é atualizada automaticamente.</p></div>
          <div className="portalIndicador"><strong>{pendentesTotal.length}</strong><span>{pendentesTotal.length === 1 ? 'cotação aguardando' : 'cotações aguardando'}</span></div>
        </div>

        <div className="portalFiltros">
          <label>Pedido<input placeholder="Código do pedido" value={filtroPedido} onChange={(evento) => setFiltroPedido(evento.target.value)} /></label>
          <label>Cidade<input placeholder="Cidade de destino" value={filtroCidade} onChange={(evento) => setFiltroCidade(evento.target.value)} /></label>
          <label>UF<select value={filtroUf} onChange={(evento) => setFiltroUf(evento.target.value)}><option value="">Todas</option>{ufsDisponiveis.map((uf) => <option key={uf} value={uf}>{uf}</option>)}</select></label>
          {(filtroPedido || filtroCidade || filtroUf) && <button className="ghost" onClick={() => { setFiltroPedido(''); setFiltroCidade(''); setFiltroUf(''); }}>Limpar filtros</button>}
        </div>

        <section className="portalSecao">
          <header><div><h2>Pendentes</h2><p>Solicitações disponíveis para resposta.</p></div><button className="ghost" onClick={() => carregarCotacoes()}><RefreshCw size={16} /> Atualizar</button></header>
          <div className="portalCotacoesGrade">
            {pendentes.map((item) => (
              <article className="portalCotacaoCard" key={String(item.token_id)}>
                <div className="portalCotacaoStatus"><span>Pendente</span><small>até {formatarDataHoraBrasileira(item.expira_em)}</small></div>
                <h3>Pedido {String(item.numero_pedido ?? item.numero_documento)}</h3>
                <p>{String(item.nome_destinatario ?? '-')}</p>
                <div className="portalCotacaoDestino"><strong>{String(item.cidade_destino ?? '-')} / {String(item.uf_destino ?? '-')}</strong><span>{formatarNumero(item.cubagem_total ?? 0, 4)} m³ · {formatarNumero(item.peso_real ?? 0, 2)} kg</span></div>
                <div className="portalCotacaoResumo"><span>Valor da mercadoria</span><strong>{formatarMoeda(item.valor_mercadoria ?? 0)}</strong></div>
                <button className="primary" onClick={() => abrirCotacao(item)}>Preencher cotação</button>
              </article>
            ))}
            {pendentes.length === 0 && <div className="portalVazio"><ShieldCheck size={34} /><strong>Tudo em dia</strong><p>Não há cotações aguardando preenchimento.</p></div>}
          </div>
        </section>

        {expiradas.length > 0 && <section className="portalSecao portalExpiradas">
          <header><div><h2>Expiradas</h2><p>Solicitações cujo prazo de resposta terminou.</p></div></header>
          <div className="portalCotacoesGrade">
            {expiradas.map((item) => <article className="portalCotacaoCard expirada" key={String(item.token_id)}><div className="portalCotacaoStatus"><span>Expirada</span><small>{formatarDataHoraBrasileira(item.expira_em)}</small></div><h3>Pedido {String(item.numero_pedido ?? item.numero_documento)}</h3><p>{String(item.nome_destinatario ?? '-')}</p><div className="portalCotacaoDestino"><strong>{String(item.cidade_destino ?? '-')} / {String(item.uf_destino ?? '-')}</strong></div></article>)}
          </div>
        </section>}
      </section>
      {cotacaoAberta && (
        <div className="portalModalFundo" onMouseDown={(evento) => { if (evento.target === evento.currentTarget && !enviandoCotacao) setCotacaoAberta(null); }}>
          <section className="portalModalCotacao" role="dialog" aria-modal="true" aria-label="Preencher cotação">
            <header><div><small>PROPOSTA DE FRETE</small><h2>Pedido {String(cotacaoAberta.numero_pedido ?? cotacaoAberta.numero_documento)}</h2><p>{String(cotacaoAberta.nome_destinatario ?? '-')} · {String(cotacaoAberta.cidade_destino ?? '-')} / {String(cotacaoAberta.uf_destino ?? '-')}</p></div><button className="ghost" type="button" onClick={() => setCotacaoAberta(null)} disabled={enviandoCotacao}>Fechar</button></header>
            {carregandoCotacao && <div className="portalModalCarregando"><RefreshCw className="girando" /> Carregando dados...</div>}
            {erroCotacao && <div className="alerta">{erroCotacao}</div>}
            {detalheCotacao && (
              <form onSubmit={enviarCotacaoPortal}>
                <div className="portalModalIdentidade">
                  <img src={String(resumoModal.empresa_logo ?? identidade.logo ?? '/brand/logo-monvizo-m-transparente.png')} alt={String(resumoModal.empresa_nome_exibido ?? identidade.nome ?? 'Empresa')} />
                  <strong>{String(resumoModal.empresa_nome_exibido ?? resumoModal.empresa_nome ?? identidade.nome ?? 'Empresa')}</strong>
                  <span>Cotação de frete</span>
                </div>
                <div className="portalModalDestaque"><div><span>TRANSPORTADORA</span><strong>{String(resumoModal.transportadora_nome ?? transportadora.nome)}</strong></div><p>Documento {String(resumoModal.numero_documento ?? '-')} · Chave {String(resumoModal.codigo_chave ?? '-')}</p></div>
                <div className="portalModalDados">
                  {camposModal.map(([rotulo, valor]) => <article key={String(rotulo)}><span>{String(rotulo)}</span><strong>{String(valor ?? '-')}</strong></article>)}
                </div>
                {resumoModal.apresenta_lista_produtos !== false && detalheCotacao.itens.length > 0 && <div className="portalModalProdutos"><h3>Produtos da cotação</h3><div className="tabelaWrap"><table><thead><tr><th>Código</th><th>Descrição</th><th>Qtd.</th><th>Cubagem</th><th>Largura</th><th>Altura</th><th>Comprimento</th><th>Peso</th></tr></thead><tbody>{detalheCotacao.itens.map((item, indice) => <tr key={`${String(item.codigo_item ?? '')}-${indice}`}><td>{String(item.codigo_item ?? '-')}</td><td>{String(item.descricao_item ?? '-')}</td><td>{formatarNumero(item.quantidade ?? 0, 2)}</td><td>{formatarNumero(item.cubagem_item ?? item.cubagem_por_item ?? item.cubagem ?? 0, 4)}</td><td>{String(item.largura ?? '-')}</td><td>{String(item.altura ?? '-')}</td><td>{String(item.comprimento ?? '-')}</td><td>{formatarNumero(item.peso_item ?? 0, 2)}</td></tr>)}</tbody></table></div></div>}
                <div className="portalModalCampos portalModalResposta">
                  <label>Valor do frete (R$)<input autoFocus inputMode="decimal" placeholder="0,00" value={valorFrete} onChange={(evento) => setValorFrete(evento.target.value)} required /></label>
                  {detalheCotacao.resumo.exige_prazo_resposta !== false && <label>Prazo em dias<input type="number" min="0" max="999" value={prazoDias} onChange={(evento) => setPrazoDias(evento.target.value)} required={Boolean(detalheCotacao.resumo.prazo_resposta_obrigatorio)} /></label>}
                  {Boolean(detalheCotacao.resumo.solicita_numero_cotacao) && <label>Número da cotação<input value={numeroCotacao} onChange={(evento) => setNumeroCotacao(evento.target.value)} /></label>}
                  <label className="campoLargo">Observação<textarea rows={3} value={observacao} onChange={(evento) => setObservacao(evento.target.value)} /></label>
                </div>
                <div className="portalModalAcoes"><button type="button" className="ghost" onClick={() => window.open(String(cotacaoAberta.url_publica), '_blank', 'noopener,noreferrer')}>Ver no link</button><button type="button" className="ghost" onClick={() => setCotacaoAberta(null)} disabled={enviandoCotacao}>Cancelar</button><button className="primary" disabled={enviandoCotacao}>{enviandoCotacao ? 'Enviando...' : 'Enviar cotação'}</button></div>
              </form>
            )}
          </section>
        </div>
      )}
    </main>
  );
}

function PaginaPublicaCotacao({ token }: { token: string }) {
  const [dados, setDados] = useState<{ resumo: RegistroGenerico; itens: RegistroGenerico[] } | null>(null);
  const [valorFrete, setValorFrete] = useState('');
  const [prazoDias, setPrazoDias] = useState('');
  const [numeroCotacaoTransportadora, setNumeroCotacaoTransportadora] = useState('');
  const [observacao, setObservacao] = useState('');
  const [mensagem, setMensagem] = useState('');
  const [erro, setErro] = useState('');
  const melhorFrete = Number(dados?.resumo.menor_frete_atual ?? 0);
  const valorInformado = interpretarMoedaBrasileira(valorFrete);
  const diferenca = melhorFrete > 0 && valorInformado > 0 ? ((valorInformado / melhorFrete) - 1) * 100 : 0;
  const valorMercadoriaPublico = Number(dados?.resumo.valor_mercadoria ?? 0);
  const valorTabelaPublico = Number(dados?.resumo.valor_tabela_transportadora ?? 0);
  const percentualTabelaTotal = valorMercadoriaPublico > 0 ? (valorTabelaPublico / valorMercadoriaPublico) * 100 : 0;
  const percentualFreteTotal = valorMercadoriaPublico > 0 && valorInformado > 0 ? (valorInformado / valorMercadoriaPublico) * 100 : 0;

  useEffect(() => {
    buscarCotacaoPublica(token)
      .then(setDados)
      .catch((error) => setErro(error instanceof Error ? error.message : 'Cotação indisponível.'));
  }, [token]);

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    setErro('');
    setMensagem('');

    try {
      if (!Number.isFinite(valorInformado) || valorInformado <= 0) {
        setErro('Informe um valor de frete válido. Exemplo: 1.200,50.');
        return;
      }
      const prazoValidado = normalizarPrazoDiasTela(prazoDias);
      if (Number.isNaN(prazoValidado)) {
        setErro('Informe um prazo em dias entre 0 e 999.');
        return;
      }
      const resposta = await responderCotacaoPublica(token, valorInformado, observacao, prazoValidado, numeroCotacaoTransportadora.trim() || null);
      setMensagem(String((resposta as any).mensagem ?? 'Operação concluída.'));
      if (new URLSearchParams(window.location.search).get('origem') === 'portal' && localStorage.getItem('controlSHubTransportadoraToken')) {
        window.setTimeout(() => { window.location.href = '/portal/transportadora'; }, 1200);
      }
    } catch (error) {
      setErro(error instanceof Error ? error.message : 'Falha ao responder cotação.');
    }
  }

  const resumo = dados?.resumo ?? {};
  const cubagemTotalPublica = calcularCubagemTotal(resumo, dados?.itens ?? []);
  const camposPublicos = [
    ['Tipo do Documento', resumo.tipo_documento],
    ['Documento', resumo.numero_documento],
    ['Cotação', resumo.codigo_chave],
    ['Emitente', resumo.empresa_nome_exibido ?? resumo.empresa_nome],
    ['CNPJ Emitente', resumo.cnpj_emitente ?? '-'],
    ['Endereço Coleta', resumo.endereco_coleta ?? resumo.loja_origem ?? '-'],
    ['CEP', resumo.cep_coleta ?? '-'],
    ['Cidade Coleta', resumo.cidade_coleta ?? '-'],
    ['UF Coleta', resumo.uf_coleta ?? '-'],
    ['Destinatário', resumo.nome_destinatario],
    ['CNPJ Destinatário', resumo.documento_destinatario],
    ['Endereço Destinatário', resumo.endereco_destinatario],
    ['CEP Destinatário', resumo.cep_destino],
    ['Cidade Destinatário', resumo.cidade_destino],
    ['UF', resumo.uf_destino],
    ['Dest. Pessoa Física', resumo.destinatario_pessoa_fisica ? 'Sim' : 'Não'],
    ['Valor da Mercadoria', formatarMoeda(resumo.valor_mercadoria ?? 0)],
    ...(resumo.apresenta_peso === false ? [] : [['Peso Real', resumo.peso_real]]),
    ['Volumes Total', resumo.volumes_total],
    ...(resumo.apresenta_cubagem === false ? [] : [['Cubagem Total', formatarNumero(cubagemTotalPublica, 4)]]),
    ...(resumo.possui_deducao_redespacho ? [
      ['Cotação automática integral', formatarMoeda(resumo.valor_tabela_transportadora ?? 0)],
      ['(-) Redespacho', formatarMoeda(resumo.valor_redespacho ?? 0)],
      ['Valor base para sua cotação', formatarMoeda(resumo.valor_base_transportadora ?? 0)]
    ] : [['Total do Frete', formatarMoeda(valorFrete || resumo.valor_solicitado || 0)]]),
    ...(resumo.recebe_prazo_solicitado === false ? [] : [['Prazo informado na venda', `${String(resumo.prazo_informado_venda_dias ?? resumo.prazo_pedido_dias ?? 0)} dias`]]),
    ['Prazo tabela', `${String(resumo.prazo_tabela_transportadora ?? resumo.menor_prazo_atual ?? 0)} dias`],
    ...(resumo.apresenta_valor_tabela === false || valorTabelaPublico <= 0 ? [] : [
      ['% Tabela sobre o Total', formatarPercentual(percentualTabelaTotal)],
      ['Valor Tabela', formatarMoeda(resumo.valor_tabela_transportadora ?? 0)]
    ]),
    ...(resumo.apresenta_menor_cotacao === false || Number(resumo.menor_frete_atual ?? 0) <= 0 ? [] : [['Menor valor automático atual', formatarMoeda(resumo.menor_frete_atual ?? 0)]])
  ];

  return (
    <main className="publicoCotacao" style={{ backgroundImage: resumo.empresa_fundo ? `linear-gradient(90deg, rgba(4, 8, 14, .90), rgba(5, 20, 17, .76)), url(${String(resumo.empresa_fundo)})` : undefined }}>
      <section className="publicoPainel">
        <header className="publicoCabecalho somenteEmpresa">
          <div>
            <img src={String(resumo.empresa_logo ?? '/brand/logo-s-novo.jpg')} alt="Empresa" />
            <div>
              <span>{String(resumo.empresa_nome_exibido ?? resumo.empresa_nome ?? 'Empresa')}</span>
              <strong>Cotação de frete</strong>
            </div>
          </div>
        </header>
        <section className="publicoHero">
          <small>Cotação de frete</small>
          <h1>{String(resumo.transportadora_nome ?? 'Transportadora')}</h1>
          <p>Documento {String(resumo.numero_documento ?? '-')} · Chave {String(resumo.codigo_chave ?? '-')}</p>
        </section>
        {erro && <div className="alerta">{erro}</div>}
        {mensagem && (
          <section className="publicoFinal">
            <strong>Cotação registrada com sucesso.</strong>
            <p>O link foi revogado e não poderá ser reutilizado. Você pode imprimir este comprovante para controle interno.</p>
            <button className="ghost" onClick={() => window.print()}>Imprimir resumo</button>
          </section>
        )}
        {dados && (
          <>
            <div className="resumoPublico">
              <strong>{String(resumo.transportadora_nome ?? '')}</strong>
              <p>{String(resumo.nome_destinatario ?? '')} - {String(resumo.cidade_destino ?? '')}/{String(resumo.uf_destino ?? '')}</p>
              {(valorTabelaPublico > 0 || Number(resumo.menor_frete_atual ?? 0) > 0) && (
                <p>
                  {valorTabelaPublico > 0 ? `Valor tabela: ${formatarMoeda(resumo.valor_tabela_transportadora ?? 0)}` : ''}
                  {valorTabelaPublico > 0 && Number(resumo.menor_frete_atual ?? 0) > 0 ? ' · ' : ''}
                  {Number(resumo.menor_frete_atual ?? 0) > 0 ? `Menor automático: ${formatarMoeda(resumo.menor_frete_atual ?? 0)}` : ''}
                </p>
              )}
            </div>
            <div className="publicoCampos">
              {camposPublicos.map(([rotulo, valor]) => (
                <article key={String(rotulo)}>
                  <span>{String(rotulo)}</span>
                  <strong>{String(valor ?? '-')}</strong>
                </article>
              ))}
            </div>
            {resumo.apresenta_lista_produtos !== false && <div className="tabelaWrap itensPublicos">
              <table>
                <thead><tr><th>Item</th><th>Descrição</th><th>Quantidade</th><th>Cubagem</th><th>Largura</th><th>Altura</th><th>Comprimento</th><th>Peso</th></tr></thead>
                <tbody>
                  {dados.itens.map((item, indice) => (
                    <tr key={indice}>
                      <td>{String(item.codigo_item ?? '-')}</td>
                      <td>{String(item.descricao_item ?? '-')}</td>
                      <td>{String(item.quantidade ?? '-')}</td>
                      <td>{formatarNumero(item.cubagem_item ?? item.cubagem_por_item ?? item.cubagem ?? 0, 4)}</td>
                      <td>{String(item.largura ?? '-')}</td>
                      <td>{String(item.altura ?? '-')}</td>
                      <td>{String(item.comprimento ?? '-')}</td>
                      <td>{String(item.peso_item ?? '-')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>}
            <form className="formPublico" onSubmit={enviar}>
              <label>
                Valor do frete
                <input value={valorFrete} onChange={(evento) => setValorFrete(evento.target.value)} placeholder="0,00" />
                <small>% Frete sobre o Total: {formatarPercentual(percentualFreteTotal)}</small>
              </label>
              {resumo.exige_prazo_resposta !== false && (
                <label>
                  Prazo em dias{resumo.prazo_resposta_obrigatorio ? ' *' : ''}
                  <input type="number" min="0" max="999" step="1" value={prazoDias} onChange={(evento) => setPrazoDias(evento.target.value)} placeholder="Ex.: 3" />
                </label>
              )}
              {resumo.solicita_numero_cotacao && (
                <label>
                  Número da cotação da transportadora
                  <input value={numeroCotacaoTransportadora} onChange={(evento) => setNumeroCotacaoTransportadora(evento.target.value)} placeholder="Ex.: COT-12345" />
                </label>
              )}
              <div className={diferenca <= 0 && valorInformado > 0 ? 'indicadorDesconto' : 'indicadorAcrescimo'}>
                {valorInformado > 0 ? (diferenca > 0 ? `Já existe proposta menor: ${formatarMoeda(resumo.menor_frete_atual ?? 0)} · +${diferenca.toFixed(2)}%` : `${diferenca.toFixed(2)}% vs menor valor atual`) : 'Informe o valor para comparar'}
              </div>
              <label>
                Observacao
                <input value={observacao} onChange={(evento) => setObservacao(evento.target.value)} placeholder="Observacoes ou detalhes adicionais" />
              </label>
              <button className="primary">Enviar cotação</button>
            </form>
            <footer className="publicoRodape">Control S Consultoria - Direitos Reservados</footer>
          </>
        )}
      </section>
    </main>
  );
}

type ColunaEnvioCotacao = {
  chave: string;
  titulo: string;
  largura: number;
  visivel: boolean;
};

const colunasPadraoEnvioCotacao: ColunaEnvioCotacao[] = [
  { chave: 'sla_operacional', titulo: 'SLA', largura: 76, visivel: true },
  { chave: 'numero_documento', titulo: 'Pedido', largura: 92, visivel: true },
  { chave: 'codigo_chave', titulo: 'Chave', largura: 132, visivel: true },
  { chave: 'criado_em', titulo: 'Data Cotação', largura: 138, visivel: true },
  { chave: 'data_documento', titulo: 'Data Documento', largura: 120, visivel: true },
  { chave: 'status', titulo: 'Status', largura: 132, visivel: true },
  { chave: 'vendedor_nome', titulo: 'Vendedor do Pedido', largura: 180, visivel: true },
  { chave: 'transportadora_pedido_nome', titulo: 'Transportadora Pedido', largura: 180, visivel: true },
  { chave: 'valor_frete_pedido', titulo: 'Frete Pedido', largura: 112, visivel: true },
  { chave: 'percentual_frete_pedido', titulo: '% Frete Pedido', largura: 110, visivel: true },
  { chave: 'prazo_pedido_dias', titulo: 'Prazo Pedido', largura: 96, visivel: true },
  { chave: 'transportadora_cotacao_automatica', titulo: 'Transportadora Cotação Aut.', largura: 210, visivel: true },
  { chave: 'valor_cotacao_automatica', titulo: 'Frete Cotação Aut.', largura: 124, visivel: true },
  { chave: 'percentual_frete_cotacao_automatica', titulo: '% Frete Cotado', largura: 116, visivel: true },
  { chave: 'diferenca_percentual_cotacao', titulo: '% Diferença Cotação', largura: 128, visivel: true },
  { chave: 'diferenca_valor_cotacao', titulo: '$ Diferença Cotação', largura: 128, visivel: true },
  { chave: 'prazo_cotacao_automatica', titulo: 'Prazo Cotação Aut.', largura: 122, visivel: true },
  { chave: 'fornecedores_vinculados', titulo: 'Fornecedores', largura: 96, visivel: true },
  { chave: 'fornecedores_enviados', titulo: 'Enviados', largura: 88, visivel: true },
  { chave: 'envio_transportadoras_resumo', titulo: 'Envio', largura: 86, visivel: true },
  { chave: 'nome_destinatario', titulo: 'Cliente', largura: 220, visivel: true },
  { chave: 'cidade_destino', titulo: 'Cidade', largura: 130, visivel: true },
  { chave: 'sugestao_cotacao', titulo: 'Sugestão', largura: 96, visivel: true }
];

function compararValorOrdenacaoEnvio(valorA: unknown, valorB: unknown, direcao: 'ASC' | 'DESC') {
  const multiplicador = direcao === 'ASC' ? 1 : -1;
  const textoA = String(valorA ?? '').trim();
  const textoB = String(valorB ?? '').trim();
  const dataA = Date.parse(textoA);
  const dataB = Date.parse(textoB);

  if (textoA && textoB && Number.isFinite(dataA) && Number.isFinite(dataB)) {
    return (dataA - dataB) * multiplicador;
  }

  const numeroA = Number(String(valorA ?? '').replace(/\./g, '').replace(',', '.'));
  const numeroB = Number(String(valorB ?? '').replace(/\./g, '').replace(',', '.'));

  if (Number.isFinite(numeroA) && Number.isFinite(numeroB) && (textoA !== '' || textoB !== '')) {
    return (numeroA - numeroB) * multiplicador;
  }

  return textoA.localeCompare(textoB, 'pt-BR', { numeric: true, sensitivity: 'base' }) * multiplicador;
}

function resumoEnvioTransportadoras(pedido: RegistroGenerico) {
  const enviadas = Number(pedido.total_enviadas_envio ?? pedido.fornecedores_enviados ?? 0) || 0;
  const elegiveis = Number(pedido.total_transportadoras_envio ?? pedido.fornecedores_vinculados ?? 0) || 0;
  return `${enviadas} / ${elegiveis}`;
}

function EnvioMassaCotacoes() {
  const [pedidos, setPedidos] = useState<RegistroGenerico[]>([]);
  const [selecionados, setSelecionados] = useState<Array<string | number>>([]);
  const [preparacao, setPreparacao] = useState<RegistroGenerico[]>([]);
  const [emailsPorTransportadora, setEmailsPorTransportadora] = useState<Record<string, string>>({});
  const [detalheEnvio, setDetalheEnvio] = useState<{ cotacao: RegistroGenerico; itens: RegistroGenerico[]; transportadoras: RegistroGenerico[] } | null>(null);
  const [detalheCotacaoCompleto, setDetalheCotacaoCompleto] = useState<DetalheCotacaoNormalizado | null>(null);
  const [envio, setEnvio] = useState('TODOS');
  const [statusFiltro, setStatusFiltro] = useState('');
  const [somenteTop3, setSomenteTop3] = useState(false);
  const [busca, setBusca] = useState('');
  const [vendedorFiltro, setVendedorFiltro] = useState('');
  const [transportadoraFiltro, setTransportadoraFiltro] = useState('');
  const [cotacaoCriadaInicio, setCotacaoCriadaInicio] = useState('');
  const [cotacaoCriadaFim, setCotacaoCriadaFim] = useState('');
  const [dataDocumentoInicio, setDataDocumentoInicio] = useState('');
  const [dataDocumentoFim, setDataDocumentoFim] = useState('');
  const [sugestaoFiltro, setSugestaoFiltro] = useState('TODOS');
  const [semaforoFiltro, setSemaforoFiltro] = useState('');
  const [faturadoFiltro, setFaturadoFiltro] = useState('');
  const [fluxoLogisticoFiltro, setFluxoLogisticoFiltro] = useState('SOMENTE');
  const [freteGratisFiltro, setFreteGratisFiltro] = useState('');
  const [filtrosAbertos, setFiltrosAbertos] = useState(false);
  const [colunasAbertas, setColunasAbertas] = useState(false);
  const [pagina, setPagina] = useState(1);
  const [limite, setLimite] = useState(15);
  const [colunaArrastadaEnvio, setColunaArrastadaEnvio] = useState('');
  const [ordenacaoEnvio, setOrdenacaoEnvio] = useState<{ chave: string; direcao: 'ASC' | 'DESC' }>({ chave: 'criado_em', direcao: 'ASC' });
  const [colunasEnvio, setColunasEnvio] = useState<ColunaEnvioCotacao[]>(() => {
    const salvas = localStorage.getItem('controlSHubEnvioColunas');
    if (!salvas) {
      return colunasPadraoEnvioCotacao;
    }
    try {
      const parsed = JSON.parse(salvas) as ColunaEnvioCotacao[];
      const mapa = new Map(parsed.map((coluna) => [coluna.chave, coluna]));
      return colunasPadraoEnvioCotacao.map((coluna) => ({ ...coluna, ...(mapa.get(coluna.chave) ?? {}) }));
    } catch {
      return colunasPadraoEnvioCotacao;
    }
  });
  const [mensagem, setMensagem] = useState('');
  const [erro, setErro] = useState('');
  const [carregando, setCarregando] = useState(false);
  const [parametrosSla, setParametrosSla] = useState<Record<string, string>>({});
  const [emailEnvioConfigurado, setEmailEnvioConfigurado] = useState(false);
  const [emailEnvioAviso, setEmailEnvioAviso] = useState('Validando configuração de e-mail do usuário...');
  const [transportadorasCadastro, setTransportadorasCadastro] = useState<RegistroGenerico[]>([]);
  const [seletorEnvioAberto, setSeletorEnvioAberto] = useState(false);
  const [erroSeletorEnvio, setErroSeletorEnvio] = useState('');
  const [logSelecao, setLogSelecao] = useState('');
  const pedidosLista = useMemo(() => Array.isArray(pedidos) ? pedidos : [], [pedidos]);
  const preparacaoLista = useMemo(() => Array.isArray(preparacao) ? preparacao : [], [preparacao]);
  const colunasVisiveis = useMemo(() => colunasEnvio.filter((coluna) => coluna.visivel), [colunasEnvio]);
  const pedidosFiltrados = useMemo(() => pedidosLista.filter((pedido: any) => {
    if (sugestaoFiltro === 'SOMENTE_SUGESTAO' && !pedido.sugestao_cotacao) {
      return false;
    }
    if (sugestaoFiltro === 'EXCETO_SUGESTAO' && pedido.sugestao_cotacao) {
      return false;
    }
    if (semaforoFiltro && calcularSemaforoSlaCotacao(pedido, parametrosSla).cor !== semaforoFiltro) {
      return false;
    }
    return true;
  }), [pedidosLista, sugestaoFiltro, semaforoFiltro, parametrosSla]);
  const pedidosOrdenados = useMemo(() => [...pedidosFiltrados].sort((a: any, b: any) => compararValorOrdenacaoEnvio(a[ordenacaoEnvio.chave], b[ordenacaoEnvio.chave], ordenacaoEnvio.direcao)), [pedidosFiltrados, ordenacaoEnvio]);
  const totalPaginas = useMemo(() => Math.max(1, Math.ceil(pedidosOrdenados.length / limite)), [pedidosOrdenados.length, limite]);
  const paginaCorrigida = Math.min(pagina, totalPaginas);
  const pedidosPagina = useMemo(() => pedidosOrdenados.slice((paginaCorrigida - 1) * limite, paginaCorrigida * limite), [pedidosOrdenados, paginaCorrigida, limite]);
  const pedidoSemOfertaBloqueante = (pedido: RegistroGenerico) => Boolean(pedido.sem_oferta_disponivel) && Number(pedido.fornecedores_vinculados ?? 0) <= 0;

  useEffect(() => {
    localStorage.setItem('controlSHubEnvioColunas', JSON.stringify(colunasEnvio));
  }, [colunasEnvio]);

  useEffect(() => {
    listarTransportadoras().then(setTransportadorasCadastro).catch(() => setTransportadorasCadastro([]));
    listarParametrosSistema().then((dados: any) => {
      const mapa: Record<string, string> = {};
      (Array.isArray(dados) ? dados : []).forEach((item: any) => {
        mapa[String(item.chave)] = String(item.valor ?? '');
      });
      setParametrosSla(mapa);
    }).catch(() => setParametrosSla({}));
  }, []);

  useEffect(() => {
    obterMinhaConfiguracaoEmail()
      .then((configuracao: RegistroGenerico) => {
        const configurado = Boolean(
          configuracao
          && configuracao.ativo !== false
          && configuracao.email_remetente
          && configuracao.servidor_smtp
          && configuracao.usuario_smtp
        );
        setEmailEnvioConfigurado(configurado);
        setEmailEnvioAviso(configurado ? '' : 'Configure o e-mail do usuário antes de enviar cotações por e-mail.');
      })
      .catch(() => {
        setEmailEnvioConfigurado(false);
        setEmailEnvioAviso('Configure o e-mail do usuário antes de enviar cotações por e-mail.');
      });
  }, []);

  function atualizarColuna(chave: string, dados: Partial<ColunaEnvioCotacao>) {
    setColunasEnvio((atuais) => atuais.map((coluna) => coluna.chave === chave ? { ...coluna, ...dados } : coluna));
  }

  function reordenarColunaEnvio(destino: string) {
    if (!colunaArrastadaEnvio || colunaArrastadaEnvio === destino) {
      return;
    }
    setColunasEnvio((atuais) => {
      const origem = atuais.find((coluna) => coluna.chave === colunaArrastadaEnvio);
      if (!origem) {
        return atuais;
      }
      const nova = atuais.filter((coluna) => coluna.chave !== colunaArrastadaEnvio);
      const indiceDestino = nova.findIndex((coluna) => coluna.chave === destino);
      nova.splice(indiceDestino < 0 ? nova.length : indiceDestino, 0, origem);
      return nova;
    });
    setColunaArrastadaEnvio('');
  }

  function alternarOrdenacaoEnvio(chave: string) {
    setOrdenacaoEnvio((atual) => ({
      chave,
      direcao: atual.chave === chave && atual.direcao === 'ASC' ? 'DESC' : 'ASC'
    }));
    setPagina(1);
  }

  function exportarCsvEnvio() {
    const cabecalho = colunasVisiveis.map((coluna) => coluna.titulo).join(';');
    const linhas = pedidosOrdenados.map((pedido: any) => colunasVisiveis.map((coluna) => {
      if (coluna.chave === 'envio_transportadoras_resumo') {
        return resumoEnvioTransportadoras(pedido);
      }
      const valor = pedido[coluna.chave];
      if (typeof valor === 'boolean') {
        return valor ? 'Sim' : 'Nao';
      }
      return String(valor ?? '').replace(/;/g, ',').replace(/\r?\n/g, ' ');
    }).join(';'));
    const blob = new Blob([[cabecalho, ...linhas].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `envio_cotacao_transportadora_${obterDataIso(new Date())}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function carregar() {
    setCarregando(true);
    setErro('');
    try {
      const retorno = await listarPedidosEnvioMassa({
        situacao: 'ATIVOS',
        envio,
        status: statusFiltro || undefined,
        busca,
        vendedor: vendedorFiltro,
        transportadora: transportadoraFiltro,
        faturado: faturadoFiltro || undefined,
        fluxo_logistico: fluxoLogisticoFiltro || undefined,
        frete_gratis: freteGratisFiltro || undefined,
        cotacao_criada_inicio: cotacaoCriadaInicio || undefined,
        cotacao_criada_fim: cotacaoCriadaFim || undefined,
        data_documento_inicio: dataDocumentoInicio || undefined,
        data_documento_fim: dataDocumentoFim || undefined,
        somente_top3: somenteTop3
      });
      const dados = Array.isArray(retorno) ? retorno : Array.isArray((retorno as any)?.itens) ? (retorno as any).itens : [];
      setPedidos(dados);
      setPagina(1);
    } catch (error) {
      setPedidos([]);
      setErro(error instanceof Error ? error.message : 'Falha ao carregar envio de cotações.');
    } finally {
      setCarregando(false);
    }
  }

  useEffect(() => {
    carregar().catch(() => setPedidos([]));
  }, [envio, faturadoFiltro, statusFiltro, fluxoLogisticoFiltro, freteGratisFiltro, somenteTop3]);

  useEffect(() => {
    if (!mensagem) {
      return;
    }
    const timer = window.setTimeout(() => setMensagem(''), 7000);
    return () => window.clearTimeout(timer);
  }, [mensagem]);

  async function preparar() {
    setErro('');
    setMensagem('');
    if (!emailEnvioConfigurado) {
      setErro(emailEnvioAviso || 'Configure o e-mail do usuário antes de enviar cotações por e-mail.');
      return;
    }
    setCarregando(true);
    try {
    const retorno = await prepararEnvioMassa(selecionados);
    const dados = Array.isArray(retorno) ? retorno : Array.isArray((retorno as any)?.itens) ? (retorno as any).itens : [];
    const dadosFiltradosPorEnvio = dados.filter((item: any) => {
      if (envio === 'NAO_ENVIADOS') {
        return !item.ja_enviado;
      }
      if (envio === 'JA_ENVIADOS') {
        return Boolean(item.ja_enviado);
      }
      return true;
    });
    const filtrados = somenteTop3
      ? dadosFiltradosPorEnvio.filter((item: any) => Number(item.ranking_frete ?? item.posicao_cotacao ?? 999) <= 3)
      : dadosFiltradosPorEnvio;
    if (!filtrados.length) {
      setPreparacao([]);
      setEmailsPorTransportadora({});
      setErro(envio === 'NAO_ENVIADOS'
        ? 'Nenhum item inédito encontrado para as cotações selecionadas.'
        : envio === 'JA_ENVIADOS'
          ? 'Nenhum item já enviado encontrado para as cotações selecionadas.'
          : 'Nenhum item encontrado para envio nas cotações selecionadas.');
      return;
    }
    setPreparacao(filtrados);
    setEmailsPorTransportadora(criarEmailsPadraoPorTransportadora(filtrados));
    } catch (error) {
      setErro(error instanceof Error ? error.message : 'Falha ao preparar envio.');
    } finally {
      setCarregando(false);
    }
  }

  async function abrirDetalheEnvio(cotacaoId: string | number) {
    setErro('');
    try {
      const detalhe = await obterCotacao(cotacaoId);
      if (!detalhe?.cotacao) {
        setErro('Cotação não encontrada para abrir os detalhes.');
        return;
      }
      setDetalheEnvio({
        cotacao: {
          ...detalhe.cotacao,
          id: montarIdCotacaoLocal(detalhe.cotacao)
        },
        itens: Array.isArray(detalhe.itens) ? detalhe.itens : [],
        transportadoras: Array.isArray(detalhe.transportadoras) ? detalhe.transportadoras : []
      });
    } catch (error) {
      setErro(error instanceof Error ? error.message : 'Falha ao abrir detalhe da cotação.');
    }
  }

  async function abrirDetalheCotacaoCompleto(cotacaoId: string | number) {
    setErro('');
    try {
      const detalheNormalizado = normalizarDetalheCotacao(await obterCotacao(cotacaoId));
      if (!detalheNormalizado) {
        setErro('Cotação não encontrada para abrir o detalhe completo.');
        return;
      }
      setDetalheCotacaoCompleto(detalheNormalizado);
    } catch (error) {
      setErro(error instanceof Error ? error.message : 'Falha ao abrir detalhe completo da cotação.');
    }
  }

  function fecharDetalheEnvio() {
    setDetalheEnvio(null);
    carregar().catch(() => undefined);
  }

  async function atualizarDetalheCotacaoCompleto() {
    if (!detalheCotacaoCompleto) {
      await carregar();
      return;
    }

    const detalheNormalizado = normalizarDetalheCotacao(await obterCotacao(String(detalheCotacaoCompleto.cotacao.id)));
    setDetalheCotacaoCompleto(detalheNormalizado);
    await carregar();
  }

  function fecharDetalheCotacaoCompleto() {
    setDetalheCotacaoCompleto(null);
    carregar().catch(() => undefined);
  }

  async function adicionarTransportadoraNoDetalheEnvio() {
    if (!detalheEnvio) {
      return;
    }
    setSeletorEnvioAberto(true);
  }

  async function selecionarTransportadoraNoDetalheEnvio(escolhida: RegistroGenerico) {
    if (!detalheEnvio) {
      return;
    }
    const transportadoraId = obterTransportadoraId(escolhida);
    if (!transportadoraId) {
      setErroSeletorEnvio('Transportadora sem identificador válido para vincular.');
      return;
    }

    const transportadorasJaVinculadas = new Set(detalheEnvio.transportadoras.map((item: RegistroGenerico) => String(item.transportadora_id ?? item.id)));
    if (transportadorasJaVinculadas.has(String(transportadoraId))) {
      setErroSeletorEnvio('Essa transportadora já está vinculada na cotação.');
      return;
    }

    try {
      await adicionarTransportadoraCotacao(String(detalheEnvio.cotacao.id), transportadoraId, 'Transportadora adicionada pela tela de envio.');
      await abrirDetalheEnvio(String(detalheEnvio.cotacao.id));
      await carregar();
      setSeletorEnvioAberto(false);
      setErroSeletorEnvio('');
      setMensagem('Transportadora adicionada para envio da cotação.');
    } catch (error) {
      setErroSeletorEnvio(error instanceof Error ? error.message : 'Falha ao vincular transportadora.');
    }
  }

  async function removerTransportadoraNoDetalheEnvio(transportadora: RegistroGenerico) {
    if (!detalheEnvio) {
      return;
    }

    if (!podeRemoverTransportadoraCotacao(transportadora)) {
      setErroSeletorEnvio('Somente transportadoras adicionadas sem valor e sem resposta podem ser removidas.');
      return;
    }

    const confirmar = window.confirm('Remover esta transportadora adicionada sem valor da cotação?');
    if (!confirmar) {
      return;
    }

    try {
      await excluirTransportadoraCotacao(String(detalheEnvio.cotacao.id), String(transportadora.id));
      await abrirDetalheEnvio(String(detalheEnvio.cotacao.id));
      await carregar();
      setErroSeletorEnvio('');
      setMensagem('Transportadora removida da cotação.');
    } catch (error) {
      setErroSeletorEnvio(error instanceof Error ? error.message : 'Falha ao remover transportadora.');
    }
  }

  async function enviar(reenviar: boolean, itensEnvio?: RegistroGenerico[], grupoEnvio?: { chave: string; transportadoraId: number; nome: string }) {
    setErro('');
    setMensagem('');
    if (!emailEnvioConfigurado) {
      setErro(emailEnvioAviso || 'Configure o e-mail do usuário antes de enviar cotações por e-mail.');
      return;
    }
    try {
      const lista = itensEnvio ?? preparacaoLista;
      const cotacoes = Array.from(new Set(lista.map((item: any) => String(item.cotacao_id ?? item.cotacao_frete_id)).filter(Boolean)));
      const transportadorasIds = Array.from(new Set(lista.map((item: any) => Number(item.transportadora_id)).filter(Boolean)));
      const resposta = await enviarCotacoesMassa(grupoEnvio ? {
        cotacoes_ids: cotacoes,
        grupos: [{
          transportadora_id: grupoEnvio.transportadoraId,
          cotacoes_ids: cotacoes,
          assunto: `Cotação de frete - ${grupoEnvio.nome}`,
          html: emailsPorTransportadora[grupoEnvio.chave] ?? ''
        }],
        reenviar
      } : {
        cotacoes_ids: cotacoes.length ? cotacoes : selecionados,
        transportadoras_ids: transportadorasIds,
        reenviar
      });
      const resultados = Array.isArray((resposta as any).resultados) ? (resposta as any).resultados : [];
      const erros = resultados.filter((item: any) => String(item.status ?? '').toUpperCase() === 'ERRO');
      setMensagem(erros.length
        ? `Envio concluído com ${erros.length} alerta(s). Verifique os itens não enviados.`
        : `Cotação enviada para ${grupoEnvio?.nome ?? 'as transportadoras'} com sucesso.`);
      if (itensEnvio?.length) {
        const enviados = new Set(itensEnvio.map((item: any) => `${String(item.cotacao_id)}|${String(item.transportadora_id)}`));
        setPreparacao((atuais) => atuais.filter((item: any) => !enviados.has(`${String(item.cotacao_id)}|${String(item.transportadora_id)}`)));
      } else {
        setSelecionados([]);
        setPreparacao([]);
      }
      setDetalheEnvio(null);
      await carregar();
    } catch (error) {
      setErro(error instanceof Error ? error.message : 'Falha ao enviar cotações.');
    }
  }

  async function escolherTransportadoraEnvio(cotacaoId: string | number, transportadora: RegistroGenerico) {
    const pedidoBase = pedidosLista.find((pedido: RegistroGenerico) => String(pedido.id) === String(cotacaoId));
    if (pedidoBase?.sugestao_cotacao) {
      const seguir = window.confirm('Esta cotação possui sugestão de cotação adicional. Deseja escolher a transportadora mesmo assim?');
      if (!seguir) {
        return;
      }
    }

    try {
      await escolherTransportadora(cotacaoId, String(transportadora.id ?? transportadora.transportadora_id));
      setMensagem('Transportadora escolhida com sucesso.');
      setDetalheEnvio(null);
      await carregar();
      setLogSelecao(`Transportadora escolhida com sucesso para ${String(pedidoBase?.numero_documento ?? cotacaoId)}.`);
    } catch (error) {
      setErro(error instanceof Error ? error.message : 'Falha ao escolher a transportadora.');
    }
  }

  async function escolherTransportadoraAutomatica(pedido: RegistroGenerico) {
    const transportadoraId = pedido.transportadora_cotacao_automatica_id ?? pedido.transportadora_referencia_id;
    const origemCotacao = String(pedido.origem_cotacao_automatica ?? 'ERP');
    if (!transportadoraId) {
      await abrirDetalheEnvio(String(pedido.id));
      setErro('Abra os detalhes e escolha a transportadora desejada. Esta linha não trouxe o identificador da melhor cotação automática.');
      return;
    }

    await escolherTransportadoraEnvio(String(pedido.id), {
      id: `${String(pedido.id)}|${String(transportadoraId)}|${origemCotacao}`,
      transportadora_id: transportadoraId,
      nome_fantasia: pedido.transportadora_cotacao_automatica ?? pedido.transportadora_referencia,
      origem_cotacao: origemCotacao
    });
  }

  async function escolherTransportadorasSelecionadas() {
    const selecionadas = pedidosFiltrados.filter((pedido: RegistroGenerico) => selecionados.map(String).includes(String(pedido.id)));
    if (!selecionadas.length) {
      setErro('Selecione ao menos uma cotação para escolher a transportadora.');
      return;
    }

    if (selecionadas.some((pedido: RegistroGenerico) => Boolean(pedido.sugestao_cotacao))) {
      const seguir = window.confirm('Esta cotação possui sugestão de cotação adicional. Deseja escolher a transportadora mesmo assim?');
      if (!seguir) {
        return;
      }
    }

    setErro('');
    setMensagem('Escolhendo transportadora de menor valor dos pedidos selecionados...');
    const falhas: string[] = [];

    for (const pedido of selecionadas) {
      const transportadoraId = pedido.transportadora_cotacao_automatica_id ?? pedido.transportadora_referencia_id;
      if (!transportadoraId) {
        falhas.push(`${String(pedido.numero_documento ?? pedido.codigo_chave)} sem transportadora automática identificada`);
        continue;
      }

      try {
        await escolherTransportadora(String(pedido.id), `${String(pedido.id)}|${String(transportadoraId)}|${String(pedido.origem_cotacao_automatica ?? 'ERP')}`);
      } catch (error) {
        falhas.push(`${String(pedido.numero_documento ?? pedido.codigo_chave)}: ${error instanceof Error ? error.message : 'falha ao escolher'}`);
      }
    }

    await carregar();
    setSelecionados([]);
    const textoLog = falhas.length ? `Escolha concluída com alertas:\n${falhas.join('\n')}` : 'Transportadora de menor valor escolhida para os pedidos selecionados.';
    setMensagem(falhas.length ? 'Escolha concluída com alertas. Veja o log da seleção.' : 'Transportadora de menor valor escolhida para os pedidos selecionados.');
    setLogSelecao(textoLog);
  }

  const temReenvio = preparacaoLista.some((item: any) => item.ja_enviado);
  const gruposPreparacao = agruparPreparacaoPorTransportadora(preparacaoLista);

  return (
    <section className="painelTabela envioMassa">
      <ModalCarregamento aberto={carregando} mensagem="Processando envio de cotacao..." />
      <header>
        <div>
          <span>Operação em massa</span>
          <h2>Envio de Cotação para Transportadora</h2>
          <p>Apresenta somente cotações operacionais abertas para envio ou definição direta da transportadora.</p>
        </div>
        <div className="acoesDashboard">
          <button className="ghost" onClick={() => setFiltrosAbertos(!filtrosAbertos)}>{filtrosAbertos ? 'Recolher filtros' : 'Filtros'}</button>
          <div className="acoesEnvioPrincipal">
            <button className="primary" onClick={preparar} disabled={!selecionados.length || !emailEnvioConfigurado}>Enviar cotação transportadora</button>
            <button className="ghost botaoEscolherMassa" onClick={escolherTransportadorasSelecionadas} disabled={!selecionados.length}>Escolher Transportadora</button>
          </div>
        </div>
      </header>
      {!emailEnvioConfigurado && <div className="alerta">{emailEnvioAviso}</div>}
      {erro && <div className="alerta">{erro}</div>}
      {mensagem && <div className="sucesso">{mensagem}</div>}
      <div className="filtrosLinha envioFiltros">
        <input placeholder="Pedido, chave, destinatário" value={busca} onChange={(evento) => setBusca(evento.target.value)} />
        <select value={statusFiltro} onChange={(evento) => { setStatusFiltro(evento.target.value); setPagina(1); }}>
          <option value="">Todos status</option>
          <option value="COTACAO_PENDENTE">Cotação Pendente</option>
          <option value="COTACAO_AUTOMATICA">Cotação Automática</option>
          <option value="COTACAO_TRANSPORTADORA">Cotação Transportadora</option>
          <option value="EM_ANALISE">Em Análise</option>
        </select>
        <select value={envio} onChange={(evento) => setEnvio(evento.target.value)}>
          <option value="TODOS">Todos envios</option>
          <option value="NAO_ENVIADOS">Não enviados</option>
          <option value="JA_ENVIADOS">Já enviados</option>
        </select>
        <select value={sugestaoFiltro} onChange={(evento) => { setSugestaoFiltro(evento.target.value); setPagina(1); }}>
          <option value="TODOS">Todas sugestões</option>
          <option value="SOMENTE_SUGESTAO">Somente com sugestão</option>
          <option value="EXCETO_SUGESTAO">Exceto com sugestão</option>
        </select>
        <select value={faturadoFiltro} onChange={(evento) => { setFaturadoFiltro(evento.target.value); setPagina(1); }}>
          <option value="">Faturamento: todos</option>
          <option value="SOMENTE">Somente faturados</option>
          <option value="EXCETO">Exceto faturados</option>
        </select>
        <label className="toggleLinha">
          <input type="checkbox" checked={somenteTop3} onChange={(evento) => setSomenteTop3(evento.target.checked)} />
          Enviar somente Top 3
        </label>
        <select value={fluxoLogisticoFiltro} onChange={(evento) => { setFluxoLogisticoFiltro(evento.target.value); setPagina(1); }} title="Filtra cotações conforme o lote de fluxo logístico do pedido.">
          <option value="">Fluxo: todos</option>
          <option value="SOMENTE">Somente com fluxo</option>
          <option value="SEM_PEDIDO">Pedidos sem fluxo</option>
        </select>
        <select value={freteGratisFiltro} onChange={(evento) => { setFreteGratisFiltro(evento.target.value); setPagina(1); }} title="Filtra pedidos conforme o frete cobrado no pedido.">
          <option value="">Frete: todos</option>
          <option value="SIM">Frete grátis</option>
          <option value="NAO">Com frete</option>
        </select>
        <select value={semaforoFiltro} onChange={(evento) => { setSemaforoFiltro(evento.target.value); setPagina(1); }} title="Filtra pelo semáforo de SLA calculado pela data de criação da cotação.">
          <option value="">Semáforo: todos</option>
          <option value="verde">SLA verde</option>
          <option value="amarelo">SLA amarelo</option>
          <option value="vermelho">SLA vermelho</option>
        </select>
        <button className="ghost" onClick={() => {
          const bloqueados = pedidosPagina.filter((pedido: any) => pedidoSemOfertaBloqueante(pedido));
          if (bloqueados.length) {
            setMensagem('Cotações sem oferta disponível não foram marcadas.');
          }
          setSelecionados(pedidosPagina.filter((pedido: any) => String(pedido.situacao_pedido) === 'ATIVO' && !pedidoSemOfertaBloqueante(pedido)).map((pedido: any) => String(pedido.id)));
        }}>
          Selecionar página
        </button>
        <button className="ghost" onClick={() => {
          const bloqueados = pedidosFiltrados.filter((pedido: any) => pedidoSemOfertaBloqueante(pedido));
          if (bloqueados.length) {
            setMensagem('Cotações sem oferta disponível não foram marcadas.');
          }
          setSelecionados(pedidosFiltrados.filter((pedido: any) => String(pedido.situacao_pedido) === 'ATIVO' && !pedidoSemOfertaBloqueante(pedido)).map((pedido: any) => String(pedido.id)));
        }}>
          Selecionar todos
        </button>
        <button className="ghost" onClick={() => setSelecionados([])}>
          Desmarcar todos
        </button>
        <button className="ghost" onClick={() => setColunasAbertas(!colunasAbertas)}>Colunas</button>
        <button className="ghost" onClick={exportarCsvEnvio}>Exportar CSV</button>
        <button className="ghost" onClick={carregar}>Filtrar</button>
      </div>
      {filtrosAbertos && (
        <div className="filtrosLinha">
          <input placeholder="Vendedor" value={vendedorFiltro} onChange={(evento) => setVendedorFiltro(evento.target.value)} />
          <input placeholder="Transportadora" value={transportadoraFiltro} onChange={(evento) => setTransportadoraFiltro(evento.target.value)} />
          <label>Cotação criada em inicial<input type="datetime-local" value={cotacaoCriadaInicio} onChange={(evento) => setCotacaoCriadaInicio(evento.target.value)} /></label>
          <label>Cotação criada em final<input type="datetime-local" value={cotacaoCriadaFim} onChange={(evento) => setCotacaoCriadaFim(evento.target.value)} /></label>
          <label>Data documento inicial<input type="date" value={dataDocumentoInicio} onChange={(evento) => setDataDocumentoInicio(evento.target.value)} /></label>
          <label>Data documento final<input type="date" value={dataDocumentoFim} onChange={(evento) => setDataDocumentoFim(evento.target.value)} /></label>
        </div>
      )}
      {colunasAbertas && (
        <div className="painelColunasEnvio">
          {colunasEnvio.map((coluna) => (
            <div
              key={coluna.chave}
              draggable
              onDragStart={() => setColunaArrastadaEnvio(coluna.chave)}
              onDragOver={(evento) => evento.preventDefault()}
              onDrop={() => reordenarColunaEnvio(coluna.chave)}
            >
              <label>
                <input type="checkbox" checked={coluna.visivel} onChange={(evento) => atualizarColuna(coluna.chave, { visivel: evento.target.checked })} />
                {coluna.titulo}
              </label>
              <input type="range" min="70" max="320" value={coluna.largura} onChange={(evento) => atualizarColuna(coluna.chave, { largura: Number(evento.target.value) })} />
            </div>
          ))}
        </div>
      )}
      <div className="tabelaWrap tabelaEnvioConfiguravel">
        <table>
          <thead>
            <tr>
              <th className="colunaSelecao"></th>
              {colunasVisiveis.map((coluna) => (
                <th
                  className="cabecalhoOrdenavel"
                  key={coluna.chave}
                  style={{ minWidth: coluna.largura, width: coluna.largura }}
                  onClick={() => alternarOrdenacaoEnvio(coluna.chave)}
                  title="Clique para ordenar esta coluna."
                >
                  <span>{coluna.titulo}</span>
                  {ordenacaoEnvio.chave === coluna.chave && <b>{ordenacaoEnvio.direcao === 'ASC' ? '▲' : '▼'}</b>}
                </th>
              ))}
              <th className="colunaAcoes">Ação</th>
            </tr>
          </thead>
          <tbody>
            {pedidosPagina.map((pedido, indice) => (
              <tr
                className={pedidoSemOfertaBloqueante(pedido) ? 'linhaSemOferta' : pedido.sugestao_cotacao || pedido.sem_oferta_disponivel ? 'linhaAlertaSugestao' : ''}
                title={pedidoSemOfertaBloqueante(pedido) ? 'Cotação sem Oferta disponível' : pedido.sugestao_cotacao || pedido.sem_oferta_disponivel ? montarTextoSugestaoCotacao(pedido, pedido) : ''}
                key={`${String(pedido.id ?? pedido.numero_documento ?? 'pedido')}-${String(pedido.codigo_chave ?? indice)}`}
                onDoubleClick={() => abrirDetalheEnvio(String(pedido.id))}
              >
                <td>
                  <input
                    type="checkbox"
                    aria-disabled={pedidoSemOfertaBloqueante(pedido)}
                    checked={selecionados.map(String).includes(String(pedido.id))}
                    onChange={(evento) => {
                      if (pedidoSemOfertaBloqueante(pedido)) {
                        abrirDetalheEnvio(String(pedido.id));
                        return;
                      }
                      setSelecionados(evento.target.checked ? [...selecionados, String(pedido.id)] : selecionados.filter((id) => String(id) !== String(pedido.id)));
                    }}
                  />
                </td>
                {colunasVisiveis.map((coluna) => (
                  <td key={coluna.chave} style={{ minWidth: coluna.largura, width: coluna.largura }}>
                    {coluna.chave === 'sla_operacional'
                      ? <SemaforoSlaCotacao cotacao={pedido} parametros={parametrosSla} compacto />
                      : coluna.chave === 'envio_transportadoras_resumo'
                        ? <strong>{resumoEnvioTransportadoras(pedido)}</strong>
                      : renderizarValorCampo(coluna.chave, pedido[coluna.chave], { semMoeda: true })}
                  </td>
                ))}
                <td>
                  <div className="acoesTabela">
                    <button className="miniBotao" onClick={() => abrirDetalheEnvio(String(pedido.id))}>Detalhes</button>
                    <button className="miniBotao" onClick={() => escolherTransportadoraAutomatica(pedido)}>Escolher</button>
                  </div>
                </td>
              </tr>
            ))}
            {pedidosPagina.length === 0 && <tr><td colSpan={colunasVisiveis.length + 2}>Nenhuma cotação encontrada para os filtros informados.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="paginacaoLinha">
        <span>{pedidosFiltrados.length} registro(s) · página {paginaCorrigida}/{totalPaginas}</span>
        <select value={limite} onChange={(evento) => { setLimite(Number(evento.target.value)); setPagina(1); }}>
          <option value={15}>15 por página</option>
          <option value={25}>25 por página</option>
          <option value={50}>50 por página</option>
          <option value={100}>100 por página</option>
        </select>
        <button className="ghost" disabled={paginaCorrigida <= 1} onClick={() => setPagina((atual) => Math.max(1, atual - 1))}>Anterior</button>
        <button className="ghost" disabled={paginaCorrigida >= totalPaginas} onClick={() => setPagina((atual) => Math.min(totalPaginas, atual + 1))}>Próxima</button>
      </div>
      <PainelContextual
        aberto={Boolean(detalheEnvio)}
        largura="medio"
        titulo={detalheEnvio ? `${String(detalheEnvio.cotacao.tipo_documento)} ${String(detalheEnvio.cotacao.numero_documento)}` : 'Detalhe do envio'}
        subtitulo={detalheEnvio ? `Chave ${String(detalheEnvio.cotacao.codigo_chave ?? '-')} · ${String(detalheEnvio.cotacao.nome_destinatario ?? '-')}` : undefined}
        aoFechar={fecharDetalheEnvio}
      >
        {detalheEnvio && (
        <section className="detalheEnvioMassa detalheEnvioContextual">
          <header>
            <div>
              <span>Conferência do documento</span>
              <h3>{String(detalheEnvio.cotacao.tipo_documento)} {String(detalheEnvio.cotacao.numero_documento)}</h3>
              <p>Chave {String(detalheEnvio.cotacao.codigo_chave ?? '-')} · {String(detalheEnvio.cotacao.nome_destinatario ?? '-')}</p>
            </div>
            <SemaforoSlaCotacao cotacao={detalheEnvio.cotacao} parametros={parametrosSla} />
            <button className="ghost" onClick={() => setDetalheEnvio(null)}>Fechar</button>
          </header>
          <div className="motivoSugestaoCotacao">
            <strong>Motivo da sugestão</strong>
            <p>{pedidosLista.find((pedido: RegistroGenerico) => String(pedido.id) === String(detalheEnvio.cotacao.id))?.sem_oferta_disponivel ? 'Cotação sem Oferta disponível.' : montarTextoSugestaoCotacao(detalheEnvio.cotacao, pedidosLista.find((pedido: RegistroGenerico) => String(pedido.id) === String(detalheEnvio.cotacao.id)))}</p>
            <button className="ghost" onClick={() => abrirDetalheCotacaoCompleto(String(detalheEnvio.cotacao.id))}>Abrir detalhe da cotação</button>
          </div>
          <div className="detalheEnvioResumo">
            <article><span>Valor mercadoria</span><strong>R$ {String(detalheEnvio.cotacao.valor_mercadoria ?? '0')}</strong></article>
            <article><span>Peso</span><strong>{String(detalheEnvio.cotacao.peso_real ?? '0')}</strong></article>
            <article><span>Cubagem</span><strong>{formatarNumero(calcularCubagemTotal(detalheEnvio.cotacao, detalheEnvio.itens ?? []), 4)}</strong></article>
            <article><span>Volumes</span><strong>{String(detalheEnvio.cotacao.volumes_total ?? '0')}</strong></article>
          </div>
          <div className="detalheEnvioGrid">
            <div>
              <h4>Transportadoras vinculadas <button className="miniBotao" onClick={adicionarTransportadoraNoDetalheEnvio}>+ Adicionar</button></h4>
              {detalheEnvio.transportadoras.map((transportadora, indice) => (
                <article className="linhaFornecedorEnvio" key={`${String(transportadora.id ?? transportadora.transportadora_id ?? transportadora.nome_fantasia ?? 'transportadora')}-${String(transportadora.origem_cotacao ?? indice)}`}>
                  <div>
                    <strong>{String(transportadora.nome_fantasia)}</strong>
                    <small>{String(transportadora.origem_cotacao)} · {String(transportadora.status_cotacao)}</small>
                  </div>
                  <div className="acoesTabela">
                    <span>R$ {String(transportadora.valor_frete ?? '0')}</span>
                    {podeRemoverTransportadoraCotacao(transportadora) && (
                      <button className="miniBotao perigo" onClick={() => removerTransportadoraNoDetalheEnvio(transportadora)}>Remover</button>
                    )}
                    <button className="miniBotao" onClick={() => { abrirDetalheCotacaoCompleto(String(detalheEnvio.cotacao.id)); setDetalheEnvio(null); }}>Escolher</button>
                  </div>
                </article>
              ))}
            </div>
            <div>
              <h4>Itens do documento</h4>
              <div className="listaItensCompacta">
                {detalheEnvio.itens.map((item: any, indice: number) => (
                  <p key={`${String(item.id ?? item.item_sequencia ?? item.codigo_item ?? 'item')}-${indice}`}>
                    <strong>{String(item.codigo_item ?? '-')}</strong>
                    {String(item.descricao_item ?? '-')} · qtd {String(item.quantidade ?? '-')}
                  </p>
                ))}
              </div>
            </div>
          </div>
        </section>
        )}
      </PainelContextual>
      <PainelContextual
        aberto={Boolean(detalheCotacaoCompleto)}
        largura="amplo"
        titulo={detalheCotacaoCompleto ? `${String(detalheCotacaoCompleto.cotacao.tipo_documento)} ${String(detalheCotacaoCompleto.cotacao.numero_documento)}` : 'Detalhe da cotação'}
        subtitulo={detalheCotacaoCompleto ? `Chave ${String(detalheCotacaoCompleto.cotacao.codigo_chave ?? '-')} · ${String(detalheCotacaoCompleto.cotacao.nome_destinatario ?? '-')}` : undefined}
        aoFechar={fecharDetalheCotacaoCompleto}
      >
        {detalheCotacaoCompleto && <DetalheCotacaoConteudo detalhe={detalheCotacaoCompleto} usuario={null} aoAtualizar={atualizarDetalheCotacaoCompleto} />}
      </PainelContextual>
      <PainelContextual
        aberto={preparacao.length > 0}
        largura="amplo"
        titulo="Conferência e envio por transportadora"
        subtitulo="Revise o e-mail, confira documentos e envie por transportadora."
        aoFechar={() => setPreparacao([])}
      >
      {preparacao.length > 0 && (
        <section className="preEnvio">
          <h3>Conferência e envio por transportadora</h3>
          {temReenvio && <div className="alerta">Existem fornecedores que já receberam cotação. Confirme se deseja reenviar.</div>}
          <div className="gruposEmailEnvio">
            {gruposPreparacao.map((grupo) => {
              const chave = grupo.chave;
              const emailHtml = emailsPorTransportadora[chave] ?? '';
              const emailPreviewHtml = emailHtml.split('DOCUMENTOS').join(montarTabelaDocumentosPreview(grupo.itens));
              return (
                <article key={chave} className="grupoEmailTransportadora">
                  <header>
                    <div>
                      <span>Transportadora</span>
                      <h4>{grupo.nome}</h4>
                      <p>{grupo.email || 'Transportadora sem e-mail cadastrado'} · {grupo.itens.length} documento(s)</p>
                    </div>
                    <button
                      className="primary"
                      onClick={() => {
                        const possuiReenvio = grupo.itens.some((item: any) => item.ja_enviado);
                        if (possuiReenvio && !window.confirm('Existem documentos já enviados para esta transportadora. Deseja reenviar gerando novo link?')) {
                          return;
                        }
                        enviar(possuiReenvio, grupo.itens, grupo);
                      }}
                      disabled={!grupo.email || !emailEnvioConfigurado}
                    >
                      Enviar para esta transportadora
                    </button>
                  </header>
                  <div className="chipsEnvio">
                    {grupo.itens.map((item, indice) => (
                      <span className={item.ja_enviado ? 'reenvio' : 'inedito'} key={`${chave}-${indice}`}>
                        {String(item.numero_documento)} · chave {String(item.codigo_chave)} · #{String(item.ranking_frete ?? item.posicao_cotacao ?? '-')} · R$ {String(item.valor_frete ?? '0')} · {item.ja_enviado ? 'já enviado' : 'inédito'}
                        {item.ultimo_link_enviado && (
                          <button
                            className="miniBotao"
                            onClick={async () => {
                              try {
                                await copiarTexto(item.ultimo_link_enviado);
                                setMensagem('Link copiado para a área de transferência.');
                              } catch (error) {
                                setErro(error instanceof Error ? error.message : 'Não foi possível copiar o link.');
                              }
                            }}
                          >
                            Copiar link
                          </button>
                        )}
                      </span>
                    ))}
                  </div>
                  <label className="editorEmailEnvio">
                    Prévia/editável do e-mail
                    <textarea
                      value={emailHtml}
                      onChange={(evento) => setEmailsPorTransportadora((atuais) => ({ ...atuais, [chave]: evento.target.value }))}
                    />
                  </label>
                  <div className="previewEmailEnvio" dangerouslySetInnerHTML={{ __html: emailPreviewHtml }} />
                </article>
              );
            })}
          </div>
        </section>
      )}
      </PainelContextual>
      <SeletorTransportadoraModal
        aberto={seletorEnvioAberto}
        titulo="Adicionar transportadora para cotação"
        transportadoras={transportadorasCadastro}
        idsBloqueados={detalheEnvio?.transportadoras.map((item: RegistroGenerico) => item.transportadora_id ?? item.id) ?? []}
        sugestaoId={transportadorasCadastro.find((item) => String(item.codigo_interno ?? '') === String(detalheEnvio?.cotacao.transportadora_pedido_codigo ?? ''))?.id}
        erro={erroSeletorEnvio}
        aoSelecionar={selecionarTransportadoraNoDetalheEnvio}
        aoFechar={() => {
          setSeletorEnvioAberto(false);
          setErroSeletorEnvio('');
        }}
      />
      <PainelContextual
        aberto={Boolean(logSelecao)}
        largura="medio"
        titulo="Log da seleção"
        subtitulo="Resultado da ação executada para a escolha de transportadora."
        aoFechar={() => setLogSelecao('')}
      >
        <pre className="logSelecaoTransportadora">{logSelecao}</pre>
      </PainelContextual>
    </section>
  );
}

function ConfiguracaoEmailUsuario() {
  const [formulario, setFormulario] = useState<RegistroGenerico>({});
  const [mensagem, setMensagem] = useState('');
  const [erro, setErro] = useState('');

  useEffect(() => {
    obterMinhaConfiguracaoEmail().then((dados) => setFormulario(dados ?? {})).catch(() => setFormulario({}));
  }, []);

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    setErro('');
    setMensagem('');
    try {
      const dados = await salvarMinhaConfiguracaoEmail(formulario);
      setFormulario(dados);
      setMensagem('Configuração de e-mail salva.');
    } catch (error) {
      setErro(error instanceof Error ? error.message : 'Falha ao salvar e-mail.');
    }
  }

  async function testar() {
    setErro('');
    setMensagem('');
    try {
      const dados = await testarMinhaConfiguracaoEmail();
      setMensagem(String((dados as any).teste?.mensagem ?? (dados as any).teste_mensagem ?? 'Teste realizado com sucesso.'));
    } catch (error) {
      setErro(error instanceof Error ? error.message : 'Falha no teste de e-mail.');
    }
  }

  return (
    <section className="painelTabela">
      <header>
        <div>
          <span>Configuração individual</span>
          <h2>Meu e-mail de envio</h2>
          <p>Conta usada para disparar cotações com rastreabilidade por usuário.</p>
        </div>
        <button className="ghost" onClick={testar}>Testar configuração</button>
      </header>
      {mensagem && <div className="sucesso">{mensagem}</div>}
      {erro && <div className="alerta">{erro}</div>}
      <form className="formCadastro" onSubmit={salvar}>
        <label>Descrição<input value={String(formulario.descricao ?? '')} onChange={(evento) => setFormulario({ ...formulario, descricao: evento.target.value })} /></label>
        <label>Nome remetente<input value={String(formulario.nome_remetente ?? '')} onChange={(evento) => setFormulario({ ...formulario, nome_remetente: evento.target.value })} /></label>
        <label>E-mail remetente<input value={String(formulario.email_remetente ?? '')} onChange={(evento) => setFormulario({ ...formulario, email_remetente: evento.target.value })} /></label>
        <label>Servidor SMTP<input value={String(formulario.servidor_smtp ?? '')} onChange={(evento) => setFormulario({ ...formulario, servidor_smtp: evento.target.value })} /></label>
        <label>Porta<input type="number" value={String(formulario.porta_smtp ?? 587)} onChange={(evento) => setFormulario({ ...formulario, porta_smtp: Number(evento.target.value) })} /></label>
        <label>Usuario SMTP<input value={String(formulario.usuario_smtp ?? '')} onChange={(evento) => setFormulario({ ...formulario, usuario_smtp: evento.target.value })} /></label>
        <label>Senha SMTP<input type="password" value={String(formulario.senha_smtp ?? '')} onChange={(evento) => setFormulario({ ...formulario, senha_smtp: evento.target.value })} /></label>
        <label>Seguranca
          <select value={String(formulario.seguranca ?? 'STARTTLS')} onChange={(evento) => setFormulario({ ...formulario, seguranca: evento.target.value })}>
            <option value="STARTTLS">STARTTLS</option>
            <option value="SSL">SSL/TLS</option>
            <option value="NENHUMA">Nenhuma</option>
          </select>
        </label>
        <label>Reply-to<input value={String(formulario.email_resposta ?? '')} onChange={(evento) => setFormulario({ ...formulario, email_resposta: evento.target.value })} /></label>
        <label>Assinatura HTML<input value={String(formulario.assinatura_html ?? '')} onChange={(evento) => setFormulario({ ...formulario, assinatura_html: evento.target.value })} /></label>
        <label className="campoLargo">
          Modelo do e-mail para transportadora
          <small>Tags disponíveis: TRANSPORTADORA e DOCUMENTOS. A tag DOCUMENTOS monta a tabela com Documento, Chave, Valor referência, Validade do Link e Link.</small>
          <textarea
            value={String(formulario.modelo_email_transportadora ?? MODELO_EMAIL_TRANSPORTADORA_PADRAO)}
            onChange={(evento) => setFormulario({ ...formulario, modelo_email_transportadora: evento.target.value })}
          />
        </label>
        <label>Configuração padrão<input type="checkbox" checked={Boolean(formulario.padrao ?? false)} onChange={(evento) => setFormulario({ ...formulario, padrao: evento.target.checked })} /></label>
        <label>Permite envio de cotacao<input type="checkbox" checked={Boolean(formulario.permite_envio_cotacao ?? true)} onChange={(evento) => setFormulario({ ...formulario, permite_envio_cotacao: evento.target.checked })} /></label>
        <button className="primary">Salvar e-mail</button>
      </form>
    </section>
  );
}

function TransportadorasOperacional() {
  const [filtro, setFiltro] = useState('');
  const [filtroAceitaCotacao, setFiltroAceitaCotacao] = useState('');
  const [versao, setVersao] = useState(0);
  const [credencialPortal, setCredencialPortal] = useState<RegistroGenerico | null>(null);
  const [gerandoAcessoId, setGerandoAcessoId] = useState<number | null>(null);
  const [erroPortal, setErroPortal] = useState('');
  const [transportadoraPendencias, setTransportadoraPendencias] = useState<RegistroGenerico | null>(null);
  const [pendenciasPortal, setPendenciasPortal] = useState<RegistroGenerico[]>([]);
  const [carregandoPendencias, setCarregandoPendencias] = useState(false);
  const [filtroPedidoPendencia, setFiltroPedidoPendencia] = useState('');
  const [filtroCidadePendencia, setFiltroCidadePendencia] = useState('');
  const [filtroUfPendencia, setFiltroUfPendencia] = useState('');

  async function carregar() {
    const dados = await listarTransportadoras();
    const busca = filtro.trim().toLowerCase();
    return dados.filter((item: RegistroGenerico) => {
      const texto = `${item.codigo_interno ?? ''} ${item.nome_fantasia ?? ''} ${item.razao_social ?? ''} ${item.documento ?? ''}`.toLowerCase();
      const passouBusca = !busca || texto.includes(busca);
      const passouAceita = !filtroAceitaCotacao
        || (filtroAceitaCotacao === 'SIM' && Boolean(item.aceita_cotacao_externa))
        || (filtroAceitaCotacao === 'NAO' && !Boolean(item.aceita_cotacao_externa));
      return passouBusca && passouAceita;
    });
  }

  async function gerarAcesso(linha: RegistroGenerico, recarregar: () => Promise<void>) {
    setErroPortal('');
    setGerandoAcessoId(Number(linha.id));
    try {
      const acesso = await gerarAcessoPortalTransportadora(Number(linha.id));
      const portalInformado = String(acesso.portal_url ?? '/portal/transportadora');
      setCredencialPortal({
        ...acesso,
        portal_url_completa: /^https?:\/\//i.test(portalInformado)
          ? portalInformado
          : `${window.location.origin}${portalInformado}`
      });
      await recarregar();
    } catch (error) {
      setErroPortal(error instanceof Error ? error.message : 'Não foi possível gerar o acesso.');
    } finally {
      setGerandoAcessoId(null);
    }
  }

  async function abrirPendencias(linha: RegistroGenerico) {
    setErroPortal('');
    setTransportadoraPendencias(linha);
    setPendenciasPortal([]);
    setFiltroPedidoPendencia('');
    setFiltroCidadePendencia('');
    setFiltroUfPendencia('');
    setCarregandoPendencias(true);
    try {
      setPendenciasPortal(await listarPendenciasPortalTransportadoraInterno(Number(linha.id)));
    } catch (error) {
      setErroPortal(error instanceof Error ? error.message : 'Não foi possível consultar as pendências.');
    } finally {
      setCarregandoPendencias(false);
    }
  }

  const ufsPendencias = [...new Set(pendenciasPortal.map((item) => String(item.uf_destino ?? '').trim().toUpperCase()).filter(Boolean))].sort();
  const pendenciasFiltradas = pendenciasPortal.filter((item) => {
    const pedido = String(item.numero_pedido ?? item.numero_documento ?? '').toLowerCase();
    const cidade = String(item.cidade_destino ?? '').toLowerCase();
    const uf = String(item.uf_destino ?? '').toUpperCase();
    return (!filtroPedidoPendencia.trim() || pedido.includes(filtroPedidoPendencia.trim().toLowerCase()))
      && (!filtroCidadePendencia.trim() || cidade.includes(filtroCidadePendencia.trim().toLowerCase()))
      && (!filtroUfPendencia || uf === filtroUfPendencia);
  });

  return (
    <>
      <div className="filtrosLinha">
        <input placeholder="Filtrar por nome, código, razão social ou documento" value={filtro} onChange={(evento) => setFiltro(evento.target.value)} />
        <select value={filtroAceitaCotacao} onChange={(evento) => setFiltroAceitaCotacao(evento.target.value)}>
          <option value="">Aceita cotação: todos</option>
          <option value="SIM">Aceita cotação: sim</option>
          <option value="NAO">Aceita cotação: não</option>
        </select>
        <button className="ghost" onClick={() => setVersao((atual) => atual + 1)}>Filtrar</button>
      </div>
      <TabelaOperacional
        key={`${filtro}-${filtroAceitaCotacao}-${versao}`}
        titulo="Transportadoras"
        subtitulo="Transportadoras disponíveis para cotação automática e retorno público por link."
        carregar={carregar}
        colunas={['codigo_interno', 'nome_fantasia', 'documento', 'email', 'portal_acesso_ativo', 'portal_ultimo_acesso_em', 'aceita_cotacao_externa', 'possui_deducao_redespacho', 'valor_deducao_redespacho', 'escolher_automaticamente_se_pedido', 'ativa']}
        salvar={salvarTransportadora}
        excluir={excluirTransportadora}
        acoesLinha={(linha, recarregar) => (
          <>
            <button className="ghost" onClick={(evento) => { evento.stopPropagation(); abrirPendencias(linha); }}>Ver pendências</button>
            <button
              className="ghost"
              disabled={gerandoAcessoId === Number(linha.id)}
              onClick={(evento) => {
                evento.stopPropagation();
                gerarAcesso(linha, recarregar);
              }}
            >
              {gerandoAcessoId === Number(linha.id)
                ? 'Gerando...'
                : linha.portal_acesso_ativo ? 'Regenerar acesso' : 'Gerar acesso'}
            </button>
          </>
        )}
        camposFormulario={[
          { nome: 'codigo_interno', rotulo: 'Código interno' },
          { nome: 'razao_social', rotulo: 'Razão social' },
          { nome: 'nome_fantasia', rotulo: 'Nome fantasia' },
          { nome: 'documento', rotulo: 'CNPJ/CPF' },
          { nome: 'email', rotulo: 'E-mail' },
          { nome: 'telefone', rotulo: 'Telefone' },
          { nome: 'responsavel', rotulo: 'Responsável' },
          { nome: 'aceita_cotacao_externa', rotulo: 'Aceita cotação externa', tipo: 'checkbox' },
          { nome: 'escolher_automaticamente_se_pedido', rotulo: 'Escolher automaticamente se estiver no pedido', tipo: 'checkbox' },
          { nome: 'possui_deducao_redespacho', rotulo: 'Possui dedução de redespacho', tipo: 'checkbox' },
          {
            nome: 'valor_deducao_redespacho',
            rotulo: 'Dedução de redespacho por m³',
            tipo: 'number',
            passo: '0.01',
            dica: 'Este valor será multiplicado pela cubagem total da cotação.',
            habilitadoQuando: (dados) => Boolean(dados.possui_deducao_redespacho)
          },
          { nome: 'apresenta_menor_cotacao', rotulo: 'Mostrar menor cotação', tipo: 'checkbox' },
          { nome: 'apresenta_cubagem', rotulo: 'Mostrar cubagem', tipo: 'checkbox' },
          { nome: 'apresenta_peso', rotulo: 'Mostrar peso', tipo: 'checkbox' },
          { nome: 'apresenta_valor_tabela', rotulo: 'Mostrar valor tabela', tipo: 'checkbox' },
          { nome: 'sla_resposta_horas', rotulo: 'SLA resposta horas', tipo: 'number' },
          { nome: 'recebe_prazo_solicitado', rotulo: 'Mostrar prazo da venda', tipo: 'checkbox' },
          { nome: 'exige_prazo_resposta', rotulo: 'Solicitar prazo no link', tipo: 'checkbox' },
          { nome: 'prazo_resposta_obrigatorio', rotulo: 'Prazo obrigatório', tipo: 'checkbox' },
          { nome: 'solicita_numero_cotacao', rotulo: 'Solicitar número da cotação', tipo: 'checkbox' },
          { nome: 'apresenta_lista_produtos', rotulo: 'Mostrar produtos no link', tipo: 'checkbox' },
          { nome: 'ativa', rotulo: 'Ativa', tipo: 'checkbox' }
        ]}
      />
      {erroPortal && <div className="alerta acessoPortalAviso">{erroPortal}</div>}
      <PainelContextual
        aberto={Boolean(credencialPortal)}
        titulo="Acesso da transportadora"
        subtitulo={credencialPortal ? String(credencialPortal.transportadora_nome ?? '') : undefined}
        aoFechar={() => setCredencialPortal(null)}
      >
        {credencialPortal && (
          <section className="credencialPortalTransportadora">
            <div className="credencialPortalSucesso">
              <ShieldCheck size={26} />
              <div>
                <strong>Acesso gerado com sucesso</strong>
                <p>A senha abaixo é a senha inicial e será redefinida sempre que o acesso for regenerado.</p>
              </div>
            </div>
            <div className="credencialPortalGrade">
              <article><span>Portal</span><strong>{String(credencialPortal.portal_url_completa)}</strong></article>
              <article className="credencialPortalUsuarios"><span>Usuários gerados</span>{(credencialPortal.usuarios ?? []).map((usuarioPortal: RegistroGenerico) => <div key={String(usuarioPortal.email)}><strong>{String(usuarioPortal.email)}</strong><b>Senha: {String(usuarioPortal.senha_inicial)}</b></div>)}</article>
            </div>
            <div className="credencialPortalAcoes">
              <button className="ghost" onClick={() => navigator.clipboard.writeText(String(credencialPortal.portal_url_completa))}>Copiar link</button>
              <button className="ghost" onClick={() => navigator.clipboard.writeText(`Portal: ${String(credencialPortal.portal_url_completa)}\n${(credencialPortal.usuarios ?? []).map((usuarioPortal: RegistroGenerico) => `E-mail: ${String(usuarioPortal.email)} | Senha inicial: ${String(usuarioPortal.senha_inicial)}`).join('\n')}`)}>Copiar acessos</button>
              <button className="primary" onClick={() => window.open(String(credencialPortal.portal_url_completa), '_blank', 'noopener,noreferrer')}>Abrir portal</button>
            </div>
          </section>
        )}
      </PainelContextual>
      <PainelContextual
        aberto={Boolean(transportadoraPendencias)}
        titulo="Pendências do portal"
        subtitulo={transportadoraPendencias ? String(transportadoraPendencias.nome_fantasia ?? transportadoraPendencias.razao_social ?? '') : undefined}
        aoFechar={() => setTransportadoraPendencias(null)}
      >
        <section className="pendenciasPortalInterno">
          <div className="pendenciasPortalResumo"><div><span>PENDÊNCIAS DA TRANSPORTADORA</span><strong>{pendenciasPortal.filter((item) => String(item.situacao) === 'PENDENTE').length}</strong><p>cotações aguardando resposta</p></div><ShieldCheck size={32} /></div>
          <div className="pendenciasPortalFiltros">
            <label>Pedido<input placeholder="Código do pedido" value={filtroPedidoPendencia} onChange={(evento) => setFiltroPedidoPendencia(evento.target.value)} /></label>
            <label>Cidade<input placeholder="Cidade de destino" value={filtroCidadePendencia} onChange={(evento) => setFiltroCidadePendencia(evento.target.value)} /></label>
            <label>UF<select value={filtroUfPendencia} onChange={(evento) => setFiltroUfPendencia(evento.target.value)}><option value="">Todas</option>{ufsPendencias.map((uf) => <option key={uf} value={uf}>{uf}</option>)}</select></label>
            {(filtroPedidoPendencia || filtroCidadePendencia || filtroUfPendencia) && <button className="ghost" onClick={() => { setFiltroPedidoPendencia(''); setFiltroCidadePendencia(''); setFiltroUfPendencia(''); }}>Limpar</button>}
          </div>
          {carregandoPendencias && <div className="portalModalCarregando"><RefreshCw className="girando" /> Consultando pendências...</div>}
          {!carregandoPendencias && <div className="tabelaWrap"><table><thead><tr><th>Pedido</th><th>Cliente</th><th>Destino</th><th>Enviado em</th><th>Validade</th><th>Status</th><th>Ação</th></tr></thead><tbody>
            {pendenciasFiltradas.map((item) => <tr key={String(item.token_id)}><td><strong>{String(item.numero_pedido ?? item.numero_documento)}</strong></td><td>{String(item.nome_destinatario ?? '-')}</td><td>{String(item.cidade_destino ?? '-')} / {String(item.uf_destino ?? '-')}</td><td>{formatarDataHoraBrasileira(item.gerado_em)}</td><td>{formatarDataHoraBrasileira(item.expira_em)}</td><td><span className={`portalStatusInterno ${String(item.situacao).toLowerCase()}`}>{String(item.situacao)}</span></td><td><button className="ghost" onClick={() => window.open(String(item.url_publica), '_blank', 'noopener,noreferrer')}>Visualizar link</button></td></tr>)}
            {pendenciasFiltradas.length === 0 && <tr><td colSpan={7}>Nenhuma cotação encontrada para os filtros informados.</td></tr>}
          </tbody></table></div>}
        </section>
      </PainelContextual>
    </>
  );
}

function ConfiguracoesEmailAdmin({
  usuarios,
  empresas
}: {
  usuarios: RegistroGenerico[];
  empresas: EmpresaUsuario[];
}) {
  const [linhas, setLinhas] = useState<RegistroGenerico[]>([]);
  const [formulario, setFormulario] = useState<RegistroGenerico>({});
  const [aberto, setAberto] = useState(false);
  const [mensagem, setMensagem] = useState('');
  const [erro, setErro] = useState('');

  async function carregar() {
    try {
      setLinhas(await listarConfiguracoesEmail());
    } catch (error) {
      setErro(error instanceof Error ? error.message : 'Falha ao carregar configurações de e-mail.');
    }
  }

  useEffect(() => {
    carregar();
  }, []);

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    setMensagem('');
    setErro('');
    try {
      await salvarConfiguracaoEmail(formulario);
      setMensagem('Configuração de e-mail salva com sucesso.');
      setFormulario({});
      setAberto(false);
      await carregar();
    } catch (error) {
      setErro(error instanceof Error ? error.message : 'Falha ao salvar configuração de e-mail.');
    }
  }

  async function testar(id: number) {
    setMensagem('');
    setErro('');
    try {
      const retorno = await testarConfiguracaoEmail(id);
      setMensagem(String((retorno as any).teste?.mensagem ?? (retorno as any).teste_mensagem ?? 'Conexão SMTP validada com sucesso.'));
      await carregar();
    } catch (error) {
      setErro(error instanceof Error ? error.message : 'Falha ao testar configuração.');
    }
  }

  return (
    <section className="painelTabela">
      <header>
        <div>
          <span>Rotina administrativa</span>
          <h2>Configurações de E-mail</h2>
          <p>Contas SMTP, assinatura e liberação de envio vinculadas aos usuários.</p>
        </div>
        <button className="primary" onClick={() => setAberto(!aberto)}>{aberto ? 'Fechar' : 'Nova configuração'}</button>
      </header>
      {mensagem && <div className="sucesso">{mensagem}</div>}
      {erro && <div className="alerta">{erro}</div>}
      {aberto && (
        <form className="formCadastro" onSubmit={salvar}>
          <label>Usuário
            <select value={String(formulario.usuario_id ?? '')} onChange={(evento) => setFormulario({ ...formulario, usuario_id: Number(evento.target.value) })}>
              <option value="">Selecione</option>
              {usuarios.map((item: any) => <option key={String(item.id)} value={String(item.id)}>{String(item.nome)} · {String(item.email)}</option>)}
            </select>
          </label>
          <label>Empresa
            <select value={String(formulario.empresa_id ?? '')} onChange={(evento) => setFormulario({ ...formulario, empresa_id: evento.target.value ? Number(evento.target.value) : null })}>
              <option value="">Todas</option>
              {empresas.map((item: any) => <option key={item.id} value={item.id}>{item.nome_exibido ?? item.nome_fantasia}</option>)}
            </select>
          </label>
          <label>Descrição<input value={String(formulario.descricao ?? '')} onChange={(evento) => setFormulario({ ...formulario, descricao: evento.target.value })} /></label>
          <label>Nome remetente<input value={String(formulario.nome_remetente ?? '')} onChange={(evento) => setFormulario({ ...formulario, nome_remetente: evento.target.value })} /></label>
          <label>E-mail remetente<input value={String(formulario.email_remetente ?? '')} onChange={(evento) => setFormulario({ ...formulario, email_remetente: evento.target.value })} /></label>
          <label>Servidor SMTP<input value={String(formulario.servidor_smtp ?? '')} onChange={(evento) => setFormulario({ ...formulario, servidor_smtp: evento.target.value })} /></label>
          <label>Porta<input type="number" value={String(formulario.porta_smtp ?? 587)} onChange={(evento) => setFormulario({ ...formulario, porta_smtp: Number(evento.target.value) })} /></label>
          <label>Usuário SMTP<input value={String(formulario.usuario_smtp ?? '')} onChange={(evento) => setFormulario({ ...formulario, usuario_smtp: evento.target.value })} /></label>
          <label>Senha SMTP<input type="password" value={String(formulario.senha_smtp ?? '')} onChange={(evento) => setFormulario({ ...formulario, senha_smtp: evento.target.value })} /></label>
          <label>Segurança
            <select value={String(formulario.seguranca ?? 'STARTTLS')} onChange={(evento) => setFormulario({ ...formulario, seguranca: evento.target.value })}>
              <option value="STARTTLS">STARTTLS</option>
              <option value="SSL">SSL/TLS</option>
              <option value="NENHUMA">Nenhuma</option>
            </select>
          </label>
          <label>Reply-to<input value={String(formulario.email_resposta ?? '')} onChange={(evento) => setFormulario({ ...formulario, email_resposta: evento.target.value })} /></label>
          <label>Assinatura HTML<input value={String(formulario.assinatura_html ?? '')} onChange={(evento) => setFormulario({ ...formulario, assinatura_html: evento.target.value })} /></label>
          <label className="campoLargo">
            Modelo do e-mail para transportadora
            <small>Tags disponíveis: TRANSPORTADORA e DOCUMENTOS. A tag DOCUMENTOS monta a tabela com Documento, Chave, Valor referência, Validade do Link e Link.</small>
            <textarea
              value={String(formulario.modelo_email_transportadora ?? MODELO_EMAIL_TRANSPORTADORA_PADRAO)}
              onChange={(evento) => setFormulario({ ...formulario, modelo_email_transportadora: evento.target.value })}
            />
          </label>
          <label>Permite envio de cotação<input type="checkbox" checked={Boolean(formulario.permite_envio_cotacao ?? true)} onChange={(evento) => setFormulario({ ...formulario, permite_envio_cotacao: evento.target.checked })} /></label>
          <label>Padrão<input type="checkbox" checked={Boolean(formulario.padrao ?? false)} onChange={(evento) => setFormulario({ ...formulario, padrao: evento.target.checked })} /></label>
          <label>Ativa<input type="checkbox" checked={Boolean(formulario.ativo ?? true)} onChange={(evento) => setFormulario({ ...formulario, ativo: evento.target.checked })} /></label>
          <button className="primary">Salvar configuração</button>
        </form>
      )}
      <div className="tabelaWrap">
        <table>
          <thead>
            <tr>
              <th>Usuário</th>
              <th>Descrição</th>
              <th>Remetente</th>
              <th>SMTP</th>
              <th>Status</th>
              <th>Ações</th>
            </tr>
          </thead>
          <tbody>
            {linhas.map((linha) => (
              <tr key={String(linha.id)}>
                <td>{String(linha.usuario_nome ?? '-')}</td>
                <td>{String(linha.descricao ?? '-')}</td>
                <td>{String(linha.email_remetente ?? '-')}</td>
                <td>{String(linha.servidor_smtp ?? '-')}:{String(linha.porta_smtp ?? '-')}</td>
                <td>{String(linha.ativo ? 'Ativa' : 'Inativa')} · {String(linha.teste_status ?? 'Não testado')}</td>
                <td className="acoesTabela">
                  <button className="ghost" onClick={() => { setFormulario(linha); setAberto(true); }}>Alterar</button>
                  <button className="ghost" onClick={() => testar(Number(linha.id))}>Testar</button>
                </td>
              </tr>
            ))}
            {linhas.length === 0 && <tr><td colSpan={6}>Nenhuma configuração cadastrada.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function ConfiguracoesSistema({ empresaAtiva }: { empresaAtiva: EmpresaUsuario | null }) {
  const [empresa, setEmpresa] = useState<RegistroGenerico>({});
  const [parametros, setParametros] = useState<Record<string, string>>({});
  const [origensCotacao, setOrigensCotacao] = useState<RegistroGenerico[]>([]);
  const [motivosEscolha, setMotivosEscolha] = useState<RegistroGenerico[]>([]);
  const [motivosPrejuizo, setMotivosPrejuizo] = useState<RegistroGenerico[]>([]);
  const [novoMotivo, setNovoMotivo] = useState('');
  const [novoMotivoPrejuizo, setNovoMotivoPrejuizo] = useState('');
  const [mensagem, setMensagem] = useState('');
  const [erro, setErro] = useState('');
  const [resultadoTesteN8n, setResultadoTesteN8n] = useState('');

  useEffect(() => {
    setEmpresa({
      codigo_empresa: empresaAtiva?.codigo_empresa ?? '',
      razao_social: empresaAtiva?.razao_social ?? '',
      nome_fantasia: empresaAtiva?.nome_fantasia ?? '',
      nome_exibido: empresaAtiva?.nome_exibido ?? '',
      dominio_publico: empresaAtiva?.dominio_publico ?? '',
      caminho_logo: empresaAtiva?.caminho_logo ?? '',
      caminho_imagem_fundo: empresaAtiva?.caminho_imagem_fundo ?? '',
      ativa: true
    });
  }, [empresaAtiva]);

  useEffect(() => {
    listarParametrosSistema()
      .then((dados: any) => {
        const mapa: Record<string, string> = {};
        dados.forEach((item: any) => {
          mapa[String(item.chave)] = String(item.valor ?? '');
        });
        setParametros(mapa);
      })
      .catch(() => setParametros({}));
    listarOrigensComerciaisCotacao().then(setOrigensCotacao).catch(() => setOrigensCotacao([]));
    listarMotivosEscolhaTransportadora().then(setMotivosEscolha).catch(() => setMotivosEscolha([]));
    listarMotivosPrejuizoLogistico().then(setMotivosPrejuizo).catch(() => setMotivosPrejuizo([]));
  }, []);

  function alternarOrigemObrigatoria(origem: string) {
    const origemNormalizada = origem.trim().toUpperCase();
    const atuais = listarOrigensObrigatorias(parametros);
    const novas = atuais.includes(origemNormalizada)
      ? atuais.filter((item) => item !== origemNormalizada)
      : [...atuais, origemNormalizada];
    setParametros({ ...parametros, ORIGENS_OBRIGAM_TRANSPORTADORA_PEDIDO: novas.join(',') });
  }

  async function cadastrarMotivoEscolha() {
    if (!novoMotivo.trim()) {
      return;
    }
    await salvarMotivoEscolhaTransportadora({
      descricao: novoMotivo.trim(),
      ativo: true
    });
    setNovoMotivo('');
    setMotivosEscolha(await listarMotivosEscolhaTransportadora());
    setMensagem('Motivo cadastrado com sucesso.');
  }

  async function cadastrarMotivoPrejuizo() {
    if (!novoMotivoPrejuizo.trim()) {
      return;
    }
    await salvarMotivoPrejuizoLogistico({
      descricao: novoMotivoPrejuizo.trim(),
      ativo: true
    });
    setNovoMotivoPrejuizo('');
    setMotivosPrejuizo(await listarMotivosPrejuizoLogistico());
    setMensagem('Motivo de prejuízo logístico cadastrado com sucesso.');
  }

  async function testarMonitorN8n() {
    setMensagem('');
    setErro('');
    setResultadoTesteN8n('Consultando monitor n8n...');

    try {
      await salvarParametrosSistema([
        { chave: 'URL_MONITOR_N8N', valor: parametros.URL_MONITOR_N8N ?? 'http://192.168.1.70:5678/' },
        { chave: 'INTERVALO_MONITOR_N8N_MINUTOS', valor: parametros.INTERVALO_MONITOR_N8N_MINUTOS ?? '15' },
        { chave: 'LIMITE_ALERTA_INTEGRACAO_N8N_MINUTOS', valor: parametros.LIMITE_ALERTA_INTEGRACAO_N8N_MINUTOS ?? '30' }
      ]);
      const status = await obterStatusN8n();
      const texto = [
        `Status: ${status.cor ?? '-'}`,
        status.mensagem ? `Mensagem: ${status.mensagem}` : '',
        `URL: ${status.url_monitor ?? '-'}`,
        `Ultima consulta: ${formatarDataHoraBrasileira(status.ultima_consulta_em)}`,
        `Ultima integracao: ${status.ultima_integracao_em ? formatarDataHoraBrasileira(status.ultima_integracao_em) : 'sem registro'}`,
        `Detalhe: ${status.detalhe_tecnico ?? '-'}`
      ].filter(Boolean).join(' | ');
      setResultadoTesteN8n(texto);
      setMensagem('Teste do monitor n8n concluido.');
    } catch (error) {
      setResultadoTesteN8n('');
      setErro(error instanceof Error ? error.message : 'Nao foi possivel testar o monitor n8n.');
    }
  }

  function carregarImagem(campo: 'caminho_logo' | 'caminho_imagem_fundo', arquivo?: File) {
    if (!arquivo) {
      return;
    }

    const leitor = new FileReader();
    leitor.onload = () => setEmpresa((atual) => ({ ...atual, [campo]: String(leitor.result ?? '') }));
    leitor.readAsDataURL(arquivo);
  }

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    setMensagem('');
    setErro('');

    try {
      await salvarEmpresa(empresa);
      await salvarParametrosSistema([
        { chave: 'AMBIENTE_LINK_COTACAO', valor: parametros.AMBIENTE_LINK_COTACAO ?? 'HOMOLOGACAO' },
        { chave: 'URL_PUBLICA_COTACAO', valor: parametros.URL_PUBLICA_COTACAO ?? '' },
        { chave: 'URL_INTERNA_COTACAO', valor: parametros.URL_INTERNA_COTACAO ?? '' },
        { chave: 'VALOR_FRETE_COTADO_AUT_MAIOR_QUE', valor: parametros.VALOR_FRETE_COTADO_AUT_MAIOR_QUE ?? '' },
        { chave: 'DIFERENCA_FRETE_COTADO', valor: parametros.DIFERENCA_FRETE_COTADO ?? '' },
        { chave: 'PERCENTUAL_DIFERENCA_FRETE_COTADO_AUT', valor: parametros.PERCENTUAL_DIFERENCA_FRETE_COTADO_AUT ?? '' },
        { chave: 'PERCENTUAL_FRETE_COTADO_TOTAL', valor: parametros.PERCENTUAL_FRETE_COTADO_TOTAL ?? '' },
        { chave: 'DIAS_ACEITAVEL_DIFERENCA_PRAZO_PEDIDO_COTACAO', valor: parametros.DIAS_ACEITAVEL_DIFERENCA_PRAZO_PEDIDO_COTACAO ?? '' },
        { chave: 'HORA_INICIAL_EXPEDIENTE_COTACAO', valor: parametros.HORA_INICIAL_EXPEDIENTE_COTACAO ?? '08:00' },
        { chave: 'HORA_FINAL_EXPEDIENTE_COTACAO', valor: parametros.HORA_FINAL_EXPEDIENTE_COTACAO ?? '17:30' },
        { chave: 'HORA_CORTE_DIARIA_COTACAO', valor: parametros.HORA_CORTE_DIARIA_COTACAO ?? '09:00' },
        { chave: 'DIAS_EXPEDIENTE_COTACAO', valor: parametros.DIAS_EXPEDIENTE_COTACAO ?? 'SEG,TER,QUA,QUI,SEX,SAB' },
        { chave: 'URL_MONITOR_N8N', valor: parametros.URL_MONITOR_N8N ?? 'http://192.168.1.70:5678/' },
        { chave: 'INTERVALO_MONITOR_N8N_MINUTOS', valor: parametros.INTERVALO_MONITOR_N8N_MINUTOS ?? '15' },
        { chave: 'LIMITE_ALERTA_INTEGRACAO_N8N_MINUTOS', valor: parametros.LIMITE_ALERTA_INTEGRACAO_N8N_MINUTOS ?? '30' },
        { chave: 'ORIGENS_OBRIGAM_TRANSPORTADORA_PEDIDO', valor: parametros.ORIGENS_OBRIGAM_TRANSPORTADORA_PEDIDO ?? '' },
        { chave: 'MOTIVO_PADRAO_TRANSPORTADORA_PEDIDO_ID', valor: parametros.MOTIVO_PADRAO_TRANSPORTADORA_PEDIDO_ID ?? '' },
        { chave: 'CHECKLIST_TROCA_TRANSPORTADORA_FATURADA', valor: parametros.CHECKLIST_TROCA_TRANSPORTADORA_FATURADA ?? '' }
      ]);
      setMensagem('Configurações salvas com sucesso.');
    } catch (error) {
      setErro(error instanceof Error ? error.message : 'Falha ao salvar configurações.');
    }
  }

  return (
    <section className="painelTabela configuracoesPainel">
      <header>
        <div>
          <span>Configurações</span>
          <h2>Identidade visual do cliente</h2>
          <p>Identidade, marcas e URLs usadas nas telas internas e nos links enviados para transportadoras.</p>
        </div>
      </header>
      {mensagem && <div className="sucesso">{mensagem}</div>}
      {erro && <div className="alerta">{erro}</div>}
      <form className="formCadastro" onSubmit={salvar}>
        <fieldset className="campoLargo grupoConfiguracao grupoMonitorN8n">
          <legend>Monitor n8n / Integração</legend>
          <small>Controla o semáforo exibido no cabeçalho enquanto o usuário está logado.</small>
          <div className="gradeConfiguracaoInterna">
            <label>URL do n8n<input value={parametros.URL_MONITOR_N8N ?? 'http://192.168.1.70:5678/'} onChange={(evento) => setParametros({ ...parametros, URL_MONITOR_N8N: evento.target.value })} /></label>
            <label>Atualizar a cada (min)<input value={parametros.INTERVALO_MONITOR_N8N_MINUTOS ?? '15'} onChange={(evento) => setParametros({ ...parametros, INTERVALO_MONITOR_N8N_MINUTOS: evento.target.value })} /></label>
            <label>Alerta sem integração (min)<input value={parametros.LIMITE_ALERTA_INTEGRACAO_N8N_MINUTOS ?? '30'} onChange={(evento) => setParametros({ ...parametros, LIMITE_ALERTA_INTEGRACAO_N8N_MINUTOS: evento.target.value })} /></label>
          </div>
          <div className="linhaAcoesMonitor">
            <button type="button" className="ghost" onClick={testarMonitorN8n}>Testar n8n agora</button>
            {resultadoTesteN8n && <span>{resultadoTesteN8n}</span>}
          </div>
        </fieldset>
        <label>Nome exibido no topo<input value={String(empresa.nome_exibido ?? '')} onChange={(evento) => setEmpresa({ ...empresa, nome_exibido: evento.target.value })} /></label>
        <label>Descricao curta<input value={String(empresa.nome_fantasia ?? '')} onChange={(evento) => setEmpresa({ ...empresa, nome_fantasia: evento.target.value })} /></label>
        <label>Razao social<input value={String(empresa.razao_social ?? '')} onChange={(evento) => setEmpresa({ ...empresa, razao_social: evento.target.value })} /></label>
        <label>Codigo da empresa<input value={String(empresa.codigo_empresa ?? '')} onChange={(evento) => setEmpresa({ ...empresa, codigo_empresa: evento.target.value })} /></label>
        <label>Dominio publico<input value={String(empresa.dominio_publico ?? '')} onChange={(evento) => setEmpresa({ ...empresa, dominio_publico: evento.target.value })} /></label>
        <label>Logo do cliente<input value={String(empresa.caminho_logo ?? '')} onChange={(evento) => setEmpresa({ ...empresa, caminho_logo: evento.target.value })} /></label>
        <label>Escolher logo<input type="file" accept="image/png,image/jpeg,image/webp" onChange={(evento) => carregarImagem('caminho_logo', evento.target.files?.[0])} /></label>
        <label>Imagem de fundo<input value={String(empresa.caminho_imagem_fundo ?? '')} onChange={(evento) => setEmpresa({ ...empresa, caminho_imagem_fundo: evento.target.value })} /></label>
        <label>Escolher fundo<input type="file" accept="image/png,image/jpeg,image/webp" onChange={(evento) => carregarImagem('caminho_imagem_fundo', evento.target.files?.[0])} /></label>
        <label>Ambiente do link
          <select value={parametros.AMBIENTE_LINK_COTACAO ?? 'HOMOLOGACAO'} onChange={(evento) => setParametros({ ...parametros, AMBIENTE_LINK_COTACAO: evento.target.value })}>
            <option value="HOMOLOGACAO">HOMOLOGACAO</option>
            <option value="PRODUCAO">PRODUCAO</option>
          </select>
        </label>
        <label>Link publico<input value={parametros.URL_PUBLICA_COTACAO ?? ''} onChange={(evento) => setParametros({ ...parametros, URL_PUBLICA_COTACAO: evento.target.value })} /></label>
        <label>Link interno<input value={parametros.URL_INTERNA_COTACAO ?? ''} onChange={(evento) => setParametros({ ...parametros, URL_INTERNA_COTACAO: evento.target.value })} /></label>
        <label>Valor frete cotado aut. maior que<input value={parametros.VALOR_FRETE_COTADO_AUT_MAIOR_QUE ?? ''} onChange={(evento) => setParametros({ ...parametros, VALOR_FRETE_COTADO_AUT_MAIOR_QUE: evento.target.value })} /></label>
        <label>Diferença frete cotado<input value={parametros.DIFERENCA_FRETE_COTADO ?? ''} onChange={(evento) => setParametros({ ...parametros, DIFERENCA_FRETE_COTADO: evento.target.value })} /></label>
        <label>% diferença frete cotado aut.<input value={parametros.PERCENTUAL_DIFERENCA_FRETE_COTADO_AUT ?? ''} onChange={(evento) => setParametros({ ...parametros, PERCENTUAL_DIFERENCA_FRETE_COTADO_AUT: evento.target.value })} /></label>
        <label>Dias aceitáveis prazo pedido x cotação<input value={parametros.DIAS_ACEITAVEL_DIFERENCA_PRAZO_PEDIDO_COTACAO ?? ''} onChange={(evento) => setParametros({ ...parametros, DIAS_ACEITAVEL_DIFERENCA_PRAZO_PEDIDO_COTACAO: evento.target.value })} /></label>
        <label>% frete cotado com o total<input value={parametros.PERCENTUAL_FRETE_COTADO_TOTAL ?? ''} onChange={(evento) => setParametros({ ...parametros, PERCENTUAL_FRETE_COTADO_TOTAL: evento.target.value })} /></label>
        <label>Hora inicial expediente<input type="time" value={parametros.HORA_INICIAL_EXPEDIENTE_COTACAO ?? '08:00'} onChange={(evento) => setParametros({ ...parametros, HORA_INICIAL_EXPEDIENTE_COTACAO: evento.target.value })} /></label>
        <label>Hora final expediente<input type="time" value={parametros.HORA_FINAL_EXPEDIENTE_COTACAO ?? '17:30'} onChange={(evento) => setParametros({ ...parametros, HORA_FINAL_EXPEDIENTE_COTACAO: evento.target.value })} /></label>
        <label>Hora de corte diário<input type="time" value={parametros.HORA_CORTE_DIARIA_COTACAO ?? '09:00'} onChange={(evento) => setParametros({ ...parametros, HORA_CORTE_DIARIA_COTACAO: evento.target.value })} /></label>
        <fieldset className="campoLargo grupoConfiguracao">
          <legend>Dias de expediente da cotação</legend>
          <div className="chipsSelecao">
            {[
              ['SEG', 'Segunda'],
              ['TER', 'Terça'],
              ['QUA', 'Quarta'],
              ['QUI', 'Quinta'],
              ['SEX', 'Sexta'],
              ['SAB', 'Sábado']
            ].map(([codigo, nome]) => {
              const dias = String(parametros.DIAS_EXPEDIENTE_COTACAO ?? 'SEG,TER,QUA,QUI,SEX,SAB').split(',').map((dia) => dia.trim().toUpperCase()).filter(Boolean);
              const selecionado = dias.includes(codigo);
              return (
                <label key={codigo} className={selecionado ? 'chipOpcao ativo' : 'chipOpcao'}>
                  <input
                    type="checkbox"
                    checked={selecionado}
                    onChange={() => {
                      const proximos = selecionado ? dias.filter((dia) => dia !== codigo) : [...dias, codigo];
                      setParametros({ ...parametros, DIAS_EXPEDIENTE_COTACAO: proximos.join(',') });
                    }}
                  />
                  {nome}
                </label>
              );
            })}
          </div>
        </fieldset>
        <fieldset className="campoLargo grupoConfiguracao">
          <legend>Obriga transportadora do Pedido para</legend>
          <small>Selecione as origens comerciais em que a transportadora definida no pedido deve ser obrigatória.</small>
          <div className="chipsSelecao">
            {origensCotacao.map((item) => {
              const origem = String(item.origem_comercial ?? '');
              const selecionada = listarOrigensObrigatorias(parametros).includes(origem.trim().toUpperCase());
              return (
                <label key={origem} className={selecionada ? 'chipOpcao ativo' : 'chipOpcao'}>
                  <input type="checkbox" checked={selecionada} onChange={() => alternarOrigemObrigatoria(origem)} />
                  {origem}
                </label>
              );
            })}
            {origensCotacao.length === 0 && <small>Nenhuma origem encontrada em cotações ativas.</small>}
          </div>
        </fieldset>
        <label>Motivo padrão para transportadora do Pedido
          <select value={parametros.MOTIVO_PADRAO_TRANSPORTADORA_PEDIDO_ID ?? ''} onChange={(evento) => setParametros({ ...parametros, MOTIVO_PADRAO_TRANSPORTADORA_PEDIDO_ID: evento.target.value })}>
            <option value="">Selecionar motivo</option>
            {motivosEscolha.filter((item) => item.ativo !== false).map((item) => <option key={String(item.id)} value={String(item.id)}>{String(item.descricao)}</option>)}
          </select>
        </label>
        <label className="campoLargo">
          Checklist ao trocar transportadora escolhida faturada
          <small>Texto exibido quando o pedido já tem transportadora escolhida e faturamento. Pode usar emoji.</small>
          <textarea
            value={parametros.CHECKLIST_TROCA_TRANSPORTADORA_FATURADA ?? ''}
            onChange={(evento) => setParametros({ ...parametros, CHECKLIST_TROCA_TRANSPORTADORA_FATURADA: evento.target.value })}
            placeholder="Ex.: ✅ Avisar faturamento&#10;✅ Revisar ERP&#10;✅ Conferir CT-e e logística"
          />
        </label>
        <button className="primary">Salvar configuracoes</button>
      </form>
      <section className="painelSecundarioCadastro">
        <header>
          <div>
            <span>Cadastro auxiliar</span>
            <h3>Motivos de escolha da transportadora</h3>
            <p>Use para justificar escolhas que não foram a melhor oferta.</p>
          </div>
        </header>
        <div className="linhaCadastroRapido">
          <input placeholder="Novo motivo" value={novoMotivo} onChange={(evento) => setNovoMotivo(evento.target.value)} />
          <button type="button" className="ghost" onClick={cadastrarMotivoEscolha}>Cadastrar motivo</button>
        </div>
        <div className="chipsSelecao">
          {motivosEscolha.map((item) => <span className={item.ativo === false ? 'chipLeitura inativo' : 'chipLeitura'} key={String(item.id)}>{String(item.descricao)}</span>)}
          {motivosEscolha.length === 0 && <span className="chipLeitura inativo">Nenhum motivo cadastrado</span>}
        </div>
      </section>
      <section className="painelSecundarioCadastro">
        <header>
          <div>
            <span>Cadastro auxiliar</span>
            <h3>Motivos de prejuízo logístico</h3>
            <p>Use quando a transportadora escolhida ficar mais cara que a cotação automática.</p>
          </div>
        </header>
        <div className="linhaCadastroRapido">
          <input placeholder="Novo motivo de prejuízo" value={novoMotivoPrejuizo} onChange={(evento) => setNovoMotivoPrejuizo(evento.target.value)} />
          <button type="button" className="ghost" onClick={cadastrarMotivoPrejuizo}>Cadastrar motivo</button>
        </div>
        <div className="chipsSelecao">
          {motivosPrejuizo.map((item) => <span className={item.ativo === false ? 'chipLeitura inativo' : 'chipLeitura'} key={String(item.id)}>{String(item.descricao)}</span>)}
          {motivosPrejuizo.length === 0 && <span className="chipLeitura inativo">Nenhum motivo cadastrado</span>}
        </div>
      </section>
    </section>
  );
}

function SelecaoModulo({
  usuario,
  empresaAtiva,
  empresas,
  aoTrocarEmpresa,
  aoAbrirModulo,
  aoSair
}: {
  usuario: UsuarioLogado;
  empresaAtiva: EmpresaUsuario | null;
  empresas: EmpresaUsuario[];
  aoTrocarEmpresa: (empresaId: number) => void;
  aoAbrirModulo: (modulo: ModuloAtual) => void;
  aoSair: () => void;
}) {
  const moduloFrota = {
    id: 'frota',
    nome: 'Frota',
    descricao: 'Gestao de veiculos, despesas, importacao, validacao, auditoria e integracao com ERP.'
  };
  const moduloKmMobile = {
    id: 'km_mobile',
    nome: 'KM - Mobile',
    descricao: 'Aplicativo mobile para motoristas e mecanicos apontarem KM pelo celular.'
  };
  const moduloLogistica = {
    id: 'logistica',
    nome: 'Logistica',
    descricao: 'Montagem de cargas, leitura de notas, MDF-e, romaneio e percursos por UF.'
  };
  const podeCotacao = usuario.superadmin || usuario.administrador || usuario.permissoes?.includes('UTILIZA_COTACAO_FRETE');
  const podePim = usuario.superadmin || usuario.administrador || usuario.permissoes?.some(p=>['VISUALIZAR_CADASTRO_PRODUTO_CENTRAL','PIM_VISUALIZAR_DASHBOARD','PIM_VISUALIZAR_APROVACAO','PIM_APROVAR','APROVAR_PRODUTO_PIM','PIM_REJEITAR'].includes(p));
  const podeBi = usuario.permissoes?.includes('BI_WORKFLOW_CONSULTAR') || usuario.superadmin || usuario.administrador || usuario.permissoes?.includes('VISUALIZAR_BUSINESS_INTELLIGENCE') || usuario.permissoes?.includes('BI_VISUALIZAR_CONTAS_RECEBER') || usuario.permissoes?.includes('BI_VISUALIZAR_AMAZON');
  const podeFrota = usuario.superadmin || usuario.administrador || usuario.permissoes?.includes('FROTA_ACESSAR');
  const podeKmMobile = usuario.superadmin || usuario.administrador || usuario.permissoes?.includes('FROTA_MOBILE_KM') || usuario.permissoes?.includes('FROTA_LANCAR_KM');
  const podeLogistica = usuario.superadmin || usuario.administrador || usuario.permissoes?.includes('LOGISTICA_ACESSAR');

  return (
    <main className="selecaoModulo">
      <section className="selecaoModuloTopo">
        <div>
          <span>Control S Hub</span>
          <h1>Selecione o módulo</h1>
          <p>{usuario.nome}</p>
        </div>
        <div className="selecaoModuloAcoes">
          <select value={empresaAtiva?.id ?? ''} onChange={(evento) => aoTrocarEmpresa(Number(evento.target.value))}>
            {empresas.map((empresa) => (
              <option key={empresa.id} value={empresa.id}>{empresa.nome_exibido ?? empresa.nome_fantasia}</option>
            ))}
          </select>
          <button className="ghost" onClick={aoSair}>Sair</button>
        </div>
      </section>
      <section className="modulosGrid">
        {podeCotacao && <button className="moduloCard" onClick={() => aoAbrirModulo('cotacao_frete')}>
          <strong><LogoCotacaoFrete /></strong>
          <span>{moduloCotacao.nome}</span>
          <small>{podeCotacao ? moduloCotacao.descricao : 'Sem permissão: UTILIZA_COTACAO_FRETE'}</small>
        </button>}
        {podePim && <button className="moduloCard" onClick={() => aoAbrirModulo('cadastro_produto_central')}>
          <strong><LogoProdutoCentral /></strong>
          <span>{moduloCadastroProduto.nome}</span>
          <small>{podePim ? moduloCadastroProduto.descricao : 'Sem permissao: VISUALIZAR_CADASTRO_PRODUTO_CENTRAL'}</small>
        </button>}
        {podeBi && <button className="moduloCard moduloCardBi" onClick={() => aoAbrirModulo('business_intelligence')}>
          <strong><BarChart3 size={42} /></strong>
          <span>{moduloBusinessIntelligence.nome}</span>
          <small>{podeBi ? moduloBusinessIntelligence.descricao : 'Sem permissao: VISUALIZAR_BUSINESS_INTELLIGENCE ou BI_VISUALIZAR_CONTAS_RECEBER'}</small>
        </button>}
        {podeFrota && <button className="moduloCard" onClick={() => aoAbrirModulo('frota')}>
          <strong><LogoFrota /></strong>
          <span>{moduloFrota.nome}</span>
          <small>{podeFrota ? moduloFrota.descricao : 'Sem permissao: FROTA_ACESSAR'}</small>
        </button>}
        {podeLogistica && <button className="moduloCard" onClick={() => aoAbrirModulo('logistica')}>
          <strong><LogoLogistica /></strong>
          <span>{moduloLogistica.nome}</span>
          <small>{moduloLogistica.descricao}</small>
        </button>}
        {podeKmMobile && <button className="moduloCard moduloCardKmMobile" onClick={() => aoAbrirModulo('km_mobile')}>
          <strong><LogoKm /></strong>
          <span>{moduloKmMobile.nome}</span>
          <small>{moduloKmMobile.descricao}</small>
        </button>}
      </section>
    </main>
  );
}

export function App() {
  const [restaurandoSessao,RSessao]=useState(()=>Boolean(localStorage.getItem('controlSHubToken'))),[erroRestauracao,ERSessao]=useState(''),[tentativaSessao,TSessao]=useState(0);
  const [usuario, setUsuario] = useState<UsuarioLogado | null>(null);
  const [empresas, setEmpresas] = useState<EmpresaUsuario[]>([]);
  const [empresaAtiva, setEmpresaAtiva] = useState<EmpresaUsuario | null>(null);
  const [tela, setTela] = useState<TelaAtual>(() => obterTelaPelaRota());
  const [moduloAberto, setModuloAberto] = useState(false);
  const [moduloAtual, setModuloAtual] = useState<ModuloAtual>(() => obterModuloPelaRota());
  const [menuRecolhido, setMenuRecolhido] = useState(true);
 const [mobileLogistica,ML]=useState(()=>window.matchMedia('(max-width: 760px)').matches),[menuMobileAberto,MA]=useState(false),[editarMenusMobile,EM]=useState(false),[rascunhoMobile,RM]=useState<string[]>([]),[erroMenusMobile,ErroMM]=useState(''),[salvandoMenusMobile,SalvarMM]=useState(false);
 useEffect(()=>{const media=window.matchMedia('(max-width: 760px)'),alterar=()=>{ML(media.matches);MA(false);};media.addEventListener('change',alterar);return()=>media.removeEventListener('change',alterar);},[]);
 useEffect(()=>{if(!menuMobileAberto)return;const key=(e:KeyboardEvent)=>{if(e.key==='Escape')MA(false);};document.addEventListener('keydown',key);return()=>document.removeEventListener('keydown',key);},[menuMobileAberto]);
  const [perfisCadastro, setPerfisCadastro] = useState<RegistroGenerico[]>([]);
  const [usuariosDecisCadastro,setUsuariosDecisCadastro]=useState<RegistroGenerico[]>([]),[erroUsuariosDecis,setErroUsuariosDecis]=useState('');
  const [usuariosCadastro, setUsuariosCadastro] = useState<RegistroGenerico[]>([]);
  const [emailConfiguracoesCadastro, setConfiguracoesEmailCadastro] = useState<RegistroGenerico[]>([]);
  const [cotacaoParaAbrir, setCotacaoParaAbrir] = useState<string | number | null>(null);
  const [menuArrastado, setMenuArrastado] = useState<TelaAtual | null>(null);
  const [preferenciasInterface, setPreferenciasInterface] = useState<Record<string, unknown>>({});
  const [ordemMenus, setOrdemMenus] = useState<TelaAtual[]>(() => {
    const salvo = localStorage.getItem('controlSHubMenuOrdem');
    return salvo ? JSON.parse(salvo) : menus.map((item: any) => item.id);
  });

  function aoEntrar(usuarioLogado: UsuarioLogado, empresasUsuario: EmpresaUsuario[]) {
    const preferencias = usuarioLogado.preferencias_interface ?? {};
    const ordemMenusUsuario = Array.isArray(preferencias.ordem_menus)
      ? preferencias.ordem_menus.filter((id): id is TelaAtual => menus.some((menu) => menu.id === id))
      : [];

    setUsuario(usuarioLogado);
    setEmpresas(empresasUsuario);
    setEmpresaAtiva(empresasUsuario.find((empresa) => empresa.padrao) ?? empresasUsuario[0] ?? null);
    setPreferenciasInterface(preferencias);
    setMenuRecolhido(preferencias.menu_recolhido===undefined?true:Boolean(preferencias.menu_recolhido));
    if (ordemMenusUsuario.length) {
      setOrdemMenus([...ordemMenusUsuario, ...menus.map((item: any) => item.id).filter((id) => !ordemMenusUsuario.includes(id))]);
    }
    const telaRota = obterTelaPelaRota();
    setTela(telaRota);
    setModuloAtual(obterModuloPelaRota());
    setModuloAberto(window.location.pathname !== '/');
  }



  function sair() {
    localStorage.removeItem('controlSHubToken');
    setUsuario(null);
    setModuloAberto(false);
    window.history.replaceState(null, '', '/');
  }

  async function alterarEmpresaAtiva(empresaId: number) {
    const retorno = await trocarEmpresa(empresaId);
    localStorage.setItem('controlSHubToken', retorno.token);
    setEmpresaAtiva(retorno.empresa);
    setUsuario((atual) => atual ? { ...atual, empresaAtivaId: retorno.empresa.id, permissoes: retorno.permissoes } : atual);
  }

  function salvarPreferenciasLocais(preferencias: Record<string, unknown>) {
    setPreferenciasInterface((atuais) => ({ ...atuais, ...preferencias }));
    salvarPreferenciasInterface(preferencias).catch(() => undefined);
  }

  function alternarMenuRecolhido() {
    const novoValor = !menuRecolhido;
    setMenuRecolhido(novoValor);
    salvarPreferenciasLocais({ menu_recolhido: novoValor });
  }


  useEffect(() => {
    const tokenSalvo=localStorage.getItem('controlSHubToken');if(!tokenSalvo||usuario){RSessao(false);return;}
    let ativo=true,timer:ReturnType<typeof setTimeout>|undefined;RSessao(true);
    obterSessaoAtualLocal().then(dados=>{if(!ativo||localStorage.getItem('controlSHubToken')!==tokenSalvo)return;aoEntrar({...dados.usuario,permissoes:dados.permissoes},dados.empresas);ERSessao('');RSessao(false);})
    .catch(e=>{if(!ativo)return;if(e.status===401||e.status===403){if(localStorage.getItem('controlSHubToken')===tokenSalvo)localStorage.removeItem('controlSHubToken');RSessao(false);return;}ERSessao('Conexão temporariamente indisponível. Sua sessão foi preservada; tentando reconectar…');timer=setTimeout(()=>TSessao(v=>v+1),5000);});
    return()=>{ativo=false;if(timer)clearTimeout(timer);};
  },[usuario,tentativaSessao]);

  useEffect(() => {
    const aoAlterarRota = () => {
      const telaRota = obterTelaPelaRota();
      setTela(telaRota);
      setModuloAtual(obterModuloPelaRota());
      if (window.location.pathname !== '/') {
        setModuloAberto(true);
      }
    };

    window.addEventListener('popstate', aoAlterarRota);
    return () => window.removeEventListener('popstate', aoAlterarRota);
  }, []);

  useEffect(() => {
    if (usuario) {
      listarPerfis().then(setPerfisCadastro).catch(() => setPerfisCadastro([]));
      listarUsuarios().then(setUsuariosCadastro).catch(() => setUsuariosCadastro([]));
      listarConfiguracoesEmail().then(setConfiguracoesEmailCadastro).catch(() => setConfiguracoesEmailCadastro([]));
    }
  }, [usuario]);

  useEffect(()=>{if(!usuario||!['usuarios','biUsuarios','pimUsuarios'].includes(tela)||(!usuario.administrador&&!usuario.superadmin))return;let ativo=true;setErroUsuariosDecis('');consultarWmsCadastro<RegistroGenerico[]>('usuarios-decis').then(r=>{if(ativo)setUsuariosDecisCadastro(r);}).catch(e=>{if(ativo)setErroUsuariosDecis('Não foi possível carregar os usuários do Decis. Reabra a tela para tentar novamente. '+e.message);});return()=>{ativo=false;};},[usuario?.id,usuario?.empresaAtivaId,tela]);
  const tokenPublico = window.location.pathname.startsWith('/cotacao/token/')
    ? window.location.pathname.replace('/cotacao/token/', '')
    : '';
  const portalTransportadora = window.location.pathname.toLowerCase().replace(/\/$/, '') === '/portal/transportadora';

  const menusBase = moduloAtual === 'cadastro_produto_central'
    ? menusCadastroProduto
    : moduloAtual === 'business_intelligence'
      ? menusBusinessIntelligence as { id: TelaAtual; nome: string; icone: typeof LayoutDashboard }[]
      : moduloAtual === 'frota'
        ? menusFrota as { id: TelaAtual; nome: string; icone: typeof LayoutDashboard }[]
        : moduloAtual === 'logistica'
          ? [
            ...(menusLogistica as { id: TelaAtual; nome: string; icone: typeof LayoutDashboard; grupo?: string }[]),
            ...((usuario?.administrador || usuario?.superadmin) ? menusAdminModulo.map(item => ({ ...item, grupo: 'Configurações' })) : [])
          ]
          : menus;
  const podeVerMenuAtual = (item: { id: TelaAtual }) => {
    if (!usuario) {
      return true;
    }
    if (moduloAtual === 'cadastro_produto_central') {
      return usuarioPodeVerMenuPim(usuario, item.id);
    }
    if (moduloAtual === 'business_intelligence') {
      return usuarioPodeVerMenuBi(usuario, item.id);
    }
    if (moduloAtual === 'frota') {
      return usuarioPodeVerMenuFrota(usuario, item.id);
    }
    if (moduloAtual === 'logistica') {
      const menu=menusBase.find(m=>m.id===item.id) as {grupo?:string}|undefined;
      if(menu?.grupo==='Configurações'&&item.id!=='logisticaExcecoesSerie'&&item.id!=='logisticaVeiculosTransportadora'&&!podeVerConfiguracoesLogistica(usuario))return false;
      if(menusAdminModulo.some(m=>m.id===item.id))return Boolean(usuario.administrador||usuario.superadmin);
      return usuarioPodeVerMenuLogistica(usuario, item.id);
    }
    return usuarioPodeVerMenu(usuario, item.id);
  };
  const menusPermitidos = usuario ? menusBase.filter((item) => podeVerMenuAtual(item)) : [];
  const menusOrdenados = ordemMenus
    .map((id) => menusPermitidos.find((item: any) => item.id === id))
    .filter(Boolean) as typeof menusBase;
  const menusDesktop = [
    ...menusOrdenados,
    ...menusPermitidos.filter((item) => !menusOrdenados.some((menu) => menu.id === item.id))
  ];
  const menusMobile=configurarNavegacaoMobile(menusDesktop,preferenciasInterface.logistica_menus_mobile);
  const menusVisiveis=moduloAtual==='logistica'&&mobileLogistica?menusMobile:menusDesktop;
  const titulo = menusBase.find((item: any) => item.id === tela)?.nome ?? 'Control S Hub';
  const telaAtualPermitida = usuario ? podeVerMenuAtual({ id: tela })&&(!(moduloAtual==='logistica'&&mobileLogistica)||menusMobile.some(m=>m.id===tela)) : true;

  useEffect(() => {
    if (usuario && moduloAberto && !telaAtualPermitida && menusVisiveis.length) {
      setTela(menusVisiveis[0].id);
      navegarParaTela(menusVisiveis[0].id, true);
    }
  }, [usuario, moduloAberto, telaAtualPermitida, menusVisiveis, tela]);

  if (tokenPublico) {
    return <PaginaPublicaCotacao token={tokenPublico} />;
  }

  if (portalTransportadora) {
    return <PortalTransportadora />;
  }

  if (!usuario) {
    if(restaurandoSessao)return <main className="loginPagina"><section className="loginCard" role="status"><h2>Restabelecendo sua sessão</h2><p>{erroRestauracao||'Conectando ao Control S Hub…'}</p><button type="button" onClick={()=>TSessao(v=>v+1)}>Tentar agora</button></section></main>;
    return <Login aoEntrar={aoEntrar} />;
  }

  if (!moduloAberto) {
    return (
      <SelecaoModulo
        usuario={usuario}
        empresaAtiva={empresaAtiva}
        empresas={empresas}
        aoTrocarEmpresa={alterarEmpresaAtiva}
        aoAbrirModulo={(modulo) => {
          const telaInicial = modulo === 'cadastro_produto_central'
            ? 'pimDashboard'
            : modulo === 'business_intelligence'
              ? (usuarioPodeBi(usuario, ['VISUALIZAR_BUSINESS_INTELLIGENCE']) ? 'biDashboards' : usuarioPodeBi(usuario, ['BI_VISUALIZAR_CONTAS_RECEBER']) ? 'biContasReceber' : usuarioPodeBi(usuario, ['BI_WORKFLOW_CONSULTAR']) ? 'biWorkflow' : 'biAmazon')
              : modulo === 'frota'
                ? 'frotaDashboard'
                : modulo === 'logistica'
                  ? 'logisticaCargas'
                  : modulo === 'km_mobile'
                    ? 'frotaKmMobile'
                    : 'dashboard';
          setModuloAtual(modulo);
          setTela(telaInicial);
          setModuloAberto(true);
          navegarParaTela(telaInicial, true);
        }}
        aoSair={sair}
      />
    );
  }

  if (!telaAtualPermitida && menusVisiveis.length) {
    return null;
  }

  if (tela === 'frotaKmMobile' || moduloAtual === 'km_mobile') {
    return <ApontamentoKmMobileFrota usuario={usuario} empresaAtiva={empresaAtiva} aoSair={sair} />;
  }

  function reordenarMenu(destino: TelaAtual) {
    if (!menuArrastado || menuArrastado === destino) {
      return;
    }
    const novaOrdem = ordemMenus.filter((id) => id !== menuArrastado);
    novaOrdem.splice(novaOrdem.indexOf(destino), 0, menuArrastado);
    setOrdemMenus(novaOrdem);
    localStorage.setItem('controlSHubMenuOrdem', JSON.stringify(novaOrdem));
    salvarPreferenciasLocais({ ordem_menus: novaOrdem });
    setMenuArrastado(null);
  }

  if(!telaAtualPermitida&&moduloAberto)return <div className="logisticaAcessoRestrito" role="status"><p>{menusVisiveis.length?'Abrindo uma rotina permitida…':'Nenhuma rotina está liberada para este usuário nesta visualização.'}</p><button onClick={sair}>Sair</button></div>;

  return (
    <div className={(menuRecolhido ? 'appShell compacta' : 'appShell')+(moduloAtual==='logistica'?' appLogistica':'')+(moduloAtual==='logistica'&&mobileLogistica?(menuMobileAberto?' mobileMenuAberto':' mobileMenuFechado'):'')}>
      {moduloAtual==='logistica'&&mobileLogistica&&<><button type="button" className="logisticaAbrirMenu" aria-label={menuMobileAberto?'Fechar menu':'Abrir menu'} aria-expanded={menuMobileAberto} aria-controls="menu-lateral-hub" onClick={()=>MA(!menuMobileAberto)}>{menuMobileAberto?'✕':'☰'}</button>{menuMobileAberto&&<button type="button" className="logisticaFundoMenu" aria-label="Fechar navegação" onClick={()=>MA(false)}/>}</>}
      <aside id="menu-lateral-hub" aria-label="Navegação principal">
        <div className="marca">
          <img src="/brand/logo-s-novo.jpg" alt="Control S" />
          <div>
            <strong>Control S</strong>
            <span>Hub</span>
          </div>
        </div>
        <nav>
          {(() => {
            const renderMenu = (item: any) => {
              const Icone = item.icone;
              return (
                <a
                  className={tela === item.id ? 'menuLink active' : 'menuLink'}
                  href={rotasPorTela[item.id as TelaAtual] ?? '/Dashboard'}
                  aria-current={tela === item.id ? 'page' : undefined}
                  draggable={!mobileLogistica}
                  key={item.id}
                  onClick={(evento) => {
                    if (evento.defaultPrevented || evento.button !== 0 || evento.ctrlKey || evento.metaKey || evento.shiftKey || evento.altKey) return;
                    evento.preventDefault();
                    setTela(item.id); navegarParaTela(item.id); setModuloAberto(true); MA(false);
                  }}
                  onDragStart={() => setMenuArrastado(item.id)}
                  onDragOver={(evento) => evento.preventDefault()}
                  onDrop={() => reordenarMenu(item.id)}
                  title={item.nome + " · Botão direito para abrir em outra guia. Arraste para reorganizar."}
                >
                  <Icone size={17} />
                  {item.nome}
                </a>
              );
            };



            const menusSemGrupo = menusVisiveis.filter((item: any) => !item.grupo);
            const gruposConhecidos = [
              { nome: 'WorkFlow', icone: LayoutDashboard },
              { nome: 'Carga', icone: Truck },
              { nome: 'Estoque', icone: Boxes },
              { nome: 'Cadastros Auxiliares', icone: Boxes },
              { nome: 'Financeiro', icone: WalletCards },
              { nome: 'E-commerce', icone: Boxes },
              { nome: 'Configurações', icone: Settings }
            ];
            return (
              <>
                {menusSemGrupo.map(renderMenu)}
                {[...gruposConhecidos.map(g=>g.nome).filter(nome=>menusVisiveis.some((item:any)=>item.grupo===nome)), ...new Set(menusVisiveis.map((item:any)=>item.grupo).filter((nome:any)=>nome&&!gruposConhecidos.some(g=>g.nome===nome)))].map((nome:any) => {
                  const grupo = gruposConhecidos.find(g=>g.nome===nome) ?? {nome,icone:Boxes};
                  const itens = menusVisiveis.filter((item: any) => item.grupo === grupo.nome);
                  if (!itens.length) return null;
                  const GrupoIcone = grupo.icone;
                  return (
                    <details className="menuGrupoModulo" key={moduloAtual+":"+grupo.nome}>
                      <summary><GrupoIcone size={17} />{grupo.nome}</summary>
                      <div>{itens.map(renderMenu)}</div>
                    </details>
                  );
                })}
              </>
            );
          })()}
        </nav>
        {moduloAtual==='logistica'&&mobileLogistica&&<button type="button" className="logisticaConfigMenuMovel" title="Escolher menus do celular" onClick={()=>{RM(menusMobile.map(m=>m.id));ErroMM('');EM(true);}}><SlidersHorizontal size={16}/><span>Menus no celular</span></button>}
        {moduloAtual==='logistica'&&mobileLogistica&&<div className="logisticaAcoesMenuMobile"><button type="button" onClick={()=>{MA(false);setModuloAberto(false);window.history.pushState(null,'','/');}}>Módulos</button><button type="button" onClick={sair}><LogOut size={16}/>Sair</button></div>}
        <button className="collapse" onClick={()=>{if(moduloAtual==='logistica'&&mobileLogistica)MA(false);else alternarMenuRecolhido();}}>
          {moduloAtual==='logistica'&&mobileLogistica?'Fechar menu':menuRecolhido ? '⬺' : '⬹ Recolher menu'}
        </button>
      </aside>
      {editarMenusMobile&&moduloAtual==='logistica'&&<ModalWms titulo="Menus da Logística no celular" fechar={()=>EM(false)}><p>Escolha as rotinas que aparecerão no celular ou coletor. Sua seleção respeita as permissões de acesso.</p><div className="logisticaSelecaoMenus">{menusDesktop.map(m=><label key={m.id}><input type="checkbox" checked={rascunhoMobile.includes(m.id)} onChange={e=>RM(e.target.checked?[...rascunhoMobile,m.id]:rascunhoMobile.filter(id=>id!==m.id))}/><span>{m.nome}</span><small>{(m as any).grupo}</small></label>)}</div>{erroMenusMobile&&<p role="alert">{erroMenusMobile}</p>}<footer className="wmsActions"><button type="button" className="ghost" onClick={()=>RM(menusDesktop.map(m=>m.id))}>Selecionar todos</button><button type="button" className="ghost" onClick={()=>RM(menusDesktop.filter(m=>(m as any).grupo==='Estoque').map(m=>m.id))}>Somente Estoque</button><button type="button" disabled={salvandoMenusMobile||!rascunhoMobile.length} onClick={async()=>{SalvarMM(true);try{await salvarPreferenciasInterface({logistica_menus_mobile:rascunhoMobile});setPreferenciasInterface(p=>({...p,logistica_menus_mobile:rascunhoMobile}));EM(false);MA(false);}catch(e){ErroMM((e as Error).message);}finally{SalvarMM(false);}}}>{salvandoMenusMobile?'Salvando…':'Salvar menus'}</button></footer></ModalWms>}
      <main className={moduloAtual === 'logistica' ? 'mainLogistica' : undefined}>
        <header className="topbar">
          <div className="topbarTitulo">
            <LogoModuloTopo moduloAtual={moduloAtual} />
            <div>
              <span className="eyebrow linhaMonitorHub">Control S Hub - {nomeModuloTopo(moduloAtual)} <SemaforoN8n moduloAtual={moduloAtual} /></span>
              <h1>{titulo}</h1>
            </div>
          </div>
          {empresas.length > 1 && (
            <select value={empresaAtiva?.id ?? ''} onChange={(evento) => alterarEmpresaAtiva(Number(evento.target.value))}>
              {empresas.map((empresa) => (
                <option key={empresa.id} value={empresa.id}>{empresa.nome_exibido ?? empresa.nome_fantasia}</option>
              ))}
            </select>
          )}
          <div className="empresaTopo">
            <img src={empresaAtiva?.caminho_logo || '/brand/logo-s-novo.jpg'} alt={empresaAtiva?.nome_fantasia ?? 'Empresa'} />
            <div>
              <small>{empresaAtiva?.nome_fantasia ?? 'Empresa ativa'}</small>
              <strong>{empresaAtiva?.nome_exibido ?? empresaAtiva?.razao_social ?? ''}</strong>
            </div>
          </div>
          {!(moduloAtual==='logistica'&&mobileLogistica)&&<FonteDaTela tela={tela} usuario={usuario} />}
          <button className="ghost" onClick={sair}>
            <LogOut size={15} />
            Sair
          </button>
          <button className="ghost" onClick={() => { setModuloAberto(false); window.history.pushState(null, '', '/'); }}>Módulos</button>
        </header>
        {String(tela).startsWith('frota') && <ModuloFrota tela={tela as TelaFrota} />}
        {String(tela).startsWith('logistica') && <ModuloLogistica tela={tela as TelaLogistica} usuario={usuario} empresaAtiva={empresaAtiva} renderDetalheCotacao={id=><DetalheCotacaoExpedicao key={id} id={id} usuario={usuario}/>} />}
        {tela === 'pimDashboard' && <DashboardPim />}
        {tela === 'pimProdutos' && <ProdutosPim />}
        {tela === 'pimConjuntos' && <ProdutosPim modo="conjuntos" />}
        {tela === 'pimSkus' && <ProdutosPim />}
        {tela === 'pimComponentes' && <ProdutosPim />}
        {tela === 'pimAtributos' && <AtributosPim />}
        {tela === 'pimCanais' && <AtributosPim modo="canais" />}
        {tela === 'pimConcorrentesDePara' && <ConcorrentesDeParaPim />}
        {tela === 'pimConcorrentes' && <ComparacaoConcorrentesPim usuario={usuario} />}
        {tela === 'pimImportacao' && <ImportacaoPim />}

        {tela === 'pimSqlConexoes' && <ConexoesSqlServerPim />}
        {tela === 'pimSqlCargas' && <CargaSqlServerPim />}
        {tela === 'pimAssets' && <PainelPimGenerico tela={tela} titulo="Imagens e Documentos" subtitulo="Biblioteca de imagens, manuais, fichas técnicas, vídeos e URLs." />}
        {tela === 'pimWorkflows' && <PainelPimGenerico tela={tela} titulo="Workflows" subtitulo="Fluxos de revisão, aprovação, publicação e arquivamento." />}
        {tela === 'pimAprovacoes' && <AprovacaoCadastro usuario={usuario} />}
        {tela === 'pimIa' && <ComparacaoConcorrentesPim usuario={usuario} />}
        {tela === 'pimAuditoria' && <PainelPimGenerico tela={tela} titulo="Auditoria" subtitulo="Trilha de alterações relevantes do Cadastro de Produto Central." />}
                {tela === 'pimConfiguracoes' && <ConfiguracoesPim />}

        {tela === 'biWorkflow' && usuarioPodeBi(usuario,['BI_WORKFLOW_CONSULTAR']) && <ModuloLogistica tela={'logisticaExpedicao'} usuario={usuario} empresaAtiva={empresaAtiva} renderDetalheCotacao={id=><DetalheCotacaoExpedicao key={id} id={id} usuario={usuario}/>} />}
        {tela === 'biDashboards' && (usuarioPodeBi(usuario, ['VISUALIZAR_BUSINESS_INTELLIGENCE']) ? <BusinessIntelligenceDashboards usuario={usuario} empresaAtiva={empresaAtiva} /> : <BiSemPermissao descricao="Você não possui permissão para visualizar dashboards de Business Intelligence." />)}
        {tela === 'biFontesDados' && (usuarioPodeBi(usuario, ['BI_CONFIGURAR_FONTES_DADOS']) ? <BiFontesDados /> : <BiSemPermissao descricao="Você não possui permissão para configurar fontes de dados." />)}
        {tela === 'biConsultas' && (usuarioPodeBi(usuario, ['BI_CONFIGURAR_CONSULTAS']) ? <BiConsultasEditor /> : <BiSemPermissao descricao="Você não possui permissão para configurar consultas SQL." />)}
        {tela === 'biTemplates' && (usuarioPodeBi(usuario, permissoesMenuBi.biTemplates) ? <BiTemplates /> : <BiSemPermissao descricao="Você não possui permissão para visualizar templates." />)}
        {tela === 'biAmazonConfig' && (usuario.superadmin || usuario.permissoes?.includes('BI_CONFIGURAR_AMAZON') ? <ConfiguracaoAmazon /> : <BiSemPermissao descricao="Sem acesso à configuração Amazon." />)}
        {tela === 'biAmazon' && (usuario.superadmin || usuario.permissoes?.includes('BI_VISUALIZAR_AMAZON') ? <DashboardMarketplace /> : <BiSemPermissao descricao="Sem acesso ao monitor Marketplace." />)}
        {tela === 'biLogs' && (usuarioPodeBi(usuario, ['BI_VISUALIZAR_LOGS']) ? <BiLogsExecucao /> : <BiSemPermissao descricao="Você não possui permissão para visualizar logs do Business Intelligence." />)}
        {tela === 'biDepartamento' && (usuarioPodeBi(usuario, permissoesMenuBi.biDepartamento) ? <BiDepartamentosAuxiliares /> : <BiSemPermissao descricao="Você não possui permissão para visualizar departamentos no BI." />)}
        {tela === 'biMotoristaPessoa' && (usuarioPodeBi(usuario, permissoesMenuBi.biMotoristaPessoa) ? <BiMotoristasPessoas /> : <BiSemPermissao descricao="Você não possui permissão para visualizar motoristas/pessoas no BI." />)}
        {tela === 'biContasReceber' && (usuarioPodeBi(usuario, ['BI_VISUALIZAR_CONTAS_RECEBER', 'VISUALIZAR_BUSINESS_INTELLIGENCE']) ? <BiContasReceberFinanceiro /> : <BiSemPermissao descricao="Você não possui permissão para visualizar contas a receber no BI." />)}
        {tela === 'dashboard' && <Dashboard />}
        {tela === 'cotacoes' && <CotacoesOperacional usuario={usuario} cotacaoInicialId={cotacaoParaAbrir} aoCotacaoInicialAberta={() => setCotacaoParaAbrir(null)} />}
        {tela === 'envioMassa' && <EnvioMassaCotacoes />}
        {tela === 'kanban' && (
          <KanbanCotacoes
            aoAbrirCotacao={(cotacaoId) => { setCotacaoParaAbrir(String(cotacaoId)); setTela('cotacoes'); navegarParaTela('cotacoes'); }}
            ordemInicial={Array.isArray(preferenciasInterface.ordem_kanban) ? preferenciasInterface.ordem_kanban as string[] : []}
            aoSalvarOrdem={(ordem) => salvarPreferenciasLocais({ ordem_kanban: ordem })}
          />
        )}
        {tela === 'empresas' && (
          <TabelaOperacional
            titulo="Empresas"
            subtitulo="Base multiempresa com dominio publico, identidade visual e status."
            carregar={listarEmpresas}
            colunas={['codigo_empresa', 'nome_fantasia', 'cnpj', 'dominio_publico', 'ativa']}
            salvar={salvarEmpresa}
            excluir={excluirEmpresa}
            camposFormulario={[
              { nome: 'codigo_empresa', rotulo: 'Codigo' },
              { nome: 'razao_social', rotulo: 'Razao social' },
              { nome: 'nome_fantasia', rotulo: 'Nome fantasia' },
              { nome: 'cnpj', rotulo: 'CNPJ' },
              { nome: 'dominio_publico', rotulo: 'Dominio publico' },
              { nome: 'nome_exibido', rotulo: 'Nome exibido' },
              { nome: 'caminho_logo', rotulo: 'Logo do cliente' },
              { nome: 'caminho_imagem_fundo', rotulo: 'Imagem de fundo' },
              { nome: 'ativa', rotulo: 'Ativa', tipo: 'checkbox' }
            ]}
          />
        )}
        {(tela === 'usuarios' || tela === 'biUsuarios' || tela === 'pimUsuarios') && (
          <TabelaOperacional
            titulo="Usuários"
            filtrosUsuarios
            formularioModal
            locaisBalanco
            subtitulo="Usuários vinculados a perfis/setores, empresas e permissões complementares."
            carregar={listarUsuarios}
            colunas={['nome', 'email', 'perfil_nome', 'codigo_usuario_decis', 'ativo']}
            salvar={salvarUsuario}
            excluir={excluirUsuario}
            camposFormulario={[
              { nome: 'nome', rotulo: 'Nome' },
              { nome: 'email', rotulo: 'E-mail' },
              { nome: 'senha', rotulo: 'Senha inicial' },
              { nome: 'codigo_usuario_decis', rotulo: 'Usuário no Decis (matrícula)', tipo: 'select', opcoes: usuariosDecisCadastro, valorOpcao: 'codigo', textoOpcao: 'rotulo', dica: erroUsuariosDecis||'Selecione o usuário da SGUSUARIO. A matrícula será utilizada nas inclusões e alterações no Decis.' },
              { nome: 'perfil_id', rotulo: 'Perfil/Setor', tipo: 'select', opcoes: perfisCadastro, valorOpcao: 'id', textoOpcao: 'nome' },
              { nome: 'configuracao_email_padrao_id', rotulo: 'Configuração e-mail padrão', tipo: 'select', opcoes: emailConfiguracoesCadastro, valorOpcao: 'id', textoOpcao: 'descricao' },
              { nome: 'administrador', rotulo: 'Administrador', tipo: 'checkbox' },
              { nome: 'superadmin', rotulo: 'Superadmin', tipo: 'checkbox' },
              { nome: 'ativo', rotulo: 'Ativo', tipo: 'checkbox' }
            ]}
          />
        )}
        {(tela === 'perfis' || tela === 'biPerfis' || tela === 'pimPerfis') && (
          <TabelaOperacional
            titulo="Perfis e Direitos"
            subtitulo="Perfis baseados em setores com permissoes por modulo, tela, botao, acao e etapa."
            carregar={listarPerfis}
            colunas={['codigo', 'nome', 'administrador', 'ativo']}
            salvar={salvarPerfil}
            excluir={excluirPerfil}
            camposFormulario={[
              { nome: 'codigo', rotulo: 'Codigo' },
              { nome: 'nome', rotulo: 'Nome' },
              { nome: 'descricao', rotulo: 'Descricao' },
              { nome: 'administrador', rotulo: 'Administrador', tipo: 'checkbox' },
              { nome: 'ativo', rotulo: 'Ativo', tipo: 'checkbox' }
            ]}
          />
        )}
        {(tela === 'direitos' || tela === 'biDireitos' || tela === 'pimDireitos') && <MatrizPermissoes key={tela} moduloInicial={tela === 'pimDireitos' ? 'CADASTRO_PRODUTO_CENTRAL' : 'BUSINESS_INTELLIGENCE'} />}
        {tela === 'transportadoras' && <TransportadorasOperacional />}
        {tela === 'etapas' && (
          <TabelaOperacional
            titulo="Etapas do Kanban"
            subtitulo="Pipeline parametrizavel por empresa para Cotacao de Frete."
            carregar={listarEtapas}
            colunas={['ordem', 'codigo', 'nome', 'cor', 'permite_arrastar', 'obriga_feedback', 'etapa_bloqueada']}
            salvar={salvarEtapa}
            excluir={excluirEtapa}
            camposFormulario={[
              { nome: 'codigo', rotulo: 'Codigo' },
              { nome: 'nome', rotulo: 'Nome' },
              { nome: 'descricao', rotulo: 'Descricao' },
              { nome: 'cor', rotulo: 'Cor' },
              { nome: 'ordem', rotulo: 'Ordem', tipo: 'number' },
              { nome: 'permite_arrastar', rotulo: 'Permite arrastar', tipo: 'checkbox' },
              { nome: 'obriga_feedback', rotulo: 'Obriga feedback', tipo: 'checkbox' },
              { nome: 'etapa_final', rotulo: 'Etapa final', tipo: 'checkbox' },
              { nome: 'etapa_bloqueada', rotulo: 'Etapa bloqueada', tipo: 'checkbox' },
              { nome: 'ativa', rotulo: 'Ativa', tipo: 'checkbox' }
            ]}
          />
        )}
        {tela === 'auditoria' && (
          <TabelaOperacional
            titulo="Auditoria"
            subtitulo="Eventos recentes de login, alteracoes, tokens, bloqueios e operacao."
            carregar={listarAuditorias}
            colunas={['criado_em', 'tipo_evento', 'modulo_codigo', 'tabela_afetada', 'descricao', 'usuario_nome']}
          />
        )}
        {tela === 'emailConfiguracoes' && <ConfiguracoesEmailAdmin usuarios={usuariosCadastro} empresas={empresas} />}
        {tela === 'configuracoes' && <ConfiguracoesSistema empresaAtiva={empresaAtiva} />}
        <footer className="appFooter">CONTROL S CONSULTORIA — Direitos Reservados</footer>
      </main>
    </div>
  );
}
