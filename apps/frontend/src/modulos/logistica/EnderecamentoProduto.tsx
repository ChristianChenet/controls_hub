import {DescricaoLocalizacao,descricaoEndereco} from '../../componentes/DescricaoLocalizacao';
import {useEffect,useRef,useState} from 'react';
import {ArrowLeft,ArrowRight,CheckCircle2,History,Layers3} from 'lucide-react';
import {CampoLeitura} from '../../componentes/CampoLeitura';
import {ModalWms} from '../../componentes/ModalWms';
import {requisitarWms} from '../../servicos/api';
import {criarChaveOperacao} from '../../servicos/chaveOperacao';
import {IdentificacaoProdutos} from './IdentificacaoProdutos';
import {EnderecamentoLote} from './EnderecamentoLote';
import './identificacao.css';
import './apontamentoWizard.css';
import './entradaCompras.css';
import './padraoOperacoesEstoque.css';

type Local={barracao:string;nome:string;tem_posicoes:boolean};
export type Posicao={id:string|null;filial:string;barracao:string;localizacao:string|null;corredor?:string;prateleira?:string;andar?:string;apartamento?:string;lado?:string};
export type Unidade={encontrado:true;epc:string;produto:{codigo:string;descricao:string;referencia:string|null;eans:string[]};numero_serie:string|null;
 filial:string;local_estoque:number;locais:Local[];origem:{barracao:string|null;localizacao:string|null;versao:string};
 motivo_transferencia:'SEM_ACESSO'|'SEM_POSICOES'|null};
type Registro={id:string;epc:string;codigo:string;descricao:string;numero_serie:string|null;filial:string;local_estoque:number;
 origem_barracao:string|null;origem_localizacao:string|null;destino_barracao:string;destino_localizacao:string;operador?:string;criado_em:string;total?:number};
const etapas=['EPC','Localização','Confirmação'] as const;
const rotuloLocalizacao=(v:string|null)=>!v||v.startsWith('SEM ENDERECO - BARRACAO ')?'Sem localização':v;

export function EnderecamentoProduto({escopo=''}:{escopo?:string}={}){
 const [lote,ativarLote]=useState(false);
 if(lote)return <EnderecamentoLote escopo={escopo} voltar={()=>ativarLote(false)}/>;
 return <EnderecamentoIndividual abrirLote={()=>ativarLote(true)}/>;
}

