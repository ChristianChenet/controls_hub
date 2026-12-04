const sqlite3 = require('C:/Users/Daikin/AppData/Roaming/npm/node_modules/n8n/node_modules/sqlite3');
const db = new sqlite3.Database('C:/Users/Daikin/.n8n/database.sqlite');
db.get("SELECT id, name, active, versionId, activeVersionId, versionCounter, updatedAt FROM workflow_entity WHERE id = 'VG3sj6yy87GSCSYw'", (err, row) => {
  if (err) throw err;
  console.log(JSON.stringify(row, null, 2));
  db.close();
});
