import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { banco, consultar, consultarUm } from '../../banco/conexao.js';
import { ambiente } from '../../configuracao/ambiente.js';
import { consultarSqlServerPim } from '../cadastro_produto_central/repositorioCadastroProdutoCentral.js';
import { listarCodigosPermissaoUsuario } from '../administracao/repositorioAdministracao.js';
import { prepararEscopoSqlBi, resolverEscopoDadosBi } from './escopoDadosBi.js';

type RegistroBi = Record<string, any>;

let promessaEstruturaAuxiliarBi: Promise<void> | null = null;
let estruturaAuxiliarBiValidadaEm = 0;
let promessaCorFonteWidgetsBi: Promise<unknown> | null = null;

async function lerMigrationAuxiliarBi(nomeArquivo = '064_bi_cadastros_auxiliares_financeiro.sql') {
  const candidatos = [
    path.resolve(process.cwd(), 'database', 'migrations', nomeArquivo),
    path.resolve(process.cwd(), '..', '..', 'database', 'migrations', nomeArquivo)
  ];
  for (const arquivo of candidatos) {
    try {
      return await readFile(arquivo, 'utf8');
    } catch {
      // Continua tentando os caminhos usados no desenvolvimento e no servico instalado.
    }
  }
  throw new Error(`Migration ${nomeArquivo} nao encontrada.`);
}

export async function garantirEstruturaAuxiliarBi() {
  const agora = Date.now();
  if (estruturaAuxiliarBiValidadaEm && agora - estruturaAuxiliarBiValidadaEm < 60_000) {
    return;
  }
  if (!promessaEstruturaAuxiliarBi) {
    promessaEstruturaAuxiliarBi = (async () => {
      const sqlBase = await lerMigrationAuxiliarBi();
      const sqlRestricao = await lerMigrationAuxiliarBi('070_bi_restricao_dados_vendedor.sql');
      await banco.query(sqlBase);
      await banco.query(sqlRestricao);
      estruturaAuxiliarBiValidadaEm = Date.now();
    })().catch((erro) => {
      promessaEstruturaAuxiliarBi = null;
      estruturaAuxiliarBiValidadaEm = 0;
      throw erro;
    });
  }
  await promessaEstruturaAuxiliarBi;
  promessaEstruturaAuxiliarBi = null;
}

function texto(valor: unknown) {
  return String(valor ?? '').trim();
}

// PostgreSQL JSONB rejeita \u0000, que pode vir em campos texto do SQL Server.
// A limpeza recursiva preserva o restante do resultado e evita que o cache falhe
// depois de a mesma consulta ter executado corretamente na origem.
function sanitizarJsonBi(valor: unknown): any {
  if (typeof valor === 'string') return valor.replace(/\u0000/g, '');
  if (valor instanceof Date) return valor.toISOString();
  if (Array.isArray(valor)) return valor.map(sanitizarJsonBi);
  if (valor && typeof valor === 'object') {
    return Object.fromEntries(Object.entries(valor as RegistroBi).map(([chave, conteudo]) => [chave, sanitizarJsonBi(conteudo)]));
  }
  return valor;
}

function listaNumeros(valor: unknown) {
  return String(valor ?? '')
    .split(',')
    .map((item) => Number(item.trim()))
    .filter((item) => Number.isFinite(item) && item > 0);
}

