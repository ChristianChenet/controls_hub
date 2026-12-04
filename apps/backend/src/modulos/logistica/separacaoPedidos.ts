import {listarFilaSeparacaoHub} from './filaSeparacaoHub.js';
import sql from 'mssql';
import {z} from 'zod';
import type {PoolClient} from 'pg';
import {banco} from '../../banco/conexao.js';
import {abrirDecisIdentificacao} from './identificacaoDecis.js';
import {operadorDecis} from './usuarioDecis.js';
import {fonteSeparacao,filtrosSeparacao,notasAvancadasSeparacao,type PedidoSeparacao} from './consultaSeparacao.js';
import {aplicarMudancaSeparacao,ConflitoSeparacao} from './movimentoSeparacao.js';
import {gerarImpressaoSeparacao} from './impressaoSeparacao.js';
import {opcoesExpedicao,invalidarCacheExpedicao} from './workflowExpedicao.js';

type Registro=Record<string,any>;
const inteiro=z.coerce.number().int().positive().max(2147483647);
const ids=z.array(inteiro).min(1).max(100).refine(v=>new Set(v).size===v.length,'Selecione cada pedido uma única vez.');
export const normalizarSeparador=(v:string)=>v.normalize('NFKC').replace(/\s+/g,' ').trim().toUpperCase();
const nomes=z.array(z.string().transform(normalizarSeparador).pipe(z.string().min(1).max(80))).max(12).transform(v=>[...new Set(v)]);
const dataISO=(v:unknown)=>v instanceof Date?v.toISOString().slice(0,10):String(v??'').slice(0,10);
const data=z.preprocess(v=>v===''||v===undefined?null:v,z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(v=>{const d=new Date(v+'T12:00:00Z');return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===v;},'Data de coleta inválida.').nullable().default(null));
const metadados=z.object({separadores:nomes.default([]),previsao_coleta:data});
const preparar=metadados.extend({pedidos:ids,chave:z.string().uuid(),tipo:z.enum(['INICIAR','REIMPRIMIR'])});
const retirar=z.object({pedidos:ids,chave:z.string().uuid(),observacao:z.string().trim().max(500).default('')});
const editar=metadados.extend({pedidos:ids,versoes:z.record(z.coerce.number().int().min(0))});

async function contexto(empresa:number,usuario:number){
  const {rows:[u]}=await banco.query(`SELECT U.nome,U.codigo_usuario_decis,E.nome_fantasia,E.razao_social,E.cnpj,E.caminho_logo
    FROM usuarios U JOIN usuarios_empresas UE ON UE.usuario_id=U.id AND UE.empresa_id=$1 AND UE.ativo
    JOIN empresas E ON E.id=UE.empresa_id WHERE U.id=$2 AND U.ativo AND NOT U.excluido`,[empresa,usuario]);
  if(!u)throw new Error('Usuário não autorizado nesta empresa.');
  return {nome:u.nome,codigo_usuario_decis:u.codigo_usuario_decis,empresa:{nome_fantasia:u.nome_fantasia,razao_social:u.razao_social,cnpj:u.cnpj,caminho_logo:u.caminho_logo}};
}
function codigoOperador(ctx:Registro){const codigo=Number(ctx.codigo_usuario_decis);if(!Number.isInteger(codigo)||codigo<=0)throw new Error('Configure seu usuário do Decis em Configurações → Usuários antes de iniciar ou retirar pedidos da separação.');return codigo;}
type DecisAberto=Awaited<ReturnType<typeof abrirDecisIdentificacao>>;
async function comDecis<T>(empresa:number,necessario:boolean,executar:(a:DecisAberto|null)=>Promise<T>){
  const a=necessario?await abrirDecisIdentificacao(empresa):null;
  try{return await executar(a);}finally{if(a)await a.pool.close();}
}

