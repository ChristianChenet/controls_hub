// 901 é o perfil Empresa Parceira usado pelo Decis e pela integração Amazon.
export const sqlCodigoMarketplaceExpedicao=`(
  SELECT TOP (1) RTRIM(A.CodigoAuxiliar)
  FROM dbo.VDPVendaCodigoAuxiliar A
  WHERE A.empresa=P.EMPRESA AND A.filial=P.FILIAL AND A.colecao=P.COLECAO
    AND A.pessoa=P.PESSOA AND A.pedido=P.PEDIDO
    AND A.FlagPerfilCodigo=901
  ORDER BY A.DataHoraInclusao DESC,A.Sequencia DESC
)`;

export const sqlFiltroMarketplaceExpedicao=`(
  @codigo_marketplace='' OR EXISTS (
    SELECT 1 FROM dbo.VDPVendaCodigoAuxiliar A
    WHERE A.empresa=P.EMPRESA AND A.filial=P.FILIAL AND A.colecao=P.COLECAO
      AND A.pessoa=P.PESSOA AND A.pedido=P.PEDIDO
      AND A.FlagPerfilCodigo=901
      AND A.CodigoAuxiliar LIKE @codigo_marketplace_like
  )
)`;

export const sqlFiltroPedidoExpedicao=`(
  (@pedido IS NULL AND @pedido_busca='') OR P.PEDIDO=@pedido
  OR (@pedido_observacao=1 AND @pedido_busca<>'' AND EXISTS (
    SELECT 1 FROM dbo.VDPVENDAOBS O
    WHERE O.EMPRESA=P.EMPRESA AND O.FILIAL=P.FILIAL AND O.COLECAO=P.COLECAO
      AND O.PESSOA=P.PESSOA AND O.PEDIDO=P.PEDIDO
      AND (CONVERT(NVARCHAR(MAX),O.OBSERVACAO) COLLATE Latin1_General_CI_AI LIKE @pedido_busca_like
        OR CONVERT(NVARCHAR(MAX),O.COMENTARIO) COLLATE Latin1_General_CI_AI LIKE @pedido_busca_like)
  ))
)`;

export const sqlPassagensExpedicao=`
;WITH NATIVAS AS (
  SELECT DISTINCT A.Lote,M.etapa
  FROM #EXP_ALOCACOES A
  LEFT JOIN dbo.VDPVendaLoteHistorico H ON H.Lote=A.Lote AND H.SequenciaLoteItem=A.Sequencia
  CROSS APPLY (SELECT H.FlagEstagioAtual AS estagio UNION SELECT H.FlagEstagioAnterior UNION SELECT A.FlagSituacao) E
  CROSS APPLY (SELECT CASE
    WHEN E.estagio IN(0,51,101,151,181,201,211,212,281,291,292) THEN 'EM_APROVACAO'
    WHEN E.estagio IN(251,261,262) AND (
      NOT EXISTS(SELECT 1 FROM #EXP_HUB Q JOIN #EXP_PEDIDOS P ON P.PEDIDOSEQUENCIAL=A.PedidoSequencial WHERE Q.pedido=P.PEDIDO AND Q.lote=A.Lote)
      OR EXISTS(SELECT 1 FROM #EXP_HUB Q JOIN #EXP_PEDIDOS P ON P.PEDIDOSEQUENCIAL=A.PedidoSequencial WHERE Q.pedido=P.PEDIDO AND Q.lote=A.Lote AND Q.escolhido_em IS NOT NULL)
    ) THEN 'EM_FATURAMENTO'
    WHEN E.estagio IN(301,351,352,401) THEN 'AGUARDANDO_SEPARACAO'
    WHEN E.estagio=451 THEN 'EM_SEPARACAO'
    WHEN E.estagio=501 THEN 'SEPARADO'
    WHEN E.estagio=701 THEN 'ENTREGUE_RETIRADA'
  END AS etapa) M
  WHERE M.etapa IS NOT NULL
), COTACOES AS (
  SELECT DISTINCT A.Lote,'EM_COTACAO' AS etapa
  FROM #EXP_ALOCACOES A JOIN #EXP_PEDIDOS P ON P.PEDIDOSEQUENCIAL=A.PedidoSequencial
  JOIN #EXP_HUB Q ON Q.pedido=P.PEDIDO AND Q.lote=A.Lote
), DOCUMENTOS AS (
  SELECT DISTINCT D.Lote,'EM_FATURAMENTO' AS etapa FROM #EXP_DOC_ITENS D WHERE D.SERIE<>'R'
  UNION SELECT DISTINCT D.Lote,'SEPARADO' FROM #EXP_DOC_ITENS D WHERE D.SERIE='R'
  UNION SELECT Lote,'CTE_EMITIDO' FROM #EXP_CTE_LOTE
  UNION SELECT Lote,etapa FROM #EXP_POSTERIORES
), HUB AS (
  SELECT DISTINCT D.Lote,E.etapa
  FROM #EXP_DOC_ITENS D JOIN #EXP_DOCUMENTOS_HUB H
    ON H.filial=D.FILIAL AND LTRIM(RTRIM(H.serie))=LTRIM(RTRIM(D.SERIE)) AND H.numero=D.documento
  CROSS APPLY (
    SELECT 'EM_CARGA' AS etapa WHERE H.passou_carga='1'
    UNION ALL SELECT 'AGUARDANDO_MDFE' WHERE H.passou_mdfe='1'
    UNION ALL SELECT 'MDFE_EMITIDO' WHERE H.passou_mdfe_emitido='1'
    UNION ALL SELECT 'EM_EDI' WHERE H.passou_edi='1'
  ) E
)
SELECT V.Lote,V.etapa INTO #EXP_PASSAGENS
FROM (
  SELECT Lote,etapa FROM NATIVAS
  UNION ALL SELECT Lote,etapa FROM COTACOES
  UNION ALL SELECT Lote,etapa FROM DOCUMENTOS
  UNION ALL SELECT Lote,etapa FROM HUB
) V
WHERE @nao_etapas<>''
OPTION (RECOMPILE);
CREATE INDEX IX_EXP_PASSAGENS ON #EXP_PASSAGENS(Lote,etapa);
`;

// O escape faz a busca tratar %, _ e [ como conteúdo digitado, não como curingas SQL.
export const literalLikeExpedicao=(s:string)=>'%'+s.replace(/\[/g,'[[]').replace(/%/g,'[%]').replace(/_/g,'[_]')+'%';

// Adaptacao apenas de leitura: preserva a versao das consultas e as replicas existentes.
export function ampliarBuscaPedidoEcommerce(consulta:string){
 const novo=sqlFiltroPedidoExpedicao.replace("  OR (@pedido_observacao=1",`  OR (@pedido_busca<>'' AND EXISTS(SELECT 1 FROM dbo.VDPVendaCodigoAuxiliar A
   WHERE A.Empresa=P.EMPRESA AND A.Filial=P.FILIAL AND A.Colecao=P.COLECAO AND A.Pessoa=P.PESSOA AND A.Pedido=P.PEDIDO
    AND A.FlagPerfilCodigo=901 AND LTRIM(RTRIM(A.CodigoAuxiliar)) COLLATE Latin1_General_CI_AI=@pedido_busca))
  OR (@pedido_observacao=1`);
 return consulta.split(sqlFiltroPedidoExpedicao).join(novo);
}
