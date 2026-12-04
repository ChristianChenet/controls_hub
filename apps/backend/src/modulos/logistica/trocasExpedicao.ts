import {sqlPrecoLiquidoPedido} from './valoresPedidoExpedicao.js';
import {limitarRequestDecis} from './limiteConsultaDecis.js';
import {sqlCardsDivergenciasEstoque} from './divergenciasEstoqueExpedicao.js';
import {sqlSeriesDevolucao} from './seriesDevolucaoExpedicao.js';
import sql from 'mssql';
import {banco} from '../../banco/conexao.js';
type L=Record<string,any>;
export const ehPedidoTroca=(valor:unknown)=>[0.01,0.1].some(v=>Math.abs(Number(valor)-v)<0.000001);

export async function enriquecerDetalheTroca(empresa:number,base:L,d:L,pool?:sql.ConnectionPool,empresaDecis?:number){
 const {rows:[r]}=await banco.query('SELECT dados FROM logistica_expedicao_pedidos_busca WHERE empresa_id=$1 AND pedido_sequencial=$2',[empresa,base.pedido.pedido_sequencial]);
 const {rows:vinculados}=await banco.query(`
 SELECT B.pedido_sequencial,B.dados,
 COALESCE((SELECT jsonb_agg(L.dados ORDER BY L.lote) FROM (
   SELECT DISTINCT ON(C.lote) C.lote,C.dados FROM logistica_expedicao_cards C
   WHERE C.empresa_id=B.empresa_id AND (C.dados->>'pedido_sequencial')::bigint=B.pedido_sequencial
    AND C.lote IS NOT NULL ORDER BY C.lote,C.dados_atualizados_em DESC
 ) L),'[]'::jsonb) AS cards
 FROM logistica_expedicao_pedidos_busca B WHERE B.empresa_id=$1 AND B.pedido_sequencial<>$2
 AND ((B.dados->>'pedido_troca'='true' AND B.dados->'pedidos_origem' @> jsonb_build_array($3::bigint))
  OR (B.dados->>'pedido')::bigint=ANY($4::bigint[]))
 ORDER BY (B.dados->>'pedido')::bigint,B.pedido_sequencial
 `,[empresa,base.pedido.pedido_sequencial,base.pedido.pedido,(r?.dados?.pedidos_origem??[]).map(Number)]);
 const origensAusentes=(r?.dados?.pedidos_origem??[]).map(Number).filter((n:number)=>!vinculados.some(v=>Number(v.dados.pedido)===n));
 if(pool&&origensAusentes.length){const ref=await limitarRequestDecis(pool.request(),10000).input('empresa',sql.Int,empresaDecis??empresa).input('refs',sql.NVarChar(sql.MAX),'<p>'+origensAusentes.map((n:number)=>'<i n="'+n+'"/>').join('')+'</p>').query(`SET TRANSACTION ISOLATION LEVEL READ UNCOMMITTED;SET LOCK_TIMEOUT 1000;DECLARE @x xml=CAST(@refs AS xml);SELECT P.PEDIDOSEQUENCIAL AS pedido_sequencial,P.PEDIDO AS pedido,P.FILIAL AS filial,P.VALOR_TOTAL AS valor_pedido,RTRIM(C.NOME) AS cliente FROM @x.nodes('/p/i') X(N) JOIN dbo.VDPVENDAC P ON P.EMPRESA=@empresa AND P.PEDIDO=X.N.value('@n','int') LEFT JOIN dbo.CGPESSOA C ON C.PESSOA=P.PESSOA OPTION(MAXDOP 1);`);for(const p of ref.recordset)vinculados.push({pedido_sequencial:p.pedido_sequencial,dados:p,cards:[]});}
 let lotesRelacionados:L[]=[];
 if(pool&&vinculados.length){const ids='<p>'+vinculados.map(v=>'<i id="'+Number(v.pedido_sequencial)+'"/>').join('')+'</p>';const rs=await limitarRequestDecis(pool.request(),10000).input('empresa',sql.Int,empresaDecis??empresa).input('ids',sql.NVarChar(sql.MAX),ids).query(`SET NOCOUNT ON;SET TRANSACTION ISOLATION LEVEL READ UNCOMMITTED;SET LOCK_TIMEOUT 1000;SET DEADLOCK_PRIORITY LOW;DECLARE @x xml=CAST(@ids AS xml);SELECT I.PedidoSequencial AS pedido_sequencial,I.Lote AS lote,SUM(I.Quantidade) AS quantidade,SUM(I.Quantidade*${sqlPrecoLiquidoPedido('PI')}) AS valor,COUNT(DISTINCT I.Item) AS itens FROM @x.nodes('/p/i') X(N) JOIN dbo.VDPVENDAC P ON P.EMPRESA=@empresa AND P.PEDIDOSEQUENCIAL=X.N.value('@id','int') JOIN dbo.VDPVendaLoteItem I ON I.PedidoSequencial=P.PEDIDOSEQUENCIAL JOIN dbo.VDPVENDAI PI ON PI.EMPRESA=P.EMPRESA AND PI.FILIAL=P.FILIAL AND PI.COLECAO=P.COLECAO AND PI.PESSOA=P.PESSOA AND PI.PEDIDO=P.PEDIDO AND PI.SEQUENCIA=I.SequenciaItem AND PI.ITEM=I.Item GROUP BY I.PedidoSequencial,I.Lote OPTION(MAXDOP 1);SELECT P.PEDIDOSEQUENCIAL AS pedido_sequencial,P.VALOR_TOTAL AS valor_pedido FROM @x.nodes('/p/i') X(N) JOIN dbo.VDPVENDAC P ON P.EMPRESA=@empresa AND P.PEDIDOSEQUENCIAL=X.N.value('@id','int') OPTION(MAXDOP 1);`);lotesRelacionados=rs.recordset;for(const total of (rs.recordsets as sql.IRecordSet<L>[])[1]??[]){const v=vinculados.find(v=>Number(v.pedido_sequencial)===Number(total.pedido_sequencial));if(v)v.dados={...v.dados,valor_pedido:Number(total.valor_pedido)};}}
 base.pedidos_vinculados=vinculados.flatMap(v=>{
  const m=v.dados,nominal=ehPedidoTroca(m.valor_pedido);
  const catalogo=new Map<number,L>();for(const c of v.cards)catalogo.set(Number(c.lote),c);
  for(const l of lotesRelacionados.filter(l=>Number(l.pedido_sequencial)===Number(v.pedido_sequencial)))catalogo.set(Number(l.lote),{...catalogo.get(Number(l.lote)),...l});
  const cards=[{lote:null,consulta_pedido:'1'},...[...catalogo.values()].sort((a,b)=>Number(a.lote)-Number(b.lote))];
  return cards.map((c:L)=>({...c,pedido:Number(m.pedido),pedido_sequencial:Number(v.pedido_sequencial),
   filial:m.filial,cliente:m.cliente,valor_pedido:Number(m.valor_pedido),valor:c.lote==null?Number(m.valor_pedido):c.valor,pedido_troca:nominal,
   identificacao_vinculo:nominal?'Pedido de troca':'Pedido original',
   etapa_nome:nominal&&m.troca_lotes?.some((l:L)=>Number(l.lote)===Number(c.lote))
    ?m.troca_retorno_confirmado?'Devolvido/ Cancelado':'Aguardando Retorno - Devolução':c.etapa_nome,
   consulta_pedido:c.lote==null?'1':'0',servico_documento:'',regularizacao_documento:'',identificacao_lote:c.lote==null?'Pedido completo':'Lote '+c.lote}));
 });
 const meta=r?.dados??{},troca=ehPedidoTroca(base.pedido.valor_pedido),cancelado=String(base.pedido.situacao_pedido??'').startsWith('C');
 if(base.etapa_atual==='Devolvido')base.etapa_atual='Devolvido/ Cancelado';
 const etiquetas=new Set<string>(base.etiquetas??[]);
 if(cancelado){etiquetas.add('PEDIDO CANCELADO');base.etapa_atual='Devolvido/ Cancelado';}
 if(troca){
  etiquetas.add('PEDIDO DE TROCA');base.pedido_troca=true;base.pedidos_origem=meta.pedidos_origem??[];
  base.resumo_lote={...base.resumo_lote,valor:Number(base.pedido.valor_pedido)};
  const lote=(meta.troca_lotes??[]).find((l:L)=>d.lote==null||Number(l.lote)===Number(d.lote))||(['Separado','Em carga','CT-e emitido','Mercadoria entregue / retirada','Aguard. retirada'].includes(base.etapa_atual)?{lote:d.lote}:null);
  if(lote){
   base.etapa_atual=meta.troca_retorno_confirmado?'Devolvido/ Cancelado':'Aguardando Retorno - Devolução';
   base.devolucao={...(base.devolucao??{series:[],pendentes:[],recebidas:[],sem_identificacao:[]}),ativa:true,
    etiqueta:meta.troca_retorno_confirmado?'Devolvido':'Aguardando retorno da troca',
    observacao:'Pedido de troca'+(base.pedidos_origem.length?' referente ao pedido '+base.pedidos_origem.join(', '):'')+'. '+(meta.troca_retorno_confirmado?'Retorno físico identificado.':'Aguardando retorno físico da mercadoria. A saída das mercadorias de troca não comprova o recebimento da devolução.'),
    quantidade_esperada:meta.troca_quantidade_esperada,quantidade_retornada:meta.troca_quantidade_retornada};
  }
 }
 base.etiquetas=[...etiquetas];return base;
}

