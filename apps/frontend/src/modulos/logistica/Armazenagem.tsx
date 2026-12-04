import {DescricaoLocalizacao,descricaoEndereco} from '../../componentes/DescricaoLocalizacao';
import {CampoLeitura} from '../../componentes/CampoLeitura';
import {ModalWms} from '../../componentes/ModalWms';
import {ConferenciaEstoque} from './ConferenciaEstoque';
import { FormEvent, useEffect, useRef, useState } from 'react';
import { Boxes, MapPin, RefreshCw, Search, X, Radio, ArrowRightLeft, ClipboardList } from 'lucide-react';
import { RegistroGenerico as Linha, requisitarWms, UsuarioLogado } from '../../servicos/api';
import './armazenagem.css';
import {ExportarExcel} from '../../componentes/ExportarExcel';
import {MapaArmazem} from './MapaArmazem';

const telas: Record<string, [string,string,string]> = {
  logisticaProdutos:['Produtos','Cadastro central compartilhado e controle RFID.','produtos'],
  logisticaEstoque:['Estoque fisico','Quantidade, serie e EPC por localizacao.','estoque'],
  logisticaEnderecos:['Enderecos','Estrutura do armazem: filial, barracao, corredor e posicao.','enderecos'],
  logisticaEnderecamento:['Enderecamento','Localize produtos e registre a posicao fisica.','estoque'],
  logisticaMovimentos:['Historico de localizacoes','Ultima localizacao e rastreabilidade dos registros anteriores.','movimentos'],
  logisticaContagens:['Inventario e Balanco','Contagem livre ou lista previamente definida.','contagens'],
  logisticaMapa:['Mapa 3D do armazem','Selecione uma posicao para consultar o estoque fisico.','mapa']
};
const numero=(v:unknown)=>Number(v??0).toLocaleString('pt-BR',{maximumFractionDigits:4});
const data=(v:unknown)=>v?new Date(String(v)).toLocaleString('pt-BR'):'-';
const rotulosJobs:Record<string,string>={SALDOS:'Saldo fisico',CADASTROS:'Produtos e enderecos',CONCILIACAO:'Conciliacao completa',CONFERENCIA:'Conferência por série / EPC'};
type Campo={nome:string;rotulo:string;tipo?:string;opcoes?:Linha[];obrigatorio?:boolean;consulta?:string};

function PesquisaWms({campo,valor,alterar}:{campo:Campo;valor:unknown;alterar:(v:string)=>void}){
  const [busca,setBusca]=useState(''),[opcoes,setOpcoes]=useState<Linha[]>([]),[erro,setErro]=useState('');
  useEffect(()=>{let ativo=true;const timer=setTimeout(()=>{
    requisitarWms(`${campo.consulta}&busca=${encodeURIComponent(busca)}`).then(r=>{if(ativo){setOpcoes(r);setErro('');}}).catch(e=>{if(ativo)setErro(e.message);});
  },250);return()=>{ativo=false;clearTimeout(timer);};},[busca,campo.consulta]);
  return <><CampoLeitura tipoLeitura="MISTO" rotulo={campo.rotulo} aria-label={`Pesquisar ${campo.rotulo}`} placeholder="Pesquisar código, EPC ou localização" valor={busca} alterar={setBusca}/>
    <select required value={String(valor??'')} onChange={e=>alterar(e.target.value)}><option value="">Selecione</option>{opcoes.map(o=><option key={o.id} value={o.id}>{o.codigo_interno?`${o.codigo_interno} · ${o.nome_interno} · ${o.localizacao??'Sem endereco'} · ${o.epc||o.numero_serie||''}`:`${o.localizacao}${descricaoEndereco(o)?' · '+descricaoEndereco(o):''}`}</option>)}</select><DescricaoLocalizacao codigo={opcoes.find(o=>String(o.id)===String(valor))?.localizacao} endereco={opcoes.find(o=>String(o.id)===String(valor))}/>{erro&&<small role="alert">{erro}</small>}</>;
}

function Formulario({titulo,campos,inicial,fechar,salvar,ocupado}:{titulo:string;campos:Campo[];inicial?:Linha;fechar:()=>void;salvar:(d:Linha)=>Promise<void>;ocupado:boolean}){
  const [dados,setDados]=useState<Linha>(inicial??{});
  useEffect(()=>{const key=(e:KeyboardEvent)=>{if(e.key==='Escape'&&!ocupado)fechar();};document.addEventListener('keydown',key);return()=>document.removeEventListener('keydown',key);},[ocupado,fechar]);
  function enviar(e:FormEvent){e.preventDefault();void salvar(dados);}
  return <div className="wmsOverlay"><section role="dialog" aria-modal="true" aria-label={titulo} className="wmsDialog">
    <header><h2>{titulo}</h2><button type="button" aria-label="Fechar" onClick={fechar} disabled={ocupado}><X size={20}/></button></header>
    <form onSubmit={enviar}><div className="wmsCampos">{campos.map(c=><label key={c.nome}>{c.rotulo}
      {c.consulta?<PesquisaWms campo={c} valor={dados[c.nome]} alterar={v=>setDados({...dados,[c.nome]:v})}/>:c.opcoes?<select required={c.obrigatorio!==false} value={dados[c.nome]??''} onChange={e=>setDados({...dados,[c.nome]:e.target.value})}><option value="">Selecione</option>{c.opcoes.map(o=><option key={o.id} value={o.id}>{o.rotulo??o.localizacao??o.nome_interno??o.id}</option>)}</select>:
      <input autoFocus={c===campos[0]} required={c.obrigatorio!==false} type={c.tipo??'text'} min={c.tipo==='number'?0:undefined} step={c.tipo==='number'?'0.0001':undefined} value={dados[c.nome]??''} onChange={e=>setDados({...dados,[c.nome]:e.target.value})}/>}
    </label>)}</div><footer><button type="button" className="ghost" disabled={ocupado} onClick={fechar}>Voltar</button><button disabled={ocupado}>{ocupado?'Salvando...':'Confirmar'}</button></footer></form>
  </section></div>;
}

