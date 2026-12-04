import {useEffect,useState} from 'react';
import {Volume2,VolumeX} from 'lucide-react';
let contexto:AudioContext|null=null;
let ligado=true;
try{ligado=localStorage.getItem('hub:sons:conferencia')!=='0';}catch{/* Preferência opcional. */}
export function prepararSomConferencia(){
 if(!ligado)return;
 try{contexto??=new AudioContext();if(contexto.state==='suspended')void contexto.resume().catch(()=>{});}catch{/* O coletor pode não oferecer áudio. */}
}
export function tocarSomConferencia(final=false){
 if(!ligado||!contexto||contexto.state!=='running')return;
 const ctx=contexto,inicio=ctx.currentTime;
 for(const [atraso,frequencia,duracao] of final?[[0,880,.12],[.15,1175,.12],[.30,1568,.30]]:[[0,1100,.09]]){
  const os=ctx.createOscillator(),ganho=ctx.createGain();os.type='sine';os.frequency.value=frequencia;
  ganho.gain.setValueAtTime(0,inicio+atraso);ganho.gain.linearRampToValueAtTime(.18,inicio+atraso+.008);
  ganho.gain.exponentialRampToValueAtTime(.001,inicio+atraso+duracao);
  os.connect(ganho);ganho.connect(ctx.destination);os.onended=()=>{os.disconnect();ganho.disconnect();};
  os.start(inicio+atraso);os.stop(inicio+atraso+duracao+.02);
 }
}
export function SomConferencia(){
 const [ativo,A]=useState(ligado);
 useEffect(()=>{const iniciar=()=>prepararSomConferencia();window.addEventListener('pointerdown',iniciar,{passive:true});window.addEventListener('keydown',iniciar);return()=>{window.removeEventListener('pointerdown',iniciar);window.removeEventListener('keydown',iniciar);};},[]);
 return <button type="button" className="ghost" aria-pressed={ativo} title="Sinal sonoro ao conferir e ao completar a nota" onClick={()=>{ligado=!ligado;A(ligado);try{localStorage.setItem('hub:sons:conferencia',ligado?'1':'0');}catch{}if(ligado){prepararSomConferencia();setTimeout(()=>tocarSomConferencia(),80);}}}>{ativo?<Volume2 size={17}/>:<VolumeX size={17}/>}Som {ativo?'ligado':'desligado'}</button>;
}
