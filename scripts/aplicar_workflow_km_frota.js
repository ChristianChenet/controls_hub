const sqlite3 = require('C:/Users/Daikin/AppData/Roaming/npm/node_modules/n8n/node_modules/sqlite3');
const fs = require('fs');
const crypto = require('crypto');

const workflowId = 'VG3sj6yy87GSCSYw';
const dbPath = 'C:/Users/Daikin/.n8n/database.sqlite';
const backupDir = 'C:/Control S Hub/backups';
const logDir = 'C:/Control S Hub/logs';
const queryBuscarKm = fs.readFileSync('C:/Control S Hub/scripts/query_buscar_km_frota.sql', 'utf8');
const codePrepararKm = fs.readFileSync('C:/Control S Hub/scripts/preparar_km_frota_code.js', 'utf8');

function uuid() { return crypto.randomUUID(); }

function nodePostgres(name, position, query) {
  return {
    parameters: { operation: 'executeQuery', query, options: {} },
    type: 'n8n-nodes-base.postgres',
    typeVersion: 2.6,
    position,
    id: uuid(),
    name,
    credentials: { postgres: { id: 'Da8O7pSkgsWNeykd', name: 'Control S Hub' } }
  };
}

function nodeMssql(name, position, query) {
  return {
    parameters: { operation: 'executeQuery', query, options: {} },
    type: 'n8n-nodes-base.microsoftSql',
    typeVersion: 1.1,
    position,
    id: uuid(),
    name,
    credentials: { microsoftSql: { id: '1QFOYPjgbCONKzC7', name: 'Conexão Decis' } }
  };
}

function nodeCode(name, position, jsCode) {
  return {
    parameters: { jsCode },
    type: 'n8n-nodes-base.code',
    typeVersion: 2,
    position,
    id: uuid(),
    name
  };
}

const novosNomes = [
  'Control S Hub - Buscar KM Frota para DECIS',
  'Preparar KM Frota para DECIS',
  'DECIS - Integrar KM Frota',
  'Control S Hub - Marcar KM integrado'
];

const db = new sqlite3.Database(dbPath);
db.serialize(() => {
  db.get('SELECT * FROM workflow_entity WHERE id = ?', [workflowId], (err, row) => {
    if (err) throw err;
    if (!row) throw new Error('Workflow nao encontrado: ' + workflowId);

    const nodesOriginais = JSON.parse(row.nodes);
    const connectionsOriginais = JSON.parse(row.connections || '{}');
    const nodes = nodesOriginais.filter((node) => !novosNomes.includes(node.name));
    const connections = JSON.parse(JSON.stringify(connectionsOriginais));

    for (const nome of novosNomes) delete connections[nome];
    for (const origem of Object.keys(connections)) {
      for (const saida of connections[origem].main || []) {
        for (let i = saida.length - 1; i >= 0; i--) {
          if (novosNomes.includes(saida[i].node)) saida.splice(i, 1);
        }
      }
    }

    const buscarKm = nodePostgres('Control S Hub - Buscar KM Frota para DECIS', [224, 1168], queryBuscarKm);
    const prepararKm = nodeCode('Preparar KM Frota para DECIS', [464, 1168], codePrepararKm);
    const integrarKm = nodeMssql('DECIS - Integrar KM Frota', [704, 1168], '{{ $json.sql_integracao }}');
    const marcarKm = nodePostgres('Control S Hub - Marcar KM integrado', [928, 1168], `UPDATE PUBLIC.FROTA_APONTAMENTOS_KM
   SET INTEGRADO = TRUE,
       DATA_HORA_INTEGRACAO = NOW(),
       USUARIO_ULTIMA_ALTERACAO_ID = COALESCE(USUARIO_ULTIMA_ALTERACAO_ID, 9996),
       DATA_HORA_ULTIMA_ALTERACAO = NOW()
 WHERE ID = {{ Number($json.apontamento_id) }}
   AND VALIDADO = TRUE
   AND COALESCE(EXCLUIDO, FALSE) = FALSE
   AND COALESCE(CANCELADO, FALSE) = FALSE
RETURNING ID, INTEGRADO, DATA_HORA_INTEGRACAO;`);

    nodes.push(buscarKm, prepararKm, integrarKm, marcarKm);

    connections['Configura os Parametros1'] = connections['Configura os Parametros1'] || { main: [[]] };
    connections['Configura os Parametros1'].main = connections['Configura os Parametros1'].main || [[]];
    connections['Configura os Parametros1'].main[0] = connections['Configura os Parametros1'].main[0] || [];
    if (!connections['Configura os Parametros1'].main[0].some((conn) => conn.node === buscarKm.name)) {
      connections['Configura os Parametros1'].main[0].push({ node: buscarKm.name, type: 'main', index: 0 });
    }
    connections[buscarKm.name] = { main: [[{ node: prepararKm.name, type: 'main', index: 0 }]] };
    connections[prepararKm.name] = { main: [[{ node: integrarKm.name, type: 'main', index: 0 }]] };
    connections[integrarKm.name] = { main: [[{ node: marcarKm.name, type: 'main', index: 0 }]] };

    const now = new Date().toISOString().replace('T', ' ').replace('Z', '');
    const versionId = uuid();
    const backupPath = `${backupDir}/workflow_frota_pre_km_update_${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
    fs.writeFileSync(backupPath, JSON.stringify({ ...row, nodes: nodesOriginais, connections: connectionsOriginais }, null, 2));
    fs.writeFileSync(`${logDir}/workflow_frota_com_km_preview.json`, JSON.stringify({ nodes, connections }, null, 2));

    db.run(
      'UPDATE workflow_entity SET nodes = ?, connections = ?, versionId = ?, updatedAt = ?, versionCounter = versionCounter + 1 WHERE id = ?',
      [JSON.stringify(nodes), JSON.stringify(connections), versionId, now, workflowId],
      function(updateErr) {
        if (updateErr) throw updateErr;
        console.log(JSON.stringify({ atualizado: this.changes, nodes: nodes.length, backupPath, versionId }, null, 2));
        db.close();
      }
    );
  });
});
