import {TrocaEpcCompra} from './TrocaEpcCompra';
import {identificadorColetorCompras} from './coletorCompras';
import {TermoRecebimentoCompras} from './TermoRecebimentoCompras';
import {RevisaoRecebimentoCompras,type FechamentoCompra} from './RevisaoRecebimentoCompras';
import {SomConferencia,prepararSomConferencia,tocarSomConferencia} from './sonsConferencia';
import './recebimentoCompras.css';
import {ProdutosConferencia} from './ProdutosConferencia';
import {useEffect,useRef,useState} from 'react';
import {ArrowRight,Check,CheckCircle2,History,PackageCheck,Save,Search,AlertTriangle} from 'lucide-react';
import {CampoLeitura} from '../../componentes/CampoLeitura';
import {ModalWms} from '../../componentes/ModalWms';
import {requisitarWms} from '../../servicos/api';
import {EntradaComprasLote} from './EntradaComprasLote';
import './apontamentoWizard.css';
import './entradaCompras.css';

export type Nota={numero:number;filial:number;fornecedor:number;serie:string;nome:string;emissao:string;romaneio:number|null;filial_estoque:number|null;conferida:boolean;bloqueio?:string;destino_estoque?:number};
type Produto={codigo:number;descricao:string;referencia:string|null;volumes:number;esperado:number;contados:number;exige_serie:boolean;avariados?:number};
type Etapa='EAN'|'PRODUTO'|'SERIE'|'EPC'|'REVISAO';
export type LeituraCompra={id:string;produto:number;numero_serie:string|null;epc:string;ean:string;avariada:boolean;recebimento_id:string|null;criado_em:string;usuario?:string};
export type Sessao={leituras:LeituraCompra[];recebimentos:Record<string,any>[];id:string;nota:Nota;produtos:Produto[];status:'EM_CONFERENCIA'|'AGUARDANDO_INTEGRACAO'|'INTEGRADA';etapa:Etapa;versao:number;versao_entrada?:number;aviso?:string;leitura_ignorada?:boolean;codigo_erro?:string;troca_epc_disponivel?:boolean;leitura:{ean:string;produto?:number;serie?:string|null;corrigir_epc?:string;avariada?:boolean}|null;retorno_decis:{romaneio:number;filial:number;origem:number;instrucao:number}|null;erro?:string};
type Lista={id:string;nota:Nota;status:Sessao['status'];iniciado_por:string;encerrado_por:string|null;contados:number};
type Evento={id:string;evento:string;detalhe:string;usuario:string;criado_em:string};
type Acao='LER'|'SELECIONAR'|'CANCELAR_ITEM'|'SALVAR'|'ENCERRAR'|'RETOMAR';
const caminho='entrada-compras';
const titulos={EAN:'EAN',PRODUTO:'Produto',SERIE:'Número de série',EPC:'EPC',REVISAO:'Encerramento'} as const;
const status={EM_CONFERENCIA:'Em conferência',AGUARDANDO_INTEGRACAO:'Aguardando lançamento no Decis',INTEGRADA:'Integrada no Decis'};
const data=(valor:string)=>valor?.split('-').reverse().join('/');

