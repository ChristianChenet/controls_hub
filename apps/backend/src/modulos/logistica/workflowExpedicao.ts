import {aplicarSituacaoComercialDetalhe} from './situacaoComercialPedido.js';
import {incluirEventosCancelamentoWorkflow} from './eventosCancelamentoWorkflow.js';
import {etapasAlertaCancelamento,possivelCancelamento} from './sinaisPedidoWorkflow.js';
import {corrigirEstagioRemessaVendaFutura} from './estagioRemessaVendaFutura.js';
import {lerIdentificacoesAceitas,aplicarIdentificacoesAceitas} from './identificacoesConferencia.js';
import {apurarConferenciaPedido} from './conferenciaPedido.js';
import {produtosSemSerie} from './excecoesSerie.js';
import {sincronizarBuscaExpedicao} from './buscaLocalExpedicao.js';
import {enriquecerPrioridades} from './prioridadesSeparacao.js';
import {saldoPorPosicao,produtosAlteradosFluxo} from './posicoesFluxo.js';
import {completarDetalheRetorno} from './detalheRetornoObjetivo.js';
import {limitarRequestDecis} from './limiteConsultaDecis.js';
import {sincronizarDivergenciasEstoque,enriquecerDivergenciasDetalhe,nomesDivergencias} from './divergenciasEstoqueExpedicao.js';
import {enriquecerDetalheTroca} from './trocasExpedicao.js';
import {statusIntegracoesDasNotas,enriquecerStatusCardsExpedicao,etiquetasCardExpedicao,opcoesEtiquetasIntegracoes,etiquetasIntegracaoSelecionadas} from './statusIntegracoesExpedicao.js';
import {filtrarFretePendenteSql,marcarFretePendente,pendenciasFreteExpedicao,type PendenciaFrete} from './fretePendenteExpedicao.js';
import {aplicarTipoPedidoExpedicao} from './tipoPedidoExpedicao.js';
import {colunaSeparacaoWorkflow} from './consultaSeparacao.js';
import {aplicarEntregasIntegracaoDetalhe} from './entregasIntegracaoExpedicao.js';
import {resumirOperacoesHubExpedicao} from './operacoesHubPedidoExpedicao.js';
import {consultaDevolucaoExpedicao,executarDevolucaoExpedicao} from './devolucaoExpedicao.js';
import {aplicarCiclosPedido} from './ciclosPedidoExpedicao.js';
import {estadoRegularizacoesPainel,regularizacoesPainelExpedicao,regularizacoesFluxo,xmlRegularizacoesFluxo,invalidarRegularizacoesFluxo,aplicarRegularizacaoDetalhe} from './regularizacaoFluxo.js';
import {cacheConsultaSeparacao} from './cacheConsultaSeparacao.js';
import {gravarReplicaExpedicao,lerReplicaExpedicao,lerPedidosReplicaExpedicao,lerDetalheReplica,gravarDetalheReplica} from './replicaExpedicao.js';
import {comVagaLeituraExpedicao,comVagaManutencaoExpedicao} from './filaLeiturasExpedicao.js';
import {documentosPedidoExpedicao} from './documentosPedidoExpedicao.js';
import {historicoSeparacaoWorkflow} from './historicoSeparacao.js';
import {literalLikeExpedicao,ampliarBuscaPedidoEcommerce} from './filtrosAdicionaisExpedicao.js';
import {consultaServicosExpedicao,executarServicosExpedicao,detalharServicoExpedicao} from './servicosExpedicao.js';
import {consultaDocumentosHubExpedicao,xmlDocumentosExpedicao} from './fatosHubExpedicao.js';
import sql from 'mssql';
import {createHash,randomUUID} from 'node:crypto';
import {z} from 'zod';
import {banco} from '../../banco/conexao.js';
import {abrirDecisIdentificacao} from './identificacaoDecis.js';
import {validarSqlEstoque} from './sqlEstoque.js';
import {etapasExpedicao} from './etapasExpedicao.js';
import {consultaDecisExpedicao,consultaHubExpedicao} from './consultasExpedicao.js';
import {consultaDetalheExpedicao,consultaHistoricoHubExpedicao} from './historicoExpedicaoSql.js';
import {agruparHistoricoExpedicao} from './agruparHistoricoExpedicao.js';

const padroes={decis:consultaDecisExpedicao,hub:consultaHubExpedicao,detalhe:consultaDetalheExpedicao,historico_hub:consultaHistoricoHubExpedicao,operacao_hub:consultaDocumentosHubExpedicao,servicos_decis:consultaServicosExpedicao,devolucoes_decis:consultaDevolucaoExpedicao};
type Consultas=typeof padroes;
const chave='SQL_WORKFLOW_EXPEDICAO';
const versaoPadrao=createHash('sha256').update(JSON.stringify(padroes)).digest('hex');
const nulo=(v:unknown)=>v===''||v===undefined?null:v;
const numero=z.preprocess(nulo,z.coerce.number().int().positive().max(2147483647).nullable().default(null));
const data=z.preprocess(nulo,z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().default(null));
const listaCodigos=z.string().max(1200).default('').refine(v=>!v||v.split(',').length<=100&&v.split(',').every(x=>/^[1-9]\d{0,9}$/.test(x)&&Number(x)<=2147483647),'Seleção inválida.');
const valor=z.preprocess(nulo,z.coerce.number().finite().min(0).max(999999999999).nullable().default(null));
const filtros=z.object({
 intelipost_etiquetas:z.string().max(500).default('').refine(v=>!v||v.split(',').every(c=>opcoesEtiquetasIntegracoes.intelipost.some(o=>o.codigo===c)),'Etiquetas Intelipost inválidas.'),
 anymarket_etiquetas:z.string().max(500).default('').refine(v=>!v||v.split(',').every(c=>opcoesEtiquetasIntegracoes.anymarket.some(o=>o.codigo===c)),'Etiquetas Any inválidas.'),
 sem_transportadora:z.enum(['0','1']).default('0'),
 tipo_pedido:z.enum(['AMBOS','TRANSFERENCIAS','CLIENTES']).default('AMBOS'),
 codigo_marketplace:z.string().trim().max(120).default(''),pedido_busca:z.string().trim().max(120).default(''),pedido_observacao:z.enum(['0','1']).default('0'),
 nao_etapas:z.string().max(1200).default('').refine(v=>!v||v.split(',').length<=etapasExpedicao.length&&v.split(',').every(x=>etapasExpedicao.some(e=>e.codigo===x&&e.integrada)),'Etapas inválidas.'),
 transportadoras:listaCodigos,departamentos:listaCodigos,filiais:listaCodigos,valor_minimo:valor,valor_maximo:valor,priorizar_etiqueta:z.enum(['0','1']).default('0'),
 divergencias_estoque:z.string().max(180).default('').refine(v=>!v||v.split(',').every(c=>Object.hasOwn(nomesDivergencias,c)),'Pendências inválidas.'),
 etapa:z.string(),data_inicial:data,data_final:data,entrada_inicial:data,entrada_final:data,finalizacao_inicial:data,finalizacao_final:data,limite_expedicao_inicial:data,limite_expedicao_final:data,conferencia_inicial:data,conferencia_final:data,
 departamento:numero,pedido:numero,lote:numero,filial:numero,
 cliente_busca:z.string().trim().max(120).default(''),vendedor_busca:z.string().trim().max(120).default(''),
 ordenacao:z.enum(['DATA_ASC','DATA_DESC','PEDIDO_ASC','PEDIDO_DESC','VALOR_ASC','VALOR_DESC']).default('DATA_ASC'),
 etiquetas_card:z.string().max(4000).default('[]').refine(v=>{try{const a=JSON.parse(v);return Array.isArray(a)&&a.length<=50&&a.every(x=>typeof x==='string'&&x.length<=160);}catch{return false;}},'Etiquetas inválidas.'),
 etiquetas:z.string().max(60).default('').refine(v=>!v||v.split(',').every(x=>['COMERCIAL','FINANCEIRO','ESTOQUE'].includes(x)),'Etiqueta inválida.'),
 pagina:z.coerce.number().int().min(0).max(10000).default(0),
}).refine(d=>!d.data_inicial||!d.data_final||d.data_inicial<=d.data_final,'O período do pedido está invertido.')
 .refine(d=>d.valor_minimo===null||d.valor_maximo===null||d.valor_minimo<=d.valor_maximo,'O intervalo de valor está invertido.')
 .refine(d=>!d.finalizacao_inicial||!d.finalizacao_final||d.finalizacao_inicial<=d.finalizacao_final,'O período de finalização está invertido.')
 .refine(d=>!d.limite_expedicao_inicial||!d.limite_expedicao_final||d.limite_expedicao_inicial<=d.limite_expedicao_final,'O período limite de expedição está invertido.')
 .refine(d=>!d.conferencia_inicial||!d.conferencia_final||d.conferencia_inicial<=d.conferencia_final,'O período de conferência está invertido.')
 .refine(d=>!d.entrada_inicial||!d.entrada_final||d.entrada_inicial<=d.entrada_final,'O período de entrada na etapa está invertido.');
type Filtros=z.infer<typeof filtros>&{vinculosFrete?:PendenciaFrete[]};
const config=z.object({
 versao:z.string().min(1),
 consultas:z.object({decis:z.string().min(20).max(200000),hub:z.string().min(20).max(200000),
  detalhe:z.string().min(20).max(200000),historico_hub:z.string().min(20).max(200000),operacao_hub:z.string().min(20).max(200000).default(consultaDocumentosHubExpedicao),devolucoes_decis:z.string().min(20).max(200000).default(consultaDevolucaoExpedicao),servicos_decis:z.string().min(20).max(200000).default(consultaServicosExpedicao)}),
});
type Coluna={replica_desatualizada?:boolean;historicos?:ReturnType<typeof estadoRegularizacoesPainel>;etapa:string;linhas:Record<string,any>[];total:number;valor:number;quantidade:number;cubagem:number;itens_sem_cubagem:number;consulta_ms:number;atualizado_em:string};
const cache=new Map<string,{expira:number;pendente:boolean;pedido:Promise<Coluna>;ultima?:Coluna;validadeUltima?:number}>();
const detalheCache=new Map<string,{expira:number;pedido:Promise<Record<string,any>>}>();

function xmlCotacoes(cotacoes:Record<string,any>[]){
 const escapar=(v:unknown)=>String(v??'').replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
 return '<cotacoes>'+cotacoes.map(c=>'<c '+['cotacao_id','codigo_chave','pedido','lote','filial_cotacao','criado_em','escolhido_em','pendente'].map(k=>k+'="'+escapar(c[k])+'"').join(' ')+'>'+
  (Array.isArray(c.itens_cubagem)?c.itens_cubagem:[]).filter(i=>Number.isSafeInteger(Number(i.codigo))&&Number(i.codigo)>0&&Number.isFinite(Number(i.cubagem))&&Number(i.cubagem)>0)
   .map(i=>'<i codigo="'+Number(i.codigo)+'" cubagem="'+Number(i.cubagem)+'"/>').join('')+'</c>').join('')+'</cotacoes>';
}

async function lerPostgres<T=Record<string,any>>(consulta:string,parametros:unknown[]):Promise<T[]>{
 const c=await banco.connect();
 try{
  await c.query('BEGIN READ ONLY');
  await c.query("SET LOCAL statement_timeout = '15000'");
  const r=await c.query(consulta,parametros);
  await c.query('COMMIT');
  return r.rows;
 }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
}

export async function obterConfiguracaoExpedicao(empresa:number){
 const {rows:[r]}=await banco.query(`SELECT C.valor,C.alterado_em,U.nome AS alterado_por
 FROM logistica_configuracoes C JOIN modulos M ON M.id=C.modulo_id AND M.codigo='LOGISTICA'
 LEFT JOIN usuarios U ON U.id=C.alterado_por_usuario_id
 WHERE C.empresa_id=$1 AND C.chave=$2`,[empresa,chave]);
 return {consultas:{...padroes,...r?.valor?.consultas} as Consultas,padroes,versao:r?.valor?.versao??versaoPadrao,
  personalizada:Boolean(r),alterado_em:r?.alterado_em??null,alterado_por:r?.alterado_por??null,
  historico:(r?.valor?.historico??[]).map((h:any)=>({versao:h.versao,substituido_em:h.substituido_em,usuario_id:h.usuario_id}))};
}

function validarConsultas(consultas:Consultas){
 validarSqlEstoque(consultas.decis);
 validarSqlEstoque(consultas.detalhe);
 validarSqlEstoque(consultas.servicos_decis);
 validarSqlEstoque(consultas.devolucoes_decis);
 for(const q of [consultas.hub,consultas.historico_hub,consultas.operacao_hub])validarSqlEstoque('SELECT @empresa_contexto;\n'+q);
}

const cotacoesCache=new Map<string,{expira:number;rows:Promise<Record<string,any>[]>}>();
async function fonteHub(empresa:number,d:Filtros,consulta:string):Promise<Record<string,any>[]>{
 // A data do pedido é filtrada no Decis. A data do documento da cotação pode ser diferente.
 const parametros=[empresa,null,null,d.pedido_observacao==='1'||d.pedido===null?null:String(d.pedido),d.lote===null?null:String(d.lote)],chave=JSON.stringify([empresa,parametros,consulta]),salvo=cotacoesCache.get(chave);
 let leitura=salvo&&salvo.expira>Date.now()?salvo.rows:null;
 if(!leitura){leitura=lerPostgres<any>(consulta,parametros).catch(e=>{cotacoesCache.delete(chave);throw e;});cotacoesCache.set(chave,{expira:Date.now()+60000,rows:leitura});if(cotacoesCache.size>12)cotacoesCache.delete(cotacoesCache.keys().next().value!);}
 const rows=await leitura;
 return rows.map(r=>{
  if(!r.cotacao_id||!r.codigo_chave||!Number.isSafeInteger(Number(r.pedido))||!Number.isSafeInteger(Number(r.lote)))
   throw new Error('A consulta do Hub retornou uma chave de pedido/lote inválida.');
  return {...r,pedido:Number(r.pedido),lote:Number(r.lote),filial_cotacao:Number(r.filial_cotacao)};
 });
}


