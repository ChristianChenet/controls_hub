import {comVagaManutencaoExpedicao} from './filaLeiturasExpedicao.js';
import {literalLikeExpedicao} from './filtrosAdicionaisExpedicao.js';
import {createHash} from 'node:crypto';
import sql from 'mssql';
import {banco} from '../../banco/conexao.js';
import {abrirDecisIdentificacao} from './identificacaoDecis.js';
import {consultaRegularizacaoFluxo} from './regularizacaoFluxoSql.js';

type Linha=Record<string,any>;
const cache=new Map<string,{expira:number;pendente:boolean;valor:Promise<Linha[]>}>();
const hash=(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const qtd=(v:unknown)=>Number(Number(v??0).toFixed(6));
const evidenciaFisicaValida=(p:Linha)=>!(p.tipo==='LEGADO'&&Number(p.tipo_saida)===3);
const extra=(inicio:number,quantidade:number,entregue:number)=>qtd(Math.max(0,inicio+quantidade-entregue)-Math.max(0,inicio-entregue));

export function calcularRegularizacoesFluxo(provas:Linha[]){
 const grupos=new Map<string,{usado:number;recebido:number}>(),saidasUsadas=new Map<string,number>(),entradasUsadas=new Map<string,number>(),resultado:Linha[]=[];
 for(const p of [...provas].sort((a,b)=>String(a.pedido_sequencial).localeCompare(String(b.pedido_sequencial))||Number(a.sequencia)-Number(b.sequencia)||new Date(a.emissao).getTime()-new Date(b.emissao).getTime()||Number(a.NOTA_FISCAL)-Number(b.NOTA_FISCAL)||Number(a.FILIAL)-Number(b.FILIAL)||String(a.SERIE).localeCompare(String(b.SERIE)))){
  if(!evidenciaFisicaValida(p))continue;
  const chave=p.pedido_sequencial+':'+p.sequencia,g=grupos.get(chave)??{usado:0,recebido:0};grupos.set(chave,g);
  const documentoSaida=[p.EMPRESA,p.FILIAL,p.ROMANEIO,p.item].join(':'),usada=saidasUsadas.get(documentoSaida)??0;
  const quantidade=qtd(Math.max(0,Math.min(Number(p.cobertura),Number(p.saida)-usada,Number(p.pedida)-g.usado)));
  if(!quantidade)continue;
  saidasUsadas.set(documentoSaida,qtd(usada+quantidade));
  const documentoEntrada=[p.EMPRESA,p.filial_destino,p.romaneio_entrada,p.item].join(':'),entradaUsada=entradasUsadas.get(documentoEntrada)??0;
  const entregue=Math.max(0,Number(p.entregue_decis)),recebido=p.tipo==='LEGADO'?quantidade:qtd(Math.min(quantidade,Math.max(0,Number(p.entrada??0)-entradaUsada)));
  if(p.tipo==='TRANSFERENCIA')entradasUsadas.set(documentoEntrada,qtd(entradaUsada+recebido));
  const registrar=(etapa:string,q:number,inicio:number,adicionalEntrega:number)=>{
   if(q<=0)return;
   const regra=p.tipo==='LEGADO'?'PEDIDOS_ANTIGOS_ATE_2026_05_V1':'TRANSFERENCIA_ENTRE_LOJAS_V1';
   const identidade=[p.pedido_sequencial,p.sequencia,p.FILIAL,p.PESSOA,p.NOTA_FISCAL,String(p.SERIE).trim(),p.tipo,etapa].join(':');
   resultado.push({...p,identidade,regra,etapa,quantidade:q,comprometida_adicional:extra(inicio,q,entregue),entregue_adicional:adicionalEntrega,
    descricao:p.tipo==='LEGADO'?'Pedido antigo regularizado por regra autorizada: NF-e de revenda e saída de estoque vinculada.':etapa==='ENTREGUE_RETIRADA'?'Transferência entre lojas recebida: saída e entrada de estoque confirmadas.':'Transferência entre lojas: saída de estoque confirmada, aguardando recebimento no destino.'});
  };
  registrar('ENTREGUE_RETIRADA',recebido,g.usado,extra(g.recebido,recebido,entregue));
  registrar('SEPARADO',qtd(quantidade-recebido),g.usado+recebido,0);
  g.usado=qtd(g.usado+quantidade);g.recebido=qtd(g.recebido+recebido);
 }
 return resultado;
}

async function registrarEvidencias(empresa:number,provas:Linha[],escopo:number[]){
 if(!escopo.length)return [];
 const c=await banco.connect();
 try{
  await c.query('BEGIN');await c.query("SET LOCAL lock_timeout='2000ms'");
  await c.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))",['regularizacao-fluxo:'+empresa]);
  const {rows}=await c.query(`SELECT DISTINCT ON(identidade) * FROM logistica_regularizacoes_fluxo WHERE empresa_id=$1 AND pedido_sequencial=ANY($2::INT[]) ORDER BY identidade,id DESC`,[empresa,escopo]);
  const anteriores=new Map<string,Linha>(rows.map(r=>[r.identidade,r])),ativas=new Set<string>(),novos:Linha[]=[];
  for(const p of provas){
   ativas.add(p.identidade);const evidenciaHash=hash(p),antes=anteriores.get(p.identidade);
   if(!antes||antes.situacao!=='ATIVA'||antes.evidencia_hash!==evidenciaHash)novos.push({pedido:p.pedido_sequencial,identidade:p.identidade,hash:evidenciaHash,anterior:antes?.id??null,situacao:'ATIVA',tipo:p.tipo,etapa:p.etapa,regra:p.regra,quantidade:p.quantidade,evidencia:p,descricao:p.descricao});
  }
  for(const antes of anteriores.values())if(antes.situacao==='ATIVA'&&!ativas.has(antes.identidade))novos.push({pedido:antes.pedido_sequencial,identidade:antes.identidade,hash:hash(['REVOGADA',antes.id]),anterior:antes.id,situacao:'REVOGADA',tipo:antes.tipo,etapa:antes.etapa,regra:antes.regra,quantidade:0,evidencia:antes.evidencia,descricao:'Regularização reavaliada: a comprovação anterior foi cancelada, devolvida, substituída ou deixou de atender à regra.'});
  if(novos.length){
   const {rows:inseridas}=await c.query(`INSERT INTO logistica_regularizacoes_fluxo(empresa_id,pedido_sequencial,identidade,evidencia_hash,anterior_id,situacao,tipo,etapa,regra,quantidade,evidencia,descricao)
    SELECT $1,X.pedido,X.identidade,X.hash,X.anterior,X.situacao,X.tipo,X.etapa,X.regra,X.quantidade,X.evidencia,X.descricao
    FROM JSONB_TO_RECORDSET($2::JSONB) AS X(pedido INT,identidade TEXT,hash TEXT,anterior BIGINT,situacao TEXT,tipo TEXT,etapa TEXT,regra TEXT,quantidade NUMERIC,evidencia JSONB,descricao TEXT) RETURNING *`,[empresa,JSON.stringify(novos)]);
   for(const evento of inseridas)anteriores.set(evento.identidade,evento);
  }
  const resultado=provas.map(p=>{const evento=anteriores.get(p.identidade)!;return {...p,evento_id:evento.id,regularizado_em:evento.criado_em,entrou_em:p.tipo==='LEGADO'?evento.criado_em:p.etapa==='ENTREGUE_RETIRADA'?p.entrada_em_local:p.saida_em_local};});
  await c.query('COMMIT');if(novos.length)painel.delete(empresa);return resultado;
 }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
}

