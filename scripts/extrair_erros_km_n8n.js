const sqlite3 = require('C:/Users/Daikin/AppData/Roaming/npm/node_modules/n8n/node_modules/sqlite3');
const db = new sqlite3.Database('C:/Users/Daikin/.n8n/database.sqlite', sqlite3.OPEN_READONLY);
db.all("SELECT executionId, data FROM execution_data WHERE executionId IN (51697,51701,51702,51703)", [], (err, rows) => {
  if (err) throw err;
  for (const row of rows) {
    const data = row.data;
    const matches = [...data.matchAll(/Campo [^"\\]+/g)].map(m => m[0]);
    const allMsgs = [...data.matchAll(/"message":"([^"]+)/g)].map(m => m[1]);
    console.log('EXEC', row.executionId);
    console.log('Campo matches:', matches);
    console.log('Messages:', allMsgs.slice(0,10));
    const idx = data.indexOf('Campo ');
    console.log('Around:', idx >= 0 ? data.slice(Math.max(0, idx - 200), idx + 500) : 'sem Campo');
  }
  db.close();
});