async function comTravas<T>(empresa:number,pedidos:number[],executar:(c:PoolClient)=>Promise<T>){
  const c=await banco.connect(),travas:string[]=[];
  try{
    for(const id of [...new Set(pedidos)].sort((a,b)=>a-b)){
      const chave=`separacao:${empresa}:${id}`;
      if(!(await c.query('SELECT pg_try_advisory_lock(hashtextextended($1,0)) AS ok',[chave])).rows[0].ok)
        throw new Error('Outro usuário está alterando um dos pedidos. Atualize e tente novamente.');
      travas.push(chave);
    }
    return await executar(c);
  }finally{let falhou=false;for(const chave of travas.reverse())await c.query('SELECT pg_advisory_unlock(hashtextextended($1,0))',[chave]).catch(()=>{falhou=true;});c.release(falhou);}
}
async function atuais(empresa:number,pedidos:number[],c:PoolClient|typeof banco=banco){
  if(!pedidos.length)return new Map<number,Registro>();
  const {rows}=await c.query('SELECT * FROM logistica_separacao_pedidos WHERE empresa_id=$1 AND pedido_sequencial=ANY($2::INT[])',[empresa,pedidos]);
  return new Map<number,Registro>(rows.map(p=>[Number(p.pedido_sequencial),p]));
}
async function detalhar(empresa:number,aba:'AGUARDANDO'|'EM_SEPARACAO',pedidos:number[]){
  const r=await fonteSeparacao(empresa,{aba},pedidos);
  if(r.pedidos.length!==pedidos.length)throw new Error('Um dos pedidos não está mais nesta etapa ou não possui itens liberados. Atualize a lista.');
  const codigos=[...new Set(r.pedidos.flatMap(p=>p.itens.map(i=>String(i.Item))))];
  const {rows}=await banco.query('SELECT DISTINCT ON(codigo_erp_decis) codigo_erp_decis,nome_interno FROM produtos WHERE empresa_id=$1 AND codigo_erp_decis=ANY($2::TEXT[]) AND NOT excluido ORDER BY codigo_erp_decis,id',[empresa,codigos]);
  const descricoes=new Map(rows.map(p=>[p.codigo_erp_decis,p.nome_interno]));
  const {rows:locais}=await banco.query(`SELECT codigo,ARRAY_AGG(DISTINCT COALESCE(NULLIF(localizacao_mapa,''),localizacao) ORDER BY COALESCE(NULLIF(localizacao_mapa,''),localizacao)) AS localizacoes FROM logistica_conferencia_decis WHERE empresa_id=$1 AND filial='11' AND codigo=ANY($2::TEXT[]) AND ativo AND quantidade_fisico>0 AND tipo<>'DIFERENCA' AND NULLIF(COALESCE(NULLIF(localizacao_mapa,''),localizacao),'') IS NOT NULL AND UPPER(COALESCE(NULLIF(localizacao_mapa,''),localizacao)) NOT LIKE 'SEM %' AND UPPER(COALESCE(NULLIF(localizacao_mapa,''),localizacao)) NOT LIKE 'OUTRA FILIAL%' GROUP BY codigo`,[empresa,codigos]);
  const localizacoes=new Map(locais.map(l=>[l.codigo,l.localizacoes]));
  for(const p of r.pedidos)for(const i of p.itens){i.descricao=descricoes.get(String(i.Item))||i.descricao||'PRODUTO '+i.Item;i.localizacoes_bataguassu=localizacoes.get(String(i.Item))??[];}
  return r.pedidos;
}
function originais(p:PedidoSeparacao,anterior:Registro|undefined,marcador?:string):Registro[]{
  return p.itens.map(i=>{
    const salvo=(anterior?.originais??[]).find((a:Registro)=>a.Lote===i.Lote&&a.Sequencia===i.Sequencia);
    const proprio=salvo?.marcador&&String(i.observacao_entrada??'').startsWith(salvo.marcador);
    return {...i,estagio_origem:marcador?i.estagio:proprio?salvo.estagio_origem:i.origem_historico,
      estagio_item_origem:marcador?i.estagio_item:proprio?salvo.estagio_item_origem:i.origem_historico,
      marcador:marcador||salvo?.marcador||''};
  });
}
async function evento(c:PoolClient,empresa:number,usuario:number,tipo:string,pedidos:PedidoSeparacao[],dados:Registro,impressao:number|null=null,operacao:string|null=null){
  for(const p of pedidos)await c.query(`INSERT INTO logistica_separacao_eventos(empresa_id,pedido_sequencial,lotes,evento,impressao_id,operacao_id,dados,usuario_id)
    VALUES($1,$2,$3::INT[],$4,$5,$6,$7::JSONB,$8) ON CONFLICT DO NOTHING`,
    [empresa,p.pedido_sequencial,[...new Set(p.itens.map(i=>Number(i.Lote)))],tipo,impressao,operacao,JSON.stringify({...dados,pedido:p.pedido,filial:p.filial,quantidade:p.quantidade,produtos:p.produtos,itens:p.itens.map(i=>({codigo:i.Item,descricao:i.descricao,quantidade:i.quantidade,lote:i.Lote}))}),usuario]);
}
async function salvarMetadados(c:PoolClient,empresa:number,usuario:number,pedidos:PedidoSeparacao[],dados:Registro,impressao:number|null,marcador?:string){
  const anteriores=await atuais(empresa,pedidos.map(p=>p.pedido_sequencial),c);
  for(const p of pedidos){
    const anterior=anteriores.get(p.pedido_sequencial),mapa=new Map<string,Registro>((anterior?.originais??[]).map((i:Registro)=>[`${i.Lote}:${i.Sequencia}`,i]));
    const preservar=Boolean(marcador&&anterior&&Number(anterior.versao)!==Number(p.versao_metadata??0));
    if(preservar&&anterior?.ativo===false)continue;
    for(const i of originais(p,anterior,marcador))if(!preservar||!mapa.has(`${i.Lote}:${i.Sequencia}`))mapa.set(`${i.Lote}:${i.Sequencia}`,i);
    const atuais=preservar?anterior!:dados;
    await c.query(`INSERT INTO logistica_separacao_pedidos(empresa_id,pedido_sequencial,impressao_id,separadores,previsao_coleta,originais,alterado_por)
      VALUES($1,$2,$3,$4::JSONB,$5,$6::JSONB,$7)
      ON CONFLICT(empresa_id,pedido_sequencial) DO UPDATE SET ativo=TRUE,impressao_id=COALESCE(EXCLUDED.impressao_id,logistica_separacao_pedidos.impressao_id),
      separadores=EXCLUDED.separadores,previsao_coleta=EXCLUDED.previsao_coleta,originais=EXCLUDED.originais,alterado_por=EXCLUDED.alterado_por,alterado_em=NOW(),versao=logistica_separacao_pedidos.versao+1`,
      [empresa,p.pedido_sequencial,preservar?anterior?.impressao_id:impressao,JSON.stringify(atuais.separadores),atuais.previsao_coleta,JSON.stringify([...mapa.values()]),usuario]);
  }
}