function listaTextos(valor: unknown) {
  return String(valor ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

const comandosBloqueados = /\b(DROP|DELETE|UPDATE|INSERT|ALTER|TRUNCATE|CREATE|MERGE|GRANT|REVOKE|VACUUM|CALL|DO)\b/i;
const comandoExec = /\bEXEC(UTE)?\b/i;

function chaveCriptografia() {
  return createHash('sha256').update(ambiente.segredoJwt).digest();
}

function criptografarSenha(valor?: string | null) {
  if (!valor) return null;
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', chaveCriptografia(), iv);
  const criptografado = Buffer.concat([cipher.update(valor, 'utf8'), cipher.final()]);
  return [iv.toString('base64'), cipher.getAuthTag().toString('base64'), criptografado.toString('base64')].join(':');
}

function descriptografarSenha(valor?: string | null) {
  if (!valor) return null;
  const [ivTexto, tagTexto, conteudoTexto] = valor.split(':');
  if (!ivTexto || !tagTexto || !conteudoTexto) return null;
  const decipher = createDecipheriv('aes-256-gcm', chaveCriptografia(), Buffer.from(ivTexto, 'base64'));
  decipher.setAuthTag(Buffer.from(tagTexto, 'base64'));
  return Buffer.concat([decipher.update(Buffer.from(conteudoTexto, 'base64')), decipher.final()]).toString('utf8');
}

function consultaTemSintaxeSqlServer(sql: string) {
  return /(^|\s)DECLARE\s+@|\bWITH\s*\(\s*NOLOCK\s*\)|\bOUTER\s+APPLY\b|\bCROSS\s+APPLY\b|\bFOR\s+JSON\b|@\w+/i.test(sql);
}

// A execucao de dashboards aceita consultas de leitura; SQL Server pode usar T-SQL quando a fonte correta estiver selecionada.
export function validarSqlDashboard(sql: string, permitirExec = false, permitirTsql = false) {
  const texto = String(sql ?? '').trim();
  const normalizado = texto.replace(/--.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '').trim();
  const inicioPermitido = permitirTsql
    ? /^(DECLARE|SELECT|WITH|EXEC|EXECUTE|CALL)\b/i
    : permitirExec
      ? /^(SELECT|WITH|EXEC|EXECUTE|CALL)\b/i
      : /^(SELECT|WITH)\b/i;
  if (!inicioPermitido.test(normalizado)) {
    throw new Error(permitirTsql ? 'A consulta SQL Server deve iniciar com DECLARE, SELECT, WITH, EXEC ou CALL.' : permitirExec ? 'A consulta do dashboard deve iniciar com SELECT, WITH, EXEC ou CALL.' : 'A consulta do dashboard deve iniciar com SELECT ou WITH.');
  }
  const comandosBloqueadosConsulta = permitirExec
    ? /\b(DROP|DELETE|UPDATE|INSERT|ALTER|TRUNCATE|CREATE|MERGE|GRANT|REVOKE|VACUUM|DO)\b/i
    : comandosBloqueados;
  if (comandosBloqueadosConsulta.test(normalizado) || (!permitirExec && comandoExec.test(normalizado))) {
    throw new Error('Consulta bloqueada por conter comando potencialmente perigoso.');
  }
  return normalizado;
}

// Converte marcadores :nome em parametros nativos do PostgreSQL, evitando SQL Injection.
function montarParametrosSql(sql: string, filtros: RegistroBi) {
  const valores: unknown[] = [];
  const mapa = new Map<string, number>();
  const texto = sql.replace(/(^|[^:]):([a-zA-Z_][a-zA-Z0-9_]*)/g, (_trecho, prefixo: string, nome: string) => {
    if (!mapa.has(nome)) {
      valores.push(filtros?.[nome] ?? null);
      mapa.set(nome, valores.length);
    }
    return `${prefixo}$${mapa.get(nome)}`;
  });
  return { texto, valores };
}

// O Top X e a ordenacao sao aplicados no resultado ja carregado para manter a consulta original segura.
function aplicarTopX(linhas: RegistroBi[], widget: RegistroBi) {
  const ordenarPor = String(widget.ordenar_por ?? '').trim();
  const direcao = String(widget.direcao_ordenacao ?? 'DESC').toUpperCase() === 'ASC' ? 1 : -1;
  const obterValorOrdenacao = (linha: RegistroBi) => {
    if (!ordenarPor) return null;
    const chave = Object.keys(linha).find((campo) => campo.toLocaleLowerCase('pt-BR') === ordenarPor.toLocaleLowerCase('pt-BR'));
    return chave ? linha[chave] : linha[ordenarPor];
  };
  const ordenadas = ordenarPor
    ? [...linhas].sort((a, b) => {
        const va = obterValorOrdenacao(a);
        const vb = obterValorOrdenacao(b);
        if (va === vb) return 0;
        return va > vb ? direcao : -direcao;
      })
    : linhas;
  const limite = Number(widget.top_x_registros ?? 0);
  const dados = limite > 0 ? ordenadas.slice(0, limite) : ordenadas;
  return { dados, total: linhas.length, naoExibidos: Math.max(0, linhas.length - dados.length) };
}

function normalizarBuscaBi(valor: unknown) {
  return texto(valor)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-BR');
}

function obterCampoBuscaBi(linha: RegistroBi, nomes: string[]) {
  const mapa = new Map(Object.keys(linha).map((campo) => [campo.toLocaleLowerCase('pt-BR'), campo]));
  return nomes
    .map((nome) => mapa.get(nome.toLocaleLowerCase('pt-BR')))
    .filter(Boolean)
    .map((campo) => linha[campo as string])
    .filter((valor) => valor !== undefined && valor !== null && texto(valor) !== '');
}

function linhaContemTermoBi(linha: RegistroBi, termo: string, campos?: string[]) {
  const busca = normalizarBuscaBi(termo);
  if (!busca) return true;
  const valores = campos?.length ? obterCampoBuscaBi(linha, campos) : Object.values(linha).filter((valor) => typeof valor !== 'object');
  return valores.some((valor) => normalizarBuscaBi(valor).includes(busca));
}

function linhaAtendeFiltrosExploracaoBi(linha: RegistroBi, filtros: RegistroBi) {
  const buscaRapida = texto(filtros.busca_rapida);
  const pedido = texto(filtros.pedido ?? filtros.numero_pedido);
  const cliente = texto(filtros.cliente ?? filtros.nome_cliente);
  const transportadora = texto(filtros.transportadora ?? filtros.nome_transportadora);
  if (buscaRapida && !linhaContemTermoBi(linha, buscaRapida)) return false;
  if (pedido && !linhaContemTermoBi(linha, pedido, ['pedido', 'pedido_id', 'numero_pedido', 'numero_documento', 'documento'])) return false;
  if (cliente && !linhaContemTermoBi(linha, cliente, ['cliente', 'nome_cliente', 'cliente_nome', 'razao_social_cliente', 'destinatario'])) return false;
  if (transportadora && !linhaContemTermoBi(linha, transportadora, ['transportadora', 'transportadora_nome', 'nome_transportadora', 'transportadora_escolhida', 'transportadora_final', 'transp'])) return false;
  return true;
}

function filtrosExploracaoAtivosBi(filtros: RegistroBi) {
  return ['busca_rapida', 'pedido', 'numero_pedido', 'cliente', 'nome_cliente', 'transportadora', 'nome_transportadora']
    .some((chave) => texto(filtros[chave]));
}

function listaDetalhesBi(valor: unknown): RegistroBi[] {
  if (Array.isArray(valor)) return valor.filter((item) => item && typeof item === 'object') as RegistroBi[];
  if (typeof valor === 'string' && valor.trim()) {
    try {
      const parsed = JSON.parse(valor);
      return Array.isArray(parsed) ? parsed.filter((item) => item && typeof item === 'object') as RegistroBi[] : [];
    } catch {
      return [];
    }
  }
  return [];
}

function recalcularLinhaResumoBi(linha: RegistroBi, detalhes: RegistroBi[]) {
  const proxima: RegistroBi = { ...linha, detalhes_json: detalhes };
  const quantidade = detalhes.length;
  for (const campo of ['valor', 'total', 'quantidade']) {
    if (linha[campo] !== undefined && Number.isFinite(Number(linha[campo]))) {
      proxima[campo] = quantidade;
    }
  }
  const campoMonetario = ['valor_monetario', 'valor_total', 'valor'].find((campo) => linha[campo] !== undefined && Number.isFinite(Number(linha[campo])));
  const campoDetalheValor = detalhes.length
    ? ['valor', 'valor_monetario', 'valor_total', 'valor_frete', 'valor_pedido'].find((campo) => detalhes.some((detalhe) => Number.isFinite(Number(detalhe[campo]))))
    : null;
  if (campoMonetario && campoDetalheValor) {
    proxima[campoMonetario] = detalhes.reduce((total, detalhe) => total + (Number(detalhe[campoDetalheValor]) || 0), 0);
  } else if (campoMonetario && !detalhes.length) {
    proxima[campoMonetario] = 0;
  }
  return proxima;
}

function aplicarFiltrosExploracaoBi(linhas: RegistroBi[], filtros: RegistroBi) {
  if (!filtrosExploracaoAtivosBi(filtros)) return linhas;
  return linhas
    .map((linha) => {
      const detalhes = listaDetalhesBi(linha.detalhes_json);
      if (!detalhes.length) return linha;
      const detalhesFiltrados = detalhes.filter((detalhe) => linhaAtendeFiltrosExploracaoBi(detalhe, filtros));
      return recalcularLinhaResumoBi(linha, detalhesFiltrados);
    })
    .filter((linha) => {
      const detalhes = listaDetalhesBi(linha.detalhes_json);
      if (detalhes.length) return true;
      return linhaAtendeFiltrosExploracaoBi(linha, filtros);
    });
}

async function carregarDashboardBase(empresaId: number, dashboardId: number): Promise<(RegistroBi & { paginas: RegistroBi[]; widgets: RegistroBi[]; filtros: RegistroBi[]; permissoes: RegistroBi[] }) | null> {
  const dashboard = await consultarUm<RegistroBi>('SELECT * FROM bi_dashboards WHERE empresa_id = $1 AND id = $2', [empresaId, dashboardId]);
  if (!dashboard) return null;
  const paginas = await consultar<RegistroBi>('SELECT * FROM bi_dashboard_paginas WHERE dashboard_id = $1 AND ativo = TRUE ORDER BY ordem, id', [dashboardId]);
  const widgets = await consultar<RegistroBi>('SELECT * FROM bi_dashboard_widgets WHERE dashboard_id = $1 AND ativo = TRUE ORDER BY ordem, id', [dashboardId]);
  const filtros = await consultar<RegistroBi>('SELECT * FROM bi_filtros WHERE dashboard_id = $1 AND ativo = TRUE ORDER BY ordem, id', [dashboardId]);
  const permissoes = await listarPermissoesDashboardBi(empresaId, dashboardId);
  return { ...dashboard, paginas, widgets, filtros, permissoes };
}

// Centraliza a leitura das liberacoes do dashboard para o builder mostrar quem possui acesso.
export async function listarPermissoesDashboardBi(empresaId: number, dashboardId: number) {
  return consultar<RegistroBi>(`
    SELECT
      perm.*,
      u.nome AS usuario_nome,
      u.email AS usuario_email,
      p.nome AS perfil_nome
    FROM bi_dashboard_permissoes perm
    INNER JOIN bi_dashboards d ON d.id = perm.dashboard_id AND d.empresa_id = $1
    LEFT JOIN usuarios u ON u.id = perm.usuario_id
    LEFT JOIN perfis p ON p.id = perm.perfil_id
    WHERE perm.dashboard_id = $2
    ORDER BY COALESCE(u.nome, p.nome, 'Sem nome')
  `, [empresaId, dashboardId]);
}

export async function listarDashboardsBi(empresaId: number, usuarioId: number, perfilId?: number | null, administrador = false) {
  if (!administrador && !perfilId) perfilId = (await consultarUm<RegistroBi>('SELECT perfil_id FROM usuarios WHERE id = $1 AND ativo = TRUE AND excluido = FALSE', [usuarioId]))?.perfil_id ?? null;
  if (administrador) {
    return consultar<RegistroBi>(`
      SELECT
        d.*,
        COUNT(DISTINCT p.id) FILTER (WHERE p.ativo = TRUE) AS quantidade_paginas,
        COUNT(DISTINCT w.id) FILTER (WHERE w.ativo = TRUE) AS quantidade_widgets
      FROM bi_dashboards d
      LEFT JOIN bi_dashboard_paginas p ON p.dashboard_id = d.id
      LEFT JOIN bi_dashboard_widgets w ON w.dashboard_id = d.id
      WHERE d.empresa_id = $1
        AND COALESCE(d.status, '') <> 'INATIVO'
      GROUP BY d.id
      ORDER BY d.atualizado_em DESC NULLS LAST, d.nome
    `, [empresaId]);
  }
  return consultar<RegistroBi>(`
    SELECT DISTINCT
      d.*,
      COUNT(DISTINCT p.id) FILTER (WHERE p.ativo = TRUE) AS quantidade_paginas,
      COUNT(DISTINCT w.id) FILTER (WHERE w.ativo = TRUE) AS quantidade_widgets
    FROM bi_dashboards d
    LEFT JOIN bi_dashboard_paginas p ON p.dashboard_id = d.id
    LEFT JOIN bi_dashboard_widgets w ON w.dashboard_id = d.id
    LEFT JOIN bi_dashboard_permissoes perm ON perm.dashboard_id = d.id
    WHERE d.empresa_id = $1
      AND d.status = 'PUBLICADO'
      AND (d.publico = TRUE OR (perm.pode_visualizar = TRUE AND (perm.usuario_id = $2 OR perm.perfil_id = $3)))
    GROUP BY d.id
    ORDER BY d.nome
  `, [empresaId, usuarioId, perfilId ?? null]);
}

export async function obterDashboardBi(empresaId: number, dashboardId: number, usuarioId: number, perfilId?: number | null, administrador = false) {
  if (!administrador && !perfilId) perfilId = (await consultarUm<RegistroBi>('SELECT perfil_id FROM usuarios WHERE id = $1 AND ativo = TRUE AND excluido = FALSE', [usuarioId]))?.perfil_id ?? null;
  const dashboard = await carregarDashboardBase(empresaId, dashboardId);
  if (!dashboard) return null;
  const permitido = administrador || (dashboard.publico && dashboard.status === 'PUBLICADO')
    ? true
    : await consultarUm<RegistroBi>(
        'SELECT 1 FROM bi_dashboard_permissoes WHERE dashboard_id = $1 AND pode_visualizar = TRUE AND (usuario_id = $2 OR perfil_id = $3)',
        [dashboardId, usuarioId, perfilId ?? null]
      );
  if (!permitido) return null;
  const filtrosAcesso = dashboard.filtros.filter((filtro) => ['vendedores', 'departamentos'].includes(filtro.nome));
  if (filtrosAcesso.length) {
    const escopo = await obterEscopoDadosUsuarioBi(empresaId, usuarioId);
    for (const filtro of filtrosAcesso) {
      filtro.bloqueado = escopo.restrito;
      filtro.valor_fixo = escopo.tipo === (filtro.nome === 'vendedores' ? 'VENDEDOR' : 'DEPARTAMENTO') ? [escopo.codigo] : [];
      filtro.opcoes_json = escopo.restrito
        ? (filtro.valor_fixo.length ? [{ valor: escopo.codigo, label: escopo.nome || escopo.codigo }] : [])
        : filtro.nome === 'vendedores'
          ? await consultar(`SELECT DISTINCT m.codigo_decis AS valor, m.nome AS label FROM frota_motoristas m WHERE m.vendedor = TRUE AND m.ativo = TRUE AND m.excluido = FALSE AND NULLIF(m.codigo_decis, '') IS NOT NULL ORDER BY m.nome`)
          : await consultar(`SELECT codigo_decis AS valor, descricao AS label FROM frota_departamentos WHERE empresa_id = $1 AND ativo = TRUE AND excluido = FALSE AND codigo_decis IS NOT NULL ORDER BY descricao`, [empresaId]);
    }
    (dashboard as RegistroBi).acesso_dados = escopo;
  }
  return dashboard;
}

export async function obterEscopoDadosUsuarioBi(empresaId: number, usuarioId: number) {
  const usuario = await consultarUm<RegistroBi>('SELECT perfil_id, administrador, superadmin FROM usuarios WHERE id = $1 AND ativo = TRUE AND excluido = FALSE', [usuarioId]);
  if (!usuario) throw new Error('Usuario invalido para executar dashboard.');
  const permissoes = await listarCodigosPermissaoUsuario(usuarioId, empresaId);
  const restrito = !usuario.administrador && !usuario.superadmin && permissoes.includes('BI_VISUALIZAR_SOMENTE_PROPRIOS_DADOS');
  if (!restrito) return resolverEscopoDadosBi(false);
  const pessoas = await consultar<RegistroBi>(`SELECT m.codigo_decis, m.nome, m.vendedor,
    d.codigo_decis AS departamento_codigo_decis, d.descricao AS departamento_nome
    FROM frota_motoristas m
    LEFT JOIN frota_departamentos d ON d.id = m.departamento_id AND d.empresa_id = $2 AND d.ativo = TRUE AND d.excluido = FALSE
    WHERE m.usuario_id = $1 AND m.ativo = TRUE AND m.excluido = FALSE`, [usuarioId, empresaId]);
  if (pessoas.length > 1) return { restrito: true, tipo: 'BLOQUEADO' as const, motivo: 'Usuario vinculado a mais de uma pessoa ativa. Revise Motorista / Pessoa.' };
  return resolverEscopoDadosBi(true, pessoas[0]);
}

export async function salvarDashboardBi(empresaId: number, dados: RegistroBi, usuarioId: number) {
  const valores = [
    dados.id ?? null,
    empresaId,
    dados.nome,
    dados.descricao ?? null,
    dados.categoria ?? null,
    dados.status ?? 'RASCUNHO',
    Boolean(dados.publico),
    Boolean(dados.atualizar_automaticamente ?? true),
    Number(dados.intervalo_atualizacao_segundos ?? 60),
    Boolean(dados.exibir_logo_empresa ?? true),
    Boolean(dados.modo_tv_habilitado),
    usuarioId
  ];
  return consultarUm<RegistroBi>(`
    INSERT INTO bi_dashboards (id, empresa_id, nome, descricao, categoria, status, publico, atualizar_automaticamente,
      intervalo_atualizacao_segundos, exibir_logo_empresa, modo_tv_habilitado, criado_por, atualizado_por)
    VALUES (COALESCE($1, nextval(pg_get_serial_sequence('bi_dashboards','id'))), $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $12)
    ON CONFLICT (id) DO UPDATE SET nome = EXCLUDED.nome, descricao = EXCLUDED.descricao, categoria = EXCLUDED.categoria,
      status = EXCLUDED.status, publico = EXCLUDED.publico, atualizar_automaticamente = EXCLUDED.atualizar_automaticamente,
      intervalo_atualizacao_segundos = EXCLUDED.intervalo_atualizacao_segundos, exibir_logo_empresa = EXCLUDED.exibir_logo_empresa,
      modo_tv_habilitado = EXCLUDED.modo_tv_habilitado, atualizado_por = EXCLUDED.atualizado_por, atualizado_em = NOW()
    RETURNING *
  `, valores);
}

export async function excluirDashboardBi(empresaId: number, dashboardId: number, usuarioId: number) {
  const dashboard = await consultarUm<RegistroBi>(
    'UPDATE bi_dashboards SET status = $1, atualizado_por = $2, atualizado_em = NOW() WHERE empresa_id = $3 AND id = $4 RETURNING id',
    ['INATIVO', usuarioId, empresaId, dashboardId]
  );
  if (!dashboard) throw new Error('Dashboard nao encontrado para exclusao.');
  return { excluido: true };
}

export async function publicarDashboardBi(empresaId: number, dashboardId: number, usuarioId: number) {
  return consultarUm<RegistroBi>('UPDATE bi_dashboards SET status = $1, atualizado_por = $2, atualizado_em = NOW() WHERE empresa_id = $3 AND id = $4 RETURNING *', ['PUBLICADO', usuarioId, empresaId, dashboardId]);
}

export async function duplicarDashboardBi(empresaId: number, dashboardId: number, usuarioId: number) {
  const original = await carregarDashboardBase(empresaId, dashboardId);
  if (!original) return null;
  const novo = await salvarDashboardBi(empresaId, { ...original, id: null, nome: `${original.nome} - Copia`, status: 'RASCUNHO' }, usuarioId);
  for (const pagina of original.paginas ?? []) {
    await salvarPaginaBi(empresaId, novo!.id, { ...pagina, id: null });
  }
  for (const widget of original.widgets ?? []) {
    await salvarWidgetBi(empresaId, novo!.id, { ...widget, id: null, pagina_id: null });
  }
  return carregarDashboardBase(empresaId, novo!.id);
}

export async function salvarPaginaBi(empresaId: number, dashboardId: number, dados: RegistroBi) {
  await consultarUm('SELECT 1 FROM bi_dashboards WHERE empresa_id = $1 AND id = $2', [empresaId, dashboardId]);
  return consultarUm<RegistroBi>(`
    INSERT INTO bi_dashboard_paginas (id, dashboard_id, nome, ordem, layout_colunas, tempo_exibicao_tv_segundos, ativo)
    VALUES (COALESCE($1, nextval(pg_get_serial_sequence('bi_dashboard_paginas','id'))), $2, $3, $4, $5, $6, $7)
    ON CONFLICT (id) DO UPDATE SET nome = EXCLUDED.nome, ordem = EXCLUDED.ordem, layout_colunas = EXCLUDED.layout_colunas,
      tempo_exibicao_tv_segundos = EXCLUDED.tempo_exibicao_tv_segundos, ativo = EXCLUDED.ativo
    RETURNING *
  `, [dados.id ?? null, dashboardId, dados.nome, Number(dados.ordem ?? 1), Number(dados.layout_colunas ?? 12), Number(dados.tempo_exibicao_tv_segundos ?? 30), dados.ativo !== false]);
}

export async function salvarFiltrosDashboardBi(empresaId: number, dashboardId: number, filtros: RegistroBi[]) {
  const dashboard = await consultarUm<RegistroBi>('SELECT id FROM bi_dashboards WHERE empresa_id = $1 AND id = $2', [empresaId, dashboardId]);
  if (!dashboard) throw new Error('Dashboard nao encontrado para configurar filtros.');
  if (!Array.isArray(filtros)) throw new Error('Informe a lista de filtros do dashboard.');

  const nomes = new Set<string>();
  for (const [indice, filtro] of filtros.entries()) {
    const nome = texto(filtro?.nome);
    if (!nome) throw new Error(`Filtro ${indice + 1}: nome obrigatorio.`);
    if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(nome)) throw new Error(`Filtro ${nome}: use apenas letras, numeros e sublinhado.`);
    if (nomes.has(nome.toLocaleLowerCase('pt-BR'))) throw new Error(`Filtro duplicado: ${nome}.`);
    nomes.add(nome.toLocaleLowerCase('pt-BR'));
  }

  const cliente = await banco.connect();
  try {
    await cliente.query('BEGIN');
    await cliente.query('UPDATE bi_filtros SET ativo = FALSE WHERE dashboard_id = $1', [dashboardId]);
    for (const [indice, filtro] of filtros.entries()) {
      await cliente.query(`
        INSERT INTO bi_filtros (dashboard_id, nome, label, tipo, campo, valor_padrao, opcoes_json, obrigatorio, global, ordem, ativo)
        VALUES ($1, $2, $3, $4, $5, $6, $7::JSONB, $8, $9, $10, TRUE)
      `, [
        dashboardId,
        texto(filtro.nome),
        texto(filtro.label) || texto(filtro.nome),
        texto(filtro.tipo) || 'TEXTO',
        texto(filtro.campo) || null,
        filtro.valor_padrao ?? null,
        JSON.stringify(filtro.opcoes_json ?? []),
        Boolean(filtro.obrigatorio),
        filtro.global !== false,
        Number(filtro.ordem ?? indice + 1)
      ]);
    }
    await cliente.query('DELETE FROM bi_widget_cache WHERE widget_id IN (SELECT id FROM bi_dashboard_widgets WHERE dashboard_id = $1)', [dashboardId]);
    await cliente.query('COMMIT');
  } catch (erro) {
    await cliente.query('ROLLBACK').catch(() => undefined);
    throw erro;
  } finally {
    cliente.release();
  }
  return consultar<RegistroBi>('SELECT * FROM bi_filtros WHERE dashboard_id = $1 AND ativo = TRUE ORDER BY ordem, id', [dashboardId]);
}

export async function excluirPaginaBi(_empresaId: number, _dashboardId: number, paginaId: number) {
  await consultar('UPDATE bi_dashboard_paginas SET ativo = FALSE WHERE id = $1', [paginaId]);
  return { excluido: true };
}

export async function salvarWidgetBi(empresaId: number, dashboardId: number, dados: RegistroBi) {
  const corFonte = texto(dados.cor_fonte) || null;
  if (corFonte && !/^#[0-9a-f]{6}$/i.test(corFonte)) {
    throw new Error('Cor da fonte invalida. Utilize o formato #RRGGBB.');
  }
  if (!promessaCorFonteWidgetsBi) {
    promessaCorFonteWidgetsBi = lerMigrationAuxiliarBi('076_bi_widget_cor_fonte.sql')
      .then((sql) => banco.query(sql)).catch((erro) => { promessaCorFonteWidgetsBi = null; throw erro; });
  }
  await promessaCorFonteWidgetsBi;
  await consultarUm('SELECT 1 FROM bi_dashboards WHERE empresa_id = $1 AND id = $2', [empresaId, dashboardId]);
  const colunasVisiveis = Array.isArray(dados.colunas_visiveis_json)
    ? dados.colunas_visiveis_json
    : String(dados.colunas_visiveis_json ?? dados.colunas_visiveis ?? '')
      .split(',')
      .map((coluna) => coluna.trim())
      .filter(Boolean);
  const colunasLarguras = typeof dados.colunas_larguras_json === 'string'
    ? Object.fromEntries(String(dados.colunas_larguras_json)
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean)
      .map((item) => {
        const [coluna, largura] = item.split('=').map((parte) => parte?.trim());
        return [coluna, largura];
      })
      .filter(([coluna, largura]) => coluna && largura))
    : dados.colunas_larguras_json ?? {};
  return consultarUm<RegistroBi>(`
    INSERT INTO bi_dashboard_widgets (id, dashboard_id, pagina_id, titulo, subtitulo, descricao, tipo_widget, consulta_id, ordem,
      posicao_x, posicao_y, largura, altura, cor_principal, icone, top_x_registros, ordenar_por, direcao_ordenacao,
      atualizar_automaticamente, intervalo_atualizacao_segundos, exibir_cabecalho, exibir_borda, exibir_sombra,
      exibir_exportacao, exibir_tela_cheia, colunas_visiveis_json, colunas_larguras_json, ativo, cor_fonte)
    VALUES (COALESCE($1, nextval(pg_get_serial_sequence('bi_dashboard_widgets','id'))), $2, $3, $4, $5, $6, $7, $8, $9,
      $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27, $28, $29)
    ON CONFLICT (id) DO UPDATE SET pagina_id = EXCLUDED.pagina_id, titulo = EXCLUDED.titulo, subtitulo = EXCLUDED.subtitulo,
      descricao = EXCLUDED.descricao, tipo_widget = EXCLUDED.tipo_widget, consulta_id = EXCLUDED.consulta_id, ordem = EXCLUDED.ordem,
      posicao_x = EXCLUDED.posicao_x, posicao_y = EXCLUDED.posicao_y, largura = EXCLUDED.largura, altura = EXCLUDED.altura,
      cor_principal = EXCLUDED.cor_principal, cor_fonte = EXCLUDED.cor_fonte, icone = EXCLUDED.icone, top_x_registros = EXCLUDED.top_x_registros,
      ordenar_por = EXCLUDED.ordenar_por, direcao_ordenacao = EXCLUDED.direcao_ordenacao,
      atualizar_automaticamente = EXCLUDED.atualizar_automaticamente, intervalo_atualizacao_segundos = EXCLUDED.intervalo_atualizacao_segundos,
      exibir_cabecalho = EXCLUDED.exibir_cabecalho, exibir_borda = EXCLUDED.exibir_borda, exibir_sombra = EXCLUDED.exibir_sombra,
      exibir_exportacao = EXCLUDED.exibir_exportacao, exibir_tela_cheia = EXCLUDED.exibir_tela_cheia,
      colunas_visiveis_json = EXCLUDED.colunas_visiveis_json, colunas_larguras_json = EXCLUDED.colunas_larguras_json, ativo = EXCLUDED.ativo
    RETURNING *
  `, [dados.id ?? null, dashboardId, dados.pagina_id ?? null, dados.titulo, dados.subtitulo ?? null, dados.descricao ?? null, dados.tipo_widget ?? 'TABELA',
    dados.consulta_id ?? null, Number(dados.ordem ?? 1), Number(dados.posicao_x ?? 0), Number(dados.posicao_y ?? 0), Number(dados.largura ?? 4),
    Number(dados.altura ?? 3), dados.cor_principal ?? '#2563eb', dados.icone ?? null, dados.top_x_registros ?? null, dados.ordenar_por ?? null,
    dados.direcao_ordenacao ?? 'DESC', dados.atualizar_automaticamente !== false, Number(dados.intervalo_atualizacao_segundos ?? 60),
    dados.exibir_cabecalho !== false, dados.exibir_borda !== false, dados.exibir_sombra !== false, Boolean(dados.exibir_exportacao),
    dados.exibir_tela_cheia !== false, JSON.stringify(colunasVisiveis), JSON.stringify(colunasLarguras), dados.ativo !== false, corFonte]);
}

