const sqlite3 = require('C:/Users/Daikin/AppData/Roaming/npm/node_modules/n8n/node_modules/sqlite3');
const db = new sqlite3.Database('C:/Users/Daikin/.n8n/database.sqlite', sqlite3.OPEN_READONLY);
db.all("PRAGMA table_info(workflow_entity)", [], (err, rows) => {
  if (err) throw err;
  console.log(JSON.stringify(rows, null, 2));
  db.close();
});