export async function opcoesSeparacao(empresa:number,usuario:number){
  const opcoes=await opcoesExpedicao(empresa);
  const {rows:recentes}=await banco.query(`SELECT N.nome,MAX(I.criado_em) AS usado_em,COUNT(*)::INT AS usos
    FROM logistica_separacao_impressoes I CROSS JOIN LATERAL JSONB_ARRAY_ELEMENTS_TEXT(I.separadores) N(nome)
    WHERE I.empresa_id=$1 AND I.status<>'CANCELADA' GROUP BY N.nome ORDER BY usado_em DESC,N.nome LIMIT 24`,[empresa]);
  return {...opcoes,recentes,operador_configurado:(await operadorDecis(empresa,usuario)).configurado};
}
export async function listarSeparacao(empresa:number,query:unknown){return listarFilaSeparacaoHub(empresa,query);}
export async function obterImpressaoSeparacao(empresa:number,id:number){
  const {rows:[d]}=await banco.query('SELECT * FROM logistica_separacao_impressoes WHERE empresa_id=$1 AND id=$2',[empresa,id]);
  if(!d)throw new Error('Impressão não encontrada nesta empresa.');
  return {...d,html:gerarImpressaoSeparacao(d)};
}
export async function prepararImpressaoSeparacao(empresa:number,usuario:number,body:unknown){
  const d=preparar.parse(body),ctx=await contexto(empresa,usuario);
  const {rows:[jaExiste]}=await banco.query('SELECT id FROM logistica_separacao_impressoes WHERE empresa_id=$1 AND chave=$2',[empresa,d.chave]);
  if(d.tipo==='INICIAR')codigoOperador(ctx);
  const snapshot=jaExiste?null:await detalhar(empresa,d.tipo==='INICIAR'?'AGUARDANDO':'EM_SEPARACAO',d.pedidos);
  return comTravas(empresa,d.pedidos,async c=>{
    const {rows:[existente]}=await c.query('SELECT * FROM logistica_separacao_impressoes WHERE empresa_id=$1 AND chave=$2',[empresa,d.chave]);
    if(existente){
      if(Number(existente.criado_por)!==usuario||existente.tipo!==d.tipo||JSON.stringify(existente.separadores)!==JSON.stringify(d.separadores)
        ||dataISO(existente.previsao_coleta)!==dataISO(d.previsao_coleta)
        ||JSON.stringify(existente.pedidos.map((p:Registro)=>p.pedido_sequencial).sort((a:number,b:number)=>a-b))!==JSON.stringify([...d.pedidos].sort((a,b)=>a-b)))throw new Error('Esta solicitação já foi usada com outros dados. Gere uma nova impressão.');
      return {...existente,html:gerarImpressaoSeparacao(existente)};
    }
    if(!snapshot)throw new Error('A impressão mudou. Tente novamente.');
    const pedidos=snapshot,meta=await atuais(empresa,d.pedidos,c);
    for(const p of pedidos)p.versao_metadata=meta.get(p.pedido_sequencial)?.versao??0;
    await c.query('BEGIN');
    try{
      const {rows:[doc]}=await c.query(`INSERT INTO logistica_separacao_impressoes(empresa_id,chave,tipo,separadores,previsao_coleta,pedidos,empresa,usuario_nome,criado_por)
        VALUES($1,$2,$3,$4::JSONB,$5,$6::JSONB,$7::JSONB,$8,$9) RETURNING *`,[empresa,d.chave,d.tipo,JSON.stringify(d.separadores),d.previsao_coleta,JSON.stringify(pedidos),JSON.stringify(ctx.empresa),ctx.nome,usuario]);
      await evento(c,empresa,usuario,'IMPRESSAO_PREPARADA',pedidos,{separadores:d.separadores,previsao_coleta:d.previsao_coleta,tipo:d.tipo,usuario_nome:ctx.nome},Number(doc.id));
      await c.query('COMMIT');return {...doc,html:gerarImpressaoSeparacao(doc)};
    }catch(e){await c.query('ROLLBACK');throw e;}
  });
}

