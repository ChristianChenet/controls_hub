import {ampliarBuscaPedidoEcommerce} from './filtrosAdicionaisExpedicao.js';
import {incluirNotasCanceladasPendentes} from './notasCanceladasPendentes.js';
import {filtrarFretePendenteSql} from './fretePendenteExpedicao.js';
import {aplicarTipoPedidoExpedicao} from './tipoPedidoExpedicao.js';
import sql from 'mssql';
import {abrirDecisIdentificacao} from './identificacaoDecis.js';
import {cfopsEntregaFisica} from './operacaoLoteLegado.js';
import {sqlSeriesDevolucao} from './seriesDevolucaoExpedicao.js';
import {sqlCodigoMarketplaceExpedicao,sqlFiltroMarketplaceExpedicao,sqlFiltroPedidoExpedicao,literalLikeExpedicao} from './filtrosAdicionaisExpedicao.js';

// Devolução fiscal não comprova recebimento físico, nem cancela a reserva do pedido.
export const consultaDevolucaoExpedicao=`SET NOCOUNT ON;
 SELECT P.PEDIDOSEQUENCIAL AS pedido_sequencial,P.PEDIDO AS pedido,P.FILIAL AS filial,
 ${sqlCodigoMarketplaceExpedicao} AS codigo_marketplace,RTRIM(C.NOME) AS cliente,RTRIM(V.NOME) AS vendedor,D.DESCRICAO AS departamento,P.DEPARTAMENTOVENDEDOR AS departamento_id,P.TRANSPORTADORA AS transportadora_id,P.CidadeObra AS cidade,P.UFObra AS uf,
 CONVERT(VARCHAR(10),P.DATA_EMISSAO,23) AS data_pedido
 INTO #DEV_PEDIDOS FROM dbo.VDPVENDAC P
 LEFT JOIN dbo.CGPESSOA C ON C.PESSOA=P.PESSOA LEFT JOIN dbo.CGPESSOA V ON V.PESSOA=P.VENDEDOR LEFT JOIN dbo.CGDEPTO D ON D.EMPRESA=P.EMPRESA AND D.DEPARTAMENTO=P.DEPARTAMENTOVENDEDOR
 WHERE P.EMPRESA=@empresa_contexto AND P.STATUS NOT LIKE 'C%' AND P.DATA_EMISSAO>=CONVERT(DATE,'20250101',112)
 AND ${sqlFiltroPedidoExpedicao} AND ${sqlFiltroMarketplaceExpedicao}
 AND (@filial IS NULL OR P.FILIAL=@filial) AND (@departamento IS NULL OR P.DEPARTAMENTOVENDEDOR=@departamento)
 AND (@filiais='' OR CHARINDEX(','+CONVERT(VARCHAR(12),P.FILIAL)+',',','+@filiais+',')>0)
 AND (@departamentos='' OR CHARINDEX(','+CONVERT(VARCHAR(12),P.DEPARTAMENTOVENDEDOR)+',',','+@departamentos+',')>0)
 AND (@transportadoras='' OR CHARINDEX(','+CONVERT(VARCHAR(12),P.TRANSPORTADORA)+',',','+@transportadoras+',')>0)
 AND (@data_inicial IS NULL OR P.DATA_EMISSAO>=@data_inicial) AND (@data_final IS NULL OR P.DATA_EMISSAO<DATEADD(DAY,1,@data_final))
 AND (@cliente_busca='' OR CONVERT(VARCHAR(20),P.PESSOA)=@cliente_busca OR C.NOME COLLATE Latin1_General_CI_AI LIKE @cliente_like)
 AND (@vendedor_busca='' OR CONVERT(VARCHAR(20),P.VENDEDOR)=@vendedor_busca OR V.NOME COLLATE Latin1_General_CI_AI LIKE @vendedor_like)
 AND EXISTS(SELECT 1 FROM dbo.VDNOTAC R WHERE R.EMPRESA=P.EMPRESA AND R.PEDIDO=P.PEDIDOSEQUENCIAL AND R.ENTRADA_SAIDA='E' AND ISNULL(R.FLAG_CANCELADO,'N')<>'S' AND R.MOVIMENTACAO_FISCAL IN(1201,1202,1410,1411,2201,2202,2410,2411));
 CREATE UNIQUE CLUSTERED INDEX IX_DEV_PEDIDOS ON #DEV_PEDIDOS(pedido_sequencial);
 SELECT P.pedido_sequencial,N.FILIAL,N.PESSOA,N.NOTA_FISCAL,N.SERIE,N.DATA_EMISSAO,NI.ITEM AS codigo,NI.LotePedidoVenda AS lote_explicito,SUM(NI.QUANTIDADE) AS quantidade,MAX(NI.VALOR_UNITARIO) AS valor_unitario
 INTO #DEV_VENDAS FROM #DEV_PEDIDOS P INNER LOOP JOIN dbo.VDNOTAC N ON N.EMPRESA=@empresa_contexto AND N.PEDIDO=P.pedido_sequencial AND N.ENTRADA_SAIDA='S'
 JOIN dbo.VDNOTAI NI ON NI.EMPRESA=N.EMPRESA AND NI.FILIAL=N.FILIAL AND NI.PESSOA=N.PESSOA AND NI.NOTA_FISCAL=N.NOTA_FISCAL AND NI.SERIE=N.SERIE AND NI.ENTRADA_SAIDA=N.ENTRADA_SAIDA
 WHERE ISNULL(N.FLAG_CANCELADO,'N')<>'S' AND N.MOVIMENTACAO_FISCAL IN(${cfopsEntregaFisica})
 GROUP BY P.pedido_sequencial,N.FILIAL,N.PESSOA,N.NOTA_FISCAL,N.SERIE,N.DATA_EMISSAO,NI.ITEM,NI.LotePedidoVenda;
 CREATE INDEX IX_DEV_VENDAS ON #DEV_VENDAS(FILIAL,PESSOA,NOTA_FISCAL,SERIE,codigo);
 SELECT pedido_sequencial,codigo,CASE WHEN COUNT(DISTINCT lote_explicito)=1 THEN MIN(lote_explicito) END AS lote INTO #DEV_LOTES FROM #DEV_VENDAS GROUP BY pedido_sequencial,codigo;
 SELECT DISTINCT N.FILIAL,N.PESSOA,N.NOTA_FISCAL,N.SERIE,N.codigo,RN.EMPRESA AS retorno_empresa,RN.FILIAL AS retorno_filial,RN.PESSOA AS retorno_pessoa,RN.NOTA_FISCAL AS retorno_numero,RN.SERIE AS retorno_serie,COALESCE(RN.DATA_INCLUSAO,RN.DATA_EMISSAO) AS entrou_em
 INTO #DEV_REFERENCIAS FROM #DEV_VENDAS N
 JOIN dbo.VDNOTADEVOLUCAO X ON X.EmpresaDevolucao=@empresa_contexto AND X.FilialDevolucao=N.FILIAL AND X.PessoaDevolucao=N.PESSOA AND X.Entrada_SaidaDevolucao='S' AND X.Nota_FiscalDevolucao=N.NOTA_FISCAL AND X.SerieDevolucao=N.SERIE
 JOIN dbo.VDNOTAC RN ON RN.EMPRESA=X.Empresa AND RN.FILIAL=X.Filial AND RN.PESSOA=X.Pessoa AND RN.ENTRADA_SAIDA=X.Entrada_Saida AND RN.NOTA_FISCAL=X.Nota_Fiscal AND RN.SERIE=X.Serie
 WHERE RN.EMPRESA=@empresa_contexto AND RN.ENTRADA_SAIDA='E' AND ISNULL(RN.FLAG_CANCELADO,'N')<>'S' AND RN.MOVIMENTACAO_FISCAL IN(1201,1202,1410,1411,2201,2202,2410,2411)
 AND NOT EXISTS(SELECT 1 FROM dbo.VDNOTADEVOLUCAO A WHERE A.Empresa=X.Empresa AND A.Filial=X.Filial AND A.Pessoa=X.Pessoa AND A.Entrada_Saida=X.Entrada_Saida AND A.Nota_Fiscal=X.Nota_Fiscal AND A.Serie=X.Serie AND A.Entrada_SaidaDevolucao='S' AND (A.EmpresaDevolucao<>X.EmpresaDevolucao OR A.FilialDevolucao<>X.FilialDevolucao OR A.PessoaDevolucao<>X.PessoaDevolucao OR A.Nota_FiscalDevolucao<>X.Nota_FiscalDevolucao OR A.SerieDevolucao<>X.SerieDevolucao));
 SELECT X.FILIAL,X.PESSOA,X.NOTA_FISCAL,X.SERIE,X.codigo,SUM(RI.QUANTIDADE) AS quantidade,MAX(X.entrou_em) AS entrou_em INTO #DEV_RETORNOS
 FROM #DEV_REFERENCIAS X JOIN dbo.VDNOTAI RI ON RI.EMPRESA=X.retorno_empresa AND RI.FILIAL=X.retorno_filial AND RI.PESSOA=X.retorno_pessoa AND RI.ENTRADA_SAIDA='E' AND RI.NOTA_FISCAL=X.retorno_numero AND RI.SERIE=X.retorno_serie AND RI.ITEM=X.codigo
 GROUP BY X.FILIAL,X.PESSOA,X.NOTA_FISCAL,X.SERIE,X.codigo;
 SELECT N.*,COALESCE(N.lote_explicito,L.lote) AS lote,CASE WHEN R.quantidade>N.quantidade THEN N.quantidade ELSE R.quantidade END AS quantidade_devolvida,R.entrou_em INTO #DEV_NOTAS FROM #DEV_VENDAS N
 LEFT JOIN #DEV_LOTES L ON L.pedido_sequencial=N.pedido_sequencial AND L.codigo=N.codigo
 LEFT JOIN #DEV_RETORNOS R ON R.FILIAL=N.FILIAL AND R.PESSOA=N.PESSOA AND R.NOTA_FISCAL=N.NOTA_FISCAL AND R.SERIE=N.SERIE AND R.codigo=N.codigo;
 ;WITH U AS(SELECT *,ROW_NUMBER() OVER(PARTITION BY pedido_sequencial,codigo,lote ORDER BY DATA_EMISSAO DESC,NOTA_FISCAL DESC) AS ordem FROM #DEV_NOTAS)
 SELECT * INTO #DEV_ITENS FROM U WHERE ordem=1 AND quantidade_devolvida>0 AND (@lote IS NULL OR lote=@lote);
 SELECT DISTINCT pedido_sequencial INTO #DEV_CANDIDATOS FROM #DEV_ITENS;
 ${sqlSeriesDevolucao('#DEV_CANDIDATOS','#DEV_SERIES')}
 ;WITH S AS(SELECT pedido_sequencial,codigo,serie,MAX(lote) AS lote,
 SUM(CASE WHEN instrucao=2902 THEN quantidade ELSE -quantidade END) AS saldo,
 MAX(CASE WHEN instrucao=2902 THEN ocorreu_em END) AS saiu_em,
 MAX(CASE WHEN instrucao=2908 THEN ocorreu_em END) AS retornou_em
 FROM #DEV_SERIES S0 WHERE serie IS NOT NULL AND (instrucao=2902 OR EXISTS(SELECT 1 FROM #DEV_SERIES S1 WHERE S1.pedido_sequencial=S0.pedido_sequencial AND S1.codigo=S0.codigo AND S1.serie=S0.serie AND S1.instrucao=2902 AND S1.ocorreu_em<=S0.ocorreu_em)) GROUP BY pedido_sequencial,codigo,serie),
 Q AS(SELECT pedido_sequencial,codigo,lote,SUM(CASE WHEN saldo>0 THEN saldo ELSE 0 END) AS pendente,COUNT(*) AS series,MAX(retornou_em) AS recebido_em FROM S WHERE saiu_em IS NOT NULL GROUP BY pedido_sequencial,codigo,lote)
 SELECT I.*,E.DESCRICAO,Q.recebido_em,
 CASE WHEN Q.series IS NULL THEN 'IDENTIFICACAO_PENDENTE' WHEN Q.pendente>0 THEN 'AGUARDANDO_RETORNO' WHEN EXISTS(SELECT 1 FROM #DEV_SERIES M WHERE M.pedido_sequencial=I.pedido_sequencial AND M.codigo=I.codigo AND M.serie IS NULL AND M.instrucao=2902 AND (M.lote IS NULL OR M.lote=I.lote)) THEN 'IDENTIFICACAO_PENDENTE' ELSE 'AGUARDANDO_ESTORNO' END AS situacao_retorno,
 CASE WHEN Q.pendente>0 THEN CASE WHEN Q.pendente<I.quantidade_devolvida THEN Q.pendente ELSE I.quantidade_devolvida END ELSE 0 END AS pendente
 INTO #DEV_RESULT_ITENS_BASE FROM #DEV_ITENS I LEFT JOIN dbo.CEITEM E ON E.EMPRESA=@empresa_contexto AND E.ITEM=I.codigo
 OUTER APPLY(SELECT SUM(Q.pendente) AS pendente,SUM(Q.series) AS series,MAX(Q.recebido_em) AS recebido_em FROM Q WHERE Q.pedido_sequencial=I.pedido_sequencial AND Q.codigo=I.codigo AND (Q.lote=I.lote OR Q.lote IS NULL AND (I.lote IS NULL OR EXISTS(SELECT 1 FROM #DEV_LOTES UL WHERE UL.pedido_sequencial=I.pedido_sequencial AND UL.codigo=I.codigo AND UL.lote=I.lote)))) Q;
 SELECT I.* INTO #DEV_RESULT_ITENS FROM #DEV_RESULT_ITENS_BASE I WHERE NOT(I.situacao_retorno='AGUARDANDO_ESTORNO' AND EXISTS(SELECT 1 FROM #DEV_VENDAS N WHERE N.pedido_sequencial=I.pedido_sequencial AND N.codigo=I.codigo AND N.lote_explicito<>I.lote AND N.DATA_EMISSAO>I.entrou_em));
 SELECT P.*,I.lote,CASE WHEN @etapa='DEVOLUCAO' THEN MAX(I.recebido_em) ELSE CONVERT(VARCHAR(23),MAX(I.entrou_em),126) END AS entrou_em,SUM(CASE WHEN @etapa='DEVOLUCAO' THEN I.quantidade_devolvida ELSE I.pendente END) AS quantidade,COUNT(*) AS itens,SUM(I.quantidade_devolvida*I.valor_unitario) AS valor,
 CASE WHEN MAX(CASE WHEN I.situacao_retorno='AGUARDANDO_RETORNO' THEN 1 ELSE 0 END)=1 THEN 'AGUARDANDO RETORNO DA MERCADORIA' WHEN MAX(CASE WHEN I.situacao_retorno='IDENTIFICACAO_PENDENTE' THEN 1 ELSE 0 END)=1 THEN 'CONFERIR RETORNO / IDENTIFICAÇÃO' ELSE 'AGUARDANDO ESTORNO/CANCELAMENTO' END AS etiqueta
 INTO #DEV_RESULTADO_BASE FROM #DEV_RESULT_ITENS I JOIN #DEV_PEDIDOS P ON P.pedido_sequencial=I.pedido_sequencial
 GROUP BY P.pedido_sequencial,P.pedido,P.filial,P.codigo_marketplace,P.cliente,P.vendedor,P.departamento,P.departamento_id,P.transportadora_id,P.cidade,P.uf,P.data_pedido,I.lote;
 DECLARE @doc XML=TRY_CAST(@documentos_hub AS XML),@cot XML=TRY_CAST(@cotacoes_hub AS XML);
 ;WITH PASSOS AS(
 SELECT DISTINCT LI.PedidoSequencial,LI.Lote,CASE WHEN E.estagio IN(0,51,101,151,181,201,211,212,281,291,292) THEN 'EM_APROVACAO' WHEN E.estagio IN(251,261,262) THEN 'EM_FATURAMENTO' WHEN E.estagio IN(301,351,352,401) THEN 'AGUARDANDO_SEPARACAO' WHEN E.estagio=451 THEN 'EM_SEPARACAO' WHEN E.estagio=501 THEN 'SEPARADO' WHEN E.estagio=701 THEN 'ENTREGUE_RETIRADA' END AS etapa
 FROM #DEV_CANDIDATOS P JOIN dbo.VDPVendaLoteItem LI ON LI.PedidoSequencial=P.pedido_sequencial
 LEFT JOIN dbo.VDPVendaLoteHistorico H ON H.Lote=LI.Lote AND H.SequenciaLoteItem=LI.Sequencia CROSS APPLY(SELECT H.FlagEstagioAtual AS estagio UNION SELECT H.FlagEstagioAnterior UNION SELECT LI.FlagSituacao) E WHERE @nao_etapas<>''
 UNION SELECT P.pedido_sequencial,Q.N.value('@lote','INT'),'EM_COTACAO' FROM @cot.nodes('/cotacoes/c') Q(N) JOIN #DEV_PEDIDOS P ON P.pedido=Q.N.value('@pedido','INT') WHERE @nao_etapas<>''
 UNION SELECT N.pedido_sequencial,N.lote,'EM_FATURAMENTO' FROM #DEV_NOTAS N WHERE @nao_etapas<>''
 UNION SELECT N.pedido_sequencial,N.lote,'CTE_EMITIDO' FROM #DEV_NOTAS N JOIN dbo.VDNOTADEVOLUCAO X ON X.EmpresaDevolucao=@empresa_contexto AND X.FilialDevolucao=N.FILIAL AND X.PessoaDevolucao=N.PESSOA AND X.Entrada_SaidaDevolucao='S' AND X.Nota_FiscalDevolucao=N.NOTA_FISCAL AND X.SerieDevolucao=N.SERIE JOIN dbo.VDNOTAC C ON C.EMPRESA=X.Empresa AND C.FILIAL=X.Filial AND C.PESSOA=X.Pessoa AND C.ENTRADA_SAIDA=X.Entrada_Saida AND C.NOTA_FISCAL=X.Nota_Fiscal AND C.SERIE=X.Serie WHERE @nao_etapas<>'' AND C.MOVIMENTACAO_FISCAL IN(1353,2353) AND ISNULL(C.FLAG_CANCELADO,'N')<>'S'
 UNION SELECT N.pedido_sequencial,N.lote,E.etapa FROM #DEV_NOTAS N JOIN @doc.nodes('/documentos/d') H(D) ON H.D.value('@filial','INT')=N.FILIAL AND H.D.value('@numero','VARCHAR(60)')=CONVERT(VARCHAR(60),N.NOTA_FISCAL) AND H.D.value('@serie','VARCHAR(60)')=RTRIM(N.SERIE)
 CROSS APPLY(SELECT 'EM_CARGA' AS etapa WHERE H.D.value('@passou_carga','VARCHAR(5)')='1' UNION ALL SELECT 'AGUARDANDO_MDFE' WHERE H.D.value('@passou_mdfe','VARCHAR(5)')='1' UNION ALL SELECT 'MDFE_EMITIDO' WHERE H.D.value('@passou_mdfe_emitido','VARCHAR(5)')='1' UNION ALL SELECT 'EM_EDI' WHERE H.D.value('@passou_edi','VARCHAR(5)')='1') E WHERE @nao_etapas<>''
 ) SELECT DISTINCT PedidoSequencial,Lote,etapa INTO #DEV_PASSAGENS FROM PASSOS WHERE etapa IS NOT NULL OPTION(RECOMPILE);
 SELECT * INTO #DEV_RESULTADO FROM #DEV_RESULTADO_BASE WHERE (@valor_minimo IS NULL OR valor>=@valor_minimo) AND (@valor_maximo IS NULL OR valor<=@valor_maximo)
 AND ((@etapa='DEVOLUCAO' AND etiqueta='AGUARDANDO ESTORNO/CANCELAMENTO' AND entrou_em IS NOT NULL) OR (@etapa='AGUARDANDO_RETORNO' AND etiqueta<>'AGUARDANDO ESTORNO/CANCELAMENTO'))
 AND (@entrada_inicial IS NULL OR entrou_em>=CONVERT(VARCHAR(23),@entrada_inicial,126))
 AND (@entrada_final IS NULL OR entrou_em<CONVERT(VARCHAR(23),DATEADD(DAY,1,@entrada_final),126))
 AND CHARINDEX(','+@etapa+',',','+@nao_etapas+',')=0
 AND (@etapa<>'DEVOLUCAO' OR CHARINDEX(',AGUARDANDO_RETORNO,',','+@nao_etapas+',')=0)
 AND NOT EXISTS(SELECT 1 FROM #DEV_PASSAGENS H WHERE H.PedidoSequencial=#DEV_RESULTADO_BASE.pedido_sequencial AND ISNULL(H.Lote,0)=ISNULL(#DEV_RESULTADO_BASE.lote,0) AND CHARINDEX(','+H.etapa+',',','+@nao_etapas+',')>0);
 SELECT * FROM #DEV_RESULTADO ORDER BY
 CASE WHEN @priorizar_etiqueta=1 THEN etiqueta END,
 CASE WHEN @ordenacao='DATA_ASC' THEN entrou_em END ASC,CASE WHEN @ordenacao='DATA_DESC' THEN entrou_em END DESC,
 CASE WHEN @ordenacao='PEDIDO_ASC' THEN pedido END ASC,CASE WHEN @ordenacao='PEDIDO_DESC' THEN pedido END DESC,
 CASE WHEN @ordenacao='VALOR_ASC' THEN valor END ASC,CASE WHEN @ordenacao='VALOR_DESC' THEN valor END DESC,pedido_sequencial,lote
 OFFSET @deslocamento ROWS FETCH NEXT @limite ROWS ONLY;
 SELECT COUNT(*) AS total,COALESCE(SUM(valor),0) AS valor,COALESCE(SUM(quantidade),0) AS quantidade FROM #DEV_RESULTADO;`;


