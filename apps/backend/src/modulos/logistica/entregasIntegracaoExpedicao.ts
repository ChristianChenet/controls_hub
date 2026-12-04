import {cfopsEntregaFisica} from './operacaoLoteLegado.js';
// 831 é a confirmação de entrega. 801/802 são perfis da integração Intelipost.
// O status do pedido inteiro nunca é distribuído entre várias NF-e por suposição.
export function sqlEntregasIntegracaoExpedicao(origem:string,saida:string){const docs=saida+'_DOCS';return `
 SELECT DISTINCT D.PedidoSequencial,D.FILIAL,D.PESSOA,D.SERIE,D.documento INTO ${docs} FROM ${origem} D
 JOIN dbo.VDPVENDAC P ON P.EMPRESA=@empresa_contexto AND P.PEDIDOSEQUENCIAL=D.PedidoSequencial
 WHERE D.SERIE<>'R' AND EXISTS(SELECT 1 FROM dbo.VDPVendaCodigoAuxiliar X WHERE X.Empresa=P.EMPRESA AND X.Filial=P.FILIAL AND X.Colecao=P.COLECAO AND X.Pessoa=P.PESSOA AND X.Pedido=P.PEDIDO AND X.FlagPerfilCodigo IN(801,802) AND X.FlagSituacao=831) OPTION(RECOMPILE);
 CREATE UNIQUE CLUSTERED INDEX IX_ENTREGA_DOCS ON ${docs}(PedidoSequencial,FILIAL,PESSOA,SERIE,documento);

 SELECT DISTINCT D.PedidoSequencial,D.FILIAL,D.PESSOA,D.SERIE,D.documento,
 COALESCE(A.DataHoraAlteracao,A.DataHoraInclusao) AS confirmado_em,
 COALESCE(A.UsuarioAlteracao,A.UsuarioInclusao) AS usuario_decis,
 A.FlagPerfilCodigo AS perfil,A.CodigoAuxiliar AS codigo_integracao,
 CASE WHEN UPPER(LTRIM(RTRIM(A.CodigoAuxiliar)))=CONCAT('PV',P.PEDIDO,'-NF',N.NOTA_FISCAL) THEN 'NOTA_FISCAL' ELSE 'UNICA_NOTA_VALIDA' END AS vinculo
 INTO ${saida} FROM ${docs} D
 JOIN dbo.VDPVENDAC P ON P.EMPRESA=@empresa_contexto AND P.PEDIDOSEQUENCIAL=D.PedidoSequencial
 JOIN dbo.VDNOTAC N ON N.EMPRESA=P.EMPRESA AND N.PEDIDO=P.PEDIDOSEQUENCIAL AND N.FILIAL=D.FILIAL AND N.PESSOA=D.PESSOA AND N.SERIE=D.SERIE AND N.ENTRADA_SAIDA='S' AND N.NOTA_FISCAL=TRY_CAST(D.documento AS BIGINT)
 OUTER APPLY(SELECT COUNT(*) AS notas_validas FROM dbo.VDNOTAC NN WHERE NN.EMPRESA=N.EMPRESA AND NN.PEDIDO=N.PEDIDO AND NN.ENTRADA_SAIDA='S' AND ISNULL(NN.FLAG_CANCELADO,'N')<>'S' AND NN.SERIE<>'R' AND NN.MOVIMENTACAO_FISCAL IN(${cfopsEntregaFisica})) U
 OUTER APPLY(SELECT COUNT(*) AS mesmo_numero FROM dbo.VDNOTAC NN WHERE NN.EMPRESA=N.EMPRESA AND NN.PEDIDO=N.PEDIDO AND NN.ENTRADA_SAIDA='S' AND NN.NOTA_FISCAL=N.NOTA_FISCAL AND ISNULL(NN.FLAG_CANCELADO,'N')<>'S' AND NN.SERIE<>'R' AND NN.MOVIMENTACAO_FISCAL IN(${cfopsEntregaFisica})) UN
 CROSS APPLY(SELECT TOP(1) X.* FROM dbo.VDPVendaCodigoAuxiliar X
 WHERE X.Empresa=P.EMPRESA AND X.Filial=P.FILIAL AND X.Colecao=P.COLECAO AND X.Pessoa=P.PESSOA AND X.Pedido=P.PEDIDO AND X.FlagPerfilCodigo IN(801,802)
 AND ((UN.mesmo_numero=1 AND UPPER(LTRIM(RTRIM(X.CodigoAuxiliar)))=CONCAT('PV',P.PEDIDO,'-NF',N.NOTA_FISCAL))
  OR (U.notas_validas=1 AND UPPER(LTRIM(RTRIM(COALESCE(X.CodigoAuxiliar,'')))) NOT LIKE 'PV%-NF%'))
 ORDER BY CASE WHEN UPPER(LTRIM(RTRIM(X.CodigoAuxiliar)))=CONCAT('PV',P.PEDIDO,'-NF',N.NOTA_FISCAL) THEN 0 ELSE 1 END,
 COALESCE(X.DataHoraAlteracao,X.DataHoraInclusao) DESC,X.Sequencia DESC) A
 WHERE A.FlagSituacao=831 AND D.SERIE<>'R' AND ISNULL(N.FLAG_CANCELADO,'N')<>'S' AND N.MOVIMENTACAO_FISCAL IN(${cfopsEntregaFisica})
 OPTION(RECOMPILE);
 CREATE INDEX IX_ENTREGA_INTEGRACAO ON ${saida}(PedidoSequencial,FILIAL,PESSOA,SERIE,documento);
 `;}

type L=Record<string,any>;
export function aplicarEntregasIntegracaoDetalhe(base:L,documentos:L){
 const itens=base.pedido_completo.itens.map((i:L)=>{
  if(base.devolucao?.ativa)return i;
  const qtd=(documentos.itens_entregues_integracao??[]).filter((x:L)=>Number(x.codigo)===Number(i.codigo)&&(x.sequencia!=null?Number(x.sequencia)===Number(i.sequencia):base.pedido_completo.itens.filter((y:L)=>Number(y.codigo)===Number(i.codigo)).length===1)&&!base.ciclos_fiscais?.some((c:L)=>Number(c.nota.filial)===Number(x.filial)&&Number(c.nota.pessoa)===Number(x.pessoa)&&String(c.nota.numero)===String(x.numero)&&String(c.nota.serie).trim()===String(x.serie).trim()&&c.produtos.some((p:L)=>Number(p.codigo)===Number(x.codigo)&&Number(p.devolvida)>0))).reduce((q:number,x:L)=>q+Number(x.quantidade),0);
  const antes=Number(i.quantidade_entregue),entregue=Math.min(Number(i.quantidade_pedida),Math.max(antes,qtd)),pendente=Math.max(0,Number(i.quantidade_pedida)-entregue);
  return {...i,quantidade_confirmada_integracao:qtd,quantidade_adicional_integracao:entregue-antes,quantidade_entregue:entregue,quantidade_pendente:pendente,entrega_status:entregue>0?pendente>0?'PARCIAL':'ENTREGUE':'PENDENTE'};
 });
 return {...base,pedido_completo:{...base.pedido_completo,itens,resumo:{...base.pedido_completo.resumo,quantidade_entregue:itens.reduce((q:number,i:L)=>q+Number(i.quantidade_entregue),0),quantidade_pendente:itens.reduce((q:number,i:L)=>q+Number(i.quantidade_pendente),0),quantidade_adicional_integracao:itens.reduce((q:number,i:L)=>q+Number(i.quantidade_adicional_integracao??0),0)}}};
}
