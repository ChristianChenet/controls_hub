import type {FastifyInstance} from 'fastify';
import {banco} from '../../banco/conexao.js';
import {abrirDecisIdentificacao,ConflitoIdentificacao} from './identificacaoDecis.js';
import {exigirUsuarioDecis} from './usuarioDecis.js';
import {movimentarEstoqueSeminovos} from './estoqueSeminovosDecis.js';
export async function integrarTriagem(empresa:number,id:number){
 const c=await banco.connect();let a:Awaited<ReturnType<typeof abrirDecisIdentificacao>>|undefined,lock=false,epc='';
 try{
  const registro=(await c.query('SELECT s.*,EXISTS(SELECT 1 FROM logistica_seminovos_fotos f WHERE f.apontamento_id=s.id) AS tem_foto FROM logistica_seminovos s WHERE empresa_id=$1 AND id=$2',[empresa,id])).rows[0];if(!registro)throw new Error('Triagem não encontrada.');if(registro.status==='INTEGRADO')return registro;epc=registro.epc;
  lock=(await c.query('SELECT pg_try_advisory_lock(hashtextextended($1,0)) AS ok',[`wms:triagem:${empresa}:${epc}`])).rows[0].ok;if(!lock)return registro;
  const antes=(await c.query("SELECT 1 FROM logistica_seminovos WHERE empresa_id=$1 AND conexao_id=$2 AND empresa_decis=$3 AND epc=$4 AND id<$5 AND status='AGUARDANDO_INTEGRACAO' LIMIT 1",[empresa,registro.conexao_id,registro.empresa_decis,epc,id])).rowCount;if(antes)return registro;
  try{
   if((await c.query("SELECT 1 FROM logistica_seminovos WHERE empresa_id=$1 AND conexao_id=$2 AND empresa_decis=$3 AND epc=$4 AND id>$5 AND status='INTEGRADO' LIMIT 1",[empresa,registro.conexao_id,registro.empresa_decis,epc,id])).rowCount)throw new ConflitoIdentificacao('Já existe uma triagem mais recente integrada para esta unidade. Consulte o histórico; esta operação antiga não será reaplicada.');
   const usuarioDecis=await exigirUsuarioDecis(empresa,Number(registro.usuario_id));if(usuarioDecis!==Number(registro.codigo_usuario_decis))throw new ConflitoIdentificacao('O usuário Decis foi alterado após a triagem. Revise a operação antes de reenviar.');
   const destino=registro.destino;if(!destino?.filial)throw new ConflitoIdentificacao('Selecione a filial e o barracão do apontamento.');
   if(destino.exige_foto_movimento&&['TROCA_BARRACAO','RETORNO_ESTOQUE','TROCA_CARACTERISTICA'].includes(destino.finalidade)){
    const ultimo=(await c.query(`SELECT id FROM logistica_seminovos WHERE empresa_id=$1 AND conexao_id=$2 AND empresa_decis=$3 AND epc=$4
     AND status='INTEGRADO' AND COALESCE(destino->>'finalidade','APONTAMENTO') NOT IN ('DEVOLUCAO_ESTOQUE','RETORNO_ESTOQUE')
     ORDER BY id DESC LIMIT 1`,[empresa,registro.conexao_id,registro.empresa_decis,epc])).rows[0]?.id??null;
    if(ultimo!==(destino.anterior?.id??null))throw new ConflitoIdentificacao('O apontamento anterior mudou. Leia o EPC novamente.');
   }
   a=await abrirDecisIdentificacao(empresa,{conexao_id:Number(registro.conexao_id),empresa_decis:Number(registro.empresa_decis)});
   await c.query('UPDATE logistica_seminovos SET tentativas=tentativas+1,alterado_em=NOW() WHERE empresa_id=$1 AND id=$2',[empresa,id]);
   const operador=(await c.query('SELECT administrador,superadmin FROM usuarios WHERE id=$1',[registro.usuario_id])).rows[0];
   const filiaisPermitidas=operador?.administrador||operador?.superadmin?null:(await c.query('SELECT DISTINCT filial FROM logistica_usuario_locais_wms WHERE empresa_id=$1 AND usuario_id=$2',[empresa,registro.usuario_id])).rows.map(r=>String(r.filial));
   const retornoEstoque=destino.finalidade==='RETORNO_ESTOQUE';
   const retorno=await movimentarEstoqueSeminovos(a.pool,{empresa:a.empresa,chave:registro.chave,produto:registro.codigo_produto,epc,serie:registro.numero_serie,filialDestino:destino.filial,filialOrigem:registro.filial_origem,localDestino:destino.finalidade==='DEVOLUCAO_ESTOQUE'||retornoEstoque?9:11,operacao:'AUTO',filiaisPermitidas,barracao:destino.codigo,localizacao:destino.endereco?.localizacao??null,somenteTroca:destino.finalidade==='TROCA_BARRACAO',devolucaoSaida:destino.devolucao_saida??null,observacao:registro.observacao,caracteristicas:registro.caracteristicas,usuario:usuarioDecis,retornoEstoque,trocaCaracteristica:destino.finalidade==='TROCA_CARACTERISTICA',temFoto:registro.tem_foto,exigirFotoMovimento:destino.exige_foto_movimento});
   const integrado=(await c.query("UPDATE logistica_seminovos SET status='INTEGRADO',retorno_decis=$3,erro=NULL,integrado_em=NOW(),alterado_em=NOW() WHERE empresa_id=$1 AND id=$2 RETURNING *",[empresa,id,JSON.stringify(retorno)])).rows[0];
   return {...integrado,tem_foto:registro.tem_foto};
  }catch(e){
   const n=Number((e as any).number),conflito=e instanceof ConflitoIdentificacao||n===51001,permanente=[207,208,229,515,547].includes(n);
   const status=conflito?'CONFLITO':permanente?'ERRO':'AGUARDANDO_INTEGRACAO',erro=conflito?(e as Error).message:permanente?'Revise a instalação e as permissões da integração de Seminovos no Decis.':'Aguardando confirmação do Decis. Não repita a movimentação com outra leitura; consulte esta integração.';
   return (await c.query('UPDATE logistica_seminovos SET status=$3,erro=$4,alterado_em=NOW(),proxima_tentativa=NOW()+INTERVAL \'30 seconds\' WHERE empresa_id=$1 AND id=$2 RETURNING *',[empresa,id,status,erro])).rows[0];
  }
 }finally{if(a)await a.pool.close().catch(()=>{});if(lock)await c.query('SELECT pg_advisory_unlock(hashtextextended($1,0))',[`wms:triagem:${empresa}:${epc}`]);c.release();}
}
export function iniciarFilaSeminovos(app:FastifyInstance){let ativo=false;const timer=setInterval(async()=>{if(ativo)return;ativo=true;try{const pendentes=(await banco.query("SELECT empresa_id,id FROM logistica_seminovos WHERE status='AGUARDANDO_INTEGRACAO' AND proxima_tentativa<=NOW() ORDER BY id LIMIT 3")).rows;for(const p of pendentes)await integrarTriagem(Number(p.empresa_id),Number(p.id));}catch{app.log.warn('A fila de Seminovos será consultada novamente no próximo intervalo.');}finally{ativo=false;}},30000);timer.unref();app.addHook('onClose',async()=>clearInterval(timer));}
