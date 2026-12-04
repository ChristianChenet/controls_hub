const sqlite3 = require('C:/Users/Daikin/AppData/Roaming/npm/node_modules/n8n/node_modules/sqlite3');
const fs = require('fs');
const db = new sqlite3.Database('C:/Users/Daikin/.n8n/database.sqlite', sqlite3.OPEN_READONLY);
const sql = "SELECT id, name, active, nodes, connections, settings, staticData, updatedAt FROM workflow_entity WHERE id = ?";
db.get(sql, ['VG3sj6yy87GSCSYw'], (err, row) => {
  if (err) throw err;
  if (!row) throw new Error('Workflow nao encontrado');
  const out = { ...row, nodes: JSON.parse(row.nodes), connections: JSON.parse(row.connections), settings: row.settings ? JSON.parse(row.settings) : {}, staticData: row.staticData ? JSON.parse(row.staticData) : null };
  fs.writeFileSync('C:/Control S Hub/backups/workflow_frota_before_km_' + new Date().toISOString().replace(/[:.]/g,'-') + '.json', JSON.stringify(out, null, 2));
  fs.writeFileSync('C:/Control S Hub/logs/workflow_frota_atual.json', JSON.stringify(out, null, 2));
  console.log(JSON.stringify({ id: row.id, name: row.name, active: row.active, nodes: out.nodes.length, updatedAt: row.updatedAt }, null, 2));
  db.close();
});