// O filtro é aplicado antes da paginação e dos totais, inclusive nas consultas configuradas.
export function sqlComEtiquetas(consulta:string,d:{etapa:string;etiquetas:string}){
 if(d.etapa!=='EM_APROVACAO'||!d.etiquetas)return consulta;
 const origem=/FROM #EXP_RESULTADO R(?=\s*(?:ORDER BY|;))/g;
 const ocorrencias=consulta.match(origem);
 if(ocorrencias?.length!==2)throw new Error('Atualize a consulta do Workflow: o filtro de etiquetas exige os dois resultados de #EXP_RESULTADO.');
 const predicado=` WHERE (
 (CHARINDEX('COMERCIAL',@etiquetas)>0 AND CHARINDEX('AGUARD. APROVAÇÃO COMERCIAL',COALESCE(R.etiquetas_texto,R.etiqueta,''))>0) OR
 (CHARINDEX('FINANCEIRO',@etiquetas)>0 AND CHARINDEX('AGUARD. APROVAÇÃO FINANCEIRO',COALESCE(R.etiquetas_texto,R.etiqueta,''))>0) OR
 (CHARINDEX('ESTOQUE',@etiquetas)>0 AND CHARINDEX('AGUARD. APROVAÇÃO ESTOQUE',COALESCE(R.etiquetas_texto,R.etiqueta,''))>0)) `;
 return consulta.replace(origem,'FROM #EXP_RESULTADO R'+predicado);
}

// Com as chaves fiscais em mãos, os cruzamentos finais já descartam notas sem operação.
function sqlOperacoesPorChave(consulta:string){
 return consulta===consultaDocumentosHubExpedicao
  ?consulta.replace("  AND (UPPER(N.tipo_entrega)='RETIRADA' OR N.id IN(SELECT nota_id FROM VINCULADAS))","")
  :consulta;
}

const documentosCache=new Map<string,{expira:number;rows:Promise<Record<string,any>[]>}>();
async function fonteDocumentosHub(empresa:number,d:Pick<Filtros,'data_inicial'|'pedido'|'pedido_observacao'|'nao_etapas'>,consulta:string){
 const chave=JSON.stringify([empresa,d.pedido_observacao!=='1'&&d.pedido?null:d.data_inicial,d.pedido,d.pedido_observacao,Boolean(d.nao_etapas),consulta]);const antes=documentosCache.get(chave);
 if(antes&&antes.expira>Date.now())return antes.rows;
 const pedidoExato=d.pedido_observacao!=='1'&&d.pedido!==null?d.pedido:null;
 const rows=(async()=>{
  let notas:string|null=null;
  if(pedidoExato){
   const decis=await abrirDecisIdentificacao(empresa);
   try{
    const {recordset}=await decis.pool.request().input('empresa',sql.Int,decis.empresa).input('pedido',sql.Int,pedidoExato).query(`
     SET TRANSACTION ISOLATION LEVEL READ UNCOMMITTED; SET LOCK_TIMEOUT 1500;
     SELECT DISTINCT CONVERT(VARCHAR(12),N.FILIAL) AS filial,RTRIM(N.SERIE) AS serie,CONVERT(VARCHAR(30),N.NOTA_FISCAL) AS numero
     FROM dbo.VDPVENDAC P JOIN dbo.VDNOTAC N ON N.EMPRESA=P.EMPRESA AND N.PEDIDO=P.PEDIDOSEQUENCIAL
     WHERE P.EMPRESA=@empresa AND P.PEDIDO=@pedido AND N.ENTRADA_SAIDA='S' AND ISNULL(N.FLAG_CANCELADO,'N')<>'S';`);
    if(!recordset.length)return [];
    notas=JSON.stringify(recordset);
   }finally{await decis.pool.close();}
  }
  return lerPostgres<Record<string,any>>(notas?sqlOperacoesPorChave(consulta):consulta,[empresa,pedidoExato?null:d.data_inicial,pedidoExato?String(pedidoExato):null,notas,Boolean(d.nao_etapas)]);
 })().catch(e=>{documentosCache.delete(chave);throw e;});
 documentosCache.set(chave,{expira:Date.now()+60000,rows});if(documentosCache.size>20)documentosCache.delete(documentosCache.keys().next().value!);return rows;
}

async function executarColuna(empresa:number,d:Filtros,consultas:Consultas,limite=60,timeout=45000,extrairPassagens=false):Promise<Coluna>{
 const inicio=Date.now();
 const nativoSeparacao=d.etapa==='EM_SEPARACAO'&&!d.nao_etapas;
 const semCotacoes=nativoSeparacao||['AGUARDANDO_ALOCACAO','EM_APROVACAO','NF_VENDA_FUTURA'].includes(d.etapa);
 const [cotacoes,documentos,regularizacoes]=await Promise.all([semCotacoes?Promise.resolve([]):fonteHub(empresa,d,consultas.hub),d.etapa==='AGUARDANDO_ALOCACAO'?Promise.resolve([]):fonteDocumentosHub(empresa,d,consultas.operacao_hub),regularizacoesPainelExpedicao(empresa,d)]);
 const a=await abrirDecisIdentificacao(empresa);
 try{
  // Nas cargas por período, transporte apenas os fatos dos pedidos candidatos.
  // A data usada é a emissão do pedido no Decis, nunca a criação da cotação.
  let cotacoesDaFaixa=cotacoes,regularizacoesDaFaixa=regularizacoes;
  if(limite>=50000&&consultas.decis===consultaDecisExpedicao&&d.pedido===null&&d.data_inicial){
   const candidatos=await limitarRequestDecis(a.pool.request(),12000)
    .input('c_empresa',sql.Int,a.empresa).input('c_inicio',sql.Date,d.data_inicial).input('c_fim',sql.Date,d.data_final)
    .query(`SET TRANSACTION ISOLATION LEVEL READ UNCOMMITTED;SET LOCK_TIMEOUT 1000;
     SELECT P.PEDIDO,P.PEDIDOSEQUENCIAL FROM dbo.VDPVENDAC P WHERE P.EMPRESA=@c_empresa
      AND P.DATA_EMISSAO>=@c_inicio AND (@c_fim IS NULL OR P.DATA_EMISSAO<DATEADD(DAY,1,@c_fim)) OPTION(RECOMPILE,MAXDOP 1);`);
   const pedidos=new Set(candidatos.recordset.map(p=>Number(p.PEDIDO))),sequenciais=new Set(candidatos.recordset.map(p=>Number(p.PEDIDOSEQUENCIAL)));
   cotacoesDaFaixa=cotacoes.filter(c=>pedidos.has(Number(c.pedido)));
   regularizacoesDaFaixa=regularizacoes.filter(r=>sequenciais.has(Number(r.pedido_sequencial)));
  }
  // Limite próprio do painel para períodos extensos; não altera as demais rotinas do Decis.
  const req=limitarRequestDecis(a.pool.request(),timeout);
  // A manutenção usa conexão própria, baixa prioridade e consultas mensais.
  // O prazo maior não se aplica às buscas interativas nem às demais rotinas.
  if(limite>=50000)Object.assign(req,{overrides:{requestTimeout:timeout}});
  // Apenas Carga e Retirada precisam cruzar todas as notas do Hub para descobrir pedidos candidatos.
  let consulta=ampliarBuscaPedidoEcommerce(saldoPorPosicao(aplicarTipoPedidoExpedicao(sqlComEtiquetas(consultas.decis,d),d.tipo_pedido)));
  if(consultas.decis===consultaDecisExpedicao)consulta=corrigirEstagioRemessaVendaFutura(consulta);
  if(consultas.decis===consultaDecisExpedicao){
   // Um retorno antigo n�o pode apagar uma nova sa�da efetivada do mesmo lote.
   consulta=consulta.replace("C.INSTRUCAO=2908 AND C.SITUACAO='E' OPTION(RECOMPILE)","C.INSTRUCAO=2908 AND C.SITUACAO='E' AND C.STATUS_ESTOQUE='E' OPTION(RECOMPILE)");
   consulta=consulta.replace('SELECT D.Lote,D.Sequencia,D.quantidade_devolvida,D.devolvido_em,',`SELECT D.Lote,D.Sequencia,CASE WHEN ISNULL(REOUT.quantidade,0)>=D.quantidade_devolvida THEN 0 ELSE D.quantidade_devolvida-ISNULL(REOUT.quantidade,0) END AS quantidade_devolvida,D.devolvido_em,`);
   consulta=consulta.replace('LEFT JOIN #EXP_SAIDA_DEV S ON S.Lote=D.Lote AND S.Sequencia=D.Sequencia;',`LEFT JOIN #EXP_SAIDA_DEV S ON S.Lote=D.Lote AND S.Sequencia=D.Sequencia
   OUTER APPLY(SELECT SUM(O.Quantidade) quantidade FROM dbo.VDORCAMENTOC C
    JOIN dbo.VDORCAMENTOIORIGEM O ON O.Empresa=C.EMPRESA AND O.Filial=C.FILIAL AND O.Orcamento=C.ORCAMENTO AND O.TipoDocumentoOrigem='L' AND O.Documento=D.Lote AND O.SequenciaOrigem=D.Sequencia AND O.Item=D.Item
    WHERE C.EMPRESA=@empresa_contexto AND C.PEDIDO=D.PedidoSequencial AND C.INSTRUCAO=2902 AND C.SITUACAO='E' AND C.STATUS_ESTOQUE='E' AND O.Quantidade>0 AND COALESCE(C.DataHoraInclusao,C.DATA_ALTERACAO)>D.devolvido_em) REOUT;`);
  }

  if(consultas.decis===consultaDecisExpedicao)consulta=consulta.replace("    AND NOT (@etapa='EM_APROVACAO' AND R.estagio IN(51,181))",'');
  if(limite>=50000&&consultas.decis===consultaDecisExpedicao){
   const inicioFiscal=consulta.indexOf('SELECT D.Lote,D.Sequencia,NI.VALOR_UNITARIO,'),fimFiscal=consulta.indexOf('CREATE INDEX IX_EXP_FISCAL_DEV',inicioFiscal);
   if(inicioFiscal>=0&&fimFiscal>inicioFiscal){
    const leitura=consulta.slice(inicioFiscal,fimFiscal).replace('INTO #EXP_FISCAL_DEV','');
    consulta=consulta.slice(0,inicioFiscal)+`SELECT TOP(0) NI.LotePedidoVenda AS Lote,NI.SequenciaLotePedidoVenda AS Sequencia,NI.VALOR_UNITARIO,CAST(0 AS BIGINT) AS ordem INTO #EXP_FISCAL_DEV FROM dbo.VDNOTAI NI;
IF EXISTS(SELECT 1 FROM #EXP_DEV_ORIGEM) BEGIN
INSERT INTO #EXP_FISCAL_DEV(Lote,Sequencia,VALOR_UNITARIO,ordem)
`+leitura+'END;\n'+consulta.slice(fimFiscal);
   }
  }
  if(limite>=50000&&consultas.decis===consultaDecisExpedicao)consulta=consulta.replace(/OPTION\s*\(([^)]*)\)/gi,(opcoes,conteudo)=>/MAXDOP/i.test(conteudo)?opcoes:'OPTION('+conteudo+', MAXDOP 1)');
  if(d.etapa==='NF_VENDA_FUTURA'&&!d.nao_etapas&&consultas.decis===consultaDecisExpedicao){
   consulta=consulta.replace(
    '  AND (@data_inicial IS NULL OR P.DATA_EMISSAO >= @data_inicial)',
    `  AND EXISTS (
     SELECT 1 FROM dbo.VDNOTAC NF
     WHERE NF.EMPRESA=P.EMPRESA AND NF.PEDIDO=P.PEDIDOSEQUENCIAL
      AND NF.ENTRADA_SAIDA='S' AND ISNULL(NF.FLAG_CANCELADO,'N')<>'S'
      AND NF.MOVIMENTACAO_FISCAL IN (5922,6922)
    )
    AND (@data_inicial IS NULL OR P.DATA_EMISSAO >= @data_inicial)`,
   );
  }
  if(!['EM_CARGA','AGUARDANDO_RETIRADA'].includes(d.etapa)){
   consulta=consulta.replace(/SELECT DISTINCT N\.PEDIDO AS pedido_sequencial INTO #EXP_PEDIDOS_OPERACAO[\s\S]*?OPTION\(RECOMPILE\);/,
    'SELECT CAST(NULL AS INT) AS pedido_sequencial INTO #EXP_PEDIDOS_OPERACAO WHERE 1=0;');
  }
  consulta=filtrarFretePendenteSql(consulta,d.vinculosFrete,'#EXP_RESULTADO','R');
  if(extrairPassagens){
   const corte=consulta.indexOf('\nSELECT\n  P.PEDIDOSEQUENCIAL,\n  LI.Lote,');
   if(corte<0||consultas.decis!==consultaDecisExpedicao)throw new Error('Consulta personalizada exige revisão da integração do histórico.');
   consulta=consulta.slice(0,corte)+'\nSELECT DISTINCT A.PedidoSequencial AS pedido_sequencial,V.Lote AS lote,V.etapa FROM #EXP_PASSAGENS V JOIN #EXP_ALOCACOES A ON A.Lote=V.Lote;';
  }
  const r=await req
   .input('codigo_marketplace',sql.NVarChar(120),d.codigo_marketplace).input('codigo_marketplace_like',sql.NVarChar(500),literalLikeExpedicao(d.codigo_marketplace))
   .input('pedido_busca',sql.NVarChar(120),d.pedido_busca).input('pedido_busca_like',sql.NVarChar(500),literalLikeExpedicao(d.pedido_busca))
   .input('pedido_observacao',sql.Bit,d.pedido_observacao==='1').input('nao_etapas',sql.VarChar(1200),d.nao_etapas)
   .input('empresa_contexto',sql.Int,a.empresa).input('etapa',sql.VarChar(60),d.etapa)
   .input('data_inicial',sql.Date,d.data_inicial).input('data_final',sql.Date,d.data_final)
   .input('entrada_inicial',sql.Date,d.entrada_inicial).input('entrada_final',sql.Date,d.entrada_final)
   .input('departamento',sql.Int,d.departamento).input('pedido',sql.Int,d.pedido)
   .input('cliente_busca',sql.VarChar(120),d.cliente_busca).input('vendedor_busca',sql.VarChar(120),d.vendedor_busca)
   .input('filial',sql.Int,d.filial).input('lote',sql.Int,d.lote)
   .input('ordenacao',sql.VarChar(20),d.ordenacao)
   .input('transportadoras',sql.VarChar(1200),d.transportadoras)
   .input('departamentos',sql.VarChar(1200),d.departamentos).input('filiais',sql.VarChar(1200),d.filiais)
   .input('valor_minimo',sql.Decimal(28,4),d.valor_minimo).input('valor_maximo',sql.Decimal(28,4),d.valor_maximo)
   .input('priorizar_etiqueta',sql.Bit,d.priorizar_etiqueta==='1')
   .input('etiquetas',sql.VarChar(60),d.etiquetas)
   .input('deslocamento',sql.Int,d.pagina*20).input('limite',sql.Int,limite)
   .input('regularizacoes_hub',sql.NVarChar(sql.MAX),xmlRegularizacoesFluxo(regularizacoesDaFaixa))
   .input('documentos_hub',sql.NVarChar(sql.MAX),xmlDocumentosExpedicao(documentos))
   .input('cotacoes_hub',sql.NVarChar(sql.MAX),xmlCotacoes(cotacoesDaFaixa)).query('SET TRANSACTION ISOLATION LEVEL READ UNCOMMITTED;SET LOCK_TIMEOUT 1500;SET DEADLOCK_PRIORITY LOW;'+consulta);
  if(extrairPassagens)return r.recordset as unknown as Coluna;
  const obrigatorias=['pedido','pedido_sequencial','filial','lote','quantidade','valor','cubagem','itens_sem_cubagem','entrou_em','total'];
  const colunas=Object.keys(r.recordset.columns??{});
  if(obrigatorias.some(c=>!colunas.includes(c)))throw new Error('A consulta Decis precisa retornar '+obrigatorias.join(', ')+'.');
  const unicos=new Set<string>();
  const linhas=r.recordset.map(row=>{
   if(Number(row.empresa_decis)!==a.empresa||!Number.isSafeInteger(Number(row.pedido_sequencial))||
    (d.etapa!=='AGUARDANDO_ALOCACAO'&&!row.lote&&!row.regularizacao_documento)||![row.valor,row.quantidade,row.total].every(v=>Number.isFinite(Number(v))))
    throw new Error('A consulta retornou empresa, lote ou quantidade inválida.');
   const id=[row.empresa_decis,row.filial,row.pedido_sequencial,row.lote??row.regularizacao_documento??'PENDENTE',d.etapa].join(':');
   if(unicos.has(id))throw new Error('A consulta retornou o pedido/lote duplicado na mesma etapa.');
   unicos.add(id);
   return {...row,id,identificacao_lote:row.regularizacao_documento&&!row.lote?(row.etiqueta==='PEDIDO ANTIGO'?'Pedido antigo':'Transferência'):undefined,etapa:d.etapa,etiquetas:row.etiquetas_texto?String(row.etiquetas_texto).split('|'):row.etiqueta?[row.etiqueta]:[]};
  });
  const totais=(r.recordsets as sql.IRecordSet<any>[])[1]?.[0]??linhas[0];
  return {etapa:d.etapa,linhas,total:Number(totais?.total??0),valor:Number(totais?.valor_total_etapa??0),
   historicos:estadoRegularizacoesPainel(empresa),quantidade:Number(totais?.quantidade_total_etapa??0),cubagem:Number(totais?.cubagem_total_etapa??0),itens_sem_cubagem:Number(totais?.itens_sem_cubagem_total??0),consulta_ms:Date.now()-inicio,atualizado_em:new Date().toISOString()};
 }finally{await a.pool.close();}
}

