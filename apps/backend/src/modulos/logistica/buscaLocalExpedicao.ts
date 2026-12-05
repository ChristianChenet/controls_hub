import {possivelCancelamento} from './sinaisPedidoWorkflow.js';
import {sqlMetricasPedidosWorkflow,camposMetricasPedidosWorkflow} from './metricasPedidosWorkflow.js';
import {limitarRequestDecis} from './limiteConsultaDecis.js';
import {enriquecerTrocasBusca} from './trocasExpedicao.js';
import {sqlStatusIntegracoesExpedicao} from './statusIntegracoesExpedicao.js';
import sql from 'mssql';
import {banco} from '../../banco/conexao.js';
import {abrirDecisIdentificacao} from './identificacaoDecis.js';

export const estruturaFiltrosExpedicao=`
CREATE TABLE IF NOT EXISTS logistica_expedicao_passagens_busca (
 empresa_id bigint NOT NULL,pedido_sequencial bigint NOT NULL,lote bigint NOT NULL,etapa text NOT NULL,
 PRIMARY KEY(empresa_id,pedido_sequencial,lote,etapa)
);
CREATE TABLE IF NOT EXISTS logistica_expedicao_passagens_controle (
 empresa_id bigint PRIMARY KEY,atualizado_em timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS logistica_expedicao_pedidos_busca (
 empresa_id bigint NOT NULL,pedido_sequencial bigint NOT NULL,dados jsonb NOT NULL,
 atualizado_em timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(empresa_id,pedido_sequencial)
);
CREATE TABLE IF NOT EXISTS logistica_expedicao_busca_controle (
 empresa_id bigint PRIMARY KEY,atualizado_em timestamptz NOT NULL
);
`;

