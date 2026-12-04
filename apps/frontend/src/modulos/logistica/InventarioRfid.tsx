import {DescricaoLocalizacao,descricaoEndereco} from '../../componentes/DescricaoLocalizacao';
import {useEffect, useMemo, useRef, useState} from 'react';
import {Radio, ScanLine, Square} from 'lucide-react';
import {ModalWms} from '../../componentes/ModalWms';
import {ExportarExcel} from '../../componentes/ExportarExcel';
import {requisitarWms} from '../../servicos/api';
import {MonitorItag} from './monitorItag';
import './inventarioRfid.css';

type Status = 'CONTAGEM' | 'SEM_VINCULO' | 'FORA_CONTAGEM' | 'CONFLITO' | 'REVISAR' | 'PENDENTE';
type Etiqueta = {
  epc: string;
  status: Status;
  item_id?: string;
  codigo?: string;
  descricao?: string;
  numero_serie?: string | null;
  localizacao?: string | null;
  quantidade?: number;
};
type ItemImportado = {item_id: number; epc: string; quantidade: number};
type SessaoLeitura = {parar: boolean; monitor?: MonitorItag; iniciou: boolean};
const rotulos: Record<Status, string> = {
  CONTAGEM: 'Na contagem', SEM_VINCULO: 'Sem vínculo', FORA_CONTAGEM: 'Fora da contagem',
  CONFLITO: 'Vínculo divergente', REVISAR: 'Quantidade a revisar', PENDENTE: 'A identificar',
};
const colunas = [
  {chave:'epc',titulo:'EPC'}, {chave:'situacao',titulo:'Situação'}, {chave:'codigo',titulo:'Produto'},
  {chave:'descricao',titulo:'Descrição'}, {chave:'numero_serie',titulo:'Número de série'},
  {chave:'localizacao',titulo:'Localização registrada'}, {chave:'quantidade',titulo:'Quantidade'},
];
const aguardar = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));
const paginaTamanho = 50;

