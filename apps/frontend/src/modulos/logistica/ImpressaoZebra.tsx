import WorkerPdf from 'pdfjs-dist/build/pdf.worker.min.mjs?worker';
import {useEffect,useRef,useState} from 'react';
import {Printer} from 'lucide-react';
import {dimensoesZebra,imagemParaZpl,type ResolucaoZebra} from '../../servicos/etiquetaZpl';
import {listarZebras,enviarZebra,type ImpressoraZebra} from '../../servicos/zebraLocal';

export function ImpressaoZebra({pdf,total}:{pdf:string;total:number}){
 const[aberto,A]=useState(false),[impressoras,P]=useState<ImpressoraZebra[]>([]),[uid,U]=useState(''),[dpi,D]=useState<''|ResolucaoZebra>(''),[ocupado,O]=useState(false),[mensagem,M]=useState(''),[erro,E]=useState('');
 const trava=useRef(false),parar=useRef(false);
 useEffect(()=>()=>{parar.current=true;},[]);
 async function conectar(){if(trava.current)return;trava.current=true;O(true);E('');M('Procurando impressoras neste computador…');try{const lista=await listarZebras();P(lista);let salvo:{uid?:string;dpi?:number}={};try{salvo=JSON.parse(localStorage.getItem('zebra-etiquetas-100x60')??'{}');}catch{}const escolhida=lista.find(i=>i.uid===salvo.uid)??(lista.length===1?lista[0]:undefined);U(escolhida?.uid??'');D(escolhida?.uid===salvo.uid&&(salvo.dpi===203||salvo.dpi===300)?salvo.dpi:'');M(lista.length?'Selecione a Zebra e confira a resolução na tela da impressora.':'Nenhuma impressora encontrada. Adicione a Zebra no Browser Print e tente novamente.');}catch(e){E((e as Error).message);M('');}finally{trava.current=false;O(false);}}
 async function imprimir(somenteTeste:boolean){
  if(trava.current)return;const device=impressoras.find(i=>i.uid===uid);if(!device||!dpi)return;
  trava.current=true;parar.current=false;O(true);E('');let tarefa:import('pdfjs-dist').PDFDocumentLoadingTask|undefined,worker:Worker|undefined,enviadas=0;
  try{
   try{localStorage.setItem('zebra-etiquetas-100x60',JSON.stringify({uid,dpi}));}catch{}
   M('Preparando a etiqueta em tamanho real…');
   const pdfjs=await import('pdfjs-dist');worker=new WorkerPdf();pdfjs.GlobalWorkerOptions.workerPort=worker;
   tarefa=pdfjs.getDocument({data:Uint8Array.from(atob(pdf),c=>c.charCodeAt(0))});const documento=await tarefa.promise;
   if(documento.numPages!==total||total<1||total>2000)throw Error('O número de volumes não corresponde às etiquetas. Prepare a impressão novamente.');
   const d=dimensoesZebra(dpi),limite=somenteTeste?1:total;
   for(let n=1;n<=limite&&!parar.current;n++){
    M(`Preparando volume ${n} de ${limite}…`);const pagina=await documento.getPage(n),base=pagina.getViewport({scale:1});
    if(Math.abs(base.width*25.4/72-100)>.1||Math.abs(base.height*25.4/72-60)>.1)throw Error('A etiqueta deve medir 100 × 60 mm.');
    const canvas=document.createElement('canvas');canvas.width=d.largura;canvas.height=d.altura;const ctx=canvas.getContext('2d',{willReadFrequently:true});if(!ctx)throw Error('Este navegador não conseguiu preparar a etiqueta.');
    await pagina.render({canvas,viewport:pagina.getViewport({scale:d.largura/base.width}),background:'#ffffff'}).promise;
    const zpl=imagemParaZpl(ctx.getImageData(0,0,d.largura,d.altura).data,d.largura,d.altura,dpi);canvas.width=0;canvas.height=0;pagina.cleanup();
    if(parar.current)break;M(`Enviando volume ${n} de ${limite} para ${device.name}…`);await enviarZebra(device,zpl);enviadas++;
   }
   M(`${enviadas} etiqueta(s) enviada(s) para ${device.name}.${somenteTeste?' Confira a largura, a leitura do código e as letras antes de imprimir todos os volumes.':''}${parar.current?' Envio interrompido antes dos próximos volumes.':''}`);
  }catch(e){E(`${enviadas?enviadas+' etiqueta(s) já enviada(s). ':''}${(e as Error).message}`);M('');}finally{try{await tarefa?.destroy();}catch{/* A limpeza não deve mascarar o resultado do envio. */}finally{worker?.terminate();trava.current=false;O(false);}}
 }
 return <section className="sepZebraDireta" style={{border:'1px solid #abc9c5',borderRadius:10,padding:14,marginBlock:12}}><button type="button" className="sepBtn sepPrimario" disabled={ocupado} onClick={()=>{A(!aberto);if(!aberto&&!impressoras.length)void conectar();}}><Printer size={16}/>Imprimir direto na Zebra</button>{aberto&&<><p>Etiqueta inteira de <b>100 × 60 mm</b>, em tamanho real, sem abrir o PDF. A faixa lateral permanece reservada.</p><div style={{display:'flex',gap:12,flexWrap:'wrap',alignItems:'end'}}><label>Impressora neste computador<select className="sepBtn" style={{display:'block',maxWidth:350}} disabled={ocupado} value={uid} onChange={e=>{U(e.target.value);D('');}}><option value="">Selecione a Zebra</option>{impressoras.map(i=><option key={i.uid} value={i.uid}>{i.name}</option>)}</select></label><label>Resolução da impressora<select className="sepBtn" style={{display:'block'}} disabled={ocupado} value={dpi} onChange={e=>D(e.target.value?Number(e.target.value) as ResolucaoZebra:'')}><option value="">Confira na Zebra</option><option value="203">203 dpi · 8 pontos/mm</option><option value="300">300 dpi · 12 pontos/mm</option></select></label><button type="button" className="sepBtn" disabled={ocupado} onClick={()=>void conectar()}>Buscar impressoras</button></div><p><a href="https://www.zebra.com/us/en/support-downloads/software/printer-software/browser-print.html" target="_blank" rel="noreferrer">Instalar Zebra Browser Print</a> no computador de quem imprime. Depois, adicione a Zebra e autorize este site no aplicativo.</p>{mensagem&&<p role="status">{mensagem}</p>}{erro&&<p role="alert" className="sepErroTexto">{erro}</p>}<div style={{display:'flex',gap:10,flexWrap:'wrap'}}><button type="button" className="sepBtn" disabled={ocupado||!uid||!dpi} onClick={()=>void imprimir(true)}>Testar 1 etiqueta</button><button type="button" className="sepBtn sepPrimario" disabled={ocupado||!uid||!dpi} onClick={()=>void imprimir(false)}>Enviar {total} etiqueta(s) à Zebra</button>{ocupado&&<button type="button" className="sepBtn" onClick={()=>{parar.current=true;}}>Parar após o volume atual</button>}</div></>}</section>;
}
