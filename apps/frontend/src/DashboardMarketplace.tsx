import { useEffect, useState } from 'react';
import { AlertCircle, ArrowDownLeft, CheckCircle2, ChevronLeft, ChevronRight, Clock3, Mail, RefreshCw, Search, X } from 'lucide-react';
import { detalharIntegracaoMarketplace, listarIntegracaoMarketplace, type RegistroGenerico } from './servicos/api';
import './amazon.css';
import './marketplace.css';

const nomes: Record<string, string> = { PENDENTE: 'Aguardando pedido', ERRO: 'Precisa de ajuste', SUCESSO: 'Atualizado', FATURADO: 'Já faturado', SIMULACAO: 'Simulação' };
const dataHora = (data: string) => new Date(data).toLocaleString('pt-BR');
const moeda = (valor: unknown) => Number(valor ?? 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export function DashboardMarketplace() {
  const [canal, setCanal] = useState('');
  const [status, setStatus] = useState('');
  const [busca, setBusca] = useState('');
  const [termo, setTermo] = useState('');
  const [pagina, setPagina] = useState(1);
  const [versao, setVersao] = useState(0);
  const [dados, setDados] = useState<RegistroGenerico>({ mensagens: [], resumo: [], total: 0 });
  const [detalhe, setDetalhe] = useState<RegistroGenerico | null>(null);
  const [selecionado, setSelecionado] = useState<string | null>(null);
  const [aba, setAba] = useState('historico');
  const [erro, setErro] = useState('');
  const [carregando, setCarregando] = useState(true);
  useEffect(() => {
    const timer = window.setTimeout(() => { setTermo(busca.trim()); setPagina(1); }, 350);
    return () => window.clearTimeout(timer);
  }, [busca]);
  useEffect(() => {
    let ativo = true;
    setCarregando(true);
    listarIntegracaoMarketplace(canal, status, termo, pagina).then(resposta => {
      if (ativo) { setDados(resposta); setErro(''); }
    }).catch(falha => { if (ativo) setErro(falha.message); })
      .finally(() => { if (ativo) setCarregando(false); });
    return () => { ativo = false; };
  }, [canal, status, termo, pagina, versao]);
  useEffect(() => {
    const timer = window.setInterval(() => { if (!document.hidden) setVersao(valor => valor + 1); }, 30000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!selecionado) return;
    let ativo = true;
    setDetalhe(null);
    detalharIntegracaoMarketplace(selecionado).then(resposta => { if (ativo) setDetalhe(resposta); })
      .catch(falha => { if (ativo) setErro(falha.message); });
    return () => { ativo = false; };
  }, [selecionado, versao]);
  useEffect(() => {
    if (!selecionado) return;
    const tecla = (evento: KeyboardEvent) => { if (evento.key === 'Escape') setSelecionado(null); };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [selecionado]);
  const quantidade = (situacao: string) => Number(dados.resumo.find((linha: RegistroGenerico) => linha.status === situacao)?.quantidade ?? 0);
  return <section className="amazonPainel marketplacePainel">
    <div className="marketplaceBarra">
      <div className="marketplaceAtualizacao"><span className="marketplaceSinal"/><span>Pedidos e conciliação</span>
        {dados.execucoes?.[0] && <><span className="marketplaceSeparador">/</span><span>Última execução <strong>{dataHora(dados.execucoes[0].iniciado_em)}</strong></span></>}
      </div>
      <button className="amazonBotao" disabled={carregando} onClick={() => setVersao(valor => valor + 1)}><RefreshCw size={16} className={carregando ? 'marketplaceGirando' : ''}/>{carregando ? 'Atualizando…' : 'Atualizar'}</button>
    </div>
    {dados.execucoes?.[0]?.status === 'ERRO' && <div className="amazonErro" role="alert">Última execução: {dados.execucoes[0].motivo || 'Confira os detalhes no histórico.'}</div>}
    <div className="amazonIndicadores">
      {[{ titulo: 'Precisam de ajuste', valor: quantidade('ERRO'), icone: AlertCircle, cor: 'vermelho', filtro: 'ERRO' },
        { titulo: 'Aguardando pedido', valor: quantidade('PENDENTE'), icone: Clock3, cor: 'ambar', filtro: 'PENDENTE' },
        { titulo: 'Atualizados no DECIS', valor: quantidade('SUCESSO'), icone: CheckCircle2, cor: 'verde', filtro: 'SUCESSO' },
        { titulo: 'Já faturados', valor: quantidade('FATURADO'), icone: ArrowDownLeft, cor: 'azul', filtro: 'FATURADO' }].map(card =>
        <button key={card.filtro} aria-pressed={status === card.filtro} className={'amazonIndicador ' + card.cor + (status === card.filtro ? ' marketplaceSelecionado' : '')} onClick={() => { setStatus(status === card.filtro ? '' : card.filtro); setPagina(1); }}>
          <span>{card.titulo}<card.icone size={19}/></span><strong>{card.valor.toLocaleString('pt-BR')}</strong><small>{card.filtro === 'ERRO' ? 'Requerem atenção da equipe' : card.filtro === 'PENDENTE' ? 'Aguardando localização no DECIS' : card.filtro === 'SUCESSO' ? 'Integração concluída' : 'Já possuem nota vinculada'}</small>
        </button>)}
    </div>
    <div className="amazonLista"><div className="marketplaceListaTitulo"><div><h2>Pedidos integrados</h2><p>Consulte o resultado e abra um pedido para acompanhar o histórico.</p></div><span>{Number(dados.total).toLocaleString('pt-BR')} {Number(dados.total) === 1 ? 'registro' : 'registros'}</span></div>
      <div className="amazonFiltros"><div className="amazonBusca"><Search size={18}/><input aria-label="Buscar pedido do marketplace ou DECIS" value={busca} onChange={evento => setBusca(evento.target.value)} placeholder="Buscar pedido do marketplace ou DECIS"/></div>
        <select aria-label="Filtrar marketplace" value={canal} onChange={evento => { setCanal(evento.target.value); setPagina(1); setSelecionado(null); }}>
          <option value="">Todos os marketplaces</option><option value="AMAZON">Amazon</option><option value="MERCADO_LIVRE">Mercado Livre</option>
        </select><select aria-label="Filtrar situação" value={status} onChange={evento => { setStatus(evento.target.value); setPagina(1); }}>
          <option value="">Todas as situações</option>{Object.entries(nomes).map(([valor, nome]) => <option key={valor} value={valor}>{nome}</option>)}
        </select>{(canal || status || busca) && <button className="marketplaceLimpar" onClick={() => { setCanal(''); setStatus(''); setBusca(''); setPagina(1); }}>Limpar filtros</button>}
      </div>
      {erro && <p className="amazonErro" role="alert">{erro}</p>}
      <div className="amazonTabela" aria-busy={carregando}><table><thead><tr><th>Marketplace</th><th>Pedido no marketplace</th><th>Pedido DECIS</th><th>Situação</th><th>Último evento</th><th>Tentativas</th><th>Atualização</th></tr></thead>
        <tbody>{dados.mensagens.map((mensagem: RegistroGenerico) => <tr key={mensagem.id}>
          <td><span className={'marketplaceCanal ' + (mensagem.canal === 'MERCADO_LIVRE' ? 'meli' : 'amazon')}>{mensagem.canal === 'MERCADO_LIVRE' ? 'Mercado Livre' : 'Amazon'}</span></td><td><button className="amazonPedido" onClick={() => { setSelecionado(String(mensagem.id)); setAba('historico'); }}>{mensagem.pedido_amazon || 'Ver mensagem'}</button><small>{mensagem.assunto}</small></td>
          <td>{mensagem.pedido_decis || '—'}</td><td><span className={'amazonStatus ' + mensagem.status}>{nomes[mensagem.status]}</span>{mensagem.financeiro_confirmado && mensagem.status === 'ERRO' && <small>Financeiro confirmado</small>}</td>
          <td className="amazonMotivo">{mensagem.motivo || (mensagem.status === 'SUCESSO' ? mensagem.canal === 'MERCADO_LIVRE' ? 'Integração concluída' : 'Atualização concluída e e-mail arquivado' : mensagem.etapa)}</td>
          <td>{mensagem.tentativas}</td><td>{dataHora(mensagem.atualizado_em)}</td>
        </tr>)}</tbody></table>
        {!dados.mensagens.length && <div className="amazonVazio"><Mail size={32}/><h3>{carregando ? 'Carregando registros…' : 'Nenhum registro encontrado'}</h3><p>{termo || status ? 'Ajuste a busca ou a situação selecionada.' : 'Os registros aparecerão após a primeira execução de cada integração.'}</p></div>}
      </div>
      <footer className="amazonPaginacao"><span>Monitor atualizado a cada 30 segundos</span><button aria-label="Página anterior" disabled={pagina === 1 || carregando} onClick={() => setPagina(valor => valor - 1)}><ChevronLeft size={17}/></button><span>Página {pagina}</span><button aria-label="Próxima página" disabled={pagina * 40 >= dados.total || carregando} onClick={() => setPagina(valor => valor + 1)}><ChevronRight size={17}/></button></footer>
    </div>
    {selecionado && <div className="amazonOverlay" onClick={() => setSelecionado(null)}><section role="dialog" aria-modal="true" aria-label="Detalhes da integração" className="amazonDetalhe" onClick={evento => evento.stopPropagation()}>
      <header><div><small>Detalhes do processamento</small><h3>{detalhe?.mensagem.pedido_amazon || 'Carregando…'}</h3></div><button autoFocus aria-label="Fechar detalhes" onClick={() => setSelecionado(null)}><X size={20}/></button></header>
      {detalhe && <><div className="amazonTotais">{detalhe.mensagem.canal === "MERCADO_LIVRE" && <><span>Taxa original<strong>{moeda(detalhe.mensagem.dados_email.taxaOriginal)}</strong></span><span>Desconto dos produtos<strong>{moeda(detalhe.mensagem.dados_email.descontoProdutos)}</strong></span></>}<span>Taxa ajustada<strong>{moeda(detalhe.mensagem.dados_email.tarifas)}</strong></span><span>Valor a receber<strong>{moeda(detalhe.mensagem.dados_email.ganhos)}</strong></span><span>Pedido DECIS<strong>{detalhe.mensagem.pedido_decis || '—'}</strong></span></div>
        <nav className="amazonAbas">{[['historico', 'Histórico'], ['itens', 'Itens e valores'], ['email', 'Dados de origem'], ['decis', 'Dados do DECIS']].map(([id, titulo]) => <button key={id} className={aba === id ? 'ativa' : ''} onClick={() => setAba(id)}>{titulo}</button>)}</nav>
        <div className="amazonConteudo">
          {detalhe.mensagem.motivo && <div className="amazonAcao"><AlertCircle size={20}/><div><strong>Ajuste necessário</strong><p>{detalhe.mensagem.motivo}</p><small>Após o ajuste no DECIS, a próxima execução verificará o pedido e atualizará este histórico.</small></div></div>}
          {aba === 'historico' && <ol className="amazonHistorico">{detalhe.eventos.map((evento: RegistroGenerico) => <li key={evento.id} className={evento.resultado === 'ERRO' ? 'falha' : ''}><time>{dataHora(evento.criado_em)}</time><strong>{evento.etapa} · {evento.resultado}</strong><p>{evento.descricao}</p>{Object.keys(evento.dados).length > 0 && <details><summary>Ver dados da operação</summary><pre>{JSON.stringify(evento.dados, null, 2)}</pre></details>}</li>)}</ol>}
          {aba === 'itens' && (detalhe.mensagem.dados_email.itens ?? []).map((item: RegistroGenerico) => <article className="amazonItem" key={item.sku ?? `${item.ITEM}:${item.SEQUENCIA}`}><strong>{item.sku ?? `Equipamento ${item.ITEM}`}</strong><p>{item.item ?? item.DESCRICAO}</p><dl><dt>Preço</dt><dd>{moeda(item.preco)}</dd><dt>Envio</dt><dd>{moeda(item.envio)}</dd><dt>Tarifa</dt><dd>{moeda(item.tarifa)}</dd><dt>Ganhos</dt><dd>{moeda(item.ganhos)}</dd></dl></article>)}
          {aba === 'email' && <><small>{detalhe.mensagem.remetente}</small><h4>{detalhe.mensagem.assunto}</h4><pre className="amazonEmail">{detalhe.mensagem.corpo}</pre></>}
          {aba === 'decis' && <pre>{JSON.stringify(detalhe.mensagem.dados_decis, null, 2)}</pre>}
        </div></>}
    </section></div>}
  </section>;
}
