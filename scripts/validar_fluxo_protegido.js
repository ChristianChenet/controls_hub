function senhaPgDoAmbiente(){const valor=process.env.PGPASSWORD;if(!valor)throw new Error('Configure PGPASSWORD para executar este script.');return valor;}
const { Client } = require('pg');
(async () => {
  const db = new Client({host:'127.0.0.1', port:5432, user:'postgres', password: senhaPgDoAmbiente(), database:'controlshub'});
  await db.connect();
  const trigger = await db.query(`select pg_get_functiondef('controlshub_trigger_status_cotacao'::regproc) like '%V_STATUS_ATUAL%' as trigger_protegido`);
  const status = await db.query(`select status, count(*)::int total from cotacoes_frete where coalesce(excluido,false)=false group by status order by status`);
  const pendentes = await db.query(`select numero_documento, codigo_chave, status, alterado_em from cotacoes_frete where coalesce(excluido,false)=false and upper(coalesce(status,''))='COTACAO_PENDENTE' order by numero_documento, codigo_chave`);
  const exemplos = await db.query(`
    select cf.numero_documento, cf.codigo_chave, cf.status, cf.transportadora_escolhida_id, cf.alterado_em, count(cft.*)::int cft
    from cotacoes_frete cf
    left join cotacoes_frete_transportadoras cft on cft.empresa_id=cf.empresa_id and cft.tipo_documento=cf.tipo_documento and cft.numero_documento=cf.numero_documento and cft.codigo_chave=cf.codigo_chave
    where cf.numero_documento in ('747003','747108','753268','753227')
    group by cf.numero_documento, cf.codigo_chave, cf.status, cf.transportadora_escolhida_id, cf.alterado_em
    order by cf.numero_documento, cf.codigo_chave
  `);
  console.log(JSON.stringify({trigger: trigger.rows[0], status: status.rows, pendentes: pendentes.rows, exemplos: exemplos.rows}, null, 2));
  await db.end();
})().catch(e => { console.error(e); process.exit(1); });
