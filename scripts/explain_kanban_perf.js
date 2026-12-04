const db = require('../apps/backend/dist/banco/conexao.js');
const repoKanban = require('../apps/backend/dist/modulos/cotacao_frete/repositorioCotacaoFrete.js');
(async () => {
  const original = db.banco.query.bind(db.banco);
  let captured = null;
  db.banco.query = async (sql, params) => {
    if (String(sql).includes('FROM etapas_kanban e') && String(sql).includes('LEFT JOIN cotacoes_frete c')) {
      captured = { sql, params };
      throw new Error('CAPTURED_KANBAN_SQL');
    }
    return original(sql, params);
  };
  try {
    await repoKanban.listarKanbanCotacao(1, { etapaCodigo: 'COTACAO_PENDENTE,COTACAO_AUTOMATICA,COTACAO_TRANSPORTADORA,EM_ANALISE,TRANSPORTADORA_ESCOLHIDA,CTE_EMITIDO,COTACAO_CANCELADA', somentePendentes: true });
  } catch (e) {
    if (e.message !== 'CAPTURED_KANBAN_SQL') throw e;
  }
  db.banco.query = original;
  if (!captured) throw new Error('no sql captured');
  const explain = await original('EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT) ' + captured.sql, captured.params);
  console.log(explain.rows.map(r => r['QUERY PLAN']).join('\n'));
  await db.banco.end();
})().catch(e => { console.error(e); process.exit(1); });
