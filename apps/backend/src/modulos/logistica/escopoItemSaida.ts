/** Filial do pedido não restringe saída. Apenas um destino explícito reserva o item. */
export function itemDaFilialSaida(i:{destino?:{filial_destino?:number|string}|null},filial:number){return !i.destino||Number(i.destino.filial_destino)===Number(filial);}
