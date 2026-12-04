type Pedido=Record<string,any>;
/** Mesma ordem da Conferência de Separação: transportadora, pedido e filial. */
export function ordenarPedidosImpressaoSeparacao<T extends Pedido>(pedidos:T[]):T[]{
 const grupos=new Map<string,T[]>();for(const p of pedidos){const chave=String(p.transportadora||'SEM TRANSPORTADORA');if(!grupos.has(chave))grupos.set(chave,[]);grupos.get(chave)!.push(p);}
 return [...grupos.entries()].sort((a,b)=>a[0].localeCompare(b[0],'pt-BR')).flatMap(([,grupo])=>grupo.sort((a,b)=>Number(a.pedido)-Number(b.pedido)||Number(a.filial)-Number(b.filial)));
}
