import {DescricaoLocalizacao,descricaoEndereco} from '../../componentes/DescricaoLocalizacao';
import {useRef,useState} from 'react';
import {ArrowLeft,ArrowRight,CheckCircle2,MapPin,ScanLine,Trash2} from 'lucide-react';
import {CampoLeitura} from '../../componentes/CampoLeitura';
import {ModalWms} from '../../componentes/ModalWms';
import {requisitarWms} from '../../servicos/api';
import {criarChaveOperacao} from '../../servicos/chaveOperacao';
import {IdentificacaoProdutos} from './IdentificacaoProdutos';
import {useEstadoLote} from './estadoLote';
import type {Posicao,Unidade} from './EnderecamentoProduto';
import './apontamentoWizard.css';
import './entradaCompras.css';
import './lotesLogistica.css';

type Item={unidade:Unidade;chave:string;status:'PENDENTE'|'REGISTRADO'|'JA_NO_LOCAL'|'ERRO';erro?:string};
type Lote={itens:Item[];destino:Posicao|null};
const vazio:Lote={itens:[],destino:null};
const caminho='enderecamento';
const limite=50;

export function EnderecamentoLote({escopo,voltar}:{escopo:string;voltar:()=>void}){
 const [lote,alterarLote]=useEstadoLote<Lote>('enderecamento-lote',escopo,vazio);
 const [destinar,setDestinar]=useState(false),[barracao,setBarracao]=useState(''),[valor,setValor]=useState('');
 const [conferir,setConferir]=useState(false),[vincular,setVincular]=useState(''),[ocupado,setOcupado]=useState(false);
 const [erro,setErro]=useState(''),[aviso,setAviso]=useState(''),[foco,setFoco]=useState(0);
 const trava=useRef(false);
 const primeiro=lote.itens[0]?.unidade;
 const pendentes=lote.itens.filter(x=>x.status==='PENDENTE'||x.status==='ERRO');
 const finalizado=lote.itens.length>0&&pendentes.length===0;
 const locais=pendentes[0]?.unidade.locais.filter(l=>pendentes.every(({unidade:u})=>
   u.locais.some(x=>x.barracao===l.barracao)&&(l.tem_posicoes||Boolean(u.origem.barracao&&u.origem.barracao!==l.barracao))))??[];
 const destinoSemPosicao=locais.some(l=>l.barracao===barracao&&!l.tem_posicoes);

 async function executar(fn:()=>Promise<void>){
  if(trava.current)return;
  trava.current=true;setOcupado(true);setErro('');setAviso('');
  try{await fn();}catch(e){setErro((e as Error).message);}
  finally{trava.current=false;setOcupado(false);setFoco(v=>v+1);}
 }

 function lerEpc(v:string){
  const epc=v.trim();
  if(!epc)return;
  void executar(async()=>{
   if(lote.itens.some(i=>i.unidade.epc===epc))throw new Error('Este EPC já está no lote.');
   if(lote.itens.length>=limite)throw new Error('O lote comporta até '+limite+' EPCs.');
   const u=await requisitarWms<Unidade|{encontrado:false}>(caminho+'/consultar',{epc});
   if(!u.encontrado){setVincular(epc);return;}
   if(primeiro&&u.filial!==primeiro.filial)throw new Error('Este lote pertence à filial '+primeiro.filial+'. Enderece o EPC da filial '+u.filial+' em outro lote.');
   if(!u.locais.length)throw new Error('Nenhum barracão de destino está disponível para esta unidade.');
   const candidatos=lote.itens.length?locais.filter(l=>u.locais.some(x=>x.barracao===l.barracao)):u.locais;
   if(!candidatos.length)throw new Error('Este EPC não compartilha um barracão de destino com as demais unidades do lote.');
   alterarLote(l=>({...l,itens:[...l.itens,{unidade:u,chave:criarChaveOperacao(),status:'PENDENTE'}]}));
   setValor('');setAviso('EPC adicionado · '+u.produto.codigo+' · '+u.produto.descricao);
  });
 }

 function escolherDestino(){
  const comum=pendentes[0]?.unidade.origem.barracao;
  const preselecionado=comum&&pendentes.every(i=>i.unidade.origem.barracao===comum)&&locais.some(l=>l.barracao===comum)?comum:'';
  setBarracao(preselecionado||(locais.length===1?locais[0].barracao:''));setDestinar(true);setValor('');setFoco(v=>v+1);
 }

 function prepararPosicao(destino:Posicao){
  alterarLote(l=>({...l,destino,itens:l.itens.map(i=>i.status==='ERRO'||i.status==='PENDENTE'
   ?{...i,erro:undefined,status:'PENDENTE',chave:criarChaveOperacao()}:i)}));
  setValor('');setConferir(true);
 }

 function lerPosicao(v:string){
  if(!primeiro||!barracao||!v.trim())return;
  void executar(async()=>{
   const destino=await requisitarWms<Posicao>(caminho+'/localizacao?'+new URLSearchParams({filial:primeiro.filial,barracao,localizacao:v.trim()}));
   prepararPosicao(destino);
  });
 }

 function aplicar(){
  const destino=lote.destino;
  if(!destino||!pendentes.length)return;
  setConferir(false);
  void executar(async()=>{
   for(const item of pendentes){
    const u=item.unidade;
    const atualizar=(status:Item['status'],falha?:string)=>alterarLote(l=>({...l,itens:l.itens.map(x=>
     x.unidade.epc===u.epc?{...x,status,erro:falha}:x)}));
    if(destino.barracao===u.origem.barracao&&destino.localizacao===u.origem.localizacao){atualizar('JA_NO_LOCAL');continue;}
    try{
     await requisitarWms(caminho+'/confirmar',{epc:u.epc,
      ...(destino.id?{destino_id:destino.id}:{barracao_sem_posicao:destino.barracao}),
      origem:u.origem.versao,trocar_barracao:Boolean(u.origem.barracao&&u.origem.barracao!==destino.barracao),chave:item.chave});
     atualizar('REGISTRADO');
    }catch(e){atualizar('ERRO',(e as Error).message);}
   }
   setAviso('Confira o resultado por EPC abaixo.');
  });
 }

 function atualizarEpc(epc:string){
  void executar(async()=>{
   const u=await requisitarWms<Unidade|{encontrado:false}>(caminho+'/consultar',{epc});
   if(!u.encontrado)throw new Error('A identificação deste EPC precisa ser completada novamente.');
   if(u.filial!==primeiro?.filial)throw new Error('A unidade mudou de filial. Retire este EPC do lote e confira a nova origem.');
   alterarLote(l=>({...l,itens:l.itens.map(i=>i.unidade.epc===epc?{...i,unidade:u,erro:undefined,status:'PENDENTE'}:i)}));
   setAviso('Origem atualizada para o EPC '+epc+'.');
  });
 }

 const transferencias=pendentes.filter(i=>i.unidade.origem.barracao&&i.unidade.origem.barracao!==lote.destino?.barracao).length;
 const descricaoDestino=lote.destino&&(lote.destino.localizacao??'Sem posição')+' · Filial '+lote.destino.filial+' · Barracão '+lote.destino.barracao;
 const mostrarDestino=destinar||Boolean(lote.destino);
 return <section className="apontamentoWizard comprasWizard logisticaLote">
  <header className="apCabecalho"><div><h1>Endereçamento em lote</h1><p>Bipe os produtos e aplique um destino à fila.</p></div>
   <div className="apAcoes"><button type="button" className="ghost" disabled={ocupado} onClick={voltar}><ArrowLeft size={17}/>Endereçamento individual</button></div></header>
  <ol className="apEtapas comprasEtapas" aria-label="Etapas do lote">{['Bipar EPCs','Definir destino','Confirmar'].map((p,i)=>
   <li key={p} className={i===(lote.destino?2:mostrarDestino?1:0)?'atual':''}><span>{i+1}</span>{p}</li>)}</ol>
  {aviso&&<p className="apAutomatica" role="status">{aviso}</p>}
  {vincular?<section className="apPainel"><h2>Vincule o EPC para incluir o produto</h2>
   <button className="ghost" disabled={ocupado} onClick={()=>{setVincular('');setValor('');setFoco(v=>v+1);}}>Voltar à fila</button>
   <IdentificacaoProdutos incorporado epcInicial={vincular} aoConcluir={()=>{const epc=vincular;setVincular('');lerEpc(epc);}}/>
  </section>:!mostrarDestino?<section className="apPainel"><h2>Leia o próximo EPC</h2>
   <form onSubmit={e=>{e.preventDefault();lerEpc(valor);}}>
    <CampoLeitura key={foco} autoFocus camera tipoLeitura="EPC" inputMode="numeric" rotulo="EPC"
     valor={valor} alterar={setValor} aoLer={lerEpc} disabled={ocupado} placeholder="Leia a etiqueta EPC"/>
    <button className="primary" type="submit" disabled={ocupado||!valor.trim()}><ScanLine size={18}/>{ocupado?'Consultando EPC…':'Adicionar à fila'}</button>
   </form>
   <div className="apRodape"><button className="primary" disabled={ocupado||!pendentes.length} onClick={escolherDestino}>Definir destino do lote <ArrowRight size={17}/></button></div>
  </section>:<section className="apPainel">
   {finalizado?<><h2>Lote concluído</h2><p>{lote.itens.filter(i=>i.status==='REGISTRADO').length} endereços registrados.</p>
    <button className="primary" onClick={()=>{alterarLote(vazio);setDestinar(false);setBarracao('');setAviso('');setFoco(v=>v+1);}}>Novo lote</button></>:
    lote.destino?<><h2>{descricaoDestino}</h2><DescricaoLocalizacao codigo={lote.destino.localizacao} endereco={lote.destino}/>
     <button className="primary" disabled={ocupado} onClick={()=>setConferir(true)}><CheckCircle2 size={17}/>{ocupado?'Confirmando unidades…':'Revisar e confirmar pendentes'}</button>
     <button className="ghost" disabled={ocupado} onClick={()=>{alterarLote(l=>({...l,destino:null}));escolherDestino();}}>Escolher outro destino</button></>:
     <><h2>Destine o lote · Filial {primeiro?.filial}</h2>
      {locais.length?<label className="comprasCampo">Barracão de destino
       <select value={barracao} disabled={ocupado} onChange={e=>{setBarracao(e.target.value);setValor('');setFoco(v=>v+1);}}>
        <option value="">Selecione</option>{locais.map(l=><option key={l.barracao} value={l.barracao}>{l.nome}</option>)}
       </select></label>:<p>Separe a fila em lotes que compartilhem um destino autorizado.</p>}
      {destinoSemPosicao&&primeiro?<button className="primary" disabled={ocupado} onClick={()=>prepararPosicao({id:null,localizacao:null,filial:primeiro.filial,barracao})}>Revisar transferência sem posição</button>:
       <form onSubmit={e=>{e.preventDefault();lerPosicao(valor);}}>
        <CampoLeitura key={foco} autoFocus={Boolean(barracao)} camera rotulo="localização de destino" valor={valor} alterar={setValor}
         aoLer={lerPosicao} disabled={ocupado||!barracao} placeholder="Leia o código da posição"/>
        <button className="primary" disabled={ocupado||!barracao||!valor.trim()}><MapPin size={17}/>Revisar destino</button>
       </form>}
      <button className="ghost" disabled={ocupado} onClick={()=>{setDestinar(false);setValor('');setFoco(v=>v+1);}}>Voltar à fila de EPCs</button></>}
  </section>}
  <section className="apPainel comprasItens"><h2>{lote.itens.length} {lote.itens.length===1?'unidade':'unidades'} na fila</h2>
   {lote.itens.map(i=><article key={i.unidade.epc}><span><strong>{i.unidade.produto.codigo} · {i.unidade.produto.descricao}</strong>
    <small>{i.unidade.epc}{i.unidade.numero_serie?' · '+i.unidade.numero_serie:''}</small>
    <small>Origem · {i.unidade.origem.localizacao??'Sem posição'}{i.unidade.origem.barracao?' · Barracão '+i.unidade.origem.barracao:''}<DescricaoLocalizacao codigo={i.unidade.origem.localizacao}/></small>
    <small>{i.status==='REGISTRADO'?'Registrado':i.status==='JA_NO_LOCAL'?'Já estava no destino':i.status==='ERRO'?i.erro:'Pendente'}</small></span>
    {i.status==='ERRO'&&<button className="ghost" disabled={ocupado} onClick={()=>atualizarEpc(i.unidade.epc)}>Atualizar origem</button>}
    {(i.status==='PENDENTE'||i.status==='ERRO')&&<button className="ghost loteRemover" aria-label={'Retirar EPC '+i.unidade.epc+' do lote'} disabled={ocupado}
     onClick={()=>alterarLote(l=>({...l,itens:l.itens.filter(x=>x.unidade.epc!==i.unidade.epc),destino:l.itens.length===1?null:l.destino}))}><Trash2 size={16}/></button>}
   </article>)}
  </section>
  {conferir&&lote.destino&&<ModalWms titulo="Confirmar endereçamento em lote" fechar={()=>setConferir(false)}>
   <p><strong>{descricaoDestino}</strong><DescricaoLocalizacao codigo={lote.destino.localizacao} endereco={lote.destino}/></p><p>{pendentes.length} unidades pendentes{transferencias>0?' · '+transferencias+' com troca de barracão':''}.</p>
   <button type="button" className="primary loteConfirmar" onClick={aplicar}><CheckCircle2 size={18}/>Confirmar lote</button>
  </ModalWms>}
  {erro&&<ModalWms titulo="Atenção" fechar={()=>{setErro('');setValor('');setFoco(v=>v+1);}}>
   <p className="wmsErro" role="alert">{erro}</p><button className="primary loteConfirmar" onClick={()=>{setErro('');setValor('');setFoco(v=>v+1);}}>OK</button>
  </ModalWms>}
 </section>;
}