export async function sincronizarBuscaExpedicao(empresa:number,pedidosSequenciais?:number[]){
 if(pedidosSequenciais&&(!pedidosSequenciais.length||pedidosSequenciais.length>100||pedidosSequenciais.some(n=>!Number.isSafeInteger(n)||n<=0)))throw new Error('Pedidos inválidos na atualização incremental.');
 const a=await abrirDecisIdentificacao(empresa);
 try{
  const resultado=await limitarRequestDecis(a.pool.request(),20000)
   .input('empresa',sql.Int,a.empresa).input('ids',sql.NVarChar(sql.MAX),pedidosSequenciais?'<p>'+pedidosSequenciais.map(n=>'<i id="'+n+'"/>').join('')+'</p>':null).query(`
    SET TRANSACTION ISOLATION LEVEL READ UNCOMMITTED; SET LOCK_TIMEOUT 1000; SET DEADLOCK_PRIORITY LOW;DECLARE @selecionados XML=CAST(@ids AS XML);
    ;WITH LIMITES AS (
     SELECT GD.ReferenciaDocumento,CONVERT(VARCHAR(10),AV.ValorData,23) AS data_limite_envio,
      ROW_NUMBER() OVER(PARTITION BY GD.ReferenciaDocumento ORDER BY COALESCE(AV.DataHoraAlteracao,AV.DataHoraInclusao,GD.DataHoraAlteracao,GD.DataHoraInclusao) DESC,AV.Sequencia DESC,GD.Documento DESC) AS ordem
     FROM dbo.GDDocumentoAtributo AT JOIN dbo.GDDocumentoAtributoValor AV ON AV.Atributo=AT.Atributo
     JOIN dbo.GDDocumento GD ON GD.Documento=AV.Documento
     WHERE AT.NomeTecnico='shipping.promisedDispatchTime' AND GD.DataHoraExclusao IS NULL AND AV.ValorData IS NOT NULL
    )
    SELECT P.PEDIDOSEQUENCIAL AS pedido_sequencial,P.PEDIDO AS pedido,P.FILIAL AS filial,P.STATUS AS status_pedido,P.VALOR_TOTAL AS valor_pedido,
     CONVERT(VARCHAR(10),P.DATA_EMISSAO,23) AS data_pedido,CONVERT(VARCHAR(23),P.DATA_INCLUSAO,126) AS aberto_em,
     CONVERT(VARCHAR(23),P.DATA_ALTERACAO,126) AS ultima_alteracao_em,P.DEPARTAMENTOVENDEDOR AS departamento_id,D.DESCRICAO AS departamento,
     P.CidadeObra AS cidade,P.UFObra AS uf,P.TRANSPORTADORA AS transportadora_id,
     P.PESSOA AS cliente_codigo,P.VENDEDOR AS vendedor_codigo,
     Limite.data_limite_envio,${camposMetricasPedidosWorkflow},RTRIM(T.NOME) AS transportadora,
     RTRIM(C.NOME) AS cliente,RTRIM(V.NOME) AS vendedor,
     ${sqlStatusIntegracoesExpedicao} AS integracoes,
     COALESCE(CONVERT(NVARCHAR(MAX),O.OBSERVACAO),'') AS observacao,
     COALESCE(CONVERT(NVARCHAR(MAX),O.COMENTARIO),'') AS observacao_interna,
     (SELECT A.CodigoAuxiliar AS codigo FROM dbo.VDPVendaCodigoAuxiliar A
      WHERE A.Empresa=P.EMPRESA AND A.Filial=P.FILIAL AND A.Colecao=P.COLECAO
       AND A.Pessoa=P.PESSOA AND A.Pedido=P.PEDIDO AND A.FlagPerfilCodigo=901 FOR JSON PATH) AS codigos_marketplace,
     CASE WHEN EXISTS(SELECT 1 FROM dbo.CGJURIDICA J JOIN dbo.CGFILIAL F
       ON F.EMPRESA=P.EMPRESA AND F.FILIAL<>P.FILIAL
       AND NULLIF(REPLACE(REPLACE(REPLACE(REPLACE(RTRIM(F.CNPJ),'.',''),'/',''),'-',''),' ',''),'')=
           NULLIF(REPLACE(REPLACE(REPLACE(REPLACE(RTRIM(J.CNPJ),'.',''),'/',''),'-',''),' ',''),'')
       WHERE J.PESSOA=P.PESSOA)
      OR EXISTS(SELECT 1 FROM dbo.VDNOTAC N WHERE N.EMPRESA=P.EMPRESA AND N.PEDIDO=P.PEDIDOSEQUENCIAL
       AND N.ENTRADA_SAIDA='S' AND ISNULL(N.FLAG_CANCELADO,'N')<>'S'
       AND N.MOVIMENTACAO_FISCAL IN(5151,5152,5153,5155,5156,5408,5409,6151,6152,6153,6155,6156,6408,6409))
      THEN 1 ELSE 0 END AS transferencia
    FROM dbo.VDPVENDAC P
    LEFT JOIN dbo.CGPESSOA C ON C.PESSOA=P.PESSOA LEFT JOIN dbo.CGPESSOA V ON V.PESSOA=P.VENDEDOR
    LEFT JOIN dbo.CGDEPTO D ON D.EMPRESA=P.EMPRESA AND D.DEPARTAMENTO=P.DEPARTAMENTOVENDEDOR
    LEFT JOIN dbo.VDPVENDAOBS O ON O.EMPRESA=P.EMPRESA AND O.FILIAL=P.FILIAL AND O.COLECAO=P.COLECAO
     AND O.PESSOA=P.PESSOA AND O.PEDIDO=P.PEDIDO
    LEFT JOIN dbo.CGPESSOA T ON T.PESSOA=P.TRANSPORTADORA
    ${sqlMetricasPedidosWorkflow}
    LEFT JOIN LIMITES Limite ON Limite.ReferenciaDocumento=CONCAT('PV',RIGHT('00000000'+CONVERT(VARCHAR(20),P.PEDIDOSEQUENCIAL),8)) AND Limite.ordem=1
    WHERE P.EMPRESA=@empresa AND P.DATA_EMISSAO>=CONVERT(DATE,'20250101',112) AND (@ids IS NULL OR P.PEDIDOSEQUENCIAL IN(SELECT X.N.value('@id','int') FROM @selecionados.nodes('/p/i') X(N))) 
    OPTION(RECOMPILE,MAXDOP 1);`);
  const conferidas=await lerQuantidadesConferidas(a.pool,a.empresa,pedidosSequenciais);
  const agrupados=new Map<number,Record<string,any>>();
  for(const linha of resultado.recordset){
   const id=Number(linha.pedido_sequencial),antes=agrupados.get(id);
   const codigos=JSON.parse(linha.codigos_marketplace||'[]').map((i:{codigo:string})=>i.codigo);
   agrupados.set(id,{...linha,quantidade_conferida_pedido:conferidas.get(id)??0,integracoes:JSON.parse(linha.integracoes||'[]'),codigos_marketplace:codigos,
    observacao:[antes?.observacao,linha.observacao].filter(Boolean).join('\n'),
    observacao_interna:[antes?.observacao_interna,linha.observacao_interna].filter(Boolean).join('\n')});
  }
  for(const linha of agrupados.values())linha.possivel_cancelamento=possivelCancelamento(linha.observacao,linha.observacao_interna);
  await enriquecerTrocasBusca(a.pool,a.empresa,[...agrupados.values()]);
  const c=await banco.connect();
  try{
   await c.query('BEGIN');
   await c.query("SET LOCAL lock_timeout='2s'; SET LOCAL statement_timeout='20s'");
   await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['busca-workflow-'+empresa]);
   await c.query('CREATE TEMP TABLE exp_busca (id bigint PRIMARY KEY,dados jsonb) ON COMMIT DROP');
   const linhas=[...agrupados.values()];
   for(let inicio=0;inicio<linhas.length;inicio+=300){
    // PostgreSQL não aceita NUL em jsonb. O caractere de controle não participa da busca textual.
    const json=JSON.stringify(linhas.slice(inicio,inicio+300)).replace(/\\u0000/g,'');
    await c.query(`INSERT INTO exp_busca SELECT (D->>'pedido_sequencial')::bigint,D FROM jsonb_array_elements($1::jsonb) D`,[json]);
   }
   await c.query(`
    INSERT INTO logistica_expedicao_pedidos_busca AS B
     SELECT $1,id,dados,clock_timestamp() FROM exp_busca
    ON CONFLICT(empresa_id,pedido_sequencial) DO UPDATE
     SET dados=B.dados||excluded.dados||CASE WHEN NULLIF(B.dados->>'cancelamento_logistica_em','') IS NOT NULL THEN jsonb_build_object('possivel_cancelamento',true) ELSE '{}'::jsonb END,atualizado_em=excluded.atualizado_em
     WHERE B.dados IS DISTINCT FROM (B.dados||excluded.dados||CASE WHEN NULLIF(B.dados->>'cancelamento_logistica_em','') IS NOT NULL THEN jsonb_build_object('possivel_cancelamento',true) ELSE '{}'::jsonb END)
   `,[empresa]);
   await c.query(`DELETE FROM logistica_expedicao_pedidos_busca B WHERE empresa_id=$1
    AND ($2::bigint[] IS NULL OR B.pedido_sequencial=ANY($2)) AND NOT EXISTS(SELECT 1 FROM exp_busca E WHERE E.id=B.pedido_sequencial)`,[empresa,pedidosSequenciais??null]);
   if(!pedidosSequenciais)await c.query(`INSERT INTO logistica_expedicao_busca_controle VALUES($1,clock_timestamp())
    ON CONFLICT(empresa_id) DO UPDATE SET atualizado_em=excluded.atualizado_em`,[empresa]);
   await c.query('COMMIT');
   return {pedidos:linhas.length};
  }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
 }finally{await a.pool.close();}
}

