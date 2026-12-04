import {ampliarBuscaPedidoEcommerce} from './filtrosAdicionaisExpedicao.js';
import {sqlVinculosMateriaisServico,comporNotasMateriaisServico} from './materiaisServicoExpedicao.js';
import {filtrarFretePendenteSql} from './fretePendenteExpedicao.js';
import {aplicarTipoPedidoExpedicao} from './tipoPedidoExpedicao.js';
import {sqlCodigoMarketplaceExpedicao,sqlFiltroMarketplaceExpedicao,sqlFiltroPedidoExpedicao,sqlPassagensExpedicao} from './filtrosAdicionaisExpedicao.js';
import {literalLikeExpedicao} from './filtrosAdicionaisExpedicao.js';
import sql from 'mssql';
import {banco} from '../../banco/conexao.js';
import {abrirDecisIdentificacao} from './identificacaoDecis.js';

export const consultaServicosExpedicao=`SET NOCOUNT ON;
SELECT P.PEDIDOSEQUENCIAL AS pedido_sequencial,CAST(1 AS BIT) AS tem_servico,P.PEDIDO AS pedido,P.FILIAL AS filial,${sqlCodigoMarketplaceExpedicao} AS codigo_marketplace,
 RTRIM(C.NOME) AS cliente,RTRIM(V.NOME) AS vendedor,D.DESCRICAO AS departamento,P.DEPARTAMENTOVENDEDOR AS departamento_id,P.TRANSPORTADORA AS transportadora_id,P.CidadeObra AS cidade,P.UFObra AS uf,
 CONVERT(VARCHAR(10),P.DATA_EMISSAO,23) AS data_pedido,P.DATA_INCLUSAO AS aberto_em,
 CAST(SP.valor AS DECIMAL(28,2)) AS valor_total_servico,SP.descricoes AS descricao_servicos,
 CONVERT(VARCHAR(10),P.DATA_ENTREGA,23) AS data_encerramento_obra,
 CASE WHEN P.DATA_ENTREGA<CONVERT(DATE,GETDATE()) THEN 1 ELSE 0 END AS obra_encerrada
INTO #EXP_SERV_PEDIDOS
FROM dbo.VDPVENDAC P
CROSS APPLY(SELECT SUM(S.QUANTIDADE*S.VALOR_UNITARIO) AS valor,
 STUFF((SELECT DISTINCT ' / '+RTRIM(COALESCE(NULLIF(S2.DESCRICAO,''),C2.DESCRICAO)) FROM dbo.VDPVENDASERVICO S2 LEFT JOIN dbo.CESERVICO C2 ON C2.EMPRESA=S2.EMPRESA AND C2.SERVICO=S2.SERVICO WHERE S2.EMPRESA=P.EMPRESA AND S2.FILIAL=P.FILIAL AND S2.COLECAO=P.COLECAO AND S2.PESSOA=P.PESSOA AND S2.PEDIDO=P.PEDIDO AND S2.SERVICO<>20 AND RTRIM(COALESCE(NULLIF(S2.DESCRICAO,''),C2.DESCRICAO)) COLLATE Latin1_General_CI_AI NOT LIKE '%FRETE%' FOR XML PATH(''),TYPE).value('.','VARCHAR(MAX)'),1,3,'') AS descricoes
 FROM dbo.VDPVENDASERVICO S LEFT JOIN dbo.CESERVICO CS ON CS.EMPRESA=S.EMPRESA AND CS.SERVICO=S.SERVICO
 WHERE S.EMPRESA=P.EMPRESA AND S.FILIAL=P.FILIAL AND S.COLECAO=P.COLECAO AND S.PESSOA=P.PESSOA AND S.PEDIDO=P.PEDIDO AND S.SERVICO<>20 AND RTRIM(COALESCE(NULLIF(S.DESCRICAO,''),CS.DESCRICAO)) COLLATE Latin1_General_CI_AI NOT LIKE '%FRETE%') SP
LEFT JOIN dbo.CGPESSOA C ON C.PESSOA=P.PESSOA
LEFT JOIN dbo.CGPESSOA V ON V.PESSOA=P.VENDEDOR
LEFT JOIN dbo.CGDEPTO D ON D.EMPRESA=P.EMPRESA AND D.DEPARTAMENTO=P.DEPARTAMENTOVENDEDOR
WHERE P.EMPRESA=@empresa_contexto AND P.DATA_EMISSAO>=CONVERT(DATE,'20250101',112) AND P.STATUS NOT LIKE 'C%' AND P.VALOR_TOTAL_SERVICOS>0 AND SP.valor>0
 AND (@pedido_sequencial IS NULL OR P.PEDIDOSEQUENCIAL=@pedido_sequencial)
 AND ${sqlFiltroPedidoExpedicao}
 AND ${sqlFiltroMarketplaceExpedicao} AND (@filial IS NULL OR P.FILIAL=@filial)
 AND (@transportadoras='' OR CHARINDEX(','+CONVERT(VARCHAR(12),P.TRANSPORTADORA)+',',','+@transportadoras+',')>0)
 AND (@departamento IS NULL OR P.DEPARTAMENTOVENDEDOR=@departamento)
 AND (@filiais='' OR CHARINDEX(','+CONVERT(VARCHAR(12),P.FILIAL)+',',','+@filiais+',')>0)
 AND (@departamentos='' OR CHARINDEX(','+CONVERT(VARCHAR(12),P.DEPARTAMENTOVENDEDOR)+',',','+@departamentos+',')>0)
 AND (@data_inicial IS NULL OR P.DATA_EMISSAO>=@data_inicial) AND (@data_final IS NULL OR P.DATA_EMISSAO<DATEADD(DAY,1,@data_final))
 AND (@cliente_busca='' OR CONVERT(VARCHAR(20),P.PESSOA)=@cliente_busca OR C.NOME COLLATE Latin1_General_CI_AI LIKE '%'+@cliente_busca+'%')
 AND (@vendedor_busca='' OR CONVERT(VARCHAR(20),P.VENDEDOR)=@vendedor_busca OR V.NOME COLLATE Latin1_General_CI_AI LIKE '%'+@vendedor_busca+'%');
CREATE UNIQUE CLUSTERED INDEX IX_EXP_SERV_PEDIDOS ON #EXP_SERV_PEDIDOS(pedido_sequencial);

SELECT P.pedido_sequencial,N.FILIAL AS filial_nota,N.NOTA_FISCAL AS numero_nota,RTRIM(N.SERIE) AS serie_nota,
 CONVERT(VARCHAR(23),COALESCE(N.DATA_INCLUSAO,N.DATA_EMISSAO),126) AS emitido_em,N.USUARIO_INCLUSAO AS usuario_decis,
 CONCAT('NF:',N.ENTRADA_SAIDA,':',N.FILIAL,':',N.PESSOA,':',N.NOTA_FISCAL,':',RTRIM(N.SERIE)) AS documento_servico,
 N.ENTRADA_SAIDA AS entrada_saida,
 CAST(CASE WHEN N.ENTRADA_SAIDA='E' THEN -1 ELSE 1 END * ABS(ISNULL(SN.valor,0)) AS DECIMAL(28,2)) AS valor
INTO #EXP_SERV_NOTAS
FROM #EXP_SERV_PEDIDOS P JOIN dbo.VDNOTAC N ON N.EMPRESA=@empresa_contexto AND N.PEDIDO=P.pedido_sequencial
OUTER APPLY(SELECT SUM(ABS(S.VALOR_TOTAL)) AS valor FROM dbo.VDNOTAS S LEFT JOIN dbo.CESERVICO CS ON CS.EMPRESA=S.EMPRESA AND CS.SERVICO=S.SERVICO WHERE S.EMPRESA=N.EMPRESA AND S.FILIAL=N.FILIAL AND S.ENTRADA_SAIDA=N.ENTRADA_SAIDA AND S.PESSOA=N.PESSOA AND S.NOTA_FISCAL=N.NOTA_FISCAL AND S.SERIE=N.SERIE AND S.SERVICO<>20 AND RTRIM(COALESCE(NULLIF(S.DESCRICAO,''),CS.DESCRICAO)) COLLATE Latin1_General_CI_AI NOT LIKE '%FRETE%') SN
WHERE ISNULL(N.FLAG_CANCELADO,'N')<>'S' AND UPPER(RTRIM(N.SERIE))<>'Y'
 AND ((N.ENTRADA_SAIDA='S' AND N.MOVIMENTACAO_FISCAL IN(5101,5102,5103,5104,5105,5106,5109,5110,5111,5112,5113,5114,5115,5118,5119,5120,5122,5123,5124,5125,5401,5402,5403,5405,5655,5656,6101,6102,6103,6104,6105,6106,6107,6108,6109,6110,6111,6112,6113,6114,6115,6118,6119,6120,6122,6123,6124,6125,6401,6402,6403,6404,6655,6656,5117,6117,5303,5933,6933))
 OR (N.ENTRADA_SAIDA='E' AND (N.MOVIMENTACAO_FISCAL IN(1201,1202,1410,1411,2201,2202,2410,2411) OR (N.MOVIMENTACAO_FISCAL=2949 AND LTRIM(RTRIM(N.NATUREZA))='desfazimento de venda futura'))))
 AND ABS(ISNULL(SN.valor,0))>0;
CREATE INDEX IX_EXP_SERV_NOTAS ON #EXP_SERV_NOTAS(pedido_sequencial);

;WITH TOTAIS AS (
 SELECT P.*,ISNULL(S.valor_emitido,0) AS valor_emitido,
 CASE WHEN P.valor_total_servico>ISNULL(S.valor_emitido,0) THEN P.valor_total_servico-ISNULL(S.valor_emitido,0) ELSE 0 END AS valor_pendente,
 S.ultima_emissao
 FROM #EXP_SERV_PEDIDOS P OUTER APPLY(SELECT SUM(N.valor) AS valor_emitido,MAX(N.emitido_em) AS ultima_emissao FROM #EXP_SERV_NOTAS N WHERE N.pedido_sequencial=P.pedido_sequencial) S
), LINHAS AS (
 SELECT T.*,N.documento_servico,N.numero_nota,N.serie_nota,N.filial_nota,N.usuario_decis,N.entrada_saida,N.emitido_em AS entrou_em,N.valor,'NFSE_EMITIDA' AS etapa,
 CASE WHEN N.entrada_saida='S' AND N.valor<T.valor_total_servico THEN 1 ELSE 0 END AS parcial
 FROM TOTAIS T JOIN #EXP_SERV_NOTAS N ON N.pedido_sequencial=T.pedido_sequencial
 UNION ALL
 SELECT T.*,'PENDENTE',NULL,NULL,NULL,NULL,NULL,COALESCE(T.ultima_emissao,CONVERT(VARCHAR(23),T.aberto_em,126)),T.valor_pendente,'AGUARDANDO_NFSE',CASE WHEN T.valor_emitido>0 THEN 1 ELSE 0 END
 FROM TOTAIS T WHERE T.valor_pendente>0
)
SELECT L.* INTO #EXP_SERV_RESULTADO FROM LINHAS L
WHERE (@etapa IS NULL OR L.etapa=@etapa)
 AND (@nao_etapas='' OR CHARINDEX(','+L.etapa+',',','+@nao_etapas+',')=0)
 AND (@entrada_inicial IS NULL OR L.entrou_em>=CONVERT(VARCHAR(23),@entrada_inicial,126))
 AND (@entrada_final IS NULL OR L.entrou_em<CONVERT(VARCHAR(23),DATEADD(DAY,1,@entrada_final),126))
 AND (@valor_minimo IS NULL OR L.valor>=@valor_minimo) AND (@valor_maximo IS NULL OR L.valor<=@valor_maximo);

SELECT * FROM #EXP_SERV_RESULTADO R ORDER BY
 CASE WHEN @priorizar_etiqueta=1 THEN R.obra_encerrada END DESC,
 CASE WHEN @priorizar_etiqueta=1 THEN R.parcial END DESC,
 CASE WHEN @ordenacao='DATA_ASC' THEN R.entrou_em END ASC,CASE WHEN @ordenacao='DATA_DESC' THEN R.entrou_em END DESC,
 CASE WHEN @ordenacao='VALOR_ASC' THEN R.valor END ASC,CASE WHEN @ordenacao='VALOR_DESC' THEN R.valor END DESC,
 CASE WHEN @ordenacao='PEDIDO_ASC' THEN R.pedido END ASC,CASE WHEN @ordenacao='PEDIDO_DESC' THEN R.pedido END DESC,
 R.pedido_sequencial,R.documento_servico OFFSET @deslocamento ROWS FETCH NEXT @limite ROWS ONLY;
SELECT COUNT(*) AS total,COALESCE(SUM(valor),0) AS valor FROM #EXP_SERV_RESULTADO;`;


