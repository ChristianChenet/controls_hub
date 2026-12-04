import {etapasExpedicao} from './etapasExpedicao.js';
import {randomUUID} from 'node:crypto';
import {z} from 'zod';
import {atualizarEtapaWorkflow,sincronizarPedidoEtapasExpedicao,atualizarDetalheExpedicao} from './workflowExpedicao.js';
type Trabalho={id:string;empresa:number;usuario:number;estado:'EXECUTANDO'|'CONCLUIDO'|'ERRO';resultado?:unknown;erro?:string;criado:number};
const trabalhos=new Map<string,Trabalho>(),ativos=new Map<string,string>();
const entrada=z.discriminatedUnion('tipo',[
 z.object({tipo:z.literal('ETAPA'),etapa:z.string().refine(c=>etapasExpedicao.some(e=>e.codigo===c&&e.integrada),'Etapa inválida.'),pedido:z.coerce.number().int().positive().max(2147483647).nullable().default(null)}),
 z.object({tipo:z.literal('DETALHE'),pedido_sequencial:z.coerce.number().int().positive(),lote:z.coerce.number().int().positive().nullable().default(null),etapa:z.string().max(80).default(''),consulta_pedido:z.enum(['0','1']).default('0'),servico_documento:z.string().max(180).default(''),regularizacao_documento:z.string().max(160).default('')})
]);
export async function solicitarAtualizacaoWorkflow(empresa:number,usuario:number,body:unknown){
 const d=entrada.parse(body),chave=JSON.stringify([empresa,usuario,d]),ativo=ativos.get(chave);if(ativo)return {id:ativo,estado:'EXECUTANDO'};
 for(const [id,t]of trabalhos)if(t.estado!=='EXECUTANDO'&&t.criado<Date.now()-1800000)trabalhos.delete(id);
 if([...trabalhos.values()].filter(t=>t.estado==='EXECUTANDO').length>=64)throw new Error('Há atualizações em andamento. Aguarde alguns instantes.');
 const t:Trabalho={id:randomUUID(),empresa,usuario,estado:'EXECUTANDO',criado:Date.now()};trabalhos.set(t.id,t);ativos.set(chave,t.id);
 void Promise.resolve().then(()=>d.tipo==='ETAPA'?(d.pedido&&d.etapa!=='PENDENCIAS_ESTOQUE'?sincronizarPedidoEtapasExpedicao(empresa,d.pedido,[d.etapa]).then(r=>{if(!r)throw new Error('Esta etapa ainda está na primeira atualização. Tente novamente em instantes.');return {etapa:d.etapa,pedido:d.pedido};}):atualizarEtapaWorkflow(empresa,d.etapa)):atualizarDetalheExpedicao(empresa,d)).then(r=>{t.resultado=r;t.estado='CONCLUIDO';}).catch(e=>{t.erro=e instanceof Error?e.message:'Não foi possível atualizar. Os dados anteriores foram preservados.';t.estado='ERRO';}).finally(()=>{if(ativos.get(chave)===t.id)ativos.delete(chave);});
 return {id:t.id,estado:t.estado};
}
export async function consultarAtualizacaoWorkflow(empresa:number,usuario:number,id:unknown){
 const t=trabalhos.get(z.string().uuid().parse(id));if(!t||t.empresa!==empresa||t.usuario!==usuario)throw new Error('A atualização foi interrompida ou expirou. Clique em Atualizar novamente.');
 return {id:t.id,estado:t.estado,...(t.estado==='CONCLUIDO'?{resultado:t.resultado}:{}),...(t.estado==='ERRO'?{erro:t.erro}:{})};
}
