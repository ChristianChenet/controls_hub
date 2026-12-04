import fs from 'node:fs';
import pg from 'pg';

const envPath = fs.existsSync('C:/Control S Hub/.env') ? 'C:/Control S Hub/.env' : '.env';
for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
  const match = line.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
  if (match && process.env[match[1]] === undefined) {
    process.env[match[1]] = match[2].replace(/^['"]|['"]$/g, '');
  }
}

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();

const tables = ['cotacoes_frete', 'cotacoes_frete_transportadoras', 'cotacoes_frete_itens', 'cotacoes_frete_ctes', 'cotacoes_frete_notas_fiscais', 'transportadoras'];
const columns = await client.query(`
  SELECT table_name, ordinal_position, column_name, data_type
  FROM information_schema.columns
  WHERE table_schema = 'public' AND table_name = ANY($1)
  ORDER BY table_name, ordinal_position
`, [tables]);
const carriers = await client.query(`
  SELECT * FROM transportadoras
  WHERE UPPER(COALESCE(razao_social, '') || ' ' || COALESCE(nome_fantasia, '')) LIKE '%ALFA%'
  ORDER BY id
`);
const coverage = await client.query(`
  SELECT
    COUNT(*)::int AS total_cotacoes,
    MIN(criado_em) AS primeira_cotacao,
    MAX(criado_em) AS ultima_cotacao,
    COUNT(*) FILTER (WHERE valor_frete_final IS NOT NULL)::int AS com_frete_final,
    COUNT(*) FILTER (WHERE transportadora_escolhida_id IS NOT NULL)::int AS com_escolhida,
    COUNT(*) FILTER (WHERE transportadora_final_id IS NOT NULL)::int AS com_transportadora_final
  FROM cotacoes_frete
`);

const output = JSON.stringify({ columns: columns.rows, carriers: carriers.rows, coverage: coverage.rows[0] }, null, 2);
if (fs.existsSync('C:/Control S Hub')) fs.writeFileSync('C:/Control S Hub/alfa_portal_inspect.json', output);
console.log(output);
await client.end();
