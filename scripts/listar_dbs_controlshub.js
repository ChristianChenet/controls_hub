function senhaPgDoAmbiente(){const valor=process.env.PGPASSWORD;if(!valor)throw new Error('Configure PGPASSWORD para executar este script.');return valor;}
const { Client } = require('pg');
(async () => {
  const admin = new Client({host:'127.0.0.1', port:5432, user:'postgres', password: senhaPgDoAmbiente(), database:'postgres'});
  await admin.connect();
  const dbs = await admin.query("select datname from pg_database where datname like 'controlshub%tmp' or datname='controlshub' order by datname");
  console.log(JSON.stringify(dbs.rows, null, 2));
  await admin.end();
})().catch(e => { console.error(e); process.exit(1); });