export async function excluirWidgetBi(_empresaId: number, _dashboardId: number, widgetId: number) {
  await consultar('UPDATE bi_dashboard_widgets SET ativo = FALSE WHERE id = $1', [widgetId]);
  return { excluido: true };
}

export async function listarFontesDadosBi(empresaId: number) {
  const fontesBi = await consultar<RegistroBi>(`
    SELECT id::TEXT AS id, empresa_id, nome, tipo, descricao, host, porta, banco, usuario, parametros_json, ativo, FALSE AS somente_leitura
    FROM bi_fontes_dados
    WHERE empresa_id = $1
      AND ativo = TRUE
  `, [empresaId]);
  const conexoesPim = await consultar<RegistroBi>(`
    SELECT ('SQLSERVER_PIM:' || id)::TEXT AS id,
      empresa_id,
      nome,
      'SQLSERVER' AS tipo,
      'Conexao SQL Server cadastrada no Cadastro Central de Produtos.' AS descricao,
      host,
      porta,
      banco,
      usuario,
      jsonb_build_object('origem', 'CADASTRO_CENTRAL_PRODUTOS', 'conexao_id', id) AS parametros_json,
      ativo,
      TRUE AS somente_leitura
    FROM pim_conexoes_sqlserver
    WHERE empresa_id = $1
      AND ativo = TRUE
  `, [empresaId]);
  return [...fontesBi, ...conexoesPim].sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt-BR'));
}

