import {DescricaoLocalizacao,descricaoEndereco} from '../../componentes/DescricaoLocalizacao';
import {ProdutosConferencia} from './ProdutosConferencia';
import {MovimentacaoSeminovos,EstoqueAtualSeminovos,movimentacaoParaExcel} from './MovimentacaoSeminovos';
import {useEffect,useRef,useState} from 'react';
import {ArrowLeft,ArrowRight,Check,CheckCircle2,History,MapPin,PackageCheck,ScanLine,Search,Tag,Warehouse} from 'lucide-react';
import {CampoLeitura} from '../../componentes/CampoLeitura';
import {ModalWms} from '../../componentes/ModalWms';
import {ExportarExcel} from '../../componentes/ExportarExcel';
import {requisitarWms,RegistroGenerico as Linha} from '../../servicos/api';
import {criarChaveOperacao} from '../../servicos/chaveOperacao';
import {IdentificacaoProdutos} from './IdentificacaoProdutos';
import {FotoMovimentoSeminovos,FotoHistoricoSeminovos} from './FotoMovimentoSeminovos';
import './seminovos.css';
import './apontamentoWizard.css';
type Etapa='LEITURA'|'VINCULO'|'PRODUTO'|'ESCOLHA'|'CONSULTA'|'DESTINO'|'CONDICOES'|'REVISAO'|'RESULTADO';
type Finalidade='APONTAMENTO'|'TROCA_BARRACAO'|'TROCA_CARACTERISTICA'|'DEVOLUCAO_ESTOQUE'|'RETORNO_ESTOQUE';
const operacoes:Record<Finalidade,string>={APONTAMENTO:'Entrada em Semi Novos',TROCA_BARRACAO:'Troca de barracão',TROCA_CARACTERISTICA:'Troca de característica',DEVOLUCAO_ESTOQUE:'Entrada de devolução',RETORNO_ESTOQUE:'Retorno ao estoque'};
const nomesCaracteristicas=(lista:Linha[]|undefined)=>lista?.map(c=>c.descricao).join(' · ')||'—';
export function ApontamentoProdutos(){
 const [etapa,ET]=useState<Etapa>('LEITURA'),[opcoes,O]=useState<Linha>({avarias:[],barracoes:[]}),[erro,E]=useState(''),[leitura,L]=useState(''),[dados,D]=useState<Linha|null>(null),[ocupado,B]=useState(false),[selecionadas,S]=useState<number[]>([]),[filial,F]=useState(''),[barracao,BA]=useState(''),[endereco,EN]=useState<Linha|null>(null),[observacao,OB]=useState(''),[resultado,R]=useState<Linha|null>(null),[chave,K]=useState(criarChaveOperacao),[finalidade,FI]=useState<Finalidade>('APONTAMENTO');
 const [foto,FTG]=useState(''),[fotoHistorico,FH]=useState<string|number|null>(null);
 const [historico,H]=useState(false),[linhas,HL]=useState<Linha[]>([]),[pagina,P]=useState(0),[filtro,FT]=useState(''),[termoCaracteristica,TC]=useState('');
 const [buscarEndereco,BE]=useState(false),[buscaEndereco,EB]=useState(''),[paginaEndereco,EP]=useState(0),[enderecos,EL]=useState<Linha[]>([]),[carregandoEnderecos,CE]=useState(false);
 const [semLocalizacao,SL]=useState(false),[erroEndereco,EE]=useState(''),[lendoEndereco,LE]=useState(false);
 const trava=useRef(false),leitor=useRef<HTMLDivElement>(null);
 const leituraEndereco=useRef(0);
 const [estadoOpcoes,EO]=useState<'carregando'|'pronto'|'erro'>('carregando'),[erroOpcoes,EM]=useState('');
 const pendenteOpcoes=useRef<Promise<Linha>|null>(null);
 function carregar(){
  if(pendenteOpcoes.current)return pendenteOpcoes.current;
  EO('carregando');EM('');
  const pedido=requisitarWms<Linha>('seminovos/opcoes').catch(async e=>{
   if(!(e instanceof TypeError)&&!/HTTP 50[0234]/.test(String(e.message)))throw e;
   await new Promise(resolve=>setTimeout(resolve,800));
   return requisitarWms<Linha>('seminovos/opcoes');
  }).then(r=>{O(r);EO('pronto');return r;}).catch(e=>{
   EO('erro');
   EM(e instanceof TypeError||/HTTP 50[0234]/.test(String(e.message))?'O Hub não conseguiu carregar os barracões e as características. Tente carregar novamente.':e.message);
   throw e;
  }).finally(()=>{pendenteOpcoes.current=null;});
  pendenteOpcoes.current=pedido;
  return pedido;
 }
 useEffect(()=>{void carregar().catch(()=>{});},[]);
 useEffect(()=>{if(!filial&&opcoes.barracoes.length){const fs=[...new Set(opcoes.barracoes.map((b:Linha)=>b.filial))];if(fs.length===1){F(String(fs[0]));const bs=opcoes.barracoes.filter((b:Linha)=>b.filial===fs[0]);if(bs.length===1)BA(String(bs[0].id));}}},[opcoes,filial]);
 useEffect(()=>{if(!historico)return;let vivo=true;requisitarWms<Linha[]>(`seminovos/historico?${new URLSearchParams({pagina:String(pagina),busca:filtro})}`).then(r=>{if(vivo)HL(r);}).catch(e=>E(e.message));return()=>{vivo=false;};},[historico,pagina,filtro]);
 useEffect(()=>{if(!buscarEndereco||!barracao)return;let vivo=true;CE(true);const timer=setTimeout(()=>{requisitarWms<Linha[]>(`seminovos/enderecos?${new URLSearchParams({barracao_id:barracao,busca:buscaEndereco,pagina:String(paginaEndereco)})}`).then(r=>{if(vivo)EL(r);}).catch(e=>{if(vivo)E(e.message);}).finally(()=>{if(vivo)CE(false);});},220);return()=>{vivo=false;clearTimeout(timer);};},[buscarEndereco,barracao,buscaEndereco,paginaEndereco]);
 function reiniciar(){L('');D(null);R(null);S([]);OB('');EN(null);SL(false);FTG('');K(criarChaveOperacao());FI('APONTAMENTO');TC('');E('');ET('LEITURA');requestAnimationFrame(()=>leitor.current?.querySelector('input')?.focus());}
 async function ler(v:string){if(trava.current||!v.trim())return;trava.current=true;B(true);E('');R(null);L(v);SL(false);try{const atuais=estadoOpcoes==='pronto'?opcoes:await carregar().catch(()=>null);if(!atuais)return;const r=await requisitarWms<Linha>('seminovos/consultar',{identificacao:v.trim()});D(r);K(criarChaveOperacao());if(!r.encontrado){ET('VINCULO');return;}S((r.classificacao?.caracteristicas??[]).map((c:Linha)=>Number(c.id)).filter((id:number)=>atuais.avarias.some((a:Linha)=>Number(a.id)===id)));OB(r.classificacao?.observacao??'');if(r.ja_seminovos&&r.classificacao?.destino){const b=atuais.barracoes.find((b:Linha)=>Number(b.id)===Number(r.classificacao.barracao_id));if(b){F(b.filial);BA(String(b.id));EN(r.classificacao.destino.endereco??null);}}else{EN(null);const origem=r.saldos_unidade?.find((s:Linha)=>Number(s.quantidade)>0)?.filial;const permitidos=atuais.barracoes.filter((b:Linha)=>b.filial===origem);if(permitidos.length){F(origem);BA(permitidos.length===1?String(permitidos[0].id):'');}}
 FI('APONTAMENTO');ET(r.ja_seminovos?'ESCOLHA':'PRODUTO');}catch(e){E((e as Error).message);}finally{B(false);trava.current=false;}}
 const destinos:Linha[]=opcoes.barracoes.filter((b:Linha)=>!filial||b.filial===filial),destino=destinos.find(b=>String(b.id)===barracao);
 const direta=finalidade==='DEVOLUCAO_ESTOQUE';
 const retorno=finalidade==='RETORNO_ESTOQUE';
 const trocaCaracteristica=finalidade==='TROCA_CARACTERISTICA';
 const origemSemi=String(dados?.saldos_unidade?.find((s:Linha)=>Number(s.tipo)===11&&Number(s.quantidade)>0)?.filial??'');
 const precisaDefinirLocal=Boolean(destino?.exige_enderecamento&&!endereco&&!semLocalizacao);
 const exigeFoto=direta||retorno||(!trocaCaracteristica&&(!origemSemi||filial!==origemSemi));
 const campoFoto=exigeFoto?<FotoMovimentoSeminovos foto={foto} alterar={FTG} ocupado={ocupado}/>:null;
 const avarias:Linha[]=opcoes.avarias.filter((a:Linha)=>selecionadas.includes(Number(a.id)));
 const etapaNumero=['LEITURA','VINCULO'].includes(etapa)?0:['PRODUTO','ESCOLHA','CONSULTA'].includes(etapa)?1:etapa==='DESTINO'?2:trocaCaracteristica?2:etapa==='CONDICOES'?3:direta||retorno?3:4;
 function selecionarFilial(f:string){F(f);const bs=opcoes.barracoes.filter((b:Linha)=>b.filial===f);BA(bs.length===1?String(bs[0].id):'');EN(null);SL(false);FTG('');}
 function selecionarBarracao(id:string){BA(id);EN(null);SL(false);FTG('');}
 function abrirEndereco(){EB('');EP(0);EE('');LE(false);BE(true);}
 function fecharEndereco(){leituraEndereco.current++;BE(false);LE(false);EE('');}
 function definirEndereco(l:Linha){EN(l);SL(false);fecharEndereco();}
 async function confirmarCodigoEndereco(valor:string){
  if(!barracao||!valor.trim())return;
  const seq=++leituraEndereco.current;
  EB(valor);EP(0);LE(true);EE('');
  try{
   const encontrados=await requisitarWms<Linha[]>(`seminovos/enderecos?${new URLSearchParams({barracao_id:barracao,busca:valor,exato:'1'})}`);
   if(seq!==leituraEndereco.current)return;
   if(encontrados.length===1)definirEndereco(encontrados[0]);
   else EE(encontrados.length?'Há mais de uma posição com esse código. Selecione a posição na lista.':'Localização não encontrada neste barracão. Confira a etiqueta.');
  }catch(e){if(seq===leituraEndereco.current)EE((e as Error).message);}
  finally{if(seq===leituraEndereco.current)LE(false);}
 }
 function iniciarAlteracao(de:Finalidade){
  FI(de);OB('');FTG('');SL(false);
  S((dados?.classificacao?.caracteristicas??[]).map((c:Linha)=>Number(c.id)).filter((id:number)=>opcoes.avarias.some((a:Linha)=>Number(a.id)===id)));
  if(de==='TROCA_CARACTERISTICA')ET('CONDICOES');
  else if(de==='RETORNO_ESTOQUE'){
   selecionarFilial(origemSemi);
   const atual=opcoes.barracoes.find((b:Linha)=>b.filial===origemSemi&&Number(b.id)===Number(dados?.classificacao?.barracao_id));
   if(atual)BA(String(atual.id));
   ET('DESTINO');
  }
  else{BA('');EN(null);ET('DESTINO');}
 }
 async function salvar(){
  if(!dados?.encontrado||trava.current||(exigeFoto&&!foto)||(!trocaCaracteristica&&(!destino||precisaDefinirLocal)))return;
  if(direta&&(!filial||!dados.devolucao?.saida)||retorno&&(!origemSemi||!observacao.trim())||
   !direta&&!retorno&&!trocaCaracteristica&&!destino)return;
  trava.current=true;B(true);E('');
  try{
   const selecionaDestino=!trocaCaracteristica;
   const saida=dados.devolucao?.saida;
   const r=await requisitarWms<Linha>('seminovos',{chave,epc:dados.epc,
    barracao_id:selecionaDestino?Number(barracao):null,filial_recebimento:direta?filial:null,endereco_id:selecionaDestino?endereco?.id??null:null,
    sem_localizacao:selecionaDestino&&semLocalizacao,
    finalidade,classificacao_id:dados.classificacao?Number(dados.classificacao.id):null,caracteristicas:direta||retorno?[]:selecionadas,
    observacao,devolucao_saida:saida&&(direta||finalidade==='APONTAMENTO')?saida.filial+':'+saida.romaneio:null,foto:exigeFoto?foto:undefined});
   R(r);ET('RESULTADO');
  }catch(e){E((e as Error).message);}
  finally{B(false);trava.current=false;}
 }
 const seletorFilial=<label>Filial<select aria-label="Filial" value={filial} onChange={e=>selecionarFilial(e.target.value)}><option value="">Selecione a filial</option>{[...new Map(opcoes.barracoes.map((b:Linha)=>[b.filial,b.nome_filial||`Filial ${b.filial}`])).entries()].map(([f,n])=><option key={String(f)} value={String(f)}>{String(f)} · {String(n)}</option>)}</select></label>;
 const identidade=dados?.encontrado&&<article className="apIdentidade"><span className="apSku">Produto {dados.produto.codigo}</span><h2>{dados.produto.descricao}</h2><div className="apIdentificadores"><div><small>EPC</small><strong>{dados.epc}</strong></div>{dados.produto.exige_serie!==false&&<div><small>Número de série</small><strong>{dados.numero_serie}</strong></div>}<div><small>Referência</small><strong>{dados.produto.referencia||'—'}</strong></div></div></article>;
 return <section className="wmsPage apontamentoWizard"><header className="apCabecalho"><div><span>LOGÍSTICA · ESTOQUE</span><h1>Entrada - Devoluções e Semi Novos</h1><p>Identifique a unidade. Defina o destino. Confirme a movimentação.</p></div><div className="apAcoes">{dados?.produto?.codigo&&<ProdutosConferencia codigos={[dados.produto.codigo]}/>}<button className="ghost" onClick={()=>H(true)}><History size={17}/>Histórico</button><button className="ghost" disabled={ocupado} onClick={reiniciar}><ScanLine size={17}/>Nova leitura</button></div></header>
 <ol className="apEtapas" aria-label="Etapas do apontamento">{(direta||retorno?['EPC','Produto','Barracão e localização','Confirmar']:trocaCaracteristica?['EPC','Produto','Revisar alteração']:['EPC','Produto','Filial e barracão','Características','Confirmar']).map((t,i)=><li key={t} className={i===etapaNumero?'atual':i<etapaNumero?'concluida':''} aria-current={i===etapaNumero?'step':undefined}><span>{i<etapaNumero?<Check size={15}/>:i+1}</span>{t}</li>)}</ol>
 {erro&&<div className="apErro" role="alert">{erro}</div>}{estadoOpcoes==='erro'&&<div className="apErro" role="alert"><p>{erroOpcoes}</p><button type="button" className="ghost" onClick={()=>void carregar().catch(()=>{})}>Carregar opções novamente</button></div>}{ocupado&&<p role="status" className="apCarregando">{etapa==='REVISAO'?'Confirmando no Decis…':'Consultando informações da unidade…'}</p>}
 {etapa==='LEITURA'&&<section className="apPainel apLeitura" ref={leitor}><div className="apIcone"><ScanLine size={32}/></div><h2>Leia o EPC do produto</h2><p>O Hub identifica o produto e confere os dados vinculados ao EPC.</p><CampoLeitura key={chave} camera tipoLeitura="EPC" rotulo="EPC do produto" valor={leitura} alterar={L} aoLer={v=>void ler(v)} autoFocus disabled={ocupado}/><button className="primary" disabled={ocupado||!leitura.trim()} onClick={()=>void ler(leitura)}>Continuar <ArrowRight size={17}/></button></section>}
 {etapa==='VINCULO'&&<section className="apPainel apVinculo"><h2>Complete a identificação</h2><p>Vincule o EPC ao produto para continuar.</p><IdentificacaoProdutos epcInicial={/^\d{24}$/.test(leitura)?leitura:undefined} aoConcluir={r=>void ler(String(r.epc))}/></section>}
 {['PRODUTO','ESCOLHA','CONSULTA'].includes(etapa)&&<section className="apPainel">{identidade}{dados?.ultima_caracteristica&&<div className="apResumo apHistoricoOperacao"><div><small>Últimas características selecionadas</small><strong>{nomesCaracteristicas(dados.ultima_caracteristica.caracteristicas)}</strong><span>{dados.ultima_caracteristica.operador} · {new Date(dados.ultima_caracteristica.integrado_em??dados.ultima_caracteristica.criado_em).toLocaleString('pt-BR')}</span></div></div>}{etapa==='ESCOLHA'?<><span className="apSelo"><CheckCircle2 size={17}/>Unidade já em Semi Novos</span><h3>O que deseja fazer?</h3><div className="apEscolhas"><button onClick={()=>ET('CONSULTA')}><Tag size={25}/><strong>Consultar identificação e estoque</strong><span>Confira os dados e a localização atual da unidade.</span><ArrowRight size={18}/></button><button onClick={()=>iniciarAlteracao('TROCA_BARRACAO')}><Warehouse size={25}/><strong>Trocar barracão</strong><span>Selecione o novo destino e o endereço, quando exigido.</span><ArrowRight size={18}/></button><button onClick={()=>iniciarAlteracao('TROCA_CARACTERISTICA')}><Tag size={25}/><strong>Trocar a característica</strong><span>Atualize a classificação da unidade.</span><ArrowRight size={18}/></button><button onClick={()=>iniciarAlteracao('RETORNO_ESTOQUE')}><PackageCheck size={25}/><strong>Retornar produto ao estoque</strong><span>Retire a unidade de Semi Novos e devolva ao Físico e Disponível.</span><ArrowRight size={18}/></button></div></>:etapa==='CONSULTA'?<>{dados&&<EstoqueAtualSeminovos dados={dados}/>}{dados?.classificacao?.destino&&<p className="apLocalAtual"><MapPin size={16}/>Filial {dados.classificacao.destino.filial} · {dados.classificacao.destino.descricao}{dados.classificacao.destino.endereco?.localizacao&&` · ${dados.classificacao.destino.endereco.localizacao}`}<DescricaoLocalizacao codigo={dados.classificacao.destino.endereco?.localizacao} endereco={dados.classificacao.destino.endereco}/></p>}{dados?.classificacao?.observacao&&<div className="apNotaConsulta"><small>Observação</small><p>{dados.classificacao.observacao}</p></div>}<div className="apRodape"><button className="ghost" onClick={()=>ET('ESCOLHA')}><ArrowLeft size={16}/>Voltar</button><button className="primary" onClick={reiniciar}>Próxima consulta <ArrowRight size={17}/></button></div></>:<><span className="apSelo"><CheckCircle2 size={17}/>EPC e série conferidos</span><div className="apRodape"><button className="ghost" onClick={reiniciar}>Outra leitura</button><button className="primary" onClick={()=>{FI('APONTAMENTO');ET('DESTINO');}}>Semi Novos <ArrowRight size={17}/></button>{dados?.devolucao?.saida&&<button className="ghost" onClick={()=>{FI('DEVOLUCAO_ESTOQUE');EN(null);ET('DESTINO');}}>Entrada no Estoque (Devolução) <ArrowRight size={17}/></button>}</div></>}
 <details className="apPedidos" open={Boolean(dados?.pedidos?.length)}><summary>Pedidos de venda <span>{dados?.pedidos?.length??0}</span></summary>{dados?.pedidos?.length?dados.pedidos.map((p:Linha)=><article key={p.pedido_sequencial??p.pedido}><strong>Pedido {p.pedido}</strong><small>Filial {p.filial} · Cliente {p.cliente_codigo}</small><p>{p.observacao||'Sem observação no pedido.'}</p>{p.comentario&&<p>{p.comentario}</p>}</article>):<p>Nenhum pedido relacionado à unidade foi localizado.</p>}</details></section>}
  {etapa==='DESTINO'&&<section className="apPainel">{identidade}
  <div className="apTituloEtapa"><Warehouse size={22}/><div>
   <h2>{retorno?'Onde ficará o produto após o retorno?':direta?'Local de recebimento':finalidade==='TROCA_BARRACAO'?'Escolha o novo barracão':'Onde ficará o produto?'}</h2>
   <p>Selecione um barracão autorizado.</p>
  </div></div>
  <div className="apCampos">{retorno?<label>Filial<input value={origemSemi} readOnly/></label>:seletorFilial}
   <label>Barracão<select aria-label="Barracão" disabled={!filial} value={barracao} onChange={e=>selecionarBarracao(e.target.value)}>
    <option value="">Selecione o barracão</option>
    {destinos.map(b=><option key={b.id} value={b.id} disabled={finalidade==='TROCA_BARRACAO'&&Number(b.id)===Number(dados?.classificacao?.barracao_id)}>{b.codigo} · {b.descricao}</option>)}
   </select></label>
  </div>
  {destino?.exige_enderecamento&&<div className="apEndereco">
   <MapPin size={22}/><div>
    <strong>{endereco?.localizacao||(semLocalizacao?'Sem localização':'Localização de destino')}</strong>
    {endereco?<DescricaoLocalizacao codigo={endereco.localizacao} endereco={endereco}/>:<small>Leia o código da posição ou confirme que a unidade ficará sem localização.</small>}
    <label><input type="checkbox" checked={semLocalizacao} onChange={e=>{SL(e.target.checked);if(e.target.checked)EN(null);}}/> Sem localização</label>
   </div>
   <button type="button" className="ghost" onClick={abrirEndereco}>{endereco?'Alterar localização':'Ler ou selecionar localização'}</button>
  </div>}
  <div className="apDestinoFixo"><PackageCheck size={19}/><span>Estoque de destino <strong>{retorno||direta?'Físico e Disponível':'11 · Semi Novos'}</strong></span></div>
  {finalidade==='TROCA_BARRACAO'&&<label className="apObservacao"><span>Observação da troca <small>Opcional</small></span><textarea rows={3} maxLength={4000} value={observacao} onChange={e=>OB(e.target.value)}/></label>}
  <div className="apRodape">
   <button className="ghost" onClick={()=>ET(dados?.ja_seminovos?'ESCOLHA':'PRODUTO')}><ArrowLeft size={16}/>Voltar</button>
   <button className="primary" disabled={!destino||precisaDefinirLocal} onClick={()=>ET(finalidade==='APONTAMENTO'?'CONDICOES':'REVISAO')}>Continuar <ArrowRight size={17}/></button>
  </div>
 </section>}
{etapa==='CONDICOES'&&<section className="apPainel">{identidade}<div className="apTituloEtapa"><Tag size={22}/><div><h2>Como está o produto?</h2><p>Selecione todas as características aplicáveis.</p></div><span className="apContador">{selecionadas.length} selecionadas</span></div><label className="apBusca"><Search size={17}/><input placeholder="Pesquisar característica" value={termoCaracteristica} onChange={e=>TC(e.target.value)}/></label><div className="apCaracteristicas">{opcoes.avarias.filter((a:Linha)=>`${a.codigo} ${a.descricao}`.toLocaleLowerCase('pt-BR').includes(termoCaracteristica.toLocaleLowerCase('pt-BR'))).map((a:Linha)=><button key={a.id} type="button" aria-pressed={selecionadas.includes(Number(a.id))} className={selecionadas.includes(Number(a.id))?'selecionada':''} onClick={()=>S(selecionadas.includes(Number(a.id))?selecionadas.filter(id=>id!==Number(a.id)):[...selecionadas,Number(a.id)])}><span className="apCodigo">{a.codigo}</span><strong>{a.descricao}</strong><span className="apCheck">{selecionadas.includes(Number(a.id))&&<Check size={16}/>}</span></button>)}</div><label className="apObservacao"><span>Observação <small>Opcional</small></span><textarea rows={4} maxLength={4000} value={observacao} onChange={e=>OB(e.target.value)} placeholder="Descreva as condições do produto, testes realizados ou informações úteis para a venda."/><small className="apCaracteres">{observacao.length.toLocaleString('pt-BR')} / 4.000 caracteres</small></label><div className="apRodape"><button className="ghost" onClick={()=>ET(trocaCaracteristica?'ESCOLHA':'DESTINO')}><ArrowLeft size={16}/>Voltar</button><button className="primary" disabled={!selecionadas.length} onClick={()=>ET('REVISAO')}>Revisar apontamento <ArrowRight size={17}/></button></div></section>}
 {etapa==='REVISAO'&&direta&&<section className="apPainel">{identidade}
 <h2>Confirme a entrada da devolução</h2>
 <div className="apResumo"><div><small>Pedido</small><strong>{dados?.devolucao?.saida?.pedido_exibicao??dados?.devolucao?.saida?.pedido}</strong></div>
 <div><small>Romaneio de saída</small><strong>{dados?.devolucao?.saida?.romaneio}</strong></div>
 <div><small>Local de recebimento</small><strong>Filial {filial} · {destino?.descricao}</strong><span>{endereco?.localizacao||(semLocalizacao?'Sem localização':'')}<DescricaoLocalizacao codigo={endereco?.localizacao} endereco={endereco??undefined}/></span></div><div><small>Estoque de destino</small><strong>Físico e Disponível</strong></div></div>
 <p className="apAutomatica">Ao confirmar o recebimento físico da unidade, o Decis vai registrar a devolução pela instrução 2908.</p>{campoFoto}
 <div className="apRodape"><button className="ghost" disabled={ocupado} onClick={()=>ET('DESTINO')}>Voltar</button>
 <button className="primary" disabled={ocupado||!dados?.devolucao?.saida||!filial||!foto} onClick={()=>void salvar()}><CheckCircle2 size={18}/>{ocupado?'Confirmando…':'Confirmar entrada da devolução'}</button></div></section>}
 {etapa==='REVISAO'&&(retorno||trocaCaracteristica)&&<section className="apPainel">{identidade}
 <h2>{retorno?'Retornar produto ao estoque':'Confirmar troca de característica'}</h2>
 {retorno?<><p>Filial {origemSemi} · {destino?.descricao} · Saída de Semi Novos e entrada no Físico e Disponível.</p>{(endereco||semLocalizacao)&&<p>{endereco?.localizacao||'Sem localização'}<DescricaoLocalizacao codigo={endereco?.localizacao} endereco={endereco??undefined}/></p>}
  <label className="apObservacao"><span>Observação <small>Obrigatória</small></span><textarea rows={4} maxLength={4000} value={observacao} onChange={e=>OB(e.target.value)} placeholder="Informe o motivo do retorno ao estoque."/></label>{campoFoto}</>:
  <div className="apResumo"><div><small>Características anteriores</small><strong>{nomesCaracteristicas(dados?.classificacao?.caracteristicas)}</strong></div><div><small>Novas características</small><strong>{nomesCaracteristicas(avarias)}</strong></div></div>}
 <div className="apRodape"><button className="ghost" disabled={ocupado} onClick={()=>ET(retorno?'DESTINO':'CONDICOES')}>Voltar</button>
 <button className="primary" disabled={ocupado||(retorno&&(!foto||!observacao.trim()||!origemSemi))} onClick={()=>void salvar()}><CheckCircle2 size={18}/>{retorno?'Confirmar retorno':'Confirmar nova característica'}</button></div>
 </section>}
 {etapa==='REVISAO'&&!direta&&!retorno&&!trocaCaracteristica&&<section className="apPainel">{identidade}<h2>Confira antes de confirmar</h2>{dados?.devolucao?.saida&&<p className="apAutomatica"><strong>Recebimento de devolução · 2908</strong><br/>Pedido {dados.devolucao.saida.pedido_exibicao??dados.devolucao.saida.pedido} · saída {dados.devolucao.saida.romaneio}. Ao confirmar, a unidade será recebida na filial {filial} e transferida para Semi Novos.</p>}{dados?.devolucao?.motivo&&<p role="alert" className="wmsErro">{dados.devolucao.motivo}</p>}<div className="apResumo"><div><small>Destino</small><strong>Filial {filial} · {destino?.descricao}</strong><span>{endereco?.localizacao||(semLocalizacao?'Sem localização':'Barracão sem endereçamento obrigatório')}<DescricaoLocalizacao codigo={endereco?.localizacao} endereco={endereco??undefined}/></span></div><div><small>Estoque</small><strong>11 · Semi Novos</strong></div><div><small>Características</small><strong>{avarias.map(a=>a.descricao).join(' · ')||'Características anteriores preservadas'}</strong></div>{observacao&&<div><small>Observação</small><p>{observacao}</p></div>}</div><p className="apAutomatica">{finalidade==='TROCA_BARRACAO'?'O Hub registrará o novo barracão e, se a filial mudar, transferirá o saldo de Semi Novos.':'O sistema verifica o saldo deste EPC no Decis e realiza a movimentação automaticamente.'}</p>{campoFoto}<div className="apRodape"><button className="ghost" disabled={ocupado} onClick={()=>ET(finalidade==='TROCA_BARRACAO'?'DESTINO':'CONDICOES')}><ArrowLeft size={16}/>Voltar</button><button className="primary" disabled={ocupado||Boolean(dados?.devolucao?.motivo)||(exigeFoto&&!foto)} onClick={()=>void salvar()}><CheckCircle2 size={18}/>{ocupado?'Confirmando…':finalidade==='TROCA_BARRACAO'?'Confirmar troca':dados?.devolucao?.saida?'Confirmar recebimento e transferência':'Confirmar apontamento'}</button></div></section>}
 {etapa==='RESULTADO'&&resultado&&<section className="apPainel apResultado" role="status"><CheckCircle2 size={44}/><h2>{resultado.status==='INTEGRADO'?(direta?'Devolução confirmada':retorno?'Retorno ao estoque confirmado':trocaCaracteristica?'Característica atualizada':'Apontamento confirmado'):resultado.status==='CONFLITO'?'Apontamento requer revisão':resultado.status==='ERRO'?'Falha na integração':'Aguardando confirmação'}</h2><p>{resultado.codigo_produto} · {resultado.descricao}</p><MovimentacaoSeminovos registro={resultado} origemAnterior={dados?.classificacao?.destino} eans={dados?.produto?.eans??[]}/>{resultado.tem_foto&&<button className="ghost" onClick={()=>FH(resultado.id)}>Ver foto da movimentação</button>}<p>{resultado.status==='INTEGRADO'?`Filial ${filial} · ${direta||retorno?'Físico e Disponível':trocaCaracteristica?dados?.classificacao?.destino?.descricao??'Semi Novos':destino?.descricao??''}${endereco?.localizacao?' · '+endereco.localizacao:''}`:resultado.erro||'Consulte a integração antes de repetir a leitura.'}</p>{resultado.status!=='INTEGRADO'&&<button className="ghost" disabled={ocupado} onClick={async()=>{B(true);try{R(await requisitarWms<Linha>(`seminovos/${resultado.id}/integrar`,{}));}catch(e){E((e as Error).message);}finally{B(false);}}}>Consultar integração</button>}<button className="primary" disabled={ocupado} onClick={reiniciar}>Próximo produto <ArrowRight size={17}/></button></section>}
 {buscarEndereco&&<ModalWms titulo="Selecione o endereço de destino" fechar={fecharEndereco}><div className="apSelecaoEndereco"><CampoLeitura autoFocus rotulo="Código da localização" valor={buscaEndereco} alterar={v=>{leituraEndereco.current++;LE(false);EE('');EB(v);EP(0);}} aoLer={v=>void confirmarCodigoEndereco(v)} camera/>{erroEndereco&&<p className="apErro" role="alert">{erroEndereco}</p>}<p>Filial {filial} · {destino?.descricao}</p>{(lendoEndereco||carregandoEnderecos)?<p role="status">Buscando endereços…</p>:enderecos.map(e=><button key={e.id} type="button" className="apEnderecoOpcao" onClick={()=>definirEndereco(e)}><MapPin size={19}/><span><strong>{e.localizacao}</strong><DescricaoLocalizacao codigo={e.localizacao} endereco={e}/></span><ArrowRight size={17}/></button>)}{!lendoEndereco&&!carregandoEnderecos&&!enderecos.length&&<p>Nenhum endereço encontrado neste barracão.</p>}<footer className="apRodape"><button className="ghost" disabled={!paginaEndereco} onClick={()=>EP(p=>p-1)}>Anterior</button><span>{enderecos[0]?.total??0} posições</span><button className="ghost" disabled={(paginaEndereco+1)*25>=Number(enderecos[0]?.total??0)} onClick={()=>EP(p=>p+1)}>Próxima</button></footer></div></ModalWms>}
 {historico&&<ModalWms titulo="Histórico de apontamentos" fechar={()=>H(false)}><div className="apHistorico"><input placeholder="EPC, série ou produto exato" value={filtro} onChange={e=>{FT(e.target.value);P(0);}}/><ExportarExcel nome="apontamentos" carregar={async()=>{const todos:Linha[]=[];for(let p=0;;p++){const lote=await requisitarWms<Linha[]>(`seminovos/historico?${new URLSearchParams({pagina:String(p),busca:filtro,exportar:'1'})}`);todos.push(...lote.map(movimentacaoParaExcel));if(todos.length>=Number(lote[0]?.total??0))return todos;}}} colunas={['epc','numero_serie','codigo_produto','descricao','destino','status','observacao','operador','criado_em','tipo_movimentacao','barracao_anterior','barracao_destino','caracteristicas_anteriores','caracteristicas_atualizadas','foto_movimentacao','filiais_origem','filial_destino','saidas','entradas','documento_decis'].map(chave=>({chave,titulo:chave}))}/>{linhas.map(r=><article key={r.id}><strong>{r.codigo_produto} · {r.descricao}</strong><p>EPC {r.epc} · Série {r.numero_serie||'Sem série'}</p><p>Filial {r.filial} · {r.destino}</p><div className="apHistoricoOperacao"><strong>{operacoes[(r.destino_dados?.finalidade??'APONTAMENTO') as Finalidade]}</strong>{r.destino_dados?.sem_localizacao&&<span>Destino · Sem localização</span>}{r.destino_dados?.anterior?.barracao&&<span>Barracão anterior {r.destino_dados.anterior.barracao} · Filial {r.destino_dados.anterior.filial}</span>}{r.destino_dados?.finalidade==='TROCA_CARACTERISTICA'&&<span>Antes · {nomesCaracteristicas(r.destino_dados?.anterior?.caracteristicas)}</span>}{r.caracteristicas?.length>0&&<span>Características · {nomesCaracteristicas(r.caracteristicas)}</span>}</div><MovimentacaoSeminovos registro={r}/><p>{r.observacao}</p>{r.tem_foto&&<button className="ghost" onClick={()=>FH(r.id)}>Ver foto da movimentação</button>}<small>{r.operador} · {new Date(r.criado_em).toLocaleString('pt-BR')} · {r.status}</small></article>)}<footer className="apRodape"><button className="ghost" disabled={!pagina} onClick={()=>P(p=>p-1)}>Anterior</button><span>{linhas[0]?.total??0} registros</span><button className="ghost" disabled={(pagina+1)*25>=Number(linhas[0]?.total??0)} onClick={()=>P(p=>p+1)}>Próxima</button></footer></div></ModalWms>}
 {fotoHistorico!==null&&<FotoHistoricoSeminovos id={fotoHistorico} fechar={()=>FH(null)}/>}
 </section>;
}
