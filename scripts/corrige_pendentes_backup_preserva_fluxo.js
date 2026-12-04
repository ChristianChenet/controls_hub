function senhaPgDoAmbiente(){const valor=process.env.PGPASSWORD;if(!valor)throw new Error('Configure PGPASSWORD para executar este script.');return valor;}
const { Client } = require('pg');

const conn = (database) => ({ host: '127.0.0.1', port: 5432, user: 'postgres', password: senhaPgDoAmbiente(), database });
const keyWhere = "empresa_id = $1 AND tipo_documento = $2 AND numero_documento = $3 AND codigo_chave = $4";
const keyVals = (r) => [r.empresa_id, r.tipo_documento, r.numero_documento, r.codigo_chave];
const protectedStatuses = new Set(['COTACAO_CANCELADA', 'TRANSPORTADORA_ESCOLHIDA', 'CTE_EMITIDO', 'EM_ANALISE', 'BLOQUEADO_FINALIZADO', 'COTACAO_AUTOMATICA', 'COTACAO_TRANSPORTADORA']);

const triggerSql = `
CREATE OR REPLACE FUNCTION CONTROLSHUB_TRIGGER_STATUS_COTACAO()
RETURNS TRIGGER
LANGUAGE PLPGSQL
AS $$
DECLARE
  V_EMPRESA_ID BIGINT;
  V_TIPO_DOCUMENTO VARCHAR;
  V_NUMERO_DOCUMENTO VARCHAR;
  V_CODIGO_CHAVE VARCHAR;
  V_STATUS_ATUAL VARCHAR;
BEGIN
  IF PG_TRIGGER_DEPTH() > 1 THEN
    RETURN NULL;
  END IF;

  IF TG_OP = 'DELETE' THEN
    V_EMPRESA_ID := OLD.EMPRESA_ID;
    V_TIPO_DOCUMENTO := OLD.TIPO_DOCUMENTO;
    V_NUMERO_DOCUMENTO := OLD.NUMERO_DOCUMENTO;
    V_CODIGO_CHAVE := OLD.CODIGO_CHAVE;
  ELSE
    V_EMPRESA_ID := NEW.EMPRESA_ID;
    V_TIPO_DOCUMENTO := NEW.TIPO_DOCUMENTO;
    V_NUMERO_DOCUMENTO := NEW.NUMERO_DOCUMENTO;
    V_CODIGO_CHAVE := NEW.CODIGO_CHAVE;
  END IF;

  SELECT C.STATUS
  INTO V_STATUS_ATUAL
  FROM COTACOES_FRETE C
  WHERE C.EMPRESA_ID = V_EMPRESA_ID
    AND C.TIPO_DOCUMENTO = V_TIPO_DOCUMENTO
    AND C.NUMERO_DOCUMENTO = V_NUMERO_DOCUMENTO
    AND C.CODIGO_CHAVE = V_CODIGO_CHAVE
    AND COALESCE(C.EXCLUIDO, FALSE) = FALSE
  LIMIT 1;

  IF UPPER(COALESCE(V_STATUS_ATUAL, '')) IN (
    'COTACAO_CANCELADA',
    'TRANSPORTADORA_ESCOLHIDA',
    'CTE_EMITIDO',
    'EM_ANALISE',
    'BLOQUEADO_FINALIZADO'
  ) THEN
    RETURN NULL;
  END IF;

  PERFORM CONTROLSHUB_CALCULAR_STATUS_COTACAO(
    V_EMPRESA_ID,
    V_TIPO_DOCUMENTO,
    V_NUMERO_DOCUMENTO,
    V_CODIGO_CHAVE,
    FALSE
  );

  RETURN NULL;
END;
$$;`;

async function columns(client, table) {
  const { rows } = await client.query(
    `select column_name from information_schema.columns where table_schema='public' and table_name=$1 order by ordinal_position`,
    [table]
  );
  return rows.map(r => r.column_name);
}

async function one(client, sql, params) {
  const { rows } = await client.query(sql, params);
  return rows[0] || null;
}

async function sourceFor(backups, current) {
  for (const source of backups) {
    const row = await one(source.client, `select * from cotacoes_frete where ${keyWhere} and coalesce(excluido,false)=false limit 1`, keyVals(current));
    if (!row) continue;
    const status = String(row.status || '').toUpperCase();
    if (protectedStatuses.has(status) && status !== 'COTACAO_PENDENTE') {
      return { source, row };
    }
  }
  return null;
}