export function invalidarRegularizacoesFluxo(empresa:number){painel.delete(empresa);for(const k of cache.keys())if(JSON.parse(k)[0]===empresa)cache.delete(k);}

export async function regularizacoesFluxo(empresa:number,f:Linha={}){
 const lista=(unico:unknown,varios:unknown)=>[...new Set([...(String(varios??'').split(',')),...(unico?[String(unico)]:[])].map(v=>Number(v)).filter(v=>Number.isSafeInteger(v)&&v>0))].sort((a,b)=>a-b).join(',');
 f={...f,data_inicial:f.data_inicial&&f.data_inicial>='2025-01-01'?f.data_inicial:'2025-01-01',departamentos:lista(f.departamento,f.departamentos),departamento:null,filiais:lista(f.filial,f.filiais),filial:null,pedido:f.pedido_observacao==='1'?null:f.pedido,vendedor_busca:f.vendedor_busca??f.vendedor??'',cliente_busca:f.cliente_busca??f.cliente??''};

 const selecionados=[...(f.pedidos_sequenciais??[])].map(Number).sort((a,b)=>a-b);
 const chave=JSON.stringify([empresa,selecionados,f.pedido??null,f.pedido_sequencial??null,f.data_inicial??null,f.data_final??null,f.departamento??null,f.departamentos??'',f.filial??null,f.filiais??'',f.vendedor_busca,f.cliente_busca]);
 if(cache.size>120)for(const [k,v] of cache)if(!v.pendente&&v.expira<=Date.now())cache.delete(k);
 const salvo=cache.get(chave);if(salvo&&(salvo.pendente||salvo.expira>Date.now()))return salvo.valor;
 const valor:Promise<Linha[]>=(async()=>{
  const a=await abrirDecisIdentificacao(empresa);
  try{
   const r=await Object.assign(a.pool.request(),{overrides:{requestTimeout:45000}}).input('empresa',sql.Int,a.empresa)
    .input('ids',sql.NVarChar(sql.MAX),selecionados.length?'<pedidos>'+selecionados.map(id=>'<p id="'+id+'"/>').join('')+'</pedidos>':'').input('pedido',sql.Int,f.pedido??null).input('sequencial',sql.Int,f.pedido_sequencial??null)
    .input('vendedor',sql.NVarChar(120),f.vendedor_busca).input('vendedor_like',sql.NVarChar(500),literalLikeExpedicao(f.vendedor_busca)).input('cliente',sql.NVarChar(120),f.cliente_busca).input('cliente_like',sql.NVarChar(500),literalLikeExpedicao(f.cliente_busca))
    .input('inicio',sql.Date,f.data_inicial??null).input('fim',sql.Date,f.data_final??null)
    .input('departamento',sql.Int,f.departamento??null).input('departamentos',sql.VarChar(1200),f.departamentos??'')
    .input('filial',sql.Int,f.filial??null).input('filiais',sql.VarChar(1200),f.filiais??'')
    .query('SET TRANSACTION ISOLATION LEVEL READ UNCOMMITTED;SET LOCK_TIMEOUT 1500;SET DEADLOCK_PRIORITY LOW;'+consultaRegularizacaoFluxo);
   const conjuntos=r.recordsets as sql.IRecordSet<any>[];
   return await registrarEvidencias(empresa,calcularRegularizacoesFluxo(conjuntos[0]??[]),(conjuntos[1]??[]).map(p=>Number(p.pedido_sequencial)));
  }finally{await a.pool.close();}
 })().then(r=>{const e=cache.get(chave);if(e?.valor===valor){e.pendente=false;e.expira=Date.now()+15000;}return r;}).catch(e=>{if(cache.get(chave)?.valor===valor)cache.delete(chave);throw e;});
 cache.set(chave,{expira:0,pendente:true,valor});return valor;
}