export function EntradaCompras({escopo='',notaInicial}:{escopo?:string;notaInicial?:Nota}={}){
 const [lote,ativarLote]=useState(false),[filial,F]=useState(''),[filiais,FS]=useState<{codigo:number;descricao:string}[]>([]),[erro,E]=useState(''),[recarregar,R]=useState(0);
 useEffect(()=>{let vivo=true;E('');void requisitarWms<{filiais:{codigo:number;descricao:string}[]}>('entrada-compras/opcoes').then(r=>{if(!vivo)return;FS(r.filiais);try{const salva=sessionStorage.getItem('hub:entrada:filial:'+escopo);if(salva&&r.filiais.some(f=>String(f.codigo)===salva))F(salva);}catch{}}).catch(e=>{if(vivo)E(e.message);});return()=>{vivo=false;};},[escopo,recarregar]);
 if(!filial)return <section className="apontamentoWizard comprasWizard"><header className="apCabecalho"><div><h1>Entrada - Compras</h1><p>Selecione a filial de estoque para iniciar.</p></div><SomConferencia/></header><section className="apPainel comprasFilial"><label htmlFor="comprasFilial">Filial de recebimento do estoque</label><select autoFocus id="comprasFilial" value="" onChange={e=>{prepararSomConferencia();F(e.target.value);try{sessionStorage.setItem('hub:entrada:filial:'+escopo,e.target.value);}catch{}}}><option value="">Selecione a filial</option>{filiais.map(f=><option key={f.codigo} value={f.codigo}>{f.codigo} · {f.descricao}</option>)}</select><small>Filiais autorizadas no seu cadastro do Hub. A filial fiscal da nota pode ser diferente.</small>{erro&&<p className="wmsErro" role="alert">{erro}</p>}{(erro||!filiais.length)&&<button className="ghost" onClick={()=>R(recarregar+1)}>Recarregar filiais</button>}</section></section>;
 return <><div className="comprasFilialAtual"><span>Filial de estoque <b>{filial} · {filiais.find(f=>String(f.codigo)===filial)?.descricao}</b></span><button className="ghost" onClick={()=>{F('');ativarLote(false);}}>Trocar filial</button></div>{lote?<EntradaComprasLote key={filial} filial={Number(filial)} escopo={escopo+':'+filial} voltar={()=>ativarLote(false)}/>:<EntradaComprasIndividual escopo={escopo} key={filial} filial={Number(filial)} notaInicial={notaInicial} abrirLote={()=>ativarLote(true)}/>}</>;
}

