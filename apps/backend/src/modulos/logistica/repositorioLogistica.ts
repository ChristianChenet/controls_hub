import {validarConferenciaCarga} from './validacaoConferenciaCarga.js';
import {sqlMdfeNaoCancelado} from './regrasVinculoMdfe.js';
import { consultar, consultarUm } from '../../banco/conexao.js';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import https from 'node:https';
import * as tls from 'node:tls';
import { gzipSync } from 'node:zlib';
import forge from 'node-forge';
import { SignedXml } from 'xml-crypto';

export type FiltrosLogistica = Record<string, unknown>;

function texto(valor: unknown) {
  return String(valor ?? '').trim();
}

function numero(valor: unknown) {
  if (valor === null || valor === undefined || String(valor).trim() === '') return null;
  const n = Number(valor);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function maiusculo(valor: unknown) {
  return texto(valor).toUpperCase();
}

function somenteDigitos(valor: unknown) {
  return texto(valor).replace(/\D/g, '');
}

function inteiroMdfe(valor: unknown) {
  const normalizado = normalizarDecimalMdfe(valor);
  const n = Number(normalizado);
  return String(Math.max(0, Math.round(Number.isFinite(n) ? n : 0)));
}

function decimalMdfe(valor: unknown, casas = 4) {
  const normalizado = normalizarDecimalMdfe(valor);
  const n = Number(normalizado);
  return (Number.isFinite(n) ? n : 0).toFixed(casas);
}

function normalizarDecimalMdfe(valor: unknown) {
  if (typeof valor === 'number') return String(valor);
  const bruto = texto(valor);
  if (!bruto) return '0';
  if (bruto.includes(',')) return bruto.replace(/\./g, '').replace(',', '.');
  return bruto;
}

function xmlSeguro(valor: unknown) {
  return texto(valor)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

const codigosUfIbge: Record<string, string> = {
  RO: '11', AC: '12', AM: '13', RR: '14', PA: '15', AP: '16', TO: '17',
  MA: '21', PI: '22', CE: '23', RN: '24', PB: '25', PE: '26', AL: '27', SE: '28', BA: '29',
  MG: '31', ES: '32', RJ: '33', SP: '35',
  PR: '41', SC: '42', RS: '43',
  MS: '50', MT: '51', GO: '52', DF: '53'
};

const divisasUf: Record<string, string[]> = {
  AC: ['AM', 'RO'],
  AL: ['BA', 'PE', 'SE'],
  AM: ['AC', 'MT', 'PA', 'RO', 'RR'],
  AP: ['PA'],
  BA: ['AL', 'ES', 'GO', 'MG', 'PE', 'PI', 'SE', 'TO'],
  CE: ['PB', 'PE', 'PI', 'RN'],
  DF: ['GO', 'MG'],
  ES: ['BA', 'MG', 'RJ'],
  GO: ['BA', 'DF', 'MG', 'MS', 'MT', 'TO'],
  MA: ['PA', 'PI', 'TO'],
  MG: ['BA', 'DF', 'ES', 'GO', 'MS', 'RJ', 'SP'],
  MS: ['GO', 'MG', 'MT', 'PR', 'SP'],
  MT: ['AM', 'GO', 'MS', 'PA', 'RO', 'TO'],
  PA: ['AM', 'AP', 'MA', 'MT', 'RR', 'TO'],
  PB: ['CE', 'PE', 'RN'],
  PE: ['AL', 'BA', 'CE', 'PB', 'PI'],
  PI: ['BA', 'CE', 'MA', 'PE', 'TO'],
  PR: ['MS', 'SC', 'SP'],
  RJ: ['ES', 'MG', 'SP'],
  RN: ['CE', 'PB'],
  RO: ['AC', 'AM', 'MT'],
  RR: ['AM', 'PA'],
  RS: ['SC'],
  SC: ['PR', 'RS'],
  SE: ['AL', 'BA'],
  SP: ['MG', 'MS', 'PR', 'RJ'],
  TO: ['BA', 'GO', 'MA', 'MT', 'PA', 'PI']
};

function ufsFazemDivisa(origem: string, destino: string) {
  return origem === destino || (divisasUf[origem] ?? []).includes(destino);
}

function percursoValidoPorDivisa(origem: string, destino: string, percurso: string[]) {
  let anterior = origem;
  for (const uf of percurso) {
    if (!ufsFazemDivisa(anterior, uf)) return false;
    anterior = uf;
  }
  return ufsFazemDivisa(anterior, destino);
}

function menorPercursoPorDivisa(origem: string, destino: string) {
  if (!origem || !destino || ufsFazemDivisa(origem, destino)) return [];
  const fila: string[][] = [[origem]];
  const visitados = new Set([origem]);
  while (fila.length) {
    const caminho = fila.shift() ?? [];
    const atual = caminho[caminho.length - 1];
    for (const proxima of divisasUf[atual] ?? []) {
      if (visitados.has(proxima)) continue;
      const novoCaminho = [...caminho, proxima];
      if (proxima === destino) return novoCaminho.slice(1, -1);
      visitados.add(proxima);
      fila.push(novoCaminho);
    }
  }
  return [];
}

function normalizarPercursoInformado(percurso: unknown, ufInicio: string, ufDestino: string) {
  const bruto = Array.isArray(percurso) ? percurso : [];
  return bruto
    .map((item: any) => maiusculo(item?.uf_percurso ?? item?.UFPer ?? item?.uf ?? item))
    .filter((uf) => /^[A-Z]{2}$/.test(uf) && uf !== ufInicio && uf !== ufDestino);
}

async function obterPercursoMdfe(empresaId: number, ufDestinoValor: unknown, ufInicioValor: unknown, percursoInformado?: unknown) {
  const ufDestino = maiusculo(ufDestinoValor);
  const ufInicio = maiusculo(ufInicioValor);
  if (!ufDestino || !ufInicio || ufsFazemDivisa(ufInicio, ufDestino)) return [];
  let percurso = normalizarPercursoInformado(percursoInformado, ufInicio, ufDestino);
  if (!percurso.length) {
    const cadastrados = await consultar<{ uf_percurso: string }>(
      `SELECT uf_percurso
      FROM logistica_percursos_uf
      WHERE empresa_id = $1
        AND uf_destino = $2
        AND ativo = TRUE
        AND excluido = FALSE
      ORDER BY ordem, uf_percurso`,
      [empresaId, ufDestino]
    );
    percurso = normalizarPercursoInformado(cadastrados, ufInicio, ufDestino);
  }
  return percurso.length && percursoValidoPorDivisa(ufInicio, ufDestino, percurso)
    ? percurso
    : menorPercursoPorDivisa(ufInicio, ufDestino);
}

function digitoVerificadorChaveFiscal(chaveSemDv: string) {
  const pesos = [2, 3, 4, 5, 6, 7, 8, 9];
  let soma = 0;
  let pesoIndice = 0;
  for (let indice = chaveSemDv.length - 1; indice >= 0; indice -= 1) {
    soma += Number(chaveSemDv[indice]) * pesos[pesoIndice];
    pesoIndice = (pesoIndice + 1) % pesos.length;
  }
  const dv = 11 - (soma % 11);
  return dv >= 10 ? '0' : String(dv);
}

function gerarChaveAcessoMdfe(configuracoes: ReturnType<typeof configMdfe>, cnpjEmitente: string, numeroMdfe: string) {
  const agora = new Date();
  const ufChave = configuracoes.ufAutorizadora || configuracoes.ufCarregamento || configuracoes.emitenteUf;
  const cUf = codigosUfIbge[ufChave];
  if (!cUf) throw new Error('Configure uma UF autorizadora valida para gerar a chave do MDF-e.');
  const anoMes = `${String(agora.getFullYear()).slice(-2)}${String(agora.getMonth() + 1).padStart(2, '0')}`;
  const serie = somenteDigitos(configuracoes.serie).padStart(3, '0').slice(-3);
  const numero = somenteDigitos(numeroMdfe).padStart(9, '0').slice(-9);
  const codigoNumerico = String((Date.now() + Number(numero)) % 100000000).padStart(8, '0');
  const chaveSemDv = `${cUf}${anoMes}${somenteDigitos(cnpjEmitente).padStart(14, '0')}${'58'}${serie}${numero}${'1'}${codigoNumerico}`;
  const cDv = digitoVerificadorChaveFiscal(chaveSemDv);
  return { chaveAcesso: `${chaveSemDv}${cDv}`, codigoNumerico, cUf, cDv };
}

function municipioDescargaNotaMdfe(nota: any) {
  return {
    codigo: somenteDigitos(nota?.codigo_municipio_destino || nota?.codigo_municipio_entrega || nota?.codigo_municipio_cliente || nota?.codigo_municipio || nota?.municipio_codigo),
    nome: texto(nota?.cidade_destino || nota?.cidade_local_entrega || nota?.municipio_cliente || nota?.municipio || nota?.xMunDescarga)
  };
}

function infMunDescargaMdfe(notas: any[]) {
  const grupos = new Map<string, { codigo: string; nome: string; notas: any[] }>();
  for (const nota of notas) {
    const municipio = municipioDescargaNotaMdfe(nota);
    const chave = municipio.codigo;
    const grupo = grupos.get(chave) ?? { codigo: municipio.codigo, nome: municipio.nome, notas: [] };
    if (!grupo.nome && municipio.nome) grupo.nome = municipio.nome;
    grupo.notas.push(nota);
    grupos.set(chave, grupo);
  }
  return Array.from(grupos.values()).map((grupo) => `<infMunDescarga>
        <cMunDescarga>${xmlSeguro(grupo.codigo)}</cMunDescarga>
        <xMunDescarga>${xmlSeguro(grupo.nome)}</xMunDescarga>
        ${grupo.notas.map((nota: any) => `<infNFe><chNFe>${somenteDigitos(nota.chave_acesso)}</chNFe></infNFe>`).join('')}
      </infMunDescarga>`).join('');
}

function dataBrCurta(valor: unknown) {
  if (!valor) return '';
  const data = new Date(String(valor));
  if (Number.isNaN(data.getTime())) return String(valor).slice(0, 10);
  return `${String(data.getDate()).padStart(2, '0')}/${String(data.getMonth() + 1).padStart(2, '0')}/${data.getFullYear()}`;
}

async function proximoNumeroMdfe(empresaId: number, serie: string) {
  const serieNormalizada = texto(serie) || '1';
  const resultado = await consultarUm<{ proximo: string }>(
    `SELECT (COALESCE(MAX(numero::BIGINT), 0) + 1)::TEXT AS proximo
    FROM (
      SELECT numero_mdfe AS numero
      FROM logistica_mdfes
      WHERE empresa_id = $1
        AND excluido = FALSE
        AND TRIM(serie_mdfe) = $2
        AND numero_mdfe ~ '^[0-9]+$'
      UNION ALL
      SELECT numero AS numero
      FROM logistica_mdfes
      WHERE empresa_id = $1
        AND excluido = FALSE
        AND TRIM(serie) = $2
        AND numero ~ '^[0-9]+$'
    ) numeros`,
    [empresaId, serieNormalizada]
  );
  return resultado?.proximo ?? '1';
}

function dataHoraMdfe(valor = new Date()) {
  const data = valor instanceof Date ? valor : new Date(String(valor));
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  }).formatToParts(data).reduce<Record<string, string>>((acc, parte) => {
    if (parte.type !== 'literal') acc[parte.type] = parte.value;
    return acc;
  }, {});
  return `${partes.year}-${partes.month}-${partes.day}T${partes.hour}:${partes.minute}:${partes.second}-03:00`;
}

function dataHoraSql(valor: unknown) {
  if (!valor) return null;
  if (valor instanceof Date) return Number.isNaN(valor.getTime()) ? null : valor.toISOString();
  const bruto = texto(valor);
  if (!bruto) return null;
  const data = new Date(bruto);
  return Number.isNaN(data.getTime()) ? bruto : data.toISOString();
}

function motivoSefazLegivel(motivo: string, cStat?: string) {
  const limpo = texto(motivo).replace(/^Rejei[cç][aã]o:\s*/i, '');
  return limpo || `SEFAZ retornou cStat ${cStat || 'sem codigo'}.`;
}

function notaFiscalAutorizada(nota: any) {
  const situacao = maiusculo(nota?.situacao_documento || nota?.situacao || nota?.status);
  const cStat = texto(nota?.cstat || nota?.c_stat || nota?.codigo_status || nota?.codigo_retorno);
  return situacao.includes('AUTORIZ')
    || cStat === '100'
    || Boolean(texto(nota?.protocolo_autorizacao || nota?.protocolo || nota?.numero_protocolo))
    || Boolean(texto(nota?.data_hora_autorizacao || nota?.data_autorizacao));
}

let cacheCertificadosWindows: string[] | null = null;

function certificadosConfiaveisWindows() {
  if (process.platform !== 'win32') return [];
  if (cacheCertificadosWindows) return cacheCertificadosWindows;
  try {
    const script = `
$stores = @('Cert:\\LocalMachine\\Root','Cert:\\LocalMachine\\CA','Cert:\\CurrentUser\\Root','Cert:\\CurrentUser\\CA')
foreach ($store in $stores) {
  if (Test-Path $store) {
    Get-ChildItem $store | ForEach-Object {
      '-----BEGIN CERTIFICATE-----'
      [Convert]::ToBase64String($_.RawData, 'InsertLineBreaks')
      '-----END CERTIFICATE-----'
    }
  }
}
`;
    const saida = execFileSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', script], {
      encoding: 'utf8',
      timeout: 15000,
      windowsHide: true
    });
    cacheCertificadosWindows = Array.from(saida.matchAll(/-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g)).map((match) => match[0]);
  } catch {
    cacheCertificadosWindows = [];
  }
  return cacheCertificadosWindows;
}

function certificadosConfiaveisSistema() {
  const obterCasSistema = (tls as typeof tls & { getCACertificates?: (tipo: 'default' | 'system' | 'bundled' | 'extra') => string[] }).getCACertificates;
  const certificadosSistema = typeof obterCasSistema === 'function' ? obterCasSistema('system') : [];
  return [...tls.rootCertificates, ...certificadosSistema, ...certificadosConfiaveisWindows()];
}

function configMdfe(configuracoes: Record<string, unknown>) {
  const ambiente = maiusculo(configuracoes.TRANSMISSAO_MDFE || 'NAO');
  return {
    transmissao: ['HOMOLOGACAO', 'PRODUCAO'].includes(ambiente) ? ambiente : 'NAO',
    serie: texto(configuracoes.SERIE_MDFE || '1') || '1',
    diasEmissao: Number(configuracoes.QUANTIDADE_DIAS_EMISSAO_MDFE ?? 30),
    ufAutorizadora: maiusculo(configuracoes.MDFE_UF_AUTORIZADORA || 'RS'),
    ieEmitente: texto(configuracoes.MDFE_IE_EMITENTE),
    ufCarregamento: maiusculo(configuracoes.MDFE_UF_CARREGAMENTO),
    codigoMunicipioCarregamento: somenteDigitos(configuracoes.MDFE_CODIGO_MUNICIPIO_CARREGAMENTO),
    municipioCarregamento: texto(configuracoes.MDFE_MUNICIPIO_CARREGAMENTO),
    emitenteCnpj: somenteDigitos(configuracoes.MDFE_EMITENTE_CNPJ),
    emitenteRazaoSocial: texto(configuracoes.MDFE_EMITENTE_RAZAO_SOCIAL),
    emitenteNomeFantasia: texto(configuracoes.MDFE_EMITENTE_NOME_FANTASIA),
    emitenteLogradouro: texto(configuracoes.MDFE_EMITENTE_LOGRADOURO),
    emitenteNumero: texto(configuracoes.MDFE_EMITENTE_NUMERO),
    emitenteComplemento: texto(configuracoes.MDFE_EMITENTE_COMPLEMENTO),
    emitenteBairro: texto(configuracoes.MDFE_EMITENTE_BAIRRO),
    emitenteCodigoMunicipio: somenteDigitos(configuracoes.MDFE_EMITENTE_CODIGO_MUNICIPIO),
    emitenteMunicipio: texto(configuracoes.MDFE_EMITENTE_MUNICIPIO),
    emitenteUf: maiusculo(configuracoes.MDFE_EMITENTE_UF),
    emitenteCep: somenteDigitos(configuracoes.MDFE_EMITENTE_CEP),
    emitenteTelefone: somenteDigitos(configuracoes.MDFE_EMITENTE_TELEFONE),
    tipoEmitente: texto(configuracoes.MDFE_TIPO_EMITENTE || '2'),
    modal: texto(configuracoes.MDFE_MODAL || '1'),
    tipoTransportador: texto(configuracoes.MDFE_TIPO_TRANSPORTADOR),
    tipoCarga: texto(configuracoes.MDFE_TIPO_CARGA || '05'),
    produtoPredominante: texto(configuracoes.MDFE_PRODUTO_PREDOMINANTE || 'MERCADORIAS'),
    responsavelSeguro: texto(configuracoes.MDFE_RESPONSAVEL_SEGURO || '1'),
    seguradoraNome: texto(configuracoes.MDFE_SEGURADORA_NOME),
    seguradoraCnpj: somenteDigitos(configuracoes.MDFE_SEGURADORA_CNPJ),
    numeroApolice: texto(configuracoes.MDFE_NUMERO_APOLICE),
    certificadoCaminho: texto(configuracoes.MDFE_CERTIFICADO_A1_CAMINHO),
    certificadoNome: texto(configuracoes.MDFE_CERTIFICADO_A1_NOME),
    certificadoBase64: texto(configuracoes.MDFE_CERTIFICADO_A1_BASE64),
    certificadoSenha: texto(configuracoes.MDFE_CERTIFICADO_A1_SENHA),
    wsHomologacao: texto(configuracoes.MDFE_WS_RECEPCAO_HOMOLOGACAO),
    wsProducao: texto(configuracoes.MDFE_WS_RECEPCAO_PRODUCAO)
  };
}

function ufDestinoSql(alias = 'nf') {
  return `COALESCE(NULLIF(${alias}.uf_local_entrega, ''), ${alias}.uf_cliente)`;
}

function sqlEdisNota(alias = 'nf') {
  return `(
    SELECT STRING_AGG(DISTINCT LPAD(e.numero_edi::TEXT, 8, '0'), ', ' ORDER BY LPAD(e.numero_edi::TEXT, 8, '0'))
    FROM logistica_edi_notas en
    INNER JOIN logistica_edis_transportadora e ON e.id = en.edi_id
    WHERE en.nota_id = ${alias}.id
      AND en.ativo = TRUE
      AND en.excluido = FALSE
      AND e.excluido = FALSE
  )`;
}

function sqlEdisCarga(alias = 'c') {
  return `(
    SELECT STRING_AGG(DISTINCT LPAD(e.numero_edi::TEXT, 8, '0'), ', ' ORDER BY LPAD(e.numero_edi::TEXT, 8, '0'))
    FROM logistica_edi_notas en
    INNER JOIN logistica_edis_transportadora e ON e.id = en.edi_id
    WHERE en.carga_id = ${alias}.id
      AND en.ativo = TRUE
      AND en.excluido = FALSE
      AND e.excluido = FALSE
  )`;
}

export async function listarNotasLogistica(empresaId: number, filtros: FiltrosLogistica = {}) {
  const params: unknown[] = [empresaId];
  const where = ['nf.empresa_id = $1', 'nf.excluido = FALSE'];
  function add(condicao: string, valor: unknown) {
    params.push(valor);
    where.push(condicao.replace('?', `$${params.length}`));
  }
  if (texto(filtros.busca)) {
    const busca = `%${texto(filtros.busca)}%`;
    params.push(busca, busca, busca, busca, busca, busca);
    where.push(`(nf.numero ILIKE $${params.length - 5} OR nf.numero_pedido ILIKE $${params.length - 4} OR nf.chave_acesso ILIKE $${params.length - 3} OR nf.nome_cliente ILIKE $${params.length - 2} OR nf.serie ILIKE $${params.length - 1} OR nf.situacao_documento ILIKE $${params.length})`);
  }
  if (texto(filtros.cliente)) add('nf.nome_cliente ILIKE ?', `%${texto(filtros.cliente)}%`);
  if (texto(filtros.cidade)) add(`COALESCE(NULLIF(nf.cidade_local_entrega, ''), nf.municipio_cliente) ILIKE ?`, `%${texto(filtros.cidade)}%`);
  if (texto(filtros.numero)) add('nf.numero ILIKE ?', `%${texto(filtros.numero)}%`);
  if (texto(filtros.nota)) add('nf.numero ILIKE ?', `%${texto(filtros.nota)}%`);
  if (texto(filtros.chave_acesso)) add('nf.chave_acesso = ?', texto(filtros.chave_acesso));
  if (texto(filtros.uf_destino)) add(`${ufDestinoSql()} = ?`, maiusculo(filtros.uf_destino));
  if (texto(filtros.data_inicial)) add('nf.data_emissao::DATE >= ?::DATE', texto(filtros.data_inicial));
  if (texto(filtros.data_final)) add('nf.data_emissao::DATE <= ?::DATE', texto(filtros.data_final));
  if (filtros.pendente_alocacao === true || String(filtros.pendente_alocacao).toLowerCase() === 'true') {
    where.push(`NOT EXISTS (
      SELECT 1
      FROM logistica_cargas_notas cn
      INNER JOIN logistica_cargas c ON c.id = cn.carga_id
      WHERE cn.nota_id = nf.id
        AND cn.excluido = FALSE
        AND c.excluido = FALSE
    )`);
  }

  return consultar(
    `SELECT nf.*,
      ${ufDestinoSql()} AS uf_destino,
      COALESCE(NULLIF(nf.cidade_local_entrega, ''), nf.municipio_cliente) AS cidade_destino,
      COALESCE(NULLIF(nf.codigo_municipio_local_entrega, ''), nf.codigo_municipio_cliente) AS codigo_municipio_destino,
      ${sqlEdisNota('nf')} AS edis_nota,
      EXISTS (
        SELECT 1
        FROM logistica_mdfe_notas mn
        INNER JOIN logistica_mdfes md ON md.id = mn.mdfe_id
        WHERE mn.nota_id = nf.id
          AND mn.ativo_operacional = TRUE
          AND mn.excluido = FALSE
          AND md.excluido = FALSE
          AND ${sqlMdfeNaoCancelado('md')}
          AND UPPER(COALESCE(md.situacao_mdfe, 'AUTORIZADO')) NOT IN ('CANCELADO', 'CANCELADA', 'ENCERRADO', 'ENCERRADA')
      ) AS possui_mdfe_ativo
    FROM logistica_notas_fiscais nf
    WHERE ${where.join(' AND ')}
    ORDER BY nf.criado_em DESC NULLS LAST, nf.alterado_em DESC NULLS LAST, nf.data_emissao DESC NULLS LAST, nf.numero DESC`,
    params
  );
}

export async function listarMdfesLogistica(empresaId: number, filtros: FiltrosLogistica = {}) {
  const params: unknown[] = [empresaId];
  const where = ['m.empresa_id = $1', 'm.excluido = FALSE'];
  const dataMovimentoMdfe = `GREATEST(
    COALESCE(m.data_hora_emissao, '-infinity'::TIMESTAMPTZ),
    COALESCE(m.data_hora_autorizacao, '-infinity'::TIMESTAMPTZ),
    COALESCE(m.criado_em, '-infinity'::TIMESTAMPTZ)
  )`;
  function add(condicao: string, valor: unknown) {
    params.push(valor);
    where.push(condicao.replace('?', `$${params.length}`));
  }
  if (texto(filtros.busca)) {
    const busca = `%${texto(filtros.busca)}%`;
    params.push(busca, busca, busca);
    where.push(`(m.numero ILIKE $${params.length - 2} OR m.chave_acesso ILIKE $${params.length - 1} OR m.motorista ILIKE $${params.length})`);
  }
  if (texto(filtros.numero)) add('m.numero ILIKE ?', `%${texto(filtros.numero)}%`);
  if (texto(filtros.situacao_mdfe)) add(`UPPER(COALESCE(ev_status.situacao_prioritaria, m.situacao_mdfe)) = ?`, maiusculo(filtros.situacao_mdfe));
  if (texto(filtros.data_inicial)) add(`${dataMovimentoMdfe}::DATE >= ?::DATE`, texto(filtros.data_inicial));
  if (texto(filtros.data_final)) add(`${dataMovimentoMdfe}::DATE <= ?::DATE`, texto(filtros.data_final));

  return consultar(
    `SELECT m.*,
      COALESCE(ev_status.situacao_prioritaria, m.situacao_mdfe) AS situacao_mdfe,
      COALESCE(ev_status.situacao_prioritaria, m.status_transmissao) AS status_transmissao,
      COALESCE(ev_status.situacao_prioritaria, m.situacao) AS situacao,
      NULLIF(${dataMovimentoMdfe}, '-infinity'::TIMESTAMPTZ) AS data_movimento_mdfe,
      COALESCE(SUM(COALESCE(nf.valor_total, 0)) FILTER (WHERE mn.ativo_operacional = TRUE AND mn.excluido = FALSE AND nf.excluido = FALSE), 0) AS valor_total,
      COALESCE(SUM(COALESCE(nf.peso_total, 0)) FILTER (WHERE mn.ativo_operacional = TRUE AND mn.excluido = FALSE AND nf.excluido = FALSE), 0) AS peso_total,
      COALESCE(SUM(COALESCE(nf.cubagem_total, 0)) FILTER (WHERE mn.ativo_operacional = TRUE AND mn.excluido = FALSE AND nf.excluido = FALSE), 0) AS cubagem_total,
      COALESCE(SUM(COALESCE(nf.quantidade_volumes, 0)) FILTER (WHERE mn.ativo_operacional = TRUE AND mn.excluido = FALSE AND nf.excluido = FALSE), 0) AS quantidade_volumes,
      COUNT(mn.id) FILTER (WHERE mn.ativo_operacional = TRUE AND mn.excluido = FALSE) AS quantidade_notas_ativas,
      STRING_AGG(DISTINCT CONCAT(mn.loja_emitente_nota, '/', mn.serie_nota, '/', mn.numero_nota), ', ') FILTER (WHERE mn.ativo_operacional = TRUE AND mn.excluido = FALSE) AS notas_vinculadas,
      (SELECT COUNT(1) FROM logistica_mdfe_eventos ev WHERE ev.empresa_id = m.empresa_id AND ev.excluido = FALSE AND (ev.mdfe_id = m.id OR (ev.chave_acesso IS NOT NULL AND ev.chave_acesso = m.chave_acesso))) AS quantidade_eventos_mdfe
    FROM logistica_mdfes m
    LEFT JOIN LATERAL (
      SELECT CASE
        WHEN BOOL_OR(UPPER(ev.tipo_evento) = 'ENCERRAMENTO') THEN 'ENCERRADO'
        WHEN BOOL_OR(UPPER(ev.tipo_evento) = 'CANCELAMENTO') THEN 'CANCELADO'
        WHEN BOOL_OR(UPPER(ev.tipo_evento) = 'PASSAGEM') THEN 'PASSOU_FISCALIZACAO'
        WHEN BOOL_OR(UPPER(ev.tipo_evento) = 'AUTORIZACAO') THEN 'AUTORIZADO'
      END AS situacao_prioritaria
      FROM logistica_mdfe_eventos ev
      WHERE ev.empresa_id = m.empresa_id
        AND ev.excluido = FALSE
        AND (ev.mdfe_id = m.id OR (ev.chave_acesso IS NOT NULL AND ev.chave_acesso = m.chave_acesso))
    ) ev_status ON TRUE
    LEFT JOIN logistica_mdfe_notas mn ON mn.mdfe_id = m.id
    LEFT JOIN logistica_notas_fiscais nf ON nf.id = mn.nota_id
    WHERE ${where.join(' AND ')}
    GROUP BY m.id, ev_status.situacao_prioritaria
    ORDER BY data_movimento_mdfe DESC NULLS LAST, m.data_hora_emissao DESC NULLS LAST, m.numero DESC`,
    params
  );
}

