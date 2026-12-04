import {SequenciaEpcsCompras} from './SequenciaEpcsCompras';
import './historicoCompras.css';
import {TrocaEpcCompra} from './TrocaEpcCompra';
import {identificadorColetorCompras} from './coletorCompras';
import {TermoRecebimentoCompras} from './TermoRecebimentoCompras';
import {RevisaoRecebimentoCompras} from './RevisaoRecebimentoCompras';
import {SomConferencia,prepararSomConferencia,tocarSomConferencia} from './sonsConferencia';
import {ProdutosConferencia} from './ProdutosConferencia';
import {useEffect,useMemo,useRef,useState} from 'react';
import {ArrowLeft,ArrowRight,CheckCircle2,PackageCheck,MoreHorizontal,History,Trash2,AlertTriangle} from 'lucide-react';
import {CampoLeitura} from '../../componentes/CampoLeitura';
import {ModalWms} from '../../componentes/ModalWms';
import {requisitarWms} from '../../servicos/api';
import {useEstadoLote} from './estadoLote';
import type {Nota,Sessao} from './EntradaCompras';
import './lotesLogistica.css';

type Candidato={id:string;codigo:number;descricao:string;referencia:string|null;restantes:number};
type Escolha={ean:string;cadastrado:boolean;candidatos:Candidato[]};
type Acao='LER'|'SELECIONAR'|'CANCELAR_ITEM'|'SALVAR'|'ENCERRAR';
const base='entrada-compras';
const limite=30;
const totais=(s:Sessao)=>s.produtos.reduce((a,p)=>({contados:a.contados+p.contados,previstos:a.previstos+p.esperado}),{contados:0,previstos:0});
const rotulo=(s:Sessao)=>'NF '+s.nota.numero+' · Filial '+s.nota.filial;
const pronta=(s:Sessao)=>s.status==='AGUARDANDO_INTEGRACAO'||(s.status==='EM_CONFERENCIA'&&s.etapa==='REVISAO');

