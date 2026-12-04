import {chaveItemSaida} from './consultaSaidaEquipamentos.js';
import {itemDaFilialSaida} from './escopoItemSaida.js';
type R=Record<string,any>;
const grupo=(i:R)=>[i.pedido_sequencial,i.lote,i.codigo].join(':');
function quantidade(valor:unknown){
 const n=Number(valor);if(!Number.isFinite(n)||n<0)throw new Error('Quantidade inválida na conferência. Atualize o pedido antes de continuar.');return n;
}
export function linhasPendentesSaida(produtos:R[],leituras:R[],filial:number,codigo?:number){
 const contagens=new Map<string,number>();
 for(const l of leituras){const k=chaveItemSaida(l);contagens.set(k,(contagens.get(k)??0)+quantidade(l.quantidade));}
 return produtos.filter(i=>(codigo===undefined||Number(i.codigo)===codigo)&&itemDaFilialSaida(i,filial)).map<R>(i=>{
  const pendente=quantidade(i.pendente),contados=contagens.get(chaveItemSaida(i))??0;
  return {...i,pendente,contados,restantes:Math.max(0,pendente-contados)};
 }).filter(i=>i.restantes>0.000001).sort((a,b)=>Number(a.pedido_sequencial)-Number(b.pedido_sequencial)||Number(a.lote)-Number(b.lote)||Number(a.sequencia)-Number(b.sequencia));
}
export function opcoesAgrupadasSaida(linhas:R[]){
 const grupos=new Map<string,R>();
 for(const i of linhas){const k=grupo(i),g=grupos.get(k);if(g){g.pendente+=i.pendente;g.contados+=i.contados;g.restantes+=i.restantes;}else grupos.set(k,{...i});}
 return [...grupos.values()];
}
export function selecionarLinhaSaida(linhas:R[],escolha?:R):R|undefined{
 if(escolha?.lote)return linhas.find(i=>Number(i.pedido_sequencial)===Number(escolha.pedido_sequencial)&&Number(i.lote)===Number(escolha.lote));
 return new Set(linhas.map(grupo)).size===1?linhas[0]:undefined;
}
