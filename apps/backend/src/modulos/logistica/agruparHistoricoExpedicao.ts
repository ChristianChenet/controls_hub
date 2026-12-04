type Linha=Record<string,any>;
// O lote é a liberação. Repetir um item ou mudar etapa/autor inicia outro evento,
// preservando novas aprovações e novas passagens pela separação.
export function agruparHistoricoExpedicao(eventos:Linha[],itens:Linha[]){
 const pedidosEstoque=new Set<string>(),grupos:Linha[]=[];
 const instante=(h:Linha)=>{const v=String(h.ocorreu_em);return new Date(/[Zz]|[+-]\d{2}:\d{2}$/.test(v)?v:v+'-03:00').getTime();};
 const ordenados=[...eventos].sort((a,b)=>instante(a)-instante(b)||Number(a.sequencia??0)-Number(b.sequencia??0));
 for(const evento of ordenados){
  const h={...evento},item=String(h.item??'')+':'+String(h.sequencia_item??'');
  if(h.origem!=='DECIS'||h.estagio===undefined){grupos.push({...h,produtos:Array.isArray(h.produtos)?h.produtos:[]});continue;}
  const etapa=Number(h.estagio),chaveItem=String(h.lote)+':'+item;
  if(etapa===101)pedidosEstoque.add(chaveItem);
  const estoqueReal=etapa===151&&pedidosEstoque.has(chaveItem);
  if(etapa===151){
   pedidosEstoque.delete(chaveItem);
   if(!estoqueReal){h.descricao='Alocação no fluxo';h.ocorreu_em=h.alocado_em||h.ocorreu_em;h.usuario=h.usuario_alocacao||h.usuario;}
  }
  const mostrar=estoqueReal||[451,501].includes(etapa);
  const chave=[h.lote??'',h.escopo,etapa,h.usuario,h.descricao,mostrar].join('|');
  const anterior=grupos[grupos.length-1];
  const proximo=anterior?Math.abs(new Date(h.ocorreu_em).getTime()-new Date(anterior.ocorreu_em).getTime())<=120000:false;
  const mesmo=anterior?anterior._chave===chave&&!anterior._itens.has(item)&&proximo:false;
  const grupo=mesmo?anterior:{...h,produtos:[],_chave:chave,_itens:new Set<string>()};
  grupo._itens.add(item);
  if(mostrar&&h.item){
   const cadastro=itens.find(i=>String(i.codigo)===String(h.item)&&(!h.sequencia_item||Number(i.sequencia)===Number(h.sequencia_item)));
   const existente=grupo.produtos.find((p:Linha)=>String(p.codigo)===String(h.item));
   if(existente)existente.quantidade+=Number(h.quantidade??0);
   else grupo.produtos.push({codigo:h.item,descricao:cadastro?.descricao||'Produto '+h.item,quantidade:Number(h.quantidade??0)});
  }
  if(!mesmo)grupos.push(grupo);
 }
 return grupos.map(({_chave,_itens,item,sequencia_item,quantidade,alocado_em,usuario_alocacao,...h})=>h);
}
