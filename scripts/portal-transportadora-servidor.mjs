function urlBancoDoAmbiente(){const valor=process.env.BANCO_URL||process.env.DATABASE_URL;if(!valor)throw new Error('Configure BANCO_URL ou DATABASE_URL para executar este script.');return valor;}
import { readFile } from 'node:fs/promises';

for (const linha of (await readFile(new URL('../.env', import.meta.url), 'utf8')).split(/\r?\n/)) {
  const correspondencia = linha.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
  if (correspondencia && !process.env[correspondencia[1]]) {
    process.env[correspondencia[1]] = correspondencia[2].trim().replace(/^['"]|['"]$/g, '');
  }
}

const destino = new URL(process.env.BANCO_URL ?? process.env.DATABASE_URL ?? urlBancoDoAmbiente());
const hostArquivo = new URL(import.meta.url).hostname;
if (hostArquivo && ['localhost', '127.0.0.1', '[::1]'].includes(destino.hostname)) {
  destino.hostname = hostArquivo;
}
process.env.BANCO_URL = destino.href;

const { banco } = await import('../apps/backend/dist/banco/conexao.js');
try {
  await banco.query(await readFile(new URL('../database/migrations/086_portal_transportadora.sql', import.meta.url), 'utf8'));
  await banco.query(await readFile(new URL('../database/migrations/087_portal_transportadora_multiplos_usuarios.sql', import.meta.url), 'utf8'));
  const estrutura = await banco.query(`
    SELECT
      to_regclass('public.transportadoras_acessos') IS NOT NULL AS tabela_criada,
      EXISTS (
        SELECT 1 FROM pg_indexes
        WHERE indexname = 'idx_cotacoes_frete_tokens_portal_transportadora'
      ) AS indice_criado
  `);
  if (!estrutura.rows[0]?.tabela_criada || !estrutura.rows[0]?.indice_criado) {
    throw new Error('A estrutura do portal não foi confirmada após a migração.');
  }
  console.log(JSON.stringify({ migracao: 87, portal_transportadora: true, multiplos_usuarios: true, ...estrutura.rows[0] }));
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally {
  await banco.end();
}