export function EntradaComprasLote({escopo,voltar,filial}:{escopo:string;voltar:()=>void;filial:number}){
 const [termo,TERMO]=useState<string|null>(null),[opcoes,OPCOES]=useState(false),[historico,HIST]=useState(false),[eventos,EVENTOS]=useState<Record<string,any>[]>([]),[retirar,RETIRAR]=useState<{sessao:Sessao;leitura:Sessao['leituras'][number]}|null>(null);
 const [coletor]=useState(()=>identificadorColetorCompras(escopo)),[servidor,SERVIDOR]=useState<Record<string,any>|null>(null);const revisaoServidor=useRef(''),loteAtual=useRef('');const [lotesDisponiveis,LOTES]=useState<Record<string,any>[]>([]),[excluirLote,EXCLUIRLOTE]=useState<Record<string,any>|null>(null);
 const [sequenciaAberta,SA]=useState(false);
 const [seletorLote,SL]=useState(false);
 const [buscaLeitura,BL]=useState(''),[ordemLeitura,OL]=useState('REGISTRO');
 const [podeTrocar,PT]=useState<Sessao|null>(null),[troca,TROCA]=useState<Sessao|null>(null);
 const [avariada,AV]=useState(false),[revisao,RV]=useState<Sessao|null>(null);
 const [lote,setLote]=useEstadoLote<{ids:string[];conferindo:boolean;lote_id?:string}>('entrada-compras-lote',escopo,{ids:[],conferindo:false});
 const [sessoes,setSessoes]=useState<Sessao[]>([]);
 const [nota,setNota]=useState(''),[notas,setNotas]=useState<Nota[]>([]);
 const [valor,setValor]=useState(''),[busca,setBusca]=useState(''),[escolha,setEscolha]=useState<Escolha|null>(null);
 const [volume,setVolume]=useState<string|null>(null),[foco,setFoco]=useState(0),[ocupado,setOcupado]=useState(false);
 const [erro,setErro]=useState(''),[aviso,setAviso]=useState(''),[confirmando,setConfirmando]=useState(false),[resumo,setResumo]=useState<string[]>([]);
 const trava=useRef(false);
 const epcsDoLote=useMemo(()=>sessoes.flatMap(s=>s.leituras.map(l=>l.epc)),[sessoes]);
 const atual=sessoes.find(s=>s.id===volume);
 const rascunhos=sessoes.filter(s=>s.status==='EM_CONFERENCIA'&&Boolean(s.leitura));
 const termoLeitura=buscaLeitura.trim().toUpperCase();
 const leiturasVisiveis=sessoes.map(s=>({...s,leituras:s.leituras.filter(l=>!termoLeitura||String(l.numero_serie??'').toUpperCase().includes(termoLeitura)||String(l.epc??'').toUpperCase().includes(termoLeitura)).sort((a,b)=>{if(ordemLeitura==='REGISTRO')return 0;const x=String(a.epc??''),y=String(b.epc??'');if(!x||!y)return !x?(!y?0:1):-1;const c=x.localeCompare(y,'pt-BR',{numeric:true});return ordemLeitura==='EPC_DESC'?-c:c;})})).filter(s=>!termoLeitura||s.leituras.length>0);
 const totalLeituras=sessoes.reduce((n,s)=>n+s.leituras.length,0),totalVisiveis=leiturasVisiveis.reduce((n,s)=>n+s.leituras.length,0);
 const todasProntas=sessoes.length===lote.ids.length&&sessoes.length>0&&sessoes.every(s=>pronta(s)||s.status==='INTEGRADA');
 const concluido=todasProntas&&sessoes.every(s=>s.status==='INTEGRADA');
 const contagem=sessoes.reduce((ac,s)=>{const t=totais(s);return {contados:ac.contados+t.contados,previstos:ac.previstos+t.previstos};},{contados:0,previstos:0});

 function aplicarLote(r:Record<string,any>){
 if(r.sem_alteracao)return;
 if(loteAtual.current!==String(r.id))SA(false);
 revisaoServidor.current=r.versao;loteAtual.current=String(r.id);SERVIDOR(r);setLote({ids:r.ids,conferindo:r.conferindo,lote_id:String(r.id)});setSessoes(r.sessoes);
 setVolume(v=>r.sessoes.some((s:Sessao)=>s.id===v&&s.leitura)?v:r.sessoes.find((s:Sessao)=>s.status==='EM_CONFERENCIA'&&s.leitura)?.id??null);
 }
 async function atualizarLote(){const r=await requisitarWms<Record<string,any>>(base+'/lote?'+new URLSearchParams({filial:String(filial),coletor,...(loteAtual.current?{lote:loteAtual.current}:{})}));aplicarLote(r);}
 async function mudarLote(acao:string,dados:Record<string,any>={}){const r=await requisitarWms<Record<string,any>>(base+'/lote',{filial,coletor,acao,...(loteAtual.current?{lote:Number(loteAtual.current)}:{}),...dados});aplicarLote(r);}
 useEffect(()=>{
 let vivo=true,timer:ReturnType<typeof setTimeout>;
 trava.current=true;setOcupado(true);
 try{if(lote.ids.length)localStorage.setItem('hub:compras:lote-anterior:'+escopo,JSON.stringify(lote));}catch{}
 void requisitarWms<Record<string,any>>(base+'/lote',{filial,coletor,acao:'ADOTAR',ids:lote.ids,conferindo:lote.conferindo,...(lote.lote_id?{lote:Number(lote.lote_id)}:{})}).then(r=>{if(vivo)aplicarLote(r);}).catch(e=>{if(vivo)setErro(e.message);}).finally(()=>{if(vivo){trava.current=false;setOcupado(false);}});
 async function acompanhar(){try{
 if(!trava.current){const r=await requisitarWms<Record<string,any>>(base+'/lote?'+new URLSearchParams({filial:String(filial),coletor,versao:revisaoServidor.current,...(loteAtual.current?{lote:loteAtual.current}:{})}));if(vivo&&!trava.current)aplicarLote(r);}
 }catch{/* As leituras confirmadas continuam salvas no servidor. */}finally{if(vivo)timer=setTimeout(()=>void acompanhar(),3000);}}
 timer=setTimeout(()=>void acompanhar(),3000);
 return()=>{vivo=false;clearTimeout(timer);};
 },[filial,coletor]);
 async function abrirOpcoes(){OPCOES(true);try{LOTES(await requisitarWms<Record<string,any>[]>(base+'/lote/listar?filial='+filial));}catch(e){setErro((e as Error).message);}}
 async function abrirSeletorLote(){await executar(async()=>{LOTES(await requisitarWms<Record<string,any>[]>(base+'/lote/listar?filial='+filial));SL(true);});}
 async function novoLote(){await executar(async()=>{await mudarLote('NOVO');SL(false);OPCOES(false);setResumo([]);setValor('');AV(false);setAviso('Novo lote independente criado. O lote anterior continua salvo para retomar ou trabalhar em outro coletor.');voltarLeitura();});}
 async function verHistorico(antes?:string){
 if(!servidor)return;HIST(true);OPCOES(false);
 const r=await requisitarWms<Record<string,any>[]>(base+'/lote/historico?'+new URLSearchParams({filial:String(filial),lote:String(servidor.id),...(antes?{antes}:{})}));EVENTOS(v=>antes?[...v,...r]:r);
 }

 async function executar(fn:()=>Promise<void>){prepararSomConferencia();
  if(trava.current)return;
  trava.current=true;setOcupado(true);setErro('');setAviso('');
  try{await fn();}catch(e){setErro((e as Error).message);}
  finally{trava.current=false;setOcupado(false);setFoco(v=>v+1);}
 }

 function guardar(s:Sessao){
  setSessoes(anteriores=>anteriores.some(a=>a.id===s.id)?anteriores.map(a=>a.id===s.id?s:a):[...anteriores,s]);
 }

 async function adicionar(n:Nota){
  if(n.bloqueio)throw new Error(n.bloqueio);
  const duplicada=sessoes.some(s=>s.nota.numero===n.numero&&s.nota.filial===n.filial&&s.nota.serie===n.serie&&s.nota.fornecedor===n.fornecedor);
  if(duplicada){setAviso('Esta nota já está salva no lote compartilhado.');setNota('');return;}
  if(lote.ids.length>=limite)throw new Error('O lote comporta até '+limite+' notas.');
  const s=await requisitarWms<Sessao>(base,{...n,filial_estoque:filial});
  if(s.status!=='EM_CONFERENCIA')throw new Error('A nota já teve a conferência encerrada. Consulte o histórico individual.');
  await mudarLote('ADICIONAR',{entrada:Number(s.id)});setNota('');setNotas([]);setAviso(rotulo(s)+' adicionada.');
 }

 function lerNota(v:string){
  const codigo=v.replace(/\s/g,'');
  void executar(async()=>{
   setNotas([]);
   if(!/^(?:\d{1,10}|\d{44})$/.test(codigo))throw new Error('Informe o número da nota ou leia a chave de 44 dígitos.');
   const lista=await requisitarWms<Nota[]>(base+'/notas?valor='+encodeURIComponent(codigo));
   if(!lista.length)throw new Error('Nota não encontrada para conferência. Entre em contato com Compras.');
   if(lista.length===1)await adicionar(lista[0]);else setNotas(lista);
  });
 }

 async function operacao(s:Sessao,acao:Acao,v?:string,tentativas=0):Promise<Sessao>{
  const proxima=await requisitarWms<Sessao>(base+'/'+s.id+'/operar',{acao,valor:v,versao:s.versao,versao_entrada:s.versao_entrada,coletor,lote:Number(servidor?.id),avariada}).catch(async e=>{
   const atual=await requisitarWms<Sessao>(base+'/'+s.id+'?coletor='+coletor).catch(()=>null);
   if(atual)guardar(atual);
   throw e;
  });
  guardar(proxima);
  if(proxima.erro){
   if(acao==='LER'&&v&&proxima.codigo_erro==='QUANTIDADE_CONFERIDA_NOTA'&&proxima.leitura?.serie&&tentativas<lote.ids.length)return moverParaProximaNota(proxima,v,tentativas+1);
   PT(proxima.troca_epc_disponivel?proxima:null);throw new Error(rotulo(proxima)+' · '+proxima.erro);
  }
  return proxima;
 }

 async function moverParaProximaNota(anterior:Sessao,epc:string,tentativas:number):Promise<Sessao>{
  const leitura=anterior.leitura!;
  const r=await requisitarWms<{candidatos:Candidato[];cadastrado:boolean;erro?:string}>(base+'/lote/identificar',{entradas:lote.ids,ean:leitura.ean});
  const destino=r.candidatos?.find(c=>c.codigo===leitura.produto&&String(c.id)!==String(anterior.id));
  if(!destino)throw new Error(r.erro||'Não há outra nota pendente deste produto no lote. As leituras salvas foram preservadas.');
  await operacao(anterior,'CANCELAR_ITEM');
  let s=await requisitarWms<Sessao>(base+'/'+destino.id+'?coletor='+coletor);guardar(s);setVolume(s.id);
  s=await operacao(s,'LER',leitura.ean);
  if(s.etapa==='PRODUTO')s=await operacao(s,'SELECIONAR',String(leitura.produto));
  if(s.etapa==='SERIE')s=await operacao(s,'LER',String(leitura.serie).toUpperCase());
  return operacao(s,'LER',epc,tentativas);
 }

 async function iniciarVolume(c:Candidato,ean:string,cadastrado:boolean){
  const s=sessoes.find(r=>r.id===c.id);
  if(!s)throw new Error('A nota escolhida precisa ser carregada novamente.');
  setEscolha(null);setVolume(s.id);
  let p=await operacao(s,'LER',ean);
  if(p.etapa==='PRODUTO'&&!cadastrado)p=await operacao(p,'SELECIONAR',String(c.codigo));
  if(p.leitura?.produto&&p.leitura.produto!==c.codigo){
   await operacao(p,'CANCELAR_ITEM');setVolume(null);
   throw new Error('O cadastro do EAN mudou desde a escolha. Leia o código novamente.');
  }
  setValor('');
  if(!p.leitura)setVolume(null);
 }

 function lerEan(v:string){
  if(!v.trim()||rascunhos.length||sessoes.length!==lote.ids.length)return;
  void executar(async()=>{
   const ean=v.trim();
   const r=await requisitarWms<{erro?:string;cadastrado:boolean;produto_identificado?:boolean;candidatos:Candidato[]}>(base+'/lote/identificar',{entradas:lote.ids,ean}).catch(async e=>{
    for(const s of await Promise.allSettled(lote.ids.map(id=>requisitarWms<Sessao>(base+'/'+id+'?coletor='+coletor))))if(s.status==='fulfilled')guardar(s.value);
    throw e;
   });
   if(r.erro)throw new Error(r.erro);
   if((r.cadastrado||r.produto_identificado)&&r.candidatos.length)await iniciarVolume(r.candidatos[0],ean,r.cadastrado);
   else{setBusca('');setEscolha({ean,...r});}
  });
 }

 function lerVolume(v:string){
  if(!atual||!v.trim())return;
  void executar(async()=>{
   const p=await operacao(atual,'LER',atual.etapa==='SERIE'?v.trim().toUpperCase():v.trim());
   setValor('');
   if(!p.leitura){setVolume(null);AV(false);if(!p.leitura_ignorada)tocarSomConferencia(sessoes.every(n=>n.id===p.id?p.etapa==='REVISAO':pronta(n)||n.status==='INTEGRADA'));setAviso(p.aviso||'Volume salvo em '+rotulo(p)+'.');if(p.etapa==='REVISAO')RV(p);}
  });
 }

 function encerrar(){
  if(!todasProntas)return;
  setConfirmando(false);
  void executar(async()=>{
   const pendencias:string[]=[];
   for(const s of sessoes.filter(n=>n.status!=='INTEGRADA')){
    try{
     if(s.status==='AGUARDANDO_INTEGRACAO'){
      const p=await requisitarWms<Sessao>(base+'/'+s.id+'/integrar',{});
      guardar(p);
      if(p.erro)throw new Error(p.erro);
     }else{
      if((s.leituras??[]).some(l=>l.avariada&&!l.recebimento_id)){RV(s);continue;}
      const p=await operacao(s,'ENCERRAR');
      if(p.status!=='INTEGRADA')pendencias.push(rotulo(p)+' · requer revisão ou nova tentativa.');
     }
    }catch(e){pendencias.push((e as Error).message);}
   }
   setResumo(pendencias);setAviso(pendencias.length?'O lote tem notas pendentes. Revise o resultado abaixo.':'Todas as notas do lote foram integradas no Decis.');
  });
 }

 function voltarLeitura(){
  setEscolha(null);setValor('');setNota('');setFoco(v=>v+1);
 }
 const termoBusca=busca.trim().toLocaleLowerCase('pt-BR');
 const produtosEscolha=new Map<number,Candidato>();for(const c of escolha?.candidatos??[]){const atual=produtosEscolha.get(c.codigo);if(atual)atual.restantes+=c.restantes;else produtosEscolha.set(c.codigo,{...c});}
 const candidatos=[...produtosEscolha.values()].filter(c=>!termoBusca||[c.codigo,c.descricao,c.referencia].some(x=>String(x??'').toLocaleLowerCase('pt-BR').includes(termoBusca)));
 const produto=atual?.produtos.find(p=>p.codigo===atual.leitura?.produto);
 const volumeAtivo=atual?.status==='EM_CONFERENCIA'&&Boolean(atual.leitura);
 return <section className="apontamentoWizard comprasWizard logisticaLote">
  <header className="apCabecalho"><div><h1>Entrada - Compras em lote</h1><p>Leia as notas e confira os volumes em uma fila única.</p></div>
   <div className="apAcoes"><button className="ghost" disabled={ocupado} onClick={()=>void abrirSeletorLote()}>Selecionar lote</button><button className="ghost" onClick={()=>void abrirOpcoes()}><MoreHorizontal size={18}/>Opções</button></div></header>
  {servidor&&<p className="apAutomatica" role="status">Lote #{servidor.id} · Filial {filial} · Leituras salvas automaticamente no servidor.<small>{servidor.conferentes?.length?'Conferentes: '+servidor.conferentes.join(', '):'Outro conferente pode abrir esta mesma filial para trabalhar no lote.'}</small></p>}
  <ol className="apEtapas comprasEtapas" aria-label="Etapas do lote">
   {['Adicionar notas','Conferir volumes','Encerrar lote'].map((p,i)=><li key={p} className={i===(todasProntas?2:lote.conferindo?1:0)?'atual':''}><span>{i+1}</span>{p}</li>)}
  </ol>
  {aviso&&<p className="apAutomatica" role="status">{aviso}</p>}
  {!lote.conferindo&&<section className="apPainel">
   <h2>Leia a próxima nota fiscal</h2>
   <form onSubmit={e=>{e.preventDefault();lerNota(nota);}}>
    <CampoLeitura key={foco} camera autoFocus rotulo="número ou chave da nota fiscal" inputMode="numeric" maxLength={64}
     valor={nota} alterar={setNota} aoLer={lerNota} disabled={ocupado} placeholder="Número da nota ou chave de acesso"/>
    <button className="primary" type="submit" disabled={ocupado||!nota.trim()}><PackageCheck size={17}/>Adicionar nota</button>
   </form>
   {notas.length>0&&<div className="comprasLista">{notas.map(n=><button type="button" className="apEnderecoOpcao"
    key={[n.filial,n.numero,n.fornecedor,n.serie].join(':')} disabled={ocupado} onClick={()=>void executar(()=>adicionar(n))}>
    <span><strong>NF {n.numero} · {n.nome}</strong><small>Filial {n.filial} · Série {n.serie}</small></span><ArrowRight size={17}/>
   </button>)}</div>}
   <div className="apRodape"><button className="primary" disabled={ocupado||!sessoes.length||sessoes.length!==lote.ids.length}
    onClick={()=>void executar(async()=>{await mudarLote('CONFERIR',{conferindo:true});voltarLeitura();})}>Iniciar conferência <ArrowRight size={17}/></button></div>
  </section>}
  {lote.conferindo&&<section className="apPainel">
   {concluido?<><h2>Lote integrado no Decis</h2><button className="primary" onClick={()=>void executar(async()=>{await mudarLote('NOVO');setResumo([]);voltarLeitura();})}>Novo lote</button></>:
    todasProntas?<><h2>Volumes do lote conferidos</h2><p>Revise as notas e confirme o lançamento em Físico e Disponível no Decis.</p>
     <button className="primary" disabled={ocupado} onClick={()=>setConfirmando(true)}><CheckCircle2 size={18}/>Revisar encerramento</button></>:
     volumeAtivo&&atual?<><h2>{atual.etapa==='PRODUTO'?'Selecione o produto':atual.etapa==='SERIE'?'Leia o número de série':'Leia o EPC'}</h2>
      <p><strong>{rotulo(atual)}</strong>{produto&&' · '+produto.codigo+' · '+produto.descricao}</p>
      {atual.etapa==='PRODUTO'?<div className="comprasLista">{atual.produtos.filter(p=>p.contados<p.esperado).map(p=><button key={p.codigo} className="apEnderecoOpcao" disabled={ocupado}
       onClick={()=>void executar(async()=>{await operacao(atual,'SELECIONAR',String(p.codigo));})}>{p.codigo} · {p.descricao}</button>)}</div>:
       <form onSubmit={e=>{e.preventDefault();lerVolume(valor);}}>
        <CampoLeitura key={atual.etapa+foco} camera autoFocus tipoLeitura={atual.etapa==='EPC'?'EPC':'CODIGO'}
         inputMode={atual.etapa==='SERIE'?'text':'numeric'} rotulo={atual.etapa==='SERIE'?'número de série':'EPC'}
         valor={valor} alterar={v=>setValor(atual.etapa==='SERIE'?v.toUpperCase():v)} aoLer={lerVolume} disabled={ocupado}/>
        <button className={avariada||atual?.leitura?.avariada?"comprasBotaoAvaria":"primary"} disabled={ocupado||!valor.trim()}>Confirmar leitura <ArrowRight size={17}/></button>
       </form>}
      <button className="ghost" disabled={ocupado} onClick={()=>void executar(async()=>{AV(false);await operacao(atual,'CANCELAR_ITEM');setVolume(null);setValor('');})}>Cancelar leitura deste volume</button>
     </>:rascunhos.length?<><h2>Retome a leitura em andamento</h2><div className="comprasLista">
      {rascunhos.map(s=><button key={s.id} className="apEnderecoOpcao" onClick={()=>{setVolume(s.id);setValor('');}}>{rotulo(s)} · {s.etapa}<ArrowRight size={17}/></button>)}
     </div></>:<><label className={'comprasModoAvaria'+(avariada?' ativo':'')}><input type="checkbox" checked={avariada} onChange={e=>AV(e.target.checked)}/>Próximo equipamento está avariado</label><h2>Leia o EAN do próximo volume</h2>
      <form onSubmit={e=>{e.preventDefault();lerEan(valor);}}>
       <CampoLeitura key={foco} camera autoFocus inputMode="numeric" rotulo="EAN" valor={valor} alterar={setValor} aoLer={lerEan}
        disabled={ocupado||sessoes.length!==lote.ids.length} placeholder="Leia o código de barras do produto"/>
       <button className={avariada||atual?.leitura?.avariada?"comprasBotaoAvaria":"primary"} disabled={ocupado||!valor.trim()}>Identificar volume <ArrowRight size={17}/></button>
      </form></>}
   {resumo.length>0&&<ul>{resumo.map((p,i)=><li key={i}>{p}</li>)}</ul>}
  </section>}
  <section className="apPainel comprasItens"><h2>{sessoes.length} {sessoes.length===1?'nota':'notas'} no lote</h2>
   {lote.conferindo&&<div className="comprasProgresso"><strong>{contagem.contados} de {contagem.previstos} volumes</strong>
    <progress max={Math.max(1,contagem.previstos)} value={contagem.contados} aria-label="Volumes conferidos do lote"/></div>}
   {servidor&&<SequenciaEpcsCompras key={String(servidor.id)} lote={String(servidor.id)} epcs={epcsDoLote} conferidos={contagem.contados} previstos={contagem.previstos} aberto={sequenciaAberta} alterarAberto={SA}/>}
   {sessoes.map(s=>{const t=totais(s);return <article key={s.id}>
    <span><strong>{rotulo(s)} · {s.nota.nome}</strong><small>{s.status==='INTEGRADA'?'Integrada'+(s.retorno_decis?' · Romaneio '+s.retorno_decis.romaneio:''):
     s.status==='AGUARDANDO_INTEGRACAO'?'Aguardando lançamento':s.etapa==='REVISAO'?'Pronta para encerrar':s.etapa==='EAN'?'Em conferência':'Leitura em andamento'}</small></span>
    <b>{t.contados}/{t.previstos}</b>
   </article>;})}
  </section>
  {seletorLote&&<ModalWms titulo={'Selecionar lote · Filial '+filial} fechar={()=>SL(false)}><div className="comprasRevisao comprasHistorico"><p>Escolha o lote para continuar. Cada lote mantém suas notas e leituras salvas; dois conferentes podem trabalhar no mesmo lote ou em lotes diferentes.</p><button type="button" className="primary" disabled={ocupado} onClick={()=>void novoLote()}>Novo lote independente</button>{lotesDisponiveis.filter(l=>l.status==='ABERTO').map(l=><article key={l.id}><strong>Lote #{l.id}{String(l.id)===String(servidor?.id)?' · Atual':''}</strong><p>{l.notas} notas · {l.volumes} volumes salvos</p><small>{l.documentos.map((n:Record<string,any>)=>'NF '+n.numero+' · '+n.fornecedor).join(' / ')||'Sem notas adicionadas'}</small><button type="button" className="ghost" disabled={ocupado} onClick={()=>void executar(async()=>{const r=await requisitarWms<Record<string,any>>(base+'/lote?'+new URLSearchParams({filial:String(filial),coletor,lote:String(l.id)}));aplicarLote(r);SL(false);setValor('');AV(false);setResumo([]);})}>{String(l.id)===String(servidor?.id)?'Continuar neste lote':'Retomar lote #'+l.id}</button></article>)}</div></ModalWms>}
  {opcoes&&<ModalWms titulo={'Opções · Lote '+(servidor?.id??'da filial '+filial)} fechar={()=>OPCOES(false)}><div className="comprasRevisao">
   <p>O lote e cada volume concluído ficam salvos automaticamente. Para trabalhar em dupla, selecione o mesmo lote no outro coletor. Lotes diferentes podem ficar abertos ao mesmo tempo.</p>
   <button className="ghost" onClick={()=>void executar(()=>verHistorico())}><History size={17}/>Ver leituras e histórico ({contagem.contados})</button>
   {!concluido&&<button className="ghost" disabled={ocupado} onClick={()=>void executar(async()=>{await mudarLote('CONFERIR',{conferindo:false});OPCOES(false);voltarLeitura();})}>Adicionar notas / revisar notas do lote</button>}
   {sessoes.filter(s=>s.status==='EM_CONFERENCIA'&&!s.leitura).map(s=><button className="ghost" key={s.id} onClick={()=>{RV(s);OPCOES(false);}}>Finalizar / divergências · {rotulo(s)}</button>)}
   {!lote.conferindo&&sessoes.map(s=><button key={'retirar'+s.id} className="ghost" disabled={ocupado} onClick={()=>void executar(async()=>{await mudarLote('REMOVER',{entrada:Number(s.id)});})}>Retirar {rotulo(s)} do lote · preserva os bipes</button>)}
   {sessoes.flatMap(s=>(s.recebimentos??[]).filter(r=>r.divergencias?.length||r.avarias?.length).map(r=><button className="ghost" key={r.id} onClick={()=>{TERMO(String(r.id));OPCOES(false);}}>Imprimir termo · {rotulo(s)} · recebimento {r.id}</button>))}
   <button type="button" className="ghost" disabled={ocupado} onClick={()=>void novoLote()}>Novo lote independente</button><h3>Lotes da filial {filial}</h3>{lotesDisponiveis.map(l=><article key={l.id}><strong>Lote #{l.id} · {l.notas} notas · {l.volumes} volumes salvos</strong><small>{l.documentos.map((n:Record<string,any>)=>'NF '+n.numero+' · '+n.fornecedor).join(' / ')}</small>{l.status==='ABERTO'&&String(l.id)!==String(servidor?.id)&&<button className="ghost" onClick={()=>void executar(async()=>{const r=await requisitarWms<Record<string,any>>(base+'/lote?'+new URLSearchParams({filial:String(filial),coletor,lote:String(l.id)}));aplicarLote(r);OPCOES(false);})}>Abrir este lote</button>}{l.status==='ABERTO'&&Number(l.volumes)===0&&!l.rascunhos&&<button className="comprasBotaoAvaria" onClick={()=>EXCLUIRLOTE(l)}>Excluir lote sem bipes</button>}</article>)}
   <ProdutosConferencia codigos={sessoes.flatMap(s=>s.produtos.map(p=>p.codigo))}/><SomConferencia/>
   <button className="ghost" disabled={ocupado} onClick={voltar}><ArrowLeft size={17}/>Conferência individual</button>
  </div></ModalWms>}
  {excluirLote&&<ModalWms titulo="Excluir lote de teste" fechar={()=>EXCLUIRLOTE(null)}><div className="comprasRevisao"><p className="wmsErro">Excluir o lote #{excluirLote.id}, que não tem volumes bipados?</p><p>{excluirLote.documentos.map((n:Record<string,any>)=>'NF '+n.numero+' · '+n.fornecedor).join(' / ')}</p><button className="comprasBotaoAvaria" disabled={ocupado} onClick={()=>void executar(async()=>{await mudarLote('EXCLUIR',{lote:Number(excluirLote.id)});EXCLUIRLOTE(null);OPCOES(false);setAviso('Lote sem bipes excluído. As notas continuam disponíveis para conferência.');})}>Confirmar exclusão do lote</button></div></ModalWms>}
  {historico&&<ModalWms titulo={'Leituras e histórico · Lote '+(servidor?.id??'')} fechar={()=>HIST(false)}><div className="comprasRevisao comprasHistorico"><p>Cada registro abaixo já está salvo. Retirar uma leitura libera o volume para conferir novamente e registra a correção no histórico.</p>
   <button type="button" className="ghost" onClick={()=>{HIST(false);SA(true);}}>Conferir sequência de EPCs</button>
   <div className="comprasHistoricoFiltros"><label>Buscar série ou EPC<input type="search" aria-label="Número de série ou EPC" autoCapitalize="characters" autoCorrect="off" spellCheck={false} value={buscaLeitura} placeholder="Digite ou bipe parte do código" onChange={e=>BL(e.target.value.toUpperCase())} onKeyDown={e=>{if(e.key==='Enter')e.preventDefault();}}/></label><label>Ordenar leituras<select aria-label="Ordenar leituras" value={ordemLeitura} onChange={e=>OL(e.target.value)}><option value="REGISTRO">Ordem de registro</option><option value="EPC_ASC">EPC crescente</option><option value="EPC_DESC">EPC decrescente</option></select></label><div className="comprasHistoricoContador" role="status">{totalVisiveis} de {totalLeituras} leituras{buscaLeitura&&<button type="button" className="ghost" onClick={()=>BL('')}>Limpar busca</button>}</div>{termoLeitura&&!totalVisiveis&&<p>Nenhuma leitura encontrada para esta série ou EPC neste lote.</p>}
   </div>
   {leiturasVisiveis.map(s=><section className="comprasHistoricoNota" key={s.id}><h3>{rotulo(s)} · {s.nota.nome}</h3>{!s.leituras.length&&<p>Nenhum volume salvo nesta nota.</p>}{s.leituras.map(l=><article key={l.id}><strong>{l.produto} · {s.produtos.find(p=>p.codigo===l.produto)?.descricao}</strong><span>Série: <b>{l.numero_serie||'Sem série'}</b></span><span>EPC: {l.epc}</span><small>EAN {l.ean} · {l.usuario||'Operador registrado'} · {new Date(l.criado_em).toLocaleString('pt-BR')}{l.avariada?' · AVARIADO':''}</small>{s.status==='EM_CONFERENCIA'&&!l.recebimento_id&&<button className="comprasBotaoAvaria" onClick={()=>RETIRAR({sessao:s,leitura:l})}><Trash2 size={16}/>Retirar leitura para refazer</button>}</article>)}</section>)}
   <h3>Histórico das ações</h3>{eventos.map(e=><article key={e.id}><strong>NF {e.numero} · {e.evento.replace(/_/g,' ')}</strong><p>{e.detalhe}</p><small>{e.usuario} · {new Date(e.criado_em).toLocaleString('pt-BR')}</small></article>)}{eventos.length>0&&eventos.length%100===0&&<button className="ghost" disabled={ocupado} onClick={()=>void executar(()=>verHistorico(String(eventos[eventos.length-1].id)))}>Carregar mais histórico</button>}
  </div></ModalWms>}
  {retirar&&<ModalWms titulo="Confirmar retirada da leitura" fechar={()=>RETIRAR(null)}><div className="comprasRevisao"><p className="wmsErro">Retirar o volume da contagem para bipar novamente?</p><strong>{rotulo(retirar.sessao)} · Produto {retirar.leitura.produto}</strong><p>Série {retirar.leitura.numero_serie||'Sem série'} · EPC {retirar.leitura.epc}</p><small>A retirada fica registrada com seu usuário, data e hora. Nenhum estoque será movimentado.</small><button className="comprasBotaoAvaria" disabled={ocupado} onClick={()=>void executar(async()=>{const r=await requisitarWms<Sessao>(base+'/'+retirar.sessao.id+'/retirar-leitura',{leitura:Number(retirar.leitura.id),coletor});guardar(r);RETIRAR(null);await atualizarLote();await verHistorico();setAviso('Leitura retirada e registrada no histórico. Pode bipar o volume novamente.');})}>Confirmar retirada</button></div></ModalWms>}
  {termo&&<TermoRecebimentoCompras recebimento={termo} fechar={()=>TERMO(null)}/>}
  {revisao&&<RevisaoRecebimentoCompras sessao={revisao} fechar={()=>RV(null)} confirmar={async dados=>{await executar(async()=>{const p=await requisitarWms<Sessao>(base+'/'+revisao.id+'/operar',{acao:'ENCERRAR',versao:revisao.versao,versao_entrada:revisao.versao_entrada,coletor,lote:Number(servidor?.id),...dados});guardar(p);RV(null);if(p.erro)setErro(p.erro);else if(p.recebimentos[0]&&(p.recebimentos[0].divergencias?.length||p.recebimentos[0].avarias?.length))TERMO(String(p.recebimentos[0].id));});}}/>}
  {escolha&&<ModalWms titulo="Selecione o produto para conferir" fechar={voltarLeitura}>
   {!escolha.cadastrado&&<label className="comprasCampo">Buscar produto<input autoFocus value={busca} onChange={e=>setBusca(e.target.value)} placeholder="Descrição, SKU ou referência"/></label>}
   <div className="comprasLista">{candidatos.map(c=>{const s=sessoes.find(n=>n.id===c.id);return <button key={c.id+':'+c.codigo} className="apEnderecoOpcao"
    disabled={ocupado} onClick={()=>void executar(()=>iniciarVolume(c,escolha.ean,escolha.cadastrado))}>
    <span><strong>{c.codigo} · {c.descricao}</strong><small>{c.restantes} {c.restantes===1?'volume pendente':'volumes pendentes'} no lote · {s&&'Próxima: '+rotulo(s)}</small></span><ArrowRight size={17}/>
   </button>;})}{!candidatos.length&&<p>Nenhum produto pendente neste filtro.</p>}</div>
  </ModalWms>}
  {confirmando&&<ModalWms titulo="Encerrar conferência em lote" fechar={()=>setConfirmando(false)}>
   <p>Confirme o lançamento das {sessoes.filter(s=>s.status!=='INTEGRADA').length} notas pendentes no Decis.</p>
   <button className="primary loteConfirmar" onClick={encerrar}><CheckCircle2 size={18}/>Confirmar encerramento e entrada</button>
  </ModalWms>}
  {troca&&<TrocaEpcCompra sessao={troca} coletor={coletor} fechar={()=>TROCA(null)} concluir={async(atual,epc)=>{TROCA(null);await executar(async()=>{const r=await operacao(atual,'LER',epc);setValor('');setVolume(r.leitura?r.id:null);if(!r.leitura){AV(false);tocarSomConferencia(sessoes.every(n=>n.id===r.id?r.etapa==='REVISAO':pronta(n)||n.status==='INTEGRADA'));setAviso('EPC atualizado e volume conferido em '+rotulo(r)+'.');if(r.etapa==='REVISAO')RV(r);}});}}/>}
  {erro&&<ModalWms titulo="Leitura bloqueada" fechar={()=>{setErro('');PT(null);voltarLeitura();}}><div className="comprasErroLeitura" role="alert"><AlertTriangle size={34}/><h3>Confira a identificação do equipamento</h3><p>{erro}</p><small>O volume não foi contado. As leituras anteriores continuam salvas.</small><button type="button" className="comprasBotaoAvaria" autoFocus onClick={()=>{setErro('');PT(null);voltarLeitura();}}>{atual?.etapa==='SERIE'?'Ler número de série correto':'OK · Voltar à conferência'}</button>{podeTrocar&&<button type="button" className="ghost" onClick={()=>{TROCA(podeTrocar);PT(null);setErro('');}}>Trocar EPC manualmente</button>}</div></ModalWms>}
 </section>;
}
