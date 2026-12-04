function senhaPgDoAmbiente(){const valor=process.env.PGPASSWORD;if(!valor)throw new Error('Configure PGPASSWORD para executar este script.');return valor;}
const { Client } = require('pg');
function out(title, rows) {
  console.log('\n### ' + title);
  console.table(rows);
}
(async () => {
  const client = new Client({ host:'127.0.0.1', port:5432, user:'postgres', password: senhaPgDoAmbiente(), database:'controlshub' });
  await client.connect();
  const pedido = '755544';
  const cab = await client.query(`
    SELECT
      c.id,
      c.empresa_id,
      c.tipo_documento,
      c.numero_documento,
      c.codigo_chave,
      c.status,
      c.origem_comercial,
      c.transportadora_pedido_codigo,
      c.transportadora_pedido_nome,
      c.transportadora_pedido_id,
      tp.nome_fantasia AS transportadora_pedido_cadastro,
      tp.escolher_automaticamente_se_pedido,
      c.transportadora_escolhida_id,
      te.nome_fantasia AS transportadora_escolhida,
      c.valor_frete_final,
      c.prazo_final_dias,
      c.motivo_escolha_transportadora_descricao,
      to_char(c.data_documento, 'YYYY-MM-DD HH24:MI:SS') AS data_documento,
      to_char(c.criadoem, 'YYYY-MM-DD HH24:MI:SS') AS criadoem,
      to_char(c.criado_em, 'YYYY-MM-DD HH24:MI:SS') AS criado_em,
      to_char(c.alterado_em, 'YYYY-MM-DD HH24:MI:SS') AS alterado_em,
      to_char(c.escolhido_em, 'YYYY-MM-DD HH24:MI:SS') AS escolhido_em,
      c.escolhido_por_usuario_id,
      c.idempotencia_origem
    FROM cotacoes_frete c
    LEFT JOIN transportadoras tp ON tp.id = c.transportadora_pedido_id
    LEFT JOIN transportadoras te ON te.id = c.transportadora_escolhida_id
    WHERE c.numero_documento = $1 OR c.numero_pedido = $1
    ORDER BY c.criadoem NULLS LAST, c.criado_em NULLS LAST`, [pedido]);
  out('cotacao', cab.rows);
  for (const c of cab.rows) {
    const params = [c.empresa_id, c.tipo_documento, c.numero_documento, c.codigo_chave];
    const transps = await client.query(`
      SELECT
        cft.transportadora_id,
        t.codigo_interno,
        t.nome_fantasia,
        t.escolher_automaticamente_se_pedido,
        cft.origem_cotacao,
        cft.origem_detalhada,
        cft.status,
        cft.valor_frete,
        cft.prazo_dias,
        cft.selecionada,
        cft.escolhida_plataforma,
        to_char(cft.cotada_em, 'YYYY-MM-DD HH24:MI:SS') AS cotada_em,
        to_char(cft.respondida_em, 'YYYY-MM-DD HH24:MI:SS') AS respondida_em,
        to_char(cft.validada_em, 'YYYY-MM-DD HH24:MI:SS') AS validada_em,
        to_char(cft.alterado_em, 'YYYY-MM-DD HH24:MI:SS') AS alterado_em,
        cft.observacao
      FROM cotacoes_frete_transportadoras cft
      LEFT JOIN transportadoras t ON t.id = cft.transportadora_id
      WHERE cft.empresa_id=$1 AND cft.tipo_documento=$2 AND cft.numero_documento=$3 AND cft.codigo_chave=$4
      ORDER BY cft.alterado_em NULLS FIRST, cft.origem_cotacao, t.nome_fantasia`, params);
    out('transportadoras ' + c.numero_documento + '/' + c.codigo_chave, transps.rows);
    const timeline = await client.query(`
      SELECT tipo_evento, titulo, descricao, usuario_id, transportadora_id,
        to_char(criado_em, 'YYYY-MM-DD HH24:MI:SS') AS criado_em,
        dados_evento
      FROM cotacoes_frete_timeline
      WHERE cotacao_frete_id = $1
      ORDER BY criado_em`, [c.id]);
    out('timeline id ' + c.id, timeline.rows);
    const hist = await client.query(`
      SELECT tipo_evento, status_anterior, status_novo, usuario_id,
        to_char(criado_em, 'YYYY-MM-DD HH24:MI:SS') AS criado_em,
        observacao
      FROM cotacoes_frete_historicos
      WHERE cotacao_frete_id = $1
      ORDER BY criado_em`, [c.id]);
    out('historicos id ' + c.id, hist.rows);
  }
  await client.end();
})().catch(e => { console.error(e); process.exit(1); });