export async function listarSolicitacoesMdfeParaEncerrarLogistica(empresaId: number) {
  return consultar(
    `SELECT s.*,
      COALESCE(ev_status.situacao_prioritaria, s.situacao_mdfe) AS situacao_mdfe,
      COALESCE(ev_status.situacao_prioritaria, s.status_transmissao) AS status_transmissao,
      COALESCE(ev_status.situacao_prioritaria, s.situacao) AS situacao,
      c.numero_carga,
      c.descricao AS carga_descricao,
      c.data_carga,
      c.encerrada AS carga_encerrada,
      v.placa,
      m.nome AS motorista_nome,
      COALESCE(totais.quantidade_notas, 0) AS quantidade_notas,
      COALESCE(totais.valor_total, 0) AS valor_total,
      COALESCE(totais.peso_total, 0) AS peso_total,
      (SELECT COUNT(1) FROM logistica_mdfe_eventos ev WHERE ev.empresa_id = s.empresa_id AND ev.excluido = FALSE AND (ev.mdfe_id = s.id OR (ev.chave_acesso IS NOT NULL AND ev.chave_acesso = s.chave_acesso))) AS quantidade_eventos_mdfe
    FROM logistica_mdfes s
    LEFT JOIN LATERAL (
      SELECT CASE
        WHEN BOOL_OR(UPPER(ev.tipo_evento) = 'ENCERRAMENTO') THEN 'ENCERRADO'
        WHEN BOOL_OR(UPPER(ev.tipo_evento) = 'CANCELAMENTO') THEN 'CANCELADO'
        WHEN BOOL_OR(UPPER(ev.tipo_evento) = 'PASSAGEM') THEN 'PASSOU_FISCALIZACAO'
        WHEN BOOL_OR(UPPER(ev.tipo_evento) = 'AUTORIZACAO') THEN 'AUTORIZADO'
      END AS situacao_prioritaria
      FROM logistica_mdfe_eventos ev
      WHERE ev.empresa_id = s.empresa_id
        AND ev.excluido = FALSE
        AND (ev.mdfe_id = s.id OR (ev.chave_acesso IS NOT NULL AND ev.chave_acesso = s.chave_acesso))
    ) ev_status ON TRUE
    LEFT JOIN logistica_cargas c ON c.id = s.carga_id AND c.excluido = FALSE
    LEFT JOIN frota_veiculos v ON v.id = c.veiculo_id
    LEFT JOIN frota_motoristas m ON m.id = c.motorista_id
    LEFT JOIN LATERAL (
      SELECT COUNT(mn.id) AS quantidade_notas,
        COALESCE(SUM(COALESCE(nf.valor_total, 0)), 0) AS valor_total,
        COALESCE(SUM(COALESCE(nf.peso_total, 0)), 0) AS peso_total
      FROM logistica_mdfe_notas mn
      INNER JOIN logistica_notas_fiscais nf ON nf.id = mn.nota_id AND nf.excluido = FALSE
      WHERE mn.mdfe_id = s.id
        AND mn.ativo_operacional = TRUE
        AND mn.excluido = FALSE
    ) totais ON TRUE
    WHERE s.empresa_id = $1
      AND s.excluido = FALSE
      AND UPPER(COALESCE(ev_status.situacao_prioritaria, s.status_transmissao, s.situacao, '')) IN ('AUTORIZADO', 'PASSOU_FISCALIZACAO')
      AND c.id IS NOT NULL
      AND c.encerrada = TRUE
    ORDER BY s.criado_em DESC`,
    [empresaId]
  );
}

export async function obterMdfeLogistica(empresaId: number, mdfeId: number) {
  const mdfe = await consultarUm(
    `SELECT m.*,
      COALESCE(ev_status.situacao_prioritaria, m.situacao_mdfe) AS situacao_mdfe,
      COALESCE(ev_status.situacao_prioritaria, m.status_transmissao) AS status_transmissao,
      COALESCE(ev_status.situacao_prioritaria, m.situacao) AS situacao,
      COALESCE(SUM(COALESCE(nf.valor_total, 0)) FILTER (WHERE mn.ativo_operacional = TRUE AND mn.excluido = FALSE AND nf.excluido = FALSE), 0) AS valor_total,
      COALESCE(SUM(COALESCE(nf.peso_total, 0)) FILTER (WHERE mn.ativo_operacional = TRUE AND mn.excluido = FALSE AND nf.excluido = FALSE), 0) AS peso_total,
      COALESCE(SUM(COALESCE(nf.cubagem_total, 0)) FILTER (WHERE mn.ativo_operacional = TRUE AND mn.excluido = FALSE AND nf.excluido = FALSE), 0) AS cubagem_total,
      COALESCE(SUM(COALESCE(nf.quantidade_volumes, 0)) FILTER (WHERE mn.ativo_operacional = TRUE AND mn.excluido = FALSE AND nf.excluido = FALSE), 0) AS quantidade_volumes,
      COUNT(mn.id) FILTER (WHERE mn.ativo_operacional = TRUE AND mn.excluido = FALSE) AS quantidade_notas_ativas,
      STRING_AGG(DISTINCT CONCAT(mn.loja_emitente_nota, '/', mn.serie_nota, '/', mn.numero_nota), ', ') FILTER (WHERE mn.ativo_operacional = TRUE AND mn.excluido = FALSE) AS notas_vinculadas,
      (SELECT COUNT(1) FROM logistica_mdfe_eventos ev WHERE ev.empresa_id = m.empresa_id AND ev.excluido = FALSE AND (ev.mdfe_id = m.id OR (ev.chave_acesso IS NOT NULL AND ev.chave_acesso = m.chave_acesso))) AS quantidade_eventos_mdfe
    FROM logistica_mdfes m
    LEFT JOIN LATERAL (
      SELECT CASE
        WHEN BOOL_OR(UPPER(ev.tipo_evento) = 'ENCERRAMENTO') THEN 'ENCERRADO'
        WHEN BOOL_OR(UPPER(ev.tipo_evento) = 'CANCELAMENTO') THEN 'CANCELADO'
        WHEN BOOL_OR(UPPER(ev.tipo_evento) = 'PASSAGEM') THEN 'PASSOU_FISCALIZACAO'
        WHEN BOOL_OR(UPPER(ev.tipo_evento) = 'AUTORIZACAO') THEN 'AUTORIZADO'
      END AS situacao_prioritaria
      FROM logistica_mdfe_eventos ev
      WHERE ev.empresa_id = m.empresa_id
        AND ev.excluido = FALSE
        AND (ev.mdfe_id = m.id OR (ev.chave_acesso IS NOT NULL AND ev.chave_acesso = m.chave_acesso))
    ) ev_status ON TRUE
    LEFT JOIN logistica_mdfe_notas mn ON mn.mdfe_id = m.id
    LEFT JOIN logistica_notas_fiscais nf ON nf.id = mn.nota_id
    WHERE m.id = $1
      AND m.empresa_id = $2
      AND m.excluido = FALSE
    GROUP BY m.id, ev_status.situacao_prioritaria`,
    [mdfeId, empresaId]
  );
  if (!mdfe) return null;

  const notas = await consultar(
    `SELECT mn.id AS vinculo_mdfe_id,
      nf.*,
      ${ufDestinoSql()} AS uf_destino,
      COALESCE(NULLIF(nf.cidade_local_entrega, ''), nf.municipio_cliente) AS cidade_destino,
      COALESCE(NULLIF(nf.codigo_municipio_local_entrega, ''), nf.codigo_municipio_cliente) AS codigo_municipio_destino,
      COALESCE(tn.nome_fantasia, tn.razao_social, nf.transportadora_nome) AS transportadora_exibicao,
      tn.documento AS transportadora_documento,
      c.id AS carga_id,
      c.numero_carga,
      c.descricao AS carga_descricao,
      c.data_carga,
      c.encerrada AS carga_encerrada
    FROM logistica_mdfe_notas mn
    INNER JOIN logistica_notas_fiscais nf ON nf.id = mn.nota_id
    LEFT JOIN transportadoras tn ON tn.id = nf.transportadora_id
    LEFT JOIN logistica_cargas_notas cn ON cn.nota_id = nf.id AND cn.excluido = FALSE
    LEFT JOIN logistica_cargas c ON c.id = cn.carga_id AND c.excluido = FALSE
    WHERE mn.mdfe_id = $1
      AND mn.ativo_operacional = TRUE
      AND mn.excluido = FALSE
      AND nf.excluido = FALSE
    ORDER BY nf.numero`,
    [mdfeId]
  );

  return { ...mdfe, notas };
}

export async function listarNotasComCargaMdfeLogistica(empresaId: number, filtros: FiltrosLogistica = {}) {
  const params: unknown[] = [empresaId];
  const where = ['nf.empresa_id = $1', 'nf.excluido = FALSE'];
  function add(condicao: string, valor: unknown) {
    params.push(valor);
    where.push(condicao.replace('?', `$${params.length}`));
  }

  if (texto(filtros.cliente)) add('nf.nome_cliente ILIKE ?', `%${texto(filtros.cliente)}%`);
  if (texto(filtros.cidade)) add(`COALESCE(NULLIF(nf.cidade_local_entrega, ''), nf.municipio_cliente) ILIKE ?`, `%${texto(filtros.cidade)}%`);
  if (texto(filtros.uf_destino)) add(`${ufDestinoSql()} = ?`, maiusculo(filtros.uf_destino).slice(0, 2));
  if (texto(filtros.nota)) add('nf.numero ILIKE ?', `%${texto(filtros.nota)}%`);
  if (texto(filtros.carga)) add('c.numero_carga::TEXT ILIKE ?', `%${texto(filtros.carga)}%`);
  if (texto(filtros.mdfe)) {
    const buscaMdfe = `%${texto(filtros.mdfe)}%`;
    params.push(buscaMdfe, buscaMdfe);
    where.push(`(md.numero ILIKE $${params.length - 1} OR md.chave_acesso ILIKE $${params.length})`);
  }
  if (texto(filtros.data_nota_inicial)) add('nf.data_emissao::DATE >= ?::DATE', texto(filtros.data_nota_inicial));
  if (texto(filtros.data_nota_final)) add('nf.data_emissao::DATE <= ?::DATE', texto(filtros.data_nota_final));
  if (texto(filtros.data_mdfe_inicial)) add('md.data_hora_emissao::DATE >= ?::DATE', texto(filtros.data_mdfe_inicial));
  if (texto(filtros.data_mdfe_final)) add('md.data_hora_emissao::DATE <= ?::DATE', texto(filtros.data_mdfe_final));
  if (texto(filtros.data_carga_inicial)) add('c.data_carga >= ?::DATE', texto(filtros.data_carga_inicial));
  if (texto(filtros.data_carga_final)) add('c.data_carga <= ?::DATE', texto(filtros.data_carga_final));

  where.push('(c.id IS NOT NULL OR md.id IS NOT NULL)');

  return consultar(
    `SELECT DISTINCT ON (nf.id, COALESCE(c.id, 0), COALESCE(md.id, 0))
      nf.id AS nota_id,
      nf.numero,
      nf.serie,
      nf.chave_acesso,
      nf.nome_cliente,
      nf.documento_cliente,
      nf.data_emissao,
      nf.valor_total,
      nf.peso_total,
      nf.quantidade_volumes,
      nf.transportadora_nome,
      COALESCE(tn.nome_fantasia, tn.razao_social, nf.transportadora_nome) AS transportadora_exibicao,
      tn.documento AS transportadora_documento,
      ${sqlEdisNota('nf')} AS edis_nota,
      ${ufDestinoSql()} AS uf_destino,
      COALESCE(NULLIF(nf.cidade_local_entrega, ''), nf.municipio_cliente) AS cidade_destino,
      c.id AS carga_id,
      c.numero_carga,
      c.descricao AS carga_descricao,
      c.data_carga,
      c.encerrada AS carga_encerrada,
      ${sqlEdisCarga('c')} AS edis_carga,
      md.id AS mdfe_id,
      md.numero AS numero_mdfe,
      md.serie AS serie_mdfe,
      md.chave_acesso AS chave_acesso_mdfe,
      COALESCE(md_ev_status.situacao_prioritaria, md.situacao_mdfe) AS situacao_mdfe,
      COALESCE(md_ev_status.situacao_prioritaria, md.status_transmissao) AS status_transmissao,
      COALESCE(md_ev_status.situacao_prioritaria, md.situacao) AS situacao,
      md.ambiente_transmissao,
      md.data_hora_emissao AS data_hora_emissao_mdfe,
      md.uf_carregamento,
      md.uf_descarga,
      md.placa_veiculo,
      md.motorista
    FROM logistica_notas_fiscais nf
    LEFT JOIN transportadoras tn ON tn.id = nf.transportadora_id
    LEFT JOIN logistica_cargas_notas cn ON cn.nota_id = nf.id AND cn.excluido = FALSE
    LEFT JOIN logistica_cargas c ON c.id = cn.carga_id AND c.excluido = FALSE
    LEFT JOIN logistica_mdfe_notas mn ON mn.nota_id = nf.id AND mn.ativo_operacional = TRUE AND mn.excluido = FALSE
    LEFT JOIN logistica_mdfes md ON md.id = mn.mdfe_id AND md.excluido = FALSE
    LEFT JOIN LATERAL (
      SELECT CASE
        WHEN BOOL_OR(UPPER(ev.tipo_evento) = 'ENCERRAMENTO') THEN 'ENCERRADO'
        WHEN BOOL_OR(UPPER(ev.tipo_evento) = 'CANCELAMENTO') THEN 'CANCELADO'
        WHEN BOOL_OR(UPPER(ev.tipo_evento) = 'PASSAGEM') THEN 'PASSOU_FISCALIZACAO'
        WHEN BOOL_OR(UPPER(ev.tipo_evento) = 'AUTORIZACAO') THEN 'AUTORIZADO'
      END AS situacao_prioritaria
      FROM logistica_mdfe_eventos ev
      WHERE ev.empresa_id = md.empresa_id
        AND ev.excluido = FALSE
        AND (ev.mdfe_id = md.id OR (ev.chave_acesso IS NOT NULL AND ev.chave_acesso = md.chave_acesso))
    ) md_ev_status ON TRUE
    WHERE ${where.join(' AND ')}
    ORDER BY nf.id, COALESCE(c.id, 0), COALESCE(md.id, 0), nf.data_emissao DESC NULLS LAST, nf.numero DESC`,
    params
  );
}

export async function listarPercursosUfLogistica(empresaId: number) {
  return consultar(
    `SELECT *
    FROM logistica_percursos_uf
    WHERE empresa_id = $1
      AND excluido = FALSE
    ORDER BY uf_destino, ordem, uf_percurso`,
    [empresaId]
  );
}

export async function listarConfiguracoesLogistica(empresaId: number): Promise<Record<string, unknown>> {
  const modulo = await consultarUm<{ id: number }>(`SELECT id FROM modulos WHERE codigo = 'LOGISTICA'`);
  if (!modulo) return { QUANTIDADE_DIAS_EMISSAO_MDFE: '30', CARGA_SOMENTE_NOTAS_CONFERIDAS: 'SIM' };
  const config = await consultarUm<{ valor: Record<string, unknown> }>(
    `SELECT valor
    FROM logistica_configuracoes
    WHERE empresa_id = $1
      AND modulo_id = $2
      AND chave = 'LOGISTICA_GERAL'`,
    [empresaId, modulo.id]
  );
  return {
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
    MDFE_WS_RECEPCAO_PRODUCAO: 'https://mdfe.svrs.rs.gov.br/ws/MDFeRecepcaoSinc/MDFeRecepcaoSinc.asmx',
    ...(config?.valor ?? {})
  };
}

export async function salvarConfiguracoesLogistica(empresaId: number, dados: Record<string, unknown>, usuarioId: number) {
  const modulo = await consultarUm<{ id: number }>(`SELECT id FROM modulos WHERE codigo = 'LOGISTICA'`);
  if (!modulo) throw new Error('Modulo Logistica nao encontrado.');
  const dias = Number(dados.QUANTIDADE_DIAS_EMISSAO_MDFE ?? 30);
  const transmissao = maiusculo(dados.TRANSMISSAO_MDFE || 'NAO');
  const valor = {
    ...dados,
    CARGA_SOMENTE_NOTAS_CONFERIDAS: maiusculo(dados.CARGA_SOMENTE_NOTAS_CONFERIDAS ?? 'SIM') === 'NAO' ? 'NAO' : 'SIM',
    QUANTIDADE_DIAS_EMISSAO_MDFE: String(Number.isFinite(dias) && dias >= 0 ? Math.trunc(dias) : 30),
    TRANSMISSAO_MDFE: ['NAO', 'HOMOLOGACAO', 'PRODUCAO'].includes(transmissao) ? transmissao : 'NAO',
    SERIE_MDFE: texto(dados.SERIE_MDFE || '1') || '1',
    MDFE_UF_AUTORIZADORA: maiusculo(dados.MDFE_UF_AUTORIZADORA || 'RS').slice(0, 2),
    MDFE_IE_EMITENTE: texto(dados.MDFE_IE_EMITENTE),
    MDFE_UF_CARREGAMENTO: maiusculo(dados.MDFE_UF_CARREGAMENTO).slice(0, 2),
    MDFE_CODIGO_MUNICIPIO_CARREGAMENTO: somenteDigitos(dados.MDFE_CODIGO_MUNICIPIO_CARREGAMENTO),
    MDFE_MUNICIPIO_CARREGAMENTO: texto(dados.MDFE_MUNICIPIO_CARREGAMENTO),
    MDFE_EMITENTE_CNPJ: somenteDigitos(dados.MDFE_EMITENTE_CNPJ),
    MDFE_EMITENTE_RAZAO_SOCIAL: texto(dados.MDFE_EMITENTE_RAZAO_SOCIAL),
    MDFE_EMITENTE_NOME_FANTASIA: texto(dados.MDFE_EMITENTE_NOME_FANTASIA),
    MDFE_EMITENTE_LOGRADOURO: texto(dados.MDFE_EMITENTE_LOGRADOURO),
    MDFE_EMITENTE_NUMERO: texto(dados.MDFE_EMITENTE_NUMERO),
    MDFE_EMITENTE_COMPLEMENTO: texto(dados.MDFE_EMITENTE_COMPLEMENTO),
    MDFE_EMITENTE_BAIRRO: texto(dados.MDFE_EMITENTE_BAIRRO),
    MDFE_EMITENTE_CODIGO_MUNICIPIO: somenteDigitos(dados.MDFE_EMITENTE_CODIGO_MUNICIPIO),
    MDFE_EMITENTE_MUNICIPIO: texto(dados.MDFE_EMITENTE_MUNICIPIO),
    MDFE_EMITENTE_UF: maiusculo(dados.MDFE_EMITENTE_UF).slice(0, 2),
    MDFE_EMITENTE_CEP: somenteDigitos(dados.MDFE_EMITENTE_CEP),
    MDFE_EMITENTE_TELEFONE: somenteDigitos(dados.MDFE_EMITENTE_TELEFONE),
    MDFE_TIPO_EMITENTE: texto(dados.MDFE_TIPO_EMITENTE || '2'),
    MDFE_MODAL: texto(dados.MDFE_MODAL || '1'),
    MDFE_TIPO_TRANSPORTADOR: ['1', '2', '3'].includes(texto(dados.MDFE_TIPO_TRANSPORTADOR)) ? texto(dados.MDFE_TIPO_TRANSPORTADOR) : '',
    MDFE_TIPO_CARGA: texto(dados.MDFE_TIPO_CARGA || '05'),
    MDFE_PRODUTO_PREDOMINANTE: texto(dados.MDFE_PRODUTO_PREDOMINANTE || 'MERCADORIAS'),
    MDFE_RESPONSAVEL_SEGURO: texto(dados.MDFE_RESPONSAVEL_SEGURO || '1'),
    MDFE_SEGURADORA_NOME: texto(dados.MDFE_SEGURADORA_NOME),
    MDFE_SEGURADORA_CNPJ: somenteDigitos(dados.MDFE_SEGURADORA_CNPJ),
    MDFE_NUMERO_APOLICE: texto(dados.MDFE_NUMERO_APOLICE),
    MDFE_CERTIFICADO_A1_CAMINHO: texto(dados.MDFE_CERTIFICADO_A1_CAMINHO),
    MDFE_CERTIFICADO_A1_NOME: texto(dados.MDFE_CERTIFICADO_A1_NOME),
    MDFE_CERTIFICADO_A1_BASE64: texto(dados.MDFE_CERTIFICADO_A1_BASE64),
    MDFE_CERTIFICADO_A1_SENHA: texto(dados.MDFE_CERTIFICADO_A1_SENHA),
    MDFE_WS_RECEPCAO_HOMOLOGACAO: texto(dados.MDFE_WS_RECEPCAO_HOMOLOGACAO),
    MDFE_WS_RECEPCAO_PRODUCAO: texto(dados.MDFE_WS_RECEPCAO_PRODUCAO)
  };
  return consultarUm(
    `INSERT INTO logistica_configuracoes (empresa_id, modulo_id, chave, valor, sensivel, alterado_por_usuario_id)
    VALUES ($1, $2, 'LOGISTICA_GERAL', $3::JSONB, FALSE, $4)
    ON CONFLICT (empresa_id, modulo_id, chave) DO UPDATE SET
      valor = EXCLUDED.valor,
      alterado_em = NOW(),
      alterado_por_usuario_id = $4
    RETURNING valor`,
    [empresaId, modulo.id, JSON.stringify(valor), usuarioId]
  );
}

export async function salvarPercursoUfLogistica(empresaId: number, usuarioId: number, dados: FiltrosLogistica) {
  return consultarUm(
    `INSERT INTO logistica_percursos_uf (
      id, empresa_id, uf_destino, uf_percurso, ordem, gera_mdfe, ativo, criado_por_usuario_id
    )
    VALUES (COALESCE($1::BIGINT, NEXTVAL('logistica_percursos_uf_id_seq')), $2, $3, $4, $5, COALESCE($6, TRUE), COALESCE($7, TRUE), $8)
    ON CONFLICT (id) DO UPDATE SET
      uf_destino = EXCLUDED.uf_destino,
      uf_percurso = EXCLUDED.uf_percurso,
      ordem = EXCLUDED.ordem,
      gera_mdfe = EXCLUDED.gera_mdfe,
      ativo = EXCLUDED.ativo,
      alterado_em = NOW(),
      alterado_por_usuario_id = $8
    RETURNING *`,
    [
      numero(dados.id),
      empresaId,
      maiusculo(dados.uf_destino).slice(0, 2),
      maiusculo(dados.uf_percurso).slice(0, 2),
      Number(dados.ordem ?? 1),
      dados.gera_mdfe ?? true,
      dados.ativo ?? true,
      usuarioId
    ]
  );
}

export async function excluirPercursoUfLogistica(id: number, usuarioId: number) {
  return consultarUm(
    `UPDATE logistica_percursos_uf
    SET excluido = TRUE,
      excluido_em = NOW(),
      excluido_por_usuario_id = $2,
      ativo = FALSE
    WHERE id = $1
    RETURNING id`,
    [id, usuarioId]
  );
}

