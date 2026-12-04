import {sqlCardsDivergenciasEstoque} from './divergenciasEstoqueExpedicao.js';
import {randomUUID} from 'node:crypto';
import sql from 'mssql';
import {z} from 'zod';
import {banco} from '../../banco/conexao.js';
import {abrirDecisIdentificacao} from './identificacaoDecis.js';
import {fonteAnaliseExpedicao} from './workflowExpedicao.js';
import {consolidarAnalise,etapasAnalise,type RegistroAnalise} from './analiseExpedicaoModelo.js';
import {etapasExpedicao} from './etapasExpedicao.js';

const data=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().default(null);
const filtro=z.object({etapas:z.array(z.string().refine(v=>etapasAnalise.includes(v),'Etapa indisponível para análise.')).min(1).max(8),data_inicial:data,data_final:data,atualizar:z.boolean().default(false)}).refine(v=>!v.data_inicial||!v.data_final||v.data_inicial<=v.data_final,'Período do pedido invertido.');
type Trabalho={id:string;empresa:number;usuarios:Set<number>;chave:string;inicio:number;fim?:number;status:'CONSULTANDO'|'CONCLUIDO'|'ERRO';progresso:number;mensagem:string;dados?:RegistroAnalise;erro?:string};
const trabalhos=new Map<string,Trabalho>();
const cacheEtapas=new Map<string,{expira:number;cards:RegistroAnalise[];fonte:RegistroAnalise}>();
function guardarEtapa(chave:string,cards:RegistroAnalise[],fonte:RegistroAnalise){cacheEtapas.set(chave,{expira:Date.now()+600000,cards,fonte});if(cacheEtapas.size>50)cacheEtapas.delete(cacheEtapas.keys().next().value!);}
const sqlPoliticaAnalise=sqlCardsDivergenciasEstoque.replaceAll('logistica_expedicao_divergencias_estoque A','divergencias_analise A').replaceAll('logistica_expedicao_cards RET','retornos_analise RET');
const publico=(j:Trabalho)=>({id:j.id,status:j.status,progresso:j.progresso,mensagem:j.mensagem,erro:j.erro,...(j.status==='CONCLUIDO'?{dados:j.dados}:{})});

export function iniciarAnaliseExpedicao(empresa:number,usuario:number,body:unknown){
 const d=filtro.parse(body);d.etapas=[...new Set(d.etapas)].sort();
 const chave=JSON.stringify([empresa,d.etapas,d.data_inicial,d.data_final]);
 for(const[id,j]of trabalhos)if(j.fim&&Date.now()-j.fim>600000)trabalhos.delete(id);
 const existente=[...trabalhos.values()].reverse().find(j=>j.chave===chave&&(j.status==='CONSULTANDO'||(!d.atualizar&&j.status==='CONCLUIDO'&&Date.now()-j.fim!<600000)));
 if(existente){existente.usuarios.add(usuario);return publico(existente);}
 if([...trabalhos.values()].some(j=>j.empresa===empresa&&j.status==='CONSULTANDO'))throw new Error('Uma análise desta empresa já está em consulta. Aguarde a conclusão para solicitar outro período.');
 if(trabalhos.size>=30){const concluido=[...trabalhos.values()].find(j=>j.fim);if(concluido)trabalhos.delete(concluido.id);else throw new Error('As análises estão ocupadas. Tente novamente em instantes.');}
 const j:Trabalho={id:randomUUID(),empresa,usuarios:new Set([usuario]),chave,inicio:Date.now(),status:'CONSULTANDO',progresso:0,mensagem:'Preparando consulta das etapas...'};trabalhos.set(j.id,j);
 void executar(j,d).catch(()=>{});return publico(j);
}
export function consultarAnaliseExpedicao(empresa:number,usuario:number,id:string){const j=trabalhos.get(id);if(!j||j.empresa!==empresa||!j.usuarios.has(usuario))throw new Error('Análise não localizada ou expirada. Execute novamente.');return publico(j);}