export function adaptarConsultaDevolucaoExpedicao(consulta:string){
 const trocar=(antes:string,depois:string)=>{if(!consulta.includes(antes))throw new Error('Atualize a consulta de devolução para aplicar a classificação de retorno e cancelamento.');consulta=consulta.replace(antes,depois);};
 trocar('P.FILIAL AS filial,',"P.FILIAL AS filial,CASE WHEN P.STATUS LIKE 'C%' THEN 1 ELSE 0 END AS pedido_cancelado,");
 trocar("AND P.STATUS NOT LIKE 'C%'",'');
 trocar(' AND (@lote IS NULL OR lote=@lote);',';');
 const integral=`
 SELECT P.pedido_sequencial,CASE WHEN EXISTS(SELECT 1 FROM dbo.VDPVENDAC VP JOIN dbo.VDPVENDAI VI
  ON VI.EMPRESA=VP.EMPRESA AND VI.FILIAL=VP.FILIAL AND VI.COLECAO=VP.COLECAO AND VI.PESSOA=VP.PESSOA AND VI.PEDIDO=VP.PEDIDO
  WHERE VP.EMPRESA=@empresa_contexto AND VP.PEDIDOSEQUENCIAL=P.pedido_sequencial AND VI.QTDE_PEDIDA>0)
 AND NOT EXISTS(SELECT VI.ITEM FROM dbo.VDPVENDAC VP JOIN dbo.VDPVENDAI VI
  ON VI.EMPRESA=VP.EMPRESA AND VI.FILIAL=VP.FILIAL AND VI.COLECAO=VP.COLECAO AND VI.PESSOA=VP.PESSOA AND VI.PEDIDO=VP.PEDIDO
  WHERE VP.EMPRESA=@empresa_contexto AND VP.PEDIDOSEQUENCIAL=P.pedido_sequencial
  GROUP BY VI.ITEM HAVING SUM(VI.QTDE_PEDIDA)>COALESCE((SELECT SUM(D.quantidade_devolvida) FROM #DEV_RESULT_ITENS D
   WHERE D.pedido_sequencial=P.pedido_sequencial AND D.codigo=VI.ITEM),0)) THEN 1 ELSE 0 END AS integral
 INTO #DEV_INTEGRAL FROM #DEV_PEDIDOS P;
 `;
 trocar(' SELECT P.*,I.lote,',integral+' SELECT P.*,G.integral AS devolucao_integral,I.lote,');
 trocar("CASE WHEN @etapa='DEVOLUCAO' THEN MAX(I.recebido_em)","CASE WHEN @etapa IN('DEVOLUCAO','AGUARDANDO_CANCELAMENTO_DEVOLUCAO','DEVOLUCAO_TODAS') THEN MAX(I.recebido_em)");
 trocar("SUM(CASE WHEN @etapa='DEVOLUCAO' THEN I.quantidade_devolvida", "SUM(CASE WHEN @etapa IN('DEVOLUCAO','AGUARDANDO_CANCELAMENTO_DEVOLUCAO','DEVOLUCAO_TODAS') THEN I.quantidade_devolvida");
 trocar('JOIN #DEV_PEDIDOS P ON P.pedido_sequencial=I.pedido_sequencial\n GROUP BY', 'JOIN #DEV_PEDIDOS P ON P.pedido_sequencial=I.pedido_sequencial JOIN #DEV_INTEGRAL G ON G.pedido_sequencial=P.pedido_sequencial\n GROUP BY');
 trocar('P.data_pedido,I.lote;', 'P.data_pedido,P.pedido_cancelado,G.integral,I.lote;');
 trocar('ELSE I.pendente END) AS quantidade',"ELSE CASE WHEN I.situacao_retorno='IDENTIFICACAO_PENDENTE' THEN I.quantidade_devolvida ELSE I.pendente END END) AS quantidade");
 trocar(' DECLARE @doc XML=',` ALTER TABLE #DEV_RESULTADO_BASE ADD etapa_devolucao VARCHAR(60);
 UPDATE R SET etapa_devolucao=CASE WHEN R.etiqueta<>'AGUARDANDO ESTORNO/CANCELAMENTO' THEN 'AGUARDANDO_RETORNO'
  WHEN R.devolucao_integral=1 AND R.pedido_cancelado=0 THEN 'AGUARDANDO_CANCELAMENTO_DEVOLUCAO' ELSE 'DEVOLUCAO' END
 FROM #DEV_RESULTADO_BASE R;
 DECLARE @doc XML=`);
 trocar("AND ((@etapa='DEVOLUCAO' AND etiqueta='AGUARDANDO ESTORNO/CANCELAMENTO' AND entrou_em IS NOT NULL) OR (@etapa='AGUARDANDO_RETORNO' AND etiqueta<>'AGUARDANDO ESTORNO/CANCELAMENTO'))",
 "AND (@lote IS NULL OR lote=@lote) AND (@etapa='DEVOLUCAO_TODAS' OR etapa_devolucao=@etapa)");
 return consulta;
}