export function materiaisNotaServico(n:Record<string,any>){
 const texto=String(n.observacao_nota??'')+'\n'+String(n.descricao_completa??'');
 const moeda=(v:string)=>Number(v.replace(/\./g,'').replace(',','.'));
 const percentual=texto.match(/correspondente\s+a\s+([\d.,]+)\s*%/i);
 const valor=texto.match(/(?:total\s+de\s+materiais|materia(?:is|l))\s*:?\s*R\$\s*(\d[\d.]*,\d{2}|\d+(?:\.\d{2})?)/i);
 const valorMateriais=valor?moeda(valor[1]):null;
 const pct=percentual?moeda(percentual[1]):valorMateriais!==null&&Number(n.valor)>0?valorMateriais/Number(n.valor)*100:null;
 return {valor_materiais:valorMateriais,percentual_materiais:pct!==null&&Number.isFinite(pct)&&pct>=0&&pct<=100?pct:null};
}

function consultaServicoDetalhada(consulta:string){
 // Mantém a versão dos demais snapshots; amplia apenas a origem das notas de serviço.
 return consulta.replace("N.ENTRADA_SAIDA AS entrada_saida,",`N.ENTRADA_SAIDA AS entrada_saida,RTRIM(N.NATUREZA) AS natureza,N.MOVIMENTACAO_FISCAL AS cfop,
 ${sqlVinculosMateriaisServico} AS notas_materiais_json,
 CONVERT(NVARCHAR(MAX),N.OBSERVACAO) AS observacao_nota,CONVERT(NVARCHAR(MAX),N.ComentarioInterno) AS observacao_interna_nota,
 (SELECT CONVERT(NVARCHAR(MAX),S.DescricaoCompleta) AS descricao FROM dbo.VDNOTAS S
 WHERE S.EMPRESA=N.EMPRESA AND S.FILIAL=N.FILIAL AND S.PESSOA=N.PESSOA AND S.NOTA_FISCAL=N.NOTA_FISCAL
 AND S.ENTRADA_SAIDA=N.ENTRADA_SAIDA AND S.SERIE=N.SERIE AND S.SERVICO<>20 FOR JSON PATH) AS descricao_completa,`)
 .replace('N.entrada_saida,N.emitido_em', 'N.entrada_saida,N.natureza,N.cfop,N.notas_materiais_json,N.observacao_nota,N.observacao_interna_nota,N.descricao_completa,N.emitido_em')
 .replace("'PENDENTE',NULL,NULL,NULL,NULL,NULL,COALESCE", "'PENDENTE',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,COALESCE");
}

