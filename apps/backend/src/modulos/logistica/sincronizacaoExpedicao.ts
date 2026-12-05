import {sincronizarIndicadoresPedidosExpedicao} from './buscaLocalExpedicao.js';
import {reconciliarCoberturaWorkflow} from './coberturaPedidosWorkflow.js';
import {etapasExpedicao} from './etapasExpedicao.js';
import {sincronizarDivergenciasEstoque} from './divergenciasEstoqueExpedicao.js';
import {sincronizarBuscaExpedicao,sincronizarObservacoesWorkflow} from './buscaLocalExpedicao.js';
import {banco} from '../../banco/conexao.js';
import {atualizarDetalheExpedicao,sincronizarColunaExpedicao,sincronizarPedidoCotacaoExpedicao,sincronizarPassagensBuscaExpedicao} from './workflowExpedicao.js';

export function iniciarSincronizacaoExpedicao(log:{warn:(dados:object,mensagem:string)=>void}){
 const completa=process.env.WORKFLOW_EXPEDICAO_SINCRONIZACAO_AUTOMATICA!=='0';
 const incremental=process.env.WORKFLOW_EXPEDICAO_COTACOES_INCREMENTAIS==='1';
 if(!completa&&!incremental)return ()=>{};
 let ativo=true,coberturaEmAndamento=false;
 let timer:ReturnType<typeof setTimeout>;
 let intervaloSegundos=30;
 async function executar(){
  try{
   if(incremental)await atualizarCotacaoPendente();
   if(!completa)return;
   if(!coberturaEmAndamento){coberturaEmAndamento=true;void(async()=>{const empresas=await banco.query('SELECT DISTINCT empresa_id FROM logistica_expedicao_sincronizacoes');for(const e of empresas.rows)if(ativo)await reconciliarCoberturaWorkflow(Number(e.empresa_id),(empresa,alvo)=>ativo?atualizarDetalheExpedicao(empresa,alvo):Promise.resolve());})().catch(erro=>log.warn({motivo:erro instanceof Error?erro.message:String(erro)},'Checagem de cobertura do Workflow pendente')).finally(()=>{coberturaEmAndamento=false;});}
   const empresas=await banco.query('SELECT DISTINCT empresa_id FROM logistica_expedicao_sincronizacoes');
   for(const e of empresas.rows)try{await sincronizarIndicadoresPedidosExpedicao(Number(e.empresa_id));await sincronizarObservacoesWorkflow(Number(e.empresa_id));}catch(erro){log.warn({motivo:erro instanceof Error?erro.message:String(erro)},'Observações do Workflow aguardam renovação');}
   const {rows:[tarefa]}=await banco.query(`
    SELECT empresa_id,etapa,finalizacao_inicial='2025-01-01' AS renovar_finalizacao,
     (totais IS NULL OR (finalizacao_inicial='2025-01-01'
      AND (now() AT TIME ZONE 'America/Sao_Paulo')::time < time '05:00'
      AND COALESCE(historico_reconciliado_em,'-infinity'::timestamptz)<now()-interval '1 day')) AS reconciliar_historico
    FROM logistica_expedicao_sincronizacoes
    WHERE etapa=ANY($1::text[]) AND (totais IS NOT NULL OR invalidado_em IS NOT NULL)
      AND GREATEST(ultima_tentativa_em,atualizado_em)<now()-CASE WHEN invalidado_em>=atualizado_em THEN interval '60 seconds' WHEN etapa IN('AGUARDANDO_SEPARACAO','EM_SEPARACAO') THEN interval '2 minutes' WHEN etapa='SEPARADO' THEN interval '45 minutes' ELSE interval '15 minutes' END
    ORDER BY (invalidado_em>=atualizado_em) DESC NULLS LAST,
     EXTRACT(epoch FROM now()-GREATEST(ultima_tentativa_em,atualizado_em))/CASE WHEN etapa IN('AGUARDANDO_SEPARACAO','EM_SEPARACAO') THEN 120 WHEN etapa='SEPARADO' THEN 2700 ELSE 900 END DESC,
     GREATEST(ultima_tentativa_em,atualizado_em)
    LIMIT 1
   `,[etapasExpedicao.filter(e=>e.integrada).map(e=>e.codigo)]);
   if(tarefa&&ativo){
    await banco.query('UPDATE logistica_expedicao_sincronizacoes SET ultima_tentativa_em=clock_timestamp() WHERE empresa_id=$1 AND etapa=$2',[tarefa.empresa_id,tarefa.etapa]);
    const historico=tarefa.reconciliar_historico===true;
    await sincronizarColunaExpedicao(Number(tarefa.empresa_id),tarefa.etapa,historico,!historico&&tarefa.renovar_finalizacao===true);
   }
   if(tarefa&&!['AGUARDANDO_SEPARACAO','EM_SEPARACAO'].includes(tarefa.etapa)){
    const {rows:[busca]}=await banco.query("SELECT atualizado_em<now()-interval '15 minutes' AS vencido FROM logistica_expedicao_busca_controle WHERE empresa_id=$1",[tarefa.empresa_id]);
    if(!busca||busca.vencido)await sincronizarBuscaExpedicao(Number(tarefa.empresa_id));
    const {rows:[passagens]}=await banco.query("SELECT atualizado_em<now()-interval '60 minutes' AS vencido FROM logistica_expedicao_passagens_controle WHERE empresa_id=$1",[tarefa.empresa_id]);
    if(!passagens||passagens.vencido)await sincronizarPassagensBuscaExpedicao(Number(tarefa.empresa_id));
    if(ativo)await sincronizarDivergenciasEstoque(Number(tarefa.empresa_id));
   }
   if(!tarefa)await banco.query("DELETE FROM logistica_expedicao_detalhes WHERE atualizado_em<now()-interval '1 day'");
   intervaloSegundos=30;
  }catch(erro){
   const e=erro as {code?:string;message?:string};
   if(e.code!=='42P01'&&e.code!=='42703')log.warn({codigo:e.code,motivo:e.message},'Falha ao sincronizar Workflow de Expedição');
   intervaloSegundos=60;
  }finally{
   if(ativo)agendar();
  }
 }
 function agendar(){
  timer=setTimeout(()=>void executar(),intervaloSegundos*1000);
  timer.unref();
 }
 agendar();
 return ()=>{ativo=false;clearTimeout(timer);};
}


async function atualizarCotacaoPendente(){
 const {rows:[tarefa]}=await banco.query(`
  WITH proxima AS (
   SELECT empresa_id,pedido FROM logistica_expedicao_cotacoes_pendentes
   WHERE proxima_tentativa_em<=now()
   ORDER BY proxima_tentativa_em,empresa_id,pedido
   LIMIT 1 FOR UPDATE SKIP LOCKED
  )
  UPDATE logistica_expedicao_cotacoes_pendentes T
  SET proxima_tentativa_em=now()+interval '5 minutes'
  FROM proxima P WHERE P.empresa_id=T.empresa_id AND P.pedido=T.pedido
  RETURNING T.empresa_id,T.pedido,T.revisao
 `);
 if(!tarefa)return false;
 if(await sincronizarPedidoCotacaoExpedicao(Number(tarefa.empresa_id),Number(tarefa.pedido))){
  await banco.query(`
   DELETE FROM logistica_expedicao_cotacoes_pendentes
   WHERE empresa_id=$1 AND pedido=$2 AND revisao=$3
  `,[tarefa.empresa_id,tarefa.pedido,tarefa.revisao]);
 }
 return true;
}