async function executarOperacao(empresa:number,usuario:number,op:Registro,c:PoolClient,ctx:Registro,a:DecisAberto|null){
  if(op.status==='CONCLUIDA')return op.retorno;
  if(op.status==='REJEITADA')throw new Error('Esta operação foi rejeitada porque os pedidos mudaram. Atualize a tela.');
  if(!a)throw new Error('Conexão com o Decis indisponível.');
  const codigo=codigoOperador(ctx),notasXml=await notasAvancadasSeparacao(empresa,c,true),tx=new sql.Transaction(a.pool);
  let retorno:Registro;
  try{
    await tx.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
    retorno=await aplicarMudancaSeparacao(tx,a.empresa,codigo,{id:op.id,tipo:op.tipo,pedidos:op.pedidos,observacao:op.observacao},notasXml);
    await tx.commit();
  }catch(e){
    await tx.rollback().catch(()=>{});
    if(e instanceof ConflitoSeparacao){
      await c.query('BEGIN');try{
        await c.query("UPDATE logistica_separacao_operacoes SET status='REJEITADA',retorno=$3::JSONB WHERE id=$1 AND empresa_id=$2",[op.id,empresa,JSON.stringify({erro:e.message})]);
        if(op.impressao_id)await c.query("UPDATE logistica_separacao_impressoes SET status='EXPIRADA' WHERE id=$1 AND empresa_id=$2",[op.impressao_id,empresa]);
        await evento(c,empresa,usuario,'SEPARACAO_NAO_CONCLUIDA',op.pedidos,{erro:e.message,usuario_nome:ctx.nome},op.impressao_id,op.id);
        await c.query('COMMIT');
      }catch(erro){await c.query('ROLLBACK');throw erro;}
    }
    throw e;
  }
  await c.query('BEGIN');
  try{
    const {rows:[atual]}=await c.query('SELECT status,retorno FROM logistica_separacao_operacoes WHERE id=$1 AND empresa_id=$2 FOR UPDATE',[op.id,empresa]);
    if(atual.status==='CONCLUIDA'){await c.query('COMMIT');return atual.retorno;}
    if(op.tipo==='INICIAR'){
      const {rows:[doc]}=await c.query('SELECT * FROM logistica_separacao_impressoes WHERE id=$1 AND empresa_id=$2',[op.impressao_id,empresa]);
      await salvarMetadados(c,empresa,usuario,op.pedidos,doc,Number(doc.id),'[CSH-SEP:'+op.id+']');
      await c.query("UPDATE logistica_separacao_impressoes SET status='CONFIRMADA',confirmado_em=NOW() WHERE id=$1 AND empresa_id=$2",[doc.id,empresa]);
      await evento(c,empresa,usuario,'SEPARACAO_INICIADA',op.pedidos,{separadores:doc.separadores,previsao_coleta:doc.previsao_coleta,usuario_nome:ctx.nome,impressao_confirmada:true},Number(doc.id),op.id);
    }else{
      for(const p of op.pedidos)await c.query("UPDATE logistica_separacao_pedidos SET ativo=FALSE,originais='[]',versao=versao+1,alterado_por=$3,alterado_em=NOW() WHERE empresa_id=$1 AND pedido_sequencial=$2 AND ($4::BOOL=FALSE OR versao=$5)",[empresa,p.pedido_sequencial,usuario,Boolean(retorno.reconciliada),p.versao_metadata??0]);
      await evento(c,empresa,usuario,'SEPARACAO_RETIRADA',op.pedidos,{observacao:op.observacao,usuario_nome:ctx.nome},null,op.id);
    }
    const resultado={...retorno,concluida:true,pedidos:op.pedidos.map((p:PedidoSeparacao)=>p.pedido_sequencial)};
    await c.query("UPDATE logistica_separacao_operacoes SET status='CONCLUIDA',retorno=$3::JSONB,concluido_em=NOW() WHERE id=$1 AND empresa_id=$2",[op.id,empresa,JSON.stringify(resultado)]);
    for(const p of op.pedidos)await c.query("INSERT INTO logistica_saidas_sincronizacoes(empresa_id,pedido) VALUES($1,$2) ON CONFLICT(empresa_id,pedido) DO UPDATE SET proxima_tentativa_em=NOW(),erro=NULL,revisao=logistica_saidas_sincronizacoes.revisao+1",[empresa,p.pedido]);
    await c.query('COMMIT');invalidarCacheExpedicao(empresa);return resultado;
  }catch(e){await c.query('ROLLBACK');throw e;}
}

