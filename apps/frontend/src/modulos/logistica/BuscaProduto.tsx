import {useRef,useState} from 'react';
import {Search,MapPin,ChevronRight,LoaderCircle,SearchX} from 'lucide-react';
import {CampoLeitura} from '../../componentes/CampoLeitura';
import {ModalWms} from '../../componentes/ModalWms';
import {requisitarWms,RegistroGenerico as Linha} from '../../servicos/api';
import {DetalheAnaliseEstoque} from './DetalheAnaliseEstoque';
import {MapaArmazem} from './MapaArmazem';
import './apontamentoWizard.css';
import './entradaCompras.css';
import './padraoOperacoesEstoque.css';
const n=(v:unknown)=>Number(v??0).toLocaleString('pt-BR',{maximumFractionDigits:6});
export function BuscaProduto(){
 const [busca,B]=useState(''),[termo,T]=useState(''),[pagina,P]=useState(0),[dados,D]=useState<Linha>({linhas:[],filiais:[]}),[produto,S]=useState<Linha|null>(null),[mapa,M]=useState<Linha|null>(null),[erro,E]=useState(''),[ocupado,O]=useState(false);const requisicao=useRef(0);
 function alterarBusca(v:string){requisicao.current++;B(v);O(false);E('');T('');D({linhas:[],filiais:[]});}
 async function buscar(valor=busca,p=0){valor=valor.trim();if(!valor)return;const id=++requisicao.current;O(true);E('');D({linhas:[],filiais:[]});B(valor);T(valor);P(p);try{const r=await requisitarWms<Linha>('conferencia/rapida?'+new URLSearchParams({busca:valor,pagina:String(p)}));if(id!==requisicao.current)return;D(r);if(r.linhas.length===1&&Number(r.linhas[0].total)===1)S(r.linhas[0]);}catch(e){if(id===requisicao.current)E((e as Error).message);}finally{if(id===requisicao.current)O(false);}}
 async function abrirMapa(l:Linha){try{const p=await requisitarWms<Linha>('layouts/localizar?'+new URLSearchParams({filial:String(l.filial),localizacao:String(l.localizacao_mapa||l.localizacao)}));M({...p,produto:produto?.codigo,descricao:produto?.descricao,serie:l.serie_filtro||'',epc:l.epc_filtro||''});}catch(e){E((e as Error).message);}}
 return <section className="apontamentoWizard comprasWizard padraoOperacoesEstoque" aria-label="Busca Produto">
  <header className="apCabecalho"><div><h1>Busca Produto</h1><p>Consulte os saldos de Físico e Semi Novos e a localização de cada unidade.</p></div></header>
  <section className="apPainel">
   <h2>Localize o produto</h2>
   <form onSubmit={e=>{e.preventDefault();void buscar();}}>
    <div className="comprasCampo"><label htmlFor="busca-produto-identificacao">EAN, SKU, referência, série ou EPC</label>
     <CampoLeitura camera id="busca-produto-identificacao" autoFocus tipoLeitura="MISTO" rotulo="código do produto, código de barras, série ou EPC"
      valor={busca} alterar={alterarBusca} aoLer={v=>void buscar(v)} placeholder="Leia o código ou digite a identificação"/>
    </div>
    <button className="primary" type="submit" disabled={ocupado||!busca.trim()}>
     {ocupado?<LoaderCircle className="wmsBuscaCarregando" size={17}/>:<Search size={17}/>}
     {ocupado?'Consultando estoque…':'Buscar produto'}
    </button>
   </form>
  </section>{termo&&!ocupado&&!erro&&!dados.linhas.length&&<div className="wmsBuscaVazia" role="status"><SearchX size={28}/><strong>Nenhum produto encontrado</strong><p>Confira a identificação “{termo}” ou tente uma nova leitura.</p><button type="button" className="ghost" onClick={()=>{B('');T('');D({linhas:[],filiais:[]});}}>Limpar busca</button></div>}{dados.linhas.length>1&&<ModalWms titulo="Selecione o produto encontrado" fechar={()=>{D({...dados,linhas:[]});T('');}}><div className="wmsBuscaResultadosTitulo"><strong>{dados.linhas[0]?.total} produtos encontrados</strong><small>Selecione para conferir o estoque</small></div>{dados.linhas.map((p:Linha)=><button type="button" className="wmsResultadoBusca" key={p.codigo} onClick={()=>S(p)}><div className="wmsResultadoCabecalho"><span className="wmsResultadoCodigo">{p.codigo}</span><span className={Number(p.saldo)<0?'wmsResultadoSaldo negativo':'wmsResultadoSaldo'}>{n(p.saldo)} un.</span></div><strong>{p.descricao}</strong><small>Físico {n(p.saldo_fisico)} · Semi Novos {n(p.saldo_seminovos)}</small><span className="wmsResultadoFiliais"><MapPin size={13}/>Filiais {p.filiais.join(', ')}<ChevronRight size={18}/></span>{(p.ean||p.referencia)&&<small>{p.ean?'EAN '+p.ean:''} {p.referencia?' · Ref. '+p.referencia:''}</small>}</button>)}<footer className="wmsPagination"><span>Página {pagina+1}</span><button className="ghost" disabled={!pagina||ocupado} onClick={()=>void buscar(termo,pagina-1)}>Anterior</button><button className="ghost" disabled={ocupado||(pagina+1)*25>=Number(dados.linhas[0]?.total)} onClick={()=>void buscar(termo,pagina+1)}>Próxima</button></footer></ModalWms>}{erro&&<p className="wmsErro" role="alert">{erro}</p>}{produto&&<ModalWms titulo={`${produto.codigo} · ${produto.descricao}`} fechar={()=>S(null)}><DetalheAnaliseEstoque key={`${produto.codigo}:${termo}`} produto={produto} filial="" filiais={dados.filiais} inicial={{serie:produto.tipo_busca==='SERIE'?termo:'',epc:produto.tipo_busca==='EPC'?termo:''}} mapa={l=>void abrirMapa(l)}/>{erro&&<p className="wmsErro" role="alert">{erro}</p>}</ModalWms>}{mapa&&<ModalWms titulo={`Mapa 3D · ${mapa.localizacao}`} fechar={()=>M(null)}><MapaArmazem enderecos={[]} operar={false} atualizar={()=>{}} inicial={mapa}/></ModalWms>}</section>;
}