export async function enriquecerTrocasBusca(pool:sql.ConnectionPool,empresa:number,linhas:L[]){
 const numeros=new Set(linhas.map(l=>Number(l.pedido)));
 const porNumero=new Map<number,L[]>();for(const l of linhas){const k=Number(l.pedido);porNumero.set(k,[...(porNumero.get(k)??[]),l]);}
 const trocas=linhas.filter(l=>ehPedidoTroca(l.valor_pedido));
 // A carga incremental nem sempre contém o pedido original. Resolva as referências
 // no Decis antes de conciliar; nunca descarte a origem porque não veio no mesmo lote.
 const referencias=[...new Set(trocas.flatMap(l=>[...[l.observacao,l.observacao_interna].join('\n').matchAll(/\b(?:PEDIDO|PED|PV)\.?\s*(?:N[º°o.]?\s*)?[:#-]?\s*(\d{5,7})\b/gi)].map(m=>Number(m[1]))))].filter(n=>!numeros.has(n));
 if(referencias.length){const r=await limitarRequestDecis(pool.request(),15000).input('empresa',sql.Int,empresa).input('refs',sql.NVarChar(sql.MAX),'<p>'+referencias.map(n=>'<i n="'+n+'"/>').join('')+'</p>').query(`SET TRANSACTION ISOLATION LEVEL READ UNCOMMITTED;SET LOCK_TIMEOUT 1000;DECLARE @x xml=CAST(@refs AS xml);SELECT P.PEDIDO AS pedido,P.PEDIDOSEQUENCIAL AS pedido_sequencial FROM @x.nodes('/p/i') X(N) JOIN dbo.VDPVENDAC P ON P.EMPRESA=@empresa AND P.PEDIDO=X.N.value('@n','int') OPTION(MAXDOP 1);`);for(const p of r.recordset){numeros.add(Number(p.pedido));porNumero.set(Number(p.pedido),[...(porNumero.get(Number(p.pedido))??[]),p]);}}
 const candidatos=new Set<number>();
 for(const l of trocas){
  const texto=[l.observacao,l.observacao_interna].join('\n');
  const explicitos=[...texto.matchAll(/\b(?:PEDIDO|PED|PV)\s*(?:N[º°o.]?\s*)?[:#-]?\s*(\d{5,7})\b/gi)].map(m=>Number(m[1]));
  const encontrados=explicitos.length?explicitos:[...texto.matchAll(/\b\d{6}\b/g)].map(m=>Number(m[0]));
  l.pedido_troca=true;l.pedidos_origem=[...new Set(encontrados)].filter(n=>n!==Number(l.pedido)&&numeros.has(n));
  candidatos.add(Number(l.pedido_sequencial));
  for(const n of l.pedidos_origem)for(const x of porNumero.get(n)??[])candidatos.add(Number(x.pedido_sequencial));
 }
 if(!trocas.length)return;
 const xml='<pedidos>'+[...candidatos].map(id=>'<p id="'+id+'"/>').join('')+'</pedidos>';
 const r=await limitarRequestDecis(pool.request(),30000).input('empresa_contexto',sql.Int,empresa).input('ids',sql.NVarChar(sql.MAX),xml).query(`
 SET NOCOUNT ON;SET TRANSACTION ISOLATION LEVEL READ UNCOMMITTED;SET LOCK_TIMEOUT 1000;SET DEADLOCK_PRIORITY LOW;
 DECLARE @x xml=CAST(@ids AS xml);
 SELECT P.PEDIDOSEQUENCIAL AS pedido_sequencial INTO #TROCA_PEDIDOS FROM @x.nodes('/pedidos/p') X(N)
 JOIN dbo.VDPVENDAC P ON P.PEDIDOSEQUENCIAL=X.N.value('@id','int') AND P.EMPRESA=@empresa_contexto;
 CREATE UNIQUE CLUSTERED INDEX IX_TROCA_PEDIDOS ON #TROCA_PEDIDOS(pedido_sequencial);
 ${sqlSeriesDevolucao('#TROCA_PEDIDOS','#TROCA_SERIES',true)}
 SELECT * FROM #TROCA_SERIES;
 SELECT P.pedido_sequencial,SUM(I.QTDE_PEDIDA) AS quantidade FROM #TROCA_PEDIDOS P JOIN dbo.VDPVENDAC V
  ON V.EMPRESA=@empresa_contexto AND V.PEDIDOSEQUENCIAL=P.pedido_sequencial JOIN dbo.VDPVENDAI I
  ON I.EMPRESA=V.EMPRESA AND I.FILIAL=V.FILIAL AND I.COLECAO=V.COLECAO AND I.PESSOA=V.PESSOA AND I.PEDIDO=V.PEDIDO
 GROUP BY P.pedido_sequencial;
 SELECT P.pedido_sequencial,I.Lote AS lote,SUM(I.Quantidade) AS quantidade FROM #TROCA_PEDIDOS P
 JOIN dbo.VDPVendaLoteItem I ON I.PedidoSequencial=P.pedido_sequencial GROUP BY P.pedido_sequencial,I.Lote;
 `);
 const sets=r.recordsets as sql.IRecordSet<any>[];
 const movimentos=sets[0]??[],quantidades=new Map((sets[1]??[]).map(l=>[Number(l.pedido_sequencial),Number(l.quantidade)]));
 for(const l of trocas){
  const proprios=movimentos.filter(m=>Number(m.pedido_sequencial)===Number(l.pedido_sequencial));
  const origemIds=l.pedidos_origem.flatMap((n:number)=>(porNumero.get(n)??[]).map(x=>Number(x.pedido_sequencial)));
  const retornos=movimentos.filter(m=>Number(m.instrucao)===2908&&[Number(l.pedido_sequencial),...origemIds].includes(Number(m.pedido_sequencial))&&String(m.ocorreu_em)>=String(l.aberto_em??l.data_pedido));
  const alvo=quantidades.get(Number(l.pedido_sequencial))??0;
  const recebido=retornos.reduce((n,m)=>n+Number(m.quantidade),0);
  l.troca_retorno_confirmado=alvo>0&&recebido>=alvo&&(l.pedidos_origem.length<=1);
  l.troca_retornou_em=l.troca_retorno_confirmado?retornos.reduce((d,m)=>String(m.ocorreu_em)>d?String(m.ocorreu_em):d,''):null;
  l.troca_quantidade_esperada=alvo;l.troca_quantidade_retornada=recebido;
  const lotes=new Map<string,L>();
  for(const m of proprios.filter(m=>Number(m.instrucao)===2902)){
   const chave=String(m.lote??0),v=lotes.get(chave)??{lote:m.lote??null,quantidade:0,entrou_em:'',codigos:new Set()};
   v.quantidade+=Number(m.quantidade);v.codigos.add(m.codigo);if(String(m.ocorreu_em)>v.entrou_em)v.entrou_em=String(m.ocorreu_em);lotes.set(chave,v);
  }
  l.troca_lotes=[...lotes.values()].filter(v=>v.quantidade>=((sets[2]??[]).find(a=>Number(a.pedido_sequencial)===Number(l.pedido_sequencial)&&Number(a.lote)===Number(v.lote))?.quantidade??alvo)).map(v=>({...v,itens:v.codigos.size,codigos:undefined}));
 }
}

// Operational cards remain in Hub. Terminal cancellations and nominal exchanges are
// projected from the same replicated order data, without new Decis reads per filter.
export const sqlCardsTrocasECancelados=`
 busca AS NOT MATERIALIZED (SELECT pedido_sequencial,dados FROM logistica_expedicao_pedidos_busca WHERE empresa_id=$1
  AND ($6::bigint IS NULL OR $28::boolean OR (dados->>'pedido')::bigint=$6 OR dados->'pedidos_origem' @> jsonb_build_array($6::bigint))),
 trocas AS NOT MATERIALIZED (
  SELECT $1::bigint AS empresa_id,CASE WHEN B.dados->>'troca_retorno_confirmado'='true' THEN 'DEVOLUCAO' ELSE 'AGUARDANDO_RETORNO' END AS etapa,
   'TROCA:'||B.pedido_sequencial||':'||COALESCE(L->>'lote','PEDIDO') AS id,(B.dados->>'pedido')::bigint AS pedido,(L->>'lote')::bigint AS lote,
   COALESCE(C.dados,B.dados)||jsonb_build_object('id','TROCA:'||B.pedido_sequencial||':'||COALESCE(L->>'lote','PEDIDO'),
    'pedido_sequencial',B.pedido_sequencial,'pedido',B.dados->'pedido','lote',L->'lote',
    'etapa',CASE WHEN B.dados->>'troca_retorno_confirmado'='true' THEN 'DEVOLUCAO' ELSE 'AGUARDANDO_RETORNO' END,
    'valor',B.dados->'valor_pedido','pedido_troca',true,'pedidos_origem',B.dados->'pedidos_origem',
    'pedido_cancelado',B.dados->>'status_pedido' LIKE 'C%',
    'entrou_em',CASE WHEN B.dados->>'troca_retorno_confirmado'='true' THEN COALESCE(B.dados->>'troca_retornou_em',B.dados->>'aberto_em',B.dados->>'data_pedido') ELSE L->>'entrou_em' END,
    'quantidade',L->'quantidade','itens',L->'itens','cubagem',COALESCE(C.dados->'cubagem','0'::jsonb),
    'identificacao_lote',CASE WHEN L->>'lote' IS NULL THEN 'Pedido de troca' ELSE 'Lote '||(L->>'lote') END,
    'etiquetas',jsonb_build_array('PEDIDO DE TROCA')||CASE WHEN B.dados->>'troca_retorno_confirmado'='true' THEN '["RETORNO CONFERIDO"]'::jsonb ELSE '[]'::jsonb END||CASE WHEN B.dados->>'status_pedido' LIKE 'C%' THEN '["PEDIDO CANCELADO"]'::jsonb ELSE '[]'::jsonb END)
    AS dados,COALESCE(C.dados_atualizados_em,now()) AS dados_atualizados_em,0 AS ordem
  FROM busca B CROSS JOIN LATERAL (
   SELECT L FROM jsonb_array_elements(COALESCE(B.dados->'troca_lotes','[]'::jsonb)) L
   UNION ALL
   (SELECT DISTINCT ON(C2.lote) jsonb_build_object('lote',C2.lote,'quantidade',C2.dados->'quantidade','itens',C2.dados->'itens','entrou_em',C2.dados->'entrou_em')
    FROM logistica_expedicao_cards C2 WHERE C2.empresa_id=$1 AND (C2.dados->>'pedido_sequencial')::bigint=B.pedido_sequencial
     AND C2.etapa IN('SEPARADO','EM_CARGA','AGUARDANDO_RETIRADA','CTE_EMITIDO','ENTREGUE_RETIRADA')
     AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(COALESCE(B.dados->'troca_lotes','[]'::jsonb)) ML WHERE C2.lote IS NOT DISTINCT FROM (ML->>'lote')::bigint)
    ORDER BY C2.lote,C2.dados_atualizados_em DESC)
  ) LT(L)
  LEFT JOIN LATERAL(SELECT C.dados,C.dados_atualizados_em FROM logistica_expedicao_cards C
   WHERE C.empresa_id=$1 AND (C.dados->>'pedido_sequencial')::bigint=B.pedido_sequencial AND C.lote IS NOT DISTINCT FROM (L->>'lote')::bigint
   ORDER BY C.dados_atualizados_em DESC LIMIT 1) C ON true
  WHERE B.dados->>'pedido_troca'='true' AND (($2='DEVOLUCAO' AND B.dados->>'troca_retorno_confirmado'='true')
   OR ($2='AGUARDANDO_RETORNO' AND COALESCE(B.dados->>'troca_retorno_confirmado','false')<>'true'))
 ), cards_originais AS NOT MATERIALIZED (
  SELECT C.empresa_id,C.etapa,C.id,C.pedido,C.lote,
   C.dados||CASE WHEN B.dados->>'pedido_troca'='true' THEN jsonb_build_object('pedido_troca',true,'valor',B.dados->'valor_pedido','pedidos_origem',B.dados->'pedidos_origem','etiquetas',COALESCE(C.dados->'etiquetas','[]'::jsonb)||jsonb_build_array('PEDIDO DE TROCA')) ELSE '{}'::jsonb END AS dados,
   C.dados_atualizados_em,C.ordem FROM logistica_expedicao_cards C LEFT JOIN busca B ON B.pedido_sequencial=(C.dados->>'pedido_sequencial')::bigint WHERE C.empresa_id=$1 AND C.etapa=$2
   AND NOT (COALESCE(B.dados->>'pedido_troca','false')='true' AND (C.etapa IN('SEPARADO','EM_CARGA','AGUARDANDO_RETIRADA','CTE_EMITIDO','ENTREGUE_RETIRADA') OR (C.etapa='AGUARDANDO_RETORNO' AND B.dados->>'troca_retorno_confirmado'='true') OR EXISTS(SELECT 1 FROM jsonb_array_elements(COALESCE(B.dados->'troca_lotes','[]'::jsonb)) L WHERE C.lote IS NOT DISTINCT FROM (L->>'lote')::bigint)))
  UNION ALL SELECT * FROM trocas WHERE etapa=$2
  UNION ALL SELECT $1::bigint,'DEVOLUCAO','CANCELADO:'||B.pedido_sequencial,(B.dados->>'pedido')::bigint,NULL::bigint,
   B.dados||jsonb_build_object('id','CANCELADO:'||B.pedido_sequencial,'pedido_sequencial',B.pedido_sequencial,
    'etapa','DEVOLUCAO','pedido_cancelado',true,'etiquetas',jsonb_build_array('PEDIDO CANCELADO'),
    'identificacao_lote','Pedido cancelado','consulta_pedido','1','valor',B.dados->'valor_pedido',
    'quantidade',0,'itens',0,'cubagem',0,'entrou_em',COALESCE(B.dados->>'ultima_alteracao_em',B.dados->>'aberto_em',B.dados->>'data_pedido')),
   now(),0 FROM busca B WHERE $2='DEVOLUCAO' AND B.dados->>'status_pedido' LIKE 'C%'
    AND NOT (COALESCE(B.dados->>'pedido_troca','false')='true' AND B.dados->>'troca_retorno_confirmado'='true' AND jsonb_array_length(COALESCE(B.dados->'troca_lotes','[]'::jsonb))>0)
    AND NOT EXISTS(SELECT 1 FROM logistica_expedicao_cards C WHERE C.empresa_id=$1 AND C.etapa='DEVOLUCAO' AND (C.dados->>'pedido_sequencial')::bigint=B.pedido_sequencial)
 )`+sqlCardsDivergenciasEstoque;
