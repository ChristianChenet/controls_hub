import type sql from 'mssql';
const protegidos=new WeakSet<object>();
// Limite por Request: não altera configuração da conexão nem outras rotinas.
export function limitarRequestDecis<T extends sql.Request>(req:T,milisegundos:number):T{
 if(protegidos.has(req))return req;
 protegidos.add(req);
 Object.assign(req,{overrides:{...(req as any).overrides,requestTimeout:Math.max(1,Math.min(milisegundos,60000))}});
 const original=req.query.bind(req);
 (req as any).query=(texto:string)=>{
  let timer:ReturnType<typeof setTimeout>;
  const prazo=new Promise<never>((_,reject)=>{timer=setTimeout(()=>{
   try{req.cancel();}catch{}
   reject(Object.assign(new Error('Timeout na leitura do Decis; a última réplica válida foi preservada.'),{code:'ETIMEOUT'}));
  },Math.max(1,Math.min(milisegundos,60000)));});
  return Promise.race([original(texto),prazo]).finally(()=>clearTimeout(timer));
 };
 return req;
}