export async function confirmarImpressaoSeparacao(empresa:number,usuario:number,id:number){
  const ctx=await contexto(empresa,usuario),doc=await obterImpressaoSeparacao(empresa,id),pedidos=doc.pedidos as PedidoSeparacao[];
  if(doc.tipo==='INICIAR'&&doc.status==='PREPARADA')await detalhar(empresa,'AGUARDANDO',pedidos.map(p=>p.pedido_sequencial));
  return comDecis(empresa,doc.tipo==='INICIAR'&&doc.status!=='CONFIRMADA',a=>comTravas(empresa,pedidos.map(p=>p.pedido_sequencial),async c=>{
    const {rows:[atual]}=await c.query('SELECT * FROM logistica_separacao_impressoes WHERE empresa_id=$1 AND id=$2',[empresa,id]);
    if(atual.status==='CONFIRMADA')return {concluida:true,pedidos:pedidos.map(p=>p.pedido_sequencial)};
    if(!['PREPARADA','CONFIRMANDO'].includes(atual.status))throw new Error('Esta impressão foi cancelada ou os pedidos mudaram. Gere uma nova impressão.');
    if(Number(atual.criado_por)!==usuario)throw new Error('A confirmação deve ser feita pelo usuário que gerou a impressão.');
    if(atual.tipo==='REIMPRIMIR'){
      const meta=await atuais(empresa,pedidos.map(p=>p.pedido_sequencial),c);
      if(pedidos.some(p=>(meta.get(p.pedido_sequencial)?.versao??0)!==p.versao_metadata))throw new Error('Os separadores foram alterados por outro usuário. Atualize e gere uma nova reimpressão.');
      await c.query('BEGIN');try{
        await salvarMetadados(c,empresa,usuario,pedidos,atual,id);
        await c.query("UPDATE logistica_separacao_impressoes SET status='CONFIRMADA',confirmado_em=NOW() WHERE empresa_id=$1 AND id=$2",[empresa,id]);
        await evento(c,empresa,usuario,'SEPARACAO_REIMPRESSA',pedidos,{separadores:atual.separadores,previsao_coleta:atual.previsao_coleta,usuario_nome:ctx.nome},id);
        await c.query('COMMIT');invalidarCacheExpedicao(empresa);return {concluida:true};
      }catch(e){await c.query('ROLLBACK');throw e;}
    }
    const {rows:[existente]}=await c.query('SELECT * FROM logistica_separacao_operacoes WHERE id=$1 AND empresa_id=$2',[atual.chave,empresa]);
    const observacao=`INÍCIO DE SEPARAÇÃO. IMPRESSÃO SEP-${id}. IMPRESSO POR: ${atual.usuario_nome}. SEPARADORES: ${atual.separadores.join(' / ')||'NÃO INFORMADOS'}. PREVISÃO DE COLETA: ${dataISO(atual.previsao_coleta)||'NÃO INFORMADA'}.`;
    if(!existente){
      const meta=await atuais(empresa,pedidos.map(p=>p.pedido_sequencial),c);
      if(pedidos.some(p=>(meta.get(p.pedido_sequencial)?.versao??0)!==p.versao_metadata))throw new Error('Os separadores foram alterados por outro usuário. Atualize e gere uma nova impressão.');
      await c.query('BEGIN');try{
        await c.query("INSERT INTO logistica_separacao_operacoes(id,empresa_id,tipo,impressao_id,pedidos,usuario_id,observacao) VALUES($1,$2,'INICIAR',$3,$4::JSONB,$5,$6)",[atual.chave,empresa,id,JSON.stringify(pedidos),usuario,observacao]);
        await c.query("UPDATE logistica_separacao_impressoes SET status='CONFIRMANDO' WHERE id=$1 AND empresa_id=$2",[id,empresa]);await c.query('COMMIT');
      }catch(e){await c.query('ROLLBACK');throw e;}
    }
    return executarOperacao(empresa,usuario,{...existente,id:atual.chave,tipo:'INICIAR',pedidos,impressao_id:id,observacao},c,ctx,a);
  }));
}

