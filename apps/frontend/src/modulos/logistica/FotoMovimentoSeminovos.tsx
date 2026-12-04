import {useEffect,useRef,useState} from 'react';
import {Camera,CheckCircle2,ImagePlus} from 'lucide-react';
import {ModalWms} from '../../componentes/ModalWms';
import {requisitarWms} from '../../servicos/api';
import {prepararJpegApontamento} from '../../servicos/imagemCapturada';
import {cameraDisponivel} from '../../servicos/cameraAparelho';
import {CapturaFotoProduto} from '../../componentes/CapturaFotoProduto';
import './fotoMovimentoSeminovos.css';

export function FotoMovimentoSeminovos({foto,alterar,ocupado}:{foto:string;alterar:(foto:string)=>void;ocupado:boolean}){
 const camera=useRef<HTMLInputElement>(null),galeria=useRef<HTMLInputElement>(null);
 const ativo=useRef(false);
 const [preparando,P]=useState(false),[erro,E]=useState('');
 const [capturando,C]=useState(false);
 useEffect(()=>{ativo.current=true;return()=>{ativo.current=false;};},[]);
 function abrir(input:HTMLInputElement|null){
  if(!input)return;
  E('');input.value='';input.click();
 }
 async function receberFoto(arquivo:File|undefined){
  if(!arquivo)return;
  P(true);E('');
  try{
   const fotoPreparada=await prepararJpegApontamento(arquivo);
   if(ativo.current)alterar(fotoPreparada);
  }catch(e){if(ativo.current)E((e as Error).message);}
  finally{if(ativo.current)P(false);}
 }
 return <section className="apFotoMovimento">
  <div><h3>Foto do produto <small>Obrigatória</small></h3><p>Fotografe o estado da unidade para registrar a movimentação.</p></div>
  {foto&&<><img src={'data:image/jpeg;base64,'+foto} alt="Prévia da foto do produto"/><p role="status"><CheckCircle2 size={16}/> Foto anexada. Confirme o apontamento abaixo.</p></>}
  <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={e=>void receberFoto(e.currentTarget.files?.[0])}/>
  <input ref={galeria} type="file" accept="image/*" hidden onChange={e=>void receberFoto(e.currentTarget.files?.[0])}/>
  <div className="wmsActions">
   <button type="button" className="ghost" disabled={ocupado||preparando} onClick={()=>{
    E('');
    if(cameraDisponivel())C(true);
    else abrir(camera.current);
   }}>
    <Camera size={17}/>{foto?'Refazer foto':'Tirar foto'}
   </button>
   <button type="button" className="ghost" disabled={ocupado||preparando} onClick={()=>abrir(galeria.current)}>
    <ImagePlus size={17}/>Escolher foto da galeria
   </button>
  </div>
  {preparando&&<p role="status">Preparando foto…</p>}
  {erro&&<p className="apErro" role="alert">{erro}</p>}
  {capturando&&<CapturaFotoProduto fechar={()=>C(false)} aoConfirmar={imagem=>{
   alterar(imagem);C(false);E('');
  }}/>}
 </section>;
}

export function FotoHistoricoSeminovos({id,fechar}:{id:string|number;fechar:()=>void}){
 const [foto,F]=useState(''),[erro,E]=useState('');
 useEffect(()=>{
  let ativo=true;
  requisitarWms<{foto:string}>(`seminovos/${id}/foto`).then(r=>{if(ativo)F(r.foto);}).catch(e=>{if(ativo)E(e.message);});
  return()=>{ativo=false;};
 },[id]);
 return <ModalWms titulo="Foto do apontamento" fechar={fechar}>
  {foto?<img className="apFotoHistorico" src={'data:image/jpeg;base64,'+foto} alt="Foto do produto no momento da movimentação"/>:
   erro?<p className="apErro" role="alert">{erro}</p>:<p role="status">Carregando foto…</p>}
 </ModalWms>;
}
