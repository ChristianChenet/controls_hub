const repo = require('../apps/backend/dist/modulos/cotacao_frete/repositorioCotacaoFrete.js');
(async () => {
  const resultado = await repo.reprocessarEscolhasAutomaticasTransportadoraPedido({
    empresaId: 1,
    usuarioId: 1,
    criadoApos: new Date(Date.now() - 6 * 60 * 60 * 1000).toISOString(),
    limite: 50,
    somenteSemEscolha: true
  });
  console.log(JSON.stringify(resultado, null, 2));
  process.exit(0);
})().catch(err => { console.error(err); process.exit(1); });
