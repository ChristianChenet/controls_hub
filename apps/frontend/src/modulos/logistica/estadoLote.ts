import {useEffect,useState} from 'react';

export function useEstadoLote<T>(rotina:string,escopo:string,inicial:T){
 const chave='hub:logistica:'+rotina+':'+escopo;
 const [valor,alterar]=useState<T>(()=>{
  try{const salvo=localStorage.getItem(chave);return salvo?JSON.parse(salvo) as T:inicial;}
  catch{return inicial;}
 });
 useEffect(()=>{
  try{localStorage.setItem(chave,JSON.stringify(valor));}catch{/* O lote continua disponível nesta tela. */}
 },[chave,valor]);
 return [valor,alterar] as const;
}
