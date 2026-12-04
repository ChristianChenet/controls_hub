import fs from 'node:fs';
import crypto from 'node:crypto';

const decisCred = { microsoftSql: { id: '1QFOYPjgbCONKzC7', name: 'Conexão Decis' } };
const hubCred = { postgres: { id: 'Da8O7pSkgsWNeykd', name: 'Control S Hub' } };
const uid = () => crypto.randomUUID();

const sqlDoc = fs.readFileSync('docs/logistica-consultas-integracao-banco-a-banco.sql', 'utf8');

function trecho(iniMarcador, fimMarcador) {
  const ini = sqlDoc.indexOf(iniMarcador);
  if (ini < 0) throw new Error(`Marcador nao encontrado: ${iniMarcador}`);
  const fim = fimMarcador ? sqlDoc.indexOf(fimMarcador, ini + iniMarcador.length) : sqlDoc.length;
  if (fim < 0) throw new Error(`Marcador final nao encontrado: ${fimMarcador}`);
  return sqlDoc.slice(ini, fim).trim();
}

const parametrosGerais = `const hoje = new Date();

function formatarDataSql(data) {
  const ano = data.getFullYear();
  const mes = String(data.getMonth() + 1).padStart(2, '0');
  const dia = String(data.getDate()).padStart(2, '0');
  const hora = String(data.getHours()).padStart(2, '0');
  const minuto = String(data.getMinutes()).padStart(2, '0');
  const segundo = String(data.getSeconds()).padStart(2, '0');

  return \`\${ano}-\${mes}-\${dia} \${hora}:\${minuto}:\${segundo}\`;
}

const dataInicial = new Date(
  hoje.getFullYear(),
  hoje.getMonth(),
  hoje.getDate() - 1,
  0,
  0,
  0
);

const cfopsObraSql = [
  1949, 5949,
].join(',');

const cfopsVendaSql = [
  5101, 5102, 5103, 5104, 5105, 5106, 5109, 5110,
  5111, 5112, 5113, 5114, 5115, 5922, 5118,
  5119, 5120, 5122, 5123, 5124, 5125, 5401, 5402,
  5403, 5405, 5655, 5656, 6101, 6102, 6103, 6104,
  6105, 6106, 6107, 6108, 6109, 6110, 6111, 6112,
  6113, 6114, 6115, 6922, 6118, 6119, 6120,
  6122, 6123, 6124, 6125, 6401, 6402, 6403, 6404,
  6655, 6656,
].join(',');

const cfopsDevolucaoSql = [
  1201, 1202, 1410, 1411, 2201, 2202, 2410, 2411, 1949, 2949,
].join(',');

const cfopsServicoSql = [
  5303, 5933, 6933,
].join(',');

const cfopsTodosSql = [
  cfopsVendaSql,
  cfopsObraSql,
  cfopsDevolucaoSql,
  cfopsServicoSql,
].filter(Boolean).join(',');

return [
  {
    json: {
      empresaId: 1,
      dataInicialSql: formatarDataSql(dataInicial),
      dataFinalSql: formatarDataSql(hoje),
      cfopsObraSql,
      cfopsVendaSql,
      cfopsDevolucaoSql,
      cfopsServicoSql,
      cfopsTodosSql,
      origemIntegracaoSql: 'DECIS_SQL_SERVER',
    },
  },
];`;

const queryNotas = fs.readFileSync('docs/logistica-consulta-notas-decis.sql', 'utf8');
const queryItens = fs.readFileSync('docs/logistica-consulta-produtos-notas-decis.sql', 'utf8');
const queryMdfe = fs.readFileSync('docs/logistica-consulta-mdfe-decis.sql', 'utf8');
const queryMdfeNotas = fs.readFileSync('docs/logistica-consulta-mdfe-notas-decis.sql', 'utf8');

