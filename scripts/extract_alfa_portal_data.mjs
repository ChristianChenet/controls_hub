import fs from 'node:fs';
import pg from 'pg';

const client = new pg.Client({ connectionString: process.env.DATABASE_URL, statement_timeout: 180000 });
await client.connect();

const query = await client.query(`
WITH alfa AS (
  SELECT id, codigo_interno
  FROM transportadoras
  WHERE UPPER(COALESCE(razao_social, '') || ' ' || COALESCE(nome_fantasia, '')) LIKE '%ALFA%'
), ofertas AS (
  SELECT
    cft.empresa_id, cft.tipo_documento, cft.numero_documento, cft.codigo_chave,
    COUNT(DISTINCT cft.transportadora_id)::int AS transportadoras_cotadas,
    BOOL_OR(cft.transportadora_id IN (SELECT id FROM alfa)) AS alfa_participou,
    MIN(cft.valor_frete) FILTER (WHERE cft.origem_cotacao = 'AUTOMATICA' AND cft.valor_frete > 0) AS automatica_menor_mercado,
    MIN(cft.valor_frete) FILTER (WHERE cft.origem_cotacao = 'AUTOMATICA' AND cft.transportadora_id IN (SELECT id FROM alfa) AND cft.valor_frete > 0) AS automatica_alfa,
    MIN(cft.valor_frete) FILTER (WHERE cft.origem_cotacao IN ('EXTERNA','MANUAL') AND cft.transportadora_id IN (SELECT id FROM alfa) AND cft.valor_frete > 0) AS resposta_alfa,
    MIN(cft.prazo_dias) FILTER (WHERE cft.transportadora_id IN (SELECT id FROM alfa) AND cft.valor_frete > 0) AS prazo_alfa,
    BOOL_OR(cft.transportadora_id IN (SELECT id FROM alfa) AND (cft.selecionada OR cft.escolhida_plataforma OR cft.status = 'SELECIONADA')) AS alfa_selecionada_oferta
  FROM cotacoes_frete_transportadoras cft
  GROUP BY cft.empresa_id, cft.tipo_documento, cft.numero_documento, cft.codigo_chave
), ctes AS (
  SELECT
    ct.empresa_id, ct.tipo_documento, ct.numero_documento, ct.codigo_chave,
    COUNT(*)::int AS quantidade_ctes,
    SUM(COALESCE(ct.valorfrete_cte, 0)) AS valor_cte_total,
    SUM(COALESCE(ct.valorfrete_cte, 0)) FILTER (WHERE ct.transportadora_cte_codigo IN (SELECT codigo_interno FROM alfa)) AS valor_cte_alfa,
    BOOL_OR(ct.transportadora_cte_codigo IN (SELECT codigo_interno FROM alfa)) AS cte_alfa,
    MIN(ct.data_cte) AS primeira_data_cte,
    MAX(ct.data_cte) AS ultima_data_cte,
    STRING_AGG(DISTINCT ct.transportadora_cte_codigo, ',') AS codigos_transportadora_cte,
    STRING_AGG(DISTINCT ct.numero_cte, ',') AS numeros_cte
  FROM cotacoes_frete_ctes ct
  GROUP BY ct.empresa_id, ct.tipo_documento, ct.numero_documento, ct.codigo_chave
)
SELECT
  c.id, c.empresa_id, c.tipo_documento, c.numero_documento, c.codigo_chave, c.numero_pedido,
  c.data_documento, COALESCE(c.criadoem, c.criado_em) AS criado_em, c.faturado_em, c.cte_recebido_em,
  c.status, c.situacao_pedido, c.origem_comercial, c.loja_origem, c.loja_destino,
  c.cidade_coleta, TRIM(c.uf_coleta) AS uf_coleta, c.cep_coleta,
  c.cidade_destino, TRIM(c.uf_destino) AS uf_destino, c.cep_destino,
  c.nome_destinatario, c.valor_mercadoria, c.peso_real, c.volumes_total, c.cubagem_total,
  c.transportadora_escolhida_id, te.razao_social AS transportadora_escolhida,
  c.transportadora_final_id, tf.razao_social AS transportadora_final,
  c.valor_frete_final, c.valor_frete_cte, c.numero_cte, c.chave_cte,
  COALESCE(o.transportadoras_cotadas, 0) AS transportadoras_cotadas,
  COALESCE(o.alfa_participou, false) AS alfa_participou,
  o.automatica_menor_mercado, o.automatica_alfa, o.resposta_alfa, o.prazo_alfa,
  COALESCE(o.alfa_selecionada_oferta, false) AS alfa_selecionada_oferta,
  COALESCE(ct.quantidade_ctes, 0) AS quantidade_ctes,
  ct.valor_cte_total, ct.valor_cte_alfa, COALESCE(ct.cte_alfa, false) AS cte_alfa,
  ct.primeira_data_cte, ct.ultima_data_cte, ct.codigos_transportadora_cte, ct.numeros_cte,
  (c.transportadora_final_id IN (SELECT id FROM alfa) OR c.transportadora_escolhida_id IN (SELECT id FROM alfa)) AS alfa_escolhida
FROM cotacoes_frete c
LEFT JOIN ofertas o USING (empresa_id, tipo_documento, numero_documento, codigo_chave)
LEFT JOIN ctes ct USING (empresa_id, tipo_documento, numero_documento, codigo_chave)
LEFT JOIN transportadoras te ON te.id = c.transportadora_escolhida_id
LEFT JOIN transportadoras tf ON tf.id = c.transportadora_final_id
WHERE COALESCE(c.excluido, false) = false
ORDER BY COALESCE(ct.ultima_data_cte, c.cte_recebido_em, c.faturado_em, c.criadoem, c.criado_em, c.data_documento), c.id
`);

fs.writeFileSync('C:/Control S Hub/alfa_portal_data.json', JSON.stringify(query.rows));
fs.writeFileSync('C:/Control S Hub/alfa_portal_data_meta.json', JSON.stringify({ rows: query.rowCount, extractedAt: new Date().toISOString() }, null, 2));
await client.end();
