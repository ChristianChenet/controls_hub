import './cargasCabecalho.css';
import{requisitarWms}from'../../servicos/api';
import type {PedidoImpressaoFiscal} from './DocumentosSeparacao';
import {PrioridadesSeparacao} from './PrioridadesSeparacao';
import {SaidaConferencia} from './SaidaConferencia';
import { AlertTriangle, Barcode, Building2, Car, CheckCircle2, FileText, Download, FileCode2, Gauge, Map, Pencil, Plus, Printer, RefreshCw, Search, Settings, Trash2, Truck, Users, X } from 'lucide-react';
import { FormEvent, ReactNode, lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {exportarExcel} from '../../servicos/excel';
import {filtrarExatoOuContem} from '../../servicos/pesquisa';

const WorkflowCompras=lazy(()=>import('./WorkflowCompras').then(m=>({default:m.WorkflowCompras})));
const UnidadesRecebimentoCompras=lazy(()=>import('./UnidadesRecebimentoCompras').then(m=>({default:m.UnidadesRecebimentoCompras})));
const DocumentosSeparacao=lazy(()=>import('./DocumentosSeparacao').then(m=>({default:m.DocumentosSeparacao})));
const SeparacaoPedidos=lazy(()=>import('./SeparacaoPedidos').then(m=>({default:m.SeparacaoPedidos})));
const CadastrosSeminovos=lazy(()=>import('./CadastrosSeminovos').then(m=>({default:m.CadastrosSeminovos})));
const EntradaCompras=lazy(()=>import('./EntradaCompras').then(m=>({default:m.EntradaCompras})));
const ExcecoesSerie=lazy(()=>import('./ExcecoesSerie').then(m=>({default:m.ExcecoesSerie})));
const TriagemProdutos=lazy(()=>import('./TriagemProdutos').then(m=>({default:m.ApontamentoProdutos})));
const Armazenagem = lazy(() => import('./Armazenagem').then(m => ({ default: m.Armazenagem })));
const BalancoWms = lazy(() => import('./BalancoWms').then(m => ({ default: m.BalancoWms })));
const ConfiguracaoIdentificacao = lazy(() => import('./ConfiguracaoIdentificacao').then(m=>({default:m.ConfiguracaoIdentificacao})));
const IdentificacaoProdutos = lazy(() => import('./IdentificacaoProdutos').then(m => ({default:m.IdentificacaoProdutos})));
const EnderecamentoProduto = lazy(() => import('./EnderecamentoProduto').then(m => ({default:m.EnderecamentoProduto})));
const BuscaProduto = lazy(() => import('./BuscaProduto').then(m => ({default:m.BuscaProduto})));
const WorkflowExpedicao=lazy(()=>import('./WorkflowExpedicao').then(m=>({default:m.WorkflowExpedicao})));
const SqlWorkflowExpedicao=lazy(()=>import('./SqlWorkflowExpedicao').then(m=>({default:m.SqlWorkflowExpedicao})));
const SqlIntegracaoEstoque = lazy(() => import('./SqlIntegracaoEstoque').then(m => ({default:m.SqlIntegracaoEstoque})));
const ConferenciaEstoque = lazy(() => import('./ConferenciaEstoque').then(m => ({default:m.ConferenciaEstoque})));
import {
  adicionarNotaCargaLogistica,
  adicionarNotaEdiTransportadoraLogistica,
  cancelarSolicitacaoMdfeLogistica,
  encerrarSolicitacaoMdfeLogistica,
  excluirCargaLogistica,
  excluirEdiTransportadoraLogistica,
  excluirMotoristaFrota,
  excluirPercursoLogistica,
  excluirTransportadora,
  excluirVeiculoFrota,
  finalizarCargaLogistica,
  gerarMdfeLogistica,
  gerarEdisTransportadoraLogistica,
  listarCargasLogistica,
  listarConfiguracoesLogistica,
  listarEdisTransportadoraLogistica,
  listarEventosMdfeLogistica,
  listarEventosSolicitacaoMdfeLogistica,
  listarMdfesLogistica,
  listarNotasComCargaMdfeLogistica,
  listarMotoristasFrota,
  listarNotasLogistica,
  listarPercursosLogistica,
  listarProdutosNotaLogistica,
  listarSolicitacoesMdfeParaEncerrarLogistica,
  listarTransportadoras,
  listarVeiculosFrota,
  obterDamdfeHtmlLogistica,
  obterCargaLogistica,
  obterEdiTransportadoraHtmlLogistica,
  obterEdiTransportadoraPdfLogistica,
  obterEdiTransportadoraLogistica,
  obterMdfeLogistica,
  obterRomaneioLogistica,
  prepararGeracaoMdfeLogistica,
  reabrirCargaLogistica,
  EmpresaUsuario,
  RegistroGenerico,
  removerNotaCargaLogistica,
  removerNotaEdiTransportadoraLogistica,
  removerNotaSolicitacaoMdfeLogistica,
  salvarCargaLogistica,
  salvarConfiguracoesLogistica,
  salvarMotoristaFrota,
  salvarPercursoLogistica,
  salvarTransportadora,
  salvarVeiculoFrota,
  sincronizarEventosMdfeLogistica,
  sincronizarEventosSolicitacaoMdfeLogistica,
  transmitirMdfeLogistica,
  trocarTransportadoraNotasEdiLogistica,
  UsuarioLogado
} from '../../servicos/api';

export type TelaLogistica =
  | 'logisticaSeparacao'
  | 'logisticaWorkflowCompras'
  | 'logisticaUnidadesCompras'
  | 'logisticaExpedicao'
  | 'logisticaProdutos'
  | 'logisticaEstoque'
  | 'logisticaConferencia'
  | 'logisticaBuscaProduto'
  | 'logisticaIdentificacao'
  | 'logisticaEnderecamentoProduto'
  | 'logisticaSeminovos'
  | 'logisticaPrioridadesSeparacao'
  | 'logisticaSaidaConferencia'
  | 'logisticaEntradaCompras'
  | 'logisticaAvarias'
  | 'logisticaExcecoesSerie'
  | 'logisticaBarracoes'
  | 'logisticaEnderecos'
  | 'logisticaEnderecamento'
  | 'logisticaMovimentos'
  | 'logisticaContagens'
  | 'logisticaMapa'
  | 'logisticaCargas'
  | 'logisticaNotas'
  | 'logisticaMdfes'
  | 'logisticaPercursos'
  | 'logisticaVeiculosTransportadora'
  | 'logisticaVeiculos'
  | 'logisticaMotoristas'
  | 'logisticaTransportadoras'
  | 'logisticaConfiguracoes';

export const menusLogistica = [
  {id:'logisticaSeparacao' as TelaLogistica,nome:'Separação',icone:Printer,grupo:'Estoque'},
  {id:'logisticaWorkflowCompras' as TelaLogistica,nome:'Workflow - Entrada Compras',icone:CheckCircle2,grupo:'WorkFlow'},
  {id:'logisticaUnidadesCompras' as TelaLogistica,nome:'Unidades de Recebimento',icone:Building2,grupo:'Configurações'},
  {id:'logisticaExpedicao' as TelaLogistica,nome:'Workflow - Expedição',icone:Truck,grupo:'WorkFlow'},
  {id:'logisticaSeminovos' as TelaLogistica,nome:'Entrada - Devoluções e Semi Novos',icone:CheckCircle2,grupo:'Estoque'},
  {id:'logisticaPrioridadesSeparacao' as TelaLogistica,nome:'Critérios de Priorização',icone:Settings,grupo:'Configurações'},
  {id:'logisticaSaidaConferencia' as TelaLogistica,nome:'Saída - Conferência Equipamentos',icone:CheckCircle2,grupo:'Estoque'},
  {id:'logisticaEntradaCompras' as TelaLogistica,nome:'Entrada - Compras',icone:CheckCircle2,grupo:'Estoque'},
  {id:'logisticaAvarias' as TelaLogistica,nome:'Avarias',icone:Settings,grupo:'Configurações'},
  {id:'logisticaExcecoesSerie' as TelaLogistica,nome:'Exceções de número de série',icone:Settings,grupo:'Configurações'},
  {id:'logisticaBarracoes' as TelaLogistica,nome:'Barracões',icone:Building2,grupo:'Configurações'},
  { id: 'logisticaBuscaProduto' as TelaLogistica, nome: 'Busca Produto', icone: Barcode, grupo: 'Estoque' },
  { id: 'logisticaIdentificacao' as TelaLogistica, nome: 'Vincular EPC', icone: Barcode, grupo: 'Estoque' },
  { id: 'logisticaEnderecamentoProduto' as TelaLogistica, nome: 'Endereçamento do Produto', icone: Map, grupo: 'Estoque' },
  { id: 'logisticaProdutos' as TelaLogistica, nome: 'Produtos', icone: Building2, grupo: 'Estoque' },
  { id: 'logisticaConferencia' as TelaLogistica, nome: 'Análise de Estoque', icone: CheckCircle2, grupo: 'Estoque' },
  { id: 'logisticaContagens' as TelaLogistica, nome: 'Balanço', icone: CheckCircle2, grupo: 'Estoque' },
  { id: 'logisticaMapa' as TelaLogistica, nome: 'Mapa 3D', icone: Map, grupo: 'Estoque' },
  { id: 'logisticaCargas' as TelaLogistica, nome: 'Cargas', icone: Truck, grupo: 'Carga' },
  { id: 'logisticaNotas' as TelaLogistica, nome: 'Notas Fiscais', icone: FileCode2, grupo: 'Carga' },
  { id: 'logisticaMdfes' as TelaLogistica, nome: 'MDF-es', icone: FileCode2, grupo: 'Carga' },
  { id: 'logisticaPercursos' as TelaLogistica, nome: 'Percursos por UF', icone: Map, grupo: 'Configurações' },
  {id:'logisticaVeiculosTransportadora' as TelaLogistica,nome:'Veículos Transportadora',icone:Car,grupo:'Configurações'},
  { id: 'logisticaVeiculos' as TelaLogistica, nome: 'Veiculos', icone: Car, grupo: 'Configurações' },
  { id: 'logisticaMotoristas' as TelaLogistica, nome: 'Motoristas', icone: Users, grupo: 'Configurações' },
  { id: 'logisticaTransportadoras' as TelaLogistica, nome: 'Transportadoras', icone: Building2, grupo: 'Configurações' },
  { id: 'logisticaConfiguracoes' as TelaLogistica, nome: 'Parametros', icone: Settings, grupo: 'Configurações' }
];

export const permissoesMenuLogistica: Partial<Record<TelaLogistica, string[]>> = {
  logisticaSeparacao:['LOGISTICA_SEPARACAO_CONSULTAR'],
  logisticaExpedicao:['LOGISTICA_WORKFLOW_CONSULTAR'],
  logisticaWorkflowCompras:['LOGISTICA_WORKFLOW_COMPRAS_CONSULTAR','LOGISTICA_ENTRADA_COMPRAS'],
  logisticaUnidadesCompras:['LOGISTICA_CONFIGURAR'],
  logisticaSeminovos:['LOGISTICA_SEMINOVOS'],
  logisticaPrioridadesSeparacao:['LOGISTICA_PRIORIDADES_SEPARACAO'],
  logisticaSaidaConferencia:['LOGISTICA_SAIDA_CONFERENCIA'],
  logisticaEntradaCompras:['LOGISTICA_ENTRADA_COMPRAS'],
  logisticaAvarias:['LOGISTICA_CONFIGURAR'],
  logisticaExcecoesSerie:['LOGISTICA_CONFIGURAR_EXCECOES_SERIE'],
  logisticaBarracoes:['LOGISTICA_CONFIGURAR'],
  logisticaProdutos: ['LOGISTICA_WMS_CONSULTAR'],
  logisticaEstoque: ['LOGISTICA_WMS_CONSULTAR'],
  logisticaConferencia: ['LOGISTICA_WMS_CONSULTAR'],
  logisticaBuscaProduto: ['LOGISTICA_WMS_CONSULTAR'],
  logisticaIdentificacao: ['LOGISTICA_WMS_IDENTIFICAR'],
  logisticaEnderecamentoProduto: ['LOGISTICA_WMS_ALTERAR'],
  logisticaEnderecos: ['LOGISTICA_WMS_CONSULTAR'],
  logisticaEnderecamento: ['LOGISTICA_WMS_CONSULTAR'],
  logisticaMovimentos: ['LOGISTICA_WMS_CONSULTAR'],
  logisticaContagens: ['LOGISTICA_WMS_CONSULTAR'],
  logisticaMapa: ['LOGISTICA_WMS_CONSULTAR'],
  logisticaCargas: ['LOGISTICA_CONSULTAR'],
  logisticaNotas: ['LOGISTICA_CONSULTAR'],
  logisticaMdfes: ['LOGISTICA_CONSULTAR'],
  logisticaPercursos: ['LOGISTICA_ALTERAR'],
  logisticaVeiculosTransportadora:['LOGISTICA_VEICULOS_TRANSPORTADORA'],
  logisticaVeiculos: ['LOGISTICA_CONSULTAR'],
  logisticaMotoristas: ['LOGISTICA_CONSULTAR'],
  logisticaTransportadoras: ['LOGISTICA_CONSULTAR'],
  logisticaConfiguracoes: ['LOGISTICA_CONFIGURAR']
};

export function LogoLogistica({ pequeno = false }: { pequeno?: boolean }) {
  return (
    <span className={pequeno ? 'pimLogoAsset pequeno logisticaLogoAsset' : 'pimLogoAsset logisticaLogoAsset'} aria-hidden="true">
      <img src="/brand/logistica.png" alt="" />
    </span>
  );
}

function moeda(valor: unknown) {
  return Number(valor ?? 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function numero(valor: unknown, casas = 0) {
  return Number(valor ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });
}

function dataBr(valor: unknown) {
  if (!valor) return '-';
  const texto = String(valor).slice(0, 10);
  const [ano, mes, dia] = texto.split('-');
  return ano && mes && dia ? `${dia}/${mes}/${ano}` : String(valor);
}

function dataHoraBr(valor: unknown) {
  if (!valor) return '-';
  const data = new Date(String(valor));
  if (Number.isNaN(data.getTime())) return String(valor);
  return data.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' });
}

function dataIsoLocal(data: Date) {
  const ano = data.getFullYear();
  const mes = String(data.getMonth() + 1).padStart(2, '0');
  const dia = String(data.getDate()).padStart(2, '0');
  return `${ano}-${mes}-${dia}`;
}

function intervaloPadraoSeteDias() {
  const hoje = new Date();
  const inicial = new Date(hoje);
  inicial.setDate(inicial.getDate() - 7);
  return { inicial: dataIsoLocal(inicial), final: dataIsoLocal(hoje) };
}

function valorExportacao(valor: unknown) {
  if (valor === null || valor === undefined) return '';
  return String(valor).replace(/\r?\n/g, ' ').replace(/"/g, '""');
}

function exportarExcelLogistica(nome: string, linhas: RegistroGenerico[], colunas: { chave: string; titulo: string }[]) {
  void exportarExcel(nome,linhas,colunas).catch(e=>window.alert('Não foi possível exportar: '+e.message));
}

function classeColunaLogistica(chave: string) {
  return `logisticaColuna-${chave.replace(/[^a-zA-Z0-9_-]/g, '-')}`;
}

function maiusculo(valor: unknown) {
  return String(valor ?? '').trim().toUpperCase();
}

function TextoCopiavel({ valor, pequeno = false }: { valor: unknown; pequeno?: boolean }) {
  const texto = String(valor ?? '-').trim() || '-';
  return (
    <button
      type="button"
      className={`logisticaTextoCopiavel${pequeno ? ' pequeno' : ''}`}
      title={texto}
      onClick={() => texto !== '-' && navigator.clipboard?.writeText(texto).catch(() => undefined)}
    >
      {texto}
    </button>
  );
}

function Chip({ children, tipo = 'neutro' }: { children: ReactNode; tipo?: 'neutro' | 'sucesso' | 'alerta' | 'perigo' | 'info' | 'romaneio' | 'pedido' }) {
  return <span className={`frotaChip ${tipo}`}>{children}</span>;
}

function tipoChipSituacaoMdfe(situacao: unknown): 'neutro' | 'sucesso' | 'alerta' | 'perigo' | 'info' | 'romaneio' | 'pedido' {
  const valor = String(situacao ?? '').toLowerCase();
  if (valor.includes('encerr')) return 'sucesso';
  if (valor.includes('cancel')) return 'perigo';
  if (valor.includes('fiscal') || valor.includes('passou')) return 'neutro';
  if (valor.includes('pend') || valor.includes('rejeit')) return 'alerta';
  if (valor.includes('autoriz')) return 'info';
  return 'neutro';
}

function rotuloSituacaoMdfe(situacao: unknown) {
  const valor = String(situacao ?? '-');
  const normalizado = valor.toUpperCase();
  if (normalizado.includes('PASSOU') || normalizado.includes('FISCALIZACAO') || normalizado.includes('FISCALIZAÇÃO')) return 'Passou Fiscalização';
  return valor;
}

function tipoChipSituacaoNota(situacao: unknown): 'neutro' | 'sucesso' | 'alerta' | 'perigo' | 'info' | 'romaneio' | 'pedido' {
  const valor = String(situacao ?? '').toLowerCase();
  if (valor.includes('cancel')) return 'perigo';
  if (valor.includes('autoriz')) return 'sucesso';
  if (valor.includes('pend') || valor.includes('rejeit') || !valor) return 'alerta';
  return 'info';
}

function chipAptidaoMdfe(nota: RegistroGenerico) {
  if (nota.bloqueada) {
    return <span title={String(nota.motivo_impedimento ?? 'Nota removida logicamente da carga.')}><Chip tipo="perigo">Removida</Chip></span>;
  }
  if (maiusculo(nota.tipo_impedimento_mdfe) === 'ROMANEIO' || maiusculo(nota.serie) === 'R') {
    return <span title={String(nota.motivo_impedimento_mdfe ?? 'Romaneio e nao emite MDF-e.')}><Chip tipo="romaneio">Romaneio</Chip></span>;
  }
  if (maiusculo(nota.tipo_impedimento_mdfe) === 'PEDIDO' || maiusculo(nota.serie) === 'PV') {
    return <span title={String(nota.motivo_impedimento_mdfe ?? 'Pedido e nao emite MDF-e.')}><Chip tipo="pedido">Pedido</Chip></span>;
  }
  const apta = nota.apta_mdfe !== false && nota.apta !== false;
  const motivo = String(nota.motivo_impedimento_mdfe ?? (apta ? 'Nota apta para gerar MDF-e.' : 'Nota nao apta para gerar MDF-e.'));
  return <span title={motivo}><Chip tipo={apta ? 'sucesso' : 'perigo'}>{apta ? 'Apta' : 'Nao emite'}</Chip></span>;
}

const opcoesMdfe = {
  tipoEmitente: [
    { codigo: '1', descricao: '1 - Prestador de servico de transporte' },
    { codigo: '2', descricao: '2 - Transportador de carga propria' },
    { codigo: '3', descricao: '3 - Prestador de servico com CT-e globalizado' }
  ],
  modal: [
    { codigo: '1', descricao: '1 - Rodoviario' },
    { codigo: '2', descricao: '2 - Aereo' },
    { codigo: '3', descricao: '3 - Aquaviario' },
    { codigo: '4', descricao: '4 - Ferroviario' }
  ],
  tipoTransportador: [
    { codigo: '', descricao: 'Nao se aplica - carga propria' },
    { codigo: '1', descricao: '1 - ETC' },
    { codigo: '2', descricao: '2 - TAC' },
    { codigo: '3', descricao: '3 - CTC' }
  ],
  tipoRodado: [
    { codigo: '01', descricao: '01 - Truck' },
    { codigo: '02', descricao: '02 - Toco' },
    { codigo: '03', descricao: '03 - Cavalo mecanico' },
    { codigo: '04', descricao: '04 - Van' },
    { codigo: '05', descricao: '05 - Utilitario' },
    { codigo: '06', descricao: '06 - Outros' }
  ],
  tipoCarroceria: [
    { codigo: '00', descricao: '00 - Nao aplicavel' },
    { codigo: '01', descricao: '01 - Aberta' },
    { codigo: '02', descricao: '02 - Fechada/Bau' },
    { codigo: '03', descricao: '03 - Graneleira' },
    { codigo: '04', descricao: '04 - Porta-container' },
    { codigo: '05', descricao: '05 - Sider' }
  ],
  tipoCarga: [
    { codigo: '01', descricao: '01 - Granel solido' },
    { codigo: '02', descricao: '02 - Granel liquido' },
    { codigo: '03', descricao: '03 - Frigorificada' },
    { codigo: '04', descricao: '04 - Conteinerizada' },
    { codigo: '05', descricao: '05 - Carga geral' },
    { codigo: '06', descricao: '06 - Neogranel' },
    { codigo: '07', descricao: '07 - Perigosa granel solido' },
    { codigo: '08', descricao: '08 - Perigosa granel liquido' },
    { codigo: '09', descricao: '09 - Perigosa frigorificada' },
    { codigo: '10', descricao: '10 - Perigosa conteinerizada' },
    { codigo: '11', descricao: '11 - Perigosa carga geral' }
  ],
  responsavelSeguro: [
    { codigo: '1', descricao: '1 - Emitente do MDF-e' },
    { codigo: '2', descricao: '2 - Responsavel pela contratacao do transporte' }
  ]
};

function ModalLogistica({
  aberto,
  titulo,
  subtitulo,
  telaCheia = false,
  aoFechar,
  children
}: {
  aberto: boolean;
  titulo: string;
  subtitulo?: string;
  telaCheia?: boolean;
  aoFechar: () => void;
  children: ReactNode;
}) {
  if (!aberto) return null;
  return (
    <div className="pimCadastroEditorModalBackdrop logisticaModalBackdrop" role="presentation" onMouseDown={(evento) => { if (evento.target === evento.currentTarget) aoFechar(); }}>
      <section className={telaCheia ? 'pimCadastroEditorModal logisticaModal logisticaModalTelaCheia' : 'pimCadastroEditorModal logisticaModal'} role="dialog" aria-modal="true">
        <header className="logisticaModalTopo">
          <div><span>Logistica</span><h3>{titulo}</h3>{subtitulo && <p>{subtitulo}</p>}</div>
          <button type="button" className="ghost" onClick={aoFechar}><X size={17} /></button>
        </header>
        <div className="logisticaModalCorpo">{children}</div>
      </section>
    </div>
  );
}

function ModalAvisoLogistica({
  titulo,
  mensagem,
  tipo = 'info',
  aoFechar
}: {
  titulo: string;
  mensagem: string;
  tipo?: 'info' | 'sucesso' | 'alerta' | 'perigo';
  aoFechar: () => void;
}) {
  if (!mensagem) return null;
  return (
    <div className="pimCadastroEditorModalBackdrop logisticaModalBackdrop logisticaAvisoBackdrop" role="presentation">
      <section className="pimCadastroEditorModal logisticaModal logisticaAvisoContainer" role="alertdialog" aria-modal="true">
        <header className="logisticaModalTopo">
          <div><span>Logistica</span><h3>{titulo}</h3></div>
          <button type="button" className="ghost" onClick={aoFechar}><X size={17} /></button>
        </header>
        <div className={`logisticaAvisoModal ${tipo}`} style={tipo==='perigo'?{background:'#fff0f2',border:'3px solid #ce2343',borderRadius:12}:undefined}>
          {tipo==='perigo'?<AlertTriangle size={48}/>:<Gauge size={30}/>}
          <p>{mensagem}</p>
          <div className="rodapeAcoes"><button type="button" autoFocus className="primary" onClick={aoFechar}>{tipo==='perigo'?'Entendi a mensagem':'OK'}</button></div>
        </div>
      </section>
    </div>
  );
}

type CampoFormulario = {
  nome: string;
  rotulo: string;
  tipo?: 'text' | 'number' | 'checkbox' | 'date' | 'textarea' | 'select';
  opcoes?: RegistroGenerico[];
  valor?: string;
  texto?: string;
  largura?: 'dupla' | 'total';
};

function valorSelectFormulario(campo: CampoFormulario, formulario: RegistroGenerico) {
  const atual = formulario[campo.nome];
  if (atual === null || atual === undefined || atual === '') return '';
  const textoAtual = String(atual);
  if (campo.valor !== 'codigo') return textoAtual;
  const opcao = (campo.opcoes ?? []).find((item) => {
    const codigo = String(item[campo.valor ?? 'id'] ?? '');
    return codigo === textoAtual || Number(codigo) === Number(textoAtual);
  });
  return opcao ? String(opcao[campo.valor ?? 'id']) : textoAtual;
}

function proximoValorSelectFormulario(campo: CampoFormulario, valor: string) {
  if (!valor) return null;
  return campo.valor === 'codigo' ? valor : Number(valor);
}

function FormularioModal({
  campos,
  formulario,
  setFormulario,
  aoSalvar,
  carregando,
  aoAlterarCampo,
  textoSalvar = 'Salvar'
}: {
  campos: CampoFormulario[];
  formulario: RegistroGenerico;
  setFormulario: (dados: RegistroGenerico) => void;
  aoSalvar: (evento: FormEvent) => void | Promise<void>;
  carregando?: boolean;
  aoAlterarCampo?: (nome: string, valor: unknown, formularioAtual: RegistroGenerico) => RegistroGenerico;
  textoSalvar?: string;
}) {
  function alterarCampo(nome: string, valor: unknown) {
    const proximo = aoAlterarCampo ? aoAlterarCampo(nome, valor, formulario) : { ...formulario, [nome]: valor };
    setFormulario(proximo);
  }

  return (
    <form className="formCadastro pimCadastroEditor logisticaFormularioModal" onSubmit={aoSalvar}>
      {campos.map((campo) => (
        <label key={campo.nome} className={[campo.tipo === 'textarea' || campo.largura === 'total' ? 'campoLargo' : '', campo.largura === 'dupla' ? 'campoDuplo' : ''].filter(Boolean).join(' ')}>
          {campo.rotulo}
          {campo.tipo === 'checkbox' ? (
            <input type="checkbox" checked={campo.nome==='carga_transportadora'?Boolean(formulario[campo.nome]):formulario[campo.nome] !== false} onChange={(e) => alterarCampo(campo.nome, e.target.checked)} />
          ) : campo.tipo === 'textarea' ? (
            <textarea rows={3} value={String(formulario[campo.nome] ?? '')} onChange={(e) => alterarCampo(campo.nome, e.target.value)} />
          ) : campo.tipo === 'select' ? (
            <select value={valorSelectFormulario(campo, formulario)} onChange={(e) => alterarCampo(campo.nome, proximoValorSelectFormulario(campo, e.target.value))}>
              <option value="">Selecione</option>
              {(campo.opcoes ?? []).map((opcao) => (
                <option key={String(opcao[campo.valor ?? 'id'])} value={String(opcao[campo.valor ?? 'id'])}>
                  {String(opcao[campo.texto ?? 'nome'] ?? opcao.descricao ?? opcao.placa)}
                </option>
              ))}
            </select>
          ) : (
            <input
              type={campo.tipo ?? 'text'}
              step={campo.nome==='capacidade_expedicao_m3'?'0.001':undefined}
              min={campo.nome==='capacidade_expedicao_m3'?'0.001':undefined}
              onBlur={()=>{if(campo.nome==='capacidade_expedicao_m3'&&formulario[campo.nome]!==''&&formulario[campo.nome]!=null){const n=Number(formulario[campo.nome]);if(Number.isFinite(n)&&n>0)alterarCampo(campo.nome,n.toFixed(3));}}}
              value={String(formulario[campo.nome] ?? '')}
              onChange={(e) => alterarCampo(campo.nome, campo.tipo === 'number'&&campo.nome!=='capacidade_expedicao_m3' ? Number(e.target.value) : e.target.value)}
            />
          )}
        </label>
      ))}
      <div className="rodapeAcoes"><button className="primary" disabled={carregando}>{carregando ? <><RefreshCw size={15} className="pimGirando" />Salvando...</> : textoSalvar}</button></div>
    </form>
  );
}

function TabelaLogistica({
  titulo,
  subtitulo,
  linhas,
  colunas,
  acoes,
  aoNovo,
  carregando,
  exportavel = true
}: {
  titulo: string;
  subtitulo: string;
  linhas: RegistroGenerico[];
  colunas: { chave: string; titulo: string; render?: (linha: RegistroGenerico) => ReactNode }[];
  acoes?: (linha: RegistroGenerico) => ReactNode;
  aoNovo?: () => void;
  carregando?: boolean;
  exportavel?: boolean;
}) {
  const [busca, setBusca] = useState('');
  const [pagina, setPagina] = useState(1);
  const [limite, setLimite] = useState<'10' | '50' | '100' | '200' | 'todos'>('10');
  const [ordenacao, setOrdenacao] = useState<{ chave: string; direcao: 'asc' | 'desc' } | null>(null);
  const filtradas = useMemo(() => filtrarExatoOuContem(linhas,busca,colunas.map(c=>c.chave)), [linhas, busca, colunas]);
  const ordenadas = useMemo(() => {
    if (!ordenacao) return filtradas;
    const valorOrdenacao = (linha: RegistroGenerico) => {
      const valor = linha[ordenacao.chave];
      if (valor === null || valor === undefined || valor === '') return '';
      if (typeof valor === 'number') return valor;
      const textoValor = String(valor).trim();
      const numeroValor = Number(textoValor.replace(/\./g, '').replace(',', '.'));
      if (/^-?\d+(?:[.,]\d+)?$/.test(textoValor) && Number.isFinite(numeroValor)) return numeroValor;
      const dataValor = new Date(textoValor);
      if (!Number.isNaN(dataValor.getTime()) && /\d{4}-\d{2}-\d{2}|\d{2}\/\d{2}\/\d{4}/.test(textoValor)) return dataValor.getTime();
      return textoValor.toLocaleLowerCase('pt-BR');
    };
    return [...filtradas].sort((a, b) => {
      const va = valorOrdenacao(a);
      const vb = valorOrdenacao(b);
      if (va === vb) return 0;
      const resultado = va > vb ? 1 : -1;
      return ordenacao.direcao === 'asc' ? resultado : -resultado;
    });
  }, [filtradas, ordenacao]);
  const tamanhoPagina = limite === 'todos' ? Math.max(1, filtradas.length) : Number(limite);
  const totalPaginas = Math.max(1, Math.ceil(ordenadas.length / tamanhoPagina));
  const paginaCorrigida = Math.min(pagina, totalPaginas);
  const linhasPagina = useMemo(() => ordenadas.slice((paginaCorrigida - 1) * tamanhoPagina, paginaCorrigida * tamanhoPagina), [ordenadas, paginaCorrigida, tamanhoPagina]);
  function alternarOrdenacao(chave: string) {
    setOrdenacao((atual) => atual?.chave === chave ? { chave, direcao: atual.direcao === 'asc' ? 'desc' : 'asc' } : { chave, direcao: 'asc' });
  }
  useEffect(() => {
    setPagina(1);
  }, [busca, limite, linhas.length, ordenacao]);
  return (
    <section className="painelTabela logisticaTabela">
      <div className="pimGridTopo logisticaGridTopo">
        <div><span>Consulta</span><h3>{titulo}</h3><small>{subtitulo}</small></div>
        <div className="pimGridAcoes">
          <div className="consultaTabelaFrota"><Search size={15} /><input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Pesquisar" /></div>
          {exportavel && <button type="button" className="ghost logisticaBotaoMini" onClick={() => exportarExcelLogistica(titulo, filtradas, colunas)} title="Exportar para Excel"><Download size={14} /></button>}
          {aoNovo && <button type="button" className="primary" onClick={aoNovo}><Plus size={15} />Incluir</button>}
        </div>
      </div>
      {carregando && <div className="logisticaGauge"><Gauge size={18} className="pimGirando" />Carregando dados...</div>}
      <div className="tabelaWrap">
        <table>
          <thead><tr>{colunas.map((coluna) => <th key={coluna.chave} className={classeColunaLogistica(coluna.chave)}><button type="button" className="logisticaOrdenarColuna" onClick={() => alternarOrdenacao(coluna.chave)} title={`Ordenar por ${coluna.titulo}`}>{coluna.titulo}{ordenacao?.chave === coluna.chave ? (ordenacao.direcao === 'asc' ? ' ↑' : ' ↓') : ''}</button></th>)}{acoes && <th>Acoes</th>}</tr></thead>
          <tbody>
            {linhasPagina.map((linha, indice) => (
              <tr className={linha.bloqueada ? 'logisticaLinhaBloqueada' : ''} key={String(linha.id ?? linha.nota_id ?? `${titulo}-${paginaCorrigida}-${indice}`)}>
                {colunas.map((coluna) => <td key={coluna.chave} className={classeColunaLogistica(coluna.chave)}>{coluna.render ? coluna.render(linha) : String(linha[coluna.chave] ?? '-')}</td>)}
                {acoes && <td className="acoesTabela">{acoes(linha)}</td>}
              </tr>
            ))}
            {!filtradas.length && <tr><td colSpan={colunas.length + (acoes ? 1 : 0)}>Nenhum registro encontrado.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="paginacaoLinha logisticaPaginacao">
        <span>{filtradas.length} registro(s) - pagina {paginaCorrigida}/{totalPaginas}</span>
        <label>
          Mostrar
          <select value={limite} onChange={(e) => setLimite(e.target.value as '10' | '50' | '100' | '200' | 'todos')}>
            <option value="10">10</option>
            <option value="50">50</option>
            <option value="100">100</option>
            <option value="200">200</option>
            <option value="todos">Todos</option>
          </select>
        </label>
        <button type="button" className="ghost" disabled={paginaCorrigida <= 1} onClick={() => setPagina((atual) => Math.max(1, atual - 1))}>Anterior</button>
        <button type="button" className="ghost" disabled={paginaCorrigida >= totalPaginas} onClick={() => setPagina((atual) => Math.min(totalPaginas, atual + 1))}>Proxima</button>
      </div>
    </section>
  );
}

function ProdutosNotaModal({
  aberto,
  carregando,
  dados,
  aoFechar
}: {
  aberto: boolean;
  carregando: boolean;
  dados: { nota: RegistroGenerico; itens: RegistroGenerico[] } | null;
  aoFechar: () => void;
}) {
  const nota = dados?.nota;
  return (
    <ModalLogistica
      aberto={aberto}
      titulo={`Produtos da NF ${String(nota?.numero ?? '')}`}
      subtitulo={nota ? `${String(nota.nome_cliente ?? 'Cliente nao informado')} - ${String(nota.cidade_destino ?? '-')} / ${String(nota.uf_destino ?? '-')}` : 'Carregando produtos da nota.'}
      telaCheia
      aoFechar={aoFechar}
    >
      <div className="logisticaDetalheCarga logisticaProdutosModal">
        {carregando && <div className="logisticaGauge"><Gauge size={18} className="pimGirando" />Carregando produtos...</div>}
        {nota && (
          <>
            <div className="logisticaMiniMetricas">
              <article><small>Situacao</small><strong><Chip tipo={tipoChipSituacaoNota(nota.situacao_documento)}>{String(nota.situacao_documento ?? '-')}</Chip></strong></article>
              <article className="logisticaMetricaChave"><small>Chave NF-e</small><strong><TextoCopiavel valor={nota.chave_acesso} /></strong></article>
              <article className="logisticaMetricaChave"><small>Transportadora</small><strong>{String(nota.transportadora_exibicao ?? nota.transportadora_nome ?? '-')}</strong></article>
              <article><small>Emissao</small><strong>{dataBr(nota.data_emissao)}</strong></article>
              <article><small>Valor</small><strong>{moeda(nota.valor_total)}</strong></article>
            </div>
            <div className="logisticaMiniMetricas">
              <article><small>Local entrega</small><strong>{String(nota.cidade_local_entrega || nota.cidade_destino || nota.municipio_cliente || '-')}</strong></article>
              <article><small>UF entrega</small><strong>{String(nota.uf_local_entrega || nota.uf_destino || nota.uf_cliente || '-')}</strong></article>
              <article><small>IBGE entrega</small><strong>{String(nota.codigo_municipio_local_entrega || nota.codigo_municipio_destino || nota.codigo_municipio_cliente || '-')}</strong></article>
              <article><small>Bairro entrega</small><strong>{String(nota.bairro_local_entrega || nota.bairro_cliente || '-')}</strong></article>
              <article><small>CEP entrega</small><strong>{String(nota.cep_local_entrega || nota.cep_cliente || '-')}</strong></article>
            </div>
          </>
        )}
        <TabelaLogistica
          titulo="Produtos da nota"
          subtitulo="Itens recebidos pela integracao banco x banco."
          linhas={dados?.itens ?? []}
          carregando={carregando}
          colunas={[
            { chave: 'sequencia_item', titulo: 'Seq.' },
            { chave: 'codigo_produto', titulo: 'Codigo' },
            { chave: 'descricao_produto', titulo: 'Produto' },
            { chave: 'ean_gtin', titulo: 'EAN/GTIN', render: (l) => <TextoCopiavel valor={l.ean_gtin} pequeno /> },
            { chave: 'ncm', titulo: 'NCM' },
            { chave: 'cfop', titulo: 'CFOP' },
            { chave: 'unidade_medida', titulo: 'Un.' },
            { chave: 'quantidade', titulo: 'Qtd', render: (l) => numero(l.quantidade, 4) },
            { chave: 'valor_total_item', titulo: 'Valor', render: (l) => moeda(l.valor_total_item) },
            { chave: 'peso_total_item', titulo: 'Peso', render: (l) => numero(l.peso_total_item, 3) },
            { chave: 'cubagem_total_item', titulo: 'Cubagem', render: (l) => numero(l.cubagem_total_item, 4) }
          ]}
        />
      </div>
    </ModalLogistica>
  );
}

function imprimirRomaneio(dados: RegistroGenerico, empresaAtiva?: EmpresaUsuario | null) {
  const janela = window.open('', '_blank', 'width=1360,height=920');
  if (!janela) return;
  const carga = dados.carga ?? {};
  const notas = carga.notas ?? [];
  const itens = dados.itens ?? [];
  const impressoEm = new Date().toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'medium', timeZone: 'America/Sao_Paulo' });
  const logoEmpresa = String(empresaAtiva?.caminho_logo || '/brand/logo-s-novo.jpg');
  const nomeEmpresa = String(empresaAtiva?.nome_exibido ?? empresaAtiva?.razao_social ?? empresaAtiva?.nome_fantasia ?? 'Empresa');
  const seguro = (valor: unknown) => String(valor ?? '-').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const itensPorNota = itens.reduce((acc: Record<string, RegistroGenerico[]>, item: RegistroGenerico) => {
    const chave = String(item.nota_id ?? '');
    acc[chave] = acc[chave] ?? [];
    acc[chave].push(item);
    return acc;
  }, {});
  janela.document.write(`<!doctype html><html><head><title>Conferência de Carregamento</title><style>body{font-family:Arial,sans-serif;margin:26px;color:#111827}header{display:grid;grid-template-columns:120px minmax(0,1fr) auto;gap:18px;align-items:center;border-bottom:2px solid #0d3f8f;margin-bottom:18px;padding-bottom:14px}.logo{border:1px solid #d7e2ee;border-radius:12px;display:grid;height:92px;place-items:center;padding:8px}.logo img{max-height:74px;max-width:100%;object-fit:contain}h1{margin:0 0 6px;font-size:27px}h2{background:#0b1f3b;color:#fff;font-size:15px;margin:22px 0 0;padding:8px 10px}.meta{text-align:right;font-size:12px}.meta strong{display:block;font-size:14px;margin-bottom:8px}table{width:100%;border-collapse:collapse;margin-top:8px}th{background:#0b1f3b;color:#fff}td,th{border:1px solid #d9e2ec;padding:7px;font-size:12px;text-align:left}.resumo{display:grid;grid-template-columns:repeat(5,1fr);gap:10px;margin:14px 0}.resumo div{border:1px solid #d7e0ec;border-radius:8px;padding:10px}.notaBloco{break-inside:avoid;border:1px solid #d7e0ec;border-radius:10px;margin-top:14px;padding:10px}.conferido{height:38px;min-width:96px}.assinaturas{display:grid;grid-template-columns:1fr 1fr;gap:52px;margin-top:82px}.assinaturas div{border-top:1px solid #111827;min-height:54px;padding-top:12px;text-align:center}.semItens{color:#9a3412;font-weight:700;margin:8px 0}.rodape{border-top:1px solid #d9e2ec;color:#475569;font-size:11px;margin-top:32px;padding-top:8px;text-align:right}@media print{button{display:none}body{margin:14px}.notaBloco{page-break-inside:avoid}}</style></head><body><header><div class="logo"><img src="${seguro(logoEmpresa)}" alt="${seguro(nomeEmpresa)}" /></div><div><h1>Conferência de Carregamento</h1><p><b>Empresa:</b> ${seguro(nomeEmpresa)}</p><p><b>Carga:</b> ${seguro(carga.numero_carga)} | <b>Descrição:</b> ${seguro(carga.descricao)}</p><p><b>Veículo:</b> ${seguro(carga.placa)} | <b>Motorista:</b> ${seguro(carga.motorista_nome)} | <b>Data:</b> ${dataBr(carga.data_carga)} | <b>Previsão de saída:</b> ${dataBr(carga.previsao_saida)}</p></div><div class="meta"><strong>Impresso em</strong>${seguro(impressoEm)}<br><br><button onclick="print()">Imprimir</button></div></header><section class="resumo"><div><b>Notas</b><br>${notas.length}</div><div><b>Volumes</b><br>${numero(notas.reduce((t: number, n: any) => t + Number(n.quantidade_volumes ?? 0), 0), 2)}</div><div><b>Peso</b><br>${numero(notas.reduce((t: number, n: any) => t + Number(n.peso_total ?? 0), 0), 2)}</div><div><b>Cubagem</b><br>${numero(notas.reduce((t: number, n: any) => t + Number(n.cubagem_total ?? 0), 0), 3)}</div><div><b>Valor</b><br>${moeda(notas.reduce((t: number, n: any) => t + Number(n.valor_total ?? 0), 0))}</div></section><h2>Notas da carga</h2><table><thead><tr><th>NF</th><th>Cliente</th><th>Destino</th><th>Valor</th><th>Peso</th><th>Cubagem</th><th>Volumes</th></tr></thead><tbody>${notas.map((n: any) => `<tr><td>${seguro(n.numero)}</td><td>${seguro(n.nome_cliente)}</td><td>${seguro(n.cidade_destino)} / ${seguro(n.uf_destino)}</td><td>${moeda(n.valor_total)}</td><td>${numero(n.peso_total, 2)}</td><td>${numero(n.cubagem_total, 3)}</td><td>${numero(n.quantidade_volumes, 2)}</td></tr>`).join('')}</tbody></table><h2>Produtos para conferência</h2>${notas.map((nota: any) => { const produtos = itensPorNota[String(nota.nota_id ?? nota.id ?? '')] ?? []; return `<section class="notaBloco"><strong>NF ${seguro(nota.numero)} - ${seguro(nota.nome_cliente)}</strong>${produtos.length ? `<table><thead><tr><th>Seq.</th><th>Código</th><th>Produto</th><th>EAN/GTIN</th><th>NCM</th><th>CFOP</th><th>Qtd.</th><th>Un.</th><th>Peso</th><th>Cubagem</th><th>Conferido</th></tr></thead><tbody>${produtos.map((item: any) => `<tr><td>${seguro(item.sequencia_item)}</td><td>${seguro(item.codigo_produto)}</td><td>${seguro(item.descricao_produto)}</td><td>${seguro(item.ean_gtin)}</td><td>${seguro(item.ncm)}</td><td>${seguro(item.cfop)}</td><td>${numero(item.quantidade, 4)}</td><td>${seguro(item.unidade_medida)}</td><td>${numero(item.peso_total_item, 3)}</td><td>${numero(item.cubagem_total_item, 4)}</td><td class="conferido"></td></tr>`).join('')}</tbody></table>` : '<p class="semItens">Sem produtos recebidos para esta nota.</p>'}</section>`; }).join('')}<section class="assinaturas"><div>Responsável pela conferência</div><div>Motorista</div></section><div class="rodape">Conferência de Carregamento emitida em ${seguro(impressoEm)}</div></body></html>`);
  janela.document.close();
}

function CadastroLogistica({
  titulo,
  subtitulo,
  linhas,
  colunas,
  campos,
  salvar,
  excluir,
  carregar,
  carregando
}: {
  titulo: string;
  subtitulo: string;
  linhas: RegistroGenerico[];
  colunas: { chave: string; titulo: string; render?: (linha: RegistroGenerico) => ReactNode }[];
  campos: CampoFormulario[];
  salvar: (dados: RegistroGenerico) => Promise<RegistroGenerico>;
  excluir: (id: number) => Promise<RegistroGenerico>;
  carregar: () => Promise<void>;
  carregando?: boolean;
}) {
  const [formulario, setFormulario] = useState<RegistroGenerico>({});
  const [editor, setEditor] = useState(false);
  const [excluirLinha, setExcluirLinha] = useState<RegistroGenerico | null>(null);
  const [mensagem, setMensagem] = useState('');
  const [erro, setErro] = useState('');
  async function salvarFormulario(evento: FormEvent) {
    evento.preventDefault();
    setErro('');
    await salvar(formulario);
    setMensagem('Registro salvo.');
    setEditor(false);
    setFormulario({});
    await carregar();
  }
  async function confirmarExclusao() {
    if (!excluirLinha?.id) return;
    await excluir(Number(excluirLinha.id));
    setExcluirLinha(null);
    setMensagem('Registro excluido.');
    await carregar();
  }
  return (
    <section className="logisticaPainel pimTelaAvancada">
      <ModalAvisoLogistica titulo="Mensagem" mensagem={mensagem} tipo="sucesso" aoFechar={() => setMensagem('')} />
      <ModalAvisoLogistica titulo="Atenção" mensagem={erro} tipo="alerta" aoFechar={() => setErro('')} />
      <TabelaLogistica
        titulo={titulo}
        subtitulo={subtitulo}
        linhas={linhas}
        colunas={colunas}
        carregando={carregando}
        aoNovo={() => { setFormulario({ ativo: true, ativa: true }); setEditor(true); }}
        acoes={(linha) => <>
          <button type="button" className="ghost" onClick={() => { setFormulario(linha); setEditor(true); }}><Pencil size={14} />Alterar</button>
          <button type="button" className="danger" onClick={() => setExcluirLinha(linha)}><Trash2 size={14} />Excluir</button>
        </>}
      />
      <ModalLogistica aberto={editor} titulo={formulario.id ? `Alterar ${titulo}` : `Incluir ${titulo}`} aoFechar={() => setEditor(false)}>
        <FormularioModal campos={campos} formulario={formulario} setFormulario={setFormulario} aoSalvar={(evento) => salvarFormulario(evento).catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao salvar.'))} textoSalvar="Salvar" />
      </ModalLogistica>
      <ModalLogistica aberto={Boolean(excluirLinha)} titulo="Confirmar exclusao" subtitulo="Confirme para excluir o registro selecionado." aoFechar={() => setExcluirLinha(null)}>
        <div className="frotaModalAviso"><p>{String(excluirLinha?.nome ?? excluirLinha?.descricao ?? excluirLinha?.placa ?? excluirLinha?.codigo_interno ?? excluirLinha?.uf_destino ?? 'Registro')}</p><div className="rodapeAcoes"><button type="button" className="ghost" onClick={() => setExcluirLinha(null)}>Cancelar</button><button type="button" className="danger" onClick={() => confirmarExclusao().catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao excluir.'))}>Excluir</button></div></div>
      </ModalLogistica>
    </section>
  );
}

function usuarioPodeLogistica(usuario: UsuarioLogado | null | undefined, codigos: string[]) {
  return Boolean(usuario?.superadmin || usuario?.administrador || codigos.some((codigo) => usuario?.permissoes?.includes(codigo)));
}

const AnaliseVeiculos=lazy(()=>import('./AnaliseVeiculos').then(m=>({default:m.AnaliseVeiculos})));
function CadastroVeiculosTransportadora(){const[linhas,L]=useState<RegistroGenerico[]>([]),[ocupado,O]=useState(false),[erro,E]=useState('');async function carregar(){O(true);try{L((await requisitarWms<RegistroGenerico[]>('cargas/tipos-transportadora')).map(v=>({...v,capacidade_expedicao_m3:v.capacidade_m3})));E('');}catch(e){E((e as Error).message);}finally{O(false);}}useEffect(()=>{void carregar();},[]);return <>{erro&&<p role="alert">{erro}</p>}<CadastroLogistica titulo="Veículos Transportadora" subtitulo="Cadastro separado da frota própria. Capacidade Expedição em m³ com três casas decimais." linhas={linhas} carregar={carregar} carregando={ocupado} salvar={d=>requisitarWms('cargas/tipos-transportadora',{id:d.id,descricao:d.descricao,capacidade_m3:d.capacidade_expedicao_m3})} excluir={id=>requisitarWms('cargas/tipos-transportadora/inativar',{id})} campos={[{nome:'descricao',rotulo:'Nome'},{nome:'capacidade_expedicao_m3',rotulo:'Capacidade Expedição (m³)',tipo:'number'}]} colunas={[{chave:'descricao',titulo:'Nome'},{chave:'capacidade_expedicao_m3',titulo:'Capacidade Expedição (m³)',render:l=>numero(l.capacidade_expedicao_m3,3)}]}/></>;}

function CargasLogistica({ usuario, empresaAtiva }: { usuario?: UsuarioLogado | null; empresaAtiva?: EmpresaUsuario | null }) {
  const [pdfEdi,setPdfEdi]=useState<{url:string;nome:string}|null>(null);
  const [analiseVeiculosAberta,AVA]=useState(false);
  const [gerandoPdfEdi,setGerandoPdfEdi]=useState(false);
  const travaPdfEdi=useRef(false),quadroPdfEdi=useRef<HTMLIFrameElement>(null);
  useEffect(()=>()=>{if(pdfEdi)URL.revokeObjectURL(pdfEdi.url);},[pdfEdi]);
  const [danfesCarga,setDanfesCarga]=useState<PedidoImpressaoFiscal|null>(null),[confirmarEdiCarga,setConfirmarEdiCarga]=useState<RegistroGenerico|null>(null),[gerandoEdi,setGerandoEdi]=useState(false);
  const cargasPendenciasEdi=useRef<number[]>([]),travaGeracaoEdi=useRef(false);
  function abrirDanfesCarga(carga:RegistroGenerico){setDanfesCarga({pedidos:[],modo:'SELECAO',somenteDanfe:true,contexto:'CARGA',titulo:'DANFEs · Carga '+String(carga.numero_carga??carga.id),recurso:`cargas/${Number(carga.id)}/danfes`});}

  const periodoPadrao = intervaloPadraoSeteDias();
  const hojeFiltro = periodoPadrao.final;
  const seteDiasFiltro = periodoPadrao.inicial;
  const [aba, setAba] = useState<'abertas' | 'finalizadas' | 'pendentes' | 'vinculadas' | 'encerrar' | 'edi'>('abertas');
  const [cargasAbertas, setCargasAbertas] = useState<RegistroGenerico[]>([]);
  const [cargasFinalizadas, setCargasFinalizadas] = useState<RegistroGenerico[]>([]);
  const [finalizadasConsultadas, setFinalizadasConsultadas] = useState(false);
  const consultaFinalizadas = useRef(0);
  const [cargasEdi, setCargasEdi] = useState<RegistroGenerico[]>([]);
  const [notasPendentes, setNotasPendentes] = useState<RegistroGenerico[]>([]);
  const [notasVinculadas, setNotasVinculadas] = useState<RegistroGenerico[]>([]);
  const [mdfesParaEncerrar, setMdfesParaEncerrar] = useState<RegistroGenerico[]>([]);
  const [edisTransportadora, setEdisTransportadora] = useState<RegistroGenerico[]>([]);
  const [veiculos, setVeiculos] = useState<RegistroGenerico[]>([]);
  const [motoristas, setMotoristas] = useState<RegistroGenerico[]>([]);
  const [transportadoras, setTransportadoras] = useState<RegistroGenerico[]>([]);
  const [filtrosFinalizadas, setFiltrosFinalizadas] = useState<RegistroGenerico>({ busca: '', data_carga_inicial: seteDiasFiltro, data_carga_final: hojeFiltro, placa: '', nota: '', motorista: '' });
  const [filtrosPendentes, setFiltrosPendentes] = useState<RegistroGenerico>({ cliente: '', nota: '', cidade: '', uf_destino: '', data_inicial: seteDiasFiltro, data_final: hojeFiltro });
  const [filtrosVinculadas, setFiltrosVinculadas] = useState<RegistroGenerico>({ cliente: '', nota: '', cidade: '', uf_destino: '', carga: '', mdfe: '', data_nota_inicial: '', data_nota_final: '', data_mdfe_inicial: '', data_mdfe_final: '', data_carga_inicial: seteDiasFiltro, data_carga_final: hojeFiltro });
  const [filtrosEdi, setFiltrosEdi] = useState<RegistroGenerico>({ edi: '', transportadora_id: '', transportadora: '', nota: '', carga: '', data_inicial: seteDiasFiltro, data_final: hojeFiltro });
  const [formulario, setFormulario] = useState<RegistroGenerico>({});
  const [detalhe, setDetalhe] = useState<RegistroGenerico | null>(null);
  const [abaDetalhe, setAbaDetalhe] = useState<'notas' | 'mdfe' | 'edi'>('notas');
  const [detalheMdfe, setDetalheMdfe] = useState<RegistroGenerico | null>(null);
  const [detalheSolicitacaoMdfe, setDetalheSolicitacaoMdfe] = useState<RegistroGenerico | null>(null);
  const [detalheCargaConsulta, setDetalheCargaConsulta] = useState<RegistroGenerico | null>(null);
  const [eventosMdfe, setEventosMdfe] = useState<{ titulo: string; eventos: RegistroGenerico[] } | null>(null);
  const [sincronizandoMdfeId, setSincronizandoMdfeId] = useState('');
  const [detalheEdi, setDetalheEdi] = useState<RegistroGenerico | null>(null);
  const [notaManualEdi, setNotaManualEdi] = useState('');
  const [notasTrocaEdi, setNotasTrocaEdi] = useState<number[]>([]);
  const [transportadoraTrocaEdi, setTransportadoraTrocaEdi] = useState('');
  const [edisDetalheCarga, setEdisDetalheCarga] = useState<RegistroGenerico[]>([]);
  const [cargasSelecionadasEdi, setCargasSelecionadasEdi] = useState<number[]>([]);
  const [mdfesSelecionadosEncerrar, setMdfesSelecionadosEncerrar] = useState<number[]>([]);
  const [pendenciasEdi, setPendenciasEdi] = useState<RegistroGenerico[]>([]);
  const [pendenciasEdiFormulario, setPendenciasEdiFormulario] = useState<Record<string, RegistroGenerico>>({});
  const [notaParaAlocar, setNotaParaAlocar] = useState<RegistroGenerico | null>(null);
  const [produtosNota, setProdutosNota] = useState<{ nota: RegistroGenerico; itens: RegistroGenerico[] } | null>(null);
  const [carregandoProdutosNota, setCarregandoProdutosNota] = useState(false);
  const [cargaDestinoId, setCargaDestinoId] = useState('');
  const [editor, setEditor] = useState(false);
  const [scanner, setScanner] = useState(false);
  const [leitura, setLeitura] = useState('');
  const [notaLida, setNotaLida] = useState<RegistroGenerico | null>(null);
  const [mensagemLeitura, setMensagemLeitura] = useState('');
  const [carregandoLeitura, setCarregandoLeitura] = useState(false);
  const [revisao, setRevisao] = useState<RegistroGenerico | null>(null);
  const [gerandoMdfe, setGerandoMdfe] = useState(false);
  const [resultadoMdfe, setResultadoMdfe] = useState<RegistroGenerico | null>(null);
  const [excluirLinha, setExcluirLinha] = useState<RegistroGenerico | null>(null);
  const [confirmacaoMdfe, setConfirmacaoMdfe] = useState<{ mensagem: string; aoConfirmar: () => Promise<void> } | null>(null);
  const [reabertura, setReabertura] = useState('');
  const [modalReabertura, setModalReabertura] = useState(false);
  const [carregando, setCarregando] = useState(true);
  const [mensagem, setMensagem] = useState('');
  const [erro, setErro] = useState('');
  const leituraRef = useRef<HTMLInputElement | null>(null);

  function mensagemConfirmacaoMdfe(error: unknown) {
    const mensagemErro = error instanceof Error ? error.message : String(error ?? '');
    const prefixo = 'CONFIRMAR_CANCELAMENTO_MDFE::';
    return mensagemErro.startsWith(prefixo) ? mensagemErro.slice(prefixo.length) : '';
  }

  async function carregarAbertas() {
    setCarregando(true);
    try {
      const [c, v, m] = await Promise.all([listarCargasLogistica({ encerrada: false }), listarVeiculosFrota(), listarMotoristasFrota()]);
      setCargasAbertas(c);
      setVeiculos(v);
      setMotoristas(m);
    } finally {
      setCarregando(false);
    }
  }

  async function carregarFinalizadas(filtros: RegistroGenerico = filtrosFinalizadas, solicitar = false) {
    if (!solicitar && !finalizadasConsultadas) return;
    const versao = ++consultaFinalizadas.current;
    setFinalizadasConsultadas(true);
    setCargasFinalizadas([]);
    setErro('');
    setCarregando(true);
    try {
      const linhas = await listarCargasLogistica({ ...filtros, encerrada: true });
      if (versao === consultaFinalizadas.current) setCargasFinalizadas(linhas);
    } catch (error) {
      if (versao === consultaFinalizadas.current) throw error;
    } finally {
      if (versao === consultaFinalizadas.current) setCarregando(false);
    }
  }

  async function carregarPendentes(filtros: RegistroGenerico = filtrosPendentes) {
    setCarregando(true);
    try {
      const [notas, abertas] = await Promise.all([
        listarNotasLogistica({ ...filtros, pendente_alocacao: true }),
        listarCargasLogistica({ encerrada: false })
      ]);
      setNotasPendentes(notas);
      setCargasAbertas(abertas);
    } finally {
      setCarregando(false);
    }
  }

  async function carregarVinculadas(filtros: RegistroGenerico = filtrosVinculadas) {
    setCarregando(true);
    try {
      setNotasVinculadas(await listarNotasComCargaMdfeLogistica(filtros));
    } finally {
      setCarregando(false);
    }
  }

  async function carregarMdfesParaEncerrar() {
    setCarregando(true);
    try {
      setMdfesParaEncerrar(await listarSolicitacoesMdfeParaEncerrarLogistica());
      setMdfesSelecionadosEncerrar([]);
    } finally {
      setCarregando(false);
    }
  }

  async function carregarEdis(filtros: RegistroGenerico = filtrosEdi) {
    setCarregando(true);
    try {
      const [cargas, edis, transportadorasLista] = await Promise.all([
        listarCargasLogistica({ encerrada: true, data_carga_inicial: filtros.data_inicial, data_carga_final: filtros.data_final }),
        listarEdisTransportadoraLogistica(filtros),
        listarTransportadoras()
      ]);
      setCargasEdi(cargas);
      setEdisTransportadora(edis);
      setTransportadoras(transportadorasLista);
    } finally {
      setCarregando(false);
    }
  }

  async function carregar() {
    if (aba === 'finalizadas') {
      await carregarFinalizadas();
      return;
    }
    if (aba === 'pendentes') {
      await carregarPendentes();
      return;
    }
    if (aba === 'vinculadas') {
      await carregarVinculadas();
      return;
    }
    if (aba === 'encerrar') {
      await carregarMdfesParaEncerrar();
      return;
    }
    if (aba === 'edi') {
      await carregarEdis();
      return;
    }
    await carregarAbertas();
  }

  useEffect(() => {
    carregarAbertas().catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao carregar cargas.'));
  }, []);

  useEffect(() => {
    if (scanner) setTimeout(() => leituraRef.current?.focus(), 80);
  }, [scanner]);

  const indicadores = {
    abertas: cargasAbertas.length,
    finalizadas: cargasFinalizadas.length,
    notas: cargasAbertas.reduce((total, carga) => total + Number(carga.quantidade_notas ?? 0), 0),
    peso: cargasAbertas.reduce((total, carga) => total + Number(carga.peso_total ?? 0), 0),
    valor: cargasAbertas.reduce((total, carga) => total + Number(carga.valor_total ?? 0), 0)
  };

  function trocarAba(proximaAba: 'abertas' | 'finalizadas' | 'pendentes' | 'vinculadas' | 'encerrar' | 'edi') {
    consultaFinalizadas.current++;
    setAba(proximaAba);
    setCarregando(false);
    if (proximaAba === 'finalizadas') {
      setFinalizadasConsultadas(false);
      setCargasFinalizadas([]);
      return;
    }
    if (proximaAba === 'abertas') {
      carregarAbertas().catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao carregar cargas.'));
      return;
    }
    if (proximaAba === 'pendentes') {
      carregarPendentes().catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao carregar notas pendentes.'));
      return;
    }
    if (proximaAba === 'vinculadas') {
      carregarVinculadas().catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao carregar notas com carga/MDF-e.'));
      return;
    }
    if (proximaAba === 'encerrar') {
      carregarMdfesParaEncerrar().catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao carregar MDF-e para encerrar.'));
      return;
    }
    if (proximaAba === 'edi') {
      carregarEdis().catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao carregar EDIs.'));
      return;
    }
  }

  function abrirEditor(carga?: RegistroGenerico) {
    const hoje = new Date().toISOString().slice(0, 10);
    setFormulario(carga
      ? { ...carga, data_carga: String(carga.data_carga ?? '').slice(0, 10), previsao_saida: String(carga.previsao_saida ?? carga.data_carga ?? '').slice(0, 10) }
      : { data_carga: hoje, previsao_saida: hoje,carga_transportadora:false }
    );
    setEditor(true);
  }

  function alterarCampoCarga(nome: string, valor: unknown, atual: RegistroGenerico) {
    const proximo = { ...atual, [nome]: valor };
    if (nome === 'data_carga' && (!atual.previsao_saida || String(atual.previsao_saida).slice(0, 10) === String(atual.data_carga ?? '').slice(0, 10))) {
      proximo.previsao_saida = valor;
    }
    if (nome === 'veiculo_id') {
      const veiculo = veiculos.find((item) => Number(item.id) === Number(valor));
      proximo.motorista_id = veiculo?.motorista_id ?? '';
    }
    return proximo;
  }

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    const carga = await salvarCargaLogistica(formulario);
    setEditor(false);
    setMensagem('Carga salva.');
    await carregar();
    if (carga?.id) {
      setAbaDetalhe('notas');
      setDetalhe(await obterCargaLogistica(Number(carga.id)));
    }
  }

  async function abrirDetalhe(carga: RegistroGenerico) {
    setAbaDetalhe('notas');
    setDetalhe(await obterCargaLogistica(Number(carga.id)));
    setEdisDetalheCarga(await listarEdisTransportadoraLogistica({ carga_id: Number(carga.id) }));
  }

  async function abrirMdfeConsulta(mdfeId: unknown) {
    if (!mdfeId) return;
    setDetalheMdfe(await obterMdfeLogistica(Number(mdfeId)));
  }

  function abrirSolicitacaoMdfe(solicitacao: RegistroGenerico) {
    const notasCarga = Array.isArray(detalhe?.notas) ? detalhe.notas : Array.isArray(detalheCargaConsulta?.notas) ? detalheCargaConsulta.notas : [];
    const notasCargaPorId = new globalThis.Map(notasCarga.map((nota) => [Number(nota.nota_id ?? nota.id), nota]));
    const notas = (Array.isArray(solicitacao.notas_selecionadas) ? solicitacao.notas_selecionadas : [])
      .map((nota) => ({ ...nota, ...(notasCargaPorId.get(Number(nota.nota_id ?? nota.id)) ?? {}) }));
    setDetalheSolicitacaoMdfe({ ...solicitacao, notas });
  }

  async function abrirEventosSolicitacaoMdfe(solicitacao: RegistroGenerico) {
    if (!solicitacao?.id) return;
    const eventos = await listarEventosSolicitacaoMdfeLogistica(Number(solicitacao.id));
    setEventosMdfe({ titulo: `Eventos MDF-e ${String(solicitacao.numero_mdfe ?? '')}`, eventos });
  }

  async function abrirEventosMdfeBanco(mdfe: RegistroGenerico) {
    if (!mdfe?.id && !mdfe?.mdfe_id) return;
    const id = Number(mdfe.id ?? mdfe.mdfe_id);
    const eventos = await listarEventosMdfeLogistica(id);
    setEventosMdfe({ titulo: `Eventos MDF-e ${String(mdfe.numero ?? mdfe.numero_mdfe ?? '')}`, eventos });
  }

  function chipStatusSolicitacaoMdfe(solicitacao: RegistroGenerico) {
    const textoStatus = String(solicitacao.status_transmissao ?? solicitacao.situacao ?? '-');
    return <Chip tipo={tipoChipSituacaoMdfe(textoStatus)}>{rotuloSituacaoMdfe(textoStatus)}</Chip>;
  }

  function chipStatusMdfeBanco(mdfe: RegistroGenerico) {
    const textoStatus = String(mdfe.status_transmissao ?? mdfe.situacao_mdfe ?? mdfe.situacao ?? '-');
    return <Chip tipo={tipoChipSituacaoMdfe(textoStatus)}>{rotuloSituacaoMdfe(textoStatus)}</Chip>;
  }

  async function sincronizarSolicitacaoMdfe(solicitacao: RegistroGenerico) {
    if (!solicitacao?.id) return;
    const chave = `solicitacao-${String(solicitacao.id)}`;
    setSincronizandoMdfeId(chave);
    try {
      const retorno = await sincronizarEventosSolicitacaoMdfeLogistica(Number(solicitacao.id));
      setMensagem(`MDF-e atualizado pela SEFAZ: ${String(retorno.status_atualizado ?? 'evento consultado')}.`);
      if (detalhe?.id) setDetalhe(await obterCargaLogistica(Number(detalhe.id)));
      if (detalheCargaConsulta?.id) setDetalheCargaConsulta(await obterCargaLogistica(Number(detalheCargaConsulta.id)));
      if (aba === 'encerrar') await carregarMdfesParaEncerrar();
      if (aba === 'vinculadas') await carregarVinculadas();
      if (detalheSolicitacaoMdfe?.id && Number(detalheSolicitacaoMdfe.id) === Number(solicitacao.id)) {
        setDetalheSolicitacaoMdfe((atual) => atual ? { ...atual, ...(retorno as any).registro } : atual);
      }
    } finally {
      setSincronizandoMdfeId('');
    }
  }

  async function sincronizarMdfeBanco(mdfe: RegistroGenerico) {
    const id = Number(mdfe.id ?? mdfe.mdfe_id);
    if (!id) return;
    const chave = `mdfe-${String(id)}`;
    setSincronizandoMdfeId(chave);
    try {
      const retorno = await sincronizarEventosMdfeLogistica(id);
      setMensagem(`MDF-e atualizado pela SEFAZ: ${String(retorno.status_atualizado ?? 'evento consultado')}.`);
      if (detalheMdfe?.id && Number(detalheMdfe.id) === id) setDetalheMdfe(await obterMdfeLogistica(id));
      if (aba === 'vinculadas') await carregarVinculadas();
    } finally {
      setSincronizandoMdfeId('');
    }
  }

  async function abrirCargaConsulta(cargaId: unknown) {
    if (!cargaId) return;
    setDetalheCargaConsulta(await obterCargaLogistica(Number(cargaId)));
  }

  async function abrirEdi(ediId: unknown) {
    if (!ediId) return;
    setNotasTrocaEdi([]);
    setTransportadoraTrocaEdi('');
    setDetalheEdi(await obterEdiTransportadoraLogistica(Number(ediId)));
  }

  async function abrirEdisPorCarga(cargaId: unknown) {
    if (!cargaId) return;
    setEdisDetalheCarga(await listarEdisTransportadoraLogistica({ carga_id: Number(cargaId) }));
  }

  async function abrirEdisPorNota(notaId: unknown) {
    if (!notaId) return;
    setEdisDetalheCarga(await listarEdisTransportadoraLogistica({ nota_id: Number(notaId) }));
  }

  function alternarCargaEdi(cargaId: unknown) {
    const id = Number(cargaId);
    if (!id) return;
    setCargasSelecionadasEdi((atuais) => atuais.includes(id) ? atuais.filter((item) => item !== id) : [...atuais, id]);
  }

  function alternarMdfeEncerrar(mdfeId: unknown) {
    const id = Number(mdfeId);
    if (!id) return;
    setMdfesSelecionadosEncerrar((atuais) => atuais.includes(id) ? atuais.filter((item) => item !== id) : [...atuais, id]);
  }

  function alternarTodosMdfesEncerrar() {
    const ids = mdfesParaEncerrar.map((mdfe) => Number(mdfe.id)).filter((id) => Number.isFinite(id) && id > 0);
    setMdfesSelecionadosEncerrar((atuais) => atuais.length === ids.length ? [] : ids);
  }

  function alternarNotaTrocaEdi(notaId: unknown) {
    const id = Number(notaId);
    if (!id) return;
    setNotasTrocaEdi((atuais) => atuais.includes(id) ? atuais.filter((item) => item !== id) : [...atuais, id]);
  }

  async function gerarEdiTransportadora(pendentes: RegistroGenerico[] = [],cargaIds:number[]=cargasSelecionadasEdi) {
    if(travaGeracaoEdi.current)return;travaGeracaoEdi.current=true;setGerandoEdi(true);
    try{
    const retorno = await gerarEdisTransportadoraLogistica({ carga_ids: [...cargaIds], pendentes });
    const pendentesTransportadora = Array.isArray(retorno.pendentes_transportadora) ? retorno.pendentes_transportadora : [];
    if (pendentesTransportadora.length) {
      cargasPendenciasEdi.current=[...cargaIds];
      setPendenciasEdi(pendentesTransportadora);
      setPendenciasEdiFormulario(Object.fromEntries(pendentesTransportadora.map((nota: RegistroGenerico) => [String(nota.nota_id), { transportadora_id: '', ignorar: false }])));
      if (!transportadoras.length) setTransportadoras(await listarTransportadoras());
      return;
    }
    setPendenciasEdi([]);
    setPendenciasEdiFormulario({});
    cargasPendenciasEdi.current=[];
    const quantidade=Array.isArray(retorno.edis)?retorno.edis.length:0;
    setMensagem(quantidade?`${quantidade} EDI(s) gerado(s) por transportadora. Nenhum MDF-e foi gerado.`:'Nenhum EDI novo foi gerado. As notas podem já estar em um EDI ou não estar autorizadas.');
    await carregarEdis();
    if(cargaIds.length===1){setEdisDetalheCarga(await listarEdisTransportadoraLogistica({carga_id:cargaIds[0]}));if(detalhe?.id&&Number(detalhe.id)===cargaIds[0])setDetalhe(await obterCargaLogistica(cargaIds[0]));}
    }finally{travaGeracaoEdi.current=false;setGerandoEdi(false);}
  }

  async function confirmarPendenciasEdi() {
    const pendentes = pendenciasEdi.map((nota) => {
      const escolha = pendenciasEdiFormulario[String(nota.nota_id)] ?? {};
      return { nota_id: nota.nota_id, transportadora_id: escolha.transportadora_id, ignorar: escolha.ignorar === true };
    });
    const invalidas = pendentes.filter((item) => !item.ignorar && !Number(item.transportadora_id));
    if (invalidas.length) {
      setErro('Informe a transportadora ou marque ignorar para todas as notas pendentes.');
      return;
    }
    await gerarEdiTransportadora(pendentes,cargasPendenciasEdi.current.length?[...cargasPendenciasEdi.current]:cargasSelecionadasEdi);
  }

  async function abrirPdfEdi(edi:RegistroGenerico){
    if(travaPdfEdi.current)return;travaPdfEdi.current=true;setGerandoPdfEdi(true);
    try{const d=await obterEdiTransportadoraPdfLogistica(Number(edi.id));
      const bytes=Uint8Array.from(atob(d.pdf_base64),c=>c.charCodeAt(0));
      setPdfEdi({url:URL.createObjectURL(new Blob([bytes],{type:'application/pdf'})),nome:d.nome_arquivo});
    }catch(e){setErro(e instanceof Error?e.message:'Falha ao gerar PDF do EDI.');}
    finally{travaPdfEdi.current=false;setGerandoPdfEdi(false);}
  }

  async function imprimirEdi(edi: RegistroGenerico) {
    const janela = window.open('', '_blank', 'width=1120,height=860');
    if (!janela) {
      setErro('Nao foi possivel abrir a janela de impressao do EDI. Verifique o bloqueador de pop-up do navegador.');
      return;
    }
    try {
      janela.document.write(await obterEdiTransportadoraHtmlLogistica(Number(edi.id)));
      janela.document.close();
    } catch (error) {
      janela.close();
      setErro(error instanceof Error ? error.message : 'Falha ao imprimir EDI.');
    }
  }

  async function excluirEdi(edi: RegistroGenerico) {
    if (!edi?.id) return;
    const codigo = String(edi.codigo_edi ?? edi.numero_edi ?? edi.id);
    if (!window.confirm(`Confirma excluir o EDI ${codigo}? As notas ficarao liberadas para gerar outro EDI.`)) return;
    await excluirEdiTransportadoraLogistica(Number(edi.id));
    if (detalheEdi?.id && Number(detalheEdi.id) === Number(edi.id)) setDetalheEdi(null);
    setMensagem(`EDI ${codigo} excluido.`);
    await Promise.all([
      carregarEdis(),
      carregar()
    ]);
    if (detalhe?.id) {
      setEdisDetalheCarga(await listarEdisTransportadoraLogistica({ carga_id: Number(detalhe.id) }));
      setDetalhe(await obterCargaLogistica(Number(detalhe.id)));
    }
  }

  async function incluirNotaManualEdi() {
    if (!detalheEdi?.id || !notaManualEdi.trim()) return;
    const edi = await adicionarNotaEdiTransportadoraLogistica(Number(detalheEdi.id), { nota: notaManualEdi.trim() });
    setDetalheEdi(edi);
    setNotaManualEdi('');
    setMensagem('Nota adicionada ao EDI.');
    await carregar();
  }

  async function trocarTransportadoraNotasEdi() {
    if (!detalheEdi?.id) return;
    if (!notasTrocaEdi.length) {
      setErro('Selecione ao menos uma nota para trocar a transportadora.');
      return;
    }
    if (!Number(transportadoraTrocaEdi)) {
      setErro('Informe a nova transportadora.');
      return;
    }
    const retorno = await trocarTransportadoraNotasEdiLogistica(Number(detalheEdi.id), {
      nota_ids: notasTrocaEdi,
      transportadora_id: Number(transportadoraTrocaEdi)
    });
    const ediDestino = retorno.edi_destino as RegistroGenerico | undefined;
    const ediOrigem = retorno.edi_origem as RegistroGenerico | undefined;
    setDetalheEdi(ediDestino ?? ediOrigem ?? null);
    setNotasTrocaEdi([]);
    setTransportadoraTrocaEdi('');
    setMensagem(`Transportadora alterada e EDI ${String(ediDestino?.codigo_edi ?? '')} gerado.`);
    await Promise.all([carregarEdis(), carregar()]);
    if (detalhe?.id) {
      setEdisDetalheCarga(await listarEdisTransportadoraLogistica({ carga_id: Number(detalhe.id) }));
      setDetalhe(await obterCargaLogistica(Number(detalhe.id)));
    }
  }

  async function abrirProdutosNota(nota: RegistroGenerico) {
    const notaId = Number(nota.nota_id ?? nota.id);
    if (!notaId) {
      setErro('Nota sem identificador para consultar produtos.');
      return;
    }
    setCarregandoProdutosNota(true);
    setProdutosNota(null);
    try {
      setProdutosNota(await listarProdutosNotaLogistica(notaId));
    } catch (error) {
      setErro(error instanceof Error ? error.message : 'Falha ao consultar produtos da nota.');
    } finally {
      setCarregandoProdutosNota(false);
    }
  }

  async function lerNota(evento: FormEvent) {
    evento.preventDefault();
    if (!detalhe?.id || !leitura.trim() || erro || carregandoLeitura) return;
    const chaveLida = leitura.trim();
    setCarregandoLeitura(true);
    setMensagemLeitura('');
    setNotaLida(null);
    try {
      const retorno = await adicionarNotaCargaLogistica(Number(detalhe.id), { chave_acesso: chaveLida });
      setNotaLida(retorno.nota ?? null);
      setMensagemLeitura('Nota carregada e vinculada na carga.');
      setLeitura('');
      setDetalhe(await obterCargaLogistica(Number(detalhe.id)));
      await carregar();
    } catch (error) {
      const mensagemConfirmacao = mensagemConfirmacaoMdfe(error);
      if (mensagemConfirmacao) {
        setConfirmacaoMdfe({
          mensagem: mensagemConfirmacao,
          aoConfirmar: async () => {
            if (!detalhe?.id) return;
            const retorno = await adicionarNotaCargaLogistica(Number(detalhe.id), { chave_acesso: chaveLida, cancelar_mdfe_existente: true });
            setNotaLida(retorno.nota ?? null);
            setMensagemLeitura('MDF-e anterior cancelado e nota vinculada na carga.');
            setLeitura('');
            setDetalhe(await obterCargaLogistica(Number(detalhe.id)));
            await carregar();
          }
        });
        return;
      }
      setMensagemLeitura('');
      setErro('NOTA NÃO ADICIONADA À CARGA. '+(error instanceof Error ? error.message : 'Não foi possível validar a nota.'));
    } finally {
      setCarregandoLeitura(false);
      setTimeout(() => leituraRef.current?.focus(), 80);
    }
  }

  async function gerarMdfe() {
    if (!detalhe?.id) return;
    if (totalNotasDetalhe <= 0) {
      setErro('Para gerar MDF-e, bipe ao menos uma nota na carga.');
      return;
    }
    const revisaoMdfe = await prepararGeracaoMdfeLogistica(Number(detalhe.id));
    const possuiNotas = (revisaoMdfe.grupos ?? []).some((grupo: any) => (grupo.notas ?? []).length > 0);
    if (!possuiNotas) {
      setErro('Nenhuma nota encontrada para revisar nesta carga.');
      return;
    }
    setRevisao(revisaoMdfe);
  }

  async function confirmarGeracao() {
    if (!detalhe?.id || gerandoMdfe) return;
    const gruposAptos = (revisao?.grupos ?? [])
      .map((grupo: any) => ({ ...grupo, notas: (grupo.notas ?? []).filter((nota: any) => nota.apta !== false) }))
      .filter((grupo: any) => grupo.notas.length > 0);
    if (!gruposAptos.length) {
      setErro('Nenhuma nota apta para gerar MDF-e nesta carga.');
      return;
    }
    setGerandoMdfe(true);
    try {
      const retorno = await gerarMdfeLogistica(Number(detalhe.id), { grupos: gruposAptos });
      const geradas = Array.isArray(retorno.solicitacoes) ? retorno.solicitacoes.length : gruposAptos.length;
      const transmitidas = Array.isArray(retorno.transmissoes) ? retorno.transmissoes.length : 0;
      setRevisao(null);
      setResultadoMdfe(retorno);
      setMensagem(transmitidas > 0
        ? `${geradas} MDF-e gerado(s) por UF e ${transmitidas} transmitido(s) individualmente.`
        : `${geradas} MDF-e gerado(s) por UF.`
      );
      setDetalhe(await obterCargaLogistica(Number(detalhe.id)));
      await carregar();
    } catch (error) {
      setGerandoMdfe(false);
      setErro(error instanceof Error ? error.message : 'Falha ao gerar/transmitir MDF-e.');
      if (detalhe?.id) setDetalhe(await obterCargaLogistica(Number(detalhe.id)));
      await carregar();
    } finally {
      setGerandoMdfe(false);
    }
  }

  async function transmitirSolicitacaoMdfe(solicitacao: RegistroGenerico) {
    const retorno = await transmitirMdfeLogistica(Number(solicitacao.id));
    const status = maiusculo(retorno.status_transmissao || retorno.situacao);
    if (!status.includes('AUTORIZADO')) {
      throw new Error(String(retorno.mensagem_transmissao ?? 'MDF-e nao foi autorizado pela SEFAZ.'));
    }
    setMensagem('MDF-e transmitido/autorizado e liberado para envio ao ERP.');
    if (detalhe?.id) setDetalhe(await obterCargaLogistica(Number(detalhe.id)));
    await carregar();
  }

  async function cancelarSolicitacaoMdfe(solicitacao: RegistroGenerico) {
    const motivo = window.prompt(`Informe o motivo para cancelar o MDF-e ${String(solicitacao.numero_mdfe ?? solicitacao.id)}:`)?.trim();
    if (!motivo) return;
    await cancelarSolicitacaoMdfeLogistica(Number(solicitacao.id), motivo);
    setMensagem('MDF-e cancelado no HUB. Gere novamente pela carga quando necessario.');
    if (detalhe?.id) setDetalhe(await obterCargaLogistica(Number(detalhe.id)));
    await carregar();
  }

  async function encerrarSolicitacaoMdfe(solicitacao: RegistroGenerico) {
    await encerrarSolicitacaoMdfeLogistica(Number(solicitacao.id), 'MDF-e Encerrado');
    setMensagem('MDF-e encerrado no HUB.');
    if (detalhe?.id) setDetalhe(await obterCargaLogistica(Number(detalhe.id)));
    await carregar();
  }

  async function removerNotaDoMdfe(nota: RegistroGenerico) {
    if (!detalheSolicitacaoMdfe?.id) return;
    const status = maiusculo(detalheSolicitacaoMdfe.status_transmissao || detalheSolicitacaoMdfe.situacao);
    if (status.includes('AUTORIZADO') || status.includes('FISCALIZACAO') || status.includes('ENCERR') || status.includes('CANCEL')) {
      setErro('So e permitido tirar nota de MDF-e rejeitado, com erro ou pendente de transmissao.');
      return;
    }
    const notaId = Number(nota.id ?? nota.nota_id);
    if (!notaId) {
      setErro('Nota sem identificador para remover do MDF-e.');
      return;
    }
    if (!window.confirm(`Tirar a NF ${String(nota.numero ?? '')} deste MDF-e?`)) return;
    const removerDaCarga = window.confirm(`Deseja remover a NF ${String(nota.numero ?? '')} da carga tambem?`);
    const atualizado = await removerNotaSolicitacaoMdfeLogistica(Number(detalheSolicitacaoMdfe.id), notaId);
    const cargaId = Number(nota.carga_id ?? detalheSolicitacaoMdfe.carga_id);
    if (removerDaCarga && cargaId) {
      await removerNotaCargaLogistica(cargaId, notaId);
    }
    const notas = Array.isArray(atualizado.notas_selecionadas) ? atualizado.notas_selecionadas : [];
    setDetalheSolicitacaoMdfe({ ...detalheSolicitacaoMdfe, ...atualizado, notas });
    if (detalhe?.id) setDetalhe(await obterCargaLogistica(Number(detalhe.id)));
    await carregar();
    setMensagem(removerDaCarga ? 'Nota removida do MDF-e e da carga. Transmita novamente o manifesto.' : 'Nota removida do MDF-e. Transmita novamente o manifesto.');
  }

  async function encerrarMdfesSelecionados() {
    const selecionados = mdfesParaEncerrar.filter((mdfe) => mdfesSelecionadosEncerrar.includes(Number(mdfe.id)));
    if (!selecionados.length) {
      setErro('Selecione ao menos um MDF-e para encerrar.');
      return;
    }
    if (!window.confirm(`Encerrar ${selecionados.length} MDF-e selecionado(s)?`)) return;
    setCarregando(true);
    const falhas: string[] = [];
    let encerrados = 0;
    try {
      for (const mdfe of selecionados) {
        try {
          await encerrarSolicitacaoMdfeLogistica(Number(mdfe.id), 'MDF-e Encerrado em lote');
          encerrados += 1;
        } catch (error) {
          falhas.push(`MDF-e ${String(mdfe.numero_mdfe ?? mdfe.id)}: ${error instanceof Error ? error.message : 'falha ao encerrar'}`);
        }
      }
      setMdfesSelecionadosEncerrar([]);
      if (detalhe?.id) setDetalhe(await obterCargaLogistica(Number(detalhe.id)));
      await carregar();
      if (falhas.length) {
        setErro(`${encerrados} MDF-e(s) encerrado(s). Falha em ${falhas.length}: ${falhas.join(' | ')}`);
      } else {
        setMensagem(`${encerrados} MDF-e(s) encerrado(s) com sucesso.`);
      }
    } finally {
      setCarregando(false);
    }
  }

  async function abrirDamdfe(solicitacao: RegistroGenerico) {
    const status = maiusculo(solicitacao.status_transmissao || solicitacao.situacao);
    if (status.includes('REJEIT') || status.includes('ERRO')) {
      setErro(`Nao e permitido imprimir MDF-e rejeitado ou com erro. Motivo: ${String(solicitacao.mensagem_transmissao ?? 'verifique a rejeicao na aba MDF-e.')}`);
      return;
    }
    const janela = window.open('', '_blank', 'width=1120,height=860');
    if (!janela) {
      setErro('Nao foi possivel abrir a janela de impressao do DAMDFE. Verifique o bloqueador de pop-up do navegador.');
      return;
    }
    try {
      janela.document.write(await obterDamdfeHtmlLogistica(Number(solicitacao.id)));
      janela.document.close();
    } catch (error) {
      janela.close();
      setErro(error instanceof Error ? error.message : 'Falha ao abrir DAMDFE.');
    }
  }

  async function imprimirTodosDamdfe() {
    const solicitacoes = (detalhe?.solicitacoes ?? []).filter((solicitacao: RegistroGenerico) => {
      const status = maiusculo(solicitacao.status_transmissao || solicitacao.situacao);
      return !status.includes('CANCEL') && !status.includes('ENCERR') && !status.includes('FISCALIZACAO') && !status.includes('REJEIT') && !status.includes('ERRO');
    });
    if (!solicitacoes.length) {
      setErro('Nao ha MDF-e apto para impressao. Documentos cancelados, encerrados, com passagem fiscal, rejeitados ou com erro nao entram na impressao.');
      return;
    }
    const janela = window.open('', '_blank', 'width=1120,height=860');
    if (!janela) {
      setErro('Nao foi possivel abrir a janela de impressao dos DAMDFE. Verifique o bloqueador de pop-up do navegador.');
      return;
    }
    janela.document.write('<!doctype html><html><head><meta charset="utf-8"><title>DAMDFE da carga</title></head><body>Preparando impressao...</body></html>');
    janela.document.close();
    try {
      const paginas = await Promise.all(solicitacoes.map((solicitacao: RegistroGenerico) => obterDamdfeHtmlLogistica(Number(solicitacao.id))));
      const estilo = paginas[0]?.match(/<style>[\s\S]*?<\/style>/i)?.[0] ?? '';
      const conteudos = paginas.map((html) => html.match(/<main class="damdfePagina">[\s\S]*?<\/main>/i)?.[0] ?? '').filter(Boolean).join('');
      janela.document.open();
      janela.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>DAMDFE da carga</title>${estilo}</head><body><button class="printBtn" onclick="print()">Imprimir</button>${conteudos}<script>setTimeout(() => window.print(), 300);</script></body></html>`);
      janela.document.close();
    } catch (error) {
      janela.close();
      setErro(error instanceof Error ? error.message : 'Falha ao preparar impressao dos MDF-e.');
    }
  }

  function fecharAvisoCarga(tipo: 'mensagem' | 'erro') {
    if (tipo === 'mensagem') setMensagem('');
    else setErro('');
    if (scanner) {
      setLeitura('');
      setMensagemLeitura('');
      setNotaLida(null);
      setTimeout(() => leituraRef.current?.focus(), 80);
    }
  }

  const [tiposTransportadora,TT]=useState<RegistroGenerico[]>([]),[confirmarExpedicaoTransportadora,CET]=useState(false);
  useEffect(()=>{void requisitarWms<RegistroGenerico[]>('cargas/tipos-transportadora').then(TT).catch(()=>{});},[]);
  const [salvandoTipoCarga,setSalvandoTipoCarga]=useState(false);const travaTipoCarga=useRef(false);
  async function marcarCargaTransportadora(marcada:boolean){
    if(!detalhe?.id||travaTipoCarga.current)return;travaTipoCarga.current=true;setSalvandoTipoCarga(true);
    try{await salvarCargaLogistica({id:Number(detalhe.id),carga_transportadora:marcada});setDetalhe(await obterCargaLogistica(Number(detalhe.id)));setMensagem(marcada?'Carga da transportadora: EDI obrigatório para todas as notas; MDF-e dispensado na finalização.':'Carga própria: validação de MDF-e restaurada.');}
    catch(e){setErro(e instanceof Error?e.message:'Não foi possível salvar o tipo da carga.');}finally{travaTipoCarga.current=false;setSalvandoTipoCarga(false);}
  }

  async function finalizar() {
    if (!detalhe?.id) return;
    if (pendenciasFinalizacao.length) {
      setErro(pendenciasFinalizacao.join(' '));
      return;
    }
    await finalizarCargaLogistica(Number(detalhe.id));
    setMensagem('Carga finalizada.');
    setDetalhe(await obterCargaLogistica(Number(detalhe.id)));
    await carregar();
  }

  async function reabrir() {
    if (!detalhe?.id || !reabertura.trim()) return;
    await reabrirCargaLogistica(Number(detalhe.id), reabertura);
    setModalReabertura(false);
    setReabertura('');
    setMensagem('Carga reaberta.');
    setDetalhe(await obterCargaLogistica(Number(detalhe.id)));
    await carregar();
  }

  async function confirmarExclusao() {
    if (!excluirLinha?.id) return;
    if (excluirLinha.tipo === 'nota') {
      try {
        await removerNotaCargaLogistica(Number(detalhe?.id), Number(excluirLinha.nota_id));
        setDetalhe(await obterCargaLogistica(Number(detalhe?.id)));
      } catch (error) {
        const mensagemConfirmacao = mensagemConfirmacaoMdfe(error);
        if (mensagemConfirmacao) {
          const notaParaRemover = excluirLinha;
          setExcluirLinha(null);
          setConfirmacaoMdfe({
            mensagem: mensagemConfirmacao,
            aoConfirmar: async () => {
              await removerNotaCargaLogistica(Number(detalhe?.id), Number(notaParaRemover.nota_id), { cancelar_mdfe_existente: true });
              setExcluirLinha(null);
              setDetalhe(await obterCargaLogistica(Number(detalhe?.id)));
              await carregar();
            }
          });
          return;
        }
        throw error;
      }
    } else {
      await excluirCargaLogistica(Number(excluirLinha.id));
      if (Number(detalhe?.id) === Number(excluirLinha.id)) setDetalhe(null);
    }
    setExcluirLinha(null);
    await carregar();
  }

  async function romaneio() {
    if (!detalhe?.id) return;
    imprimirRomaneio(await obterRomaneioLogistica(Number(detalhe.id)), empresaAtiva);
  }

  async function alocarNotaPendente(evento: FormEvent) {
    evento.preventDefault();
    if (!notaParaAlocar || !cargaDestinoId) {
      setErro('Selecione uma carga em aberto para alocar a nota.');
      return;
    }
    await adicionarNotaCargaLogistica(Number(cargaDestinoId), { chave_acesso: String(notaParaAlocar.chave_acesso ?? notaParaAlocar.numero ?? '') });
    setMensagem(`Nota ${String(notaParaAlocar.numero ?? '')} adicionada na carga selecionada.`);
    setNotaParaAlocar(null);
    setCargaDestinoId('');
    await carregarPendentes();
  }

  const camposCarga: CampoFormulario[] = [
    { nome: 'data_carga', rotulo: 'Data', tipo: 'date' },
    { nome: 'descricao', rotulo: 'Descricao da carga' },
    { nome: 'previsao_saida', rotulo: 'Previsao de Saida', tipo: 'date' },
    ...(formulario.carga_transportadora?[{nome:'tipo_veiculo_transportadora_id',rotulo:'Veículo Transportadora',tipo:'select' as const,opcoes:tiposTransportadora,texto:'descricao'}]:[{ nome: 'veiculo_id', rotulo: 'Veículo próprio', tipo: 'select' as const, opcoes: veiculos, texto: 'placa' },{ nome: 'motorista_id', rotulo: 'Motorista', tipo: 'select' as const, opcoes: motoristas, texto: 'nome' }]),
    { nome: 'observacao', rotulo: 'Observacao', tipo: 'textarea', largura: 'total' }
  ];

  const pendenciasFinalizacao = detalhe ? (Array.isArray(detalhe.pendencias_finalizacao) ? detalhe.pendencias_finalizacao.map(String) : []) : [];
  const totalNotasDetalhe = Array.isArray(detalhe?.notas) ? detalhe.notas.length : 0;
  const podeGerarMdfe = Number(detalhe?.quantidade_notas_elegiveis_mdfe ?? 0) > 0;
  const podeReabrir = Boolean(detalhe?.encerrada) && usuarioPodeLogistica(usuario, ['LOGISTICA_ALTERAR']);

  return (
    <section className="logisticaPainel">
      <div className="logisticaHero logisticaHeroCargas">
        <div><span>Central de expedição</span><h2>Operação de cargas</h2><p>Monte cargas, leia notas e gere MDF-e, EDIs e DANFEs.</p></div>
        <div className="logisticaHeroTruck"><Truck size={84}/></div>
        <div className="logisticaHeroAcoes"><button type="button" className="primary" onClick={()=>abrirEditor()}><Plus size={16}/>Incluir carga</button><button type="button" className="ghost logisticaAnaliseBtn" onClick={()=>AVA(true)}><Gauge size={16}/>Analisar Veículos</button></div>
      </div>
      <div className="logisticaAbas" role="tablist" aria-label="Cargas">
        <button type="button" className={aba === 'abertas' ? 'ativo' : ''} onClick={() => trocarAba('abertas')}>
          <Truck size={16} />
          <span>Em aberto</span>
          <strong>{indicadores.abertas}</strong>
        </button>
        <button type="button" className={aba === 'finalizadas' ? 'ativo' : ''} onClick={() => trocarAba('finalizadas')}>
          <CheckCircle2 size={16} />
          <span>Finalizadas</span>
          <strong>{indicadores.finalizadas}</strong>
        </button>
        <button type="button" className={aba === 'pendentes' ? 'ativo' : ''} onClick={() => trocarAba('pendentes')}>
          <FileCode2 size={16} />
          <span>Notas pendentes</span>
          <strong>{notasPendentes.length}</strong>
        </button>
        <button type="button" className={aba === 'vinculadas' ? 'ativo' : ''} onClick={() => trocarAba('vinculadas')}>
          <FileCode2 size={16} />
          <span>Notas com Carga / MDF-e</span>
          <strong>{notasVinculadas.length}</strong>
        </button>
        <button type="button" className={aba === 'encerrar' ? 'ativo' : ''} onClick={() => trocarAba('encerrar')}>
          <FileCode2 size={16} />
          <span>MDF-e para Encerrar</span>
          <strong>{mdfesParaEncerrar.length}</strong>
        </button>
        <button type="button" className={aba === 'edi' ? 'ativo' : ''} onClick={() => trocarAba('edi')}>
          <FileCode2 size={16} />
          <span>EDI Transportadora</span>
          <strong>{edisTransportadora.length}</strong>
        </button>
      </div>
      {aba === 'abertas' && (
        <div className="metrics pimMetrics frotaMetrics logisticaMetrics">
          <article><span>Abertas</span><strong>{indicadores.abertas}</strong></article>
          <article><span>Notas</span><strong>{indicadores.notas}</strong></article>
          <article><span>Peso</span><strong>{numero(indicadores.peso, 2)}</strong></article>
          <article><span>Valor</span><strong>{moeda(indicadores.valor)}</strong></article>
        </div>
      )}
      {carregando && <div className="logisticaGauge"><Gauge size={18} className="pimGirando" />Atualizando cargas...</div>}
      {aba === 'abertas' && (
        <section className="logisticaOperacaoAberta">
          <div className="logisticaOperacaoTopo">
            <div><span>Fila viva</span><h3>Cargas em aberto e edicao</h3><small>Sem filtro aqui: a tela mostra direto o que precisa de acao.</small></div>
            <button type="button" className="ghost" onClick={() => carregarAbertas().catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao atualizar.'))}><RefreshCw size={15} />Atualizar</button>
          </div>
          <div className="logisticaCardsGrid">
            {cargasAbertas.map((carga) => (
              <article className="logisticaCargaCard" key={String(carga.id)}>
                <div className="logisticaCardMapa"><Truck size={34} /><span /><b>{String(carga.ufs_destino ?? 'Destino pendente')}</b></div>
                <header><div><strong>{String(carga.descricao ?? `Carga ${String(carga.numero_carga)}`)}</strong><small>Carga {String(carga.numero_carga)} - {dataBr(carga.data_carga)}{carga.usuario_montagem ? ` - montada por ${String(carga.usuario_montagem)}` : ''}</small></div><Chip tipo={String(carga.status_mdfe_operacional ?? carga.status_consolidado).includes('rejeicao') || String(carga.status_mdfe_operacional ?? carga.status_consolidado).includes('Erro') ? 'perigo' : String(carga.status_mdfe_operacional ?? '').includes('pendente') ? 'alerta' : 'info'}>{String(carga.status_mdfe_operacional ?? carga.status_consolidado ?? '-')}</Chip></header>
                <div className="logisticaRota"><span>{String(carga.placa ?? 'Sem placa')}</span><b>{String(carga.motorista_nome ?? 'Motorista nao definido')}</b></div>
                <div className="logisticaMiniMetricas"><article><small>Notas</small><strong>{numero(carga.quantidade_notas)}</strong></article><article><small>MDF-es</small><strong>{numero(carga.quantidade_solicitacoes)}</strong></article><article><small>Peso</small><strong>{numero(carga.peso_total, 1)}</strong></article><article><small>Cubagem</small><strong>{numero(carga.cubagem_total, 3)}</strong></article><article><small>Valor</small><strong>{moeda(carga.valor_total)}</strong></article></div>
                <footer><button type="button" className="primary" onClick={() => abrirDetalhe(carga)}><Search size={14} />Abrir</button><button type="button" className="ghost" onClick={() => abrirEditor(carga)}><Pencil size={14} />Alterar</button><button type="button" className="danger" onClick={() => setExcluirLinha(carga)}><Trash2 size={14} />Excluir</button></footer>
              </article>
            ))}
            {!carregando && !cargasAbertas.length && <div className="estadoVazio logisticaVazioPremium"><Truck size={44} /><strong>Nenhuma carga aberta agora.</strong><span>Quando incluir uma carga, ela aparece aqui como card operacional.</span></div>}
          </div>
        </section>
      )}
      {aba === 'finalizadas' && (
        <section className="painelTabela logisticaHistorico">
          <div className="pimGridTopo logisticaGridTopo">
            <div><span>Historico</span><h3>Cargas finalizadas</h3><small>Use filtros para consultar cargas encerradas, conferencias e notas vinculadas.</small></div>
            <div className="pimGridAcoes"><button type="button" className="ghost" disabled={!finalizadasConsultadas || carregando} onClick={() => carregarFinalizadas().catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao atualizar.'))}><RefreshCw size={15} />Atualizar</button></div>
          </div>
          <div className="formCadastro logisticaFiltros">
            <label>Busca<input value={String(filtrosFinalizadas.busca ?? '')} onChange={(e) => setFiltrosFinalizadas({ ...filtrosFinalizadas, busca: e.target.value })} /></label>
            <label>Data inicial carga<input type="date" value={String(filtrosFinalizadas.data_carga_inicial ?? '')} onChange={(e) => setFiltrosFinalizadas({ ...filtrosFinalizadas, data_carga_inicial: e.target.value })} /></label>
            <label>Data final carga<input type="date" value={String(filtrosFinalizadas.data_carga_final ?? '')} onChange={(e) => setFiltrosFinalizadas({ ...filtrosFinalizadas, data_carga_final: e.target.value })} /></label>
            <label>Placa<input value={String(filtrosFinalizadas.placa ?? '')} onChange={(e) => setFiltrosFinalizadas({ ...filtrosFinalizadas, placa: e.target.value })} /></label>
            <label>Motorista<input value={String(filtrosFinalizadas.motorista ?? '')} onChange={(e) => setFiltrosFinalizadas({ ...filtrosFinalizadas, motorista: e.target.value })} /></label>
            <label>Nota<input value={String(filtrosFinalizadas.nota ?? '')} onChange={(e) => setFiltrosFinalizadas({ ...filtrosFinalizadas, nota: e.target.value })} /></label>
            <button type="button" className="primary" disabled={carregando} onClick={() => carregarFinalizadas(filtrosFinalizadas, true).catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao filtrar.'))}>Filtrar</button>
          </div>
          {finalizadasConsultadas?<TabelaLogistica titulo="Resultado" subtitulo="Lista das cargas finalizadas." linhas={cargasFinalizadas} carregando={carregando} colunas={[{ chave: 'numero_carga', titulo: 'Carga' }, { chave: 'descricao', titulo: 'Descricao' }, { chave: 'data_carga', titulo: 'Data', render: (l) => dataBr(l.data_carga) }, { chave: 'placa', titulo: 'Veiculo' }, { chave: 'motorista_nome', titulo: 'Motorista' }, { chave: 'quantidade_notas', titulo: 'Notas' }, { chave: 'peso_total', titulo: 'Peso (kg)', render: (l) => numero(l.peso_total, 2) }, { chave: 'cubagem_total', titulo: 'Cubagem (m³)', render: (l) => numero(l.cubagem_total, 3) }, { chave: 'quantidade_solicitacoes', titulo: 'MDF-es' }, { chave: 'edis_carga', titulo: 'EDI', render: (l) => l.edis_carga ? <button type="button" className="ghost logisticaLinkTabela" onClick={() => abrirEdisPorCarga(l.id)}>{String(l.edis_carga)}</button> : '-' }, { chave: 'valor_total', titulo: 'Valor', render: (l) => moeda(l.valor_total) }, { chave: 'status_consolidado', titulo: 'Status', render: () => <Chip tipo="sucesso">Finalizada</Chip> }]} acoes={(carga) => <><button type="button" className="ghost" onClick={() => abrirDetalhe(carga)}>Visualizar</button><button type="button" className="ghost" onClick={() => abrirEditor(carga)}>Alterar</button></>} />:<div className="estadoVazio" role="status"><Search size={28}/><strong>Consulte as cargas finalizadas</strong><span>Informe os filtros e clique em Filtrar para mostrar os resultados.</span></div>}
        </section>
      )}
      {aba === 'pendentes' && (
        <section className="painelTabela logisticaHistorico">
          <div className="pimGridTopo logisticaGridTopo">
            <div><span>Alocacao</span><h3>Notas pendentes de alocacao</h3><small>NF-es ainda nao vinculadas em nenhuma carga. Por padrao, consulta os ultimos 7 dias.</small></div>
            <div className="pimGridAcoes"><button type="button" className="ghost" onClick={() => carregarPendentes().catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao atualizar.'))}><RefreshCw size={15} />Atualizar</button></div>
          </div>
          <div className="formCadastro logisticaFiltros logisticaFiltrosPendentes">
            <label>Cliente<input value={String(filtrosPendentes.cliente ?? '')} onChange={(e) => setFiltrosPendentes({ ...filtrosPendentes, cliente: e.target.value })} /></label>
            <label>Nota<input value={String(filtrosPendentes.nota ?? '')} onChange={(e) => setFiltrosPendentes({ ...filtrosPendentes, nota: e.target.value })} /></label>
            <label>Cidade<input value={String(filtrosPendentes.cidade ?? '')} onChange={(e) => setFiltrosPendentes({ ...filtrosPendentes, cidade: e.target.value })} /></label>
            <label>UF<input value={String(filtrosPendentes.uf_destino ?? '')} maxLength={2} onChange={(e) => setFiltrosPendentes({ ...filtrosPendentes, uf_destino: e.target.value.toUpperCase() })} /></label>
            <label>Data inicial<input type="date" value={String(filtrosPendentes.data_inicial ?? '')} onChange={(e) => setFiltrosPendentes({ ...filtrosPendentes, data_inicial: e.target.value })} /></label>
            <label>Data final<input type="date" value={String(filtrosPendentes.data_final ?? '')} onChange={(e) => setFiltrosPendentes({ ...filtrosPendentes, data_final: e.target.value })} /></label>
            <button type="button" className="primary" onClick={() => carregarPendentes().catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao filtrar notas.'))}>Filtrar</button>
          </div>
          <TabelaLogistica
            titulo="Notas pendentes"
            subtitulo="Selecione uma nota para adicionar a uma carga em aberto."
            linhas={notasPendentes}
            carregando={carregando}
            colunas={[
              { chave: 'numero', titulo: 'NF', render: (l) => <button type="button" className="ghost logisticaLinkTabela" title="Ver produtos da nota" onClick={() => abrirProdutosNota(l)}>{String(l.numero ?? '-')}</button> },
              { chave: 'chave_acesso', titulo: 'Chave', render: (l) => <TextoCopiavel valor={l.chave_acesso} pequeno /> },
              { chave: 'nome_cliente', titulo: 'Cliente' },
              { chave: 'situacao_documento', titulo: 'Situacao', render: (l) => <Chip tipo={tipoChipSituacaoNota(l.situacao_documento)}>{String(l.situacao_documento ?? '-')}</Chip> },
              { chave: 'cidade_destino', titulo: 'Cidade' },
              { chave: 'uf_destino', titulo: 'UF' },
              { chave: 'data_emissao', titulo: 'Emissao', render: (l) => dataBr(l.data_emissao) },
              { chave: 'edis_nota', titulo: 'EDI', render: (l) => l.edis_nota ? <button type="button" className="ghost logisticaLinkTabela" onClick={() => abrirEdisPorNota(l.id ?? l.nota_id)}>{String(l.edis_nota)}</button> : '-' },
              { chave: 'valor_total', titulo: 'Valor', render: (l) => moeda(l.valor_total) }
            ]}
            acoes={(nota) => <>
              <button type="button" className="primary" onClick={() => { setNotaParaAlocar(nota); setCargaDestinoId(''); }}><Plus size={14} />Adicionar a carga</button>
            </>}
          />
        </section>
      )}
      {aba === 'vinculadas' && (
        <section className="painelTabela logisticaHistorico">
          <div className="pimGridTopo logisticaGridTopo">
            <div><span>Consulta</span><h3>Notas com Carga / MDF-e</h3><small>Mostra somente notas que ja possuem carga ou MDF-e vinculado.</small></div>
            <div className="pimGridAcoes"><button type="button" className="ghost" onClick={() => carregarVinculadas().catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao atualizar.'))}><RefreshCw size={15} />Atualizar</button></div>
          </div>
          <div className="formCadastro logisticaFiltros logisticaFiltrosPendentes">
            <label>Cliente<input value={String(filtrosVinculadas.cliente ?? '')} onChange={(e) => setFiltrosVinculadas({ ...filtrosVinculadas, cliente: e.target.value })} /></label>
            <label>Nota<input value={String(filtrosVinculadas.nota ?? '')} onChange={(e) => setFiltrosVinculadas({ ...filtrosVinculadas, nota: e.target.value })} /></label>
            <label>Cidade<input value={String(filtrosVinculadas.cidade ?? '')} onChange={(e) => setFiltrosVinculadas({ ...filtrosVinculadas, cidade: e.target.value })} /></label>
            <label>UF<input maxLength={2} value={String(filtrosVinculadas.uf_destino ?? '')} onChange={(e) => setFiltrosVinculadas({ ...filtrosVinculadas, uf_destino: e.target.value.toUpperCase() })} /></label>
            <label>Carga<input value={String(filtrosVinculadas.carga ?? '')} onChange={(e) => setFiltrosVinculadas({ ...filtrosVinculadas, carga: e.target.value })} /></label>
            <label>MDF-e<input value={String(filtrosVinculadas.mdfe ?? '')} onChange={(e) => setFiltrosVinculadas({ ...filtrosVinculadas, mdfe: e.target.value })} /></label>
            <label>Data inicial nota<input type="date" value={String(filtrosVinculadas.data_nota_inicial ?? '')} onChange={(e) => setFiltrosVinculadas({ ...filtrosVinculadas, data_nota_inicial: e.target.value })} /></label>
            <label>Data final nota<input type="date" value={String(filtrosVinculadas.data_nota_final ?? '')} onChange={(e) => setFiltrosVinculadas({ ...filtrosVinculadas, data_nota_final: e.target.value })} /></label>
            <label>Data inicial MDF-e<input type="date" value={String(filtrosVinculadas.data_mdfe_inicial ?? '')} onChange={(e) => setFiltrosVinculadas({ ...filtrosVinculadas, data_mdfe_inicial: e.target.value })} /></label>
            <label>Data final MDF-e<input type="date" value={String(filtrosVinculadas.data_mdfe_final ?? '')} onChange={(e) => setFiltrosVinculadas({ ...filtrosVinculadas, data_mdfe_final: e.target.value })} /></label>
            <label>Data inicial carga<input type="date" value={String(filtrosVinculadas.data_carga_inicial ?? '')} onChange={(e) => setFiltrosVinculadas({ ...filtrosVinculadas, data_carga_inicial: e.target.value })} /></label>
            <label>Data final carga<input type="date" value={String(filtrosVinculadas.data_carga_final ?? '')} onChange={(e) => setFiltrosVinculadas({ ...filtrosVinculadas, data_carga_final: e.target.value })} /></label>
            <button type="button" className="primary" onClick={() => carregarVinculadas().catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao filtrar notas.'))}>Filtrar</button>
          </div>
          <TabelaLogistica
            titulo="Notas com Carga / MDF-e"
            subtitulo="Clique no numero da carga ou do MDF-e para ver os detalhes em modal."
            linhas={notasVinculadas}
            carregando={carregando}
            colunas={[
              { chave: 'numero', titulo: 'NF' },
              { chave: 'chave_acesso', titulo: 'Chave NF', render: (l) => <TextoCopiavel valor={l.chave_acesso} pequeno /> },
              { chave: 'nome_cliente', titulo: 'Cliente' },
              { chave: 'cidade_destino', titulo: 'Cidade' },
              { chave: 'uf_destino', titulo: 'UF' },
              { chave: 'data_emissao', titulo: 'Data NF', render: (l) => dataBr(l.data_emissao) },
              { chave: 'valor_total', titulo: 'Valor', render: (l) => moeda(l.valor_total) },
              { chave: 'numero_carga', titulo: 'Carga', render: (l) => l.carga_id ? <button type="button" className="ghost logisticaLinkTabela" onClick={() => abrirCargaConsulta(l.carga_id).catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao abrir carga.'))}>{String(l.numero_carga ?? '-')}</button> : '-' },
              { chave: 'edis_nota', titulo: 'EDI', render: (l) => l.edis_nota ? <button type="button" className="ghost logisticaLinkTabela" onClick={() => abrirEdisPorNota(l.nota_id)}>{String(l.edis_nota)}</button> : '-' },
              { chave: 'data_carga', titulo: 'Data carga', render: (l) => dataBr(l.data_carga) },
              { chave: 'numero_mdfe', titulo: 'MDF-e', render: (l) => l.mdfe_id ? <button type="button" className="ghost logisticaLinkTabela" onClick={() => abrirMdfeConsulta(l.mdfe_id).catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao abrir MDF-e.'))}>{String(l.numero_mdfe ?? '-')}</button> : '-' },
              { chave: 'data_hora_emissao_mdfe', titulo: 'Data MDF-e', render: (l) => dataBr(l.data_hora_emissao_mdfe) },
              { chave: 'situacao_mdfe', titulo: 'Situacao MDF-e', render: (l) => l.mdfe_id ? chipStatusMdfeBanco(l) : '-' },
              { chave: 'eventos_mdfe', titulo: 'Eventos', render: (l) => l.mdfe_id ? <button type="button" className="ghost logisticaLinkTabela" onClick={() => abrirEventosMdfeBanco(l).catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao abrir eventos.'))}>Eventos</button> : '-' },
              { chave: 'buscar_sefaz_mdfe', titulo: '🏛️ SEFAZ', render: (l) => l.mdfe_id ? <button type="button" className="ghost logisticaLinkTabela" disabled={sincronizandoMdfeId === `mdfe-${String(l.mdfe_id)}`} onClick={() => sincronizarMdfeBanco(l).catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao buscar eventos na SEFAZ.'))}>🏛️ Buscar</button> : '-' }
            ]}
          />
        </section>
      )}
      {aba === 'encerrar' && (
        <section className="painelTabela logisticaHistorico">
          <div className="pimGridTopo logisticaGridTopo">
            <div><span>Fiscal</span><h3>MDF-e para Encerrar</h3><small>Mostra MDF-e autorizados com carga finalizada, ainda pendentes de encerramento.</small></div>
            <div className="pimGridAcoes">
              <button type="button" className="ghost" disabled={!mdfesParaEncerrar.length} onClick={alternarTodosMdfesEncerrar}>{mdfesSelecionadosEncerrar.length === mdfesParaEncerrar.length && mdfesParaEncerrar.length ? 'Desmarcar todos' : 'Marcar todos'}</button>
              <button type="button" className="primary" disabled={!mdfesSelecionadosEncerrar.length || carregando} onClick={() => encerrarMdfesSelecionados().catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao encerrar MDF-e em lote.'))}>Encerrar selecionados ({mdfesSelecionadosEncerrar.length})</button>
              <button type="button" className="ghost" onClick={() => carregarMdfesParaEncerrar().catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao atualizar.'))}><RefreshCw size={15} />Atualizar</button>
            </div>
          </div>
          <TabelaLogistica
            titulo="MDF-e para Encerrar"
            subtitulo="Marque um ou mais MDF-e e clique em Encerrar selecionados, ou use as acoes individuais."
            linhas={mdfesParaEncerrar}
            carregando={carregando}
            colunas={[
              { chave: 'selecionar_encerramento', titulo: 'Sel.', render: (l) => <input type="checkbox" checked={mdfesSelecionadosEncerrar.includes(Number(l.id))} onChange={() => alternarMdfeEncerrar(l.id)} /> },
              { chave: 'id', titulo: 'ID' },
              { chave: 'numero_carga', titulo: 'Carga', render: (l) => l.carga_id ? <button type="button" className="ghost logisticaLinkTabela" onClick={() => abrirCargaConsulta(l.carga_id).catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao abrir carga.'))}>{String(l.numero_carga ?? '-')}</button> : 'Sem carga' },
              { chave: 'carga_descricao', titulo: 'Descricao carga' },
              { chave: 'data_carga', titulo: 'Data carga', render: (l) => dataBr(l.data_carga) },
              { chave: 'uf_destino', titulo: 'UF' },
              { chave: 'numero_mdfe', titulo: 'Numero', render: (l) => <button type="button" className="ghost logisticaLinkTabela" onClick={() => abrirSolicitacaoMdfe(l)}>{String(l.numero_mdfe ?? '-')}</button> },
              { chave: 'status_transmissao', titulo: 'Transmissao', render: (l) => chipStatusSolicitacaoMdfe(l) },
              { chave: 'eventos_mdfe', titulo: 'Eventos', render: (l) => <button type="button" className="ghost logisticaLinkTabela" onClick={() => abrirEventosSolicitacaoMdfe(l).catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao abrir eventos.'))}>Eventos</button> },
              { chave: 'buscar_sefaz_mdfe', titulo: '🏛️ SEFAZ', render: (l) => <button type="button" className="ghost logisticaLinkTabela" disabled={sincronizandoMdfeId === `solicitacao-${String(l.id)}`} onClick={() => sincronizarSolicitacaoMdfe(l).catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao buscar eventos na SEFAZ.'))}>🏛️ Buscar</button> },
              { chave: 'quantidade_notas', titulo: 'Notas' },
              { chave: 'peso_total', titulo: 'Peso', render: (l) => numero(l.peso_total, 2) },
              { chave: 'placa', titulo: 'Veiculo' },
              { chave: 'motorista_nome', titulo: 'Motorista' },
              { chave: 'protocolo_autorizacao', titulo: 'Protocolo' }
            ]}
            acoes={(solicitacao) => (
              <>
                <button type="button" className="ghost" onClick={() => abrirDamdfe(solicitacao).catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao abrir DAMDFE.'))}>DAMDFE</button>
                <button type="button" className="danger" onClick={() => cancelarSolicitacaoMdfe(solicitacao).catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao cancelar MDF-e.'))}>Cancelar</button>
                <button type="button" className="ghost" onClick={() => encerrarSolicitacaoMdfe(solicitacao).catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao encerrar MDF-e.'))}>Encerrar</button>
              </>
            )}
          />
        </section>
      )}
      {aba === 'edi' && (
        <section className="painelTabela logisticaHistorico">
          <div className="pimGridTopo logisticaGridTopo">
            <div><span>Transporte</span><h3>EDI Transportadora</h3><small>Selecione cargas finalizadas e gere EDIs separados por transportadora da nota.</small></div>
            <div className="pimGridAcoes">
              <button type="button" className="ghost" onClick={() => carregarEdis().catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao atualizar EDIs.'))}><RefreshCw size={15} />Atualizar</button>
              <button type="button" className="primary" disabled={!cargasSelecionadasEdi.length} onClick={() => gerarEdiTransportadora().catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao gerar EDI.'))}>Gerar EDI</button>
            </div>
          </div>
          <TabelaLogistica
            titulo="Cargas para EDI"
            subtitulo="Marque uma ou mais cargas e clique em Gerar EDI."
            linhas={cargasEdi}
            carregando={carregando}
            colunas={[
              { chave: 'selecionar', titulo: 'Sel.', render: (l) => <input type="checkbox" checked={cargasSelecionadasEdi.includes(Number(l.id))} onChange={() => alternarCargaEdi(l.id)} /> },
              { chave: 'numero_carga', titulo: 'Carga' },
              { chave: 'descricao', titulo: 'Descricao' },
              { chave: 'data_carga', titulo: 'Data', render: (l) => dataBr(l.data_carga) },
              { chave: 'placa', titulo: 'Veiculo' },
              { chave: 'motorista_nome', titulo: 'Motorista' },
              { chave: 'quantidade_notas', titulo: 'Notas' },
              { chave: 'edis_carga', titulo: 'EDI', render: (l) => l.edis_carga ? <button type="button" className="ghost logisticaLinkTabela" onClick={() => abrirEdisPorCarga(l.id)}>{String(l.edis_carga)}</button> : '-' },
              { chave: 'valor_total', titulo: 'Valor', render: (l) => moeda(l.valor_total) }
            ]}
          />
          <form
            className="formCadastro logisticaFiltros"
            onSubmit={(evento) => {
              evento.preventDefault();
              carregarEdis(filtrosEdi).catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao filtrar EDIs.'));
            }}
          >
            <label>EDI<input value={String(filtrosEdi.edi ?? '')} onChange={(e) => setFiltrosEdi({ ...filtrosEdi, edi: e.target.value })} placeholder="Numero do EDI" /></label>
            <label>Transportadora
              <select value={String(filtrosEdi.transportadora_id ?? '')} onChange={(e) => setFiltrosEdi({ ...filtrosEdi, transportadora_id: e.target.value, transportadora: '' })}>
                <option value="">Todas</option>
                {transportadoras.map((transportadora) => <option key={String(transportadora.id)} value={String(transportadora.id)}>{String(transportadora.nome_fantasia ?? transportadora.razao_social ?? transportadora.codigo_interno)}</option>)}
              </select>
            </label>
            <label>Transportadora texto<input value={String(filtrosEdi.transportadora ?? '')} onChange={(e) => setFiltrosEdi({ ...filtrosEdi, transportadora: e.target.value, transportadora_id: '' })} placeholder="Nome da transportadora" /></label>
            <label>Nota<input value={String(filtrosEdi.nota ?? '')} onChange={(e) => setFiltrosEdi({ ...filtrosEdi, nota: e.target.value })} placeholder="NF, chave ou pedido" /></label>
            <label>Carga<input value={String(filtrosEdi.carga ?? '')} onChange={(e) => setFiltrosEdi({ ...filtrosEdi, carga: e.target.value })} placeholder="Numero ou descricao" /></label>
            <label>Data inicial<input type="date" value={String(filtrosEdi.data_inicial ?? '')} onChange={(e) => setFiltrosEdi({ ...filtrosEdi, data_inicial: e.target.value })} /></label>
            <label>Data final<input type="date" value={String(filtrosEdi.data_final ?? '')} onChange={(e) => setFiltrosEdi({ ...filtrosEdi, data_final: e.target.value })} /></label>
            <button type="submit" className="primary">Filtrar</button>
            <button type="button" className="ghost" onClick={() => { const vazio = { edi: '', transportadora_id: '', transportadora: '', nota: '', carga: '', data_inicial: '', data_final: '' }; setFiltrosEdi(vazio); carregarEdis(vazio).catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao limpar filtros.')); }}>Limpar</button>
          </form>
          <TabelaLogistica
            titulo="EDIs gerados"
            subtitulo="Filtre por EDI, transportadora, data, nota ou carga. Clique no numero para ver as notas ou imprimir o documento."
            linhas={edisTransportadora}
            carregando={carregando}
            colunas={[
              { chave: 'codigo_edi', titulo: 'EDI', render: (l) => <button type="button" className="ghost logisticaLinkTabela" onClick={() => abrirEdi(l.id)}>{String(l.codigo_edi ?? '-')}</button> },
              { chave: 'transportadora_exibicao', titulo: 'Transportadora' },
              { chave: 'cargas', titulo: 'Cargas' },
              { chave: 'quantidade_notas', titulo: 'Notas' },
              { chave: 'valor_total', titulo: 'Valor', render: (l) => moeda(l.valor_total) },
              { chave: 'quantidade_volumes', titulo: 'Volumes', render: (l) => numero(l.quantidade_volumes, 2) },
              { chave: 'peso_total', titulo: 'Peso', render: (l) => numero(l.peso_total, 2) },
              { chave: 'cubagem_total', titulo: 'MT3', render: (l) => numero(l.cubagem_total, 3) },
              { chave: 'criado_em', titulo: 'Criado em', render: (l) => dataHoraBr(l.criado_em) }
            ]}
            acoes={(edi) => <><button type="button" className="ghost" onClick={() => imprimirEdi(edi)}><Printer size={14} />Imprimir</button><button type="button" className="ghost" disabled={gerandoPdfEdi} onClick={()=>void abrirPdfEdi(edi)}><FileText size={14}/>PDF</button><button type="button" className="danger" onClick={() => excluirEdi(edi).catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao excluir EDI.'))}><Trash2 size={14} />Excluir</button></>}
          />
        </section>
      )}
      <ModalLogistica aberto={editor} titulo={formulario.id ? 'Alterar carga' : 'Incluir carga'} aoFechar={()=>{setEditor(false);CET(false);}}>
        <div className="cargaOpcaoTransportadora"><label><input type="checkbox" checked={Boolean(formulario.carga_transportadora)} onChange={e=>{if(e.target.checked)CET(true);else setFormulario(f=>({...f,carga_transportadora:false,tipo_veiculo_transportadora_id:null}));}}/>Carga da transportadora</label></div>
        <FormularioModal campos={camposCarga} formulario={formulario} setFormulario={setFormulario} aoAlterarCampo={alterarCampoCarga} aoSalvar={(evento) => salvar(evento).catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao salvar.'))} textoSalvar="Salvar carga" />
      </ModalLogistica>
      <ModalLogistica aberto={Boolean(detalhe)} titulo={String(detalhe?.descricao ?? `Carga ${String(detalhe?.numero_carga ?? '')}`)} subtitulo={`Carga ${String(detalhe?.numero_carga ?? '')} - ${String(detalhe?.placa ?? '-')} - ${String(detalhe?.motorista_nome ?? '-')}`} telaCheia aoFechar={() => { setDetalhe(null); setEdisDetalheCarga([]); }}>
        {detalhe && <div className="logisticaDetalheCarga">
          <div className="rodapeAcoes logisticaAcoesDetalhe"><button type="button" className="ghost" onClick={()=>abrirDanfesCarga(detalhe)}><Printer size={15}/>Gerar DANFEs</button>{!detalhe.encerrada&&<button type="button" className="primary" disabled={gerandoMdfe||salvandoTipoCarga||!totalNotasDetalhe} onClick={()=>void gerarMdfe().catch(e=>setErro(e instanceof Error?e.message:'Falha ao preparar MDF-e.'))}><FileCode2 size={15}/>{gerandoMdfe?'Gerando MDF-e…':'Gerar MDF-e'}</button>}{usuarioPodeLogistica(usuario,['LOGISTICA_ALTERAR'])&&<button type="button" className="ghost" disabled={gerandoEdi||!(detalhe.notas??[]).length} onClick={()=>setConfirmarEdiCarga(detalhe)}><FileCode2 size={15}/>{gerandoEdi?'Gerando EDI…':'Gerar EDI'}</button>}{!detalhe.encerrada && <button type="button" className="primary" onClick={() => setScanner(true)}><Barcode size={15} />Ler codigo de barras</button>}{!detalhe.encerrada && <button type="button" className="ghost" disabled={salvandoTipoCarga} onClick={() => finalizar().catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao finalizar.'))}>Finalizar</button>}{podeReabrir && <button type="button" className="ghost" onClick={() => setModalReabertura(true)}>Reabrir</button>}{totalNotasDetalhe > 0 && <button type="button" className="ghost" onClick={romaneio}><Printer size={15} />Conferência</button>}{(detalhe.solicitacoes ?? []).length > 0 && <button type="button" className="ghost" onClick={() => imprimirTodosDamdfe().catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao imprimir MDF-e.'))}><Printer size={15} />Imprimir todos MDF-e</button>}</div>
          <div className="logisticaAbas logisticaAbasDetalhe" role="tablist" aria-label="Detalhe da carga">
            <button type="button" className={abaDetalhe === 'notas' ? 'ativo' : ''} onClick={() => setAbaDetalhe('notas')}><FileCode2 size={16} /><span>Notas da carga</span><strong>{(detalhe.notas ?? []).length}</strong></button>
            <button type="button" className={abaDetalhe === 'mdfe' ? 'ativo' : ''} onClick={() => setAbaDetalhe('mdfe')}><FileCode2 size={16} /><span>MDF-e gerados</span><strong>{(detalhe.solicitacoes ?? []).length}</strong></button>
            <button type="button" className={abaDetalhe === 'edi' ? 'ativo' : ''} onClick={() => setAbaDetalhe('edi')}><FileCode2 size={16} /><span>EDI</span><strong>{edisDetalheCarga.length}</strong></button>
          </div>
          {abaDetalhe === 'notas' && <TabelaLogistica titulo="Notas da carga" subtitulo="Notas vinculadas por leitura. Clique no numero da NF para ver os produtos." linhas={detalhe.notas ?? []} colunas={[{ chave: 'numero', titulo: 'NF', render: (l) => <button type="button" className="ghost logisticaLinkTabela" title="Ver produtos da nota" onClick={() => abrirProdutosNota(l)}>{String(l.numero ?? '-')}</button> }, { chave: 'nome_cliente', titulo: 'Cliente' }, { chave: 'transportadora_exibicao', titulo: 'Transportadora', render: (l) => String(l.transportadora_exibicao ?? l.transportadora_nome ?? '-') }, { chave: 'uf_destino', titulo: 'UF' }, { chave: 'valor_total', titulo: 'Valor', render: (l) => moeda(l.valor_total) }, { chave: 'peso_total', titulo: 'Peso', render: (l) => numero(l.peso_total, 2) }, { chave: 'cubagem_total', titulo: 'Cubagem', render: (l) => numero(l.cubagem_total, 3) }, { chave: 'edis_nota', titulo: 'EDI', render: (l) => l.edis_nota ? <button type="button" className="ghost logisticaLinkTabela" onClick={() => abrirEdisPorNota(l.nota_id)}>{String(l.edis_nota)}</button> : '-' }, { chave: 'apta_mdfe', titulo: 'MDF-e', render: (l) => chipAptidaoMdfe(l) }]} acoes={(nota) => nota.bloqueada ? <Chip tipo="perigo">Removida</Chip> : <button type="button" className="danger" onClick={() => setExcluirLinha({ ...nota, tipo: 'nota' })}>Excluir</button>} />}
          {abaDetalhe === 'mdfe' && <TabelaLogistica titulo="MDF-e gerados" subtitulo="Documentos gerados para esta carga. Transmita ou imprima o documento existente, sem gerar duplicidade." linhas={detalhe.solicitacoes ?? []} colunas={[{ chave: 'id', titulo: 'ID' }, { chave: 'uf_destino', titulo: 'UF' }, { chave: 'numero_mdfe', titulo: 'Numero', render: (l) => <button type="button" className="ghost logisticaLinkTabela" onClick={() => abrirSolicitacaoMdfe(l)}>{String(l.numero_mdfe ?? '-')}</button> }, { chave: 'status_transmissao', titulo: 'Transmissao', render: (l) => chipStatusSolicitacaoMdfe(l) }, { chave: 'eventos_mdfe', titulo: 'Eventos', render: (l) => <button type="button" className="ghost logisticaLinkTabela" onClick={() => abrirEventosSolicitacaoMdfe(l).catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao abrir eventos.'))}>Eventos</button> }, { chave: 'buscar_sefaz_mdfe', titulo: '🏛️ SEFAZ', render: (l) => <button type="button" className="ghost logisticaLinkTabela" disabled={sincronizandoMdfeId === `solicitacao-${String(l.id)}`} onClick={() => sincronizarSolicitacaoMdfe(l).catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao buscar eventos na SEFAZ.'))}>🏛️ Buscar</button> }, { chave: 'liberado_erp', titulo: 'ERP', render: (l) => l.liberado_erp ? 'Liberado' : 'Bloqueado' }, { chave: 'enviado_erp', titulo: 'Integrado Decis', render: (l) => <Chip tipo={l.enviado_erp ? 'sucesso' : 'alerta'}>{l.enviado_erp ? 'Sim' : 'Não'}</Chip> }, { chave: 'mensagem_transmissao', titulo: 'Mensagem' }]} acoes={(solicitacao) => {
            const status = maiusculo(solicitacao.status_transmissao || solicitacao.situacao);
            const encerradoOuCancelado = status.includes('ENCERRADO') || status.includes('CANCEL');
            return <><button type="button" className="ghost" onClick={() => abrirDamdfe(solicitacao).catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao abrir DAMDFE.'))}>DAMDFE</button>{['HOMOLOGACAO', 'PRODUCAO'].includes(String(solicitacao.ambiente_transmissao)) && !encerradoOuCancelado && status !== 'AUTORIZADO' && !status.includes('FISCALIZACAO') && <button type="button" className="primary" onClick={() => transmitirSolicitacaoMdfe(solicitacao).catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao transmitir MDF-e.'))}>Transmitir</button>}{!encerradoOuCancelado && <button type="button" className="danger" onClick={() => cancelarSolicitacaoMdfe(solicitacao).catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao cancelar MDF-e.'))}>Cancelar</button>}{(status.includes('AUTORIZADO') || status.includes('FISCALIZACAO')) && !encerradoOuCancelado && <button type="button" className="ghost" onClick={() => encerrarSolicitacaoMdfe(solicitacao).catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao encerrar MDF-e.'))}>Encerrar</button>}</>;
          }} />}
          {abaDetalhe === 'edi' && <TabelaLogistica titulo="EDIs da carga" subtitulo="EDIs de transportadora vinculados as notas desta carga." linhas={edisDetalheCarga} colunas={[{ chave: 'codigo_edi', titulo: 'EDI', render: (l) => <button type="button" className="ghost logisticaLinkTabela" onClick={() => abrirEdi(l.id)}>{String(l.codigo_edi ?? '-')}</button> }, { chave: 'transportadora_exibicao', titulo: 'Transportadora' }, { chave: 'quantidade_notas', titulo: 'Notas' }, { chave: 'valor_total', titulo: 'Valor', render: (l) => moeda(l.valor_total) }, { chave: 'criado_em', titulo: 'Criado em', render: (l) => dataHoraBr(l.criado_em) }]} acoes={(edi) => <><button type="button" className="ghost" onClick={() => imprimirEdi(edi)}><Printer size={14} />Imprimir</button><button type="button" className="ghost" disabled={gerandoPdfEdi} onClick={()=>void abrirPdfEdi(edi)}><FileText size={14}/>PDF</button><button type="button" className="danger" onClick={() => excluirEdi(edi).catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao excluir EDI.'))}><Trash2 size={14} />Excluir</button></>} />}
        </div>}
      </ModalLogistica>
      <ModalLogistica aberto={Boolean(detalheSolicitacaoMdfe)} titulo={`MDF-e ${String(detalheSolicitacaoMdfe?.numero_mdfe ?? '')}`} subtitulo={`UF ${String(detalheSolicitacaoMdfe?.uf_destino ?? '-')} - ${String(detalheSolicitacaoMdfe?.status_transmissao ?? detalheSolicitacaoMdfe?.situacao ?? '-')}`} telaCheia aoFechar={() => setDetalheSolicitacaoMdfe(null)}>
        {detalheSolicitacaoMdfe && <div className="logisticaDetalheCarga">
          <div className="rodapeAcoes logisticaAcoesDetalhe">
            <button type="button" className="ghost" onClick={() => abrirEventosSolicitacaoMdfe(detalheSolicitacaoMdfe).catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao abrir eventos.'))}>Eventos</button>
            <button type="button" className="ghost" disabled={sincronizandoMdfeId === `solicitacao-${String(detalheSolicitacaoMdfe.id)}`} onClick={() => sincronizarSolicitacaoMdfe(detalheSolicitacaoMdfe).catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao buscar eventos na SEFAZ.'))}><RefreshCw size={15} />🏛️ SEFAZ</button>
          </div>
          <div className="logisticaMiniMetricas">
            <article><small>Ambiente</small><strong>{String(detalheSolicitacaoMdfe.ambiente_transmissao ?? '-')}</strong></article>
            <article><small>Serie</small><strong>{String(detalheSolicitacaoMdfe.serie_mdfe ?? '-')}</strong></article>
            <article><small>Numero</small><strong>{String(detalheSolicitacaoMdfe.numero_mdfe ?? '-')}</strong></article>
            <article><small>Criado em</small><strong>{dataHoraBr(detalheSolicitacaoMdfe.criado_em)}</strong></article>
            <article><small>Integrado Decis</small><strong>{detalheSolicitacaoMdfe.enviado_erp ? 'Sim' : 'Não'}</strong></article>
            <article><small>Integrado em</small><strong>{detalheSolicitacaoMdfe.enviado_erp_em ? dataHoraBr(detalheSolicitacaoMdfe.enviado_erp_em) : '-'}</strong></article>
            <article className="logisticaMetricaChave"><small>Chave</small><strong><TextoCopiavel valor={detalheSolicitacaoMdfe.chave_acesso} /></strong></article>
            <article><small>Mensagem</small><strong>{String(detalheSolicitacaoMdfe.mensagem_transmissao ?? '-')}</strong></article>
          </div>
          <TabelaLogistica titulo="Notas do MDF-e" subtitulo="Notas selecionadas para este manifesto gerado na carga." linhas={detalheSolicitacaoMdfe.notas ?? []} colunas={[{ chave: 'numero', titulo: 'NF', render: (l) => <button type="button" className="ghost logisticaLinkTabela" title="Ver produtos da nota" onClick={() => abrirProdutosNota(l)}>{String(l.numero ?? '-')}</button> }, { chave: 'chave_acesso', titulo: 'Chave NF', render: (l) => <TextoCopiavel valor={l.chave_acesso} pequeno /> }, { chave: 'nome_cliente', titulo: 'Cliente' }, { chave: 'transportadora_exibicao', titulo: 'Transportadora', render: (l) => String(l.transportadora_exibicao ?? l.transportadora_nome ?? '-') }, { chave: 'cidade_destino', titulo: 'Cidade' }, { chave: 'uf_destino', titulo: 'UF' }, { chave: 'codigo_municipio_destino', titulo: 'IBGE', render: (l) => String(l.codigo_municipio_local_entrega ?? l.codigo_municipio_destino ?? l.codigo_municipio_entrega ?? l.codigo_municipio_cliente ?? '-') }, { chave: 'data_emissao', titulo: 'Emissao', render: (l) => dataBr(l.data_emissao) }, { chave: 'valor_total', titulo: 'Valor', render: (l) => moeda(l.valor_total) }, { chave: 'peso_total', titulo: 'Peso', render: (l) => numero(l.peso_total, 2) }, { chave: 'cubagem_total', titulo: 'Cubagem', render: (l) => numero(l.cubagem_total, 3) }]} acoes={(nota) => {
            const status = maiusculo(detalheSolicitacaoMdfe.status_transmissao || detalheSolicitacaoMdfe.situacao);
            const podeRemover = !status.includes('AUTORIZADO') && !status.includes('FISCALIZACAO') && !status.includes('ENCERR') && !status.includes('CANCEL');
            return podeRemover ? <button type="button" className="danger" onClick={() => removerNotaDoMdfe(nota).catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao tirar nota do MDF-e.'))}>Tirar do MDF-e</button> : null;
          }} />
        </div>}
      </ModalLogistica>
      <ModalLogistica aberto={Boolean(detalheMdfe)} titulo={`MDF-e ${String(detalheMdfe?.numero ?? '')}`} subtitulo={`Serie ${String(detalheMdfe?.serie ?? '-')} - ${rotuloSituacaoMdfe(detalheMdfe?.status_transmissao ?? detalheMdfe?.situacao_mdfe ?? detalheMdfe?.situacao ?? 'Sem situacao')}`} telaCheia aoFechar={() => setDetalheMdfe(null)}>
        {detalheMdfe && <div className="logisticaDetalheCarga">
          <div className="rodapeAcoes logisticaAcoesDetalhe">
            <button type="button" className="ghost" onClick={() => abrirEventosMdfeBanco(detalheMdfe).catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao abrir eventos.'))}>Eventos</button>
            <button type="button" className="ghost" disabled={sincronizandoMdfeId === `mdfe-${String(detalheMdfe.id)}`} onClick={() => sincronizarMdfeBanco(detalheMdfe).catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao buscar eventos na SEFAZ.'))}><RefreshCw size={15} />🏛️ SEFAZ</button>
          </div>
          <div className="logisticaMiniMetricas">
            <article className="logisticaMetricaChave"><small>Chave</small><strong><TextoCopiavel valor={detalheMdfe.chave_acesso} /></strong></article>
            <article><small>Valor total</small><strong>{moeda(detalheMdfe.valor_total)}</strong></article>
            <article><small>UF destino</small><strong>{String(detalheMdfe.uf_descarga ?? '-')}</strong></article>
            <article><small>Emissao</small><strong>{dataHoraBr(detalheMdfe.data_hora_emissao)}</strong></article>
            <article><small>Veiculo</small><strong>{String(detalheMdfe.placa_veiculo ?? '-')}</strong></article>
            <article><small>Motorista</small><strong>{String(detalheMdfe.motorista ?? '-')}</strong></article>
          </div>
          <TabelaLogistica titulo="Notas do MDF-e" subtitulo="Todas as notas vinculadas ao manifesto selecionado." linhas={detalheMdfe.notas ?? []} colunas={[{ chave: 'numero', titulo: 'NF' }, { chave: 'chave_acesso', titulo: 'Chave NF', render: (l) => <TextoCopiavel valor={l.chave_acesso} pequeno /> }, { chave: 'nome_cliente', titulo: 'Cliente' }, { chave: 'transportadora_exibicao', titulo: 'Transportadora', render: (l) => String(l.transportadora_exibicao ?? l.transportadora_nome ?? '-') }, { chave: 'cidade_destino', titulo: 'Cidade' }, { chave: 'uf_destino', titulo: 'UF' }, { chave: 'data_emissao', titulo: 'Emissao', render: (l) => dataBr(l.data_emissao) }, { chave: 'valor_total', titulo: 'Valor', render: (l) => moeda(l.valor_total) }, { chave: 'numero_carga', titulo: 'Carga', render: (l) => l.carga_id ? <button type="button" className="ghost logisticaLinkTabela" onClick={() => abrirCargaConsulta(l.carga_id).catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao abrir carga.'))}>{String(l.numero_carga ?? '-')}</button> : '-' }]} />
        </div>}
      </ModalLogistica>
      <ModalLogistica aberto={Boolean(detalheCargaConsulta)} titulo={String(detalheCargaConsulta?.descricao ?? `Carga ${String(detalheCargaConsulta?.numero_carga ?? '')}`)} subtitulo={`Carga ${String(detalheCargaConsulta?.numero_carga ?? '')} - ${dataBr(detalheCargaConsulta?.data_carga)}`} telaCheia aoFechar={() => setDetalheCargaConsulta(null)}>
        {detalheCargaConsulta && <div className="logisticaDetalheCarga">
          <div className="rodapeAcoes logisticaAcoesDetalhe"><button type="button" className="ghost" onClick={()=>abrirDanfesCarga(detalheCargaConsulta)}><Printer size={15}/>Gerar DANFEs</button>{usuarioPodeLogistica(usuario,['LOGISTICA_ALTERAR'])&&<button type="button" className="ghost" disabled={gerandoEdi||!(detalheCargaConsulta.notas??[]).length} onClick={()=>setConfirmarEdiCarga(detalheCargaConsulta)}><FileCode2 size={15}/>{gerandoEdi?'Gerando EDI…':'Gerar EDI'}</button>}</div>
          <div className="logisticaMiniMetricas">
            <article><small>Veiculo</small><strong>{String(detalheCargaConsulta.placa ?? '-')}</strong></article>
            <article><small>Motorista</small><strong>{String(detalheCargaConsulta.motorista_nome ?? '-')}</strong></article>
            <article><small>Status</small><strong>{String(detalheCargaConsulta.status_consolidado ?? '-')}</strong></article>
            <article><small>Finalizada</small><strong>{detalheCargaConsulta.encerrada ? 'Sim' : 'Nao'}</strong></article>
          </div>
          <TabelaLogistica titulo="Notas da carga" subtitulo="Notas vinculadas nesta carga. Clique no numero da NF para ver os produtos." linhas={detalheCargaConsulta.notas ?? []} colunas={[{ chave: 'numero', titulo: 'NF', render: (l) => <button type="button" className="ghost logisticaLinkTabela" title="Ver produtos da nota" onClick={() => abrirProdutosNota(l)}>{String(l.numero ?? '-')}</button> }, { chave: 'nome_cliente', titulo: 'Cliente' }, { chave: 'transportadora_exibicao', titulo: 'Transportadora', render: (l) => String(l.transportadora_exibicao ?? l.transportadora_nome ?? '-') }, { chave: 'cidade_destino', titulo: 'Cidade' }, { chave: 'uf_destino', titulo: 'UF' }, { chave: 'data_emissao', titulo: 'Emissao', render: (l) => dataBr(l.data_emissao) }, { chave: 'valor_total', titulo: 'Valor', render: (l) => moeda(l.valor_total) }, { chave: 'peso_total', titulo: 'Peso', render: (l) => numero(l.peso_total, 2) }, { chave: 'cubagem_total', titulo: 'Cubagem', render: (l) => numero(l.cubagem_total, 3) }]} />
          {(detalheCargaConsulta.solicitacoes ?? []).length > 0 && <TabelaLogistica titulo="MDF-es da carga" subtitulo="Manifestos gerados para esta carga." linhas={detalheCargaConsulta.solicitacoes ?? []} colunas={[{ chave: 'uf_destino', titulo: 'UF' }, { chave: 'numero_mdfe', titulo: 'Numero', render: (l) => <button type="button" className="ghost logisticaLinkTabela" onClick={() => abrirSolicitacaoMdfe(l)}>{String(l.numero_mdfe ?? '-')}</button> }, { chave: 'status_transmissao', titulo: 'Status', render: (l) => chipStatusSolicitacaoMdfe(l) }, { chave: 'eventos_mdfe', titulo: 'Eventos', render: (l) => <button type="button" className="ghost logisticaLinkTabela" onClick={() => abrirEventosSolicitacaoMdfe(l).catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao abrir eventos.'))}>Eventos</button> }, { chave: 'buscar_sefaz_mdfe', titulo: '🏛️ SEFAZ', render: (l) => <button type="button" className="ghost logisticaLinkTabela" disabled={sincronizandoMdfeId === `solicitacao-${String(l.id)}`} onClick={() => sincronizarSolicitacaoMdfe(l).catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao buscar eventos na SEFAZ.'))}>🏛️ Buscar</button> }, { chave: 'protocolo_autorizacao', titulo: 'Protocolo' }]} />}
        </div>}
      </ModalLogistica>
      <ModalLogistica aberto={Boolean(eventosMdfe)} titulo={String(eventosMdfe?.titulo ?? 'Eventos MDF-e')} subtitulo="Historico registrado no portal e retornado pela SEFAZ." aoFechar={() => setEventosMdfe(null)}>
        <TabelaLogistica
          titulo="Eventos do MDF-e"
          subtitulo="Clique em 🏛️ SEFAZ para atualizar este historico com o ultimo retorno fiscal."
          linhas={eventosMdfe?.eventos ?? []}
          colunas={[
            { chave: 'tipo_evento', titulo: 'Evento', render: (l) => <Chip tipo={tipoChipSituacaoMdfe(l.tipo_evento)}>{String(l.tipo_evento ?? '-')}</Chip> },
            { chave: 'codigo_evento', titulo: 'Codigo' },
            { chave: 'descricao_evento', titulo: 'Descricao' },
            { chave: 'protocolo', titulo: 'Protocolo', render: (l) => <TextoCopiavel valor={l.protocolo} pequeno /> },
            { chave: 'data_hora_evento', titulo: 'Data/Hora', render: (l) => dataHoraBr(l.data_hora_evento) },
            { chave: 'origem', titulo: 'Origem' },
            { chave: 'xmotivo', titulo: 'Motivo' }
          ]}
        />
      </ModalLogistica>
      <ModalLogistica aberto={Boolean(detalheEdi)} titulo={`EDI ${String(detalheEdi?.codigo_edi ?? '')}`} subtitulo={String(detalheEdi?.transportadora_exibicao ?? detalheEdi?.transportadora_nome ?? 'Transportadora')} telaCheia aoFechar={() => setDetalheEdi(null)}>
        {detalheEdi && <div className="logisticaDetalheCarga">
          <div className="rodapeAcoes logisticaAcoesDetalhe"><button type="button" className="ghost" onClick={() => imprimirEdi(detalheEdi)}><Printer size={15} />Imprimir EDI</button><button type="button" className="ghost" disabled={gerandoPdfEdi} onClick={()=>void abrirPdfEdi(detalheEdi)}><FileText size={15}/>{gerandoPdfEdi?"Gerando PDF…":"Gerar PDF"}</button><button type="button" className="danger" onClick={() => excluirEdi(detalheEdi).catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao excluir EDI.'))}><Trash2 size={15} />Excluir EDI</button></div>
          <div className="logisticaMiniMetricas">
            <article><small>Transportadora</small><strong>{String(detalheEdi.transportadora_exibicao ?? '-')}</strong></article>
            <article><small>Notas</small><strong>{numero((detalheEdi.notas ?? []).length)}</strong></article>
            <article><small>Criado em</small><strong>{dataHoraBr(detalheEdi.criado_em)}</strong></article>
          </div>
          <form className="formCadastro logisticaFiltros" onSubmit={(evento) => { evento.preventDefault(); incluirNotaManualEdi().catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao incluir nota no EDI.')); }}>
            <label>Adicionar nota manualmente<input value={notaManualEdi} onChange={(e) => setNotaManualEdi(e.target.value)} placeholder="Numero da NF ou chave de acesso" /></label>
            <button type="submit" className="primary"><Plus size={14} />Adicionar nota</button>
          </form>
          <form className="formCadastro logisticaFiltros" onSubmit={(evento) => { evento.preventDefault(); trocarTransportadoraNotasEdi().catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao trocar transportadora.')); }}>
            <label>Nova transportadora<select value={transportadoraTrocaEdi} onChange={(e) => setTransportadoraTrocaEdi(e.target.value)}><option value="">Selecione</option>{transportadoras.map((transportadora) => <option key={String(transportadora.id)} value={String(transportadora.id)}>{String(transportadora.nome_fantasia ?? transportadora.razao_social ?? transportadora.codigo_interno)}</option>)}</select></label>
            <button type="submit" className="ghost" disabled={!notasTrocaEdi.length}>Trocar transportadora ({notasTrocaEdi.length})</button>
          </form>
          <TabelaLogistica titulo="Notas do EDI" subtitulo="Selecione as notas para trocar a transportadora ou clique na NF para ver os produtos." linhas={detalheEdi.notas ?? []} colunas={[{ chave: 'selecionar_troca_edi', titulo: 'Sel.', render: (l) => <input type="checkbox" checked={notasTrocaEdi.includes(Number(l.id))} onChange={() => alternarNotaTrocaEdi(l.id)} /> }, { chave: 'numero', titulo: 'NF', render: (l) => <button type="button" className="ghost logisticaLinkTabela" title="Ver produtos da nota" onClick={() => abrirProdutosNota(l)}>{String(l.numero ?? '-')}</button> }, { chave: 'chave_acesso', titulo: 'Chave NF-e', render: (l) => <TextoCopiavel valor={l.chave_acesso} pequeno /> }, { chave: 'nome_cliente', titulo: 'Cliente' }, { chave: 'cidade_destino', titulo: 'Cidade' }, { chave: 'uf_destino', titulo: 'UF' }, { chave: 'numero_pedido', titulo: 'Pedido' }, { chave: 'valor_total', titulo: 'Valor', render: (l) => moeda(l.valor_total) }, { chave: 'quantidade_volumes', titulo: 'Volumes', render: (l) => numero(l.quantidade_volumes, 2) }, { chave: 'peso_total', titulo: 'Peso', render: (l) => numero(l.peso_total, 2) }, { chave: 'cubagem_total', titulo: 'MT3', render: (l) => numero(l.cubagem_total, 3) }]} acoes={(nota) => <button type="button" className="danger" onClick={() => removerNotaEdiTransportadoraLogistica(Number(detalheEdi.id), Number(nota.id)).then((edi) => { setDetalheEdi(edi); setNotasTrocaEdi((atuais) => atuais.filter((id) => id !== Number(nota.id))); }).catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao remover nota do EDI.'))}>Remover</button>} />
        </div>}
      </ModalLogistica>
      <ModalLogistica aberto={edisDetalheCarga.length > 0 && !detalhe && !detalheEdi} titulo="EDIs vinculados" subtitulo="Clique no EDI para ver as notas e imprimir." aoFechar={() => setEdisDetalheCarga([])}>
        <TabelaLogistica titulo="EDIs encontrados" subtitulo="EDIs relacionados ao registro selecionado." linhas={edisDetalheCarga} colunas={[{ chave: 'codigo_edi', titulo: 'EDI', render: (l) => <button type="button" className="ghost logisticaLinkTabela" onClick={() => abrirEdi(l.id)}>{String(l.codigo_edi ?? '-')}</button> }, { chave: 'transportadora_exibicao', titulo: 'Transportadora' }, { chave: 'cargas', titulo: 'Cargas' }, { chave: 'quantidade_notas', titulo: 'Notas' }, { chave: 'criado_em', titulo: 'Criado em', render: (l) => dataHoraBr(l.criado_em) }]} acoes={(edi) => <><button type="button" className="ghost" onClick={() => imprimirEdi(edi)}><Printer size={14} />Imprimir</button><button type="button" className="ghost" disabled={gerandoPdfEdi} onClick={()=>void abrirPdfEdi(edi)}><FileText size={14}/>PDF</button><button type="button" className="danger" onClick={() => excluirEdi(edi).catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao excluir EDI.'))}><Trash2 size={14} />Excluir</button></>} />
      </ModalLogistica>
      <ModalLogistica aberto={pendenciasEdi.length > 0} titulo="Notas sem transportadora" subtitulo="Informe a transportadora ou marque para ignorar a nota nesta geracao." telaCheia aoFechar={() => setPendenciasEdi([])}>
        <div className="logisticaPendenciasEdi">
          {pendenciasEdi.map((nota) => {
            const chave = String(nota.nota_id);
            const atual = pendenciasEdiFormulario[chave] ?? {};
            return (
              <article key={chave}>
                <div><strong>NF {String(nota.numero ?? '-')}</strong><span>{String(nota.cliente ?? '-')}</span></div>
                <label>Transportadora<select value={String(atual.transportadora_id ?? '')} disabled={atual.ignorar === true} onChange={(e) => setPendenciasEdiFormulario({ ...pendenciasEdiFormulario, [chave]: { ...atual, transportadora_id: e.target.value } })}><option value="">Selecione</option>{transportadoras.map((transportadora) => <option key={String(transportadora.id)} value={String(transportadora.id)}>{String(transportadora.nome_fantasia ?? transportadora.razao_social ?? transportadora.codigo_interno)}</option>)}</select></label>
                <label className="logisticaCheckLinha"><input type="checkbox" checked={atual.ignorar === true} onChange={(e) => setPendenciasEdiFormulario({ ...pendenciasEdiFormulario, [chave]: { ...atual, ignorar: e.target.checked } })} />Ignorar nota</label>
              </article>
            );
          })}
          <div className="rodapeAcoes"><button type="button" className="ghost" onClick={() => setPendenciasEdi([])}>Cancelar</button><button type="button" className="primary" onClick={() => confirmarPendenciasEdi().catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao confirmar pendencias.'))}>Confirmar EDI</button></div>
        </div>
      </ModalLogistica>
      <ModalLogistica aberto={scanner} titulo="Leitor de codigo de barras" subtitulo="Tela cheia para leitura continua das NF-es." telaCheia aoFechar={() => setScanner(false)}>
        <div className="logisticaScanner">
          <form onSubmit={lerNota}><input disabled={carregandoLeitura||Boolean(erro)} ref={leituraRef} value={leitura} onChange={(e) => setLeitura(e.target.value)} placeholder="Leia ou cole a chave de acesso da NF-e" /><button className="primary" disabled={carregandoLeitura||Boolean(erro)}>{carregandoLeitura ? <RefreshCw size={15} className="pimGirando" /> : <Barcode size={15} />}Ler nota</button></form>
          <div className="logisticaBarcode"><span /><span /><span /><span /><span /><span /><span /><span /><span /><span /></div>
          {carregandoLeitura && <div className="logisticaGauge"><Gauge size={18} className="pimGirando" />Buscando nota...</div>}
          {mensagemLeitura && <div className={notaLida ? 'sucesso' : 'alerta'}>{mensagemLeitura}</div>}
          {notaLida && <div className="logisticaResumoNota"><h3>Resumo da nota</h3><div><article><span>NF</span><strong>{String(notaLida.numero ?? '-')}</strong></article><article><span>Cliente</span><strong>{String(notaLida.nome_cliente ?? '-')}</strong></article><article><span>Destino</span><strong>{String(notaLida.cidade_destino ?? '-')} / {String(notaLida.uf_destino ?? '-')}</strong></article><article><span>Valor</span><strong>{moeda(notaLida.valor_total)}</strong></article></div></div>}
        </div>
      </ModalLogistica>
      <ModalLogistica aberto={Boolean(revisao)} titulo="Revisar MDF-e" subtitulo="Conferencia por UF antes de gerar solicitacao." telaCheia aoFechar={() => setRevisao(null)}>
        <div className="logisticaLegendaRevisao">
          <span><i className="apta" />Apta para MDF-e</span>
          <span><i className="romaneio" />Romaneio</span>
          <span><i className="pedido" />Pedido</span>
          <span><i className="bloqueada" />Nao emite MDF-e</span>
          <strong>{(revisao?.grupos ?? []).reduce((total: number, grupo: any) => total + (grupo.notas ?? []).filter((nota: any) => nota.apta !== false).length, 0)} nota(s) apta(s)</strong>
        </div>
        <div className="logisticaRevisao">
          {(revisao?.grupos ?? []).map((grupo: any) => (
            <article key={String(grupo.uf_destino)}>
              <h3>{String(grupo.uf_destino)}</h3>
              <p>{(grupo.notas ?? []).filter((nota: any) => nota.apta !== false).length} apta(s) / {(grupo.notas ?? []).filter((nota: any) => nota.apta === false).length} bloqueada(s)</p>
              <div className="logisticaNotasRevisao">
                {(grupo.notas ?? []).map((nota: any) => {
                  const apta = nota.apta !== false;
                  const romaneio = maiusculo(nota.tipo_impedimento_mdfe) === 'ROMANEIO' || maiusculo(nota.serie) === 'R';
                  const pedido = maiusculo(nota.tipo_impedimento_mdfe) === 'PEDIDO' || maiusculo(nota.serie) === 'PV';
                  const motivo = String(nota.motivo_impedimento_mdfe ?? (apta ? 'Nota apta para gerar MDF-e.' : 'Nota nao apta para gerar MDF-e.'));
                  return (
                    <div key={String(nota.nota_id)} className={apta ? 'logisticaNotaRevisao apta' : romaneio ? 'logisticaNotaRevisao romaneio' : pedido ? 'logisticaNotaRevisao pedido' : 'logisticaNotaRevisao bloqueada'} title={motivo}>
                      <strong>NF {String(nota.numero)}</strong>
                      <span>{String(nota.nome_cliente ?? '-')}</span>
                      <small>{apta ? 'Pronta para emitir' : romaneio ? 'Romaneio e nao emite MDF-e' : pedido ? 'Pedido e nao emite MDF-e' : motivo}</small>
                    </div>
                  );
                })}
              </div>
            </article>
          ))}
        </div>
        <div className="rodapeAcoes"><button type="button" className="primary" disabled={gerandoMdfe || (revisao?.grupos ?? []).reduce((total: number, grupo: any) => total + (grupo.notas ?? []).filter((nota: any) => nota.apta !== false).length, 0) <= 0} onClick={confirmarGeracao}>{gerandoMdfe ? <><RefreshCw size={15} className="pimGirando" />Gerando e transmitindo...</> : 'Confirmar geracao'}</button></div>
      </ModalLogistica>
      <ModalLogistica aberto={gerandoMdfe} titulo="Gerando MDF-e" subtitulo="Criando os manifestos por UF e transmitindo individualmente quando aplicavel." aoFechar={() => undefined}>
        <div className="logisticaAvisoModal info">
          <Gauge size={38} className="pimGirando" />
          <p>Gerando MDF-e por UF, assinando/transmitindo quando o ambiente estiver em Homologacao ou Producao. Se houver qualquer falha, ela aparecera aqui em modal.</p>
        </div>
      </ModalLogistica>
      <ModalLogistica aberto={Boolean(resultadoMdfe)} titulo="MDF-e gerado" subtitulo="Imprima o DAMDFE dos manifestos gerados para esta carga." aoFechar={() => setResultadoMdfe(null)}>
        <div className="logisticaDetalheCarga">
          <div className="logisticaConfigAjuda">
            <strong>{Array.isArray(resultadoMdfe?.solicitacoes) ? resultadoMdfe.solicitacoes.length : 0} MDF-e gerado(s)</strong>
            <p>{Array.isArray(resultadoMdfe?.transmissoes) && resultadoMdfe.transmissoes.length > 0 ? `${resultadoMdfe.transmissoes.length} MDF-e transmitido(s) individualmente.` : 'Transmissao automatica nao executada para ambiente Nao transmite.'}</p>
          </div>
          <div className="rodapeAcoes">
            {(resultadoMdfe?.transmissoes?.length ? resultadoMdfe.transmissoes : resultadoMdfe?.solicitacoes ?? []).map((solicitacao: any) => (
              <button key={String(solicitacao.id)} type="button" className="primary" onClick={() => abrirDamdfe(solicitacao).catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao abrir DAMDFE.'))}>
                <Printer size={15} />Imprimir MDF-e {String(solicitacao.numero_mdfe ?? solicitacao.uf_destino ?? '')}
              </button>
            ))}
          </div>
        </div>
      </ModalLogistica>
      <ModalLogistica aberto={modalReabertura} titulo="Reabrir carga" aoFechar={() => setModalReabertura(false)}>
        <form className="formCadastro pimCadastroEditor logisticaFormularioModal" onSubmit={(e) => { e.preventDefault(); reabrir().catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao reabrir.')); }}><label className="campoLargo">Motivo<textarea rows={3} value={reabertura} onChange={(e) => setReabertura(e.target.value)} /></label><div className="rodapeAcoes"><button className="primary">Reabrir</button></div></form>
      </ModalLogistica>
      <ModalLogistica aberto={Boolean(notaParaAlocar)} titulo="Adicionar nota a carga" subtitulo={`NF ${String(notaParaAlocar?.numero ?? '')}`} aoFechar={() => setNotaParaAlocar(null)}>
        <form className="formCadastro pimCadastroEditor logisticaFormularioModal" onSubmit={(evento) => alocarNotaPendente(evento).catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao alocar nota.'))}>
          <label className="campoLargo">
            Carga em aberto
            <select value={cargaDestinoId} onChange={(evento) => setCargaDestinoId(evento.target.value)}>
              <option value="">Selecione</option>
              {cargasAbertas.map((carga) => (
                <option key={String(carga.id)} value={String(carga.id)}>
                  {String(carga.descricao ?? `Carga ${String(carga.numero_carga)}`)} - {dataBr(carga.data_carga)}
                </option>
              ))}
            </select>
          </label>
          <div className="logisticaConfigAjuda campoLargo">
            <strong>{String(notaParaAlocar?.nome_cliente ?? 'Cliente nao informado')}</strong>
            <p>{String(notaParaAlocar?.cidade_destino ?? '-')} / {String(notaParaAlocar?.uf_destino ?? '-')} - {moeda(notaParaAlocar?.valor_total)}</p>
          </div>
          <div className="rodapeAcoes"><button type="button" className="ghost" onClick={() => setNotaParaAlocar(null)}>Cancelar</button><button className="primary">Adicionar</button></div>
        </form>
      </ModalLogistica>
      <ProdutosNotaModal
        aberto={Boolean(produtosNota) || carregandoProdutosNota}
        carregando={carregandoProdutosNota}
        dados={produtosNota}
        aoFechar={() => {
          setProdutosNota(null);
          setCarregandoProdutosNota(false);
        }}
      />
      <ModalLogistica aberto={Boolean(confirmacaoMdfe)} titulo="Cancelar MDF-e anterior" subtitulo="A carga ja possui MDF-e para esta alteracao." aoFechar={() => setConfirmacaoMdfe(null)}>
        <div className="frotaModalAviso">
          <p>{confirmacaoMdfe?.mensagem}</p>
          <p>Confirmando, o MDF-e anterior sera cancelado operacionalmente no HUB antes de continuar.</p>
          <div className="rodapeAcoes">
            <button type="button" className="ghost" onClick={() => setConfirmacaoMdfe(null)}>Cancelar</button>
            <button
              type="button"
              className="danger"
              onClick={() => confirmacaoMdfe?.aoConfirmar().then(() => {
                setConfirmacaoMdfe(null);
                setMensagem('MDF-e anterior cancelado e alteracao aplicada.');
              }).catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao cancelar MDF-e anterior.'))}
            >
              Confirmar e cancelar MDF-e
            </button>
          </div>
        </div>
      </ModalLogistica>
      <ModalLogistica aberto={Boolean(excluirLinha)} titulo="Confirmar exclusao" aoFechar={() => setExcluirLinha(null)}>
        <div className="frotaModalAviso"><p>{excluirLinha?.tipo === 'nota' ? `Remover nota ${String(excluirLinha.numero)} da carga?` : `Excluir carga ${String(excluirLinha?.numero_carga ?? '')}?`}</p><div className="rodapeAcoes"><button type="button" className="ghost" onClick={() => setExcluirLinha(null)}>Cancelar</button><button type="button" className="danger" onClick={() => confirmarExclusao().catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao excluir.'))}>Excluir</button></div></div>
      </ModalLogistica>
      <ModalAvisoLogistica titulo="Mensagem" mensagem={mensagem} tipo="sucesso" aoFechar={() => fecharAvisoCarga('mensagem')} />
      <ModalAvisoLogistica titulo="OPERAÇÃO BLOQUEADA" mensagem={erro} tipo="perigo" aoFechar={() => fecharAvisoCarga('erro')} />
      {danfesCarga&&<Suspense fallback={<div role="status">Carregando seleção de DANFEs…</div>}><DocumentosSeparacao pedido={danfesCarga} fechar={()=>setDanfesCarga(null)}/></Suspense>}
      <ModalLogistica aberto={Boolean(pdfEdi)} titulo="PDF do EDI" subtitulo={pdfEdi?.nome??''} telaCheia aoFechar={()=>setPdfEdi(null)}>
        {pdfEdi&&<><div className="rodapeAcoes"><button type="button" className="ghost" onClick={()=>setPdfEdi(null)}>Fechar</button><button type="button" className="primary" onClick={()=>{quadroPdfEdi.current?.contentWindow?.focus();quadroPdfEdi.current?.contentWindow?.print();}}><Printer size={16}/>Imprimir</button><a className="ghost" href={pdfEdi.url} download={pdfEdi.nome}><Download size={16}/>Baixar PDF</a></div><iframe ref={quadroPdfEdi} title="Prévia do PDF do EDI" src={pdfEdi.url} style={{width:'100%',height:'70vh',border:0}}/></>}
      </ModalLogistica>
      {analiseVeiculosAberta&&<Suspense fallback={<p role="status">Abrindo análise de veículos…</p>}><AnaliseVeiculos fechar={()=>AVA(false)} abrirCarga={id=>{AVA(false);void abrirDetalhe({id}).catch(e=>setErro(e instanceof Error?e.message:'Falha ao abrir carga.'));}}/></Suspense>}
      <ModalLogistica aberto={confirmarExpedicaoTransportadora} titulo="Confirmar expedição pela transportadora" aoFechar={()=>CET(false)}><div className="cargaConfirmarTransportadora"><h3>Esta carga será expedida diretamente pela transportadora?</h3><p>O cadastro usará um Veículo Transportadora, sem exigir placa ou motorista da frota própria. O EDI de todas as notas será obrigatório para finalizar.</p><div className="rodapeAcoes"><button type="button" className="ghost" onClick={()=>CET(false)}>Cancelar · manter frota própria</button><button type="button" className="primary" onClick={()=>{setFormulario(f=>({...f,carga_transportadora:true,veiculo_id:'',motorista_id:''}));CET(false);}}>Confirmar expedição direta</button></div></div></ModalLogistica>
      <ModalLogistica aberto={Boolean(confirmarEdiCarga)} titulo={'Gerar EDI · Carga '+String(confirmarEdiCarga?.numero_carga??'')} subtitulo="Geração independente de MDF-e" aoFechar={()=>{if(!gerandoEdi)setConfirmarEdiCarga(null);}}><p>Gerar o EDI das notas autorizadas desta carga, separado por transportadora? Notas que já estão em EDI não serão incluídas novamente.</p><p>Esta ação não gera nem transmite MDF-e.</p><div className="rodapeAcoes"><button type="button" className="ghost" disabled={gerandoEdi} onClick={()=>setConfirmarEdiCarga(null)}>Cancelar</button><button type="button" className="primary" disabled={gerandoEdi||!confirmarEdiCarga} onClick={()=>{const carga=confirmarEdiCarga;if(!carga)return;setConfirmarEdiCarga(null);void gerarEdiTransportadora([],[Number(carga.id)]).catch(e=>setErro(e instanceof Error?e.message:'Falha ao gerar EDI da carga.'));}}>{gerandoEdi?'Gerando…':'Gerar somente EDI'}</button></div></ModalLogistica>
    </section>
  );
}

function ConfiguracoesLogistica() {
  const [aba, setAba] = useState<'logistica' | 'mdfe' | 'geral' | 'sql' | 'leitura' | 'expedicao'>('logistica');
  const configPadrao = {
    CARGA_SOMENTE_NOTAS_CONFERIDAS: 'SIM',
    QUANTIDADE_DIAS_EMISSAO_MDFE: '30',
    TRANSMISSAO_MDFE: 'NAO',
    SERIE_MDFE: '1',
    MDFE_UF_AUTORIZADORA: 'RS',
    MDFE_IE_EMITENTE: '',
    MDFE_UF_CARREGAMENTO: '',
    MDFE_CODIGO_MUNICIPIO_CARREGAMENTO: '',
    MDFE_MUNICIPIO_CARREGAMENTO: '',
    MDFE_EMITENTE_CNPJ: '',
    MDFE_EMITENTE_RAZAO_SOCIAL: '',
    MDFE_EMITENTE_NOME_FANTASIA: '',
    MDFE_EMITENTE_LOGRADOURO: '',
    MDFE_EMITENTE_NUMERO: '',
    MDFE_EMITENTE_COMPLEMENTO: '',
    MDFE_EMITENTE_BAIRRO: '',
    MDFE_EMITENTE_CODIGO_MUNICIPIO: '',
    MDFE_EMITENTE_MUNICIPIO: '',
    MDFE_EMITENTE_UF: '',
    MDFE_EMITENTE_CEP: '',
    MDFE_EMITENTE_TELEFONE: '',
    MDFE_TIPO_EMITENTE: '2',
    MDFE_MODAL: '1',
    MDFE_TIPO_TRANSPORTADOR: '',
    MDFE_TIPO_CARGA: '05',
    MDFE_PRODUTO_PREDOMINANTE: 'MERCADORIAS',
    MDFE_RESPONSAVEL_SEGURO: '1',
    MDFE_SEGURADORA_NOME: '',
    MDFE_SEGURADORA_CNPJ: '',
    MDFE_NUMERO_APOLICE: '',
    MDFE_CERTIFICADO_A1_CAMINHO: '',
    MDFE_CERTIFICADO_A1_NOME: '',
    MDFE_CERTIFICADO_A1_BASE64: '',
    MDFE_CERTIFICADO_A1_SENHA: '',
    MDFE_WS_RECEPCAO_HOMOLOGACAO: 'https://mdfe-homologacao.svrs.rs.gov.br/ws/MDFeRecepcaoSinc/MDFeRecepcaoSinc.asmx',
    MDFE_WS_RECEPCAO_PRODUCAO: 'https://mdfe.svrs.rs.gov.br/ws/MDFeRecepcaoSinc/MDFeRecepcaoSinc.asmx'
  };
  const [dados, setDados] = useState<RegistroGenerico>(configPadrao);
  const [mensagem, setMensagem] = useState('');
  const [erro, setErro] = useState('');
  const [carregando, setCarregando] = useState(true);

  useEffect(() => {
    listarConfiguracoesLogistica()
      .then((retorno) => setDados({ ...configPadrao, ...retorno }))
      .catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao carregar configuracoes.'))
      .finally(() => setCarregando(false));
  }, []);

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    await salvarConfiguracoesLogistica(dados);
    setMensagem('Configuracoes da Logistica salvas.');
  }

  function carregarArquivoCertificado(arquivo?: File) {
    if (!arquivo) return;
    const leitor = new FileReader();
    leitor.onload = () => {
      const conteudo = String(leitor.result ?? '');
      const base64 = conteudo.includes(',') ? conteudo.split(',').pop() : conteudo;
      setDados((atuais) => ({ ...atuais, MDFE_CERTIFICADO_A1_NOME: arquivo.name, MDFE_CERTIFICADO_A1_BASE64: base64 ?? '' }));
    };
    leitor.onerror = () => setErro('Nao foi possivel ler o arquivo do certificado.');
    leitor.readAsDataURL(arquivo);
  }

  return (
    <section className="painelTabela configuracoesPainel logisticaPainel">
      <ModalAvisoLogistica titulo="Mensagem" mensagem={mensagem} tipo="sucesso" aoFechar={() => setMensagem('')} />
      <ModalAvisoLogistica titulo="Atenção" mensagem={erro} tipo="alerta" aoFechar={() => setErro('')} />
      <div className="pimGridTopo logisticaGridTopo">
        <div><span>Configuracoes</span><h3>Configuracoes da Logistica</h3><small>Parametros por empresa para carga, conferencia e MDF-e.</small></div>
      </div>
      <div className="logisticaAbas logisticaConfigAbas" role="tablist" aria-label="Configuracoes da Logistica">
        <button type="button" className={aba === 'logistica' ? 'ativo' : ''} onClick={() => setAba('logistica')}><Settings size={16} /><span>Logistica</span></button>
        <button type="button" className={aba === 'mdfe' ? 'ativo' : ''} onClick={() => setAba('mdfe')}><FileCode2 size={16} /><span>MDF-e</span></button>
        <button type="button" className={aba === 'geral' ? 'ativo' : ''} onClick={() => setAba('geral')}><Gauge size={16} /><span>Integração</span></button>
        <button type="button" className={aba === 'sql' ? 'ativo' : ''} onClick={() => setAba('sql')}><FileCode2 size={16}/><span>SQL Integração</span></button>
        <button type="button" className={aba === 'expedicao' ? 'ativo' : ''} onClick={() => setAba('expedicao')}><FileCode2 size={16}/><span>SQL Expedição</span></button>
        <button type="button" className={aba==='leitura'?'ativo':''} onClick={()=>setAba('leitura')}><Barcode size={16}/><span>Leitura de códigos</span></button>
      </div>
      {carregando && <div className="logisticaGauge"><Gauge size={18} className="pimGirando" />Carregando configuracoes...</div>}
      {aba === 'logistica' && (
        <form className="formCadastro pimCadastroEditor logisticaFormularioModal" onSubmit={(evento) => salvar(evento).catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao salvar configuracoes.'))}>
          <label>
            Somente alocar na Carga notas Conferidas
            <select value={String(dados.CARGA_SOMENTE_NOTAS_CONFERIDAS ?? 'SIM')} onChange={evento=>setDados({...dados,CARGA_SOMENTE_NOTAS_CONFERIDAS:evento.target.value})}><option value="SIM">Sim</option><option value="NAO">Não</option></select>
          </label>
          <div className="campoLargo logisticaConfigAjuda">Quando Sim, a nota ou romaneio só entra na Carga após a conferência completa do lote vinculado.</div>
          <label>
            Dias apos emissao para MDF-e
            <input
              type="number"
              min="0"
              value={String(dados.QUANTIDADE_DIAS_EMISSAO_MDFE ?? '30')}
              onChange={(evento) => setDados({ ...dados, QUANTIDADE_DIAS_EMISSAO_MDFE: evento.target.value })}
            />
          </label>
          <div className="campoLargo logisticaConfigAjuda">
            Esse valor define por quantos dias apos a emissao uma nota ainda pode participar da geracao de MDF-e.
          </div>
          <div className="rodapeAcoes"><button className="primary">Salvar configuracoes</button></div>
        </form>
      )}
      {aba === 'mdfe' && (
        <form className="formCadastro pimCadastroEditor logisticaFormularioModal" onSubmit={(evento) => salvar(evento).catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao salvar configuracoes.'))}>
          <label>
            Transmite MDF-e
            <select value={String(dados.TRANSMISSAO_MDFE ?? 'NAO')} onChange={(evento) => setDados({ ...dados, TRANSMISSAO_MDFE: evento.target.value })}>
              <option value="NAO">Nao transmite</option>
              <option value="HOMOLOGACAO">Homologacao</option>
              <option value="PRODUCAO">Producao</option>
            </select>
          </label>
          <label>Serie MDF-e<input value={String(dados.SERIE_MDFE ?? '1')} onChange={(evento) => setDados({ ...dados, SERIE_MDFE: evento.target.value })} /></label>
          <label>UF autorizadora<input maxLength={2} value={String(dados.MDFE_UF_AUTORIZADORA ?? 'RS')} onChange={(evento) => setDados({ ...dados, MDFE_UF_AUTORIZADORA: evento.target.value.toUpperCase() })} /></label>
          <label>CNPJ emitente<input value={String(dados.MDFE_EMITENTE_CNPJ ?? '')} onChange={(evento) => setDados({ ...dados, MDFE_EMITENTE_CNPJ: evento.target.value })} /></label>
          <label className="campoDuplo">Razao Social emitente<input value={String(dados.MDFE_EMITENTE_RAZAO_SOCIAL ?? '')} onChange={(evento) => setDados({ ...dados, MDFE_EMITENTE_RAZAO_SOCIAL: evento.target.value })} /></label>
          <label>Nome fantasia<input value={String(dados.MDFE_EMITENTE_NOME_FANTASIA ?? '')} onChange={(evento) => setDados({ ...dados, MDFE_EMITENTE_NOME_FANTASIA: evento.target.value })} /></label>
          <label>IE emitente<input value={String(dados.MDFE_IE_EMITENTE ?? '')} onChange={(evento) => setDados({ ...dados, MDFE_IE_EMITENTE: evento.target.value })} /></label>
          <label>Tipo emitente<select value={String(dados.MDFE_TIPO_EMITENTE ?? '2')} onChange={(evento) => setDados({ ...dados, MDFE_TIPO_EMITENTE: evento.target.value })}>{opcoesMdfe.tipoEmitente.map((opcao) => <option key={opcao.codigo} value={opcao.codigo}>{opcao.descricao}</option>)}</select></label>
          <label>Modal<select value={String(dados.MDFE_MODAL ?? '1')} onChange={(evento) => setDados({ ...dados, MDFE_MODAL: evento.target.value })}>{opcoesMdfe.modal.map((opcao) => <option key={opcao.codigo} value={opcao.codigo}>{opcao.descricao}</option>)}</select></label>
          <label>Tipo transportador<select value={String(dados.MDFE_TIPO_TRANSPORTADOR ?? '')} onChange={(evento) => setDados({ ...dados, MDFE_TIPO_TRANSPORTADOR: evento.target.value })}>{opcoesMdfe.tipoTransportador.map((opcao) => <option key={opcao.codigo || 'NA'} value={opcao.codigo}>{opcao.descricao}</option>)}</select></label>
          <label>UF carregamento<input maxLength={2} value={String(dados.MDFE_UF_CARREGAMENTO ?? '')} onChange={(evento) => setDados({ ...dados, MDFE_UF_CARREGAMENTO: evento.target.value.toUpperCase() })} /></label>
          <label>Codigo IBGE carregamento<input value={String(dados.MDFE_CODIGO_MUNICIPIO_CARREGAMENTO ?? '')} onChange={(evento) => setDados({ ...dados, MDFE_CODIGO_MUNICIPIO_CARREGAMENTO: evento.target.value })} /></label>
          <label>Municipio carregamento<input value={String(dados.MDFE_MUNICIPIO_CARREGAMENTO ?? '')} onChange={(evento) => setDados({ ...dados, MDFE_MUNICIPIO_CARREGAMENTO: evento.target.value })} /></label>
          <label className="campoDuplo">Logradouro emitente<input value={String(dados.MDFE_EMITENTE_LOGRADOURO ?? '')} onChange={(evento) => setDados({ ...dados, MDFE_EMITENTE_LOGRADOURO: evento.target.value })} /></label>
          <label>Numero<input value={String(dados.MDFE_EMITENTE_NUMERO ?? '')} onChange={(evento) => setDados({ ...dados, MDFE_EMITENTE_NUMERO: evento.target.value })} /></label>
          <label>Complemento<input value={String(dados.MDFE_EMITENTE_COMPLEMENTO ?? '')} onChange={(evento) => setDados({ ...dados, MDFE_EMITENTE_COMPLEMENTO: evento.target.value })} /></label>
          <label>Bairro<input value={String(dados.MDFE_EMITENTE_BAIRRO ?? '')} onChange={(evento) => setDados({ ...dados, MDFE_EMITENTE_BAIRRO: evento.target.value })} /></label>
          <label>Codigo IBGE emitente<input value={String(dados.MDFE_EMITENTE_CODIGO_MUNICIPIO ?? '')} onChange={(evento) => setDados({ ...dados, MDFE_EMITENTE_CODIGO_MUNICIPIO: evento.target.value })} /></label>
          <label>Municipio emitente<input value={String(dados.MDFE_EMITENTE_MUNICIPIO ?? '')} onChange={(evento) => setDados({ ...dados, MDFE_EMITENTE_MUNICIPIO: evento.target.value })} /></label>
          <label>UF emitente<input maxLength={2} value={String(dados.MDFE_EMITENTE_UF ?? '')} onChange={(evento) => setDados({ ...dados, MDFE_EMITENTE_UF: evento.target.value.toUpperCase() })} /></label>
          <label>CEP emitente<input value={String(dados.MDFE_EMITENTE_CEP ?? '')} onChange={(evento) => setDados({ ...dados, MDFE_EMITENTE_CEP: evento.target.value })} /></label>
          <label>Telefone emitente<input value={String(dados.MDFE_EMITENTE_TELEFONE ?? '')} onChange={(evento) => setDados({ ...dados, MDFE_EMITENTE_TELEFONE: evento.target.value })} /></label>
          <label>Tipo carga<select value={String(dados.MDFE_TIPO_CARGA ?? '05')} onChange={(evento) => setDados({ ...dados, MDFE_TIPO_CARGA: evento.target.value })}>{opcoesMdfe.tipoCarga.map((opcao) => <option key={opcao.codigo} value={opcao.codigo}>{opcao.descricao}</option>)}</select></label>
          <label className="campoDuplo">Produto predominante<input value={String(dados.MDFE_PRODUTO_PREDOMINANTE ?? 'MERCADORIAS')} onChange={(evento) => setDados({ ...dados, MDFE_PRODUTO_PREDOMINANTE: evento.target.value })} /></label>
          <label>Responsavel seguro<select value={String(dados.MDFE_RESPONSAVEL_SEGURO ?? '1')} onChange={(evento) => setDados({ ...dados, MDFE_RESPONSAVEL_SEGURO: evento.target.value })}>{opcoesMdfe.responsavelSeguro.map((opcao) => <option key={opcao.codigo} value={opcao.codigo}>{opcao.descricao}</option>)}</select></label>
          <label className="campoDuplo">Seguradora<input value={String(dados.MDFE_SEGURADORA_NOME ?? '')} onChange={(evento) => setDados({ ...dados, MDFE_SEGURADORA_NOME: evento.target.value })} /></label>
          <label>CNPJ seguradora<input value={String(dados.MDFE_SEGURADORA_CNPJ ?? '')} onChange={(evento) => setDados({ ...dados, MDFE_SEGURADORA_CNPJ: evento.target.value })} /></label>
          <label>Numero apolice<input value={String(dados.MDFE_NUMERO_APOLICE ?? '')} onChange={(evento) => setDados({ ...dados, MDFE_NUMERO_APOLICE: evento.target.value })} /></label>
          <label className="campoLargo logisticaUploadCertificado">Subir certificado A1 (.pfx/.p12)<input type="file" accept=".pfx,.p12,application/x-pkcs12" onChange={(evento) => carregarArquivoCertificado(evento.target.files?.[0])} /><small>{dados.MDFE_CERTIFICADO_A1_NOME ? `Arquivo carregado: ${String(dados.MDFE_CERTIFICADO_A1_NOME)}` : 'Nenhum arquivo carregado nesta configuracao.'}</small></label>
          <label className="campoDuplo">Caminho local alternativo do certificado<input placeholder="Ex.: C:\\Certificados\\empresa.pfx" value={String(dados.MDFE_CERTIFICADO_A1_CAMINHO ?? '')} onChange={(evento) => setDados({ ...dados, MDFE_CERTIFICADO_A1_CAMINHO: evento.target.value })} /></label>
          <label>Senha certificado A1<input type="password" value={String(dados.MDFE_CERTIFICADO_A1_SENHA ?? '')} onChange={(evento) => setDados({ ...dados, MDFE_CERTIFICADO_A1_SENHA: evento.target.value })} /></label>
          <label className="campoLargo">WebService homologacao<input value={String(dados.MDFE_WS_RECEPCAO_HOMOLOGACAO ?? '')} onChange={(evento) => setDados({ ...dados, MDFE_WS_RECEPCAO_HOMOLOGACAO: evento.target.value })} /></label>
          <label className="campoLargo">WebService producao<input value={String(dados.MDFE_WS_RECEPCAO_PRODUCAO ?? '')} onChange={(evento) => setDados({ ...dados, MDFE_WS_RECEPCAO_PRODUCAO: evento.target.value })} /></label>
          <div className="campoLargo logisticaConfigAjuda">O certificado valida a identidade do emitente, mas nao substitui IE, endereco e municipio IBGE. Dados fiscais do veiculo, como RNTRC, rodado, carroceria e capacidade, ficam no cadastro de Veiculos.</div>
          <div className="rodapeAcoes"><button className="primary">Salvar configuracoes MDF-e</button></div>
        </form>
      )}
      {aba === 'leitura' && <Suspense fallback={<p>Carregando regras de leitura…</p>}><ConfiguracaoIdentificacao/></Suspense>}
      {aba === 'sql' && <Suspense fallback={<p role="status">Carregando SQL de integração…</p>}><SqlIntegracaoEstoque/></Suspense>}
      {aba === 'expedicao' && <Suspense fallback={<p role="status">Carregando SQL de expedição…</p>}><SqlWorkflowExpedicao/></Suspense>}
      {aba === 'geral' && (
        <div className="logisticaConfigAjuda">
          <strong>Integracao banco x banco</strong>
          <p>As notas e MDF-es devem ser alimentados diretamente nas tabelas do modulo. Esta aba fica reservada para proximos parametros operacionais de integracao.</p>
        </div>
      )}
    </section>
  );
}

export function ModuloLogistica({ tela, usuario, empresaAtiva,renderDetalheCotacao }: { tela: TelaLogistica; usuario?: UsuarioLogado | null; empresaAtiva?: EmpresaUsuario | null;renderDetalheCotacao?:(id:string)=>ReactNode }) {
  if(tela==='logisticaSeparacao')return <Suspense fallback={<p role="status">Carregando Separação…</p>}><SeparacaoPedidos key={empresaAtiva?.id+':'+usuario?.id} usuario={usuario} renderDetalheCotacao={renderDetalheCotacao}/></Suspense>;
  if(tela==='logisticaWorkflowCompras')return <Suspense fallback={<p>Carregando Workflow — Entrada Compras…</p>}><WorkflowCompras key={empresaAtiva?.id+':'+usuario?.id} escopo={empresaAtiva?.id+':'+usuario?.id} empresa={empresaAtiva??undefined} podeConferir={Boolean(usuario?.superadmin||usuario?.administrador||usuario?.permissoes?.includes('LOGISTICA_ENTRADA_COMPRAS'))} podeResolver={Boolean(usuario?.superadmin||usuario?.administrador||usuario?.permissoes?.includes('LOGISTICA_COMPRAS_RESOLVER'))}/></Suspense>;
  if(tela==='logisticaUnidadesCompras')return <Suspense fallback={<p>Carregando unidades…</p>}><UnidadesRecebimentoCompras/></Suspense>;
  if(tela==='logisticaExpedicao')return <Suspense fallback={<p role="status">Carregando Workflow — Expedição…</p>}><WorkflowExpedicao key={empresaAtiva?.id+':'+usuario?.id} escopo={empresaAtiva?.id+':'+usuario?.id} empresa={empresaAtiva??undefined} renderDetalheCotacao={renderDetalheCotacao}/></Suspense>;
  if(tela==='logisticaSeminovos')return <Suspense fallback={<p>Carregando apontamento…</p>}><TriagemProdutos key={empresaAtiva?.id}/></Suspense>;
  if(tela==='logisticaPrioridadesSeparacao')return <PrioridadesSeparacao key={empresaAtiva?.id+':'+usuario?.id}/>;
  if(tela==='logisticaSaidaConferencia')return <SaidaConferencia key={empresaAtiva?.id+':'+usuario?.id}/>;
  if(tela==='logisticaEntradaCompras')return <Suspense fallback={<p>Carregando Entrada Compras…</p>}><EntradaCompras key={empresaAtiva?.id+':'+usuario?.id} escopo={empresaAtiva?.id+':'+usuario?.id}/></Suspense>;
  if(tela==='logisticaAvarias'||tela==='logisticaBarracoes')return <Suspense fallback={<p>Carregando cadastro…</p>}><CadastrosSeminovos key={tela+empresaAtiva?.id} tipo={tela==='logisticaAvarias'?'avarias':'barracoes'}/></Suspense>;
  if(tela==='logisticaExcecoesSerie')return <Suspense fallback={<p>Carregando exceções…</p>}><ExcecoesSerie key={empresaAtiva?.id}/></Suspense>;
  if(tela==='logisticaBuscaProduto')return <Suspense fallback={<p role="status">Carregando busca…</p>}><BuscaProduto key={empresaAtiva?.id}/></Suspense>;
  if(tela==='logisticaIdentificacao')return <Suspense fallback={<p role="status">Carregando identificação…</p>}><IdentificacaoProdutos key={empresaAtiva?.id}/></Suspense>;
  if(tela==='logisticaEnderecamentoProduto')return <Suspense fallback={<p role="status">Carregando endereçamento…</p>}><EnderecamentoProduto key={empresaAtiva?.id+':'+usuario?.id} escopo={empresaAtiva?.id+':'+usuario?.id}/></Suspense>;
  if(tela==='logisticaConferencia')return <Suspense fallback={<p role="status">Carregando conferência…</p>}><ConferenciaEstoque key={empresaAtiva?.id} usuario={usuario}/></Suspense>;
  if(tela==='logisticaContagens')return <Suspense fallback={<p role="status">Carregando contagens…</p>}><BalancoWms key={`${empresaAtiva?.id}:${tela}`} usuario={usuario}/></Suspense>;
  if (['logisticaProdutos','logisticaEstoque','logisticaEnderecos','logisticaEnderecamento','logisticaMovimentos','logisticaMapa'].includes(tela)) {
    return <Suspense fallback={<p role="status">Carregando armazenagem...</p>}><Armazenagem key={`${empresaAtiva?.id}:${tela}`} tela={tela} usuario={usuario} /></Suspense>;
  }
  return <LogisticaDocumentos tela={tela} usuario={usuario} empresaAtiva={empresaAtiva} />;
}

function LogisticaDocumentos({ tela, usuario, empresaAtiva }: { tela: TelaLogistica; usuario?: UsuarioLogado | null; empresaAtiva?: EmpresaUsuario | null }) {
  const [notas, setNotas] = useState<RegistroGenerico[]>([]);
  const [mdfes, setMdfes] = useState<RegistroGenerico[]>([]);
  const [percursos, setPercursos] = useState<RegistroGenerico[]>([]);
  const [veiculos, setVeiculos] = useState<RegistroGenerico[]>([]);
  const [motoristas, setMotoristas] = useState<RegistroGenerico[]>([]);
  const [transportadoras, setTransportadoras] = useState<RegistroGenerico[]>([]);
  const [filtrosMdfes, setFiltrosMdfes] = useState<RegistroGenerico>({ data_inicial: '', data_final: '' });
  const [carregando, setCarregando] = useState(false);
  const [produtosNota, setProdutosNota] = useState<{ nota: RegistroGenerico; itens: RegistroGenerico[] } | null>(null);
  const [carregandoProdutosNota, setCarregandoProdutosNota] = useState(false);
  const [detalheMdfeGlobal, setDetalheMdfeGlobal] = useState<RegistroGenerico | null>(null);
  const [eventosMdfeGlobal, setEventosMdfeGlobal] = useState<{ titulo: string; eventos: RegistroGenerico[] } | null>(null);
  const [sincronizandoMdfeGlobalId, setSincronizandoMdfeGlobalId] = useState('');
  const [erro, setErro] = useState('');
  const [mensagem, setMensagem] = useState('');

  async function carregar() {
    setCarregando(true);
    setErro('');
    try {
      if (tela === 'logisticaNotas') setNotas(await listarNotasLogistica());
      if (tela === 'logisticaMdfes') setMdfes(await listarMdfesLogistica(filtrosMdfes));
      if (tela === 'logisticaPercursos') setPercursos(await listarPercursosLogistica());
      if (tela === 'logisticaVeiculos') {
        const [listaVeiculos, listaMotoristas] = await Promise.all([listarVeiculosFrota(), listarMotoristasFrota()]);
        setVeiculos(listaVeiculos);
        setMotoristas(listaMotoristas);
      }
      if (tela === 'logisticaMotoristas') setMotoristas(await listarMotoristasFrota());
      if (tela === 'logisticaTransportadoras') setTransportadoras(await listarTransportadoras());
    } catch (error) {
      setErro(error instanceof Error ? error.message : 'Falha ao carregar Logistica.');
    } finally {
      setCarregando(false);
    }
  }

  async function abrirEventosMdfeGlobal(mdfe: RegistroGenerico) {
    const eventos = await listarEventosMdfeLogistica(Number(mdfe.id));
    setEventosMdfeGlobal({ titulo: `Eventos MDF-e ${String(mdfe.numero ?? '')}`, eventos });
  }

  async function abrirDetalheMdfeGlobal(mdfe: RegistroGenerico) {
    if (!mdfe?.id) return;
    setDetalheMdfeGlobal(await obterMdfeLogistica(Number(mdfe.id)));
  }

  async function sincronizarMdfeGlobal(mdfe: RegistroGenerico) {
    if (!mdfe?.id) return;
    setSincronizandoMdfeGlobalId(String(mdfe.id));
    try {
      const retorno = await sincronizarEventosMdfeLogistica(Number(mdfe.id));
      setMdfes(await listarMdfesLogistica(filtrosMdfes));
      if (detalheMdfeGlobal?.id && Number(detalheMdfeGlobal.id) === Number(mdfe.id)) {
        setDetalheMdfeGlobal(await obterMdfeLogistica(Number(mdfe.id)));
      }
      setMensagem(`MDF-e atualizado pela SEFAZ: ${rotuloSituacaoMdfe((retorno as any).status_atualizado ?? mdfe.situacao_mdfe ?? 'evento consultado')}.`);
    } finally {
      setSincronizandoMdfeGlobalId('');
    }
  }

  useEffect(() => {
    if (tela !== 'logisticaCargas'&&tela!=='logisticaVeiculosTransportadora') carregar();
  }, [tela]);

  async function abrirProdutosNota(nota: RegistroGenerico) {
    const notaId = Number(nota.nota_id ?? nota.id);
    if (!notaId) {
      setErro('Nota sem identificador para consultar produtos.');
      return;
    }
    setCarregandoProdutosNota(true);
    setProdutosNota(null);
    try {
      setProdutosNota(await listarProdutosNotaLogistica(notaId));
    } catch (error) {
      setErro(error instanceof Error ? error.message : 'Falha ao consultar produtos da nota.');
    } finally {
      setCarregandoProdutosNota(false);
    }
  }

  if(tela==='logisticaVeiculosTransportadora')return <CadastroVeiculosTransportadora/>;
  if (tela === 'logisticaCargas') return <CargasLogistica usuario={usuario} empresaAtiva={empresaAtiva} />;
  if (tela === 'logisticaConfiguracoes') return <ConfiguracoesLogistica />;
  if (erro) return <div className="alerta">{erro}</div>;

  if (tela === 'logisticaPercursos') {
    return <CadastroLogistica titulo="Percursos por UF" subtitulo="Consulta e manutencao da rota usada para MDF-e." linhas={percursos} carregar={carregar} carregando={carregando} salvar={salvarPercursoLogistica} excluir={excluirPercursoLogistica} campos={[{ nome: 'uf_destino', rotulo: 'UF destino' }, { nome: 'uf_percurso', rotulo: 'UF percurso' }, { nome: 'ordem', rotulo: 'Ordem', tipo: 'number' }, { nome: 'gera_mdfe', rotulo: 'Gera MDF-e', tipo: 'checkbox' }, { nome: 'ativo', rotulo: 'Ativo', tipo: 'checkbox' }]} colunas={[{ chave: 'uf_destino', titulo: 'UF destino' }, { chave: 'uf_percurso', titulo: 'UF percurso' }, { chave: 'ordem', titulo: 'Ordem' }, { chave: 'gera_mdfe', titulo: 'Gera MDF-e', render: (l) => l.gera_mdfe ? 'Sim' : 'Nao' }, { chave: 'ativo', titulo: 'Ativo', render: (l) => l.ativo ? 'Sim' : 'Nao' }]} />;
  }

  if (tela === 'logisticaVeiculos') {
    return <CadastroLogistica titulo="Veiculos" subtitulo="Cadastro operacional e dados fiscais usados no MDF-e." linhas={veiculos} carregar={carregar} carregando={carregando} salvar={salvarVeiculoFrota} excluir={excluirVeiculoFrota} campos={[{ nome: 'placa', rotulo: 'Placa' }, { nome: 'modelo', rotulo: 'Modelo' }, { nome: 'motorista_id', rotulo: 'Motorista', tipo: 'select', opcoes: motoristas, texto: 'nome' }, { nome: 'odometro_atual', rotulo: 'Odometro', tipo: 'number' }, { nome: 'rntrc', rotulo: 'RNTRC' }, { nome: 'tipo_rodado_mdfe', rotulo: 'Tipo rodado MDF-e', tipo: 'select', opcoes: opcoesMdfe.tipoRodado, valor: 'codigo', texto: 'descricao' }, { nome: 'tipo_carroceria_mdfe', rotulo: 'Tipo carroceria MDF-e', tipo: 'select', opcoes: opcoesMdfe.tipoCarroceria, valor: 'codigo', texto: 'descricao' }, { nome: 'uf_licenciamento_mdfe', rotulo: 'UF licenciamento MDF-e' }, { nome: 'tara_kg_mdfe', rotulo: 'Tara KG', tipo: 'number' }, { nome: 'capacidade_kg_mdfe', rotulo: 'Capacidade KG', tipo: 'number' }, { nome: 'capacidade_m3_mdfe', rotulo: 'Capacidade M3 MDF-e', tipo: 'number' }, { nome:'capacidade_expedicao_m3',rotulo:'Capacidade Expedição (m³)',tipo:'number' }, { nome: 'ativo', rotulo: 'Ativo', tipo: 'checkbox' }]} colunas={[{ chave: 'placa', titulo: 'Placa' }, { chave: 'modelo', titulo: 'Modelo' }, { chave: 'motorista_nome', titulo: 'Motorista' }, {chave:'capacidade_expedicao_m3',titulo:'Capacidade Expedição (m³)',render:l=>l.capacidade_expedicao_m3==null?'-':numero(l.capacidade_expedicao_m3,3)},{ chave: 'tipo_rodado_mdfe', titulo: 'Rodado' }, { chave: 'tipo_carroceria_mdfe', titulo: 'Carroceria' }, { chave: 'uf_licenciamento_mdfe', titulo: 'UF' }, { chave: 'ativo', titulo: 'Ativo', render: (l) => l.ativo ? 'Sim' : 'Nao' }]} />;
  }

  if (tela === 'logisticaMotoristas') {
    return <CadastroLogistica titulo="Motoristas" subtitulo="Mesmo cadastro operacional da Frota." linhas={motoristas} carregar={carregar} carregando={carregando} salvar={salvarMotoristaFrota} excluir={excluirMotoristaFrota} campos={[{ nome: 'codigo_decis', rotulo: 'Codigo' }, { nome: 'nome', rotulo: 'Nome' }, { nome: 'cpf', rotulo: 'CPF' }, { nome: 'ativo', rotulo: 'Ativo', tipo: 'checkbox' }]} colunas={[{ chave: 'codigo_decis', titulo: 'Codigo' }, { chave: 'nome', titulo: 'Nome' }, { chave: 'cpf', titulo: 'CPF' }, { chave: 'ativo', titulo: 'Ativo', render: (l) => l.ativo ? 'Sim' : 'Nao' }]} />;
  }

  if (tela === 'logisticaTransportadoras') {
    return <CadastroLogistica titulo="Transportadoras" subtitulo="Mesmo cadastro usado em Cotacao de Frete." linhas={transportadoras} carregar={carregar} carregando={carregando} salvar={salvarTransportadora} excluir={excluirTransportadora} campos={[{ nome: 'codigo_interno', rotulo: 'Codigo' }, { nome: 'razao_social', rotulo: 'Razao social' }, { nome: 'nome_fantasia', rotulo: 'Nome fantasia' }, { nome: 'documento', rotulo: 'Documento' }, { nome: 'email', rotulo: 'E-mail' }, { nome: 'telefone', rotulo: 'Telefone' }, { nome: 'responsavel', rotulo: 'Responsavel' }, { nome: 'ativa', rotulo: 'Ativa', tipo: 'checkbox' }]} colunas={[{ chave: 'codigo_interno', titulo: 'Codigo' }, { chave: 'nome_fantasia', titulo: 'Nome fantasia' }, { chave: 'razao_social', titulo: 'Razao social' }, { chave: 'documento', titulo: 'Documento' }, { chave: 'email', titulo: 'E-mail' }, { chave: 'ativa', titulo: 'Ativa', render: (l) => l.ativa ? 'Sim' : 'Nao' }]} />;
  }

  if (tela === 'logisticaMdfes') {
    return <section className="logisticaPainel pimTelaAvancada">
      <ModalAvisoLogistica titulo="Mensagem" mensagem={mensagem} tipo="sucesso" aoFechar={() => setMensagem('')} />
      <div className="formCadastro logisticaFiltros logisticaFiltrosLinha">
        <label>Data inicial<input type="date" value={String(filtrosMdfes.data_inicial ?? '')} onChange={(e) => setFiltrosMdfes({ ...filtrosMdfes, data_inicial: e.target.value })} /></label>
        <label>Data final<input type="date" value={String(filtrosMdfes.data_final ?? '')} onChange={(e) => setFiltrosMdfes({ ...filtrosMdfes, data_final: e.target.value })} /></label>
        <button type="button" className="primary" onClick={() => carregar().catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao filtrar MDF-es.'))}>Filtrar</button>
        <button type="button" className="ghost" onClick={() => { const vazio = { data_inicial: '', data_final: '' }; setFiltrosMdfes(vazio); listarMdfesLogistica(vazio).then(setMdfes).catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao limpar filtros.')); }}>Limpar</button>
      </div>
      <TabelaLogistica titulo="MDF-es" subtitulo="Consulta dos MDF-es alimentados banco a banco." linhas={mdfes} carregando={carregando} colunas={[{ chave: 'numero', titulo: 'Numero', render: (l) => <button type="button" className="ghost logisticaLinkTabela" onClick={() => abrirDetalheMdfeGlobal(l).catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao abrir MDF-e.'))}>{String(l.numero ?? '-')}</button> }, { chave: 'serie', titulo: 'Serie' }, { chave: 'data_movimento_mdfe', titulo: 'Data', render: (l) => dataHoraBr(l.data_movimento_mdfe ?? l.data_hora_autorizacao ?? l.criado_em ?? l.data_hora_emissao) }, { chave: 'chave_acesso', titulo: 'Chave', render: (l) => <TextoCopiavel valor={l.chave_acesso} pequeno /> }, { chave: 'uf_descarga', titulo: 'UF destino' }, { chave: 'valor_total', titulo: 'Valor', render: (l) => moeda(l.valor_total) }, { chave: 'placa_veiculo', titulo: 'Veiculo' }, { chave: 'motorista', titulo: 'Motorista' }, { chave: 'situacao_mdfe', titulo: 'Situacao', render: (l) => { const status = String(l.status_transmissao ?? l.situacao_mdfe ?? l.situacao ?? '-'); return <button type="button" className="ghost logisticaLinkTabela" onClick={() => abrirEventosMdfeGlobal(l).catch(() => undefined)}><Chip tipo={tipoChipSituacaoMdfe(status)}>{rotuloSituacaoMdfe(status)}</Chip></button>; } }, { chave: 'eventos_mdfe', titulo: 'Eventos', render: (l) => <button type="button" className="ghost logisticaLinkTabela" onClick={() => abrirEventosMdfeGlobal(l).catch(() => undefined)}>Eventos</button> }, { chave: 'buscar_sefaz_mdfe', titulo: '🏛️ SEFAZ', render: (l) => <button type="button" className="ghost logisticaLinkTabela" disabled={sincronizandoMdfeGlobalId === String(l.id)} onClick={() => sincronizarMdfeGlobal(l).catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao buscar eventos na SEFAZ.'))}>🏛️ Buscar</button> }, { chave: 'quantidade_notas_ativas', titulo: 'Notas' }]} />
      <ModalLogistica aberto={Boolean(detalheMdfeGlobal)} titulo={`MDF-e ${String(detalheMdfeGlobal?.numero ?? '')}`} subtitulo={`Serie ${String(detalheMdfeGlobal?.serie ?? '-')} - ${rotuloSituacaoMdfe(detalheMdfeGlobal?.status_transmissao ?? detalheMdfeGlobal?.situacao_mdfe ?? detalheMdfeGlobal?.situacao ?? 'Sem situacao')}`} telaCheia aoFechar={() => setDetalheMdfeGlobal(null)}>
        {detalheMdfeGlobal && <div className="logisticaDetalheCarga">
          <div className="rodapeAcoes logisticaAcoesDetalhe">
            <button type="button" className="ghost" onClick={() => abrirEventosMdfeGlobal(detalheMdfeGlobal).catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao abrir eventos.'))}>Eventos</button>
            <button type="button" className="ghost" disabled={sincronizandoMdfeGlobalId === String(detalheMdfeGlobal.id)} onClick={() => sincronizarMdfeGlobal(detalheMdfeGlobal).catch((error) => setErro(error instanceof Error ? error.message : 'Falha ao buscar eventos na SEFAZ.'))}><RefreshCw size={15} />🏛️ SEFAZ</button>
          </div>
          <div className="logisticaMiniMetricas">
            <article className="logisticaMetricaChave"><small>Chave</small><strong><TextoCopiavel valor={detalheMdfeGlobal.chave_acesso} /></strong></article>
            <article><small>Valor total</small><strong>{moeda(detalheMdfeGlobal.valor_total)}</strong></article>
            <article><small>UF destino</small><strong>{String(detalheMdfeGlobal.uf_descarga ?? '-')}</strong></article>
            <article><small>Emissao</small><strong>{dataHoraBr(detalheMdfeGlobal.data_hora_emissao)}</strong></article>
            <article><small>Veiculo</small><strong>{String(detalheMdfeGlobal.placa_veiculo ?? '-')}</strong></article>
            <article><small>Motorista</small><strong>{String(detalheMdfeGlobal.motorista ?? '-')}</strong></article>
            <article><small>Situacao</small><strong>{rotuloSituacaoMdfe(detalheMdfeGlobal.status_transmissao ?? detalheMdfeGlobal.situacao_mdfe ?? detalheMdfeGlobal.situacao)}</strong></article>
            <article><small>Protocolo</small><strong>{String(detalheMdfeGlobal.protocolo_autorizacao ?? '-')}</strong></article>
          </div>
          <TabelaLogistica titulo="Notas do MDF-e" subtitulo="Todas as notas vinculadas ao manifesto selecionado." linhas={detalheMdfeGlobal.notas ?? []} colunas={[{ chave: 'numero', titulo: 'NF' }, { chave: 'chave_acesso', titulo: 'Chave NF', render: (l) => <TextoCopiavel valor={l.chave_acesso} pequeno /> }, { chave: 'nome_cliente', titulo: 'Cliente' }, { chave: 'cidade_destino', titulo: 'Cidade' }, { chave: 'uf_destino', titulo: 'UF' }, { chave: 'data_emissao', titulo: 'Emissao', render: (l) => dataBr(l.data_emissao) }, { chave: 'valor_total', titulo: 'Valor', render: (l) => moeda(l.valor_total) }, { chave: 'numero_carga', titulo: 'Carga' }]} />
        </div>}
      </ModalLogistica>
      <ModalLogistica aberto={Boolean(eventosMdfeGlobal)} titulo={String(eventosMdfeGlobal?.titulo ?? 'Eventos MDF-e')} subtitulo="Historico registrado no portal e retornado pela SEFAZ." aoFechar={() => setEventosMdfeGlobal(null)}>
        <TabelaLogistica
          titulo="Eventos do MDF-e"
          subtitulo="Historico fiscal gravado para consulta."
          linhas={eventosMdfeGlobal?.eventos ?? []}
          colunas={[
            { chave: 'tipo_evento', titulo: 'Evento', render: (l) => <Chip tipo={tipoChipSituacaoMdfe(l.tipo_evento)}>{String(l.tipo_evento ?? '-')}</Chip> },
            { chave: 'codigo_evento', titulo: 'Codigo' },
            { chave: 'descricao_evento', titulo: 'Descricao' },
            { chave: 'protocolo', titulo: 'Protocolo', render: (l) => <TextoCopiavel valor={l.protocolo} pequeno /> },
            { chave: 'data_hora_evento', titulo: 'Data/Hora', render: (l) => dataHoraBr(l.data_hora_evento) },
            { chave: 'origem', titulo: 'Origem' },
            { chave: 'xmotivo', titulo: 'Motivo' }
          ]}
        />
      </ModalLogistica>
    </section>;
  }

  return <>
    <TabelaLogistica
      titulo="Notas Fiscais"
      subtitulo="Consulta das NF-es alimentadas banco a banco."
      linhas={notas}
      carregando={carregando}
      colunas={[
        { chave: 'numero', titulo: 'Numero', render: (l) => <button type="button" className="ghost logisticaLinkTabela" title="Ver produtos da nota" onClick={() => abrirProdutosNota(l)}>{String(l.numero ?? '-')}</button> },
        { chave: 'serie', titulo: 'Serie' },
        { chave: 'chave_acesso', titulo: 'Chave', render: (l) => <TextoCopiavel valor={l.chave_acesso} pequeno /> },
        { chave: 'nome_cliente', titulo: 'Cliente' },
        { chave: 'situacao_documento', titulo: 'Situacao', render: (l) => maiusculo(l.serie) === 'R' ? <span title="Romaneio e nao emite MDF-e."><Chip tipo="romaneio">Romaneio</Chip></span> : maiusculo(l.serie) === 'PV' ? <span title="Pedido e nao emite MDF-e."><Chip tipo="pedido">Pedido</Chip></span> : <Chip tipo={tipoChipSituacaoNota(l.situacao_documento)}>{String(l.situacao_documento ?? '-')}</Chip> },
        { chave: 'uf_destino', titulo: 'UF' },
        { chave: 'data_emissao', titulo: 'Emissao', render: (l) => dataBr(l.data_emissao) },
        { chave: 'valor_total', titulo: 'Valor', render: (l) => moeda(l.valor_total) },
        { chave: 'possui_mdfe_ativo', titulo: 'MDF-e', render: (l) => l.possui_mdfe_ativo ? 'Sim' : 'Nao' }
      ]}
    />
    <ProdutosNotaModal
      aberto={Boolean(produtosNota) || carregandoProdutosNota}
      carregando={carregandoProdutosNota}
      dados={produtosNota}
      aoFechar={() => {
        setProdutosNota(null);
        setCarregandoProdutosNota(false);
      }}
    />
  </>;
}

