type CapturaLegada=(opcoes:MediaStreamConstraints,ok:(stream:MediaStream)=>void,erro:(e:Error)=>void)=>void;
type NavegadorCamera=Navigator&{
  getUserMedia?:CapturaLegada;
  webkitGetUserMedia?:CapturaLegada;
  mozGetUserMedia?:CapturaLegada;
};

export function cameraDisponivel(){
  const navegador=navigator as NavegadorCamera;
  return Boolean(navegador.mediaDevices?.getUserMedia||navegador.getUserMedia||
    navegador.webkitGetUserMedia||navegador.mozGetUserMedia);
}

export async function abrirCameraAparelho(opcoes:MediaStreamConstraints):Promise<MediaStream>{
  if(navigator.mediaDevices?.getUserMedia)return navigator.mediaDevices.getUserMedia(opcoes);
  const navegador=navigator as NavegadorCamera;
  const capturar=navegador.getUserMedia||navegador.webkitGetUserMedia||navegador.mozGetUserMedia;
  if(capturar)return new Promise((resolve,reject)=>capturar.call(navegador,opcoes,resolve,reject));
  throw new Error('O navegador bloqueou o vídeo da câmera neste endereço.');
}
