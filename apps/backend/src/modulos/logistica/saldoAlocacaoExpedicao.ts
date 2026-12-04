// A expedição acompanha a entrega: faturamento isolado não reserva entrega física.
// A quantidade autorizada é o saldo ainda liberado; soma-se à quantidade já entregue.
// O lote pode representar a mesma autorização, por isso usamos o maior controle,
// sem somar duas vezes a autorização e sua liberação no lote.
export function sqlSaldoAlocacaoExpedicao(item:string,alias='PEND',regularizada='0'){
 return `CROSS APPLY (
  SELECT CASE WHEN ISNULL(${item}.QTDE_ENTREGUE,0)+ISNULL(${regularizada},0)>ISNULL(ALOC.quantidade,0)
      AND ISNULL(${item}.QTDE_ENTREGUE,0)+ISNULL(${regularizada},0)>ISNULL(${item}.QTDE_ENTREGUE,0)+ISNULL(${item}.QuantidadeAutorizacaoEntrega,0)
    THEN ISNULL(${item}.QTDE_ENTREGUE,0)+ISNULL(${regularizada},0)
    WHEN ISNULL(ALOC.quantidade,0) > ISNULL(${item}.QTDE_ENTREGUE,0) + ISNULL(${item}.QuantidadeAutorizacaoEntrega,0)
    THEN ISNULL(ALOC.quantidade,0)
    ELSE ISNULL(${item}.QTDE_ENTREGUE,0) + ISNULL(${item}.QuantidadeAutorizacaoEntrega,0)
  END AS quantidade_comprometida
) ${alias}`;
}
