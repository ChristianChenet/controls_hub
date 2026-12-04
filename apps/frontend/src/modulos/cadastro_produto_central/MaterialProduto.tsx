import { Download, ExternalLink, FileText, ImageOff, Printer, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useDialogCadastro } from './dialogCadastro';
import type { RegistroGenerico as Dados } from '../../servicos/api';

export function MiniaturaMaterialPim({material}:{material:Dados}) {
  const [falhou,setFalhou]=useState(false);
  if(material.tipo==='IMAGEM')return falhou?<ImageOff size={32}/>:<img src={material.url} alt={material.nome??'Imagem do produto'} loading="lazy" onError={()=>setFalhou(true)}/>;
  let preview='';try{const url=new URL(String(material.url));url.hash='page=1&view=Fit&toolbar=0&navpanes=0';preview=url.href;}catch{return <FileText size={36}/>;}
  return <div className="pimDocumentoMiniatura"><FileText size={36}/><iframe src={preview} title="Miniatura do documento" loading="lazy" tabIndex={-1}/></div>;
}

export function ModalMaterialPim({material,fechar,baixar,imprimir}:{material:Dados;fechar:()=>void;baixar?:(m:Dados)=>void;imprimir?:(m:Dados)=>void}) {
  const ref=useRef<HTMLElement>(null);useDialogCadastro(ref,true,fechar);
  return createPortal(<div className="pimRevisaoOverlay pimMaterialOverlay" onClick={e=>{if(e.target===e.currentTarget)fechar();}}><section ref={ref} tabIndex={-1} className="pimRevisaoModal pimMaterialModal" role="dialog" aria-modal="true" aria-label="Visualizar material do produto">
    <header><h2>{material.tipo==='IMAGEM'?'Imagem do produto':'Documento do produto'} · {material.fonte_nome??'Cadastro'}</h2><button type="button" className="ghost" aria-label="Fechar material" title="Fechar" onClick={fechar}><X size={18}/></button></header>
    <div className="pimMaterialAmpliado">{material.tipo==='IMAGEM'?<img src={material.url} alt="Imagem ampliada do produto"/>:<iframe src={material.url} title="Documento ampliado"/>}</div>
    <footer><button type="button" className="ghost" onClick={fechar}>Fechar</button>{baixar&&<button type="button" className="ghost" onClick={()=>baixar(material)}><Download size={15}/>Baixar</button>}{imprimir&&<button type="button" className="ghost" onClick={()=>imprimir(material)}><Printer size={15}/>Imprimir</button>}<a className="ghost" href={material.url} target="_blank" rel="noreferrer"><ExternalLink size={15}/>Abrir original</a></footer>
  </section></div>,document.body);
}
