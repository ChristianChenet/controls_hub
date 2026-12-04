import {registrarCompressaoJson} from './http/compressaoJson.js';
import {gerarPdfEdiTransportadora} from './modulos/logistica/pdfEdiTransportadora.js';
import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import Fastify from 'fastify';
import { createHash, randomBytes } from 'node:crypto';
import { Socket } from 'node:net';
import { registrarRotasRevisaoCadastro } from './modulos/cadastro_produto_central/rotasRevisaoCadastro.js';
import { registrarRotasWms } from './modulos/logistica/rotasWms.js';
import { ambiente } from './configuracao/ambiente.js';
import { registrarRotasAmazon } from './modulos/marketplace_amazon/rotasAmazon.js';
import { registrarRotasMarketplace } from './modulos/marketplace_mercado_livre/rotasMarketplace.js';
import { consultarUm } from './banco/conexao.js';
import { falha, sucesso } from './http/respostas.js';
import {
  buscarUsuariosPorLogin,
  alterarSenhaUsuario,
  excluirEmpresa,
  excluirPerfil,
  excluirUsuario,
  listarCodigosPermissaoUsuario,
  listarAcoesPermissao,
  listarAuditorias,
  listarEmpresasAdministracao,
  listarEmpresasDoUsuario,
  listarPerfisAdministracao,
  listarPermissoesPerfil,
  listarParametrosSistema,
  listarMotivosEscolhaTransportadora,
  listarMotivosPrejuizoLogistico,
  listarOrigensComerciaisCotacao,
  listarTelasFonte,
  listarUsuariosAdministracao,
  obterPreferenciasInterfaceUsuario,
  obterValorParametroSistema,
  registrarAuditoria,
  salvarEmpresa,
  salvarParametroSistema,
  salvarMotivoEscolhaTransportadora,
  salvarMotivoPrejuizoCotacao,
  salvarMotivoPrejuizoLogistico,
  salvarPerfil,
  salvarPreferenciasInterfaceUsuario,
  salvarPermissoesPerfil,
  salvarUsuario,
  verificarSenhaUsuario
} from './modulos/administracao/repositorioAdministracao.js';
import {
  listarConfiguracoesEmailAdministracao,
  obterConfiguracaoEmailPorId,
  obterConfiguracaoEmailUsuario,
  registrarResultadoTesteEmailPorId,
  registrarResultadoTesteEmail,
  salvarConfiguracaoEmailUsuario
} from './modulos/administracao/repositorioEmailUsuario.js';
import {
  buscarModuloCotacaoFrete,
  excluirEtapaKanban,
  excluirTransportadora,
  listarEtapasKanban,
  listarTransportadoras,
  salvarEtapaKanban,
  salvarTransportadora
} from './modulos/cotacao_frete/repositorioCadastrosCotacao.js';
import {
  autenticarPortalTransportadora,
  gerarAcessoPortalTransportadora,
  listarCotacoesPortalTransportadora,
  obterIdentidadePortalTransportadora,
  registrarAcessoPortalTransportadora
} from './modulos/cotacao_frete/repositorioPortalTransportadora.js';
import {
  listarCotacoesFrete,
  listarItensPublicosPorToken,
  listarKanbanCotacao,
  adicionarTransportadoraCotacao,
  excluirTransportadoraCotacao,
  alterarEtapaCotacao,
  avancarEtapaAposEnvio,
  atualizarFluxoCotacaoErp,
  bloquearCotacaoPorErp,
  escolherTransportadora,
  alterarValorFreteManual,
  obterCotacaoFrete,
  obterIndicadoresCotacao,
  listarOpcoesFiltrosDashboardCotacao,
  obterResumoPublicoPorToken,
  marcarTransportadoraSolicitadaPorLink,
  registrarRespostaTransportadora,
  registrarTokenCotacao,
  registrarTimelineCotacao,
  registrarUrlTokenCotacao,
  registrarVisualizacaoToken,
  listarCotacoesPendentesErp,
  receberCotacaoErp,
  reprocessarEscolhasAutomaticasTransportadoraPedido,
  sincronizarStatusCotacoes
} from './modulos/cotacao_frete/repositorioCotacaoFrete.js';
import {
  atualizarFornecedorEnvio,
  concluirEnvio,
  criarEnvioCotacao,
  listarPedidosAptosEnvioMassa,
  prepararEnvioMassa,
  registrarFornecedorEnvio
} from './modulos/cotacao_frete/repositorioEnvioMassa.js';
import {
  alterarStatusProduto,
  consultarSqlServerPim,
  compararProdutoComIa,
  desvincularAssetProduto,
  duplicarProduto,
  executarCargaSqlServerPim,
  excluirConsultaSqlServerPim,
  excluirFonteComparacao,
  excluirAtributo,
  excluirMapeamentoAtributoCanal,
  excluirProduto,
  exportarProdutos,
  listarCargasSqlServerPim,
  listarFontesComparacao,
  obterDeParaConcorrente,
  listarAssets,
  listarCandidatosMidiaProduto,
  listarAtributos,
  listarAuditoriaPim,
  listarAtributosComparacao,
  listarCoberturaComparacaoConcorrentes,
  listarComparacoesProduto,
  carregarFonteComparacao,
  listarCanais,
  obterMatrizComparacaoProduto,
  salvarConsolidadoComparacaoProduto,
  listarComponentes,
  listarConfiguracoesModulo,
  listarConexoesSqlServerPim,
  listarConsultasSqlServerPim,
  listarGruposAtributos,
  listarImportacoes,
  listarMapeamentosAtributosCanais,
  listarProdutos,
  listarScoreCanais,
  listarWorkflowAprovacoes,
  obterDashboardPim,
  obterProdutoCompleto,
  registrarImportacao,
  restaurarProduto,
  salvarAsset,
  salvarAtributo,
  salvarCanal,
  salvarComponente,
  salvarConfiguracoesModulo,
  salvarConexaoSqlServerPim,
  salvarComparacaoAnuncio,
  salvarAtributosComparacao,
  salvarConsultaSqlServerPim,
  salvarFonteComparacao,
  salvarMapeamentoAtributoCanal,
  salvarProduto,
  testarConexaoSqlServerPim,
  extrairAnuncioComparacao,
  testarIaCadastroProdutoCentral,
  vincularAssetsProdutos
} from './modulos/cadastro_produto_central/repositorioCadastroProdutoCentral.js';
import {
  atualizarEmailNotificacaoVendedorBi,
  duplicarDashboardBi,
  exportarDashboardBi,
  excluirConsultaBi,
  excluirDashboardBi,
  excluirFonteDadosBi,
  excluirPaginaBi,
  excluirPermissaoDashboardBi,
  excluirWidgetBi,
  executarConsultaBi,
  executarWidgetBi,
  garantirEstruturaAuxiliarBi,
  listarConsultasBi,
  listarDashboardsBi,
  listarFinanceiroReceberBi,
  listarOpcoesFiltrosFinanceiroReceberBi,
  listarFontesDadosBi,
  listarLogsBi,
  listarVendedoresReceberSemEmailBi,
  listarTemplatesBi,
  obterDashboardBi,
  obterMotoristaVinculadoUsuarioBi,
  importarDashboardBi,
  publicarDashboardBi,
  salvarConsultaBi,
  salvarDashboardBi,
  salvarFonteDadosBi,
  salvarFiltrosDashboardBi,
  salvarPaginaBi,
  salvarPermissaoDashboardBi,
  salvarWidgetBi,
  testarFonteDadosBi
} from './modulos/business_intelligence/repositorioBusinessIntelligence.js';
import {
  cancelarApontamentosKmFrota,
  cancelarDespesasFrota,
  excluirRegistroFrota,
  excluirApontamentoKmFrota,
  importarDespesasFrota,
  garantirEstruturaFrota,
  listarConfiguracoesFrota,
  listarDepartamentosFrota,
  listarApontamentosKmFrota,
  listarDespesasFrota,
  listarDespesasTiposFrota,
  listarFornecedoresFrota,
  listarHistoricoApontamentoKmFrota,
  listarHistoricoDespesaFrota,
  listarMotivosCancelamentoFrota,
  listarMotivosSemPedidoFrota,
  listarMotoristasFrota,
  listarPedidosVendaFrota,
  listarTiposDespesasFrota,
  listarVeiculosFrota,
  obterCalendarioKmFrota,
  obterContextoKmFrota,
  obterIndicadoresFrota,
  obterMapeamentoImportacaoFrota,
  obterResumoIntegracaoFrota,
  registrarStatusIntegracaoFrota,
  salvarApontamentoKmFrota,
  salvarConfiguracoesFrota,
  salvarDepartamentoFrota,
  salvarDespesaFrota,
  salvarDespesaTipoFrota,
  salvarFornecedorFrota,
  salvarMapeamentoImportacaoFrota,
  salvarMotivoCancelamentoFrota,
  salvarMotivoSemPedidoFrota,
  salvarMotoristaFrota,
  gerarUsuarioMotoristaFrota,
  gerarUsuarioMotoristaPessoaBi,
  salvarPedidoVendaFrota,
  salvarTipoDespesaFrota,
  salvarVeiculoFrota,
  validarApontamentosKmFrota,
  validarDespesasFrota
} from './modulos/frota/repositorioFrota.js';
import {
  adicionarNotaCargaLogistica,
  cancelarSolicitacaoMdfeLogistica,
  encerrarSolicitacaoMdfeLogistica,
  excluirCargaLogistica,
  excluirEdiTransportadoraLogistica,
  excluirPercursoUfLogistica,
  finalizarCargaLogistica,
  gerarMdfeLogistica,
  adicionarNotaEdiTransportadoraLogistica,
  gerarEdisTransportadoraLogistica,
  listarEventosMdfeLogistica,
  listarConfiguracoesLogistica,
  listarCargasLogistica,
  listarEdisTransportadoraLogistica,
  listarMdfesLogistica,
  listarNotasComCargaMdfeLogistica,
  listarNotasLogistica,
  listarPercursosUfLogistica,
  listarProdutosNotaLogistica,
  listarSolicitacoesMdfeParaEncerrarLogistica,
  obterDamdfeLogistica,
  obterCargaLogistica,
  obterEdiTransportadoraLogistica,
  obterMdfeLogistica,
  obterRomaneioLogistica,
  prepararGeracaoMdfeLogistica,
  registrarAutorizacaoMdfeLogistica,
  reabrirCargaLogistica,
  removerNotaEdiTransportadoraLogistica,
  removerNotaCargaLogistica,
  removerNotaSolicitacaoMdfeLogistica,
  salvarCargaLogistica,
  salvarConfiguracoesLogistica,
  salvarPercursoUfLogistica,
  sincronizarEventosMdfeLogistica,
  transmitirMdfeLogistica,
  trocarTransportadoraNotasEdiLogistica
} from './modulos/logistica/repositorioLogistica.js';
import { exigirSuperadmin, obterUsuarioSessao } from './seguranca/sessao.js';
import { enviarEmail, testarConfiguracaoEmail } from './servicos/email.js';

function htmlSeguro(valor: unknown) {
  return String(valor ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function somenteDigitosApp(valor: unknown) {
  return String(valor ?? '').replace(/\D/g, '');
}

function dataHoraBrApp(valor: unknown) {
  if (!valor) return '';
  const data = new Date(String(valor));
  if (Number.isNaN(data.getTime())) return String(valor);
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  }).format(data).replace(',', '');
}

function numeroBrApp(valor: unknown, casas = 2) {
  const numero = Number(valor ?? 0);
  return new Intl.NumberFormat('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas }).format(Number.isFinite(numero) ? numero : 0);
}

function formatarCnpjCpfApp(valor: unknown) {
  const digitos = somenteDigitosApp(valor);
  if (digitos.length === 14) return digitos.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
  if (digitos.length === 11) return digitos.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4');
  return String(valor ?? '');
}

function formatarCepApp(valor: unknown) {
  const digitos = somenteDigitosApp(valor);
  return digitos.length === 8 ? digitos.replace(/^(\d{2})(\d{3})(\d{3})$/, '$1.$2-$3') : String(valor ?? '');
}

const code128Patterns = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213',
  '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132',
  '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211',
  '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331',
  '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111',
  '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214',
  '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141',
  '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141',
  '114131', '311141', '411131', '211412', '211214', '211232', '2331112'
];

function code128CSvgApp(valor: unknown) {
  const digitos = somenteDigitosApp(valor);
  if (!digitos || digitos.length % 2 !== 0) return '';
  const valores = [105];
  for (let indice = 0; indice < digitos.length; indice += 2) {
    valores.push(Number(digitos.slice(indice, indice + 2)));
  }
  const checksum = valores.reduce((total, codigo, indice) => total + codigo * (indice === 0 ? 1 : indice), 0) % 103;
  const codigos = [...valores, checksum, 106];
  const larguraModulo = 1.45;
  const altura = 62;
  let x = 0;
  const barras: string[] = [];
  for (const codigo of codigos) {
    const padrao = code128Patterns[codigo] ?? '';
    for (let indice = 0; indice < padrao.length; indice += 1) {
      const largura = Number(padrao[indice]) * larguraModulo;
      if (indice % 2 === 0) barras.push(`<rect x="${x.toFixed(2)}" y="0" width="${largura.toFixed(2)}" height="${altura}" />`);
      x += largura;
    }
  }
  return `<svg class="barcodeSvg" viewBox="0 0 ${x.toFixed(2)} ${altura}" preserveAspectRatio="none" role="img" aria-label="Codigo de barras"><rect width="100%" height="100%" fill="#fff"/>${barras.join('')}</svg>`;
}

function montarDamdfeHtml(payload: { solicitacao: any; notas: any[]; configuracoes: any }) {
  const { solicitacao, notas, configuracoes } = payload;
  const ambiente = solicitacao.ambiente_transmissao === 'PRODUCAO' ? 'PRODUCAO' : 'HOMOLOGACAO';
  const status = String(solicitacao.status_transmissao || solicitacao.situacao || '').toUpperCase();
  const cancelado = status.includes('CANCEL');
  const encerrado = status.includes('ENCERR');
  const passouFiscalizacao = status.includes('FISCALIZACAO') || status.includes('FISCALIZAÇÃO') || status.includes('PASSOU');
  const chave = somenteDigitosApp(solicitacao.chave_acesso);
  const logoEmpresa = solicitacao.caminho_logo || '/brand/logo-s-novo.jpg';
  const razaoSocial = configuracoes.emitenteRazaoSocial || solicitacao.razao_social || '';
  const nomeFantasia = configuracoes.emitenteNomeFantasia || solicitacao.nome_fantasia || razaoSocial;
  const cnpj = configuracoes.emitenteCnpj || solicitacao.cnpj || '';
  const quantidadeNfe = notas.length;
  const pesoTotal = notas.reduce((total, nota) => total + Number(nota.peso_total ?? 0), 0);
  const valorTotal = notas.reduce((total, nota) => total + Number(nota.valor_total ?? 0), 0);
  const dataEmissao = dataHoraBrApp(solicitacao.criado_em);
  const protocolo = solicitacao.protocolo_autorizacao || 'Pendente';
  const observacaoCancelamento = cancelado
    ? `<div class="cancelamento"><b>Cancelamento:</b> ${htmlSeguro(dataHoraBrApp(solicitacao.data_hora_cancelamento || solicitacao.alterado_em))} &nbsp; <b>Protocolo:</b> ${htmlSeguro(solicitacao.protocolo_cancelamento || 'Nao informado')} &nbsp; <b>Motivo:</b> ${htmlSeguro(solicitacao.mensagem_transmissao || '')}</div>`
    : '';
  return `<main class="damdfePagina">
    ${cancelado ? '<div class="marcaCancelado">CANCELADO</div>' : ''}
    ${encerrado ? '<div class="marcaEncerrado">ENCERRADO</div>' : ''}
    ${passouFiscalizacao && !cancelado && !encerrado ? '<div class="marcaFiscalizacao">PASSOU FISCALIZAÇÃO</div>' : ''}
    <section class="emitenteBox">
      <div class="logoBox"><img src="${htmlSeguro(logoEmpresa)}" alt="Logo da empresa"></div>
      <div class="emitenteDados">
        <h1>${htmlSeguro(nomeFantasia)}</h1>
        <div class="linha"><b>CNPJ</b> ${htmlSeguro(formatarCnpjCpfApp(cnpj))}<b>IE</b> ${htmlSeguro(configuracoes.ieEmitente)}<b>RNTRC</b> ${htmlSeguro(solicitacao.rntrc || '')}</div>
        <div><b>Razao Social</b> ${htmlSeguro(razaoSocial)}</div>
        <div class="linha"><b>Logradouro</b> ${htmlSeguro(configuracoes.emitenteLogradouro)}<b>Nro</b> ${htmlSeguro(configuracoes.emitenteNumero)}</div>
        <div class="linha"><b>Complemento</b> ${htmlSeguro(configuracoes.emitenteComplemento || '')}<b>Bairro</b> ${htmlSeguro(configuracoes.emitenteBairro)}</div>
        <div class="linha"><b>Municipio</b> ${htmlSeguro(configuracoes.emitenteMunicipio)}<b>UF</b> ${htmlSeguro(configuracoes.emitenteUf)}<b>CEP</b> ${htmlSeguro(formatarCepApp(configuracoes.emitenteCep))}</div>
      </div>
    </section>
    <section class="tituloDocumento"><b>DAMDFE</b><span>Documento Auxiliar de Manifesto Eletronico de Documentos Fiscais</span></section>
    ${ambiente !== 'PRODUCAO' ? '<section class="homologacao">SEM VALOR FISCAL - AMBIENTE DE HOMOLOGACAO</section>' : ''}
    ${observacaoCancelamento}
    <section class="controleFiscal">
      <div>CONTROLE DE FISCO</div>
      ${code128CSvgApp(chave)}
    </section>
    <section class="chaveBox"><b>CHAVE DE ACESSO</b><span>${htmlSeguro(chave || 'Aguardando autorizacao')}</span></section>
    <section class="protocoloBox"><b>PROTOCOLO DE AUTORIZACAO DE USO</b><span>${htmlSeguro(protocolo)}</span></section>
    <section class="grade linhaFiscal">
      <div><b>Modelo</b><span>58</span></div>
      <div><b>Serie</b><span>${htmlSeguro(solicitacao.serie_mdfe || '')}</span></div>
      <div><b>Numero</b><span>${htmlSeguro(solicitacao.numero_mdfe || '')}</span></div>
      <div><b>Data e Hora de Emissao</b><span>${htmlSeguro(dataEmissao)}</span></div>
      <div><b>UF Carreg.</b><span>${htmlSeguro(configuracoes.ufCarregamento)}</span></div>
      <div><b>UF Descar.</b><span>${htmlSeguro(solicitacao.uf_destino || '')}</span></div>
    </section>
    <section class="subtitulo">Modal Rodoviario de Carga</section>
    <section class="grade modalResumo">
      <div><b>CIOT</b><span></span></div>
      <div><b>Qtd. CT-e</b><span>0</span></div>
      <div><b>Qtde. CTRC</b><span>0</span></div>
      <div><b>Qnd. NF-e</b><span>${quantidadeNfe}</span></div>
      <div><b>Qtd. NF</b><span>0</span></div>
      <div><b>Peso Total</b><span>${numeroBrApp(pesoTotal, 2)}</span></div>
      <div><b>Valor Total</b><span>R$ ${numeroBrApp(valorTotal, 2)}</span></div>
    </section>
    <section class="veiculoCondutor">
      <div class="blocoVeiculo">
        <div class="cabecalhoBloco">Veiculo</div>
        <div class="grade">
          <div><b>Placa</b><span>${htmlSeguro(solicitacao.placa || '')}</span></div>
          <div><b>UF</b><span>${htmlSeguro(solicitacao.uf_licenciamento_mdfe || configuracoes.emitenteUf || '')}</span></div>
          <div><b>RNTRC</b><span>${htmlSeguro(solicitacao.rntrc || '')}</span></div>
        </div>
      </div>
      <div class="blocoCondutor">
        <div class="cabecalhoBloco">Condutor</div>
        <div class="grade">
          <div><b>CPF</b><span>${htmlSeguro(formatarCnpjCpfApp(solicitacao.motorista_cpf || ''))}</span></div>
          <div><b>Nome</b><span>${htmlSeguro(solicitacao.motorista_nome || '')}</span></div>
        </div>
      </div>
    </section>
    <section class="valePedagio">
      <div class="cabecalhoBloco">Vale Pedagio</div>
      <div class="grade">
        <div><b>Responsavel CNPJ</b><span></span></div>
        <div><b>Fornecedor CNPJ</b><span></span></div>
        <div><b>No Comprovante</b><span></span></div>
      </div>
    </section>
    <section class="notasBox">
      <div class="cabecalhoBloco">Informacoes da composicao da carga</div>
      <table><thead><tr><th>NF-e</th><th>Cliente</th><th>Chave NF-e</th></tr></thead><tbody>${notas.map((nota) => `<tr><td>${htmlSeguro(nota.numero)}</td><td>${htmlSeguro(nota.nome_cliente)}</td><td>${htmlSeguro(nota.chave_acesso)}</td></tr>`).join('')}</tbody></table>
    </section>
    <section class="observacao"><b>Observacao</b><p>${htmlSeguro(solicitacao.carga_observacao || '')}</p></section>
  </main>`;
}

const estiloDamdfe = `<style>
  *{box-sizing:border-box}body{font-family:Arial,Helvetica,sans-serif;margin:0;background:#fff;color:#111}button.printBtn{margin:10px 0 0 10px;padding:6px 12px}.damdfePagina{position:relative;width:200mm;min-height:285mm;margin:10mm auto;padding:5mm;border:2px solid #222;background:#fff;page-break-after:always;overflow:hidden}.emitenteBox{display:grid;grid-template-columns:45mm 1fr;gap:3mm;border:1px solid #222;padding:2mm}.logoBox{display:flex;align-items:center;justify-content:center;border-right:1px solid #222}.logoBox img{max-width:36mm;max-height:26mm;object-fit:contain}.emitenteDados h1{font-size:20px;margin:0 0 4px;text-align:left}.linha{display:flex;gap:12px;flex-wrap:wrap}b{font-weight:700}.emitenteDados div,.chaveBox,.protocoloBox{font-size:12px}.tituloDocumento{border:1px solid #222;margin-top:2mm;display:grid;grid-template-columns:32mm 1fr;align-items:center;font-size:16px}.tituloDocumento b{font-size:18px;padding:1.5mm 2mm;border-right:1px solid #222}.tituloDocumento span{padding:1.5mm 2mm}.homologacao{border:2px dashed #b91c1c;color:#b91c1c;font-size:20px;font-weight:900;text-align:center;margin-top:2mm;padding:2mm}.cancelamento{border:2px solid #b91c1c;color:#b91c1c;font-size:13px;font-weight:700;margin-top:2mm;padding:1.5mm}.controleFiscal{border:1px solid #222;margin-top:2mm;min-height:34mm;text-align:center;padding:1.5mm}.controleFiscal>div{font-size:13px;margin-bottom:1mm}.barcodeSvg{width:110mm;height:21mm;display:block;margin:1.5mm auto}.chaveBox,.protocoloBox{border:1px solid #222;border-top:0;padding:1mm 2mm}.chaveBox span{display:block;text-align:center;font-size:15px;letter-spacing:.05em}.protocoloBox span{display:block}.grade{display:grid}.linhaFiscal{grid-template-columns:18mm 18mm 32mm 1fr 23mm 23mm}.modalResumo{grid-template-columns:30mm 22mm 26mm 25mm 24mm 31mm 31mm}.grade>div{border:1px solid #222;border-top:0;min-height:8mm;padding:.8mm 2mm;min-width:0}.grade b{display:block;font-size:10px}.grade span{display:block;font-size:14px;white-space:normal;overflow-wrap:anywhere}.subtitulo,.cabecalhoBloco{border:1px solid #222;border-top:0;text-align:center;font-weight:700;padding:.8mm;font-size:13px}.veiculoCondutor{display:grid;grid-template-columns:1fr 1fr}.veiculoCondutor .grade{grid-template-columns:32mm 20mm 1fr}.blocoCondutor .grade{grid-template-columns:35mm 1fr}.valePedagio .grade{grid-template-columns:1fr 1fr 1fr}.notasBox table{width:100%;border-collapse:collapse;font-size:10px}.notasBox th,.notasBox td{border:1px solid #222;padding:1.2mm}.notasBox th{background:#e5e7eb}.observacao{border:1px solid #222;border-top:0;height:46mm;padding:1.5mm;overflow:hidden}.observacao p{font-size:11px;line-height:1.25;white-space:pre-wrap;margin:1mm 0 0}.marcaCancelado,.marcaEncerrado,.marcaFiscalizacao{position:absolute;left:15mm;right:15mm;top:120mm;text-align:center;transform:rotate(-28deg);font-size:52px;font-weight:900;z-index:2;pointer-events:none}.marcaCancelado{color:rgba(185,28,28,.2);border:5px solid rgba(185,28,28,.18)}.marcaEncerrado{color:rgba(21,128,61,.2);border:5px solid rgba(21,128,61,.18)}.marcaFiscalizacao{color:rgba(71,85,105,.22);border:5px solid rgba(71,85,105,.18)}@media print{button.printBtn{display:none}body{margin:0}.damdfePagina{width:198mm;min-height:0;height:286mm;margin:0 auto;padding:4mm;border-width:1px;page-break-after:always}.damdfePagina:last-of-type{page-break-after:auto}}
</style>`;

function montarEdiTransportadoraHtml(edi: any) {
  const notas = Array.isArray(edi.notas) ? edi.notas : [];
  const totalValor = notas.reduce((total: number, nota: any) => total + Number(nota.valor_total ?? 0), 0);
  const totalVolumes = notas.reduce((total: number, nota: any) => total + Number(nota.quantidade_volumes ?? 0), 0);
  const totalPeso = notas.reduce((total: number, nota: any) => total + Number(nota.peso_total ?? 0), 0);
  const totalCubagem = notas.reduce((total: number, nota: any) => total + Number(nota.cubagem_total ?? 0), 0);
  const codigo = String(edi.codigo_edi || edi.numero_edi || '').padStart(8, '0');
  const logoEmpresa = edi.caminho_logo || '/brand/logo-s-novo.jpg';
  return `<main class="ediPagina">
    <header class="ediTopo">
      <div class="ediLogo"><img src="${htmlSeguro(logoEmpresa)}" alt="Logo da empresa"></div>
      <div>
        <h1>${htmlSeguro(edi.empresa_nome_fantasia || edi.empresa_razao_social || '')}</h1>
        <p>Transportadora: <b>${htmlSeguro(edi.transportadora_exibicao || edi.transportadora_nome || 'Nao informada')}</b></p>
        <p>Documento: ${htmlSeguro(formatarCnpjCpfApp(edi.transportadora_documento || ''))}</p>
      </div>
      <div class="ediNumero">
        <b>EDI</b>
        <strong>${htmlSeguro(codigo)}</strong>
        <span>${htmlSeguro(dataHoraBrApp(edi.criado_em))}</span>
      </div>
    </header>
    <section class="ediBarcode">
      ${code128CSvgApp(codigo)}
      <span>Codigo de barras do EDI da transportadora</span>
    </section>
    <section class="ediResumo">
      <article><small>Notas</small><strong>${notas.length}</strong></article>
      <article><small>Valor</small><strong>R$ ${numeroBrApp(totalValor, 2)}</strong></article>
      <article><small>Volumes</small><strong>${numeroBrApp(totalVolumes, 2)}</strong></article>
      <article><small>Peso</small><strong>${numeroBrApp(totalPeso, 2)}</strong></article>
      <article><small>MT3</small><strong>${numeroBrApp(totalCubagem, 3)}</strong></article>
    </section>
    <table class="ediNotas">
      <thead><tr><th>Nota Fiscal</th><th>Cliente</th><th>Cidade - UF</th><th>Pedido</th><th>Chave NF-e</th><th>Valor</th><th>Volumes</th><th>Peso</th><th>MT3</th></tr></thead>
      <tbody>${notas.map((nota: any) => `<tr><td>${htmlSeguro(nota.numero)}</td><td>${htmlSeguro(nota.nome_cliente)}</td><td>${htmlSeguro(`${nota.cidade_destino || ''} - ${nota.uf_destino || ''}`)}</td><td>${htmlSeguro(nota.numero_pedido || '')}</td><td class="ediChave">${htmlSeguro(nota.chave_acesso || '')}</td><td class="ediValor">R$ ${numeroBrApp(nota.valor_total, 2)}</td><td>${numeroBrApp(nota.quantidade_volumes, 2)}</td><td>${numeroBrApp(nota.peso_total, 2)}</td><td>${numeroBrApp(nota.cubagem_total, 3)}</td></tr>`).join('')}</tbody>
      <tfoot><tr><td colspan="5">Totais</td><td class="ediValor">R$ ${numeroBrApp(totalValor, 2)}</td><td>${numeroBrApp(totalVolumes, 2)}</td><td>${numeroBrApp(totalPeso, 2)}</td><td>${numeroBrApp(totalCubagem, 3)}</td></tr></tfoot>
    </table>
    <footer class="ediAssinaturas">
      <div><span></span><b>Empresa</b><small>${htmlSeguro(edi.empresa_razao_social || edi.empresa_nome_fantasia || '')}<br>CNPJ: ${htmlSeguro(formatarCnpjCpfApp(edi.empresa_cnpj || ''))}</small></div>
      <div><span></span><b>Responsavel</b><small>Nome da transportadora</small></div>
    </footer>
  </main>`;
}

