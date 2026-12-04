export const etapasExpedicao=[
 {codigo:'PENDENCIAS_ESTOQUE',nome:'Problemas de estoque',cor:'#c43845',integrada:true},
 {codigo:'AGUARDANDO_ALOCACAO',nome:'Aguardando alocação do Fluxo',cor:'#b58017',integrada:true},
 {codigo:'EM_APROVACAO',nome:'Em aprovação',cor:'#9c59b8',integrada:true},
 {codigo:'EM_COTACAO',nome:'Em cotação de frete',cor:'#237cbb',integrada:true},
 {codigo:'EM_FATURAMENTO',nome:'Em faturamento',cor:'#4257a8',integrada:true},
 {codigo:'AGUARDANDO_SEPARACAO',nome:'Aguard. início da separação',cor:'#b76d25',integrada:true},
 {codigo:'EM_SEPARACAO',nome:'Em separação',cor:'#168c85',integrada:true},
 {codigo:'SEPARADO',nome:'Equipamento Conferido',cor:'#228c61',integrada:true},
 {codigo:'AGUARDANDO_CONFERENCIA',nome:'Aguard. conferência',cor:'#7e76b7',integrada:false},
 {codigo:'CONFERIDO',nome:'Conferido',cor:'#3478a9',integrada:false},
 {codigo:'EM_CARGA',nome:'Em carga',cor:'#477c9a',integrada:true},
 {codigo:'AGUARDANDO_RETIRADA',nome:'Aguard. retirada',cor:'#a57436',integrada:true},
 {codigo:'CTE_EMITIDO',nome:'CT-e emitido',cor:'#458792',integrada:true},
 {codigo:'ENTREGUE_RETIRADA',nome:'Equipamento Entregue/ Retirada',cor:'#238461',integrada:true},
 {codigo:'AGUARDANDO_RETORNO',nome:'Aguardando Retorno - Devolução',cor:'#a57436',integrada:true},
 {codigo:'AGUARDANDO_CANCELAMENTO_DEVOLUCAO',nome:'Aguardando Cancelamento Pedido - Devolução',cor:'#bd6140',integrada:true},
 {codigo:'DEVOLUCAO',nome:'Devolvido/ Cancelado',cor:'#b75b50',integrada:true},
 {codigo:'NF_VENDA_FUTURA',nome:'Venda Futura NF-e emitida',cor:'#557f73',integrada:true},
 {codigo:'AGUARDANDO_NFSE',nome:'Aguardando NFS-e',cor:'#9f7364',integrada:true},
 {codigo:'NFSE_EMITIDA',nome:'NFS-e emitida',cor:'#64846b',integrada:true},
] as const;

export type EtapaExpedicao=typeof etapasExpedicao[number]['codigo'];

