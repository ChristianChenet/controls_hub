import {useEffect,useRef,useState} from 'react';
import {Camera,Check,RefreshCw} from 'lucide-react';
import {ModalWms} from './ModalWms';
import {abrirCameraAparelho} from '../servicos/cameraAparelho';
import {prepararJpegVideoApontamento} from '../servicos/imagemCapturada';
import './capturaFotoProduto.css';

export function CapturaFotoProduto({fechar,aoConfirmar}:{fechar:()=>void;aoConfirmar:(foto:string)=>void}){
 const video=useRef<HTMLVideoElement>(null);
 const stream=useRef<MediaStream|null>(null);
 const trava=useRef(false);
 const [foto,setFoto]=useState(''),[pronto,setPronto]=useState(false);
 const [erro,setErro]=useState(''),[tentativa,setTentativa]=useState(0),[confirmando,setConfirmando]=useState(false);

 function parar(){
  stream.current?.getTracks().forEach(t=>t.stop());
  stream.current=null;
  if(video.current)video.current.srcObject=null;
 }

 useEffect(()=>{
  let cancelado=false;
  setPronto(false);setErro('');
  if(foto)return;
  async function iniciar(){
   try{
    let captura:MediaStream;
    try{
     captura=await abrirCameraAparelho({
      audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1440},height:{ideal:1080}},
     });
    }catch(e){
     if((e as Error).name!=='OverconstrainedError')throw e;
     captura=await abrirCameraAparelho({audio:false,video:{facingMode:{ideal:'environment'}}});
    }
    if(cancelado){captura.getTracks().forEach(t=>t.stop());return;}
    stream.current=captura;
    const tela=video.current;
    if(!tela){parar();return;}
    tela.srcObject=captura;
    await tela.play();
    if(cancelado)return;
    const track=captura.getVideoTracks()[0];
    const recursos=track.getCapabilities?.() as (MediaTrackCapabilities&{focusMode?:string[]})|undefined;
    if(recursos?.focusMode?.includes('continuous')){
     void track.applyConstraints({advanced:[{focusMode:'continuous'} as MediaTrackConstraintSet]}).catch(()=>{});
    }
    setPronto(tela.readyState>=2&&tela.videoWidth>0);
   }catch(e){
    parar();
    if(cancelado)return;
    const nome=(e as Error).name;
    setErro(nome==='NotAllowedError'||nome==='SecurityError'
     ?'Permita o acesso à câmera do Hub nas configurações do navegador.'
     :nome==='NotReadableError'||nome==='TrackStartError'
      ?'Feche a câmera do Android e tente novamente.'
      :'Não foi possível abrir a câmera do produto. Feche e tente novamente ou escolha uma foto da galeria.');
   }
  }
  function pausar(){
   if(!document.hidden)return;
   cancelado=true;parar();setPronto(false);
   setErro('Câmera pausada. Toque em Tentar novamente para continuar.');
  }
  document.addEventListener('visibilitychange',pausar);
  void iniciar();
  return()=>{cancelado=true;parar();document.removeEventListener('visibilitychange',pausar);};
 },[foto,tentativa]);

 function fotografar(){
  if(!video.current||trava.current)return;
  try{
   const imagem=prepararJpegVideoApontamento(video.current);
   parar();setFoto(imagem);setErro('');
  }catch(e){setErro((e as Error).message);}
 }

 function confirmar(){
  if(!foto||trava.current)return;
  trava.current=true;setConfirmando(true);
  try{aoConfirmar(foto);}
  catch(e){trava.current=false;setConfirmando(false);setErro((e as Error).message);}
 }

 return <ModalWms titulo="Foto do produto" fechar={()=>{if(!trava.current){parar();fechar();}}}>
  <div className="capturaProduto">
   <p>{foto?'Confira a foto e confirme para anexar ao apontamento.':'Enquadre o produto e fotografe para registrar seu estado.'}</p>
   <div className="capturaProdutoJanela">
    {foto?<img src={'data:image/jpeg;base64,'+foto} alt="Foto do produto para confirmação"/>:
     <video ref={video} autoPlay playsInline muted aria-label="Câmera do produto"
      onLoadedData={()=>setPronto(Boolean(video.current?.videoWidth))}
      onCanPlay={()=>setPronto(Boolean(video.current?.videoWidth))}/>}
    {!foto&&!pronto&&!erro&&<span role="status">Abrindo câmera…</span>}
   </div>
   {erro&&<p className="capturaProdutoErro" role="alert">{erro}</p>}
   <div className="capturaProdutoAcoes">
    {foto?<>
     <button type="button" className="ghost" disabled={confirmando} onClick={()=>{setFoto('');setTentativa(v=>v+1);}}>
      <RefreshCw size={17}/>Tirar outra
     </button>
     <button type="button" className="primary" disabled={confirmando} onClick={confirmar}>
      <Check size={19}/>{confirmando?'Anexando…':'Usar esta foto'}
     </button>
    </>:<>
     {erro&&<button type="button" className="ghost" onClick={()=>setTentativa(v=>v+1)}><RefreshCw size={17}/>Tentar novamente</button>}
     <button type="button" className="primary" disabled={!pronto} onClick={fotografar}><Camera size={19}/>Fotografar</button>
    </>}
   </div>
  </div>
 </ModalWms>;
}
