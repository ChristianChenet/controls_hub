type R=Record<string,any>;
export function situacaoPedidoDecis(valor:unknown){
 const codigo=String(valor??'').trim().toUpperCase();
 const nomes:Record<string,string>={A:'Aberto',B:'Bloqueado',C:'Cancelado',E:'Concluído',I:'Em inclusão',P:'Parcial'};
 return nomes[codigo]??(codigo?'Situação '+codigo:'Não informada');
}
export function situacaoItemDecis(i:R,statusPedido:unknown){
 if(String(statusPedido??'').trim().toUpperCase().startsWith('C'))return 'Cancelado';
 const pedida=Number(i.quantidade_pedida??i.quantidade??0),faturada=Number(i.quantidade_faturada??0),entregue=Number(i.quantidade_entregue_decis??i.quantidade_entregue??0);
 if(pedida>0&&faturada+0.000001>=pedida&&entregue+0.000001>=pedida)return 'Concluído';
 return faturada>0||entregue>0?'Parcial':'Aberto';
}
export function aplicarSituacaoComercialDetalhe(d:R,itens:R[]){
 const porLinha=new Map(itens.map(i=>[String(i.sequencia)+':'+String(i.codigo),i]));
 const status=d.pedido?.situacao_pedido;
 for(const linha of [...(d.itens??[]),...(d.pedido_completo?.itens??[])]){
  const n=porLinha.get(String(linha.sequencia)+':'+String(linha.codigo));
  linha.quantidade_faturada=n==null?null:Number(n.quantidade_faturada??0);
  linha.situacao_decis=n==null?'Item histórico':situacaoItemDecis(n,status);
 }
 d.pedido.situacao_pedido_decis=situacaoPedidoDecis(status);
 d.pedido.quantidade_faturada_pedido=itens.reduce((s,i)=>s+Number(i.quantidade_faturada??0),0);
 d.pedido.quantidade_conferida_pedido=d.conferencia_pedido?.conferida??null;
 if(d.pedido_completo?.resumo)d.pedido_completo.resumo.quantidade_faturada=d.pedido.quantidade_faturada_pedido;
 return d;
}
