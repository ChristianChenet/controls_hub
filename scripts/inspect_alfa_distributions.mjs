import fs from 'node:fs';
import pg from 'pg';

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
const alfaIds = (await client.query(`SELECT id FROM transportadoras WHERE UPPER(COALESCE(razao_social,'') || ' ' || COALESCE(nome_fantasia,'')) LIKE '%ALFA%'`)).rows.map((row) => row.id);
const origins = await client.query(`
  SELECT origem_cotacao, status, COUNT(*)::int AS quantidade,
         COUNT(*) FILTER (WHERE transportadora_id = ANY($1))::int AS alfa
  FROM cotacoes_frete_transportadoras
  GROUP BY origem_cotacao, status
  ORDER BY origem_cotacao, status
`, [alfaIds]);
const cteCodes = await client.query(`
  SELECT transportadora_cte_codigo, COUNT(*)::int AS quantidade, SUM(valorfrete_cte)::numeric AS valor
  FROM cotacoes_frete_ctes
  GROUP BY transportadora_cte_codigo
  ORDER BY quantidade DESC
  LIMIT 30
`);
const finalCarriers = await client.query(`
  SELECT c.transportadora_final_id, t.razao_social, COUNT(*)::int AS quantidade,
         SUM(COALESCE(c.valor_frete_cte, c.valor_frete_final, 0))::numeric AS valor
  FROM cotacoes_frete c
  LEFT JOIN transportadoras t ON t.id = c.transportadora_final_id
  WHERE COALESCE(c.excluido, false) = false
  GROUP BY c.transportadora_final_id, t.razao_social
  ORDER BY quantidade DESC
  LIMIT 30
`);
const output = JSON.stringify({ alfaIds, origins: origins.rows, cteCodes: cteCodes.rows, finalCarriers: finalCarriers.rows }, null, 2);
fs.writeFileSync('C:/Control S Hub/alfa_distributions.json', output);
await client.end();