export async function salvarFonteDadosBi(empresaId: number, dados: RegistroBi, _usuarioId: number) {
  const senha = dados.senha ? criptografarSenha(dados.senha) : dados.senha_criptografada ?? null;
  return consultarUm<RegistroBi>(`
    INSERT INTO bi_fontes_dados (id, empresa_id, nome, tipo, descricao, host, porta, banco, usuario, senha_criptografada, parametros_json, ativo)
    VALUES (COALESCE($1, nextval(pg_get_serial_sequence('bi_fontes_dados','id'))), $2, $3, $4, $5, $6, $7, $8, $9, COALESCE($10, ''), $11, $12)
    ON CONFLICT (id) DO UPDATE SET nome = EXCLUDED.nome, tipo = EXCLUDED.tipo, descricao = EXCLUDED.descricao, host = EXCLUDED.host,
      porta = EXCLUDED.porta, banco = EXCLUDED.banco, usuario = EXCLUDED.usuario,
      senha_criptografada = COALESCE(NULLIF(EXCLUDED.senha_criptografada, ''), bi_fontes_dados.senha_criptografada),
      parametros_json = EXCLUDED.parametros_json, ativo = EXCLUDED.ativo
    RETURNING id, empresa_id, nome, tipo, descricao, host, porta, banco, usuario, parametros_json, ativo
  `, [dados.id ?? null, empresaId, dados.nome, dados.tipo ?? 'POSTGRESQL', dados.descricao ?? null, dados.host ?? null, dados.porta ?? null,
    dados.banco ?? null, dados.usuario ?? null, senha, JSON.stringify(dados.parametros_json ?? {}), dados.ativo !== false]);
}

export async function excluirFonteDadosBi(empresaId: number, fonteId: number) {
  await consultar('UPDATE bi_fontes_dados SET ativo = FALSE WHERE empresa_id = $1 AND id = $2', [empresaId, fonteId]);
  return { excluido: true };
}

export async function testarFonteDadosBi(empresaId: number, fonteId: number) {
  const fonte = await consultarUm<RegistroBi>('SELECT * FROM bi_fontes_dados WHERE empresa_id = $1 AND id = $2', [empresaId, fonteId]);
  if (!fonte) throw new Error('Fonte de dados nao encontrada.');
  if (fonte.tipo !== 'POSTGRESQL') return { sucesso: true, mensagem: 'Fonte cadastrada para uso futuro. Teste automatico disponivel nesta versao apenas para PostgreSQL.' };
  descriptografarSenha(fonte.senha_criptografada);
  return { sucesso: true, mensagem: 'Fonte PostgreSQL cadastrada. As consultas desta versao executam no PostgreSQL principal do Control S Hub.' };
}

export async function listarConsultasBi(empresaId: number) {
  return consultar<RegistroBi>(`
    SELECT c.*,
      COALESCE(f.nome, ps.nome, 'PostgreSQL padrao') AS fonte_dados_nome,
      COALESCE(c.fonte_dados_tipo, CASE WHEN c.conexao_sqlserver_id IS NOT NULL THEN 'SQLSERVER' ELSE 'POSTGRESQL' END) AS fonte_dados_tipo
    FROM bi_consultas c
    LEFT JOIN bi_fontes_dados f ON f.id = c.fonte_dados_id
    LEFT JOIN pim_conexoes_sqlserver ps ON ps.id = c.conexao_sqlserver_id
    WHERE c.empresa_id = $1
    ORDER BY c.nome
  `, [empresaId]);
}

export async function salvarConsultaBi(empresaId: number, dados: RegistroBi, usuarioId: number) {
  if (dados.parametros_json?.acesso_dados) {
    if (dados.parametros_json.acesso_dados.versao !== 1) throw new Error('Versao de acesso_dados nao suportada.');
    prepararEscopoSqlBi(String(dados.sql_consulta ?? ''), true, {}, resolverEscopoDadosBi(false));
  }
  const fonteSelecionada = String(dados.fonte_dados_id ?? '');
  const fonteInformadaSqlServer = String(dados.fonte_dados_tipo ?? '').toUpperCase() === 'SQLSERVER' || Boolean(dados.conexao_sqlserver_id);
  const fonteTipo = fonteSelecionada.startsWith('SQLSERVER_PIM:') || fonteInformadaSqlServer ? 'SQLSERVER' : 'POSTGRESQL';
  const conexaoSqlServerId = fonteSelecionada.startsWith('SQLSERVER_PIM:')
    ? Number(fonteSelecionada.replace('SQLSERVER_PIM:', ''))
    : dados.conexao_sqlserver_id
      ? Number(dados.conexao_sqlserver_id)
      : null;
  const fonteDadosId = fonteTipo === 'POSTGRESQL' && fonteSelecionada ? Number(fonteSelecionada) : null;
  const permitirTsql = fonteTipo === 'SQLSERVER' || String(dados.fonte_dados_tipo ?? '').toUpperCase() === 'SQLSERVER';
  if (!permitirTsql && consultaTemSintaxeSqlServer(String(dados.sql_consulta ?? ''))) {
    throw new Error('Esta consulta usa sintaxe de SQL Server. Selecione uma conexao SQL Server em Fonte de dados antes de salvar ou testar.');
  }
  validarSqlDashboard(dados.sql_consulta, Boolean(dados.permitir_procedure) || permitirTsql, permitirTsql);
  return consultarUm<RegistroBi>(`
    INSERT INTO bi_consultas (id, empresa_id, fonte_dados_id, fonte_dados_tipo, conexao_sqlserver_id, nome, descricao, sql_consulta, parametros_json, tempo_cache_segundos, ativo, criado_por, atualizado_por, permitir_procedure)
    VALUES (COALESCE($1, nextval(pg_get_serial_sequence('bi_consultas','id'))), $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $12, $13)
    ON CONFLICT (id) DO UPDATE SET fonte_dados_id = EXCLUDED.fonte_dados_id, fonte_dados_tipo = EXCLUDED.fonte_dados_tipo,
      conexao_sqlserver_id = EXCLUDED.conexao_sqlserver_id, nome = EXCLUDED.nome, descricao = EXCLUDED.descricao,
      sql_consulta = EXCLUDED.sql_consulta, parametros_json = EXCLUDED.parametros_json, tempo_cache_segundos = EXCLUDED.tempo_cache_segundos,
      ativo = EXCLUDED.ativo, atualizado_por = EXCLUDED.atualizado_por, atualizado_em = NOW(), permitir_procedure = EXCLUDED.permitir_procedure
    RETURNING *
  `, [dados.id ?? null, empresaId, fonteDadosId, fonteTipo, conexaoSqlServerId, dados.nome, dados.descricao ?? null, dados.sql_consulta,
    JSON.stringify(dados.parametros_json ?? {}), Number(dados.tempo_cache_segundos ?? 60), dados.ativo !== false, usuarioId, Boolean(dados.permitir_procedure)]);
}

export async function excluirConsultaBi(empresaId: number, consultaId: number) {
  const consulta = await consultarUm<RegistroBi>(
    'SELECT id, nome FROM bi_consultas WHERE empresa_id = $1 AND id = $2',
    [empresaId, consultaId]
  );
  if (!consulta) throw new Error('Consulta nao encontrada para exclusao.');

  const usos = await consultar<RegistroBi>(`
    SELECT
      d.nome AS dashboard_nome,
      d.status AS dashboard_status,
      p.nome AS pagina_nome,
      w.titulo AS widget_titulo,
      w.ativo AS widget_ativo
    FROM bi_dashboard_widgets w
    JOIN bi_dashboards d ON d.id = w.dashboard_id AND d.empresa_id = $1
    LEFT JOIN bi_dashboard_paginas p ON p.id = w.pagina_id
    WHERE w.consulta_id = $2
    ORDER BY d.nome, p.ordem NULLS LAST, w.ordem, w.titulo
  `, [empresaId, consultaId]);

  if (usos.length) {
    const locais = usos.map((uso) => {
      const situacaoWidget = uso.widget_ativo === false ? ' (componente inativo)' : '';
      return `Dashboard "${uso.dashboard_nome}" > pagina "${uso.pagina_nome ?? 'Sem pagina'}" > componente "${uso.widget_titulo}"${situacaoWidget}`;
    });
    throw new Error(`A consulta "${consulta.nome}" nao pode ser excluida porque esta em uso em: ${locais.join('; ')}. Remova esses vinculos antes de excluir.`);
  }

  const excluida = await consultarUm<RegistroBi>(`
    DELETE FROM bi_consultas c
    WHERE c.empresa_id = $1
      AND c.id = $2
      AND NOT EXISTS (SELECT 1 FROM bi_dashboard_widgets w WHERE w.consulta_id = c.id)
    RETURNING c.id
  `, [empresaId, consultaId]);
  if (!excluida) throw new Error('A consulta passou a ser utilizada por um componente e nao foi excluida. Atualize a tela e tente novamente.');
  return { excluido: true, id: consultaId, nome: consulta.nome };
}