const estiloEdiTransportadora = `<style>
  *{box-sizing:border-box}body{font-family:Arial,Helvetica,sans-serif;color:#111;background:#fff;margin:0}button.printBtn{margin:10px;padding:6px 12px}.ediPagina{width:200mm;min-height:285mm;margin:8mm auto;padding:8mm;border:1px solid #222;page-break-after:always}.ediTopo{display:grid;grid-template-columns:32mm 1fr 38mm;gap:5mm;align-items:center;border-bottom:2px solid #111;padding-bottom:4mm}.ediLogo{border:1px solid #d1d5db;height:28mm;display:flex;align-items:center;justify-content:center}.ediLogo img{max-width:28mm;max-height:23mm;object-fit:contain}.ediTopo h1{font-size:22px;margin:0 0 2mm}.ediTopo p{font-size:12px;margin:1mm 0}.ediNumero{text-align:center;border:1px solid #111;padding:2mm}.ediNumero b{display:block;font-size:12px}.ediNumero strong{display:block;font-size:22px;letter-spacing:.05em}.ediNumero span{font-size:10px}.ediBarcode{text-align:center;border-bottom:1px solid #111;padding:3mm 0}.ediBarcode .barcodeSvg{width:110mm;height:21mm;display:block;margin:0 auto 1mm}.ediBarcode span{font-size:10px}.ediResumo{display:grid;grid-template-columns:repeat(5,1fr);gap:2mm;margin:4mm 0}.ediResumo article{border:1px solid #d1d5db;padding:2mm}.ediResumo small{display:block;font-weight:700;color:#374151}.ediResumo strong{font-size:15px}.ediNotas{width:100%;border-collapse:collapse;font-size:8.2px;table-layout:fixed}.ediNotas th,.ediNotas td{border:1px solid #222;padding:.7mm;vertical-align:top}.ediNotas th{background:#e5e7eb}.ediNotas th:nth-child(1){width:13mm}.ediNotas th:nth-child(2){width:30mm}.ediNotas th:nth-child(3){width:22mm}.ediNotas th:nth-child(4){width:10mm}.ediNotas th:nth-child(5){width:58mm}.ediNotas th:nth-child(6){width:20mm}.ediNotas th:nth-child(7){width:10mm}.ediNotas th:nth-child(8){width:10mm}.ediNotas th:nth-child(9){width:8mm}.ediNotas tfoot td{font-weight:700}.ediChave{font-size:6.6px;letter-spacing:-.03em;white-space:nowrap}.ediValor{white-space:nowrap}.ediAssinaturas{display:grid;grid-template-columns:1fr 1fr;gap:20mm;margin-top:30mm;text-align:center}.ediAssinaturas span{display:block;border-top:1px solid #111;margin-bottom:2mm}.ediAssinaturas b{display:block}.ediAssinaturas small{font-size:10px}@media print{button.printBtn{display:none}.ediPagina{margin:0 auto;width:198mm;min-height:286mm;padding:6mm;page-break-after:always}.ediPagina:last-of-type{page-break-after:auto}}
</style>`;

function testarPortaTcp(urlMonitor: string, timeoutMs = 3000) {
  return new Promise<boolean>((resolve) => {
    try {
      const url = new URL(urlMonitor);
      const porta = Number(url.port || (url.protocol === 'https:' ? 443 : 80));
      const socket = new Socket();
      let finalizado = false;
      const concluir = (resultado: boolean) => {
        if (finalizado) {
          return;
        }
        finalizado = true;
        socket.destroy();
        resolve(resultado);
      };

      socket.setTimeout(timeoutMs);
      socket.once('connect', () => concluir(true));
      socket.once('timeout', () => concluir(false));
      socket.once('error', () => concluir(false));
      socket.connect(porta, url.hostname);
    } catch {
      resolve(false);
    }
  });
}

async function resolverUsuarioLogin(login: string) {
  const usuarios = await buscarUsuariosPorLogin(login);
  if (usuarios.length === 1) {
    return usuarios[0];
  }
  if (usuarios.length > 1) {
    throw new Error('Mais de um usuario encontrado. Informe o e-mail completo.');
  }
  return null;
}

