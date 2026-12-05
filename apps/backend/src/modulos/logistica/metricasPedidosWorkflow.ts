// Agregação pelo pedido completo; os lotes não duplicam peso, volumes ou valor.
export const sqlMetricasPedidosWorkflow=`
 OUTER APPLY (
  SELECT SUM(CASE WHEN I.QTDE_PEDIDA>0 THEN CAST(I.QTDE_PEDIDA AS FLOAT) ELSE 0 END) volumes_pedido,
   SUM(CAST(ISNULL(I.QuantidadeFaturada,0) AS FLOAT)) quantidade_faturada_pedido,
   SUM(CASE WHEN I.QTDE_PEDIDA>0 THEN CAST(I.QTDE_PEDIDA AS FLOAT)*ISNULL(E.PESO,0) ELSE 0 END) peso_pedido,
   SUM(CASE WHEN I.QTDE_PEDIDA>0 AND E.AlturaEmbalado>0 AND E.LarguraEmbalado>0 AND E.ProfundidadeEmbalado>0 THEN CAST(I.QTDE_PEDIDA AS FLOAT)*E.AlturaEmbalado*E.LarguraEmbalado*E.ProfundidadeEmbalado/1000000000.0 ELSE 0 END) cubagem_pedido,
   SUM(CASE WHEN I.QTDE_PEDIDA>0 AND ISNULL(E.PESO,0)<=0 THEN 1 ELSE 0 END) sem_peso,
   SUM(CASE WHEN I.QTDE_PEDIDA>0 AND (ISNULL(E.AlturaEmbalado,0)<=0 OR ISNULL(E.LarguraEmbalado,0)<=0 OR ISNULL(E.ProfundidadeEmbalado,0)<=0) THEN 1 ELSE 0 END) sem_cubagem
  FROM dbo.VDPVENDAI I LEFT JOIN dbo.CEITEM E ON E.EMPRESA=I.EMPRESA AND E.ITEM=I.ITEM
  WHERE I.EMPRESA=P.EMPRESA AND I.FILIAL=P.FILIAL AND I.COLECAO=P.COLECAO AND I.PESSOA=P.PESSOA AND I.PEDIDO=P.PEDIDO
 ) MET
 OUTER APPLY (
  SELECT CONVERT(VARCHAR(23),MIN(L.DataHoraInclusao),126) entrada_fluxo_pedido
  FROM dbo.VDPVendaLoteItem LI JOIN dbo.VDPVENDALOTE L ON L.Lote=LI.Lote
  WHERE LI.PedidoSequencial=P.PEDIDOSEQUENCIAL AND (L.Empresa=P.EMPRESA OR(P.EMPRESA=1 AND L.Empresa IS NULL))
 ) FLUXO
`;
export const camposMetricasPedidosWorkflow=`MET.quantidade_faturada_pedido,MET.volumes_pedido,MET.peso_pedido,MET.cubagem_pedido,MET.sem_peso,MET.sem_cubagem,FLUXO.entrada_fluxo_pedido`;
