import {useEffect,useRef,useState} from 'react';
import {Camera,Flashlight,FlashlightOff,RefreshCw} from 'lucide-react';
import {ModalWms} from './ModalWms';
import {criarConfirmacaoCamera,criarDecodificadorCamera,desenharFaixaCamera,lerFotoCodigo,mensagemErroCamera} from '../servicos/leituraCamera';
import {abrirCameraAparelho,cameraDisponivel} from '../servicos/cameraAparelho';
import './cameraConfiguracao.css';
type Recursos=MediaTrackCapabilities&{torch?:boolean;focusMode?:string[];zoom?:{min:number;max:number;step:number}};
export default function LeitorCameraModal({arquivo,epc,rotulo,fechar,fotografar,aoLer}:{arquivo:File|null;epc:boolean;rotulo:string;fechar:()=>void;fotografar:()=>void;aoLer:(codigo:string)=>void}){
 const video=useRef<HTMLVideoElement>(null),mira=useRef<HTMLDivElement>(null),stream=useRef<MediaStream|null>(null),retorno=useRef(aoLer);retorno.current=aoLer;
 const [erro,E]=useState(''),[pronto,P]=useState(false),[tentativa,T]=useState(0),[recursos,R]=useState<Recursos>({}),[lanterna,L]=useState(false),[zoom,Z]=useState(1);
 const disponivel=cameraDisponivel();
 const aceita=(v:string)=>!epc||/^\d{24}$/.test(v);
 function parar(){stream.current?.getTracks().forEach(t=>t.stop());stream.current=null;if(video.current)video.current.srcObject=null;}
 useEffect(()=>{
  let cancelado=false,finalizado=false,timer:ReturnType<typeof setTimeout>|undefined;
  E('');P(false);L(false);R({});
  const sucesso=(v:string)=>{if(cancelado||finalizado)return;finalizado=true;parar();retorno.current(v);};
  async function iniciar(){
   if(arquivo){
    try{
     const codigo=await lerFotoCodigo(arquivo,()=>cancelado,undefined,aceita);
     if(cancelado)return;
     if(codigo)sucesso(codigo);
     else E('Código não reconhecido. Fotografe uma única etiqueta, com boa luz e sem cortar as barras.');
    }catch(e){if(!cancelado)E((e as Error).message);}
    return;
   }
   try{
    if(!cameraDisponivel()){E('O navegador bloqueou o vídeo da câmera neste endereço. Abra as instruções abaixo para habilitar a leitura ao vivo neste aparelho.');return;}
    // Prepare the decoder before requesting camera access. The chunk loads only on demand.
    const ler=await criarDecodificadorCamera();if(cancelado)return;
    let s:MediaStream;try{s=await abrirCameraAparelho({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080},frameRate:{ideal:15,max:24}}});}catch(e){if((e as Error).name!=='OverconstrainedError'||cancelado)throw e;s=await abrirCameraAparelho({audio:false,video:{facingMode:{ideal:'environment'}}});}
    if(cancelado){s.getTracks().forEach(t=>t.stop());return;}stream.current=s;
    const tela=video.current;if(!tela){parar();return;}tela.srcObject=s;await tela.play();if(cancelado)return;
    const track=s.getVideoTracks()[0],cap=track.getCapabilities?.() as Recursos|undefined;R(cap??{});
    if(cap?.zoom)Z(Number((track.getSettings() as MediaTrackSettings&{zoom?:number}).zoom??cap.zoom.min));
    if(cap?.focusMode?.includes('continuous'))void track.applyConstraints({advanced:[{focusMode:'continuous'} as MediaTrackConstraintSet]}).catch(()=>{});
    P(true);const canvas=document.createElement('canvas'),confirmar=criarConfirmacaoCamera();
    const proximo=async()=>{if(cancelado||finalizado)return;try{if(mira.current&&desenharFaixaCamera(canvas,tela,mira.current)){const v=await ler(canvas);if(cancelado||finalizado)return;if(v&&aceita(v)){const confirmado=confirmar(v);if(confirmado){sucesso(confirmado);return;}}}}catch{/* A frame interrupted by a camera change is retried. */}if(!cancelado&&!finalizado)timer=setTimeout(()=>void proximo(),160);};
    void proximo();
   }catch(e){parar();if(!cancelado)E(mensagemErroCamera(e));}
  }
  void iniciar();
  const visibilidade=()=>{if(!arquivo&&document.hidden&&!finalizado){cancelado=true;clearTimeout(timer);parar();P(false);E('Câmera pausada. Toque em tentar novamente para continuar.');}};
  document.addEventListener('visibilitychange',visibilidade);
  return()=>{cancelado=true;clearTimeout(timer);parar();document.removeEventListener('visibilitychange',visibilidade);};
 },[arquivo,tentativa,epc]);
 async function ajustar(valor:MediaTrackConstraintSet){const t=stream.current?.getVideoTracks()[0];if(!t)return false;try{await t.applyConstraints({advanced:[valor]});return true;}catch{E('Este ajuste não está disponível nesta câmera. Continue com boa iluminação.');return false;}}
 return <ModalWms titulo={`Câmera · ${rotulo}`} fechar={()=>{parar();fechar();}}>
  <div className="wmsLeitorCamera">
   {!arquivo&&<><p>Centralize <strong>um código de barras</strong>, sem cortar as pontas da etiqueta.</p>
   <div className="wmsCameraJanela">
    <video ref={video} autoPlay muted playsInline aria-label="Imagem da câmera traseira"/>
    <div ref={mira} className="wmsCameraMira" aria-hidden="true"/>
    {!pronto&&!erro&&<span role="status">Abrindo câmera…</span>}
   </div></>}
   {arquivo&&!erro&&<p className="wmsCameraProcessando" role="status">Reconhecendo o código da foto…</p>}
   {erro&&<p role="alert" className="wmsCameraErro">{erro}</p>}
   {!arquivo&&!disponivel&&window.location.protocol==='http:'&&<details className="wmsCameraConfiguracao" open>
    <summary>Habilitar câmera ao vivo neste HTTP pelo Chrome</summary>
    <ol>
     <li>Abra uma nova aba no Chrome e digite <code>chrome://flags/#unsafely-treat-insecure-origin-as-secure</code>.</li>
     <li>Em <strong>Insecure origins treated as secure</strong>, informe somente o endereço abaixo e selecione <strong>Enabled</strong>.</li>
     <li>Toque em <strong>Relaunch</strong>, volte ao Hub e permita o uso da câmera.</li>
    </ol>
    <label>Endereço deste Hub<input aria-label="Endereço HTTP para habilitar a câmera" readOnly value={window.location.origin} onFocus={e=>e.currentTarget.select()}/></label>
   </details>}
   <div className="wmsCameraAcoes">
    {recursos.torch&&<button type="button" className="ghost" aria-pressed={lanterna} onClick={async()=>{if(await ajustar({torch:!lanterna} as MediaTrackConstraintSet))L(!lanterna);}}>{lanterna?<FlashlightOff size={17}/>:<Flashlight size={17}/>}Lanterna</button>}
    {erro&&!arquivo&&<button type="button" className="ghost" onClick={()=>T(t=>t+1)}><RefreshCw size={16}/>Tentar novamente</button>}
    {(!arquivo||erro)&&<button type="button" className="ghost" onClick={()=>{parar();fotografar();}}>
     <Camera size={17}/>{arquivo?'Fotografar novamente':'Usar fotografia'}
    </button>}
   </div>
   {recursos.zoom&&<label className="wmsCameraZoom">Aproximação <input type="range" aria-label="Aproximação da câmera" min={recursos.zoom.min} max={Math.max(recursos.zoom.min,Math.min(recursos.zoom.max,4))} step={recursos.zoom.step||.1} value={zoom} onChange={e=>{const n=Number(e.target.value);Z(n);void ajustar({zoom:n} as MediaTrackConstraintSet);}}/></label>}
   {!arquivo&&disponivel&&<small>Ao reconhecer o código na moldura, o Hub confirma a leitura e avança automaticamente.</small>}
  </div>
 </ModalWms>;
}


