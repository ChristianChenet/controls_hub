const sqlite3 = require('C:/Users/Daikin/AppData/Roaming/npm/node_modules/n8n/node_modules/sqlite3');
const db = new sqlite3.Database('C:/Users/Daikin/.n8n/database.sqlite', sqlite3.OPEN_READONLY);
function all(sql, params=[]) { return new Promise((res, rej)=>db.all(sql, params, (e,r)=>e?rej(e):res(r))); }
(async()=>{
  console.log('workflow_history cols');
  console.log(await all('PRAGMA table_info(workflow_history)'));
  console.log('history rows');
  console.log(await all('SELECT * FROM workflow_history WHERE workflowId = ? ORDER BY createdAt DESC LIMIT 3', ['VG3sj6yy87GSCSYw']));
  db.close();
})().catch(e=>{ console.error(e); db.close(); process.exit(1); });
