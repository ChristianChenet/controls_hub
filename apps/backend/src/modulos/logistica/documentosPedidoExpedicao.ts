import {anotarMovimentoConferenciaDecis} from './quantidadeConferenciaDecis.js';
import {sqlStatusIntegracoesExpedicao,statusIntegracoesExpedicao} from './statusIntegracoesExpedicao.js';
import {sqlEntregasIntegracaoExpedicao} from './entregasIntegracaoExpedicao.js';
import {sqlSeriesDevolucao} from './seriesDevolucaoExpedicao.js';
import {sqlLoteLegadoFisico} from './operacaoLoteLegado.js';
import sql from 'mssql';

export async function documentosPedidoExpedicao(pool:sql.ConnectionPool,empresa:number,pedido:number){
 const r=await Object.assign(pool.request(),{overrides:{requestTimeout:30000}}).input('empresa',sql.Int,empresa).input('pedido',sql.Int,pedido).query(`
 SET TRANSACTION ISOLATION LEVEL READ UNCOMMITTED;SET LOCK_TIMEOUT 1500;SET DEADLOCK_PRIORITY LOW;SET NOCOUNT ON;
 SELECT N.EMPRESA,N.FILIAL,N.PESSOA,N.ENTRADA_SAIDA,N.NOTA_FISCAL,N.SERIE,N.FilialEstoque AS filial_estoque,
   RTRIM(N.NATUREZA) AS natureza,N.MOVIMENTACAO_FISCAL AS cfop,N.VALOR_TOTAL AS valor,
   CONVERT(VARCHAR(23),N.DATA_EMISSAO,126) AS emissao,
   CONVERT(VARCHAR(23),COALESCE(N.DATA_INCLUSAO,N.DATA_EMISSAO),126) AS ocorreu_em,
   N.USUARIO_INCLUSAO AS usuario_decis,N.ROMANEIO AS romaneio,CASE WHEN N.FLAG_CANCELADO='S' THEN 1 ELSE 0 END AS cancelada,
   STUFF((SELECT DISTINCT ','+CONVERT(VARCHAR(12),V.Lote) FROM (
     SELECT LI.Lote FROM dbo.VDNOTAI NI JOIN dbo.VDPVendaLoteItem LI ON LI.Lote=NI.LotePedidoVenda AND LI.Sequencia=NI.SequenciaLotePedidoVenda AND LI.Item=NI.ITEM AND LI.PedidoSequencial=@pedido
      WHERE NI.EMPRESA=N.EMPRESA AND NI.FILIAL=N.FILIAL AND NI.PESSOA=N.PESSOA AND NI.ENTRADA_SAIDA=N.ENTRADA_SAIDA AND NI.NOTA_FISCAL=N.NOTA_FISCAL AND NI.SERIE=N.SERIE
     UNION SELECT LI.Lote FROM dbo.VDORCAMENTOIORIGEM O JOIN dbo.VDPVendaLoteItem LI ON LI.Lote=O.Documento AND LI.Sequencia=O.SequenciaOrigem AND LI.Item=O.Item AND LI.PedidoSequencial=@pedido
      WHERE O.Empresa=N.EMPRESA AND O.Filial=N.FILIAL AND O.Orcamento=N.ROMANEIO AND O.TipoDocumentoOrigem='L'
       AND EXISTS(SELECT 1 FROM dbo.VDNOTAI NI WHERE NI.EMPRESA=N.EMPRESA AND NI.FILIAL=N.FILIAL AND NI.PESSOA=N.PESSOA AND NI.NOTA_FISCAL=N.NOTA_FISCAL AND NI.SERIE=N.SERIE AND NI.ENTRADA_SAIDA=N.ENTRADA_SAIDA AND NI.ITEM=O.Item)
    ) V FOR XML PATH(''),TYPE).value('.','VARCHAR(MAX)'),1,1,'') AS lotes
 INTO #EXP_NOTAS_PEDIDO
 FROM dbo.VDNOTAC N WHERE N.EMPRESA=@empresa AND N.PEDIDO=@pedido;
 SELECT FILIAL AS filial,PESSOA AS pessoa,ENTRADA_SAIDA AS entrada_saida,NOTA_FISCAL AS numero,RTRIM(SERIE) AS serie,natureza,cfop,valor,emissao,ocorreu_em,usuario_decis,romaneio,lotes,cancelada
 FROM #EXP_NOTAS_PEDIDO ORDER BY ocorreu_em,NOTA_FISCAL;
 -- O total pertence ao CT-e completo, inclusive notas de outros pedidos. A chave fiscal evita duplicação.
 SELECT K.EMPRESA,K.FILIAL,K.PESSOA,K.ENTRADA_SAIDA,K.NOTA_FISCAL,K.SERIE,
   SUM(CONVERT(bigint,ISNULL(V.QTDE_VOLUMES,0))) AS volumes
 INTO #EXP_VOLUMES_CTE
 FROM (
  SELECT DISTINCT C.EMPRESA,C.FILIAL,C.PESSOA,C.ENTRADA_SAIDA,C.NOTA_FISCAL,C.SERIE
  FROM #EXP_NOTAS_PEDIDO N JOIN dbo.VDNOTADEVOLUCAO R ON R.EmpresaDevolucao=N.EMPRESA AND R.FilialDevolucao=N.FILIAL AND R.Entrada_SaidaDevolucao=N.ENTRADA_SAIDA AND R.PessoaDevolucao=N.PESSOA AND R.Nota_FiscalDevolucao=N.NOTA_FISCAL AND R.SerieDevolucao=N.SERIE
  JOIN dbo.VDNOTAC C ON C.EMPRESA=R.Empresa AND C.FILIAL=R.Filial AND C.ENTRADA_SAIDA=R.Entrada_Saida AND C.PESSOA=R.Pessoa AND C.NOTA_FISCAL=R.Nota_Fiscal AND C.SERIE=R.Serie
  WHERE N.cancelada=0 AND (N.ENTRADA_SAIDA='S' OR (N.ENTRADA_SAIDA='E' AND N.cfop IN(1201,1202,1410,1411,2201,2202,2410,2411))) AND C.ENTRADA_SAIDA='E' AND C.MOVIMENTACAO_FISCAL IN(1353,2353) AND ISNULL(C.FLAG_CANCELADO,'N')<>'S'
 ) K CROSS APPLY (
  SELECT DISTINCT NF.EMPRESA,NF.FILIAL,NF.PESSOA,NF.ENTRADA_SAIDA,NF.NOTA_FISCAL,NF.SERIE,NF.QTDE_VOLUMES
  FROM dbo.VDNOTADEVOLUCAO R JOIN dbo.VDNOTAC NF ON NF.EMPRESA=R.EmpresaDevolucao AND NF.FILIAL=R.FilialDevolucao AND NF.PESSOA=R.PessoaDevolucao AND NF.ENTRADA_SAIDA=R.Entrada_SaidaDevolucao AND NF.NOTA_FISCAL=R.Nota_FiscalDevolucao AND NF.SERIE=R.SerieDevolucao
  WHERE R.Empresa=K.EMPRESA AND R.Filial=K.FILIAL AND R.Pessoa=K.PESSOA AND R.Entrada_Saida=K.ENTRADA_SAIDA AND R.Nota_Fiscal=K.NOTA_FISCAL AND R.Serie=K.SERIE
   AND ISNULL(NF.FLAG_CANCELADO,'N')<>'S'
 ) V GROUP BY K.EMPRESA,K.FILIAL,K.PESSOA,K.ENTRADA_SAIDA,K.NOTA_FISCAL,K.SERIE;
 SELECT DISTINCT C.FILIAL AS filial,C.NOTA_FISCAL AS numero,RTRIM(C.SERIE) AS serie,C.PESSOA AS pessoa,
   RTRIM(C.NATUREZA) AS natureza,C.MOVIMENTACAO_FISCAL AS cfop,C.VALOR_TOTAL AS valor,VOLUMES.volumes AS volumes,
   CONVERT(VARCHAR(23),C.DATA_EMISSAO,126) AS emissao,CONVERT(VARCHAR(23),COALESCE(C.DATA_INCLUSAO,C.DATA_EMISSAO),126) AS ocorreu_em,
   C.USUARIO_INCLUSAO AS usuario_decis,RTRIM(T.NOME) AS transportadora,
   N.FILIAL AS filial_nota,N.NOTA_FISCAL AS numero_nota,RTRIM(N.SERIE) AS serie_nota,N.lotes,CASE WHEN N.ENTRADA_SAIDA='E' THEN 'RETORNO' ELSE 'SAIDA' END AS sentido
 FROM #EXP_NOTAS_PEDIDO N JOIN dbo.VDNOTADEVOLUCAO REF ON REF.EmpresaDevolucao=N.EMPRESA AND REF.FilialDevolucao=N.FILIAL AND REF.Entrada_SaidaDevolucao=N.ENTRADA_SAIDA AND REF.PessoaDevolucao=N.PESSOA AND REF.Nota_FiscalDevolucao=N.NOTA_FISCAL AND REF.SerieDevolucao=N.SERIE
 JOIN dbo.VDNOTAC C ON C.EMPRESA=REF.Empresa AND C.FILIAL=REF.Filial AND C.ENTRADA_SAIDA=REF.Entrada_Saida AND C.PESSOA=REF.Pessoa AND C.NOTA_FISCAL=REF.Nota_Fiscal AND C.SERIE=REF.Serie
 LEFT JOIN #EXP_VOLUMES_CTE VOLUMES ON VOLUMES.EMPRESA=C.EMPRESA AND VOLUMES.FILIAL=C.FILIAL AND VOLUMES.PESSOA=C.PESSOA AND VOLUMES.ENTRADA_SAIDA=C.ENTRADA_SAIDA AND VOLUMES.NOTA_FISCAL=C.NOTA_FISCAL AND VOLUMES.SERIE=C.SERIE
 LEFT JOIN dbo.CGPESSOA T ON T.PESSOA=C.PESSOA
 WHERE N.cancelada=0 AND (N.ENTRADA_SAIDA='S' OR (N.ENTRADA_SAIDA='E' AND N.cfop IN(1201,1202,1410,1411,2201,2202,2410,2411))) AND C.ENTRADA_SAIDA='E' AND C.MOVIMENTACAO_FISCAL IN(1353,2353) AND ISNULL(C.FLAG_CANCELADO,'N')<>'S';
 SELECT LI.Lote,LI.SequenciaItem AS sequencia,LI.Item AS codigo,CASE WHEN LI.Quantidade>0 THEN LI.Quantidade ELSE MAX(NI.QUANTIDADE) END AS quantidade,N.cancelada,MAX(NI.VALOR_UNITARIO) AS valor_unitario,RTRIM(E.DESCRICAO) AS descricao,MAX(CASE WHEN E.AlturaEmbalado>0 AND E.LarguraEmbalado>0 AND E.ProfundidadeEmbalado>0 THEN CAST(E.AlturaEmbalado AS FLOAT)*E.LarguraEmbalado*E.ProfundidadeEmbalado/1000000000.0 END) AS cubagem_unitaria,LI.FlagSituacao AS estagio
 FROM #EXP_NOTAS_PEDIDO N JOIN dbo.VDNOTAI NI ON NI.EMPRESA=N.EMPRESA AND NI.FILIAL=N.FILIAL AND NI.PESSOA=N.PESSOA AND NI.NOTA_FISCAL=N.NOTA_FISCAL AND NI.SERIE=N.SERIE AND NI.ENTRADA_SAIDA=N.ENTRADA_SAIDA
 JOIN dbo.VDPVendaLoteItem LI ON LI.PedidoSequencial=@pedido AND LI.Item=NI.ITEM AND LI.Quantidade>=0 AND ((LI.Lote=NI.LotePedidoVenda AND LI.Sequencia=NI.SequenciaLotePedidoVenda) OR (NI.LotePedidoVenda IS NULL AND EXISTS(SELECT 1 FROM dbo.VDORCAMENTOIORIGEM O WHERE O.Empresa=N.EMPRESA AND O.Filial=N.FILIAL AND O.Orcamento=N.ROMANEIO AND O.TipoDocumentoOrigem='L' AND O.Documento=LI.Lote AND O.SequenciaOrigem=LI.Sequencia AND O.Item=LI.Item)))
 JOIN dbo.CEITEM E ON E.EMPRESA=N.EMPRESA AND E.ITEM=LI.Item
 WHERE N.ENTRADA_SAIDA='S'
 GROUP BY LI.Lote,LI.SequenciaItem,LI.Item,LI.Quantidade,E.DESCRICAO,LI.FlagSituacao,N.cancelada;
 ;WITH RETORNOS AS (
 SELECT LI.Lote,LI.Sequencia,LI.Quantidade,SUM(O.Quantidade) AS devolvida FROM dbo.VDPVendaLoteItem LI
 JOIN dbo.VDORCAMENTOIORIGEM O ON O.Empresa=@empresa AND O.TipoDocumentoOrigem='L' AND O.Documento=LI.Lote AND O.SequenciaOrigem=LI.Sequencia AND O.Item=LI.Item
 JOIN dbo.VDORCAMENTOC C ON C.EMPRESA=O.Empresa AND C.FILIAL=O.Filial AND C.ORCAMENTO=O.Orcamento AND C.PEDIDO=LI.PedidoSequencial
 WHERE LI.PedidoSequencial=@pedido AND C.INSTRUCAO=2908 AND C.SITUACAO='E' GROUP BY LI.Lote,LI.Sequencia,LI.Quantidade
 ) SELECT R.Lote AS lote,(SELECT SUM(A.Quantidade) FROM dbo.VDPVendaLoteItem A WHERE A.PedidoSequencial=@pedido AND A.Lote=R.Lote) AS quantidade,SUM(R.devolvida) AS devolvida FROM RETORNOS R GROUP BY R.Lote HAVING SUM(R.devolvida)>0;
 SELECT S.SERVICO AS codigo,MAX(RTRIM(COALESCE(NULLIF(S.DESCRICAO,''),C.DESCRICAO))) AS descricao,
 SUM(S.QUANTIDADE) AS quantidade,SUM(S.QUANTIDADE*S.VALOR_UNITARIO) AS valor
 FROM dbo.VDPVENDAC P JOIN dbo.VDPVENDASERVICO S ON S.EMPRESA=P.EMPRESA AND S.FILIAL=P.FILIAL AND S.COLECAO=P.COLECAO AND S.PESSOA=P.PESSOA AND S.PEDIDO=P.PEDIDO
 LEFT JOIN dbo.CESERVICO C ON C.EMPRESA=S.EMPRESA AND C.SERVICO=S.SERVICO
 WHERE P.EMPRESA=@empresa AND P.PEDIDOSEQUENCIAL=@pedido
 GROUP BY S.SERVICO;
 SELECT S.SERVICO AS codigo,SUM(CASE WHEN N.ENTRADA_SAIDA='E' THEN -1 ELSE 1 END*ABS(S.VALOR_TOTAL)) AS valor_faturado
 FROM #EXP_NOTAS_PEDIDO N JOIN dbo.VDNOTAS S ON S.EMPRESA=N.EMPRESA AND S.FILIAL=N.FILIAL AND S.PESSOA=N.PESSOA AND S.ENTRADA_SAIDA=N.ENTRADA_SAIDA AND S.NOTA_FISCAL=N.NOTA_FISCAL AND S.SERIE=N.SERIE
 WHERE N.cancelada=0 AND ((N.ENTRADA_SAIDA='S' AND N.cfop NOT IN(5905,5906,5915,5916,5949,6905,6906,6915,6916,6949)) OR (N.ENTRADA_SAIDA='E' AND N.cfop IN(1201,1202,1410,1411,2201,2202,2410,2411)))
 GROUP BY S.SERVICO;
 SELECT R.FILIAL AS filial,R.PESSOA AS pessoa,R.NOTA_FISCAL AS numero,RTRIM(R.SERIE) AS serie,R.ENTRADA_SAIDA AS entrada_saida,
 X.FilialDevolucao AS origem_filial,X.PessoaDevolucao AS origem_pessoa,X.Nota_FiscalDevolucao AS origem_numero,RTRIM(X.SerieDevolucao) AS origem_serie,X.Entrada_SaidaDevolucao AS origem_entrada_saida
 FROM #EXP_NOTAS_PEDIDO R JOIN dbo.VDNOTADEVOLUCAO X ON X.Empresa=R.EMPRESA AND X.Filial=R.FILIAL AND X.Pessoa=R.PESSOA AND X.Nota_Fiscal=R.NOTA_FISCAL AND X.Serie=R.SERIE AND X.Entrada_Saida=R.ENTRADA_SAIDA;
 SELECT N.FILIAL AS filial,N.PESSOA AS pessoa,N.NOTA_FISCAL AS numero,RTRIM(N.SERIE) AS serie,N.ENTRADA_SAIDA AS entrada_saida,NI.ITEM AS codigo,MAX(RTRIM(ITEM.DESCRICAO)) AS descricao,SUM(NI.QUANTIDADE) AS quantidade
 FROM #EXP_NOTAS_PEDIDO N JOIN dbo.VDNOTAI NI ON NI.EMPRESA=N.EMPRESA AND NI.FILIAL=N.FILIAL AND NI.PESSOA=N.PESSOA AND NI.NOTA_FISCAL=N.NOTA_FISCAL AND NI.SERIE=N.SERIE AND NI.ENTRADA_SAIDA=N.ENTRADA_SAIDA
 LEFT JOIN dbo.CEITEM ITEM ON ITEM.EMPRESA=NI.EMPRESA AND ITEM.ITEM=NI.ITEM
 GROUP BY N.FILIAL,N.PESSOA,N.NOTA_FISCAL,N.SERIE,N.ENTRADA_SAIDA,NI.ITEM;
 SELECT C.FILIAL AS filial,C.ORCAMENTO AS romaneio,C.INSTRUCAO AS instrucao,C.SITUACAO AS situacao,C.STATUS_ESTOQUE AS status_estoque,
 CONVERT(VARCHAR(23),C.DataHoraInclusao,126) AS ocorreu_em,C.UsuarioInclusao AS usuario_decis,I.ITEM AS codigo,MAX(RTRIM(ITEM.DESCRICAO)) AS descricao,SUM(I.QUANTIDADE) AS quantidade
 FROM dbo.VDORCAMENTOC C JOIN dbo.VDORCAMENTOI I ON I.EMPRESA=C.EMPRESA AND I.FILIAL=C.FILIAL AND I.ORCAMENTO=C.ORCAMENTO
 LEFT JOIN dbo.CEITEM ITEM ON ITEM.EMPRESA=I.EMPRESA AND ITEM.ITEM=I.ITEM
 WHERE C.EMPRESA=@empresa AND C.PEDIDO=@pedido AND C.INSTRUCAO IN(2902,2908)
 GROUP BY C.FILIAL,C.ORCAMENTO,C.INSTRUCAO,C.SITUACAO,C.STATUS_ESTOQUE,C.DataHoraInclusao,C.UsuarioInclusao,I.ITEM;
 SELECT D.romaneio,M.FILIAL AS filial,M.ITEM AS codigo,M.TIPO_QTDE AS tipo_estoque,
 SUM(CASE WHEN H.ENTRADA_SAIDA='E' THEN M.QTDE_MOVIMENTO ELSE 0 END) AS entradas,
 SUM(CASE WHEN H.ENTRADA_SAIDA='S' THEN M.QTDE_MOVIMENTO ELSE 0 END) AS saidas,
 CONVERT(VARCHAR(23),MAX(COALESCE(M.DATA_ALTERACAO,M.DATA)),126) AS ultima_movimentacao
 FROM (
  SELECT N.ROMANEIO AS romaneio,N.FILIAL AS filial,N.filial_estoque,I.ITEM
  FROM #EXP_NOTAS_PEDIDO N
  JOIN dbo.VDNOTAI I ON I.EMPRESA=N.EMPRESA AND I.FILIAL=N.FILIAL AND I.PESSOA=N.PESSOA AND I.ENTRADA_SAIDA=N.ENTRADA_SAIDA AND I.NOTA_FISCAL=N.NOTA_FISCAL AND I.SERIE=N.SERIE
  WHERE N.cancelada=0 AND N.ENTRADA_SAIDA='E' AND N.cfop IN(1201,1202,1410,1411,2201,2202,2410,2411)
  UNION
  SELECT C.ORCAMENTO,C.FILIAL,C.FilialEstoque,I.ITEM
  FROM dbo.VDORCAMENTOC C
  JOIN dbo.VDORCAMENTOI I ON I.EMPRESA=C.EMPRESA AND I.FILIAL=C.FILIAL AND I.ORCAMENTO=C.ORCAMENTO
  WHERE C.EMPRESA=@empresa AND C.PEDIDO=@pedido AND C.INSTRUCAO=2908
 ) D
 INNER LOOP JOIN dbo.CEMOVQTDE M ON M.EMPRESA=@empresa AND M.ITEM=D.ITEM AND M.DOCUMENTO=CONVERT(VARCHAR(10),D.romaneio) AND M.FILIAL IN(D.filial,ISNULL(D.filial_estoque,D.filial))
 JOIN dbo.CEHISTQTDE H ON H.EMPRESA=M.EMPRESA AND H.HIST_QTDE=M.HIST_QTDE
 WHERE EXISTS(SELECT 1 FROM #EXP_NOTAS_PEDIDO N WHERE N.ENTRADA_SAIDA='E' AND N.cfop IN(1201,1202,1410,1411,2201,2202,2410,2411))
 GROUP BY D.romaneio,M.FILIAL,M.ITEM,M.TIPO_QTDE;
 DECLARE @empresa_contexto INT=@empresa;SELECT @pedido AS pedido_sequencial INTO #DET_DEV_PEDIDO;
 ${sqlSeriesDevolucao('#DET_DEV_PEDIDO','#DET_DEV_SERIES',true,true)}
 SELECT * FROM #DET_DEV_SERIES ORDER BY ocorreu_em,romaneio,codigo;
 SELECT @pedido AS PedidoSequencial,FILIAL,PESSOA,SERIE,CONVERT(VARCHAR(60),NOTA_FISCAL) AS documento INTO #DET_DOC_ENTREGA FROM #EXP_NOTAS_PEDIDO WHERE ENTRADA_SAIDA='S';
 ${sqlEntregasIntegracaoExpedicao('#DET_DOC_ENTREGA','#DET_ENTREGAS')}
 SELECT PedidoSequencial AS pedido_sequencial,FILIAL AS filial,PESSOA AS pessoa,SERIE AS serie,documento AS numero,CONVERT(VARCHAR(23),confirmado_em,126) AS confirmado_em,usuario_decis,perfil,codigo_integracao,vinculo FROM #DET_ENTREGAS;
 SELECT E.FILIAL AS filial,E.PESSOA AS pessoa,E.SERIE AS serie,E.documento AS numero,NI.ITEM AS codigo,LI.SequenciaItem AS sequencia,LI.Lote AS lote,SUM(NI.QUANTIDADE) AS quantidade
 FROM #DET_ENTREGAS E JOIN dbo.VDNOTAI NI ON NI.EMPRESA=@empresa AND NI.FILIAL=E.FILIAL AND NI.PESSOA=E.PESSOA AND NI.SERIE=E.SERIE AND NI.NOTA_FISCAL=TRY_CAST(E.documento AS BIGINT) AND NI.ENTRADA_SAIDA='S'
 LEFT JOIN dbo.VDPVendaLoteItem LI ON LI.PedidoSequencial=@pedido AND LI.Lote=NI.LotePedidoVenda AND LI.Sequencia=NI.SequenciaLotePedidoVenda AND LI.Item=NI.ITEM
 GROUP BY E.FILIAL,E.PESSOA,E.SERIE,E.documento,NI.ITEM,LI.SequenciaItem,LI.Lote;
 SELECT TOP(1) RTRIM(A.CodigoAuxiliar) AS url
 FROM dbo.VDPVENDAC P JOIN dbo.VDPVendaCodigoAuxiliar A ON A.Empresa=P.EMPRESA AND A.Filial=P.FILIAL AND A.Colecao=P.COLECAO AND A.Pessoa=P.PESSOA AND A.Pedido=P.PEDIDO
 WHERE P.EMPRESA=@empresa AND P.PEDIDOSEQUENCIAL=@pedido AND A.FlagPerfilCodigo=811 AND A.FlagSituacao=1 AND (A.CodigoAuxiliar LIKE 'https://%' OR A.CodigoAuxiliar LIKE 'http://%')
 ORDER BY COALESCE(A.DataHoraAlteracao,A.DataHoraInclusao) DESC,A.Sequencia DESC;
 SELECT LI.Lote AS lote,LI.Item AS codigo,LI.FlagSituacao AS estagio,SUM(LI.Quantidade) AS quantidade
 FROM dbo.VDPVENDAC P
 JOIN dbo.VDPVendaLoteItem LI ON LI.PedidoSequencial=P.PEDIDOSEQUENCIAL
 JOIN dbo.VDPVENDALOTE L ON L.Lote=LI.Lote AND (L.Empresa=P.EMPRESA OR (L.Empresa IS NULL AND P.EMPRESA=1))
 WHERE P.EMPRESA=@empresa AND P.PEDIDOSEQUENCIAL=@pedido AND L.Situacao=1
 AND ${sqlLoteLegadoFisico('LI','L','P.EMPRESA','P.PEDIDOSEQUENCIAL')} AND LI.Quantidade>0
 GROUP BY LI.Lote,LI.Item,LI.FlagSituacao;
 SELECT ${sqlStatusIntegracoesExpedicao} AS integracoes FROM dbo.VDPVENDAC P
 WHERE P.EMPRESA=@empresa AND P.PEDIDOSEQUENCIAL=@pedido;
 SELECT TOP(1) CONVERT(VARCHAR(10),V.ValorData,23) AS data_limite_envio,
  CONVERT(VARCHAR(23),COALESCE(V.DataHoraAlteracao,V.DataHoraInclusao),126) AS atualizado_em
 FROM dbo.GDDocumento D JOIN dbo.GDDocumentoAtributoValor V ON V.Documento=D.Documento
 JOIN dbo.GDDocumentoAtributo A ON A.Atributo=V.Atributo
 WHERE D.ReferenciaDocumento=CONCAT('PV',RIGHT('00000000'+CONVERT(VARCHAR(20),@pedido),8))
  AND D.DataHoraExclusao IS NULL AND A.NomeTecnico='shipping.promisedDispatchTime' AND V.ValorData IS NOT NULL
  AND EXISTS(SELECT 1 FROM dbo.VDPVENDAC P WHERE P.EMPRESA=@empresa AND P.PEDIDOSEQUENCIAL=@pedido)
 ORDER BY COALESCE(V.DataHoraAlteracao,V.DataHoraInclusao,D.DataHoraAlteracao,D.DataHoraInclusao) DESC,V.Sequencia DESC,D.Documento DESC;
 SELECT DISTINCT S.codigo,S.serie FROM #DET_DEV_SERIES S WHERE LEN(S.serie)=13 AND S.serie NOT LIKE '%[^0-9]%'
 AND EXISTS(SELECT 1 FROM dbo.CECODIGOBARRAS B WHERE B.EMPRESA=@empresa AND B.ITEM=S.codigo AND RTRIM(B.CODIGOBARRAS)=S.serie AND (B.FlagTipo=2 OR (B.FlagTipo=3 AND NULLIF(LTRIM(RTRIM(B.Referencia)),'') IS NULL)));
 SELECT I.SEQUENCIA sequencia,I.ITEM codigo,ISNULL(I.QTDE_PEDIDA,0) quantidade_pedida,ISNULL(I.QuantidadeFaturada,0) quantidade_faturada,ISNULL(I.QTDE_ENTREGUE,0) quantidade_entregue
 FROM dbo.VDPVENDAC P JOIN dbo.VDPVENDAI I ON I.EMPRESA=P.EMPRESA AND I.FILIAL=P.FILIAL AND I.COLECAO=P.COLECAO AND I.PESSOA=P.PESSOA AND I.PEDIDO=P.PEDIDO
 WHERE P.EMPRESA=@empresa AND P.PEDIDOSEQUENCIAL=@pedido;
`);
 const sets=r.recordsets as sql.IRecordSet<any>[];
 const descricoes=new Map((sets[8]??[]).map((r:any)=>[String(r.codigo),r.descricao]));
 const eans=new Set((sets[17]??[]).map((r:any)=>String(r.codigo)+':'+r.serie));
 const todasSeries=(sets[10]??[]).map<Record<string,any>>(r=>({...r,descricao:descricoes.get(String(r.codigo)),serie_ean:eans.has(String(r.codigo)+':'+r.serie),quantidade_identificada:eans.has(String(r.codigo)+':'+r.serie)?0:Number(r.quantidade)})).map(anotarMovimentoConferenciaDecis);
 const normalizar=(n:Record<string,any>):Record<string,any>&{lotes:number[]}=>({...n,lotes:String(n.lotes??'').split(',').filter(Boolean).map(Number)});
 const notas:(Record<string,any>&{lotes:number[];venda_futura:boolean})[]=(sets[0]??[]).map(n=>({...normalizar(n),venda_futura:n.entrada_saida==='S'&&!n.cancelada&&[5922,6922].includes(Number(n.cfop))}));
 return {itens_decis:sets[18]??[],integracoes:sets[15]?.[0]?.integracoes??[],data_limite_envio:sets[16]?.[0]?.data_limite_envio??null,status_integracoes:statusIntegracoesExpedicao(sets[15]?.[0]?.integracoes),itens_lotes_serie:sets[14]??[],rastreio:sets[13]?.[0]?.url??null,itens_entregues_integracao:sets[12]??[],entregas_integracao:sets[11]??[],series:todasSeries.filter(r=>r.situacao==='E'&&r.status_estoque==='E'),series_nao_efetivadas:todasSeries.filter(r=>r.situacao!=='E'||r.status_estoque!=='E'),referencias:sets[6]??[],itens_notas:sets[7]??[],romaneios:sets[8]??[],movimentos:sets[9]??[],servicos:sets[4]??[],servicos_faturados:sets[5]??[],devolucoes_lotes:sets[3]??[],itens_fiscais:sets[2]??[],notas,ctes:(sets[1]??[]).map(normalizar),primeira_nota_venda_futura:Boolean(notas.find(n=>n.entrada_saida==='S'&&!n.cancelada)?.venda_futura)};
}
