import {useEffect,useState} from 'react';
import {Plus,Search,Trash2} from 'lucide-react';
import {ModalWms} from '../../componentes/ModalWms';
import {requisitarWms} from '../../servicos/api';
import './apontamentoWizard.css';
import './excecoesSerie.css';

type Produto={codigo:string;descricao:string;referencia:string|null};
type Excecao=Produto&{id:string};
type Resultado=Produto&{exige_serie:boolean;total:number};
const caminho='excecoes-serie';
const porPagina=25;
const normalizar=(v:string)=>v.normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('pt-BR');

export function ExcecoesSerie(){
 const [itens,definirItens]=useState<Excecao[]>([]);
 const [modal,definirModal]=useState<'incluir'|Excecao|null>(null);
 const [filtro,definirFiltro]=useState('');
 const [pagina,definirPagina]=useState(0);
 const [busca,definirBusca]=useState('');
 const [buscaEnviada,enviarBusca]=useState('');
 const [paginaBusca,definirPaginaBusca]=useState(0);
 const [resultados,definirResultados]=useState<Resultado[]>([]);
 const [selecionado,selecionar]=useState<Resultado|null>(null);
 const [erro,definirErro]=useState('');
 const [ocupado,definirOcupado]=useState(true);
 const [buscando,definirBuscando]=useState(false);
 const [falhaConsulta,definirFalhaConsulta]=useState(false);
 const termo=normalizar(filtro.trim());
 const filtrados=itens.filter(p=>normalizar([p.codigo,p.descricao,p.referencia??''].join(' ')).includes(termo));

 useEffect(()=>{
  requisitarWms<Excecao[]>(caminho).then(definirItens).catch(e=>{definirFalhaConsulta(true);definirErro(e.message);})
   .finally(()=>definirOcupado(false));
 },[]);

 useEffect(()=>{
  if(modal!=='incluir'||!buscaEnviada)return;
  let ativo=true;
  definirBuscando(true);definirResultados([]);selecionar(null);definirErro('');
  const q=new URLSearchParams({busca:buscaEnviada,pagina:String(paginaBusca)});
  requisitarWms<Resultado[]>(`${caminho}/produtos?${q}`).then(r=>{if(ativo)definirResultados(r);})
   .catch(e=>{if(ativo)definirErro(e.message);}).finally(()=>{if(ativo)definirBuscando(false);});
  return()=>{ativo=false;};
 },[modal,buscaEnviada,paginaBusca]);

 function abrirInclusao(){
  definirErro('');definirBusca('');enviarBusca('');definirPaginaBusca(0);
  definirResultados([]);selecionar(null);definirBuscando(false);definirModal('incluir');
 }
 function fechar(){
  if(ocupado)return;
  definirModal(null);definirErro('');
 }
 async function confirmar(){
  if(!modal||ocupado||(modal==='incluir'&&!selecionado))return;
  definirOcupado(true);definirErro('');
  try{
   if(modal==='incluir'){
    const produto=await requisitarWms<Excecao>(caminho,{codigo:selecionado!.codigo});
    definirItens(v=>[...v,produto].sort((a,b)=>a.descricao.localeCompare(b.descricao,'pt-BR')));
    definirFiltro(produto.codigo);
   }else{
    await requisitarWms(`${caminho}/${modal.id}/excluir`,{});
    definirItens(v=>v.filter(p=>p.id!==modal.id));
   }
   definirPagina(0);definirModal(null);
  }catch(e){definirErro((e as Error).message);}
  finally{definirOcupado(false);}
 }
 return <section className="apontamentoWizard excecoesSerie">
  <header className="apCabecalho">
   <div><h1>Produtos sem número de série</h1><p>Os produtos desta lista são identificados pelo EPC nas rotinas de logística.</p></div>
   <div className="apAcoes"><button className="ghost" disabled={ocupado||falhaConsulta} onClick={abrirInclusao}><Plus size={17}/> Adicionar produto</button></div>
  </header>
  <section className="apPainel">
   <div className="excecoesSerieBarra">
    <label>Filtrar produtos dispensados<input type="search" value={filtro} placeholder="Código, descrição ou referência" onChange={e=>{definirFiltro(e.target.value);definirPagina(0);}}/></label>
    <span role="status">{filtrados.length} de {itens.length} produtos</span>
   </div>
   {ocupado&&!itens.length&&<p role="status">Carregando produtos…</p>}
   {!ocupado&&!falhaConsulta&&!filtrados.length&&<p>{itens.length?'Nenhum produto encontrado para esse filtro.':'Nenhum produto dispensado. A série é obrigatória para todos os produtos.'}</p>}
   <ul className="excecoesSerieLista">{filtrados.slice(pagina*porPagina,(pagina+1)*porPagina).map(item=><li key={item.id}>
    <div className="excecaoProdutoDados"><small>Código {item.codigo}</small><strong>{item.descricao}</strong>{item.referencia&&<small>Referência {item.referencia}</small>}</div>
    <button className="ghost" onClick={()=>{definirErro('');definirModal(item);}} aria-label={'Remover dispensa de '+item.descricao}><Trash2 size={16}/> Remover</button>
   </li>)}</ul>
   {filtrados.length>porPagina&&<div className="apRodape"><button type="button" className="ghost" disabled={!pagina} onClick={()=>definirPagina(v=>v-1)}>Anterior</button><span>Página {pagina+1} de {Math.ceil(filtrados.length/porPagina)}</span><button type="button" className="ghost" disabled={(pagina+1)*porPagina>=filtrados.length} onClick={()=>definirPagina(v=>v+1)}>Próxima</button></div>}
  </section>
  {modal&&<ModalWms titulo={modal==='incluir'?'Adicionar produto':'Remover dispensa de série'} fechar={fechar}>
   <div className="excecoesSerieModal apontamentoWizard">
    {modal==='incluir'?<>
     <form className="excecoesSerieBarra" onSubmit={e=>{e.preventDefault();if(busca.trim()){definirPaginaBusca(0);enviarBusca(busca.trim());}}}>
      <label>Buscar no Decis<input autoFocus required maxLength={180} value={busca} placeholder="Código, descrição ou referência" onChange={e=>definirBusca(e.target.value)}/></label>
      <button type="submit" className="ghost" disabled={buscando||ocupado||!busca.trim()}><Search size={16}/> Buscar</button>
     </form>
     {buscando&&<p role="status">Buscando produtos…</p>}
     {buscaEnviada&&!buscando&&!resultados.length&&!erro&&<p>Nenhum produto encontrado.</p>}
     <ul className="excecoesSerieLista">{resultados.map(p=><li key={p.codigo}>
      <label className="excecaoProdutoOpcao">
       <input type="radio" name="produto-excecao" checked={selecionado?.codigo===p.codigo} disabled={!p.exige_serie||ocupado} onChange={()=>selecionar(p)}/>
       <span className="excecaoProdutoDados"><strong>{p.codigo} · {p.descricao}</strong>{p.referencia&&<small>Referência {p.referencia}</small>}{!p.exige_serie&&<small>Já está na lista</small>}</span>
      </label>
     </li>)}</ul>
     {buscaEnviada&&!buscando&&(paginaBusca>0||Number(resultados[0]?.total??0)>porPagina)&&<div className="apRodape">
      <button type="button" className="ghost" disabled={!paginaBusca||ocupado} onClick={()=>definirPaginaBusca(p=>p-1)}>Anterior</button>
      <button type="button" className="ghost" disabled={ocupado||(paginaBusca+1)*porPagina>=Number(resultados[0]?.total??0)} onClick={()=>definirPaginaBusca(p=>p+1)}>Próxima</button>
     </div>}
    </>:<p><strong>{modal.codigo} · {modal.descricao}</strong> passará a exigir número de série.</p>}
    {erro&&<p className="wmsErro" role="alert">{erro}</p>}
    <div className="apRodape">
     <button className="ghost" type="button" disabled={ocupado} onClick={fechar}>Cancelar</button>
     <button className="primary" type="button" disabled={ocupado||buscando||(modal==='incluir'&&!selecionado)} onClick={()=>void confirmar()}>{modal==='incluir'?'Adicionar à lista':'Confirmar remoção'}</button>
    </div>
   </div>
  </ModalWms>}
  {erro&&!modal&&<ModalWms titulo="Atenção" fechar={()=>definirErro('')}>
   <p role="alert" className="wmsErro">{erro}</p>
   <div className="wmsActions"><button type="button" className="primary" onClick={()=>definirErro('')}>OK</button></div>
  </ModalWms>}
 </section>;
}