export async function retirarPedidosSeparacao(empresa:number,usuario:number,body:unknown){
  const d=retirar.parse(body),ctx=await contexto(empresa,usuario);
  codigoOperador(ctx);
  const {rows:[jaExiste]}=await banco.query('SELECT id FROM logistica_separacao_operacoes WHERE id=$1 AND empresa_id=$2',[d.chave,empresa]);
  const snapshot=jaExiste?null:await detalhar(empresa,'EM_SEPARACAO',d.pedidos);
  return comDecis(empresa,true,a=>comTravas(empresa,d.pedidos,async c=>{
    const {rows:[existente]}=await c.query('SELECT * FROM logistica_separacao_operacoes WHERE id=$1 AND empresa_id=$2',[d.chave,empresa]);
    if(existente){if(existente.tipo!=='RETIRAR'||Number(existente.usuario_id)!==usuario||JSON.stringify(existente.pedidos.map((p:PedidoSeparacao)=>p.pedido_sequencial).sort((a:number,b:number)=>a-b))!==JSON.stringify([...d.pedidos].sort((a,b)=>a-b)))throw new Error('Identificador de operação inválido.');return executarOperacao(empresa,usuario,existente,c,ctx,a);}
    if(!snapshot)throw new Error('A operação mudou. Tente novamente.');
    const pedidos=snapshot,meta=await atuais(empresa,d.pedidos,c);
    for(const p of pedidos){p.itens=originais(p,meta.get(p.pedido_sequencial));p.versao_metadata=meta.get(p.pedido_sequencial)?.versao??0;}
    const observacao=`RETIRADA DA SEPARAÇÃO POR ${ctx.nome}. ${d.observacao}`;
    await c.query("INSERT INTO logistica_separacao_operacoes(id,empresa_id,tipo,pedidos,usuario_id,observacao) VALUES($1,$2,'RETIRAR',$3::JSONB,$4,$5)",[d.chave,empresa,JSON.stringify(pedidos),usuario,observacao]);
    return executarOperacao(empresa,usuario,{id:d.chave,tipo:'RETIRAR',pedidos,observacao},c,ctx,a);
  }));
}