function EnderecamentoIndividual({abrirLote}:{abrirLote:()=>void}){
 const [epc,setEpc]=useState(''),[leitura,setLeitura]=useState(''),[unidade,setUnidade]=useState<Unidade|null>(null);
 const [vincular,setVincular]=useState(''),[barracao,setBarracao]=useState(''),[trocar,setTrocar]=useState(false);
 const [posicao,setPosicao]=useState<Posicao|null>(null),[resultado,setResultado]=useState<Registro|null>(null);
 const [ocupado,setOcupado]=useState(false),[erro,setErro]=useState(''),[foco,setFoco]=useState(0);
 const [historico,setHistorico]=useState(false),[busca,setBusca]=useState(''),[filtro,setFiltro]=useState('');
 const [pagina,setPagina]=useState(0),[registros,setRegistros]=useState<Registro[]>([]),[carregando,setCarregando]=useState(false);
 const trava=useRef(false),chave=useRef('');

 useEffect(()=>{
  if(!historico)return;
  let ativo=true;setCarregando(true);
  requisitarWms<Registro[]>('enderecamento/historico?'+new URLSearchParams({busca:filtro,pagina:String(pagina)}))
   .then(r=>{if(ativo)setRegistros(r);})
   .catch(e=>{if(ativo)setErro(e.message);})
   .finally(()=>{if(ativo)setCarregando(false);});
  return()=>{ativo=false;};
 },[historico,filtro,pagina]);

 async function executar(tarefa:()=>Promise<void>){
  if(trava.current)return;
  trava.current=true;setOcupado(true);
  try{await tarefa();}catch(e){setErro((e as Error).message);}
  finally{trava.current=false;setOcupado(false);}
 }

 function consultar(valor:string){
  const codigo=valor.trim();
  if(!codigo)return;
  setEpc(codigo);
  return executar(async()=>{
   const r=await requisitarWms<Unidade|{encontrado:false;epc:string}>('enderecamento/consultar',{epc:codigo});
   if(!r.encontrado){setVincular(codigo);return;}
   const somenteTransferencia=Boolean(r.motivo_transferencia);
   const opcoes=r.locais.filter(l=>!somenteTransferencia||l.barracao!==r.origem.barracao);
   setUnidade(r);setTrocar(somenteTransferencia);
   setBarracao(!somenteTransferencia&&r.origem.barracao?r.origem.barracao:opcoes.length===1?opcoes[0].barracao:'');
   setFoco(v=>v+1);
  });
 }

 function lerEndereco(valor:string){
  if(!unidade||!barracao||!valor.trim())return;
  setLeitura(valor);
  void executar(async()=>{
   const r=await requisitarWms<Posicao>('enderecamento/localizacao?'+new URLSearchParams({filial:unidade.filial,barracao,localizacao:valor.trim()}));
   if(r.barracao===unidade.origem.barracao&&r.localizacao===unidade.origem.localizacao)throw new Error('O produto já está neste endereço. Leia outra posição.');
   chave.current=criarChaveOperacao();setPosicao(r);
  });
 }

 function confirmar(){
  if(!unidade||!posicao)return;
  void executar(async()=>{
   const r=await requisitarWms<Registro>('enderecamento/confirmar',{
    epc:unidade.epc,
    ...(posicao.id?{destino_id:posicao.id}:{barracao_sem_posicao:posicao.barracao}),
    origem:unidade.origem.versao,trocar_barracao:trocar,chave:chave.current,
   });
   setResultado(r);
  });
 }

 function reiniciar(){
  setEpc('');setLeitura('');setUnidade(null);setVincular('');setBarracao('');setTrocar(false);
  setPosicao(null);setResultado(null);setFoco(v=>v+1);
 }
 const etapa=resultado?3:posicao?2:unidade?1:0;
 const escolheBarracao=Boolean(unidade&&(!unidade.origem.barracao||trocar));
 const destinos=unidade?.locais.filter(l=>!trocar||l.barracao!==unidade.origem.barracao)??[];
 const destinoSemPosicao=trocar&&destinos.some(l=>l.barracao===barracao&&!l.tem_posicoes);
 const transferiu=(r:Registro)=>Boolean(r.origem_barracao&&r.origem_barracao!==r.destino_barracao);

 return <section className="apontamentoWizard comprasWizard padraoOperacoesEstoque">
  <header className="apCabecalho"><div><h1>Endereçamento do Produto</h1>
   <p>Leia o EPC, bipe a posição de destino e confirme.</p></div>
  <div className="apAcoes">
   {!unidade&&!vincular&&<button className="primary" type="button" disabled={ocupado} onClick={abrirLote}><Layers3 size={17}/>Endereçar em lote</button>}
   <button className="ghost" type="button" disabled={ocupado} onClick={()=>{setHistorico(true);setBusca('');setFiltro('');setPagina(0);}}>
    <History size={17}/> Histórico
   </button>
  </div></header>
  <ol className="apEtapas comprasEtapas" aria-label="Etapas do endereçamento">{etapas.map((nome,i)=><li key={nome}
   aria-current={i===etapa?'step':undefined} className={i<etapa?'concluida':i===etapa?'atual':''}>
   <span>{i<etapa?<CheckCircle2 size={16}/>:i+1}</span>{nome}
  </li>)}</ol>

  {vincular?<><div className="apPainel">
   <h2>Complete o vínculo deste EPC</h2><p>Assim que o vínculo for confirmado, o Hub volta para o endereçamento.</p>
   <button className="ghost" type="button" onClick={reiniciar}><ArrowLeft size={16}/> Usar outro EPC</button>
  </div><IdentificacaoProdutos incorporado epcInicial={vincular} aoConcluir={()=>{
   const codigo=vincular;setVincular('');void consultar(codigo);
  }}/></>:<div className="apPainel">
   {unidade&&<div className="identificacaoResumo"><h3>{unidade.produto.codigo} · {unidade.produto.descricao}</h3>
    <dl><div><dt>EPC</dt><dd>{unidade.epc}</dd></div>
    {unidade.numero_serie&&<div><dt>Série</dt><dd>{unidade.numero_serie}</dd></div>}
    {unidade.produto.eans.length>0&&<div><dt>EAN</dt><dd>{unidade.produto.eans.join(', ')}</dd></div>}
    <div><dt>Estoque</dt><dd>Filial {unidade.filial} · {unidade.local_estoque===11?'Semi Novos':'Físico'}</dd></div>
    <div><dt>{resultado?'Endereço anterior':'Endereço atual'}</dt><dd>{unidade.origem.localizacao??'Sem localização'}{unidade.origem.barracao&&' · Barracão '+unidade.origem.barracao}<DescricaoLocalizacao codigo={unidade.origem.localizacao}/></dd></div></dl>
   </div>}
   {!unidade&&<><h2>Leia o EPC do produto</h2><form onSubmit={e=>{e.preventDefault();void consultar(epc);}}>
    <div className="comprasCampo"><label htmlFor="enderecamento-epc">EPC do produto</label>
    <CampoLeitura id="enderecamento-epc" key={foco} camera autoFocus tipoLeitura="EPC" inputMode="numeric" rotulo="EPC" placeholder="Leia a etiqueta EPC"
     valor={epc} alterar={setEpc} aoLer={v=>void consultar(v)} disabled={ocupado} />
    </div><button className="primary" disabled={ocupado||!epc.trim()}>{ocupado?'Consultando…':'Continuar'} <ArrowRight size={17}/></button>
   </form></>}
   {unidade&&!posicao&&<><h2>{unidade.motivo_transferencia?'Selecione outro barracão':'Leia a localização de destino'}</h2>
    {unidade.motivo_transferencia==='SEM_ACESSO'&&<p role="status">Seu acesso permite transferir esta unidade para outro barracão autorizado.</p>}
    {unidade.motivo_transferencia==='SEM_POSICOES'&&<p role="status">O barracão atual não tem posições cadastradas. Você pode transferir para outro barracão autorizado.</p>}
    {destinos.length===0&&<p role="status">Nenhum barracão de destino está disponível para seu usuário nesta filial.</p>}
    {!unidade.motivo_transferencia&&unidade.origem.barracao&&unidade.locais.some(l=>l.barracao!==unidade.origem.barracao)&&<button className="ghost" type="button" disabled={ocupado} onClick={()=>{
     setTrocar(!trocar);setBarracao(trocar?unidade.origem.barracao??'':'');setLeitura('');setFoco(v=>v+1);
    }}>{trocar?'Manter o barracão atual':'Alterar barracão'}</button>}
    {escolheBarracao&&destinos.length>0&&<label className="comprasCampo">Barracão de destino
     <select value={barracao} disabled={ocupado} onChange={e=>{setBarracao(e.target.value);setLeitura('');setFoco(v=>v+1);}}>
      <option value="">Selecione</option>{destinos.map(l=><option key={l.barracao} value={l.barracao}>{l.nome}</option>)}
     </select></label>}
    {destinoSemPosicao?<div className="wmsActions">
     <p>O barracão de destino permite receber esta unidade sem posição.</p>
     <button className="primary" type="button" onClick={()=>{
      chave.current=criarChaveOperacao();
      setPosicao({id:null,filial:unidade.filial,barracao,localizacao:null});
     }}>Revisar transferência <ArrowRight size={17}/></button>
    </div>:<form onSubmit={e=>{e.preventDefault();lerEndereco(leitura);}}>
     <div className="comprasCampo"><label htmlFor="enderecamento-posicao">Localização de destino</label>
     <CampoLeitura id="enderecamento-posicao" key={foco} camera autoFocus={Boolean(barracao)} rotulo="localização de destino" placeholder="Leia o código da localização"
      valor={leitura} alterar={setLeitura} aoLer={lerEndereco} disabled={ocupado||!barracao}/></div>
     <button className="primary" disabled={ocupado||!barracao||!leitura.trim()}>{ocupado?'Consultando…':'Revisar endereço'} <ArrowRight size={17}/></button>
    </form>}
    <button className="ghost" type="button" disabled={ocupado} onClick={reiniciar}><ArrowLeft size={16}/> Ler outro EPC</button>
   </>}
   {posicao&&!resultado&&<><h2>Confirme o {trocar?'barracão e o endereço':'novo endereço'}</h2>
    <div className="identificacaoResumo"><h3>{rotuloLocalizacao(posicao.localizacao)}</h3>
     <p>Filial {posicao.filial} · Barracão {posicao.barracao}</p>
     <DescricaoLocalizacao codigo={posicao.localizacao} endereco={posicao}/></div>
    <div className="wmsActions"><button className="ghost" type="button" disabled={ocupado} onClick={()=>{setPosicao(null);setLeitura('');setFoco(v=>v+1);}}>
     <ArrowLeft size={16}/> Voltar</button>
     <button className="primary" type="button" disabled={ocupado} onClick={confirmar}><CheckCircle2 size={17}/>
      {ocupado?'Confirmando…':'Confirmar alteração'}</button></div>
   </>}
   {resultado&&<><div className="identificacaoResultado sucesso" role="status"><CheckCircle2 size={36}/>
    <h2>{transferiu(resultado)?'Transferência de barracão registrada':'Endereço registrado'}</h2>
    <p><strong>{rotuloLocalizacao(resultado.destino_localizacao)}</strong> · Filial {resultado.filial} · Barracão {resultado.destino_barracao}</p><DescricaoLocalizacao codigo={resultado.destino_localizacao}/>
   </div><button className="primary" type="button" autoFocus onClick={reiniciar}>Endereçar próximo EPC <ArrowRight size={17}/></button></>}
  </div>}
  {historico&&<ModalWms titulo="Histórico de endereçamento" fechar={()=>setHistorico(false)}>
   <form className="wmsActions" onSubmit={e=>{e.preventDefault();setPagina(0);setFiltro(busca.trim());}}>
    <input aria-label="Filtrar por EPC, série ou produto" placeholder="EPC, série ou SKU" value={busca} onChange={e=>setBusca(e.target.value)} maxLength={100}/>
    <button className="ghost">Pesquisar</button>
   </form>
   {carregando?<p role="status">Carregando histórico…</p>:registros.length?registros.map(r=><article key={r.id} className="identificacaoRegistro">
    <header><strong>{r.codigo} · {r.descricao}</strong><span>{transferiu(r)?'Transferência':'Endereçamento'}</span></header>
    <dl><div><dt>EPC</dt><dd>{r.epc}</dd></div>{r.numero_serie&&<div><dt>Série</dt><dd>{r.numero_serie}</dd></div>}
     <div><dt>Origem</dt><dd>{r.origem_localizacao??'Sem localização'}{r.origem_barracao&&' · Barracão '+r.origem_barracao}<DescricaoLocalizacao codigo={r.origem_localizacao}/></dd></div>
     <div><dt>Destino</dt><dd>{rotuloLocalizacao(r.destino_localizacao)} · Barracão {r.destino_barracao}<DescricaoLocalizacao codigo={r.destino_localizacao}/></dd></div></dl>
    <small>Filial {r.filial} · {r.operador} · {new Date(r.criado_em).toLocaleString('pt-BR')}</small>
   </article>):<p>Nenhuma alteração encontrada.</p>}
   <footer className="wmsPagination"><span>Página {pagina+1}</span>
    <button className="ghost" disabled={carregando||pagina===0} onClick={()=>setPagina(v=>v-1)}>Anterior</button>
    <button className="ghost" disabled={carregando||(pagina+1)*25>=Number(registros[0]?.total??0)} onClick={()=>setPagina(v=>v+1)}>Próxima</button>
   </footer>
  </ModalWms>}
  {erro&&<ModalWms titulo="Não foi possível continuar" fechar={()=>{setErro('');setFoco(v=>v+1);}}>
   <p className="wmsErro" role="alert">{erro}</p><button type="button" className="primary"
    onClick={()=>{setErro('');setFoco(v=>v+1);}}>OK</button>
  </ModalWms>}
 </section>;
}
