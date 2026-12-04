import {cfopsEntregaFisica} from './operacaoLoteLegado.js';
// Somente encerra quando todas as notas físicas do item foram integralmente devolvidas.
// Referências múltiplas/ambíguas ficam fora da conclusão automática.
export function sqlDevolucoesFiscais(docs:string,itens:string,saida:string,quantidade:string){
 const b=saida+'_BASE',n=saida+'_NOTAS',f=saida+'_FATOS';
 return `
 SELECT DISTINCT D.Lote,D.Sequencia,A.PedidoSequencial,A.Item,${quantidade} AS quantidade_lote INTO ${b}
 FROM ${docs} D JOIN ${itens} A ON A.Lote=D.Lote AND A.Sequencia=D.Sequencia WHERE D.SERIE<>'R' AND EXISTS(SELECT 1 FROM dbo.VDNOTAC V WHERE V.EMPRESA=@empresa_contexto AND V.FILIAL=D.FILIAL AND V.PESSOA=D.PESSOA AND V.ENTRADA_SAIDA='S' AND V.NOTA_FISCAL=TRY_CAST(D.documento AS BIGINT) AND V.SERIE=D.SERIE AND ISNULL(V.FLAG_CANCELADO,'N')<>'S' AND V.MOVIMENTACAO_FISCAL IN(${cfopsEntregaFisica})
 AND EXISTS(SELECT 1 FROM dbo.VDNOTADEVOLUCAO X WHERE X.EmpresaDevolucao=V.EMPRESA AND X.FilialDevolucao=V.FILIAL AND X.PessoaDevolucao=V.PESSOA AND X.Nota_FiscalDevolucao=V.NOTA_FISCAL AND X.SerieDevolucao=V.SERIE AND X.Entrada_SaidaDevolucao='S' AND X.Entrada_Saida='E'));
 CREATE INDEX IX_DEV_FISC_BASE ON ${b}(PedidoSequencial,Item,Lote,Sequencia);
 SELECT P.PedidoSequencial,P.Item,N.EMPRESA,N.FILIAL,N.PESSOA,N.NOTA_FISCAL,N.SERIE,SUM(NI.QUANTIDADE) AS quantidade_nota
 INTO ${n} FROM (SELECT DISTINCT PedidoSequencial,Item FROM ${b}) P
 INNER LOOP JOIN dbo.VDNOTAC N ON N.EMPRESA=@empresa_contexto AND N.PEDIDO=P.PedidoSequencial AND N.ENTRADA_SAIDA='S'
 JOIN dbo.VDNOTAI NI ON NI.EMPRESA=N.EMPRESA AND NI.FILIAL=N.FILIAL AND NI.PESSOA=N.PESSOA AND NI.NOTA_FISCAL=N.NOTA_FISCAL AND NI.SERIE=N.SERIE AND NI.ENTRADA_SAIDA=N.ENTRADA_SAIDA AND NI.ITEM=P.Item
 WHERE ISNULL(N.FLAG_CANCELADO,'N')<>'S' AND N.MOVIMENTACAO_FISCAL IN(${cfopsEntregaFisica})
 GROUP BY P.PedidoSequencial,P.Item,N.EMPRESA,N.FILIAL,N.PESSOA,N.NOTA_FISCAL,N.SERIE;
 SELECT N.*,R.quantidade_devolvida,R.devolvido_em INTO ${f} FROM ${n} N
 OUTER APPLY(
 SELECT SUM(RI.QUANTIDADE) AS quantidade_devolvida,MAX(COALESCE(RN.DATA_INCLUSAO,RN.DATA_EMISSAO)) AS devolvido_em
 FROM dbo.VDNOTAC RN JOIN dbo.VDNOTAI RI ON RI.EMPRESA=RN.EMPRESA AND RI.FILIAL=RN.FILIAL AND RI.PESSOA=RN.PESSOA AND RI.NOTA_FISCAL=RN.NOTA_FISCAL AND RI.SERIE=RN.SERIE AND RI.ENTRADA_SAIDA=RN.ENTRADA_SAIDA AND RI.ITEM=N.Item
 WHERE RN.EMPRESA=N.EMPRESA AND RN.ENTRADA_SAIDA='E' AND ISNULL(RN.FLAG_CANCELADO,'N')<>'S' AND RN.MOVIMENTACAO_FISCAL IN(1201,1202,1410,1411,2201,2202,2410,2411)
 AND EXISTS(SELECT 1 FROM dbo.VDNOTADEVOLUCAO R WHERE R.Empresa=RN.EMPRESA AND R.Filial=RN.FILIAL AND R.Pessoa=RN.PESSOA AND R.Nota_Fiscal=RN.NOTA_FISCAL AND R.Serie=RN.SERIE AND R.Entrada_Saida=RN.ENTRADA_SAIDA AND R.EmpresaDevolucao=N.EMPRESA AND R.FilialDevolucao=N.FILIAL AND R.PessoaDevolucao=N.PESSOA AND R.Nota_FiscalDevolucao=N.NOTA_FISCAL AND R.SerieDevolucao=N.SERIE AND R.Entrada_SaidaDevolucao='S')
 AND NOT EXISTS(SELECT 1 FROM dbo.VDNOTADEVOLUCAO X WHERE X.Empresa=RN.EMPRESA AND X.Filial=RN.FILIAL AND X.Pessoa=RN.PESSOA AND X.Nota_Fiscal=RN.NOTA_FISCAL AND X.Serie=RN.SERIE AND X.Entrada_Saida=RN.ENTRADA_SAIDA AND X.Entrada_SaidaDevolucao='S' AND (X.EmpresaDevolucao<>N.EMPRESA OR X.FilialDevolucao<>N.FILIAL OR X.PessoaDevolucao<>N.PESSOA OR X.Nota_FiscalDevolucao<>N.NOTA_FISCAL OR X.SerieDevolucao<>N.SERIE))
 ) R;
 SELECT B.PedidoSequencial,B.Lote,B.Sequencia,MAX(CASE WHEN B.quantidade_lote>0 THEN B.quantidade_lote ELSE F.quantidade_nota END) AS quantidade,MAX(F.devolvido_em) AS devolvido_em
 INTO ${saida} FROM ${b} B JOIN ${f} F ON F.PedidoSequencial=B.PedidoSequencial AND F.Item=B.Item
 GROUP BY B.PedidoSequencial,B.Lote,B.Sequencia HAVING MIN(CASE WHEN F.quantidade_nota>0 AND ISNULL(F.quantidade_devolvida,0)>=F.quantidade_nota THEN 1 ELSE 0 END)=1;
 CREATE INDEX IX_DEV_FISC_FINAL ON ${saida}(Lote,Sequencia);
 `;
}
