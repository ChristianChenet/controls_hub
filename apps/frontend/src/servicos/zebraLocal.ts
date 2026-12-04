export type ImpressoraZebra={uid:string;name:string;connection:string;deviceType:string;provider?:string;manufacturer?:string;version?:number};
// Protocolo local do Zebra Browser Print, compatível com Device.send e getLocalDevices.
// Nenhum documento é enviado a serviços externos; somente ao aplicativo no próprio computador.
const endereco=()=>location.protocol==='https:'?'https://127.0.0.1:9101/':'http://127.0.0.1:9100/';
export async function listarZebras():Promise<ImpressoraZebra[]>{
 let r:Response;try{r=await fetch(endereco()+'available',{signal:AbortSignal.timeout(5000)});}catch{throw Error('Não foi possível conectar ao Zebra Browser Print neste computador. Instale e abra o aplicativo no computador da impressora e autorize este site. Se o navegador pedir acesso à rede local, permita.');}
 if(!r.ok)throw Error('O Zebra Browser Print recusou a conexão. Autorize este site nas configurações do aplicativo.');
 const dados=await r.json();return (Array.isArray(dados.printer)?dados.printer:[]).filter((d:ImpressoraZebra)=>d.uid&&d.name&&d.deviceType==='printer');
}
export async function enviarZebra(device:ImpressoraZebra,zpl:string){
 if(!device.uid||!zpl.startsWith('^XA')||!zpl.endsWith('^XZ\n'))throw Error('Etiqueta ou impressora inválida.');
 let r:Response;try{r=await fetch(endereco()+'write',{method:'POST',headers:{'Content-Type':'text/plain;charset=UTF-8'},body:JSON.stringify({device:{name:device.name,uid:device.uid,connection:device.connection,deviceType:device.deviceType,version:2,provider:device.provider,manufacturer:device.manufacturer},data:zpl}),signal:AbortSignal.timeout(20000)});}catch{throw Error('A confirmação de envio não chegou. Confira a Zebra antes de tentar novamente para não imprimir volumes duplicados.');}
 if(!r.ok)throw Error('A Zebra não confirmou o envio. Confira a impressora antes de repetir.');
}