export async function listarCargasLogistica(empresaId: number, filtros: FiltrosLogistica = {}) {
  const params: unknown[] = [empresaId];
  const where = ['c.empresa_id = $1', 'c.excluido = FALSE'];
  function add(condicao: string, valor: unknown) {
    params.push(valor);
    where.push(condicao.replace('?', `$${params.length}`));
  }
  if (texto(filtros.busca)) {
    const busca = `%${texto(filtros.busca)}%`;
    params.push(busca, busca, busca);
    where.push(`(c.numero_carga::TEXT ILIKE $${params.length - 2} OR v.placa ILIKE $${params.length - 1} OR m.nome ILIKE $${params.length})`);
  }
  if (texto(filtros.numero_carga)) add('c.numero_carga::TEXT ILIKE ?', `%${texto(filtros.numero_carga)}%`);
  if (texto(filtros.status)) add('c.status_consolidado ILIKE ?', `%${texto(filtros.status)}%`);
  if (texto(filtros.placa)) add('v.placa ILIKE ?', `%${texto(filtros.placa)}%`);
  if (texto(filtros.motorista)) add('m.nome ILIKE ?', `%${texto(filtros.motorista)}%`);
  if (texto(filtros.data_carga)) add('c.data_carga = ?::DATE', texto(filtros.data_carga));
  if (texto(filtros.data_carga_inicial)) add('c.data_carga >= ?::DATE', texto(filtros.data_carga_inicial));
  if (texto(filtros.data_carga_final)) add('c.data_carga <= ?::DATE', texto(filtros.data_carga_final));
  if (filtros.encerrada !== undefined && filtros.encerrada !== '') add('c.encerrada = ?', filtros.encerrada === true || String(filtros.encerrada).toLowerCase() === 'true');
  if (texto(filtros.nota)) add(`EXISTS (SELECT 1 FROM logistica_cargas_notas cn2 INNER JOIN logistica_notas_fiscais nf2 ON nf2.id = cn2.nota_id WHERE cn2.carga_id = c.id AND cn2.excluido = FALSE AND nf2.numero ILIKE ?)`, `%${texto(filtros.nota)}%`);

  return consultar(
    `SELECT c.*,
      v.placa,
      v.modelo AS veiculo_modelo,
      m.nome AS motorista_nome,
      COALESCE(NULLIF(SPLIT_PART(um.email, '@', 1), ''), um.nome) AS usuario_montagem,
      COALESCE(totais_notas.quantidade_notas, 0) AS quantidade_notas,
      COALESCE(totais_notas.valor_total, 0) AS valor_total,
      COALESCE(totais_notas.peso_total, 0) AS peso_total,
      COALESCE(totais_notas.cubagem_total, 0) AS cubagem_total,
      COALESCE(totais_notas.quantidade_volumes, 0) AS quantidade_volumes,
      ${sqlEdisCarga('c')} AS edis_carga,
      STRING_AGG(DISTINCT ${ufDestinoSql()}, ', ') FILTER (WHERE cn.excluido = FALSE AND cn.bloqueada = FALSE) AS ufs_destino,
      COUNT(DISTINCT s.id) FILTER (WHERE s.excluido = FALSE AND ${sqlMdfeNaoCancelado('s')}
          AND UPPER(COALESCE(s.status_transmissao, s.situacao, '')) NOT IN ('CANCELADO', 'CANCELADA')) AS quantidade_solicitacoes,
      CASE
        WHEN COUNT(DISTINCT s.id) FILTER (WHERE s.excluido = FALSE AND ${sqlMdfeNaoCancelado('s')} AND UPPER(COALESCE(s.status_transmissao, s.situacao, '')) IN ('REJEITADO', 'ERRO_TRANSMISSAO')) > 0 THEN 'MDF-e com rejeicao'
        WHEN COUNT(DISTINCT s.id) FILTER (WHERE s.excluido = FALSE AND ${sqlMdfeNaoCancelado('s')} AND UPPER(COALESCE(s.status_transmissao, s.situacao, '')) NOT IN ('AUTORIZADO', 'ENCERRADO', 'CANCELADO', 'CANCELADA')) > 0 THEN 'MDF-e pendente'
        WHEN COUNT(DISTINCT s.id) FILTER (WHERE s.excluido = FALSE AND ${sqlMdfeNaoCancelado('s')} AND UPPER(COALESCE(s.status_transmissao, s.situacao, '')) IN ('AUTORIZADO', 'ENCERRADO')) > 0 THEN 'MDF-e transmitido'
        ELSE 'MDF-e - Aguardando Emissao'
      END AS status_mdfe_operacional
    FROM logistica_cargas c
    LEFT JOIN frota_veiculos v ON v.id = c.veiculo_id
    LEFT JOIN frota_motoristas m ON m.id = c.motorista_id
    LEFT JOIN usuarios um ON um.id = COALESCE(c.usuario_responsavel_id, c.criado_por_usuario_id)
    LEFT JOIN LATERAL (
      SELECT COUNT(*) AS quantidade_notas,
        COALESCE(SUM(notas_unicas.valor_total), 0) AS valor_total,
        COALESCE(SUM(notas_unicas.peso_total), 0) AS peso_total,
        COALESCE(SUM(notas_unicas.cubagem_total), 0) AS cubagem_total,
        COALESCE(SUM(notas_unicas.quantidade_volumes), 0) AS quantidade_volumes
      FROM (
        SELECT DISTINCT ON (cn_total.nota_id)
          cn_total.nota_id,
          nf_total.valor_total,
          nf_total.peso_total,
          nf_total.cubagem_total,
          nf_total.quantidade_volumes
        FROM logistica_cargas_notas cn_total
        INNER JOIN logistica_notas_fiscais nf_total ON nf_total.id = cn_total.nota_id AND nf_total.excluido = FALSE
        WHERE cn_total.carga_id = c.id
          AND cn_total.excluido = FALSE
          AND cn_total.bloqueada = FALSE
        ORDER BY cn_total.nota_id, cn_total.id DESC
      ) notas_unicas
    ) totais_notas ON TRUE
    LEFT JOIN logistica_cargas_notas cn ON cn.carga_id = c.id
    LEFT JOIN logistica_notas_fiscais nf ON nf.id = cn.nota_id
    LEFT JOIN logistica_mdfes s ON s.excluido = FALSE AND (
      s.carga_id = c.id
      OR (
        s.carga_id IS NULL
        AND EXISTS (
          SELECT 1
          FROM logistica_mdfe_notas mn_s
          INNER JOIN logistica_cargas_notas cn_s ON cn_s.nota_id = mn_s.nota_id
          WHERE mn_s.mdfe_id = s.id
            AND mn_s.ativo_operacional = TRUE
            AND mn_s.excluido = FALSE
            AND cn_s.carga_id = c.id
            AND cn_s.excluido = FALSE
            AND COALESCE(cn_s.bloqueada, FALSE) = FALSE
        )
      )
    )
    WHERE ${where.join(' AND ')}
    GROUP BY c.id, v.id, m.id, um.id, totais_notas.quantidade_notas, totais_notas.valor_total, totais_notas.peso_total, totais_notas.cubagem_total, totais_notas.quantidade_volumes
    ORDER BY c.encerrada ASC, c.numero_carga DESC`,
    params
  );
}

export async function salvarCargaLogistica(empresaId: number, usuarioId: number, dados: FiltrosLogistica) {
  if(dados.carga_transportadora!==undefined&&typeof dados.carga_transportadora!=='boolean')throw new Error('Informe se a carga é da transportadora.');
  if(dados.id&&Object.keys(dados).every(k=>['id','carga_transportadora'].includes(k))&&typeof dados.carga_transportadora==='boolean'){
    const atual=await consultarUm(`UPDATE logistica_cargas SET carga_transportadora=$3,alterado_em=NOW(),alterado_por_usuario_id=$4 WHERE id=$1 AND empresa_id=$2 AND NOT excluido AND NOT encerrada RETURNING *`,[Number(dados.id),empresaId,dados.carga_transportadora,usuarioId]);
    if(!atual)throw new Error('Carga não localizada ou já finalizada.');return atual;
  }
  const tipoTransportadora=numero(dados.tipo_veiculo_transportadora_id);
  if(dados.carga_transportadora===true){if(!tipoTransportadora)throw new Error('Selecione o Veículo Transportadora no cadastro da carga.');const tipo=await consultarUm('SELECT id FROM logistica_tipos_veiculo_transportadora WHERE empresa_id=$1 AND id=$2 AND ativo',[empresaId,tipoTransportadora]);if(!tipo)throw new Error('Veículo Transportadora não localizado nesta empresa.');}
  let motoristaId = dados.carga_transportadora===true?null:numero(dados.motorista_id);
  if (!motoristaId && dados.veiculo_id && dados.carga_transportadora!==true) {
    const veiculo = await consultarUm<{ motorista_id: number | null }>(
      `SELECT motorista_id FROM frota_veiculos WHERE id = $1`,
      [Number(dados.veiculo_id)]
    );
    motoristaId = veiculo?.motorista_id ?? null;
  }

  if (dados.id) {
    return consultarUm(
      `UPDATE logistica_cargas
      SET data_carga = COALESCE($3::DATE, data_carga),
        veiculo_id = $4,
        motorista_id = $5,
        descricao = $6,
        observacao = $7,
        previsao_saida = COALESCE($9::DATE, $3::DATE, previsao_saida, data_carga),
        carga_transportadora = COALESCE($10::BOOLEAN,carga_transportadora),
        tipo_veiculo_transportadora_id=CASE WHEN COALESCE($10::BOOLEAN,carga_transportadora) THEN COALESCE($11::BIGINT,tipo_veiculo_transportadora_id) ELSE NULL END,
        alterado_em = NOW(),
        alterado_por_usuario_id = $8
      WHERE id = $1
        AND empresa_id = $2
        AND excluido = FALSE
      RETURNING *`,
      [Number(dados.id), empresaId, texto(dados.data_carga) || null, dados.carga_transportadora===true?null:numero(dados.veiculo_id), motoristaId, texto(dados.descricao) || null, texto(dados.observacao) || null, usuarioId, texto(dados.previsao_saida) || null,dados.carga_transportadora??null,tipoTransportadora]
    );
  }

  return consultarUm(
    `INSERT INTO logistica_cargas (
      empresa_id, data_carga, previsao_saida, veiculo_id, motorista_id, descricao, observacao, usuario_responsavel_id, criado_por_usuario_id,carga_transportadora,tipo_veiculo_transportadora_id
    )
    VALUES ($1, COALESCE($2::DATE, CURRENT_DATE), COALESCE($8::DATE, $2::DATE, CURRENT_DATE), $3, $4, $5, $6, $7, $7,COALESCE($9::BOOLEAN,FALSE),CASE WHEN $9::BOOLEAN THEN $10::BIGINT ELSE NULL END)
    RETURNING *`,
    [empresaId, texto(dados.data_carga) || null, dados.carga_transportadora===true?null:numero(dados.veiculo_id), motoristaId, texto(dados.descricao) || null, texto(dados.observacao) || null, usuarioId, texto(dados.previsao_saida) || null,dados.carga_transportadora??false,tipoTransportadora]
  );
}

export async function excluirCargaLogistica(empresaId: number, cargaId: number, usuarioId: number) {
  const vinculadas = await consultarUm<{ total: string }>(
    `SELECT COUNT(*)::TEXT AS total
    FROM logistica_cargas_notas
    WHERE carga_id = $1
      AND excluido = FALSE`,
    [cargaId]
  );
  if (Number(vinculadas?.total ?? 0) > 0) {
    throw new Error('A carga possui notas vinculadas. Remova as notas antes de excluir.');
  }
  return consultarUm(
    `UPDATE logistica_cargas
    SET excluido = TRUE,
      excluido_em = NOW(),
      excluido_por_usuario_id = $3,
      status_consolidado = 'Excluida'
    WHERE id = $1
      AND empresa_id = $2
    RETURNING id`,
    [cargaId, empresaId, usuarioId]
  );
}

export function pendenciasDocumentosCarga(v:{carga_transportadora?:boolean;total_pendentes_edi?:string|number;ufs_pendentes_mdfe?:string|null}){
  if(v.carga_transportadora)return Number(v.total_pendentes_edi??0)>0?[`Gere o EDI das ${v.total_pendentes_edi} nota(s) pendentes antes de finalizar a carga da transportadora.`]:[];
  return v.ufs_pendentes_mdfe?[`Gere o MDF-e das UFs ${v.ufs_pendentes_mdfe} antes de finalizar a carga.`]:[];
}

async function listarPendenciasFinalizacaoCarga(empresaId: number, cargaId: number, tipoEsperado?:boolean) {
  const configuracoes = await listarConfiguracoesLogistica(empresaId);
  const diasLimite = Number(configuracoes.QUANTIDADE_DIAS_EMISSAO_MDFE ?? 30);
  const validacao = await consultarUm<{
    veiculo_id: number | null;
    motorista_id: number | null;
    total_notas: string;
    ufs_pendentes_mdfe: string | null;
    carga_transportadora:boolean;
    tipo_veiculo_transportadora_id:number|null;
    total_pendentes_edi:string;
  }>(
    `WITH notas AS (
      SELECT DISTINCT ${ufDestinoSql()} AS uf_destino, nf.id AS nota_id
      FROM logistica_cargas_notas cn
      INNER JOIN logistica_notas_fiscais nf ON nf.id = cn.nota_id
      WHERE cn.carga_id = $1
        AND cn.excluido = FALSE
        AND nf.excluido = FALSE
    ),
    notas_aptas_mdfe AS (
      SELECT n.*
      FROM notas n
      INNER JOIN logistica_cargas_notas cn ON cn.nota_id = n.nota_id AND cn.carga_id = $1 AND cn.excluido = FALSE
      INNER JOIN logistica_notas_fiscais nf ON nf.id = n.nota_id
      WHERE COALESCE(cn.bloqueada, FALSE) = FALSE
        AND UPPER(COALESCE(nf.serie, '')) NOT IN ('R', 'PV')
        AND (
          nf.data_emissao IS NULL
          OR nf.data_emissao::DATE >= (CURRENT_DATE - ($3::INT * INTERVAL '1 day'))::DATE
        )
    ),
    ufs_exigem_mdfe AS (
      SELECT DISTINCT n.uf_destino
      FROM notas_aptas_mdfe n
      INNER JOIN logistica_percursos_uf p
        ON p.empresa_id = $2
       AND p.uf_destino = n.uf_destino
       AND p.gera_mdfe = TRUE
       AND p.ativo = TRUE
       AND p.excluido = FALSE
    ),
    ufs_pendentes AS (
      SELECT u.uf_destino
      FROM ufs_exigem_mdfe u
      WHERE NOT EXISTS (
        SELECT 1
        FROM logistica_mdfes s
        WHERE s.carga_id = $1
          AND s.empresa_id = $2
          AND s.uf_destino = u.uf_destino
          AND s.excluido = FALSE
          AND ${sqlMdfeNaoCancelado('s')}
      )
    )
    SELECT c.veiculo_id,
      c.carga_transportadora,
      c.tipo_veiculo_transportadora_id,
      (SELECT COUNT(*)::TEXT FROM notas n WHERE NOT EXISTS(SELECT 1 FROM logistica_edi_notas en JOIN logistica_edis_transportadora e ON e.id=en.edi_id WHERE en.nota_id=n.nota_id AND en.carga_id=c.id AND en.ativo AND NOT en.excluido AND NOT e.excluido AND e.empresa_id=c.empresa_id)) AS total_pendentes_edi,
      c.motorista_id,
      (SELECT COUNT(*)::TEXT FROM notas) AS total_notas,
      (SELECT STRING_AGG(uf_destino, ', ' ORDER BY uf_destino) FROM ufs_pendentes) AS ufs_pendentes_mdfe
    FROM logistica_cargas c
    WHERE c.id = $1
      AND c.empresa_id = $2
      AND c.excluido = FALSE AND ($4::BOOLEAN IS NULL OR c.carga_transportadora=$4)`,
    [cargaId, empresaId, Number.isFinite(diasLimite) && diasLimite >= 0 ? Math.trunc(diasLimite) : 30,tipoEsperado??null]
  );
  if (!validacao) return ['Carga nao localizada.'];
  return [
    !validacao.carga_transportadora&&!validacao.veiculo_id ? 'Informe o veiculo antes de finalizar a carga.' : '',
    !validacao.carga_transportadora&&!validacao.motorista_id ? 'Informe o motorista antes de finalizar a carga.' : '',
    Number(validacao.total_notas ?? 0) <= 0 ? 'Bipe ao menos uma nota antes de finalizar a carga.' : '',
    validacao.carga_transportadora&&!validacao.tipo_veiculo_transportadora_id?'Selecione o tipo do veículo da transportadora antes de finalizar a carga.':'',
    ...pendenciasDocumentosCarga(validacao)
  ].filter(Boolean);
}

function avaliarAptidaoMdfeNota(nota: any, ufsElegiveis: Set<string>, diasLimite: number, hoje: Date) {
  const emissao = nota.data_emissao ? new Date(String(nota.data_emissao)) : null;
  const diasEmissao = emissao && !Number.isNaN(emissao.getTime()) ? Math.floor((hoje.getTime() - emissao.getTime()) / 86400000) : null;
  const serieNota = maiusculo(nota.serie);
  const romaneio = serieNota === 'R';
  const pedido = serieNota === 'PV';
  const detalheMdfeAtivo = [
    texto(nota.mdfe_ativo_numero) ? `MDF-e ${texto(nota.mdfe_ativo_numero)}` : '',
    texto(nota.mdfe_ativo_data) ? `gerado em ${dataBrCurta(nota.mdfe_ativo_data)}` : '',
    texto(nota.mdfe_ativo_motorista) ? `motorista ${texto(nota.mdfe_ativo_motorista)}` : '',
    texto(nota.mdfe_ativo_veiculo) ? `veiculo ${texto(nota.mdfe_ativo_veiculo)}` : ''
  ].filter(Boolean).join(' - ');
  const motivos = [
    romaneio ? 'Romaneio e nao emite MDF-e.' : '',
    pedido ? 'Pedido e nao emite MDF-e.' : '',
    diasEmissao !== null && diasEmissao > diasLimite ? `Fora do limite de ${diasLimite} dia(s) para emissao do MDF-e.` : '',
    Boolean(nota.possui_mdfe_ativo) ? `Nota ja possui MDF-e ativo vinculado${detalheMdfeAtivo ? `: ${detalheMdfeAtivo}.` : '.'}` : '',
    !notaFiscalAutorizada(nota) ? 'Nota ainda nao esta autorizada.' : ''
  ].filter(Boolean);
  const apta = motivos.length === 0;
  return { ...nota, marcada: apta, apta, apta_mdfe: apta, romaneio, pedido, tipo_impedimento_mdfe: romaneio ? 'ROMANEIO' : pedido ? 'PEDIDO' : '', dias_emissao: diasEmissao, motivo_impedimento_mdfe: motivos.join(' ') };
}

export async function obterCargaLogistica(empresaId: number, cargaId: number) {
  const carga = await consultarUm(
    `SELECT c.*,
      v.placa,
      v.modelo AS veiculo_modelo,
      v.rntrc,
      v.tipo_rodado_mdfe,
      v.tipo_carroceria_mdfe,
      v.uf_licenciamento_mdfe,
      v.tara_kg_mdfe,
      v.capacidade_kg_mdfe,
      v.capacidade_m3_mdfe,
      m.nome AS motorista_nome,
      m.cpf AS motorista_cpf
    FROM logistica_cargas c
    LEFT JOIN frota_veiculos v ON v.id = c.veiculo_id
    LEFT JOIN frota_motoristas m ON m.id = c.motorista_id
    WHERE c.id = $1
      AND c.empresa_id = $2
      AND c.excluido = FALSE`,
    [cargaId, empresaId]
  );
  if (!carga) return null;

  const notas = await consultar(
    `SELECT cn.id AS vinculo_id,
      cn.nota_id,
      cn.status_logistico,
      cn.motivo_impedimento,
      cn.bloqueada,
      nf.*,
      ${ufDestinoSql()} AS uf_destino,
      COALESCE(NULLIF(nf.cidade_local_entrega, ''), nf.municipio_cliente) AS cidade_destino,
      COALESCE(NULLIF(nf.codigo_municipio_local_entrega, ''), nf.codigo_municipio_cliente) AS codigo_municipio_destino,
      COALESCE(tn.nome_fantasia, tn.razao_social, nf.transportadora_nome) AS transportadora_exibicao,
      tn.documento AS transportadora_documento,
      ${sqlEdisNota('nf')} AS edis_nota,
      mdfe_ativo.id IS NOT NULL AS possui_mdfe_ativo,
      mdfe_ativo.numero AS mdfe_ativo_numero,
      mdfe_ativo.data_emissao AS mdfe_ativo_data,
      mdfe_ativo.motorista AS mdfe_ativo_motorista,
      mdfe_ativo.veiculo AS mdfe_ativo_veiculo
    FROM logistica_cargas_notas cn
    INNER JOIN logistica_notas_fiscais nf ON nf.id = cn.nota_id
    LEFT JOIN transportadoras tn ON tn.id = nf.transportadora_id
    LEFT JOIN LATERAL (
      SELECT *
      FROM (
        SELECT md.id,
          md.numero AS numero,
          md.data_hora_emissao AS data_emissao,
          md.motorista AS motorista,
          md.placa_veiculo AS veiculo
        FROM logistica_mdfe_notas mn
        INNER JOIN logistica_mdfes md ON md.id = mn.mdfe_id
        WHERE mn.nota_id = nf.id
          AND mn.ativo_operacional = TRUE
          AND mn.excluido = FALSE
          AND md.excluido = FALSE
          AND ${sqlMdfeNaoCancelado('md')}
          AND UPPER(COALESCE(md.situacao_mdfe, 'AUTORIZADO')) NOT IN ('CANCELADO', 'CANCELADA', 'ENCERRADO', 'ENCERRADA')
        UNION ALL
        SELECT s.id,
          s.numero_mdfe AS numero,
          s.criado_em AS data_emissao,
          fm.nome AS motorista,
          fv.placa AS veiculo
        FROM logistica_mdfes s
        INNER JOIN logistica_cargas c2 ON c2.id = s.carga_id
        LEFT JOIN frota_veiculos fv ON fv.id = c2.veiculo_id
        LEFT JOIN frota_motoristas fm ON fm.id = c2.motorista_id
        WHERE s.empresa_id = nf.empresa_id
          AND s.carga_id = cn.carga_id
          AND s.excluido = FALSE
          AND ${sqlMdfeNaoCancelado('s')}
          AND UPPER(COALESCE(s.status_transmissao, s.situacao, '')) NOT IN ('CANCELADO', 'CANCELADA', 'ENCERRADO', 'ENCERRADA')
          AND EXISTS (
            SELECT 1
            FROM jsonb_array_elements(COALESCE(s.notas_selecionadas, '[]'::JSONB)) item
            WHERE COALESCE(item->>'id', item->>'nota_id') = nf.id::TEXT
          )
      ) dados_mdfe
      ORDER BY data_emissao DESC NULLS LAST
      LIMIT 1
    ) mdfe_ativo ON TRUE
    WHERE cn.carga_id = $1
      AND cn.excluido = FALSE
    ORDER BY nf.numero`,
    [cargaId]
  );

  const solicitacoes = await consultar(
    `SELECT DISTINCT s.*
    FROM logistica_mdfes s
    LEFT JOIN logistica_mdfe_notas mn
      ON mn.mdfe_id = s.id
     AND mn.ativo_operacional = TRUE
     AND mn.excluido = FALSE
    LEFT JOIN logistica_cargas_notas cn
      ON cn.nota_id = mn.nota_id
     AND cn.excluido = FALSE
     AND COALESCE(cn.bloqueada, FALSE) = FALSE
    WHERE s.excluido = FALSE
      AND s.empresa_id = $2
      AND (s.carga_id = $1 OR (s.carga_id IS NULL AND cn.carga_id = $1))
    ORDER BY s.criado_em DESC`,
    [cargaId, empresaId]
  );

  const pendenciasFinalizacao = await listarPendenciasFinalizacaoCarga(empresaId, cargaId);
  const configuracoes = await listarConfiguracoesLogistica(empresaId);
  const diasLimite = Number(configuracoes.QUANTIDADE_DIAS_EMISSAO_MDFE ?? 30);
  const hoje = new Date();
  const ufsGeramMdfe = await consultar<{ uf_destino: string }>(
    `SELECT DISTINCT uf_destino
    FROM logistica_percursos_uf
    WHERE empresa_id = $1
      AND gera_mdfe = TRUE
      AND ativo = TRUE
      AND excluido = FALSE`,
    [empresaId]
  );
  const ufsElegiveis = new Set(ufsGeramMdfe.map((linha) => maiusculo(linha.uf_destino)));
  const notasComAptidaoMdfe = notas.map((nota: any) => avaliarAptidaoMdfeNota(nota, ufsElegiveis, diasLimite, hoje));
  const notasElegiveisMdfe = notasComAptidaoMdfe.filter((nota: any) => nota.apta_mdfe);

  return {
    ...carga,
    notas: notasComAptidaoMdfe,
    solicitacoes,
    pendencias_finalizacao: pendenciasFinalizacao,
    pode_finalizar: pendenciasFinalizacao.length === 0,
    quantidade_notas_elegiveis_mdfe: notasElegiveisMdfe.length
  };
}