// Renovação leve das observações: evita depender da carga completa de integrações/filtros.
export async function sincronizarObservacoesWorkflow(empresa:number,idsForcados?:number[]){
 const {rows}=await banco.query(`SELECT DISTINCT B.pedido_sequencial FROM logistica_expedicao_pedidos_busca B
 WHERE B.empresa_id=$1 AND (($2::bigint[] IS NOT NULL AND B.pedido_sequencial=ANY($2)) OR ($2::bigint[] IS NULL
 AND COALESCE((B.dados->>'observacoes_workflow_atualizadas_em')::timestamptz,'-infinity')<now()-interval '15 minutes'
 AND EXISTS(SELECT 1 FROM logistica_expedicao_cards C WHERE C.empresa_id=B.empresa_id AND (C.dados->>'pedido_sequencial')::bigint=B.pedido_sequencial AND C.etapa IN('AGUARDANDO_ALOCACAO','EM_APROVACAO','EM_COTACAO','EM_FATURAMENTO','AGUARDANDO_SEPARACAO','EM_SEPARACAO','SEPARADO','EM_CARGA'))))
 ORDER BY B.pedido_sequencial DESC LIMIT 300`,[empresa,idsForcados??null]);
 if(!rows.length)return {pedidos:0};
 const a=await abrirDecisIdentificacao(empresa);try{
 const ids=rows.map(v=>Number(v.pedido_sequencial));
 const r=await limitarRequestDecis(a.pool.request(),12000).input('empresa',sql.Int,a.empresa).input('ids',sql.NVarChar(sql.MAX),'<p>'+ids.map(id=>'<i id="'+id+'"/>').join('')+'</p>').query(`
 SET TRANSACTION ISOLATION LEVEL READ UNCOMMITTED;SET LOCK_TIMEOUT 1000;SET DEADLOCK_PRIORITY LOW;
 DECLARE @x XML=CAST(@ids AS XML);
 SELECT X.N.value('@id','int') id INTO #OBS_IDS FROM @x.nodes('/p/i') X(N);
 CREATE UNIQUE CLUSTERED INDEX IX_OBS_IDS ON #OBS_IDS(id);
 SELECT P.PEDIDOSEQUENCIAL,COALESCE(CONVERT(NVARCHAR(MAX),O.OBSERVACAO),'') observacao,
 COALESCE(CONVERT(NVARCHAR(MAX),O.COMENTARIO),'') observacao_interna,EV.cancelamento_logistica_em,EV.usuario_decis,EV.observacao_evento
 FROM #OBS_IDS X JOIN dbo.VDPVENDAC P ON P.EMPRESA=@empresa AND P.PEDIDOSEQUENCIAL=X.id
 LEFT JOIN dbo.VDPVENDAOBS O ON O.EMPRESA=P.EMPRESA AND O.FILIAL=P.FILIAL AND O.COLECAO=P.COLECAO AND O.PESSOA=P.PESSOA AND O.PEDIDO=P.PEDIDO
 OUTER APPLY(SELECT TOP(1) CONVERT(VARCHAR(23),H.DataHoraInclusao,126) cancelamento_logistica_em,H.UsuarioInclusao usuario_decis,CONVERT(NVARCHAR(MAX),H.OBSERVACAO) observacao_evento FROM dbo.VDPVENDAHISTORICO H WHERE H.EMPRESA=P.EMPRESA AND H.FILIAL=P.FILIAL AND H.COLECAO=P.COLECAO AND H.PESSOA=P.PESSOA AND H.PEDIDO=P.PEDIDO AND H.FlagTipoAlteracao=26 ORDER BY H.DataHoraInclusao DESC,H.Sequencia DESC) EV
 OPTION(RECOMPILE,MAXDOP 1);`);
 const valores=new Map<number,Record<string,any>>();for(const v of r.recordset){const id=Number(v.PEDIDOSEQUENCIAL),anterior=valores.get(id);valores.set(id,{id,cancelamento_logistica_em:v.cancelamento_logistica_em??null,cancelamento_logistica_usuario:v.usuario_decis??null,cancelamento_logistica_comentario:v.observacao_evento??null,observacao:[anterior?.observacao,v.observacao].filter(Boolean).join('\n'),observacao_interna:[anterior?.observacao_interna,v.observacao_interna].filter(Boolean).join('\n')});}
 const instante=new Date().toISOString(),linhas=[...valores.values()].map(v=>({id:v.id,dados:{observacao:v.observacao,observacao_interna:v.observacao_interna,possivel_cancelamento:!!v.cancelamento_logistica_em||possivelCancelamento(v.observacao,v.observacao_interna),cancelamento_logistica_em:v.cancelamento_logistica_em,cancelamento_logistica_usuario:v.cancelamento_logistica_usuario,cancelamento_logistica_comentario:v.cancelamento_logistica_comentario,observacoes_workflow_atualizadas_em:instante}}));
 await banco.query(`UPDATE logistica_expedicao_pedidos_busca B SET dados=B.dados||X.dados FROM jsonb_to_recordset($2::jsonb) X(id bigint,dados jsonb) WHERE B.empresa_id=$1 AND B.pedido_sequencial=X.id`,[empresa,JSON.stringify(linhas).replace(/\\u0000/g,'')]);
 return {pedidos:linhas.length};
 }finally{await a.pool.close();}
}