export async function executarDevolucaoExpedicao(empresa:number,d:Record<string,any>,consulta:string,cotacoesXml='<cotacoes/>',documentosXml='<documentos/>',limite=20){
 consulta=ampliarBuscaPedidoEcommerce(consulta);
 const inicio=Date.now(),a=await abrirDecisIdentificacao(empresa);
 try{
  const req=Object.assign(a.pool.request(),{overrides:{requestTimeout:30000}}).input('empresa_contexto',sql.Int,a.empresa);
  for(const k of ['pedido','lote','filial','departamento'])req.input(k,sql.Int,d[k]??null);
  for(const k of ['data_inicial','data_final','entrada_inicial','entrada_final'])req.input(k,sql.Date,d[k]??null);
  for(const k of ['filiais','departamentos','transportadoras','nao_etapas'])req.input(k,sql.VarChar(1200),d[k]??'');
  for(const k of ['pedido_busca','codigo_marketplace','cliente_busca','vendedor_busca'])req.input(k,sql.NVarChar(120),d[k]??'');
  for(const [k,v] of [['pedido_busca_like',d.pedido_busca],['codigo_marketplace_like',d.codigo_marketplace],['cliente_like',d.cliente_busca],['vendedor_like',d.vendedor_busca]])req.input(k,sql.NVarChar(500),literalLikeExpedicao(v??''));
  req.input('etapa',sql.VarChar(60),d.etapa).input('pedido_observacao',sql.Bit,d.pedido_observacao==='1').input('priorizar_etiqueta',sql.Bit,d.priorizar_etiqueta==='1').input('ordenacao',sql.VarChar(20),d.ordenacao);
  req.input('valor_minimo',sql.Decimal(28,4),d.valor_minimo).input('valor_maximo',sql.Decimal(28,4),d.valor_maximo).input('deslocamento',sql.Int,(d.pagina??0)*20).input('limite',sql.Int,limite);
  req.input('cotacoes_hub',sql.NVarChar(sql.MAX),cotacoesXml).input('documentos_hub',sql.NVarChar(sql.MAX),documentosXml);
  const r=await req.query('SET TRANSACTION ISOLATION LEVEL READ UNCOMMITTED;SET LOCK_TIMEOUT 1500;SET DEADLOCK_PRIORITY LOW;'+filtrarFretePendenteSql(aplicarTipoPedidoExpedicao(incluirNotasCanceladasPendentes(adaptarConsultaDevolucaoExpedicao(consulta)),d.tipo_pedido),d.vinculosFrete,'#DEV_RESULTADO')),tot=(r.recordsets as sql.IRecordSet<any>[])[1]?.[0]??{};
  return {etapa:d.etapa,linhas:r.recordset.map(v=>({...v,id:d.etapa+':' +v.pedido_sequencial+':'+(v.lote??'PEDIDO'),etapa:d.etapa,consulta_pedido:'1',identificacao_lote:v.lote?'Lote '+v.lote:'Pedido sem lote',etiquetas:[v.etapa_devolucao==='DEVOLUCAO'?'DEVOLVIDO':v.etapa_devolucao==='AGUARDANDO_CANCELAMENTO_DEVOLUCAO'?'DEVOLUÇÃO INTEGRAL · AGUARDANDO CANCELAMENTO':v.etiqueta,...(v.pedido_cancelado?['PEDIDO CANCELADO']:[]),...(v.tem_nota_cancelada&&!v.pedido_cancelado&&v.etapa_devolucao!=='DEVOLUCAO'?['NOTA FISCAL CANCELADA','Possível Cancelamento']:[])],cubagem:0,itens_sem_cubagem:v.itens})),total:Number(tot.total??0),valor:Number(tot.valor??0),quantidade:Number(tot.quantidade??0),cubagem:0,itens_sem_cubagem:r.recordset.reduce((s,r)=>s+Number(r.itens),0),consulta_ms:Date.now()-inicio,atualizado_em:new Date().toISOString()};
 }finally{await a.pool.close();}
}
