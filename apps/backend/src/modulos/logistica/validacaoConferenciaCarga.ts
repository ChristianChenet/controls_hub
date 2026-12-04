import sql from 'mssql';
import {abrirDecisIdentificacao} from './identificacaoDecis.js';

// Conferência registrada no lote 501 pode estar em romaneio A/A antes da efetivação. Não confundir bipagem com baixa de estoque.
// A nota é resolvida pela chave fiscal. Número isolado só é aceito se inequívoco.
export async function validarConferenciaCarga(empresa:number,nota:Record<string,any>){
 const a=await abrirDecisIdentificacao(empresa);
 try{
  const chave=String(nota.chave_acesso??'').replace(/\D/g,'');
  const numero=String(nota.numero??'').trim(),serie=String(nota.serie??'').trim();
  const filial=Number(nota.filial??nota.loja_emitente??nota.codigo_filial??0)||null;
  const r=await a.pool.request().input('empresa',sql.Int,a.empresa).input('numero',sql.Int,Number(numero))
   .input('serie',sql.VarChar(12),serie).input('filial',sql.Int,filial).input('chave',sql.VarChar(44),chave.length===44?chave:null)
   .query(`SET LOCK_TIMEOUT 1500;SET DEADLOCK_PRIORITY LOW;SET NOCOUNT ON;
    SELECT N.* INTO #CARGA_N FROM dbo.VDNOTAC N
    WHERE N.EMPRESA=@empresa AND N.ENTRADA_SAIDA='S' AND N.NOTA_FISCAL=@numero AND RTRIM(N.SERIE)=@serie
      AND (@filial IS NULL OR N.FILIAL=@filial)
      AND (@chave IS NULL OR N.CODIGOACESSO=@chave OR EXISTS(SELECT 1 FROM dbo.VDNOTAELETRONICA E WHERE E.EMPRESA=N.EMPRESA AND E.FILIAL=N.FILIAL AND E.PESSOA=N.PESSOA AND E.ENTRADA_SAIDA=N.ENTRADA_SAIDA AND E.NOTA_FISCAL=N.NOTA_FISCAL AND E.SERIE=N.SERIE AND E.CHAVEACESSO=@chave));
    IF @serie='R' BEGIN
     SELECT C.EMPRESA,C.FILIAL,C.ORCAMENTO AS numero,C.PEDIDO,C.SITUACAO FROM dbo.VDORCAMENTOC C WHERE C.EMPRESA=@empresa AND C.ORCAMENTO=@numero AND (@filial IS NULL OR C.FILIAL=@filial);
     SELECT DISTINCT O.Documento AS lote,O.SequenciaOrigem AS sequencia,O.Item AS codigo,LI.Quantidade AS esperado,ISNULL(M.conferido,0) AS conferido
     FROM dbo.VDORCAMENTOC C JOIN dbo.VDORCAMENTOIORIGEM O ON O.Empresa=C.EMPRESA AND O.Filial=C.FILIAL AND O.Orcamento=C.ORCAMENTO AND O.TipoDocumentoOrigem='L'
     JOIN dbo.VDPVendaLoteItem LI ON LI.Lote=O.Documento AND LI.Sequencia=O.SequenciaOrigem AND LI.Item=O.Item AND LI.PedidoSequencial=C.PEDIDO
     OUTER APPLY(SELECT SUM(CASE WHEN CC.INSTRUCAO=2902 THEN 1 ELSE -1 END*Q.Quantidade) AS conferido
      FROM dbo.VDORCAMENTOIORIGEM Q JOIN dbo.VDORCAMENTOC CC ON CC.EMPRESA=Q.Empresa AND CC.FILIAL=Q.Filial AND CC.ORCAMENTO=Q.Orcamento AND CC.PEDIDO=C.PEDIDO AND CC.INSTRUCAO IN(2902,2908) AND ((CC.SITUACAO='E' AND CC.STATUS_ESTOQUE='E') OR (CC.SITUACAO='A' AND CC.STATUS_ESTOQUE='A' AND (CC.INSTRUCAO=2908 OR LI.FlagSituacao=501)))
      JOIN dbo.VDORCAMENTOI II ON II.EMPRESA=Q.Empresa AND II.FILIAL=Q.Filial AND II.ORCAMENTO=Q.Orcamento AND II.ITEM=Q.Item AND II.SEQUENCIA=Q.Sequencia
      WHERE Q.Empresa=@empresa AND Q.TipoDocumentoOrigem='L' AND Q.Documento=O.Documento AND Q.SequenciaOrigem=O.SequenciaOrigem AND Q.Item=O.Item
      AND (NULLIF(RTRIM(II.NO_SERIE),'') IS NOT NULL OR EXISTS(SELECT 1 FROM dbo.VDOrcamentoINumeroSerie S WHERE S.Empresa=II.EMPRESA AND S.Filial=II.FILIAL AND S.Orcamento=II.ORCAMENTO AND S.Item=II.ITEM AND S.Sequencia=II.SEQUENCIA))) M
     WHERE C.EMPRESA=@empresa AND C.ORCAMENTO=@numero AND (@filial IS NULL OR C.FILIAL=@filial);
    END ELSE BEGIN
     SELECT N.EMPRESA,N.FILIAL,N.NOTA_FISCAL AS numero,N.PEDIDO,N.FLAG_CANCELADO FROM #CARGA_N N;
     SELECT B.*,ISNULL(M.conferido,0) AS conferido FROM (
      SELECT DISTINCT LI.Lote AS lote,LI.Sequencia AS sequencia,LI.Item AS codigo,CAST(LI.Quantidade AS DECIMAL(28,6)) AS esperado,LI.FlagSituacao AS estagio
      FROM #CARGA_N N JOIN dbo.VDNOTAI I ON I.EMPRESA=N.EMPRESA AND I.FILIAL=N.FILIAL AND I.PESSOA=N.PESSOA AND I.NOTA_FISCAL=N.NOTA_FISCAL AND I.SERIE=N.SERIE AND I.ENTRADA_SAIDA=N.ENTRADA_SAIDA
      JOIN dbo.VDPVendaLoteItem LI ON LI.PedidoSequencial=N.PEDIDO AND LI.Item=I.ITEM AND ((LI.Lote=I.LotePedidoVenda AND LI.Sequencia=I.SequenciaLotePedidoVenda) OR EXISTS(SELECT 1 FROM dbo.VDORCAMENTOIORIGEM O WHERE O.Empresa=N.EMPRESA AND O.Filial=N.FILIAL AND O.Orcamento=N.ROMANEIO AND O.Item=I.ITEM AND O.TipoDocumentoOrigem='L' AND O.Documento=LI.Lote AND O.SequenciaOrigem=LI.Sequencia))
     ) B OUTER APPLY(
      SELECT SUM(CASE WHEN C.INSTRUCAO=2902 THEN 1 ELSE -1 END*O.Quantidade) AS conferido
      FROM dbo.VDORCAMENTOIORIGEM O JOIN dbo.VDORCAMENTOC C ON C.EMPRESA=O.Empresa AND C.FILIAL=O.Filial AND C.ORCAMENTO=O.Orcamento AND C.INSTRUCAO IN(2902,2908) AND ((C.SITUACAO='E' AND C.STATUS_ESTOQUE='E') OR (C.SITUACAO='A' AND C.STATUS_ESTOQUE='A' AND (C.INSTRUCAO=2908 OR B.estagio=501)))
      JOIN dbo.VDORCAMENTOI I ON I.EMPRESA=O.Empresa AND I.FILIAL=O.Filial AND I.ORCAMENTO=O.Orcamento AND I.ITEM=O.Item AND I.SEQUENCIA=O.Sequencia
      WHERE O.Empresa=@empresa AND O.TipoDocumentoOrigem='L' AND O.Documento=B.lote AND O.SequenciaOrigem=B.sequencia AND O.Item=B.codigo
       AND (NULLIF(RTRIM(I.NO_SERIE),'') IS NOT NULL OR EXISTS(SELECT 1 FROM dbo.VDOrcamentoINumeroSerie S WHERE S.Empresa=I.EMPRESA AND S.Filial=I.FILIAL AND S.Orcamento=I.ORCAMENTO AND S.Item=I.ITEM AND S.Sequencia=I.SEQUENCIA))
     ) M;
    END`);
  const docs=r.recordsets as unknown as Record<string,any>[][];
  if(docs[0]?.length!==1)throw new Error('Nota NÃO adicionada à Carga. Não foi possível identificar de forma única a nota/romaneio no Decis para validar sua conferência.');
  if(docs[0][0].FLAG_CANCELADO==='S'||docs[0][0].SITUACAO==='C')throw new Error('Nota NÃO adicionada à Carga. O documento está cancelado no Decis.');
  const itens=docs[1]??[],pendentes=itens.filter(i=>Number(i.conferido)+0.000001<Number(i.esperado));
  if(!itens.length||pendentes.length)throw new Error('Nota NÃO adicionada à Carga. A conferência do pedido/lote não está completa. '+(pendentes.length?pendentes.map(i=>`Lote ${i.lote} · Produto ${i.codigo}: ${Number(i.conferido)} de ${Number(i.esperado)} conferidos`).join('; '):'Não há vínculo de lote e conferência suficiente para este documento.')+' Volte à conferência dos equipamentos.');
 }finally{await a.pool.close();}
}