export async function executarConsultaBi(empresaId: number, consultaOuDados: RegistroBi, filtros: RegistroBi, usuarioId: number, widgetId?: number | null) {
  // Quando a execução vem de um widget, o registro possui id do widget e consulta_id da consulta.
  // A regra abaixo evita buscar a consulta pelo id do widget e mantém o log vinculado à consulta correta.
  const consultaId = consultaOuDados.consulta_id ?? consultaOuDados.id;
  const consulta = consultaOuDados.sql_consulta
    ? { ...consultaOuDados, id: consultaId }
    : consultaId
      ? await consultarUm<RegistroBi>('SELECT * FROM bi_consultas WHERE empresa_id = $1 AND id = $2 AND ativo = TRUE', [empresaId, consultaId])
      : consultaOuDados;
  if (!consulta) throw new Error('Consulta nao encontrada ou inativa.');
  if (/\/\*BI_ESCOPO\b/.test(String(consulta.sql_consulta ?? ''))) {
    const preparada = prepararEscopoSqlBi(String(consulta.sql_consulta), consulta.parametros_json?.acesso_dados?.versao === 1 || consulta.consulta_parametros_json?.acesso_dados?.versao === 1, filtros, await obterEscopoDadosUsuarioBi(empresaId, usuarioId));
    consulta.sql_consulta = preparada.sql;
    filtros = preparada.filtros;
  }
  const permitirTsql = String(consulta.fonte_dados_tipo ?? '').toUpperCase() === 'SQLSERVER' || Boolean(consulta.conexao_sqlserver_id);
  if (!permitirTsql && consultaTemSintaxeSqlServer(String(consulta.sql_consulta ?? ''))) {
    throw new Error('Esta consulta usa sintaxe de SQL Server. Selecione uma conexao SQL Server em Fonte de dados para testar.');
  }
  const sql = validarSqlDashboard(consulta.sql_consulta, Boolean(consulta.permitir_procedure) || permitirTsql, permitirTsql);
  const { texto, valores } = montarParametrosSql(sql, filtros);
  const inicio = Date.now();
  let execucaoId: number | null = null;
  try {
    const execucao = await consultarUm<RegistroBi>(
      'INSERT INTO bi_execucoes (dashboard_id, widget_id, consulta_id, status, data_inicio, usuario_id) VALUES ($1, $2, $3, $4, NOW(), $5) RETURNING id',
      [consulta.dashboard_id ?? null, widgetId ?? null, consulta.id ?? null, 'EXECUTANDO', usuarioId]
    );
    execucaoId = execucao?.id ?? null;
    if (String(consulta.fonte_dados_tipo ?? '').toUpperCase() === 'SQLSERVER' && consulta.conexao_sqlserver_id) {
      const resultadoSqlServer = await consultarSqlServerPim(empresaId, {
        conexao_id: consulta.conexao_sqlserver_id,
        consulta_sql: consulta.sql_consulta,
        limite: 1000,
        parametros_valores: filtros
      });
      const linhas = sanitizarJsonBi((resultadoSqlServer as any).linhas ?? (resultadoSqlServer as any).previa ?? []);
      const tempo = Date.now() - inicio;
      await consultar('UPDATE bi_execucoes SET status = $1, data_fim = NOW(), tempo_execucao_ms = $2, quantidade_registros = $3 WHERE id = $4', ['SUCESSO', tempo, linhas.length, execucaoId]);
      await consultar('INSERT INTO bi_logs_atualizacao (dashboard_id, widget_id, consulta_id, usuario_id, tipo_evento, status, mensagem, tempo_execucao_ms, quantidade_registros) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)', [consulta.dashboard_id ?? null, widgetId ?? null, consulta.id ?? null, usuarioId, 'EXECUCAO_WIDGET', 'SUCESSO', 'Consulta SQL Server executada com sucesso.', tempo, linhas.length]);
      return { dados: linhas, quantidade_registros: linhas.length, tempo_execucao_ms: tempo };
    }

    const cliente = await banco.connect();
    try {
      await cliente.query('BEGIN');
      await cliente.query('SET LOCAL statement_timeout = 30000');
      const resultado = await cliente.query(texto, valores);
      await cliente.query('COMMIT');
      const tempo = Date.now() - inicio;
      await consultar(
        'UPDATE bi_execucoes SET status = $1, data_fim = NOW(), tempo_execucao_ms = $2, quantidade_registros = $3 WHERE id = $4',
        ['SUCESSO', tempo, resultado.rowCount ?? resultado.rows.length, execucaoId]
      );
      await consultar(
        'INSERT INTO bi_logs_atualizacao (dashboard_id, widget_id, consulta_id, usuario_id, tipo_evento, status, mensagem, tempo_execucao_ms, quantidade_registros) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)',
        [consulta.dashboard_id ?? null, widgetId ?? null, consulta.id ?? null, usuarioId, 'EXECUCAO_WIDGET', 'SUCESSO', 'Consulta executada com sucesso.', tempo, resultado.rowCount ?? resultado.rows.length]
      );
      return { dados: resultado.rows, quantidade_registros: resultado.rows.length, tempo_execucao_ms: tempo };
    } catch (erro) {
      await cliente.query('ROLLBACK').catch(() => undefined);
      throw erro;
    } finally {
      cliente.release();
    }
  } catch (erro) {
    const mensagem = erro instanceof Error ? erro.message : 'Falha ao executar consulta.';
    const tempo = Date.now() - inicio;
    if (execucaoId) {
      await consultar('UPDATE bi_execucoes SET status = $1, data_fim = NOW(), tempo_execucao_ms = $2, mensagem_erro = $3 WHERE id = $4', ['ERRO', tempo, mensagem, execucaoId]);
    }
    await consultar(
      'INSERT INTO bi_logs_atualizacao (dashboard_id, widget_id, consulta_id, usuario_id, tipo_evento, status, mensagem, tempo_execucao_ms) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)',
      [consulta.dashboard_id ?? null, widgetId ?? null, consulta.id ?? null, usuarioId, 'EXECUCAO_WIDGET', 'ERRO', mensagem, tempo]
    );
    throw erro;
  }
}

export async function executarWidgetBi(empresaId: number, widgetId: number, filtros: RegistroBi, usuarioId: number) {
  const widget = await consultarUm<RegistroBi>(`
    SELECT
      w.*,
      c.sql_consulta,
      c.tempo_cache_segundos,
      c.fonte_dados_tipo,
      c.conexao_sqlserver_id,
      c.permitir_procedure,
      c.parametros_json AS consulta_parametros_json,
      c.id AS consulta_id
    FROM bi_dashboard_widgets w
    JOIN bi_dashboards d ON d.id = w.dashboard_id AND d.empresa_id = $1
    LEFT JOIN bi_consultas c ON c.id = w.consulta_id
    WHERE w.id = $2 AND w.ativo = TRUE
  `, [empresaId, widgetId]);
  if (!widget) throw new Error('Widget nao encontrado.');
  const usuario = await consultarUm<RegistroBi>('SELECT perfil_id, administrador, superadmin FROM usuarios WHERE id = $1 AND ativo = TRUE AND excluido = FALSE', [usuarioId]);
  const liberado = usuario && (usuario.administrador || usuario.superadmin || await consultarUm(`SELECT 1 FROM bi_dashboards d WHERE d.id = $1 AND d.empresa_id = $2 AND ((d.publico = TRUE AND d.status = 'PUBLICADO') OR EXISTS (SELECT 1 FROM bi_dashboard_permissoes p WHERE p.dashboard_id = d.id AND p.pode_visualizar = TRUE AND (p.usuario_id = $3 OR p.perfil_id = $4)))`, [widget.dashboard_id, empresaId, usuarioId, usuario.perfil_id]));
  if (!liberado) throw Object.assign(new Error('Dashboard nao encontrado ou sem permissao de acesso.'), { statusCode: 403 });
  const escopo = await obterEscopoDadosUsuarioBi(empresaId, usuarioId);
  const preparada = prepararEscopoSqlBi(String(widget.sql_consulta ?? ''), widget.consulta_parametros_json?.acesso_dados?.versao === 1, filtros ?? {}, escopo);
  widget.sql_consulta = preparada.sql;
  const filtrosComEmpresa = { ...preparada.filtros, empresa_id: empresaId };
  const filtrosTexto = JSON.stringify(filtrosComEmpresa);
  const filtrosHash = createHash('sha1').update(filtrosTexto).digest('hex');
  const cache = await consultarUm<RegistroBi>('SELECT * FROM bi_widget_cache WHERE widget_id = $1 AND filtros_hash = $2 AND valido_ate > NOW() ORDER BY atualizado_em DESC LIMIT 1', [widgetId, filtrosHash]);
  const linhasConsulta = sanitizarJsonBi(cache?.dados_json ? cache.dados_json : (await executarConsultaBi(empresaId, widget, filtrosComEmpresa, usuarioId, widgetId)).dados);
  const linhas = aplicarFiltrosExploracaoBi(linhasConsulta, filtrosComEmpresa);
  if (!cache) {
    const validade = Number(widget.tempo_cache_segundos ?? widget.intervalo_atualizacao_segundos ?? 60);
    await consultar(`
      INSERT INTO bi_widget_cache (widget_id, consulta_id, filtros_hash, filtros_json, dados_json, quantidade_registros, expira_em, valido_ate)
      VALUES ($1, $2, $3, $4, $5, $6, NOW() + ($7 || ' seconds')::interval, NOW() + ($7 || ' seconds')::interval)
    `, [widgetId, widget.consulta_id ?? null, filtrosHash, filtrosTexto, JSON.stringify(linhas), linhas.length, validade]);
  }
  const recorte = aplicarTopX(linhas, widget);
  return {
    registros: recorte.dados,
    registros_completos: linhas,
    total_registros: recorte.total,
    registros_nao_exibidos: recorte.naoExibidos,
    origem_cache: Boolean(cache),
    atualizado_em: new Date().toISOString()
  };
}

export async function listarLogsBi(empresaId: number) {
  return consultar<RegistroBi>(`
    SELECT l.*, d.nome AS dashboard_nome, w.titulo AS widget_titulo, c.nome AS consulta_nome
    FROM bi_logs_atualizacao l
    LEFT JOIN bi_dashboards d ON d.id = l.dashboard_id
    LEFT JOIN bi_dashboard_widgets w ON w.id = l.widget_id
    LEFT JOIN bi_consultas c ON c.id = l.consulta_id
    WHERE COALESCE(d.empresa_id, c.empresa_id, $1) = $1
    ORDER BY l.criado_em DESC
    LIMIT 300
  `, [empresaId]);
}

export async function listarTemplatesBi() {
  return consultar<RegistroBi>('SELECT * FROM bi_templates WHERE ativo = TRUE ORDER BY nome');
}

// Salva uma liberacao por usuario ou perfil. A remocao previa evita duplicidade para o mesmo alvo.
export async function salvarPermissaoDashboardBi(empresaId: number, dashboardId: number, dados: RegistroBi) {
  const dashboard = await consultarUm<RegistroBi>('SELECT id FROM bi_dashboards WHERE empresa_id = $1 AND id = $2', [empresaId, dashboardId]);
  if (!dashboard) throw new Error('Dashboard nao encontrado para liberar acesso.');
  const usuarioId = dados.usuario_id ? Number(dados.usuario_id) : null;
  const perfilId = dados.perfil_id ? Number(dados.perfil_id) : null;
  if (!usuarioId && !perfilId) {
    throw new Error('Informe um usuario ou perfil para liberar o dashboard.');
  }
  await consultar(`
    DELETE FROM bi_dashboard_permissoes
    WHERE dashboard_id = $1
      AND COALESCE(usuario_id, 0) = COALESCE($2, 0)
      AND COALESCE(perfil_id, 0) = COALESCE($3, 0)
  `, [dashboardId, usuarioId, perfilId]);
  await consultar(`
    INSERT INTO bi_dashboard_permissoes (
      dashboard_id, usuario_id, perfil_id, pode_visualizar, pode_editar, pode_excluir, pode_publicar, pode_modo_tv
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
  `, [
    dashboardId,
    usuarioId,
    perfilId,
    dados.pode_visualizar !== false,
    Boolean(dados.pode_editar),
    Boolean(dados.pode_excluir),
    Boolean(dados.pode_publicar),
    Boolean(dados.pode_modo_tv)
  ]);
  return listarPermissoesDashboardBi(empresaId, dashboardId);
}

// Remove uma liberacao especifica sem afetar outras permissoes do dashboard.
export async function excluirPermissaoDashboardBi(empresaId: number, dashboardId: number, permissaoId: number) {
  const removida = await consultarUm<RegistroBi>(`
    DELETE FROM bi_dashboard_permissoes perm
    USING bi_dashboards d
    WHERE d.id = perm.dashboard_id
      AND d.empresa_id = $1
      AND perm.dashboard_id = $2
      AND perm.id = $3
    RETURNING perm.id
  `, [empresaId, dashboardId, permissaoId]);
  if (!removida) throw new Error('Permissao nao encontrada para remover.');
  return { removido: true };
}

export async function exportarDashboardBi(empresaId: number, dashboardId: number) {
  const dashboard = await carregarDashboardBase(empresaId, dashboardId);
  if (!dashboard) throw new Error('Dashboard nao encontrado para exportacao.');
  const consultasIds = Array.from(new Set((dashboard.widgets ?? []).map((widget) => widget.consulta_id).filter(Boolean)));
  const consultas = consultasIds.length
    ? await consultar<RegistroBi>('SELECT * FROM bi_consultas WHERE empresa_id = $1 AND id = ANY($2::BIGINT[]) ORDER BY id', [empresaId, consultasIds])
    : [];
  return {
    versao: 1,
    tipo: 'CONTROL_S_HUB_BI_DASHBOARD',
    exportado_em: new Date().toISOString(),
    dashboard,
    consultas
  };
}

