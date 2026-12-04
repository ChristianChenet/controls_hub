import {useEffect,useRef} from 'react';
import {identificarProduto} from './iconesProduto';
import {RegistroGenerico as Linha} from '../../servicos/api';
export type PosicaoMapa={e:Linha;x:number;y:number;z:number;w:number;d:number;h:number};
type Props={origem?:string;zoomMouse?:(fator:number)=>void;girarMouse?:(graus:number)=>void;focoMaximo?:boolean;foco?:string|null;formas:PosicaoMapa[];prateleiras:Linha[];largura:number;profundidade:number;rotacao:number;zoom:number;planta:boolean;selecionado:Linha|null;destacados:Set<string>;selecionar:(p:Linha)=>void;titulo:string;contorno?:Linha[];areas?:Linha[]};
export function DepositoPortaPaletes({formas,prateleiras,largura,profundidade,rotacao,zoom,planta,selecionado,destacados,selecionar,titulo,contorno,areas=[],foco,focoMaximo,zoomMouse,girarMouse,origem}:Props){
 const svg=useRef<SVGSVGElement>(null),gesto=useRef<{x:number;y:number;rotacao:number;arrastou:boolean}|null>(null),bloquearClique=useRef(false),wheel=useRef(zoomMouse);wheel.current=zoomMouse;
 useEffect(()=>{const el=svg.current;if(!el)return;const handler=(e:WheelEvent)=>{if(!wheel.current)return;e.preventDefault();wheel.current(Math.exp(-Math.max(-100,Math.min(100,e.deltaY))*.003));};el.addEventListener('wheel',handler,{passive:false});return()=>el.removeEventListener('wheel',handler);},[]);
 const rad=rotacao*Math.PI/180;
 const escala=Math.min(11,1080/(largura+profundidade),600/((largura+profundidade)*.62+14))*zoom;
 function projetar(x:number,y:number,z=0){
  const a=(x-largura/2)*Math.cos(rad)-(y-profundidade/2)*Math.sin(rad),b=(x-largura/2)*Math.sin(rad)+(y-profundidade/2)*Math.cos(rad);
  return planta?[600+a*escala,380+b*escala]:[600+(a-b)*escala,420+(a+b)*.62*escala-z*escala];
 }
 const pts=(p:number[][])=>p.map(v=>projetar(v[0],v[1],v[2]??0).join(',')).join(' ');
 const linha=(a:number[],b:number[],cor:string,w=1)=> <line x1={projetar(a[0],a[1],a[2])[0]} y1={projetar(a[0],a[1],a[2])[1]} x2={projetar(b[0],b[1],b[2])[0]} y2={projetar(b[0],b[1],b[2])[1]} stroke={cor} strokeWidth={w} vectorEffect="non-scaling-stroke"/>;
 const placa=(x:number,y:number,z:number,texto:string,tipo='rack')=>{const [px,py]=projetar(x,y,z);return <g className={`wmsPlaca ${tipo}`} transform={`translate(${px},${py})`} pointerEvents="none"><rect x={-texto.length*3.2-8} y="-12" width={texto.length*6.4+16} height="23" rx="4"/><text textAnchor="middle" y="4">{texto}</text></g>;};
 const distanciaCamera=(p:Linha)=>(Number(p.x)+Number(p.y))*Math.cos(rad)+(Number(p.x)-Number(p.y))*Math.sin(rad);
 const racks=[...prateleiras].sort((a,b)=>distanciaCamera(a)-distanciaCamera(b));
 const corredores=[...new Set(prateleiras.map(p=>String(p.corredor)))];
 const piso=contorno?.length?contorno.map(p=>[Number(p.x),Number(p.y),0]):[[0,0],[largura,0],[largura,profundidade],[0,profundidade]];
 const etiquetas=(itens:{texto:string;x:number;y:number;z:number}[],lado:'esquerdo'|'direito')=>{
  const pontos=itens.map(p=>({...p,ancora:projetar(p.x,p.y,p.z)})).sort((a,b)=>a.ancora[1]-b.ancora[1]);
  const inicio=Math.max(65,Math.min(760-pontos.length*28,pontos.reduce((s,p)=>s+p.ancora[1],0)/Math.max(1,pontos.length)-(pontos.length-1)*14));
  return pontos.map((p,i)=>{const x=lado==='esquerdo'?92:1105,y=inicio+i*28;return <g key={p.texto} className={`wmsPlaca ${lado==='direito'?'corredor':'rack'}`} pointerEvents="none"><line x1={lado==='esquerdo'?155:1043} y1={y} x2={p.ancora[0]} y2={p.ancora[1]} stroke="#728a9e" strokeWidth=".7" opacity=".7"/><rect x={x-62} y={y-11} width="124" height="22" rx="4"/><text x={x} y={y+4} textAnchor="middle">{p.texto}</text></g>;});
 };
 const alvo=foco?formas.find(f=>String(f.e.id)===foco):undefined;const centro=alvo?projetar(alvo.x+alvo.w/2,alvo.y+alvo.d/2,alvo.z+alvo.h/2):[600,425];const campo=focoMaximo?260:570;const viewBox=alvo?`${centro[0]-campo/2} ${centro[1]-campo*404/570/2} ${campo} ${campo*404/570}`:'0 0 1200 850';
 return <svg ref={svg} onPointerDown={e=>{if(e.button!==0)return;bloquearClique.current=false;gesto.current={x:e.clientX,y:e.clientY,rotacao,arrastou:false};}} onPointerMove={e=>{const g=gesto.current;if(!g||!e.buttons)return;const dx=e.clientX-g.x;if(Math.abs(dx)+Math.abs(e.clientY-g.y)>6){g.arrastou=true;bloquearClique.current=true;e.currentTarget.setPointerCapture(e.pointerId);girarMouse?.(((g.rotacao+dx*.45+180)%360+360)%360-180);}}} onPointerUp={e=>{gesto.current=null;if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);}} onPointerCancel={()=>{gesto.current=null;}} onClickCapture={e=>{if(bloquearClique.current){e.preventDefault();e.stopPropagation();}}} className="wmsDepositoSvg wmsPortaPaletes" viewBox={viewBox} role="group" aria-label={titulo}>
 <defs><pattern id="wmsPiso" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M 20 0 L 0 0 0 20" fill="none" stroke="#cbd5df" strokeWidth=".5"/></pattern></defs>
 <polygon points={pts(piso)} fill="#e5ebf0" stroke="#7b8e9e" strokeWidth="2"/>
 <polygon points={pts(piso)} fill="url(#wmsPiso)" opacity=".5"/>
 {areas.map((a,i)=>{const x=Number(a.x),y=Number(a.y),w=Number(a.largura),d=Number(a.profundidade),cor=a.tipo==='PORTA'?'#3596ad':a.tipo==='TUNEL'?'#cba443':'#a1b6a8';return <g key={i} pointerEvents="none"><polygon points={pts([[x,y],[x+w,y],[x+w,y+d],[x,y+d]])} fill={cor} fillOpacity=".15" stroke={cor} strokeWidth="1" strokeDasharray="5 3"/>{placa(x+w/2,y+d/2,0,a.nome,a.tipo==='PORTA'?'porta':'corredor')}</g>;})}
 {corredores.map(c=>{const r=prateleiras.filter(p=>String(p.corredor)===c);const y=r.reduce((s,p)=>s+Number(p.y)+Number(p.profundidade)/2,0)/r.length;return <g key={c}>{linha([0.7,y,0],[largura-0.7,y,0],'#dca92b',1)}</g>;})}
 {racks.map(p=>{
  const pos=formas.filter(f=>f.e.prateleira===p.codigo);if(!pos.length)return null;
  const x=Number(p.x),y=Number(p.y),w=Number(p.largura),d=Number(p.profundidade),h=planta?0:Number(p.altura),giro=p.orientacao==='90';
  const ponto=(u:number,v:number,z:number)=>giro?[x+v,y+u,z]:[x+u,y+v,z];
  const niveis=[...new Set(pos.map(f=>f.z))].sort((a,b)=>a-b);
  const passo=w/Number(p.apartamentos);
  return <g key={p.codigo} className="wmsEstruturaRack">
   {[...new Set(pos.map(f=>Number(f.e.apartamento)))].map(apto=>{
    const u=(apto-Number(p.inicio))*passo,andares=pos.filter(f=>Number(f.e.apartamento)===apto);
    return <g key={apto}>{!planta&&[u,u+passo].map(col=><g key={col}>
     {linha(ponto(col,0,0),ponto(col,0,h),'#145b8b',2.1)}{linha(ponto(col,d,0),ponto(col,d,h),'#1b6797',2.1)}
     {linha(ponto(col,0,0),ponto(col,d,h),'#5f91b1',.75)}
    </g>)}{andares.map(f=><g key={f.e.id}>
     {linha([f.x,f.y,f.z],[f.x+f.w,f.y,f.z],'#ee7b20',2.5)}{linha([f.x,f.y+f.d,f.z],[f.x+f.w,f.y+f.d,f.z],'#ee7b20',2.5)}
    </g>)}</g>;
   })}
   {[...pos].sort((a,b)=>a.z-b.z).map(({e,x:sx,y:sy,z,w:sw,d:sd,h:sh})=>{
    const destaque=destacados.has(String(e.id)),selecionada=String(selecionado?.id)===String(e.id),tem=Number(e.quantidade)>0;
    const icone=identificarProduto(e.descricao_destaque);
    const cor=origem===String(e.id)?'#ee9415':selecionada?'#17bdd8':destaque?'#ad50ee':Number(e.ocupacao)>=100?'#e9aa3e':'#4aaf89';
    const chao=[[sx+.04,sy+.04,z+.03],[sx+sw-.04,sy+.04,z+.03],[sx+sw-.04,sy+sd-.04,z+.03],[sx+.04,sy+sd-.04,z+.03]];
    return <g key={e.id} role="button" tabIndex={0} aria-label={`${e.localizacao}, prateleira ${e.prateleira}, corredor ${e.corredor}, ${e.quantidade} unidades${destaque?', localizada na busca':''}`} className={`wmsPosicao ${destaque?'encontrada':''}`} onClick={()=>selecionar(e)} onKeyDown={v=>{if(v.key==='Enter'||v.key===' '){v.preventDefault();selecionar(e);}}}>
     <title>{`${e.localizacao} · Prateleira ${e.prateleira} · Corredor ${e.corredor} · ${e.quantidade} un. · Código ${e.produto_destaque||'—'} · ${e.produtos||0} produtos · ${e.descricao_destaque||''}`}</title>
     <polygon points={pts(chao)} fill={destaque||selecionada?cor:tem?'#bb8c56':'#dbe4eb'} fillOpacity={destaque||selecionada?.95:tem?.8:.2} stroke={destaque||selecionada?cor:'#829caf'} strokeWidth={destaque||selecionada?2:.45}/>
     {tem&&!planta&&<>
      <polygon points={pts([[sx+.16,sy+.13,z+.08],[sx+sw-.16,sy+.13,z+.08],[sx+sw-.16,sy+.13,z+sh*.7],[sx+.16,sy+.13,z+sh*.7]])} fill={destaque||selecionada?cor:'#e4e9ed'} fillOpacity={destaque||selecionada?.95:.95} stroke={cor} strokeWidth=".6"/>
      <polygon points={pts([[sx+.16,sy+.13,z+sh*.7],[sx+sw-.16,sy+.13,z+sh*.7],[sx+sw-.16,sy+sd-.13,z+sh*.7],[sx+.16,sy+sd-.13,z+sh*.7]])} fill={destaque||selecionada?cor:'#fafcfd'} fillOpacity=".95"/>
      {tem&&(selecionada||destaque||foco===String(e.id))&&<text x={projetar(sx+sw/2,sy+.12,z+sh*.4)[0]} y={projetar(sx+sw/2,sy+.12,z+sh*.4)[1]} fontSize="12" textAnchor="middle" pointerEvents="none">{Number(e.produtos)>1?'📦':icone.emoji}</text>}
      {tem&&[.22,.33,.44,.55].map(t=><line key={t} x1={projetar(sx+.23,sy+.125,z+sh*t)[0]} y1={projetar(sx+.23,sy+.125,z+sh*t)[1]} x2={projetar(sx+sw-.23,sy+.125,z+sh*t)[0]} y2={projetar(sx+sw-.23,sy+.125,z+sh*t)[1]} stroke={destaque||selecionada?'#463f64':'#6c7d8c'} strokeWidth=".7"/>)}
     </>}
    </g>;
   })}
  </g>;
 })}
 {!alvo&&etiquetas(prateleiras.map(p=>({texto:`PRATELEIRA ${p.codigo}`,x:Number(p.x),y:Number(p.y),z:planta?0:Number(p.altura)*.5})),'esquerdo')}
 {!alvo&&etiquetas(corredores.map(c=>{const p=prateleiras.filter(p=>String(p.corredor)===c);return {texto:`CORREDOR ${c}`,x:largura,y:p.reduce((s,p)=>s+Number(p.y),0)/p.length,z:0};}),'direito')}
 </svg>;
}

