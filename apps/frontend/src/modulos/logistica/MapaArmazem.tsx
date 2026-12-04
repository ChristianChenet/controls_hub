import {lazy,Suspense,useEffect,useState} from 'react';
import type {RegistroGenerico as Linha} from '../../servicos/api';
const Desktop=lazy(()=>import('./MapaArmazemDesktop').then(m=>({default:m.MapaArmazemDesktop})));
const Mobile=lazy(()=>import('./LocaisArmazemMobile').then(m=>({default:m.LocaisArmazemMobile})));
export function MapaArmazem(props:{enderecos:Linha[];operar:boolean;atualizar:()=>void;inicial?:Linha}){
 const [mobile,M]=useState(()=>window.matchMedia('(max-width:760px)').matches);
 useEffect(()=>{const q=window.matchMedia('(max-width:760px)'),f=()=>M(q.matches);q.addEventListener('change',f);return()=>q.removeEventListener('change',f);},[]);
 return <Suspense fallback={<p role="status">Carregando consulta dos locais…</p>}>{mobile?<Mobile inicial={props.inicial}/>:<Desktop {...props}/>}</Suspense>;
}