export async function adicionarNotaCargaLogistica(empresaId: number, cargaId: number, chaveAcesso: string, usuarioId: number, opcoes: FiltrosLogistica = {}) {
  const nota = await consultarUm(
    `SELECT *,
      ${ufDestinoSql()} AS uf_destino,
      COALESCE(NULLIF(cidade_local_entrega, ''), municipio_cliente) AS cidade_destino,
      COALESCE(NULLIF(codigo_municipio_local_entrega, ''), codigo_municipio_cliente) AS codigo_municipio_destino
    FROM logistica_notas_fiscais nf
    WHERE empresa_id = $1
      AND excluido = FALSE
      AND (chave_acesso = $2 OR numero = $2)
    LIMIT 1`,
    [empresaId, texto(chaveAcesso)]
  );
  if (!nota) {
    throw new Error('Nota fiscal nao localizada na base da Logistica.');
  }

  const vinculoExistente = await consultarUm<any>(
    `SELECT id, bloqueada, excluido
    FROM logistica_cargas_notas
    WHERE carga_id = $1
      AND nota_id = $2
    LIMIT 1`,
    [cargaId, (nota as any).id]
  );
  if (vinculoExistente && !vinculoExistente.bloqueada && !vinculoExistente.excluido) {
    throw new Error(`Nota ${texto((nota as any).numero) || texto(chaveAcesso)} ja esta bipada nesta carga.`);
  }

  const situacaoNota = maiusculo((nota as any).situacao_documento);
  if (situacaoNota.includes('CANCEL')) {
    throw new Error('Nota fiscal cancelada. Nao e permitido bipar nota cancelada na carga.');
  }
  if (situacaoNota.includes('PEND') || !notaFiscalAutorizada(nota)) {
    throw new Error('Nota fiscal pendente. Autorize a NF-e antes de bipar na carga.');
  }

  const parametrosCarga = await listarConfiguracoesLogistica(empresaId);
  if (parametrosCarga.CARGA_SOMENTE_NOTAS_CONFERIDAS !== 'NAO') await validarConferenciaCarga(empresaId, nota as Record<string, any>);

  const outraCarga = await consultarUm(
    `SELECT c.numero_carga,
      c.descricao,
      c.data_carga,
      v.placa,
      m.nome AS motorista_nome
    FROM logistica_cargas_notas cn
    INNER JOIN logistica_cargas c ON c.id = cn.carga_id
    LEFT JOIN frota_veiculos v ON v.id = c.veiculo_id
    LEFT JOIN frota_motoristas m ON m.id = c.motorista_id
    WHERE cn.nota_id = $1
      AND cn.carga_id <> $2
      AND cn.excluido = FALSE
      AND cn.bloqueada = FALSE
    LIMIT 1`,
    [(nota as any).id, cargaId]
  );
  if (false && outraCarga && !opcoes.confirmar_outra_carga) {
    const detalhesCarga = [
      `Carga ${(outraCarga as any).numero_carga}`,
      texto((outraCarga as any).descricao),
      (outraCarga as any).data_carga ? `data ${dataBrCurta((outraCarga as any).data_carga)}` : '',
      texto((outraCarga as any).placa) ? `veiculo ${texto((outraCarga as any).placa)}` : '',
      texto((outraCarga as any).motorista_nome) ? `motorista ${texto((outraCarga as any).motorista_nome)}` : ''
    ].filter(Boolean).join(' - ');
    throw new Error(`A nota ja esta vinculada em outra carga: ${detalhesCarga}.`);
  }

  const mdfeAtivo = await consultarUm(
    `SELECT s.id,
      s.numero_mdfe,
      s.serie_mdfe,
      s.uf_destino,
      s.status_transmissao,
      s.criado_em,
      c.numero_carga,
      c.descricao,
      v.placa,
      m.nome AS motorista_nome
    FROM logistica_mdfes s
    LEFT JOIN logistica_cargas c ON c.id = s.carga_id
    LEFT JOIN frota_veiculos v ON v.id = c.veiculo_id
    LEFT JOIN frota_motoristas m ON m.id = c.motorista_id
    WHERE s.empresa_id = $1
      AND s.carga_id <> $3
      AND s.excluido = FALSE
      AND ${sqlMdfeNaoCancelado('s')}
          AND UPPER(COALESCE(s.status_transmissao, s.situacao, '')) NOT IN ('CANCELADO', 'CANCELADA', 'ENCERRADO', 'ENCERRADA')
      AND EXISTS (
        SELECT 1
        FROM jsonb_array_elements(COALESCE(s.notas_selecionadas, '[]'::JSONB)) nota
        WHERE COALESCE(nota->>'id', nota->>'nota_id') = $2::TEXT
      )
    ORDER BY s.id DESC
    LIMIT 1`,
    [empresaId, String((nota as any).id), cargaId]
  );
  if (mdfeAtivo && !opcoes.confirmar_mdfe_ativo) {
    const detalhesMdfe = [
      `MDF-e ${texto((mdfeAtivo as any).numero_mdfe) || `ID ${(mdfeAtivo as any).id}`}`,
      texto((mdfeAtivo as any).uf_destino) ? `UF ${texto((mdfeAtivo as any).uf_destino)}` : '',
      (mdfeAtivo as any).criado_em ? `gerado em ${dataBrCurta((mdfeAtivo as any).criado_em)}` : '',
      texto((mdfeAtivo as any).placa) ? `veiculo ${texto((mdfeAtivo as any).placa)}` : '',
      texto((mdfeAtivo as any).motorista_nome) ? `motorista ${texto((mdfeAtivo as any).motorista_nome)}` : ''
    ].filter(Boolean).join(' - ');
    throw new Error(`A nota ja possui manifesto ativo: ${detalhesMdfe}. Cancele o MDF-e anterior antes de alterar a carga.`);
  }

  const mdfeUfCarga = await consultar<any>(
    `SELECT id, numero_mdfe, uf_destino, status_transmissao, criado_em
    FROM logistica_mdfes s
    WHERE empresa_id = $1
      AND carga_id = $2
      AND uf_destino = $3
      AND excluido = FALSE
      AND ${sqlMdfeNaoCancelado('s')}
      AND UPPER(COALESCE(status_transmissao, situacao, '')) NOT IN ('CANCELADO', 'CANCELADA', 'ENCERRADO', 'ENCERRADA')
    ORDER BY id DESC`,
    [empresaId, cargaId, texto((nota as any).uf_destino)]
  );
  if (mdfeUfCarga.length && !opcoes.cancelar_mdfe_existente) {
    const lista = mdfeUfCarga.map((item) => `MDF-e ${texto(item.numero_mdfe) || `ID ${item.id}`} da UF ${texto(item.uf_destino)}`).join(', ');
    throw new Error(`CONFIRMAR_CANCELAMENTO_MDFE::Ja existe ${lista} nesta carga. Para adicionar nota desta UF, confirme o cancelamento do MDF-e anterior.`);
  }
  if (mdfeUfCarga.length && opcoes.cancelar_mdfe_existente) {
    for (const mdfe of mdfeUfCarga) {
      await cancelarSolicitacaoMdfeLogistica(empresaId, Number(mdfe.id), usuarioId, 'Cancelamento para alteracao de notas da carga.');
    }
  }

  const registro = await consultarUm(
    `INSERT INTO logistica_cargas_notas (
      carga_id, nota_id, status_logistico, confirmado_outra_carga, confirmado_mdfe_ativo, criado_por_usuario_id
    )
    VALUES ($1, $2, 'Adicionada a carga', COALESCE($3, FALSE), COALESCE($4, FALSE), $5)
    RETURNING *`,
    [cargaId, (nota as any).id, opcoes.confirmar_outra_carga ?? false, opcoes.confirmar_mdfe_ativo ?? false, usuarioId]
  );

  return { registro, nota };
}

export async function removerNotaCargaLogistica(cargaId: number, notaId: number, usuarioId: number, opcoes: FiltrosLogistica = {}) {
  const mdfesDaNota = await consultar<any>(
    `SELECT s.id, s.empresa_id, s.numero_mdfe, s.uf_destino, s.status_transmissao
    FROM logistica_mdfes s
    WHERE s.carga_id = $1
      AND s.excluido = FALSE
      AND ${sqlMdfeNaoCancelado('s')}
          AND UPPER(COALESCE(s.status_transmissao, s.situacao, '')) NOT IN ('CANCELADO', 'CANCELADA')
      AND EXISTS (
        SELECT 1
        FROM jsonb_array_elements(COALESCE(s.notas_selecionadas, '[]'::JSONB)) item
        WHERE COALESCE(item->>'id', item->>'nota_id') = $2::TEXT
      )
    ORDER BY s.id DESC`,
    [cargaId, String(notaId)]
  );
  if (mdfesDaNota.length && !opcoes.cancelar_mdfe_existente) {
    const lista = mdfesDaNota.map((item) => `MDF-e ${texto(item.numero_mdfe) || `ID ${item.id}`} da UF ${texto(item.uf_destino)}`).join(', ');
    throw new Error(`CONFIRMAR_CANCELAMENTO_MDFE::A nota esta vinculada ao ${lista}. Para remover a nota, confirme o cancelamento do MDF-e anterior.`);
  }
  if (mdfesDaNota.length && opcoes.cancelar_mdfe_existente) {
    for (const mdfe of mdfesDaNota) {
      await cancelarSolicitacaoMdfeLogistica(Number(mdfe.empresa_id), Number(mdfe.id), usuarioId, 'Cancelamento para remocao de nota da carga.');
    }
  }
  return consultarUm(
    `UPDATE logistica_cargas_notas
    SET status_logistico = 'Removida da carga',
      motivo_impedimento = 'Nota removida logicamente da carga.',
      bloqueada = TRUE,
      confirmado_outra_carga = FALSE,
      confirmado_mdfe_ativo = FALSE,
      alterado_em = NOW(),
      alterado_por_usuario_id = $3
    WHERE carga_id = $1
      AND nota_id = $2
      AND bloqueada = FALSE
    RETURNING id`,
    [cargaId, notaId, usuarioId]
  );
}

export async function prepararGeracaoMdfeLogistica(empresaId: number, cargaId: number) {
  const carga = await obterCargaLogistica(empresaId, cargaId);
  const configuracoes = await listarConfiguracoesLogistica(empresaId);
  const diasLimite = Number(configuracoes.QUANTIDADE_DIAS_EMISSAO_MDFE ?? 30);
  const hoje = new Date();
  const ufsGeramMdfe = await consultar<{ uf_destino: string }>(
    `SELECT DISTINCT uf_destino
    FROM logistica_percursos_uf
    WHERE empresa_id = $1
      AND gera_mdfe = TRUE
      AND ativo = TRUE
      AND excluido = FALSE`,
    [empresaId]
  );
  const ufsElegiveis = new Set(ufsGeramMdfe.map((linha) => maiusculo(linha.uf_destino)));
  const grupos = (carga?.notas ?? []).reduce<Record<string, any>>((acc, nota: any) => {
    const uf = texto(nota.uf_destino) || 'SEM_UF';
    acc[uf] = acc[uf] ?? { uf_destino: uf, notas: [], quantidade_aptas: 0, quantidade_bloqueadas: 0 };
    const notaAvaliada = avaliarAptidaoMdfeNota(nota, ufsElegiveis, diasLimite, hoje);
    acc[uf].notas.push(notaAvaliada);
    if (notaAvaliada.apta) acc[uf].quantidade_aptas += 1;
    else acc[uf].quantidade_bloqueadas += 1;
    return acc;
  }, {});
  return { carga_id: cargaId, quantidade_dias_emissao_mdfe: diasLimite, grupos: Object.values(grupos).filter((grupo: any) => grupo.notas.length) };
}

async function carregarCertificadoMdfe(configuracoes: ReturnType<typeof configMdfe>) {
  const pfx = configuracoes.certificadoBase64
    ? Buffer.from(configuracoes.certificadoBase64, 'base64')
    : process.env.MDFE_CERTIFICADO_PFX_BASE64
    ? Buffer.from(process.env.MDFE_CERTIFICADO_PFX_BASE64, 'base64')
    : configuracoes.certificadoCaminho
      ? await readFile(configuracoes.certificadoCaminho)
      : null;
  const senha = process.env.MDFE_CERTIFICADO_SENHA || configuracoes.certificadoSenha;
  if (!pfx || !senha) {
    throw new Error('Configure o arquivo do certificado A1 (.pfx/.p12) e a senha nas Configuracoes da Logistica.');
  }

  const asn1 = forge.asn1.fromDer(pfx.toString('binary'));
  const pkcs12 = forge.pkcs12.pkcs12FromAsn1(asn1, senha);
  const keyBag = pkcs12.getBags({ bagType: forge.pki.oids.pkcs8ShroudedKeyBag })[forge.pki.oids.pkcs8ShroudedKeyBag]?.[0];
  const certBag = pkcs12.getBags({ bagType: forge.pki.oids.certBag })[forge.pki.oids.certBag]?.[0];
  if (!keyBag?.key || !certBag?.cert) throw new Error('Nao foi possivel ler chave privada/certificado do arquivo A1.');
  const certificatePem = forge.pki.certificateToPem(certBag.cert);
  return {
    pfx,
    senha,
    privateKeyPem: forge.pki.privateKeyToPem(keyBag.key),
    certificatePem,
    certificateBase64: certificatePem.replace(/\r?\n/g, '')
      .replace('-----BEGIN CERTIFICATE-----', '')
      .replace('-----END CERTIFICATE-----', '')
  };
}

function assinarXmlPorTagMdfe(xml: string, certificado: Awaited<ReturnType<typeof carregarCertificadoMdfe>>, tagAssinada: string) {
  const xmlParaAssinar = xml
    .replace(/^\uFEFF/, '')
    .trim()
    .replace(/>\s+</g, '><');
  const assinatura = new SignedXml();
  assinatura.privateKey = certificado.privateKeyPem;
  assinatura.publicCert = certificado.certificatePem;
  assinatura.getKeyInfoContent = ({ prefix }: { prefix?: string | null } = {}) => {
    const p = prefix ? `${prefix}:` : '';
    return `<${p}X509Data><${p}X509Certificate>${certificado.certificateBase64}</${p}X509Certificate></${p}X509Data>`;
  };
  assinatura.canonicalizationAlgorithm = 'http://www.w3.org/TR/2001/REC-xml-c14n-20010315';
  assinatura.signatureAlgorithm = 'http://www.w3.org/2000/09/xmldsig#rsa-sha1';
  assinatura.addReference({
    xpath: `//*[local-name(.)='${tagAssinada}']`,
    transforms: ['http://www.w3.org/2000/09/xmldsig#enveloped-signature', 'http://www.w3.org/TR/2001/REC-xml-c14n-20010315'],
    digestAlgorithm: 'http://www.w3.org/2000/09/xmldsig#sha1'
  });
  assinatura.computeSignature(xmlParaAssinar, {
    location: { reference: `//*[local-name(.)='${tagAssinada}']`, action: 'after' }
  });
  return assinatura.getSignedXml();
}

function assinarXmlMdfe(xml: string, certificado: Awaited<ReturnType<typeof carregarCertificadoMdfe>>) {
  return assinarXmlPorTagMdfe(xml, certificado, 'infMDFe');
}

function assinarXmlEventoMdfe(xml: string, certificado: Awaited<ReturnType<typeof carregarCertificadoMdfe>>) {
  return assinarXmlPorTagMdfe(xml, certificado, 'infEvento');
}

function inserirQrCodeMdfe(xmlAssinado: string, chaveAcesso: unknown, ambiente: unknown) {
  if (/<infMDFeSupl>/.test(xmlAssinado)) return xmlAssinado;
  const chave = somenteDigitos(chaveAcesso);
  const tpAmb = texto(ambiente) === 'PRODUCAO' ? '1' : '2';
  const urlQrCode = `https://dfe-portal.svrs.rs.gov.br/mdfe/qrCode?chMDFe=${chave}&tpAmb=${tpAmb}`;
  const suplemento = `<infMDFeSupl><qrCodMDFe><![CDATA[${urlQrCode}]]></qrCodMDFe></infMDFeSupl>`;
  if (/<Signature\b/.test(xmlAssinado)) {
    return xmlAssinado.replace(/(<Signature\b)/, `${suplemento}$1`);
  }
  return xmlAssinado.replace('</MDFe>', `${suplemento}</MDFe>`);
}

async function enviarSoapMdfe(urlServico: string, xmlAssinado: string, certificado: Awaited<ReturnType<typeof carregarCertificadoMdfe>>) {
  if (!urlServico) throw new Error('Configure a URL do WebService de recepcao MDF-e para o ambiente selecionado.');
  const xmlLimpo = xmlAssinado.replace(/^\uFEFF/, '').trim();
  const loteCompactado = gzipSync(Buffer.from(xmlLimpo, 'utf8')).toString('base64');
  const envelope = `<?xml version="1.0" encoding="UTF-8"?><soap12:Envelope xmlns:soap12="http://www.w3.org/2003/05/soap-envelope"><soap12:Body><mdfeDadosMsg xmlns="http://www.portalfiscal.inf.br/mdfe/wsdl/MDFeRecepcaoSinc">${loteCompactado}</mdfeDadosMsg></soap12:Body></soap12:Envelope>`;

  const url = new URL(urlServico);
  const resposta = await new Promise<string>((resolve, reject) => {
    const req = https.request({
      hostname: url.hostname,
      port: url.port || 443,
      path: `${url.pathname}${url.search}`,
      method: 'POST',
      pfx: certificado.pfx,
      passphrase: certificado.senha,
      ca: certificadosConfiaveisSistema(),
      minVersion: 'TLSv1.2',
      headers: {
        'Content-Type': 'application/soap+xml; charset=utf-8; action="http://www.portalfiscal.inf.br/mdfe/wsdl/MDFeRecepcaoSinc/mdfeRecepcaoSinc"',
        'Content-Length': Buffer.byteLength(envelope)
      }
    }, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
      res.on('end', () => {
        const corpo = Buffer.concat(chunks).toString('utf8');
        if ((res.statusCode ?? 500) >= 400) {
          reject(new Error(`SEFAZ retornou HTTP ${res.statusCode}: ${corpo.slice(0, 500)}`));
          return;
        }
        resolve(corpo);
      });
    });
    req.on('error', reject);
    req.write(envelope);
    req.end();
  });

  const cStat = resposta.match(/<cStat>(.*?)<\/cStat>/)?.[1] ?? '';
  const xMotivo = resposta.match(/<xMotivo>(.*?)<\/xMotivo>/)?.[1] ?? '';
  const protocolo = resposta.match(/<nProt>(.*?)<\/nProt>/)?.[1] ?? '';
  const protocoloXml = resposta.match(/<protMDFe[\s\S]*?<\/protMDFe>/i)?.[0] ?? resposta;
  const dataHoraAutorizacao = extrairTagXml(protocoloXml, 'dhRecbto') || '';
  return { resposta, cStat, xMotivo, protocolo, dataHoraAutorizacao };
}

function urlEventoMdfe(urlRecepcao: string) {
  return texto(urlRecepcao)
    .replace(/MDFeRecepcaoSinc\/MDFeRecepcaoSinc\.asmx/i, 'MDFeRecepcaoEvento/MDFeRecepcaoEvento.asmx')
    .replace(/mdferecepcaosinc\/mdferecepcaosinc\.asmx/i, 'mdferecepcaoevento/MDFeRecepcaoEvento.asmx');
}

async function enviarSoapEventoMdfe(urlServico: string, xmlEventoAssinado: string, certificado: Awaited<ReturnType<typeof carregarCertificadoMdfe>>) {
  const urlEvento = urlEventoMdfe(urlServico);
  if (!urlEvento) throw new Error('Configure a URL do WebService de eventos MDF-e para o ambiente selecionado.');
  const xmlLimpo = xmlEventoAssinado.replace(/^\uFEFF/, '').replace(/^<\?xml[^>]*>\s*/i, '').trim();
  const envelope = `<?xml version="1.0" encoding="UTF-8"?><soap12:Envelope xmlns:soap12="http://www.w3.org/2003/05/soap-envelope"><soap12:Body><mdfeDadosMsg xmlns="http://www.portalfiscal.inf.br/mdfe/wsdl/MDFeRecepcaoEvento">${xmlLimpo}</mdfeDadosMsg></soap12:Body></soap12:Envelope>`;

  const url = new URL(urlEvento);
  const resposta = await new Promise<string>((resolve, reject) => {
    const req = https.request({
      hostname: url.hostname,
      port: url.port || 443,
      path: `${url.pathname}${url.search}`,
      method: 'POST',
      pfx: certificado.pfx,
      passphrase: certificado.senha,
      ca: certificadosConfiaveisSistema(),
      minVersion: 'TLSv1.2',
      headers: {
        'Content-Type': 'application/soap+xml; charset=utf-8; action="http://www.portalfiscal.inf.br/mdfe/wsdl/MDFeRecepcaoEvento/mdfeRecepcaoEvento"',
        'Content-Length': Buffer.byteLength(envelope)
      }
    }, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
      res.on('end', () => {
        const corpo = Buffer.concat(chunks).toString('utf8');
        if ((res.statusCode ?? 500) >= 400) {
          reject(new Error(`SEFAZ retornou HTTP ${res.statusCode}: ${corpo.slice(0, 500)}`));
          return;
        }
        resolve(corpo);
      });
    });
    req.on('error', reject);
    req.write(envelope);
    req.end();
  });

  const cStat = resposta.match(/<cStat>(.*?)<\/cStat>/)?.[1] ?? '';
  const xMotivo = resposta.match(/<xMotivo>(.*?)<\/xMotivo>/)?.[1] ?? '';
  const protocolo = resposta.match(/<nProt>(.*?)<\/nProt>/)?.[1] ?? '';
  return { resposta, cStat, xMotivo, protocolo };
}

function urlConsultaMdfe(urlRecepcao: string) {
  return texto(urlRecepcao)
    .replace(/MDFeRecepcaoSinc\/MDFeRecepcaoSinc\.asmx/i, 'MDFeConsulta/MDFeConsulta.asmx')
    .replace(/mdferecepcaosinc\/mdferecepcaosinc\.asmx/i, 'mdfeconsulta/MDFeConsulta.asmx')
    .replace(/MDFeRecepcaoEvento\/MDFeRecepcaoEvento\.asmx/i, 'MDFeConsulta/MDFeConsulta.asmx')
    .replace(/mdferecepcaoevento\/MDFeRecepcaoEvento\.asmx/i, 'mdfeconsulta/MDFeConsulta.asmx');
}

async function enviarSoapConsultaMdfe(urlServico: string, xmlConsulta: string, certificado: Awaited<ReturnType<typeof carregarCertificadoMdfe>>) {
  const urlConsulta = urlConsultaMdfe(urlServico);
  if (!urlConsulta) throw new Error('Configure a URL do WebService de consulta MDF-e para o ambiente selecionado.');
  const xmlLimpo = xmlConsulta.replace(/^\uFEFF/, '').replace(/^<\?xml[^>]*>\s*/i, '').trim();
  const envelope = `<?xml version="1.0" encoding="UTF-8"?><soap12:Envelope xmlns:soap12="http://www.w3.org/2003/05/soap-envelope"><soap12:Body><mdfeDadosMsg xmlns="http://www.portalfiscal.inf.br/mdfe/wsdl/MDFeConsulta">${xmlLimpo}</mdfeDadosMsg></soap12:Body></soap12:Envelope>`;

  const url = new URL(urlConsulta);
  const resposta = await new Promise<string>((resolve, reject) => {
    const req = https.request({
      hostname: url.hostname,
      port: url.port || 443,
      path: `${url.pathname}${url.search}`,
      method: 'POST',
      pfx: certificado.pfx,
      passphrase: certificado.senha,
      ca: certificadosConfiaveisSistema(),
      minVersion: 'TLSv1.2',
      headers: {
        'Content-Type': 'application/soap+xml; charset=utf-8; action="http://www.portalfiscal.inf.br/mdfe/wsdl/MDFeConsulta/mdfeConsultaMDF"',
        'Content-Length': Buffer.byteLength(envelope)
      }
    }, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
      res.on('end', () => {
        const corpo = Buffer.concat(chunks).toString('utf8');
        if ((res.statusCode ?? 500) >= 400) {
          reject(new Error(`SEFAZ retornou HTTP ${res.statusCode}: ${corpo.slice(0, 500)}`));
          return;
        }
        resolve(corpo);
      });
    });
    req.on('error', reject);
    req.write(envelope);
    req.end();
  });

  return resposta;
}

function extrairTagXml(xml: string, tag: string) {
  return xml.match(new RegExp(`<${tag}>([\\s\\S]*?)<\\/${tag}>`, 'i'))?.[1] ?? '';
}

function blocosXml(xml: string, tag: string) {
  return Array.from(xml.matchAll(new RegExp(`<${tag}\\b[\\s\\S]*?<\\/${tag}>`, 'gi'))).map((match) => match[0]);
}

function tipoEventoMdfe(codigo: unknown, descricao: unknown, cStat?: unknown) {
  const cod = texto(codigo || cStat);
  const desc = maiusculo(descricao);
  if (cod === '110111' || desc.includes('CANCEL')) return 'CANCELAMENTO';
  if (cod === '110112' || desc.includes('ENCERR')) return 'ENCERRAMENTO';
  if (cod === '110100' || cod === '100' || desc.includes('AUTORIZ')) return 'AUTORIZACAO';
  if (cod === '510620' || desc.includes('PASSAGEM')) return 'PASSAGEM';
  return 'OUTRO';
}

