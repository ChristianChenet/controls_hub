import {situacaoPedidoDecis} from './situacaoComercialPedido.js';
import{z}from'zod';
import{banco}from'../../banco/conexao.js';
import{consultarColunaExpedicao,etapasPedidoReplicaExpedicao}from'./workflowExpedicao.js';
import{etapasExpedicao}from'./etapasExpedicao.js';
type R=Record<string,any>;
export function consolidarPedidosPlanilha(cards:R[],metas:R[]){
 const porId=new Map(metas.map(m=>[String(m.pedido_sequencial),m.dados])),pedidos=new Map<string,R>();
 for(const c of cards){const id=String(c.pedido_sequencial);let p=pedidos.get(id);const m=porId.get(id)??{};
  if(!p){p={id,situacao_pedido_decis:situacaoPedidoDecis(m.status_pedido??c.situacao_pedido_decis_codigo),quantidade_faturada_pedido:m.quantidade_faturada_pedido??c.quantidade_faturada_pedido??null,quantidade_conferida_pedido:m.quantidade_conferida_pedido??c.quantidade_conferida_pedido??null,pedido:Number(c.pedido),cliente:String(c.cliente??m.cliente??'').trim(),uf:c.uf??m.uf??'',data_pedido:c.data_pedido??m.data_pedido,data_entrada_fluxo:m.entrada_fluxo_pedido??null,datas_fluxo:m.entrada_fluxo_pedido?[m.entrada_fluxo_pedido]:[],data_limite:m.data_limite_envio??null,departamento:String(c.departamento??m.departamento??'').trim(),vendedor:String(c.vendedor??m.vendedor??'').trim(),transportadora:String(m.transportadora??'Não informada').trim(),total:m.valor_pedido==null?null:Number(m.valor_pedido),volumes:m.volumes_pedido==null?null:Number(m.volumes_pedido),peso:m.peso_pedido==null?null:Number(m.peso_pedido),cubagem:m.cubagem_pedido==null?null:Number(m.cubagem_pedido),sem_peso:Number(m.sem_peso??0),sem_cubagem:Number(m.sem_cubagem??0),metricas_disponiveis:m.volumes_pedido!=null,etapas:[],etiquetas:[],lotes:[],card_principal:c};pedidos.set(id,p);}
  if(!p.etapas.includes(c.etapa))p.etapas.push(c.etapa);for(const e of c.etiquetas??[])if(!p.etiquetas.includes(e))p.etiquetas.push(e);if(c.lote!=null&&!p.lotes.includes(Number(c.lote)))p.lotes.push(Number(c.lote));
 }
 return [...pedidos.values()].sort((a,b)=>a.pedido-b.pedido);
}
export async function consultarPlanilhaWorkflow(empresa:number,body:unknown){
 const d=z.object({etapas:z.array(z.string().refine(c=>etapasExpedicao.some(e=>e.codigo===c&&e.integrada))).min(1).max(20),filtros:z.record(z.unknown()).default({})}).parse(body),inicio=Date.now();
 let etapas=[...new Set(d.etapas)];const pedido=String(d.filtros.pedido_busca||d.filtros.pedido||'').trim();
 if(d.filtros.pedido_observacao!=='1'&&pedido){const candidatas=await etapasPedidoReplicaExpedicao(empresa,{pedido});if(candidatas.etapas.length)etapas=etapas.filter(e=>candidatas.etapas.includes(e));}
 const cards:R[]=[],fontes:R[]=[];let proxima=0;
 async function fila(){while(proxima<etapas.length){const etapa=etapas[proxima++],c=await consultarColunaExpedicao(empresa,{...d.filtros,etapa,pagina:0,atualizar:'0'},{limite:50000,somenteReplica:true});if(!('atualizado_em' in c))throw new Error('Etapa ainda não disponível na réplica.');if(c.total!==c.linhas.length)throw new Error('Há muitos registros. Reduza o período para visualizar sem omitir pedidos.');cards.push(...c.linhas.map(l=>({...l,etapa})));fontes.push({etapa,atualizado_em:c.atualizado_em,pendente:c.replica_desatualizada});}}
 const resultados=await Promise.allSettled([fila(),fila()]);for(const r of resultados)if(r.status==='rejected')throw r.reason;
 const ids=[...new Set(cards.map(c=>Number(c.pedido_sequencial)).filter(Number.isSafeInteger))];
 const metas=ids.length?(await banco.query('SELECT pedido_sequencial,dados FROM logistica_expedicao_pedidos_busca WHERE empresa_id=$1 AND pedido_sequencial=ANY($2::bigint[])',[empresa,ids])).rows:[];
 return {pedidos:consolidarPedidosPlanilha(cards,metas),fontes,consulta_ms:Date.now()-inicio,origem:'CACHE_HUB',atualizacao_pendente:fontes.some(f=>f.pendente)};
}
