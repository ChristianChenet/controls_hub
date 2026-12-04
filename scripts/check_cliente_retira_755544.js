function senhaPgDoAmbiente(){const valor=process.env.PGPASSWORD;if(!valor)throw new Error('Configure PGPASSWORD para executar este script.');return valor;}
const { Client } = require('pg');
function table(title, rows) { console.log('\n### ' + title); console.table(rows); }
(async () => {
  const client = new Client({ host:'127.0.0.1', port:5432, user:'postgres', password: senhaPgDoAmbiente(), database:'controlshub' });
  await client.connect();
  const transp = await client.query(`
    SELECT id, codigo_interno, razao_social, nome_fantasia, ativa, excluido, escolher_automaticamente_se_pedido,
      to_char(criado_em, 'YYYY-MM-DD HH24:MI:SS') AS criado_em,
      to_char(alterado_em, 'YYYY-MM-DD HH24:MI:SS') AS alterado_em
    FROM transportadoras
    WHERE id=52472 OR codigo_interno='52472' OR nome_fantasia ILIKE '%CLIENTE RETIRA%'
    ORDER BY id`);
  table('transportadora cliente retira', transp.rows);
  const match = await client.query(`
    SELECT c.numero_documento, c.codigo_chave, c.transportadora_pedido_codigo, c.transportadora_pedido_nome,
      t.id, t.codigo_interno, t.nome_fantasia, t.escolher_automaticamente_se_pedido,
      (
        (c.transportadora_pedido_id IS NOT NULL AND t.id = c.transportadora_pedido_id)
        OR (
          COALESCE(NULLIF(NULLIF(TRIM(c.transportadora_pedido_codigo), ''), '0'), '') <> ''
          AND UPPER(TRIM(COALESCE(t.codigo_interno, ''))) = UPPER(TRIM(c.transportadora_pedido_codigo))
        )
        OR (
          COALESCE(NULLIF(NULLIF(TRIM(c.transportadora_pedido_nome), ''), '0'), '') <> ''
          AND (
            UPPER(TRIM(COALESCE(t.nome_fantasia, ''))) = UPPER(TRIM(c.transportadora_pedido_nome))
            OR UPPER(TRIM(COALESCE(t.razao_social, ''))) = UPPER(TRIM(c.transportadora_pedido_nome))
            OR (
              COALESCE(NULLIF(TRIM(t.nome_fantasia), ''), '') <> ''
              AND UPPER(TRIM(c.transportadora_pedido_nome)) LIKE '%' || UPPER(TRIM(t.nome_fantasia)) || '%'
            )
            OR (
              COALESCE(NULLIF(TRIM(t.nome_fantasia), ''), '') <> ''
              AND UPPER(TRIM(t.nome_fantasia)) LIKE '%' || UPPER(TRIM(c.transportadora_pedido_nome)) || '%'
            )
            OR (
              COALESCE(NULLIF(TRIM(t.razao_social), ''), '') <> ''
              AND UPPER(TRIM(c.transportadora_pedido_nome)) LIKE '%' || UPPER(TRIM(t.razao_social)) || '%'
            )
            OR (
              COALESCE(NULLIF(TRIM(t.razao_social), ''), '') <> ''
              AND UPPER(TRIM(t.razao_social)) LIKE '%' || UPPER(TRIM(c.transportadora_pedido_nome)) || '%'
            )
          )
        )
      ) AS bate_regra
    FROM cotacoes_frete c
    CROSS JOIN transportadoras t
    WHERE c.numero_documento='755544'
      AND c.codigo_chave='755544-14533'
      AND (t.id=52472 OR t.codigo_interno='52472' OR t.nome_fantasia ILIKE '%CLIENTE RETIRA%')
    ORDER BY t.id`);
  table('match atual da regra', match.rows);
  const cfgTimes = await client.query(`
    SELECT table_name, column_name
    FROM information_schema.columns
    WHERE table_schema='public' AND table_name IN ('transportadoras','transportadoras_empresas')
    ORDER BY table_name, ordinal_position`);
  table('cols transportadoras', cfgTimes.rows);
  await client.end();
})().catch(e => { console.error(e); process.exit(1); });
