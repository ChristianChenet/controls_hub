function senhaPgDoAmbiente(){const valor=process.env.PGPASSWORD;if(!valor)throw new Error('Configure PGPASSWORD para executar este script.');return valor;}
const { Client } = require('pg');
(async () => {
  const client = new Client({ host:'127.0.0.1', port:5432, user:'postgres', password: senhaPgDoAmbiente(), database:'controlshub' });
  await client.connect();
  for (const table of ['cotacoes_frete_timeline','cotacoes_frete_historicos','auditoria','auditorias','logs_auditoria']) {
    const exists = await client.query(`SELECT to_regclass($1) AS reg`, ['public.'+table]);
    if (!exists.rows[0].reg) continue;
    const cols = await client.query(`SELECT column_name, data_type FROM information_schema.columns WHERE table_schema='public' AND table_name=$1 ORDER BY ordinal_position`, [table]);
    console.log('\n### columns ' + table);
    console.table(cols.rows);
  }
  await client.end();
})().catch(e => { console.error(e); process.exit(1); });
