import {useEffect,useRef,useState} from 'react';
import {AlertTriangle} from 'lucide-react';
import {ModalWms} from '../../componentes/ModalWms';
import {CampoLeitura} from '../../componentes/CampoLeitura';
import {requisitarWms} from '../../servicos/api';
import type {Sessao} from './EntradaCompras';
type R=Record<string,any>;
export function TrocaEpcCompra({sessao,coletor,fechar,concluir}:{sessao:Sessao;coletor:string;fechar:()=>void;concluir:(sessao:Sessao,epc:string)=>Promise<void>}){
 const[dados,D]=useState<R|null>(null),[epc,EPC]=useState(''),[etapa,ET]=useState<'NOVO'|'CONFIRMAR'|'PENDENTE'>('NOVO'),[erro,ER]=useState(''),[ocupado,O]=useState(false),trava=useRef(false);
 useEffect(()=>{let vivo=true;void requisitarWms<R>('entrada-compras/'+sessao.id+'/troca-epc',{acao:'CONSULTAR',coletor}).then(r=>{if(vivo)D(r);}).catch(e=>{if(vivo)ER(e.message);});return()=>{vivo=false;};},[sessao.id,coletor]);
 function ler(v:string){const novo=v.trim().toUpperCase();ER('');if(!dados)return;if(!/^\d+$/.test(novo)||novo.length!==Number(dados.epc_tamanho)){ER('Leia um EPC com '+dados.epc_tamanho+' dígitos.');return;}if(novo===dados.epc_anterior){ER('O novo EPC precisa ser diferente do anterior.');return;}EPC(novo);ET('CONFIRMAR');}
 async function confirmar(){if(trava.current||!dados)return;trava.current=true;O(true);ER('');try{
  const r=await requisitarWms<R>('entrada-compras/'+sessao.id+'/troca-epc',{acao:'CONFIRMAR',coletor,versao:dados.versao,chave:dados.chave,epc_anterior:dados.epc_anterior,epc_novo:epc});
  if(r.status==='INTEGRADO')await concluir(r.sessao,epc);else{ET('PENDENTE');ER(r.mensagem);}
 }catch(e){ER((e as Error).message);}finally{trava.current=false;O(false);}}
 return <ModalWms titulo="Trocar EPC do número de série" fechar={()=>{if(!ocupado)fechar();}}><div className="comprasRevisao"><p className="wmsErro"><AlertTriangle size={22}/> Esta alteração substitui o EPC vinculado à série. Confirme somente após conferir a etiqueta do equipamento.</p>{!dados&&!erro&&<p role="status">Consultando o vínculo atual…</p>}{dados&&<><strong>{dados.codigo_produto} · {dados.descricao}</strong><p>Número de série: <b>{dados.numero_serie}</b></p><p>EPC anterior: <b>{dados.epc_anterior}</b></p>{etapa==='NOVO'&&<><CampoLeitura autoFocus camera tipoLeitura="EPC" rotulo="novo EPC" inputMode="numeric" valor={epc} alterar={v=>EPC(v.toUpperCase())} aoLer={ler} disabled={ocupado}/><button type="button" className="ghost" disabled={ocupado||!epc} onClick={()=>ler(epc)}>Conferir novo EPC</button><small>A leitura do novo código apenas abre a revisão. A troca depende da confirmação manual.</small></>}{etapa==='CONFIRMAR'&&<><p className="wmsErro">Novo EPC: <b>{epc}</b></p><p>A troca será registrada com usuário, data e hora, EPC anterior e novo.</p><footer><button type="button" className="ghost" autoFocus disabled={ocupado} onClick={()=>ET('NOVO')}>Voltar sem trocar</button><button type="button" className="comprasBotaoAvaria" disabled={ocupado} onClick={()=>void confirmar()}>{ocupado?'Confirmando…':'Confirmar troca de EPC'}</button></footer></>}{etapa==='PENDENTE'&&<p>Solicitação registrada. Aguarde a confirmação antes de bipar o novo EPC na conferência.</p>}</>}{erro&&<p className="wmsErro" role="alert">{erro}</p>}<button type="button" className="ghost" disabled={ocupado} onClick={fechar}>OK · Voltar à conferência</button></div></ModalWms>;
}