export async function executarServicosExpedicao(empresa:number,d:Record<string,any>,consulta:string,pedidoSequencial:number|null=null,limite=20){
 consulta=ampliarBuscaPedidoEcommerce(consulta);
 if(d.lote&&!pedidoSequencial)return {etapa:d.etapa,linhas:[],total:0,valor:0,quantidade:0,cubagem:0,itens_sem_cubagem:0,consulta_ms:0,atualizado_em:new Date().toISOString()};
 consulta=consultaServicoDetalhada(consulta);
 const inicio=Date.now(),a=await abrirDecisIdentificacao(empresa);
 try{
  const r=await Object.assign(a.pool.request(),{overrides:{requestTimeout:45000}}).input('empresa_contexto',sql.Int,a.empresa).input('pedido_sequencial',sql.Int,pedidoSequencial)
   .input('codigo_marketplace',sql.NVarChar(120),d.codigo_marketplace??'').input('codigo_marketplace_like',sql.NVarChar(500),literalLikeExpedicao(d.codigo_marketplace??''))
   .input('pedido_busca',sql.NVarChar(120),d.pedido_busca??'').input('pedido_busca_like',sql.NVarChar(500),literalLikeExpedicao(d.pedido_busca??''))
   .input('pedido_observacao',sql.Bit,d.pedido_observacao==='1').input('nao_etapas',sql.VarChar(1200),d.nao_etapas??'')
   .input('etapa',sql.VarChar(60),d.etapa??null).input('pedido',sql.Int,d.pedido??null).input('filial',sql.Int,d.filial??null).input('departamento',sql.Int,d.departamento??null)
   .input('transportadoras',sql.VarChar(1200),d.transportadoras??'').input('filiais',sql.VarChar(1200),d.filiais??'').input('departamentos',sql.VarChar(1200),d.departamentos??'')
   .input('cliente_busca',sql.VarChar(120),d.cliente_busca??'').input('vendedor_busca',sql.VarChar(120),d.vendedor_busca??'')
   .input('data_inicial',sql.Date,d.data_inicial??null).input('data_final',sql.Date,d.data_final??null)
   .input('entrada_inicial',sql.Date,d.entrada_inicial??null).input('entrada_final',sql.Date,d.entrada_final??null)
   .input('valor_minimo',sql.Decimal(28,2),d.valor_minimo??null).input('valor_maximo',sql.Decimal(28,2),d.valor_maximo??null)
   .input('priorizar_etiqueta',sql.Bit,d.priorizar_etiqueta==='1').input('ordenacao',sql.VarChar(20),d.ordenacao??'DATA_ASC')
   .input('deslocamento',sql.Int,(d.pagina??0)*20).input('limite',sql.Int,pedidoSequencial?10000:limite).query('SET TRANSACTION ISOLATION LEVEL READ UNCOMMITTED;SET LOCK_TIMEOUT 1500;SET DEADLOCK_PRIORITY LOW;'+(d.vinculosFrete?filtrarFretePendenteSql(aplicarTipoPedidoExpedicao(consulta,d.tipo_pedido).replace('FROM #EXP_SERV_RESULTADO;','FROM #EXP_SERV_RESULTADO R;'),d.vinculosFrete,'#EXP_SERV_RESULTADO','R',false):aplicarTipoPedidoExpedicao(consulta,d.tipo_pedido)));
  const stats=(r.recordsets as sql.IRecordSet<any>[])[1]?.[0]??{total:0,valor:0};
  const linhas=r.recordset.map(raw=>{const v={...raw};for(const campo of ['observacao_nota','observacao_interna_nota'])if(v[campo])v[campo]=String(v[campo]).replace(/\u0000/g,'');
   v.descricao_completa=v.descricao_completa?JSON.parse(v.descricao_completa).map((s:any)=>s.descricao).filter(Boolean).join('\n').replace(/\u0000/g,''):'';
   Object.assign(v,materiaisNotaServico(v));const composicao=comporNotasMateriaisServico(v);delete v.notas_materiais_json;
   return {...v,...composicao,id:'SERVICO:'+v.pedido_sequencial+':'+v.documento_servico,lote:null,servico:true,
   servico_documento:v.documento_servico,identificacao_lote:v.documento_servico==='PENDENTE'?'Aguardando NFS-e':`${v.entrada_saida==='E'?'Devolução de serviço':'NFS-e'} ${v.numero_nota}/${v.serie_nota}`,
   quantidade:0,itens:1,cubagem:0,itens_sem_cubagem:0,etiquetas:[...(v.parcial?['FAT. PARCIAL']:[]),...(v.entrada_saida==='E'?['DEVOLUÇÃO']:[]),...(v.obra_encerrada&&v.etapa==='AGUARDANDO_NFSE'?['OBRA ENCERRADA']:[])]};});
  return {etapa:d.etapa,linhas,total:Number(stats.total),valor:Number(stats.valor),quantidade:0,cubagem:0,itens_sem_cubagem:0,consulta_ms:Date.now()-inicio,atualizado_em:new Date().toISOString()};
 }finally{await a.pool.close();}
}

