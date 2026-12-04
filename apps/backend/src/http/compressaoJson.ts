import type {FastifyInstance} from 'fastify';
import {gzip} from 'node:zlib';
import {promisify} from 'node:util';
const comprimir=promisify(gzip);
function aceitaGzip(valor:string|undefined){
 const codigos=new Map((valor??'').toLowerCase().split(',').map(parte=>{
  const [nome,...parametros]=parte.trim().split(';');
  const qualidade=parametros.map(p=>p.trim()).find(p=>p.startsWith('q='));
  return [nome,qualidade?Number(qualidade.slice(2)):1] as const;
 }));
 const q=codigos.get('gzip')??codigos.get('*')??0;return Number.isFinite(q)&&q>0&&q<=1;
}
// Apenas transporte das leituras JSON. Não guarda resultados nem altera seu conteúdo.
export function registrarCompressaoJson(app:FastifyInstance){
 app.addHook('onSend',async(request,reply,payload)=>{
  if(request.method!=='GET'||!request.url.startsWith('/api/')||typeof payload!=='string'||
   !String(reply.getHeader('content-type')??'').includes('application/json')||reply.getHeader('content-encoding'))return payload;
  const tamanho=Buffer.byteLength(payload);if(tamanho<2048||tamanho>8*1024*1024)return payload;
  const vary=String(reply.getHeader('vary')??'').split(',').map(s=>s.trim()).filter(Boolean);
  if(!vary.some(s=>s.toLowerCase()==='accept-encoding'||s==='*'))vary.push('Accept-Encoding');
  reply.header('Vary',vary.join(', '));
  if(!aceitaGzip(request.headers['accept-encoding']))return payload;
  try{const compactado=await comprimir(payload,{level:4});if(compactado.length>=tamanho)return payload;
   reply.header('Content-Encoding','gzip');reply.removeHeader('Content-Length');return compactado;
  }catch{return payload;}
 });
}