export async function alterarSeparadores(empresa:number,usuario:number,body:unknown){
  const d=editar.parse(body),ctx=await contexto(empresa,usuario),pedidos=await detalhar(empresa,'EM_SEPARACAO',d.pedidos);
  return comTravas(empresa,d.pedidos,async c=>{
    const antes=await atuais(empresa,d.pedidos,c);
    if(d.pedidos.some(pid=>(antes.get(pid)?.versao??0)!==d.versoes[String(pid)]))throw new Error('Os dados foram alterados por outro usuário. Atualize a lista antes de salvar.');
    await c.query('BEGIN');try{
      await salvarMetadados(c,empresa,usuario,pedidos,d,null);
      for(const p of pedidos)await evento(c,empresa,usuario,'SEPARADORES_ALTERADOS',[p],{antes:{separadores:antes.get(p.pedido_sequencial)?.separadores??[],previsao_coleta:antes.get(p.pedido_sequencial)?.previsao_coleta??null},separadores:d.separadores,previsao_coleta:d.previsao_coleta,usuario_nome:ctx.nome});
      await c.query('COMMIT');invalidarCacheExpedicao(empresa);return {salvo:true};
    }catch(e){await c.query('ROLLBACK');throw e;}
  });
}
export async function cancelarImpressaoSeparacao(empresa:number,usuario:number,id:number){
  const ctx=await contexto(empresa,usuario),doc=await obterImpressaoSeparacao(empresa,id);
  return comTravas(empresa,doc.pedidos.map((p:PedidoSeparacao)=>p.pedido_sequencial),async c=>{
    await c.query('BEGIN');try{
      const {rows:[atual]}=await c.query("UPDATE logistica_separacao_impressoes SET status='CANCELADA' WHERE empresa_id=$1 AND id=$2 AND criado_por=$3 AND status='PREPARADA' RETURNING *",[empresa,id,usuario]);
      if(!atual)throw new Error('Esta impressão já foi confirmada ou está sendo processada. Atualize o histórico.');
      await evento(c,empresa,usuario,'IMPRESSAO_CANCELADA',atual.pedidos,{usuario_nome:ctx.nome},id);
      await c.query('COMMIT');return {cancelada:true};
    }catch(e){await c.query('ROLLBACK');throw e;}
  });
}
export async function historicoSeparacao(empresa:number,query:unknown){
  const d=z.object({pedido_sequencial:inteiro.nullable().optional(),pagina:z.coerce.number().int().min(0).max(10000).default(0)}).parse(query);
  const {rows}=await banco.query(`SELECT E.id,E.pedido_sequencial,E.lotes,E.evento,E.impressao_id,E.dados,E.criado_em,
    COALESCE(E.dados->>'usuario_nome',U.nome) AS usuario,I.status AS status_impressao,I.criado_por
    FROM logistica_separacao_eventos E JOIN usuarios U ON U.id=E.usuario_id
    LEFT JOIN logistica_separacao_impressoes I ON I.id=E.impressao_id AND I.empresa_id=E.empresa_id
    WHERE E.empresa_id=$1 AND ($2::INT IS NULL OR E.pedido_sequencial=$2) ORDER BY E.id DESC LIMIT 51 OFFSET $3`,[empresa,d.pedido_sequencial??null,d.pagina*50]);
  return {eventos:rows.slice(0,50),tem_mais:rows.length>50};
}

export async function grupoSeparacao(empresa:number,pedido:number){
  const pid=inteiro.parse(pedido),meta=await atuais(empresa,[pid]);
  const marcadores=[...new Set((meta.get(pid)?.originais??[]).map((i:Registro)=>String(i.marcador??'')).filter(Boolean))];
  if(!marcadores.length)return {pedidos:[]};
  const {rows}=await banco.query(`SELECT M.pedido_sequencial FROM logistica_separacao_pedidos M WHERE M.empresa_id=$1 AND M.ativo AND EXISTS(SELECT 1 FROM JSONB_ARRAY_ELEMENTS(M.originais) I WHERE I->>'marcador'=ANY($2::TEXT[])) ORDER BY M.pedido_sequencial LIMIT 101`,[empresa,marcadores]);
  if(rows.length>100)throw new Error('Este grupo ultrapassa 100 pedidos. Selecione os pedidos em partes.');
  if(rows.length<2)return {pedidos:[]};
  const fonte=await fonteSeparacao(empresa,{aba:'EM_SEPARACAO'},rows.map(v=>Number(v.pedido_sequencial)));
  const metadados=await atuais(empresa,fonte.pedidos.map(p=>p.pedido_sequencial));
  return {pedidos:fonte.pedidos.map(({itens,...p})=>({...p,separadores:metadados.get(p.pedido_sequencial)?.separadores??[],previsao_coleta:metadados.get(p.pedido_sequencial)?.previsao_coleta??null,versao_separacao:metadados.get(p.pedido_sequencial)?.versao??0}))};
}
