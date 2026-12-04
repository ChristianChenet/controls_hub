import { BadgeCheck, Clock3, Columns3, List, RefreshCw, Search } from 'lucide-react';
import { useEffect, useState, type CSSProperties } from 'react';
import { listarAprovacaoCadastroPim, moverAprovacaoCadastroPim, type RegistroGenerico as Dados } from '../../servicos/api';
import { dataRevisao, DocumentacaoRevisaoCadastro, ModalRevisaoCadastro, podeAprovarCadastro, podeRecusarCadastro } from './RevisaoCadastro';
import { atendeFiltroAprovacao } from './filtrosAprovacaoCadastro';

const etapas = [
  { codigo:'REVISADO', nome:'Revisado', cor:'#0f766e' },
  { codigo:'EM_ANALISE', nome:'Em análise', cor:'#b7791f' },
  { codigo:'APROVADO', nome:'Aprovado', cor:'#15803d' },
  { codigo:'CANCELADO', nome:'Cancelado por reabertura', cor:'#77838d' },
  { codigo:'NAO_APROVADO', nome:'Não autorizado', cor:'#be4141' }
];
const encerrado = (c:Dados) => ['CANCELADO','NAO_APROVADO'].includes(c.etapa);

export function AprovacaoCadastro({usuario}:{usuario:Dados}) {
  const [cards,setCards] = useState<Dados[]>([]);
  const [busca,setBusca] = useState(''),[erro,setErro] = useState(''),[mensagem,setMensagem] = useState('');
  const [carregando,setCarregando] = useState(false),[arrastado,setArrastado] = useState<number|null>(null),[sobre,setSobre] = useState('');
  const [modal,setModal] = useState<{produto:number;revisao:number;acao?:string}|null>(null);
  const [vista,setVista] = useState('KANBAN'),[soPendentes,setSoPendentes] = useState(false);
  const [dataInicio,setDataInicio] = useState(''),[dataFim,setDataFim] = useState('');
  const [status,setStatus]=useState('PENDENTES');
  const podeMover = podeAprovarCadastro(usuario), podeRecusar = podeRecusarCadastro(usuario);
  async function carregar() {
    setCarregando(true);
    try { setCards(await listarAprovacaoCadastroPim()); setErro(''); }
    catch(e) { setErro(e instanceof Error ? e.message : 'Falha ao carregar aprovação.'); }
    finally { setCarregando(false); }
  }
  useEffect(()=>{carregar();const atualizar=()=>listarAprovacaoCadastroPim().then(setCards).catch(()=>{});const timer=window.setInterval(atualizar,15000);window.addEventListener('focus',atualizar);return()=>{window.clearInterval(timer);window.removeEventListener('focus',atualizar);};},[]);
  const normalizar = (v:string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const filtrados = cards.filter(c => normalizar(`${c.solicitacao_id} ${c.codigo_erp_decis} ${c.nome_comercial} ${c.modelo} ${c.marca} ${c.usuario_nome}`).includes(normalizar(busca))
    && (!soPendentes || !c.vigente || Number(c.total_vazios)>0)
    && atendeFiltroAprovacao(c,status,dataInicio,dataFim));
  const ativos = filtrados.filter(c=>!encerrado(c));
  const linhasGrid=['CANCELADOS','REPROVADOS'].includes(status)?filtrados:ativos;
  async function movimentar(produto:number,etapa:string,dados:Dados) {
    await moverAprovacaoCadastroPim(produto,{...dados,etapa});
    await carregar();
    setMensagem(`Solicitação movida para ${etapas.find(e=>e.codigo===etapa)?.nome}.`);
  }
  function abrir(c:Dados,acao?:string) { setModal({produto:Number(c.produto_id),revisao:Number(c.revisao_id),acao}); }
  async function soltar(etapa:string) {
    const card = cards.find(c=>Number(c.solicitacao_id)===arrastado);
    setArrastado(null); setSobre('');
    if(!card || card.etapa===etapa) return;
    if(etapa==='CANCELADO') { setErro('Cancelado por reabertura é uma etapa automática. Use Reabrir revisão no Enriquecimento.'); return; }
    if(etapa==='NAO_APROVADO' ? !podeRecusar : !podeMover) return;
    if(!card.vigente || encerrado(card)) { setErro('Solicitação encerrada ou desatualizada: é necessária uma nova revisão.'); return; }
    if(['APROVADO','NAO_APROVADO'].includes(etapa) || card.etapa==='APROVADO') { abrir(card,etapa); return; }
    try { await movimentar(Number(card.produto_id),etapa,{revisao_id:card.revisao_id,versao:card.versao}); }
    catch(e) { await carregar(); setErro(e instanceof Error ? e.message : 'Falha ao movimentar.'); }
  }
  return <section className="painelTabela pimAprovacaoRotina">
    <header className="pimAprovacaoTopo">
      <div><span>Diretoria</span><h2>Fila de aprovação</h2><small>{ativos.length} solicitações ativas · {filtrados.filter(encerrado).length} encerradas no histórico</small></div>
      <div><DocumentacaoRevisaoCadastro/><button className="ghost" title="Atualizar Kanban" aria-label="Atualizar Kanban" disabled={carregando} onClick={carregar}><RefreshCw size={16}/></button>
        <div className="pimAprovacaoVistas" role="group" aria-label="Visualização">
          <button title="Kanban" aria-label="Visualização Kanban" aria-pressed={vista==='KANBAN'} onClick={()=>setVista('KANBAN')}><Columns3 size={18}/></button>
          <button title="Grid de solicitações ativas" aria-label="Visualização em grid" aria-pressed={vista==='GRID'} onClick={()=>setVista('GRID')}><List size={18}/></button>
        </div>
      </div>
    </header>
    {erro&&<div className="alerta" role="alert">{erro}</div>}{mensagem&&<div className="sucesso" role="status">{mensagem}</div>}
    <div className="pimAprovacaoFiltros">
      <label><Search size={15}/><input aria-label="Buscar cadastro para aprovação" placeholder="Solicitação, SKU, descrição, modelo ou revisor" value={busca} onChange={e=>setBusca(e.target.value)}/></label>
      <label>Situação<select aria-label="Situação da aprovação" value={status} onChange={e=>setStatus(e.target.value)}><option value="PENDENTES">Pendentes de aprovação</option><option value="APROVADOS">Aprovados</option><option value="CANCELADOS">Cancelados</option><option value="REPROVADOS">Reprovados</option><option value="TODOS">Todos</option></select></label>
      <label>{status==='APROVADOS'?'Aprovação de':'Período de'}<input aria-label="Data inicial do período" type="date" value={dataInicio} onChange={e=>setDataInicio(e.target.value)}/></label>
      <label>Até<input aria-label="Data final do período" type="date" min={dataInicio||undefined} value={dataFim} onChange={e=>setDataFim(e.target.value)}/></label>
      <label><input type="checkbox" checked={soPendentes} onChange={e=>setSoPendentes(e.target.checked)}/>Com campos vazios ou desatualizados</label>
    </div>
    {dataInicio&&dataFim&&dataInicio>dataFim&&<p className="alerta" role="alert">A data final deve ser igual ou posterior à data inicial.</p>}
    {!podeMover&&!podeRecusar&&<p className="pimAprovacaoSomenteLeitura">Consulta: seu perfil não permite movimentar ou decidir solicitações.</p>}
    {vista==='KANBAN' ? <div className="kanban kanbanPremium pimAprovacaoKanban">{etapas.map(etapa=>{
      const lista = filtrados.filter(c=>c.etapa===etapa.codigo);
      return <section key={etapa.codigo} aria-label={`Etapa ${etapa.nome}`} className={`coluna${sobre===etapa.codigo?' destino':''}`} style={{'--cor-etapa':etapa.cor} as CSSProperties}
        onDragOver={e=>{if((podeMover||podeRecusar)&&etapa.codigo!=='CANCELADO'){e.preventDefault();setSobre(etapa.codigo);}}}
        onDragLeave={()=>setSobre('')} onDrop={e=>{e.preventDefault();soltar(etapa.codigo);}}>
        <header><strong>{etapa.nome}</strong><span>{lista.length}</span></header>
        <div className="pimAprovacaoCards">{lista.map(c=><article key={c.solicitacao_id} className={`cartao${!c.vigente&&!encerrado(c)?' desatualizado':''}`} style={{'--cor-etapa':etapa.cor} as CSSProperties}
          draggable={(podeMover||podeRecusar)&&c.vigente&&!encerrado(c)}
          onDragStart={e=>{e.dataTransfer.setData('text/plain',String(c.solicitacao_id));e.dataTransfer.effectAllowed='move';setArrastado(Number(c.solicitacao_id));}}
          onDragEnd={()=>{setArrastado(null);setSobre('');}}>
          <button className="pimAprovacaoAbrir" onClick={()=>abrir(c)}>
            <div className="pimAprovacaoCardProduto">{c.imagem&&<img src={c.imagem} alt={c.nome_comercial} loading="lazy"/>}<div><strong className="pimAprovacaoCardSku">SKU {c.codigo_erp_decis}</strong><small>Solicitação #{c.solicitacao_id} · Revisão #{c.revisao_id}</small></div></div>
            <strong className="pimAprovacaoCardDescricao" title={c.nome_comercial}>{c.nome_comercial}</strong><small className="pimAprovacaoCardModelo">{c.modelo}</small>
            <div className="pimAprovacaoCardRodape"><span><BadgeCheck size={13}/>{c.usuario_nome}</span><span><Clock3 size={13}/>{dataRevisao(c.etapa==='APROVADO'?c.aprovado_em:c.revisado_em)}</span></div>
            <div className="pimAprovacaoCardEstado">{encerrado(c)?<strong>{c.motivo||etapa.nome}</strong>:!c.vigente?<strong>Alterado após revisão · reabrir para conferir</strong>:Number(c.total_vazios)>0?<span>{c.total_vazios} atributos em branco · ciência registrada</span>:<span>Todos os atributos preenchidos</span>}<small>Revisão #{c.revisao_id}</small></div>
          </button>
        </article>)}{!lista.length&&<p className="pimAprovacaoVazio">{carregando?'Carregando…':'Nenhuma solicitação nesta etapa.'}</p>}</div>
      </section>;
    })}</div> : <div className="pimRevisaoTabela"><table><thead><tr><th>Solicitação / SKU</th><th>Cadastro</th><th>Etapa</th><th>Revisor</th><th>Data/hora</th><th>Pendências</th></tr></thead><tbody>{linhasGrid.map(c=><tr key={c.solicitacao_id}><td><button className="ghost" onClick={()=>abrir(c)}>#{c.solicitacao_id} · {c.codigo_erp_decis}</button></td><td>{c.nome_comercial}<small>{c.modelo}</small></td><td>{etapas.find(e=>e.codigo===c.etapa)?.nome}</td><td>{c.usuario_nome}</td><td>{dataRevisao(c.revisado_em)}</td><td>{encerrado(c)?c.motivo||'Solicitação encerrada':!c.vigente?'Reabrir revisão':`${c.total_vazios} campos vazios`}</td></tr>)}</tbody></table>{!linhasGrid.length&&<p>Nenhuma solicitação para os filtros selecionados.</p>}</div>}
    {modal&&<ModalRevisaoCadastro produtoId={modal.produto} revisaoId={modal.revisao} modo="DIRETORIA" acao={modal.acao} fechar={()=>setModal(null)}
      mover={podeMover?(etapa,dados)=>movimentar(modal.produto,etapa,dados):undefined}
      recusar={podeRecusar?dados=>movimentar(modal.produto,'NAO_APROVADO',dados):undefined}/>}
  </section>;
}