function EntradaComprasIndividual({abrirLote,filial,notaInicial,escopo}:{escopo:string;abrirLote:()=>void;filial:number;notaInicial?:Nota}){
 const [coletor]=useState(()=>identificadorColetorCompras(escopo)),[podeTrocar,PT]=useState<Sessao|null>(null),[troca,TROCA]=useState<Sessao|null>(null);
 const [termo,TERMO]=useState<string|null>(null),[notaHistorico,NH]=useState('');
 const [revisao,RV]=useState(false),[avariada,AV]=useState(false),[retirar,RETIRAR]=useState<LeituraCompra|null>(null);
 const [sessao,S]=useState<Sessao|null>(null),[notas,N]=useState<Nota[]>([]),[notaLida,NL]=useState('');
 const [valor,V]=useState(''),[produtoBusca,PB]=useState(''),[sku,SKU]=useState('');
 const [erro,E]=useState(''),[aviso,A]=useState(''),[ocupado,O]=useState(false);
 const [janela,J]=useState<'conferencias'|'eventos'|null>(null);
 const [lista,L]=useState<Lista[]>([]),[eventos,EV]=useState<Evento[]>([]),[mais,M]=useState(false);
 const trava=useRef(false),painel=useRef<HTMLElement>(null);
 async function apiCompras<T>(path:string,body?:Record<string,any>):Promise<T>{
  if(/^entrada-compras\/\d+$/.test(path)&&!body)return requisitarWms<T>(path+'?coletor='+coletor);
  const r=await requisitarWms<T>(path,body&&path.endsWith('/operar')?{...body,coletor,versao_entrada:sessao?.versao_entrada}:body);
  if(path===caminho&&body&&(r as Sessao).status==='EM_CONFERENCIA')return requisitarWms<T>(caminho+'/'+(r as Sessao).id+'?coletor='+coletor);
  return r;
 }
 const etapa=sessao?.etapa;
 const ativo=sessao?.status==='EM_CONFERENCIA';
 const produto=sessao?.produtos.find(p=>p.codigo===sessao.leitura?.produto);
 const contado=sessao?.produtos.reduce((n,p)=>n+p.contados,0)??0;
 const previsto=sessao?.produtos.reduce((n,p)=>n+p.esperado,0)??0;
 const passos=['Nota fiscal','Produto',...(produto?.exige_serie===false?[]:['Série']),'EPC','Encerramento'];
 const indice=passos.indexOf(!sessao?'Nota fiscal':etapa==='EAN'||etapa==='PRODUTO'?'Produto':etapa==='SERIE'?'Série':etapa==='EPC'?'EPC':'Encerramento');
 const termoBusca=produtoBusca.trim().toLocaleLowerCase('pt-BR');
 const opcoes=sessao?.produtos.filter(p=>[p.codigo,p.descricao,p.referencia].some(v=>String(v??'').toLocaleLowerCase('pt-BR').includes(termoBusca)))??[];

 useEffect(()=>{
  if(!ativo||!etapa||ocupado||janela||erro||revisao)return;
  const seletor=etapa==='REVISAO'?'h2':'input';
  const campo=painel.current?.querySelector<HTMLElement>(seletor);
  campo?.focus();
 },[ativo,etapa,sessao?.id,ocupado,janela,erro,revisao]);

 useEffect(()=>{if(notaInicial)void abrir(notaInicial);},[]);
 function fecharErro(){
  E('');PT(null);
  if(janela)return;
  if(!sessao)NL('');
  else if(etapa==='PRODUTO')SKU('');
  else V('');
  requestAnimationFrame(()=>{
   const campo=!sessao?document.getElementById('comprasNotaFiscal'):
    painel.current?.querySelector<HTMLElement>(etapa==='REVISAO'?'h2':etapa==='PRODUTO'?'#comprasValidarSku':'input');
   campo?.focus();
  });
 }

 async function executar(operacao:()=>Promise<void>){prepararSomConferencia();
  if(trava.current)return;
  trava.current=true;O(true);E('');A('');
  try{await operacao();}
  catch(e){E((e as Error).message);}
  finally{trava.current=false;O(false);}
 }
 function buscarNota(leitura:string){
  const codigo=leitura.replace(/\s/g,'');
  void executar(async()=>{
   NL(codigo);
   N([]);
   if(!/^(?:\d{1,10}|\d{44})$/.test(codigo)){
    E('Informe o número da nota ou leia a chave de acesso de 44 dígitos.');
    return;
   }
   const resultado=await apiCompras<Nota[]>(`${caminho}/notas?valor=${encodeURIComponent(codigo)}`);
   if(resultado.length===1&&resultado[0].bloqueio){E(resultado[0].bloqueio);return;}
   N(resultado);
   if(!resultado.length)E('Nota não encontrada para conferência. Entre em contato com Compras.');
   else if(resultado.length===1){S(await apiCompras<Sessao>(caminho,{...resultado[0],filial_estoque:filial}));N([]);V('');}
  });
 }
 function abrir(nota:Nota){
  if(nota.bloqueio){E(nota.bloqueio);return;}
  return executar(async()=>{
   S(await apiCompras<Sessao>(caminho,{...nota,filial_estoque:filial}));N([]);V('');PB('');SKU('');
  });
 }
 function acao(tipo:Acao,lido?:string){
  if(!sessao)return;
  void executar(async()=>{
   const proxima=await apiCompras<Sessao>(`${caminho}/${sessao.id}/operar`,{acao:tipo,valor:sessao.etapa==='SERIE'?lido?.toUpperCase():lido,versao:sessao.versao,avariada,filial_estoque:filial});
   S(proxima);
   if(proxima.erro){PT(proxima.troca_epc_disponivel?proxima:null);E(proxima.erro);return;}
   if(proxima.leituras.length>(sessao.leituras?.length??0)){tocarSomConferencia(proxima.etapa==='REVISAO');AV(false);if(proxima.etapa==='REVISAO')RV(true);}
   if(tipo==='SALVAR'){A('Contagem salva. Você pode retomar esta nota pelo histórico.');return;}
   V('');PB('');SKU('');
  });
 }
 function historico(tipo:'conferencias'|'eventos',antes?:string){
  void executar(async()=>{
   const qs=new URLSearchParams();if(antes)qs.set('antes',antes);if(tipo==='conferencias'&&notaHistorico.trim())qs.set('nota',notaHistorico.trim());const pagina=qs.size?'?'+qs.toString():'';
   if(tipo==='eventos'&&sessao){
    const lote=await apiCompras<Evento[]>(`${caminho}/${sessao.id}/historico${pagina}`);
    EV(v=>antes?[...v,...lote]:lote);M(lote.length===50);
   }else{
    const lote=await apiCompras<Lista[]>(caminho+pagina);
    L(v=>antes?[...v,...lote]:lote);M(lote.length===50);
   }
   J(tipo);
  });
 }
 return <section className="apontamentoWizard comprasWizard">
  <header className="apCabecalho">
   <div><h1>Entrada - Compras</h1><p>Confira os volumes da nota e registre a identificação de cada unidade.</p></div>
   <div className="apAcoes"><SomConferencia/>
    {!sessao&&<button className="primary" disabled={ocupado} onClick={abrirLote}><PackageCheck size={17}/>Conferir notas em lote</button>}
    <button className="ghost" disabled={ocupado} onClick={()=>historico('conferencias')}><History size={17}/>Histórico de conferências</button>
   </div>
  </header>
  <ol className="apEtapas comprasEtapas" aria-label="Etapas da conferência">
   {passos.map((nome,i)=><li key={nome} className={i===indice?'atual':i<indice?'concluida':''} aria-current={i===indice?'step':undefined}><span>{i<indice?<Check size={16}/>:i+1}</span>{nome}</li>)}
  </ol>
  {aviso&&<p role="status" className="apAutomatica">{aviso}</p>}
  {!sessao&&<section className="apPainel">
   <h2>Localize a nota de entrada</h2>
   <form onSubmit={e=>{e.preventDefault();buscarNota(notaLida);}}>
    <div className="comprasCampo">
     <label htmlFor="comprasNotaFiscal">Número da nota ou chave de acesso</label>
     <CampoLeitura id="comprasNotaFiscal" aria-label="Número da nota ou chave de acesso" autoFocus autoComplete="off" inputMode="numeric" maxLength={64}
      rotulo="a chave de acesso da NF-e" valor={notaLida} alterar={NL} aoLer={buscarNota}
      placeholder="Digite o número ou leia o código do DANFE" camera disabled={ocupado}/>
    </div>
    <button type="submit" className="primary" disabled={ocupado||!notaLida.trim()}><Search size={17}/>{ocupado?'Buscando…':'Buscar no Decis'}</button>
   </form>
   {!!notas.length&&<div className="apSelecaoEndereco comprasLista" aria-label="Notas localizadas">{notas.map(n=><button key={`${n.filial}/${n.fornecedor}/${n.numero}/${n.serie}`} className="apEnderecoOpcao" disabled={ocupado} onClick={()=>void abrir(n)}>
    <PackageCheck size={20}/><span><strong>NF {n.numero} · {n.nome}</strong><small>Filial {n.filial} · Série {n.serie} · {data(n.emissao)}{n.bloqueio?' · Já recebida no Decis':''}</small></span><ArrowRight size={18}/>
   </button>)}</div>}
  </section>}
  {sessao&&<>
   <section className="apPainel comprasNota">
    <div><small>NOTA DE ENTRADA</small><h2>NF {sessao.nota.numero}</h2><p>{sessao.nota.nome} · Filial {sessao.nota.filial} · Série {sessao.nota.serie}</p></div>
    <div className="comprasProgresso"><strong>{contado} de {previsto} volumes · {Math.floor(100*contado/Math.max(1,previsto))}%</strong><progress value={contado} max={previsto} aria-label="Volumes conferidos"/></div>
    <div className="comprasBotoes"><ProdutosConferencia codigos={sessao.produtos.map(p=>p.codigo)}/>
     <button className="ghost" disabled={ocupado} onClick={()=>historico('eventos')}><History size={16}/>Histórico desta nota</button>
     {ativo&&<button className="ghost" disabled={ocupado} onClick={()=>acao('SALVAR')}><Save size={16}/>Salvar contagem</button>}
    </div>
   </section>
   {ativo&&etapa&&<section className="apPainel" ref={painel}>
    {produto&&<div className="apResumo"><div><small>Produto {produto.codigo}</small><strong>{produto.descricao}</strong><span>EAN {sessao.leitura?.ean}</span>{etapa==='EPC'&&produto.exige_serie&&sessao.leitura?.serie&&<span>Série {sessao.leitura.serie}</span>}{sessao.leitura?.corrigir_epc&&<span>Complete a série da etiqueta EPC {sessao.leitura.corrigir_epc}</span>}</div></div>}
    {etapa==='EAN'&&<label className={'comprasModoAvaria'+(avariada?' ativo':'')}><input type="checkbox" checked={avariada} disabled={ocupado} onChange={e=>{prepararSomConferencia();AV(e.target.checked);}}/>Próximo equipamento está avariado</label>}
    {sessao.leitura?.avariada&&<p className="wmsErro" role="status">Leitura de equipamento AVARIADO · destino Semi Novos</p>}
    {etapa==='PRODUTO'&&<>
     <h2>Selecione o produto</h2><p>O EAN <strong>{sessao.leitura?.ean}</strong> ainda não está cadastrado. Escolha o produto na nota.</p>
     <label className="comprasCampo">Buscar na nota<input value={produtoBusca} onChange={e=>PB(e.target.value)} placeholder="Descrição, SKU ou referência"/></label>
     <div className="comprasLista">{opcoes.map(p=><button key={p.codigo} className="apEnderecoOpcao" disabled={ocupado} onClick={()=>acao('SELECIONAR',String(p.codigo))}><span><strong>{p.codigo} · {p.descricao}</strong><small>{p.referencia||'Sem referência'} · {p.contados}/{p.esperado} conferidos</small></span><ArrowRight size={16}/></button>)}</div>
     {!opcoes.length&&<p>Nenhum produto da nota corresponde à busca.</p>}
     <form onSubmit={e=>{e.preventDefault();acao('SELECIONAR',sku);}} className="comprasBotoes">
      <label className="comprasCampo">Código do produto<input id="comprasValidarSku" required inputMode="numeric" value={sku} onChange={e=>SKU(e.target.value)}/></label>
      <button type="submit" className="ghost" disabled={ocupado}>Validar código</button>
     </form>
    </>}
    {(etapa==='EAN'||etapa==='SERIE'||etapa==='EPC')&&<>
     <h2>{etapa==='SERIE'?'Leia o número de série':`Leia o ${titulos[etapa]}`}</h2>
     <CampoLeitura key={etapa} rotulo={titulos[etapa]} valor={valor} alterar={v=>V(etapa==='SERIE'?v.toUpperCase():v)} aoLer={v=>acao('LER',v)}
      tipoLeitura={etapa==='EPC'?'EPC':'CODIGO'} inputMode={etapa==='SERIE'?'text':'numeric'}
      camera disabled={ocupado} autoComplete="off" maxLength={100}/>
     <div className="apRodape">
      <button className={avariada||sessao.leitura?.avariada?"comprasBotaoAvaria":"primary"} disabled={ocupado||!valor.trim()} onClick={()=>acao('LER',valor)}>Confirmar leitura <ArrowRight size={17}/></button>
     </div>
    </>}
    {etapa==='REVISAO'&&<>
     <h2 tabIndex={-1}>Todos os volumes foram conferidos</h2>
     <p>Ao confirmar a nota {sessao.nota.numero}, os equipamentos sem avaria entram em Físico e Disponível; os avariados entram em Semi Novos.</p>
     <button className="primary" disabled={ocupado} onClick={()=>RV(true)}><CheckCircle2 size={19}/>{ocupado?'Processando…':'Confirmar encerramento e entrada'}</button>
    </>}
    {etapa!=='REVISAO'&&!sessao.leitura&&<button className="ghost" disabled={ocupado} onClick={()=>RV(true)}>Finalizar conferência / registrar divergências</button>}
    {sessao.leitura&&<button className="ghost" disabled={ocupado} onClick={()=>acao('CANCELAR_ITEM')}>Cancelar leitura deste volume</button>}
   </section>}
   {!ativo&&<section className="apPainel apResultado" role="status">
    <CheckCircle2 size={38}/><h2>Conferência encerrada</h2><p>{status[sessao.status]}</p>
    {sessao.retorno_decis&&<p><strong>Romaneio {sessao.retorno_decis.romaneio} · Filial {sessao.retorno_decis.filial}</strong><br/>Entrada conforme condição das unidades · Baixa em Comprado</p>}
    <div className="apRodape">
     {sessao.recebimentos?.filter(r=>r.divergencias?.length||r.avarias?.length).map(r=><button className="ghost" key={r.id} onClick={()=>TERMO(String(r.id))}><History size={16}/>Imprimir termo · Recebimento {r.id}</button>)}
     {sessao.status==='AGUARDANDO_INTEGRACAO'&&<button className="primary" disabled={ocupado} onClick={()=>void executar(async()=>{
      const atual=await apiCompras<Sessao>(`${caminho}/${sessao.id}/integrar`,{});S(atual);if(atual.erro)E(atual.erro);
     })}>Tentar lançamento novamente</button>}
     {sessao.status==='INTEGRADA'&&sessao.produtos.some(p=>p.contados<p.esperado)&&<button className="primary" disabled={ocupado} onClick={()=>acao('RETOMAR')}>Continuar recebimento nesta filial</button>}
     <button className={sessao.status==='INTEGRADA'?'primary':'ghost'} disabled={ocupado} onClick={()=>{S(null);N([]);NL('');E('');A('');}}>Buscar outra nota</button>
    </div>
   </section>}
   <details className="apPainel comprasItens"><summary>Itens da nota · {sessao.produtos.length} produtos</summary>
    {sessao.produtos.map(p=><article key={p.codigo}><span><strong>{p.codigo} · {p.descricao}</strong>{p.referencia&&<small>{p.referencia}</small>}</span><b>{p.contados}/{p.esperado}</b></article>)}
   </details>
  </>}
  {termo&&<TermoRecebimentoCompras recebimento={termo} fechar={()=>TERMO(null)}/>}
  {revisao&&sessao&&<RevisaoRecebimentoCompras sessao={sessao} fechar={()=>RV(false)} confirmar={async(dados:FechamentoCompra)=>{await executar(async()=>{const r=await apiCompras<Sessao>(`${caminho}/${sessao.id}/operar`,{acao:'ENCERRAR',versao:sessao.versao,...dados});S(r);RV(false);if(r.erro)E(r.erro);else if(r.recebimentos[0]&&(r.recebimentos[0].divergencias?.length||r.recebimentos[0].avarias?.length))TERMO(String(r.recebimentos[0].id));});}}/>}
  {janela&&<ModalWms titulo={janela==='eventos'?'Histórico desta nota':'Histórico de conferências'} fechar={()=>J(null)}>
   {janela==='conferencias'&&<form className="comprasBotoes" onSubmit={e=>{e.preventDefault();historico('conferencias');}}><label className="comprasCampo">Localizar nota para consulta / reimpressão<input inputMode="numeric" placeholder="Número da nota" value={notaHistorico} onChange={e=>NH(e.target.value.replace(/[^0-9]/g,''))}/></label><button className="primary" disabled={ocupado}><Search size={16}/>Buscar nota</button></form>}
   {janela==='eventos'&&sessao&&<div className="comprasRevisao"><h3>Volumes salvos nesta nota ({sessao.leituras.length})</h3>{sessao.leituras.map(l=><article key={l.id}><strong>{l.produto} · Série {l.numero_serie||'Sem série'}</strong><span>EPC {l.epc}</span><small>{l.usuario||'Operador registrado'} · {new Date(l.criado_em).toLocaleString('pt-BR')}</small>{sessao.status==='EM_CONFERENCIA'&&!l.recebimento_id&&<button className="comprasBotaoAvaria" onClick={()=>RETIRAR(l)}>Retirar leitura para refazer</button>}</article>)}</div>}
   <div className="apHistorico comprasLista">
    {janela==='eventos'?(eventos.length?eventos.map(e=><article key={e.id} className={e.evento==='ERRO'?'comprasEventoErro':''}><strong>{e.detalhe}</strong><small>{e.usuario} · {new Date(e.criado_em).toLocaleString('pt-BR')}</small></article>):<p>Sem eventos nesta nota.</p>):
    (lista.length?lista.map(l=><button key={l.id} className="apEnderecoOpcao" disabled={ocupado} onClick={()=>void executar(async()=>{S(await apiCompras<Sessao>(`${caminho}/${l.id}`));J(null);V('');PB('');SKU('');})}><span><strong>NF {l.nota.numero} · {l.nota.nome}</strong><small>Filial {l.nota.filial} · {l.contados} volumes · {status[l.status]}</small><small>Iniciada por {l.iniciado_por}{l.encerrado_por?` · Encerrada por ${l.encerrado_por}`:''}</small></span><ArrowRight size={16}/></button>):<p>Nenhuma conferência registrada.</p>)}
    {mais&&<button className="ghost" disabled={ocupado} onClick={()=>historico(janela,janela==='eventos'?eventos[eventos.length-1]?.id:lista[lista.length-1]?.id)}>Carregar mais</button>}
   </div>
  </ModalWms>}
  {retirar&&sessao&&<ModalWms titulo="Retirar leitura para refazer" fechar={()=>RETIRAR(null)}><div className="comprasRevisao"><p className="wmsErro">Confirme a retirada da série {retirar.numero_serie||'Sem série'} · EPC {retirar.epc}.</p><small>A correção fica no histórico, sem movimentar o estoque.</small><button className="comprasBotaoAvaria" disabled={ocupado} onClick={()=>void executar(async()=>{const r=await apiCompras<Sessao>(caminho+'/'+sessao.id+'/retirar-leitura',{leitura:Number(retirar.id),coletor});S(r);RETIRAR(null);V('');RV(false);A('Leitura retirada. Pode conferir novamente.');})}>Confirmar retirada</button></div></ModalWms>}
  {troca&&<TrocaEpcCompra sessao={troca} coletor={coletor} fechar={()=>TROCA(null)} concluir={async(atual,epc)=>{TROCA(null);await executar(async()=>{const r=await requisitarWms<Sessao>(caminho+'/'+atual.id+'/operar',{acao:'LER',valor:epc,versao:atual.versao,coletor,versao_entrada:atual.versao_entrada});S(r);V('');if(r.erro){PT(r.troca_epc_disponivel?r:null);E(r.erro);return;}AV(false);tocarSomConferencia(r.etapa==='REVISAO');if(r.etapa==='REVISAO')RV(true);A('EPC atualizado e volume conferido.');});}}/>}
  {erro&&<ModalWms titulo="Leitura bloqueada" fechar={fecharErro}><div className="comprasErroLeitura" role="alert"><AlertTriangle size={34}/><h3>Confira a identificação do equipamento</h3><p>{erro}</p><small>O volume não foi contado. As leituras anteriores continuam salvas.</small><button type="button" className="comprasBotaoAvaria" autoFocus onClick={fecharErro}>{etapa==='SERIE'?'Ler número de série correto':'OK · Voltar à conferência'}</button>{podeTrocar&&<button type="button" className="ghost" onClick={()=>{TROCA(podeTrocar);PT(null);E('');}}>Trocar EPC manualmente</button>}</div></ModalWms>}
 </section>;
}
