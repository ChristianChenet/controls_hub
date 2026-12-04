const sqlite3 = require('C:/Users/Daikin/AppData/Roaming/npm/node_modules/n8n/node_modules/sqlite3');
const db = new sqlite3.Database('C:/Users/Daikin/.n8n/database.sqlite', sqlite3.OPEN_READONLY);
db.all("PRAGMA table_info(execution_data)", [], (err, cols) => {
  if (err) throw err;
  console.log('execution_data cols:', cols.map(c => c.name + ':' + c.type).join(', '));
  db.all("SELECT * FROM execution_data WHERE executionId IN (51703,51702,51701,51697,51709) LIMIT 5", [], (err2, rows) => {
    if (err2) throw err2;
    for (const row of rows) {
      console.log('ROW', Object.fromEntries(Object.entries(row).map(([k,v]) => [k, typeof v === 'string' && v.length > 1000 ? v.slice(0,1000) + '...' : v])));
    }
    db.close();
  });
});