function validarPacoteImportacaoDashboardBi(pacote: RegistroBi) {
  if (!pacote || typeof pacote !== 'object' || Array.isArray(pacote)) throw new Error('O arquivo deve conter um objeto JSON.');
  if (pacote.tipo !== 'CONTROL_S_HUB_BI_DASHBOARD') throw new Error('Tipo do arquivo deve ser CONTROL_S_HUB_BI_DASHBOARD.');
  const dashboard = pacote.dashboard;
  if (!dashboard || typeof dashboard !== 'object' || Array.isArray(dashboard)) throw new Error('Dashboard ausente ou invalido.');
  if (!texto(dashboard.nome)) throw new Error('Informe o nome do dashboard.');
  for (const campo of ['paginas', 'widgets', 'filtros']) {
    if (!Array.isArray(dashboard[campo])) throw new Error(`dashboard.${campo} deve ser uma lista.`);
  }
  if (!Array.isArray(pacote.consultas)) throw new Error('consultas deve ser uma lista.');
  if (!dashboard.paginas.length) throw new Error('Adicione ao menos uma pagina.');

  const consultasPorNome = new Set<string>();
  const consultasPorId = new Set<string>();
  pacote.consultas.forEach((consulta: RegistroBi, indice: number) => {
    const nome = texto(consulta?.nome);
    if (!nome || !texto(consulta?.sql_consulta)) throw new Error(`Consulta ${indice + 1}: nome e SQL obrigatorios.`);
    const chaveNome = nome.toLocaleLowerCase('pt-BR');
    if (consultasPorNome.has(chaveNome)) throw new Error(`Consulta duplicada no arquivo: ${nome}.`);
    consultasPorNome.add(chaveNome);
    if (consulta.id != null) consultasPorId.add(String(consulta.id));
    const permitirTsql = String(consulta.fonte_dados_tipo ?? '').toUpperCase() === 'SQLSERVER' || Boolean(consulta.conexao_sqlserver_id);
    if (consulta.parametros_json?.acesso_dados) {
      if (consulta.parametros_json.acesso_dados.versao !== 1) throw new Error(`Consulta ${nome}: versao de acesso_dados nao suportada.`);
      prepararEscopoSqlBi(String(consulta.sql_consulta), true, {}, resolverEscopoDadosBi(false));
    }
    validarSqlDashboard(consulta.sql_consulta, Boolean(consulta.permitir_procedure) || permitirTsql, permitirTsql);
  });

  const paginasPorNome = new Set(dashboard.paginas.map((pagina: RegistroBi) => texto(pagina?.nome)).filter(Boolean));
  const paginasPorId = new Set(dashboard.paginas.map((pagina: RegistroBi) => pagina?.id == null ? '' : String(pagina.id)).filter(Boolean));
  dashboard.paginas.forEach((pagina: RegistroBi, indice: number) => {
    if (!texto(pagina?.nome)) throw new Error(`Pagina ${indice + 1}: nome obrigatorio.`);
  });

  const filtros = new Set<string>();
  dashboard.filtros.forEach((filtro: RegistroBi, indice: number) => {
    const nome = texto(filtro?.nome);
    if (!nome) throw new Error(`Filtro ${indice + 1}: nome obrigatorio.`);
    if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(nome)) throw new Error(`Filtro ${nome}: use apenas letras, numeros e sublinhado.`);
    const chave = nome.toLocaleLowerCase('pt-BR');
    if (filtros.has(chave)) throw new Error(`Filtro duplicado: ${nome}.`);
    filtros.add(chave);
  });

  dashboard.widgets.forEach((widget: RegistroBi, indice: number) => {
    if (!texto(widget?.titulo)) throw new Error(`Widget ${indice + 1}: titulo obrigatorio.`);
    const consultaValida = widget.consulta_id != null
      ? consultasPorId.has(String(widget.consulta_id))
      : consultasPorNome.has(texto(widget.consulta_nome ?? widget.consulta).toLocaleLowerCase('pt-BR'));
    if (!consultaValida) throw new Error(`Widget ${indice + 1}: consulta vinculada nao encontrada no arquivo.`);
    if (widget.pagina_id != null && !paginasPorId.has(String(widget.pagina_id))) throw new Error(`Widget ${indice + 1}: pagina vinculada nao encontrada.`);
    if (widget.pagina_id == null && widget.pagina_nome && !paginasPorNome.has(texto(widget.pagina_nome))) throw new Error(`Widget ${indice + 1}: pagina vinculada nao encontrada.`);
    for (const campo of ['largura', 'altura']) {
      if (widget[campo] != null && (!Number.isFinite(Number(widget[campo])) || Number(widget[campo]) <= 0)) throw new Error(`Widget ${indice + 1}: ${campo} deve ser positiva.`);
    }
  });
}

export async function importarDashboardBi(empresaId: number, pacote: RegistroBi, usuarioId: number) {
  validarPacoteImportacaoDashboardBi(pacote);
  const mapaConsultas = new Map<number, number>();
  const mapaConsultasPorNome = new Map<string, number>();
  for (const consulta of pacote.consultas ?? []) {
    const nomeConsulta = String(consulta.nome ?? '').trim();
    const consultaExistente = nomeConsulta
      ? await consultarUm<RegistroBi>('SELECT id FROM bi_consultas WHERE empresa_id = $1 AND LOWER(nome) = LOWER($2) ORDER BY ativo DESC, id LIMIT 1', [empresaId, nomeConsulta])
      : null;
    const novaConsulta = await salvarConsultaBi(empresaId, { ...consulta, id: consultaExistente?.id ?? null, nome: nomeConsulta || consulta.nome }, usuarioId);
    if (consulta.id) mapaConsultas.set(Number(consulta.id), Number(novaConsulta?.id));
    if (nomeConsulta) mapaConsultasPorNome.set(nomeConsulta, Number(novaConsulta?.id));
  }
  const origem = pacote.dashboard ?? {};
  const dashboardDestinoId = Number(pacote.dashboard_destino_id ?? pacote.substituir_dashboard_id ?? origem.id ?? 0) || null;
  const nomeDashboard = String(origem.nome ?? 'Dashboard').trim();
  const dashboardExistente = dashboardDestinoId
    ? await consultarUm<RegistroBi>('SELECT id FROM bi_dashboards WHERE empresa_id = $1 AND id = $2', [empresaId, dashboardDestinoId])
    : await consultarUm<RegistroBi>(
        'SELECT id FROM bi_dashboards WHERE empresa_id = $1 AND LOWER(nome) = LOWER($2) AND COALESCE(status, \'\') <> $3 ORDER BY atualizado_em DESC NULLS LAST, id LIMIT 1',
        [empresaId, nomeDashboard, 'INATIVO']
      );
  const novo = await salvarDashboardBi(empresaId, { ...origem, id: dashboardExistente?.id ?? null, nome: nomeDashboard, status: origem.status ?? 'RASCUNHO' }, usuarioId);
  const dashboardId = Number(novo?.id);
  // A importacao substitui a estrutura do dashboard alvo para evitar duplicar paginas, filtros e widgets em manutencoes sucessivas.
  await consultar('UPDATE bi_dashboard_paginas SET ativo = FALSE WHERE dashboard_id = $1', [dashboardId]);
  await consultar('UPDATE bi_dashboard_widgets SET ativo = FALSE WHERE dashboard_id = $1', [dashboardId]);
  await consultar('UPDATE bi_filtros SET ativo = FALSE WHERE dashboard_id = $1', [dashboardId]);
  await consultar('DELETE FROM bi_widget_cache WHERE widget_id IN (SELECT id FROM bi_dashboard_widgets WHERE dashboard_id = $1)', [dashboardId]);
  const mapaPaginas = new Map<number, number>();
  const mapaPaginasPorNome = new Map<string, number>();
  for (const pagina of origem.paginas ?? []) {
    const novaPagina = await salvarPaginaBi(empresaId, dashboardId, { ...pagina, id: null, ativo: pagina.ativo !== false });
    if (pagina.id) mapaPaginas.set(Number(pagina.id), Number(novaPagina?.id));
    mapaPaginasPorNome.set(String(pagina.nome ?? '').trim(), Number(novaPagina?.id));
  }
  for (const filtro of origem.filtros ?? []) {
    await consultar(`
      INSERT INTO bi_filtros (dashboard_id, nome, label, tipo, campo, valor_padrao, opcoes_json, obrigatorio, global, ordem, ativo)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
    `, [
      dashboardId,
      filtro.nome,
      filtro.label ?? filtro.nome,
      filtro.tipo ?? 'TEXTO',
      filtro.campo ?? null,
      filtro.valor_padrao ?? null,
      JSON.stringify(filtro.opcoes_json ?? []),
      Boolean(filtro.obrigatorio),
      filtro.global !== false,
      Number(filtro.ordem ?? 1),
      filtro.ativo !== false
    ]);
  }
  const primeiraPaginaId = Number(Array.from(mapaPaginasPorNome.values())[0] ?? Array.from(mapaPaginas.values())[0] ?? null) || null;
  for (const widget of origem.widgets ?? []) {
    const consultaImportadaId = widget.consulta_id
      ? mapaConsultas.get(Number(widget.consulta_id))
      : mapaConsultasPorNome.get(String(widget.consulta_nome ?? widget.consulta ?? '').trim());
    const paginaImportadaId = widget.pagina_id
      ? mapaPaginas.get(Number(widget.pagina_id))
      : mapaPaginasPorNome.get(String(widget.pagina_nome ?? widget.pagina ?? 'Visao Geral').trim());
    await salvarWidgetBi(empresaId, dashboardId, {
      ...widget,
      id: null,
      pagina_id: paginaImportadaId ?? primeiraPaginaId,
      consulta_id: consultaImportadaId ?? null
    });
  }
  return carregarDashboardBase(empresaId, dashboardId);
}

