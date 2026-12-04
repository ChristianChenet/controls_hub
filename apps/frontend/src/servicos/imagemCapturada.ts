const prazoCaptura=12000;
function abrirImagem(src:string){
 return new Promise<HTMLImageElement>((resolve,reject)=>{
  const imagem=new Image();
  const finalizar=(erro?:Error)=>{
   clearTimeout(timer);imagem.onload=null;imagem.onerror=null;
   if(erro)reject(erro);else resolve(imagem);
  };
  const timer=setTimeout(()=>finalizar(new Error('O aparelho demorou para abrir a foto.')),prazoCaptura);
  imagem.onload=()=>finalizar();
  imagem.onerror=()=>finalizar(new Error('O aparelho não conseguiu abrir a foto.'));
  imagem.src=src;
 });
}

function abrirArquivo(arquivo:File){
 return new Promise<string>((resolve,reject)=>{
  const leitor=new FileReader();
  const erro=()=>reject(new Error('Não foi possível acessar a foto da câmera.'));
  const timer=setTimeout(()=>leitor.abort(),prazoCaptura);
  leitor.onload=()=>{clearTimeout(timer);if(typeof leitor.result==='string')resolve(leitor.result);else erro();};
  leitor.onerror=leitor.onabort=()=>{clearTimeout(timer);erro();};
  leitor.readAsDataURL(arquivo);
 });
}

export async function carregarImagemCapturada(arquivo:File){
 if(!arquivo.size)throw new Error('A câmera não entregou a foto. Tire outra ou escolha uma imagem salva.');
 if(arquivo.size>35*1024*1024)throw new Error('A foto ficou muito grande. Use a resolução padrão da câmera e tente novamente.');
 const url=URL.createObjectURL(arquivo);
 try{
  return await abrirImagem(url);
 }catch{
  try{return await abrirImagem(await abrirArquivo(arquivo));}
  catch{throw new Error('Não foi possível abrir a foto. Tire outra ou escolha uma imagem JPG da galeria.');}
 }finally{URL.revokeObjectURL(url);}
}

export async function prepararJpegApontamento(arquivo:File){
 const imagem=await carregarImagemCapturada(arquivo);
 return prepararJpegImagem(imagem,imagem.naturalWidth,imagem.naturalHeight);
}

export function prepararJpegVideoApontamento(video:HTMLVideoElement){
 if(video.readyState<2||!video.videoWidth||!video.videoHeight)
  throw new Error('Aguarde a câmera carregar a imagem para fotografar.');
 return prepararJpegImagem(video,video.videoWidth,video.videoHeight);
}

function prepararJpegImagem(imagem:CanvasImageSource,largura:number,altura:number){
 const canvas=document.createElement('canvas');
 const escala=Math.min(1,1440/Math.max(largura,altura));
 canvas.width=Math.max(1,Math.round(largura*escala));
 canvas.height=Math.max(1,Math.round(altura*escala));
 const desenho=canvas.getContext('2d');
 if(!desenho)throw new Error('Não foi possível preparar a foto.');
 desenho.fillStyle='#fff';desenho.fillRect(0,0,canvas.width,canvas.height);
 desenho.drawImage(imagem,0,0,canvas.width,canvas.height);
 for(const qualidade of [.84,.72,.60,.48]){
  const data=canvas.toDataURL('image/jpeg',qualidade).match(/^data:image\/jpeg;base64,(.+)$/)?.[1];
  if(data&&data.length<=933332)return data;
 }
 throw new Error('A foto ficou muito grande. Fotografe novamente de mais perto.');
}

