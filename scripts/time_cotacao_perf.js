const repoKanban = require('../apps/backend/dist/modulos/cotacao_frete/repositorioCotacaoFrete.js');
const repoEnvio = require('../apps/backend/dist/modulos/cotacao_frete/repositorioEnvioMassa.js');
(async () => {
  const empresaId = 1;
  const etapas = 'COTACAO_PENDENTE,COTACAO_AUTOMATICA,COTACAO_TRANSPORTADORA,EM_ANALISE,TRANSPORTADORA_ESCOLHIDA,CTE_EMITIDO,COTACAO_CANCELADA';
  for (const filtros of [
    { nome: 'kanban todas pendentes aberto', args: { etapaCodigo: etapas, somentePendentes: true } },
    { nome: 'kanban fluxo aberto', args: { etapaCodigo: etapas, somentePendentes: true, fluxoLogistico: 'SOMENTE' } },
    { nome: 'kanban sem filtros', args: { etapaCodigo: etapas } }
  ]) {
    const t0 = Date.now();
    const dados = await repoKanban.listarKanbanCotacao(empresaId, filtros.args);
    console.log(filtros.nome, 'ms=', Date.now() - t0, 'rows=', Array.isArray(dados) ? dados.length : 'n/a', 'cards=', Array.isArray(dados) ? dados.filter(x => x.cotacao_id).length : 'n/a');
  }
  for (const filtros of [
    { nome: 'envio todos', args: { situacao: 'ATIVOS', envio: 'TODOS' } },
    { nome: 'envio nao enviados top3', args: { situacao: 'ATIVOS', envio: 'NAO_ENVIADOS', somente_top3: 'true' } },
    { nome: 'envio nao enviados', args: { situacao: 'ATIVOS', envio: 'NAO_ENVIADOS' } }
  ]) {
    const t0 = Date.now();
    const dados = await repoEnvio.listarPedidosAptosEnvioMassa(empresaId, filtros.args);
    console.log(filtros.nome, 'ms=', Date.now() - t0, 'rows=', Array.isArray(dados) ? dados.length : 'n/a');
  }
})().catch(err => { console.error(err); process.exit(1); });
