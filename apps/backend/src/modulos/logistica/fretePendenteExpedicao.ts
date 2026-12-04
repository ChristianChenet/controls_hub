import {banco} from '../../banco/conexao.js';

export type PendenciaFrete={pedido:number;lote:number|null};
export const etiquetaFretePendente='SEM TRANSPORTADORA ESCOLHIDA';
const cache=new Map<number,{ate:number;dados:Promise<{vinculos:PendenciaFrete[];pedidos:number;cotacoes:number;valor:number}>}>();

export function pendenciasFreteExpedicao(empresa:number){
 const anterior=cache.get(empresa);
 if(anterior&&anterior.ate>Date.now())return anterior.dados;
 const dados=banco.query(`
  SELECT COALESCE(NULLIF(BTRIM(C.numero_pedido),''),BTRIM(C.numero_documento)) AS pedido,
   NULLIF(BTRIM(lote_fluxo_logistico),'') AS lote,COALESCE(valor_mercadoria,0) AS valor
  FROM cotacoes_frete C
  JOIN etapas_kanban E ON E.id=C.etapa_kanban_id
  WHERE C.empresa_id=$1 AND tipo_documento='PEDIDO' AND situacao_pedido='ATIVO'
   AND NOT COALESCE(C.excluido,FALSE) AND C.transportadora_escolhida_id IS NULL
   AND E.codigo IN ('COTACAO_PENDENTE','COTACAO_AUTOMATICA','COTACAO_TRANSPORTADORA','EM_ANALISE')
   AND C.lote_fluxo_logistico ~ '^[1-9][0-9]*$'
 `,[empresa]).then(({rows})=>{
  const vinculos=new Map<string,PendenciaFrete>();
  const pedidos=new Set<string>();
  let valor=0;
  for(const r of rows){
   const pedido=Number(r.pedido),lote=r.lote==null?null:Number(r.lote);
   if(r.pedido)pedidos.add(String(r.pedido));
   valor+=Number(r.valor);
   if(Number.isInteger(pedido)&&pedido>0&&pedido<=2147483647&&
     (lote===null||Number.isInteger(lote)&&lote>0&&lote<=2147483647))vinculos.set(pedido+':'+lote,{pedido,lote});
  }
  return {vinculos:[...vinculos.values()],pedidos:pedidos.size,cotacoes:rows.length,valor};
 }).catch(erro=>{if(cache.get(empresa)?.dados===dados)cache.delete(empresa);throw erro;});
 cache.set(empresa,{ate:Date.now()+10000,dados});
 if(cache.size>50)cache.delete(cache.keys().next().value!);
 return dados;
}

export function marcarFretePendente(linhas:Record<string,any>[],vinculos:PendenciaFrete[]){
 const porPedido=new Map<number,Set<number|null>>();
 for(const {pedido,lote} of vinculos){
  if(!porPedido.has(pedido))porPedido.set(pedido,new Set());
  porPedido.get(pedido)!.add(lote);
 }
 return linhas.map(linha=>{
  const lotes=porPedido.get(Number(linha.pedido));
  if(linha.servico||linha.lote==null||!lotes||!lotes.has(Number(linha.lote)))return linha;
  return {...linha,etiquetas:[...new Set([...(linha.etiquetas??[]),etiquetaFretePendente])]};
 });
}

export function filtrarFretePendenteSql(consulta:string,vinculos:PendenciaFrete[]|undefined,tabela:string,alias='',temLote=true){
 if(!vinculos)return consulta;
 const referencia=alias||tabela;
 const origem=new RegExp('FROM '+tabela+(alias?' '+alias:'')+'(?=\\s*(?:WHERE|ORDER BY|;))','g');
 if(consulta.match(origem)?.length!==2)throw new Error('A consulta personalizada precisa dos dois resultados da etapa para filtrar frete pendente.');
 const xml=vinculos.map(v=>`<p id="${v.pedido}" lote="${v.lote??0}"/>`).join('');
 const regra=`EXISTS(SELECT 1 FROM @exp_frete_pendente.nodes('/p') F(N)
 WHERE F.N.value('@id','INT')=${referencia}.pedido${temLote?` AND (F.N.value('@lote','INT')=${referencia}.lote)`:''})`;
 return `DECLARE @exp_frete_pendente XML=N'${xml}';\n`+
  consulta.replace(new RegExp(origem.source+'(\\s+WHERE\\b)?','g'),(trecho,where)=>where?`${trecho} ${regra} AND `:`${trecho} WHERE ${regra} `);
}
