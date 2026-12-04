// Transformação em tempo de execução: não invalida todas as versões das réplicas.
export function incluirEventosCancelamentoWorkflow(consulta:string){
 const lote="  'LOTE' AS escopo,\n  'DECIS' AS origem\nFROM dbo.VDPVendaLoteItem LI";
 const pedido="  'PEDIDO',\n  'DECIS'\nFROM dbo.VDPVENDAC P\nINNER JOIN dbo.VDPVENDAHISTORICO H";
 if(!consulta.includes(lote)||!consulta.includes(pedido)||!consulta.includes('AND H.FlagTipoAlteracao = 16'))return consulta;
 return consulta.replace(lote,"  'LOTE' AS escopo,\n  'DECIS' AS origem,CAST(NULL AS INT) AS tipo_alteracao\nFROM dbo.VDPVendaLoteItem LI")
  .replace(pedido,"  'PEDIDO',\n  'DECIS',H.FlagTipoAlteracao\nFROM dbo.VDPVENDAC P\nINNER JOIN dbo.VDPVENDAHISTORICO H")
  .replace('AND H.FlagTipoAlteracao = 16','AND H.FlagTipoAlteracao IN(16,26)');
}
