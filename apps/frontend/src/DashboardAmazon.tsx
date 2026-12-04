import { useEffect, useState } from 'react';
import { AlertCircle, ArrowDownLeft, CheckCircle2, ChevronLeft, ChevronRight, Clock3, Mail, RefreshCw, Search, X } from 'lucide-react';
import { detalharIntegracaoAmazon, listarIntegracaoAmazon, type RegistroGenerico } from './servicos/api';
import './amazon.css';

const nomes: Record<string, string> = { PENDENTE: 'Aguardando pedido', ERRO: 'Precisa de ajuste', SUCESSO: 'Atualizado', FATURADO: 'Já faturado', SIMULACAO: 'Simulação' };
const dataHora = (data: string) => new Date(data).toLocaleString('pt-BR');
const moeda = (valor: unknown) => Number(valor ?? 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export function DashboardAmazon() {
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
    listarIntegracaoAmazon(status, termo, pagina).then(resposta => {
      if (ativo) { setDados(resposta); setErro(''); }
    }).catch(falha => { if (ativo) setErro(falha.message); })
      .finally(() => { if (ativo) setCarregando(false); });
    return () => { ativo = false; };
  }, [status, termo, pagina, versao]);
  useEffect(() => {
    const timer = window.setInterval(() => { if (!document.hidden) setVersao(valor => valor + 1); }, 30000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!selecionado) return;
    let ativo = true;
    setDetalhe(null);
    detalharIntegracaoAmazon(selecionado).then(resposta => { if (ativo) setDetalhe(resposta); })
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
  return <section className="amazonPainel">
    <header className="amazonCabecalho">
      <div><span className="amazonOrigem"><Mail size={16}/> marketplace@monvizo.com.br</span><h2>Integração Amazon</h2><p>Pedidos, taxas e conciliação com o DECIS</p></div>
      <button className="amazonBotao" disabled={carregando} onClick={() => setVersao(valor => valor + 1)}><RefreshCw size={16}/>Atualizar</button>
    </header>
    {dados.execucoes?.[0] && <div className={dados.execucoes[0].status === 'ERRO' ? 'amazonErro' : 'amazonUltimaExecucao'}>
      <strong>Última execução · {dataHora(dados.execucoes[0].iniciado_em)}</strong>
      <span>{dados.execucoes[0].simulacao ? 'Simulação · ' : ''}{dados.execucoes[0].status === 'ERRO' ? dados.execucoes[0].motivo : dados.execucoes[0].status === 'EXECUTANDO' ? 'Processando a caixa de entrada' : dados.execucoes[0].quantidade + ' mensagens verificadas'}</span>
    </div>}
    <div className="amazonIndicadores">
      {[{ titulo: 'Precisam de ajuste', valor: quantidade('ERRO'), icone: AlertCircle, cor: 'vermelho', filtro: 'ERRO' },
        { titulo: 'Aguardando pedido', valor: quantidade('PENDENTE'), icone: Clock3, cor: 'ambar', filtro: 'PENDENTE' },
        { titulo: 'Atualizados no DECIS', valor: quantidade('SUCESSO'), icone: CheckCircle2, cor: 'verde', filtro: 'SUCESSO' },
        { titulo: 'Já faturados', valor: quantidade('FATURADO'), icone: ArrowDownLeft, cor: 'azul', filtro: 'FATURADO' }].map(card =>
        <button key={card.filtro} className={'amazonIndicador ' + card.cor} onClick={() => { setStatus(card.filtro); setPagina(1); }}>
          <span>{card.titulo}<card.icone size={19}/></span><strong>{card.valor.toLocaleString('pt-BR')}</strong>
        </button>)}
    </div>
    <div className="amazonLista">
      <div className="amazonFiltros"><div className="amazonBusca"><Search size={18}/><input aria-label="Buscar pedido Amazon ou DECIS" value={busca} onChange={evento => setBusca(evento.target.value)} placeholder="Buscar pedido Amazon ou DECIS"/></div>
        <select aria-label="Filtrar situação" value={status} onChange={evento => { setStatus(evento.target.value); setPagina(1); }}>
          <option value="">Todas as situações</option>{Object.entries(nomes).map(([valor, nome]) => <option key={valor} value={valor}>{nome}</option>)}
        </select><span>{dados.total} mensagens</span>
      </div>
      {erro && <p className="amazonErro" role="alert">{erro}</p>}
      <div className="amazonTabela" aria-busy={carregando}><table><thead><tr><th>Pedido Amazon</th><th>Pedido DECIS</th><th>Situação</th><th>Último evento</th><th>Tentativas</th><th>Atualização</th></tr></thead>
        <tbody>{dados.mensagens.map((mensagem: RegistroGenerico) => <tr key={mensagem.id}>
          <td><button className="amazonPedido" onClick={() => { setSelecionado(String(mensagem.id)); setAba('historico'); }}>{mensagem.pedido_amazon || 'Ver mensagem'}</button><small>{mensagem.assunto}</small></td>
          <td>{mensagem.pedido_decis || '—'}</td><td><span className={'amazonStatus ' + mensagem.status}>{nomes[mensagem.status]}</span>{mensagem.financeiro_confirmado && mensagem.status === 'ERRO' && <small>Financeiro confirmado</small>}</td>
          <td className="amazonMotivo">{mensagem.motivo || (mensagem.status === 'SUCESSO' ? 'Atualização concluída e e-mail arquivado' : mensagem.etapa)}</td>
          <td>{mensagem.tentativas}</td><td>{dataHora(mensagem.atualizado_em)}</td>
        </tr>)}</tbody></table>
        {!dados.mensagens.length && <div className="amazonVazio"><Mail size={32}/><h3>{carregando ? 'Carregando mensagens…' : 'Nenhuma mensagem encontrada'}</h3><p>{termo || status ? 'Ajuste a busca ou a situação selecionada.' : 'As mensagens aparecerão após a primeira execução da integração.'}</p></div>}
      </div>
      <footer className="amazonPaginacao"><span>Atualização automática a cada 30 segundos</span><button aria-label="Página anterior" disabled={pagina === 1 || carregando} onClick={() => setPagina(valor => valor - 1)}><ChevronLeft size={17}/></button><span>Página {pagina}</span><button aria-label="Próxima página" disabled={pagina * 40 >= dados.total || carregando} onClick={() => setPagina(valor => valor + 1)}><ChevronRight size={17}/></button></footer>
    </div>
    {selecionado && <div className="amazonOverlay" onClick={() => setSelecionado(null)}><section role="dialog" aria-modal="true" aria-label="Detalhes da integração" className="amazonDetalhe" onClick={evento => evento.stopPropagation()}>
      <header><div><small>Detalhes do processamento</small><h3>{detalhe?.mensagem.pedido_amazon || 'Carregando…'}</h3></div><button autoFocus aria-label="Fechar detalhes" onClick={() => setSelecionado(null)}><X size={20}/></button></header>
      {detalhe && <><div className="amazonTotais"><span>Taxa Amazon<strong>{moeda(detalhe.mensagem.dados_email.tarifas)}</strong></span><span>Valor a receber<strong>{moeda(detalhe.mensagem.dados_email.ganhos)}</strong></span><span>Pedido DECIS<strong>{detalhe.mensagem.pedido_decis || '—'}</strong></span></div>
        <nav className="amazonAbas">{[['historico', 'Histórico'], ['itens', 'Itens e valores'], ['email', 'E-mail original'], ['decis', 'Dados do DECIS']].map(([id, titulo]) => <button key={id} className={aba === id ? 'ativa' : ''} onClick={() => setAba(id)}>{titulo}</button>)}</nav>
        <div className="amazonConteudo">
          {detalhe.mensagem.motivo && <div className="amazonAcao"><AlertCircle size={20}/><div><strong>Ajuste necessário</strong><p>{detalhe.mensagem.motivo}</p><small>Após o ajuste no DECIS, a próxima execução verificará o pedido e atualizará este histórico.</small></div></div>}
          {aba === 'historico' && <ol className="amazonHistorico">{detalhe.eventos.map((evento: RegistroGenerico) => <li key={evento.id} className={evento.resultado === 'ERRO' ? 'falha' : ''}><time>{dataHora(evento.criado_em)}</time><strong>{evento.etapa} · {evento.resultado}</strong><p>{evento.descricao}</p>{Object.keys(evento.dados).length > 0 && <details><summary>Ver dados da operação</summary><pre>{JSON.stringify(evento.dados, null, 2)}</pre></details>}</li>)}</ol>}
          {aba === 'itens' && (detalhe.mensagem.dados_email.itens ?? []).map((item: RegistroGenerico) => <article className="amazonItem" key={item.sku}><strong>{item.sku}</strong><p>{item.item}</p><dl><dt>Preço</dt><dd>{moeda(item.preco)}</dd><dt>Envio</dt><dd>{moeda(item.envio)}</dd><dt>Tarifa</dt><dd>{moeda(item.tarifa)}</dd><dt>Ganhos</dt><dd>{moeda(item.ganhos)}</dd></dl></article>)}
          {aba === 'email' && <><small>{detalhe.mensagem.remetente}</small><h4>{detalhe.mensagem.assunto}</h4><pre className="amazonEmail">{detalhe.mensagem.corpo}</pre></>}
          {aba === 'decis' && <pre>{JSON.stringify(detalhe.mensagem.dados_decis, null, 2)}</pre>}
        </div></>}
    </section></div>}
  </section>;
}
