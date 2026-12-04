// ValorDesconto é o desconto monetário da linha inteira, não por unidade.
// Preserva a precisão durante o rateio entre lotes e saldos do mesmo produto.
export function sqlPrecoLiquidoPedido(alias:string){
 if(!/^[A-Z_]+$/i.test(alias))throw new Error('Alias de preço inválido');
 return `(ISNULL(${alias}.PRECO_UNITARIO,0)-CASE WHEN ISNULL(${alias}.QTDE_PEDIDA,0)>0 THEN ISNULL(${alias}.VALORDESCONTO,0)/NULLIF(${alias}.QTDE_PEDIDA,0) ELSE 0 END)`;
}