export async function criarApp() {
  const app = Fastify({ logger: true });
  registrarCompressaoJson(app);

  await app.register(cors, {
    origin: true,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization']
  });
  await app.register(jwt, { secret: ambiente.segredoJwt });
  await app.register(swagger, {
    openapi: {
      info: {
        title: 'Control S Hub',
        description: 'API modular corporativa do Control S Hub.',
        version: '0.1.0'
      }
    }
  });
  await app.register(swaggerUi, { routePrefix: '/swagger' });

  app.decorate('autenticar', async (request: any, reply: any) => {
    try {
      await request.jwtVerify();
      if (request.user?.tipo === 'PORTAL_TRANSPORTADORA') {
        return reply.status(403).send(falha('ACESSO_NEGADO', 'Esta sessão permite acesso somente ao portal da transportadora.'));
      }
    } catch {
      return reply.status(401).send(falha('NAO_AUTENTICADO', 'Sessao invalida ou expirada.'));
    }
  });

  const autenticarPortalTransportadoraRequest = async (request: any, reply: any) => {
    try {
      await request.jwtVerify();
      if (request.user?.tipo !== 'PORTAL_TRANSPORTADORA' || !request.user?.transportadoraId) {
        return reply.status(403).send(falha('ACESSO_NEGADO', 'Acesso exclusivo para transportadoras.'));
      }
    } catch {
      return reply.status(401).send(falha('NAO_AUTENTICADO', 'Sessão da transportadora inválida ou expirada.'));
    }
  };

  async function montarUrlCotacao(token: string) {
    const ambienteLink = (await obterValorParametroSistema('AMBIENTE_LINK_COTACAO', 'HOMOLOGACAO')).toUpperCase();
    const urlBase = await obterValorParametroSistema('URL_PUBLICA_COTACAO', 'http://frete.monvizo.com.br:8080/');

    return {
      ambienteLink,
      urlCotacao: `${urlBase.replace(/\/$/, '')}/cotacao/token/${token}`
    };
  }


  function obterChaveCotacaoParametro(id: string) {
    return decodeURIComponent(String(id ?? '')).trim();
  }

  function normalizarPrazoDias(valor: unknown) {
    if (valor === undefined || valor === null || valor === '') {
      return null;
    }

    const prazo = Number(valor);
    if (!Number.isFinite(prazo) || prazo < 0 || prazo > 999) {
      return NaN;
    }

    return Math.trunc(prazo);
  }

  async function exigirPermissao(request: any, reply: any, codigo: string, mensagem: string) {
    const usuario = obterUsuarioSessao(request);
    if (!usuario) {
      reply.status(401).send(falha('NAO_AUTENTICADO', 'Sessao invalida ou expirada.'));
      return null;
    }

    if (usuario.superadmin || usuario.administrador) {
      return usuario;
    }

    const permissoes = usuario.empresaAtivaId ? await listarCodigosPermissaoUsuario(usuario.id, usuario.empresaAtivaId) : [];
    if (!permissoes.includes(codigo)) {
      reply.status(403).send(falha('ACESSO_NEGADO', mensagem));
      return null;
    }

    return usuario;
  }

  async function exigirUmaPermissao(request: any, reply: any, codigos: string[], mensagem: string) {
    const usuario = obterUsuarioSessao(request);
    if (!usuario) {
      reply.status(401).send(falha('NAO_AUTENTICADO', 'Sessao invalida ou expirada.'));
      return null;
    }

    if (usuario.superadmin || usuario.administrador) {
      return usuario;
    }

    const permissoes = usuario.empresaAtivaId ? await listarCodigosPermissaoUsuario(usuario.id, usuario.empresaAtivaId) : [];
    if (!codigos.some((codigo) => permissoes.includes(codigo))) {
      reply.status(403).send(falha('ACESSO_NEGADO', mensagem));
      return null;
    }

    return usuario;
  }

  async function montarFiltroVendedorProprioBi(usuario: any) {
    if (!usuario?.empresaAtivaId || usuario.superadmin || usuario.administrador) {
      return {};
    }

    const permissoes = await listarCodigosPermissaoUsuario(usuario.id, usuario.empresaAtivaId);
    if (!permissoes.includes('BI_VISUALIZAR_SOMENTE_PROPRIOS_DADOS')) {
      return {};
    }

    const motorista = await obterMotoristaVinculadoUsuarioBi(usuario.id);
    const codigoDecis = String(motorista?.codigo_decis ?? '').trim() || '__SEM_VENDEDOR_VINCULADO__';
    return {
      limitar_vendedor_usuario: true,
      vendedor_codigo_decis: codigoDecis,
      codigo_vendedor: codigoDecis,
      vendedor_id: codigoDecis,
      vendedor1_id: codigoDecis,
      vendedor2_id: codigoDecis
    };
  }

  app.get('/saude', async () =>
    sucesso({
      produto: 'Control S Hub',
      status: 'OPERACIONAL'
    })
  );

  app.get('/api/integracoes/n8n/status', { preHandler: (app as any).autenticar }, async (request) => {
    const urlMonitorConfigurada = (await obterValorParametroSistema('URL_MONITOR_N8N', 'http://192.168.1.70:5678/')).trim();
    const urlMonitor = urlMonitorConfigurada && !/^https?:\/\//i.test(urlMonitorConfigurada)
      ? `http://${urlMonitorConfigurada}`
      : urlMonitorConfigurada;
    const intervaloMinutos = Number(await obterValorParametroSistema('INTERVALO_MONITOR_N8N_MINUTOS', '15')) || 15;
    const limiteSemIntegracaoMinutos = Number(await obterValorParametroSistema('LIMITE_ALERTA_INTEGRACAO_N8N_MINUTOS', '30')) || 30;
    const consultaEm = new Date();
    let n8nOnline = false;
    let detalheTecnico = '';

    if (urlMonitor) {
      n8nOnline = await testarPortaTcp(urlMonitor);
      detalheTecnico = n8nOnline ? 'Porta TCP respondendo' : 'Porta TCP sem resposta';
    }

    const ultimaIntegracao = await consultarUm<{ ultima_integracao_em: Date | string | null }>(`
      SELECT MAX(COALESCE(alterado_em, criadoem, data_documento)) AS ultima_integracao_em
      FROM cotacoes_frete
      WHERE COALESCE(excluido, FALSE) = FALSE
    `);
    const ultimaIntegracaoEm = ultimaIntegracao?.ultima_integracao_em ? new Date(ultimaIntegracao.ultima_integracao_em) : null;
    const minutosSemIntegracao = ultimaIntegracaoEm
      ? Math.floor((consultaEm.getTime() - ultimaIntegracaoEm.getTime()) / 60000)
      : null;
    const semIntegracao = minutosSemIntegracao === null || minutosSemIntegracao > limiteSemIntegracaoMinutos;
    const cor = !n8nOnline ? 'VERMELHO' : semIntegracao ? 'AMARELO' : 'VERDE';
    const mensagem = !n8nOnline
      ? 'n8n offline ou inacessível.'
      : semIntegracao
        ? `n8n online, mas sem atualização de cotação de frete há mais de ${limiteSemIntegracaoMinutos} minuto(s).`
        : 'n8n online e integração de cotação recente.';

    request.log.info({
      urlMonitor,
      cor,
      n8nOnline,
      ultimaIntegracaoEm,
      minutosSemIntegracao
    }, 'Monitor n8n consultado.');

    return sucesso({
      cor,
      n8n_online: n8nOnline,
      url_monitor: urlMonitor,
      ultima_consulta_em: consultaEm.toISOString(),
      ultima_integracao_em: ultimaIntegracaoEm?.toISOString() ?? null,
      minutos_sem_integracao: minutosSemIntegracao,
      limite_sem_integracao_minutos: limiteSemIntegracaoMinutos,
      intervalo_monitor_minutos: intervaloMinutos,
      mensagem,
      detalhe_tecnico: detalheTecnico
    });
  });

  app.post<{ Body: { email?: string; senha?: string } }>('/api/auth/login', async (request, reply) => {
    const email = request.body.email?.trim().toLowerCase();
    const senha = request.body.senha ?? '';

    if (!email || !senha) {
      return reply.status(400).send(falha('CREDENCIAIS_OBRIGATORIAS', 'Informe e-mail e senha.'));
    }

    let usuario = null;
    try {
      usuario = await resolverUsuarioLogin(email);
    } catch (error) {
      return reply.status(409).send(falha('LOGIN_AMBIGUO', error instanceof Error ? error.message : 'Informe o e-mail completo.'));
    }
    if (!usuario) {
      return reply.status(401).send(falha('CREDENCIAIS_INVALIDAS', 'E-mail ou senha invalidos.'));
    }

    // A senha e validada pelo PostgreSQL com pgcrypto para evitar trafegar hash ao cliente.
    const senhaValida = await verificarSenhaUsuario(usuario.id, senha);
    if (!senhaValida) {
      return reply.status(401).send(falha('CREDENCIAIS_INVALIDAS', 'E-mail ou senha invalidos.'));
    }

    let empresas: any[] = [];
    let permissoes: string[] = [];
    try {
      empresas = await listarEmpresasDoUsuario(usuario.id);
    } catch (error) {
      request.log.error({ error }, 'Falha ao listar empresas do usuario no login.');
      return reply.status(500).send(falha('EMPRESAS_USUARIO_INDISPONIVEIS', 'Nao foi possivel carregar as empresas do usuario. Verifique a estrutura do banco.'));
    }

    const empresaPadrao = empresas.find((empresa: any) => empresa.padrao) ?? empresas[0];
    try {
      permissoes = empresaPadrao?.id ? await listarCodigosPermissaoUsuario(usuario.id, empresaPadrao.id) : [];
    } catch (error) {
      request.log.error({ error }, 'Falha ao listar permissoes do usuario no login.');
      permissoes = [];
    }
    const token = app.jwt.sign({
      id: usuario.id,
      nome: usuario.nome,
      email: usuario.email,
      administrador: usuario.administrador,
      superadmin: usuario.superadmin,
      empresaAtivaId: empresaPadrao?.id
    });

    return sucesso({
      token,
      usuario: {
        id: usuario.id,
        nome: usuario.nome,
        email: usuario.email,
        administrador: usuario.administrador,
        superadmin: usuario.superadmin,
        empresaAtivaId: empresaPadrao?.id,
        alterar_senha_proximo_login: usuario.alterar_senha_proximo_login ?? false,
        preferencias_interface: usuario.preferencias_interface ?? {}
      },
      empresas,
      permissoes
    });
  });

  app.post<{ Body: { email?: string; senha?: string } }>('/api/portal-transportadora/login', async (request, reply) => {
    const email = String(request.body.email ?? '').trim().toLowerCase();
    const senha = String(request.body.senha ?? '');
    if (!email || !senha) {
      return reply.status(400).send(falha('CREDENCIAIS_OBRIGATORIAS', 'Informe e-mail e senha.'));
    }

    const acesso = await autenticarPortalTransportadora(email, senha);
    if (!acesso) {
      return reply.status(401).send(falha('CREDENCIAIS_INVALIDAS', 'E-mail ou senha inválidos.'));
    }

    await registrarAcessoPortalTransportadora(acesso.acesso_id);
    const token = app.jwt.sign({
      tipo: 'PORTAL_TRANSPORTADORA',
      acessoId: acesso.acesso_id,
      transportadoraId: acesso.transportadora_id,
      email: acesso.email,
      nome: acesso.transportadora_nome
    }, { expiresIn: '12h' });

    return sucesso({
      token,
      transportadora: {
        id: acesso.transportadora_id,
        nome: acesso.transportadora_nome,
        email: acesso.email
      }
    });
  });

  app.get('/api/portal-transportadora/identidade', async () =>
    sucesso(await obterIdentidadePortalTransportadora())
  );

  app.get('/api/portal-transportadora/sessao', { preHandler: autenticarPortalTransportadoraRequest }, async (request: any) => {
    return sucesso({
      transportadora: {
        id: request.user.transportadoraId,
        nome: request.user.nome,
        email: request.user.email
      }
    });
  });

  app.get('/api/portal-transportadora/cotacoes', { preHandler: autenticarPortalTransportadoraRequest }, async (request: any) => {
    return sucesso(await listarCotacoesPortalTransportadora(Number(request.user.transportadoraId)));
  });

  app.post<{ Body: { email?: string; senha?: string } }>('/api/auth/validar-credenciais', async (request, reply) => {
    const email = request.body.email?.trim().toLowerCase();
    const senha = request.body.senha ?? '';

    if (!email || !senha) {
      return reply.status(400).send(falha('CREDENCIAIS_OBRIGATORIAS', 'Informe usuario e senha atual.'));
    }

    let usuario = null;
    try {
      usuario = await resolverUsuarioLogin(email);
    } catch (error) {
      return reply.status(409).send(falha('LOGIN_AMBIGUO', error instanceof Error ? error.message : 'Informe o e-mail completo.'));
    }
    if (!usuario || !(await verificarSenhaUsuario(usuario.id, senha))) {
      return reply.status(401).send(falha('CREDENCIAIS_INVALIDAS', 'Usuario ou senha atual invalidos.'));
    }

    return sucesso({ id: usuario.id, nome: usuario.nome, email: usuario.email });
  });

  app.post<{ Body: { email?: string; senha_atual?: string; nova_senha?: string } }>('/api/auth/alterar-senha-login', async (request, reply) => {
    const email = request.body.email?.trim().toLowerCase();
    const senhaAtual = request.body.senha_atual ?? '';
    const novaSenha = request.body.nova_senha ?? '';

    if (!email || !senhaAtual || !novaSenha) {
      return reply.status(400).send(falha('DADOS_OBRIGATORIOS', 'Informe usuario, senha atual e nova senha.'));
    }
    if (novaSenha.length < 6) {
      return reply.status(400).send(falha('SENHA_FRACA', 'A nova senha deve ter pelo menos 6 caracteres.'));
    }

    let usuario = null;
    try {
      usuario = await resolverUsuarioLogin(email);
    } catch (error) {
      return reply.status(409).send(falha('LOGIN_AMBIGUO', error instanceof Error ? error.message : 'Informe o e-mail completo.'));
    }
    if (!usuario || !(await verificarSenhaUsuario(usuario.id, senhaAtual))) {
      return reply.status(401).send(falha('CREDENCIAIS_INVALIDAS', 'Usuario ou senha atual invalidos.'));
    }

    await alterarSenhaUsuario(usuario.id, novaSenha);
    await registrarAuditoria({ usuarioId: usuario.id, tipoEvento: 'ALTERAR_SENHA_LOGIN', tabelaAfetada: 'usuarios', registroId: usuario.id, descricao: 'Senha alterada pela tela de login.' });
    return sucesso({ alterado: true });
  });


  app.get('/api/auth/sessao', { preHandler: (app as any).autenticar }, async (request) => {
    const usuarioSessao = obterUsuarioSessao(request);
    const [empresas,permissoes,preferencias] = await Promise.all([
      listarEmpresasDoUsuario(usuarioSessao!.id),
      usuarioSessao!.empresaAtivaId ? listarCodigosPermissaoUsuario(usuarioSessao!.id,usuarioSessao!.empresaAtivaId) : Promise.resolve([]),
      obterPreferenciasInterfaceUsuario(usuarioSessao!.id)
    ]);

    return sucesso({
      usuario: {
        id: usuarioSessao!.id,
        nome: usuarioSessao!.nome,
        email: usuarioSessao!.email,
        administrador: usuarioSessao!.administrador,
        superadmin: usuarioSessao!.superadmin,
        empresaAtivaId: usuarioSessao!.empresaAtivaId,
        preferencias_interface: preferencias
      },
      empresas,
      permissoes
    });
  });

  app.get('/api/empresas/minhas', { preHandler: (app as any).autenticar }, async (request) => {
    const usuario = obterUsuarioSessao(request);
    return sucesso(await listarEmpresasDoUsuario(usuario!.id));
  });

  app.get('/api/usuarios/preferencias-interface', { preHandler: (app as any).autenticar }, async (request) => {
    const usuario = obterUsuarioSessao(request);
    return sucesso(await obterPreferenciasInterfaceUsuario(usuario!.id));
  });

  app.post<{ Body: { preferencias?: Record<string, unknown> } }>('/api/usuarios/preferencias-interface', { preHandler: (app as any).autenticar }, async (request) => {
    const usuario = obterUsuarioSessao(request);
    const resultado = await salvarPreferenciasInterfaceUsuario(usuario!.id, request.body.preferencias ?? {});

    await registrarAuditoria({
      empresaId: usuario!.empresaAtivaId,
      usuarioId: usuario!.id,
      tipoEvento: 'PREFERENCIAS_INTERFACE',
      tabelaAfetada: 'usuarios',
      registroId: usuario!.id,
      descricao: 'Preferencias de interface atualizadas.',
      dadosNovos: request.body.preferencias ?? {}
    });

    return sucesso(resultado?.preferencias_interface ?? {});
  });

  app.post<{ Body: { empresa_id?: number } }>('/api/auth/trocar-empresa', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = obterUsuarioSessao(request);
    const empresaId = Number(request.body.empresa_id);
    const empresas = await listarEmpresasDoUsuario(usuario!.id);
    const empresa = empresas.find((item) => Number(item.id) === empresaId);

    if (!empresa) {
      return reply.status(403).send(falha('EMPRESA_NAO_LIBERADA', 'Empresa nao liberada para este usuario.'));
    }

    const permissoes = await listarCodigosPermissaoUsuario(usuario!.id, empresa.id);
    const token = app.jwt.sign({
      id: usuario!.id,
      nome: usuario!.nome,
      email: usuario!.email,
      administrador: usuario!.administrador,
      superadmin: usuario!.superadmin,
      empresaAtivaId: empresa.id
    });

    await registrarAuditoria({
      empresaId: empresa.id,
      usuarioId: usuario!.id,
      moduloCodigo: 'ADMINISTRACAO',
      telaCodigo: 'SELECAO_EMPRESA',
      tipoEvento: 'TROCAR_EMPRESA_ATIVA',
      tabelaAfetada: 'usuarios_empresas',
      registroId: empresa.id,
      descricao: 'Usuario trocou a empresa ativa.',
      dadosNovos: { empresa_id: empresa.id }
    });

    return sucesso({
      token,
      empresa,
      permissoes
    });
  });

  app.get('/api/admin/empresas', { preHandler: (app as any).autenticar }, async () =>
    sucesso(await listarEmpresasAdministracao())
  );

  app.post('/api/admin/empresas', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = obterUsuarioSessao(request);
    if (!usuario?.administrador && !usuario?.superadmin) {
      return reply.status(403).send(falha('ACESSO_NEGADO', 'Usuario sem permissao administrativa.'));
    }

    const empresa = await salvarEmpresa(request.body as any, usuario.id);
    await registrarAuditoria({
      empresaId: empresa?.id as number,
      usuarioId: usuario.id,
      moduloCodigo: 'ADMINISTRACAO',
      telaCodigo: 'ADMINISTRACAO_EMPRESAS',
      tipoEvento: 'SALVAR_EMPRESA',
      tabelaAfetada: 'empresas',
      registroId: empresa?.id as number,
      descricao: 'Empresa criada ou atualizada.',
      dadosNovos: empresa
    });
    return sucesso(empresa);
  });

  app.delete<{ Params: { id: string } }>('/api/admin/empresas/:id', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = obterUsuarioSessao(request);
    if (!usuario?.administrador && !usuario?.superadmin) {
      return reply.status(403).send(falha('ACESSO_NEGADO', 'Usuario sem permissao administrativa.'));
    }

    const resultado = await excluirEmpresa(Number(request.params.id), usuario.id);
    await registrarAuditoria({
      empresaId: Number(request.params.id),
      usuarioId: usuario.id,
      moduloCodigo: 'ADMINISTRACAO',
      telaCodigo: 'ADMINISTRACAO_EMPRESAS',
      tipoEvento: 'EXCLUIR_EMPRESA',
      tabelaAfetada: 'empresas',
      registroId: 0,
      descricao: 'Empresa excluida logicamente.',
      dadosNovos: resultado
    });
    return sucesso(resultado);
  });

  app.get('/api/admin/perfis', { preHandler: (app as any).autenticar }, async () =>
    sucesso(await listarPerfisAdministracao())
  );

  app.post('/api/admin/perfis', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = obterUsuarioSessao(request);
    if (!usuario?.administrador && !usuario?.superadmin) {
      return reply.status(403).send(falha('ACESSO_NEGADO', 'Usuario sem permissao administrativa.'));
    }

    const perfil = await salvarPerfil(request.body as any, usuario.id);
    await registrarAuditoria({
      empresaId: usuario.empresaAtivaId,
      usuarioId: usuario.id,
      moduloCodigo: 'ADMINISTRACAO',
      telaCodigo: 'ADMINISTRACAO_PERFIS',
      tipoEvento: 'SALVAR_PERFIL',
      tabelaAfetada: 'perfis',
      registroId: perfil?.id as number,
      descricao: 'Perfil criado ou atualizado.',
      dadosNovos: perfil
    });
    return sucesso(perfil);
  });

  app.delete<{ Params: { id: string } }>('/api/admin/perfis/:id', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = obterUsuarioSessao(request);
    if (!usuario?.administrador && !usuario?.superadmin) {
      return reply.status(403).send(falha('ACESSO_NEGADO', 'Usuario sem permissao administrativa.'));
    }

    const resultado = await excluirPerfil(Number(request.params.id), usuario.id);
    await registrarAuditoria({
      empresaId: usuario.empresaAtivaId,
      usuarioId: usuario.id,
      moduloCodigo: 'ADMINISTRACAO',
      telaCodigo: 'ADMINISTRACAO_PERFIS',
      tipoEvento: 'EXCLUIR_PERFIL',
      tabelaAfetada: 'perfis',
      registroId: 0,
      descricao: 'Perfil excluido logicamente.',
      dadosNovos: resultado
    });
    return sucesso(resultado);
  });

  app.get('/api/admin/usuarios', { preHandler: (app as any).autenticar }, async () =>
    sucesso(await listarUsuariosAdministracao())
  );

  app.post('/api/admin/usuarios', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = obterUsuarioSessao(request);
    if (!usuario?.administrador && !usuario?.superadmin) {
      return reply.status(403).send(falha('ACESSO_NEGADO', 'Usuario sem permissao administrativa.'));
    }

    const usuarioSalvo = await salvarUsuario({ ...(request.body as any), empresa_padrao_id: usuario.empresaAtivaId }, usuario.id);
    await registrarAuditoria({
      empresaId: usuario.empresaAtivaId,
      usuarioId: usuario.id,
      moduloCodigo: 'ADMINISTRACAO',
      telaCodigo: 'ADMINISTRACAO_USUARIOS',
      tipoEvento: 'SALVAR_USUARIO',
      tabelaAfetada: 'usuarios',
      registroId: usuarioSalvo?.id as number,
      descricao: 'Usuario criado ou atualizado.',
      dadosNovos: usuarioSalvo
    });
    return sucesso(usuarioSalvo);
  });

  app.delete<{ Params: { id: string } }>('/api/admin/usuarios/:id', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = obterUsuarioSessao(request);
    if (!usuario?.administrador && !usuario?.superadmin) {
      return reply.status(403).send(falha('ACESSO_NEGADO', 'Usuario sem permissao administrativa.'));
    }

    const resultado = await excluirUsuario(Number(request.params.id), usuario.id);
    await registrarAuditoria({
      empresaId: usuario.empresaAtivaId,
      usuarioId: usuario.id,
      moduloCodigo: 'ADMINISTRACAO',
      telaCodigo: 'ADMINISTRACAO_USUARIOS',
      tipoEvento: 'EXCLUIR_USUARIO',
      tabelaAfetada: 'usuarios',
      registroId: 0,
      descricao: 'Usuario excluido logicamente.',
      dadosNovos: resultado
    });
    return sucesso(resultado);
  });

  app.get('/api/admin/configuracoes-email', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirPermissao(request, reply, 'CONFIGURAR_EMAIL', 'Usuario sem permissao para configurar e-mail.');
    if (!usuario) return;
    return sucesso(await listarConfiguracoesEmailAdministracao());
  });

  app.post('/api/admin/configuracoes-email', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirPermissao(request, reply, 'CONFIGURAR_EMAIL', 'Usuario sem permissao para configurar e-mail.');
    if (!usuario) return;
    const corpo = request.body as any;
    const usuarioEmailId = Number(corpo.usuario_id);
    if (!usuarioEmailId) {
      return reply.status(400).send(falha('USUARIO_OBRIGATORIO', 'Informe o usuario da configuracao de e-mail.'));
    }

    const configuracao = await salvarConfiguracaoEmailUsuario(usuarioEmailId, corpo);
    await registrarAuditoria({
      empresaId: usuario.empresaAtivaId,
      usuarioId: usuario.id,
      tipoEvento: 'SALVAR_CONFIGURACAO_EMAIL',
      tabelaAfetada: 'usuarios_configuracoes_email',
      registroId: configuracao?.id as number,
      descricao: 'Configuracao de e-mail criada ou atualizada pela administracao.',
      dadosNovos: configuracao
    });

    return sucesso(configuracao);
  });

  app.post<{ Params: { id: string } }>('/api/admin/configuracoes-email/:id/testar', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirPermissao(request, reply, 'CONFIGURAR_EMAIL', 'Usuario sem permissao para testar e-mail.');
    if (!usuario) return;
    const configuracao = await obterConfiguracaoEmailPorId(Number(request.params.id), true) as any;
    if (!configuracao?.ativo) {
      return reply.status(400).send(falha('EMAIL_NAO_CONFIGURADO', 'Configuracao de e-mail inativa ou inexistente.'));
    }

    try {
      await testarConfiguracaoEmail(configuracao);
      const resultado = await registrarResultadoTesteEmailPorId(Number(request.params.id), 'SUCESSO', 'Conexao SMTP validada com sucesso.');
      return sucesso(resultado);
    } catch (error) {
      const mensagem = error instanceof Error ? error.message : 'Falha ao testar SMTP.';
      await registrarResultadoTesteEmailPorId(Number(request.params.id), 'ERRO', mensagem);
      return reply.status(400).send(falha('EMAIL_TESTE_ERRO', mensagem));
    }
  });

  app.get('/api/usuarios/minha-configuracao-email', { preHandler: (app as any).autenticar }, async (request) => {
    const usuario = obterUsuarioSessao(request);
    return sucesso(await obterConfiguracaoEmailUsuario(usuario!.id));
  });

  app.post('/api/usuarios/minha-configuracao-email', { preHandler: (app as any).autenticar }, async (request) => {
    const usuario = obterUsuarioSessao(request);
    const configuracao = await salvarConfiguracaoEmailUsuario(usuario!.id, request.body as any);

    await registrarAuditoria({
      empresaId: usuario!.empresaAtivaId,
      usuarioId: usuario!.id,
      moduloCodigo: 'ADMINISTRACAO',
      telaCodigo: 'CONFIGURACAO_EMAIL_USUARIO',
      tipoEvento: 'SALVAR_CONFIGURACAO_EMAIL',
      tabelaAfetada: 'usuarios_configuracoes_email',
      registroId: configuracao?.id as number,
      descricao: 'Configuracao de e-mail do usuario salva.',
      dadosNovos: configuracao
    });

    return sucesso(configuracao);
  });

  app.post('/api/usuarios/minha-configuracao-email/testar', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = obterUsuarioSessao(request);
    const configuracao = await obterConfiguracaoEmailUsuario(usuario!.id, true) as any;

    if (!configuracao?.ativo) {
      return reply.status(400).send(falha('EMAIL_NAO_CONFIGURADO', 'Configure o e-mail antes de testar.'));
    }

    try {
      await testarConfiguracaoEmail(configuracao);
      const resultado = await registrarResultadoTesteEmail(usuario!.id, 'SUCESSO', 'Conexao SMTP validada com sucesso.');
      return sucesso(resultado);
    } catch (error) {
      const mensagem = error instanceof Error ? error.message : 'Falha ao testar SMTP.';
      await registrarResultadoTesteEmail(usuario!.id, 'ERRO', mensagem);
      return reply.status(400).send(falha('TESTE_EMAIL_FALHOU', mensagem));
    }
  });

  app.get('/api/admin/acoes', { preHandler: (app as any).autenticar }, async () =>
    sucesso(await listarAcoesPermissao())
  );

  app.get<{ Params: { id: string } }>('/api/admin/perfis/:id/permissoes', { preHandler: (app as any).autenticar }, async (request) => {
    const usuario = obterUsuarioSessao(request);
    return sucesso(await listarPermissoesPerfil(Number(request.params.id), usuario!.empresaAtivaId!));
  });

  app.post<{ Params: { id: string }; Body: { acoes_ids?: number[] } }>('/api/admin/perfis/:id/permissoes', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = obterUsuarioSessao(request);
    if (!usuario?.administrador && !usuario?.superadmin) {
      return reply.status(403).send(falha('ACESSO_NEGADO', 'Usuario sem permissao para alterar direitos.'));
    }

    await salvarPermissoesPerfil({
      perfilId: Number(request.params.id),
      empresaId: usuario.empresaAtivaId!,
      acoesIds: request.body.acoes_ids ?? [],
      itens: (request.body as any).itens ?? []
    });

    await registrarAuditoria({
      empresaId: usuario.empresaAtivaId,
      usuarioId: usuario.id,
      moduloCodigo: 'ADMINISTRACAO',
      telaCodigo: 'ADMINISTRACAO_PERFIS',
      tipoEvento: 'ALTERAR_PERMISSOES',
      tabelaAfetada: 'perfis_permissoes',
      registroId: 0,
      descricao: 'Permissoes do perfil alteradas.',
      dadosNovos: request.body
    });

    return sucesso({ mensagem: 'Permissoes atualizadas.' });
  });

  app.get('/api/admin/auditorias', { preHandler: (app as any).autenticar }, async (request) => {
    const usuario = obterUsuarioSessao(request);
    return sucesso(await listarAuditorias(usuario!.empresaAtivaId!));
  });

  app.get('/api/admin/parametros-sistema', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = obterUsuarioSessao(request);
    if (!usuario?.administrador && !usuario?.superadmin) {
      return reply.status(403).send(falha('ACESSO_NEGADO', 'Usuario sem permissao para parametros.'));
    }

    return sucesso(await listarParametrosSistema());
  });

  app.post<{ Body: { parametros?: { chave: string; valor: string }[] } }>('/api/admin/parametros-sistema', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = obterUsuarioSessao(request);
    if (!usuario?.administrador && !usuario?.superadmin) {
      return reply.status(403).send(falha('ACESSO_NEGADO', 'Usuario sem permissao para parametros.'));
    }

    for (const parametro of request.body.parametros ?? []) {
      if (parametro.chave) {
        await salvarParametroSistema(parametro.chave, parametro.valor ?? '');
      }
    }

    await registrarAuditoria({
      empresaId: usuario.empresaAtivaId,
      usuarioId: usuario.id,
      moduloCodigo: 'ADMINISTRACAO',
      telaCodigo: 'CONFIGURACOES',
      tipoEvento: 'ALTERAR_PARAMETROS',
      tabelaAfetada: 'parametros_sistema',
      descricao: 'Parametros do sistema alterados.',
      dadosNovos: request.body
    });

    return sucesso(await listarParametrosSistema());
  });

  app.get('/api/admin/origens-comerciais-cotacao', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = obterUsuarioSessao(request);
    if (!usuario) {
      return reply.status(401).send(falha('NAO_AUTENTICADO', 'Sessao invalida ou expirada.'));
    }

    return sucesso(await listarOrigensComerciaisCotacao());
  });

  app.get('/api/admin/motivos-escolha-transportadora', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = obterUsuarioSessao(request);
    if (!usuario) {
      return reply.status(401).send(falha('NAO_AUTENTICADO', 'Sessao invalida ou expirada.'));
    }

    return sucesso(await listarMotivosEscolhaTransportadora());
  });

  app.post('/api/admin/motivos-escolha-transportadora', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = obterUsuarioSessao(request);
    if (!usuario) {
      return reply.status(401).send(falha('NAO_AUTENTICADO', 'Sessao invalida ou expirada.'));
    }

    const corpo = request.body as any;
    if (!String(corpo?.descricao ?? '').trim()) {
      return reply.status(400).send(falha('MOTIVO_OBRIGATORIO', 'Informe a descricao do motivo.'));
    }

    const motivo = await salvarMotivoEscolhaTransportadora(corpo);
    await registrarAuditoria({
      empresaId: usuario.empresaAtivaId,
      usuarioId: usuario.id,
      moduloCodigo: 'ADMINISTRACAO',
      telaCodigo: 'CONFIGURACOES',
      tipoEvento: 'SALVAR_MOTIVO_ESCOLHA_TRANSPORTADORA',
      tabelaAfetada: 'motivos_escolha_transportadora',
      registroId: Number((motivo as any).id),
      descricao: `Motivo de escolha salvo: ${String((motivo as any).descricao)}`
    });

    return sucesso(motivo);
  });

  app.get('/api/admin/motivos-prejuizo-logistico', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = obterUsuarioSessao(request);
    if (!usuario) {
      return reply.status(401).send(falha('NAO_AUTENTICADO', 'Sessao invalida ou expirada.'));
    }

    return sucesso(await listarMotivosPrejuizoLogistico());
  });

  app.post('/api/admin/motivos-prejuizo-logistico', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = obterUsuarioSessao(request);
    if (!usuario) {
      return reply.status(401).send(falha('NAO_AUTENTICADO', 'Sessao invalida ou expirada.'));
    }

    const corpo = request.body as any;
    if (!String(corpo?.descricao ?? '').trim()) {
      return reply.status(400).send(falha('MOTIVO_OBRIGATORIO', 'Informe a descricao do motivo.'));
    }

    const motivo = await salvarMotivoPrejuizoLogistico(corpo);
    await registrarAuditoria({
      empresaId: usuario.empresaAtivaId,
      usuarioId: usuario.id,
      moduloCodigo: 'ADMINISTRACAO',
      telaCodigo: 'CONFIGURACOES',
      tipoEvento: 'SALVAR_MOTIVO_PREJUIZO_LOGISTICO',
      tabelaAfetada: 'motivos_prejuizo_logistico',
      registroId: Number((motivo as any).id),
      descricao: `Motivo de prejuizo logistico salvo: ${String((motivo as any).descricao)}`
    });

    return sucesso(motivo);
  });

  app.post<{ Params: { id: string }; Body: { motivo_id?: number | null; motivo_descricao?: string | null } }>('/api/cotacao-frete/cotacoes/:id/motivo-prejuizo-logistico', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = obterUsuarioSessao(request);
    if (!usuario) {
      return reply.status(401).send(falha('NAO_AUTENTICADO', 'Sessao invalida ou expirada.'));
    }

    const resultado = await salvarMotivoPrejuizoCotacao({
      empresaId: usuario.empresaAtivaId!,
      cotacaoId: obterChaveCotacaoParametro(request.params.id),
      motivoId: request.body.motivo_id ?? null,
      motivoDescricao: request.body.motivo_descricao ?? null,
      usuarioId: usuario.id
    });

    await registrarAuditoria({
      empresaId: usuario.empresaAtivaId,
      usuarioId: usuario.id,
      moduloCodigo: 'COTACAO_FRETE',
      telaCodigo: 'DASHBOARD',
      tipoEvento: 'SALVAR_MOTIVO_PREJUIZO_LOGISTICO_COTACAO',
      tabelaAfetada: 'cotacoes_frete_motivos_prejuizo_logistico',
      registroId: 0,
      descricao: 'Motivo de prejuizo logistico vinculado a cotacao.',
      dadosNovos: resultado
    });

    return sucesso(resultado);
  });

  app.get('/api/telas/fonte', { preHandler: (app as any).autenticar }, async (request, reply) => {
    if (!exigirSuperadmin(request)) {
      return reply.status(403).send(falha('ACESSO_NEGADO', 'Recurso disponivel apenas para superadmin.'));
    }

    return sucesso(await listarTelasFonte());
  });

  app.get('/api/cadastro-produto-central/dashboard', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['PIM_VISUALIZAR_DASHBOARD', 'VISUALIZAR_CADASTRO_PRODUTO_CENTRAL'], 'Usuario sem permissao para visualizar Cadastro de Produto Central.');
    if (!usuario) return;
    return sucesso(await obterDashboardPim(usuario.empresaAtivaId!));
  });

  app.get<{ Querystring: { busca?: string; status?: string } }>('/api/cadastro-produto-central/produtos', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['PIM_VISUALIZAR_PRODUTOS', 'VISUALIZAR_CADASTRO_PRODUTO_CENTRAL'], 'Usuario sem permissao para visualizar produtos.');
    if (!usuario) return;
    return sucesso(await listarProdutos(usuario.empresaAtivaId!, request.query.busca, request.query.status));
  });

  app.get<{ Params: { id: string } }>('/api/cadastro-produto-central/produtos/:id', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['PIM_VISUALIZAR_PRODUTOS', 'VISUALIZAR_CADASTRO_PRODUTO_CENTRAL'], 'Usuario sem permissao para visualizar produto.');
    if (!usuario) return;
    const produto = await obterProdutoCompleto(usuario.empresaAtivaId!, Number(request.params.id));
    if (!produto) {
      return reply.status(404).send(falha('PRODUTO_NAO_ENCONTRADO', 'Produto nao encontrado.'));
    }
    return sucesso(produto);
  });

  app.post('/api/cadastro-produto-central/produtos', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['PIM_CRIAR', 'PIM_EDITAR', 'CRIAR_PRODUTO_PIM', 'EDITAR_PRODUTO_PIM'], 'Usuario sem permissao para salvar produtos.');
    if (!usuario) return;
    const produto = await salvarProduto(usuario.empresaAtivaId!, request.body as any, usuario.id);
    await registrarAuditoria({
      empresaId: usuario.empresaAtivaId,
      usuarioId: usuario.id,
      moduloCodigo: 'CADASTRO_PRODUTO_CENTRAL',
      telaCodigo: 'PIM_PRODUTOS',
      tipoEvento: 'SALVAR_PRODUTO',
      tabelaAfetada: 'produtos',
      registroId: Number((produto as any)?.id ?? 0),
      descricao: 'Produto mestre criado ou atualizado.',
      dadosNovos: produto
    });
    return sucesso(produto);
  });

  app.delete<{ Params: { id: string } }>('/api/cadastro-produto-central/produtos/:id', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['PIM_EXCLUIR', 'EXCLUIR_PRODUTO_PIM'], 'Usuario sem permissao para excluir produtos.');
    if (!usuario) return;
    const resultado = await excluirProduto(usuario.empresaAtivaId!, Number(request.params.id), usuario.id);
    return sucesso(resultado);
  });

  app.post<{ Params: { id: string }; Body: { status?: string; comentario?: string } }>('/api/cadastro-produto-central/produtos/:id/status', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const status = request.body.status ?? 'RASCUNHO';
    const permissaoPorStatus: Record<string, string[]> = {
      AGUARDANDO_APROVACAO: ['PIM_SOLICITAR_AJUSTES', 'PIM_EDITAR', 'EDITAR_PRODUTO_PIM'],
      APROVADO: ['PIM_APROVAR', 'APROVAR_PRODUTO_PIM'],
      REJEITADO: ['PIM_REJEITAR', 'REJEITAR_PRODUTO_PIM'],
      PUBLICADO: ['PIM_PUBLICAR', 'PUBLICAR_PRODUTO_PIM'],
      ARQUIVADO: ['PIM_ARQUIVAR'],
      RASCUNHO: ['PIM_EDITAR', 'EDITAR_PRODUTO_PIM']
    };
    const usuario = await exigirUmaPermissao(request, reply, permissaoPorStatus[status] ?? ['PIM_EDITAR', 'EDITAR_PRODUTO_PIM'], 'Usuario sem permissao para alterar status de produto.');
    if (!usuario) return;
    const resultado = await alterarStatusProduto(usuario.empresaAtivaId!, Number(request.params.id), status, usuario.id, request.body.comentario);
    return sucesso(resultado);
  });

  app.post<{ Params: { id: string } }>('/api/cadastro-produto-central/produtos/:id/restaurar', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['PIM_RESTAURAR', 'PIM_REATIVAR', 'PIM_EDITAR'], 'Usuario sem permissao para restaurar produtos.');
    if (!usuario) return;
    return sucesso(await restaurarProduto(usuario.empresaAtivaId!, Number(request.params.id), usuario.id));
  });

  app.post<{ Params: { id: string } }>('/api/cadastro-produto-central/produtos/:id/duplicar', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['PIM_DUPLICAR', 'PIM_CRIAR', 'CRIAR_PRODUTO_PIM'], 'Usuario sem permissao para duplicar produtos.');
    if (!usuario) return;
    const resultado = await duplicarProduto(usuario.empresaAtivaId!, Number(request.params.id), usuario.id);
    if (!resultado) {
      return reply.status(404).send(falha('PRODUTO_NAO_ENCONTRADO', 'Produto nao encontrado para duplicacao.'));
    }
    return sucesso(resultado);
  });

  app.get('/api/cadastro-produto-central/produtos-exportacao', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['PIM_EXPORTAR'], 'Usuario sem permissao para exportar produtos.');
    if (!usuario) return;
    return sucesso(await exportarProdutos(usuario.empresaAtivaId!));
  });

  app.get('/api/cadastro-produto-central/componentes', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['PIM_VISUALIZAR_COMPONENTES', 'VISUALIZAR_CADASTRO_PRODUTO_CENTRAL'], 'Usuario sem permissao para visualizar componentes.');
    if (!usuario) return;
    return sucesso(await listarComponentes(usuario.empresaAtivaId!));
  });

  app.post('/api/cadastro-produto-central/componentes', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['PIM_EDITAR', 'EDITAR_PRODUTO_PIM'], 'Usuario sem permissao para salvar componentes.');
    if (!usuario) return;
    return sucesso(await salvarComponente(usuario.empresaAtivaId!, request.body as any, usuario.id));
  });

  app.get('/api/cadastro-produto-central/atributos', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['PIM_VISUALIZAR_ATRIBUTOS', 'VISUALIZAR_CADASTRO_PRODUTO_CENTRAL'], 'Usuario sem permissao para visualizar atributos.');
    if (!usuario) return;
    return sucesso({ atributos: await listarAtributos(usuario.empresaAtivaId!), grupos: await listarGruposAtributos(usuario.empresaAtivaId!) });
  });

  app.post('/api/cadastro-produto-central/atributos', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['PIM_EDITAR', 'PIM_VISUALIZAR_ATRIBUTOS', 'CONFIGURAR_ATRIBUTOS_PIM'], 'Usuario sem permissao para configurar atributos.');
    if (!usuario) return;
    return sucesso(await salvarAtributo(usuario.empresaAtivaId!, request.body as any));
  });

  app.delete<{ Params: { id: string } }>('/api/cadastro-produto-central/atributos/:id', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['PIM_EDITAR', 'CONFIGURAR_ATRIBUTOS_PIM'], 'Usuario sem permissao para excluir atributos.');
    if (!usuario) return;
    return sucesso(await excluirAtributo(usuario.empresaAtivaId!, Number(request.params.id)));
  });

  app.get('/api/cadastro-produto-central/atributos-canais-mapeamentos', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['PIM_VISUALIZAR_ATRIBUTOS', 'PIM_VISUALIZAR_PUBLICACAO', 'VISUALIZAR_CADASTRO_PRODUTO_CENTRAL'], 'Usuario sem permissao para visualizar atributos por canal.');
    if (!usuario) return;
    return sucesso(await listarMapeamentosAtributosCanais(usuario.empresaAtivaId!));
  });

  app.post('/api/cadastro-produto-central/atributos-canais-mapeamentos', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['PIM_EDITAR', 'CONFIGURAR_ATRIBUTOS_PIM', 'CONFIGURAR_CANAIS_PIM'], 'Usuario sem permissao para configurar atributos por canal.');
    if (!usuario) return;
    return sucesso(await salvarMapeamentoAtributoCanal(usuario.empresaAtivaId!, request.body as any));
  });

  app.delete<{ Params: { id: string } }>('/api/cadastro-produto-central/atributos-canais-mapeamentos/:id', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['PIM_EDITAR', 'CONFIGURAR_ATRIBUTOS_PIM', 'CONFIGURAR_CANAIS_PIM'], 'Usuario sem permissao para excluir mapeamento de atributo por canal.');
    if (!usuario) return;
    return sucesso(await excluirMapeamentoAtributoCanal(usuario.empresaAtivaId!, Number(request.params.id)));
  });

  app.get('/api/cadastro-produto-central/canais', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['PIM_VISUALIZAR_INTEGRACOES', 'PIM_VISUALIZAR_PUBLICACAO', 'VISUALIZAR_CADASTRO_PRODUTO_CENTRAL'], 'Usuario sem permissao para visualizar canais.');
    if (!usuario) return;
    return sucesso(await listarCanais(usuario.empresaAtivaId!));
  });

  app.post('/api/cadastro-produto-central/canais', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['PIM_EDITAR', 'PIM_VISUALIZAR_INTEGRACOES', 'CONFIGURAR_CANAIS_PIM'], 'Usuario sem permissao para configurar canais.');
    if (!usuario) return;
    return sucesso(await salvarCanal(usuario.empresaAtivaId!, request.body as any));
  });

  app.get('/api/cadastro-produto-central/concorrentes', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['PIM_VISUALIZAR_INTEGRACOES', 'CONFIGURAR_CANAIS_PIM', 'VISUALIZAR_CADASTRO_PRODUTO_CENTRAL'], 'Usuario sem permissao para visualizar concorrentes.');
    if (!usuario) return;
    return sucesso(await listarFontesComparacao(usuario.empresaAtivaId!));
  });

  app.post('/api/cadastro-produto-central/concorrentes', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['PIM_EDITAR', 'CONFIGURAR_CANAIS_PIM'], 'Usuario sem permissao para cadastrar concorrentes.');
    if (!usuario) return;
    return sucesso(await salvarFonteComparacao(usuario.empresaAtivaId!, request.body as any));
  });

  app.delete<{ Params: { id: string } }>('/api/cadastro-produto-central/concorrentes/:id', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['PIM_EDITAR', 'CONFIGURAR_CANAIS_PIM'], 'Usuario sem permissao para inativar concorrentes.');
    if (!usuario) return;
    return sucesso(await excluirFonteComparacao(usuario.empresaAtivaId!, Number(request.params.id)));
  });

  app.get<{ Params: { id: string } }>('/api/cadastro-produto-central/concorrentes/:id/atributos', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['PIM_VISUALIZAR_INTEGRACOES', 'CONFIGURAR_CANAIS_PIM', 'VISUALIZAR_CADASTRO_PRODUTO_CENTRAL'], 'Usuario sem permissao para visualizar atributos de concorrentes.');
    if (!usuario) return;
    return sucesso(await listarAtributosComparacao(usuario.empresaAtivaId!, Number(request.params.id)));
  });

  app.post<{ Params: { id: string } }>('/api/cadastro-produto-central/concorrentes/:id/atributos', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['PIM_EDITAR', 'CONFIGURAR_CANAIS_PIM'], 'Usuario sem permissao para cadastrar atributos de concorrentes.');
    if (!usuario) return;
    return sucesso(await salvarAtributosComparacao(usuario.empresaAtivaId!, Number(request.params.id), request.body as any));
  });

  app.get<{ Params: { id: string } }>('/api/cadastro-produto-central/concorrentes/:id/depara', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['PIM_VISUALIZAR_INTEGRACOES', 'CONFIGURAR_CANAIS_PIM', 'VISUALIZAR_CADASTRO_PRODUTO_CENTRAL'], 'Usuario sem permissao para visualizar De/Para de concorrentes.');
    if (!usuario) return;
    return sucesso(await obterDeParaConcorrente(usuario.empresaAtivaId!, Number(request.params.id)));
  });

  app.post('/api/cadastro-produto-central/concorrentes/anuncios/extrair', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['PIM_VISUALIZAR_PRODUTOS', 'PIM_EDITAR'], 'Usuario sem permissao para extrair dados de anuncios.');
    if (!usuario) return;
    return sucesso(await extrairAnuncioComparacao(usuario.empresaAtivaId!, request.body as any));
  });

  app.post<{ Params: { id: string } }>('/api/cadastro-produto-central/concorrentes/:id/carregar', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['PIM_EDITAR', 'PIM_VISUALIZAR_PRODUTOS'], 'Usuario sem permissao para carregar dados de concorrentes.');
    if (!usuario) return;
    return sucesso(await carregarFonteComparacao(usuario.empresaAtivaId!, Number(request.params.id), request.body as any, usuario.id));
  });

  app.post('/api/cadastro-produto-central/concorrentes/anuncios', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['PIM_EDITAR', 'PIM_VISUALIZAR_PRODUTOS'], 'Usuario sem permissao para salvar comparacoes de anuncios.');
    if (!usuario) return;
    return sucesso(await salvarComparacaoAnuncio(usuario.empresaAtivaId!, request.body as any, usuario.id));
  });

  app.get<{ Querystring: { produto_id?: string } }>('/api/cadastro-produto-central/concorrentes/anuncios', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['PIM_VISUALIZAR_PRODUTOS', 'VISUALIZAR_CADASTRO_PRODUTO_CENTRAL'], 'Usuario sem permissao para visualizar comparacoes de anuncios.');
    if (!usuario) return;
    return sucesso(await listarComparacoesProduto(usuario.empresaAtivaId!, request.query.produto_id ? Number(request.query.produto_id) : undefined));
  });

  app.get('/api/cadastro-produto-central/concorrentes/cobertura', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['PIM_VISUALIZAR_PRODUTOS', 'VISUALIZAR_CADASTRO_PRODUTO_CENTRAL'], 'Usuario sem permissao para visualizar cobertura de concorrentes.');
    if (!usuario) return;
    return sucesso(await listarCoberturaComparacaoConcorrentes(usuario.empresaAtivaId!));
  });

  app.get<{ Params: { produtoId: string } }>('/api/cadastro-produto-central/comparacao-matriz/:produtoId', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['PIM_VISUALIZAR_PRODUTOS', 'VISUALIZAR_CADASTRO_PRODUTO_CENTRAL'], 'Usuario sem permissao para visualizar a matriz comparativa.');
    if (!usuario) return;
    return sucesso(await obterMatrizComparacaoProduto(usuario.empresaAtivaId!, Number(request.params.produtoId)));
  });

  app.post<{ Params: { produtoId: string }; Body: { codigo?: string; valor?: string } }>('/api/cadastro-produto-central/comparacao-consolidado/:produtoId', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['PIM_EDITAR', 'PIM_VISUALIZAR_PRODUTOS', 'EDITAR_PRODUTO_PIM'], 'Usuario sem permissao para editar o Consolidado da matriz.');
    if (!usuario) return;
    return sucesso(await salvarConsolidadoComparacaoProduto(usuario.empresaAtivaId!, Number(request.params.produtoId), request.body as any, usuario.id));
  });

  registrarRotasRevisaoCadastro(app, exigirUmaPermissao);
  registrarRotasWms(app, exigirUmaPermissao);

  app.get('/api/cadastro-produto-central/score-canais', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['PIM_VISUALIZAR_PRODUTOS', 'PIM_VISUALIZAR_PUBLICACAO', 'VISUALIZAR_CADASTRO_PRODUTO_CENTRAL'], 'Usuario sem permissao para visualizar score por canal.');
    if (!usuario) return;
    return sucesso(await listarScoreCanais(usuario.empresaAtivaId!));
  });

  app.get<{ Params: { produtoId: string } }>('/api/cadastro-produto-central/assets/candidatos/:produtoId', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['PIM_VISUALIZAR_ASSETS', 'VISUALIZAR_CADASTRO_PRODUTO_CENTRAL'], 'Usuario sem permissao para visualizar candidatos de imagens e documentos.');
    if (!usuario) return;
    return sucesso(await listarCandidatosMidiaProduto(usuario.empresaAtivaId!, Number(request.params.produtoId)));
  });

  app.get<{ Querystring: { busca?: string } }>('/api/cadastro-produto-central/assets', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['PIM_VISUALIZAR_ASSETS', 'VISUALIZAR_CADASTRO_PRODUTO_CENTRAL'], 'Usuario sem permissao para visualizar imagens e documentos.');
    if (!usuario) return;
    return sucesso(await listarAssets(usuario.empresaAtivaId!, request.query.busca));
  });

  app.post('/api/cadastro-produto-central/assets', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['PIM_EDITAR', 'PIM_VISUALIZAR_ASSETS', 'GERENCIAR_IMAGENS_PIM'], 'Usuario sem permissao para gerenciar ativos digitais.');
    if (!usuario) return;
    return sucesso(await salvarAsset(usuario.empresaAtivaId!, request.body as any, usuario.id));
  });

  app.post('/api/cadastro-produto-central/assets/vinculos', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['PIM_EDITAR', 'PIM_VISUALIZAR_ASSETS', 'GERENCIAR_IMAGENS_PIM'], 'Usuario sem permissao para vincular imagens e documentos.');
    if (!usuario) return;
    return sucesso(await vincularAssetsProdutos(usuario.empresaAtivaId!, request.body as any, usuario.id));
  });

  app.delete<{ Params: { produtoId: string; assetId: string } }>('/api/cadastro-produto-central/produtos/:produtoId/assets/:assetId', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['PIM_EDITAR', 'PIM_VISUALIZAR_ASSETS', 'GERENCIAR_IMAGENS_PIM'], 'Usuario sem permissao para desvincular imagens e documentos.');
    if (!usuario) return;
    return sucesso(await desvincularAssetProduto(usuario.empresaAtivaId!, Number(request.params.produtoId), Number(request.params.assetId)));
  });

  app.get('/api/cadastro-produto-central/importacoes', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['PIM_VISUALIZAR_IMPORTACAO', 'PIM_IMPORTAR', 'IMPORTAR_PLANILHA_PIM'], 'Usuario sem permissao para importar planilhas.');
    if (!usuario) return;
    return sucesso(await listarImportacoes(usuario.empresaAtivaId!));
  });

  app.post('/api/cadastro-produto-central/importacoes', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['PIM_IMPORTAR', 'IMPORTAR_PLANILHA_PIM'], 'Usuario sem permissao para importar planilhas.');
    if (!usuario) return;
    return sucesso(await registrarImportacao(usuario.empresaAtivaId!, request.body as any, usuario.id));
  });

  app.get('/api/cadastro-produto-central/sqlserver/conexoes', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['PIM_VISUALIZAR_IMPORTACAO', 'PIM_IMPORTAR', 'GERENCIAR_INTEGRACOES_PIM'], 'Usuario sem permissao para visualizar conexoes SQL Server.');
    if (!usuario) return;
    return sucesso(await listarConexoesSqlServerPim(usuario.empresaAtivaId!));
  });

  app.post('/api/cadastro-produto-central/sqlserver/conexoes', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['PIM_IMPORTAR', 'GERENCIAR_INTEGRACOES_PIM'], 'Usuario sem permissao para configurar conexao SQL Server.');
    if (!usuario) return;
    return sucesso(await salvarConexaoSqlServerPim(usuario.empresaAtivaId!, request.body as any, usuario.id));
  });

  app.post<{ Params: { id: string } }>('/api/cadastro-produto-central/sqlserver/conexoes/:id/testar', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['PIM_IMPORTAR', 'GERENCIAR_INTEGRACOES_PIM'], 'Usuario sem permissao para testar conexao SQL Server.');
    if (!usuario) return;
    return sucesso(await testarConexaoSqlServerPim(usuario.empresaAtivaId!, Number(request.params.id)));
  });

  app.get('/api/cadastro-produto-central/sqlserver/consultas', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['PIM_VISUALIZAR_IMPORTACAO', 'PIM_IMPORTAR'], 'Usuario sem permissao para visualizar consultas SQL Server.');
    if (!usuario) return;
    return sucesso(await listarConsultasSqlServerPim(usuario.empresaAtivaId!));
  });

  app.post('/api/cadastro-produto-central/sqlserver/consultas', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['PIM_IMPORTAR', 'IMPORTAR_PLANILHA_PIM'], 'Usuario sem permissao para salvar consultas SQL Server.');
    if (!usuario) return;
    return sucesso(await salvarConsultaSqlServerPim(usuario.empresaAtivaId!, request.body as any, usuario.id));
  });

  app.delete<{ Params: { id: string } }>('/api/cadastro-produto-central/sqlserver/consultas/:id', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['PIM_IMPORTAR', 'IMPORTAR_PLANILHA_PIM'], 'Usuario sem permissao para excluir consultas SQL Server.');
    if (!usuario) return;
    return sucesso(await excluirConsultaSqlServerPim(usuario.empresaAtivaId!, Number(request.params.id)));
  });

  app.post('/api/cadastro-produto-central/sqlserver/consultar', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['PIM_IMPORTAR', 'IMPORTAR_PLANILHA_PIM'], 'Usuario sem permissao para consultar SQL Server.');
    if (!usuario) return;
    return sucesso(await consultarSqlServerPim(usuario.empresaAtivaId!, request.body as any));
  });

  app.post('/api/cadastro-produto-central/sqlserver/cargas', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['PIM_IMPORTAR', 'IMPORTAR_PLANILHA_PIM'], 'Usuario sem permissao para executar carga SQL Server.');
    if (!usuario) return;
    return sucesso(await executarCargaSqlServerPim(usuario.empresaAtivaId!, request.body as any, usuario.id));
  });

  app.get('/api/cadastro-produto-central/sqlserver/cargas', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['PIM_VISUALIZAR_IMPORTACAO', 'PIM_IMPORTAR'], 'Usuario sem permissao para visualizar cargas SQL Server.');
    if (!usuario) return;
    return sucesso(await listarCargasSqlServerPim(usuario.empresaAtivaId!));
  });

  app.get('/api/cadastro-produto-central/workflows', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['PIM_VISUALIZAR_WORKFLOW', 'PIM_VISUALIZAR_APROVACAO', 'VISUALIZAR_CADASTRO_PRODUTO_CENTRAL'], 'Usuario sem permissao para visualizar workflows.');
    if (!usuario) return;
    return sucesso(await listarWorkflowAprovacoes(usuario.empresaAtivaId!));
  });

  app.get('/api/cadastro-produto-central/configuracoes', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['PIM_VISUALIZAR_CONFIGURACOES', 'PIM_EDITAR', 'CONFIGURAR_MODULO_PIM'], 'Usuario sem permissao para configurar o modulo.');
    if (!usuario) return;
    return sucesso(await listarConfiguracoesModulo(usuario.empresaAtivaId!));
  });

  app.post('/api/cadastro-produto-central/configuracoes', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['PIM_VISUALIZAR_CONFIGURACOES', 'CONFIGURAR_MODULO_PIM'], 'Usuario sem permissao para configurar o modulo.');
    if (!usuario) return;
    return sucesso(await salvarConfiguracoesModulo(usuario.empresaAtivaId!, request.body as any, usuario.id));
  });

  app.post('/api/cadastro-produto-central/ia/testar', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['PIM_VISUALIZAR_IA', 'USAR_IA_PIM', 'CONFIGURAR_IA_PIM'], 'Usuario sem permissao para testar IA.');
    if (!usuario) return;
    return sucesso(await testarIaCadastroProdutoCentral(usuario.empresaAtivaId!, request.body as any));
  });

  app.post<{ Params: { id: string } }>('/api/cadastro-produto-central/produtos/:id/ia/comparar', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['PIM_VISUALIZAR_IA', 'USAR_IA_PIM', 'PIM_EDITAR'], 'Usuario sem permissao para comparar dados com IA.');
    if (!usuario) return;
    return sucesso(await compararProdutoComIa(usuario.empresaAtivaId!, Number(request.params.id), request.body as any, usuario.id));
  });

  app.get('/api/cadastro-produto-central/auditoria', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['PIM_VISUALIZAR_AUDITORIA', 'VISUALIZAR_AUDITORIA_PIM'], 'Usuario sem permissao para visualizar auditoria do PIM.');
    if (!usuario) return;
    return sucesso(await listarAuditoriaPim(usuario.empresaAtivaId!));
  });

  function montarFiltrosFrota(query: any, empresaId: number) {
    const departamentosIds = String(query.departamentos_ids ?? '')
      .split(',')
      .map((item) => Number(item))
      .filter(Boolean);

    return {
      empresaId,
      departamentosIds,
      fornecedorId: query.fornecedor_id ? Number(query.fornecedor_id) : null,
      placa: query.placa ?? null,
      motoristaId: query.motorista_id ? Number(query.motorista_id) : null,
      dataInicial: query.data_inicial ?? null,
      dataFinal: query.data_final ?? null,
      validado: query.validado ?? null,
      integrado: query.integrado ?? null,
      tipoDespesaId: query.tipo_despesa_id ? Number(query.tipo_despesa_id) : null,
      numeroDocumento: query.numero_documento ?? null,
      fatura: query.fatura ?? null,
      ativo: query.ativo ?? null
    };
  }

  async function montarFiltrosKmFrota(query: any, usuario: any, usarPeriodoPadrao = false, somenteCoordenacaoValidacao = false) {
    const permissoes = usuario.empresaAtivaId ? await listarCodigosPermissaoUsuario(usuario.id, usuario.empresaAtivaId) : [];
    const contexto = await obterContextoKmFrota(usuario.empresaAtivaId!, usuario.id, permissoes);
    const motoristaPadraoId = Number((contexto.motorista as any)?.id ?? 0) || null;
    const podeVerTodosKm = Boolean(contexto.pode_ver_terceiros);
    const podeVerKmCoordenador = Boolean(contexto.pode_ver_km_coordenador);
    const coordenadorPadraoId = (contexto.motorista as any)?.coordenador && motoristaPadraoId ? motoristaPadraoId : null;
    const coordenadorFiltroInformado = query.coordenador_id ? Number(query.coordenador_id) : null;
    const coordenadorId = podeVerTodosKm
      ? coordenadorFiltroInformado
      : (podeVerKmCoordenador ? (coordenadorPadraoId ?? -1) : null);
    const somenteCoordenacao = somenteCoordenacaoValidacao || query.somente_coordenacao === 'SIM';
    return {
      empresaId: usuario.empresaAtivaId!,
      dataInicial: query.data_inicial ?? (usarPeriodoPadrao ? contexto.periodo.data_inicial : null),
      dataFinal: query.data_final ?? (usarPeriodoPadrao ? contexto.periodo.data_final : null),
      motoristaId: query.motorista_id ? Number(query.motorista_id) : null,
      veiculoId: query.veiculo_id ? Number(query.veiculo_id) : null,
      departamentoId: query.departamento_id ? Number(query.departamento_id) : null,
      coordenadorId,
      validado: query.validado ?? null,
      integrado: query.integrado ?? null,
      cancelado: query.cancelado ?? null,
      usuarioId: usuario.id,
      podeVerTerceiros: podeVerTodosKm
        || Boolean(query.motorista_id && Number(query.motorista_id) === motoristaPadraoId && !podeVerKmCoordenador),
      podeVerKmCoordenador,
      incluirProprioComCoordenacao: Boolean(podeVerKmCoordenador && coordenadorPadraoId && !somenteCoordenacaoValidacao),
      somenteCoordenacao
    };
  }

  app.addHook('preHandler', async (request) => {
    if (request.url.startsWith('/api/frota') || request.url.startsWith('/api/logistica') || request.url.startsWith('/api/business-intelligence')) {
      await garantirEstruturaFrota();
    }
  });

  app.get('/api/logistica/notas', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirPermissao(request, reply, 'LOGISTICA_CONSULTAR', 'Usuario sem permissao para consultar Logistica.');
    if (!usuario) return;
    return sucesso(await listarNotasLogistica(usuario.empresaAtivaId!, request.query as any));
  });

  app.get<{ Params: { id: string } }>('/api/logistica/notas/:id/produtos', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirPermissao(request, reply, 'LOGISTICA_CONSULTAR', 'Usuario sem permissao para consultar produtos da nota.');
    if (!usuario) return;
    try {
      return sucesso(await listarProdutosNotaLogistica(usuario.empresaAtivaId!, Number(request.params.id)));
    } catch (error: any) {
      return reply.status(404).send(falha('PRODUTOS_NOTA_NAO_LOCALIZADOS', error?.message ?? 'Nota fiscal nao localizada para consultar produtos.'));
    }
  });

  app.get('/api/logistica/mdfes', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirPermissao(request, reply, 'LOGISTICA_CONSULTAR', 'Usuario sem permissao para consultar MDF-es.');
    if (!usuario) return;
    return sucesso(await listarMdfesLogistica(usuario.empresaAtivaId!, request.query as any));
  });

  app.get('/api/logistica/mdfes/:id', { preHandler: (app as any).autenticar }, async (request: any, reply) => {
    const usuario = await exigirPermissao(request, reply, 'LOGISTICA_CONSULTAR', 'Usuario sem permissao para abrir MDF-e.');
    if (!usuario) return;
    const mdfe = await obterMdfeLogistica(usuario.empresaAtivaId!, Number(request.params.id));
    if (!mdfe) return reply.status(404).send(falha('MDFE_NAO_LOCALIZADO', 'MDF-e nao localizado.'));
    return sucesso(mdfe);
  });

  app.get<{ Params: { id: string } }>('/api/logistica/mdfes/:id/eventos', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirPermissao(request, reply, 'LOGISTICA_CONSULTAR', 'Usuario sem permissao para consultar eventos do MDF-e.');
    if (!usuario) return;
    return sucesso(await listarEventosMdfeLogistica(usuario.empresaAtivaId!, { mdfe_id: request.params.id }));
  });

  app.post<{ Params: { id: string } }>('/api/logistica/mdfes/:id/sincronizar-eventos', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirPermissao(request, reply, 'LOGISTICA_GERAR_MDFE', 'Usuario sem permissao para buscar eventos do MDF-e na SEFAZ.');
    if (!usuario) return;
    try {
      return sucesso(await sincronizarEventosMdfeLogistica(usuario.empresaAtivaId!, 'mdfe', Number(request.params.id), usuario.id));
    } catch (error: any) {
      return reply.status(400).send(falha('FALHA_CONSULTAR_EVENTOS_MDFE', error?.message ?? 'Falha ao consultar eventos do MDF-e na SEFAZ.'));
    }
  });

  app.get('/api/logistica/notas-com-carga-mdfe', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirPermissao(request, reply, 'LOGISTICA_CONSULTAR', 'Usuario sem permissao para consultar notas com carga/MDF-e.');
    if (!usuario) return;
    return sucesso(await listarNotasComCargaMdfeLogistica(usuario.empresaAtivaId!, request.query as any));
  });

  app.get('/api/logistica/solicitacoes-mdfe/para-encerrar', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirPermissao(request, reply, 'LOGISTICA_CONSULTAR', 'Usuario sem permissao para consultar MDF-e para encerrar.');
    if (!usuario) return;
    return sucesso(await listarSolicitacoesMdfeParaEncerrarLogistica(usuario.empresaAtivaId!));
  });

  app.get('/api/logistica/percursos', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirPermissao(request, reply, 'LOGISTICA_CONSULTAR', 'Usuario sem permissao para consultar percursos.');
    if (!usuario) return;
    return sucesso(await listarPercursosUfLogistica(usuario.empresaAtivaId!));
  });

  app.post('/api/logistica/percursos', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirPermissao(request, reply, 'LOGISTICA_ALTERAR', 'Usuario sem permissao para salvar percursos.');
    if (!usuario) return;
    return sucesso(await salvarPercursoUfLogistica(usuario.empresaAtivaId!, usuario.id, request.body as any));
  });

  app.delete<{ Params: { id: string } }>('/api/logistica/percursos/:id', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirPermissao(request, reply, 'LOGISTICA_EXCLUIR', 'Usuario sem permissao para excluir percursos.');
    if (!usuario) return;
    return sucesso(await excluirPercursoUfLogistica(Number(request.params.id), usuario.id));
  });

  app.get('/api/logistica/configuracoes', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['LOGISTICA_CONFIGURAR'], 'Usuario sem permissao para consultar configuracoes da Logistica.');
    if (!usuario) return;
    return sucesso(await listarConfiguracoesLogistica(usuario.empresaAtivaId!));
  });

  app.post('/api/logistica/configuracoes', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['LOGISTICA_CONFIGURAR'], 'Usuario sem permissao para salvar configuracoes da Logistica.');
    if (!usuario) return;
    return sucesso(await salvarConfiguracoesLogistica(usuario.empresaAtivaId!, request.body as any, usuario.id));
  });

  app.get('/api/logistica/cargas', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirPermissao(request, reply, 'LOGISTICA_CONSULTAR', 'Usuario sem permissao para consultar cargas.');
    if (!usuario) return;
    return sucesso(await listarCargasLogistica(usuario.empresaAtivaId!, request.query as any));
  });

  app.post('/api/logistica/cargas', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['LOGISTICA_INCLUIR', 'LOGISTICA_ALTERAR'], 'Usuario sem permissao para salvar cargas.');
    if (!usuario) return;
    return sucesso(await salvarCargaLogistica(usuario.empresaAtivaId!, usuario.id, request.body as any));
  });

  app.delete<{ Params: { id: string } }>('/api/logistica/cargas/:id', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirPermissao(request, reply, 'LOGISTICA_EXCLUIR', 'Usuario sem permissao para excluir cargas.');
    if (!usuario) return;
    try {
      return sucesso(await excluirCargaLogistica(usuario.empresaAtivaId!, Number(request.params.id), usuario.id));
    } catch (error: any) {
      return reply.status(400).send(falha('FALHA_EXCLUIR_CARGA', error?.message ?? 'Falha ao excluir carga.'));
    }
  });

  app.get<{ Params: { id: string } }>('/api/logistica/cargas/:id', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirPermissao(request, reply, 'LOGISTICA_CONSULTAR', 'Usuario sem permissao para abrir carga.');
    if (!usuario) return;
    const carga = await obterCargaLogistica(usuario.empresaAtivaId!, Number(request.params.id));
    if (!carga) return reply.status(404).send(falha('CARGA_NAO_LOCALIZADA', 'Carga nao localizada.'));
    return sucesso(carga);
  });

  app.post<{ Params: { id: string }; Body: { chave_acesso?: string; confirmar_outra_carga?: boolean; confirmar_mdfe_ativo?: boolean } }>('/api/logistica/cargas/:id/notas', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirPermissao(request, reply, 'LOGISTICA_ALTERAR', 'Usuario sem permissao para adicionar notas.');
    if (!usuario) return;
    try {
      return sucesso(await adicionarNotaCargaLogistica(usuario.empresaAtivaId!, Number(request.params.id), String(request.body.chave_acesso ?? ''), usuario.id, request.body));
    } catch (error: any) {
      return reply.status(400).send(falha('FALHA_LEITURA_NOTA', error?.message ?? 'Falha ao ler nota.'));
    }
  });

  app.delete<{ Params: { id: string; notaId: string }; Body: { cancelar_mdfe_existente?: boolean } }>('/api/logistica/cargas/:id/notas/:notaId', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirPermissao(request, reply, 'LOGISTICA_ALTERAR', 'Usuario sem permissao para remover notas.');
    if (!usuario) return;
    try {
      return sucesso(await removerNotaCargaLogistica(Number(request.params.id), Number(request.params.notaId), usuario.id, request.body as any));
    } catch (error: any) {
      return reply.status(400).send(falha('FALHA_REMOVER_NOTA', error?.message ?? 'Falha ao remover nota.'));
    }
  });

  app.post<{ Params: { id: string } }>('/api/logistica/cargas/:id/preparar-mdfe', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirPermissao(request, reply, 'LOGISTICA_GERAR_MDFE', 'Usuario sem permissao para gerar MDF-e.');
    if (!usuario) return;
    return sucesso(await prepararGeracaoMdfeLogistica(usuario.empresaAtivaId!, Number(request.params.id)));
  });

  app.post<{ Params: { id: string } }>('/api/logistica/cargas/:id/gerar-mdfe', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirPermissao(request, reply, 'LOGISTICA_GERAR_MDFE', 'Usuario sem permissao para gerar MDF-e.');
    if (!usuario) return;
    try {
      return sucesso(await gerarMdfeLogistica(usuario.empresaAtivaId!, Number(request.params.id), usuario.id, request.body as any));
    } catch (error: any) {
      return reply.status(400).send(falha('FALHA_GERAR_MDFE', error?.message ?? 'Falha ao gerar MDF-e.'));
    }
  });

  app.post<{ Params: { id: string } }>('/api/logistica/solicitacoes-mdfe/:id/transmitir', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirPermissao(request, reply, 'LOGISTICA_GERAR_MDFE', 'Usuario sem permissao para transmitir MDF-e.');
    if (!usuario) return;
    try {
      return sucesso(await transmitirMdfeLogistica(usuario.empresaAtivaId!, Number(request.params.id), usuario.id));
    } catch (error: any) {
      return reply.status(400).send(falha('FALHA_TRANSMITIR_MDFE', error?.message ?? 'Falha ao transmitir MDF-e.'));
    }
  });

  app.delete<{ Params: { id: string; notaId: string } }>('/api/logistica/solicitacoes-mdfe/:id/notas/:notaId', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirPermissao(request, reply, 'LOGISTICA_GERAR_MDFE', 'Usuario sem permissao para remover nota do MDF-e.');
    if (!usuario) return;
    try {
      return sucesso(await removerNotaSolicitacaoMdfeLogistica(usuario.empresaAtivaId!, Number(request.params.id), Number(request.params.notaId), usuario.id));
    } catch (error: any) {
      return reply.status(400).send(falha('FALHA_REMOVER_NOTA_MDFE', error?.message ?? 'Falha ao remover nota do MDF-e.'));
    }
  });

  app.post<{ Params: { id: string }; Body: { protocolo_autorizacao?: string; data_hora_autorizacao?: string; retorno_sefaz?: unknown } }>('/api/logistica/solicitacoes-mdfe/:id/registrar-autorizacao', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirPermissao(request, reply, 'LOGISTICA_GERAR_MDFE', 'Usuario sem permissao para registrar autorizacao de MDF-e.');
    if (!usuario) return;
    try {
      return sucesso(await registrarAutorizacaoMdfeLogistica(usuario.empresaAtivaId!, Number(request.params.id), usuario.id, request.body as any));
    } catch (error: any) {
      return reply.status(400).send(falha('FALHA_AUTORIZAR_MDFE', error?.message ?? 'Falha ao registrar autorizacao de MDF-e.'));
    }
  });

  app.post<{ Params: { id: string }; Body: { motivo?: string } }>('/api/logistica/solicitacoes-mdfe/:id/cancelar', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirPermissao(request, reply, 'LOGISTICA_GERAR_MDFE', 'Usuario sem permissao para cancelar MDF-e.');
    if (!usuario) return;
    return sucesso(await cancelarSolicitacaoMdfeLogistica(usuario.empresaAtivaId!, Number(request.params.id), usuario.id, String(request.body?.motivo ?? '')));
  });

  app.post<{ Params: { id: string }; Body: { motivo?: string } }>('/api/logistica/solicitacoes-mdfe/:id/encerrar', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirPermissao(request, reply, 'LOGISTICA_GERAR_MDFE', 'Usuario sem permissao para encerrar MDF-e.');
    if (!usuario) return;
    return sucesso(await encerrarSolicitacaoMdfeLogistica(usuario.empresaAtivaId!, Number(request.params.id), usuario.id, String(request.body?.motivo ?? '')));
  });

  app.get<{ Params: { id: string } }>('/api/logistica/solicitacoes-mdfe/:id/eventos', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirPermissao(request, reply, 'LOGISTICA_CONSULTAR', 'Usuario sem permissao para consultar eventos do MDF-e.');
    if (!usuario) return;
    return sucesso(await listarEventosMdfeLogistica(usuario.empresaAtivaId!, { solicitacao_mdfe_id: request.params.id }));
  });

  app.post<{ Params: { id: string } }>('/api/logistica/solicitacoes-mdfe/:id/sincronizar-eventos', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirPermissao(request, reply, 'LOGISTICA_GERAR_MDFE', 'Usuario sem permissao para buscar eventos do MDF-e na SEFAZ.');
    if (!usuario) return;
    try {
      return sucesso(await sincronizarEventosMdfeLogistica(usuario.empresaAtivaId!, 'solicitacao', Number(request.params.id), usuario.id));
    } catch (error: any) {
      return reply.status(400).send(falha('FALHA_CONSULTAR_EVENTOS_MDFE', error?.message ?? 'Falha ao consultar eventos do MDF-e na SEFAZ.'));
    }
  });

  app.get<{ Params: { id: string } }>('/api/logistica/solicitacoes-mdfe/:id/damdfe', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirPermissao(request, reply, 'LOGISTICA_CONSULTAR', 'Usuario sem permissao para consultar DAMDFE.');
    if (!usuario) return;
    try {
      const dados = await obterDamdfeLogistica(usuario.empresaAtivaId!, Number(request.params.id));
      const html = `<!doctype html><html><head><meta charset="utf-8"><title>DAMDFE ${htmlSeguro(dados.solicitacao.numero_mdfe ?? '')}</title>${estiloDamdfe}</head><body><button class="printBtn" onclick="print()">Imprimir</button>${montarDamdfeHtml(dados)}</body></html>`;
      return reply.type('text/html; charset=utf-8').send(html);
    } catch (error: any) {
      return reply.status(400).send(falha('FALHA_DAMD_FE', error?.message ?? 'Falha ao gerar DAMDFE.'));
    }
  });

  app.get('/api/logistica/edis-transportadora', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirPermissao(request, reply, 'LOGISTICA_CONSULTAR', 'Usuario sem permissao para consultar EDIs.');
    if (!usuario) return;
    return sucesso(await listarEdisTransportadoraLogistica(usuario.empresaAtivaId!, request.query as any));
  });

  app.post<{ Body: any }>('/api/logistica/edis-transportadora/gerar', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirPermissao(request, reply, 'LOGISTICA_ALTERAR', 'Usuario sem permissao para gerar EDI.');
    if (!usuario) return;
    try {
      return sucesso(await gerarEdisTransportadoraLogistica(usuario.empresaAtivaId!, usuario.id, (request.body ?? {}) as Record<string, unknown>));
    } catch (error: any) {
      return reply.status(400).send(falha('FALHA_GERAR_EDI', error?.message ?? 'Falha ao gerar EDI.'));
    }
  });

  app.get<{ Params: { id: string } }>('/api/logistica/edis-transportadora/:id', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirPermissao(request, reply, 'LOGISTICA_CONSULTAR', 'Usuario sem permissao para consultar EDI.');
    if (!usuario) return;
    const edi = await obterEdiTransportadoraLogistica(usuario.empresaAtivaId!, Number(request.params.id));
    if (!edi) return reply.status(404).send(falha('EDI_NAO_LOCALIZADO', 'EDI nao localizado.'));
    return sucesso(edi);
  });

  app.post<{ Params: { id: string }; Body: { nota_id?: number; nota?: string; chave_acesso?: string; carga_id?: number | null } }>('/api/logistica/edis-transportadora/:id/notas', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirPermissao(request, reply, 'LOGISTICA_ALTERAR', 'Usuario sem permissao para alterar EDI.');
    if (!usuario) return;
    try {
      let notaId = Number(request.body?.nota_id);
      const buscaNota = String(request.body?.nota ?? request.body?.chave_acesso ?? '').trim();
      if (!notaId && buscaNota) {
        const nota = await consultarUm<{ id: number; carga_id: number | null }>(
          `SELECT nf.id,
            (SELECT cn.carga_id FROM logistica_cargas_notas cn INNER JOIN logistica_cargas c ON c.id = cn.carga_id WHERE cn.nota_id = nf.id AND cn.excluido = FALSE AND c.excluido = FALSE ORDER BY cn.criado_em DESC LIMIT 1) AS carga_id
          FROM logistica_notas_fiscais nf
          WHERE nf.empresa_id = $1
            AND nf.excluido = FALSE
            AND (nf.numero = $2 OR nf.chave_acesso = $2)
          LIMIT 1`,
          [usuario.empresaAtivaId!, buscaNota]
        );
        notaId = Number(nota?.id);
        if (!request.body?.carga_id && nota?.carga_id) request.body.carga_id = nota.carga_id;
      }
      return sucesso(await adicionarNotaEdiTransportadoraLogistica(usuario.empresaAtivaId!, Number(request.params.id), notaId, request.body?.carga_id ? Number(request.body.carga_id) : null, usuario.id));
    } catch (error: any) {
      return reply.status(400).send(falha('FALHA_EDI_NOTA', error?.message ?? 'Falha ao adicionar nota ao EDI.'));
    }
  });

  app.delete<{ Params: { id: string; notaId: string } }>('/api/logistica/edis-transportadora/:id/notas/:notaId', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirPermissao(request, reply, 'LOGISTICA_ALTERAR', 'Usuario sem permissao para alterar EDI.');
    if (!usuario) return;
    try {
      return sucesso(await removerNotaEdiTransportadoraLogistica(usuario.empresaAtivaId!, Number(request.params.id), Number(request.params.notaId), usuario.id));
    } catch (error: any) {
      return reply.status(400).send(falha('FALHA_EDI_NOTA', error?.message ?? 'Falha ao remover nota do EDI.'));
    }
  });

  app.post<{ Params: { id: string }; Body: { nota_ids?: Array<number | string>; transportadora_id?: number | string } }>('/api/logistica/edis-transportadora/:id/trocar-transportadora', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirPermissao(request, reply, 'LOGISTICA_ALTERAR', 'Usuario sem permissao para alterar EDI.');
    if (!usuario) return;
    try {
      const notaIds = Array.isArray(request.body?.nota_ids) ? request.body.nota_ids.map((id) => Number(id)).filter(Boolean) : [];
      return sucesso(await trocarTransportadoraNotasEdiLogistica(usuario.empresaAtivaId!, Number(request.params.id), notaIds, Number(request.body?.transportadora_id), usuario.id));
    } catch (error: any) {
      return reply.status(400).send(falha('FALHA_TROCAR_TRANSPORTADORA_EDI', error?.message ?? 'Falha ao trocar transportadora das notas do EDI.'));
    }
  });

  app.delete<{ Params: { id: string } }>('/api/logistica/edis-transportadora/:id', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirPermissao(request, reply, 'LOGISTICA_EXCLUIR', 'Usuario sem permissao para excluir EDI.');
    if (!usuario) return;
    try {
      return sucesso(await excluirEdiTransportadoraLogistica(usuario.empresaAtivaId!, Number(request.params.id), usuario.id));
    } catch (error: any) {
      return reply.status(400).send(falha('FALHA_EXCLUIR_EDI', error?.message ?? 'Falha ao excluir EDI.'));
    }
  });

  app.get<{Params:{id:string}}>('/api/logistica/edis-transportadora/:id/pdf',{preHandler:(app as any).autenticar},async(request,reply)=>{
    const usuario=await exigirPermissao(request,reply,'LOGISTICA_CONSULTAR','Usuário sem permissão para consultar EDI.');if(!usuario)return;
    try{const edi=await obterEdiTransportadoraLogistica(usuario.empresaAtivaId!,Number(request.params.id));
      if(!edi)return reply.status(404).send(falha('EDI_NAO_LOCALIZADO','EDI não localizado.'));
      return sucesso(await gerarPdfEdiTransportadora(edi));
    }catch(error:any){return reply.status(400).send(falha('FALHA_PDF_EDI',error?.message??'Falha ao gerar PDF do EDI.'));}
  });

  app.get<{ Params: { id: string } }>('/api/logistica/edis-transportadora/:id/impressao', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirPermissao(request, reply, 'LOGISTICA_CONSULTAR', 'Usuario sem permissao para imprimir EDI.');
    if (!usuario) return;
    try {
      const edi = await obterEdiTransportadoraLogistica(usuario.empresaAtivaId!, Number(request.params.id));
      if (!edi) return reply.status(404).send(falha('EDI_NAO_LOCALIZADO', 'EDI nao localizado.'));
      const html = `<!doctype html><html><head><meta charset="utf-8"><title>EDI ${htmlSeguro(edi.codigo_edi ?? '')}</title>${estiloEdiTransportadora}</head><body><button class="printBtn" onclick="print()">Imprimir</button>${montarEdiTransportadoraHtml(edi)}</body></html>`;
      return reply.type('text/html; charset=utf-8').send(html);
    } catch (error: any) {
      return reply.status(400).send(falha('FALHA_IMPRESSAO_EDI', error?.message ?? 'Falha ao imprimir EDI.'));
    }
  });

  app.post<{ Params: { id: string } }>('/api/logistica/cargas/:id/finalizar', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirPermissao(request, reply, 'LOGISTICA_FINALIZAR_CARGA', 'Usuario sem permissao para finalizar carga.');
    if (!usuario) return;
    try {
      return sucesso(await finalizarCargaLogistica(usuario.empresaAtivaId!, Number(request.params.id), usuario.id));
    } catch (error: any) {
      return reply.status(400).send(falha('CARGA_PENDENTE_FINALIZACAO', error?.message ?? 'Carga possui pendencias para finalizar.'));
    }
  });

  app.post<{ Params: { id: string }; Body: { motivo?: string } }>('/api/logistica/cargas/:id/reabrir', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirPermissao(request, reply, 'LOGISTICA_ALTERAR', 'Usuario sem permissao para reabrir carga.');
    if (!usuario) return;
    return sucesso(await reabrirCargaLogistica(usuario.empresaAtivaId!, Number(request.params.id), usuario.id, String(request.body.motivo ?? '')));
  });

  app.get<{ Params: { id: string } }>('/api/logistica/cargas/:id/romaneio', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirPermissao(request, reply, 'LOGISTICA_CONSULTAR', 'Usuario sem permissao para consultar conferencia.');
    if (!usuario) return;
    return sucesso(await obterRomaneioLogistica(usuario.empresaAtivaId!, Number(request.params.id)));
  });

  app.get<{ Querystring: { periodo?: string; motorista_id?: string; placa?: string; situacoes?: string } }>('/api/frota/dashboard', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['FROTA_ACESSAR', 'FROTA_CONSULTAR'], 'Usuario sem permissao para acessar o modulo Frota.');
    if (!usuario) return;
    return sucesso(await obterIndicadoresFrota(usuario.empresaAtivaId!, {
      periodo: request.query.periodo,
      motoristaId: request.query.motorista_id ? Number(request.query.motorista_id) : null,
      placa: request.query.placa,
      situacoes: request.query.situacoes
    }));
  });

  app.get('/api/frota/integracao/status', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['FROTA_ACESSAR', 'FROTA_CONSULTAR'], 'Usuario sem permissao para consultar integracao Frota.');
    if (!usuario) return;
    await garantirEstruturaFrota();

    const urlMonitorConfigurada = (await obterValorParametroSistema('URL_MONITOR_N8N', 'http://192.168.1.70:5678/')).trim();
    const urlMonitor = urlMonitorConfigurada && !/^https?:\/\//i.test(urlMonitorConfigurada)
      ? `http://${urlMonitorConfigurada}`
      : urlMonitorConfigurada;
    const intervaloMinutos = Number(await obterValorParametroSistema('INTERVALO_MONITOR_N8N_MINUTOS', '15')) || 15;
    const limiteSemIntegracaoMinutos = Number(await obterValorParametroSistema('LIMITE_ALERTA_INTEGRACAO_FROTA_N8N_MINUTOS', '60')) || 60;
    const consultaEm = new Date();
    let n8nOnline = false;
    let detalheTecnico = '';

    if (urlMonitor) {
      n8nOnline = await testarPortaTcp(urlMonitor);
      detalheTecnico = n8nOnline ? 'Porta TCP respondendo' : 'Porta TCP sem resposta';
    }

    const resumoIntegracao = await obterResumoIntegracaoFrota(usuario.empresaAtivaId!);
    const ultimoStatus = resumoIntegracao.ultimo_status as Record<string, any> | null;
    const resumo = resumoIntegracao.resumo as Record<string, any>;
    const ultimaIntegracaoBase = ultimoStatus?.ultima_integracao_em ?? resumo.ultima_integracao_despesas_em ?? null;
    const ultimaIntegracaoEm = ultimaIntegracaoBase ? new Date(ultimaIntegracaoBase) : null;
    const ultimaConsultaEm = ultimoStatus?.ultima_consulta_em ? new Date(ultimoStatus.ultima_consulta_em) : consultaEm;
    const minutosSemIntegracao = ultimaIntegracaoEm
      ? Math.floor((consultaEm.getTime() - ultimaIntegracaoEm.getTime()) / 60000)
      : null;
    const statusN8n = String(ultimoStatus?.status ?? 'SEM_BATIMENTO').toUpperCase();
    const quantidadeErro = Number(ultimoStatus?.quantidade_erro ?? 0);
    const pendentesIntegracao = Number(resumo.despesas_validadas_pendentes ?? 0);
    const semIntegracao = minutosSemIntegracao === null || minutosSemIntegracao > limiteSemIntegracaoMinutos;
    const cor = !n8nOnline || statusN8n === 'ERRO'
      ? 'VERMELHO'
      : semIntegracao || quantidadeErro > 0 || pendentesIntegracao > 0
        ? 'AMARELO'
        : 'VERDE';
    const mensagem = !n8nOnline
      ? 'n8n offline ou inacessivel para a integracao Frota.'
      : statusN8n === 'ERRO'
        ? `Workflow Frota registrou erro: ${String(ultimoStatus?.mensagem ?? 'sem detalhe')}`
        : semIntegracao
          ? `n8n online, mas sem integracao Frota recente ha mais de ${limiteSemIntegracaoMinutos} minuto(s).`
          : pendentesIntegracao > 0
            ? `n8n online. Existem ${pendentesIntegracao} despesa(s) validadas pendentes de integracao.`
            : 'n8n online e integracao Frota operacional.';

    return sucesso({
      cor,
      modulo: 'FROTA',
      workflow_nome: String(ultimoStatus?.workflow_nome ?? 'CONTROL S - Integracao DECIS x Control S Hub - Frota'),
      n8n_online: n8nOnline,
      url_monitor: urlMonitor,
      ultima_consulta_em: ultimaConsultaEm.toISOString(),
      ultima_integracao_em: ultimaIntegracaoEm?.toISOString() ?? null,
      minutos_sem_integracao: minutosSemIntegracao,
      limite_sem_integracao_minutos: limiteSemIntegracaoMinutos,
      intervalo_monitor_minutos: intervaloMinutos,
      mensagem,
      detalhe_tecnico: detalheTecnico,
      status_workflow: statusN8n,
      quantidade_lida: Number(ultimoStatus?.quantidade_lida ?? 0),
      quantidade_integrada: Number(ultimoStatus?.quantidade_integrada ?? resumo.despesas_integradas_hoje ?? 0),
      quantidade_erro: quantidadeErro,
      despesas_validadas_pendentes: pendentesIntegracao,
      despesas_integradas_hoje: Number(resumo.despesas_integradas_hoje ?? 0),
      despesas_integradas_total: Number(resumo.despesas_integradas_total ?? 0),
      despesas_validadas_total: Number(resumo.despesas_validadas_total ?? 0)
    });
  });

  app.post('/api/frota/integracao/status', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['FROTA_CONFIGURAR', 'FROTA_VALIDAR_DESPESAS', 'FROTA_IMPORTAR_DESPESAS'], 'Usuario sem permissao para registrar integracao Frota.');
    if (!usuario) return;
    await garantirEstruturaFrota();
    const registro = await registrarStatusIntegracaoFrota(usuario.empresaAtivaId!, request.body as any, usuario.id);
    await registrarAuditoria({ empresaId: usuario.empresaAtivaId, usuarioId: usuario.id, moduloCodigo: 'FROTA', telaCodigo: 'FROTA_CONFIGURACOES', tipoEvento: 'STATUS_INTEGRACAO_FROTA', tabelaAfetada: 'frota_integracoes_status', registroId: Number((registro as any)?.id ?? 0), descricao: 'Status da integracao Frota registrado.', dadosNovos: registro });
    return sucesso(registro);
  });

  app.get('/api/frota/departamentos', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['FROTA_CONSULTAR', 'FROTA_LANCAR_KM', 'FROTA_MOBILE_KM'], 'Usuario sem permissao para consultar departamentos.');
    if (!usuario) return;
    return sucesso(await listarDepartamentosFrota(usuario.empresaAtivaId!));
  });

  app.post('/api/frota/departamentos', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['FROTA_INCLUIR', 'FROTA_ALTERAR'], 'Usuario sem permissao para salvar departamentos.');
    if (!usuario) return;
    const registro = await salvarDepartamentoFrota(usuario.empresaAtivaId!, request.body as any, usuario.id);
    await registrarAuditoria({ empresaId: usuario.empresaAtivaId, usuarioId: usuario.id, moduloCodigo: 'FROTA', telaCodigo: 'FROTA_DEPARTAMENTOS', tipoEvento: 'SALVAR_DEPARTAMENTO', tabelaAfetada: 'frota_departamentos', registroId: Number((registro as any)?.id ?? 0), descricao: 'Departamento da frota salvo.', dadosNovos: registro });
    return sucesso(registro);
  });

  app.delete<{ Params: { id: string } }>('/api/frota/departamentos/:id', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['FROTA_EXCLUIR'], 'Usuario sem permissao para excluir departamentos.');
    if (!usuario) return;
    return sucesso(await excluirRegistroFrota('frota_departamentos', Number(request.params.id), usuario.id, usuario.empresaAtivaId));
  });

  app.get('/api/frota/motoristas', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['FROTA_CONSULTAR', 'FROTA_LANCAR_KM', 'FROTA_MOBILE_KM'], 'Usuario sem permissao para consultar motoristas.');
    if (!usuario) return;
    return sucesso(await listarMotoristasFrota());
  });

  app.post('/api/frota/motoristas', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['FROTA_INCLUIR', 'FROTA_ALTERAR'], 'Usuario sem permissao para salvar motoristas.');
    if (!usuario) return;
    const registro = await salvarMotoristaFrota(request.body as any, usuario.id);
    await registrarAuditoria({ empresaId: usuario.empresaAtivaId, usuarioId: usuario.id, moduloCodigo: 'FROTA', telaCodigo: 'FROTA_MOTORISTAS', tipoEvento: 'SALVAR_MOTORISTA', tabelaAfetada: 'frota_motoristas', registroId: Number((registro as any)?.id ?? 0), descricao: 'Motorista da frota salvo.', dadosNovos: registro });
    return sucesso(registro);
  });

  app.post<{ Params: { id: string } }>('/api/frota/motoristas/:id/gerar-usuario', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['FROTA_ALTERAR'], 'Usuario sem permissao para gerar usuario de motorista.');
    if (!usuario) return;
    const registro = await gerarUsuarioMotoristaFrota(usuario.empresaAtivaId!, Number(request.params.id), usuario.id);
    await registrarAuditoria({ empresaId: usuario.empresaAtivaId, usuarioId: usuario.id, moduloCodigo: 'FROTA', telaCodigo: 'FROTA_MOTORISTAS', tipoEvento: 'GERAR_USUARIO_MOTORISTA', tabelaAfetada: 'frota_motoristas', registroId: Number(request.params.id), descricao: 'Usuario do motorista gerado automaticamente.', dadosNovos: registro });
    return sucesso(registro);
  });

  app.delete<{ Params: { id: string } }>('/api/frota/motoristas/:id', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['FROTA_EXCLUIR'], 'Usuario sem permissao para excluir motoristas.');
    if (!usuario) return;
    return sucesso(await excluirRegistroFrota('frota_motoristas', Number(request.params.id), usuario.id, usuario.empresaAtivaId));
  });

  app.get('/api/frota/veiculos', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['FROTA_CONSULTAR', 'FROTA_LANCAR_KM', 'FROTA_MOBILE_KM'], 'Usuario sem permissao para consultar veiculos.');
    if (!usuario) return;
    return sucesso(await listarVeiculosFrota(usuario.empresaAtivaId!));
  });

  app.post('/api/frota/veiculos', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['FROTA_INCLUIR', 'FROTA_ALTERAR'], 'Usuario sem permissao para salvar veiculos.');
    if (!usuario) return;
    const registro = await salvarVeiculoFrota(usuario.empresaAtivaId!, request.body as any, usuario.id);
    await registrarAuditoria({ empresaId: usuario.empresaAtivaId, usuarioId: usuario.id, moduloCodigo: 'FROTA', telaCodigo: 'FROTA_VEICULOS', tipoEvento: 'SALVAR_VEICULO', tabelaAfetada: 'frota_veiculos', registroId: Number((registro as any)?.id ?? 0), descricao: 'Veiculo da frota salvo.', dadosNovos: registro });
    return sucesso(registro);
  });

  app.delete<{ Params: { id: string } }>('/api/frota/veiculos/:id', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['FROTA_EXCLUIR'], 'Usuario sem permissao para excluir veiculos.');
    if (!usuario) return;
    return sucesso(await excluirRegistroFrota('frota_veiculos', Number(request.params.id), usuario.id, usuario.empresaAtivaId));
  });

  app.get('/api/frota/tipos-despesas', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['FROTA_CONSULTAR'], 'Usuario sem permissao para consultar tipos de despesas.');
    if (!usuario) return;
    return sucesso(await listarTiposDespesasFrota());
  });

  app.post('/api/frota/tipos-despesas', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['FROTA_INCLUIR', 'FROTA_ALTERAR'], 'Usuario sem permissao para salvar tipos de despesas.');
    if (!usuario) return;
    const registro = await salvarTipoDespesaFrota(request.body as any, usuario.id);
    await registrarAuditoria({ empresaId: usuario.empresaAtivaId, usuarioId: usuario.id, moduloCodigo: 'FROTA', telaCodigo: 'FROTA_TIPOS_DESPESAS', tipoEvento: 'SALVAR_TIPO_DESPESA', tabelaAfetada: 'frota_tipos_despesas', registroId: Number((registro as any)?.id ?? 0), descricao: 'Tipo de despesa da frota salvo.', dadosNovos: registro });
    return sucesso(registro);
  });

  app.delete<{ Params: { id: string } }>('/api/frota/tipos-despesas/:id', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['FROTA_EXCLUIR'], 'Usuario sem permissao para excluir tipos de despesas.');
    if (!usuario) return;
    return sucesso(await excluirRegistroFrota('frota_tipos_despesas', Number(request.params.id), usuario.id, usuario.empresaAtivaId));
  });

  app.get('/api/frota/fornecedores', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['FROTA_CONSULTAR'], 'Usuario sem permissao para consultar fornecedores.');
    if (!usuario) return;
    return sucesso(await listarFornecedoresFrota());
  });

  app.post('/api/frota/fornecedores', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['FROTA_INCLUIR', 'FROTA_ALTERAR'], 'Usuario sem permissao para salvar fornecedores.');
    if (!usuario) return;
    const registro = await salvarFornecedorFrota(request.body as any, usuario.id);
    await registrarAuditoria({ empresaId: usuario.empresaAtivaId, usuarioId: usuario.id, moduloCodigo: 'FROTA', telaCodigo: 'FROTA_FORNECEDORES', tipoEvento: 'SALVAR_FORNECEDOR', tabelaAfetada: 'frota_fornecedores', registroId: Number((registro as any)?.id ?? 0), descricao: 'Fornecedor da frota salvo.', dadosNovos: registro });
    return sucesso(registro);
  });

  app.delete<{ Params: { id: string } }>('/api/frota/fornecedores/:id', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['FROTA_EXCLUIR'], 'Usuario sem permissao para excluir fornecedores.');
    if (!usuario) return;
    return sucesso(await excluirRegistroFrota('frota_fornecedores', Number(request.params.id), usuario.id, usuario.empresaAtivaId));
  });

  app.get('/api/frota/despesas-tipos', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['FROTA_CONFIGURAR', 'FROTA_IMPORTAR_DESPESAS'], 'Usuario sem permissao para consultar De/Para.');
    if (!usuario) return;
    return sucesso(await listarDespesasTiposFrota());
  });

  app.post('/api/frota/despesas-tipos', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['FROTA_CONFIGURAR', 'FROTA_IMPORTAR_DESPESAS'], 'Usuario sem permissao para salvar De/Para.');
    if (!usuario) return;
    const registro = await salvarDespesaTipoFrota(request.body as any, usuario.id);
    await registrarAuditoria({ empresaId: usuario.empresaAtivaId, usuarioId: usuario.id, moduloCodigo: 'FROTA', telaCodigo: 'FROTA_DESPESA_TIPO', tipoEvento: 'SALVAR_DESPESA_TIPO', tabelaAfetada: 'frota_despesas_tipos', registroId: Number((registro as any)?.id ?? 0), descricao: 'De/Para de despesa da frota salvo.', dadosNovos: registro });
    return sucesso(registro);
  });

  app.delete<{ Params: { id: string } }>('/api/frota/despesas-tipos/:id', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['FROTA_CONFIGURAR'], 'Usuario sem permissao para excluir De/Para.');
    if (!usuario) return;
    return sucesso(await excluirRegistroFrota('frota_despesas_tipos', Number(request.params.id), usuario.id, usuario.empresaAtivaId));
  });

  app.get('/api/frota/motivos-cancelamento', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['FROTA_CONSULTAR', 'FROTA_CANCELAR_DESPESAS'], 'Usuario sem permissao para consultar motivos de cancelamento.');
    if (!usuario) return;
    return sucesso(await listarMotivosCancelamentoFrota());
  });

  app.post('/api/frota/motivos-cancelamento', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['FROTA_CONFIGURAR', 'FROTA_CANCELAR_DESPESAS'], 'Usuario sem permissao para salvar motivos de cancelamento.');
    if (!usuario) return;
    const registro = await salvarMotivoCancelamentoFrota(request.body as any, usuario.id);
    await registrarAuditoria({ empresaId: usuario.empresaAtivaId, usuarioId: usuario.id, moduloCodigo: 'FROTA', telaCodigo: 'FROTA_MOTIVOS_CANCELAMENTO', tipoEvento: 'SALVAR_MOTIVO_CANCELAMENTO', tabelaAfetada: 'frota_motivos_cancelamento', registroId: Number((registro as any)?.id ?? 0), descricao: 'Motivo de cancelamento da frota salvo.', dadosNovos: registro });
    return sucesso(registro);
  });

  app.delete<{ Params: { id: string } }>('/api/frota/motivos-cancelamento/:id', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['FROTA_CONFIGURAR', 'FROTA_CANCELAR_DESPESAS'], 'Usuario sem permissao para excluir motivos de cancelamento.');
    if (!usuario) return;
    return sucesso(await excluirRegistroFrota('frota_motivos_cancelamento', Number(request.params.id), usuario.id, usuario.empresaAtivaId));
  });

  app.get('/api/frota/motivos-sem-pedido', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['FROTA_CONSULTAR', 'FROTA_LANCAR_KM', 'FROTA_MOBILE_KM'], 'Usuario sem permissao para consultar motivos sem pedido.');
    if (!usuario) return;
    return sucesso(await listarMotivosSemPedidoFrota());
  });

  app.post('/api/frota/motivos-sem-pedido', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['FROTA_CONFIGURAR', 'FROTA_ALTERAR'], 'Usuario sem permissao para salvar motivos sem pedido.');
    if (!usuario) return;
    const registro = await salvarMotivoSemPedidoFrota(request.body as any, usuario.id);
    await registrarAuditoria({ empresaId: usuario.empresaAtivaId, usuarioId: usuario.id, moduloCodigo: 'FROTA', telaCodigo: 'FROTA_MOTIVOS_SEM_PEDIDO', tipoEvento: 'SALVAR_MOTIVO_SEM_PEDIDO', tabelaAfetada: 'frota_motivos_sem_pedido', registroId: Number((registro as any)?.id ?? 0), descricao: 'Motivo sem pedido da frota salvo.', dadosNovos: registro });
    return sucesso(registro);
  });

  app.delete<{ Params: { id: string } }>('/api/frota/motivos-sem-pedido/:id', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['FROTA_CONFIGURAR', 'FROTA_EXCLUIR'], 'Usuario sem permissao para excluir motivos sem pedido.');
    if (!usuario) return;
    return sucesso(await excluirRegistroFrota('frota_motivos_sem_pedido', Number(request.params.id), usuario.id, usuario.empresaAtivaId));
  });

  app.get('/api/frota/km/contexto', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['FROTA_ACESSAR', 'FROTA_LANCAR_KM', 'FROTA_MOBILE_KM', 'FROTA_CONSULTAR'], 'Usuario sem permissao para acessar apontamento de KM.');
    if (!usuario) return;
    const permissoes = await listarCodigosPermissaoUsuario(usuario.id, usuario.empresaAtivaId!);
    return sucesso(await obterContextoKmFrota(usuario.empresaAtivaId!, usuario.id, permissoes));
  });

  app.get('/api/frota/pedidos-venda', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['FROTA_CONSULTAR', 'FROTA_LANCAR_KM', 'FROTA_MOBILE_KM'], 'Usuario sem permissao para consultar pedidos de venda.');
    if (!usuario) return;
    return sucesso(await listarPedidosVendaFrota(usuario.empresaAtivaId!));
  });

  app.post('/api/frota/pedidos-venda', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['FROTA_CONFIGURAR', 'FROTA_ALTERAR'], 'Usuario sem permissao para salvar pedidos de venda.');
    if (!usuario) return;
    const registro = await salvarPedidoVendaFrota(usuario.empresaAtivaId!, request.body as any, usuario.id);
    await registrarAuditoria({ empresaId: usuario.empresaAtivaId, usuarioId: usuario.id, moduloCodigo: 'FROTA', telaCodigo: 'FROTA_PEDIDOS_VENDA', tipoEvento: 'SALVAR_PEDIDO_VENDA_KM', tabelaAfetada: 'frota_pedidos_venda', registroId: Number((registro as any)?.id ?? 0), descricao: 'Pedido de venda para KM salvo.', dadosNovos: registro });
    return sucesso(registro);
  });

  app.delete<{ Params: { id: string } }>('/api/frota/pedidos-venda/:id', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['FROTA_EXCLUIR', 'FROTA_CONFIGURAR'], 'Usuario sem permissao para excluir pedidos de venda.');
    if (!usuario) return;
    return sucesso(await excluirRegistroFrota('frota_pedidos_venda', Number(request.params.id), usuario.id, usuario.empresaAtivaId));
  });

  app.get('/api/frota/km/calendario', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['FROTA_ACESSAR', 'FROTA_LANCAR_KM', 'FROTA_MOBILE_KM', 'FROTA_CONSULTAR'], 'Usuario sem permissao para consultar calendario de KM.');
    if (!usuario) return;
    return sucesso(await obterCalendarioKmFrota(await montarFiltrosKmFrota(request.query, usuario, true)));
  });

  app.get('/api/frota/km/apontamentos', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['FROTA_CONSULTAR', 'FROTA_LANCAR_KM', 'FROTA_VALIDAR_KM', 'FROTA_CONSULTAR_KM_COORDENADOR'], 'Usuario sem permissao para consultar apontamentos de KM.');
    if (!usuario) return;
    return sucesso(await listarApontamentosKmFrota(await montarFiltrosKmFrota(request.query, usuario, false, true)));
  });

  app.post('/api/frota/km/apontamentos', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['FROTA_LANCAR_KM', 'FROTA_MOBILE_KM', 'FROTA_INCLUIR', 'FROTA_ALTERAR'], 'Usuario sem permissao para salvar apontamento de KM.');
    if (!usuario) return;
    const registro = await salvarApontamentoKmFrota(usuario.empresaAtivaId!, request.body as any, usuario.id);
    await registrarAuditoria({ empresaId: usuario.empresaAtivaId, usuarioId: usuario.id, moduloCodigo: 'FROTA', telaCodigo: 'FROTA_KM_APONTAMENTO', tipoEvento: 'SALVAR_APONTAMENTO_KM', tabelaAfetada: 'frota_apontamentos_km', registroId: Number((registro as any)?.id ?? 0), descricao: 'Apontamento de KM salvo.', dadosNovos: registro });
    return sucesso(registro);
  });

  app.delete<{ Params: { id: string } }>('/api/frota/km/apontamentos/:id', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['FROTA_LANCAR_KM', 'FROTA_MOBILE_KM', 'FROTA_EXCLUIR'], 'Usuario sem permissao para excluir apontamento de KM.');
    if (!usuario) return;
    const registro = await excluirApontamentoKmFrota(usuario.empresaAtivaId!, Number(request.params.id), usuario.id);
    await registrarAuditoria({ empresaId: usuario.empresaAtivaId, usuarioId: usuario.id, moduloCodigo: 'FROTA', telaCodigo: 'FROTA_KM_APONTAMENTO', tipoEvento: 'EXCLUIR_APONTAMENTO_KM', tabelaAfetada: 'frota_apontamentos_km', registroId: Number(request.params.id), descricao: 'Apontamento de KM excluido.', dadosNovos: registro });
    return sucesso(registro);
  });

  app.post<{ Body: { ids?: number[]; validado?: boolean } }>('/api/frota/km/validar-lote', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['FROTA_VALIDAR_KM'], 'Usuario sem permissao para validar KM.');
    if (!usuario) return;
    const ids = Array.isArray(request.body.ids) ? request.body.ids.map(Number).filter(Boolean) : [];
    if (!ids.length) {
      return reply.status(400).send(falha('APONTAMENTOS_KM_OBRIGATORIOS', 'Selecione ao menos um apontamento de KM.'));
    }
    const resultado = await validarApontamentosKmFrota(usuario.empresaAtivaId!, ids, request.body.validado !== false, usuario.id);
    await registrarAuditoria({ empresaId: usuario.empresaAtivaId, usuarioId: usuario.id, moduloCodigo: 'FROTA', telaCodigo: 'FROTA_KM_VALIDACAO', tipoEvento: request.body.validado === false ? 'REMOVER_VALIDACAO_KM' : 'VALIDAR_KM', tabelaAfetada: 'frota_apontamentos_km', registroId: 0, descricao: 'Validacao de KM em lote executada.', dadosNovos: { ids, resultado } });
    return sucesso(resultado);
  });

  app.get<{ Params: { id: string } }>('/api/frota/km/apontamentos/:id/historico', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['FROTA_CONSULTAR', 'FROTA_VALIDAR_KM', 'FROTA_LANCAR_KM'], 'Usuario sem permissao para consultar historico de KM.');
    if (!usuario) return;
    return sucesso(await listarHistoricoApontamentoKmFrota(usuario.empresaAtivaId!, Number(request.params.id)));
  });

  app.post<{ Body: { ids?: number[]; motivo_id?: number; observacao?: string | null } }>('/api/frota/km/cancelar-lote', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['FROTA_VALIDAR_KM'], 'Usuario sem permissao para cancelar KM.');
    if (!usuario) return;
    const ids = Array.isArray(request.body.ids) ? request.body.ids.map(Number).filter(Boolean) : [];
    if (!ids.length) {
      return reply.status(400).send(falha('APONTAMENTOS_KM_OBRIGATORIOS', 'Selecione ao menos um apontamento de KM.'));
    }
    if (!request.body.motivo_id) {
      return reply.status(400).send(falha('MOTIVO_CANCELAMENTO_OBRIGATORIO', 'Informe o motivo do cancelamento.'));
    }
    const resultado = await cancelarApontamentosKmFrota(usuario.empresaAtivaId!, ids, Number(request.body.motivo_id), request.body.observacao ?? null, usuario.id);
    await registrarAuditoria({ empresaId: usuario.empresaAtivaId, usuarioId: usuario.id, moduloCodigo: 'FROTA', telaCodigo: 'FROTA_KM_VALIDACAO', tipoEvento: 'CANCELAR_KM', tabelaAfetada: 'frota_apontamentos_km', registroId: 0, descricao: 'Cancelamento de KM em lote executado.', dadosNovos: { ids, resultado } });
    return sucesso(resultado);
  });

  app.get('/api/frota/despesas', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['FROTA_CONSULTAR'], 'Usuario sem permissao para consultar despesas.');
    if (!usuario) return;
    return sucesso(await listarDespesasFrota(montarFiltrosFrota(request.query, usuario.empresaAtivaId!)));
  });

  app.post('/api/frota/despesas', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['FROTA_INCLUIR'], 'Usuario sem permissao para incluir despesas.');
    if (!usuario) return;
    const registro = await salvarDespesaFrota(usuario.empresaAtivaId!, request.body as any, usuario.id);
    await registrarAuditoria({ empresaId: usuario.empresaAtivaId, usuarioId: usuario.id, moduloCodigo: 'FROTA', telaCodigo: 'FROTA_VALIDACAO', tipoEvento: 'SALVAR_DESPESA', tabelaAfetada: 'frota_despesas', registroId: Number((registro as any)?.id ?? 0), descricao: 'Despesa da frota salva manualmente.', dadosNovos: registro });
    return sucesso(registro);
  });

  app.get<{ Params: { id: string } }>('/api/frota/despesas/:id/historico', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['FROTA_CONSULTAR'], 'Usuario sem permissao para consultar historico.');
    if (!usuario) return;
    return sucesso(await listarHistoricoDespesaFrota(usuario.empresaAtivaId!, Number(request.params.id)));
  });

  app.post<{ Body: { ids?: number[]; validado?: boolean } }>('/api/frota/despesas/validar-lote', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['FROTA_VALIDAR_DESPESAS'], 'Usuario sem permissao para validar despesas.');
    if (!usuario) return;
    const ids = Array.isArray(request.body.ids) ? request.body.ids.map(Number).filter(Boolean) : [];
    if (!ids.length) {
      return reply.status(400).send(falha('DESPESAS_OBRIGATORIAS', 'Selecione ao menos uma despesa.'));
    }
    const resultado = await validarDespesasFrota(Number(usuario.empresaAtivaId), ids, request.body.validado !== false, Number(usuario.id));
    await registrarAuditoria({ empresaId: Number(usuario.empresaAtivaId), usuarioId: Number(usuario.id), moduloCodigo: 'FROTA', telaCodigo: 'FROTA_VALIDACAO', tipoEvento: request.body.validado === false ? 'REMOVER_VALIDACAO' : 'VALIDAR_DESPESAS', tabelaAfetada: 'frota_despesas', registroId: 0, descricao: 'Validacao em lote executada.', dadosNovos: { ids, resultado } });
    return sucesso(resultado);
  });

  app.post<{ Body: { ids?: number[]; motivo_id?: number; observacao?: string | null } }>('/api/frota/despesas/cancelar-lote', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['FROTA_CANCELAR_DESPESAS'], 'Usuario sem permissao para cancelar despesas.');
    if (!usuario) return;
    const ids = Array.isArray(request.body.ids) ? request.body.ids.map(Number).filter(Boolean) : [];
    if (!ids.length) {
      return reply.status(400).send(falha('DESPESAS_OBRIGATORIAS', 'Selecione ao menos uma despesa.'));
    }
    if (!request.body.motivo_id) {
      return reply.status(400).send(falha('MOTIVO_CANCELAMENTO_OBRIGATORIO', 'Informe o motivo do cancelamento.'));
    }
    const resultado = await cancelarDespesasFrota(Number(usuario.empresaAtivaId), ids, Number(request.body.motivo_id), request.body.observacao ?? null, Number(usuario.id));
    await registrarAuditoria({ empresaId: Number(usuario.empresaAtivaId), usuarioId: Number(usuario.id), moduloCodigo: 'FROTA', telaCodigo: 'FROTA_VALIDACAO', tipoEvento: 'CANCELAR_DESPESAS', tabelaAfetada: 'frota_despesas', registroId: 0, descricao: 'Cancelamento em lote executado.', dadosNovos: { ids, resultado } });
    return sucesso(resultado);
  });

  app.get<{ Params: { fornecedorId: string } }>('/api/frota/importacoes/mapeamento/:fornecedorId', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['FROTA_IMPORTAR_DESPESAS'], 'Usuario sem permissao para importar despesas.');
    if (!usuario) return;
    return sucesso(await obterMapeamentoImportacaoFrota(Number(request.params.fornecedorId)));
  });

  app.post<{ Params: { fornecedorId: string }; Body: { mapeamento?: Record<string, string> } }>('/api/frota/importacoes/mapeamento/:fornecedorId', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['FROTA_IMPORTAR_DESPESAS'], 'Usuario sem permissao para salvar mapeamento.');
    if (!usuario) return;
    return sucesso(await salvarMapeamentoImportacaoFrota(Number(request.params.fornecedorId), request.body.mapeamento ?? {}, usuario.id));
  });

  app.post('/api/frota/importacoes', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['FROTA_IMPORTAR_DESPESAS'], 'Usuario sem permissao para importar despesas.');
    if (!usuario) return;
    const resultado = await importarDespesasFrota(usuario.empresaAtivaId!, request.body as any, usuario.id);
    await registrarAuditoria({ empresaId: usuario.empresaAtivaId, usuarioId: usuario.id, moduloCodigo: 'FROTA', telaCodigo: 'FROTA_IMPORTACAO', tipoEvento: 'IMPORTAR_DESPESAS', tabelaAfetada: 'frota_lotes_importacao', registroId: Number(resultado.lote_id ?? 0), descricao: 'Importacao de despesas da frota processada.', dadosNovos: resultado });
    return sucesso(resultado);
  });

  app.get('/api/frota/configuracoes', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['FROTA_CONFIGURAR'], 'Usuario sem permissao para consultar configuracoes de frota.');
    if (!usuario) return;
    return sucesso(await listarConfiguracoesFrota(usuario.empresaAtivaId!));
  });

  app.post('/api/frota/configuracoes', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['FROTA_CONFIGURAR'], 'Usuario sem permissao para salvar configuracoes de frota.');
    if (!usuario) return;
    const resultado = await salvarConfiguracoesFrota(usuario.empresaAtivaId!, request.body as any, usuario.id);
    await registrarAuditoria({ empresaId: usuario.empresaAtivaId, usuarioId: usuario.id, moduloCodigo: 'FROTA', telaCodigo: 'FROTA_CONFIGURACOES', tipoEvento: 'SALVAR_CONFIGURACOES_FROTA', tabelaAfetada: 'frota_configuracoes', registroId: 0, descricao: 'Configuracoes do modulo Frota salvas.', dadosNovos: resultado });
    return sucesso(resultado);
  });

  app.get('/api/business-intelligence/dashboards', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['VISUALIZAR_BUSINESS_INTELLIGENCE'], 'Usuario sem permissao para visualizar Business Intelligence.');
    if (!usuario) return;
    const perfilId = Number((usuario as any).perfil_id ?? (usuario as any).perfilId ?? 0) || null;
    return sucesso(await listarDashboardsBi(usuario.empresaAtivaId!, usuario.id, perfilId, usuario.administrador || usuario.superadmin));
  });

  app.get<{ Params: { id: string } }>('/api/business-intelligence/dashboards/:id', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['VISUALIZAR_BUSINESS_INTELLIGENCE'], 'Usuario sem permissao para visualizar dashboard.');
    if (!usuario) return;
    const perfilId = Number((usuario as any).perfil_id ?? (usuario as any).perfilId ?? 0) || null;
    const dashboard = await obterDashboardBi(usuario.empresaAtivaId!, Number(request.params.id), usuario.id, perfilId, usuario.administrador || usuario.superadmin);
    if (!dashboard) {
      return reply.status(404).send(falha('DASHBOARD_NAO_ENCONTRADO', 'Dashboard nao encontrado ou sem permissao de acesso.'));
    }
    return sucesso(dashboard);
  });

  app.post('/api/business-intelligence/dashboards', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['BI_CRIAR_DASHBOARDS', 'BI_EDITAR_DASHBOARDS'], 'Usuario sem permissao para salvar dashboards.');
    if (!usuario) return;
    const dashboard = await salvarDashboardBi(usuario.empresaAtivaId!, request.body as any, usuario.id);
    await registrarAuditoria({
      empresaId: usuario.empresaAtivaId,
      usuarioId: usuario.id,
      moduloCodigo: 'BUSINESS_INTELLIGENCE',
      telaCodigo: 'BI_DASHBOARDS',
      tipoEvento: 'SALVAR_DASHBOARD_BI',
      tabelaAfetada: 'bi_dashboards',
      registroId: Number((dashboard as any)?.id ?? 0),
      descricao: 'Dashboard de Business Intelligence criado ou atualizado.',
      dadosNovos: dashboard
    });
    return sucesso(dashboard);
  });

  app.delete<{ Params: { id: string } }>('/api/business-intelligence/dashboards/:id', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['BI_EXCLUIR_DASHBOARDS'], 'Usuario sem permissao para excluir dashboards.');
    if (!usuario) return;
    return sucesso(await excluirDashboardBi(usuario.empresaAtivaId!, Number(request.params.id), usuario.id));
  });

  app.post<{ Params: { id: string } }>('/api/business-intelligence/dashboards/:id/publicar', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['BI_PUBLICAR_DASHBOARDS'], 'Usuario sem permissao para publicar dashboards.');
    if (!usuario) return;
    return sucesso(await publicarDashboardBi(usuario.empresaAtivaId!, Number(request.params.id), usuario.id));
  });

  app.post<{ Params: { id: string } }>('/api/business-intelligence/dashboards/:id/duplicar', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['BI_CRIAR_DASHBOARDS'], 'Usuario sem permissao para duplicar dashboards.');
    if (!usuario) return;
    return sucesso(await duplicarDashboardBi(usuario.empresaAtivaId!, Number(request.params.id), usuario.id));
  });

  app.post<{ Params: { id: string } }>('/api/business-intelligence/dashboards/:id/permissoes', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['BI_GERENCIAR_PERMISSOES_DASHBOARDS', 'BI_EDITAR_DASHBOARDS'], 'Usuario sem permissao para liberar dashboards.');
    if (!usuario) return;
    return sucesso(await salvarPermissaoDashboardBi(usuario.empresaAtivaId!, Number(request.params.id), request.body as any));
  });

  app.delete<{ Params: { id: string; permissaoId: string } }>('/api/business-intelligence/dashboards/:id/permissoes/:permissaoId', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['BI_GERENCIAR_PERMISSOES_DASHBOARDS', 'BI_EDITAR_DASHBOARDS'], 'Usuario sem permissao para remover liberacao de dashboard.');
    if (!usuario) return;
    return sucesso(await excluirPermissaoDashboardBi(usuario.empresaAtivaId!, Number(request.params.id), Number(request.params.permissaoId)));
  });

  app.get<{ Params: { id: string } }>('/api/business-intelligence/dashboards/:id/exportar', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['BI_EDITAR_DASHBOARDS', 'BI_CRIAR_DASHBOARDS'], 'Usuario sem permissao para exportar dashboards.');
    if (!usuario) return;
    return sucesso(await exportarDashboardBi(usuario.empresaAtivaId!, Number(request.params.id)));
  });

  app.post('/api/business-intelligence/dashboards/importar', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['BI_CRIAR_DASHBOARDS'], 'Usuario sem permissao para importar dashboards.');
    if (!usuario) return;
    return sucesso(await importarDashboardBi(usuario.empresaAtivaId!, request.body as any, usuario.id));
  });

  app.post<{ Params: { id: string } }>('/api/business-intelligence/dashboards/:id/paginas', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['BI_EDITAR_DASHBOARDS'], 'Usuario sem permissao para editar paginas do dashboard.');
    if (!usuario) return;
    return sucesso(await salvarPaginaBi(usuario.empresaAtivaId!, Number(request.params.id), request.body as any));
  });

  app.put<{ Params: { id: string }; Body: { filtros?: Record<string, unknown>[] } }>('/api/business-intelligence/dashboards/:id/filtros', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['BI_EDITAR_DASHBOARDS'], 'Usuario sem permissao para editar filtros do dashboard.');
    if (!usuario) return;
    return sucesso(await salvarFiltrosDashboardBi(usuario.empresaAtivaId!, Number(request.params.id), request.body?.filtros ?? []));
  });

  app.delete<{ Params: { id: string; paginaId: string } }>('/api/business-intelligence/dashboards/:id/paginas/:paginaId', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['BI_EDITAR_DASHBOARDS'], 'Usuario sem permissao para excluir paginas do dashboard.');
    if (!usuario) return;
    return sucesso(await excluirPaginaBi(usuario.empresaAtivaId!, Number(request.params.id), Number(request.params.paginaId)));
  });

  app.post<{ Params: { id: string } }>('/api/business-intelligence/dashboards/:id/widgets', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['BI_EDITAR_DASHBOARDS'], 'Usuario sem permissao para editar widgets do dashboard.');
    if (!usuario) return;
    return sucesso(await salvarWidgetBi(usuario.empresaAtivaId!, Number(request.params.id), request.body as any));
  });

  app.delete<{ Params: { id: string; widgetId: string } }>('/api/business-intelligence/dashboards/:id/widgets/:widgetId', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['BI_EDITAR_DASHBOARDS'], 'Usuario sem permissao para excluir widgets do dashboard.');
    if (!usuario) return;
    return sucesso(await excluirWidgetBi(usuario.empresaAtivaId!, Number(request.params.id), Number(request.params.widgetId)));
  });

  app.post<{ Params: { widgetId: string }; Body: { filtros?: Record<string, unknown> } }>('/api/business-intelligence/widgets/:widgetId/executar', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['VISUALIZAR_BUSINESS_INTELLIGENCE'], 'Usuario sem permissao para executar widget.');
    if (!usuario) return;
    return sucesso(await executarWidgetBi(usuario.empresaAtivaId!, Number(request.params.widgetId), request.body?.filtros ?? {}, usuario.id));
  });

  app.get('/api/business-intelligence/departamentos', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['BI_EDITAR_DASHBOARDS', 'BI_CONFIGURAR_CONSULTAS'], 'Usuario sem permissao para visualizar departamentos no BI.');
    if (!usuario) return;
    await garantirEstruturaFrota();
    await garantirEstruturaAuxiliarBi();
    return sucesso(await listarDepartamentosFrota(usuario.empresaAtivaId!));
  });

  app.post('/api/business-intelligence/departamentos', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['BI_EDITAR_DASHBOARDS', 'BI_CONFIGURAR_CONSULTAS'], 'Usuario sem permissao para salvar departamentos no BI.');
    if (!usuario) return;
    await garantirEstruturaFrota();
    await garantirEstruturaAuxiliarBi();
    const registro = await salvarDepartamentoFrota(usuario.empresaAtivaId!, request.body as any, usuario.id);
    await registrarAuditoria({ empresaId: usuario.empresaAtivaId, usuarioId: usuario.id, moduloCodigo: 'BUSINESS_INTELLIGENCE', telaCodigo: 'BI_DEPARTAMENTOS', tipoEvento: 'SALVAR_DEPARTAMENTO_BI', tabelaAfetada: 'frota_departamentos', registroId: Number((registro as any)?.id ?? 0), descricao: 'Departamento salvo pelo modulo Business Intelligence.', dadosNovos: registro });
    return sucesso(registro);
  });

  app.delete<{ Params: { id: string } }>('/api/business-intelligence/departamentos/:id', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['BI_EDITAR_DASHBOARDS', 'BI_CONFIGURAR_CONSULTAS'], 'Usuario sem permissao para excluir departamentos no BI.');
    if (!usuario) return;
    return sucesso(await excluirRegistroFrota('frota_departamentos', Number(request.params.id), usuario.id, usuario.empresaAtivaId));
  });

  app.get('/api/business-intelligence/motoristas', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['BI_EDITAR_DASHBOARDS', 'BI_CONFIGURAR_CONSULTAS'], 'Usuario sem permissao para visualizar motoristas/pessoas no BI.');
    if (!usuario) return;
    await garantirEstruturaFrota();
    await garantirEstruturaAuxiliarBi();
    return sucesso(await listarMotoristasFrota());
  });

  app.get('/api/business-intelligence/usuarios-vinculo', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['BI_EDITAR_DASHBOARDS', 'BI_CONFIGURAR_CONSULTAS'], 'Usuario sem permissao para listar usuarios no BI.');
    if (!usuario) return;
    return sucesso(await listarUsuariosAdministracao());
  });

  app.post('/api/business-intelligence/motoristas', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['BI_EDITAR_DASHBOARDS', 'BI_CONFIGURAR_CONSULTAS'], 'Usuario sem permissao para salvar motoristas/pessoas no BI.');
    if (!usuario) return;
    await garantirEstruturaFrota();
    await garantirEstruturaAuxiliarBi();
    const registro = await salvarMotoristaFrota(request.body as any, usuario.id);
    await registrarAuditoria({ empresaId: usuario.empresaAtivaId, usuarioId: usuario.id, moduloCodigo: 'BUSINESS_INTELLIGENCE', telaCodigo: 'BI_MOTORISTAS_PESSOAS', tipoEvento: 'SALVAR_MOTORISTA_PESSOA_BI', tabelaAfetada: 'frota_motoristas', registroId: Number((registro as any)?.id ?? 0), descricao: 'Motorista/Pessoa salvo pelo modulo Business Intelligence.', dadosNovos: registro });
    return sucesso(registro);
  });

  app.post<{ Params: { id: string }; Body: { perfil_id?: number } }>('/api/business-intelligence/motoristas/:id/gerar-usuario', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['ADMINISTRAR_USUARIOS'], 'Usuario sem permissao para criar usuarios.');
    if (!usuario) return;
    await garantirEstruturaFrota();
    await garantirEstruturaAuxiliarBi();
    const registro = await gerarUsuarioMotoristaPessoaBi(usuario.empresaAtivaId!, Number(request.params.id), Number(request.body?.perfil_id ?? 0), usuario.id);
    await registrarAuditoria({ empresaId: usuario.empresaAtivaId, usuarioId: usuario.id, moduloCodigo: 'BUSINESS_INTELLIGENCE', telaCodigo: 'BI_MOTORISTAS_PESSOAS', tipoEvento: 'GERAR_USUARIO_MOTORISTA_PESSOA_BI', tabelaAfetada: 'frota_motoristas', registroId: Number(request.params.id), descricao: 'Usuario criado e vinculado ao Motorista/Pessoa pelo modulo Business Intelligence.', dadosNovos: registro });
    return sucesso(registro);
  });

  app.delete<{ Params: { id: string } }>('/api/business-intelligence/motoristas/:id', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['BI_EDITAR_DASHBOARDS', 'BI_CONFIGURAR_CONSULTAS'], 'Usuario sem permissao para excluir motoristas/pessoas no BI.');
    if (!usuario) return;
    return sucesso(await excluirRegistroFrota('frota_motoristas', Number(request.params.id), usuario.id, usuario.empresaAtivaId));
  });

  app.get('/api/business-intelligence/financeiro/receber/opcoes-filtros', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['BI_VISUALIZAR_CONTAS_RECEBER', 'VISUALIZAR_BUSINESS_INTELLIGENCE'], 'Usuario sem permissao para visualizar contas a receber no BI.');
    if (!usuario) return;
    await garantirEstruturaFrota();
    const filtrosVendedor = await montarFiltroVendedorProprioBi(usuario);
    return sucesso(await listarOpcoesFiltrosFinanceiroReceberBi(usuario.empresaAtivaId!, (filtrosVendedor as any).vendedor_codigo_decis));
  });

  app.get('/api/business-intelligence/financeiro/receber', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['BI_VISUALIZAR_CONTAS_RECEBER', 'VISUALIZAR_BUSINESS_INTELLIGENCE'], 'Usuario sem permissao para visualizar contas a receber no BI.');
    if (!usuario) return;
    await garantirEstruturaFrota();
    const filtrosVendedor = await montarFiltroVendedorProprioBi(usuario);
    return sucesso(await listarFinanceiroReceberBi(usuario.empresaAtivaId!, { ...(request.query as any), ...filtrosVendedor }));
  });

  app.get('/api/business-intelligence/financeiro/receber/vendedores-sem-email', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['BI_VISUALIZAR_CONTAS_RECEBER', 'VISUALIZAR_BUSINESS_INTELLIGENCE'], 'Usuario sem permissao para visualizar vendedores sem e-mail.');
    if (!usuario) return;
    await garantirEstruturaFrota();
    const filtrosVendedor = await montarFiltroVendedorProprioBi(usuario);
    return sucesso(await listarVendedoresReceberSemEmailBi(usuario.empresaAtivaId!, String((filtrosVendedor as any).vendedor_codigo_decis ?? '') || null));
  });

  app.post<{ Params: { id: string }; Body: { email_notificacao?: string } }>('/api/business-intelligence/financeiro/receber/vendedores/:id/email-notificacao', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['BI_EDITAR_DASHBOARDS', 'BI_CONFIGURAR_CONSULTAS'], 'Usuario sem permissao para atualizar e-mail de notificacao do vendedor.');
    if (!usuario) return;
    const registro = await atualizarEmailNotificacaoVendedorBi(Number(request.params.id), request.body?.email_notificacao ?? '', usuario.id);
    await registrarAuditoria({ empresaId: usuario.empresaAtivaId, usuarioId: usuario.id, moduloCodigo: 'BUSINESS_INTELLIGENCE', telaCodigo: 'BI_CONTAS_RECEBER', tipoEvento: 'ATUALIZAR_EMAIL_NOTIFICACAO_VENDEDOR', tabelaAfetada: 'frota_motoristas', registroId: Number((registro as any)?.id ?? 0), descricao: 'E-mail de notificacao do vendedor atualizado pelo financeiro do BI.', dadosNovos: registro });
    return sucesso(registro);
  });

  app.get('/api/business-intelligence/fontes-dados', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['BI_CONFIGURAR_FONTES_DADOS'], 'Usuario sem permissao para configurar fontes de dados.');
    if (!usuario) return;
    return sucesso(await listarFontesDadosBi(usuario.empresaAtivaId!));
  });

  app.post('/api/business-intelligence/fontes-dados', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['BI_CONFIGURAR_FONTES_DADOS'], 'Usuario sem permissao para salvar fontes de dados.');
    if (!usuario) return;
    return sucesso(await salvarFonteDadosBi(usuario.empresaAtivaId!, request.body as any, usuario.id));
  });

  app.delete<{ Params: { id: string } }>('/api/business-intelligence/fontes-dados/:id', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['BI_CONFIGURAR_FONTES_DADOS'], 'Usuario sem permissao para excluir fontes de dados.');
    if (!usuario) return;
    return sucesso(await excluirFonteDadosBi(usuario.empresaAtivaId!, Number(request.params.id)));
  });

  app.post<{ Params: { id: string } }>('/api/business-intelligence/fontes-dados/:id/testar', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['BI_CONFIGURAR_FONTES_DADOS'], 'Usuario sem permissao para testar fontes de dados.');
    if (!usuario) return;
    return sucesso(await testarFonteDadosBi(usuario.empresaAtivaId!, Number(request.params.id)));
  });

  app.get('/api/business-intelligence/consultas', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['BI_CONFIGURAR_CONSULTAS', 'BI_EDITAR_DASHBOARDS'], 'Usuario sem permissao para visualizar consultas.');
    if (!usuario) return;
    return sucesso(await listarConsultasBi(usuario.empresaAtivaId!));
  });

  app.post('/api/business-intelligence/consultas', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['BI_CONFIGURAR_CONSULTAS'], 'Usuario sem permissao para salvar consultas.');
    if (!usuario) return;
    return sucesso(await salvarConsultaBi(usuario.empresaAtivaId!, request.body as any, usuario.id));
  });

  app.delete<{ Params: { id: string } }>('/api/business-intelligence/consultas/:id', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['BI_CONFIGURAR_CONSULTAS'], 'Usuario sem permissao para excluir consultas.');
    if (!usuario) return;
    return sucesso(await excluirConsultaBi(usuario.empresaAtivaId!, Number(request.params.id)));
  });

  app.post('/api/business-intelligence/consultas/testar', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['BI_CONFIGURAR_CONSULTAS'], 'Usuario sem permissao para testar consultas.');
    if (!usuario) return;
    const corpo = request.body as any;
    const limite = Math.min(50, Math.max(5, Number(corpo?.limite ?? 5)));
    const resultado = await executarConsultaBi(usuario.empresaAtivaId!, corpo, corpo?.filtros ?? {}, usuario.id, null);
    return sucesso({
      ...resultado,
      dados: Array.isArray(resultado.dados) ? resultado.dados.slice(0, limite) : [],
      limite_previa: limite,
      quantidade_total_consulta: resultado.quantidade_registros
    });
  });

  app.get('/api/business-intelligence/logs', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['BI_VISUALIZAR_LOGS'], 'Usuario sem permissao para visualizar logs.');
    if (!usuario) return;
    return sucesso(await listarLogsBi(usuario.empresaAtivaId!));
  });

  app.get('/api/business-intelligence/templates', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirUmaPermissao(request, reply, ['BI_CRIAR_DASHBOARDS', 'BI_EDITAR_DASHBOARDS'], 'Usuario sem permissao para visualizar templates.');
    if (!usuario) return;
    return sucesso(await listarTemplatesBi());
  });

  app.get<{
    Querystring: {
      data_inicial?: string;
      data_final?: string;
      vendedor?: string;
      cliente?: string;
      cidade?: string;
      uf?: string;
      ufs?: string;
      departamento?: string;
      departamentos?: string;
      transportadora?: string;
      status?: string;
      valor_pedido_min?: string;
      valor_pedido_max?: string;
      percentual_frete_min?: string;
      percentual_frete_max?: string;
      frete_gratis?: string;
      com_troca_transportadora?: string;
      com_divergencia_valor?: string;
      com_divergencia_prazo?: string;
      somente_com_frete_cte?: string;
    };
  }>('/api/cotacao-frete/dashboard', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirPermissao(request, reply, 'UTILIZA_COTACAO_FRETE', 'Usuario sem permissao para utilizar Cotacao de Frete.');
    if (!usuario) return;
    await sincronizarStatusCotacoes(usuario!.empresaAtivaId!);
    return sucesso(await obterIndicadoresCotacao(usuario!.empresaAtivaId!, {
      dataInicial: request.query.data_inicial,
      dataFinal: request.query.data_final,
      vendedor: request.query.vendedor,
      cliente: request.query.cliente,
      cidade: request.query.cidade,
      uf: request.query.uf,
      ufs: request.query.ufs?.split(',').map((valor) => valor.trim().toUpperCase()).filter(Boolean),
      departamento: request.query.departamento,
      departamentos: request.query.departamentos?.split(',').map((valor) => valor.trim()).filter(Boolean),
      transportadora: request.query.transportadora,
      status: request.query.status,
      valorPedidoMin: request.query.valor_pedido_min ? Number(request.query.valor_pedido_min) : undefined,
      valorPedidoMax: request.query.valor_pedido_max ? Number(request.query.valor_pedido_max) : undefined,
      percentualFreteMin: request.query.percentual_frete_min ? Number(request.query.percentual_frete_min) : undefined,
      percentualFreteMax: request.query.percentual_frete_max ? Number(request.query.percentual_frete_max) : undefined,
      freteGratis: request.query.frete_gratis,
      comTrocaTransportadora: request.query.com_troca_transportadora === 'true',
      comDivergenciaValor: request.query.com_divergencia_valor === 'true',
      comDivergenciaPrazo: request.query.com_divergencia_prazo === 'true',
      somenteComFreteCte: request.query.somente_com_frete_cte === 'true'
    }));
  });

  app.get('/api/cotacao-frete/dashboard/filtros', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirPermissao(request, reply, 'UTILIZA_COTACAO_FRETE', 'Usuario sem permissao para utilizar Cotacao de Frete.');
    if (!usuario) return;
    return sucesso(await listarOpcoesFiltrosDashboardCotacao(usuario.empresaAtivaId!));
  });

  app.get<{ Querystring: { data_inicial?: string; data_final?: string; etapa_codigo?: string; busca?: string; cidade?: string; faturado?: string; multiplas_cotacoes?: string; fluxo_logistico?: string; cte_diferente_escolhido?: string; frete_gratis?: string; somente_pendentes?: string } }>('/api/cotacao-frete/kanban', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirPermissao(request, reply, 'VISUALIZAR_COTACAO_FRETE', 'Usuario sem permissao para visualizar cotacoes.');
    if (!usuario) return;
    // A consulta do Kanban precisa ser leitura pura para manter a navegacao rapida.
    // Reprocessamentos ficam nos botoes/rotinas especificas e nas triggers do banco.
    return sucesso(await listarKanbanCotacao(usuario!.empresaAtivaId!, {
      dataInicial: request.query.data_inicial,
      dataFinal: request.query.data_final,
      etapaCodigo: request.query.etapa_codigo,
      busca: request.query.busca,
      cidade: request.query.cidade,
      faturado: request.query.faturado,
      multiplasCotacoes: request.query.multiplas_cotacoes === 'true',
      fluxoLogistico: request.query.fluxo_logistico,
      cteDiferenteEscolhido: request.query.cte_diferente_escolhido === 'true',
      freteGratis: request.query.frete_gratis,
      somentePendentes: request.query.somente_pendentes === 'true'
    }));
  });

  app.get<{ Querystring: { data_inicial?: string; data_final?: string; etapa_codigo?: string; busca?: string; numero_documento?: string; numero_nfe?: string; cliente?: string; cidade?: string; codigo_chave?: string; vendedor?: string; transportadora?: string; bloqueado?: string; faturado?: string; multiplas_cotacoes?: string; fluxo_logistico?: string; frete_gratis?: string; pagina?: string; limite?: string } }>('/api/cotacao-frete/cotacoes', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirPermissao(request, reply, 'VISUALIZAR_COTACAO_FRETE', 'Usuario sem permissao para visualizar cotacoes.');
    if (!usuario) return;
    await sincronizarStatusCotacoes(usuario!.empresaAtivaId!);
    return sucesso(await listarCotacoesFrete(usuario!.empresaAtivaId!, {
      dataInicial: request.query.data_inicial,
      dataFinal: request.query.data_final,
      etapaCodigo: request.query.etapa_codigo,
      busca: request.query.busca,
      numeroDocumento: request.query.numero_documento,
      numeroNfe: request.query.numero_nfe,
      cliente: request.query.cliente,
      cidade: request.query.cidade,
      codigoChave: request.query.codigo_chave,
      vendedor: request.query.vendedor,
      transportadora: request.query.transportadora,
      bloqueado: request.query.bloqueado,
      faturado: request.query.faturado,
      multiplasCotacoes: request.query.multiplas_cotacoes === 'true',
      fluxoLogistico: request.query.fluxo_logistico,
      freteGratis: request.query.frete_gratis,
      pagina: Number(request.query.pagina ?? 1),
      limite: Number(request.query.limite ?? 15)
    }));
  });

  app.get<{ Querystring: { situacao?: string; busca?: string; envio?: string; status?: string; vendedor?: string; transportadora?: string; faturado?: string; fluxo_logistico?: string; frete_gratis?: string; cotacao_criada_inicio?: string; cotacao_criada_fim?: string; data_documento_inicio?: string; data_documento_fim?: string; somente_top3?: string } }>('/api/cotacao-frete/envio-massa/pedidos', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirPermissao(request, reply, 'VISUALIZAR_COTACAO_FRETE', 'Usuario sem permissao para visualizar cotacoes.');
    if (!usuario) return;
    await sincronizarStatusCotacoes(usuario!.empresaAtivaId!);
    return sucesso(await listarPedidosAptosEnvioMassa(usuario!.empresaAtivaId!, request.query));
  });

  app.post<{ Body: { cotacoes_ids?: Array<string | number> } }>('/api/cotacao-frete/envio-massa/preparar', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirPermissao(request, reply, 'VISUALIZAR_COTACAO_FRETE', 'Usuario sem permissao para visualizar cotacoes.');
    if (!usuario) return;
    return sucesso(await prepararEnvioMassa(usuario!.empresaAtivaId!, (request.body.cotacoes_ids ?? []) as any));
  });

  app.post<{
    Body: {
      cotacoes_ids?: Array<string | number>;
      transportadoras_ids?: Array<string | number>;
      grupos?: Array<{
        transportadora_id?: string | number;
        cotacoes_ids?: Array<string | number>;
        assunto?: string;
        html?: string;
      }>;
      reenviar?: boolean;
      ignorar_ja_enviados?: boolean;
      itens_por_cotacao?: Record<string, number[]>;
    }
  }>('/api/cotacao-frete/envio-massa/enviar', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirPermissao(request, reply, 'GERAR_TOKEN_COTACAO_FRETE', 'Usuario sem permissao para enviar cotacoes.');
    if (!usuario) return;
    const configuracaoEmail = await obterConfiguracaoEmailUsuario(usuario!.id, true) as any;

    if (!configuracaoEmail?.ativo || !configuracaoEmail.permite_envio_cotacao) {
      return reply.status(400).send(falha('EMAIL_USUARIO_NAO_LIBERADO', 'Configure e libere o e-mail do usuario para envio de cotacoes.'));
    }

    if (request.body.grupos?.length) {
      const resultados: any[] = [];

      for (const grupo of request.body.grupos) {
        const transportadoraIdGrupo = Number(grupo.transportadora_id);
        const cotacoesGrupo = grupo.cotacoes_ids ?? [];
        const preparacaoGrupo = (await prepararEnvioMassa(usuario!.empresaAtivaId!, cotacoesGrupo as any) as any[])
          .filter((item: any) => Number(item.transportadora_id) === transportadoraIdGrupo);
        const documentosEmail: Array<{ numero: string; chave: string; url: string; valor: string; validade: string }> = [];
        const atualizacoes: any[] = [];
        const fornecedorBase = preparacaoGrupo[0];

        if (!fornecedorBase?.email) {
          resultados.push({ transportadora_id: transportadoraIdGrupo, status: 'ERRO', mensagem: 'Transportadora sem e-mail cadastrado.' });
          continue;
        }

        for (const fornecedor of preparacaoGrupo) {
          if (fornecedor.situacao_pedido !== 'ATIVO' || fornecedor.excluido) {
            resultados.push({ cotacao_id: fornecedor.cotacao_id, transportadora_id: fornecedor.transportadora_id, status: 'BLOQUEADO', mensagem: 'Pedido cancelado ou excluido.' });
            continue;
          }

          if (fornecedor.ja_enviado && !request.body.reenviar) {
            resultados.push({ cotacao_id: fornecedor.cotacao_id, transportadora_id: fornecedor.transportadora_id, status: 'IGNORADO', mensagem: 'Ja enviado anteriormente.' });
            continue;
          }

          const codigoChave = `${fornecedor.numero_documento}-P${Date.now().toString().slice(-8)}-${randomBytes(2).toString('hex').toUpperCase()}`;
          const envio = await criarEnvioCotacao({
            empresaId: usuario!.empresaAtivaId!,
            cotacaoId: fornecedor.cotacao_id,
            codigoChave,
            parcial: false,
            usuarioId: usuario!.id,
            itensIds: []
          });

          if (!envio) {
            resultados.push({ cotacao_id: fornecedor.cotacao_id, transportadora_id: fornecedor.transportadora_id, status: 'ERRO', mensagem: 'Cotacao nao localizada para criar envio.' });
            continue;
          }

          const token = randomBytes(32).toString('hex');
          const tokenHash = createHash('sha256').update(token).digest('hex');
          const expiraEm = new Date(Date.now() + 72 * 60 * 60 * 1000);
          const slaLimiteEm = new Date(Date.now() + Number(fornecedor.sla_resposta_horas ?? 24) * 60 * 60 * 1000);
          const registroToken = await registrarTokenCotacao({
            cotacaoId: fornecedor.cotacao_id,
            empresaId: usuario!.empresaAtivaId!,
            transportadoraId: Number(fornecedor.transportadora_id),
            tokenHash,
            numeroEnvio: Number(envio.numero_envio),
            geradoPorUsuarioId: usuario!.id,
            expiraEm
          });
          const { ambienteLink, urlCotacao } = await montarUrlCotacao(token);
          if (registroToken?.token_hash) {
            await registrarUrlTokenCotacao({ tokenHash: registroToken.token_hash, urlPublica: urlCotacao, ambienteLink });
          }

          await registrarFornecedorEnvio({
            empresaId: Number(envio.empresa_id),
            tipoDocumento: String(envio.tipo_documento),
            numeroDocumento: String(envio.numero_documento),
            codigoChave: String(envio.codigo_chave_base ?? fornecedor.codigo_chave),
            numeroEnvio: Number(envio.numero_envio),
            transportadoraId: Number(fornecedor.transportadora_id),
            emailDestino: fornecedor.email,
            primeiroEnvio: !fornecedor.ja_enviado,
            reenvio: Boolean(fornecedor.ja_enviado),
            urlPublica: urlCotacao,
            slaLimiteEm,
            tokenHash
          });

          await marcarTransportadoraSolicitadaPorLink({
            cotacaoId: fornecedor.cotacao_id,
            transportadoraId: Number(fornecedor.transportadora_id),
            slaLimiteEm,
            exigePrazo: Boolean(fornecedor.prazo_resposta_obrigatorio)
          });

          documentosEmail.push({
            numero: String(fornecedor.numero_documento),
            chave: String(fornecedor.codigo_chave),
            url: urlCotacao,
            valor: String(fornecedor.valor_referencia_envio ?? fornecedor.valor_frete ?? '0'),
            validade: slaLimiteEm.toLocaleString('pt-BR')
          });
          atualizacoes.push({ envio, fornecedor, tokenHash: registroToken?.token_hash ?? tokenHash, cotacaoId: fornecedor.cotacao_id });
        }

        if (!documentosEmail.length) {
          continue;
        }

        const linhas = documentosEmail.map((documento) => (
          `<tr><td>${documento.numero}</td><td>${documento.chave}</td><td style="text-align:right">R$ ${documento.valor}</td><td>${documento.validade}</td><td><a href="${documento.url}">${documento.url}</a></td></tr>`
        )).join('');
        const tabelaDocumentos = `
          <table style="width:100%;border-collapse:collapse;font-family:Arial,sans-serif;color:#172033" border="1" cellpadding="6">
            <thead><tr><th align="left">Documento</th><th align="left">Chave</th><th align="right">Valor refer&ecirc;ncia</th><th align="left">Validade do Link</th><th align="left">Link</th></tr></thead>
            <tbody>${linhas}</tbody>
          </table>`;
        const modeloConfigurado = String(configuracaoEmail.modelo_email_transportadora ?? '').trim();
        const htmlBaseConfigurado = grupo.html?.trim()
          ? grupo.html
          : modeloConfigurado || `<div style="font-family:Arial,sans-serif;color:#172033"><p>Ol&aacute;, TRANSPORTADORA.</p><p>Solicitamos a cota&ccedil;&atilde;o de frete dos documentos abaixo:</p><p>DOCUMENTOS</p><br><p>Atenciosamente.</p></div>`;
        const htmlBase = grupo.html?.trim()
          ? `<div>${grupo.html}</div>`
          : `<div style="font-family:Arial,sans-serif;color:#172033"><p>OlÃ¡, ${fornecedorBase.nome_fantasia}.</p><p>Solicitamos a cotaÃ§Ã£o de frete dos documentos abaixo:</p><p>DOCUMENTOS</p><br><p>Atenciosamente.</p></div>`;
        const htmlLegado = `${htmlBase}
          <table style="width:100%;border-collapse:collapse" border="1" cellpadding="6">
            <thead><tr><th>Documento</th><th>Chave</th><th>Valor referÃªncia</th><th>Validade do Link</th><th>Link</th></tr></thead>
            <tbody>${linhas}</tbody>
          </table>
          ${configuracaoEmail.assinatura_html ?? ''}`;

        void htmlLegado;
        const html = `${htmlBaseConfigurado
          .replaceAll('TRANSPORTADORA', fornecedorBase.nome_fantasia)
          .replaceAll('DOCUMENTOS', tabelaDocumentos)}
          ${configuracaoEmail.assinatura_html ?? ''}`;

        try {
          await enviarEmail(configuracaoEmail, {
            para: fornecedorBase.email,
            assunto: grupo.assunto || `Cotacao de frete - ${fornecedorBase.nome_fantasia}`,
            html,
            texto: documentosEmail.map((documento) => `${documento.numero} ${documento.chave}: ${documento.url}`).join('\n')
          });

          for (const item of atualizacoes) {
            await atualizarFornecedorEnvio({
              empresaId: Number(item.envio.empresa_id),
              tipoDocumento: String(item.envio.tipo_documento),
              numeroDocumento: String(item.envio.numero_documento),
              codigoChave: String(item.envio.codigo_chave_base ?? item.fornecedor.codigo_chave),
              numeroEnvio: Number(item.envio.numero_envio),
              transportadoraId: Number(item.fornecedor.transportadora_id),
              tokenHash: item.tokenHash,
              status: 'ENVIADO'
            });
            await concluirEnvio({
              empresaId: Number(item.envio.empresa_id),
              tipoDocumento: String(item.envio.tipo_documento),
              numeroDocumento: String(item.envio.numero_documento),
              codigoChave: String(item.envio.codigo_chave_base ?? item.fornecedor.codigo_chave),
              numeroEnvio: Number(item.envio.numero_envio),
              status: 'ENVIADO'
            });
            await avancarEtapaAposEnvio({
              empresaId: usuario!.empresaAtivaId!,
              cotacaoId: item.cotacaoId,
              usuarioId: usuario!.id,
              envioId: Number(item.envio.numero_envio),
              codigoChave: item.envio.codigo_chave
            });
            resultados.push({ cotacao_id: item.cotacaoId, transportadora_id: item.fornecedor.transportadora_id, status: 'ENVIADO' });
          }
        } catch (error) {
          const mensagem = error instanceof Error ? error.message : 'Falha ao enviar e-mail.';
          for (const item of atualizacoes) {
            await atualizarFornecedorEnvio({
              empresaId: Number(item.envio.empresa_id),
              tipoDocumento: String(item.envio.tipo_documento),
              numeroDocumento: String(item.envio.numero_documento),
              codigoChave: String(item.envio.codigo_chave_base ?? item.fornecedor.codigo_chave),
              numeroEnvio: Number(item.envio.numero_envio),
              transportadoraId: Number(item.fornecedor.transportadora_id),
              tokenHash: item.tokenHash,
              status: 'ERRO',
              erro: mensagem
            });
          }
          resultados.push({ transportadora_id: transportadoraIdGrupo, status: 'ERRO', mensagem });
        }
      }

      return sucesso({ resultados });
    }

    const cotacoesIds = request.body.cotacoes_ids ?? [];
    const transportadorasFiltro = new Set((request.body.transportadoras_ids ?? []).map((item) => String(item)));
    const preparacaoBase = await prepararEnvioMassa(usuario!.empresaAtivaId!, cotacoesIds as any) as any[];
    const preparacao = transportadorasFiltro.size
      ? preparacaoBase.filter((item: any) => transportadorasFiltro.has(String(item.transportadora_id)))
      : preparacaoBase;
    const agrupado = new Map<string, any[]>();
    const resultados: any[] = [];

    for (const item of preparacao) {
      if (item.situacao_pedido !== 'ATIVO' || item.excluido) {
        resultados.push({ cotacao_id: item.cotacao_id, transportadora_id: item.transportadora_id, status: 'BLOQUEADO', mensagem: 'Pedido cancelado ou excluido.' });
        continue;
      }

      if (item.ja_enviado && !request.body.reenviar) {
        resultados.push({ cotacao_id: item.cotacao_id, transportadora_id: item.transportadora_id, status: 'IGNORADO', mensagem: 'Ja enviado anteriormente.' });
        continue;
      }

      const chaveCotacao = String(item.cotacao_id);
      if (!agrupado.has(chaveCotacao)) {
        agrupado.set(chaveCotacao, []);
      }
      agrupado.get(chaveCotacao)!.push(item);
    }

    for (const [cotacaoId, fornecedores] of agrupado.entries()) {
      const base = fornecedores[0];
      const codigoChave = `${base.numero_documento}-P${Date.now().toString().slice(-8)}-${randomBytes(2).toString('hex').toUpperCase()}`;
      const envio = await criarEnvioCotacao({
        empresaId: usuario!.empresaAtivaId!,
        cotacaoId,
        codigoChave,
        parcial: false,
        usuarioId: usuario!.id,
        itensIds: []
      });

      if (!envio) {
        continue;
      }

      let enviados = 0;
      for (const fornecedor of fornecedores) {
        const token = randomBytes(32).toString('hex');
        const tokenHash = createHash('sha256').update(token).digest('hex');
        const expiraEm = new Date(Date.now() + 72 * 60 * 60 * 1000);
        const slaLimiteEm = new Date(Date.now() + Number(fornecedor.sla_resposta_horas ?? 24) * 60 * 60 * 1000);
        const registroToken = await registrarTokenCotacao({
          cotacaoId,
          empresaId: usuario!.empresaAtivaId!,
          transportadoraId: Number(fornecedor.transportadora_id),
          tokenHash,
          numeroEnvio: Number(envio.numero_envio),
          geradoPorUsuarioId: usuario!.id,
          expiraEm
        });
        const { ambienteLink, urlCotacao } = await montarUrlCotacao(token);
        if (registroToken?.token_hash) {
          await registrarUrlTokenCotacao({ tokenHash: registroToken.token_hash, urlPublica: urlCotacao, ambienteLink });
        }

        await registrarFornecedorEnvio({
          empresaId: Number(envio.empresa_id),
          tipoDocumento: String(envio.tipo_documento),
          numeroDocumento: String(envio.numero_documento),
          codigoChave: String(envio.codigo_chave_base ?? base.codigo_chave),
          numeroEnvio: Number(envio.numero_envio),
          transportadoraId: Number(fornecedor.transportadora_id),
          emailDestino: fornecedor.email,
          primeiroEnvio: !fornecedor.ja_enviado,
          reenvio: Boolean(fornecedor.ja_enviado),
          urlPublica: urlCotacao,
          slaLimiteEm,
          tokenHash
        });

        await marcarTransportadoraSolicitadaPorLink({
          cotacaoId,
          transportadoraId: Number(fornecedor.transportadora_id),
          slaLimiteEm,
          exigePrazo: Boolean(fornecedor.prazo_resposta_obrigatorio)
        });

        try {
          if (!fornecedor.email) {
            throw new Error('Transportadora sem e-mail cadastrado.');
          }

          await enviarEmail(configuracaoEmail, {
            para: fornecedor.email,
            assunto: `Cotacao de frete ${base.numero_documento} - ${envio.codigo_chave}`,
            html: `<p>Ola, ${fornecedor.nome_fantasia}.</p><p>Por favor, preencha a cotacao de frete pelo link abaixo:</p><p><a href="${urlCotacao}">${urlCotacao}</a></p><p>Chave da cotacao: <strong>${envio.codigo_chave}</strong></p><p>Validade do Link: ${slaLimiteEm.toLocaleString('pt-BR')}</p>${configuracaoEmail.assinatura_html ?? ''}`,
            texto: `Preencha a cotacao: ${urlCotacao}`
          });

          await atualizarFornecedorEnvio({
            empresaId: Number(envio.empresa_id),
            tipoDocumento: String(envio.tipo_documento),
            numeroDocumento: String(envio.numero_documento),
            codigoChave: String(envio.codigo_chave_base ?? base.codigo_chave),
            numeroEnvio: Number(envio.numero_envio),
            transportadoraId: Number(fornecedor.transportadora_id),
            tokenHash: registroToken?.token_hash ?? tokenHash,
            status: 'ENVIADO'
          });
          enviados += 1;
          resultados.push({ cotacao_id: cotacaoId, transportadora_id: fornecedor.transportadora_id, status: 'ENVIADO', url: urlCotacao });
        } catch (error) {
          const mensagem = error instanceof Error ? error.message : 'Falha ao enviar e-mail.';
          await atualizarFornecedorEnvio({
            empresaId: Number(envio.empresa_id),
            tipoDocumento: String(envio.tipo_documento),
            numeroDocumento: String(envio.numero_documento),
            codigoChave: String(envio.codigo_chave_base ?? base.codigo_chave),
            numeroEnvio: Number(envio.numero_envio),
            transportadoraId: Number(fornecedor.transportadora_id),
            tokenHash: registroToken?.token_hash ?? tokenHash,
            status: 'ERRO',
            erro: mensagem
          });
          resultados.push({ cotacao_id: cotacaoId, transportadora_id: fornecedor.transportadora_id, status: 'ERRO', mensagem });
        }
      }

      await concluirEnvio({
        empresaId: Number(envio.empresa_id),
        tipoDocumento: String(envio.tipo_documento),
        numeroDocumento: String(envio.numero_documento),
        codigoChave: String(envio.codigo_chave_base ?? base.codigo_chave),
        numeroEnvio: Number(envio.numero_envio),
        status: enviados > 0 ? 'ENVIADO' : 'ERRO'
      });

      if (enviados > 0) {
        await avancarEtapaAposEnvio({
          empresaId: usuario!.empresaAtivaId!,
          cotacaoId,
          usuarioId: usuario!.id,
          envioId: Number(envio.numero_envio),
          codigoChave: envio.codigo_chave
        });
      }
    }

    return sucesso({ resultados });
  });

  app.get<{ Params: { id: string } }>('/api/cotacao-frete/cotacoes/:id', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirPermissao(request, reply, 'VISUALIZAR_COTACAO_FRETE', 'Usuario sem permissao para visualizar cotacoes.');
    if (!usuario) return;
    const chaveCotacao = obterChaveCotacaoParametro(request.params.id);
    await sincronizarStatusCotacoes(usuario!.empresaAtivaId!, chaveCotacao);
    const cotacao = await obterCotacaoFrete(usuario!.empresaAtivaId!, chaveCotacao);
    if (!cotacao) {
      return reply.status(404).send(falha('COTACAO_NAO_ENCONTRADA', 'Cotacao nao encontrada.'));
    }
    return sucesso(cotacao);
  });

  app.post<{ Params: { id: string }; Body: { transportadora_id?: number; observacao?: string } }>('/api/cotacao-frete/cotacoes/:id/transportadoras', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirPermissao(request, reply, 'ADICIONAR_TRANSPORTADORA_COTACAO', 'Usuario sem permissao para adicionar transportadora na cotacao.');
    if (!usuario) return;

    const transportadoraId = Number(request.body.transportadora_id);
    if (!transportadoraId) {
      return reply.status(400).send(falha('TRANSPORTADORA_OBRIGATORIA', 'Informe a transportadora.'));
    }

    const resultado = await adicionarTransportadoraCotacao({
      empresaId: usuario.empresaAtivaId!,
      cotacaoId: obterChaveCotacaoParametro(request.params.id) as any,
      transportadoraId,
      usuarioId: usuario.id,
      observacao: request.body.observacao ?? null
    });

    if (!resultado) {
      return reply.status(409).send(falha('COTACAO_BLOQUEADA', 'Cotacao inexistente ou bloqueada para alteracao.'));
    }

    await registrarAuditoria({
      empresaId: usuario.empresaAtivaId,
      usuarioId: usuario.id,
      moduloCodigo: 'COTACAO_FRETE',
      telaCodigo: 'COTACAO_FRETE_DETALHE',
      tipoEvento: 'ADICIONAR_TRANSPORTADORA_COTACAO',
      tabelaAfetada: 'cotacoes_frete_transportadoras',
      registroId: Number.isFinite(Number((resultado as any).registro_id)) ? Number((resultado as any).registro_id) : 0,
      descricao: 'Transportadora adicionada manualmente na cotacao.',
      dadosNovos: resultado
    });

    return sucesso(resultado);
  });

  app.delete<{ Params: { id: string; transportadoraId: string } }>('/api/cotacao-frete/cotacoes/:id/transportadoras/:transportadoraId', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirPermissao(request, reply, 'ADICIONAR_TRANSPORTADORA_COTACAO', 'Usuario sem permissao para remover transportadora da cotacao.');
    if (!usuario) return;

    const resultado = await excluirTransportadoraCotacao({
      empresaId: usuario.empresaAtivaId!,
      cotacaoId: obterChaveCotacaoParametro(request.params.id) as any,
      cotacaoTransportadoraId: obterChaveCotacaoParametro(request.params.transportadoraId) as any,
      usuarioId: usuario.id
    });

    if (!resultado) {
      return reply.status(409).send(falha('TRANSPORTADORA_NAO_REMOVIDA', 'Somente transportadoras adicionadas, sem valor e sem resposta podem ser removidas.'));
    }

    await registrarAuditoria({
      empresaId: usuario.empresaAtivaId,
      usuarioId: usuario.id,
      moduloCodigo: 'COTACAO_FRETE',
      telaCodigo: 'COTACAO_FRETE_DETALHE',
      tipoEvento: 'REMOVER_TRANSPORTADORA_COTACAO',
      tabelaAfetada: 'cotacoes_frete_transportadoras',
      registroId: Number((resultado as any).registro_id ?? 0),
      descricao: 'Transportadora adicionada sem valor removida da cotacao.',
      dadosNovos: resultado
    });

    return sucesso(resultado);
  });

  app.post<{ Params: { id: string }; Body: { transportadora_id?: number; tipo_evento?: string; titulo?: string; descricao?: string; tipo_midia?: string; midia_base64?: string; transcricao_audio?: string; dados_evento?: unknown } }>('/api/cotacao-frete/cotacoes/:id/timeline', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirPermissao(request, reply, 'REGISTRAR_TIMELINE_COTACAO', 'Usuario sem permissao para registrar timeline.');
    if (!usuario) return;

    const resultado = await registrarTimelineCotacao({
      cotacaoId: obterChaveCotacaoParametro(request.params.id) as any,
      usuarioId: usuario.id,
      transportadoraId: request.body.transportadora_id ? Number(request.body.transportadora_id) : null,
      tipoEvento: request.body.tipo_evento ?? 'OBSERVACAO_OPERACIONAL',
      titulo: request.body.titulo ?? 'Observacao operacional',
      descricao: request.body.descricao ?? null,
      tipoMidia: request.body.tipo_midia ?? null,
      midiaBase64: request.body.midia_base64 ?? null,
      transcricaoAudio: request.body.transcricao_audio ?? null,
      dadosEvento: request.body.dados_evento ?? { origem: 'USUARIO' }
    });

    return sucesso(resultado);
  });

  app.post<{ Params: { id: string }; Body: { cotacao_transportadora_id?: string | number; motivo_id?: number | null; motivo_descricao?: string | null } }>('/api/cotacao-frete/cotacoes/:id/escolher-transportadora', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirPermissao(request, reply, 'ESCOLHER_TRANSPORTADORA', 'Usuario sem permissao para escolher transportadora.');
    if (!usuario) return;
    const cotacaoTransportadoraId = request.body.cotacao_transportadora_id;
    if (!cotacaoTransportadoraId) {
      return reply.status(400).send(falha('COTACAO_TRANSPORTADORA_OBRIGATORIA', 'Informe a cotacao da transportadora.'));
    }

    let resultado;
    try {
      resultado = await escolherTransportadora({
        empresaId: usuario!.empresaAtivaId!,
        cotacaoId: obterChaveCotacaoParametro(request.params.id) as any,
        cotacaoTransportadoraId,
        usuarioId: usuario!.id,
        motivoId: request.body.motivo_id ?? null,
        motivoDescricao: request.body.motivo_descricao ?? null
      });
    } catch (error) {
      return reply.status(409).send(falha('ESCOLHA_TRANSPORTADORA_INVALIDA', error instanceof Error ? error.message : 'Nao foi possivel escolher a transportadora.'));
    }

    if (!resultado) {
      return reply.status(409).send(falha('COTACAO_BLOQUEADA', 'Cotacao inexistente ou bloqueada para alteracao.'));
    }

    await registrarAuditoria({
      empresaId: usuario!.empresaAtivaId,
      usuarioId: usuario!.id,
      moduloCodigo: 'COTACAO_FRETE',
      telaCodigo: 'COTACAO_FRETE_DETALHE',
      tipoEvento: 'ESCOLHER_TRANSPORTADORA',
      tabelaAfetada: 'cotacoes_frete',
      registroId: 0,
      descricao: 'Transportadora vencedora escolhida.',
      dadosNovos: resultado
    });

    return sucesso(resultado);
  });

  app.post<{ Params: { id: string } }>('/api/cotacao-frete/cotacoes/:id/reprocessar-escolha-automatica', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirPermissao(request, reply, 'ESCOLHER_TRANSPORTADORA', 'Usuario sem permissao para reprocessar escolha automatica.');
    if (!usuario) return;

    const cotacaoId = obterChaveCotacaoParametro(request.params.id);
    const resultado = await reprocessarEscolhasAutomaticasTransportadoraPedido({
      empresaId: usuario.empresaAtivaId!,
      usuarioId: usuario.id,
      cotacaoId
    });

    await sincronizarStatusCotacoes(usuario.empresaAtivaId!, cotacaoId);

    return sucesso(resultado);
  });

  app.post<{
    Body: {
      cotacao_id?: string | number;
      etapa_codigo?: string;
    };
  }>('/api/cotacao-frete/reprocessar-escolha-automatica', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirPermissao(request, reply, 'ESCOLHER_TRANSPORTADORA', 'Usuario sem permissao para reprocessar escolha automatica.');
    if (!usuario) return;

    const cotacaoId = request.body?.cotacao_id ? obterChaveCotacaoParametro(String(request.body.cotacao_id)) : null;
    const etapaCodigo = request.body?.etapa_codigo ? decodeURIComponent(String(request.body.etapa_codigo)) : null;

    if (!cotacaoId && !etapaCodigo) {
      return reply.status(400).send(falha(
        'FILTRO_REPROCESSAMENTO_OBRIGATORIO',
        'Informe a cotacao ou a etapa para reprocessar a escolha automatica.'
      ));
    }

    const resultado = await reprocessarEscolhasAutomaticasTransportadoraPedido({
      empresaId: usuario.empresaAtivaId!,
      usuarioId: usuario.id,
      cotacaoId,
      etapaCodigo
    });

    await sincronizarStatusCotacoes(usuario.empresaAtivaId!, cotacaoId ?? undefined);

    return sucesso(resultado);
  });

  app.post<{ Params: { codigo: string } }>('/api/cotacao-frete/kanban/etapas/:codigo/reprocessar-escolha-automatica', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirPermissao(request, reply, 'ESCOLHER_TRANSPORTADORA', 'Usuario sem permissao para reprocessar escolha automatica.');
    if (!usuario) return;

    const resultado = await reprocessarEscolhasAutomaticasTransportadoraPedido({
      empresaId: usuario.empresaAtivaId!,
      usuarioId: usuario.id,
      etapaCodigo: decodeURIComponent(String(request.params.codigo))
    });

    await sincronizarStatusCotacoes(usuario.empresaAtivaId!);

    return sucesso(resultado);
  });

  app.post<{
    Params: { id: string };
    Body: {
      status?: string;
      numero_nfe?: string;
      numero_cte?: string;
      transportadora_codigo?: string;
      transportadora_nome?: string;
      valor_frete_cte?: number;
      prazo_cte_dias?: number;
      payload?: unknown;
    };
  }>('/api/cotacao-frete/cotacoes/:id/fluxo-erp', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirPermissao(request, reply, 'ATUALIZAR_FLUXO_ERP_COTACAO', 'Usuario sem permissao para atualizar fluxo ERP.');
    if (!usuario) return;

    if (!request.body.status) {
      return reply.status(400).send(falha('STATUS_OBRIGATORIO', 'Informe o status do fluxo ERP.'));
    }

    const resultado = await atualizarFluxoCotacaoErp({
      empresaId: usuario.empresaAtivaId!,
      cotacaoId: obterChaveCotacaoParametro(request.params.id) as any,
      usuarioId: usuario.id,
      status: request.body.status,
      numeroNfe: request.body.numero_nfe ?? null,
      numeroCte: request.body.numero_cte ?? null,
      transportadoraCodigo: request.body.transportadora_codigo ?? null,
      transportadoraNome: request.body.transportadora_nome ?? null,
      valorFreteCte: request.body.valor_frete_cte ?? null,
      prazoCteDias: request.body.prazo_cte_dias ?? null,
      payload: request.body.payload ?? request.body
    });

    if (!resultado) {
      return reply.status(400).send(falha('STATUS_INVALIDO', 'Status do fluxo ERP invalido ou etapa nao configurada.'));
    }

    await registrarAuditoria({
      empresaId: usuario.empresaAtivaId,
      usuarioId: usuario.id,
      moduloCodigo: 'COTACAO_FRETE',
      telaCodigo: 'INTEGRACAO_ERP_COTACAO',
      tipoEvento: 'ATUALIZAR_FLUXO_ERP',
      tabelaAfetada: 'cotacoes_frete',
      registroId: 0,
      descricao: 'Fluxo da cotacao atualizado pela integracao ERP.',
      dadosNovos: resultado
    });

    return sucesso(resultado);
  });

  app.post<{ Params: { id: string }; Body: { valor_frete?: number; prazo_dias?: number; observacao?: string } }>('/api/cotacao-frete/cotacoes/transportadoras/:id/valor-manual', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirPermissao(request, reply, 'ALTERAR_COTACAO_MANUAL', 'Usuario sem permissao para alterar valor manual.');
    if (!usuario) return;
    const valorFrete = Number(request.body.valor_frete);

    if (!valorFrete || valorFrete <= 0) {
      return reply.status(400).send(falha('VALOR_FRETE_INVALIDO', 'Informe um valor de frete valido.'));
    }

    const prazoDias = normalizarPrazoDias(request.body.prazo_dias);
    if (Number.isNaN(prazoDias)) {
      return reply.status(400).send(falha('PRAZO_INVALIDO', 'Informe um prazo em dias entre 0 e 999.'));
    }

    const permissoesUsuario = usuario!.superadmin || usuario!.administrador
      ? ['ALTERAR_FRETE_COTADO_APOS_CTE']
      : await listarCodigosPermissaoUsuario(usuario!.id, usuario!.empresaAtivaId!);
    const permiteAlterarAposCte = permissoesUsuario.includes('ALTERAR_FRETE_COTADO_APOS_CTE');

    const resultado = await alterarValorFreteManual({
      empresaId: usuario!.empresaAtivaId!,
      cotacaoTransportadoraId: decodeURIComponent(request.params.id),
      valorFrete,
      prazoDias,
      usuarioId: usuario!.id,
      observacao: request.body.observacao ?? null,
      permiteAlterarAposCte
    });

    if (!resultado) {
      return reply.status(409).send(falha('COTACAO_BLOQUEADA', 'Cotacao inexistente ou bloqueada para alteracao.'));
    }

    await registrarAuditoria({
      empresaId: usuario!.empresaAtivaId,
      usuarioId: usuario!.id,
      moduloCodigo: 'COTACAO_FRETE',
      telaCodigo: 'COTACAO_FRETE_DETALHE',
      tipoEvento: 'ALTERAR_VALOR_MANUAL',
      tabelaAfetada: 'cotacoes_frete_transportadoras',
      registroId: 0,
      descricao: 'Valor de frete alterado manualmente.',
      dadosNovos: resultado
    });

    return sucesso(resultado);
  });

  app.post<{ Params: { id: string }; Body: { etapa_kanban_id?: number; feedback?: string } }>('/api/cotacao-frete/cotacoes/:id/alterar-etapa', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirPermissao(request, reply, 'ALTERAR_ETAPA_COTACAO', 'Usuario sem permissao para alterar etapa da cotacao.');
    if (!usuario) return;
    const etapaId = Number(request.body.etapa_kanban_id);
    if (!etapaId) {
      return reply.status(400).send(falha('ETAPA_OBRIGATORIA', 'Informe a etapa de destino.'));
    }

    const resultado = await alterarEtapaCotacao({
      empresaId: usuario!.empresaAtivaId!,
      cotacaoId: obterChaveCotacaoParametro(request.params.id) as any,
      etapaId,
      usuarioId: usuario!.id,
      feedback: request.body.feedback ?? null
    });

    if (!resultado) {
      return reply.status(409).send(falha('COTACAO_BLOQUEADA', 'Cotacao bloqueada, etapa inexistente ou feedback obrigatorio nao informado.'));
    }

    await registrarAuditoria({
      empresaId: usuario!.empresaAtivaId,
      usuarioId: usuario!.id,
      moduloCodigo: 'COTACAO_FRETE',
      telaCodigo: 'COTACAO_FRETE_KANBAN',
      tipoEvento: 'ALTERAR_ETAPA',
      tabelaAfetada: 'cotacoes_frete',
      registroId: 0,
      descricao: 'Etapa da cotacao alterada.',
      dadosNovos: resultado
    });

    return sucesso(resultado);
  });

  app.post<{ Params: { id: string }; Body: { payload_retorno?: unknown } }>('/api/cotacao-frete/cotacoes/:id/bloquear-erp', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = obterUsuarioSessao(request);
    if (!usuario?.administrador && !usuario?.superadmin) {
      return reply.status(403).send(falha('ACESSO_NEGADO', 'Usuario sem permissao para bloquear cotacao.'));
    }

    const resultado = await bloquearCotacaoPorErp({
      empresaId: usuario.empresaAtivaId!,
      cotacaoId: obterChaveCotacaoParametro(request.params.id) as any,
      usuarioId: usuario.id,
      payloadRetorno: request.body.payload_retorno
    });

    await registrarAuditoria({
      empresaId: usuario.empresaAtivaId,
      usuarioId: usuario.id,
      moduloCodigo: 'COTACAO_FRETE',
      telaCodigo: 'COTACAO_FRETE_DETALHE',
      tipoEvento: 'BLOQUEIO_ERP',
      tabelaAfetada: 'cotacoes_frete',
      registroId: 0,
      descricao: 'Cotacao bloqueada por atualizacao no ERP.',
      dadosNovos: resultado
    });

    return sucesso(resultado);
  });

  app.post<{ Params: { id: string }; Body: { transportadora_id?: number } }>('/api/cotacao-frete/cotacoes/:id/tokens', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirPermissao(request, reply, 'GERAR_TOKEN_COTACAO_FRETE', 'Usuario sem permissao para gerar token.');
    if (!usuario) return;

    const transportadoraId = Number(request.body.transportadora_id);
    if (!transportadoraId) {
      return reply.status(400).send(falha('TRANSPORTADORA_OBRIGATORIA', 'Informe a transportadora.'));
    }

    const token = randomBytes(32).toString('hex');
    const tokenHash = createHash('sha256').update(token).digest('hex');
    const expiraEm = new Date(Date.now() + 72 * 60 * 60 * 1000);

    const registro = await registrarTokenCotacao({
      cotacaoId: obterChaveCotacaoParametro(request.params.id) as any,
      empresaId: usuario.empresaAtivaId!,
      transportadoraId,
      tokenHash,
      geradoPorUsuarioId: usuario.id,
      expiraEm
    });

    const { ambienteLink, urlCotacao } = await montarUrlCotacao(token);
    if (registro?.token_hash) {
      await registrarUrlTokenCotacao({ tokenHash: registro.token_hash, urlPublica: urlCotacao, ambienteLink });
    }

    await marcarTransportadoraSolicitadaPorLink({
      cotacaoId: obterChaveCotacaoParametro(request.params.id) as any,
      transportadoraId,
      slaLimiteEm: expiraEm,
      exigePrazo: false
    });

    await registrarAuditoria({
      empresaId: usuario.empresaAtivaId,
      usuarioId: usuario.id,
      moduloCodigo: 'COTACAO_FRETE',
      telaCodigo: 'GERACAO_TOKEN_COTACAO',
      tipoEvento: 'GERAR_TOKEN_COTACAO',
      tabelaAfetada: 'cotacoes_frete_tokens',
      registroId: 0,
      descricao: 'Token publico de cotacao gerado.',
      dadosNovos: { cotacao_id: request.params.id, transportadora_id: transportadoraId, expira_em: expiraEm }
    });

    return sucesso({
      token,
      url_publica: urlCotacao,
      ambiente_link: ambienteLink,
      expira_em: expiraEm
    });
  });

  app.get('/api/cotacao-frete/transportadoras', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirPermissao(request, reply, 'UTILIZA_COTACAO_FRETE', 'Usuario sem permissao para visualizar transportadoras.');
    if (!usuario) return;
    return sucesso(await listarTransportadoras());
  });

  app.post('/api/cotacao-frete/transportadoras', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirPermissao(request, reply, 'CADASTRAR_TRANSPORTADORA', 'Usuario sem permissao para cadastrar transportadora.');
    if (!usuario) return;

    const transportadora = await salvarTransportadora(request.body as any, usuario.id);
    await registrarAuditoria({
      empresaId: usuario.empresaAtivaId,
      usuarioId: usuario.id,
      moduloCodigo: 'COTACAO_FRETE',
      telaCodigo: 'TRANSPORTADORAS',
      tipoEvento: 'SALVAR_TRANSPORTADORA',
      tabelaAfetada: 'transportadoras',
      registroId: transportadora?.id as number,
      descricao: 'Transportadora criada ou atualizada.',
      dadosNovos: transportadora
    });
    return sucesso(transportadora);
  });

  app.post<{ Params: { id: string } }>('/api/cotacao-frete/transportadoras/:id/gerar-acesso-portal', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirPermissao(request, reply, 'CADASTRAR_TRANSPORTADORA', 'Usuário sem permissão para gerar acesso da transportadora.');
    if (!usuario) return;

    const transportadoraId = Number(request.params.id);
    if (!Number.isInteger(transportadoraId) || transportadoraId <= 0) {
      return reply.status(400).send(falha('TRANSPORTADORA_INVALIDA', 'Transportadora inválida.'));
    }

    const acesso = await gerarAcessoPortalTransportadora(transportadoraId, usuario.id);
    await registrarAuditoria({
      empresaId: usuario.empresaAtivaId,
      usuarioId: usuario.id,
      moduloCodigo: 'COTACAO_FRETE',
      telaCodigo: 'TRANSPORTADORAS',
      tipoEvento: 'GERAR_ACESSO_PORTAL_TRANSPORTADORA',
      tabelaAfetada: 'transportadoras_acessos',
      registroId: acesso?.id as number,
      descricao: `Acesso ao portal gerado para a transportadora ${acesso?.transportadora_nome ?? transportadoraId}.`
    });

    const urlBasePortal = await obterValorParametroSistema('URL_PUBLICA_COTACAO', 'http://frete.monvizo.com.br:8080/');

    return sucesso({
      ...acesso,
      portal_url: `${urlBasePortal.replace(/\/$/, '')}/portal/transportadora`
    });
  });

  app.get<{ Params: { id: string } }>('/api/cotacao-frete/transportadoras/:id/portal-pendencias', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirPermissao(request, reply, 'UTILIZA_COTACAO_FRETE', 'Usuário sem permissão para visualizar as pendências da transportadora.');
    if (!usuario) return;

    const transportadoraId = Number(request.params.id);
    if (!Number.isInteger(transportadoraId) || transportadoraId <= 0) {
      return reply.status(400).send(falha('TRANSPORTADORA_INVALIDA', 'Transportadora inválida.'));
    }

    return sucesso(await listarCotacoesPortalTransportadora(transportadoraId));
  });

  app.delete<{ Params: { id: string } }>('/api/cotacao-frete/transportadoras/:id', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirPermissao(request, reply, 'CADASTRAR_TRANSPORTADORA', 'Usuario sem permissao para excluir transportadora.');
    if (!usuario) return;

    const resultado = await excluirTransportadora(Number(request.params.id), usuario.id);
    await registrarAuditoria({
      empresaId: usuario.empresaAtivaId,
      usuarioId: usuario.id,
      moduloCodigo: 'COTACAO_FRETE',
      telaCodigo: 'TRANSPORTADORAS',
      tipoEvento: 'EXCLUIR_TRANSPORTADORA',
      tabelaAfetada: 'transportadoras',
      registroId: 0,
      descricao: 'Transportadora excluida logicamente.',
      dadosNovos: resultado
    });
    return sucesso(resultado);
  });

  app.get('/api/cotacao-frete/etapas', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirPermissao(request, reply, 'UTILIZA_COTACAO_FRETE', 'Usuario sem permissao para visualizar etapas.');
    if (!usuario) return;
    return sucesso(await listarEtapasKanban(usuario!.empresaAtivaId!));
  });

  app.post('/api/cotacao-frete/etapas', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirPermissao(request, reply, 'ALTERAR_ETAPA_COTACAO', 'Usuario sem permissao para cadastrar etapas.');
    if (!usuario) return;

    const modulo = await buscarModuloCotacaoFrete();
    if (!modulo) {
      return reply.status(400).send(falha('MODULO_NAO_ENCONTRADO', 'Modulo Cotacao de Frete nao encontrado.'));
    }

    const etapa = await salvarEtapaKanban({ ...(request.body as any), empresa_id: usuario.empresaAtivaId }, modulo.id);
    await registrarAuditoria({
      empresaId: usuario.empresaAtivaId,
      usuarioId: usuario.id,
      moduloCodigo: 'COTACAO_FRETE',
      telaCodigo: 'ETAPAS_KANBAN',
      tipoEvento: 'SALVAR_ETAPA_KANBAN',
      tabelaAfetada: 'etapas_kanban',
      registroId: etapa?.id as number,
      descricao: 'Etapa do kanban criada ou atualizada.',
      dadosNovos: etapa
    });
    return sucesso(etapa);
  });

  app.delete<{ Params: { id: string } }>('/api/cotacao-frete/etapas/:id', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = await exigirPermissao(request, reply, 'ALTERAR_ETAPA_COTACAO', 'Usuario sem permissao para excluir etapas.');
    if (!usuario) return;

    const resultado = await excluirEtapaKanban(Number(request.params.id));
    await registrarAuditoria({
      empresaId: usuario.empresaAtivaId,
      usuarioId: usuario.id,
      moduloCodigo: 'COTACAO_FRETE',
      telaCodigo: 'ETAPAS_KANBAN',
      tipoEvento: 'EXCLUIR_ETAPA_KANBAN',
      tabelaAfetada: 'etapas_kanban',
      registroId: 0,
      descricao: 'Etapa do kanban desativada.',
      dadosNovos: resultado
    });
    return sucesso(resultado);
  });

  async function resolverTokenPublico(tokenParametro: string) {
    const tokenInformado = decodeURIComponent(String(tokenParametro ?? '')).trim();
    const tokenHashCalculado = createHash('sha256').update(tokenInformado).digest('hex');
    const candidatos = [tokenHashCalculado];

    // Links antigos ou gravados por rotinas de envio podem conter o hash salvo.
    // A rota pÃºblica aceita os dois formatos para nÃ£o quebrar links jÃ¡ enviados.
    if (/^[a-f0-9]{64}$/i.test(tokenInformado) && tokenInformado !== tokenHashCalculado) {
      candidatos.push(tokenInformado);
    }

    for (const tokenHash of candidatos) {
      const resumo = await obterResumoPublicoPorToken(tokenHash);
      if (resumo) {
        return { tokenHash, resumo };
      }
    }

    return null;
  }

  app.get<{ Params: { token: string } }>('/api/publico/cotacao/:token', async (request, reply) => {
    const tokenResolvido = await resolverTokenPublico(request.params.token);
    const resumo = tokenResolvido?.resumo;

    if (!resumo) {
      return reply.status(404).send(falha('TOKEN_INVALIDO', 'Cotacao nao encontrada.'));
    }

    const expiraEm = (resumo as any).expira_em ? new Date((resumo as any).expira_em) : null;
    if ((resumo as any).token_status !== 'ATIVO' || (resumo as any).utilizado || (expiraEm && expiraEm < new Date())) {
      return reply.status(410).send(falha('TOKEN_INDISPONIVEL', 'Token expirado ou ja utilizado.'));
    }

    await registrarVisualizacaoToken(tokenResolvido!.tokenHash);

    return sucesso({
      resumo,
      itens: await listarItensPublicosPorToken(tokenResolvido!.tokenHash)
    });
  });

  app.post<{ Params: { token: string }; Body: { valor_frete?: number; prazo_dias?: number; numero_cotacao_transportadora?: string; observacao?: string } }>('/api/publico/cotacao/:token/responder', async (request, reply) => {
    const tokenResolvido = await resolverTokenPublico(request.params.token);
    const resumo = tokenResolvido?.resumo;

    if (!resumo) {
      return reply.status(404).send(falha('TOKEN_INVALIDO', 'Cotacao nao encontrada.'));
    }

    const expiraEm = (resumo as any).expira_em ? new Date((resumo as any).expira_em) : null;
    if ((resumo as any).token_status !== 'ATIVO' || (resumo as any).utilizado || (expiraEm && expiraEm < new Date())) {
      return reply.status(410).send(falha('TOKEN_INDISPONIVEL', 'Token expirado ou ja utilizado.'));
    }

    if ((resumo as any).bloqueado_para_alteracao) {
      return reply.status(409).send(falha('COTACAO_BLOQUEADA', 'Cotacao bloqueada para alteracao.'));
    }

    const valorFrete = Number(request.body.valor_frete);
    if (!valorFrete || valorFrete <= 0) {
      return reply.status(400).send(falha('VALOR_FRETE_INVALIDO', 'Informe um valor de frete valido.'));
    }

    const prazoDias = normalizarPrazoDias(request.body.prazo_dias);
    if (Number.isNaN(prazoDias)) {
      return reply.status(400).send(falha('PRAZO_INVALIDO', 'Informe um prazo em dias entre 0 e 999.'));
    }

    if ((resumo as any).prazo_resposta_obrigatorio && (!prazoDias || prazoDias <= 0)) {
      return reply.status(400).send(falha('PRAZO_OBRIGATORIO', 'Informe o prazo de entrega para responder esta cotacao.'));
    }

    const numeroCotacaoTransportadora = request.body.numero_cotacao_transportadora?.trim() || null;
    const observacaoTransportadora = request.body.observacao?.trim() || null;

    await registrarRespostaTransportadora({
      tokenHash: tokenResolvido!.tokenHash,
      cotacaoId: `${String((resumo as any).empresa_id ?? '')}|${String((resumo as any).tipo_documento ?? '')}|${String((resumo as any).numero_documento ?? '')}|${String((resumo as any).codigo_chave ?? '')}`,
      transportadoraId: (resumo as any).transportadora_id,
      valorFrete,
      prazoDias,
      numeroCotacaoTransportadora,
      observacao: observacaoTransportadora,
      ip: request.ip,
      agenteUsuario: request.headers['user-agent']
    });

    try {
      const usuarioGeradorId = Number((resumo as any).gerado_por_usuario_id ?? 0);
      const emailTransportadora = String((resumo as any).transportadora_email ?? '').trim();
      const configuracaoEmail = usuarioGeradorId
        ? await obterConfiguracaoEmailUsuario(usuarioGeradorId, true) as any
        : null;

      if (emailTransportadora && configuracaoEmail?.ativo && configuracaoEmail.permite_envio_cotacao) {
        const valorMercadoria = Number((resumo as any).valor_mercadoria ?? 0);
        const percentualFrete = valorMercadoria > 0 ? (valorFrete / valorMercadoria) * 100 : 0;
        const htmlComprovante = `
          <div style="font-family:Arial,sans-serif;color:#172033">
            <h2 style="margin:0 0 8px">Cotacao de frete registrada</h2>
            <p>Recebemos a resposta da transportadora <strong>${String((resumo as any).transportadora_nome ?? 'Transportadora')}</strong>.</p>
            <table style="width:100%;border-collapse:collapse;margin-top:12px" border="1" cellpadding="7">
              <tbody>
                <tr><td><strong>Documento</strong></td><td>${String((resumo as any).tipo_documento ?? '')} ${String((resumo as any).numero_documento ?? '')}</td></tr>
                <tr><td><strong>Chave</strong></td><td>${String((resumo as any).codigo_chave ?? '')}</td></tr>
                <tr><td><strong>Cliente</strong></td><td>${String((resumo as any).nome_destinatario ?? '')}</td></tr>
                <tr><td><strong>Destino</strong></td><td>${String((resumo as any).cidade_destino ?? '')}/${String((resumo as any).uf_destino ?? '')}</td></tr>
                <tr><td><strong>Valor informado</strong></td><td>R$ ${valorFrete.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td></tr>
                ${numeroCotacaoTransportadora ? `<tr><td><strong>Numero da cotacao da transportadora</strong></td><td>${String(numeroCotacaoTransportadora)}</td></tr>` : ''}
                <tr><td><strong>% frete sobre o total</strong></td><td>${percentualFrete.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%</td></tr>
                <tr><td><strong>Prazo informado</strong></td><td>${Number(prazoDias ?? 0)} dia(s)</td></tr>
                <tr><td><strong>Observacao</strong></td><td>${String(observacaoTransportadora ?? '-')}</td></tr>
              </tbody>
            </table>
            <p style="margin-top:12px">Este e-mail confirma o registro da cotacao no Control S Hub.</p>
          </div>
          ${configuracaoEmail.assinatura_html ?? ''}`;

        await enviarEmail(configuracaoEmail, {
          para: emailTransportadora,
          assunto: `Cotacao registrada${numeroCotacaoTransportadora ? ` ${String(numeroCotacaoTransportadora)}` : ''} - ${String((resumo as any).numero_documento ?? '')}`,
          html: htmlComprovante,
          texto: `Cotacao registrada. Documento ${String((resumo as any).numero_documento ?? '')}. ${numeroCotacaoTransportadora ? `Numero da cotacao ${String(numeroCotacaoTransportadora)}. ` : ''}Valor R$ ${valorFrete}. Prazo ${Number(prazoDias ?? 0)} dia(s).`
        });
      }
    } catch (erroEmailConfirmacao) {
      request.log.warn({ erro: erroEmailConfirmacao }, 'Falha ao enviar comprovante de cotacao para transportadora.');
    }

    return sucesso({ mensagem: 'Cotacao respondida com sucesso.' });
  });

  app.post('/api/integracoes/erp/cotacoes', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = obterUsuarioSessao(request);
    if (!usuario?.administrador && !usuario?.superadmin) {
      return reply.status(403).send(falha('ACESSO_NEGADO', 'Usuario sem permissao para integrar cotacoes do ERP.'));
    }

    const dados = request.body as any;
    if (!dados?.numero_documento) {
      return reply.status(400).send(falha('NUMERO_DOCUMENTO_OBRIGATORIO', 'Informe o numero do documento.'));
    }

    const cotacao = await receberCotacaoErp(usuario.empresaAtivaId!, dados);
    await registrarAuditoria({
      empresaId: usuario.empresaAtivaId,
      usuarioId: usuario.id,
      moduloCodigo: 'COTACAO_FRETE',
      telaCodigo: 'INTEGRACAO_ERP',
      tipoEvento: 'RECEBER_COTACAO_ERP',
      tabelaAfetada: 'cotacoes_frete',
      registroId: cotacao?.id,
      descricao: 'Cotacao recebida do ERP por endpoint interno.',
      dadosNovos: { numero_documento: dados.numero_documento, identificador_externo: dados.identificador_externo }
    });

    return sucesso(cotacao);
  });

  app.get('/api/integracoes/erp/pendentes', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = obterUsuarioSessao(request);
    if (!usuario?.administrador && !usuario?.superadmin) {
      return reply.status(403).send(falha('ACESSO_NEGADO', 'Usuario sem permissao para consultar pendencias ERP.'));
    }

    return sucesso(await listarCotacoesPendentesErp(usuario.empresaAtivaId!));
  });

  app.post<{ Params: { id: string }; Body: { payload_retorno?: unknown } }>('/api/integracoes/erp/cotacoes/:id/confirmar-atualizacao', { preHandler: (app as any).autenticar }, async (request, reply) => {
    const usuario = obterUsuarioSessao(request);
    if (!usuario?.administrador && !usuario?.superadmin) {
      return reply.status(403).send(falha('ACESSO_NEGADO', 'Usuario sem permissao para confirmar atualizacao ERP.'));
    }

    const resultado = await bloquearCotacaoPorErp({
      empresaId: usuario.empresaAtivaId!,
      cotacaoId: obterChaveCotacaoParametro(request.params.id) as any,
      usuarioId: usuario.id,
      payloadRetorno: request.body.payload_retorno ?? { origem: 'ERP_N8N' }
    });

    await registrarAuditoria({
      empresaId: usuario.empresaAtivaId,
      usuarioId: usuario.id,
      moduloCodigo: 'COTACAO_FRETE',
      telaCodigo: 'INTEGRACAO_ERP',
      tipoEvento: 'CONFIRMAR_ATUALIZACAO_ERP',
      tabelaAfetada: 'cotacoes_frete',
      registroId: 0,
      descricao: 'ERP confirmou atualizacao da transportadora vencedora.',
      dadosNovos: resultado
    });

    return sucesso(resultado);
  });

  registrarRotasAmazon(app, exigirPermissao);
    registrarRotasMarketplace(app, exigirPermissao);
  return app;
}
