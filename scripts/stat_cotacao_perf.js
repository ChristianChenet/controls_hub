function senhaPgDoAmbiente(){const valor=process.env.PGPASSWORD;if(!valor)throw new Error('Configure PGPASSWORD para executar este script.');return valor;}
const { Client } = require('pg');
(async () => {
  const client = new Client({ host:'127.0.0.1', port:5432, user:'postgres', password: senhaPgDoAmbiente(), database:'controlshub' });
  await client.connect();
  try {
    const r = await client.query(`SELECT query, calls, total_exec_time, mean_exec_time, rows
      FROM pg_stat_statements
      WHERE query ILIKE '%FROM etapas_kanban e%'
         OR query ILIKE '%FROM cotacoes_frete c%cotacoes_frete_envios_fornecedores%'
      ORDER BY total_exec_time DESC
      LIMIT 10`);
    for (const row of r.rows) {
      console.log('calls=', row.calls, 'mean=', row.mean_exec_time, 'total=', row.total_exec_time, 'rows=', row.rows);
      console.log(String(row.query).slice(0, 3000));
      console.log('---');
    }
  } catch (e) {
    console.error('pg_stat_statements unavailable', e.message);
  }
  await client.end();
})().catch(e => { console.error(e); process.exit(1); });