export function xmlRegularizacoesFluxo(linhas:Linha[]){
 const esc=(v:unknown)=>String(v??'').replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
 return '<regularizacoes>'+linhas.filter(evidenciaFisicaValida).map(r=>'<r '+Object.entries({pedido:r.pedido_sequencial,item:r.item,sequencia:r.sequencia,lote:r.lote??0,quantidade:r.quantidade,comprometida:r.comprometida_adicional,entregue:r.entregue_adicional,etapa:r.etapa,tipo:r.tipo,valor:r.valor_unitario,entrou_em:r.entrou_em instanceof Date?new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false}).format(r.entrou_em).replace(' ','T'):r.entrou_em,evento:r.evento_id}).map(([k,v])=>k+'="'+esc(v)+'"').join(' ')+'/>').join('')+'</regularizacoes>';
}

export async function historicoRegularizacoesFluxo(empresa:number,pedido:number){
 return (await banco.query('SELECT * FROM logistica_regularizacoes_fluxo WHERE empresa_id=$1 AND pedido_sequencial=$2 ORDER BY id',[empresa,pedido])).rows;
}

export async function aplicarRegularizacaoDetalhe(empresa:number,base:Linha,d:Linha,provas:Linha[]){
 const todas=provas.filter(p=>Number(p.pedido_sequencial)===Number(d.pedido_sequencial));
 const selecionadas=todas.filter(p=>(d.lote==null||Number(p.lote)===Number(d.lote))&&(!d.regularizacao_documento||d.regularizacao_documento.split(':')[2]===p.etapa));
 if(d.regularizacao_documento&&!selecionadas.length)throw new Error('A regularização foi reavaliada. Atualize o Workflow para consultar o estágio atual.');
 const eventos=(await historicoRegularizacoesFluxo(empresa,d.pedido_sequencial)).filter(h=>d.lote==null||Number(h.evidencia.lote)===Number(d.lote));
 const nomes:Record<number,string>={3:'Administrativo',9:'Físico',11:'Semi Novos'};
 const historico=eventos.map(h=>{
  const p=h.evidencia;
  return {descricao:h.situacao==='REVOGADA'?'Regularização reavaliada':h.tipo==='LEGADO'?'Pedido antigo regularizado':h.etapa==='ENTREGUE_RETIRADA'?'Transferência entre lojas recebida':'Transferência entre lojas separada',
   ocorreu_em:h.criado_em,usuario:'Regra automática autorizada',origem:'CONTROL S HUB',escopo:p.lote?'LOTE':'PEDIDO',lote:p.lote??null,
   observacao:h.descricao+` NF-e ${p.NOTA_FISCAL}/${String(p.SERIE).trim()} · Romaneio de saída ${p.ROMANEIO} · Estoque ${nomes[Number(p.tipo_saida)]??p.tipo_saida}.`+(p.filial_destino?` Origem: filial ${p.FILIAL}; destino: filial ${p.filial_destino}.`:'')+(p.romaneio_entrada?` Entrada: NF ${p.nota_entrada}/${p.serie_entrada}, romaneio ${p.romaneio_entrada}.`:'')+(h.tipo==='LEGADO'?' Regra para emissão do pedido até 31/05/2026. Não altera os saldos originais do Decis.':''),
   produtos:[{codigo:p.item,descricao:base.pedido_completo.itens.find((i:Linha)=>Number(i.codigo)===Number(p.item))?.descricao??String(p.item),quantidade:h.quantidade}]};
 });
 const itensCompletos=base.pedido_completo.itens.map((i:Linha)=>{
  const adicional=todas.filter(p=>Number(p.item)===Number(i.codigo)&&Number(p.sequencia)===Number(i.sequencia)).reduce((s,p)=>s+Number(p.entregue_adicional),0);
  const entregueDecis=Number(i.quantidade_entregue),entregue=Math.min(Number(i.quantidade_pedida),entregueDecis+adicional),pendente=Math.max(0,Number(i.quantidade_pedida)-entregue);
  return {...i,quantidade_entregue_decis:entregueDecis,quantidade_regularizada:entregue-entregueDecis,quantidade_entregue:entregue,quantidade_pendente:pendente,entrega_status:entregue>0?pendente>0?'PARCIAL':'ENTREGUE':'PENDENTE'};
 });
 const pedido_completo={...base.pedido_completo,itens:itensCompletos,regularizacoes:todas,
  resumo:{...base.pedido_completo.resumo,quantidade_entregue:itensCompletos.reduce((s:number,i:Linha)=>s+i.quantidade_entregue,0),quantidade_pendente:itensCompletos.reduce((s:number,i:Linha)=>s+i.quantidade_pendente,0),quantidade_regularizada:itensCompletos.reduce((s:number,i:Linha)=>s+i.quantidade_regularizada,0)}};
 let itens=base.itens,resumo_lote=base.resumo_lote;
 if(d.regularizacao_documento&&d.lote==null){
  itens=selecionadas.map(p=>({codigo:p.item,sequencia:p.sequencia,descricao:itensCompletos.find((i:Linha)=>Number(i.codigo)===Number(p.item)&&Number(i.sequencia)===Number(p.sequencia))?.descricao??String(p.item),quantidade:p.quantidade,valor_unitario:p.valor_unitario,cubagem:Number(p.cubagem_unitaria??0)*Number(p.quantidade),itens_sem_cubagem:p.cubagem_unitaria==null?1:0,situacao:p.descricao}));
  resumo_lote={itens:itens.length,quantidade:itens.reduce((s:number,i:Linha)=>s+Number(i.quantidade),0),valor:itens.reduce((s:number,i:Linha)=>s+Number(i.quantidade)*Number(i.valor_unitario),0),cubagem:itens.reduce((s:number,i:Linha)=>s+i.cubagem,0),itens_sem_cubagem:itens.reduce((s:number,i:Linha)=>s+i.itens_sem_cubagem,0)};
 }
 const etapa=selecionadas.some(p=>p.etapa==='SEPARADO')?'Separado':selecionadas.length?'Mercadoria entregue / retirada':base.etapa_atual;
 return {...base,itens,resumo_lote,pedido_completo,regularizacoes:selecionadas,
  etapa_atual:d.regularizacao_documento?etapa:base.etapa_atual,
  lotes_relacionados:(base.lotes_relacionados??[]).map((l:Linha)=>{const regs=todas.filter(p=>Number(p.lote)===Number(l.lote));const quantidade=regs.reduce((s,p)=>s+Number(p.quantidade),0);return regs.length&&quantidade>=Number(l.quantidade)&&!l.tem_estorno?{...l,etapa:regs.some(p=>p.etapa==='SEPARADO')?'Separado':'Mercadoria entregue / retirada',regularizacao_documento:'REG:'+d.pedido_sequencial+':'+(regs.some(p=>p.etapa==='SEPARADO')?'SEPARADO':'ENTREGUE_RETIRADA')+':'+l.lote}:l;}),
  historico:[...base.historico,...historico],fontes:{...base.fontes,regularizacao:'CONTROL S HUB — regra autorizada e evidências do Decis'}};
}

