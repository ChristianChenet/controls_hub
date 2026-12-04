import {linhasPendentesSaida,opcoesAgrupadasSaida,selecionarLinhaSaida} from './alocacaoLinhasSaida.js';
import {validarReservaMaquinaSaida} from './reservaMaquinaSaida.js';
import {itemDaFilialSaida} from './escopoItemSaida.js';
import {dadosLeituraRapida,resolverLeituraRapida} from './leituraRapidaSaida.js';
import {identificarEquipamentoSaida,identidadeSaida,validarSerieSaida} from './identificacaoSaida.js';
import {filiaisPermitidasSaida,exigirFilialSaida} from './acessoFiliaisSaida.js';
import {z} from 'zod';
import {banco} from '../../banco/conexao.js';
import type {PoolClient} from 'pg';
import {consultarPedidosSaida,chaveItemSaida} from './consultaSaidaEquipamentos.js';
import {consultarIdentificacaoDecis,abrirDecisIdentificacao,validarCodigosProduto,dadosVinculo} from './identificacaoDecis.js';
import {validarLeituraServidor} from './configuracaoIdentificacao.js';
import {operadorDecis} from './usuarioDecis.js';
import {integrarSaidaDecis,type LeituraSaida} from './saidaEquipamentosDecis.js';
import {randomUUID} from 'node:crypto';
import {invalidarCacheExpedicao} from './workflowExpedicao.js';
import {produtosSemSerie,validarSerieProduto} from './excecoesSerie.js';
type R=Record<string,any>;
const inteiro=z.coerce.number().int().positive().max(2147483647);
async function tx<T>(fn:(c:PoolClient)=>Promise<T>){const c=await banco.connect();try{await c.query('BEGIN');const r=await fn(c);await c.query('COMMIT');return r;}catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}}
async function sessao(c:PoolClient|typeof banco,empresa:number,id:number,travar=false){const s=(await c.query('SELECT * FROM logistica_saidas_sessoes WHERE empresa_id=$1 AND id=$2'+(travar?' FOR UPDATE':''),[empresa,id])).rows[0];if(!s)throw new Error('Conferência de saída não encontrada.');return s;}
async function evento(c:PoolClient,s:R,u:number,tipo:string,detalhe:R){await c.query('INSERT INTO logistica_saidas_eventos(sessao_id,usuario_id,evento,detalhe) VALUES($1,$2,$3,$4)',[s.id,u,tipo,JSON.stringify(detalhe)]);}
async function retrato(c:PoolClient|typeof banco,s:R){const leituras=(await c.query('SELECT l.*,u.nome AS usuario FROM logistica_saidas_leituras l JOIN usuarios u ON u.id=l.usuario_id WHERE sessao_id=$1 ORDER BY l.id',[s.id])).rows;return {...s,produtos:s.produtos.map((i:R)=>{const l=leituras.filter(l=>chaveItemSaida(l)===chaveItemSaida(i));return {...i,lidos:l,contados:l.reduce((q,l)=>q+Number(l.quantidade),0)};}),leituras};}
export async function opcoesSaida(empresa:number,usuario:number){return {filiais:await filiaisPermitidasSaida(empresa,usuario),usuario_id:usuario,empresa_id:empresa};}
export async function filiaisDestinoSaida(empresa:number){const a=await abrirDecisIdentificacao(empresa);try{return(await a.pool.request().input('empresa',a.empresa).query('SELECT FILIAL codigo,RTRIM(DESCRICAO) descricao FROM dbo.CGFILIAL WHERE EMPRESA=@empresa AND FlagSituacao=1 ORDER BY FILIAL')).recordset;}finally{await a.pool.close();}}
export async function listarSaidas(empresa:number,body:unknown={}){
 const d=z.object({pedido:z.preprocess(v=>v===''?undefined:v,inteiro.optional())}).parse(body);
 return (await banco.query('SELECT s.id,s.filial,s.pedidos,s.status,s.alterado_em,u.nome AS usuario FROM logistica_saidas_sessoes s JOIN usuarios u ON u.id=s.usuario_id WHERE s.empresa_id=$1 AND s.status IN(\'EM_CONFERENCIA\',\'AGUARDANDO_INTEGRACAO\') AND ($2::int IS NULL OR $2=ANY(s.pedidos)) ORDER BY s.id DESC LIMIT 50',[empresa,d.pedido??null])).rows;
}
export async function filaConferenciasSaida(empresa:number,usuario:number){
 return(await banco.query(`SELECT id,filial,pedidos,status,versao,ultimo_erro,integracao_iniciada_em,integracao_progresso,retorno->'romaneios' AS romaneios,alterado_em FROM logistica_saidas_sessoes WHERE empresa_id=$1 AND usuario_id=$2 AND status IN('EM_CONFERENCIA','AGUARDANDO_INTEGRACAO','INTEGRADA') ORDER BY criado_em DESC LIMIT 200`,[empresa,usuario])).rows;
}
export async function abrirSaida(empresa:number,usuario:number,body:unknown){
 const d=z.object({filial:inteiro,pedidos:z.array(inteiro).min(1).max(50)}).parse(body),pedidos=[...new Set(d.pedidos)];
 await exigirFilialSaida(empresa,usuario,d.filial);
 return tx(async c=>{await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['saida:'+empresa+':'+d.filial]);
  const existente=(await c.query("SELECT id,usuario_id,pedidos FROM logistica_saidas_sessoes WHERE empresa_id=$1 AND filial=$2 AND status IN('EM_CONFERENCIA','AGUARDANDO_INTEGRACAO') AND pedidos && $3::int[]",[empresa,d.filial,pedidos])).rows;
  if(pedidos.length===1&&existente.length===1&&Number(existente[0].usuario_id)===usuario&&existente[0].pedidos.length===1)return retrato(c,await sessao(c,empresa,Number(existente[0].id)));
  if(existente.length)throw new Error('Há uma conferência aberta para um destes pedidos nesta filial. Retome-a pelo botão Conferências.');
  const b=await consultarPedidosSaida(empresa,pedidos,d.filial,c);
  for(const p of pedidos)if(!b.itens.some(i=>Number(i.pedido)===p))throw new Error('Pedido '+p+': nenhum lote em separação/conferido foi localizado. Confira o número e a liberação no fluxo.');
  if(!b.filiais.some(f=>Number(f.codigo)===d.filial))throw new Error('Selecione uma filial ativa.');
  if(!b.itens.some(i=>i.pendente>0&&itemDaFilialSaida(i,d.filial)))throw new Error('Não há produtos pendentes de conferência para esta filial.');
  const s=(await c.query('INSERT INTO logistica_saidas_sessoes(empresa_id,filial,pedidos,produtos,conexao_id,empresa_decis,usuario_id) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *',[empresa,d.filial,pedidos,JSON.stringify(b.itens),b.conexao_id,b.empresa_decis,usuario])).rows[0];
  await evento(c,s,usuario,'INICIO',{pedidos,filial:d.filial});return retrato(c,s);
 });
}
export async function consultarSaida(empresa:number,id:number){return retrato(banco,await sessao(banco,empresa,id));}
export async function cancelarSaida(empresa:number,usuario:number,id:number){
 return tx(async c=>{
  const s=await sessao(c,empresa,id,true);if(s.status==='INTEGRADA')throw new Error('Esta saída já foi integrada. Use o processo de devolução/estorno para qualquer correção.');
  if(s.integracao_iniciada_em)throw new Error('A integração está em andamento. Aguarde a confirmação antes de descartar qualquer conferência.');
  const a=await abrirDecisIdentificacao(empresa,{conexao_id:Number(s.conexao_id),empresa_decis:s.empresa_decis});
  try{
   const ids=[...new Set((s.produtos as R[]).map(i=>Number(i.pedido_sequencial)))];if(!ids.length||ids.some(i=>!Number.isSafeInteger(i)||i<=0))throw new Error('Pedidos inválidos na conferência.');
   const aplicado=(await a.pool.request().input('empresa',a.empresa).input('marcador','[CSH-SAIDA:'+s.id+']').input('prefixo','[CSH-SAIDA:'+s.id+':').query(`SELECT TOP 1 H.Lote FROM dbo.VDPVendaLoteItem I JOIN dbo.VDPVENDALOTE L ON L.Lote=I.Lote AND L.Empresa=@empresa JOIN dbo.VDPVendaLoteHistorico H ON H.Lote=I.Lote AND H.SequenciaLoteItem=I.Sequencia WHERE I.PedidoSequencial IN(${ids.join(',')}) AND (LEFT(H.Observacao,LEN(@marcador))=@marcador OR LEFT(H.Observacao,LEN(@prefixo))=@prefixo);`)).recordset;
   if(aplicado.length)throw new Error('O Decis já confirmou esta operação. Retome a integração para recuperar a confirmação; a conferência não pode ser descartada.');
  }finally{await a.pool.close();}
  await c.query("UPDATE logistica_saidas_sessoes SET status='CANCELADA',versao=versao+1,alterado_em=NOW() WHERE id=$1",[id]);
  await evento(c,s,usuario,'CANCELADA',{observacao:'Conferência não integrada descartada. Leituras preservadas no histórico; nenhum movimento de estoque foi estornado.'});
  return {cancelada:true};
 });
}
export async function historicoSaida(empresa:number,id:number){await sessao(banco,empresa,id);return(await banco.query('SELECT e.*,u.nome AS usuario FROM logistica_saidas_eventos e JOIN usuarios u ON u.id=e.usuario_id WHERE sessao_id=$1 ORDER BY e.id DESC LIMIT 100',[id])).rows;}
export async function identificarSaida(empresa:number,usuario:number,id:number,body:unknown){
 const d=z.object({tipo:z.enum(['AUTO','EPC','SERIE','EAN']),codigo:z.string().trim().min(1).max(100)}).parse(body);const s=await sessao(banco,empresa,id);await exigirFilialSaida(empresa,usuario,Number(s.filial));
 return identificarEquipamentoSaida(empresa,usuario,d);
}
export async function lerSaida(empresa:number,usuario:number,id:number,body:unknown){
 if(!body||typeof body!=='object'||!('codigo' in body))return salvarLeituraSaida(empresa,usuario,id,body);
 const d=dadosLeituraRapida.parse(body),s=await sessao(banco,empresa,id);
 await exigirFilialSaida(empresa,usuario,Number(s.filial));
 if(s.status!=='EM_CONFERENCIA')throw new Error('Esta conferência já foi finalizada.');
 if(Number(s.versao)!==d.versao)throw new Error('A conferência mudou. Atualize antes de continuar.');
 const r=await resolverLeituraRapida(empresa,usuario,s,d);if(r.acao!=='IDENTIFICADO')return r;
 const l=r.leitura,atual=(await banco.query('SELECT * FROM logistica_saidas_leituras WHERE sessao_id=$1',[id])).rows;
 const avisoSemBloqueio=async(mensagem:string)=>{
  await banco.query('INSERT INTO logistica_saidas_eventos(sessao_id,usuario_id,evento,detalhe) VALUES($1,$2,$3,$4)',[id,usuario,'LEITURA_NAO_CONTABILIZADA',JSON.stringify({produto:l.produto,numero_serie:l.numero_serie,epc:l.epc,motivo:mensagem})]);
  const atualizada=await sessao(banco,empresa,id);return {...await retrato(banco,atualizada),leitura_ignorada:true,aviso_leitura:mensagem};
 };
 const repetida=atual.some(x=>l.numero_serie&&String(x.numero_serie??'').toUpperCase()===String(l.numero_serie).toUpperCase()||l.epc&&x.epc===l.epc);
 if(repetida)return avisoSemBloqueio('Esta série/EPC já foi conferida. Leitura repetida não somada. Pode bipar a próxima máquina.');
 const candidatos=linhasPendentesSaida(s.produtos,atual,Number(s.filial),Number(l.produto));
 if(!candidatos.length){
  const itens=s.produtos.filter((i:R)=>Number(i.codigo)===Number(l.produto));
  if(!itens.length)throw new Error('Produto '+l.produto+' não pertence aos pedidos desta conferência. Confira a etiqueta da máquina. A filial do pedido não restringe esta leitura.');
  if(!itens.some((i:R)=>itemDaFilialSaida(i,Number(s.filial))))throw new Error('Este produto foi destinado explicitamente para entrega por outra filial. Confira o destino informado na conferência.');
  const faltam=linhasPendentesSaida(s.produtos,atual,Number(s.filial));
  return avisoSemBloqueio('Produto '+l.produto+': quantidade já conferida. Esta leitura não foi somada.'+(faltam.length?' Próximos produtos: '+[...new Set(faltam.map((i:R)=>i.codigo+' · '+i.descricao))].slice(0,5).join('; ')+'.':' Todos os produtos foram conferidos; pode finalizar.'));
 }
 const alvo=selecionarLinhaSaida(candidatos,d);
 if(!alvo){if(d.lote)throw new Error('O lote escolhido já foi conferido ou não corresponde ao produto.');return {acao:'LOTE',leitura:d,opcoes:opcoesAgrupadasSaida(candidatos)};}
 return salvarLeituraSaida(empresa,usuario,id,{...l,versao:d.versao,pedido_sequencial:alvo.pedido_sequencial,lote:alvo.lote,sequencia:alvo.sequencia},l);
}
async function salvarLeituraSaida(empresa:number,usuario:number,id:number,body:unknown,identificada:R|false=false){
 const d=z.object({versao:z.number().int().nonnegative(),pedido_sequencial:inteiro,lote:inteiro,sequencia:inteiro,epc:z.string().trim().min(1).max(100).transform(v=>v.toUpperCase()).nullable().default(null),numero_serie:z.string().trim().transform(v=>v.toUpperCase()).pipe(z.string().min(1).max(50)).nullable(),ean:z.string().trim().max(100).default('')}).parse(body);
 return tx(async c=>{
  const s=await sessao(c,empresa,id,true);await exigirFilialSaida(empresa,usuario,Number(s.filial));if(s.status!=='EM_CONFERENCIA')throw new Error('Esta conferência já foi finalizada.');if(s.versao!==d.versao)throw new Error('A conferência mudou em outro dispositivo. Atualize antes de continuar.');
  for(const identidade of [...new Set([d.epc,d.numero_serie].filter(Boolean).map(v=>String(v).toUpperCase()))].sort())await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['saida-identidade:'+empresa+':'+identidade]);
  await validarReservaMaquinaSaida(c,empresa,s,d);
  let i=s.produtos.find((i:R)=>chaveItemSaida(i)===chaveItemSaida(d));if(!i||!itemDaFilialSaida(i,Number(s.filial)))throw new Error('Este produto já está conferido ou será entregue por outra filial.');
  const atual=(await c.query('SELECT * FROM logistica_saidas_leituras WHERE sessao_id=$1',[id])).rows;
  const proxima=selecionarLinhaSaida(linhasPendentesSaida(s.produtos,atual,Number(s.filial),Number(i.codigo)),d);
  if(!proxima)throw new Error('Todas as linhas deste produto no pedido/lote já foram conferidas.');
  i=proxima;d.sequencia=Number(i.sequencia);
  if(!d.epc&&!d.numero_serie)throw new Error('Leia o número de série ou o EPC.');
  if(!identificada){
   if(d.epc)await validarLeituraServidor(empresa,'EPC',d.epc);if(d.numero_serie)await validarLeituraServidor(empresa,'SERIE',d.numero_serie);if(d.ean)await validarLeituraServidor(empresa,'EAN',d.ean);
   const identidade=identidadeSaida.parse({...d,codigo_produto:String(i.codigo)});
   const v=d.epc&&d.ean?dadosVinculo.parse({...identidade,sem_serie:!d.numero_serie,chave:randomUUID()}):null;
   if(!d.numero_serie){const excecoes=await produtosSemSerie(empresa,{conexao:Number(s.conexao_id),empresa:Number(s.empresa_decis)},c);const erroSerie=validarSerieProduto({codigo:i.codigo,descricao:i.descricao},null,excecoes);if(erroSerie)throw new Error(erroSerie);}
   const a=await abrirDecisIdentificacao(empresa,{conexao_id:Number(s.conexao_id),empresa_decis:s.empresa_decis});try{if(v)await validarCodigosProduto(a.pool,a.empresa,v);else await validarSerieSaida(a.pool,a.empresa,identidade);}finally{await a.pool.close();}
  }

  if(d.epc&&atual.some(l=>l.epc===d.epc))throw new Error('Este EPC já foi bipado nesta conferência. Nenhuma unidade foi adicionada.');
  if(d.numero_serie&&atual.some(l=>String(l.numero_serie??'').toUpperCase()===d.numero_serie!.toUpperCase()))throw new Error('Este número de série já foi bipado nesta conferência. Confira a máquina antes de continuar.');
  const q=1/Number(i.volumes||1),contado=atual.filter(l=>chaveItemSaida(l)===chaveItemSaida(i)).reduce((q,l)=>q+Number(l.quantidade),0);
  if(contado+q>Number(i.pendente)+0.000001)throw new Error('Quantidade excedida. Todas as unidades deste produto já foram conferidas.');
  await c.query('INSERT INTO logistica_saidas_leituras(sessao_id,pedido_sequencial,lote,sequencia,produto,epc,numero_serie,ean,quantidade,usuario_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',[id,d.pedido_sequencial,d.lote,d.sequencia,i.codigo,d.epc,d.numero_serie,d.ean,q,usuario]);
  await c.query('UPDATE logistica_saidas_sessoes SET versao=versao+1,alterado_em=NOW() WHERE id=$1',[id]);s.versao++;
  await evento(c,s,usuario,'LEITURA',{pedido:i.pedido,lote:i.lote,produto:i.codigo,epc:d.epc,numero_serie:d.numero_serie,quantidade:q,filial:s.filial,...(identificada?{ean_original:identificada.ean_original,observacao:identificada.observacao}:{} )});const retorno=await retrato(c,s);return identificada&&identificada.observacao?{...retorno,aviso_leitura:identificada.observacao}:retorno;
 });
}
export async function finalizarSaida(empresa:number,usuario:number,id:number,body:unknown){
 const d=z.object({versao:z.number().int().nonnegative(),destinos:z.array(z.object({pedido_sequencial:inteiro,lote:inteiro,sequencia:inteiro,filial_destino:inteiro,observacao:z.string().trim().max(500).default('')})).max(1000).default([])}).parse(body);
 const atual=await sessao(banco,empresa,id);
 await exigirFilialSaida(empresa,usuario,Number(atual.filial));
 if(atual.status==='AGUARDANDO_INTEGRACAO'){
  if(!atual.integracao_iniciada_em)await banco.query("UPDATE logistica_saidas_sessoes SET proxima_integracao_em=NOW() WHERE empresa_id=$1 AND id=$2 AND status='AGUARDANDO_INTEGRACAO' AND integracao_iniciada_em IS NULL",[empresa,id]);
  return retrato(banco,atual);
 }
 const preparado=await tx(async c=>{
  const s=await sessao(c,empresa,id,true);if(s.status==='INTEGRADA')return {concluida:await retrato(c,s)};if(s.status==='AGUARDANDO_INTEGRACAO')return {s,...s.solicitacao};if(s.status!=='EM_CONFERENCIA')throw new Error('Esta conferência foi descartada. Abra uma nova conferência.');if(s.versao!==d.versao)throw new Error('A conferência mudou. Atualize antes de finalizar.');
  const b=await consultarPedidosSaida(empresa,s.pedidos,s.filial,c),ls=(await c.query<LeituraSaida>('SELECT * FROM logistica_saidas_leituras WHERE sessao_id=$1 ORDER BY id',[id])).rows;
  const destinos:R[]=[];
  for(const i of s.produtos as R[]){
   const n=b.itens.find(n=>chaveItemSaida(n)===chaveItemSaida(i));if(!n||n.codigo!==i.codigo||Number(n.quantidade)!==Number(i.quantidade)||Math.abs(Number(n.conferido)-Number(i.conferido))>0.000001)throw new Error('A conferência do pedido '+i.pedido+' foi alterada no Decis. Consulte o histórico e reabra a conferência.');
   if(!itemDaFilialSaida(i,Number(s.filial))||Number(i.pendente)<=0)continue;
   const conferido=ls.filter(l=>chaveItemSaida(l)===chaveItemSaida(i)).reduce((q,l)=>q+Number(l.quantidade),0),falta=Number(i.pendente)-conferido;
   if(falta>0.000001){const dest=d.destinos.find(x=>chaveItemSaida(x)===chaveItemSaida(i));if(!dest)throw new Error('Pedido '+i.pedido+' · Produto '+i.codigo+': faltam '+falta+' unidades. Volte à conferência ou indique a filial que fará a entrega.');
    if(dest.filial_destino===Number(s.filial)||!b.filiais.some(f=>Number(f.codigo)===dest.filial_destino))throw new Error('Informe outra filial ativa para os produtos pendentes.');
    destinos.push({...dest,pedido:i.pedido,produto:i.codigo,quantidade:falta});}
  }
  if(!ls.length&&!destinos.length)throw new Error('Não há produtos para finalizar nesta conferência.');
  const operador=await operadorDecis(empresa,usuario);if(!operador.codigo)throw new Error('Vincule a matrícula pessoal do operador no Decis antes de finalizar.');
  const solicitacao={ls,destinos,operador:operador.codigo,usuario};
  await c.query("UPDATE logistica_saidas_sessoes SET status='AGUARDANDO_INTEGRACAO',solicitacao=$2,versao=versao+1,alterado_em=NOW(),proxima_integracao_em=NOW(),ultimo_erro=NULL,integracao_progresso=$3 WHERE id=$1",[id,JSON.stringify(solicitacao),JSON.stringify({concluidos:0,total:new Set([...ls,...destinos].map(l=>l.pedido_sequencial)).size})]);
  await evento(c,s,usuario,'PREPARADA',solicitacao);
  return {s:{...s,status:'AGUARDANDO_INTEGRACAO',versao:s.versao+1},...solicitacao};
 });
 if(preparado.concluida)return preparado.concluida;
 return consultarSaida(empresa,id);
}
export async function processarSaidaPendente(empresa:number,id:number){
 const inicio=await tx(async c=>{
  const s=await sessao(c,empresa,id,true);if(s.status!=='AGUARDANDO_INTEGRACAO')return null;
  if(!s.solicitacao)throw new Error('A integração não está preparada.');
  await c.query('UPDATE logistica_saidas_sessoes SET integracao_iniciada_em=NOW(),ultimo_erro=NULL WHERE id=$1',[id]);return s;
 });
 if(!inicio)return;
 inicio.filiais_permitidas=(await exigirFilialSaida(empresa,Number(inicio.solicitacao.usuario),Number(inicio.filial))).map(f=>Number(f.codigo));
 const {ls,destinos,operador,usuario}=inicio.solicitacao as {ls:LeituraSaida[];destinos:R[];operador:number;usuario:number};
 const retorno=await integrarSaidaDecis(empresa,operador,inicio,ls,destinos,false,async(concluidos,total,pid)=>{
  const pedido=Number((inicio.produtos as R[]).find(i=>Number(i.pedido_sequencial)===pid)?.pedido);if(!pedido)throw new Error('Pedido de origem não localizado na conferência.');
  await banco.query("UPDATE logistica_saidas_sessoes SET integracao_progresso=$2,alterado_em=NOW() WHERE id=$1",[id,JSON.stringify({concluidos,total,pedido})]);
  await banco.query("INSERT INTO logistica_saidas_sincronizacoes(empresa_id,pedido) VALUES($1,$2) ON CONFLICT(empresa_id,pedido) DO UPDATE SET proxima_tentativa_em=NOW(),erro=NULL,revisao=logistica_saidas_sincronizacoes.revisao+1",[empresa,pedido]);
 });
 const finalizado=await tx(async c=>{
  const s=await sessao(c,empresa,id,true);if(s.status==='INTEGRADA')return retrato(c,s);
  if(s.status!=='AGUARDANDO_INTEGRACAO'||!s.solicitacao)throw new Error('A integração não está preparada.');
  for(const i of s.produtos as R[])if(itemDaFilialSaida(i,Number(s.filial)))await c.query("UPDATE logistica_saidas_destinos SET status=$6,conferido_em=NOW() WHERE empresa_id=$1 AND pedido_sequencial=$2 AND lote=$3 AND sequencia=$4 AND filial_destino=$5 AND status='PENDENTE'",[empresa,i.pedido_sequencial,i.lote,i.sequencia,s.filial,destinos.some(d=>chaveItemSaida(d)===chaveItemSaida(i))?'REDIRECIONADO':'CONFERIDO']);
  for(const x of destinos)await c.query('INSERT INTO logistica_saidas_destinos(empresa_id,sessao_id,pedido,pedido_sequencial,lote,sequencia,produto,quantidade,filial_origem,filial_destino,observacao,usuario_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)',[empresa,id,x.pedido,x.pedido_sequencial,x.lote,x.sequencia,x.produto,x.quantidade,s.filial,x.filial_destino,x.observacao,usuario]);
  await c.query("UPDATE logistica_saidas_sessoes SET status='INTEGRADA',retorno=$2,versao=versao+1,alterado_em=NOW(),integracao_iniciada_em=NULL,ultimo_erro=NULL WHERE id=$1",[id,JSON.stringify(retorno)]);
  await evento(c,s,usuario,'FINALIZADA',{filial:s.filial,romaneios:retorno.romaneios,regularizacoes:retorno.regularizacoes,leituras:ls,destinos});
  for(const pid of [...new Set((s.produtos as R[]).map(i=>Number(i.pedido_sequencial)))]){
   const itens=(s.produtos as R[]).filter(i=>Number(i.pedido_sequencial)===pid),mov=ls.filter(l=>l.pedido_sequencial===pid),ds=destinos.filter(x=>x.pedido_sequencial===pid);
   const observacao=['Conferência de saída na filial '+s.filial+'.',...mov.map(l=>`Produto ${l.produto} · ${l.quantidade} un. · Série ${l.numero_serie??'sem série'}${l.epc?' · EPC '+l.epc:' · Sem EPC'}.`),...ds.map(x=>`Produto ${x.produto}: faltam ${x.quantidade} un.; conferência/entrega pela filial ${x.filial_destino}. ${x.observacao}`)].join('\n');
   await c.query('INSERT INTO logistica_separacao_eventos(empresa_id,pedido_sequencial,lotes,evento,dados,usuario_id) VALUES($1,$2,$3,$4,$5,$6)',[empresa,pid,[...new Set(itens.map(i=>Number(i.lote)))],ds.length?'CONFERENCIA_PARCIAL_OUTRA_FILIAL':'CONFERENCIA_SAIDA_FINALIZADA',JSON.stringify({pedido:Number(itens[0]?.pedido),observacao,filial:s.filial,itens:mov.map(l=>({codigo:l.produto,lote:l.lote,quantidade:l.quantidade,numero_serie:l.numero_serie,epc:l.epc})),destinos:ds,romaneios:retorno.romaneios,regularizacoes:retorno.regularizacoes,sessao_id:s.id}),usuario]);
  }
  for(const r of retorno.regularizacoes??[])if(r.tipo==='RETORNO_PENDENTE'&&r.pedido_origem_numero){
   await c.query("INSERT INTO logistica_saidas_sincronizacoes(empresa_id,pedido,incluir_retornos) VALUES($1,$2,TRUE) ON CONFLICT(empresa_id,pedido) DO UPDATE SET incluir_retornos=TRUE,proxima_tentativa_em=NOW(),erro=NULL,revisao=logistica_saidas_sincronizacoes.revisao+1",[empresa,r.pedido_origem_numero]);
   await c.query('INSERT INTO logistica_separacao_eventos(empresa_id,pedido_sequencial,lotes,evento,dados,usuario_id) VALUES($1,$2,$3,$4,$5,$6)',[empresa,r.pedido_origem,[],'RETORNO_RECEBIDO_NA_CONFERENCIA',JSON.stringify({...r,pedido:r.pedido_origem_numero,observacao:'Retorno recebido: produto '+r.produto+', série '+r.numero_serie+', '+r.quantidade+' un. na filial '+r.filial+'. Romaneio '+r.numero+'.'+(r.pedido_atual?' Conferência do pedido '+r.pedido_atual+'.':''),sessao_id:s.id}),usuario]);
  }
  for(const pedido of s.pedidos as number[])await c.query("INSERT INTO logistica_saidas_sincronizacoes(empresa_id,pedido) VALUES($1,$2) ON CONFLICT(empresa_id,pedido) DO UPDATE SET proxima_tentativa_em=NOW(),erro=NULL,revisao=logistica_saidas_sincronizacoes.revisao+1",[empresa,pedido]);

  return retrato(c,{...s,status:'INTEGRADA',retorno,versao:s.versao+1});
 });
 invalidarCacheExpedicao(empresa);return finalizado;
}

