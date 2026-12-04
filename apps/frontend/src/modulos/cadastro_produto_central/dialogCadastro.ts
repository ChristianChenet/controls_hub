import {useEffect,useRef,type RefObject} from 'react';
const pilha:HTMLElement[]=[];
let overflowInicial='',focoInicial:HTMLElement|null=null;
export function useDialogCadastro(ref:RefObject<HTMLElement>,aberto:boolean,fechar:()=>void,bloqueado=false){
  const bloqueio=useRef(bloqueado);bloqueio.current=bloqueado;
  useEffect(()=>{
    if(!aberto||!ref.current)return;
    const elemento=ref.current,anterior=document.activeElement as HTMLElement|null;
    if(!pilha.length){overflowInicial=document.body.style.overflow;focoInicial=anterior;}
    pilha.push(elemento);document.body.style.overflow='hidden';elemento.focus();
    const teclado=(e:KeyboardEvent)=>{
      if(pilha.at(-1)!==elemento)return;
      if(e.key==='Escape'&&!bloqueio.current){e.preventDefault();e.stopPropagation();fechar();}
      if(e.key!=='Tab')return;
      const itens=Array.from(elemento.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),a[href],[tabindex="0"]')).filter(el=>el.getClientRects().length);
      const primeiro=itens[0],ultimo=itens.at(-1);
      if(!primeiro){e.preventDefault();return;}
      if(e.shiftKey&&(document.activeElement===primeiro||document.activeElement===elemento)){e.preventDefault();ultimo?.focus();}
      else if(!e.shiftKey&&(document.activeElement===ultimo||document.activeElement===elemento)){e.preventDefault();primeiro.focus();}
    };
    document.addEventListener('keydown',teclado,true);
    return()=>{const i=pilha.indexOf(elemento);if(i>=0)pilha.splice(i,1);document.body.style.overflow=pilha.length?'hidden':overflowInicial;document.removeEventListener('keydown',teclado,true);if(!pilha.length){if(focoInicial?.isConnected)focoInicial.focus();}else if(anterior?.isConnected&&pilha.at(-1)?.contains(anterior))anterior.focus();};
  },[aberto]);
}
