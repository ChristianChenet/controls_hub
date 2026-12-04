import {useEffect,useRef,useState} from 'react';

export function useTelaInteiraExpedicao(){
 const [ativa,A]=useState(false),nativa=useRef(false);
 useEffect(()=>{if(!ativa)return;document.body.classList.add('expModoTelaInteira');return()=>document.body.classList.remove('expModoTelaInteira');},[ativa]);
 useEffect(()=>{const mudar=()=>{if(nativa.current&&!document.fullscreenElement){nativa.current=false;A(false);}};document.addEventListener('fullscreenchange',mudar);return()=>{document.removeEventListener('fullscreenchange',mudar);if(nativa.current&&document.fullscreenElement)void document.exitFullscreen().catch(()=>{});};},[]);
 useEffect(()=>{if(!ativa)return;const tecla=(e:KeyboardEvent)=>{if(e.key==='Escape'&&!document.fullscreenElement&&!document.querySelector('.wmsModalOverlay,.expOrdenacaoMenu'))A(false);};document.addEventListener('keydown',tecla);return()=>document.removeEventListener('keydown',tecla);},[ativa]);
 async function alternar(){
  if(ativa){A(false);if(nativa.current&&document.fullscreenElement){nativa.current=false;await document.exitFullscreen().catch(()=>{});}return;}
  A(true);
  if(document.documentElement.requestFullscreen){try{await document.documentElement.requestFullscreen();nativa.current=true;}catch{nativa.current=false;}}
 }
 return {ativa,alternar};
}

export function useAtualizacaoExpedicao(ativa:boolean,minutos:number,pronta:boolean,executar:()=>Promise<void>){
 const [proxima,P]=useState<string|null>(null),fn=useRef(executar);fn.current=executar;
 useEffect(()=>{
  if(!ativa||!pronta||!Number.isInteger(minutos)||minutos<1||minutos>1440){P(null);return;}
  const ms=minutos*60000;
  P(new Date(Date.now()+ms).toISOString());
  const timer=window.setInterval(()=>{P(new Date(Date.now()+ms).toISOString());void fn.current();},ms);
  return()=>window.clearInterval(timer);
 },[ativa,minutos,pronta]);
 return proxima;
}
