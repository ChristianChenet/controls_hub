function senhaPgDoAmbiente(){const valor=process.env.PGPASSWORD;if(!valor)throw new Error('Configure PGPASSWORD para executar este script.');return valor;}
const { Client } = require('pg');
(async () => {
  const client = new Client({ host:'127.0.0.1', port:5432, user:'postgres', password: senhaPgDoAmbiente(), database:'controlshub' });
  await client.connect();
  const start = Date.now();
  await client.query(`CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_cotacoes_frete_empresa_pedido_ativo_perf
    ON cotacoes_frete (empresa_id, COALESCE(numero_pedido, numero_documento))
    WHERE COALESCE(excluido, FALSE) = FALSE`);
  console.log('index ok ms=', Date.now() - start);
  await client.end();
})().catch(e => { console.error(e); process.exit(1); });
