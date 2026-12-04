import sql from 'mssql';
/** A released position still consumes its order position if the SKU was later replaced.
 * Physical movements keep their original product key; this never rewrites stock evidence.
 */
export function vinculoProdutoPorPosicao(origem:string,atual:string){
 return `(${origem}.Item=${atual}.ITEM OR (SELECT COUNT_BIG(*) FROM dbo.VDPVENDAI PX_POS WHERE PX_POS.EMPRESA=${atual}.EMPRESA AND PX_POS.FILIAL=${atual}.FILIAL AND PX_POS.COLECAO=${atual}.COLECAO AND PX_POS.PESSOA=${atual}.PESSOA AND PX_POS.PEDIDO=${atual}.PEDIDO AND PX_POS.SEQUENCIA=${origem}.SequenciaItem)=1)`;
}
export function saldoPorPosicao(consulta:string){
 return consulta.replace(/AND\s+(?:(?:A|LI)\.Item\s*=\s*(?:PI|I)\.ITEM\s+AND\s+)?(A|LI)\.SequenciaItem\s*=\s*(PI|I)\.SEQUENCIA/gi,(_m,origem,atual)=>'AND '+vinculoProdutoPorPosicao(origem,atual)+' AND '+origem+'.SequenciaItem='+atual+'.SEQUENCIA')
  .replace(/SELECT CASE WHEN ISNULL\((I|PI)\.QTDE_ENTREGUE,0\)/g,(_m,i)=>`SELECT CASE WHEN ${reprovacaoFaturamentoVigente(i)} THEN 0 WHEN ISNULL(${i}.QTDE_ENTREGUE,0)`)
  .replace("AND NOT (@etapa='EM_APROVACAO' AND R.estagio IN(51,181))","AND NOT (@etapa='EM_APROVACAO' AND R.estagio IN(51,181,281))")
  .replace('ISNULL(PEND_ATUAL.QTDE_PEDIDA,0)>ISNULL(PEND_ATUAL.QTDE_ENTREGUE,0)','(ISNULL(PEND_ATUAL.QTDE_PEDIDA,0)>ISNULL(PEND_ATUAL.QTDE_ENTREGUE,0) OR PEND_ATUAL.FlagEstagio=281)')
  .replace(/(COALESCE\(I\.USUARIO_ALTERACAO, I\.UsuarioInclusao\),\s*)NULL,/,"$1CASE WHEN I.FlagEstagio=281 THEN 'FATURAMENTO REPROVADO' END,");
}
// Uma reprovação vigente libera novamente a alocação. Não altera movimentos nem
// reabre itens que tenham outro lote autorizado ou documento fiscal válido.
export function reprovacaoFaturamentoVigente(i:string){return `(${i}.FlagEstagio=281
 AND NOT EXISTS(SELECT 1 FROM dbo.VDPVendaLoteItem RJ JOIN dbo.VDPVENDALOTE RL ON RL.Lote=RJ.Lote AND RL.Situacao=1
  WHERE RJ.PedidoSequencial=P.PEDIDOSEQUENCIAL AND RJ.Item=${i}.ITEM AND RJ.SequenciaItem=${i}.SEQUENCIA AND RJ.Quantidade>0 AND RJ.FlagSituacao NOT IN(0,51,181,281,291,292) AND ISNULL(RL.FlagOperacao,0)<>1)
 AND NOT EXISTS(SELECT 1 FROM dbo.VDNOTAC RN JOIN dbo.VDNOTAI RI ON RI.EMPRESA=RN.EMPRESA AND RI.FILIAL=RN.FILIAL AND RI.PESSOA=RN.PESSOA AND RI.NOTA_FISCAL=RN.NOTA_FISCAL AND RI.SERIE=RN.SERIE AND RI.ENTRADA_SAIDA=RN.ENTRADA_SAIDA
  WHERE RN.EMPRESA=P.EMPRESA AND RN.PEDIDO=P.PEDIDOSEQUENCIAL AND RN.ENTRADA_SAIDA='S' AND ISNULL(RN.FLAG_CANCELADO,'N')<>'S' AND RN.MOVIMENTACAO_FISCAL NOT IN(5922,6922) AND RI.ITEM=${i}.ITEM AND RI.QUANTIDADE>0))`;}
export async function produtosAlteradosFluxo(pool:sql.ConnectionPool,empresa:number,pedido:number,lote:number|null){
 const r=await pool.request().input('px_empresa',sql.Int,empresa).input('px_pedido',sql.Int,pedido).input('px_lote',sql.Int,lote).query(`
 SET TRANSACTION ISOLATION LEVEL READ UNCOMMITTED;SET LOCK_TIMEOUT 1000;
 SELECT LI.Lote lote,LI.SequenciaItem sequencia,LI.Item codigo_liberado,RTRIM(ANT.DESCRICAO) descricao_liberada,
 I.ITEM codigo_atual,RTRIM(COALESCE(NULLIF(I.DESCRICAO,''),ATU.DESCRICAO)) descricao_atual,LI.Quantidade quantidade_lote,I.QTDE_PEDIDA quantidade_pedida,
 CONVERT(varchar(23),LI.DataHoraInclusao,126) liberado_em,CONVERT(varchar(23),I.DATA_ALTERACAO,126) alterado_em
 FROM dbo.VDPVENDAC P JOIN dbo.VDPVendaLoteItem LI ON LI.PedidoSequencial=P.PEDIDOSEQUENCIAL
 JOIN dbo.VDPVendaLote L ON L.Lote=LI.Lote AND L.Situacao=1 AND L.FlagOperacao IN(0,2)
 JOIN dbo.VDPVENDAI I ON I.EMPRESA=P.EMPRESA AND I.FILIAL=P.FILIAL AND I.COLECAO=P.COLECAO AND I.PESSOA=P.PESSOA AND I.PEDIDO=P.PEDIDO AND I.SEQUENCIA=LI.SequenciaItem
 LEFT JOIN dbo.CEITEM ANT ON ANT.EMPRESA=P.EMPRESA AND ANT.ITEM=LI.Item LEFT JOIN dbo.CEITEM ATU ON ATU.EMPRESA=P.EMPRESA AND ATU.ITEM=I.ITEM
 WHERE P.EMPRESA=@px_empresa AND P.PEDIDOSEQUENCIAL=@px_pedido AND LI.Item<>I.ITEM AND ${vinculoProdutoPorPosicao('LI','I')} AND LI.Quantidade>0 AND (@px_lote IS NULL OR LI.Lote=@px_lote)
 ORDER BY LI.Lote,LI.SequenciaItem OPTION(RECOMPILE,MAXDOP 1);`);
 return r.recordset;
}
