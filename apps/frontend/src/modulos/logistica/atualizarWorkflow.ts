import {requisitarWms} from '../../servicos/api';
type Estado={id:string;estado:'EXECUTANDO'|'CONCLUIDO'|'ERRO';resultado?:Record<string,any>;erro?:string};
export async function atualizarWorkflow(parametros:Record<string,unknown>):Promise<Record<string,any>>{
 let r=await requisitarWms<Estado>('expedicao/atualizacao',parametros);const inicio=Date.now();
 while(r.estado==='EXECUTANDO'){
  if(Date.now()-inicio>600000)throw new Error('A atualização continua em andamento. Aguarde e clique em Atualizar novamente para acompanhar.');
  await new Promise(resolve=>setTimeout(resolve,1200));r=await requisitarWms<Estado>('expedicao/atualizacao/'+encodeURIComponent(r.id));
 }
 if(r.estado==='ERRO')throw new Error(r.erro||'Não foi possível atualizar. Os dados anteriores foram preservados.');
 return r.resultado??{};
}
