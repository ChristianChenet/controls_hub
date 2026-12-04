type Entrada={empresa:number;expira:number;pendente:boolean;valor:Promise<unknown>};
export class CacheConsultaSeparacao{
 private entradas=new Map<string,Entrada>();
 constructor(private agora=()=>Date.now(),private ttl=10000){}
 invalidar(empresa:number){for(const [chave,e] of this.entradas)if(e.empresa===empresa)this.entradas.delete(chave);}
 async ler<T>(empresa:number,chave:string,carregar:()=>Promise<T>,forcar=false):Promise<T>{
  const anterior=this.entradas.get(chave);
  if(anterior&&(anterior.pendente||(!forcar&&anterior.expira>this.agora())))return structuredClone(await anterior.valor) as T;
  const entrada:Entrada={empresa,expira:0,pendente:true,valor:Promise.resolve()};
  entrada.valor=Promise.resolve().then(carregar).then(v=>{entrada.pendente=false;entrada.expira=this.agora()+this.ttl;return v;}).catch(e=>{if(this.entradas.get(chave)===entrada)this.entradas.delete(chave);throw e;});
  this.entradas.set(chave,entrada);
  if(this.entradas.size>120)for(const [k,v] of this.entradas){if(!v.pendente&&k!==chave){this.entradas.delete(k);if(this.entradas.size<=100)break;}}
  return structuredClone(await entrada.valor) as T;
 }
}
export const cacheConsultaSeparacao=new CacheConsultaSeparacao();
