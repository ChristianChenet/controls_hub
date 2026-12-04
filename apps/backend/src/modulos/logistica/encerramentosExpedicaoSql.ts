function vinculo(n:string,a:string){return `(
 EXISTS(SELECT 1 FROM dbo.VDNOTAI NI WHERE NI.EMPRESA=${n}.EMPRESA AND NI.FILIAL=${n}.FILIAL AND NI.PESSOA=${n}.PESSOA AND NI.NOTA_FISCAL=${n}.NOTA_FISCAL AND NI.SERIE=${n}.SERIE AND NI.ENTRADA_SAIDA=${n}.ENTRADA_SAIDA AND NI.ITEM=${a}.Item AND NI.LotePedidoVenda=${a}.Lote AND NI.SequenciaLotePedidoVenda=${a}.Sequencia)
 OR EXISTS(SELECT 1 FROM dbo.VDORCAMENTOIORIGEM O WHERE O.Empresa=${n}.EMPRESA AND O.Filial=${n}.FILIAL AND O.Orcamento=${n}.ROMANEIO AND O.TipoDocumentoOrigem='L' AND O.Documento=${a}.Lote AND O.SequenciaOrigem=${a}.Sequencia AND O.Item=${a}.Item)
)`;}

export function sqlLoteComNotaCancelada(a:string,empresa:string,pedido:string){return `EXISTS(
 SELECT 1 FROM dbo.VDNOTAC NC WHERE NC.EMPRESA=${empresa} AND NC.PEDIDO=${pedido} AND NC.ENTRADA_SAIDA='S' AND NC.FLAG_CANCELADO='S' AND ${vinculo('NC',a)}
 AND NOT EXISTS(SELECT 1 FROM dbo.VDNOTAC NV WHERE NV.EMPRESA=NC.EMPRESA AND NV.PEDIDO=NC.PEDIDO AND NV.ENTRADA_SAIDA='S' AND ISNULL(NV.FLAG_CANCELADO,'N')<>'S' AND ${vinculo('NV',a)})
)`;}

export function sqlDevolucoesAlocacao(a:string,empresa:string,pedido:string){return `OUTER APPLY(
 SELECT SUM(O.Quantidade) AS quantidade FROM dbo.VDORCAMENTOIORIGEM O
 JOIN dbo.VDORCAMENTOC C ON C.EMPRESA=O.Empresa AND C.FILIAL=O.Filial AND C.ORCAMENTO=O.Orcamento
 WHERE O.Empresa=${empresa} AND O.TipoDocumentoOrigem='L' AND O.Documento=${a}.Lote AND O.SequenciaOrigem=${a}.Sequencia AND O.Item=${a}.Item
 AND C.PEDIDO=${pedido} AND C.INSTRUCAO=2908 AND C.SITUACAO='E'
) RET_ALOC`;}