export async function excluirLeituraSaida(empresa:number,usuario:number,id:number,body:unknown){
 const d=z.object({leitura:inteiro,versao:z.number().int().nonnegative()}).parse(body);
 return tx(async c=>{
  const s=await sessao(c,empresa,id,true);await exigirFilialSaida(empresa,usuario,Number(s.filial));
  if(s.status!=='EM_CONFERENCIA'||s.integracao_iniciada_em||Number(s.integracao_progresso?.concluidos??0)>0)throw new Error('A leitura só pode ser excluída antes de finalizar a conferência. Envios à fila e saídas integradas permanecem preservados.');
  const l=(await c.query(`SELECT l.*,u.nome usuario_original FROM logistica_saidas_leituras l LEFT JOIN usuarios u ON u.id=l.usuario_id WHERE l.sessao_id=$1 AND l.id=$2 FOR UPDATE OF l`,[id,d.leitura])).rows[0];
  if(!l)return {...await retrato(c,s),aviso_leitura:'Esta leitura já foi excluída. A contagem está atualizada.'};
  if(Number(s.versao)!==d.versao)throw new Error('A conferência mudou. Confira a contagem atual antes de excluir a leitura.');
  for(const identidade of [...new Set([l.epc,l.numero_serie].filter(Boolean).map(v=>String(v).toUpperCase()))].sort())await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['saida-identidade:'+empresa+':'+identidade]);
  const item=s.produtos.find((i:R)=>chaveItemSaida(i)===chaveItemSaida(l));
  await evento(c,s,usuario,'LEITURA_EXCLUIDA',{leitura_id:l.id,pedido:item?.pedido,pedido_sequencial:l.pedido_sequencial,lote:l.lote,sequencia:l.sequencia,produto:l.produto,numero_serie:l.numero_serie,epc:l.epc,ean:l.ean,quantidade:Number(l.quantidade),usuario_original:l.usuario_original,usuario_original_id:l.usuario_id,criado_em_original:l.criado_em,observacao:'Leitura excluída antes da finalização para permitir nova conferência.'});
  await c.query('DELETE FROM logistica_saidas_leituras WHERE sessao_id=$1 AND id=$2',[id,d.leitura]);
  await c.query('UPDATE logistica_saidas_sessoes SET versao=versao+1,alterado_em=clock_timestamp() WHERE id=$1',[id]);s.versao++;
  return {...await retrato(c,s),aviso_leitura:'Leitura excluída e registrada no histórico. O equipamento pode ser conferido novamente.'};
 });
}
