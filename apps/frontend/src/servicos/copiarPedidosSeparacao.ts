export function codigosPedidosSeparacao(pedidos:Array<Record<string,any>>){
 if(!pedidos?.length)throw Error('Este lote não tem pedidos para copiar.');
 const codigos=pedidos.map(p=>String(p.pedido??'').trim());
 if(codigos.some(c=>!/^\d+$/.test(c)))throw Error('Não foi possível identificar todos os números de pedido deste lote.');
 return [...new Set(codigos)].join(';');
}
export async function copiarPedidosSeparacao(pedidos:Array<Record<string,any>>){
 const texto=codigosPedidosSeparacao(pedidos);
 if(window.isSecureContext&&navigator.clipboard?.writeText){try{await navigator.clipboard.writeText(texto);return;}catch{/* Tenta também a cópia compatível com acesso HTTP. */}}
 const anterior=document.activeElement as HTMLElement|null,area=document.createElement('textarea');area.value=texto;area.readOnly=true;area.setAttribute('aria-label','Pedidos do lote para copiar');area.style.cssText='position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;';document.body.appendChild(area);
 try{area.focus();area.select();area.setSelectionRange(0,texto.length);if(!document.execCommand('copy'))throw Error('O navegador bloqueou a cópia. Abra “Ver pedidos” para selecionar os códigos e copiar.');}
 finally{area.remove();anterior?.focus({preventScroll:true});}
}
