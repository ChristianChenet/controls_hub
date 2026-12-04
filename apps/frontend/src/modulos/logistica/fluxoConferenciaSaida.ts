import {itemDaFilialSaida} from '../../../../backend/src/modulos/logistica/escopoItemSaida';
type Registro=Record<string,any>;
export function progressoConferenciaSaida(s:Registro|null){
 const itens=(s?.produtos??[]).filter((i:Registro)=>itemDaFilialSaida(i,Number(s?.filial)));
 let previsto=0,conferido=0,faltam=0;
 for(const i of itens){
  const volumes=Math.max(1,Number(i.volumes)||1),quantidade=Math.max(0,Number(i.quantidade)||0);
  previsto+=quantidade*volumes;
  conferido+=Math.min(quantidade,Math.max(0,(Number(i.conferido)||0)+(Number(i.contados)||0)))*volumes;
  faltam+=Math.max(0,(Number(i.pendente)||0)-(Number(i.contados)||0))*volumes;
 }
 return {previsto:Math.round(previsto),conferido:Math.round(conferido),faltam:Math.ceil(Math.max(0,faltam-0.000001)),percentual:previsto?Math.min(100,Math.floor(conferido/previsto*100+0.000001)):0,completo:previsto>0&&faltam<0.000001&&(s?.leituras?.length??0)>0};
}
export function resumoFilaSaida(itens:Registro[]){
 const pendentes=itens.filter(i=>i.status==='AGUARDANDO_INTEGRACAO');
 return {pendentes:pendentes.length,comErro:pendentes.filter(i=>i.ultimo_erro).length,confirmados:itens.filter(i=>i.status==='INTEGRADA').length};
}

export function mesclarFilaSaida(atuais:Registro[],recebidos:Registro[]){
 const mapa=new Map<string,Registro>();for(const i of [...atuais,...recebidos]){const anterior=mapa.get(String(i.id));if(!anterior||Number(i.versao??0)>=Number(anterior.versao??0))mapa.set(String(i.id),i);}
 return [...mapa.values()].sort((a,b)=>Number(b.id)-Number(a.id)).slice(0,200);
}
