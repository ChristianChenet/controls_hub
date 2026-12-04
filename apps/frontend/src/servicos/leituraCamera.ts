import {BrowserMultiFormatReader} from '@zxing/browser';
import {BarcodeFormat,DecodeHintType} from '@zxing/library';
import {carregarImagemCapturada} from './imagemCapturada';

const formatos=[BarcodeFormat.EAN_13,BarcodeFormat.EAN_8,BarcodeFormat.UPC_A,BarcodeFormat.UPC_E,BarcodeFormat.CODE_93,BarcodeFormat.CODE_128,BarcodeFormat.CODE_39,BarcodeFormat.ITF];
const nomes=['ean_13','ean_8','upc_a','upc_e','code_93','code_128','code_39','itf'];
type Detector={detect:(imagem:CanvasImageSource)=>Promise<{rawValue:string}[]>};
type DetectorClasse={new(opcoes:{formats:string[]}):Detector;getSupportedFormats:()=>Promise<string[]>};
export function normalizarCodigoCamera(valor:string){return valor.replace(/[\r\n\t]/g,'').trim();}
export function criarConfirmacaoCamera(){let anterior='',vezes=0,tempo=0;return (valor:string,agora=performance.now())=>{const v=normalizarCodigoCamera(valor);if(!v)return null;vezes=v===anterior&&agora-tempo<1500?vezes+1:1;anterior=v;tempo=agora;return vezes>=2?v:null;};}
export async function criarDecodificadorCamera(fotografia=false){
 const hints=new Map<DecodeHintType,unknown>([[DecodeHintType.POSSIBLE_FORMATS,formatos],[DecodeHintType.TRY_HARDER,fotografia]]);
 const leitor=new BrowserMultiFormatReader(hints);let detector:Detector|undefined;
 try{const Classe=(globalThis as typeof globalThis&{BarcodeDetector?:DetectorClasse}).BarcodeDetector;if(Classe){const suportados=await Classe.getSupportedFormats(),aceitos=nomes.filter(n=>suportados.includes(n));if(aceitos.length)detector=new Classe({formats:aceitos});}}catch{/* ZXing also handles browsers without native barcode detection. */}
 return async(canvas:HTMLCanvasElement)=>{
  if(detector)try{const resultados=await detector.detect(canvas);if(resultados.length===1)return normalizarCodigoCamera(resultados[0].rawValue);if(resultados.length>1)return null;}catch{/* Software fallback covers unsupported native formats, including Code 93. */}
  try{return normalizarCodigoCamera(leitor.decodeFromCanvas(canvas).getText());}catch{return null;}
 };
}
export function desenharFaixaCamera(canvas:HTMLCanvasElement,video:HTMLVideoElement,mira:HTMLElement){
 if(video.readyState<2||!video.videoWidth||!video.videoHeight)return false;
 const quadro=video.getBoundingClientRect(),area=mira.getBoundingClientRect();
 const escalaTela=Math.min(quadro.width/video.videoWidth,quadro.height/video.videoHeight);
 if(escalaTela<=0)return false;
 const esquerda=quadro.left+(quadro.width-video.videoWidth*escalaTela)/2;
 const topo=quadro.top+(quadro.height-video.videoHeight*escalaTela)/2;
 const x=Math.max(0,(area.left-esquerda)/escalaTela),y=Math.max(0,(area.top-topo)/escalaTela);
 const largura=Math.min(video.videoWidth,(area.right-esquerda)/escalaTela)-x;
 const altura=Math.min(video.videoHeight,(area.bottom-topo)/escalaTela)-y;
 if(largura<1||altura<1)return false;
 const escala=Math.min(1,1440/largura);
 const w=Math.round(largura*escala),h=Math.round(altura*escala);if(canvas.width!==w)canvas.width=w;if(canvas.height!==h)canvas.height=h;
 const c=canvas.getContext('2d',{willReadFrequently:true});if(!c)return false;
 c.drawImage(video,x,y,largura,altura,0,0,canvas.width,canvas.height);return true;
}
export type AreaCodigoFoto={x:number;y:number};
export const larguraMiraFoto=.74,alturaMiraFoto=.20;
export function alvoCodigoFoto(x:number,y:number):AreaCodigoFoto{
 return {
  x:Math.max(larguraMiraFoto/2,Math.min(1-larguraMiraFoto/2,x)),
  y:Math.max(alturaMiraFoto/2,Math.min(1-alturaMiraFoto/2,y)),
 };
}
export async function lerFotoCodigo(arquivo:File,cancelado:()=>boolean,alvo?:AreaCodigoFoto,aceitar=(v:string)=>Boolean(v)){
  const imagem=await carregarImagemCapturada(arquivo);
  const decodificar=await criarDecodificadorCamera(true),canvas=document.createElement('canvas');
  const largura=imagem.naturalWidth,altura=imagem.naturalHeight;
  const trecho=alvo?{x:(alvo.x-larguraMiraFoto/2)*largura,y:(alvo.y-alturaMiraFoto/2)*altura,w:largura*larguraMiraFoto,h:altura*alturaMiraFoto}
   :{x:0,y:0,w:largura,h:altura};
  for(const giro of [0,90,180,270]){
   if(cancelado())return null;
   const troca=giro===90||giro===270,w=troca?trecho.h:trecho.w,h=troca?trecho.w:trecho.h,fator=Math.min(1,1920/Math.max(w,h));
   canvas.width=Math.max(1,Math.round(w*fator));canvas.height=Math.max(1,Math.round(h*fator));
   const c=canvas.getContext('2d',{willReadFrequently:true});if(!c)throw new Error('Este navegador não permite processar a foto.');
   c.translate(canvas.width/2,canvas.height/2);c.rotate(giro*Math.PI/180);c.drawImage(imagem,trecho.x,trecho.y,trecho.w,trecho.h,-trecho.w*fator/2,-trecho.h*fator/2,trecho.w*fator,trecho.h*fator);
   const valor=await decodificar(canvas);if(valor&&aceitar(valor))return valor;
   await new Promise<void>(r=>setTimeout(r,0));
  }
  return null;
}
export function mensagemErroCamera(e:unknown){
 const nome=(e as Error)?.name;
 if(nome==='NotAllowedError'||nome==='SecurityError')return 'Permita o acesso à câmera nas configurações deste site e tente novamente.';
 if(nome==='NotFoundError'||nome==='DevicesNotFoundError')return 'Nenhuma câmera foi encontrada. Use o coletor ou digite o código.';
 if(nome==='NotReadableError'||nome==='TrackStartError')return 'A câmera está sendo usada por outro aplicativo. Feche-o e tente novamente.';
 return 'Não foi possível abrir a câmera. Tente novamente ou use o leitor do coletor.';
}