export function InventarioRfid({id, filial, barracao, fechar, revisar}: {
  id: string; filial: string; barracao: string; fechar: () => void; revisar: (itens: ItemImportado[]) => void;
}) {
  const [etiquetas, definirEtiquetas] = useState<Etiqueta[]>([]);
  const [estado, definirEstado] = useState<'parado' | 'conectando' | 'lendo' | 'parando'>('parado');
  const [erro, definirErro] = useState('');
  const [erroVinculo, definirErroVinculo] = useState('');
  const [consulta, definirConsulta] = useState(false);
  const [busca, buscar] = useState('');
  const [filtro, filtrar] = useState<Status | ''>('');
  const [selecionada, selecionar] = useState('');
  const [pagina, mudarPagina] = useState(0);
  const lidas = useRef(new Map<string, Etiqueta>());
  const sessao = useRef<SessaoLeitura | null>(null);
  const identificando = useRef(false);
  const vivo = useRef(true);

  useEffect(() => {
    vivo.current = true;
    const interromper = () => {
      const atual = sessao.current;
      if (!atual) return;
      atual.parar = true;
      if (atual.iniciou) {
        try { atual.monitor?.enviar('parar'); } catch { /* conexão já indisponível */ }
      }
      atual.monitor?.fechar();
    };
    window.addEventListener('pagehide', interromper);
    return () => {
      vivo.current = false;
      window.removeEventListener('pagehide', interromper);
      interromper();
    };
  }, []);

  function atualizar() {
    if (vivo.current) definirEtiquetas([...lidas.current.values()]);
  }

  async function identificar(epcs: string[]) {
    identificando.current = true;
    if (vivo.current) definirConsulta(true);
    if (vivo.current) definirErroVinculo('');
    try {
      for (let i = 0; i < epcs.length && vivo.current; i += 250) {
        const lote = epcs.slice(i, i + 250);
        const itens = await requisitarWms<Etiqueta[]>(`balancos/${id}/itag/identificar`, {epcs:lote});
        const retornados = new Set(itens.map(item => item.epc));
        if (!lote.every(epc => retornados.has(epc))) throw new Error('O Hub retornou uma identificação incompleta.');
        for (const item of itens) {
          if (lidas.current.has(item.epc)) lidas.current.set(item.epc, item);
        }
        atualizar();
      }
    } catch (e) {
      if (vivo.current) definirErroVinculo((e as Error).message);
      return false;
    } finally {
      identificando.current = false;
      if (vivo.current) definirConsulta(false);
    }
    return true;
  }

  async function processarPendentes() {
    if (identificando.current) return;
    while (vivo.current) {
      const lote = [...lidas.current.values()].filter(item => item.status === 'PENDENTE').slice(0,250).map(item => item.epc);
      if (!lote.length || !await identificar(lote)) break;
    }
  }

  function receber(epcs: string[]) {
    const novos = epcs.filter(epc => !lidas.current.has(epc));
    if (!novos.length) return;
    for (const epc of novos) lidas.current.set(epc,{epc,status:'PENDENTE'});
    atualizar();
    void processarPendentes();
  }

  async function ler(atual: SessaoLeitura) {
    if (atual.parar) return;
    const monitor = atual.monitor = new MonitorItag();
    try {
      await monitor.conectar();
      if (atual.parar) return;
      if (await monitor.status() !== 'parado') {
        throw new Error('Já há uma leitura ativa no iTAG Monitor. Encerre essa leitura no Monitor antes de começar.');
      }
      if (atual.parar) return;
      monitor.enviar('limparLeitura');
      if ((await monitor.etiquetas()).length) throw new Error('O Monitor ainda contém etiquetas anteriores. Limpe a leitura no Monitor e tente novamente.');
      if (atual.parar) return;
      monitor.enviar('iniciar');
      atual.iniciou = true;
      if (await monitor.status() !== 'iniciado') throw new Error('O iTAG Monitor não confirmou o início da leitura.');
      if (vivo.current && !atual.parar) definirEstado('lendo');
      while (!atual.parar) {
        receber(await monitor.etiquetas());
        if (!atual.parar) await aguardar(650);
      }
    } finally {
      try {
        if (atual.iniciou && vivo.current) {
          monitor.enviar('parar');
          if (await monitor.status() !== 'parado') throw new Error('O Monitor não confirmou a parada. Encerre a leitura no iTAG Monitor.');
          receber(await monitor.etiquetas());
        }
      } finally {
        monitor.fechar();
      }
    }
  }

  async function iniciar() {
    if (sessao.current) return;
    const atual = {parar:false,iniciou:false};
    sessao.current = atual;
    definirEstado('conectando');
    definirErro('');
    try {
      if (navigator.locks) {
        await navigator.locks.request('hub-inventario-itag', {ifAvailable:true}, async lock => {
          if (!lock) throw new Error('Já há um inventário RFID aberto em outra aba.');
          await ler(atual);
        });
      } else {
        await ler(atual);
      }
    } catch (e) {
      if (vivo.current) definirErro((e as Error).message);
    } finally {
      sessao.current = null;
      if (vivo.current) definirEstado('parado');
    }
  }

  function parar() {
    if (!sessao.current) return;
    sessao.current.parar = true;
    definirEstado('parando');
  }

  function sair() {
    if (sessao.current) { parar(); return; }
    if (!lidas.current.size || window.confirm('Fechar a leitura e descartar a lista de etiquetas desta janela?')) fechar();
  }

  const filtradas = useMemo(() => {
    const termo = busca.trim().toUpperCase();
    return etiquetas.filter(item => (!filtro || item.status === filtro) &&
      [item.epc,item.codigo,item.descricao,item.numero_serie,item.localizacao].some(v => v?.toUpperCase().includes(termo)));
  }, [etiquetas,busca,filtro]);
  const contaveis = etiquetas.filter(item => item.status === 'CONTAGEM' && item.item_id && item.quantidade != null);
  const revisaveis = filtradas.filter(item => item.status === 'CONTAGEM' && item.item_id && item.quantidade != null);
  const semVinculo = etiquetas.filter(item => item.status === 'SEM_VINCULO').length;
  const ocupada = estado !== 'parado' || consulta;
  const alvo = etiquetas.find(item => item.epc === selecionada);

  return <ModalWms titulo="Inventário RFID" fechar={sair}>
    <div className="rfidInventario">
      <header className="rfidCabecalho">
        <Radio aria-hidden="true" size={27}/>
        <div><strong>Filial {filial} · Barracão {barracao}</strong>
          <p>O iTAG Monitor deve estar aberto no dispositivo que executa o Hub no navegador.</p></div>
      </header>
      <div className="wmsActions rfidAcoes">
        {estado === 'parado'
          ? <button className="primary" disabled={consulta} onClick={() => void iniciar()}><ScanLine size={17}/> {etiquetas.length ? 'Continuar leitura' : 'Iniciar leitura'}</button>
          : <button className="ghost" disabled={estado === 'parando'} onClick={parar}><Square size={16}/> {estado === 'parando' ? 'Encerrando…' : 'Parar leitura'}</button>}
        <span role="status">{estado === 'lendo' ? 'Leitura em andamento' : estado === 'conectando' ? 'Conectando ao Monitor…' : estado === 'parando' ? 'Buscando últimas etiquetas…' : 'Pronto para iniciar nesta janela'}</span>
      </div>
      {erro && <p className="wmsErro" role="alert">{erro}</p>}
      {erroVinculo && <p className="wmsErro" role="alert">{erroVinculo} As etiquetas lidas continuam na lista.</p>}
      <dl className="rfidTotais">
        <div><dt>Etiquetas lidas</dt><dd>{etiquetas.length}</dd></div>
        <div><dt>Prontas para contar</dt><dd>{contaveis.length}</dd></div>
        <div><dt>Sem vínculo</dt><dd>{semVinculo}</dd></div>
      </dl>
      <div className="rfidFiltros">
        <label>Pesquisar<input type="search" value={busca} placeholder="EPC, produto, série ou localização" onChange={e => {buscar(e.target.value);mudarPagina(0);}}/></label>
        <label>Situação<select value={filtro} onChange={e => {filtrar(e.target.value as Status | '');mudarPagina(0);}}><option value="">Todas</option>
          {Object.entries(rotulos).map(([status,rotulo]) => <option value={status} key={status}>{rotulo}</option>)}
        </select></label>
        {!!etiquetas.length && <ExportarExcel nome={`inventario-rfid-${id}`} colunas={colunas} linhas={filtradas.map(item => ({...item,situacao:rotulos[item.status]}))}/>}
      </div>
      {!!filtradas.length && <div className="wmsTableScroll"><table className="balancoTabela rfidTabela">
        <thead><tr><th>EPC</th><th>Produto</th><th>Série</th><th>Localização</th><th>Situação</th></tr></thead>
        <tbody>{filtradas.slice(pagina*paginaTamanho,(pagina+1)*paginaTamanho).map(item => <tr key={item.epc} className={selecionada === item.epc ? 'rfidSelecionada' : undefined}>
          <td data-label="EPC"><button className="ghost rfidEpc" type="button" onClick={() => selecionar(item.epc)} aria-pressed={selecionada === item.epc}>{item.epc}</button></td>
          <td data-label="Produto">{item.codigo ? <><strong>{item.codigo}</strong> {item.descricao}</> : '—'}</td>
          <td data-label="Série">{item.numero_serie || '—'}</td>
          <td data-label="Localização">{item.localizacao || '—'}<DescricaoLocalizacao codigo={item.localizacao} endereco={item}/></td>
          <td data-label="Situação">{rotulos[item.status]}</td>
        </tr>)}</tbody>
      </table></div>}
      {!filtradas.length && <p>{etiquetas.length ? 'Nenhuma etiqueta para este filtro.' : 'As etiquetas aparecerão durante a leitura.'}</p>}
      {filtradas.length > paginaTamanho && <footer className="wmsPagination">
        <span>Página {pagina+1} de {Math.ceil(filtradas.length/paginaTamanho)}</span>
        <button className="ghost" disabled={!pagina} onClick={() => mudarPagina(pagina-1)}>Anterior</button>
        <button className="ghost" disabled={(pagina+1)*paginaTamanho >= filtradas.length} onClick={() => mudarPagina(pagina+1)}>Próxima</button>
      </footer>}
      {alvo && <section className="rfidAlvo" aria-label="Etiqueta selecionada">
        <strong>Etiqueta selecionada</strong>
        <input aria-label="EPC selecionado para copiar" readOnly value={alvo.epc} onFocus={e => e.currentTarget.select()}/>
        <button className="ghost" onClick={() => {buscar(alvo.epc);filtrar('');mudarPagina(0);}}>Filtrar este EPC</button>
        <small>Este é o EPC para informar no modo Localizar do coletor. O acionamento por esta tela depende do comando da iTAG.</small>
      </section>}
      <footer className="wmsActions rfidAcoes">
        <button className="ghost" disabled={ocupada || !etiquetas.length} onClick={() => void identificar(etiquetas.map(item => item.epc))}>{consulta ? 'Consultando vínculos…' : 'Atualizar vínculos'}</button>
        <button className="primary" disabled={ocupada || !revisaveis.length || revisaveis.length>10000} onClick={() => revisar(revisaveis.map(item => ({item_id:Number(item.item_id),epc:item.epc,quantidade:item.quantidade!})))}>
          Revisar {revisaveis.length} para contagem
        </button>
        {revisaveis.length>10000 && <small>Filtre a lista para revisar até 10 mil etiquetas por vez.</small>}
        <small>A revisão inclui os itens identificados nesta contagem. Etiquetas pendentes e fora da lista ficam disponíveis no Excel.</small>
      </footer>
    </div>
  </ModalWms>;
}
