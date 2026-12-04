import{pedidosProdutoSeparacao}from'./pedidosProdutoSeparacao.js';
import{atualizarEtapaSeparacao}from'./workflowExpedicao.js';
import{banco}from'../../banco/conexao.js';import{filtrosSeparacao}from'./consultaSeparacao.js';import{sqlCardsTrocasECancelados}from'./trocasExpedicao.js';
const efetivos=sqlCardsTrocasECancelados.replace(/\$6\b/g,'NULL').replace(/\$28\b/g,'FALSE');
// Mesma projeção efetiva do Workflow. A operação continua sendo revalidada no Decis.
export async function listarFilaSeparacaoHub(empresa:number,query:unknown){
 const f=filtrosSeparacao.parse(query),prioridade=String((query as any)?.prioridade??''),ordenacao=String((query as any)?.ordenacao??'PRIORIDADE');if(!['','URGENTE','ALTA','MEDIA','BAIXA','SEM'].includes(prioridade))throw Error('Prioridade inválida.');const etapa=f.aba==='AGUARDANDO'?'AGUARDANDO_SEPARACAO':'EM_SEPARACAO',inicio=Date.now();
 if(f.atualizar==='1')await atualizarEtapaSeparacao(empresa,etapa);
 let pedidosProduto:number[]|null=null;
 if(f.produto){const candidatos=(await banco.query(`WITH ${efetivos} SELECT DISTINCT (C.dados->>'pedido_sequencial')::bigint pedido_sequencial FROM cards_base C WHERE C.empresa_id=$1 AND C.etapa=$2 AND ($3::text IS NULL OR C.dados->>'data_pedido'>=$3) AND ($4::text IS NULL OR C.dados->>'data_pedido'<=$4) AND ($5::bigint IS NULL OR C.pedido=$5)`,[empresa,etapa,f.data_inicial??'2025-01-01',f.data_final,f.pedido])).rows.map(r=>Number(r.pedido_sequencial));pedidosProduto=await pedidosProdutoSeparacao(empresa,f.produto,candidatos,f.atualizar==='1');}
 const {rows:[r]}=await banco.query(`WITH ${efetivos},grupo AS(
 SELECT $2::text etapa,(C.dados->>'pedido_sequencial')::bigint pedido_sequencial,MIN(C.pedido)::bigint pedido,MIN(C.dados->>'filial') filial,MIN(C.dados->>'data_pedido') data_pedido,MIN(C.dados->>'cliente') cliente,MIN(C.dados->>'vendedor') vendedor,MIN(C.dados->>'departamento') departamento,MIN(C.dados->>'cidade') cidade,MIN(C.dados->>'uf') uf,MIN(C.dados->>'transportadora') transportadora,MIN(C.lote) lote_detalhe,COUNT(DISTINCT C.lote)::int lotes,SUM((C.dados->>'quantidade')::numeric) quantidade,SUM(COALESCE((C.dados->>'itens')::int,0))::int produtos,MIN(C.dados->>'entrou_em') entrada_separacao,MIN(C.dados->>'liberado_em') liberado_em,jsonb_agg(jsonb_build_object('lote',C.lote,'liberado_em',C.dados->>'liberado_em') ORDER BY C.lote) liberacoes_lotes,0 apenas_consulta,
 MAX(C.dados->>'departamento_id') departamento_id,MAX(C.dados->>'transportadora_id') transportadora_id,ARRAY_AGG(DISTINCT COALESCE(C.dados->>'origem_separacao','DECIS')) origens
 FROM cards_base C WHERE C.empresa_id=$1 AND C.etapa=$2 AND ($19::text IS NULL OR left(C.dados->>'liberado_em',10)>=$19) AND ($20::text IS NULL OR left(C.dados->>'liberado_em',10)<=$20) GROUP BY C.dados->>'pedido_sequencial'),dados AS(
 SELECT G.*,COALESCE(M.separadores,'[]'::jsonb) separadores,M.previsao_coleta,COALESCE(M.versao,0) versao_separacao,
 CASE WHEN P.codigo IS NOT NULL THEN jsonb_build_object('codigo',P.codigo,'nome',P.nome,'cor',P.cor,'ordem',P.ordem,'descricao',P.descricao) ELSE NULL END prioridade,COALESCE(P.ordem,99) prioridade_ordem
 FROM grupo G LEFT JOIN logistica_separacao_pedidos M ON M.empresa_id=$1 AND M.pedido_sequencial=G.pedido_sequencial AND M.ativo
 LEFT JOIN logistica_pedidos_prioridades PP ON PP.empresa_id=$1 AND PP.pedido_sequencial=G.pedido_sequencial
 LEFT JOIN logistica_prioridades_separacao P ON P.empresa_id=PP.empresa_id AND P.codigo=PP.codigo
 WHERE ($21::bigint[] IS NULL OR G.pedido_sequencial=ANY($21)) AND ($3::bigint IS NULL OR G.pedido=$3) AND ($4::text IS NULL OR G.data_pedido>=$4) AND ($5::text IS NULL OR G.data_pedido<=$5)
 AND ($6='' OR strpos(lower(COALESCE(G.cliente,'')),lower($6))>0 OR G.pedido_sequencial IN(SELECT pedido_sequencial FROM logistica_expedicao_pedidos_busca WHERE empresa_id=$1 AND dados->>'cliente_codigo'=$6))
 AND ($7='' OR strpos(lower(COALESCE(G.vendedor,'')),lower($7))>0 OR G.pedido_sequencial IN(SELECT pedido_sequencial FROM logistica_expedicao_pedidos_busca WHERE empresa_id=$1 AND dados->>'vendedor_codigo'=$7))
 AND ($8='' OR G.departamento_id=ANY(string_to_array($8,','))) AND ($9='' OR G.transportadora_id=ANY(string_to_array($9,',')))
 AND ($10='' OR EXISTS(SELECT 1 FROM jsonb_array_elements_text(COALESCE(M.separadores,'[]'::jsonb)) X WHERE strpos(upper(X),upper($10))>0))
 AND ($11::date IS NULL OR M.previsao_coleta>=$11::date) AND ($12::date IS NULL OR M.previsao_coleta<=$12::date)
 AND ($13::text IS NULL OR left(G.entrada_separacao,10)>=$13) AND ($14::text IS NULL OR left(G.entrada_separacao,10)<=$14)
 AND ($15='' OR ($15='HUB' AND ('HUB'=ANY(G.origens) OR (M.impressao_id IS NOT NULL AND EXISTS(SELECT 1 FROM logistica_separacao_impressoes IH WHERE IH.id=M.impressao_id AND IH.empresa_id=$1 AND IH.status='CONFIRMADA')))) OR ($15='DECIS' AND 'DECIS'=ANY(G.origens) AND NOT (M.impressao_id IS NOT NULL AND EXISTS(SELECT 1 FROM logistica_separacao_impressoes IH WHERE IH.id=M.impressao_id AND IH.empresa_id=$1 AND IH.status='CONFIRMADA')))) AND ($16='' OR ($16='SEM' AND P.codigo IS NULL) OR P.codigo=$16)
 ) SELECT (SELECT count(*) FROM dados)::int total,(SELECT COALESCE(sum(quantidade),0) FROM dados) quantidade,(SELECT COALESCE(sum(lotes),0) FROM dados)::int lotes,
 COALESCE((SELECT jsonb_agg(to_jsonb(X) ORDER BY X.prioridade_pos,X.data_pedido,X.pedido,X.pedido_sequencial) FROM(SELECT *,CASE WHEN $17='PRIORIDADE' THEN prioridade_ordem ELSE 0 END prioridade_pos FROM dados ORDER BY CASE WHEN $17='PRIORIDADE' THEN prioridade_ordem ELSE 0 END,data_pedido,pedido,pedido_sequencial LIMIT 30 OFFSET $18)X),'[]'::jsonb) pedidos,
 (EXISTS(SELECT 1 FROM logistica_saidas_sincronizacoes WHERE empresa_id=$1 AND erro IS NULL) OR EXISTS(SELECT 1 FROM logistica_expedicao_sincronizacoes WHERE empresa_id=$1 AND etapa=$2 AND invalidado_em>=atualizado_em)) atualizacao_pendente,
 (SELECT atualizado_em FROM logistica_expedicao_sincronizacoes WHERE empresa_id=$1 AND etapa=$2) consultado_em
 `,[empresa,etapa,f.pedido,f.data_inicial??'2025-01-01',f.data_final,f.cliente,f.vendedor,f.departamentos,f.transportadoras,f.separador,f.coleta_inicial,f.coleta_final,f.separacao_inicial,f.separacao_final,f.origem_separacao,prioridade,ordenacao,f.pagina*30,f.fluxo_inicial,f.fluxo_final,pedidosProduto]);
 if(!r.consultado_em)throw new Error('A fila está aguardando a primeira integração do Workflow. Aguarde a carga dos dados antes de separar.');
 return{...r,atualizacao_pendente:r.atualizacao_pendente,somente_consulta:0,consulta_ms:Date.now()-inicio,fonte:'HUB',atualizado_decis:f.atualizar==='1'};
}