export async function detalharServicoExpedicao(empresa:number,base:Record<string,any>,documento:string,consulta:string){
 const r=await executarServicosExpedicao(empresa,{},consulta,Number(base.pedido.pedido_sequencial));
 const atual=r.linhas.find(n=>n.documento_servico===documento);if(!atual)throw new Error('Documento de serviço não encontrado neste pedido.');
 const notas=r.linhas.filter(n=>n.documento_servico!=='PENDENTE');
 const matriculas=[...new Set(notas.map(n=>Number(n.usuario_decis)).filter(n=>Number.isSafeInteger(n)&&n>0))];
 const {rows:usuarios}=await banco.query(`SELECT DISTINCT ON(U.codigo_usuario_decis) U.codigo_usuario_decis,U.nome FROM usuarios U WHERE U.codigo_usuario_decis=ANY($2::INT[]) AND EXISTS(SELECT 1 FROM usuarios_empresas UE WHERE UE.usuario_id=U.id AND UE.empresa_id=$1) ORDER BY U.codigo_usuario_decis,U.ativo DESC,U.excluido,U.id DESC`,[empresa,matriculas]);
 const nomes=new Map<number,string>(usuarios.map(u=>[Number(u.codigo_usuario_decis),u.nome]));
 const faltam=matriculas.filter(m=>!nomes.has(m));if(faltam.length){const a=await abrirDecisIdentificacao(empresa);try{const req=a.pool.request();faltam.forEach((m,i)=>req.input('u'+i,sql.Int,m));const {recordset}=await req.query(`SELECT U.MATRICULA,COALESCE(NULLIF(RTRIM(P.NOME),''),RTRIM(U.USUARIO)) AS nome FROM dbo.SGUSUARIO U LEFT JOIN dbo.CGPESSOA P ON P.PESSOA=U.Pessoa WHERE U.MATRICULA IN(${faltam.map((_,i)=>'@u'+i).join(',')})`);recordset.forEach(u=>nomes.set(Number(u.MATRICULA),u.nome));}finally{await a.pool.close();}}
 return {...base,etapa_atual:documento==='PENDENTE'?'Aguardando NFS-e':'NFS-e emitida',tipo:'SERVICO',servico_documento:documento,identificacao_lote:atual.identificacao_lote,parcial:Boolean(atual.parcial),lotes_relacionados:[],devolucoes:[],
  data_encerramento_obra:atual.data_encerramento_obra,obra_encerrada:Boolean(atual.obra_encerrada),servicos:{valor_total:atual.valor_total_servico,valor_emitido:atual.valor_emitido,valor_pendente:atual.valor_pendente,atual,parcelas:r.linhas},
  resumo_lote:{itens:1,quantidade:0,valor:atual.valor,cubagem:0,itens_sem_cubagem:0},
  historico:notas.map(n=>({descricao:n.entrada_saida==='E'?'Devolução/estorno de serviço':'NFS-e emitida',ocorreu_em:n.entrou_em,usuario:nomes.get(Number(n.usuario_decis))??'Responsável não informado',origem:'DECIS',escopo:'SERVICO',observacao:`${n.identificacao_lote} · Filial ${n.filial_nota}`,valor_servico:n.valor,produtos:[],documentos:[{numero:n.numero_nota,serie:n.serie_nota,filial:n.filial_nota,entrada_saida:n.entrada_saida,tipo:'NFS-e',natureza:n.natureza,cfop:n.cfop,valor:n.valor,emissao:n.entrou_em,percentual_materiais:n.percentual_materiais,valor_materiais:n.valor_materiais,percentual_materiais_efetivos:n.percentual_materiais_efetivos,percentual_complementar:n.percentual_complementar}],observacao_nota:n.observacao_nota,observacao_interna_nota:n.observacao_interna_nota,descricao_completa:n.descricao_completa}))};
}