export async function listarFinanceiroReceberBi(empresaId: number, filtros: RegistroBi = {}) {
  await garantirEstruturaAuxiliarBi();
  const params: unknown[] = [empresaId];
  const where = ['fr.empresa_id = $1'];
  const carencia = Math.max(0, Number(filtros.dias_carencia_vencimento ?? 0) || 0);
  const diasAtrasoUteisFr = `(CASE
    WHEN fr.data_vencimento IS NULL OR fr.data_vencimento::DATE >= CURRENT_DATE THEN 0
    ELSE GREATEST(0,
      (((CURRENT_DATE - DATE '2000-01-03') / 7) * 5 + LEAST(((CURRENT_DATE - DATE '2000-01-03') % 7) + 1, 5))
      - (((fr.data_vencimento::DATE - DATE '2000-01-03') / 7) * 5 + LEAST(((fr.data_vencimento::DATE - DATE '2000-01-03') % 7) + 1, 5))
    )
  END)`;

  const addBusca = (campo: string, valor: unknown) => {
    const termo = texto(valor);
    if (!termo) return;
    params.push(`%${termo}%`);
    where.push(`${campo} ILIKE $${params.length}`);
  };

  addBusca('fr.nome_cliente', filtros.cliente);
  addBusca('fr.loja_emitente', filtros.filial);

  const filtrosColunaFinanceiro: Record<string, string> = {
    empresa_id: 'fr.empresa_id::TEXT',
    loja_emitente: 'fr.loja_emitente::TEXT',
    duplicata: 'fr.duplicata',
    pedido_id: 'fr.pedido_id::TEXT',
    vendedor: 'fr.vendedor',
    vendedor1_id: 'fr.vendedor1_id::TEXT',
    nome_vendedor1: 'fr.nome_vendedor1',
    departamento_vend1_id: 'fr.departamento_vend1_id::TEXT',
    vendedor2_id: 'fr.vendedor2_id::TEXT',
    nome_vendedor2: 'fr.nome_vendedor2',
    departamento_vend2_id: 'fr.departamento_vend2_id::TEXT',
    parceiro: 'fr.parceiro',
    parceiro1_id: 'fr.parceiro1_id',
    sccat_parceiro1: 'fr.sccat_parceiro1',
    nome_parceiro1: 'fr.nome_parceiro1',
    parceiro2_id: 'fr.parceiro2_id',
    nome_parceiro2: 'fr.nome_parceiro2',
    sccat_parceiro2: 'fr.sccat_parceiro2',
    cliente_id: 'fr.cliente_id::TEXT',
    nome_cliente: 'fr.nome_cliente',
    titulo: 'fr.titulo',
    parcela: 'fr.parcela',
    portador: 'fr.portador',
    data_emissao: `TO_CHAR(fr.data_emissao, 'DD/MM/YYYY')`,
    data_vencimento: `TO_CHAR(fr.data_vencimento, 'DD/MM/YYYY')`,
    dias_atraso: 'fr.dias_atraso::TEXT',
    dias_atraso_uteis: `${diasAtrasoUteisFr}::TEXT`,
    aliquota_juros: 'fr.aliquota_juros::TEXT',
    valor_titulo: 'fr.valor_titulo::TEXT',
    data_pagamento: `TO_CHAR(fr.data_pagamento, 'DD/MM/YYYY')`,
    valor_pago: 'fr.valor_pago::TEXT',
    valor_desconto: 'fr.valor_desconto::TEXT',
    valor_multa: 'fr.valor_multa::TEXT',
    valor_juros: 'fr.valor_juros::TEXT',
    valor_aberto: 'fr.valor_aberto::TEXT',
    observacao: 'fr.observacao'
  };

  Object.entries(filtrosColunaFinanceiro).forEach(([coluna, campo]) => {
    addBusca(`COALESCE(${campo}, '')`, filtros[`coluna_${coluna}`]);
  });

  const valorAcimaDe = Number(String(filtros.valor_acima_de ?? '').replace(',', '.'));
  if (Number.isFinite(valorAcimaDe) && valorAcimaDe > 0) {
    params.push(valorAcimaDe);
    where.push(`fr.valor_aberto >= $${params.length}`);
  }

  const vendedores = listaTextos(filtros.vendedores_ids ?? filtros.vendedor_id);
  if (vendedores.length) {
    params.push(vendedores);
    where.push(`(fr.vendedor1_id = ANY($${params.length}::TEXT[]) OR fr.vendedor2_id = ANY($${params.length}::TEXT[]))`);
  }

  if (String(filtros.limitar_vendedor_usuario ?? '') === 'true') {
    const vendedorUsuario = texto(filtros.vendedor_codigo_decis);
    if (!vendedorUsuario || vendedorUsuario === '__SEM_VENDEDOR_VINCULADO__') {
      where.push('1 = 0');
    } else {
      params.push(vendedorUsuario);
      where.push(`(fr.vendedor1_id = $${params.length} OR fr.vendedor2_id = $${params.length})`);
    }
  }

  const departamentos = listaNumeros(filtros.departamentos_ids ?? filtros.departamento_id);
  if (departamentos.length) {
    params.push(departamentos);
    where.push(`(fr.departamento_vend1_id = ANY($${params.length}::BIGINT[]) OR fr.departamento_vend2_id = ANY($${params.length}::BIGINT[]))`);
  }

  const portadores = listaTextos(filtros.portadores ?? filtros.portador);
  if (portadores.length) {
    params.push(portadores);
    where.push(`fr.portador = ANY($${params.length}::TEXT[])`);
  }

  if (String(filtros.sem_vendedor_encontrado ?? '') === 'true') {
    where.push(`((fr.vendedor IS NOT NULL AND NULLIF(fr.vendedor, '') IS NOT NULL) AND fr.vendedor1_id IS NULL AND fr.vendedor2_id IS NULL)`);
  }

  if (texto(filtros.data_abertura_inicial)) {
    params.push(filtros.data_abertura_inicial);
    where.push(`fr.data_emissao >= $${params.length}::DATE`);
  }
  if (texto(filtros.data_abertura_final)) {
    params.push(filtros.data_abertura_final);
    where.push(`fr.data_emissao <= $${params.length}::DATE`);
  }
  if (texto(filtros.data_vencimento_inicial)) {
    params.push(filtros.data_vencimento_inicial);
    where.push(`fr.data_vencimento >= $${params.length}::DATE`);
  }
  if (texto(filtros.data_vencimento_final)) {
    params.push(filtros.data_vencimento_final);
    where.push(`fr.data_vencimento <= $${params.length}::DATE`);
  }

  const inadimplencia = texto(filtros.inadimplencia || 'TODOS').toUpperCase();
  if (inadimplencia !== 'TODOS') {
    const vencidoComCarencia = `(fr.valor_aberto > 0 AND ${diasAtrasoUteisFr} > ${carencia})`;
    if (inadimplencia === 'NAO_VENCIDOS') {
      where.push(`(fr.valor_aberto > 0 AND ${diasAtrasoUteisFr} <= ${carencia})`);
    } else if (inadimplencia === 'VENCIDOS_30') {
      where.push(`${vencidoComCarencia} AND ${diasAtrasoUteisFr} <= 30`);
    } else if (inadimplencia === 'VENCIDOS_90') {
      where.push(`${vencidoComCarencia} AND ${diasAtrasoUteisFr} <= 90`);
    } else if (inadimplencia === 'VENCIDOS_ANO') {
      where.push(`${vencidoComCarencia} AND fr.data_vencimento >= DATE_TRUNC('YEAR', CURRENT_DATE)::DATE`);
    } else if (inadimplencia === 'VENCIDOS') {
      where.push(vencidoComCarencia);
    }
  }

  const limiteSolicitado = String(filtros.limite ?? '').toUpperCase() === 'TODOS'
    ? 100000
    : Number(filtros.limite ?? 100);
  const limite = Math.min(100000, Math.max(20, Number(limiteSolicitado) || 100));
  const offset = Math.max(0, Number(filtros.offset ?? 0) || 0);
  params.push(limite);
  const indiceLimite = params.length;
  params.push(offset);
  const indiceOffset = params.length;
  const sqlWhere = where.join('\n    AND ');
  const colunasOrdenacaoFinanceiro: Record<string, string> = {
    empresa_id: 'fr.empresa_id',
    loja_emitente: 'fr.loja_emitente',
    duplicata: 'fr.duplicata',
    pedido_id: 'fr.pedido_id',
    vendedor: 'fr.vendedor',
    vendedor1_id: 'fr.vendedor1_id',
    nome_vendedor1: 'fr.nome_vendedor1',
    departamento_vend1_id: 'fr.departamento_vend1_id',
    departamento_vendedor1: 'd1.descricao',
    vendedor2_id: 'fr.vendedor2_id',
    nome_vendedor2: 'fr.nome_vendedor2',
    departamento_vend2_id: 'fr.departamento_vend2_id',
    departamento_vendedor2: 'd2.descricao',
    parceiro: 'fr.parceiro',
    parceiro1_id: 'fr.parceiro1_id',
    sccat_parceiro1: 'fr.sccat_parceiro1',
    nome_parceiro1: 'fr.nome_parceiro1',
    parceiro2_id: 'fr.parceiro2_id',
    nome_parceiro2: 'fr.nome_parceiro2',
    sccat_parceiro2: 'fr.sccat_parceiro2',
    cliente_id: 'fr.cliente_id',
    nome_cliente: 'fr.nome_cliente',
    titulo: 'fr.titulo',
    parcela: 'fr.parcela',
    portador: 'fr.portador',
    data_emissao: 'fr.data_emissao',
    data_vencimento: 'fr.data_vencimento',
    dias_atraso: 'fr.dias_atraso',
    dias_atraso_uteis: diasAtrasoUteisFr,
    aliquota_juros: 'fr.aliquota_juros',
    valor_titulo: 'fr.valor_titulo',
    data_pagamento: 'fr.data_pagamento',
    valor_pago: 'fr.valor_pago',
    valor_desconto: 'fr.valor_desconto',
    valor_multa: 'fr.valor_multa',
    valor_juros: 'fr.valor_juros',
    valor_aberto: 'fr.valor_aberto',
    observacao: 'fr.observacao'
  };
  const colunaOrdenacao = colunasOrdenacaoFinanceiro[texto(filtros.ordenar_coluna)] ?? 'fr.data_vencimento';
  const direcaoOrdenacao = texto(filtros.ordenar_direcao).toUpperCase() === 'DESC' ? 'DESC' : 'ASC';

  const paramsSemLimite = params.slice(0, -2);
  const [resumo, linhas, graficoValorPorVendedor, graficoInadimplencia, graficoVencidoPorParceiro, graficoValorPorPortador, opcoesPortadores] = await Promise.all([
    consultarUm(
      `WITH filtrado AS (
        SELECT fr.*, ${diasAtrasoUteisFr} AS dias_atraso_uteis
        FROM financeiro_receber fr
        WHERE ${sqlWhere}
      )
      SELECT
        COUNT(*)::INTEGER AS quantidade_titulos,
        COUNT(*) FILTER (WHERE valor_aberto > 0)::INTEGER AS titulos_abertos,
        COUNT(*) FILTER (WHERE valor_aberto > 0 AND dias_atraso_uteis <= ${carencia})::INTEGER AS titulos_a_vencer,
        COUNT(*) FILTER (WHERE valor_aberto > 0 AND dias_atraso_uteis > ${carencia})::INTEGER AS titulos_vencidos,
        COUNT(DISTINCT COALESCE(NULLIF(cliente_id::TEXT, ''), NULLIF(nome_cliente, ''))) FILTER (WHERE valor_aberto > 0)::INTEGER AS quantidade_clientes,
        (
          SELECT COUNT(*)::INTEGER
          FROM (
            SELECT
              COALESCE(
                NULLIF(NULLIF(f.vendedor, ''), '0'),
                NULLIF(NULLIF(f.nome_vendedor1, ''), '0'),
                NULLIF(NULLIF(f.vendedor1_id, ''), '0'),
                'Sem vendedor'
              ) AS vendedor
            FROM filtrado f
            WHERE f.valor_aberto > 0
            GROUP BY 1
            HAVING COALESCE(SUM(f.valor_aberto), 0) > 0
          ) vendedores
        ) AS quantidade_vendedores,
        COALESCE(SUM(GREATEST(COALESCE(valor_titulo, 0), COALESCE(valor_aberto, 0) + COALESCE(valor_pago, 0) + COALESCE(valor_desconto, 0))), 0) AS valor_titulos,
        COALESCE(SUM(valor_aberto), 0) AS valor_aberto,
        COALESCE(SUM(CASE WHEN valor_aberto > 0 AND dias_atraso_uteis <= ${carencia} THEN valor_aberto ELSE 0 END), 0) AS valor_a_vencer,
        COALESCE(SUM(CASE WHEN valor_aberto > 0 AND dias_atraso_uteis > ${carencia} THEN valor_aberto ELSE 0 END), 0) AS valor_vencido,
        COALESCE(
          MAX(alterado_em),
          MAX(criado_em),
          MAX(data_emissao::TIMESTAMP),
          MAX(data_vencimento::TIMESTAMP)
        ) AS ultima_atualizacao
      FROM filtrado`,
      paramsSemLimite
    ),
    consultar(
      `SELECT
        fr.empresa_id,
        fr.loja_emitente,
        fr.duplicata,
        fr.pedido_id,
        fr.vendedor,
        COALESCE(NULLIF(NULLIF(fr.vendedor1_id::TEXT, ''), '0'), m1.codigo_decis, '-') AS vendedor1_id,
        COALESCE(m1.nome, NULLIF(NULLIF(fr.nome_vendedor1, ''), '0'), NULLIF(BTRIM(SPLIT_PART(COALESCE(fr.vendedor, ''), '/', 1)), ''), '-') AS nome_vendedor1,
        fr.departamento_vend1_id,
        d1.descricao AS departamento_vendedor1,
        COALESCE(NULLIF(NULLIF(fr.vendedor2_id::TEXT, ''), '0'), m2.codigo_decis, '-') AS vendedor2_id,
        COALESCE(m2.nome, NULLIF(NULLIF(fr.nome_vendedor2, ''), '0'), NULLIF(BTRIM(SPLIT_PART(COALESCE(fr.vendedor, ''), '/', 2)), ''), '-') AS nome_vendedor2,
        fr.departamento_vend2_id,
        d2.descricao AS departamento_vendedor2,
        fr.parceiro,
        fr.parceiro1_id,
        fr.sccat_parceiro1,
        fr.nome_parceiro1,
        fr.parceiro2_id,
        fr.nome_parceiro2,
        fr.sccat_parceiro2,
        fr.cliente_id,
        fr.nome_cliente,
        fr.titulo,
        fr.parcela,
        fr.portador,
        fr.data_emissao,
        fr.data_vencimento,
        fr.dias_atraso,
        ${diasAtrasoUteisFr} AS dias_atraso_uteis,
        fr.aliquota_juros,
        fr.valor_titulo,
        fr.data_pagamento,
        fr.valor_pago,
        fr.valor_desconto,
        fr.valor_multa,
        fr.valor_juros,
        fr.valor_aberto,
        fr.observacao,
        COALESCE(m1.email_notificacao, m1.email) AS email_vendedor1_notificacao,
        COALESCE(m2.email_notificacao, m2.email) AS email_vendedor2_notificacao
      FROM financeiro_receber fr
      LEFT JOIN frota_motoristas m1 ON m1.codigo_decis = NULLIF(NULLIF(fr.vendedor1_id::TEXT, ''), '0')
      LEFT JOIN frota_motoristas m2 ON m2.codigo_decis = NULLIF(NULLIF(fr.vendedor2_id::TEXT, ''), '0')
      LEFT JOIN frota_departamentos d1 ON d1.id = fr.departamento_vend1_id
      LEFT JOIN frota_departamentos d2 ON d2.id = fr.departamento_vend2_id
      WHERE ${sqlWhere}
      ORDER BY ${colunaOrdenacao} ${direcaoOrdenacao} NULLS LAST, fr.nome_cliente ASC, fr.duplicata ASC
      LIMIT $${indiceLimite}
      OFFSET $${indiceOffset}`,
      params
    ),
    consultar(
      `SELECT
        COALESCE(NULLIF(NULLIF(fr.vendedor, ''), '0'), NULLIF(NULLIF(fr.nome_vendedor1, ''), '0'), NULLIF(NULLIF(fr.vendedor1_id, ''), '0'), 'Sem vendedor') AS vendedor,
        COALESCE(SUM(CASE WHEN fr.valor_aberto > 0 AND ${diasAtrasoUteisFr} <= ${carencia} THEN fr.valor_aberto ELSE 0 END), 0) AS valor_a_vencer,
        COALESCE(SUM(CASE WHEN fr.valor_aberto > 0 AND ${diasAtrasoUteisFr} > ${carencia} THEN fr.valor_aberto ELSE 0 END), 0) AS valor_vencido,
        COALESCE(SUM(fr.valor_aberto), 0) AS valor_aberto,
        COUNT(*) FILTER (WHERE fr.valor_aberto > 0)::INTEGER AS titulos_abertos
      FROM financeiro_receber fr
      WHERE ${sqlWhere}
      GROUP BY 1
      HAVING COALESCE(SUM(fr.valor_aberto), 0) > 0
      ORDER BY valor_aberto DESC
      LIMIT 12`,
      paramsSemLimite
    ),
    consultar(
      `SELECT fase,
        COALESCE(SUM(valor_aberto), 0) AS valor_aberto,
        COUNT(*)::INTEGER AS quantidade_titulos
      FROM (
        SELECT fr.valor_aberto,
          CASE
            WHEN fr.valor_aberto <= 0 THEN 'Sem valor aberto'
            WHEN ${diasAtrasoUteisFr} <= ${carencia} THEN 'A vencer'
            WHEN ${diasAtrasoUteisFr} <= 30 THEN 'Vencidos ate 30 dias uteis'
            WHEN ${diasAtrasoUteisFr} <= 90 THEN 'Vencidos de 31 a 90 dias uteis'
            WHEN fr.data_vencimento >= DATE_TRUNC('YEAR', CURRENT_DATE)::DATE THEN 'Vencidos no ano'
            ELSE 'Vencidos anos anteriores'
          END AS fase,
          CASE
            WHEN fr.valor_aberto <= 0 THEN 6
            WHEN ${diasAtrasoUteisFr} <= ${carencia} THEN 1
            WHEN ${diasAtrasoUteisFr} <= 30 THEN 2
            WHEN ${diasAtrasoUteisFr} <= 90 THEN 3
            WHEN fr.data_vencimento >= DATE_TRUNC('YEAR', CURRENT_DATE)::DATE THEN 4
            ELSE 5
          END AS ordem
        FROM financeiro_receber fr
        WHERE ${sqlWhere}
      ) fases
      GROUP BY fase, ordem
      ORDER BY ordem ASC`,
      paramsSemLimite
    ),
    consultar(
      `SELECT
        COALESCE(
          NULLIF(NULLIF(fr.parceiro, ''), '0'),
          NULLIF(NULLIF(fr.nome_parceiro1, ''), '0'),
          NULLIF(NULLIF(fr.nome_parceiro2, ''), '0'),
          NULLIF(NULLIF(fr.parceiro1_id, ''), '0'),
          NULLIF(NULLIF(fr.parceiro2_id, ''), '0'),
          'Sem parceiro'
        ) AS parceiro,
        COALESCE(SUM(CASE WHEN fr.valor_aberto > 0 AND ${diasAtrasoUteisFr} <= ${carencia} THEN fr.valor_aberto ELSE 0 END), 0) AS valor_a_vencer,
        COALESCE(SUM(CASE WHEN fr.valor_aberto > 0 AND ${diasAtrasoUteisFr} > ${carencia} THEN fr.valor_aberto ELSE 0 END), 0) AS valor_vencido,
        COALESCE(SUM(fr.valor_aberto), 0) AS valor_aberto,
        COUNT(*) FILTER (WHERE fr.valor_aberto > 0)::INTEGER AS titulos_vencidos
      FROM financeiro_receber fr
      WHERE ${sqlWhere}
        AND fr.valor_aberto > 0
      GROUP BY 1
      HAVING COALESCE(SUM(fr.valor_aberto), 0) > 0
      ORDER BY valor_aberto DESC
      LIMIT 12`,
      paramsSemLimite
    ),
    consultar(
      `SELECT
        COALESCE(NULLIF(NULLIF(fr.portador, ''), '0'), 'Sem portador') AS portador,
        COALESCE(SUM(CASE WHEN fr.valor_aberto > 0 AND ${diasAtrasoUteisFr} <= ${carencia} THEN fr.valor_aberto ELSE 0 END), 0) AS valor_a_vencer,
        COALESCE(SUM(CASE WHEN fr.valor_aberto > 0 AND ${diasAtrasoUteisFr} > ${carencia} THEN fr.valor_aberto ELSE 0 END), 0) AS valor_vencido,
        COALESCE(SUM(fr.valor_aberto), 0) AS valor_aberto,
        COUNT(*) FILTER (WHERE fr.valor_aberto > 0)::INTEGER AS titulos_abertos
      FROM financeiro_receber fr
      WHERE ${sqlWhere}
        AND fr.valor_aberto > 0
      GROUP BY 1
      HAVING COALESCE(SUM(fr.valor_aberto), 0) > 0
      ORDER BY valor_aberto DESC
      LIMIT 12`,
      paramsSemLimite
    ),
    consultar(
      `SELECT DISTINCT COALESCE(NULLIF(NULLIF(fr.portador, ''), '0'), 'Sem portador') AS portador
      FROM financeiro_receber fr
      WHERE ${sqlWhere}
        AND fr.valor_aberto > 0
      ORDER BY portador ASC
      LIMIT 250`,
      paramsSemLimite
    )
  ]);

  return {
    resumo,
    linhas,
    grafico_valor_por_vendedor: graficoValorPorVendedor,
    grafico_inadimplencia: graficoInadimplencia,
    grafico_vencido_por_parceiro: graficoVencidoPorParceiro,
    grafico_valor_por_portador: graficoValorPorPortador,
    opcoes_portadores: opcoesPortadores
  };
}