async function colunaDevolucao(empresa:number,d:Filtros,consultas:Consultas,limite=20){
 const [cotacoes,documentos]=d.nao_etapas?await Promise.all([fonteHub(empresa,d,consultas.hub),fonteDocumentosHub(empresa,d,consultas.operacao_hub)]):[[],[]];
 return executarDevolucaoExpedicao(empresa,d,consultas.devolucoes_decis,xmlCotacoes(cotacoes),xmlDocumentosExpedicao(documentos),limite);
}

function normalizarFiltrosExpedicao(query:unknown){
 const bruto=z.record(z.unknown()).parse(query),referencia=String(bruto.pedido??'').trim(),valor=/^[0-9]+$/.test(referencia)?Number(referencia):NaN;
 const d=filtros.parse({...bruto,pedido:Number.isSafeInteger(valor)&&valor>0&&valor<=2147483647?valor:null,pedido_busca:bruto.pedido_busca||referencia});d.data_inicial=d.data_inicial&&d.data_inicial>='2025-01-01'?d.data_inicial:'2025-01-01';
 if(['CTE_EMITIDO','ENTREGUE_RETIRADA','NFSE_EMITIDA','NF_VENDA_FUTURA','DEVOLUCAO'].includes(d.etapa)){
  const hoje=new Date(new Date().toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'})+'T00:00:00Z');
  hoje.setUTCDate(hoje.getUTCDate()-29);
  d.entrada_inicial=d.finalizacao_inicial??(d.pedido||d.pedido_busca||d.codigo_marketplace||d.conferencia_inicial||d.conferencia_final?'2025-01-01':d.finalizacao_final?null:hoje.toISOString().slice(0,10));
  d.entrada_final=d.finalizacao_final??(d.finalizacao_inicial?null:new Date().toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'}));
  d.data_inicial='2025-01-01';
  d.data_final=null;
 }
 return d;
}

export async function consultarColunaExpedicao(empresa:number,query:unknown,opcoesInternas:{limite?:number;somenteReplica?:boolean}={}){
 const d=normalizarFiltrosExpedicao(query);
 const atualizar=z.object({atualizar:z.enum(['0','1']).default('0')}).parse(query).atualizar;
 const etapa=etapasExpedicao.find(e=>e.codigo===d.etapa);
 if(!etapa)throw new Error('Etapa de expedição inválida.');
 if(!etapa.integrada)return {etapa:d.etapa,linhas:[],total:0,valor:0,quantidade:0,pendente_validacao:true};
 if(atualizar==='1')await atualizarEtapaWorkflow(empresa,d.etapa);
 const c=await obterConfiguracaoExpedicao(empresa);
 if(['DEVOLUCAO','AGUARDANDO_RETORNO','AGUARDANDO_CANCELAMENTO_DEVOLUCAO'].includes(d.etapa))c.versao+=':retornos-v2';
 const frete=await pendenciasFreteExpedicao(empresa);
 const vinculosFrete=d.sem_transportadora==='1'?frete.vinculos:undefined;
 const marcar=async(r:Coluna)=>{
  const marcado=await enriquecerPrioridades(empresa,await enriquecerStatusCardsExpedicao(empresa,{...r,linhas:marcarFretePendente(r.linhas,frete.vinculos)}));
  if(!marcado.linhas.length)return marcado;
  const ids=[...new Set(marcado.linhas.map(l=>Number(l.pedido_sequencial)).filter(Number.isSafeInteger))];
  const {rows}=await banco.query("SELECT pedido_sequencial,dados->>'possivel_cancelamento' AS possivel_cancelamento,dados->>'ultima_conferencia_em' AS ultima_conferencia_em FROM logistica_expedicao_pedidos_busca WHERE empresa_id=$1 AND pedido_sequencial=ANY($2::bigint[])",[empresa,ids]);
  const sinais=new Map(rows.map(v=>[Number(v.pedido_sequencial),v]));
  return {...marcado,linhas:marcado.linhas.map(l=>{const v=sinais.get(Number(l.pedido_sequencial)),alerta=etapasAlertaCancelamento.includes(d.etapa)&&v?.possivel_cancelamento==='true';return {...l,possivel_cancelamento:alerta,etiquetas:[...new Set([...(l.etiquetas??[]),...(alerta?['Possível Cancelamento']:[])])]};})};
 };
 const escopoPadrao=normalizarFiltrosExpedicao({etapa:d.etapa});
 const filtroLocal={conferencia_inicial:d.conferencia_inicial,conferencia_final:d.conferencia_final,limite_expedicao_inicial:d.limite_expedicao_inicial,limite_expedicao_final:d.limite_expedicao_final,divergencias_estoque:d.divergencias_estoque,nao_etapas:d.nao_etapas,cliente_busca:d.cliente_busca,vendedor_busca:d.vendedor_busca,codigo_marketplace:d.codigo_marketplace,
  pedido_busca:d.pedido_busca,pedido:d.pedido,lote:d.lote,departamento:d.departamento,filial:d.filial,
  departamentos:d.departamentos,filiais:d.filiais,transportadoras:d.transportadoras,
  intelipost_etiquetas:d.intelipost_etiquetas,anymarket_etiquetas:d.anymarket_etiquetas,valor_minimo:d.valor_minimo,valor_maximo:d.valor_maximo,etiquetas_card:d.etiquetas_card==='[]'?null:d.etiquetas_card,etiquetas:d.etiquetas,tipo_pedido:d.tipo_pedido==='AMBOS'?null:d.tipo_pedido};
 const datasAlteradas=d.data_inicial!==escopoPadrao.data_inicial||d.data_final!==escopoPadrao.data_final||
  d.entrada_inicial!==escopoPadrao.entrada_inicial||d.entrada_final!==escopoPadrao.entrada_final;
 const escopoLocal={...d,divergencias_estoque:'',pagina:0,nao_etapas:'',cliente_busca:'',vendedor_busca:'',codigo_marketplace:'',pedido_busca:'',pedido_observacao:'0',pedido:null,lote:null,departamento:null,filial:null,departamentos:'',filiais:'',transportadoras:'',
  data_inicial:escopoPadrao.data_inicial,data_final:escopoPadrao.data_final,
  entrada_inicial:escopoPadrao.entrada_inicial,entrada_final:escopoPadrao.entrada_final,
  finalizacao_inicial:null,finalizacao_final:null,limite_expedicao_inicial:null,limite_expedicao_final:null,conferencia_inicial:null,conferencia_final:null,
  intelipost_etiquetas:'',anymarket_etiquetas:'',valor_minimo:null,valor_maximo:null,etiquetas_card:'[]',etiquetas:'',tipo_pedido:'AMBOS',sem_transportadora:'0',ordenacao:'DATA_ASC',priorizar_etiqueta:'0'};
 const temFiltro=Boolean(vinculosFrete)||datasAlteradas||Object.values(filtroLocal).some(valor=>valor!==null&&valor!=='')||d.ordenacao!=='DATA_ASC'||d.priorizar_etiqueta==='1';
 if(JSON.stringify(escopoLocal)===JSON.stringify(escopoPadrao)&&(!temFiltro||!c.personalizada||Boolean(d.limite_expedicao_inicial||d.limite_expedicao_final||d.conferencia_inicial||d.conferencia_final)||opcoesInternas.somenteReplica)&&!(d.lote&&d.etapa.includes('NFSE'))){
  const {entrada_inicial:inicio,entrada_final:fim}=escopoPadrao;
  const finalizadora=inicio!==null;
  const periodo=finalizadora?{
   ...d,entrada_inicial:d.entrada_inicial??'2025-01-01',entrada_final:d.entrada_final??fim,
  }:d;
  const leitura=true
   ?lerPedidosReplicaExpedicao(empresa,d.etapa,c.versao,inicio,fim,{...periodo,vinculosEtiquetas:frete.vinculos,intelipost_etiquetas:JSON.stringify(etiquetasIntegracaoSelecionadas('intelipost',d.intelipost_etiquetas)),anymarket_etiquetas:JSON.stringify(etiquetasIntegracaoSelecionadas('anymarket',d.anymarket_etiquetas))},null,vinculosFrete,opcoesInternas.limite??20)
   :lerReplicaExpedicao(empresa,d.etapa,c.versao,inicio,fim,d.pagina);
  const replica=await leitura.catch(erro=>{
   if(erro?.code==='42P01'||erro?.code==='42703')return null;
   throw erro;
  });
  if(replica){
   if(replica.replica_desatualizada)await banco.query(`UPDATE logistica_expedicao_sincronizacoes SET invalidado_em=clock_timestamp() WHERE empresa_id=$1 AND etapa=$2 AND (invalidado_em IS NULL OR invalidado_em<atualizado_em)`,[empresa,d.etapa]);
   return marcar(replica);
  }
 }
 if(d.conferencia_inicial||d.conferencia_final)throw new Error('Os dados de conferência estão em sincronização no Hub. Atualize a etapa e tente novamente.');
 if(opcoesInternas.somenteReplica)throw new Error('Os dados desta etapa ainda estão em preparação no Hub. Atualize a coluna no Kanban e tente novamente.');
 if(d.limite_expedicao_inicial||d.limite_expedicao_final)throw new Error('Os dados do Workflow estão em sincronização. Tente novamente em instantes para filtrar pela data limite de expedição.');
 if(!c.personalizada){
  await banco.query(`INSERT INTO logistica_expedicao_sincronizacoes(empresa_id,etapa,versao,atualizado_em,invalidado_em) VALUES($1,$2,$3,'-infinity',clock_timestamp()) ON CONFLICT(empresa_id,etapa) DO UPDATE SET invalidado_em=clock_timestamp()`,[empresa,d.etapa,c.versao]);
  throw new Error('A primeira sincronização desta etapa está em andamento. Os cards serão carregados pelo Hub; tente novamente em instantes.');
 }
 if(d.intelipost_etiquetas||d.anymarket_etiquetas)throw new Error('Os dados desta etapa estão em atualização. Tente novamente em instantes.');
 const especial=['DEVOLUCAO','AGUARDANDO_CANCELAMENTO_DEVOLUCAO','AGUARDANDO_RETORNO','AGUARDANDO_NFSE','NFSE_EMITIDA'].includes(d.etapa);
 const paginaBase=especial?d.pagina:Math.floor(d.pagina/3)*3;
 const bloco={...d,pagina:paginaBase,...(vinculosFrete?{vinculosFrete}:{})},id=JSON.stringify([empresa,c.versao,bloco]);
 const offset=(d.pagina-paginaBase)*20;
 const pagina=(r:Coluna)=>marcar({...r,linhas:r.linhas.slice(offset,offset+20)});
 const anterior=cache.get(id);
 if(anterior?.pendente){
  if(anterior.ultima&&(anterior.validadeUltima??0)>Date.now())return pagina(anterior.ultima);
  return pagina(await anterior.pedido);
 }
 if(anterior&&anterior.expira>Date.now())return pagina(await anterior.pedido);
 const ultima=anterior?.ultima;
 const validadeUltima=anterior?.validadeUltima??0;
 const permitePopular=bloco.pagina===0&&!temFiltro&&
  JSON.stringify({...bloco,pagina:0})===JSON.stringify(escopoPadrao)&&!c.personalizada;
 const pedido=comVagaLeituraExpedicao(empresa,async()=>{
  // Aproveita a leitura já solicitada e só publica se a origem retornar todos os cards.
  const r=await lerFonteColunaExpedicao(empresa,bloco,c.consultas,permitePopular?600:undefined);
  if(permitePopular&&r.total===r.linhas.length){
   await gravarReplicaExpedicao(empresa,d.etapa,c.versao,d.entrada_inicial,d.entrada_final,r).catch((erro:unknown)=>{
    const codigo=typeof erro==='object'&&erro!==null&&'code' in erro?String(erro.code):'REPLICA_INCOMPLETA';
    console.warn('Falha ao persistir etapa do Workflow', {empresa,etapa:d.etapa,codigo});
   });
  }
  return permitePopular?{...r,linhas:r.linhas.slice(0,especial?20:60)}:r;
 }).then(r=>{
  if(cache.get(id)?.pedido===pedido){
   const agora=Date.now();
   cache.set(id,{pedido:Promise.resolve(r),pendente:false,expira:agora+60000,ultima:r,validadeUltima:agora+300000});
  }
  return r;
 }).catch(e=>{
  if(ultima&&validadeUltima>Date.now()&&/timeout|timed out|ETIMEDOUT|deadlock|lock request/i.test(String((e as Error)?.message))){
   if(cache.get(id)?.pedido===pedido)cache.set(id,{pedido:Promise.resolve(ultima),pendente:false,expira:Date.now()+10000,ultima,validadeUltima});
   return ultima;
  }
  if(cache.get(id)?.pedido===pedido)cache.delete(id);
  throw e;
 });
 cache.set(id,{pedido,pendente:true,expira:0,ultima,validadeUltima});
 if(cache.size>200){const descartavel=[...cache].find(([,v])=>!v.pendente);if(descartavel)cache.delete(descartavel[0]);}
 if(ultima&&validadeUltima>Date.now()){
  void pedido.catch(()=>{});
  return pagina(ultima);
 }
 return pagina(await pedido);
}

export function invalidarCacheExpedicao(empresa:number){
 cacheConsultaSeparacao.invalidar(empresa);invalidarRegularizacoesFluxo(empresa);
 void banco.query(`
  WITH invalidacao AS (
   UPDATE logistica_expedicao_sincronizacoes SET invalidado_em=clock_timestamp()
   WHERE empresa_id=$1 AND etapa IN ('AGUARDANDO_SEPARACAO','EM_SEPARACAO')
  )
  DELETE FROM logistica_expedicao_detalhes WHERE empresa_id=$1
 `,[empresa]).catch(()=>{});
 for(const chave of detalheCache.keys())if(JSON.parse(chave)[0]===empresa)detalheCache.delete(chave);
 for(const chave of cache.keys())if(JSON.parse(chave)[0]===empresa)cache.delete(chave);
 for(const chave of cotacoesCache.keys())if(JSON.parse(chave)[0]===empresa)cotacoesCache.delete(chave);
 for(const chave of documentosCache.keys())if(JSON.parse(chave)[0]===empresa)documentosCache.delete(chave);
}

const opcoesCache=new Map<number,{expira:number;leitura:ReturnType<typeof carregarOpcoesExpedicao>}>();

export function opcoesExpedicao(empresa:number){
 const salvo=opcoesCache.get(empresa);
 if(salvo&&salvo.expira>Date.now())return salvo.leitura;
 const leitura=carregarOpcoesExpedicao(empresa).catch(erro=>{
  if(opcoesCache.get(empresa)?.leitura===leitura)opcoesCache.delete(empresa);
  throw erro;
 });
 opcoesCache.set(empresa,{expira:Date.now()+15*60000,leitura});
 if(opcoesCache.size>50)opcoesCache.delete(opcoesCache.keys().next().value!);
 return leitura;
}

async function carregarOpcoesExpedicao(empresa:number){
 const a=await abrirDecisIdentificacao(empresa);
 try{
  const r=await a.pool.request().input('empresa',sql.Int,a.empresa).query(`SELECT
   D.DEPARTAMENTO AS codigo,
   D.DESCRICAO AS descricao
  FROM dbo.CGDEPTO D
  WHERE D.EMPRESA=@empresa
  ORDER BY D.DESCRICAO;
  SELECT DISTINCT T.PESSOA AS codigo,RTRIM(T.NOME) AS descricao
  FROM dbo.VDPVENDAC P
  JOIN dbo.CGPESSOA T ON T.PESSOA=P.TRANSPORTADORA
  WHERE P.EMPRESA=@empresa AND P.DATA_EMISSAO>=CONVERT(DATE,'20250101',112)
   AND P.STATUS NOT LIKE 'C%' AND T.PESSOA>0
  ORDER BY descricao;`);
  const {rows:filiais}=await banco.query('SELECT codigo,descricao FROM logistica_filiais_decis WHERE empresa_id=$1 AND ativo ORDER BY codigo',[empresa]);
  return {etapas:etapasExpedicao,etiquetas_integracoes:opcoesEtiquetasIntegracoes,filiais,departamentos:r.recordset,transportadoras:(r.recordsets as sql.IRecordSet<any>[])[1]??[],atualizacao:'MANUAL',tamanho_pagina:20};
 }finally{await a.pool.close();}
}

const nomesEstagio:Record<number,string>={
 0:'Liberação comercial / alocação no fluxo',51:'Estoque reprovado',101:'Aguardando aprovação de estoque',
 151:'Aprovação de estoque',181:'Estoque reprovado',201:'Aguardando aprovação financeira / faturamento',
 211:'Aguardando aprovação de requisição',212:'Aguardando aprovação de venda futura',
 251:'Aprovação financeira / faturamento',261:'Requisição aprovada',262:'Venda futura aprovada',
 281:'Faturamento reprovado',291:'Requisição reprovada',292:'Venda futura reprovada',
 301:'Faturamento',351:'Faturamento por requisição',352:'Faturamento por venda futura',
 401:'Liberado para separação',451:'Separação iniciada',501:'Separação concluída',601:'Mercadoria enviada',701:'Mercadoria entregue / retirada',
};

export async function detalheExpedicao(empresa:number,query:unknown):Promise<Record<string,any>>{
 const d=z.object({pedido_sequencial:z.coerce.number().int().positive(),lote:numero,consulta_pedido:z.enum(['0','1']).default('0'),servico_documento:z.string().max(180).default(''),regularizacao_documento:z.string().max(160).regex(/^$|^REG:[1-9][0-9]*:(SEPARADO|ENTREGUE_RETIRADA):[0-9]+$/).default('')}).parse(query),id=JSON.stringify([empresa,d]),anterior=detalheCache.get(id);
 if(anterior&&anterior.expira>Date.now())return anterior.pedido;
 const carregar=async()=>{
  if(d.servico_documento)return carregarDetalheExpedicao(empresa,d);
  const cfg=await obterConfiguracaoExpedicao(empresa);
  const chave=JSON.stringify(['vinculos-lotes-v21-situacao-faturamento',d]);
  const salvo=await lerDetalheReplica(empresa,chave,cfg.versao).catch(()=>null);
  if(salvo)return salvo;
  return comVagaLeituraExpedicao(empresa,async()=>{
   const resultado=await carregarDetalheExpedicao(empresa,d);
   if(detalheCache.get(id)?.pedido===pedido)await gravarDetalheReplica(empresa,chave,cfg.versao,resultado).catch(()=>{});
   return resultado;
  });
 };
 const pedido:Promise<Record<string,any>>=carregar().then(r=>{
  const atual=detalheCache.get(id);
  if(atual?.pedido===pedido)atual.expira=Date.now()+15000;
  return r;
 }).catch(e=>{if(detalheCache.get(id)?.pedido===pedido)detalheCache.delete(id);throw e;});
 detalheCache.set(id,{pedido,expira:Infinity});if(detalheCache.size>100)detalheCache.delete(detalheCache.keys().next().value!);return pedido;
}
async function carregarDetalheExpedicao(empresa:number,query:unknown):Promise<Record<string,any>>{
 const d=z.object({pedido_sequencial:z.coerce.number().int().positive(),lote:numero,consulta_pedido:z.enum(['0','1']).default('0'),servico_documento:z.string().max(180).default(''),regularizacao_documento:z.string().max(160).regex(/^$|^REG:[1-9][0-9]*:(SEPARADO|ENTREGUE_RETIRADA):[0-9]+$/).default('')}).parse(query);
 if(d.regularizacao_documento){const partes=d.regularizacao_documento.split(':');if(Number(partes[1])!==d.pedido_sequencial||Number(partes[3])!==Number(d.lote??0))throw new Error('Regularização não corresponde ao pedido/lote solicitado.');}
 if(d.servico_documento){const base=await detalheExpedicao(empresa,{pedido_sequencial:d.pedido_sequencial,lote:null});const cfg=await obterConfiguracaoExpedicao(empresa);return detalharServicoExpedicao(empresa,base,d.servico_documento,cfg.consultas.servicos_decis);}
 const preparo=Promise.all([obterConfiguracaoExpedicao(empresa),regularizacoesPainelExpedicao(empresa,{pedido_sequencial:d.pedido_sequencial})]);
 const [cfg,regularizacoes]=await preparo;
 const a=await abrirDecisIdentificacao(empresa);
 try{
  const consultaPedido= a.pool.request().input('empresa_contexto',sql.Int,a.empresa)
   .input('pedido_sequencial',sql.Int,d.pedido_sequencial).input('lote',sql.Int,d.lote).input('regularizacoes_hub',sql.NVarChar(sql.MAX),xmlRegularizacoesFluxo(regularizacoes)).query('SET TRANSACTION ISOLATION LEVEL READ UNCOMMITTED;SET LOCK_TIMEOUT 1500;SET DEADLOCK_PRIORITY LOW;'+incluirEventosCancelamentoWorkflow(saldoPorPosicao(cfg.consultas.detalhe)).replace(/AND P\.STATUS NOT LIKE 'C%'/g,'').replace(/AND\s+P\.DATA_EMISSAO\s*>=\s*CONVERT\(DATE,'20250101',112\)/gi,''));
  const leituras=await Promise.allSettled([consultaPedido,documentosPedidoExpedicao(a.pool,a.empresa,d.pedido_sequencial)]);
  const [pedidoResultado,documentosResultado]=leituras;
  if(pedidoResultado.status==='rejected')throw pedidoResultado.reason;
  if(documentosResultado.status==='rejected')throw documentosResultado.reason;
  const r=pedidoResultado.value,documentosPedido=documentosResultado.value;
  documentosPedido.series=aplicarIdentificacoesAceitas(documentosPedido.series,await lerIdentificacoesAceitas(empresa,[d.pedido_sequencial]));
  const sets=r.recordsets as sql.IRecordSet<any>[];
  const pedido=sets[0]?.[0];
  if(!pedido)throw new Error('Pedido não encontrado no Decis.');
  const documentosLote={notas:documentosPedido.notas.filter(n=>d.lote===null||n.lotes.includes(d.lote)),ctes:documentosPedido.ctes.filter(n=>d.lote===null||n.lotes.includes(d.lote))};
  const fontes=await fonteHub(empresa,filtros.parse({etapa:'EM_APROVACAO',pedido:Number(pedido.pedido),lote:d.lote}),cfg.consultas.hub);
  const fonte=fontes.find(f=>f.codigo_chave===pedido.cotacao_chave&&f.filial_cotacao===Number(pedido.filial_cotacao));
  const cotacao=fonte?.cotacao_id??null;
  const hub=cotacao?await lerPostgres<any>(cfg.consultas.historico_hub,[empresa,cotacao]):[];
  const matriculas=[...new Set([...(sets[2]??[]),...(sets[4]??[]),...(sets[5]??[]),...(sets[10]??[]),...documentosPedido.notas,...documentosPedido.ctes,...documentosPedido.romaneios,...documentosPedido.series,...documentosPedido.entregas_integracao,{usuario_decis:pedido.usuario_alteracao_decis}].flatMap(h=>[h.usuario_decis,h.usuario_alocacao_decis]).filter(v=>v!==null&&v!==undefined).map(Number).filter(Number.isFinite))];
  const {rows:usuarios}=await banco.query(`SELECT DISTINCT ON (U.codigo_usuario_decis)
   U.codigo_usuario_decis,U.nome
  FROM usuarios U
  WHERE U.codigo_usuario_decis=ANY($2::INT[])
    AND EXISTS(SELECT 1 FROM usuarios_empresas UE WHERE UE.usuario_id=U.id AND UE.empresa_id=$1)
  ORDER BY U.codigo_usuario_decis,U.ativo DESC,U.excluido,U.id DESC`,[empresa,matriculas]);
  const nomes=new Map(usuarios.map(u=>[Number(u.codigo_usuario_decis),u.nome]));
  const faltantes=matriculas.filter(m=>!nomes.has(m));
  if(faltantes.length){
   const req=a.pool.request();faltantes.forEach((m,i)=>req.input('usuario_'+i,sql.Int,m));
   const {recordset}=await req.query(`SELECT
    U.MATRICULA AS matricula,
    COALESCE(NULLIF(RTRIM(P.NOME),''),RTRIM(U.USUARIO)) AS nome
   FROM dbo.SGUSUARIO U
   LEFT JOIN dbo.CGPESSOA P ON P.PESSOA=U.Pessoa
   WHERE U.MATRICULA IN (${faltantes.map((_,i)=>'@usuario_'+i).join(',')})`);
   recordset.forEach(u=>nomes.set(Number(u.matricula),u.nome));
  }
  const documentos=(sets[9]??[]).map(d=>({filial:String(d.filial),serie:String(d.serie).trim(),numero:String(d.numero)}));
  const fatos=documentos.length?await lerPostgres<any>(sqlOperacoesPorChave(cfg.consultas.operacao_hub),[empresa,null,null,JSON.stringify(documentos),false]):[];
  const eventosHub:Record<string,any>[]=[];const eventosUnicos=new Set<string>();
  for(const f of fatos){for(const [descricao,id,ocorreu_em,usuario] of [
   ['Incluído na carga',f.carga_id,f.carga_em,f.carga_usuario],
   [f.mdfe_autorizado?'MDF-e emitido':'MDF-e em preparação',f.mdfe_id,f.mdfe_em,f.mdfe_usuario],
   ['EDI gerado',f.edi_id,f.edi_em,f.edi_usuario]
  ]){if(!id||!ocorreu_em)continue;const chave=descricao+':'+id;if(eventosUnicos.has(chave))continue;eventosUnicos.add(chave);eventosHub.push({descricao,ocorreu_em,usuario:usuario||'Responsável não informado',origem:'CONTROL S HUB',escopo:'LOTE',observacao:descricao==='Incluído na carga'?'Carga '+f.numero_carga:descricao==='EDI gerado'?'EDI '+f.numero_edi:'MDF-e '+f.mdfe_numero,produtos:[]});}}
  const entregasConfirmadas=documentosPedido.entregas_integracao.map(c=>{const nota=documentosPedido.notas.find(n=>Number(n.filial)===Number(c.filial)&&Number(n.pessoa)===Number(c.pessoa)&&String(n.numero)===String(c.numero)&&String(n.serie).trim()===String(c.serie).trim());return {...c,usuario:nomes.get(Number(c.usuario_decis))??'Responsável não identificado no Decis',lotes:nota?.lotes??[],nota};}).filter(c=>d.lote===null||c.lotes.includes(d.lote));
  const historicoEntregas=entregasConfirmadas.map(c=>({descricao:'Entrega confirmada pela Intelipost',ocorreu_em:c.confirmado_em,usuario:c.usuario,origem:'DECIS · INTELIPOST',escopo:d.lote===null?'PEDIDO':'LOTE',lote:d.lote,observacao:'Status 831 — Entregue. Confirmação recebida na integração; o horário corresponde à atualização do status no Decis. '+c.codigo_integracao,documentos:c.nota?[{...c.nota,tipo:'NF'}]:[],produtos:[]}));
  const historicoSeparacao=await historicoSeparacaoWorkflow(empresa,d.pedido_sequencial,d.lote);
  const operacoesSeparacao=new Set(historicoSeparacao.map(h=>h.operacao_separacao).filter(Boolean));
  const devolucoes=sets[5]??[];
  const historico=[...(sets[2]??[]).filter(h=>{if(h.escopo==='PEDIDO'&&/ATUALIZA.*CUSTO/i.test(String(h.observacao??'')))return false;const id=String(h.observacao??'').match(/^\[CSH-SEP:([0-9a-f-]{36})\]/i)?.[1];return !id||!operacoesSeparacao.has(id);}).map(({usuario_decis,usuario_alocacao_decis,...h})=>({...h,descricao:Number(h.estagio)===0&&devolucoes.some(v=>Number(v.item)===Number(h.item)&&Number(v.sequencia_item)===Number(h.sequencia_item)&&String(v.ocorreu_em)<=String(h.ocorreu_em))?'Item retirado da conferência após devolução':h.escopo==='PEDIDO'?(Number(h.tipo_alteracao)===26?'Pedido Cancelado (Logística Iniciada)':/ATUALIZA.*CUSTO/i.test(String(h.observacao??''))?'Atualização de custos do pedido':'Atualização do pedido'):nomesEstagio[Number(h.estagio)]??'Etapa registrada no Decis',
   usuario_alocacao:nomes.get(Number(usuario_alocacao_decis)),usuario:nomes.get(Number(usuario_decis))??'Responsável não informado'})),
   ...(sets[10]??[]).map(({usuario_decis,...h})=>({...h,usuario:nomes.get(Number(usuario_decis))??'Responsável não informado'})),
   ...eventosHub,
   ...historicoSeparacao,
   ...hub.map(({usuario_hub,...h})=>{
    const erp=sets[4]?.[0];
    const escolha=!h.usuario&&!h.automatica&&h.descricao==='TRANSPORTADORA ESCOLHIDA'&&erp?.cotacao_chave===pedido.cotacao_chave?erp:null;
    return {...h,usuario:h.usuario||(escolha?nomes.get(Number(escolha.usuario_decis)):null)||'Responsável não informado',
     ocorreu_em:escolha?.ocorreu_em||h.ocorreu_em,origem:escolha?'DECIS':h.origem};
   })];
  const documentosHistorico=documentosLote.notas.filter(n=>n.entrada_saida==='S').map(n=>({descricao:n.cancelada?'NF-e cancelada':n.venda_futura?'Nota fiscal de venda futura emitida':'Nota fiscal emitida',ocorreu_em:n.cancelada?null:n.ocorreu_em,usuario:nomes.get(Number(n.usuario_decis))??'Responsável não informado',origem:'DECIS',escopo:d.lote===null?'PEDIDO':'LOTE',lote:d.lote,observacao:`NF ${n.numero}/${n.serie} · Filial ${n.filial} · ${n.natureza} · CFOP ${n.cfop}`,documentos:[{...n,tipo:'NF'}]}));
  for(const h of historico){if([301,351,352].includes(Number(h.estagio))){const candidatos=documentosLote.notas.filter(n=>n.entrada_saida==='S');h.documentos=candidatos.map(n=>({...n,tipo:'NF'}));}}
  const itensBase=[...(sets[1]??[])];
  if(d.lote!==null)for(const i of documentosPedido.itens_fiscais){if(Number(i.Lote)===d.lote&&(!i.cancelada||!documentosLote.notas.some(n=>!n.cancelada))&&!itensBase.some(v=>Number(v.codigo)===Number(i.codigo)&&Number(v.sequencia)===Number(i.sequencia)))itensBase.push(i);}
  if(d.lote!==null&&Number((sets[6]??[]).find(l=>Number(l.lote)===d.lote)?.operacao_lote)===1)for(const i of itensBase){const fiscal=documentosPedido.itens_fiscais.find(f=>!f.cancelada&&Number(f.Lote)===d.lote&&Number(f.codigo)===Number(i.codigo)&&Number(f.sequencia)===Number(i.sequencia));if(fiscal)i.valor_unitario=fiscal.valor_unitario;}
  for(const v of devolucoes){if(!itensBase.some(i=>Number(i.codigo)===Number(v.item)&&Number(i.sequencia)===Number(v.sequencia_item)))itensBase.push({codigo:v.item,sequencia:v.sequencia_item,descricao:v.descricao,quantidade:v.quantidade_lote,valor_unitario:v.valor_unitario,cubagem_unitaria:v.cubagem_unitaria,estagio:v.etapa_parou});}
  const alteracoesProdutos=await produtosAlteradosFluxo(a.pool,a.empresa,d.pedido_sequencial,d.lote);
  // O lote mostra seu produto físico original. O código substituto fica no
  // pedido completo e no comparativo do alerta, sem duplicar quantidade/valor.
  if(d.lote!==null)for(const x of alteracoesProdutos){
   const original=itensBase.some(i=>Number(i.codigo)===Number(x.codigo_liberado)&&Number(i.sequencia)===Number(x.sequencia));
   if(original){const idx=itensBase.findIndex(i=>Number(i.codigo)===Number(x.codigo_atual)&&Number(i.sequencia)===Number(x.sequencia));if(idx>=0)itensBase.splice(idx,1);}
  }
  const codigos=[...new Set([...itensBase,...(sets[8]??[])].map(i=>String(i.codigo)))];
  const {rows:produtos}=await banco.query(`SELECT DISTINCT ON(codigo_erp_decis)
   codigo_erp_decis,nome_interno FROM produtos WHERE empresa_id=$1 AND codigo_erp_decis=ANY($2::TEXT[]) AND NOT excluido
   ORDER BY codigo_erp_decis,id`,[empresa,codigos]);
  const descricoes=new Map(produtos.map(p=>[p.codigo_erp_decis,p.nome_interno]));
  const itens=itensBase.map(i=>{
   const cubagemHub=(Array.isArray(fonte?.itens_cubagem)?fonte.itens_cubagem:[]).find((c:any)=>String(c.codigo)===String(i.codigo));
   const unitaria=cubagemHub&&Number(cubagemHub.cubagem)>0?Number(cubagemHub.cubagem):i.cubagem_unitaria;
   const retornos=devolucoes.filter(v=>Number(v.item)===Number(i.codigo)&&Number(v.sequencia_item)===Number(i.sequencia));
   const quantidadeDevolvida=retornos.reduce((s,v)=>s+Number(v.quantidade??0),0);
   return {...i,quantidade_devolvida:quantidadeDevolvida,etapa_parou:retornos[0]?.etapa_parou?nomesEstagio[Number(retornos[0].etapa_parou)]:null,situacao:d.lote===null?'Aguardando alocação do Fluxo':quantidadeDevolvida>=Number(i.quantidade)?'Devolvido':quantidadeDevolvida>0?'Devolução parcial':nomesEstagio[Number(i.estagio)]??'Em andamento',descricao:descricoes.get(String(i.codigo))??i.descricao,cubagem_unitaria:unitaria,cubagem:Number(i.quantidade??0)*Number(unitaria??0)};
  });
  const resumo_lote={itens:itens.length,quantidade:itens.reduce((s,i)=>s+Number(i.quantidade??0),0),
   valor:Number(itens.reduce((s,i)=>s+Number(i.quantidade??0)*Number(i.valor_unitario??0),0).toFixed(4)),
   cubagem:Number(itens.reduce((s,i)=>s+Number(i.cubagem??0),0).toFixed(8)),itens_sem_cubagem:itens.filter(i=>i.cubagem_unitaria==null).length};
  const itensCompletos=(sets[8]??[]).map(i=>({...i,descricao:descricoes.get(String(i.codigo))??i.descricao,entrega_status:Number(i.quantidade_entregue)>0?(Number(i.quantidade_pendente)>0?'PARCIAL':'ENTREGUE'):'PENDENTE'}));
  const pedido_completo={valores:{valor_total:Number(pedido.valor_pedido||0),valor_produtos:Number(pedido.valor_produtos_pedido??itensCompletos.reduce((s,i)=>s+Number(i.quantidade_pedida)*Number(i.valor_unitario||0),0)),valor_servicos:Number(pedido.total_servicos||0),valor_frete:pedido.frete_cobrado==null?null:Number(pedido.frete_cobrado)},servicos:documentosPedido.servicos.map(i=>({...i,valor_faturado:documentosPedido.servicos_faturados.find(f=>Number(f.codigo)===Number(i.codigo))?.valor_faturado??0})),servicos_resumo:{valor_total:documentosPedido.servicos.reduce((s:number,i:any)=>s+Number(i.valor||0),0),valor_faturado:documentosPedido.servicos_faturados.reduce((s:number,i:any)=>s+Number(i.valor_faturado||0),0)},itens:itensCompletos,resumo:{itens:itensCompletos.length,valor_total:Number(pedido.valor_pedido||0),valor_produtos:Number(pedido.valor_produtos_pedido??0),valor_entregue:itensCompletos.reduce((s,i)=>s+Number(i.quantidade_entregue)*Number(i.valor_unitario||0),0),valor_pendente:itensCompletos.reduce((s,i)=>s+Number(i.quantidade_pendente)*Number(i.valor_unitario||0),0),quantidade_pedida:itensCompletos.reduce((s,i)=>s+Number(i.quantidade_pedida),0),quantidade_entregue:itensCompletos.reduce((s,i)=>s+Number(i.quantidade_entregue),0),quantidade_pendente:itensCompletos.reduce((s,i)=>s+Number(i.quantidade_pendente),0)}};
  const lotesBase=[...(sets[6]??[])];
  for(const n of documentosPedido.notas)for(const lote of n.lotes){if(!lotesBase.some(l=>Number(l.lote)===lote)){const fiscais=documentosPedido.itens_fiscais.filter(i=>Number(i.Lote)===lote);lotesBase.push({lote,operacao_lote:n.venda_futura?1:null,itens:fiscais.length,quantidade:fiscais.reduce((q,i)=>q+Number(i.quantidade),0),valor:fiscais.reduce((q,i)=>q+Number(i.quantidade)*Number(itensCompletos.find(p=>Number(p.sequencia)===Number(i.sequencia)&&Number(p.codigo)===Number(i.codigo))?.valor_unitario??i.valor_unitario??0),0),liberado_em:null});}}
  const nomeEtapaLote=(e:number)=>etapasExpedicao.find(v=>v.codigo===(e===451?'EM_SEPARACAO':e===501?'SEPARADO':e===701?'ENTREGUE_RETIRADA':[301,351,352,401].includes(e)?'AGUARDANDO_SEPARACAO':[251,261,262].includes(e)?'EM_FATURAMENTO':'EM_APROVACAO'))!.nome;
  const cotacaoPendenteDoLote=(lote:number)=>fontes.some(f=>Number(f.lote)===lote&&Number(f.pendente)===1);
  const lotes_relacionados=lotesBase.map(v=>{const notas=documentosPedido.notas.filter(n=>n.lotes.includes(Number(v.lote))),cancelada=notas.some(n=>n.cancelada)&&!notas.some(n=>!n.cancelada),devolucao=documentosPedido.devolucoes_lotes.find(l=>Number(l.lote)===Number(v.lote)),devolvida=Boolean(devolucao&&Number(devolucao.devolvida)>=Number(devolucao.quantidade));const etapa=cancelada?'NF-e cancelada':devolvida?'Estorno de devolução':notas.some(n=>n.venda_futura)&&Number(v.operacao_lote)===1?'Venda Futura NF-e emitida':cotacaoPendenteDoLote(Number(v.lote))&&[v.estagio_minimo,v.estagio_maximo].every(e=>[251,261,262].includes(Number(e)))?'Em cotação de frete':[...new Set([nomeEtapaLote(Number(v.estagio_minimo)),nomeEtapaLote(Number(v.estagio_maximo))])].join(' / ');return {...v,operacao_lote:v.operacao_lote??(notas.some(n=>n.venda_futura)?1:notas.some(n=>!n.cancelada&&n.entrada_saida==='S')?0:null),etapa,itens:Number(v.itens),quantidade:Number(v.quantidade),estornado:cancelada||devolvida,tem_estorno:cancelada||Boolean(devolucao),status_estorno:cancelada?'NF-e cancelada':devolucao?devolvida?'Estorno de devolução':'Estorno de devolução parcial':null};});
  const pendencia=sets[7]?.[0]??{quantidade:0,itens:0,entrega_parcial:0};
  const parcial=lotes_relacionados.filter(l=>!l.estornado).length>1||(lotes_relacionados.some(l=>!l.estornado)&&Number(pendencia.quantidade)>0)||Number(pendencia.entrega_parcial)>0;
  const {usuario_alteracao_decis,...dadosPedido}=pedido;
  const nomesEtapa=(estagio:number)=>estagio===451?'Em separação':estagio===501?'Separado':[301,351,352,401].includes(estagio)?'Aguard. início da separação':[251,261,262].includes(estagio)?'Em faturamento':estagio===701?'Mercadoria entregue / retirada':'Em aprovação';
  const somenteVendaFutura=d.lote!==null&&documentosLote.notas.some(n=>n.venda_futura&&!n.cancelada)&&!documentosLote.notas.some(n=>!n.cancelada&&n.entrada_saida==='S'&&!n.venda_futura);
  if(somenteVendaFutura){for(const i of itens)i.situacao='Venda Futura NF-e emitida';const relacionado=lotes_relacionados.find(l=>Number(l.lote)===d.lote);if(relacionado)relacionado.etapa='Venda Futura NF-e emitida';}
  const remessaAtual=lotesBase.find(v=>Number(v.lote)===d.lote&&Number(v.operacao_lote)===2&&[v.estagio_minimo,v.estagio_maximo].every(e=>[251,261,262].includes(Number(e))));
  if(remessaAtual&&!documentosLote.notas.some(n=>!n.cancelada&&n.entrada_saida==='S'&&!n.venda_futura))for(const i of itens)if([301,351,352,401].includes(Number(i.estagio))){i.estagio=Number(remessaAtual.estagio_minimo);i.situacao=cotacaoPendenteDoLote(Number(d.lote))?'Em cotação de frete':'Em faturamento';}
  const etapasAtuais=[...new Set(itens.map(i=>nomesEtapa(Number(i.estagio))))];
  const estornoLote=lotes_relacionados.find(l=>Number(l.lote)===d.lote&&l.tem_estorno);
  const documentosAtuais=[...fatos.flatMap(f=>[...(f.carga_id?[{etapa:'Em carga',em:f.carga_em}]:[]),...(f.mdfe_id?[{etapa:'Em carga',em:f.mdfe_em}]:[]),...(f.edi_id?[{etapa:['ENVIADO','TRANSMITIDO','PROCESSADO'].includes(String(f.edi_status).toUpperCase())?'Aguard. retirada':'Em carga',em:f.edi_em}]:[])]),...documentosLote.ctes.map(c=>({etapa:'CT-e emitido',em:String(c.ocorreu_em)+'-03:00'}))].sort((x,y)=>new Date(String(y.em)).getTime()-new Date(String(x.em)).getTime());
  const etapaAtual=estornoLote?estornoLote.status_estorno:d.lote===null?'Aguardando alocação do Fluxo':somenteVendaFutura?'Venda Futura NF-e emitida':entregasConfirmadas.length>0&&documentosPedido.itens_entregues_integracao.filter(i=>d.lote===null||Number(i.lote)===d.lote).reduce((q,i)=>q+Number(i.quantidade),0)>=resumo_lote.quantidade&&resumo_lote.quantidade>0?'Mercadoria entregue / retirada':etapasAtuais.includes('Mercadoria entregue / retirada')?'Mercadoria entregue / retirada':documentosAtuais.length?documentosAtuais[0].etapa:etapasAtuais.includes('Em separação')?'Em separação':documentosLote.ctes.length?'CT-e emitido':fatos.some(f=>f.edi_id)?'Em EDI':fatos.some(f=>f.mdfe_id)?'MDF-e emitido':fatos.some(f=>f.carga_id)?'Em carga':cotacaoPendenteDoLote(Number(d.lote))&&etapasAtuais.every(e=>e==='Em faturamento')?'Em cotação de frete':etapasAtuais.join(' / ')||'Em andamento';
  const limparDocumento=({usuario_decis,...n}:Record<string,any>)=>({...n,usuario:nomes.get(Number(usuario_decis))??'Responsável não informado'});
  const dadosDocumentos={itens:documentosPedido.itens_notas,referencias:documentosPedido.referencias,notas_pedido:documentosPedido.notas.map(limparDocumento)};
  const documentosResumo={...dadosDocumentos,notas:documentosLote.notas.map(limparDocumento),ctes:documentosLote.ctes.map(limparDocumento)};
  const documentosCompleto={...dadosDocumentos,notas:documentosPedido.notas.map(limparDocumento),ctes:documentosPedido.ctes.map(limparDocumento)};
  const statusDoLote=d.lote==null?documentosPedido.status_integracoes:statusIntegracoesDasNotas(documentosPedido.integracoes,documentosResumo.notas.filter((n:any)=>!n.cancelada).map((n:any)=>Number(n.numero)));
  const resultado=await aplicarRegularizacaoDetalhe(empresa,{status_integracoes:statusDoLote,estorno:estornoLote?{descricao:estornoLote.status_estorno}:null,etapa_atual:etapaAtual,entregas_confirmadas:entregasConfirmadas,rastreio:documentosPedido.rastreio,operacoes_hub:await resumirOperacoesHubExpedicao(empresa,fatos),documentos:documentosResumo,documentos_pedido:documentosCompleto,primeira_nota_venda_futura:documentosPedido.primeira_nota_venda_futura,pedido:{...dadosPedido,data_limite_envio:documentosPedido.data_limite_envio,tem_servico:Number(pedido.total_servicos)>0,ultima_alteracao_por:usuario_alteracao_decis==null?null:nomes.get(Number(usuario_alteracao_decis))??'Responsável não informado'},lote:d.lote,cotacao_id:cotacao,itens,resumo_lote,pedido_completo,parcial,lotes_relacionados,pendencia:{quantidade:Number(pendencia.quantidade),itens:Number(pendencia.itens),valor:Number(pendencia.valor??0)},
   historico:[...historicoEntregas,...agruparHistoricoExpedicao(historico,itens),...documentosHistorico,...devolucoes.map(v=>({descricao:'Produto devolvido ao estoque',ocorreu_em:v.ocorreu_em,usuario:nomes.get(Number(v.usuario_decis))??'Responsável não informado',origem:'DECIS',escopo:'LOTE',lote:d.lote,observacao:'2908 · E - Troca/Devolução · Romaneio '+v.romaneio+' · Filial '+v.filial,produtos:[{codigo:v.item,descricao:itens.find(i=>Number(i.codigo)===Number(v.item))?.descricao??'Produto '+v.item,quantidade:Number(v.quantidade)}]}))],devolucoes:devolucoes.map(({usuario_decis,...v})=>({...v,usuario:nomes.get(Number(usuario_decis))??'Responsável não informado'})),observacoes:sets[3]??[],fontes:{pedido:'DECIS',usuarios:'Hub; autores Decis resolvidos pela matrícula',cotacao:'CONTROL S HUB'}},d,regularizacoes);
  const detalhe:Record<string,any>=aplicarEntregasIntegracaoDetalhe(aplicarCiclosPedido(resultado,documentosPedido,nomes,d),documentosPedido);
  detalhe.produtos_alterados_fluxo=alteracoesProdutos;

  detalhe.cancelamento_logistica=(detalhe.historico??[]).filter((h:any)=>Number(h.tipo_alteracao)===26).sort((a:any,b:any)=>String(a.ocorreu_em).localeCompare(String(b.ocorreu_em))).at(-1)??null;
  detalhe.possivel_cancelamento=!!detalhe.cancelamento_logistica||possivelCancelamento(...(detalhe.observacoes??[]).flatMap((o:any)=>[o.observacao,o.observacao_interna]));
  const dispensados=await produtosSemSerie(empresa,{conexao:a.conexao,empresa:a.empresa});const semSerie=Number(detalhe.pedido.valor_pedido)===0.01||Number(detalhe.pedido.valor_pedido)===0.1?new Set<string>():dispensados;
  const movimentosConferencia=[...(detalhe.pedido_completo?.movimentos_serie??detalhe.movimentos_serie??[]).filter((m:any)=>!semSerie.has(String(m.codigo))),...documentosPedido.romaneios.filter((m:any)=>semSerie.has(String(m.codigo)))];
  const conferencia=apurarConferenciaPedido(detalhe.pedido_completo.itens,movimentosConferencia,semSerie);detalhe.conferencia_pedido={...conferencia,produtos:conferencia.produtos.map(({movimentos,...p}:any)=>p)};
  const {rows:[conferenciaProcessada]}=await banco.query("SELECT dados FROM logistica_expedicao_conferencias_cards WHERE empresa_id=$1 AND pedido_sequencial=$2 AND lote=$3",[empresa,d.pedido_sequencial,d.lote??0]);
  aplicarSituacaoComercialDetalhe(detalhe,documentosPedido.itens_decis);
  detalhe.pedido.ultima_conferencia_em=d.lote!=null?(conferenciaProcessada?.dados?.conferencia_completa?conferenciaProcessada.dados.ultima_conferencia_em:null):conferencia.fechado?documentosPedido.romaneios.filter((m:any)=>Number(m.instrucao)===2902&&m.situacao==='E'&&m.status_estoque==='E'&&Number(m.quantidade)>0).map((m:any)=>String(m.ocorreu_em??'')).filter(Boolean).sort().at(-1)??null:null;
  const nomeAtual=(v:string)=>v==='Separado'?'Equipamento Conferido':v==='Mercadoria entregue / retirada'?'Equipamento Entregue/ Retirada':v;
  detalhe.etapa_atual=nomeAtual(detalhe.etapa_atual);
  detalhe.lotes_relacionados=detalhe.lotes_relacionados?.map((l:any)=>({...l,etapa:nomeAtual(l.etapa)}));
  const etapa=etapasExpedicao.find(e=>e.nome===detalhe.etapa_atual)?.codigo;
  const passouSeparado=(documentosPedido.itens_lotes_serie??[]).some(i=>(d.lote==null||Number(i.lote)===Number(d.lote))&&Number(i.estagio)>=501);
  detalhe.etiquetas=etiquetasCardExpedicao({...detalhe.pedido,etapa,parcial:detalhe.parcial,
   pedido_cancelado:String(detalhe.pedido.situacao_pedido??'').startsWith('C'),
   etiquetas:detalhe.devolucao?.ativa?[detalhe.devolucao.etiqueta]:[]},statusDoLote??{intelipost:null,anymarket:null},passouSeparado)
   .filter(t=>!t.startsWith('Any - ')&&!t.startsWith('Intelipost - ')||t==='Intelipost - Sem Envio');
  return enriquecerDivergenciasDetalhe(empresa,await completarDetalheRetorno(a.pool,a.empresa,await enriquecerDetalheTroca(empresa,detalhe,d,a.pool,a.empresa),d,nomes,empresa),d);
 }finally{await a.pool.close();}
}

export async function validarConfiguracaoExpedicao(empresa:number,body:unknown){
 const d=config.parse(body);validarConsultas(d.consultas);
 const r=await executarColuna(empresa,filtros.parse({etapa:'EM_APROVACAO',data_inicial:new Date().getFullYear()+'-01-01'}),d.consultas);
 await lerPostgres(d.consultas.historico_hub,[empresa,'']);
 await executarServicosExpedicao(empresa,{etapa:'AGUARDANDO_NFSE'},d.consultas.servicos_decis,2147483647);
 await lerPostgres(d.consultas.operacao_hub,[empresa,null,null,'[]',false]);
 const a=await abrirDecisIdentificacao(empresa);
 try{
  const detalhe=await a.pool.request().input('empresa_contexto',sql.Int,a.empresa)
   .input('pedido_sequencial',sql.Int,2147483647).input('lote',sql.Int,null).input('regularizacoes_hub',sql.NVarChar(sql.MAX),'<regularizacoes/>').query(d.consultas.detalhe);
  if((detalhe.recordsets as any[]).length<4)throw new Error('O SQL de detalhe deve retornar pedido, itens, histórico e observações.');
 }finally{await a.pool.close();}
 return {consulta_ms:r.consulta_ms,linhas_amostra:r.linhas.length,total:r.total,validado_em:new Date().toISOString()};
}

export async function salvarConfiguracaoExpedicao(empresa:number,usuario:number,body:unknown){
 const d=config.parse(body);
 const validacao=await validarConfiguracaoExpedicao(empresa,d),c=await banco.connect();
 try{
  await c.query('BEGIN');
  await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['workflow-expedicao:sql:'+empresa]);
  const atual=await obterConfiguracaoExpedicao(empresa);
  if(atual.versao!==d.versao)throw new Error('As consultas foram alteradas por outro usuário. Recarregue a configuração.');
  const {rows:[modulo]}=await c.query("SELECT id FROM modulos WHERE codigo='LOGISTICA'");
  const {rows:[anterior]}=await c.query('SELECT valor FROM logistica_configuracoes WHERE empresa_id=$1 AND modulo_id=$2 AND chave=$3 FOR UPDATE',[empresa,modulo.id,chave]);
  const historico=[...(anterior?.valor?.historico??[]),{consultas:atual.consultas,versao:atual.versao,substituido_em:new Date().toISOString(),usuario_id:usuario}].slice(-20);
  const valor={consultas:d.consultas,versao:randomUUID(),historico,validacao};
  await c.query(`INSERT INTO logistica_configuracoes(empresa_id,modulo_id,chave,valor,sensivel,alterado_em,alterado_por_usuario_id)
   VALUES($1,$2,$3,$4::JSONB,FALSE,NOW(),$5)
   ON CONFLICT(empresa_id,modulo_id,chave) DO UPDATE SET valor=EXCLUDED.valor,alterado_em=NOW(),alterado_por_usuario_id=EXCLUDED.alterado_por_usuario_id`,
  [empresa,modulo.id,chave,JSON.stringify(valor),usuario]);
  await c.query('COMMIT');cache.clear();
  return {...await obterConfiguracaoExpedicao(empresa),validacao};
 }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
}

export async function localizarPedidoExpedicao(empresa:number,query:unknown){
 const d=z.object({pedido:z.union([z.string(),z.number()]).transform(String).pipe(z.string().trim().min(1).max(120))}).parse(query),numero=/^[0-9]+$/.test(d.pedido)&&Number(d.pedido)>0&&Number(d.pedido)<=2147483647?Number(d.pedido):null,a=await abrirDecisIdentificacao(empresa);
 try{return (await Object.assign(a.pool.request(),{overrides:{requestTimeout:10000}}).input('empresa',sql.Int,a.empresa).input('pedido',sql.Int,numero).input('referencia',sql.NVarChar(120),d.pedido).query(`SET TRANSACTION ISOLATION LEVEL READ UNCOMMITTED;SET LOCK_TIMEOUT 1000;SET DEADLOCK_PRIORITY LOW;
 SELECT P.PEDIDO AS pedido,P.PEDIDOSEQUENCIAL AS pedido_sequencial,P.FILIAL AS filial,RTRIM(C.NOME) AS cliente,RTRIM(V.NOME) AS vendedor,L.lote
 FROM dbo.VDPVENDAC P JOIN dbo.CGPESSOA C ON C.PESSOA=P.PESSOA LEFT JOIN dbo.CGPESSOA V ON V.PESSOA=P.VENDEDOR
 OUTER APPLY(SELECT MIN(A.Lote) AS lote FROM dbo.VDPVendaLoteItem A WHERE A.PedidoSequencial=P.PEDIDOSEQUENCIAL AND A.Lote>0) L
 WHERE P.EMPRESA=@empresa AND (P.PEDIDO=@pedido OR EXISTS(SELECT 1 FROM dbo.VDPVendaCodigoAuxiliar A WHERE A.Empresa=P.EMPRESA AND A.Filial=P.FILIAL AND A.Colecao=P.COLECAO AND A.Pessoa=P.PESSOA AND A.Pedido=P.PEDIDO AND A.FlagPerfilCodigo=901 AND LTRIM(RTRIM(A.CodigoAuxiliar)) COLLATE Latin1_General_CI_AI=@referencia)) AND P.DATA_EMISSAO>=CONVERT(DATE,'20250101',112) ORDER BY P.PEDIDOSEQUENCIAL OPTION(RECOMPILE,MAXDOP 1);`)).recordset.map(r=>({...r,id:'CONSULTA:'+r.pedido_sequencial,consulta_pedido:'1'}));}finally{await a.pool.close();}
}

async function lerFonteColunaExpedicao(empresa:number,d:Filtros,consultas:Consultas,limite?:number):Promise<Coluna>{
 if(['DEVOLUCAO','AGUARDANDO_CANCELAMENTO_DEVOLUCAO','AGUARDANDO_RETORNO'].includes(d.etapa))return colunaDevolucao(empresa,d,consultas,limite);
 if(d.etapa==='AGUARDANDO_NFSE'||d.etapa==='NFSE_EMITIDA')return executarServicosExpedicao(empresa,d,consultas.servicos_decis,null,limite);
 if(!d.nao_etapas&&['AGUARDANDO_SEPARACAO','EM_SEPARACAO'].includes(d.etapa))return colunaSeparacaoWorkflow(empresa,d,limite);
 return executarColuna(empresa,d,consultas,limite);
}

async function carregarFonteReplica(empresa:number,d:Filtros,consultas:Consultas):Promise<Coluna>{
 const inicio=Date.now();
 const particionarHistorico=d.entrada_inicial==='2025-01-01'&&['CTE_EMITIDO','ENTREGUE_RETIRADA'].includes(d.etapa);
 if(d.etapa!=='SEPARADO'&&!particionarHistorico){
  try{return await lerFonteColunaExpedicao(empresa,d,consultas,50000);}
  catch(erro){
   if(!/timeout|timed out|etimeout/i.test(erro instanceof Error?erro.message:String(erro)))throw erro;
  }
 }
 const resultado:Coluna={etapa:d.etapa,linhas:[],total:0,valor:0,quantidade:0,cubagem:0,itens_sem_cubagem:0,consulta_ms:0,atualizado_em:''};
 const hoje=new Date().toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'});
 const ultimoMes=new Date(hoje.slice(0,7)+'-01T00:00:00Z');
 ultimoMes.setUTCMonth(ultimoMes.getUTCMonth()+1);
 const fimExclusivo=ultimoMes.toISOString().slice(0,10);
 const consultarFaixa=async(data_inicial:string,data_final:string|null):Promise<void>=>{
  try{
   const parte=await lerFonteColunaExpedicao(empresa,{...d,data_inicial,data_final},consultas,50000);
   if(parte.total!==parte.linhas.length)throw new Error('A carga retornou um período incompleto.');
   resultado.linhas.push(...parte.linhas);
   for(const campo of ['total','valor','quantidade','cubagem','itens_sem_cubagem'] as const)resultado[campo]+=parte[campo];
  }catch(erro){
   const milissegundosDia=86400000;
   const primeiro=Date.parse(data_inicial+'T00:00:00Z');
   const ultimo=Date.parse((data_final??hoje)+'T00:00:00Z');
   const dias=Math.floor((ultimo-primeiro)/milissegundosDia);
   if(dias<7||!/timeout|timed out|etimeout/i.test(erro instanceof Error?erro.message:String(erro)))throw erro;
   const centro=primeiro+Math.floor(dias/2)*milissegundosDia;
   await consultarFaixa(data_inicial,new Date(centro).toISOString().slice(0,10));
   await consultarFaixa(new Date(centro+milissegundosDia).toISOString().slice(0,10),data_final);
  }
 };

 for(const mes=new Date('2025-01-01T00:00:00Z');mes.toISOString().slice(0,10)<fimExclusivo;){
  const data_inicial=mes.toISOString().slice(0,10);
  mes.setUTCMonth(mes.getUTCMonth()+(d.etapa==='SEPARADO'?1:3));
  const data_final=mes.toISOString().slice(0,10)>=fimExclusivo?null:new Date(mes.getTime()-86400000).toISOString().slice(0,10);
  await consultarFaixa(data_inicial,data_final);
 }
 const especiais=['DEVOLUCAO','AGUARDANDO_CANCELAMENTO_DEVOLUCAO','AGUARDANDO_RETORNO','AGUARDANDO_NFSE','NFSE_EMITIDA','AGUARDANDO_SEPARACAO','EM_SEPARACAO'];
 const dataTexto=(v:unknown)=>v instanceof Date?v.toISOString():String(v??'');
 resultado.linhas.sort((a,b)=>dataTexto(a.entrou_em).localeCompare(dataTexto(b.entrou_em))||
  (especiais.includes(d.etapa)?Number(a.pedido_sequencial)-Number(b.pedido_sequencial):Number(a.pedido)-Number(b.pedido))||
  Number(a.lote??0)-Number(b.lote??0)||Number(a.pedido_sequencial)-Number(b.pedido_sequencial)||
  String(a.documento_servico??'').localeCompare(String(b.documento_servico??'')));
 resultado.consulta_ms=Date.now()-inicio;
 resultado.atualizado_em=new Date().toISOString();
 return resultado;
}

const reconciliacoesPedido=new Map<string,{ate:number;promessa:Promise<unknown>}>();
export async function etapasPedidoReplicaExpedicao(empresa:number,query:unknown,reconciliar=true):Promise<{etapas:string[]}>{
 const {pedido}=z.object({pedido:z.union([z.string(),z.number()]).transform(String).pipe(z.string().trim().min(1).max(120))}).parse(query);
 const numero=/^[0-9]+$/.test(pedido)&&Number(pedido)>0&&Number(pedido)<=2147483647?Number(pedido):null;
 const {rows}=await banco.query(`WITH alvo AS MATERIALIZED (
 SELECT pedido_sequencial,dados FROM logistica_expedicao_pedidos_busca B WHERE empresa_id=$1
 AND ((dados->>'pedido')::bigint=$3 OR dados->'pedidos_origem' @> jsonb_build_array($3::bigint)
 OR EXISTS(SELECT 1 FROM jsonb_array_elements_text(COALESCE(B.dados->'codigos_marketplace','[]'::jsonb)) M(codigo) WHERE lower(trim(M.codigo))=lower($2))))
 SELECT DISTINCT C.etapa FROM logistica_expedicao_cards C WHERE C.empresa_id=$1 AND (C.pedido=$3 OR EXISTS(SELECT 1 FROM alvo A WHERE A.pedido_sequencial=(C.dados->>'pedido_sequencial')::bigint))
 UNION SELECT CASE WHEN dados->>'troca_retorno_confirmado'='true' THEN 'DEVOLUCAO' ELSE 'AGUARDANDO_RETORNO' END FROM alvo WHERE dados->>'pedido_troca'='true'
 UNION SELECT 'DEVOLUCAO' FROM alvo WHERE dados->>'status_pedido' LIKE 'C%'
 UNION SELECT 'PENDENCIAS_ESTOQUE' FROM logistica_expedicao_divergencias_estoque A WHERE A.empresa_id=$1 AND A.ativa AND (A.pedido=$3 OR EXISTS(SELECT 1 FROM alvo B WHERE B.pedido_sequencial=A.pedido_sequencial))`,[empresa,pedido,numero]);
 if(!rows.length&&reconciliar){const chave=empresa+':'+pedido.toUpperCase(),agora=Date.now();let trabalho=reconciliacoesPedido.get(chave);
  if(!trabalho||trabalho.ate<agora){const promessa=(async()=>{for(const alvo of (await localizarPedidoExpedicao(empresa,{pedido})).slice(0,10))await atualizarDetalheExpedicao(empresa,{pedido_sequencial:Number(alvo.pedido_sequencial),lote:alvo.lote??null});})();trabalho={ate:agora+30000,promessa};reconciliacoesPedido.set(chave,trabalho);if(reconciliacoesPedido.size>200)for(const[k,v]of reconciliacoesPedido)if(v.ate<agora)reconciliacoesPedido.delete(k);}
  await trabalho.promessa;return etapasPedidoReplicaExpedicao(empresa,query,false);
 }
 const etapas=[...new Set(rows.map(r=>String(r.etapa)).filter(e=>etapasExpedicao.some(v=>v.codigo===e&&v.integrada)))];if(etapas.length&&!etapas.includes('PENDENCIAS_ESTOQUE'))etapas.push('PENDENCIAS_ESTOQUE');return{etapas};
}

const atualizacoesSeparacao=new Map<string,Promise<unknown>>();
// Só uma leitura por etapa: cliques simultâneos compartilham a mesma atualização.
export function atualizarEtapaSeparacao(empresa:number,etapa:string):Promise<unknown>{return atualizarEtapaWorkflow(empresa,etapa);}
export function atualizarEtapaWorkflow(empresa:number,etapa:string):Promise<unknown>{
 if(!etapasExpedicao.some(e=>e.codigo===etapa&&e.integrada))throw new Error('Etapa de expedição inválida.');
 const chave=empresa+':'+etapa,pendente=atualizacoesSeparacao.get(chave);if(pendente)return pendente;
 const tarefa=sincronizarColunaExpedicao(empresa,etapa,false,false,true).then(r=>{
  if(!r)throw new Error('Esta etapa já está sendo atualizada do Decis. Aguarde alguns instantes e tente novamente.');
  cacheConsultaSeparacao.invalidar(empresa);return r;
 }).finally(()=>{if(atualizacoesSeparacao.get(chave)===tarefa)atualizacoesSeparacao.delete(chave);});
 atualizacoesSeparacao.set(chave,tarefa);return tarefa;
}

export async function sincronizarColunaExpedicao(empresa:number,etapa:string,historicoCompleto=false,renovarFinalizacao=false,prioritaria=false){
 if(etapa==='PENDENCIAS_ESTOQUE')return sincronizarDivergenciasEstoque(empresa,prioritaria);
 if(!etapasExpedicao.some(e=>e.codigo===etapa&&e.integrada))throw new Error('Etapa de expedição inválida.');
 const d=normalizarFiltrosExpedicao({etapa});
 if(historicoCompleto&&d.entrada_inicial)d.entrada_inicial='2025-01-01';
 return (prioritaria?comVagaLeituraExpedicao:comVagaManutencaoExpedicao)(empresa,async()=>{
  const conexao=await banco.connect();
  const chave='sincronizar-expedicao:'+empresa+':'+etapa;
  try{
   const {rows:[trava]}=await conexao.query('SELECT pg_try_advisory_lock(hashtextextended($1,0)) AS obtida,(SELECT atualizado_em::text FROM logistica_expedicao_sincronizacoes WHERE empresa_id=$2 AND etapa=$3) AS anterior',[chave,empresa,etapa]);
   if(!trava?.obtida){
    if(!prioritaria)return null;
    // A integração periódica já lê esta etapa: aguarda sua publicação, sem duplicar a consulta.
    const inicio=Date.now();
    while(Date.now()-inicio<50000){
     const {rows:[pronta]}=await conexao.query('SELECT totais FROM logistica_expedicao_sincronizacoes WHERE empresa_id=$1 AND etapa=$2 AND atualizado_em>$3::timestamptz',[empresa,etapa,trava.anterior]);
     if(pronta?.totais)return {etapa,total:Number(pronta.totais.total),consulta_ms:Date.now()-inicio,compartilhada:true};
     await new Promise(resolve=>setTimeout(resolve,500));
    }
    throw new Error('A atualização desta etapa no Decis ainda não terminou. Os dados anteriores foram preservados; tente atualizar em instantes.');
   }
   await conexao.query('UPDATE logistica_expedicao_sincronizacoes SET ultima_tentativa_em=now() WHERE empresa_id=$1 AND etapa=$2',[empresa,etapa]);
   const c=await obterConfiguracaoExpedicao(empresa);
   if(['DEVOLUCAO','AGUARDANDO_RETORNO','AGUARDANDO_CANCELAMENTO_DEVOLUCAO'].includes(d.etapa))c.versao+=':retornos-v2';
   const r=await carregarFonteReplica(empresa,d,c.consultas);
   await gravarReplicaExpedicao(empresa,etapa,c.versao,d.entrada_inicial,d.entrada_final,r,null,null,renovarFinalizacao);
   return {etapa,total:r.total,consulta_ms:r.consulta_ms};
  }finally{
   try{await conexao.query('SELECT pg_advisory_unlock(hashtextextended($1,0))',[chave]);}
   catch(erro){conexao.release(true);throw erro;}
   conexao.release();
  }
 });
}

export async function sincronizarPedidoCotacaoExpedicao(empresa:number,pedido:number){
 return sincronizarPedidoEtapasExpedicao(empresa,pedido,['EM_COTACAO','EM_FATURAMENTO']);
}
export async function sincronizarPedidoSaidaExpedicao(empresa:number,pedido:number,incluirRetornos=false){
 return sincronizarPedidoEtapasExpedicao(empresa,pedido,['AGUARDANDO_SEPARACAO','EM_SEPARACAO','SEPARADO',...(incluirRetornos?['AGUARDANDO_RETORNO','AGUARDANDO_CANCELAMENTO_DEVOLUCAO','DEVOLUCAO']:[])]);
}
export async function sincronizarPedidoEtapasExpedicao(empresa:number,pedido:number,etapas:string[]){
 const cfg=await obterConfiguracaoExpedicao(empresa);
 if(cfg.personalizada)return false;
 const {rows}=await banco.query(`
  SELECT etapa,finalizacao_inicial,finalizacao_final FROM logistica_expedicao_sincronizacoes
  WHERE empresa_id=$1 AND etapa=ANY($2::text[]) AND versao=$3||CASE WHEN etapa IN('AGUARDANDO_RETORNO','AGUARDANDO_CANCELAMENTO_DEVOLUCAO','DEVOLUCAO') THEN ':retornos-v2' ELSE '' END AND totais IS NOT NULL
 `,[empresa,etapas,cfg.versao]);
 if(rows.length!==etapas.length)return false;
 await comVagaManutencaoExpedicao(empresa,async()=>{
  for(const chave of cotacoesCache.keys()){
   const [dono,parametros]=JSON.parse(chave);
   if(dono===empresa&&parametros[3]===String(pedido))cotacoesCache.delete(chave);
  }
  const resultados:Coluna[]=[];
  for(const etapa of etapas){
   const filtro=normalizarFiltrosExpedicao({etapa,pedido});
   const coluna=await lerFonteColunaExpedicao(empresa,filtro,cfg.consultas,50000);
   if(coluna.total!==coluna.linhas.length)throw new Error('Consulta incremental do Workflow incompleta. Os dados anteriores foram preservados.');
   resultados.push(coluna);
  }
  const cliente=await banco.connect();
  try{
   await cliente.query('BEGIN');
   for(const coluna of resultados){const periodo=rows.find(r=>r.etapa===coluna.etapa)!;await gravarReplicaExpedicao(empresa,coluna.etapa,cfg.versao+(['AGUARDANDO_RETORNO','AGUARDANDO_CANCELAMENTO_DEVOLUCAO','DEVOLUCAO'].includes(coluna.etapa)?':retornos-v2':''),periodo.finalizacao_inicial,periodo.finalizacao_final,coluna,[pedido],cliente);}
   await cliente.query('COMMIT');
  }catch(erro){
   await cliente.query('ROLLBACK');
   throw erro;
  }finally{cliente.release();}
 });
 return true;
}

export async function sincronizarPassagensBuscaExpedicao(empresa:number){
 const configuracao=await obterConfiguracaoExpedicao(empresa);
 const meses=new Date(new Date().toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'}).slice(0,7)+'-01T00:00:00Z');
 meses.setUTCMonth(meses.getUTCMonth()+1);
 const fim=meses.toISOString().slice(0,10);
 const resultado:Record<string,any>[]=[];
 for(const mes=new Date('2025-01-01T00:00:00Z');mes.toISOString().slice(0,10)<fim;){
  const data_inicial=mes.toISOString().slice(0,10);
  mes.setUTCMonth(mes.getUTCMonth()+3);
  const data_final=mes.toISOString().slice(0,10)>=fim?null:new Date(mes.getTime()-86400000).toISOString().slice(0,10);
  const d=normalizarFiltrosExpedicao({etapa:'METADADOS',data_inicial,data_final});
  // O código interno não participa do seletor nem da lista de exclusões de etapas.
  const linhas=await comVagaManutencaoExpedicao(empresa,()=>executarColuna(empresa,{...d,nao_etapas:'METADADOS'},configuracao.consultas,50000,45000,true));
  resultado.push(...linhas as unknown as Record<string,any>[]);
  console.info('BUSCA_PASSAGENS_PERIODO',data_inicial,(linhas as unknown as any[]).length);
 }
 const c=await banco.connect();
 try{
  await c.query('BEGIN');
  await c.query("SET LOCAL lock_timeout='2s'; SET LOCAL statement_timeout='30s'");
  await c.query("DELETE FROM logistica_expedicao_passagens_busca WHERE empresa_id=$1 AND etapa<>'PENDENCIAS_ESTOQUE'",[empresa]);
  for(let i=0;i<resultado.length;i+=1000)await c.query(`
   INSERT INTO logistica_expedicao_passagens_busca
   SELECT DISTINCT $1::bigint,(R->>'pedido_sequencial')::bigint,(R->>'lote')::bigint,R->>'etapa'
   FROM jsonb_array_elements($2::jsonb) R ON CONFLICT DO NOTHING
  `,[empresa,JSON.stringify(resultado.slice(i,i+1000))]);
  await c.query(`INSERT INTO logistica_expedicao_passagens_controle VALUES($1,clock_timestamp())
   ON CONFLICT(empresa_id) DO UPDATE SET atualizado_em=excluded.atualizado_em`,[empresa]);
  await c.query('COMMIT');
  return {passagens:resultado.length};
 }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
}



// Explicit refresh: invalidate only this order, then reconcile its affected snapshots.
export async function atualizarDetalheExpedicao(empresa:number,query:unknown){
 const d=z.object({pedido_sequencial:z.coerce.number().int().positive(),lote:numero,etapa:z.string().default(''),consulta_pedido:z.enum(['0','1']).default('0'),servico_documento:z.string().max(180).default(''),regularizacao_documento:z.string().max(160).default('')}).parse(query);
 const limpar=async(pedido:number)=>{
  for(const k of detalheCache.keys()){const [e,q]=JSON.parse(k);if(e===empresa&&Number(q.pedido_sequencial)===d.pedido_sequencial)detalheCache.delete(k);}
  for(const k of cotacoesCache.keys()){const [e,q]=JSON.parse(k);if(e===empresa&&q[3]===String(pedido))cotacoesCache.delete(k);}
  for(const k of documentosCache.keys()){const [e,,p]=JSON.parse(k);if(e===empresa&&Number(p)===pedido)documentosCache.delete(k);}
  await banco.query("DELETE FROM logistica_expedicao_detalhes WHERE empresa_id=$1 AND (chave::jsonb->1->>'pedido_sequencial')::bigint=$2",[empresa,d.pedido_sequencial]);
 };
 await sincronizarBuscaExpedicao(empresa,[d.pedido_sequencial]);
 const {rows:[busca]}=await banco.query("SELECT (dados->>'pedido')::bigint AS pedido FROM logistica_expedicao_pedidos_busca WHERE empresa_id=$1 AND pedido_sequencial=$2",[empresa,d.pedido_sequencial]);
 if(!busca)throw new Error('Pedido não encontrado no Decis.');
 const pedido=Number(busca.pedido);await sincronizarDivergenciasEstoque(empresa,true,[pedido]);
 await limpar(pedido);const detalhe=await detalheExpedicao(empresa,d);
 const {rows:anteriores}=await banco.query("SELECT DISTINCT etapa FROM logistica_expedicao_cards WHERE empresa_id=$1 AND pedido=$2",[empresa,pedido]);
 const destino=etapasExpedicao.find(e=>e.nome===detalhe.etapa_atual)?.codigo;
 const etapasRetorno=(!destino||destino==='PENDENCIAS_ESTOQUE')&&/cancelad|estorno|devolu[cç][aã]o/i.test(String(detalhe.estorno?.descricao??detalhe.etapa_atual??''))?['AGUARDANDO_RETORNO','AGUARDANDO_CANCELAMENTO_DEVOLUCAO','DEVOLUCAO']:[];
 const etapas=[...new Set([...anteriores.map(x=>x.etapa),d.etapa,destino,...etapasRetorno].filter((e):e is string=>Boolean(e)&&e!=='PENDENCIAS_ESTOQUE'&&etapasExpedicao.some(x=>x.codigo===e&&x.integrada)))];
 if(etapas.length&&!await sincronizarPedidoEtapasExpedicao(empresa,pedido,etapas))throw new Error('A carga inicial das etapas ainda está sendo atualizada. Tente novamente em instantes.');
 cacheConsultaSeparacao.invalidar(empresa);
 for(const k of cache.keys())if(JSON.parse(k)[0]===empresa)cache.delete(k);
 return {detalhe,etapas:[...new Set([...etapas,'PENDENCIAS_ESTOQUE'])],pedido_sequencial:d.pedido_sequencial,atualizado_em:new Date().toISOString()};
}

// Mesma consulta e elegibilidade do Kanban; o detalhamento só é solicitado pela análise.
export async function fonteAnaliseExpedicao(empresa:number,etapa:string,dataInicial:string|null,dataFinal:string|null){
 const d=filtros.parse({etapa,data_inicial:dataInicial,data_final:dataFinal,entrada_inicial:null,entrada_final:null,pagina:0});
 if(['AGUARDANDO_SEPARACAO','EM_SEPARACAO'].includes(etapa))return colunaSeparacaoWorkflow(empresa,d,50000,true);
 const cfg=await obterConfiguracaoExpedicao(empresa),usaR=cfg.consultas.decis.includes('SELECT\n  R.empresa_decis,'),marcador=usaR?'SELECT\n  R.empresa_decis,':'SELECT\n  P.EMPRESA AS empresa_decis,';
 if(!cfg.consultas.decis.includes(marcador))throw new Error('A consulta personalizada desta empresa precisa retornar o detalhamento de itens para a análise.');
 const consulta=cfg.consultas.decis.replace(marcador,`SELECT
 (SELECT X.item AS codigo,X.sequencia_item,X.sequencia_lote_item,X.quantidade,X.valor,X.cubagem
 FROM #EXP_ITENS_ETAPA X WHERE X.PEDIDOSEQUENCIAL=${usaR?'R.pedido_sequencial':'P.PEDIDOSEQUENCIAL'} AND ISNULL(X.lote,0)=ISNULL(${usaR?'R.lote':'G.lote'},0) AND X.quantidade>0 FOR JSON PATH) AS analise_itens,
 ${usaR?'R.empresa_decis,':'P.EMPRESA AS empresa_decis,'}`);
 return executarColuna(empresa,d,{...cfg.consultas,decis:consulta},50000,60000);
}
