import sql from 'mssql';
import {abrirDecisIdentificacao} from './identificacaoDecis.js';
import type {PoolClient} from 'pg';
import {banco} from '../../banco/conexao.js';
export const chaveItemSaida=(i:Record<string,any>)=>[i.pedido_sequencial,i.lote,i.sequencia].join(':');
export async function consultarPedidosSaida(empresa:number,pedidos:number[],filial:number,c?:PoolClient){
 if(!pedidos.length||pedidos.length>50||pedidos.some(p=>!Number.isSafeInteger(p)||p<=0))throw new Error('Informe de 1 a 50 pedidos válidos.');
 const a=await abrirDecisIdentificacao(empresa);
 try{
 const r=await a.pool.request().input('empresa',sql.Int,a.empresa).input('pedidos',sql.VarChar(600),pedidos.join(','))
 .query(`SET LOCK_TIMEOUT 1500;SET DEADLOCK_PRIORITY LOW;SET NOCOUNT ON;
 DECLARE @x XML=CAST('<p>'+REPLACE(@pedidos,',','</p><p>')+'</p>' AS XML);
 SELECT V.EMPRESA,V.FILIAL,V.PESSOA,V.PEDIDO,V.PEDIDOSEQUENCIAL INTO #SAIDA_P FROM dbo.VDPVENDAC V WHERE V.EMPRESA=@empresa AND V.STATUS NOT LIKE 'C%' AND V.PEDIDO IN(SELECT X.P.value('.','INT') FROM @x.nodes('/p') X(P));
 SELECT P.PEDIDO AS pedido,P.PEDIDOSEQUENCIAL AS pedido_sequencial,P.FILIAL AS filial_pedido,P.PESSOA,
  LI.Lote AS lote,LI.Sequencia AS sequencia,LI.SequenciaItem AS sequencia_pedido,LI.Item AS codigo,LI.FlagSituacao AS estagio,
  RTRIM(IT.DESCRICAO) AS descricao,RTRIM(E.REFERENCIA) AS modelo,
  CASE WHEN IT.ComposicaoVolume=2 THEN 2 ELSE 1 END AS volumes,
  CAST(LI.Quantidade AS DECIMAL(28,6)) AS quantidade,
  COALESCE(NULLIF(RTRIM(PS.NOME),''),CONVERT(VARCHAR(20),P.PESSOA)) AS cliente,
  STUFF((SELECT DISTINCT ', '+RTRIM(CB.CODIGOBARRAS) FROM dbo.CECODIGOBARRAS CB WHERE CB.EMPRESA=P.EMPRESA AND CB.ITEM=LI.Item AND CB.FlagTipo=2 FOR XML PATH(''),TYPE).value('.','VARCHAR(MAX)'),1,2,'') AS ean
 INTO #SAIDA_BASE FROM #SAIDA_P P JOIN dbo.VDPVendaLoteItem LI ON LI.PedidoSequencial=P.PEDIDOSEQUENCIAL
 JOIN dbo.VDPVENDALOTE L ON L.Lote=LI.Lote JOIN dbo.CEITEM IT ON IT.EMPRESA=P.EMPRESA AND IT.ITEM=LI.Item
 OUTER APPLY(SELECT TOP 1 REFERENCIA FROM dbo.CEESTRUTURA E WHERE E.EMPRESA=IT.EMPRESA AND E.ITEM=IT.ITEM ORDER BY REFERENCIA) E
 LEFT JOIN dbo.CGPESSOA PS ON PS.PESSOA=P.PESSOA
 WHERE LI.Quantidade>0 AND LI.FlagSituacao IN(451,501,551,601,651,701) AND ISNULL(L.FlagOperacao,0)<>1;
 SELECT B.* FROM #SAIDA_BASE B ORDER BY pedido,lote,sequencia;
 SELECT B.pedido_sequencial,B.lote,B.sequencia,O.Item AS codigo,C.FILIAL AS filial,COALESCE(C.FilialEstoque,C.FILIAL) AS filial_estoque,
 C.ORCAMENTO AS romaneio,C.INSTRUCAO AS instrucao,O.Quantidade AS quantidade,
 CONVERT(VARCHAR(23),C.DataHoraInclusao,126) AS ocorreu_em,C.UsuarioInclusao AS usuario_decis,
 COALESCE(NULLIF(RTRIM(U.USUARIO),''),'Operador '+CONVERT(VARCHAR(12),C.UsuarioInclusao)) AS usuario,
 I.NO_SERIE AS numero_serie
 FROM #SAIDA_BASE B JOIN dbo.VDORCAMENTOIORIGEM O ON O.Empresa=@empresa AND O.Documento=B.lote AND O.SequenciaOrigem=B.sequencia AND O.Item=B.codigo AND O.TipoDocumentoOrigem='L'
 JOIN dbo.VDORCAMENTOC C ON C.EMPRESA=O.Empresa AND C.FILIAL=O.Filial AND C.ORCAMENTO=O.Orcamento AND C.PEDIDO=B.pedido_sequencial AND C.INSTRUCAO IN(2902,2908) AND C.SITUACAO='E' AND C.STATUS_ESTOQUE='E'
 JOIN dbo.VDORCAMENTOI I ON I.EMPRESA=O.Empresa AND I.FILIAL=O.Filial AND I.ORCAMENTO=O.Orcamento AND I.ITEM=O.Item AND I.SEQUENCIA=O.Sequencia
 LEFT JOIN dbo.SGUSUARIO U ON U.MATRICULA=C.UsuarioInclusao;
 SELECT FILIAL AS codigo,RTRIM(DESCRICAO) AS descricao FROM dbo.CGFILIAL WHERE EMPRESA=@empresa AND FlagSituacao=1 ORDER BY FILIAL;
 `);
 const sets=r.recordsets as unknown as Record<string,any>[][];
 const destinados=(await (c??banco).query(`SELECT d.*,u.nome AS usuario FROM logistica_saidas_destinos d JOIN usuarios u ON u.id=d.usuario_id WHERE d.empresa_id=$1 AND d.pedido=ANY($2::int[]) AND d.status='PENDENTE'`,[empresa,pedidos])).rows;
 const itens:Record<string,any>[]=(sets[0]??[]).map(i=>{
  const historico=(sets[1]??[]).filter(m=>chaveItemSaida(m)===chaveItemSaida(i));
  const conferido=Math.max(0,historico.reduce((q,m)=>q+(Number(m.instrucao)===2902?1:-1)*Number(m.quantidade),0));
  const destino=destinados.find(d=>chaveItemSaida(d)===chaveItemSaida(i));
  return {...i,conferido,pendente:Number(i.estagio)===451?Math.max(0,Number(i.quantidade)-conferido):0,historico,destino:destino??null,filial_responsavel:destino?Number(destino.filial_destino):filial};
 });
 return {itens,filiais:sets[2]??[],conexao_id:a.conexao,empresa_decis:a.empresa};
 }finally{await a.pool.close();}
}