async function executar(j:Trabalho,d:z.infer<typeof filtro>){
 try{
  const cards:RegistroAnalise[]=[],fontes:RegistroAnalise[]=[];
  async function consultarEtapa(i:number){
   const etapa=d.etapas[i],chaveEtapa=JSON.stringify([j.empresa,etapa,d.data_inicial,d.data_final]),salva=cacheEtapas.get(chaveEtapa);j.mensagem='Consultando '+etapasExpedicao.find(e=>e.codigo===etapa)?.nome+'...';
   if(!d.atualizar&&salva&&salva.expira>Date.now()){return {cards:salva.cards.map(c=>({...c})),fonte:{...salva.fonte}};}
   if(etapa==='PENDENCIAS_ESTOQUE'){
    const r=await banco.query(`WITH cards_originais AS (SELECT * FROM logistica_expedicao_cards WHERE empresa_id=$1) ${sqlCardsDivergenciasEstoque} SELECT dados,dados_atualizados_em FROM cards_base WHERE etapa=$2 AND ($3::date IS NULL OR (dados->>'data_pedido')::date>=$3) AND ($4::date IS NULL OR (dados->>'data_pedido')::date<=$4)`,[j.empresa,etapa,d.data_inicial,d.data_final]);
    const consideradas=r.rows.map(r=>({...r.dados,etapa,analise_itens:[]})),fonte={etapa,total:r.rows.length,quantidade:null,origem:'Réplica de problemas do Workflow',atualizado_em:new Date().toISOString()};guardarEtapa(chaveEtapa,consideradas,fonte);return {cards:consideradas,fonte};
   }
   const r=await fonteAnaliseExpedicao(j.empresa,etapa,d.data_inicial,d.data_final);
   if(r.total!==r.linhas.length)throw new Error('A etapa possui muitos lotes. Reduza o período do pedido para analisar sem omitir dados.');
   for(const c of r.linhas){const itens=JSON.parse(c.analise_itens??'[]');if(Math.abs(itens.reduce((s:number,i:RegistroAnalise)=>s+Number(i.quantidade),0)-Number(c.quantidade))>.001)throw new Error('As quantidades dos itens não fecharam com o Workflow. Atualize a etapa e tente novamente.');}
   const consideradas=r.linhas.map(v=>({...v,etapa}));
   const fonte={etapa,total:consideradas.length,total_origem:r.total,quantidade:consideradas.reduce((s,c)=>s+Number(c.quantidade),0),atualizado_em:r.atualizado_em};guardarEtapa(chaveEtapa,consideradas,fonte);return {cards:consideradas,fonte};
  }
  // Duas consultas independentes por vez, mantendo a ordem original para deduplicar lotes.
  const resultados:Awaited<ReturnType<typeof consultarEtapa>>[]=new Array(d.etapas.length);let proxima=0,concluidas=0;
  async function consultarFila(){while(proxima<d.etapas.length){const i=proxima++;resultados[i]=await consultarEtapa(i);concluidas++;j.progresso=Math.round(concluidas/(d.etapas.length+1)*80);}}
  const filas=await Promise.allSettled(Array.from({length:Math.min(2,d.etapas.length)},()=>consultarFila()));
  const falha=filas.find((r):r is PromiseRejectedResult=>r.status==='rejected');if(falha)throw falha.reason;
  for(const r of resultados){cards.push(...r.cards);fontes.push(r.fonte);}
  const operacionais=cards.filter(c=>c.etapa!=='PENDENCIAS_ESTOQUE'),pendencias=cards.filter(c=>c.etapa==='PENDENCIAS_ESTOQUE');
  if(operacionais.length){
   const visiveis=await banco.query(`WITH divergencias_analise AS MATERIALIZED(SELECT * FROM logistica_expedicao_divergencias_estoque WHERE empresa_id=$1 AND ativa),
   retornos_analise AS MATERIALIZED(SELECT empresa_id,pedido,lote,etapa FROM logistica_expedicao_cards WHERE empresa_id=$1 AND etapa IN('AGUARDANDO_RETORNO','AGUARDANDO_CANCELAMENTO_DEVOLUCAO')),
   cards_originais AS MATERIALIZED (
    SELECT $1::bigint empresa_id,V.dados->>'etapa' etapa,V.dados->>'id' id,(V.dados->>'pedido')::bigint pedido,(V.dados->>'lote')::bigint lote,V.dados,clock_timestamp() dados_atualizados_em,V.ordem ordem FROM jsonb_array_elements($3::jsonb) WITH ORDINALITY V(dados,ordem)
   ) ${sqlPoliticaAnalise} SELECT dados FROM cards_base ORDER BY ordem`,[j.empresa,'ANALISE',JSON.stringify(operacionais)]);
   cards.splice(0,cards.length,...visiveis.rows.map(v=>v.dados),...pendencias);
   for(const f of fontes.filter(f=>f.etapa!=='PENDENCIAS_ESTOQUE')){const linhas=cards.filter(c=>c.etapa===f.etapa);f.total=linhas.length;f.quantidade=linhas.reduce((s,c)=>s+Number(c.quantidade),0);}
  }
  if(cards.length>50000)throw new Error('Selecione um período menor para analisar os lotes.');
  j.progresso=85;j.mensagem='Identificando conjuntos, equipamentos, pesos e prazos...';
  const ids=[...new Set(cards.map(c=>Number(c.pedido_sequencial)).filter(n=>Number.isSafeInteger(n)&&n>0))];
  let pedidos:RegistroAnalise[]=[];
  if(ids.length){const a=await abrirDecisIdentificacao(j.empresa);try{
   const r=await Object.assign(a.pool.request(),{overrides:{requestTimeout:45000}}).input('empresa',sql.Int,a.empresa).input('ids',sql.NVarChar(sql.MAX),'<p>'+ids.map(id=>'<i>'+id+'</i>').join('')+'</p>').query(sqlMetadadosAnalise);
   const sets=r.recordsets as sql.IRecordSet<RegistroAnalise>[],metas=sets[0]??[],compos=sets[1]??[],lotes=sets[2]??[],entradas=sets[3]??[];
   const datasFluxo=new Map(entradas.map(i=>[String(i.pedido_sequencial)+':'+String(i.lote),i.data_entrada_fluxo]));
   for(const c of cards)c.data_entrada_fluxo=datasFluxo.get(String(c.pedido_sequencial)+':'+String(c.lote))??null;
   for(const c of cards.filter(c=>c.etapa==='PENDENCIAS_ESTOQUE'))c.analise_itens=lotes.filter(i=>Number(i.pedido_sequencial)===Number(c.pedido_sequencial)&&(c.lote==null||Number(i.lote)===Number(c.lote)));
   pedidos=consolidarAnalise(cards,metas,compos);
  }finally{await a.pool.close();}}
  j.status='CONCLUIDO';j.fim=Date.now();j.progresso=100;j.mensagem='Análise concluída';j.dados={pedidos,fontes,etapas:d.etapas,data_inicial:d.data_inicial,data_final:d.data_final,atualizado_em:fontes.map(f=>f.atualizado_em).filter(Boolean).sort()[0]??new Date().toISOString(),consulta_ms:j.fim-j.inicio,criterio_abc:'A até 80% da participação acumulada; B até 95%; C restante. O item que cruza o limite permanece na classe anterior.',criterio_conjunto:'Único modelo de conjunto no pedido, permitindo várias unidades. Quantidade de conjuntos envolvidos pode incluir conjuntos parciais nas etapas selecionadas.'};
 }catch(e){j.status='ERRO';j.fim=Date.now();j.erro=(e as Error).message;j.mensagem='Não foi possível concluir a análise. Nenhum pedido foi alterado.';}
}

