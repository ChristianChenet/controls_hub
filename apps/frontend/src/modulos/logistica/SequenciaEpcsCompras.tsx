import {useMemo,useState} from 'react';
import {ModalWms} from '../../componentes/ModalWms';
import {CampoLeitura} from '../../componentes/CampoLeitura';
import {analisarSequenciaEpcs} from './analiseSequenciaEpcsCompras';

export function SequenciaEpcsCompras({lote,epcs,conferidos,previstos,aberto,alterarAberto}:{lote:string;epcs:readonly string[];conferidos:number;previstos:number;aberto:boolean;alterarAberto:(v:boolean)=>void}){
 const[inicio,I]=useState<string|null>(null),[fim,F]=useState<string|null>(null),[limite,L]=useState(50);
 const r=useMemo(()=>analisarSequenciaEpcs(epcs,inicio,fim),[epcs,inicio,fim]);
 const fechou=previstos>0&&conferidos>=previstos,pendencias=r.ausentes.length+r.foraDaFaixa.length+r.duplicados.length;
 const mudar=(alterar:(s:string)=>void,v:string)=>{alterar(v.trim());L(50);};
 return <>
  <section className="comprasSequenciaResumo" aria-label="Sequência das etiquetas do lote">
   <strong>Sequência de EPCs · Lote {lote}</strong>
   <div><span>Inicial <code>{r.inicial||'Ainda não informado'}</code></span><span>Final <code>{r.final||'Ainda não informado'}</code></span></div>
   <small>{r.distintos} EPCs distintos · {conferidos}/{previstos} volumes conferidos</small>
   {!r.erro&&r.totalFaixa>0&&r.ausentes.length>0&&<p className="comprasSequenciaAlerta" role="status">{r.ausentes.length} EPCs da faixa não foram bipados neste lote.{fechou?' A quantidade de volumes fechou; confira a sequência.':''}</p>}
   <button type="button" className="ghost" onClick={()=>alterarAberto(true)}>Conferir sequência de EPCs</button>
  </section>
  {aberto&&<ModalWms titulo={'Sequência de EPCs · Lote '+lote} fechar={()=>alterarAberto(false)}><div className="comprasSequencia">
   <p>As etiquetas são sequenciais. Confira o primeiro e o último EPC do recebimento. Os campos começam com o menor e o maior EPC já bipados neste lote.</p>
   <div className="comprasSequenciaLimites"><label>EPC inicial<CampoLeitura camera tipoLeitura="EPC" inputMode="numeric" rotulo="EPC inicial da faixa" valor={inicio??r.sugeridoInicial} alterar={v=>mudar(I,v)} aoLer={v=>mudar(I,v)} placeholder="Bipe a primeira etiqueta completa"/></label><label>EPC final<CampoLeitura camera tipoLeitura="EPC" inputMode="numeric" rotulo="EPC final da faixa" valor={fim??r.sugeridoFinal} alterar={v=>mudar(F,v)} aoLer={v=>mudar(F,v)} placeholder="Bipe a última etiqueta completa"/></label></div>
   <small>Informe os limites reais das etiquetas para encontrar também falhas no início ou no fim. A lista considera as leituras salvas deste lote, inclusive as dos outros conferentes.</small>
   <button type="button" className="ghost" onClick={()=>{I(null);F(null);L(50);}}>Usar primeiro e último bipados</button>
   {r.erro?<p className="comprasSequenciaAlerta" role="alert">{r.erro}</p>:r.totalFaixa>0?<>
    <div className="comprasSequenciaTotais"><span><small>Etiquetas na faixa</small><b>{r.totalFaixa}</b></span><span><small>Bipadas na faixa</small><b>{r.bipadosNaFaixa}</b></span><span className={r.ausentes.length?'pendente':''}><small>Não bipadas no lote</small><b>{r.ausentes.length}</b></span></div>
    {fechou&&pendencias>0&&<p className="comprasSequenciaAlerta" role="alert">Os {conferidos} volumes foram conferidos, mas a sequência precisa ser revisada. Confira etiquetas puladas, leituras fora da faixa ou registradas em outro lote.</p>}
    {!pendencias&&<p className="comprasSequenciaOk" role="status">Todos os EPCs do intervalo foram bipados neste lote.</p>}
    {r.ausentes.length>0&&<section><h3>EPCs não bipados neste lote ({r.ausentes.length})</h3><div className="comprasSequenciaLista">{r.ausentes.slice(0,limite).map(epc=><code key={epc}>{epc}</code>)}</div>{limite<r.ausentes.length&&<button type="button" className="ghost" onClick={()=>L(v=>v+50)}>Mostrar mais EPCs ({r.ausentes.length-limite})</button>}</section>}
    {r.foraDaFaixa.length>0&&<section><h3>Bipados fora do intervalo ({r.foraDaFaixa.length})</h3><div className="comprasSequenciaLista">{r.foraDaFaixa.slice(0,limite).map(epc=><code key={epc}>{epc}</code>)}</div>{limite<r.foraDaFaixa.length&&<button type="button" className="ghost" onClick={()=>L(v=>v+50)}>Mostrar mais fora da faixa</button>}</section>}
    {r.duplicados.length>0&&<section><h3>EPCs repetidos nas leituras ({r.duplicados.length})</h3><div className="comprasSequenciaLista">{r.duplicados.slice(0,limite).map(epc=><code key={epc}>{epc}</code>)}</div></section>}
   </>:<p role="status">Bipe ou informe os EPCs inicial e final para conferir a faixa.</p>}
  </div></ModalWms>}
 </>;
}
