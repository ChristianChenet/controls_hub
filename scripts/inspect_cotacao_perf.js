function senhaPgDoAmbiente(){const valor=process.env.PGPASSWORD;if(!valor)throw new Error('Configure PGPASSWORD para executar este script.');return valor;}
const { Client } = require('pg');
(async () => {
  const client = new Client({ host: '127.0.0.1', port: 5432, user: 'postgres', password: senhaPgDoAmbiente(), database: 'controlshub' });
  await client.connect();
  const tables = ['cotacoes_frete','cotacoes_frete_transportadoras','cotacoes_frete_tokens','cotacoes_frete_envios','cotacoes_frete_envios_fornecedores','cotacoes_frete_ctes','cotacoes_frete_notas_fiscais','etapas_kanban'];
  const sizes = await client.query(`
    SELECT c.relname, c.reltuples::bigint AS estimate_rows, pg_size_pretty(pg_total_relation_size(c.oid)) AS total_size
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relname = ANY($1)
    ORDER BY c.relname`, [tables]);
  console.log('SIZES');
  console.table(sizes.rows);
  const idx = await client.query(`
    SELECT tablename, indexname, indexdef
    FROM pg_indexes
    WHERE schemaname='public' AND tablename = ANY($1)
    ORDER BY tablename, indexname`, [tables]);
  console.log('INDEXES');
  for (const row of idx.rows) console.log(row.tablename + ' | ' + row.indexname + ' | ' + row.indexdef);
  await client.end();
})().catch(err => { console.error(err); process.exit(1); });