export const sqlMetadadosAnalise=`SET NOCOUNT ON;SET LOCK_TIMEOUT 1500;SET DEADLOCK_PRIORITY LOW;DECLARE @xml XML=TRY_CAST(@ids AS XML);
SELECT DISTINCT X.N.value('.','INT') id INTO #AN_IDS FROM @xml.nodes('/p/i') X(N);
CREATE UNIQUE CLUSTERED INDEX IX_AN_IDS ON #AN_IDS(id);
SELECT P.* INTO #AN_PEDIDOS FROM #AN_IDS IDS JOIN dbo.VDPVENDAC P ON P.PEDIDOSEQUENCIAL=IDS.id AND P.EMPRESA=@empresa;
CREATE UNIQUE CLUSTERED INDEX IX_AN_PEDIDOS ON #AN_PEDIDOS(PEDIDOSEQUENCIAL);
SELECT IDS.id,V.ValorData,ROW_NUMBER() OVER(PARTITION BY IDS.id ORDER BY COALESCE(V.DataHoraAlteracao,V.DataHoraInclusao) DESC) ordem
INTO #AN_PRAZOS
FROM #AN_IDS IDS JOIN dbo.GDDocumento D ON D.ReferenciaDocumento=CONCAT('PV',RIGHT('00000000'+CONVERT(VARCHAR(20),IDS.id),8)) AND D.DataHoraExclusao IS NULL
JOIN dbo.GDDocumentoAtributoValor V ON V.Documento=D.Documento AND V.ValorData IS NOT NULL
JOIN dbo.GDDocumentoAtributo A ON A.Atributo=V.Atributo AND A.NomeTecnico='shipping.promisedDispatchTime';
CREATE UNIQUE CLUSTERED INDEX IX_AN_PRAZOS ON #AN_PRAZOS(id,ordem);
SELECT P.PEDIDOSEQUENCIAL pedido_sequencial,P.PEDIDO pedido,P.PESSOA pessoa,P.VENDEDOR vendedor_id,P.TRANSPORTADORA transportadora_id,
 RTRIM(T.NOME) transportadora,P.VALOR_TOTAL total_pedido,CONVERT(VARCHAR(10),P.DATA_EMISSAO,23) data_pedido,
 CONVERT(VARCHAR(10),LIM.ValorData,23) data_limite,I.SEQUENCIA sequencia,I.ITEM codigo,RTRIM(E.DESCRICAO) descricao,
 I.QTDE_PEDIDA quantidade_pedida,I.PRECO_UNITARIO valor_unitario,I.Conjunto conjunto,I.EmpresaConjunto empresa_conjunto,I.FilialConjunto filial_conjunto,RTRIM(I.GRUPO) grupo,
 RTRIM(CC.DESCRICAO) descricao_conjunto,CAST(E.PESO AS FLOAT) peso_unitario,
 CASE WHEN E.AlturaEmbalado>0 AND E.LarguraEmbalado>0 AND E.ProfundidadeEmbalado>0 THEN CAST(E.AlturaEmbalado AS FLOAT)*E.LarguraEmbalado*E.ProfundidadeEmbalado/1000000000.0 END cubagem_unitaria
INTO #AN_META
FROM #AN_PEDIDOS P
JOIN dbo.VDPVENDAI I ON I.EMPRESA=P.EMPRESA AND I.FILIAL=P.FILIAL AND I.COLECAO=P.COLECAO AND I.PESSOA=P.PESSOA AND I.PEDIDO=P.PEDIDO
JOIN dbo.CEITEM E ON E.EMPRESA=I.EMPRESA AND E.ITEM=I.ITEM
LEFT JOIN dbo.CGPESSOA T ON T.PESSOA=P.TRANSPORTADORA
LEFT JOIN dbo.CECONJUNTOC CC ON CC.EMPRESA=I.EmpresaConjunto AND CC.FILIAL=I.FilialConjunto AND CC.CONJUNTO=I.Conjunto
LEFT JOIN #AN_PRAZOS LIM ON LIM.id=P.PEDIDOSEQUENCIAL AND LIM.ordem=1;
CREATE CLUSTERED INDEX IX_AN_META ON #AN_META(pedido_sequencial,sequencia,codigo);
SELECT * FROM #AN_META;
SELECT DISTINCT C.EMPRESA empresa_conjunto,C.FILIAL filial_conjunto,C.CONJUNTO conjunto,C.ITEM codigo,RTRIM(E.DESCRICAO) descricao,CAST(C.QUANTIDADE AS FLOAT) quantidade_componente
FROM (SELECT DISTINCT empresa_conjunto,filial_conjunto,conjunto FROM #AN_META WHERE conjunto IS NOT NULL) M
JOIN dbo.CECONJUNTOI C ON C.EMPRESA=M.empresa_conjunto AND C.FILIAL=M.filial_conjunto AND C.CONJUNTO=M.conjunto
JOIN dbo.CEITEM E ON E.EMPRESA=C.EMPRESA AND E.ITEM=C.ITEM;
SELECT LI.PedidoSequencial pedido_sequencial,LI.Lote lote,LI.Item codigo,LI.SequenciaItem sequencia_item,LI.Sequencia sequencia_lote_item,LI.Quantidade quantidade,
 LI.Quantidade*ISNULL(M.valor_unitario,0) valor,LI.Quantidade*ISNULL(M.cubagem_unitaria,0) cubagem
FROM #AN_IDS P JOIN dbo.VDPVendaLoteItem LI ON LI.PedidoSequencial=P.id
JOIN #AN_META M ON M.pedido_sequencial=P.id AND M.sequencia=LI.SequenciaItem AND M.codigo=LI.Item WHERE LI.Quantidade>0;
SELECT DISTINCT LI.PedidoSequencial pedido_sequencial,LI.Lote lote,CONVERT(VARCHAR(23),L.DataHoraInclusao,126) data_entrada_fluxo
FROM #AN_IDS P JOIN dbo.VDPVendaLoteItem LI ON LI.PedidoSequencial=P.id
JOIN dbo.VDPVENDALOTE L ON L.Lote=LI.Lote AND (L.Empresa=@empresa OR (@empresa=1 AND L.Empresa IS NULL));
`;
