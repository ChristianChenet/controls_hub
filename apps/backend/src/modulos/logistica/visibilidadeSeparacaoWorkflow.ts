// Entrega fiscal não comprova expedição física: a nota pode preceder a separação.
export function visibilidadeSeparacaoWorkflow(consulta:string){
 const saldo=" AND (@aba<>'AGUARDANDO' OR B.tem_entrega_pendente=1)";
 const exclusao='DELETE FROM #SEP_ITENS WHERE operavel=0;';
 if(!consulta.includes(saldo)||!consulta.includes(exclusao))throw new Error('Consulta de separação incompatível com a visibilidade do Workflow.');
 return consulta.replace(saldo,'').replaceAll('PN.QTDE_PEDIDA>ISNULL(PN.QTDE_ENTREGUE,0)','PN.QTDE_PEDIDA>0').replace(/(LC|L)\.FlagOperacao IN\(0,2\)/g,'$1.FlagOperacao IN(0,1,2)').replace(exclusao,'DELETE FROM #SEP_ITENS WHERE Item<>item_atual OR item_atual IS NULL OR quantidade<=0;');
}
