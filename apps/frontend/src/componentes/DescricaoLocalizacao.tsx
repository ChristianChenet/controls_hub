import {useEffect,useState} from 'react';
import {requisitarWms} from '../servicos/api';
import './descricaoLocalizacao.css';
type R=Record<string,any>;
const preenchido=(v:unknown)=>v!==null&&v!==undefined&&String(v).trim()!=='';
export function descricaoEndereco(e:R|undefined){
 if(!e)return '';
 if(e.descricao_localizacao)return String(e.descricao_localizacao);
 const codigo=String(e.localizacao??'').replace(/[^a-z0-9]/gi,'').toUpperCase(),nome=String(e.descricao_posicao??'').trim();
 const partes:string[]=[];
 if(nome&&nome.replace(/[^a-z0-9]/gi,'').toUpperCase()!==codigo)partes.push(nome);
 for(const[t,c,d]of[['Barracão','barracao','descricao_barracao'],['Corredor','corredor','descricao_corredor'],['Prateleira','prateleira','descricao_prateleira'],['Andar','andar',''],['Apartamento','apartamento',''],['Lado','lado','']] as const){
  const v=c==='lado'?(e.posicao_no_apartamento??e.lado):e[c];
  if(preenchido(e[d]))partes.push(String(e[d]).trim());else if(preenchido(v))partes.push(t+' '+v);
 }
 return partes.join(' · ');
}
type Espera={resolver:(r:R|null)=>void;codigo:string};
let escopo='',timer:ReturnType<typeof setTimeout>|undefined;
const cache=new Map<string,{ate:number;valor:Promise<R|null>}>(),pendentes:Espera[]=[];
export function consultarDescricaoLocalizacao(valor:unknown):Promise<R|null>{
 const codigo=String(valor??'').trim().replace(/[\s-]/g,'').toUpperCase();
 if(!/^F[A-Z0-9]{3,79}$/.test(codigo))return Promise.resolve(null);
 const token=localStorage.getItem('controlSHubToken')??'';
 if(token!==escopo){escopo=token;cache.clear();for(const p of pendentes.splice(0))p.resolver(null);}
 const existente=cache.get(codigo);if(existente&&existente.ate>Date.now())return existente.valor;
 const valorPromise=new Promise<R|null>(resolver=>pendentes.push({codigo,resolver}));cache.set(codigo,{ate:Date.now()+120000,valor:valorPromise});
 if(cache.size>1000)cache.delete(cache.keys().next().value!);
 if(!timer)timer=setTimeout(()=>void descarregar(),40);
 return valorPromise;
}
async function descarregar(){
 timer=undefined;const lote=pendentes.splice(0,200),contexto=escopo;
 try{const r=await requisitarWms<R[]>('localizacoes/descricoes',{localizacoes:lote.map(p=>p.codigo)}),porCodigo=new Map(r.map(e=>[e.localizacao,e]));for(const p of lote)p.resolver(contexto===escopo?porCodigo.get(p.codigo)??null:null);}
 catch{for(const p of lote)p.resolver(null);}
 if(pendentes.length&&!timer)timer=setTimeout(()=>void descarregar(),40);
}
export function DescricaoLocalizacao({codigo,endereco}:{codigo:unknown;endereco?:R}){
 const [cadastro,C]=useState<R|null>(null),chave=String(codigo??''),token=localStorage.getItem('controlSHubToken')??'';
 const completo=Boolean(endereco?.descricao_localizacao)||['barracao','corredor','prateleira','andar','apartamento','lado'].every(c=>preenchido(endereco?.[c]));
 useEffect(()=>{let ativo=true;C(null);if(!completo)void consultarDescricaoLocalizacao(chave).then(r=>{if(ativo)C(r);});return()=>{ativo=false;};},[chave,completo,token]);
 const texto=descricaoEndereco(cadastro??endereco);return texto?<span className="wmsDescricaoLocalizacao">{texto}</span>:null;
}