(async () => {
  const main = new Client(conn('controlshub'));
  const bkp23 = new Client(conn('controlshub_bkp_20260823_tmp'));
  const bkp0940 = new Client(conn('controlshub_bkp_20260901_0940_tmp'));
  await main.connect();
  await bkp23.connect();
  await bkp0940.connect();
  const backups = [{ name: '20260823', client: bkp23 }, { name: '20260901_0940', client: bkp0940 }];

  await main.query(triggerSql);

  const cfCols = await columns(main, 'cotacoes_frete');
  const cftCols = await columns(main, 'cotacoes_frete_transportadoras');
  const cfSetCols = cfCols.filter(c => c !== 'id');
  const cftInsertCols = cftCols.filter(c => c !== 'registro_id' && c !== 'id');

  const pendentes = (await main.query(`
    select *
    from cotacoes_frete
    where coalesce(excluido,false)=false
      and upper(coalesce(status,''))='COTACAO_PENDENTE'
    order by numero_documento, codigo_chave
  `)).rows;

  const result = { pendentesAntes: pendentes.length, restaurados: [], semBackupUtil: [], erros: [] };

  await main.query('BEGIN');
  await main.query('ALTER TABLE cotacoes_frete DISABLE TRIGGER ALL');
  await main.query('ALTER TABLE cotacoes_frete_transportadoras DISABLE TRIGGER ALL');

  try {
    for (const atual of pendentes) {
      const src = await sourceFor(backups, atual);
      const label = `${atual.numero_documento}-${atual.codigo_chave}`;
      if (!src) {
        result.semBackupUtil.push(label);
        continue;
      }

      const srcRow = src.row;
      const setSql = cfSetCols.map((c, idx) => `${c} = $${idx + 5}`).join(', ');
      const values = [...keyVals(atual), ...cfSetCols.map(c => srcRow[c])];
      await main.query(`update cotacoes_frete set ${setSql} where ${keyWhere}`, values);

      await main.query(`delete from cotacoes_frete_transportadoras where ${keyWhere}`, keyVals(atual));
      const srcCfts = (await src.source.client.query(
        `select * from cotacoes_frete_transportadoras where ${keyWhere} order by transportadora_id, origem_cotacao, sequencia nulls last`,
        keyVals(srcRow)
      )).rows;

      for (const cft of srcCfts) {
        const row = { ...cft };
        if (cftInsertCols.includes('cotacao_frete_id')) row.cotacao_frete_id = atual.id;
        row.empresa_id = atual.empresa_id;
        row.tipo_documento = atual.tipo_documento;
        row.numero_documento = atual.numero_documento;
        row.codigo_chave = atual.codigo_chave;
        const placeholders = cftInsertCols.map((_, idx) => `$${idx + 1}`).join(', ');
        await main.query(
          `insert into cotacoes_frete_transportadoras (${cftInsertCols.join(', ')}) values (${placeholders})`,
          cftInsertCols.map(c => row[c])
        );
      }

      result.restaurados.push({ chave: label, backup: src.source.name, status: srcRow.status, cft: srcCfts.length, alterado_em: srcRow.alterado_em });
    }

    await main.query('ALTER TABLE cotacoes_frete_transportadoras ENABLE TRIGGER ALL');
    await main.query('ALTER TABLE cotacoes_frete ENABLE TRIGGER ALL');
    await main.query('COMMIT');
  } catch (err) {
    await main.query('ROLLBACK');
    result.erros.push(String(err.stack || err.message || err));
  }

  const after = await main.query(`select status, count(*)::int total from cotacoes_frete where coalesce(excluido,false)=false group by status order by status`);
  const pendingAfter = await main.query(`select numero_documento, codigo_chave, status, alterado_em from cotacoes_frete where coalesce(excluido,false)=false and upper(coalesce(status,''))='COTACAO_PENDENTE' order by numero_documento, codigo_chave`);
  const exemplos = await main.query(`
    select cf.numero_documento, cf.codigo_chave, cf.status, cf.transportadora_escolhida_id, cf.alterado_em, count(cft.*)::int cft
    from cotacoes_frete cf
    left join cotacoes_frete_transportadoras cft on cft.empresa_id=cf.empresa_id and cft.tipo_documento=cf.tipo_documento and cft.numero_documento=cf.numero_documento and cft.codigo_chave=cf.codigo_chave
    where (cf.numero_documento, cf.codigo_chave) in (('747003','6864'),('747003','6883'),('747108','6952'),('753268','12334'))
    group by cf.numero_documento, cf.codigo_chave, cf.status, cf.transportadora_escolhida_id, cf.alterado_em
    order by cf.numero_documento, cf.codigo_chave
  `);
  const trig = await main.query(`select pg_get_functiondef('controlshub_trigger_status_cotacao'::regproc) like '%V_STATUS_ATUAL%' as trigger_protegido`);

  console.log(JSON.stringify({ ...result, trigger: trig.rows[0], statusDepois: after.rows, pendentesDepois: pendingAfter.rows, exemplos: exemplos.rows }, null, 2));

  await main.end();
  await bkp23.end();
  await bkp0940.end();
})().catch(err => { console.error(err); process.exit(1); });
