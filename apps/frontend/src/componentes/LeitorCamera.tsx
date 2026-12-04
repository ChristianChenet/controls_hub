import {lazy,Suspense,useRef,useState} from 'react';
import {Camera} from 'lucide-react';
import './leitorCamera.css';

const ModalCamera=lazy(()=>import('./LeitorCameraModal'));

export function LeitorCamera({aoLer,disabled=false,rotulo,epc=false}:{aoLer:(codigo:string)=>void;disabled?:boolean;rotulo:string;epc?:boolean}){
 const foto=useRef<HTMLInputElement>(null);
 const [modal,abrir]=useState<{arquivo:File|null}|null>(null);
 function fotografar(){
  const campo=foto.current;
  if(!campo)return;
  campo.value='';
  campo.click();
 }
 function iniciar(){
  abrir({arquivo:null});
 }
 return <>
  <button type="button" className="ghost wmsBotaoCamera" disabled={disabled} aria-label={`Ler ${rotulo} com a câmera`}
   title="Ler com a câmera do celular" onClick={iniciar}><Camera size={19}/></button>
  <input ref={foto} type="file" accept="image/*" capture="environment" hidden
   aria-label="Fotografar código de barras" onChange={e=>{
    const arquivo=e.currentTarget.files?.[0];
    if(arquivo)abrir({arquivo});
   }}/>
  {modal&&<Suspense fallback={<span className="wmsColetorPronto" role="status">Preparando câmera…</span>}>
   <ModalCamera arquivo={modal.arquivo} epc={epc} rotulo={rotulo} fechar={()=>abrir(null)}
    fotografar={()=>{abrir(null);fotografar();}} aoLer={v=>{abrir(null);aoLer(v);}}/>
  </Suspense>}
 </>;
}