export async function listarOpcoesFiltrosFinanceiroReceberBi(empresaId: number, vendedorCodigoDecis?: string) {
  await garantirEstruturaAuxiliarBi();
  const motoristas = await consultar(
    `SELECT m.codigo_decis, m.nome, d.descricao AS departamento_descricao
     FROM frota_motoristas m
     LEFT JOIN frota_departamentos d ON d.id = m.departamento_id AND d.empresa_id = $1
     WHERE m.excluido = FALSE AND ($2::text IS NULL OR m.codigo_decis::text = $2)
     ORDER BY m.nome`,
    [empresaId, vendedorCodigoDecis || null]
  );
  const departamentos = await consultar(
    `SELECT d.id, d.codigo_decis, d.descricao, d.filial_decis
     FROM frota_departamentos d
     WHERE d.empresa_id = $1 AND d.excluido = FALSE
       AND ($2::text IS NULL OR EXISTS (
         SELECT 1 FROM frota_motoristas m WHERE m.departamento_id = d.id
           AND m.excluido = FALSE AND m.codigo_decis::text = $2
       ))
     ORDER BY d.descricao`,
    [empresaId, vendedorCodigoDecis || null]
  );
  return { departamentos, motoristas };
}

export async function obterMotoristaVinculadoUsuarioBi(usuarioId: number) {
  await garantirEstruturaAuxiliarBi();
  return consultarUm<RegistroBi>(
    `SELECT id, codigo_decis, nome
    FROM frota_motoristas
    WHERE usuario_id = $1
      AND ativo = TRUE
      AND excluido = FALSE
    ORDER BY nome ASC
    LIMIT 1`,
    [usuarioId]
  );
}

export async function listarVendedoresReceberSemEmailBi(empresaId: number, vendedorCodigoDecis?: string | null) {
  await garantirEstruturaAuxiliarBi();
  return consultar(
    `SELECT DISTINCT m.id, m.codigo_decis, m.nome, m.email, m.email_notificacao
    FROM financeiro_receber fr
    INNER JOIN frota_motoristas m ON m.codigo_decis IN (fr.vendedor1_id, fr.vendedor2_id)
    WHERE fr.empresa_id = $1
      AND fr.valor_aberto > 0
      AND ($2::TEXT IS NULL OR m.codigo_decis = $2::TEXT)
      AND COALESCE(NULLIF(m.email_notificacao, ''), NULLIF(m.email, '')) IS NULL
      AND m.excluido = FALSE
    ORDER BY m.nome ASC`,
    [empresaId, texto(vendedorCodigoDecis) || null]
  );
}

export async function atualizarEmailNotificacaoVendedorBi(motoristaId: number, emailNotificacao: string, usuarioId: number) {
  await garantirEstruturaAuxiliarBi();
  return consultarUm(
    `UPDATE frota_motoristas
    SET email_notificacao = NULLIF($2, ''),
      alterado_em = NOW(),
      alterado_por_usuario_id = $3
    WHERE id = $1
      AND excluido = FALSE
    RETURNING id, codigo_decis, nome, email, email_notificacao`,
    [motoristaId, texto(emailNotificacao), usuarioId]
  );
}