function eventosConsultaMdfe(xml: string, chaveFallback: string) {
  const eventos = blocosXml(xml, 'retEventoMDFe').map((bloco) => {
    const codigo = extrairTagXml(bloco, 'tpEvento') || extrairTagXml(bloco, 'cStat');
    const descricao = extrairTagXml(bloco, 'xEvento') || extrairTagXml(bloco, 'descEvento') || extrairTagXml(bloco, 'xMotivo');
    return {
      chave_acesso: somenteDigitos(extrairTagXml(bloco, 'chMDFe')) || chaveFallback,
      tipo_evento: tipoEventoMdfe(codigo, descricao, extrairTagXml(bloco, 'cStat')),
      codigo_evento: codigo || null,
      descricao_evento: descricao || null,
      cstat: extrairTagXml(bloco, 'cStat') || null,
      xmotivo: extrairTagXml(bloco, 'xMotivo') || null,
      protocolo: extrairTagXml(bloco, 'nProt') || null,
      data_hora_evento: extrairTagXml(bloco, 'dhRegEvento') || null,
      payload: { xml: bloco }
    };
  });
  const prot = xml.match(/<protMDFe[\s\S]*?<\/protMDFe>/i)?.[0] ?? '';
  if (prot) {
    eventos.push({
      chave_acesso: somenteDigitos(extrairTagXml(prot, 'chMDFe')) || chaveFallback,
      tipo_evento: tipoEventoMdfe('110100', 'Autorizacao', extrairTagXml(prot, 'cStat')),
      codigo_evento: '110100',
      descricao_evento: 'Autorizacao de uso',
      cstat: extrairTagXml(prot, 'cStat') || null,
      xmotivo: extrairTagXml(prot, 'xMotivo') || null,
      protocolo: extrairTagXml(prot, 'nProt') || null,
      data_hora_evento: extrairTagXml(prot, 'dhRecbto') || null,
      payload: { xml: prot }
    });
  }
  if (!eventos.length) {
    const cStat = extrairTagXml(xml, 'cStat');
    const xMotivo = extrairTagXml(xml, 'xMotivo');
    if (cStat || xMotivo) {
      eventos.push({
        chave_acesso: chaveFallback,
        tipo_evento: tipoEventoMdfe('', xMotivo, cStat),
        codigo_evento: null,
        descricao_evento: xMotivo || 'Consulta MDF-e',
        cstat: cStat || null,
        xmotivo: xMotivo || null,
        protocolo: extrairTagXml(xml, 'nProt') || null,
        data_hora_evento: extrairTagXml(xml, 'dhRecbto') || null,
        payload: { xml }
      });
    }
  }
  return eventos;
}

export async function registrarEventoMdfeLogistica(dados: {
  empresaId: number;
  solicitacaoMdfeId?: number | null;
  mdfeId?: number | null;
  chaveAcesso: unknown;
  tipoEvento: string;
  codigoEvento?: unknown;
  descricaoEvento?: unknown;
  cStat?: unknown;
  xMotivo?: unknown;
  protocolo?: unknown;
  dataHoraEvento?: unknown;
  origem?: string;
  payload?: unknown;
  xmlEvento?: unknown;
  usuarioId?: number | null;
}) {
  const chave = somenteDigitos(dados.chaveAcesso);
  if (chave.length !== 44) return null;
  const tipo = maiusculo(dados.tipoEvento) || 'OUTRO';
  const protocolo = texto(dados.protocolo) || null;
  const dataHora = dataHoraSql(dados.dataHoraEvento);
  const mdfeIdEvento = dados.mdfeId || dados.solicitacaoMdfeId || null;
  const existente = await consultarUm(
    `SELECT id
    FROM logistica_mdfe_eventos
    WHERE empresa_id = $1
      AND chave_acesso = $2
      AND tipo_evento = $3
      AND COALESCE(codigo_evento, '') = COALESCE($4, '')
      AND COALESCE(protocolo, '') = COALESCE($5, '')
      AND COALESCE(data_hora_evento::TEXT, '') = COALESCE($6::TIMESTAMPTZ::TEXT, '')
      AND excluido = FALSE
    LIMIT 1`,
    [dados.empresaId, chave, tipo, texto(dados.codigoEvento) || null, protocolo, dataHora]
  );
  if (existente) return existente;
  return consultarUm(
    `INSERT INTO logistica_mdfe_eventos (
      empresa_id, solicitacao_mdfe_id, mdfe_id, chave_acesso, tipo_evento, codigo_evento, descricao_evento,
      cstat, xmotivo, protocolo, data_hora_evento, origem, payload, xml_evento, criado_por_usuario_id
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, COALESCE($11::TIMESTAMPTZ, NOW()), $12, $13::JSONB, $14, $15)
    RETURNING *`,
    [
      dados.empresaId,
      null,
      mdfeIdEvento,
      chave,
      tipo,
      texto(dados.codigoEvento) || null,
      texto(dados.descricaoEvento) || null,
      texto(dados.cStat) || null,
      texto(dados.xMotivo) || null,
      protocolo,
      dataHora,
      maiusculo(dados.origem) || 'PORTAL',
      JSON.stringify(dados.payload ?? {}),
      texto(dados.xmlEvento) || null,
      dados.usuarioId || null
    ]
  );
}

async function sincronizarNotasMdfeLogistica(mdfeId: number, usuarioId: number | null = null) {
  await consultar(
    `INSERT INTO logistica_mdfe_notas (
      mdfe_id, nota_id, loja_emitente_mdfe, serie_mdfe, numero_mdfe,
      loja_emitente_nota, serie_nota, numero_nota, criado_por_usuario_id
    )
    SELECT DISTINCT
      md.id,
      nf.id,
      md.loja_emitente,
      COALESCE(NULLIF(md.serie_mdfe, ''), md.serie),
      COALESCE(NULLIF(md.numero_mdfe, ''), md.numero),
      nf.loja_emitente,
      nf.serie,
      nf.numero,
      COALESCE($2::BIGINT, md.criado_por_usuario_id)
    FROM logistica_mdfes md
    CROSS JOIN LATERAL jsonb_array_elements(COALESCE(md.notas_selecionadas, '[]'::JSONB)) item
    INNER JOIN logistica_notas_fiscais nf
      ON nf.empresa_id = md.empresa_id
     AND nf.id::TEXT = COALESCE(item->>'nota_id', item->>'id')
     AND nf.excluido = FALSE
    WHERE md.id = $1
      AND md.excluido = FALSE
    ON CONFLICT (mdfe_id, nota_id) DO UPDATE
    SET loja_emitente_mdfe = EXCLUDED.loja_emitente_mdfe,
      serie_mdfe = EXCLUDED.serie_mdfe,
      numero_mdfe = EXCLUDED.numero_mdfe,
      loja_emitente_nota = EXCLUDED.loja_emitente_nota,
      serie_nota = EXCLUDED.serie_nota,
      numero_nota = EXCLUDED.numero_nota,
      ativo_operacional = TRUE,
      excluido = FALSE,
      excluido_em = NULL,
      excluido_por_usuario_id = NULL,
      alterado_em = NOW(),
      alterado_por_usuario_id = COALESCE($2::BIGINT, logistica_mdfe_notas.alterado_por_usuario_id)`,
    [mdfeId, usuarioId]
  );
}

function eventoPrioritarioMdfe(eventos: any[]) {
  const peso: Record<string, number> = {
    CANCELAMENTO: 4,
    ENCERRAMENTO: 3,
    PASSAGEM: 2,
    AUTORIZACAO: 1
  };
  return [...eventos].sort((a, b) => {
    const pesoA = peso[maiusculo(a.tipo_evento)] ?? 0;
    const pesoB = peso[maiusculo(b.tipo_evento)] ?? 0;
    if (pesoA !== pesoB) return pesoB - pesoA;
    const dataA = a.data_hora_evento ? new Date(a.data_hora_evento).getTime() : 0;
    const dataB = b.data_hora_evento ? new Date(b.data_hora_evento).getTime() : 0;
    return dataB - dataA;
  })[0];
}

export async function listarEventosMdfeLogistica(empresaId: number, filtros: FiltrosLogistica = {}) {
  const params: unknown[] = [empresaId];
  const where = ['e.empresa_id = $1', 'e.excluido = FALSE'];
  function add(condicao: string, valor: unknown) {
    params.push(valor);
    where.push(condicao.replace('?', `$${params.length}`));
  }
  if (texto(filtros.solicitacao_mdfe_id)) {
    params.push(texto(filtros.solicitacao_mdfe_id));
    where.push(`(e.mdfe_id = $${params.length}::BIGINT OR e.solicitacao_mdfe_id = $${params.length}::BIGINT)`);
  }
  if (texto(filtros.mdfe_id)) add('e.mdfe_id = ?::BIGINT', texto(filtros.mdfe_id));
  if (texto(filtros.chave_acesso)) add('e.chave_acesso = ?', somenteDigitos(filtros.chave_acesso));
  return consultar(
    `SELECT e.*
    FROM logistica_mdfe_eventos e
    WHERE ${where.join(' AND ')}
    ORDER BY e.data_hora_evento DESC NULLS LAST, e.criado_em DESC`,
    params
  );
}

async function aplicarEventoMdfeLogistica(empresaId: number, chave: string, evento: any, usuarioId: number) {
  const tipo = maiusculo(evento.tipo_evento);
  const protocolo = texto(evento.protocolo) || null;
  const dataHora = texto(evento.data_hora_evento) || null;
  if (tipo === 'CANCELAMENTO') {
    await consultar(
      `UPDATE logistica_mdfes
      SET situacao = 'CANCELADO',
        status_transmissao = 'CANCELADO',
        protocolo_cancelamento = COALESCE($3, protocolo_cancelamento),
        data_hora_cancelamento = COALESCE($4::TIMESTAMPTZ, data_hora_cancelamento, NOW()),
        mensagem_transmissao = COALESCE($5, mensagem_transmissao),
        liberado_erp = FALSE,
        alterado_em = NOW(),
        alterado_por_usuario_id = $6
      WHERE empresa_id = $1 AND chave_acesso = $2 AND excluido = FALSE`,
      [empresaId, chave, protocolo, dataHora, texto(evento.xmotivo || evento.descricao_evento) || 'Cancelamento confirmado na SEFAZ.', usuarioId]
    );
    await consultar(
      `UPDATE logistica_mdfes
      SET situacao_mdfe = 'CANCELADO',
        protocolo_cancelamento = COALESCE($3, protocolo_cancelamento),
        data_hora_cancelamento = COALESCE($4::TIMESTAMPTZ, data_hora_cancelamento, NOW()),
        observacoes = COALESCE($5, observacoes),
        alterado_em = NOW(),
        alterado_por_usuario_id = $6
      WHERE empresa_id = $1 AND chave_acesso = $2 AND excluido = FALSE`,
      [empresaId, chave, protocolo, dataHora, texto(evento.xmotivo || evento.descricao_evento) || 'Cancelamento confirmado na SEFAZ.', usuarioId]
    );
  }
  if (tipo === 'ENCERRAMENTO') {
    await consultar(
      `UPDATE logistica_mdfes
      SET situacao = 'ENCERRADO',
        status_transmissao = 'ENCERRADO',
        protocolo_encerramento = COALESCE($3, protocolo_encerramento),
        data_hora_encerramento = COALESCE($4::TIMESTAMPTZ, data_hora_encerramento, NOW()),
        mensagem_transmissao = COALESCE($5, mensagem_transmissao),
        liberado_erp = FALSE,
        alterado_em = NOW(),
        alterado_por_usuario_id = $6
      WHERE empresa_id = $1 AND chave_acesso = $2 AND excluido = FALSE`,
      [empresaId, chave, protocolo, dataHora, texto(evento.xmotivo || evento.descricao_evento) || 'Encerramento confirmado na SEFAZ.', usuarioId]
    );
    await consultar(
      `UPDATE logistica_mdfes
      SET situacao_mdfe = 'ENCERRADO',
        protocolo_encerramento = COALESCE($3, protocolo_encerramento),
        data_hora_encerramento = COALESCE($4::TIMESTAMPTZ, data_hora_encerramento, NOW()),
        observacoes = COALESCE($5, observacoes),
        alterado_em = NOW(),
        alterado_por_usuario_id = $6
      WHERE empresa_id = $1 AND chave_acesso = $2 AND excluido = FALSE`,
      [empresaId, chave, protocolo, dataHora, texto(evento.xmotivo || evento.descricao_evento) || 'Encerramento confirmado na SEFAZ.', usuarioId]
    );
  }
  if (tipo === 'AUTORIZACAO') {
    await consultar(
      `UPDATE logistica_mdfes
      SET situacao = 'AUTORIZADO',
        status_transmissao = 'AUTORIZADO',
        protocolo_autorizacao = COALESCE($3, protocolo_autorizacao),
        data_hora_autorizacao = COALESCE($4::TIMESTAMPTZ, data_hora_autorizacao, NOW()),
        data_hora_emissao = COALESCE($4::TIMESTAMPTZ, data_hora_emissao),
        liberado_erp = TRUE,
        mensagem_transmissao = COALESCE($5, mensagem_transmissao),
        alterado_em = NOW(),
        alterado_por_usuario_id = $6
      WHERE empresa_id = $1
        AND chave_acesso = $2
        AND excluido = FALSE
        AND UPPER(COALESCE(status_transmissao, situacao, '')) NOT IN ('CANCELADO', 'ENCERRADO', 'PASSOU_FISCALIZACAO')`,
      [empresaId, chave, protocolo, dataHora, texto(evento.xmotivo || evento.descricao_evento) || 'Autorizacao confirmada na SEFAZ.', usuarioId]
    );
    await consultar(
      `UPDATE logistica_mdfes
      SET situacao_mdfe = 'AUTORIZADO',
        protocolo_autorizacao = COALESCE($3, protocolo_autorizacao),
        data_hora_autorizacao = COALESCE($4::TIMESTAMPTZ, data_hora_autorizacao, data_hora_emissao),
        data_hora_emissao = COALESCE($4::TIMESTAMPTZ, data_hora_emissao),
        observacoes = COALESCE($5, observacoes),
        alterado_em = NOW(),
        alterado_por_usuario_id = $6
      WHERE empresa_id = $1
        AND chave_acesso = $2
        AND excluido = FALSE
        AND UPPER(COALESCE(situacao_mdfe, '')) NOT IN ('CANCELADO', 'ENCERRADO', 'PASSOU_FISCALIZACAO')`,
      [empresaId, chave, protocolo, dataHora, texto(evento.xmotivo || evento.descricao_evento) || 'Autorizacao confirmada na SEFAZ.', usuarioId]
    );
  }
  if (tipo === 'PASSAGEM') {
    await consultar(
      `UPDATE logistica_mdfes
      SET situacao = 'PASSOU_FISCALIZACAO',
        status_transmissao = 'PASSOU_FISCALIZACAO',
        mensagem_transmissao = COALESCE($3, mensagem_transmissao),
        alterado_em = NOW(),
        alterado_por_usuario_id = $4
      WHERE empresa_id = $1
        AND chave_acesso = $2
        AND excluido = FALSE
        AND UPPER(COALESCE(status_transmissao, situacao, '')) NOT IN ('CANCELADO', 'ENCERRADO')`,
      [empresaId, chave, texto(evento.descricao_evento || evento.xmotivo) || 'MDF-e com registro de passagem na SEFAZ.', usuarioId]
    );
    await consultar(
      `UPDATE logistica_mdfes
      SET situacao_mdfe = 'PASSOU_FISCALIZACAO',
        observacoes = COALESCE($3, observacoes),
        alterado_em = NOW(),
        alterado_por_usuario_id = $4
      WHERE empresa_id = $1
        AND chave_acesso = $2
        AND excluido = FALSE
        AND UPPER(COALESCE(situacao_mdfe, '')) NOT IN ('CANCELADO', 'ENCERRADO')`,
      [empresaId, chave, texto(evento.descricao_evento || evento.xmotivo) || 'MDF-e com registro de passagem na SEFAZ.', usuarioId]
    );
  }
}

export async function sincronizarEventosMdfeLogistica(empresaId: number, origem: 'solicitacao' | 'mdfe', id: number, usuarioId: number) {
  const registro = origem === 'solicitacao'
    ? await consultarUm<any>(`SELECT * FROM logistica_mdfes WHERE id = $1 AND empresa_id = $2 AND excluido = FALSE`, [id, empresaId])
    : await consultarUm<any>(`SELECT * FROM logistica_mdfes WHERE id = $1 AND empresa_id = $2 AND excluido = FALSE`, [id, empresaId]);
  if (!registro) throw new Error('MDF-e nao localizado para consulta na SEFAZ.');
  const chave = somenteDigitos(registro.chave_acesso);
  if (chave.length !== 44) throw new Error('MDF-e sem chave de acesso valida para consulta na SEFAZ.');
  const configuracoes = configMdfe(await listarConfiguracoesLogistica(empresaId));
  let ambiente = texto(registro.ambiente_transmissao || registro.ambiente || registro.tipo_ambiente || configuracoes.transmissao);
  if (!['HOMOLOGACAO', 'PRODUCAO'].includes(ambiente)) ambiente = 'PRODUCAO';
  const certificado = await carregarCertificadoMdfe(configuracoes);
  const urlServico = ambiente === 'PRODUCAO' ? configuracoes.wsProducao : configuracoes.wsHomologacao;
  const tpAmb = ambiente === 'PRODUCAO' ? '1' : '2';
  const xmlConsulta = `<?xml version="1.0" encoding="UTF-8"?><consSitMDFe xmlns="http://www.portalfiscal.inf.br/mdfe" versao="3.00"><tpAmb>${tpAmb}</tpAmb><xServ>CONSULTAR</xServ><chMDFe>${chave}</chMDFe></consSitMDFe>`;
  const resposta = await enviarSoapConsultaMdfe(urlServico, xmlConsulta, certificado);
  const eventos = eventosConsultaMdfe(resposta, chave);
  if (!eventos.length) throw new Error('A SEFAZ nao retornou eventos para este MDF-e.');

  for (const evento of eventos) {
    await registrarEventoMdfeLogistica({
      empresaId,
      solicitacaoMdfeId: null,
      mdfeId: id,
      chaveAcesso: chave,
      tipoEvento: evento.tipo_evento,
      codigoEvento: evento.codigo_evento,
      descricaoEvento: evento.descricao_evento,
      cStat: evento.cstat,
      xMotivo: evento.xmotivo,
      protocolo: evento.protocolo,
      dataHoraEvento: evento.data_hora_evento,
      origem: 'SEFAZ',
      payload: { ...evento.payload, resposta },
      usuarioId
    });
  }
  const autorizacao = eventos.find((evento) => maiusculo(evento.tipo_evento) === 'AUTORIZACAO');
  if (autorizacao) await aplicarEventoMdfeLogistica(empresaId, chave, autorizacao, usuarioId);
  const ultimo = eventoPrioritarioMdfe(eventos);
  await aplicarEventoMdfeLogistica(empresaId, chave, ultimo, usuarioId);
  const registroAtualizado = await consultarUm<any>(
    `SELECT *
    FROM logistica_mdfes
    WHERE id = $1
      AND empresa_id = $2
      AND excluido = FALSE`,
    [id, empresaId]
  );
  return {
    status_atualizado: ultimo.tipo_evento,
    ultimo_evento: ultimo,
    registro: registroAtualizado,
    eventos: await listarEventosMdfeLogistica(empresaId, { mdfe_id: id, chave_acesso: chave })
  };
}