const insertNotas = trecho('-- INSERT 1 - NOTAS FISCAIS NO CONTROL S HUB', '-- CONSULTA 2 - PRODUTOS / ITENS DAS NOTAS DO ERP');
const insertItens = trecho('-- INSERT 2 - PRODUTOS / ITENS DAS NOTAS NO CONTROL S HUB', '-- CONSULTA 3 - MDF-E DO ERP');
const insertMdfe = trecho('-- INSERT 3 - MDF-E DO ERP NO CONTROL S HUB', '-- CONSULTA 4 - VINCULO MDF-E X NOTA FISCAL DO ERP');
const insertMdfeNotas = trecho('-- INSERT 4 - VINCULO MDF-E X NOTA FISCAL NO CONTROL S HUB', '-- CONSULTA 5 - ERP BUSCAR MDF-E GERADO/AUTORIZADO NO HUB');
const buscarRetornoHub = trecho('-- CONSULTA 5 - ERP BUSCAR MDF-E GERADO/AUTORIZADO NO HUB', '-- INSERT 5 - MDF-E DO HUB NO DECIS');
const gravarRetornoHub = trecho('-- INSERT 5 - MDF-E DO HUB NO DECIS', '-- UPDATE 5 - ERP CONFIRMAR QUE IMPORTOU O MDF-E DO HUB');
const confirmarRetornoHub = trecho('-- UPDATE 5 - ERP CONFIRMAR QUE IMPORTOU O MDF-E DO HUB');

const limparDadosIntegracao = `function limparValor(valor) {
  if (valor === null || valor === undefined) return valor;

  if (typeof valor === 'string') {
    return valor
      .replace(/\\u0000/g, '')
      .replace(/[\\u0001-\\u0008\\u000B\\u000C\\u000E-\\u001F\\u007F-\\u009F]/g, '')
      .trim();
  }

  return valor;
}

function limparProfundo(valor) {
  if (Array.isArray(valor)) {
    return valor.map(limparProfundo);
  }

  if (valor && typeof valor === 'object') {
    return Object.fromEntries(
      Object.entries(valor).map(([chave, item]) => [chave, limparProfundo(item)])
    );
  }

  return limparValor(valor);
}

return items.map((item) => ({
  json: limparProfundo(item.json),
}));`;

function codeNode(name, jsCode, x, y) {
  return { parameters: { jsCode }, type: 'n8n-nodes-base.code', typeVersion: 2, position: [x, y], id: uid(), name };
}

function msNode(name, query, x, y, disabled = false) {
  return { parameters: { operation: 'executeQuery', query, options: {} }, id: uid(), name, type: 'n8n-nodes-base.microsoftSql', typeVersion: 1, position: [x, y], credentials: decisCred, disabled };
}

function pgNode(name, query, x, y, disabled = false) {
  return { parameters: { operation: 'executeQuery', query, options: {} }, id: uid(), name, type: 'n8n-nodes-base.postgres', typeVersion: 2, position: [x, y], credentials: hubCred, disabled };
}

const schedule = {
  parameters: { rule: { interval: [{ field: 'minutes', minutesInterval: 30 }] } },
  type: 'n8n-nodes-base.scheduleTrigger',
  typeVersion: 1.3,
  position: [-1520, 80],
  id: uid(),
  name: 'Agendado para executar a cada 30 Minutos',
};

const sticky = {
  parameters: {
    content: 'Integracao Logistica DECIS x Control S Hub\\n\\nFluxos ativos:\\n- NF-e -> logistica_notas_fiscais\\n- Produtos NF-e -> logistica_notas_itens\\n- MDF-e ERP -> logistica_mdfes\\n- MDF-e x NF-e -> logistica_mdfe_notas\\n- MDF-e autorizado no Hub -> VDNOTAC/VDNOTAELETRONICA/VDNOTAMDFE e filhos no DECIS\\n\\nAntes de gravar no PostgreSQL, cada fluxo passa por limpeza de textos para remover NUL/control chars e espacos finais vindos do DECIS.\\n\\nO retorno HUB -> ERP so busca MDF-e autorizado, liberado para ERP e ainda nao integrado; depois da gravacao no DECIS, marca enviado_erp no Hub.',
    height: 300,
    width: 520,
    color: 4,
  },
  type: 'n8n-nodes-base.stickyNote',
  typeVersion: 1,
  position: [-1520, -360],
  id: uid(),
  name: 'Observações',
};