export function Armazenagem({tela,usuario}:{tela:string;usuario?:UsuarioLogado|null}){
  const [titulo,subtitulo,recurso]=telas[tela];
 const [identificacaoContagem,IC]=useState('');
 const [paginaHistorico,PH]=useState(0),[paginaContagem,PC]=useState(0);
 const [ferramenta,FT]=useState('');
  const [linhas,setLinhas]=useState<Linha[]>([]),[busca,setBusca]=useState(''),[filial,setFilial]=useState('');
  const [filtro,setFiltro]=useState({busca:'',filial:''}),[pagina,setPagina]=useState(0),[versao,setVersao]=useState(0);
  const [carregando,setCarregando]=useState(false),[ocupado,setOcupado]=useState(false),[erro,setErro]=useState(''),[mensagem,setMensagem]=useState('');
  const [form,setForm]=useState<{titulo:string;campos:Campo[];inicial?:Linha;salvar:(d:Linha)=>Promise<void>}|null>(null);
  const [selecionados,setSelecionados]=useState<string[]>([]),[sessao,setSessao]=useState<Linha|null>(null),[itens,setItens]=useState<Linha[]>([]);
  const [selecaoIntegracao,setSelecaoIntegracao]=useState<Record<string,Linha>>({}),[historico,setHistorico]=useState<Linha[]|null>(null),[ultimasSync,setUltimasSync]=useState<Linha[]>([]);
  const [filtroHistorico,setFiltroHistorico]=useState<Record<string,string>>({});
  const [agenda,setAgenda]=useState<Linha>({agendamentos:[],pendencias:[]}),[erroAgenda,setErroAgenda]=useState('');
  const [rfid,setRfid]=useState(false),[leituras,setLeituras]=useState<string[]>([]),[conexao,setConexao]=useState('Desconectado');
  const [socketUrl,setSocketUrl]=useState('ws://localhost:9098');
  const [epcs,setEpcs]=useState<Linha[]>([]);
  const [decis,setDecis]=useState(false),[conexoesDecis,setConexoesDecis]=useState<Linha[]>([]),[conexaoDecis,setConexaoDecis]=useState(''),[empresaDecis,setEmpresaDecis]=useState('1'),[previaDecis,setPreviaDecis]=useState<Linha|null>(null);
  const ws=useRef<WebSocket|null>(null);
  const operar=Boolean(usuario?.superadmin||usuario?.administrador||usuario?.permissoes?.includes('LOGISTICA_WMS_ALTERAR'));
  const integrar=Boolean(usuario?.superadmin||usuario?.administrador||usuario?.permissoes?.includes('LOGISTICA_WMS_INTEGRAR'));
  useEffect(()=>{
    let atual=true;setCarregando(true);setErro('');
    if(recurso==='mapa'){setLinhas([]);setCarregando(false);return;}
    requisitarWms(`${recurso}?${new URLSearchParams({...filtro,pagina:String(pagina)})}`).then(r=>{if(atual)setLinhas(r);}).catch(e=>{if(atual)setErro(e.message);}).finally(()=>{if(atual)setCarregando(false);});
    return()=>{atual=false;};
  },[recurso,filtro,pagina,versao]);
  useEffect(()=>()=>{ws.current?.close();},[]);
  useEffect(()=>{requisitarWms('decis/status').then(setUltimasSync).catch(()=>{});},[versao]);
  useEffect(()=>{if(!decis)return;let atual=true;const ler=()=>{requisitarWms<Linha>('decis/agendamentos').then(r=>{if(atual){setAgenda(r);setErroAgenda('');}}).catch(e=>{if(atual)setErroAgenda(e.message);});};ler();const timer=setInterval(ler,30000);return()=>{atual=false;clearInterval(timer);};},[decis,versao]);
  function selecionar(l:Linha,marcado:boolean){setPreviaDecis(null);setSelecaoIntegracao(atual=>{const proxima={...atual};if(marcado)proxima[l.id]=l;else delete proxima[l.id];return proxima;});
    if(recurso==='estoque')setSelecionados(atual=>marcado?[...new Set([...atual,String(l.id)])]:atual.filter(id=>id!==String(l.id)));
  }
  const escopoDecis=recurso==='enderecos'||recurso==='mapa'?'enderecos':recurso==='estoque'?'estoque':'produtos';
  function dadosIntegracao(){const valores=Object.values(selecaoIntegracao);return {conexao_id:Number(conexaoDecis),empresa_decis:Number(empresaDecis),escopo:escopoDecis,
    produto_ids:escopoDecis==='enderecos'?[]:[...new Set(valores.map(l=>Number(l.produto_id??l.id)))],
    endereco_ids:escopoDecis==='enderecos'?valores.map(l=>Number(l.id)):[],filial:filtro.filial||undefined};}
  async function abrirIntegracao(l?:Linha){await executar(async()=>{if(l){setSelecaoIntegracao({[l.id]:l});setPreviaDecis(null);}const c=await requisitarWms('decis/conexoes');setConexoesDecis(c);setConexaoDecis(atual=>atual||c[0]?.id||'');setDecis(true);});}
  async function verHistorico(l?:Linha){await executar(async()=>{const query=new URLSearchParams({...filtro,...(l?{produto_id:String(l.produto_id??l.id)}:{})});setHistorico(await requisitarWms(`movimentos?${query}`));setFiltroHistorico(Object.fromEntries(query));PH(0);});}
  async function executar(acao:()=>Promise<void>){if(ocupado)return;setOcupado(true);setErro('');setMensagem('');try{await acao();setVersao(v=>v+1);}catch(e){setErro(e instanceof Error?e.message:'Falha na operacao.');}finally{setOcupado(false);}}
  function abrir(titulo:string,campos:Campo[],salvar:(d:Linha)=>Promise<void>,inicial?:Linha){setErro('');setForm({titulo,campos,salvar,inicial});}
  async function salvarForm(d:Linha){await executar(async()=>{await form!.salvar(d);setForm(null);setMensagem('Operacao registrada.');});}
  function cadastrarEndereco(){abrir('Novo endereco',[
    {nome:'filial',rotulo:'Codigo filial'},{nome:'nome_filial',rotulo:'Nome filial'},
    {nome:'barracao',rotulo:'Codigo barracao'},{nome:'descricao_barracao',rotulo:'Descricao barracao',obrigatorio:false},
    {nome:'corredor',rotulo:'Codigo corredor'},{nome:'descricao_corredor',rotulo:'Descricao corredor',obrigatorio:false},
    {nome:'prateleira',rotulo:'Codigo prateleira'},{nome:'descricao_prateleira',rotulo:'Descricao prateleira',obrigatorio:false},
    {nome:'celula',rotulo:'Celula (ex.: 2408)'},{nome:'descricao_posicao',rotulo:'Descricao posicao',obrigatorio:false},
    {nome:'capacidade',rotulo:'Capacidade em unidades',tipo:'number',obrigatorio:false}
  ],async d=>{await requisitarWms('enderecos',{...d,capacidade:d.capacidade?Number(d.capacidade):null});},{filial});}
  async function transferir(l:Linha){
    abrir(l.endereco_id?'Transferir localizacao':'Enderecar estoque',[
      {nome:'destino_id',rotulo:'Localizacao de destino',consulta:`enderecos?filial=${encodeURIComponent(l.filial)}`},
      {nome:'quantidade',rotulo:'Quantidade',tipo:'number'},{nome:'motivo',rotulo:'Motivo'}
    ],async d=>{await requisitarWms('transferencias',{...d,chave:crypto.randomUUID(),estoque_id:Number(l.id),destino_id:Number(d.destino_id),quantidade:Number(d.quantidade)});},{quantidade:l.quantidade});
  }
  function novaContagem(){abrir('Abrir Inventario / Balanco',[
    {nome:'tipo',rotulo:'Tipo',opcoes:[{id:'INVENTARIO',rotulo:'Inventario - contagem livre'},{id:'BALANCO',rotulo:'Balanco - itens selecionados no estoque'}]},
    {nome:'filial',rotulo:'Filial'},{nome:'descricao',rotulo:'Descricao'}
  ],async d=>{const s=await requisitarWms<Linha>('contagens',{...d,estoque_ids:selecionados.map(Number)});setSessao(s);IC('');PC(0);setItens(await requisitarWms(`contagens/${s.id}`));},{filial});}
  async function abrirSessao(s:Linha){await executar(async()=>{setItens(await requisitarWms(`contagens/${s.id}`));setSessao(s);IC('');PC(0);});}
  function contarItemRetrato(i:Linha){abrir('Contar produto do Balanço',[{nome:'quantidade',rotulo:'Quantidade encontrada',tipo:'number'}],async d=>{await requisitarWms(`contagens/${sessao!.id}/itens/${i.id}/contar`,{quantidade:Number(d.quantidade),chave:crypto.randomUUID()});setItens(await requisitarWms(`contagens/${sessao!.id}`));},{quantidade:i.contado??''});}
  function contar(id?:string){if(!sessao)return;abrir('Registrar contagem',[
    {nome:'estoque_id',rotulo:'Produto / EPC / localizacao',consulta:`estoque?filial=${encodeURIComponent(sessao.filial)}`},{nome:'quantidade',rotulo:'Quantidade contada (total)',tipo:'number'}
  ],async d=>{await requisitarWms(`contagens/${sessao.id}/contar`,{...d,chave:crypto.randomUUID(),estoque_id:Number(d.estoque_id),quantidade:Number(d.quantidade)});setItens(await requisitarWms(`contagens/${sessao.id}`));},{estoque_id:id});}
  function conectar(){
    try{if(ws.current)ws.current.close();const url=new URL(socketUrl);if(!['ws:','wss:'].includes(url.protocol))throw new Error('Use uma URL WebSocket valida.');
      const socket=new WebSocket(url);ws.current=socket;setConexao('Conectando...');
      socket.onopen=()=>{if(ws.current===socket)setConexao('Conectado');};socket.onclose=()=>{if(ws.current===socket)setConexao('Desconectado');};socket.onerror=()=>{if(ws.current!==socket)return;setConexao('Falha de conexao');setErro('Nao foi possivel conectar ao iTAG Monitor. Confira o endereco do leitor.');};
      socket.onmessage=e=>{
        if(ws.current!==socket)return;
        const texto=String(e.data);let tags:string[]=[];
        try{const json=JSON.parse(texto);tags=(Array.isArray(json)?json:json.epcs??json.tags??[]).map((x:any)=>typeof x==='string'?x:x.epc??'');}catch{tags=texto.split(/[\s,;]+/);}
        const validas=tags.map(x=>String(x).trim().toUpperCase()).filter(x=>/^(?:[A-F0-9]{2}){4,64}$/.test(x));
        if(validas.length)setLeituras(ant=>[...new Set([...ant,...validas])].slice(0,10000));
      };
    }catch(e){setErro(e instanceof Error?e.message:'Falha no leitor.');}
  }
  async function lerContagem(){if(!sessao)return;await executar(async()=>{
    let contados=0;const naoLocalizados:string[]=[];
    for(const epc of leituras){const achados=await requisitarWms(`estoque?${new URLSearchParams({filial:sessao.filial,busca:epc})}`);const item=achados.find(x=>x.epc===epc);
      if(!item){naoLocalizados.push(epc);continue;}
      await requisitarWms(`contagens/${sessao.id}/contar`,{chave:crypto.randomUUID(),estoque_id:Number(item.id),quantidade:1});contados++;
    }
    setItens(await requisitarWms(`contagens/${sessao.id}`));setMensagem(`${contados} EPCs contados. ${naoLocalizados.length} sem vinculo no estoque.`);
  });}
  async function carregarHistoricoExcel(){const todas:Linha[]=[];let p=0,total=1;while(todas.length<total){const r=await requisitarWms(`movimentos?${new URLSearchParams({...filtroHistorico,exportar:"1",pagina:String(p)})}`);total=Number(r[0]?.total??0);if(!r.length)break;todas.push(...r);p++;}if(todas.length!==total)throw new Error("A consulta mudou durante a exportação. Tente novamente.");return todas;}
  async function carregarExcel(){const todas:Linha[]=[];let p=0,total=1;while(todas.length<total){const r=await requisitarWms(`${recurso}?${new URLSearchParams({...filtro,exportar:'1',pagina:String(p)})}`);total=Number(r[0]?.total??0);if(!r.length)break;todas.push(...r.map(l=>({...l,codigo_interno:l.codigo_erp_decis||l.codigo_interno})));p++;}if(todas.length!==total)throw new Error('A consulta mudou durante a exportação. Tente novamente.');return todas;}
  const total=Number(linhas[0]?.total??0);
 const itensContagemFiltrados=itens.filter(i=>!identificacaoContagem||[i.epc,i.numero_serie,i.codigo_erp_decis,i.codigo_interno,i.ean_gtin].some(v=>String(v??'').toUpperCase()===identificacaoContagem.trim().toUpperCase()));
  const campos: [string,string][] = recurso==='produtos'?[['codigo_interno','Produto'],['nome_interno','Descricao'],['referencia','Referencia'],['ean_gtin','EAN'],['obriga_epc','Obriga EPC']]:
    recurso==='enderecos'?[['localizacao','Localizacao'],['nome_filial','Filial'],['barracao','Barracao'],['corredor','Corredor'],['prateleira','Prateleira'],['celula','Celula'],['quantidade','Quantidade'],['capacidade','Capacidade']]:
    recurso==='movimentos'?[['criado_em','Data'],['codigo_interno','Produto'],['origem','Origem'],['destino','Destino'],['quantidade','Quantidade'],['responsavel','Responsavel'],['motivo','Motivo']]:
    recurso==='contagens'?[['tipo','Tipo'],['descricao','Descricao'],['filial','Filial'],['status','Situacao'],['itens','Itens'],['contados','Contados']]:
    [['id','ID'],['filial','Filial'],['codigo_interno','Produto'],['nome_interno','Descricao'],['numero_serie','Serie'],['epc','EPC'],['localizacao','Localizacao'],['quantidade','Quantidade'],['divergencia_erp','Conciliacao ERP'],['atualizado_em','Atualizado em']];
  return <section className="wmsPage">
    {recurso==='mapa'&&<div className="wmsActions"><button className="ghost" onClick={()=>FT('enderecos')}>Endereços</button><button className="ghost" onClick={()=>FT('enderecamento')}>Endereçamento / localizar estoque</button></div>}<header className="wmsHero"><div><span className="wmsEyebrow">LOGISTICA / ARMAZENAGEM</span><h1>{titulo}</h1><p>{subtitulo}</p></div><Boxes size={48}/></header>
    {erro&&<div role="alert" className="wmsErro">{erro}</div>}{mensagem&&<div role="status" className="wmsMensagem">{mensagem}</div>}
    {recurso==='estoque'&&<div className="wmsPanel"><strong>Localize → selecione → opere</strong><p>Pesquise por código, EAN, série ou EPC. Use Endereçar para definir a posição; Histórico mostra as localizações anteriores. Para Balanço, selecione os itens da mesma filial e clique em Nova contagem.</p></div>}
    {recurso==='contagens'&&<div className="wmsPanel"><strong>Qual contagem você precisa?</strong><p>Inventário: abra a sessão e registre os itens encontrados. Balanço: selecione primeiro os itens no Estoque Físico. Ao concluir, consulte as diferenças antes de finalizar.</p></div>}
    {recurso!=='mapa'&&<form className="wmsToolbar" onSubmit={e=>{e.preventDefault();setFiltro({busca,filial});setPagina(0);setSelecaoIntegracao({});setSelecionados([]);setPreviaDecis(null);}}>
      <label><span>Filial</span><input value={filial} placeholder="Todas" onChange={e=>setFilial(e.target.value)}/></label>
      <label className="wmsBusca"><span>Pesquisar</span><input value={busca} placeholder="Produto, EPC ou localizacao" onChange={e=>setBusca(e.target.value)}/></label>
      <button><Search size={16}/> Filtrar</button><button type="button" className="ghost" onClick={()=>setVersao(v=>v+1)} aria-label="Atualizar"><RefreshCw size={17}/></button>
      {tela==='logisticaEnderecos'&&operar&&<button type="button" onClick={cadastrarEndereco}>Novo endereco</button>}
      {(tela==='logisticaContagens'||tela==='logisticaEstoque')&&operar&&<button type="button" onClick={novaContagem}><ClipboardList size={16}/> Nova contagem</button>}
      <button type="button" className="ghost wmsIntegracaoRfidLegada" onClick={()=>setRfid(!rfid)}><Radio size={16}/> RFID / ITAG</button>
      {integrar&&<button type="button" className="ghost" disabled={ocupado} onClick={()=>void abrirIntegracao()}>Integracao Decis</button>}
      {recurso==='estoque'&&<button type="button" className="ghost" disabled={ocupado} onClick={()=>void verHistorico()}>Historico de localizacoes</button>}
    </form>}
    {decis&&<section className="wmsPanel"><header className="wmsActions"><h2>Integracao Decis</h2><button type="button" className="ghost" onClick={()=>setDecis(false)}>Fechar</button></header><p>{Object.keys(selecaoIntegracao).length} registros selecionados. Atualiza {escopoDecis==='produtos'?'o cadastro dos produtos':escopoDecis==='estoque'?'os produtos e seus saldos fisicos':'os dados dos enderecos'}. A ultima localizacao e preservada; divergencias em estoque enderecado ficam para conciliacao.</p>
      {escopoDecis==='estoque'&&<p>{filtro.filial?`Somente filial ${filtro.filial}.`:'Todas as filiais dos produtos selecionados.'}</p>}
      <div className="wmsActions"><label>Conexao <select value={conexaoDecis} onChange={e=>{setConexaoDecis(e.target.value);setPreviaDecis(null);}}><option value="">Selecione</option>{conexoesDecis.map(c=><option key={c.id} value={c.id}>{c.nome}</option>)}</select></label>
        <label>Empresa no Decis <input type="number" min="1" value={empresaDecis} onChange={e=>{setEmpresaDecis(e.target.value);setPreviaDecis(null);}}/></label>
        <button type="button" disabled={ocupado||!conexaoDecis||!Object.keys(selecaoIntegracao).length} onClick={()=>void executar(async()=>{setPreviaDecis(await requisitarWms<Linha>('decis/previa',dadosIntegracao()));})}>Consultar selecionados</button>
        {previaDecis&&<button type="button" disabled={ocupado||!Object.keys(selecaoIntegracao).length} onClick={()=>void executar(async()=>{const r=await requisitarWms<Linha>('decis/sincronizar',dadosIntegracao());setPreviaDecis(r);setMensagem(`Decis: ${r.cadastros_atualizados} cadastros e ${r.saldos_atualizados} saldos atualizados; ${r.localizacoes_preservadas} localizacoes preservadas; ${r.pendencias.length} pendencias.`);})}>Atualizar selecionados</button>}
      </div>{!Object.keys(selecaoIntegracao).length&&<p>Selecione os produtos ou enderecos na tabela. No mapa, selecione uma posicao e use Integracao Decis.</p>}{previaDecis&&<p>{previaDecis.selecionados} registros no escopo{previaDecis.aplicado?' · atualizacao concluida':' · previa sem alterar dados'}.</p>}
      {previaDecis?.pendencias?.map((p:Linha,i:number)=><p key={i} role="status">{p.endereco||p.produto_id}{p.filial?` · Filial ${p.filial}`:''}: {p.motivo}</p>)}
      {ultimasSync[0]&&<small>Ultima integracao: {data(ultimasSync[0].criado_em)} · {String(ultimasSync[0].escopo).startsWith('AUTO_')?`${rotulosJobs[String(ultimasSync[0].escopo).slice(5)]??'Integracao'} automatica`:ultimasSync[0].escopo}</small>}
      {agenda?.agendamentos?.length>0&&<div className="wmsTableScroll"><h3>Atualizacao automatica no servidor</h3><ExportarExcel nome="agendamentos_estoque" linhas={agenda.agendamentos} colunas={['rotina','intervalo_minutos','ultimo_status','ultimo_fim','ultimo_erro'].map(chave=>({chave,titulo:chave}))}/><table><thead><tr><th>Rotina</th><th>Frequencia</th><th>Situacao</th><th>Ultima verificacao</th></tr></thead><tbody>{agenda.agendamentos.map((j:Linha)=><tr key={j.rotina}><td>{rotulosJobs[j.rotina]??j.rotina}</td><td>{j.rotina==='CONCILIACAO'?'Diaria, 02:15':`A cada ${j.intervalo_minutos} minutos`}</td><td>{!j.ativo?'Desativada':j.ultimo_status==='EXECUTANDO'?'Em andamento':j.ultimo_status==='SUCESSO'?'Atualizado':j.ultimo_status==='SUCESSO_COM_PENDENCIAS'?'Concluido com pendencias':j.ultimo_status==='ERRO'?'Falha: nova tentativa automatica':j.ultimo_status==='INTERROMPIDO'?'Interrompido; aguardando nova execucao':'Aguardando primeira execucao'}{j.ultimo_erro&&<small role="alert">{j.ultimo_erro}</small>}</td><td>{data(j.ultimo_fim)}</td></tr>)}</tbody></table><p>{agenda.pendencias.reduce((n:number,p:Linha)=>n+Number(p.quantidade),0)} pendencias de conciliacao registradas. Localizacoes e contagens em andamento sao preservadas.</p></div>}
      {erroAgenda&&<p role="alert">Nao foi possivel consultar os agendamentos: {erroAgenda}</p>}
    </section>}
    {Object.keys(selecaoIntegracao).length>0&&<p className="wmsMensagem">{Object.keys(selecaoIntegracao).length} registros selecionados para integracao{recurso==='estoque'?' ou Balanco':''}. <button type="button" className="ghost" onClick={()=>{setSelecionados([]);setSelecaoIntegracao({});setPreviaDecis(null);}}>Limpar selecao</button></p>}
    {rfid&&<section className="wmsPanel"><h2>RFID / iTAG Monitor</h2><p>Conexao com o Monitor instalado na estacao de leitura. {conexao} · {leituras.length} EPCs unicos.</p>
      <div className="wmsActions"><input aria-label="Endereco WebSocket iTAG" value={socketUrl} onChange={e=>setSocketUrl(e.target.value)}/><button type="button" onClick={conectar}>Conectar</button>
        {['iniciar','parar','retornaTag','limparLeitura'].map(c=><button type="button" className="ghost" key={c} disabled={conexao!=='Conectado'} onClick={()=>{ws.current?.send(c);if(c==='limparLeitura')setLeituras([]);}}>{c}</button>)}
        {sessao&&operar&&<button type="button" disabled={ocupado||!leituras.length} onClick={()=>void lerContagem()}>Contar EPCs na sessao {sessao.id}</button>}
      </div>
      <p><small>{leituras.slice(-12).join(' · ')||'Aguardando leituras. EPCs repetidos sao desconsiderados.'}</small></p>
      {integrar&&<button type="button" disabled={ocupado||!filial} onClick={()=>void executar(async()=>{let paginaItag=0;let recebidos=0;let ultima=false;while(!ultima&&paginaItag<100){const r=await requisitarWms<Linha>('itag/sincronizar',{filial,pagina:paginaItag,situacao:2});recebidos+=r.recebidos;ultima=r.ultima||r.recebidos===0;paginaItag++;}setEpcs(await requisitarWms(`itag?filial=${encodeURIComponent(filial)}`));setMensagem(`${recebidos} EPCs recebidos da ITAG.${ultima?'':' Limite de paginas atingido; revise a integracao.'}`);})}>Consultar EPCs ITAG da filial (situacao 2)</button>}
      {epcs.length>0&&<p>{epcs.filter(e=>e.vinculo==='SEM_VINCULO').length} dos ultimos {epcs.length} EPCs recebidos aguardam vinculo com o estoque.</p>}
    </section>}
    {recurso==='mapa'?<MapaArmazem enderecos={linhas} operar={operar} atualizar={()=>setVersao(v=>v+1)}/>:
    <section className="wmsPanel"><header className="wmsActions"><h2>{titulo}</h2><ExportarExcel nome={titulo} carregar={carregarExcel} colunas={campos.map(([chave,titulo])=>({chave,titulo}))}/></header><div className="wmsTableScroll"><table className="wmsCartoesMobile"><thead><tr>{['produtos','estoque','enderecos'].includes(recurso)&&<th><input type="checkbox" aria-label="Selecionar pagina" checked={linhas.length>0&&linhas.every(l=>Boolean(selecaoIntegracao[l.id]))} onChange={e=>linhas.forEach(l=>selecionar(l,e.target.checked))}/></th>}{campos.map(([k,v])=><th key={k}>{v}</th>)}<th>Acoes</th></tr></thead><tbody>
      {carregando?<tr><td colSpan={campos.length+2}>Carregando...</td></tr>:linhas.map(l=><tr key={l.id}>
        {['produtos','estoque','enderecos'].includes(recurso)&&<td><input type="checkbox" aria-label={`Selecionar registro ${l.id}`} checked={Boolean(selecaoIntegracao[l.id])} onChange={e=>selecionar(l,e.target.checked)}/></td>}
        {campos.map(([k,v])=><td key={k} data-label={v}>{k==='divergencia_erp'?(l[k]==null?'Sem consulta':l[k]?'Pendente':'Conferente'):k==='codigo_interno'?String(l.codigo_erp_decis||l.codigo_interno):k==='obriga_epc'?(l[k]?'Sim':'Nao'):k.endsWith('_em')?data(l[k]):['quantidade','capacidade'].includes(k)?(l[k]==null?'-':numero(l[k])):String(l[k]??'-')}{['localizacao','origem','destino'].includes(k)&&<DescricaoLocalizacao codigo={l[k]} endereco={k==='localizacao'?l:undefined}/>}</td>)}
        <td>{recurso==='produtos'&&operar&&<button type="button" className="ghost" disabled={ocupado} onClick={()=>void executar(async()=>{await requisitarWms(`produtos/${l.id}`,{obriga_epc:!l.obriga_epc});})}>{l.obriga_epc?'Dispensar EPC':'Exigir EPC'}</button>}
          {recurso==='estoque'&&operar&&<button type="button" className="ghost" disabled={ocupado} onClick={()=>void transferir(l)}><ArrowRightLeft size={14}/>{l.endereco_id?'Transferir':'Enderecar'}</button>}
          {recurso==='estoque'&&<button type="button" className="ghost" disabled={ocupado} onClick={()=>void verHistorico(l)}>Historico</button>}
          {recurso==='estoque'&&integrar&&l.epc&&<button type="button" className="ghost" disabled={ocupado} onClick={()=>void executar(async()=>{const r=await requisitarWms<Linha>(`itag/${l.id}/enviar`,{});setMensagem(r.localizacao_enviada?'Dados e localizacao enviados a ITAG.':'Dados do produto enviados a ITAG; campo de localizacao ainda nao configurado.');})}>Enviar ITAG</button>}
          {recurso==='contagens'&&<button type="button" className="ghost" disabled={ocupado} onClick={()=>void abrirSessao(l)}>Abrir</button>}
        </td></tr>)}
      {!carregando&&!linhas.length&&<tr><td colSpan={campos.length+2}><div className="wmsEmpty"><MapPin size={28}/><strong>Nenhum registro encontrado</strong><span>{recurso==='estoque'?'O estoque fisico precisa ser integrado do Decis.':'Ajuste os filtros ou cadastre os primeiros registros.'}</span></div></td></tr>}
    </tbody></table></div><footer className="wmsPagination"><span>{total} registros · pagina {pagina+1}</span><button type="button" className="ghost" disabled={pagina===0||carregando} onClick={()=>setPagina(p=>p-1)}>Anterior</button><button type="button" className="ghost" disabled={(pagina+1)*100>=total||carregando} onClick={()=>setPagina(p=>p+1)}>Proxima</button></footer></section>}
    {historico&&<section className="wmsPanel"><header className="wmsActions"><h2>Historico de localizacoes</h2><ExportarExcel nome="historico_localizacoes" carregar={carregarHistoricoExcel} colunas={['criado_em','codigo_erp_decis','nome_interno','origem','destino','quantidade','responsavel','motivo'].map(chave=>({chave,titulo:chave}))}/><button type="button" className="ghost" onClick={()=>setHistorico(null)}>Fechar</button></header><p>A consulta de estoque mostra a ultima localizacao. Estes registros preservam apenas a rastreabilidade.</p><div className="wmsTableScroll"><table><thead><tr><th>Data</th><th>Produto</th><th>Origem</th><th>Destino</th><th>Quantidade</th><th>Responsavel</th></tr></thead><tbody>{historico.map(h=><tr key={h.id}><td>{data(h.criado_em)}</td><td>{h.codigo_erp_decis||h.codigo_interno}</td><td>{h.origem||'Sem endereco'}<DescricaoLocalizacao codigo={h.origem}/></td><td>{h.destino}<DescricaoLocalizacao codigo={h.destino}/></td><td>{numero(h.quantidade)}</td><td>{h.responsavel}</td></tr>)}</tbody></table></div>{!historico.length&&<p>Nenhuma alteracao de localizacao registrada.</p>}<footer className="wmsPagination"><span>{historico[0]?.total??0} movimentos · página {paginaHistorico+1}</span>{[-1,1].map(d=><button key={d} className="ghost" disabled={ocupado||(d<0?!paginaHistorico:(paginaHistorico+1)*100>=Number(historico[0]?.total??0))} onClick={()=>void executar(async()=>{const p=paginaHistorico+d;setHistorico(await requisitarWms(`movimentos?${new URLSearchParams({...filtroHistorico,pagina:String(p)})}`));PH(p);})}>{d<0?'Anterior':'Próxima'}</button>)}</footer></section>}
    {ferramenta&&<ModalWms titulo={ferramenta==='enderecos'?'Endereços':'Endereçamento do estoque'} fechar={()=>FT('')}>{ferramenta==='enderecos'?<Armazenagem tela="logisticaEnderecos" usuario={usuario}/>:<ConferenciaEstoque usuario={usuario}/>}</ModalWms>}
    {sessao&&<section className="wmsPanel"><header className="wmsActions"><h2>{sessao.tipo} #{sessao.id} · {sessao.descricao}</h2><ExportarExcel nome={`contagem_${sessao.id}`} linhas={itens} colunas={['codigo_erp_decis','nome_interno','localizacao','epc','numero_serie','esperado','contado','divergencia'].map(chave=>({chave,titulo:chave}))}/><button type="button" className="ghost" onClick={()=>setSessao(null)}>Fechar detalhe</button>{integrar&&<button type="button" disabled={ocupado} onClick={()=>void executar(async()=>{const r=await requisitarWms<Linha>(`contagens/${sessao.id}/itag`,{});setMensagem(`${r.enviados} produtos enviados à ITAG. ${r.sem_epc} linhas sem EPC permanecem para conferência no Hub. A contagem é iniciada no aplicativo ITAG.`);})}>Enviar produtos à ITAG</button>}</header>
      {integrar&&itens.length>0&&<button type="button" className="ghost" disabled={ocupado} onClick={()=>{setSelecaoIntegracao(Object.fromEntries(itens.map(i=>[i.produto_id,{...i,id:i.produto_id}])));setPreviaDecis(null);void abrirIntegracao();}}>Integracao Decis dos produtos da contagem</button>}
      {identificacaoContagem&&!itensContagemFiltrados.length&&<p role="status">Nenhum item deste Balanço corresponde à identificação lida.</p>}<label>Localizar item por EPC, EAN ou série<CampoLeitura tipoLeitura="MISTO" rotulo="identificação do item" valor={identificacaoContagem} alterar={v=>{IC(v);PC(0);}}/></label>{identificacaoContagem&&<button type="button" className="ghost" onClick={()=>IC('')}>Limpar leitura</button>}<p>Filial {sessao.filial} · {sessao.status}. Contagens registram divergencias; ajustes do saldo oficial permanecem no ERP.</p>
      {operar&&sessao.status==='ABERTO'&&<div className="wmsActions"><button type="button" onClick={()=>contar()}>Registrar contagem</button><button type="button" className="ghost" disabled={ocupado} onClick={()=>void executar(async()=>{const s=await requisitarWms<Linha>(`contagens/${sessao.id}/finalizar`,{});setSessao(s);setMensagem('Contagem finalizada.');})}>Finalizar contagem</button></div>}
      <div className="wmsTableScroll"><table><thead><tr><th>Produto</th><th>Localizacao</th><th>EPC / Serie</th><th>Esperado</th><th>Contado</th><th>Diferenca</th><th/></tr></thead><tbody>{itensContagemFiltrados.slice(paginaContagem*100,(paginaContagem+1)*100).map(i=><tr key={i.id}><td>{i.codigo_interno} · {i.nome_interno}</td><td>{i.localizacao??'Sem endereco'}<DescricaoLocalizacao codigo={i.localizacao} endereco={i}/></td><td>{i.epc||i.numero_serie||'-'}</td><td>{numero(i.esperado)}</td><td>{i.contado==null?'Pendente':numero(i.contado)}</td><td>{i.divergencia==null?'-':numero(i.divergencia)}</td><td>{operar&&sessao.status==='ABERTO'&&<button type="button" className="ghost" onClick={()=>i.retrato_decis?contarItemRetrato(i):contar(i.estoque_id)}>Contar</button>}</td></tr>)}</tbody></table></div><footer className="wmsPagination"><span>{itensContagemFiltrados.length} itens · página {paginaContagem+1}</span><button className="ghost" disabled={!paginaContagem} onClick={()=>PC(p=>p-1)}>Anterior</button><button className="ghost" disabled={(paginaContagem+1)*100>=itensContagemFiltrados.length} onClick={()=>PC(p=>p+1)}>Próxima</button></footer>
    </section>}
    {form&&<Formulario key={form.titulo} {...form} ocupado={ocupado} fechar={()=>setForm(null)} salvar={salvarForm}/>}
  </section>;
}