async function montarDocumentoMdfe(empresaId: number, cargaId: number, grupo: any, usuarioId: number) {
  const [empresa, cargaDetalhe] = await Promise.all([
    consultarUm<any>(`SELECT * FROM empresas WHERE id = $1 AND excluido = FALSE`, [empresaId]),
    obterCargaLogistica(empresaId, cargaId)
  ]);
  const carga = cargaDetalhe as any;
  const configuracoes = configMdfe(await listarConfiguracoesLogistica(empresaId));
  const notasGrupo = Array.isArray(grupo.notas) ? grupo.notas : [];
  const notasCargaPorId = new Map<number, any>();
  for (const nota of Array.isArray(carga?.notas) ? carga.notas : []) {
    const notaId = Number(nota.nota_id ?? nota.id);
    if (Number.isFinite(notaId)) notasCargaPorId.set(notaId, nota);
  }
  const notas = notasGrupo.map((nota: any) => {
    const notaAtual = notasCargaPorId.get(Number(nota.nota_id ?? nota.id));
    return notaAtual ? { ...nota, ...notaAtual } : nota;
  });
  const cnpjEmitente = configuracoes.emitenteCnpj || somenteDigitos(empresa?.cnpj);
  const razaoSocialEmitente = configuracoes.emitenteRazaoSocial || texto(empresa?.razao_social);
  const nomeFantasiaEmitente = configuracoes.emitenteNomeFantasia || texto(empresa?.nome_fantasia);
  const exigeTransportadorAntt = ['1', '2', '3'].includes(configuracoes.tipoTransportador);
  const rntrcMdfe = exigeTransportadorAntt ? somenteDigitos(carga.rntrc) : '';
  const tipoRodadoMdfe = texto(carga.tipo_rodado_mdfe) || (exigeTransportadorAntt ? '' : '06');
  const tipoCarroceriaMdfe = texto(carga.tipo_carroceria_mdfe) || (exigeTransportadorAntt ? '' : '00');
  const ufLicenciamentoMdfe = maiusculo(carga.uf_licenciamento_mdfe) || configuracoes.emitenteUf || configuracoes.ufCarregamento;
  const placaMdfe = maiusculo(carga.placa).replace(/[^A-Z0-9]/g, '').slice(0, 7);
  const cpfMotoristaMdfe = somenteDigitos(carga.motorista_cpf);
  const pendencias = [
    !cnpjEmitente ? 'Configure o CNPJ da empresa emitente.' : '',
    cnpjEmitente && cnpjEmitente.length !== 14 ? 'CNPJ do emitente deve ter 14 digitos.' : '',
    !razaoSocialEmitente ? 'Configure a Razao Social do emitente.' : '',
    !carga?.veiculo_id ? 'Informe o veiculo da carga.' : '',
    !placaMdfe ? 'Informe a placa do veiculo da carga.' : '',
    !carga?.motorista_id ? 'Informe o motorista da carga.' : '',
    carga?.motorista_id && cpfMotoristaMdfe.length !== 11 ? 'Informe o CPF com 11 digitos no cadastro do motorista da carga.' : '',
    !configuracoes.serie ? 'Configure a serie do MDF-e.' : '',
    !configuracoes.ieEmitente ? 'Configure a Inscricao Estadual do emitente.' : '',
    !configuracoes.ufCarregamento ? 'Configure a UF de carregamento do MDF-e.' : '',
    !configuracoes.codigoMunicipioCarregamento ? 'Configure o codigo IBGE do municipio de carregamento.' : '',
    !configuracoes.municipioCarregamento ? 'Configure o municipio de carregamento.' : '',
    !configuracoes.emitenteLogradouro ? 'Configure o logradouro do emitente.' : '',
    !configuracoes.emitenteNumero ? 'Configure o numero do endereco do emitente.' : '',
    !configuracoes.emitenteBairro ? 'Configure o bairro do emitente.' : '',
    !configuracoes.emitenteCodigoMunicipio ? 'Configure o codigo IBGE do municipio do emitente.' : '',
    !configuracoes.emitenteMunicipio ? 'Configure o municipio do emitente.' : '',
    !configuracoes.emitenteUf ? 'Configure a UF do emitente.' : '',
    !configuracoes.emitenteCep ? 'Configure o CEP do emitente.' : '',
    !configuracoes.tipoEmitente ? 'Configure o tipo de emitente do MDF-e.' : '',
    !configuracoes.modal ? 'Configure o modal do MDF-e.' : '',
    exigeTransportadorAntt && !rntrcMdfe ? 'Informe o RNTRC no cadastro do veiculo para ETC/TAC/CTC.' : '',
    !tipoRodadoMdfe ? 'Informe o tipo de rodado MDF-e no cadastro do veiculo.' : '',
    !tipoCarroceriaMdfe ? 'Informe o tipo de carroceria MDF-e no cadastro do veiculo.' : '',
    !ufLicenciamentoMdfe ? 'Informe a UF de licenciamento MDF-e no cadastro do veiculo ou configure a UF do emitente.' : '',
    !configuracoes.tipoCarga ? 'Configure o tipo de carga.' : '',
    !configuracoes.produtoPredominante ? 'Configure o produto predominante.' : '',
    !configuracoes.responsavelSeguro ? 'Configure o responsavel pelo seguro.' : '',
    !texto(grupo.uf_destino) ? 'Informe a UF de descarga do MDF-e.' : '',
    !notas.length ? 'Selecione ao menos uma nota para o MDF-e.' : '',
    ...notas.flatMap((nota: any) => [
      !texto(nota.chave_acesso) ? `NF ${texto(nota.numero) || '-'} sem chave de acesso.` : '',
      texto(nota.chave_acesso) && somenteDigitos(nota.chave_acesso).length !== 44 ? `NF ${texto(nota.numero) || '-'} com chave de acesso invalida. A chave deve ter 44 digitos.` : '',
      !texto(nota.uf_destino) ? `NF ${texto(nota.numero) || '-'} sem UF de destino.` : '',
      !somenteDigitos(nota.codigo_municipio_destino || nota.codigo_municipio_entrega || nota.codigo_municipio_cliente) ? `NF ${texto(nota.numero) || '-'} sem codigo IBGE de descarga.` : '',
      !texto(nota.cidade_destino) ? `NF ${texto(nota.numero) || '-'} sem municipio de descarga.` : ''
    ])
  ].filter(Boolean);
  if (pendencias.length) throw new Error(pendencias.join(' '));

  const numeroMdfe = texto(grupo.numero_mdfe || grupo.numero) || await proximoNumeroMdfe(empresaId, configuracoes.serie);
  const ambienteCodigo = configuracoes.transmissao === 'PRODUCAO' ? '1' : '2';
  const chaveExistente = somenteDigitos(grupo.chave_acesso);
  const chaveGerada = gerarChaveAcessoMdfe(configuracoes, cnpjEmitente, numeroMdfe);
  const chaveAcesso = chaveExistente.length === 44 ? chaveExistente : chaveGerada.chaveAcesso;
  const codigoNumerico = chaveExistente.length === 44 ? chaveExistente.slice(35, 43) : chaveGerada.codigoNumerico;
  const cUf = chaveExistente.length === 44 ? chaveExistente.slice(0, 2) : chaveGerada.cUf;
  const cDv = chaveExistente.length === 44 ? chaveExistente.slice(43, 44) : chaveGerada.cDv;
  const valorTotal = notas.reduce((total: number, nota: any) => total + Number(nota.valor_total ?? 0), 0);
  const pesoTotal = notas.reduce((total: number, nota: any) => total + Number(nota.peso_total ?? 0), 0);
  const cubagemTotal = notas.reduce((total: number, nota: any) => total + Number(nota.cubagem_total ?? 0), 0);
  const quantidadeVolumes = notas.reduce((total: number, nota: any) => total + Number(nota.quantidade_volumes ?? 0), 0);
  const percursoMdfe = await obterPercursoMdfe(empresaId, grupo.uf_destino, configuracoes.ufCarregamento, grupo.percurso ?? grupo.percurso_ufs);
  const percursoXml = percursoMdfe.map((uf) => `<infPercurso><UFPer>${xmlSeguro(uf)}</UFPer></infPercurso>`).join('');
  const codigoUfDescarga = codigosUfIbge[maiusculo(grupo.uf_destino)];
  const municipioDivergente = notas.find((nota: any) => {
    const municipio = municipioDescargaNotaMdfe(nota);
    return codigoUfDescarga && municipio.codigo.length === 7 && !municipio.codigo.startsWith(codigoUfDescarga);
  });
  if (municipioDivergente) {
    const municipio = municipioDescargaNotaMdfe(municipioDivergente);
    throw new Error(`NF ${texto(municipioDivergente.numero) || '-'} com codigo IBGE ${municipio.codigo} divergente da UF de descarga ${maiusculo(grupo.uf_destino)}. Corrija o municipio de entrega/cliente antes de transmitir o MDF-e.`);
  }
  const infMunDescargaXml = infMunDescargaMdfe(notas);
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<MDFe xmlns="http://www.portalfiscal.inf.br/mdfe">
  <infMDFe Id="MDFe${chaveAcesso}" versao="3.00">
    <ide>
      <cUF>${xmlSeguro(cUf)}</cUF>
      <tpAmb>${ambienteCodigo}</tpAmb>
      <tpEmit>${xmlSeguro(configuracoes.tipoEmitente)}</tpEmit>
      <mod>58</mod>
      <serie>${xmlSeguro(configuracoes.serie)}</serie>
      <nMDF>${xmlSeguro(numeroMdfe)}</nMDF>
      <cMDF>${xmlSeguro(codigoNumerico)}</cMDF>
      <cDV>${xmlSeguro(cDv)}</cDV>
      <modal>${xmlSeguro(configuracoes.modal)}</modal>
      <dhEmi>${dataHoraMdfe()}</dhEmi>
      <tpEmis>1</tpEmis>
      <procEmi>0</procEmi>
      <verProc>Control S Hub</verProc>
      <UFIni>${xmlSeguro(configuracoes.ufCarregamento)}</UFIni>
      <UFFim>${xmlSeguro(grupo.uf_destino)}</UFFim>
      <infMunCarrega><cMunCarrega>${xmlSeguro(configuracoes.codigoMunicipioCarregamento)}</cMunCarrega><xMunCarrega>${xmlSeguro(configuracoes.municipioCarregamento)}</xMunCarrega></infMunCarrega>
      ${percursoXml}
    </ide>
    <emit>
      <CNPJ>${cnpjEmitente.padStart(14, '0')}</CNPJ>
      <IE>${xmlSeguro(configuracoes.ieEmitente)}</IE>
      <xNome>${xmlSeguro(razaoSocialEmitente)}</xNome>
      ${nomeFantasiaEmitente ? `<xFant>${xmlSeguro(nomeFantasiaEmitente)}</xFant>` : ''}
      <enderEmit>
        <xLgr>${xmlSeguro(configuracoes.emitenteLogradouro)}</xLgr>
        <nro>${xmlSeguro(configuracoes.emitenteNumero)}</nro>
        ${configuracoes.emitenteComplemento ? `<xCpl>${xmlSeguro(configuracoes.emitenteComplemento)}</xCpl>` : ''}
        <xBairro>${xmlSeguro(configuracoes.emitenteBairro)}</xBairro>
        <cMun>${xmlSeguro(configuracoes.emitenteCodigoMunicipio)}</cMun>
        <xMun>${xmlSeguro(configuracoes.emitenteMunicipio)}</xMun>
        <CEP>${xmlSeguro(configuracoes.emitenteCep)}</CEP>
        <UF>${xmlSeguro(configuracoes.emitenteUf)}</UF>
        ${configuracoes.emitenteTelefone ? `<fone>${xmlSeguro(configuracoes.emitenteTelefone)}</fone>` : ''}
      </enderEmit>
    </emit>
    <infModal versaoModal="3.00">
      <rodo>
        ${rntrcMdfe ? `<RNTRC>${xmlSeguro(rntrcMdfe)}</RNTRC>` : ''}
        <veicTracao>
          <placa>${xmlSeguro(placaMdfe)}</placa>
          <tara>${inteiroMdfe(carga.tara_kg_mdfe)}</tara>
          <capKG>${inteiroMdfe(carga.capacidade_kg_mdfe)}</capKG>
          <capM3>${inteiroMdfe(carga.capacidade_m3_mdfe)}</capM3>
          <condutor><xNome>${xmlSeguro(carga.motorista_nome)}</xNome><CPF>${cpfMotoristaMdfe}</CPF></condutor>
          <tpRod>${xmlSeguro(tipoRodadoMdfe)}</tpRod>
          <tpCar>${xmlSeguro(tipoCarroceriaMdfe)}</tpCar>
          ${ufLicenciamentoMdfe ? `<UF>${xmlSeguro(ufLicenciamentoMdfe)}</UF>` : ''}
        </veicTracao>
      </rodo>
    </infModal>
    <infDoc>
      ${infMunDescargaXml}
    </infDoc>
    <tot>
      <qNFe>${notas.length}</qNFe>
      <vCarga>${decimalMdfe(valorTotal, 2)}</vCarga>
      <cUnid>01</cUnid>
      <qCarga>${decimalMdfe(pesoTotal, 4)}</qCarga>
    </tot>
    <infAdic><infCpl>tpCarga=${xmlSeguro(configuracoes.tipoCarga)}; prodPred=${xmlSeguro(configuracoes.produtoPredominante)}; respSeg=${xmlSeguro(configuracoes.responsavelSeguro)}${configuracoes.seguradoraNome ? `; seguradora=${xmlSeguro(configuracoes.seguradoraNome)}` : ''}${configuracoes.numeroApolice ? `; apolice=${xmlSeguro(configuracoes.numeroApolice)}` : ''}</infCpl></infAdic>
  </infMDFe>
</MDFe>`;

  return { configuracoes, carga, notas, numeroMdfe, chaveAcesso, xml, percursoMdfe, valorTotal, pesoTotal, cubagemTotal, quantidadeVolumes };
}

export async function gerarMdfeLogistica(empresaId: number, cargaId: number, usuarioId: number, dados: FiltrosLogistica) {
  const grupos = (Array.isArray(dados.grupos) ? dados.grupos : [])
    .map((grupo: any) => ({ ...grupo, notas: Array.isArray(grupo.notas) ? grupo.notas.filter((nota: any) => nota.apta !== false) : [] }))
    .filter((grupo: any) => grupo.notas.length > 0);
  if (!grupos.length) {
    throw new Error('Nenhuma nota apta para gerar MDF-e nesta carga.');
  }
  const configuracoes = configMdfe(await listarConfiguracoesLogistica(empresaId));
  const criadas: any[] = [];
  const transmissoes: any[] = [];
  const errosTransmissao: string[] = [];
  for (const grupo of grupos) {
    const ufDestino = texto((grupo as any).uf_destino);
    const solicitacaoExistente = await consultarUm<{ id: number; numero_mdfe: string | null; status_transmissao: string | null }>(
      `SELECT id, numero_mdfe, status_transmissao
      FROM logistica_mdfes s
      WHERE empresa_id = $1
        AND carga_id = $2
        AND uf_destino = $3
        AND excluido = FALSE
        AND ${sqlMdfeNaoCancelado('s')}
      ORDER BY id DESC
      LIMIT 1`,
      [empresaId, cargaId, ufDestino]
    );
    if (solicitacaoExistente) {
      throw new Error(`Ja existe MDF-e gerado para a UF ${ufDestino} nesta carga. Use a aba MDF-e da carga para transmitir ou imprimir o documento existente.`);
    }
    const documento = await montarDocumentoMdfe(empresaId, cargaId, grupo, usuarioId);
    const chaveDocumento = somenteDigitos(documento.chaveAcesso);
    const situacao = configuracoes.transmissao === 'NAO' ? 'PENDENTE_ERP' : 'PENDENTE_TRANSMISSAO';
    const statusTransmissao = configuracoes.transmissao === 'NAO' ? 'NAO_TRANSMITE' : 'AGUARDANDO_TRANSMISSAO';
    const registroMesmaChave = chaveDocumento.length === 44
      ? await consultarUm(
        `UPDATE logistica_mdfes
        SET carga_id = COALESCE(carga_id, $3),
          uf_destino = COALESCE(NULLIF(TRIM(uf_destino), ''), $4),
          situacao = COALESCE(NULLIF(TRIM(situacao), ''), $5),
          notas_selecionadas = $6::JSONB,
          percurso_ufs = $7::JSONB,
          payload_integracao = $8::JSONB,
          ambiente_transmissao = $9,
          serie_mdfe = $10,
          numero_mdfe = $11,
          chave_acesso = $12,
          xml_mdfe = COALESCE(NULLIF(xml_mdfe, ''), $13),
          liberado_erp = COALESCE(liberado_erp, $14),
          valor_total = $15,
          peso_total = $16,
          cubagem_total = $17,
          quantidade_volumes = $18,
          placa_veiculo = COALESCE(NULLIF(TRIM(placa_veiculo), ''), $19),
          motorista = COALESCE(NULLIF(TRIM(motorista), ''), $20),
          cpf_motorista = COALESCE(NULLIF(TRIM(cpf_motorista), ''), $21),
          alterado_em = NOW(),
          alterado_por_usuario_id = $22
        WHERE empresa_id = $1
          AND excluido = FALSE
          AND REGEXP_REPLACE(TRIM(COALESCE(chave_acesso, '')), '\\D', '', 'g') = $2
        RETURNING *`,
        [
          empresaId,
          chaveDocumento,
          cargaId,
          ufDestino,
          situacao,
          JSON.stringify(documento.notas ?? []),
          JSON.stringify(documento.percursoMdfe ?? []),
          JSON.stringify({ ...grupo, ambiente_transmissao: configuracoes.transmissao, chave_acesso: chaveDocumento }),
          configuracoes.transmissao,
          configuracoes.serie,
          documento.numeroMdfe,
          chaveDocumento,
          documento.xml,
          configuracoes.transmissao === 'NAO',
          documento.valorTotal,
          documento.pesoTotal,
          documento.cubagemTotal,
          documento.quantidadeVolumes,
          texto(documento.carga?.placa) || null,
          texto(documento.carga?.motorista_nome) || null,
          somenteDigitos(documento.carga?.motorista_cpf) || null,
          usuarioId
        ]
      )
      : null;
    if (registroMesmaChave) {
      await sincronizarNotasMdfeLogistica(Number((registroMesmaChave as any)?.id), usuarioId);
      criadas.push(registroMesmaChave);
      continue;
    }
    const registro = await consultarUm(
      `INSERT INTO logistica_mdfes (
        loja_emitente, serie, numero, modelo, situacao_mdfe, data_hora_emissao, uf_carregamento, uf_descarga, placa_veiculo, motorista, cpf_motorista,
        empresa_id, carga_id, uf_destino, situacao, notas_selecionadas, percurso_ufs, payload_integracao, criado_por_usuario_id,
        ambiente_transmissao, serie_mdfe, numero_mdfe, chave_acesso, xml_mdfe, status_transmissao, liberado_erp,
        valor_total, peso_total, cubagem_total, quantidade_volumes
      )
      VALUES ($1, $2, $3, $4, $5, NOW(), $6, $7, $8, $9, $10,
        $11, $12, $13, $14, $15::JSONB, $16::JSONB, $17::JSONB, $18, $19, $20, $21, $22, $23, $24, $25,
        $26, $27, $28, $29)
      RETURNING *`,
      [
        '11',
        configuracoes.serie,
        documento.numeroMdfe,
        '58',
        statusTransmissao,
        documento.configuracoes.ufCarregamento,
        ufDestino,
        texto(documento.carga?.placa) || null,
        texto(documento.carga?.motorista_nome) || null,
        somenteDigitos(documento.carga?.motorista_cpf) || null,
        empresaId,
        cargaId,
        ufDestino,
        situacao,
        JSON.stringify(documento.notas ?? []),
        JSON.stringify(documento.percursoMdfe ?? []),
        JSON.stringify({ ...grupo, ambiente_transmissao: configuracoes.transmissao, chave_acesso: chaveDocumento }),
        usuarioId
        ,
        configuracoes.transmissao,
        configuracoes.serie,
        documento.numeroMdfe,
        chaveDocumento,
        documento.xml,
        statusTransmissao,
        configuracoes.transmissao === 'NAO',
        documento.valorTotal,
        documento.pesoTotal,
        documento.cubagemTotal,
        documento.quantidadeVolumes
      ]
    );
    await sincronizarNotasMdfeLogistica(Number((registro as any)?.id), usuarioId);
    criadas.push(registro);
  }

  if (['HOMOLOGACAO', 'PRODUCAO'].includes(configuracoes.transmissao)) {
    for (const solicitacao of criadas) {
      try {
        transmissoes.push(await transmitirMdfeLogistica(empresaId, Number(solicitacao.id), usuarioId));
      } catch (error) {
        errosTransmissao.push(`UF ${texto(solicitacao.uf_destino) || '-'}: ${error instanceof Error ? error.message : 'falha ao transmitir MDF-e.'}`);
      }
    }
  }

  const idsCriadas = criadas.map((solicitacao) => Number(solicitacao.id)).filter((id) => Number.isFinite(id));
  const mdfesAtualizados = idsCriadas.length
    ? await consultar<any>(
      `SELECT id, status_transmissao, situacao, situacao_mdfe
      FROM logistica_mdfes
      WHERE empresa_id = $1
        AND id = ANY($2::BIGINT[])
        AND excluido = FALSE`,
      [empresaId, idsCriadas]
    )
    : [];
  const todasCriadasConcluidas = idsCriadas.length > 0 && mdfesAtualizados.length === idsCriadas.length && mdfesAtualizados.every((mdfe) => {
    const statusFinal = maiusculo(mdfe.status_transmissao || mdfe.situacao || mdfe.situacao_mdfe);
    return statusFinal.includes('AUTORIZADO') || statusFinal.includes('FISCALIZACAO') || statusFinal.includes('ENCERR') || statusFinal.includes('CANCEL');
  });
  if (todasCriadasConcluidas) {
    errosTransmissao.length = 0;
  }

  const statusCarga = errosTransmissao.length
    ? 'Erro transmissao MDF-e'
    : configuracoes.transmissao === 'NAO'
      ? 'Aguardando ERP'
      : 'MDF-e transmitido';
  await consultar(`UPDATE logistica_cargas SET status_consolidado = $3, alterado_em = NOW(), alterado_por_usuario_id = $2 WHERE id = $1`, [cargaId, usuarioId, statusCarga]);

  if (errosTransmissao.length) {
    throw new Error(`MDF-e gerado por UF, mas houve falha na transmissao individual. ${errosTransmissao.join(' ')}`);
  }

  return { solicitacoes: criadas, transmissoes: transmissoes.length ? transmissoes : mdfesAtualizados };
}

export async function transmitirMdfeLogistica(empresaId: number, solicitacaoId: number, usuarioId: number) {
  let solicitacao = await consultarUm<any>(
    `SELECT *
    FROM logistica_mdfes
    WHERE id = $1
      AND empresa_id = $2
      AND excluido = FALSE`,
    [solicitacaoId, empresaId]
  );
  if (!solicitacao) throw new Error('Solicitacao de MDF-e nao localizada.');
  if (!['HOMOLOGACAO', 'PRODUCAO'].includes(texto(solicitacao.ambiente_transmissao))) {
    throw new Error('Esta solicitacao esta configurada para nao transmitir MDF-e.');
  }
  if (!texto(solicitacao.xml_mdfe)) throw new Error('XML do MDF-e nao foi gerado.');
  const configuracoes = configMdfe(await listarConfiguracoesLogistica(empresaId));
  const xmlAtualMdfe = texto(solicitacao.xml_mdfe);
  const idMdfe = xmlAtualMdfe.match(/<infMDFe[^>]*\sId="([^"]+)"/)?.[1] ?? '';
  const ideMdfe = xmlAtualMdfe.match(/<ide>([\s\S]*?)<\/ide>/)?.[1] ?? '';
  const ufInicioXml = xmlAtualMdfe.match(/<UFIni>(.*?)<\/UFIni>/)?.[1] ?? configuracoes.ufCarregamento;
  const ufDestinoXml = xmlAtualMdfe.match(/<UFFim>(.*?)<\/UFFim>/)?.[1] ?? solicitacao.uf_destino;
  const percursoEsperado = await obterPercursoMdfe(empresaId, ufDestinoXml, ufInicioXml, solicitacao.percurso_ufs);
  const percursoAtual = Array.from(xmlAtualMdfe.matchAll(/<UFPer>(.*?)<\/UFPer>/g)).map((match) => maiusculo(match[1]));
  const percursoDivergente = JSON.stringify(percursoAtual) !== JSON.stringify(percursoEsperado);
  const statusSolicitacao = maiusculo(solicitacao.status_transmissao || solicitacao.situacao || solicitacao.situacao_mdfe);
  const mensagemRejeicao = maiusculo(solicitacao.mensagem_transmissao)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  const rejeicaoMunicipioDivergente = statusSolicitacao.includes('REJEIT') && mensagemRejeicao.includes('CODIGO DE MUNICIPIO DIVERGE');
  const rejeicaoMunicipioDuplicado = statusSolicitacao.includes('REJEIT') && mensagemRejeicao.includes('MUNICIPIO DE DESCARREGAMENTO DUPLICADO');
  const xmlAntigoOuInvalido = !/^MDFe\d{44}$/.test(idMdfe)
    || !/^\d{44}$/.test(texto(solicitacao.chave_acesso))
    || !/<cUF>\d{2}<\/cUF>/.test(ideMdfe)
    || !/<cDV>\d<\/cDV>/.test(ideMdfe)
    || !/<dhEmi>\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}<\/dhEmi>/.test(ideMdfe)
    || /<enderEmit>[\s\S]*<(?:cPais|xPais)>/.test(xmlAtualMdfe)
    || /<veicTracao>[\s\S]*<tpRod>[\s\S]*<condutor>/.test(xmlAtualMdfe)
    || !/<veicTracao>[\s\S]*<condutor>[\s\S]*<tpRod>/.test(xmlAtualMdfe)
    || !/<veicTracao>[\s\S]*<tpCar>/.test(xmlAtualMdfe)
    || percursoDivergente
    || /<condutor>(?![\s\S]*<CPF>\d{11}<\/CPF>)[\s\S]*?<\/condutor>/.test(xmlAtualMdfe)
    || /<placa>[^<]*[^A-Z0-9][^<]*<\/placa>/.test(xmlAtualMdfe)
    || /<ide>\s*<tpAmb>/.test(xmlAtualMdfe)
    || /<vCarga>\d{14,}(?:\.\d+)?<\/vCarga>/.test(xmlAtualMdfe)
    || /<qCarga>\d{14,}(?:\.\d+)?<\/qCarga>/.test(xmlAtualMdfe)
    || rejeicaoMunicipioDivergente
    || rejeicaoMunicipioDuplicado;
  if (xmlAntigoOuInvalido) {
    const documento = await montarDocumentoMdfe(empresaId, Number(solicitacao.carga_id), {
      uf_destino: solicitacao.uf_destino,
      notas: Array.isArray(solicitacao.notas_selecionadas) ? solicitacao.notas_selecionadas : []
    }, usuarioId);
    solicitacao = await consultarUm<any>(
      `UPDATE logistica_mdfes
      SET numero = $3,
        numero_mdfe = $3,
        chave_acesso = $4,
        xml_mdfe = $5,
        percurso_ufs = $7::JSONB,
        notas_selecionadas = $8::JSONB,
        xml_assinado = NULL,
        status_transmissao = 'AGUARDANDO_TRANSMISSAO',
        situacao = 'PENDENTE_TRANSMISSAO',
        mensagem_transmissao = 'XML antigo corrigido e regenerado antes da transmissao.',
        alterado_em = NOW(),
        alterado_por_usuario_id = $6
      WHERE id = $1
        AND empresa_id = $2
      RETURNING *`,
      [solicitacaoId, empresaId, documento.numeroMdfe, documento.chaveAcesso, documento.xml, usuarioId, JSON.stringify(documento.percursoMdfe ?? []), JSON.stringify(documento.notas ?? [])]
    );
    await sincronizarNotasMdfeLogistica(Number(solicitacaoId), usuarioId);
  }
  const certificado = await carregarCertificadoMdfe(configuracoes);
  const xmlAssinado = inserirQrCodeMdfe(
    assinarXmlMdfe(String(solicitacao.xml_mdfe), certificado),
    solicitacao.chave_acesso,
    solicitacao.ambiente_transmissao
  );
  const urlServico = solicitacao.ambiente_transmissao === 'PRODUCAO' ? configuracoes.wsProducao : configuracoes.wsHomologacao;
  await consultar(
    `UPDATE logistica_mdfes
    SET status_transmissao = 'TRANSMITINDO',
      xml_assinado = $3,
      mensagem_transmissao = 'XML assinado. Enviando para autorizador SEFAZ.',
      alterado_em = NOW(),
      alterado_por_usuario_id = $4
    WHERE id = $1 AND empresa_id = $2`,
    [solicitacaoId, empresaId, xmlAssinado, usuarioId]
  );

  let retorno: Awaited<ReturnType<typeof enviarSoapMdfe>>;
  try {
    retorno = await enviarSoapMdfe(urlServico, xmlAssinado, certificado);
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao transmitir MDF-e para a SEFAZ.';
    await consultar(
      `UPDATE logistica_mdfes
      SET situacao = 'ERRO_TRANSMISSAO',
        status_transmissao = 'ERRO_TRANSMISSAO',
        mensagem_transmissao = $3,
        retorno_sefaz = $4::JSONB,
        alterado_em = NOW(),
        alterado_por_usuario_id = $5
      WHERE id = $1
        AND empresa_id = $2`,
      [solicitacaoId, empresaId, mensagem, JSON.stringify({ erro: mensagem }), usuarioId]
    );
    throw error;
  }
  const autorizado = retorno.cStat === '100';
  const status = autorizado ? 'AUTORIZADO' : retorno.cStat === '103' || retorno.cStat === '104' || retorno.cStat === '105' ? 'AGUARDANDO_AUTORIZACAO' : 'REJEITADO';
  if (!autorizado) {
    try {
      const ambiente = solicitacao.ambiente_transmissao === 'PRODUCAO' ? 'PRODUCAO' : 'HOMOLOGACAO';
      const tpAmb = ambiente === 'PRODUCAO' ? '1' : '2';
      const chaveConsulta = somenteDigitos(solicitacao.chave_acesso);
      const xmlConsulta = `<?xml version="1.0" encoding="UTF-8"?><consSitMDFe xmlns="http://www.portalfiscal.inf.br/mdfe" versao="3.00"><tpAmb>${tpAmb}</tpAmb><xServ>CONSULTAR</xServ><chMDFe>${chaveConsulta}</chMDFe></consSitMDFe>`;
      const respostaConsulta = await enviarSoapConsultaMdfe(urlServico, xmlConsulta, certificado);
      const eventosConsulta = eventosConsultaMdfe(respostaConsulta, chaveConsulta);
      const possuiAutorizacao = eventosConsulta.some((evento) => evento.tipo_evento === 'AUTORIZACAO');
      if (possuiAutorizacao) {
        for (const evento of eventosConsulta) {
          await registrarEventoMdfeLogistica({
            empresaId,
            solicitacaoMdfeId: null,
            mdfeId: solicitacaoId,
            chaveAcesso: chaveConsulta,
            tipoEvento: evento.tipo_evento,
            codigoEvento: evento.codigo_evento,
            descricaoEvento: evento.descricao_evento,
            cStat: evento.cstat,
            xMotivo: evento.xmotivo,
            protocolo: evento.protocolo,
            dataHoraEvento: evento.data_hora_evento,
            origem: 'SEFAZ',
            payload: { ...evento.payload, resposta: respostaConsulta, retorno_transmissao: retorno },
            usuarioId
          });
        }
        const autorizacao = eventosConsulta.find((evento) => maiusculo(evento.tipo_evento) === 'AUTORIZACAO');
        if (autorizacao) await aplicarEventoMdfeLogistica(empresaId, chaveConsulta, autorizacao, usuarioId);
        const ultimo = eventoPrioritarioMdfe(eventosConsulta);
        await aplicarEventoMdfeLogistica(empresaId, chaveConsulta, ultimo, usuarioId);
        await consultar(
          `UPDATE logistica_mdfes
          SET retorno_sefaz = $3::JSONB,
            mensagem_transmissao = COALESCE($4, mensagem_transmissao),
            liberado_erp = TRUE,
            alterado_em = NOW(),
            alterado_por_usuario_id = $5
          WHERE id = $1
            AND empresa_id = $2`,
          [
            solicitacaoId,
            empresaId,
            JSON.stringify({ cStat: retorno.cStat, xMotivo: retorno.xMotivo, protocolo: retorno.protocolo, resposta: retorno.resposta, consulta: respostaConsulta }),
            texto(ultimo.xmotivo || ultimo.descricao_evento) || 'MDF-e confirmado na SEFAZ apos consulta.',
            usuarioId
          ]
        );
        return consultarUm<any>(
          `SELECT *
          FROM logistica_mdfes
          WHERE id = $1
            AND empresa_id = $2
            AND excluido = FALSE`,
          [solicitacaoId, empresaId]
        );
      }
    } catch {
      // Mantem o retorno original da transmissao quando a consulta complementar nao confirma autorizacao.
    }
  }
  const registro = await consultarUm(
    `UPDATE logistica_mdfes
    SET situacao = $3,
      status_transmissao = $4,
      mensagem_transmissao = $5,
      protocolo_autorizacao = COALESCE($6, protocolo_autorizacao),
      data_hora_autorizacao = CASE WHEN $7::BOOLEAN THEN COALESCE($10::TIMESTAMPTZ, NOW()) ELSE data_hora_autorizacao END,
      data_hora_emissao = CASE WHEN $7::BOOLEAN THEN COALESCE($10::TIMESTAMPTZ, NOW()) ELSE data_hora_emissao END,
      retorno_sefaz = $8::JSONB,
      liberado_erp = $7,
      alterado_em = NOW(),
      alterado_por_usuario_id = $9
    WHERE id = $1
      AND empresa_id = $2
    RETURNING *`,
    [
      solicitacaoId,
      empresaId,
      autorizado ? 'AUTORIZADO' : status,
      status,
      retorno.xMotivo || 'Retorno recebido da SEFAZ.',
      retorno.protocolo || null,
      autorizado,
      JSON.stringify({ cStat: retorno.cStat, xMotivo: retorno.xMotivo, protocolo: retorno.protocolo, resposta: retorno.resposta }),
      usuarioId,
      retorno.dataHoraAutorizacao || null
    ]
  );
  if (!autorizado) {
    throw new Error(`Rejeicao: ${motivoSefazLegivel(retorno.xMotivo, retorno.cStat)}`);
  }
  await registrarEventoMdfeLogistica({
    empresaId,
    solicitacaoMdfeId: solicitacaoId,
    chaveAcesso: registro?.chave_acesso,
    tipoEvento: 'AUTORIZACAO',
    codigoEvento: '110100',
    descricaoEvento: 'Autorizacao de uso',
    cStat: retorno.cStat,
    xMotivo: retorno.xMotivo,
    protocolo: retorno.protocolo,
    dataHoraEvento: registro?.data_hora_autorizacao,
    origem: 'PORTAL',
    payload: { cStat: retorno.cStat, xMotivo: retorno.xMotivo, protocolo: retorno.protocolo },
    xmlEvento: retorno.resposta,
    usuarioId
  });
  return registro;
}

export async function registrarAutorizacaoMdfeLogistica(empresaId: number, solicitacaoId: number, usuarioId: number, dados: FiltrosLogistica) {
  const protocolo = texto(dados.protocolo_autorizacao);
  if (!protocolo) throw new Error('Informe o protocolo de autorizacao retornado pela SEFAZ.');
  const registro = await consultarUm<any>(
    `UPDATE logistica_mdfes
    SET situacao = 'AUTORIZADO',
      status_transmissao = 'AUTORIZADO',
      protocolo_autorizacao = $3,
      data_hora_autorizacao = COALESCE($4::TIMESTAMPTZ, NOW()),
      data_hora_emissao = COALESCE($4::TIMESTAMPTZ, NOW()),
      retorno_sefaz = COALESCE($5::JSONB, retorno_sefaz),
      liberado_erp = TRUE,
      alterado_em = NOW(),
      alterado_por_usuario_id = $6
    WHERE id = $1
      AND empresa_id = $2
    RETURNING *`,
    [solicitacaoId, empresaId, protocolo, texto(dados.data_hora_autorizacao) || null, dados.retorno_sefaz ? JSON.stringify(dados.retorno_sefaz) : null, usuarioId]
  );
  await registrarEventoMdfeLogistica({
    empresaId,
    solicitacaoMdfeId: solicitacaoId,
    chaveAcesso: registro?.chave_acesso,
    tipoEvento: 'AUTORIZACAO',
    codigoEvento: '110100',
    descricaoEvento: 'Autorizacao de uso registrada manualmente',
    protocolo,
    dataHoraEvento: registro?.data_hora_autorizacao,
    origem: 'PORTAL',
    payload: dados.retorno_sefaz ?? {},
    usuarioId
  });
  return registro;
}

export async function cancelarSolicitacaoMdfeLogistica(empresaId: number, solicitacaoId: number, usuarioId: number, motivo = '') {
  let justificativa = texto(motivo) || 'Cancelamento operacional solicitado no Control S Hub.';
  if (justificativa.length < 15) justificativa = `Cancelamento do MDF-e: ${justificativa}`;
  justificativa = justificativa.slice(0, 255);
  const solicitacao = await consultarUm<any>(
    `SELECT *
    FROM logistica_mdfes
    WHERE id = $1
      AND empresa_id = $2
      AND excluido = FALSE`,
    [solicitacaoId, empresaId]
  );
  if (!solicitacao) throw new Error('Solicitacao de MDF-e nao localizada para cancelamento.');
  const statusAtual = maiusculo(solicitacao.status_transmissao || solicitacao.situacao);
  if (statusAtual.includes('CANCEL')) return solicitacao;

  let protocoloCancelamento: string | null = null;
  let retornoCancelamento: unknown = null;
  const exigeEventoFiscal = statusAtual.includes('AUTORIZADO') && ['HOMOLOGACAO', 'PRODUCAO'].includes(texto(solicitacao.ambiente_transmissao));
  if (exigeEventoFiscal) {
    if (!somenteDigitos(solicitacao.chave_acesso) || somenteDigitos(solicitacao.chave_acesso).length !== 44) {
      throw new Error('MDF-e autorizado sem chave de acesso valida para enviar cancelamento fiscal.');
    }
    if (!texto(solicitacao.protocolo_autorizacao)) {
      throw new Error('MDF-e autorizado sem protocolo de autorizacao. Nao e possivel cancelar na SEFAZ.');
    }
    const configuracoes = configMdfe(await listarConfiguracoesLogistica(empresaId));
    const empresa = await consultarUm<any>(`SELECT * FROM empresas WHERE id = $1 AND excluido = FALSE`, [empresaId]);
    const cnpjEmitente = configuracoes.emitenteCnpj || somenteDigitos(empresa?.cnpj);
    const chave = somenteDigitos(solicitacao.chave_acesso);
    const tpAmb = texto(solicitacao.ambiente_transmissao) === 'PRODUCAO' ? '1' : '2';
    const idEvento = `ID110111${chave}01`;
    const xmlEvento = `<?xml version="1.0" encoding="UTF-8"?>
<eventoMDFe xmlns="http://www.portalfiscal.inf.br/mdfe" versao="3.00">
    <infEvento Id="${xmlSeguro(idEvento)}">
      <cOrgao>${xmlSeguro(chave.slice(0, 2))}</cOrgao>
      <tpAmb>${tpAmb}</tpAmb>
      <CNPJ>${cnpjEmitente.padStart(14, '0')}</CNPJ>
      <chMDFe>${chave}</chMDFe>
      <dhEvento>${dataHoraMdfe()}</dhEvento>
      <tpEvento>110111</tpEvento>
      <nSeqEvento>1</nSeqEvento>
      <detEvento versaoEvento="3.00">
        <evCancMDFe>
          <descEvento>Cancelamento</descEvento>
          <nProt>${xmlSeguro(solicitacao.protocolo_autorizacao)}</nProt>
          <xJust>${xmlSeguro(justificativa)}</xJust>
        </evCancMDFe>
      </detEvento>
    </infEvento>
</eventoMDFe>`;
    const certificado = await carregarCertificadoMdfe(configuracoes);
    const xmlEventoAssinado = assinarXmlEventoMdfe(xmlEvento, certificado);
    const urlServico = solicitacao.ambiente_transmissao === 'PRODUCAO' ? configuracoes.wsProducao : configuracoes.wsHomologacao;
    const retorno = await enviarSoapEventoMdfe(urlServico, xmlEventoAssinado, certificado);
    retornoCancelamento = { cStat: retorno.cStat, xMotivo: retorno.xMotivo, protocolo: retorno.protocolo, resposta: retorno.resposta, xml_evento: xmlEventoAssinado };
    if (!['135', '136', '155'].includes(retorno.cStat)) {
      await consultar(
        `UPDATE logistica_mdfes
        SET mensagem_transmissao = $3,
          retorno_sefaz = $4::JSONB,
          alterado_em = NOW(),
          alterado_por_usuario_id = $5
        WHERE id = $1
          AND empresa_id = $2`,
        [solicitacaoId, empresaId, `Cancelamento rejeitado: ${motivoSefazLegivel(retorno.xMotivo, retorno.cStat)}`, JSON.stringify(retornoCancelamento), usuarioId]
      );
      throw new Error(`Cancelamento rejeitado: ${motivoSefazLegivel(retorno.xMotivo, retorno.cStat)}`);
    }
    protocoloCancelamento = retorno.protocolo || null;
    if (!protocoloCancelamento) {
      throw new Error('Cancelamento autorizado pela SEFAZ, mas o protocolo nao foi retornado. Verifique o retorno do evento antes de marcar como cancelado.');
    }
  }

  const registro = await consultarUm<any>(
    `UPDATE logistica_mdfes
    SET situacao = 'CANCELADO',
      status_transmissao = 'CANCELADO',
      mensagem_transmissao = $3,
      liberado_erp = FALSE,
      data_hora_cancelamento = NOW(),
      protocolo_cancelamento = $4,
      retorno_sefaz = COALESCE($5::JSONB, retorno_sefaz),
      alterado_em = NOW(),
      alterado_por_usuario_id = $6
    WHERE id = $1
      AND empresa_id = $2
      AND excluido = FALSE
    RETURNING *`,
    [solicitacaoId, empresaId, justificativa, protocoloCancelamento, retornoCancelamento ? JSON.stringify(retornoCancelamento) : null, usuarioId]
  );
  await registrarEventoMdfeLogistica({
    empresaId,
    solicitacaoMdfeId: solicitacaoId,
    chaveAcesso: registro?.chave_acesso,
    tipoEvento: 'CANCELAMENTO',
    codigoEvento: '110111',
    descricaoEvento: 'Cancelamento',
    cStat: (retornoCancelamento as any)?.cStat,
    xMotivo: (retornoCancelamento as any)?.xMotivo || justificativa,
    protocolo: protocoloCancelamento,
    dataHoraEvento: registro?.data_hora_cancelamento,
    origem: 'PORTAL',
    payload: retornoCancelamento ?? { justificativa },
    xmlEvento: (retornoCancelamento as any)?.xml_evento,
    usuarioId
  });
  return registro;
}

function dataEncerramentoMdfe() {
  const agora = new Date();
  const ano = agora.getFullYear();
  const mes = String(agora.getMonth() + 1).padStart(2, '0');
  const dia = String(agora.getDate()).padStart(2, '0');
  return `${ano}-${mes}-${dia}`;
}

function municipioEncerramentoMdfe(solicitacao: any) {
  const xmlMdfe = texto(solicitacao?.xml_mdfe) || texto(solicitacao?.xml_assinado);
  const municipios = Array.from(xmlMdfe.matchAll(/<infMunDescarga>[\s\S]*?<cMunDescarga>(\d{7})<\/cMunDescarga>[\s\S]*?<\/infMunDescarga>/g))
    .map((match) => match[1])
    .filter(Boolean);
  if (municipios.length) return municipios[municipios.length - 1];

  const notas = Array.isArray(solicitacao?.notas_selecionadas) ? solicitacao.notas_selecionadas : [];
  const notaComMunicipio = notas.find((nota: any) => somenteDigitos(nota?.codigo_municipio_destino || nota?.codigo_municipio || nota?.municipio_codigo).length === 7);
  const codigoNota = notaComMunicipio ? somenteDigitos(notaComMunicipio.codigo_municipio_destino || notaComMunicipio.codigo_municipio || notaComMunicipio.municipio_codigo) : '';
  if (codigoNota) return codigoNota;

  throw new Error('Nao foi possivel identificar o municipio de encerramento do MDF-e.');
}

export async function encerrarSolicitacaoMdfeLogistica(empresaId: number, solicitacaoId: number, usuarioId: number, motivo = '') {
  const justificativa = texto(motivo) || 'MDF-e encerrado operacionalmente no HUB.';
  const solicitacao = await consultarUm<any>(
    `SELECT *
    FROM logistica_mdfes
    WHERE id = $1
      AND empresa_id = $2
      AND excluido = FALSE`,
    [solicitacaoId, empresaId]
  );
  if (!solicitacao) throw new Error('Solicitacao de MDF-e nao localizada para encerramento.');
  const statusAtual = maiusculo(solicitacao.status_transmissao || solicitacao.situacao);
  if (statusAtual.includes('CANCEL')) throw new Error('MDF-e cancelado nao pode ser encerrado.');
  if (statusAtual.includes('ENCERR') && texto(solicitacao.protocolo_encerramento)) return solicitacao;

  let protocoloEncerramento: string | null = null;
  let retornoEncerramento: unknown = null;
  const exigeEventoFiscal = ['HOMOLOGACAO', 'PRODUCAO'].includes(texto(solicitacao.ambiente_transmissao));
  if (exigeEventoFiscal) {
    const chave = somenteDigitos(solicitacao.chave_acesso);
    if (chave.length !== 44) {
      throw new Error('MDF-e autorizado sem chave de acesso valida para enviar encerramento fiscal.');
    }
    if (!texto(solicitacao.protocolo_autorizacao)) {
      throw new Error('MDF-e autorizado sem protocolo de autorizacao. Nao e possivel encerrar na SEFAZ.');
    }
    const configuracoes = configMdfe(await listarConfiguracoesLogistica(empresaId));
    const empresa = await consultarUm<any>(`SELECT * FROM empresas WHERE id = $1 AND excluido = FALSE`, [empresaId]);
    const cnpjEmitente = configuracoes.emitenteCnpj || somenteDigitos(empresa?.cnpj);
    const tpAmb = texto(solicitacao.ambiente_transmissao) === 'PRODUCAO' ? '1' : '2';
    const cUfEncerramento = codigosUfIbge[maiusculo(solicitacao.uf_destino)] || chave.slice(0, 2);
    const idEvento = `ID110112${chave}01`;
    const xmlEvento = `<?xml version="1.0" encoding="UTF-8"?>
<eventoMDFe xmlns="http://www.portalfiscal.inf.br/mdfe" versao="3.00">
    <infEvento Id="${xmlSeguro(idEvento)}">
      <cOrgao>${xmlSeguro(chave.slice(0, 2))}</cOrgao>
      <tpAmb>${tpAmb}</tpAmb>
      <CNPJ>${cnpjEmitente.padStart(14, '0')}</CNPJ>
      <chMDFe>${chave}</chMDFe>
      <dhEvento>${dataHoraMdfe()}</dhEvento>
      <tpEvento>110112</tpEvento>
      <nSeqEvento>1</nSeqEvento>
      <detEvento versaoEvento="3.00">
        <evEncMDFe>
          <descEvento>Encerramento</descEvento>
          <nProt>${xmlSeguro(solicitacao.protocolo_autorizacao)}</nProt>
          <dtEnc>${dataEncerramentoMdfe()}</dtEnc>
          <cUF>${xmlSeguro(cUfEncerramento)}</cUF>
          <cMun>${xmlSeguro(municipioEncerramentoMdfe(solicitacao))}</cMun>
        </evEncMDFe>
      </detEvento>
    </infEvento>
</eventoMDFe>`;
    const certificado = await carregarCertificadoMdfe(configuracoes);
    const xmlEventoAssinado = assinarXmlEventoMdfe(xmlEvento, certificado);
    const urlServico = solicitacao.ambiente_transmissao === 'PRODUCAO' ? configuracoes.wsProducao : configuracoes.wsHomologacao;
    const retorno = await enviarSoapEventoMdfe(urlServico, xmlEventoAssinado, certificado);
    retornoEncerramento = { cStat: retorno.cStat, xMotivo: retorno.xMotivo, protocolo: retorno.protocolo, resposta: retorno.resposta, xml_evento: xmlEventoAssinado };
    if (!['132', '135', '136'].includes(retorno.cStat)) {
      await consultar(
        `UPDATE logistica_mdfes
        SET mensagem_transmissao = $3,
          retorno_sefaz = $4::JSONB,
          alterado_em = NOW(),
          alterado_por_usuario_id = $5
        WHERE id = $1
          AND empresa_id = $2`,
        [solicitacaoId, empresaId, `Encerramento rejeitado: ${motivoSefazLegivel(retorno.xMotivo, retorno.cStat)}`, JSON.stringify(retornoEncerramento), usuarioId]
      );
      throw new Error(`Encerramento rejeitado: ${motivoSefazLegivel(retorno.xMotivo, retorno.cStat)}`);
    }
    protocoloEncerramento = retorno.protocolo || null;
    if (!protocoloEncerramento) {
      throw new Error('Encerramento autorizado pela SEFAZ, mas o protocolo nao foi retornado. Verifique o retorno do evento antes de marcar como encerrado.');
    }
  }

  const registro = await consultarUm<any>(
    `UPDATE logistica_mdfes
    SET situacao = 'ENCERRADO',
      status_transmissao = 'ENCERRADO',
      mensagem_transmissao = $3,
      liberado_erp = FALSE,
      data_hora_encerramento = NOW(),
      protocolo_encerramento = $4,
      retorno_sefaz = COALESCE($5::JSONB, retorno_sefaz),
      alterado_em = NOW(),
      alterado_por_usuario_id = $6
    WHERE id = $1
      AND empresa_id = $2
      AND excluido = FALSE
    RETURNING *`,
    [solicitacaoId, empresaId, justificativa, protocoloEncerramento, retornoEncerramento ? JSON.stringify(retornoEncerramento) : null, usuarioId]
  );
  await registrarEventoMdfeLogistica({
    empresaId,
    solicitacaoMdfeId: solicitacaoId,
    chaveAcesso: registro?.chave_acesso,
    tipoEvento: 'ENCERRAMENTO',
    codigoEvento: '110112',
    descricaoEvento: 'Encerramento',
    cStat: (retornoEncerramento as any)?.cStat,
    xMotivo: (retornoEncerramento as any)?.xMotivo || justificativa,
    protocolo: protocoloEncerramento,
    dataHoraEvento: registro?.data_hora_encerramento,
    origem: 'PORTAL',
    payload: retornoEncerramento ?? { justificativa },
    xmlEvento: (retornoEncerramento as any)?.xml_evento,
    usuarioId
  });
  return registro;
}

export async function removerNotaSolicitacaoMdfeLogistica(empresaId: number, solicitacaoId: number, notaId: number, usuarioId: number) {
  const solicitacao = await consultarUm<any>(
    `SELECT *
    FROM logistica_mdfes
    WHERE id = $1
      AND empresa_id = $2
      AND excluido = FALSE`,
    [solicitacaoId, empresaId]
  );
  if (!solicitacao) throw new Error('MDF-e nao localizado para remover nota.');
  const statusAtual = maiusculo(solicitacao.status_transmissao || solicitacao.situacao || solicitacao.situacao_mdfe);
  if (statusAtual.includes('AUTORIZADO') || statusAtual.includes('FISCALIZACAO') || statusAtual.includes('ENCERR') || statusAtual.includes('CANCEL')) {
    throw new Error('Nota so pode ser removida de MDF-e ainda nao autorizado, rejeitado ou pendente de transmissao.');
  }
  const notas = Array.isArray(solicitacao.notas_selecionadas) ? solicitacao.notas_selecionadas : [];
  if (notas.length <= 1) throw new Error('Nao e permitido remover a unica nota do MDF-e. Cancele/exclua o manifesto e gere novamente.');
  const notasAtualizadas = notas.filter((nota: any) => Number(nota.id ?? nota.nota_id) !== Number(notaId));
  if (notasAtualizadas.length === notas.length) throw new Error('Nota nao localizada neste MDF-e.');
  const documento = await montarDocumentoMdfe(empresaId, Number(solicitacao.carga_id), {
    uf_destino: solicitacao.uf_destino,
    notas: notasAtualizadas,
    percurso: solicitacao.percurso_ufs,
    percurso_ufs: solicitacao.percurso_ufs,
    numero_mdfe: solicitacao.numero_mdfe || solicitacao.numero,
    chave_acesso: solicitacao.chave_acesso
  }, usuarioId);
  const valorTotal = notasAtualizadas.reduce((total: number, nota: any) => total + Number(nota.valor_total ?? 0), 0);
  const pesoTotal = notasAtualizadas.reduce((total: number, nota: any) => total + Number(nota.peso_total ?? 0), 0);
  const cubagemTotal = notasAtualizadas.reduce((total: number, nota: any) => total + Number(nota.cubagem_total ?? 0), 0);
  const quantidadeVolumes = notasAtualizadas.reduce((total: number, nota: any) => total + Number(nota.quantidade_volumes ?? 0), 0);
  return consultarUm<any>(
    `UPDATE logistica_mdfes
    SET notas_selecionadas = $3::JSONB,
      percurso_ufs = $4::JSONB,
      payload_integracao = COALESCE(payload_integracao, '{}'::JSONB) || $5::JSONB,
      xml_mdfe = $6,
      xml_assinado = NULL,
      valor_total = $7,
      peso_total = $8,
      cubagem_total = $9,
      quantidade_volumes = $10,
      situacao = 'PENDENTE_TRANSMISSAO',
      status_transmissao = 'AGUARDANDO_TRANSMISSAO',
      mensagem_transmissao = 'Nota removida do MDF-e rejeitado. Transmita novamente.',
      liberado_erp = FALSE,
      retorno_sefaz = NULL,
      alterado_em = NOW(),
      alterado_por_usuario_id = $11
    WHERE id = $1
      AND empresa_id = $2
      AND excluido = FALSE
    RETURNING *`,
    [
      solicitacaoId,
      empresaId,
      JSON.stringify(notasAtualizadas),
      JSON.stringify(documento.percursoMdfe ?? []),
      JSON.stringify({ notas_removidas_mdfe: [{ nota_id: notaId, removido_em: new Date().toISOString(), usuario_id: usuarioId }] }),
      documento.xml,
      valorTotal,
      pesoTotal,
      cubagemTotal,
      quantidadeVolumes,
      usuarioId
    ]
  );
}

export async function obterDamdfeLogistica(empresaId: number, solicitacaoId: number) {
  const solicitacao = await consultarUm<any>(
    `SELECT s.*, c.numero_carga, c.data_carga, c.previsao_saida, c.descricao, c.observacao AS carga_observacao,
      v.placa, v.rntrc, v.uf_licenciamento_mdfe,
      m.nome AS motorista_nome, m.cpf AS motorista_cpf,
      e.razao_social, e.nome_fantasia, e.cnpj, e.caminho_logo
    FROM logistica_mdfes s
    INNER JOIN logistica_cargas c ON c.id = s.carga_id
    LEFT JOIN frota_veiculos v ON v.id = c.veiculo_id
    LEFT JOIN frota_motoristas m ON m.id = c.motorista_id
    INNER JOIN empresas e ON e.id = s.empresa_id
    WHERE s.id = $1
      AND s.empresa_id = $2
      AND s.excluido = FALSE`,
    [solicitacaoId, empresaId]
  );
  if (!solicitacao) throw new Error('MDF-e nao localizado para gerar DAMDFE.');
  const notas = Array.isArray(solicitacao.notas_selecionadas) ? solicitacao.notas_selecionadas : [];
  const configuracoes = configMdfe(await listarConfiguracoesLogistica(empresaId));
  return { solicitacao, notas, configuracoes };
}

export async function listarEdisTransportadoraLogistica(empresaId: number, filtros: FiltrosLogistica = {}) {
  const params: unknown[] = [empresaId];
  const where = ['e.empresa_id = $1', 'e.excluido = FALSE'];
  function add(condicao: string, valor: unknown) {
    params.push(valor);
    where.push(condicao.replace('?', `$${params.length}`));
  }
  if (texto(filtros.carga_id)) add('EXISTS (SELECT 1 FROM logistica_edi_notas en WHERE en.edi_id = e.id AND en.carga_id = ?::BIGINT AND en.ativo = TRUE AND en.excluido = FALSE)', texto(filtros.carga_id));
  if (texto(filtros.nota_id)) add('EXISTS (SELECT 1 FROM logistica_edi_notas en WHERE en.edi_id = e.id AND en.nota_id = ?::BIGINT AND en.ativo = TRUE AND en.excluido = FALSE)', texto(filtros.nota_id));
  if (texto(filtros.edi)) add(`LPAD(e.numero_edi::TEXT, 8, '0') ILIKE ?`, `%${texto(filtros.edi).padStart(8, '0')}%`);
  if (texto(filtros.transportadora_id)) add('e.transportadora_id = ?::BIGINT', texto(filtros.transportadora_id));
  if (texto(filtros.transportadora)) {
    const buscaTransportadora = `%${texto(filtros.transportadora)}%`;
    params.push(buscaTransportadora, buscaTransportadora, buscaTransportadora);
    where.push(`(e.transportadora_nome ILIKE $${params.length - 2} OR t.nome_fantasia ILIKE $${params.length - 1} OR t.razao_social ILIKE $${params.length})`);
  }
  if (texto(filtros.data_inicial)) add('e.criado_em::DATE >= ?::DATE', texto(filtros.data_inicial));
  if (texto(filtros.data_final)) add('e.criado_em::DATE <= ?::DATE', texto(filtros.data_final));
  if (texto(filtros.nota)) {
    const buscaNota = `%${texto(filtros.nota)}%`;
    params.push(buscaNota, buscaNota, buscaNota);
    where.push(`EXISTS (
      SELECT 1
      FROM logistica_edi_notas enf
      INNER JOIN logistica_notas_fiscais nff ON nff.id = enf.nota_id
      WHERE enf.edi_id = e.id
        AND enf.ativo = TRUE
        AND enf.excluido = FALSE
        AND nff.excluido = FALSE
        AND (nff.numero ILIKE $${params.length - 2} OR nff.chave_acesso ILIKE $${params.length - 1} OR COALESCE(nff.numero_pedido, '') ILIKE $${params.length})
    )`);
  }
  if (texto(filtros.carga)) {
    const buscaCarga = `%${texto(filtros.carga)}%`;
    params.push(buscaCarga, buscaCarga);
    where.push(`EXISTS (
      SELECT 1
      FROM logistica_edi_notas enc
      INNER JOIN logistica_cargas cc ON cc.id = enc.carga_id
      WHERE enc.edi_id = e.id
        AND enc.ativo = TRUE
        AND enc.excluido = FALSE
        AND cc.excluido = FALSE
        AND (cc.numero_carga::TEXT ILIKE $${params.length - 1} OR COALESCE(cc.descricao, '') ILIKE $${params.length})
    )`);
  }
  if (texto(filtros.busca)) {
    const busca = `%${texto(filtros.busca)}%`;
    params.push(busca, busca, busca, busca, busca);
    where.push(`(LPAD(e.numero_edi::TEXT, 8, '0') ILIKE $${params.length - 4}
      OR e.transportadora_nome ILIKE $${params.length - 3}
      OR t.razao_social ILIKE $${params.length - 2}
      OR EXISTS (
        SELECT 1
        FROM logistica_edi_notas enb
        INNER JOIN logistica_notas_fiscais nfb ON nfb.id = enb.nota_id
        LEFT JOIN logistica_cargas cb ON cb.id = enb.carga_id
        WHERE enb.edi_id = e.id
          AND enb.ativo = TRUE
          AND enb.excluido = FALSE
          AND (nfb.numero ILIKE $${params.length - 1} OR cb.numero_carga::TEXT ILIKE $${params.length})
      ))`);
  }

  return consultar(
    `SELECT e.*,
      LPAD(e.numero_edi::TEXT, 8, '0') AS codigo_edi,
      COALESCE(t.nome_fantasia, t.razao_social, e.transportadora_nome) AS transportadora_exibicao,
      COUNT(DISTINCT en.nota_id) FILTER (WHERE en.ativo = TRUE AND en.excluido = FALSE) AS quantidade_notas,
      COUNT(DISTINCT en.carga_id) FILTER (WHERE en.ativo = TRUE AND en.excluido = FALSE AND en.carga_id IS NOT NULL) AS quantidade_cargas,
      COALESCE(SUM(nf.valor_total) FILTER (WHERE en.ativo = TRUE AND en.excluido = FALSE), 0) AS valor_total,
      COALESCE(SUM(nf.peso_total) FILTER (WHERE en.ativo = TRUE AND en.excluido = FALSE), 0) AS peso_total,
      COALESCE(SUM(nf.cubagem_total) FILTER (WHERE en.ativo = TRUE AND en.excluido = FALSE), 0) AS cubagem_total,
      COALESCE(SUM(nf.quantidade_volumes) FILTER (WHERE en.ativo = TRUE AND en.excluido = FALSE), 0) AS quantidade_volumes,
      STRING_AGG(DISTINCT c.numero_carga::TEXT, ', ' ORDER BY c.numero_carga::TEXT) FILTER (WHERE c.id IS NOT NULL) AS cargas
    FROM logistica_edis_transportadora e
    LEFT JOIN transportadoras t ON t.id = e.transportadora_id
    LEFT JOIN logistica_edi_notas en ON en.edi_id = e.id
    LEFT JOIN logistica_notas_fiscais nf ON nf.id = en.nota_id
    LEFT JOIN logistica_cargas c ON c.id = en.carga_id
    WHERE ${where.join(' AND ')}
    GROUP BY e.id, t.id
    ORDER BY e.criado_em DESC, e.numero_edi DESC`,
    params
  );
}

export async function obterEdiTransportadoraLogistica(empresaId: number, ediId: number) {
  const edi = await consultarUm<any>(
    `SELECT e.*,
      LPAD(e.numero_edi::TEXT, 8, '0') AS codigo_edi,
      COALESCE(t.nome_fantasia, t.razao_social, e.transportadora_nome) AS transportadora_exibicao,
      t.documento AS transportadora_documento,
      t.responsavel AS transportadora_responsavel,
      emp.razao_social AS empresa_razao_social,
      emp.nome_fantasia AS empresa_nome_fantasia,
      emp.cnpj AS empresa_cnpj,
      emp.caminho_logo
    FROM logistica_edis_transportadora e
    LEFT JOIN transportadoras t ON t.id = e.transportadora_id
    INNER JOIN empresas emp ON emp.id = e.empresa_id
    WHERE e.id = $1
      AND e.empresa_id = $2
      AND e.excluido = FALSE`,
    [ediId, empresaId]
  );
  if (!edi) return null;
  const notas = await consultar(
    `SELECT en.id AS edi_nota_id,
      en.origem AS origem_edi,
      en.carga_id,
      c.numero_carga,
      c.descricao AS carga_descricao,
      nf.*,
      ${ufDestinoSql()} AS uf_destino,
      COALESCE(NULLIF(nf.cidade_local_entrega, ''), nf.municipio_cliente) AS cidade_destino
    FROM logistica_edi_notas en
    INNER JOIN logistica_notas_fiscais nf ON nf.id = en.nota_id
    LEFT JOIN logistica_cargas c ON c.id = en.carga_id
    WHERE en.edi_id = $1
      AND en.ativo = TRUE
      AND en.excluido = FALSE
      AND nf.excluido = FALSE
    ORDER BY c.numero_carga NULLS LAST, nf.numero`,
    [ediId]
  );
  return { ...edi, notas };
}

async function proximoNumeroEdiTransportadora(empresaId: number) {
  const linha = await consultarUm<{ proximo: string }>(
    `SELECT COALESCE(MAX(numero_edi), 0) + 1 AS proximo
    FROM logistica_edis_transportadora
    WHERE empresa_id = $1`,
    [empresaId]
  );
  return Number(linha?.proximo ?? 1);
}

export async function gerarEdisTransportadoraLogistica(empresaId: number, usuarioId: number, dados: FiltrosLogistica) {
  const cargasIds = Array.isArray(dados.carga_ids) ? dados.carga_ids.map((id) => Number(id)).filter(Boolean) : [];
  if (!cargasIds.length) throw new Error('Selecione ao menos uma carga para gerar EDI.');
  const pendentesInformados = Array.isArray(dados.pendentes) ? dados.pendentes : [];
  for (const item of pendentesInformados as any[]) {
    const notaId = Number(item.nota_id);
    if (!notaId || item.ignorar) continue;
    const transportadoraId = Number(item.transportadora_id);
    if (!transportadoraId) continue;
    const transportadora = await consultarUm<any>(
      `SELECT id, codigo_interno, COALESCE(nome_fantasia, razao_social) AS nome
      FROM transportadoras
      WHERE id = $1
        AND excluido = FALSE`,
      [transportadoraId]
    );
    if (transportadora) {
      await consultarUm(
        `UPDATE logistica_notas_fiscais
        SET transportadora_id = $2,
          transportadora_codigo = $3,
          transportadora_nome = $4,
          alterado_em = NOW(),
          alterado_por_usuario_id = $5
        WHERE id = $1
          AND empresa_id = $6
        RETURNING id`,
        [notaId, transportadora.id, transportadora.codigo_interno, transportadora.nome, usuarioId, empresaId]
      );
    }
  }

  const ignoradas = new Set((pendentesInformados as any[]).filter((item) => item.ignorar).map((item) => Number(item.nota_id)));
  const notas = await consultar<any>(
    `SELECT DISTINCT nf.id AS nota_id,
      cn.carga_id,
      nf.numero,
      nf.serie,
      nf.nome_cliente,
      nf.situacao_documento,
      nf.transportadora_id,
      nf.transportadora_codigo,
      nf.transportadora_nome,
      COALESCE(t.nome_fantasia, t.razao_social, nf.transportadora_nome) AS transportadora_exibicao
    FROM logistica_cargas_notas cn
    INNER JOIN logistica_cargas c ON c.id = cn.carga_id
    INNER JOIN logistica_notas_fiscais nf ON nf.id = cn.nota_id
    LEFT JOIN transportadoras t ON t.id = nf.transportadora_id
    WHERE cn.carga_id = ANY($1::BIGINT[])
      AND c.empresa_id = $2
      AND cn.excluido = FALSE
      AND cn.bloqueada = FALSE
      AND c.excluido = FALSE
      AND nf.excluido = FALSE
      AND UPPER(COALESCE(nf.situacao_documento, '')) = 'AUTORIZADO'
      AND UPPER(COALESCE(nf.serie, '')) NOT IN ('R', 'PV')
      AND NOT EXISTS (
        SELECT 1
        FROM logistica_edi_notas en
        INNER JOIN logistica_edis_transportadora e ON e.id = en.edi_id
        WHERE en.nota_id = nf.id
          AND en.ativo = TRUE
          AND en.excluido = FALSE
          AND e.excluido = FALSE
      )
    ORDER BY nf.transportadora_id NULLS FIRST, nf.transportadora_nome NULLS FIRST, nf.numero`,
    [cargasIds, empresaId]
  );
  const pendentes = notas
    .filter((nota) => !ignorasNumero(ignoradas, nota.nota_id) && !Number(nota.transportadora_id) && !texto(nota.transportadora_nome))
    .map((nota) => ({ nota_id: nota.nota_id, carga_id: nota.carga_id, numero: nota.numero, cliente: nota.nome_cliente }));
  if (pendentes.length) {
    return { pendentes_transportadora: pendentes, edis: [] };
  }

  const grupos = new Map<string, any[]>();
  for (const nota of notas) {
    if (ignorasNumero(ignoradas, nota.nota_id)) continue;
    const chave = Number(nota.transportadora_id) ? `ID:${nota.transportadora_id}` : `NOME:${texto(nota.transportadora_nome) || 'SEM_TRANSPORTADORA'}`;
    if (!grupos.has(chave)) grupos.set(chave, []);
    grupos.get(chave)!.push(nota);
  }
  const edis: any[] = [];
  let proximoNumero = await proximoNumeroEdiTransportadora(empresaId);
  for (const grupo of grupos.values()) {
    if (!grupo.length) continue;
    const base = grupo[0];
    const edi = await consultarUm<any>(
      `INSERT INTO logistica_edis_transportadora (
        empresa_id, numero_edi, transportadora_id, transportadora_codigo, transportadora_nome, criado_por_usuario_id
      ) VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING *, LPAD(numero_edi::TEXT, 8, '0') AS codigo_edi`,
      [empresaId, proximoNumero++, numero(base.transportadora_id), texto(base.transportadora_codigo) || null, texto(base.transportadora_exibicao || base.transportadora_nome) || null, usuarioId]
    );
    for (const nota of grupo) {
      await consultarUm(
        `INSERT INTO logistica_edi_notas (edi_id, carga_id, nota_id, origem, criado_por_usuario_id)
        VALUES ($1, $2, $3, 'AUTOMATICO', $4)
        ON CONFLICT (edi_id, nota_id)
        DO UPDATE SET ativo = TRUE, excluido = FALSE, alterado_em = NOW(), alterado_por_usuario_id = EXCLUDED.criado_por_usuario_id
        RETURNING id`,
        [edi.id, nota.carga_id, nota.nota_id, usuarioId]
      );
    }
    edis.push(await obterEdiTransportadoraLogistica(empresaId, Number(edi.id)));
  }
  return { edis, pendentes_transportadora: [] };
}

function ignorasNumero(conjunto: Set<number>, valor: unknown) {
  return conjunto.has(Number(valor));
}

export async function adicionarNotaEdiTransportadoraLogistica(empresaId: number, ediId: number, notaId: number, cargaId: number | null, usuarioId: number) {
  const edi = await consultarUm<any>(`SELECT * FROM logistica_edis_transportadora WHERE id = $1 AND empresa_id = $2 AND excluido = FALSE`, [ediId, empresaId]);
  if (!edi) throw new Error('EDI nao localizado.');
  const nota = await consultarUm<any>(
    `SELECT nf.*, ${ufDestinoSql()} AS uf_destino
    FROM logistica_notas_fiscais nf
    WHERE nf.id = $1
      AND nf.empresa_id = $2
      AND nf.excluido = FALSE`,
    [notaId, empresaId]
  );
  if (!nota) throw new Error('Nota nao localizada para incluir no EDI.');
  await consultarUm(
    `INSERT INTO logistica_edi_notas (edi_id, carga_id, nota_id, origem, criado_por_usuario_id)
    VALUES ($1, $2, $3, 'MANUAL', $4)
    ON CONFLICT (edi_id, nota_id)
    DO UPDATE SET ativo = TRUE, excluido = FALSE, origem = 'MANUAL', alterado_em = NOW(), alterado_por_usuario_id = EXCLUDED.criado_por_usuario_id
    RETURNING id`,
    [ediId, cargaId, notaId, usuarioId]
  );
  return obterEdiTransportadoraLogistica(empresaId, ediId);
}

export async function removerNotaEdiTransportadoraLogistica(empresaId: number, ediId: number, notaId: number, usuarioId: number) {
  const edi = await consultarUm(`SELECT id FROM logistica_edis_transportadora WHERE id = $1 AND empresa_id = $2 AND excluido = FALSE`, [ediId, empresaId]);
  if (!edi) throw new Error('EDI nao localizado.');
  await consultarUm(
    `UPDATE logistica_edi_notas
    SET ativo = FALSE,
      excluido = TRUE,
      excluido_em = NOW(),
      excluido_por_usuario_id = $4
    WHERE edi_id = $1
      AND nota_id = $2
      AND EXISTS (SELECT 1 FROM logistica_edis_transportadora e WHERE e.id = edi_id AND e.empresa_id = $3)
    RETURNING id`,
    [ediId, notaId, empresaId, usuarioId]
  );
  return obterEdiTransportadoraLogistica(empresaId, ediId);
}

export async function trocarTransportadoraNotasEdiLogistica(empresaId: number, ediId: number, notaIds: number[], transportadoraId: number, usuarioId: number) {
  const idsNotas = Array.from(new Set((notaIds ?? []).map((id) => Number(id)).filter(Boolean)));
  if (!idsNotas.length) throw new Error('Selecione ao menos uma nota para trocar a transportadora.');
  if (!transportadoraId) throw new Error('Informe a transportadora de destino.');

  const edi = await consultarUm<any>(`SELECT id FROM logistica_edis_transportadora WHERE id = $1 AND empresa_id = $2 AND excluido = FALSE`, [ediId, empresaId]);
  if (!edi) throw new Error('EDI nao localizado.');

  const transportadora = await consultarUm<any>(
    `SELECT id, codigo_interno, COALESCE(nome_fantasia, razao_social) AS nome
    FROM transportadoras
    WHERE id = $1
      AND excluido = FALSE`,
    [transportadoraId]
  );
  if (!transportadora) throw new Error('Transportadora nao localizada.');

  const notas = await consultar<any>(
    `SELECT en.nota_id,
      en.carga_id
    FROM logistica_edi_notas en
    INNER JOIN logistica_edis_transportadora e ON e.id = en.edi_id
    INNER JOIN logistica_notas_fiscais nf ON nf.id = en.nota_id
    WHERE en.edi_id = $1
      AND e.empresa_id = $2
      AND en.nota_id = ANY($3::BIGINT[])
      AND en.ativo = TRUE
      AND en.excluido = FALSE
      AND nf.excluido = FALSE`,
    [ediId, empresaId, idsNotas]
  );
  if (!notas.length) throw new Error('Nenhuma nota selecionada foi localizada neste EDI.');

  const proximoNumero = await proximoNumeroEdiTransportadora(empresaId);
  const novoEdi = await consultarUm<any>(
    `INSERT INTO logistica_edis_transportadora (
      empresa_id, numero_edi, transportadora_id, transportadora_codigo, transportadora_nome, criado_por_usuario_id
    ) VALUES ($1, $2, $3, $4, $5, $6)
    RETURNING id`,
    [empresaId, proximoNumero, transportadora.id, texto(transportadora.codigo_interno) || null, texto(transportadora.nome) || null, usuarioId]
  );
  if (!novoEdi) throw new Error('Nao foi possivel criar o novo EDI.');

  await consultar(
    `UPDATE logistica_notas_fiscais
    SET transportadora_id = $2,
      transportadora_codigo = $3,
      transportadora_nome = $4,
      alterado_em = NOW(),
      alterado_por_usuario_id = $5
    WHERE id = ANY($1::BIGINT[])
      AND empresa_id = $6`,
    [notas.map((nota) => Number(nota.nota_id)), transportadora.id, transportadora.codigo_interno, transportadora.nome, usuarioId, empresaId]
  );

  for (const nota of notas) {
    await consultarUm(
      `INSERT INTO logistica_edi_notas (edi_id, carga_id, nota_id, origem, criado_por_usuario_id)
      VALUES ($1, $2, $3, 'TROCA_TRANSPORTADORA', $4)
      ON CONFLICT (edi_id, nota_id)
      DO UPDATE SET ativo = TRUE, excluido = FALSE, origem = 'TROCA_TRANSPORTADORA', alterado_em = NOW(), alterado_por_usuario_id = EXCLUDED.criado_por_usuario_id
      RETURNING id`,
      [novoEdi.id, nota.carga_id, nota.nota_id, usuarioId]
    );
  }

  await consultar(
    `UPDATE logistica_edi_notas
    SET ativo = FALSE,
      excluido = TRUE,
      excluido_em = NOW(),
      excluido_por_usuario_id = $4,
      alterado_em = NOW(),
      alterado_por_usuario_id = $4
    WHERE edi_id = $1
      AND nota_id = ANY($2::BIGINT[])
      AND EXISTS (SELECT 1 FROM logistica_edis_transportadora e WHERE e.id = edi_id AND e.empresa_id = $3)`,
    [ediId, notas.map((nota) => Number(nota.nota_id)), empresaId, usuarioId]
  );

  const restantes = await consultarUm<{ total: string }>(
    `SELECT COUNT(*) AS total
    FROM logistica_edi_notas
    WHERE edi_id = $1
      AND ativo = TRUE
      AND excluido = FALSE`,
    [ediId]
  );
  const ediOrigemExcluido = Number(restantes?.total ?? 0) <= 0;
  if (ediOrigemExcluido) {
    await consultar(
      `UPDATE logistica_edis_transportadora
      SET excluido = TRUE,
        excluido_em = NOW(),
        excluido_por_usuario_id = $3,
        alterado_em = NOW(),
        alterado_por_usuario_id = $3
      WHERE id = $1
        AND empresa_id = $2`,
      [ediId, empresaId, usuarioId]
    );
  }

  return {
    edi_origem: ediOrigemExcluido ? null : await obterEdiTransportadoraLogistica(empresaId, ediId),
    edi_destino: await obterEdiTransportadoraLogistica(empresaId, Number(novoEdi.id)),
    edi_origem_excluido: ediOrigemExcluido
  };
}

export async function excluirEdiTransportadoraLogistica(empresaId: number, ediId: number, usuarioId: number) {
  const edi = await consultarUm(`SELECT id FROM logistica_edis_transportadora WHERE id = $1 AND empresa_id = $2 AND excluido = FALSE`, [ediId, empresaId]);
  if (!edi) throw new Error('EDI nao localizado.');

  await consultarUm(
    `UPDATE logistica_edis_transportadora
    SET excluido = TRUE,
      excluido_em = NOW(),
      excluido_por_usuario_id = $3,
      alterado_em = NOW(),
      alterado_por_usuario_id = $3
    WHERE id = $1
      AND empresa_id = $2
    RETURNING id`,
    [ediId, empresaId, usuarioId]
  );

  await consultar(
    `UPDATE logistica_edi_notas
    SET ativo = FALSE,
      excluido = TRUE,
      excluido_em = NOW(),
      excluido_por_usuario_id = $3,
      alterado_em = NOW(),
      alterado_por_usuario_id = $3
    WHERE edi_id = $1
      AND EXISTS (SELECT 1 FROM logistica_edis_transportadora e WHERE e.id = edi_id AND e.empresa_id = $2)`,
    [ediId, empresaId, usuarioId]
  );

  return { id: ediId, excluido: true };
}

export async function finalizarCargaLogistica(empresaId: number, cargaId: number, usuarioId: number) {
  const tipo=await consultarUm<{carga_transportadora:boolean}>('SELECT carga_transportadora FROM logistica_cargas WHERE id=$1 AND empresa_id=$2 AND NOT excluido AND NOT encerrada',[cargaId,empresaId]);
  if(!tipo)throw new Error('Carga não localizada ou já finalizada.');
  const pendencias = await listarPendenciasFinalizacaoCarga(empresaId, cargaId,tipo.carga_transportadora);
  if (pendencias.length) throw new Error(pendencias.join(' '));

  const finalizada=await consultarUm(
    `UPDATE logistica_cargas c
    SET encerrada = TRUE,
      data_hora_encerramento = NOW(),
      status_consolidado = 'Finalizada',
      alterado_em = NOW(),
      alterado_por_usuario_id = $3
    WHERE id = $1
      AND empresa_id = $2 AND NOT excluido AND NOT encerrada AND c.carga_transportadora=$4
      AND (NOT c.carga_transportadora OR NOT EXISTS(
        SELECT 1 FROM logistica_cargas_notas cn JOIN logistica_notas_fiscais nf ON nf.id=cn.nota_id
        WHERE cn.carga_id=c.id AND NOT cn.excluido AND NOT nf.excluido
        AND NOT EXISTS(SELECT 1 FROM logistica_edi_notas en JOIN logistica_edis_transportadora e ON e.id=en.edi_id WHERE en.carga_id=c.id AND en.nota_id=cn.nota_id AND en.ativo AND NOT en.excluido AND NOT e.excluido AND e.empresa_id=c.empresa_id)
      ))
    RETURNING c.*`,
    [cargaId, empresaId, usuarioId,tipo.carga_transportadora]
  );
  if(!finalizada)throw new Error('A carga foi alterada ou ainda possui notas sem EDI válido. Atualize a carga e confira as pendências.');return finalizada;
}

export async function reabrirCargaLogistica(empresaId: number, cargaId: number, usuarioId: number, motivo: string) {
  return consultarUm(
    `UPDATE logistica_cargas
    SET encerrada = FALSE,
      motivo_reabertura = $4,
      data_hora_reabertura = NOW(),
      reaberto_por_usuario_id = $3,
      status_consolidado = 'Em edicao'
    WHERE id = $1
      AND empresa_id = $2
    RETURNING *`,
    [cargaId, empresaId, usuarioId, texto(motivo)]
  );
}

export async function obterRomaneioLogistica(empresaId: number, cargaId: number) {
  const carga = await obterCargaLogistica(empresaId, cargaId);
  const notasAtivas = (carga?.notas ?? []).filter((nota: any) => !nota.bloqueada);
  const cargaAtiva = carga ? { ...carga, notas: notasAtivas } : carga;
  const notaIds = notasAtivas.map((nota: any) => Number(nota.nota_id)).filter(Boolean);
  const itens = notaIds.length
    ? await consultar(
      `SELECT *
      FROM logistica_notas_itens
      WHERE nota_id = ANY($1::BIGINT[])
        AND excluido = FALSE
      ORDER BY nota_id, sequencia_item`,
      [notaIds]
    )
    : [];
  return { carga: cargaAtiva, itens };
}

export async function listarProdutosNotaLogistica(empresaId: number, notaId: number) {
  const nota = await consultarUm(
    `SELECT nf.*,
      ${ufDestinoSql()} AS uf_destino,
      COALESCE(NULLIF(nf.cidade_local_entrega, ''), nf.municipio_cliente) AS cidade_destino,
      COALESCE(NULLIF(nf.codigo_municipio_local_entrega, ''), nf.codigo_municipio_cliente) AS codigo_municipio_destino,
      COALESCE(t.nome_fantasia, t.razao_social, nf.transportadora_nome) AS transportadora_exibicao,
      t.documento AS transportadora_documento
    FROM logistica_notas_fiscais nf
    LEFT JOIN transportadoras t ON t.id = nf.transportadora_id
    WHERE nf.id = $1
      AND nf.empresa_id = $2
      AND nf.excluido = FALSE`,
    [notaId, empresaId]
  );
  if (!nota) throw new Error('Nota fiscal nao localizada para consultar produtos.');

  const itens = await consultar(
    `SELECT *
    FROM logistica_notas_itens
    WHERE nota_id = $1
      AND excluido = FALSE
    ORDER BY sequencia_item, id`,
    [notaId]
  );

  return { nota, itens };
}

