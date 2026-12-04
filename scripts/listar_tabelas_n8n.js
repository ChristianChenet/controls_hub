const sqlite3 = require('C:/Users/Daikin/AppData/Roaming/npm/node_modules/n8n/node_modules/sqlite3');
const db = new sqlite3.Database('C:/Users/Daikin/.n8n/database.sqlite', sqlite3.OPEN_READONLY);
db.all("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name", [], (err, rows) => {
  if (err) throw err;
  console.log(rows.map(r => r.name).join('\n'));
  db.close();
});
