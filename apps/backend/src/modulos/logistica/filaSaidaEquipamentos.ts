import {sincronizarBuscaExpedicao} from './buscaLocalExpedicao.js';
import type {FastifyInstance} from 'fastify';
import {banco} from '../../banco/conexao.js';
import {sincronizarPedidoSaidaExpedicao} from './workflowExpedicao.js';
export function iniciarFilaSaidaEquipamentos(app:FastifyInstance){
 let timer:ReturnType<typeof setTimeout>|undefined,ativo=true;
 async function executar(){
  try{
   const c=await banco.connect();try{
    const lock=(await c.query("SELECT pg_try_advisory_lock(81729,2902) AS ok")).rows[0]?.ok;
    if(lock)try{
     const j=(await c.query('SELECT empresa_id,pedido,revisao,incluir_retornos FROM logistica_saidas_sincronizacoes WHERE proxima_tentativa_em<=NOW() ORDER BY proxima_tentativa_em LIMIT 1')).rows[0];
     if(j){try{
      if(j.incluir_retornos){const ids=(await c.query("SELECT pedido_sequencial FROM logistica_expedicao_pedidos_busca WHERE empresa_id=$1 AND ((dados->>'pedido')::bigint=$2 OR dados->'pedidos_origem' @> jsonb_build_array($2::bigint))",[j.empresa_id,j.pedido])).rows.map(r=>Number(r.pedido_sequencial));for(let inicio=0;inicio<ids.length;inicio+=100)await sincronizarBuscaExpedicao(Number(j.empresa_id),ids.slice(inicio,inicio+100));}
      if(!await sincronizarPedidoSaidaExpedicao(Number(j.empresa_id),Number(j.pedido),j.incluir_retornos===true))throw new Error('Réplicas do Workflow ainda não estão prontas para atualização incremental.');
      await c.query('DELETE FROM logistica_saidas_sincronizacoes WHERE empresa_id=$1 AND pedido=$2 AND revisao=$3',[j.empresa_id,j.pedido,j.revisao]);
     }catch(e){await c.query("UPDATE logistica_saidas_sincronizacoes SET tentativas=tentativas+1,proxima_tentativa_em=NOW()+interval '1 minute',erro=$3 WHERE empresa_id=$1 AND pedido=$2 AND revisao=$4",[j.empresa_id,j.pedido,(e as Error).message,j.revisao]);app.log.warn({pedido:j.pedido},'Atualização da conferência no Workflow aguardará nova tentativa.');}}
    }finally{await c.query('SELECT pg_advisory_unlock(81729,2902)');}
   }finally{c.release();}
  }catch(e){app.log.warn({erro:(e as Error).message},'Fila de atualização da saída aguardará nova tentativa.');}
  finally{if(ativo){timer=setTimeout(()=>void executar(),5000);timer.unref();}}
 }
 app.addHook('onReady',async()=>{timer=setTimeout(()=>void executar(),5000);timer.unref();});
 app.addHook('onClose',async()=>{ativo=false;if(timer)clearTimeout(timer);});
}
