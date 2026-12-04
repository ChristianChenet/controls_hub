const padrao='2025-01-01';
function valida(v:unknown):v is string{
 if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||v<padrao)return false;
 const data=new Date(v+'T00:00:00Z');return Number.isFinite(data.getTime())&&data.toISOString().slice(0,10)===v;
}
const chave=(rotina:string,escopo:string)=>'filtros:data-inicial:'+rotina+':'+escopo;
export function lerDataInicial(rotina:string,escopo:string){
 try{const v=localStorage.getItem(chave(rotina,escopo));return valida(v)?v:padrao;}catch{return padrao;}
}
export function salvarDataInicial(rotina:string,escopo:string,data:string){
 if(!valida(data))return;try{localStorage.setItem(chave(rotina,escopo),data);}catch{/* A consulta funciona sem armazenamento local. */}
}
