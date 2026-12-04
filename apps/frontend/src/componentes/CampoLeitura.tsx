import {useEffect,useRef,useState,InputHTMLAttributes} from 'react';
import {ScanLine} from 'lucide-react';
import {LeitorCamera} from './LeitorCamera';

type Props=Omit<InputHTMLAttributes<HTMLInputElement>,'value'|'onChange'> & {valor:string;alterar:(v:string)=>void;tipoLeitura?:'EPC'|'CODIGO'|'MISTO';rotulo?:string;camera?:boolean;aoLer?:(valor:string)=>void};
export function CampoLeitura({valor,alterar,tipoLeitura='CODIGO',rotulo='Código',camera=false,aoLer,...props}:Props){
 const input=useRef<HTMLInputElement>(null),[pronto,P]=useState(false),timer=useRef<ReturnType<typeof setTimeout>>(),ultimo=useRef<string|null>(null),callback=useRef(aoLer);callback.current=aoLer;
 function cancelar(){clearTimeout(timer.current);}
 useEffect(()=>()=>clearTimeout(timer.current),[]);
 function confirmar(v:string){cancelar();v=v.trim();if(!v||ultimo.current===v)return;ultimo.current=v;callback.current?.(v);}
 return <span className="wmsLeituraFisica"><span className={`wmsCampoLeitura ${camera?'wmsCampoLeituraComCamera':''}`}><input {...props} ref={input} aria-label={props['aria-label']??rotulo} inputMode={pronto?'none':props.inputMode} value={valor} onChange={e=>{cancelar();ultimo.current=null;const bruto=e.target.value,texto=bruto.replace(/[\r\n\t]/g,''),v=tipoLeitura==='EPC'?texto.toUpperCase():texto;alterar(v);if(/[\r\n]/.test(bruto)){confirmar(v);return;}if(callback.current&&(pronto||Math.abs(v.length-valor.length)>=3||((e.nativeEvent as InputEvent).data?.length??0)>=3)){timer.current=setTimeout(()=>confirmar(v),350);}}} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();e.stopPropagation();confirmar(e.currentTarget.value);}props.onKeyDown?.(e);}} onBlur={e=>{cancelar();P(false);props.onBlur?.(e);}}/><button disabled={props.disabled} type="button" className="ghost wmsLerCodigo" title="Limpar campo e preparar nova leitura" aria-label={`Ler ${rotulo}`} onClick={e=>{e.preventDefault();cancelar();ultimo.current=null;alterar('');P(true);requestAnimationFrame(()=>input.current?.focus());}}><ScanLine size={18}/><span>Ler</span></button>{camera&&<LeitorCamera epc={tipoLeitura==='EPC'} rotulo={rotulo} disabled={props.disabled} aoLer={v=>{cancelar();ultimo.current=null;alterar(v);confirmar(v);}}/>}</span>{pronto&&<small className="wmsColetorPronto" role="status">Pronto para nova leitura. Acione o leitor do coletor.</small>}</span>;
}