// Somente a leitura do painel usa o histórico persistido. Detalhes e operações
// releem a comprovação no Decis; a fila mantém no máximo duas leituras simultâneas.
const INTERVALO_REVISAO_HISTORICA_MS=10*60*1000;
const painel=new Map<number,{linhas:Promise<Linha[]>;verificado_em:string|null;revalidando:boolean;expira:number;erro:string|null}>();
export function estadoRegularizacoesPainel(empresa:number){const p=painel.get(empresa);return {verificado_em:p?.verificado_em??null,revalidando:p?.revalidando??false,erro:p?.erro??null};}
export async function regularizacoesPainelExpedicao(empresa:number,f:Linha={}){
 if(f.pedido_sequencial)return regularizacoesFluxo(empresa,{pedido_sequencial:f.pedido_sequencial});
 let estado=painel.get(empresa);
 if(!estado){
  const inicial:{linhas:Promise<Linha[]>;verificado_em:string|null;revalidando:boolean;expira:number;erro:string|null}={linhas:Promise.resolve([] as Linha[]),verificado_em:null,revalidando:false,expira:0,erro:null};
  inicial.linhas=banco.query(`SELECT * FROM (SELECT DISTINCT ON(identidade) * FROM logistica_regularizacoes_fluxo WHERE empresa_id=$1 ORDER BY identidade,id DESC) V`,[empresa]).then(async({rows})=>{
   if(!rows.length){const atual=await regularizacoesFluxo(empresa,{});inicial.verificado_em=new Date().toISOString();inicial.expira=Date.now()+INTERVALO_REVISAO_HISTORICA_MS;return atual;}
   return rows.filter(r=>r.situacao==='ATIVA'&&evidenciaFisicaValida(r.evidencia)).map(r=>({...r.evidencia,evento_id:r.id,regularizado_em:r.criado_em,entrou_em:r.tipo==='LEGADO'?r.criado_em:r.etapa==='ENTREGUE_RETIRADA'?r.evidencia.entrada_em_local:r.evidencia.saida_em_local}));
  }).catch(e=>{if(painel.get(empresa)===inicial)painel.delete(empresa);throw e;});
  painel.set(empresa,inicial);estado=inicial;
 }
 const dados=await estado.linhas;
 if(!estado.revalidando&&estado.expira<=Date.now()){
  estado.revalidando=true;const atual=estado;
  void comVagaManutencaoExpedicao(empresa,()=>regularizacoesFluxo(empresa,{})).then(linhas=>{if(painel.get(empresa)===atual){atual.linhas=Promise.resolve(linhas);atual.verificado_em=new Date().toISOString();atual.erro=null;}}).catch(()=>{atual.erro='Não foi possível revalidar os registros históricos. Abra o detalhe para consultar a comprovação atual.';}).finally(()=>{atual.revalidando=false;atual.expira=Date.now()+INTERVALO_REVISAO_HISTORICA_MS;});
 }
 return dados;
}
