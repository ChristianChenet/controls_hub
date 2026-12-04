import { BadgeCheck, BookOpen, Check, ExternalLink, FileText, X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {createPortal} from 'react-dom';
import {useDialogCadastro} from './dialogCadastro';
export {useDialogCadastro} from './dialogCadastro';
import {MiniaturaMaterialPim,ModalMaterialPim} from './MaterialProduto';
import { confirmarRevisaoPim, historicoRevisaoPim, prepararRevisaoPim, reabrirRevisaoPim, type RegistroGenerico as Dados } from '../../servicos/api';
import './revisao-cadastro.css';

export const dataRevisao = (v: unknown) => v ? new Date(String(v)).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'}) : '—';
export const podeRevisarCadastro = (u?: Dados) => Boolean(u?.superadmin || u?.administrador || u?.permissoes?.includes('PIM_REVISAR_CADASTRO'));
export const podeAprovarCadastro = (u?: Dados) => Boolean(u?.superadmin || u?.administrador || u?.permissoes?.some((p: string)=>['PIM_APROVAR','APROVAR_PRODUTO_PIM'].includes(p)));
export const podeRecusarCadastro = (u?: Dados) => podeAprovarCadastro(u) || Boolean(u?.permissoes?.includes('PIM_REJEITAR'));
const etapaNome: Record<string,string> = {REVISADO:'Revisado',EM_ANALISE:'Em análise',APROVADO:'Aprovado',CANCELADO:'Cancelado por reabertura',NAO_APROVADO:'Não autorizado'};

function JanelaDecisaoCadastro({titulo,fechar,salvando,children,rodape}:{titulo:string;fechar:()=>void;salvando:boolean;children:ReactNode;rodape:ReactNode}){
  const ref=useRef<HTMLElement>(null);useDialogCadastro(ref,true,fechar,salvando);
  return createPortal(<div className="pimRevisaoOverlay pimDecisaoOverlay"><section ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={titulo} className="pimRevisaoModal pimDecisaoModal"><header><h2>{titulo}</h2><button type="button" className="ghost" aria-label="Fechar confirmação" disabled={salvando} onClick={fechar}><X size={18}/></button></header><div className="pimRevisaoCorpo">{children}</div><footer><button type="button" className="ghost" disabled={salvando} onClick={fechar}>Voltar à conferência</button>{rodape}</footer></section></div>,document.body);
}

export function ModalRevisaoCadastro({produtoId,modo,fechar,concluido,antesDeAbrir,mover,recusar,acao,revisaoId}: {
  produtoId:number; modo:'REVISAR'|'HISTORICO'|'DIRETORIA'|'REABRIR'; fechar:()=>void; concluido?:(resultado?:Dados)=>void|Promise<void>;
  antesDeAbrir?:()=>Promise<void>; mover?:(etapa:string,dados:Dados)=>Promise<void>; recusar?:(dados:Dados)=>Promise<void>; acao?:string; revisaoId?:number;
}) {
  const [preparado,setPreparado]=useState<Dados|null>(null),[historico,setHistorico]=useState<Dados|null>(null);
  const [carregando,setCarregando]=useState(true),[salvando,setSalvando]=useState(false),[erro,setErro]=useState('');
  const [aba,setAba]=useState('Consolidado'),[busca,setBusca]=useState(''),[grupo,setGrupo]=useState('Todos');
  const [imagens,setImagens]=useState<string[]>([]),[manuais,setManuais]=useState<string[]>([]),[principal,setPrincipal]=useState('');
  const [confirmado,setConfirmado]=useState(false),[ciente,setCiente]=useState(false),[observacao,setObservacao]=useState('');
  const confirmacoesRef=useRef<HTMLElement>(null),erroRef=useRef<HTMLDivElement>(null);
  const [decisaoAberta,setDecisaoAberta]=useState(modo==='REABRIR'),[etapaDecisao,setEtapaDecisao]=useState<string|undefined>();
  const [materialAberto,setMaterialAberto]=useState<Dados|null>(null);
  const revisar=modo==='REVISAR';
  const reabrir=modo==='REABRIR';
  useEffect(()=>{
    let ativo=true;
    (async()=>{
      try{
        await antesDeAbrir?.();
        if(revisar){const p=await prepararRevisaoPim(produtoId);if(!ativo)return;setPreparado(p);
          const escolhidas=(p.midias as Dados[]).filter(m=>m.escolhido);setImagens(escolhidas.filter(m=>m.tipo==='IMAGEM').map(m=>m.url));setManuais(escolhidas.filter(m=>m.tipo==='MANUAL').map(m=>m.url));setPrincipal('');
        }else{const h=await historicoRevisaoPim(produtoId,revisaoId);if(ativo)setHistorico(h);}
      }catch(e){if(ativo)setErro(e instanceof Error?e.message:'Falha ao carregar revisão.');}finally{if(ativo)setCarregando(false);}
    })();return()=>{ativo=false;};
  },[produtoId,modo,revisaoId]);
  const dialogo=useRef<HTMLElement>(null);
  useDialogCadastro(dialogo,true,fechar,salvando);
  const registro=historico?.detalhe;
  const conteudo=revisar?preparado:registro?.snapshot;
  const atributos=(conteudo?.atributos??[]) as Dados[],midias=(conteudo?.midias??[]) as Dados[];
  const vazios=atributos.filter(a=>!String(a.valor??'').trim());
  const grupos=['Todos',...new Set(atributos.map(a=>String(a.grupo)))];
  const linhas=atributos.filter(a=>(grupo==='Todos'||a.grupo===grupo)&&`${a.nome} ${a.codigo} ${a.valor}`.toLocaleLowerCase('pt-BR').includes(busca.toLocaleLowerCase('pt-BR')));
  const disponiveis=(tipo:string)=>midias.filter(m=>m.tipo===tipo);
  const toggle=(tipo:string,url:string)=>{
    const lista=tipo==='IMAGEM'?imagens:manuais,set=tipo==='IMAGEM'?setImagens:setManuais;
    set(lista.includes(url)?lista.filter(item=>item!==url):[...lista,url]);
    if(tipo==='IMAGEM'&&principal===url&&lista.includes(url))setPrincipal('');
  };
  async function confirmar(etapa?:string){
    setErro('');setSalvando(true);
    try{
      let resultado:Dados|undefined;
      if(revisar){resultado=await confirmarRevisaoPim(produtoId,{hash:preparado?.hash,chave_confirmacao:preparado?.chave_confirmacao,imagens,manuais,imagem_principal:principal,confirmado,ciente_vazios:ciente,observacao});}
      else if(reabrir){await reabrirRevisaoPim(produtoId,{versao:historico?.estado?.versao,solicitacao_id:historico?.estado?.solicitacao_id,confirmado,observacao});}
      else if(etapa==='NAO_APROVADO'&&recusar){await recusar({revisao_id:registro.id,versao:historico?.estado?.versao,confirmado,observacao});}
      else if(mover&&etapa){await mover(etapa,{revisao_id:registro.id,versao:historico?.estado?.versao,confirmado,ciente_vazios:ciente,observacao});}
      await concluido?.(resultado);fechar();
    }catch(e){setErro(e instanceof Error?e.message:'Não foi possível confirmar.');}finally{setSalvando(false);}
  }
  async function selecionarHistorico(id:string){setCarregando(true);try{setHistorico(await historicoRevisaoPim(produtoId,Number(id)));setCiente(false);setConfirmado(false);}catch(e){setErro(e instanceof Error?e.message:'Falha ao carregar versão.');}finally{setCarregando(false);}}
  const atual=Boolean(historico?.estado?.vigente && Number(historico.estado.revisao_id)===Number(registro?.id));
  const solicitacaoAtiva=Boolean(historico?.estado?.bloqueado&&Number(historico.estado.revisao_id)===Number(registro?.id));
  const podeConfirmar=revisar?Boolean(preparado&&confirmado&&imagens.length&&manuais.length&&principal&&(!vazios.length||ciente)):Boolean(atual&&confirmado&&(!vazios.length||ciente));
  const pendencias=revisar?[
    ...(!imagens.length?[{nome:'Selecionar imagem',aba:'Imagens'}]:[]),
    ...(imagens.length&&!imagens.includes(principal)?[{nome:'Definir imagem principal',aba:'Imagens'}]:[]),
    ...(!manuais.length?[{nome:'Selecionar manual',aba:'Manuais'}]:[]),
    ...(!confirmado?[{nome:'Confirmar conferência',aba:'Consolidado'}]:[]),
    ...(vazios.length&&!ciente?[{nome:'Confirmar ciência dos campos vazios',aba:'Consolidado'}]:[])
  ]:[];
  function abrirPendencia(destino:string){
    setAba(destino);
    if(destino==='Consolidado')setDecisaoAberta(true);
    else requestAnimationFrame(()=>dialogo.current?.querySelector('.pimRevisaoAbas')?.scrollIntoView({block:'start',behavior:'smooth'}));
  }
  useEffect(()=>{if(erro)erroRef.current?.scrollIntoView({block:'center',behavior:'smooth'});},[erro]);
  function abrirDecisao(etapa?:string){setEtapaDecisao(etapa);setDecisaoAberta(true);}
  const tituloDecisao=reabrir?'Confirmar reabertura':revisar?'Confirmar revisão':etapaDecisao==='NAO_APROVADO'?'Não autorizar cadastro':etapaDecisao==='APROVADO'?'Confirmar aprovação':'Confirmar movimentação';
  const podeDecidir=reabrir?confirmado&&Boolean(observacao.trim())&&historico?.estado?.bloqueado:revisar?podeConfirmar:etapaDecisao==='NAO_APROVADO'?confirmado&&Boolean(observacao.trim()):etapaDecisao==='APROVADO'?podeConfirmar:solicitacaoAtiva&&confirmado&&(historico?.estado?.etapa!=='APROVADO'||Boolean(observacao.trim()));
  return <><div className="pimRevisaoOverlay">
    <section ref={dialogo} tabIndex={-1} className="pimRevisaoModal" role="dialog" aria-modal="true" aria-label={revisar?'Confirmar revisão do cadastro':'Dados revisados do cadastro'}>
      <header><div><span>{revisar?'Conferência cadastral':reabrir?'Reabrir revisão e cancelar solicitação':modo==='DIRETORIA'?'Aprovação de cadastro':'Registro da revisão'}</span><h2>{conteudo?.produto?.sku??''} · {conteudo?.produto?.nome??'Carregando cadastro'}</h2>{!revisar&&registro&&<p>Solicitação #{historico?.solicitacao?.id??'—'} · Revisão #{registro.id} · {registro.usuario_nome} · {dataRevisao(registro.criado_em)}</p>}</div><button type="button" className="ghost" title="Fechar" aria-label="Fechar revisão" disabled={salvando} onClick={fechar}><X size={19}/></button></header>
      <div className="pimRevisaoCorpo">
        {erro&&<div ref={erroRef} className="alerta" role="alert">{erro}</div>}
        {carregando?<p role="status">Carregando dados da revisão…</p>:!conteudo?<p>Nenhuma revisão registrada para este produto.</p>:<>
          {!revisar&&<div className="pimRevisaoHistoricoControle"><label>Versão revisada<select value={String(registro.id)} onChange={e=>selecionarHistorico(e.target.value)}>{(historico?.revisoes??[]).map((r:Dados)=><option key={r.id} value={r.id}>#{r.id} · {dataRevisao(r.criado_em)} · {r.usuario_nome}</option>)}</select></label><span className={atual?'pimRevisaoOK':'pimRevisaoPendente'}>{atual?`Revisão vigente · ${etapaNome[historico?.estado?.etapa]??''}`:'Versão histórica ou cadastro alterado: requer nova revisão'}</span></div>}
          <div className="pimRevisaoResumo"><span><strong>{atributos.length}</strong> atributos</span><span><strong>{atributos.length-vazios.length}</strong> preenchidos</span><span className={vazios.length?'pimRevisaoPendente':''}><strong>{vazios.length}</strong> em branco</span><span><strong>{revisar?imagens.length:disponiveis('IMAGEM').length}</strong> imagens</span><span><strong>{revisar?manuais.length:disponiveis('MANUAL').length}</strong> manuais</span></div>
          {vazios.length>0&&<section className="pimRevisaoVazios" aria-label="Atributos não preenchidos"><strong>{vazios.length} atributos não preenchidos nesta {revisar?'conferência':'revisão'}</strong><ul>{vazios.map(a=><li key={a.codigo}>{a.nome} <small>({a.codigo})</small></li>)}</ul>{!revisar&&<p>Ciência registrada pelo revisor: {registro.ciente_vazios?'Sim':'Não'}</p>}</section>}
          <div className="pimRevisaoAbas" role="tablist">{['Consolidado','Imagens','Manuais',...(!revisar?['Histórico']:[])].map(nome=><button type="button" role="tab" aria-selected={aba===nome} className={aba===nome?'ativo':''} key={nome} onClick={()=>setAba(nome)}>{nome}</button>)}</div>
          {aba==='Consolidado'&&<><div className="pimRevisaoFiltros"><input aria-label="Buscar atributo revisado" placeholder="Buscar atributo, código ou valor" value={busca} onChange={e=>setBusca(e.target.value)}/><select aria-label="Grupo de atributos revisados" value={grupo} onChange={e=>setGrupo(e.target.value)}>{grupos.map(g=><option key={g}>{g}</option>)}</select><span>{linhas.length} de {atributos.length}</span></div><div className="pimRevisaoTabela"><table><thead><tr><th>Atributo</th><th>Consolidado</th><th>Origem</th></tr></thead><tbody>{linhas.map(a=><tr key={a.codigo} className={!String(a.valor??'').trim()?'vazio':''}><td><strong>{a.nome}</strong><small>{a.grupo} · {a.codigo}</small></td><td>{String(a.valor??'').trim()?String(a.valor):<em>Não preenchido</em>}</td><td>{a.origem}</td></tr>)}</tbody></table></div></>}
          {(aba==='Imagens'||aba==='Manuais')&&<><p>{revisar?`Selecione ao menos ${aba==='Imagens'?'uma imagem e defina a principal':'um manual'}.`:'Materiais preservados na revisão selecionada.'}</p><div className={aba==='Imagens'?'pimRevisaoImagens':'pimRevisaoManuais'}>{disponiveis(aba==='Imagens'?'IMAGEM':'MANUAL').map((m,i)=>{
            const marcado=!revisar||(m.tipo==='IMAGEM'?imagens:manuais).includes(m.url);
            return <article key={m.url} className={marcado?'marcado':''}><button type="button" className="pimMaterialMiniatura" aria-label={`Ampliar ${m.tipo==='IMAGEM'?'imagem':'manual'} ${i+1}`} onClick={()=>setMaterialAberto(m)}><MiniaturaMaterialPim material={m}/></button><label><input type="checkbox" checked={marcado} disabled={!revisar||salvando} onChange={()=>toggle(m.tipo,m.url)}/>{m.tipo==='IMAGEM'?'Imagem':'Manual'} {i+1} · {m.fonte_nome??'Cadastro'}</label>{m.tipo==='IMAGEM'&&(revisar?<label><input type="radio" name="imagem-principal-revisao" checked={principal===m.url} disabled={!marcado||salvando} onChange={()=>setPrincipal(m.url)}/>Principal</label>:m.principal&&<strong>Imagem principal</strong>)}<button type="button" className="pimRevisaoPendencia" onClick={()=>setMaterialAberto(m)}>Ampliar</button></article>;
          })}</div>{!disponiveis(aba==='Imagens'?'IMAGEM':'MANUAL').length&&<div className="alerta">Nenhum {aba==='Imagens'?'arquivo de imagem':'manual'} disponível. Vincule o material no cadastro antes de confirmar a revisão.</div>}</>}
          {aba==='Histórico'&&<div className="pimRevisaoTrilha">{(historico?.revisoes??[]).map((r:Dados)=><article key={`r${r.id}`}><strong>Revisão #{r.id} · {r.usuario_nome}</strong><span>{dataRevisao(r.criado_em)} · {r.total_vazios} campos vazios · Ciência: {r.ciente_vazios?'sim':'não'}</span><p>{r.observacao||'Sem observação adicional.'}</p></article>)}{historico?.proximo&&<button className="ghost" type="button" onClick={async()=>{try{const h=await historicoRevisaoPim(produtoId,Number(registro.id),Number(historico.proximo));setHistorico({...historico,revisoes:[...historico.revisoes,...h.revisoes],proximo:h.proximo});}catch(e){setErro(String(e));}}}>Revisões anteriores</button>}{(historico?.eventos??[]).map((ev:Dados)=><article key={`a${ev.id}`}><strong>{etapaNome[ev.etapa_anterior]??'Entrada'} → {etapaNome[ev.etapa_nova]} · {ev.usuario_nome}</strong><span>{dataRevisao(ev.criado_em)} · Revisão #{ev.revisao_id}</span><p>{ev.observacao||'Sem observação adicional.'}</p></article>)}{(historico?.invalidacoes??[]).map((ev:Dados,i:number)=><article key={`i${i}`}><strong>Retorno para revisão</strong><span>{dataRevisao(ev.criado_em)}</span><p>{ev.descricao} · {ev.dados_novos?.origem}</p></article>)}<small>Identificador de integridade: {registro.hash_conteudo}</small></div>}
        </>}
      </div>
      <footer>
        {revisar&&preparado&&!carregando&&<div className="pimRevisaoProntidao" aria-live="polite"><strong>{salvando?'Registrando revisão e solicitação de aprovação…':pendencias.length?`${pendencias.length} pendência(s) para concluir`:'Tudo pronto para enviar à diretoria'}</strong>{pendencias.length>0&&<div>{pendencias.map(p=><button type="button" className="pimRevisaoPendencia" key={p.nome} disabled={salvando} onClick={()=>abrirPendencia(p.aba)}>{p.nome}</button>)}</div>}</div>}
        {erro&&<div className="pimRevisaoErroRodape" role="alert">{erro}</div>}
        <button type="button" className="ghost" disabled={salvando} onClick={fechar}>{revisar?'Cancelar':'Fechar'}</button>
        {revisar&&<button type="button" className="primary" disabled={carregando||salvando||!preparado} onClick={()=>pendencias.length?abrirPendencia(pendencias[0].aba):abrirDecisao()}><BadgeCheck size={16}/>{salvando?'Gravando revisão…':pendencias.length?'Revisar pendências':'Confirmar revisão e enviar à diretoria'}</button>}
        {reabrir&&<button type="button" className="primary" disabled={carregando||salvando||!historico?.estado?.bloqueado} onClick={()=>abrirDecisao()}>Reabrir revisão</button>}
        {recusar&&!revisar&&solicitacaoAtiva&&<button type="button" className="ghost pimRevisaoRecusar" disabled={salvando} onClick={()=>abrirDecisao('NAO_APROVADO')}>Não autorizar</button>}
        {mover&&!revisar&&atual&&<>{(!acao||acao==='REVISADO')&&historico?.estado?.etapa!=='REVISADO'&&<button type="button" className="ghost" disabled={salvando} onClick={()=>abrirDecisao('REVISADO')}>Devolver para Revisado</button>}{(!acao||acao==='EM_ANALISE')&&historico?.estado?.etapa!=='EM_ANALISE'&&<button type="button" className="ghost" disabled={salvando} onClick={()=>abrirDecisao('EM_ANALISE')}>Em análise</button>}{(!acao||acao==='APROVADO')&&historico?.estado?.etapa!=='APROVADO'&&<button type="button" className="primary" disabled={salvando} onClick={()=>abrirDecisao('APROVADO')}><Check size={16}/>Aprovar cadastro</button>}</>}
      </footer>
    </section>
  </div>{decisaoAberta&&conteudo&&!carregando&&<JanelaDecisaoCadastro titulo={tituloDecisao} fechar={()=>setDecisaoAberta(false)} salvando={salvando} rodape={<button type="button" className="primary" disabled={salvando||!podeDecidir} onClick={()=>confirmar(etapaDecisao)}>{salvando?'Gravando…':reabrir?'Confirmar reabertura':revisar?'Enviar revisão para aprovação':etapaDecisao==='NAO_APROVADO'?'Confirmar não autorização':'Confirmar decisão'}</button>}>
    <p><strong>{conteudo.produto?.sku} · {conteudo.produto?.nome}</strong></p>
    {erro&&<p className="alerta" role="alert">{erro}</p>}
    {!reabrir&&vazios.length>0&&<section className="pimRevisaoVazios"><strong>{vazios.length} atributos não preenchidos</strong><ul>{vazios.map(a=><li key={a.codigo}>{a.nome}</li>)}</ul></section>}
    {revisar&&(!imagens.length||!manuais.length||!principal)&&<p className="alerta">Selecione uma imagem principal e ao menos um manual antes de enviar a revisão.</p>}
    <section ref={confirmacoesRef} className="pimRevisaoConfirmacoes"><label>{reabrir?'Motivo obrigatório da reabertura':etapaDecisao==='NAO_APROVADO'?'Motivo obrigatório da não autorização':'Observações da decisão'}<textarea aria-label="Observações da decisão cadastral" maxLength={4000} value={observacao} onChange={e=>setObservacao(e.target.value)} rows={3}/></label><label><input type="checkbox" checked={confirmado} onChange={e=>setConfirmado(e.target.checked)}/>{reabrir?`Confirmo a reabertura e o cancelamento da solicitação #${historico?.estado?.solicitacao_id??''}, liberando o cadastro para edição.`:'Conferi os valores consolidados, as imagens e os manuais apresentados.'}</label>{!reabrir&&vazios.length>0&&<label className="pimRevisaoPendente"><input type="checkbox" checked={ciente} onChange={e=>setCiente(e.target.checked)}/>Estou ciente dos {vazios.length} atributos em branco listados acima e confirmo prosseguir assim mesmo.</label>}</section>
  </JanelaDecisaoCadastro>}{materialAberto&&<ModalMaterialPim material={materialAberto} fechar={()=>setMaterialAberto(null)}/>}</>;
}

export function DocumentacaoRevisaoCadastro(){
  const [aberto,setAberto]=useState(false);
  return <><button type="button" className="ghost" onClick={()=>setAberto(true)}><BookOpen size={15}/>Documentação</button>{aberto&&<div className="pimRevisaoOverlay"><section className="pimRevisaoModal pimRevisaoDocumentacao" role="dialog" aria-modal="true" aria-label="Documentação da validação cadastral"><header><h2>Validação e aprovação cadastral</h2><button className="ghost" title="Fechar documentação" aria-label="Fechar documentação" onClick={()=>setAberto(false)}><X size={18}/></button></header><div className="pimRevisaoCorpo">
    <h3>1. Preparar o consolidado</h3><p>Localize o conjunto no Enriquecimento. Confira cada atributo, o ERP e as evidências dos concorrentes. O SKU do conjunto sempre vem do ERP. Use o check ao lado do ERP para priorizar seu valor. Alterações do De/Para valem para todos os produtos daquele concorrente. Salve as edições antes de revisar.</p>
    <h3>2. Revisar o cadastro</h3><p>Clique em Revisado para abrir a conferência. Ela reúne todos os atributos do consolidado, inclusive os vazios, sem depender dos filtros da matriz. Confira os valores por grupo e a lista destacada de campos não preenchidos.</p>
    <h3>3. Escolher os materiais</h3><p>Selecione pelo menos uma imagem e um manual nas respectivas abas. Defina uma das imagens como principal. Arquivos já vinculados aparecem pré-selecionados. Abra os originais para conferir o equipamento e o manual. Sem imagem ou sem manual, a revisão não pode ser confirmada: primeiro vincule os materiais ao produto.</p>
    <h3>4. Confirmar conscientemente</h3><p>Marque que conferiu os valores e materiais. Se houver campos em branco, confirme também a ciência explícita desses campos. Registre observações relevantes. Ao confirmar, a seleção de imagens e manuais do produto é substituída pelas escolhas confirmadas, sem apagar os arquivos da biblioteca. Uma cópia dos valores e das referências dos arquivos escolhidos é preservada. O sistema grava usuário, nome, data e hora, campos vazios, declarações, observações, origem da requisição e identificador de integridade. Cada confirmação gera uma revisão e uma solicitação com novos IDs. A revisão não publica anúncios nem altera o ERP.</p>
    <h3>5. Aprovação pela diretoria</h3><p>O menu Aprovação de Cadastro apresenta as colunas Revisado, Em análise e Aprovado. Abra o card para conferir a versão revisada com imagens e manuais. Arraste o card ou utilize os botões do modal. Aprovar exige confirmação dos dados e, havendo vazios, ciência também da diretoria. Para reabrir um aprovado é obrigatória uma justificativa. Cada movimentação registra o responsável, data, etapa anterior, nova etapa e observações.</p>
    <h3>6. Bloqueio e reabertura</h3><p>Depois de revisar, o consolidado, a prioridade do ERP e as imagens e manuais ficam bloqueados para edição, inclusive no servidor. Para corrigir, clique em Reabrir revisão, informe um motivo e confirme. A solicitação de aprovação anterior é cancelada, sai do grid ativo e vai para Cancelado por reabertura no Kanban. Essa etapa só é preenchida pelo sistema; não aceita movimentação manual. O responsável, a data, a solicitação cancelada e o motivo ficam registrados. Após as correções, confirme uma nova revisão: será criada outra solicitação, sem reaproveitar o ID cancelado.</p>
    <h3>7. Não autorizar e devolver para correção</h3><p>A diretoria pode clicar em Não autorizar no modal, confirmando a decisão com um motivo obrigatório. A solicitação é encerrada como Não autorizado, o cadastro fica sem revisão vigente e a edição é liberada. Ele reaparece em Não revisados e no filtro Não aprovados do Enriquecimento, com o motivo da devolução. A recusa permanece no histórico e no Kanban. A próxima revisão gera uma nova solicitação para decisão.</p>
    <h3>8. Liberação por perfil</h3><p>Em Perfis e Direitos / Permissões do módulo Cadastro Centralizado, libere PIM - Revisar Cadastro aos revisores, PIM - Visualizar Aprovação aos usuários que apenas consultam o Kanban, PIM - Aprovar à diretoria que movimenta e aprova e PIM - Rejeitar a quem pode somente não autorizar. A permissão de consulta não autoriza confirmar uma revisão ou movimentar cards. Nenhum perfil comum recebe essas permissões automaticamente. Administradores seguem as permissões administrativas já existentes.</p>
    <h3>9. Segurança da confirmação</h3><p>Se alguém alterar os dados enquanto o modal estiver aberto, a confirmação é recusada: atualize e confira novamente. Repetir a mesma confirmação não cria revisões duplicadas. Revisões e eventos são somente de acréscimo, sem edição ou exclusão pela aplicação.</p>
    <h3>10. Atualizações externas e histórico</h3><p>Uma mudança no ERP, catálogo de atributos ou dados coletados de concorrentes após a revisão invalida a vigência e devolve a solicitação para Revisado, com alerta. O consolidado revisado continua congelado e bloqueado: é preciso reabrir, conferir os dados atuais e registrar uma nova revisão. Dados revisados sempre abre o que foi efetivamente confirmado, não uma versão reconstruída com dados novos. Use Histórico para consultar revisões anteriores, decisões e motivos. As datas são exibidas no horário de Brasília. O Enriquecimento inicia em Não revisados; o filtro Não aprovados localiza as últimas devoluções ainda não revisadas novamente.</p>
    </div><footer><button className="primary" onClick={()=>setAberto(false)}>Entendido</button></footer></section></div>}</>;
}
