import {validarLeituraIdentificacao,type RegrasLeitura,type TipoLeituraIdentificacao} from '../../../../backend/src/modulos/logistica/validacaoLeitura';
import {criarChaveOperacao} from '../../servicos/chaveOperacao';
import {useEffect,useRef,useState} from 'react';
import {Barcode,CheckCircle2,ChevronRight,History,Search,ScanLine,RefreshCw,AlertCircle} from 'lucide-react';
import {CampoLeitura} from '../../componentes/CampoLeitura';
import {ModalWms} from '../../componentes/ModalWms';
import {ExportarExcel} from '../../componentes/ExportarExcel';
import {requisitarWms,RegistroGenerico as Linha} from '../../servicos/api';
import './identificacao.css';
type Etapa='EPC'|'SERIE'|'EAN'|'PRODUTO'|'SALVANDO'|'RESULTADO';
type Dados={epc:string;numero_serie:string|null;sem_serie:boolean;ean:string;produto:Linha|null};
const limpo:Dados={epc:'',numero_serie:null,sem_serie:false,ean:'',produto:null};
export function IdentificacaoProdutos({epcInicial,aoConcluir,incorporado=false}:{epcInicial?:string;aoConcluir?:(dados:Linha)=>void;incorporado?:boolean}={}){
 const [etapa,S]=useState<Etapa>('EPC'),[dados,D]=useState<Dados>(limpo),[leitura,L]=useState(''),[ocupado,O]=useState(false),[erro,E]=useState(''),[aviso,A]=useState(''),[resultado,R]=useState<Linha|null>(null),[nova,N]=useState(0),[historico,H]=useState(false),[linhas,HLS]=useState<Linha[]>([]),[pagina,P]=useState(0),[filtro,F]=useState(''),[busca,B]=useState(''),[versao,V]=useState(0),[chave,K]=useState(()=>criarChaveOperacao());
 const [produtoModal,PM]=useState(false),[termo,T]=useState(''),[termoAplicado,TA]=useState(''),[produtos,PS]=useState<Linha[]>([]),[paginaProduto,PP]=useState(0),[buscando,BU]=useState(false),[erroProduto,EP]=useState('');
 const [trocaEpc,TE]=useState<Linha|null>(null);
 const trava=useRef(false),inicialLido=useRef(false);
 const [operadorConfigurado,OC]=useState(false);

 const [regras,RG]=useState<RegrasLeitura|null>(null);
 useEffect(()=>{if(epcInicial&&operadorConfigurado&&regras&&!inicialLido.current){inicialLido.current=true;void ler(epcInicial);}},[epcInicial,operadorConfigurado,regras]);
 useEffect(()=>{let vivo=true;requisitarWms<Linha>('identificacao/regras').then(r=>{if(vivo){RG(r.regras);OC(Boolean(r.operador?.configurado));if(!r.operador?.configurado)E('Informe o código pessoal do usuário no Decis em Configurações → Usuários para liberar o vínculo.');}}).catch(e=>{if(vivo)E(e.message);});return()=>{vivo=false;};},[]);
 function eanValido(p:Linha|null){return regras?(p?.eans??[]).find((ean:string)=>!validarLeituraIdentificacao('EAN',ean,regras))??'':'';}

 useEffect(()=>{if(!historico)return;let vivo=true;requisitarWms(`identificacao/historico?${new URLSearchParams({busca:filtro,pagina:String(pagina)})}`).then(r=>{if(vivo)HLS(r);}).catch(e=>{if(vivo)E(e.message);});return()=>{vivo=false;};},[historico,pagina,filtro,versao]);
 useEffect(()=>{if(!produtoModal||!termoAplicado){PS([]);return;}let vivo=true;BU(true);EP('');requisitarWms(`identificacao/produtos?${new URLSearchParams({busca:termoAplicado,pagina:String(paginaProduto)})}`).then(r=>{if(vivo)PS(r);}).catch(e=>{if(vivo)EP(e.message);}).finally(()=>{if(vivo)BU(false);});return()=>{vivo=false;};},[produtoModal,termoAplicado,paginaProduto]);
 function reiniciar(){if(trava.current)return;RG(null);requisitarWms<Linha>('identificacao/regras').then(r=>{RG(r.regras);OC(Boolean(r.operador?.configurado));if(!r.operador?.configurado)E('O código pessoal do usuário Decis ainda não foi informado em Configurações → Usuários.');}).catch(e=>E(e.message));TE(null);S('EPC');D(limpo);L('');E('');A('');R(null);PM(false);K(criarChaveOperacao());N(v=>v+1);}
 function avancar(et:Etapa,d:Dados,mensagem=''){D(d);S(et);L('');A(mensagem);N(v=>v+1);}
 async function salvar(d:Dados,epcAnterior?:string){if(!d.produto)throw new Error('Selecione o produto antes de salvar.');D(d);S('SALVANDO');L('');try{const r=await requisitarWms<Linha>('identificacao',{epc:d.epc,numero_serie:d.numero_serie,sem_serie:d.sem_serie,ean:d.ean,codigo_produto:String(d.produto.codigo),chave,...(epcAnterior?{epc_anterior_confirmado:epcAnterior}:{})});if(r.status==='CONFIRMAR_TROCA_EPC'){TE(r);S('SERIE');return;}TE(null);R(r);S('RESULTADO');V(v=>v+1);if(r.status==='INTEGRADO')aoConcluir?.(r);}catch(e){R({status:'ERRO',erro:(e as Error).message});S('RESULTADO');throw e;}}
 async function resolverProduto(d:Dados,existente?:Linha){
  if(!d.produto)throw new Error('Selecione o produto antes de continuar.');
  const semSerie=d.produto.exige_serie===false;
  const identificado={...d,numero_serie:semSerie?null:d.numero_serie,sem_serie:semSerie};
  if(!identificado.ean&&!(semSerie&&existente?.existe)){avancar('EAN',identificado,'Leia o EAN deste produto.');return;}
  if(!semSerie&&!identificado.numero_serie){avancar('SERIE',identificado,'Leia a série obrigatória deste produto.');return;}
  if(identificado.numero_serie&&regras){
   const erroSerie=validarLeituraIdentificacao('SERIE',identificado.numero_serie,regras);
   if(erroSerie)throw new Error('A série cadastrada precisa ser conferida antes de confirmar o EPC.');
  }
  if(existente?.existe&&(semSerie||!(existente.complementar_hub||existente.complementar_movimento||existente.cadastro_serie_pendente||existente.complementar_referencia))){
   D(identificado);R({status:'EXISTENTE',produto:d.produto,mensagem:'Este EPC já possui a identificação exigida.'});
   S('RESULTADO');L('');aoConcluir?.(identificado);return;
  }
  await salvar(identificado);
 }

 async function ler(valor:string){const v=valor.trim();if(!v||trava.current)return;if(!operadorConfigurado){E('Cadastre primeiro o código pessoal do usuário Decis em Configurações → Usuários.');return;}if(!regras){E('Aguarde o carregamento das regras de leitura.');return;}const invalidade=validarLeituraIdentificacao(etapa as TipoLeituraIdentificacao,v,regras);if(invalidade){E(invalidade);N(n=>n+1);return;}trava.current=true;O(true);E('');try{
  const r=await requisitarWms<Linha>(`identificacao/consultar?${new URLSearchParams({tipo:etapa,codigo:v})}`);
  if(etapa==='EPC'){
   const d:Dados={...limpo,epc:r.identificacao,produto:r.produto??null};D(d);
   if(r.vinculo&&r.vinculo.status!=='INTEGRADO'&&!r.complementar_hub&&(d.produto?.exige_serie===false||r.vinculo.numero_serie)){D({...d,produto:d.produto??{codigo:r.vinculo.codigo_produto,descricao:r.vinculo.descricao},numero_serie:r.vinculo.numero_serie,sem_serie:r.vinculo.sem_serie??false,ean:r.vinculo.ean});R(r.vinculo);S('RESULTADO');return;}
   if(r.existe||r.movimentacao){
    if(d.produto){await resolverProduto({...d,numero_serie:r.vinculo?.numero_serie??null,ean:r.vinculo?.ean&&!validarLeituraIdentificacao('EAN',r.vinculo.ean,regras)?r.vinculo.ean:eanValido(r.produto)},r);return;}
   }
   avancar('EAN',d,'Leia o EAN para identificar o produto.');return;
  }
  if(etapa==='SERIE'){
   if(r.produto&&dados.produto&&String(r.produto.codigo)!==String(dados.produto.codigo))throw new Error('Esta série pertence a outro produto. Confira a série do produto associado ao EPC.');
   const produto=r.produto??dados.produto,d={...dados,numero_serie:v.toUpperCase(),sem_serie:false,produto,ean:dados.ean||eanValido(produto)};
   await resolverProduto(d);return;
  }
  if(etapa==='EAN'){
   if(r.existe&&dados.produto&&String(dados.produto.codigo)!==String(r.produto.codigo))throw new Error('Este EAN pertence a outro produto. Confira a série e leia o EAN correto.');
   const d={...dados,ean:v,produto:r.produto??dados.produto};
   if(d.produto){await resolverProduto(d);return;}
   avancar('PRODUTO',d,'EAN ainda não cadastrado. Localize o produto para concluir o vínculo.');PM(true);T('');TA('');PP(0);return;
  }
 }catch(e){E((e as Error).message);N(n=>n+1);if(etapa==='SALVANDO')S('RESULTADO');}finally{trava.current=false;O(false);}}
 async function escolherProduto(p:Linha){if(trava.current)return;trava.current=true;O(true);EP('');try{await resolverProduto({...dados,produto:p});PM(false);}catch(e){EP((e as Error).message);S('PRODUTO');}finally{trava.current=false;O(false);}}
 async function reenviar(r:Linha){if(trava.current)return;trava.current=true;O(true);E('');try{const v=await requisitarWms<Linha>(`identificacao/${r.id}/reenviar`,{});if(resultado?.id===r.id){R(v);if(v.status==='INTEGRADO')aoConcluir?.(v);}V(n=>n+1);}catch(e){E((e as Error).message);}finally{trava.current=false;O(false);}}
 const titulos={EPC:'Leia o EPC',SERIE:'Leia o número de série',EAN:'Leia o EAN',PRODUTO:'Selecione o produto',SALVANDO:'Confirmando no Decis…',RESULTADO:'Identificação concluída'};
 const passos=[['EPC','EPC'],['EAN','EAN'],['PRODUTO','Produto'],...(dados.produto?.exige_serie!==false?[['SERIE','Série']]:[])];
 const indice=etapa==='SALVANDO'||etapa==='RESULTADO'?passos.length:passos.findIndex(([id])=>id===etapa);
 const sucesso=resultado?.status==='INTEGRADO'||resultado?.status==='EXISTENTE';
 const status=(r:Linha)=>r.status==='INTEGRADO'?'Integrado no Decis':r.status==='EXISTENTE'?'EPC já cadastrado':r.status==='PENDENTE'?'Aguardando integração':r.status==='CONFLITO'?'Conferir vínculo no Decis':'Não foi possível integrar';
 const produto=dados.produto;
 return <section className={incorporado?'identificacaoIncorporada':'wmsPage identificacaoPagina'}>{!incorporado&&<><header className="wmsHero"><div><span className="wmsEyebrow">LOGÍSTICA / ESTOQUE</span><h1>Identificação de Produtos</h1><p>Leia os códigos. Vincule ao produto. Integre com o Decis.</p></div><ScanLine size={40}/></header>
 <div className="identificacaoTopo"><span><Barcode size={18}/> Vincular EPC</span><button className="ghost" onClick={()=>{H(true);P(0);}}><History size={17}/> Histórico</button></div></>}
 <ol className="identificacaoPassos" aria-label="Etapas da identificação">{passos.map(([id,t],i)=><li key={id} className={i<indice?'feito':i===indice?'atual':''}><span>{i<indice?<CheckCircle2 size={16}/>:i+1}</span>{t}</li>)}</ol>
 <div className="identificacaoCartao">{!regras&&<p role="status">Carregando regras de leitura…</p>}{erro&&<p role="alert" className="wmsErro">{erro}</p>}
 {etapa==='RESULTADO'&&resultado?<div className={`identificacaoResultado ${sucesso?'sucesso':'pendente'}`} role="status">{sucesso?<CheckCircle2 size={40}/>:<AlertCircle size={40}/>}<h2>{status(resultado)}</h2><p>{resultado.mensagem??resultado.erro??(sucesso?'Os códigos foram confirmados no produto.':'O vínculo foi salvo no Hub. Aguarde a confirmação no Decis.')}</p>{resultado.status==='PENDENTE'&&<p>A integração será tentada novamente automaticamente. Você também pode consultar agora.</p>}</div>:<><span className="identificacaoLegenda">{etapa==='SERIE'?'O produto pode ser identificado pela série':etapa==='EAN'?'O EAN identifica o produto':etapa==='PRODUTO'?'Busque por descrição, SKU ou referência':'Comece pela etiqueta EPC do produto'}</span><h2>{titulos[etapa]}</h2>{aviso&&<p className="identificacaoAviso" role="status">{aviso}</p>}
 {!operadorConfigurado&&<p className="identificacaoAviso">Para vincular EPC é obrigatório informar seu usuário Decis no cadastro de usuários. <button type="button" className="ghost" onClick={reiniciar}>Verificar cadastro novamente</button></p>}
 {['EPC','SERIE','EAN'].includes(etapa)&&<form onSubmit={e=>{e.preventDefault();void ler(leitura);}}><CampoLeitura camera key={`${etapa}:${nova}`} autoFocus inputMode={etapa==='EPC'||etapa==='EAN'?'numeric':'text'} rotulo={etapa==='SERIE'?'número de série':etapa} tipoLeitura={etapa==='EPC'?'EPC':'MISTO'} placeholder={etapa==='EPC'?'Leia a etiqueta EPC':etapa==='SERIE'?'Leia a série do produto':'Leia o código EAN'} valor={leitura} alterar={L} aoLer={v=>void ler(v)} disabled={ocupado||!regras||!operadorConfigurado} onFocus={e=>e.currentTarget.select()} autoComplete="off" autoCapitalize="off" spellCheck={false}/><button className="primary identificacaoContinuar" disabled={ocupado||!regras||!operadorConfigurado||!leitura.trim()}>{ocupado?'Consultando…':'Continuar'}<ChevronRight size={18}/></button></form>}
 {etapa==='PRODUTO'&&<button className="primary" disabled={ocupado} onClick={()=>PM(true)}><Search size={18}/> Localizar produto</button>}
 {etapa==='SALVANDO'&&<p role="status">Gravando e conferindo os códigos no Decis. Aguarde a confirmação.</p>}</>}
 {(dados.epc||produto)&&<div className="identificacaoResumo"><h3>{produto?`${produto.codigo} · ${produto.descricao}`:'Códigos desta leitura'}</h3>{produto?.referencia&&<p>Referência: {produto.referencia}</p>}<dl>{[['EPC',dados.epc],...(dados.sem_serie||produto?.exige_serie===false?[]:[['Série',dados.numero_serie||(etapa==='RESULTADO'?'Não informada':'Aguardando leitura')]]),['EAN',dados.ean||'Aguardando identificação']].map(([t,v])=><div key={t}><dt>{t}</dt><dd>{v}</dd></div>)}</dl></div>}
 {etapa==='RESULTADO'?<div className="wmsActions">{resultado?.id&&['PENDENTE','ERRO','CONFLITO'].includes(resultado.status)&&<button className="ghost" disabled={ocupado} onClick={()=>void reenviar(resultado)}><RefreshCw size={16}/> Consultar integração</button>}<button className="primary" autoFocus disabled={ocupado} onClick={reiniciar}>{resultado?.status==='EXISTENTE'?'OK · próxima leitura':'Vincular próximo EPC'}</button></div>:etapa!=='EPC'&&<button className="ghost" disabled={ocupado} onClick={reiniciar}>Recomeçar leitura</button>}
 <small className="identificacaoDica">No coletor, use o gatilho configurado para leitura. No computador, use o leitor ou digite e pressione Enter.</small></div>
 {trocaEpc&&<ModalWms titulo="Confirmar troca de EPC" fechar={()=>{if(!ocupado){TE(null);A('Troca cancelada. O EPC anterior foi preservado. Leia outra série para continuar.');}}}>
  <p className="identificacaoTrocaAlerta" role="alert"><AlertCircle size={26} aria-hidden="true"/><span><strong>Atenção: esta série já possui um EPC.</strong><br/>Confirme somente se deseja substituir o vínculo anterior.</span></p>
  <h3>{dados.produto?.codigo} · {dados.produto?.descricao}</h3>
  <dl className="identificacaoResumo identificacaoTrocaComparacao"><div><dt>Número de série</dt><dd>{trocaEpc.numero_serie}</dd></div><div><dt>EPC anterior</dt><dd style={{overflowWrap:'anywhere'}}>{trocaEpc.epc_anterior}</dd></div><div><dt>Novo EPC</dt><dd style={{overflowWrap:'anywhere'}}>{trocaEpc.epc_novo}</dd></div></dl>
  <p>A troca será registrada no histórico com seu usuário, data e hora, EPC anterior e novo EPC.</p>
  <div className="wmsActions identificacaoTrocaAcoes"><button type="button" className="ghost" disabled={ocupado} onClick={()=>{TE(null);A('Troca cancelada. O EPC anterior foi preservado. Leia outra série para continuar.');}}>Manter EPC anterior</button><button type="button" className="danger identificacaoTrocaConfirmar" disabled={ocupado} onClick={async()=>{if(trava.current)return;trava.current=true;O(true);E('');try{await salvar(dados,String(trocaEpc.epc_anterior));}catch(e){TE(null);E((e as Error).message);}finally{trava.current=false;O(false);}}}>{ocupado?'Confirmando…':'Confirmar troca de EPC'}</button></div>
 </ModalWms>}
 {produtoModal&&<ModalWms titulo="Encontrar produto no Decis" fechar={()=>{if(!ocupado)PM(false);}}><div className="identificacaoBusca"><form onSubmit={e=>{e.preventDefault();TA(termo.trim());PP(0);}}><label>Descrição, SKU ou referência<input autoFocus value={termo} onChange={e=>T(e.target.value)} placeholder="Digite para localizar o produto" maxLength={180}/></label><button className="primary" disabled={buscando||!termo.trim()}><Search size={17}/>{buscando?'Buscando…':'Pesquisar'}</button></form>{erroProduto&&<p className="wmsErro" role="alert">{erroProduto}</p>}<p>O EPC {dados.epc}, a série {dados.numero_serie||'(não possui)'} e o EAN {dados.ean} serão vinculados ao produto selecionado.</p>{produtos.map(p=><button className="identificacaoProduto" key={p.codigo} disabled={ocupado} onClick={()=>void escolherProduto(p)}><span><strong>{p.codigo} · {p.descricao}</strong><small>Referência: {p.referencia||'Não informada'}</small></span><ChevronRight size={20}/></button>)}{termoAplicado&&!produtos.length&&!buscando&&<p>Nenhum produto encontrado. Tente outro código, referência ou descrição.</p>}<footer className="wmsPagination"><span>{produtos[0]?.total??0} produtos · página {paginaProduto+1}</span><button className="ghost" disabled={!paginaProduto||buscando} onClick={()=>PP(p=>p-1)}>Anterior</button><button className="ghost" disabled={(paginaProduto+1)*25>=Number(produtos[0]?.total??0)||buscando} onClick={()=>PP(p=>p+1)}>Próxima</button></footer></div></ModalWms>}
 {historico&&<ModalWms titulo="Histórico de identificação" fechar={()=>H(false)}><div className="identificacaoHistorico">{erro&&<p role="alert" className="wmsErro">{erro}</p>}<form className="wmsActions" onSubmit={e=>{e.preventDefault();F(busca.trim());P(0);}}><CampoLeitura rotulo="EPC, série, EAN, SKU ou descrição" valor={busca} alterar={B} aoLer={v=>{B(v);F(v);P(0);}}/><button className="ghost"><Search size={16}/>Pesquisar</button><ExportarExcel nome="identificacao_produtos" colunas={['codigo_produto','descricao','referencia','epc','numero_serie','ean','status','operador','criado_em','integrado_em','erro'].map(chave=>({chave,titulo:chave}))} carregar={async()=>{const r:Linha[]=[];for(let p=0;;p++){const lote=await requisitarWms(`identificacao/historico?${new URLSearchParams({busca:filtro,pagina:String(p),exportar:'1'})}`);r.push(...lote);if(r.length>=Number(lote[0]?.total??0))return r;}}}/></form>{linhas.map(r=><article className="identificacaoRegistro" key={r.id}><header><strong>{r.codigo_produto} · {r.descricao}</strong><span className={r.status==='INTEGRADO'?'integrado':'pendente'}>{status(r)}</span></header><dl>{[['EPC',r.epc],...(r.numero_serie?[['Série',r.numero_serie]]:[]),['EAN',r.ean]].map(([t,v])=><div key={t}><dt>{t}</dt><dd>{v}</dd></div>)}</dl><small>{r.operador} · {new Date(r.criado_em).toLocaleString('pt-BR')}</small>{(r.historico??[]).filter((h:Linha)=>h.tipo==='TROCA_EPC_CONFIRMADA').map((h:Linha,i:number)=><div key={i} className="identificacaoAviso"><strong>Troca de EPC confirmada</strong><p style={{overflowWrap:'anywhere'}}>Anterior: {h.epc_anterior}<br/>Novo: {h.epc_novo}</p><small>{h.usuario_nome||`Usuário ${h.usuario_id}`} · {new Date(h.alterado_em).toLocaleString('pt-BR')}</small></div>)}{r.erro&&<p>{r.erro}</p>}{['PENDENTE','ERRO','CONFLITO'].includes(r.status)&&<button className="ghost" disabled={ocupado} onClick={()=>void reenviar(r)}>Consultar integração</button>}</article>)}{!linhas.length&&<p>Nenhuma identificação neste filtro.</p>}<footer className="wmsPagination"><span>{linhas[0]?.total??0} registros · página {pagina+1}</span><button className="ghost" disabled={!pagina} onClick={()=>P(p=>p-1)}>Anterior</button><button className="ghost" disabled={(pagina+1)*25>=Number(linhas[0]?.total??0)} onClick={()=>P(p=>p+1)}>Próxima</button></footer></div></ModalWms>}
 </section>;
}
