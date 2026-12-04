export function identificadorColetorCompras(escopo:string){
 const chave='hub:compras:coletor:'+escopo;
 try{const salvo=localStorage.getItem(chave);if(salvo&&/^[0-9a-f-]{36}$/i.test(salvo))return salvo;}catch{}
 // getRandomValues também funciona nos coletores que acessam o portal por HTTP.
 const b=crypto.getRandomValues(new Uint8Array(16));b[6]=(b[6]&15)|64;b[8]=(b[8]&63)|128;
 const h=Array.from(b,v=>v.toString(16).padStart(2,'0')).join('');
 const id=[h.slice(0,8),h.slice(8,12),h.slice(12,16),h.slice(16,20),h.slice(20)].join('-');
 try{localStorage.setItem(chave,id);}catch{}return id;
}
