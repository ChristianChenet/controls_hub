export type RegistroAnalise=Record<string,any>;
export const etapasAnalise=['PENDENCIAS_ESTOQUE','AGUARDANDO_ALOCACAO','EM_APROVACAO','EM_COTACAO','EM_FATURAMENTO','AGUARDANDO_SEPARACAO','EM_SEPARACAO','SEPARADO'];
export const etapasIniciaisAnalise=['EM_APROVACAO','EM_COTACAO','EM_FATURAMENTO','AGUARDANDO_SEPARACAO','EM_SEPARACAO'];
export const chaveConjunto=(i:RegistroAnalise)=>i.conjunto?`${i.empresa_conjunto}:${i.filial_conjunto}:${i.conjunto}`:'';
const n=(v:unknown)=>Number(v??0);

// Alertas não duplicam a quantidade operacional. Conjuntos seguem o componente menos avançado.
export function etapaOperacionalAnalise(etapas:string[],menosAvancada=false){
 const operacionais=etapas.filter(e=>e!=='PENDENCIAS_ESTOQUE');
 const ordenadas=(operacionais.length?operacionais:etapas).slice().sort((a,b)=>etapasAnalise.indexOf(a)-etapasAnalise.indexOf(b));
 return (menosAvancada?ordenadas[0]:ordenadas[ordenadas.length-1])??'PENDENCIAS_ESTOQUE';
}
/** Uma posição de lote pode estar em mais de um card de alerta; contabilize-a uma vez. */
export function consolidarAnalise(cards:RegistroAnalise[],metadados:RegistroAnalise[],composicoes:RegistroAnalise[]){
 const metas=new Map<string,RegistroAnalise[]>();for(const m of metadados){const k=String(m.pedido_sequencial);metas.set(k,[...(metas.get(k)??[]),m]);}
 const compos=new Map<string,RegistroAnalise[]>();for(const c of composicoes){const k=chaveConjunto(c);compos.set(k,[...(compos.get(k)??[]),c]);}
 const pedidos=new Map<string,RegistroAnalise>(),vistos=new Map<string,RegistroAnalise>();
 for(const c of cards){const id=String(c.pedido_sequencial),ms=metas.get(id)??[];if(!ms.length)continue;
  let p=pedidos.get(id);if(!p){const m=ms[0];p={id,pedido:n(c.pedido),cliente:String(c.cliente??m.cliente??'').trim(),cliente_id:String(c.pessoa??m.pessoa??''),transportadora:String(m.transportadora??'Não informada').trim(),transportadora_id:String(m.transportadora_id??''),departamento:String(c.departamento??m.departamento??'').trim(),departamento_id:String(c.departamento_id??m.departamento_id??''),vendedor:String(c.vendedor??m.vendedor??'').trim(),vendedor_id:String(m.vendedor_id??''),uf:String(c.uf??m.uf??'').trim().toUpperCase(),data_pedido:String(c.data_pedido??m.data_pedido??'').slice(0,10),data_limite:m.data_limite??null,total:n(m.total_pedido),datas_fluxo:[],etapas:[],etiquetas:[],itens:[],conjuntos:[],volumes:0,peso:0,cubagem:0,sem_peso:0,sem_cubagem:0,modelos_pedido:[],somente_um_conjunto:false};pedidos.set(id,p);}
  if(c.data_entrada_fluxo&&!p.datas_fluxo.includes(String(c.data_entrada_fluxo)))p.datas_fluxo.push(String(c.data_entrada_fluxo));
  if(!p.etapas.includes(c.etapa))p.etapas.push(c.etapa);for(const e of c.etiquetas??[])if(e&&!p.etiquetas.includes(e))p.etiquetas.push(e);
  const itens=typeof c.analise_itens==='string'?JSON.parse(c.analise_itens):c.analise_itens??[];
  for(const i of itens){if(!(n(i.quantidade)>0))continue;const m=ms.find(x=>n(x.sequencia)===n(i.sequencia_item)&&n(x.codigo)===n(i.codigo));
   if(!m)throw new Error(`O produto ${i.codigo} do pedido ${c.pedido} foi alterado. Atualize o Workflow antes de analisar.`);
   const k=[id,c.lote??'SALDO',i.sequencia_item,i.sequencia_lote_item??'',i.codigo].join(':');const anterior=vistos.get(k);
   if(anterior){if(c.etapa!=='PENDENCIAS_ESTOQUE'){anterior.quantidade=n(i.quantidade);anterior.valor=n(i.valor);anterior.cubagem=n(i.cubagem);anterior.etapas=anterior.etapas.filter((e:string)=>e==='PENDENCIAS_ESTOQUE');anterior.etapas.push(c.etapa);}else{if(n(i.quantidade)>anterior.quantidade){anterior.quantidade=n(i.quantidade);anterior.valor=n(i.valor);anterior.cubagem=n(i.cubagem);}if(!anterior.etapas.includes(c.etapa))anterior.etapas.push(c.etapa);}continue;}
   const item={...m,quantidade:n(i.quantidade),valor:n(i.valor),cubagem:n(i.cubagem),etapas:[c.etapa],lote:c.lote};vistos.set(k,item);p.itens.push(item);
  }
 }
 for(const p of pedidos.values()){
  p.datas_fluxo.sort();p.data_entrada_fluxo=p.datas_fluxo[0]??null;
  p.etapas=[...new Set(p.itens.flatMap((i:RegistroAnalise)=>i.etapas))];
  const ms=metas.get(p.id)??[],grupos=new Map<string,RegistroAnalise[]>();
  for(const m of ms){if(n(m.quantidade_pedida)<=0)continue;const ck=chaveConjunto(m);if(ck&&!p.modelos_pedido.includes(ck))p.modelos_pedido.push(ck);
   p.volumes+=n(m.quantidade_pedida);p.peso+=n(m.quantidade_pedida)*n(m.peso_unitario);p.cubagem+=n(m.quantidade_pedida)*n(m.cubagem_unitaria);if(!(n(m.peso_unitario)>0))p.sem_peso++;if(!(n(m.cubagem_unitaria)>0))p.sem_cubagem++;
  }
  p.somente_um_conjunto=p.modelos_pedido.length===1&&!ms.some(m=>n(m.quantidade_pedida)>0&&!chaveConjunto(m));
  for(const i of p.itens){const ck=chaveConjunto(i);if(!ck)continue;const k=ck+':'+String(i.grupo??'');grupos.set(k,[...(grupos.get(k)??[]),i]);}
  for(const itens of grupos.values()){
   const modelo=itens[0],ck=chaveConjunto(modelo),esperados=compos.get(ck)??[],porCodigo=new Map<number,number>();
   for(const i of itens)porCodigo.set(n(i.codigo),n(porCodigo.get(n(i.codigo)))+n(i.quantidade));
   const proporcoes=esperados.length?esperados.map(e=>n(porCodigo.get(n(e.codigo)))/(n(e.quantidade_componente)||1)):[...porCodigo.values()];
   const quantidade=Math.max(0,...proporcoes),completos=proporcoes.length?Math.min(...proporcoes):0;
   const existente=p.conjuntos.find((x:RegistroAnalise)=>x.id===ck),valor=itens.reduce((s,i)=>s+n(i.valor),0),peso=itens.reduce((s,i)=>s+n(i.quantidade)*n(i.peso_unitario),0),cubagem=itens.reduce((s,i)=>s+n(i.cubagem),0);
   const etapaConjunto=etapaOperacionalAnalise(itens.map(i=>etapaOperacionalAnalise(i.etapas)),true);
   if(existente){existente.etapas_quantidades[etapaConjunto]=n(existente.etapas_quantidades[etapaConjunto])+quantidade;existente.volumes+=itens.reduce((s,i)=>s+n(i.quantidade),0);existente.quantidade+=quantidade;existente.completos+=completos;existente.valor+=valor;existente.peso+=peso;existente.cubagem+=cubagem;}
   else p.conjuntos.push({id:ck,codigo:modelo.conjunto,descricao:modelo.descricao_conjunto||'Conjunto '+modelo.conjunto,quantidade,volumes:itens.reduce((s,i)=>s+n(i.quantidade),0),completos,valor,peso,cubagem,etapas_quantidades:{[etapaConjunto]:quantidade},componentes:esperados.map(e=>({codigo:e.codigo,descricao:e.descricao,quantidade:n(e.quantidade_componente)}))});
  }
  const agrupados=new Map<string,RegistroAnalise>();for(const i of p.itens){const k=String(i.codigo),a=agrupados.get(k),etapa=etapaOperacionalAnalise(i.etapas);if(a){a.etapas_quantidades[etapa]=n(a.etapas_quantidades[etapa])+i.quantidade;a.quantidade+=i.quantidade;a.valor+=i.valor;a.cubagem+=i.cubagem;for(const e of i.etapas)if(!a.etapas.includes(e))a.etapas.push(e);}else agrupados.set(k,{...i,id:k,etapas_quantidades:{[etapa]:i.quantidade},peso:i.quantidade*n(i.peso_unitario)});}
  p.itens=[...agrupados.values()].map(i=>({id:i.id,codigo:i.codigo,descricao:i.descricao,quantidade:i.quantidade,valor:i.valor,peso:i.quantidade*n(i.peso_unitario),cubagem:i.cubagem,etapas:i.etapas,etapas_quantidades:i.etapas_quantidades}));
 }
 return [...pedidos.values()].filter(p=>p.itens.length).sort((a,b)=>a.data_pedido.localeCompare(b.data_pedido)||a.pedido-b.pedido);
}