async function lerQuantidadesConferidas(pool:sql.ConnectionPool,empresa:number,pedidosSequenciais?:number[]){
  const conferencias=await limitarRequestDecis(pool.request(),20000)
   .input('empresa',sql.Int,empresa).input('ids',sql.NVarChar(sql.MAX),pedidosSequenciais?'<p>'+pedidosSequenciais.map(n=>'<i id="'+n+'"/>').join('')+'</p>':null).query(`
    SET TRANSACTION ISOLATION LEVEL READ UNCOMMITTED;SET LOCK_TIMEOUT 1000;SET DEADLOCK_PRIORITY LOW;
    DECLARE @x XML=CAST(@ids AS XML);
    SELECT C.PEDIDO pedido_sequencial,I.ITEM codigo,SUM(CASE WHEN C.INSTRUCAO=2908 THEN -ABS(CAST(I.QUANTIDADE AS FLOAT)) ELSE ABS(CAST(I.QUANTIDADE AS FLOAT)) END) quantidade
    FROM dbo.VDORCAMENTOC C JOIN dbo.VDORCAMENTOI I ON I.EMPRESA=C.EMPRESA AND I.FILIAL=C.FILIAL AND I.ORCAMENTO=C.ORCAMENTO
    JOIN dbo.VDPVENDAC P ON P.EMPRESA=C.EMPRESA AND P.PEDIDOSEQUENCIAL=C.PEDIDO
    WHERE C.EMPRESA=@empresa AND C.INSTRUCAO IN(2902,2908) AND C.SITUACAO='E' AND C.STATUS_ESTOQUE='E' AND P.DATA_EMISSAO>='20250101'
      AND (@ids IS NULL OR P.PEDIDOSEQUENCIAL IN(SELECT X.N.value('@id','int') FROM @x.nodes('/p/i') X(N)))
      AND EXISTS(SELECT 1 FROM dbo.VDPVENDAI PI WHERE PI.EMPRESA=P.EMPRESA AND PI.FILIAL=P.FILIAL AND PI.COLECAO=P.COLECAO AND PI.PESSOA=P.PESSOA AND PI.PEDIDO=P.PEDIDO AND PI.ITEM=I.ITEM AND PI.QTDE_PEDIDA>0)
    GROUP BY C.PEDIDO,I.ITEM OPTION(RECOMPILE,MAXDOP 1);`);
  const conferidas=new Map<number,number>();for(const c of conferencias.recordset){const id=Number(c.pedido_sequencial);conferidas.set(id,(conferidas.get(id)??0)+Math.max(0,Number(c.quantidade)));}
 return conferidas;
}

