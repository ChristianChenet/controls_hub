import type {FastifyInstance} from 'fastify';
import {banco} from '../../banco/conexao.js';
import {processarSaidaPendente} from './saidaEquipamentos.js';
import type {PoolClient} from 'pg';
import {ConflitoIdentificacao} from './errosIdentificacao.js';
export function iniciarIntegracaoSaidaEquipamentos(app:FastifyInstance){
 let ativo=true,timer:ReturnType<typeof setTimeout>|undefined;
 async function executar(){
  let processou=false,c:PoolClient|undefined;try{c=await banco.connect();
   if((await c.query('SELECT pg_try_advisory_lock(81729,2903) ok')).rows[0]?.ok)try{
    const j=(await c.query("SELECT empresa_id,id FROM logistica_saidas_sessoes WHERE status='AGUARDANDO_INTEGRACAO' AND proxima_integracao_em<=NOW() ORDER BY proxima_integracao_em,criado_em,id LIMIT 1")).rows[0];
    if(j){processou=true;try{await processarSaidaPendente(Number(j.empresa_id),Number(j.id));}catch(e){
     app.log.error({sessao:j.id,erro:(e as Error).message},'Falha na integração de saída. Pedidos já confirmados serão reconciliados.');
     const erro=(e as any).number===51001||e instanceof ConflitoIdentificacao||((e as any).constructor===Error&&!(e as any).code)?(e as Error).message:'Não foi possível confirmar toda a integração. Os pedidos já confirmados serão preservados. Retome a integração para continuar.';
     await c.query("UPDATE logistica_saidas_sessoes SET integracao_iniciada_em=NULL,ultimo_erro=$3,proxima_integracao_em=NOW()+interval '1 minute' WHERE empresa_id=$1 AND id=$2 AND status='AGUARDANDO_INTEGRACAO'",[j.empresa_id,j.id,erro]);
    }}
   }finally{await c.query('SELECT pg_advisory_unlock(81729,2903)');}
  }catch(e){app.log.warn({erro:(e as Error).message},'Fila de integração de saída aguardará nova tentativa.');}finally{c?.release();if(ativo){timer=setTimeout(()=>void executar(),processou?1000:3000);timer.unref();}}
 }
 app.addHook('onReady',async()=>{timer=setTimeout(()=>void executar(),1000);timer.unref();});
 app.addHook('onClose',async()=>{ativo=false;if(timer)clearTimeout(timer);});
}