const parametros = codeNode('Configura os Parametros', parametrosGerais, -1240, 80);
const buscarNotas = msNode('DECIS - Buscar NF-e Logistica', queryNotas, -920, -320);
const limparNotas = codeNode('Limpar NF-e antes de gravar', limparDadosIntegracao, -560, -320);
const upsertNotas = pgNode('Control S Hub - Upsert logistica_notas_fiscais', insertNotas, -200, -320);
const buscarItens = msNode('DECIS - Buscar Produtos das NF-e', queryItens, -920, -80);
const limparItens = codeNode('Limpar Produtos antes de gravar', limparDadosIntegracao, -560, -80);
const upsertItens = pgNode('Control S Hub - Upsert logistica_notas_itens', insertItens, -200, -80);
const buscarMdfe = msNode('DECIS - Buscar MDF-e Logistica', queryMdfe, -920, 160);
const limparMdfe = codeNode('Limpar MDF-e antes de gravar', limparDadosIntegracao, -560, 160);
const upsertMdfe = pgNode('Control S Hub - Upsert logistica_mdfes', insertMdfe, -200, 160);
const buscarMdfeNotas = msNode('DECIS - Buscar MDF-e x NF-e', queryMdfeNotas, -920, 400);
const limparMdfeNotas = codeNode('Limpar MDF-e x NF-e antes de gravar', limparDadosIntegracao, -560, 400);
const upsertMdfeNotas = pgNode('Control S Hub - Upsert logistica_mdfe_notas', insertMdfeNotas, -200, 400);
const buscarRetorno = pgNode('Control S Hub - Buscar MDF-e autorizado para ERP', buscarRetornoHub, -920, 700);
const gravarRetorno = msNode('DECIS - Gravar MDF-e gerado pelo HUB', gravarRetornoHub, -560, 700);
const confirmarRetorno = pgNode('Control S Hub - Confirmar MDF-e importado pelo ERP', confirmarRetornoHub, -200, 700);

const nodes = [
  sticky,
  schedule,
  parametros,
  buscarNotas,
  limparNotas,
  upsertNotas,
  buscarItens,
  limparItens,
  upsertItens,
  buscarMdfe,
  limparMdfe,
  upsertMdfe,
  buscarMdfeNotas,
  limparMdfeNotas,
  upsertMdfeNotas,
  buscarRetorno,
  gravarRetorno,
  confirmarRetorno,
];

const connections = {
  [schedule.name]: { main: [[{ node: parametros.name, type: 'main', index: 0 }]] },
  [parametros.name]: { main: [[
    { node: buscarNotas.name, type: 'main', index: 0 },
    { node: buscarItens.name, type: 'main', index: 0 },
    { node: buscarMdfe.name, type: 'main', index: 0 },
    { node: buscarMdfeNotas.name, type: 'main', index: 0 },
    { node: buscarRetorno.name, type: 'main', index: 0 },
  ]] },
  [buscarNotas.name]: { main: [[{ node: limparNotas.name, type: 'main', index: 0 }]] },
  [limparNotas.name]: { main: [[{ node: upsertNotas.name, type: 'main', index: 0 }]] },
  [buscarItens.name]: { main: [[{ node: limparItens.name, type: 'main', index: 0 }]] },
  [limparItens.name]: { main: [[{ node: upsertItens.name, type: 'main', index: 0 }]] },
  [buscarMdfe.name]: { main: [[{ node: limparMdfe.name, type: 'main', index: 0 }]] },
  [limparMdfe.name]: { main: [[{ node: upsertMdfe.name, type: 'main', index: 0 }]] },
  [buscarMdfeNotas.name]: { main: [[{ node: limparMdfeNotas.name, type: 'main', index: 0 }]] },
  [limparMdfeNotas.name]: { main: [[{ node: upsertMdfeNotas.name, type: 'main', index: 0 }]] },
  [buscarRetorno.name]: { main: [[{ node: gravarRetorno.name, type: 'main', index: 0 }]] },
  [gravarRetorno.name]: { main: [[{ node: confirmarRetorno.name, type: 'main', index: 0 }]] },
};

const workflow = {
  name: 'CONTROL S - Integração DECIS x Control S Hub - Logística',
  nodes,
  pinData: {},
  connections,
  active: false,
  settings: {
    executionOrder: 'v1',
    binaryMode: 'separate',
    availableInMCP: false,
    timeSavedMode: 'fixed',
    timezone: 'America/Sao_Paulo',
    callerPolicy: 'workflowsFromSameOwner',
  },
  versionId: uid(),
  meta: {
    templateCredsSetupCompleted: true,
    instanceId: '0fcc1076d5c99ee510b60c70ff076ec5ad130e62d12439a999c1aea4f83d556e',
  },
  id: 'control-s-logistica-decis-hub',
  tags: [],
};

const destino = 'docs/CONTROL S - Integração DECIS x Control S Hub - Logística.json';
fs.writeFileSync(destino, JSON.stringify(workflow, null, 2), 'utf8');
JSON.parse(fs.readFileSync(destino, 'utf8'));
console.log(destino);
