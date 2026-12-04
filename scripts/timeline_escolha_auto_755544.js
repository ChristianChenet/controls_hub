function senhaPgDoAmbiente(){const valor=process.env.PGPASSWORD;if(!valor)throw new Error('Configure PGPASSWORD para executar este script.');return valor;}
const { Client } = require('pg');
function table(title, rows) { console.log('\n### ' + title); console.table(rows); }
(async () => {
  const client = new Client({ host:'127.0.0.1', port:5432, user:'postgres', password: senhaPgDoAmbiente(), database:'controlshub' });
  await client.connect();
  const params = [1, 'PEDIDO', '755544', '755544-14533'];
  const timeline = await client.query(`
    SELECT timeline_sequencia, tipo_evento, titulo, descricao, usuario_id, transportadora_id,
      to_char(criado_em, 'YYYY-MM-DD HH24:MI:SS') AS criado_em,
      dados_evento
    FROM cotacoes_frete_timeline
    WHERE empresa_id=$1 AND tipo_documento=$2 AND numero_documento=$3 AND codigo_chave=$4
    ORDER BY criado_em, timeline_sequencia`, params);
  table('timeline', timeline.rows);
  const hist = await client.query(`
    SELECT historico_sequencia, tipo_evento, descricao, usuario_id, numero_envio,
      to_char(criado_em, 'YYYY-MM-DD HH24:MI:SS') AS criado_em,
      dados_evento
    FROM cotacoes_frete_historicos
    WHERE empresa_id=$1 AND tipo_documento=$2 AND numero_documento=$3 AND codigo_chave=$4
    ORDER BY criado_em, historico_sequencia`, params);
  table('historicos', hist.rows);
  const aud = await client.query(`
    SELECT id, usuario_id, tipo_evento, tabela_afetada, descricao,
      to_char(criado_em, 'YYYY-MM-DD HH24:MI:SS') AS criado_em,
      dados_novos
    FROM auditorias
    WHERE modulo_codigo='COTACAO_FRETE'
      AND criado_em BETWEEN TIMESTAMPTZ '2026-09-30 12:00:00-03' AND TIMESTAMPTZ '2026-09-30 16:45:00-03'
      AND (dados_novos::text ILIKE '%755544%' OR descricao ILIKE '%755544%' OR registro_id = 32578602)
    ORDER BY criado_em`, []);
  table('auditorias cotacao 755544', aud.rows);
  const transAud = await client.query(`
    SELECT id, usuario_id, tipo_evento, tabela_afetada, descricao,
      to_char(criado_em, 'YYYY-MM-DD HH24:MI:SS') AS criado_em,
      dados_anteriores, dados_novos
    FROM auditorias
    WHERE criado_em BETWEEN TIMESTAMPTZ '2026-09-30 10:00:00-03' AND TIMESTAMPTZ '2026-09-30 16:45:00-03'
      AND tabela_afetada ILIKE '%transportadora%'
      AND (dados_novos::text ILIKE '%52472%' OR dados_anteriores::text ILIKE '%52472%' OR dados_novos::text ILIKE '%CLIENTE RETIRA%' OR dados_anteriores::text ILIKE '%CLIENTE RETIRA%')
    ORDER BY criado_em`, []);
  table('auditorias transportadora cliente retira', transAud.rows);
  await client.end();
})().catch(e => { console.error(e); process.exit(1); });