export function curvaAbcAnalise(pedidos:RegistroAnalise[],visao:'CONJUNTO'|'EQUIPAMENTO',metrica:'QUANTIDADE'|'PEDIDOS'):RegistroAnalise[]{
 const mapa=new Map<string,RegistroAnalise>();for(const p of pedidos)for(const i of visao==='CONJUNTO'?p.conjuntos:p.itens){let a=mapa.get(i.id);if(!a){a={id:i.id,codigo:i.codigo,descricao:i.descricao,componentes:i.componentes??[],volumes:0,quantidade:0,completos:0,valor:0,peso:0,cubagem:0,pedidos:[],etapas_quantidades:{},etapas_pedidos:{}};mapa.set(i.id,a);}a.volumes+=visao==='CONJUNTO'?n(i.volumes):n(i.quantidade);a.quantidade+=i.quantidade;a.completos+=n(i.completos);a.valor+=n(i.valor);a.peso+=n(i.peso);a.cubagem+=n(i.cubagem);if(!a.pedidos.includes(p.id))a.pedidos.push(p.id);
  const distribuicao=i.etapas_quantidades??{[etapaOperacionalAnalise(i.etapas??p.etapas??[],true)]:i.quantidade};
  for(const[e,q]of Object.entries(distribuicao))a.etapas_quantidades[e]=n(a.etapas_quantidades[e])+n(q);
  const etapaPedido=etapaOperacionalAnalise(Object.keys(distribuicao),true);a.etapas_pedidos[etapaPedido]=n(a.etapas_pedidos[etapaPedido])+1;
 }

 const linhas=[...mapa.values()].sort((a,b)=>(metrica==='PEDIDOS'?b.pedidos.length-a.pedidos.length:b.quantidade-a.quantidade)||b.quantidade-a.quantidade||String(a.id).localeCompare(String(b.id))),total=linhas.reduce((s,r)=>s+(metrica==='PEDIDOS'?r.pedidos.length:r.quantidade),0);let acumulado=0;
 return linhas.map((r,i)=>{const valor=metrica==='PEDIDOS'?r.pedidos.length:r.quantidade,antes=total?acumulado/total:0;acumulado+=valor;return{...r,posicao:i+1,participacao:total?valor/total:0,acumulado:total?acumulado/total:0,classe:antes<.8?'A':antes<.95?'B':'C'};});
}

export function copiarCodigosAnalise(pedidos:RegistroAnalise[]){return [...new Set(pedidos.map(p=>String(p.pedido)).filter(n=>/^\d+$/.test(n)))].join(';');}