const indicadoresRecentes=new Map<number,number>(),indicadoresEmAndamento=new Map<number,Promise<{pedidos:number}>>();
export function sincronizarIndicadoresPedidosExpedicao(empresa:number,forcar=false):Promise<{pedidos:number}>{
 const atual=indicadoresEmAndamento.get(empresa);if(atual)return atual;
 if(!forcar&&(indicadoresRecentes.get(empresa)??0)>Date.now())return Promise.resolve({pedidos:0});
 const trabalho=carregarIndicadoresPedidosExpedicao(empresa).then(r=>{indicadoresRecentes.set(empresa,Date.now()+15*60000);return r;}).finally(()=>indicadoresEmAndamento.delete(empresa));
 indicadoresEmAndamento.set(empresa,trabalho);return trabalho;
}
async function carregarIndicadoresPedidosExpedicao(empresa:number){
 const a=await abrirDecisIdentificacao(empresa);try{
  const r=await limitarRequestDecis(a.pool.request(),20000).input('empresa',sql.Int,a.empresa).query(`
   SET TRANSACTION ISOLATION LEVEL READ UNCOMMITTED;SET LOCK_TIMEOUT 1000;SET DEADLOCK_PRIORITY LOW;
   SELECT P.PEDIDOSEQUENCIAL pedido_sequencial,P.STATUS status_pedido,SUM(CAST(ISNULL(I.QuantidadeFaturada,0) AS FLOAT)) quantidade_faturada_pedido
   FROM dbo.VDPVENDAC P LEFT JOIN dbo.VDPVENDAI I ON I.EMPRESA=P.EMPRESA AND I.FILIAL=P.FILIAL AND I.COLECAO=P.COLECAO AND I.PESSOA=P.PESSOA AND I.PEDIDO=P.PEDIDO
   WHERE P.EMPRESA=@empresa AND P.DATA_EMISSAO>='20250101'
   GROUP BY P.PEDIDOSEQUENCIAL,P.STATUS OPTION(RECOMPILE,MAXDOP 1);`);
  const conferidas=await lerQuantidadesConferidas(a.pool,a.empresa),instante=new Date().toISOString();
  const linhas=r.recordset.map(v=>({id:Number(v.pedido_sequencial),dados:{status_pedido:v.status_pedido,quantidade_faturada_pedido:Number(v.quantidade_faturada_pedido??0),quantidade_conferida_pedido:conferidas.get(Number(v.pedido_sequencial))??0,indicadores_decis_atualizados_em:instante}}));
  const c=await banco.connect();try{await c.query('BEGIN');await c.query("SET LOCAL lock_timeout='2s';SET LOCAL statement_timeout='20s'");await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['busca-workflow-'+empresa]);
   for(let i=0;i<linhas.length;i+=500)await c.query(`UPDATE logistica_expedicao_pedidos_busca B SET dados=B.dados||X.dados FROM jsonb_to_recordset($2::jsonb) X(id bigint,dados jsonb) WHERE B.empresa_id=$1 AND B.pedido_sequencial=X.id AND (B.dados->'status_pedido' IS DISTINCT FROM X.dados->'status_pedido' OR B.dados->'quantidade_faturada_pedido' IS DISTINCT FROM X.dados->'quantidade_faturada_pedido' OR B.dados->'quantidade_conferida_pedido' IS DISTINCT FROM X.dados->'quantidade_conferida_pedido')`,[empresa,JSON.stringify(linhas.slice(i,i+500))]);
   await c.query('COMMIT');
  }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
  return {pedidos:linhas.length};
 }finally{await a.pool.close();}
}
