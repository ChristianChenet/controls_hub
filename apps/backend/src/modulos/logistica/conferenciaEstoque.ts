import sql from 'mssql';
import {banco} from '../../banco/conexao.js';
import type {PoolClient} from 'pg';
import {obterSqlEstoque,lerCorpoSqlEstoque,validarSqlEstoque} from './sqlEstoque.js';
import {lerDecis} from './integracaoDecisWms.js';
import {atualizarCadastros} from './agendamentosWms.js';
import {tiposConjuntoSqlWms} from './modeloWms.js';
export function normalizarConferencia(linhas:Record<string,any>[]){
 const unicas=new Set<string>();return linhas.map(r=>{
  const tipo=/DIFERENCA(?: DE)? ESTOQUE/.test(String(r.Localizacao??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase())?'DIFERENCA':'SERIE';
  const v={filial:String(r.Filial).trim(),codigo:String(r.Codigo).trim(),tipo,numero_serie:tipo==='DIFERENCA'?'':String(r['Numero de Serie']??'').trim(),descricao:String(r.Descricao??'').trim(),epc:tipo==='DIFERENCA'?'':String(r.EPC??'').trim().toUpperCase(),localizacao:String(r.Localizacao??'').trim(),entrada:tipo==='DIFERENCA'?Math.max(Number(r.Quantidade),0):r.Entrada==null?null:Number(r.Entrada),saida:tipo==='DIFERENCA'?Math.max(-Number(r.Quantidade),0):r.Saida==null?null:Number(r.Saida),quantidade:Number(r.Quantidade),quantidade_fisico:Number(r.Fisico??r.Quantidade),quantidade_seminovos:Number(r.SemiNovos??0),sem_serie:Boolean(r.SemSerie),barracao:r.Barracao==null?null:String(r.Barracao),alteracao_origem:r['Ultima Alteracao']?new Date(r['Ultima Alteracao']).toISOString().slice(0,23):null};
  if(!/^\d+$/.test(v.codigo)||!/^\d+$/.test(v.filial)||![v.quantidade,v.quantidade_fisico,v.quantidade_seminovos].every(Number.isFinite)||Math.abs(v.quantidade-v.quantidade_fisico-v.quantidade_seminovos)>0.000001||(tipo==='SERIE'&&!v.numero_serie))throw new Error('Consulta retornou identidade ou quantidade invalida. Retrato anterior preservado.');
  const chave=JSON.stringify([v.filial,v.codigo,v.tipo,v.numero_serie]);if(unicas.has(chave))throw new Error('Consulta retornou serie duplicada por produto/filial: '+chave+'. Atualizacao interrompida.');unicas.add(chave);return v;
 });
}
export async function aplicarRetratoConferencia(c:PoolClient,empresa:number,empresaDecis:number,linhas:ReturnType<typeof normalizarConferencia>,escopo?:{codigo:string}){
 if(escopo&&linhas.some(l=>l.codigo!==escopo.codigo))throw new Error('Atualização parcial contém outro produto.');
 if(!linhas.length)throw new Error('Consulta documental vazia; retrato anterior preservado para verificacao.');
 await c.query(`CREATE TEMP TABLE wms_conf_fonte(filial text,codigo text,tipo text,numero_serie text,descricao text,epc text,localizacao text,entrada numeric(28,6),saida numeric(28,6),quantidade numeric(28,6),quantidade_fisico numeric(28,6),quantidade_seminovos numeric(28,6),sem_serie boolean,barracao text,alteracao_origem timestamp,PRIMARY KEY(filial,codigo,tipo,numero_serie)) ON COMMIT DROP`);
 for(let i=0;i<linhas.length;i+=5000)await c.query(`INSERT INTO wms_conf_fonte SELECT * FROM jsonb_to_recordset($1::jsonb) AS x(filial text,codigo text,tipo text,numero_serie text,descricao text,epc text,localizacao text,entrada numeric,saida numeric,quantidade numeric,quantidade_fisico numeric,quantidade_seminovos numeric,sem_serie boolean,barracao text,alteracao_origem timestamp)`,[JSON.stringify(linhas.slice(i,i+5000))]);
 await c.query(`WITH ultimo AS (
   SELECT DISTINCT ON (filial,codigo,identidade_retrato) *
   FROM logistica_enderecamento_produto
   WHERE empresa_id=$1 AND empresa_decis=$2 AND ($3::text IS NULL OR codigo=$3)
   ORDER BY filial,codigo,identidade_retrato,id DESC
  )
  UPDATE wms_conf_fonte f SET barracao=u.destino_barracao,localizacao=u.destino_localizacao,epc=u.epc
  FROM ultimo u
  WHERE f.tipo='SERIE' AND (f.filial,f.codigo,f.numero_serie)=(u.filial,u.codigo,u.identidade_retrato)
    AND (
     EXISTS(SELECT 1 FROM logistica_enderecos_wms e WHERE e.empresa_id=u.empresa_id AND e.id=u.destino_id
      AND e.ativo AND e.filial=u.filial AND e.barracao=u.destino_barracao AND e.localizacao=u.destino_localizacao)
     OR (u.destino_id IS NULL AND EXISTS(SELECT 1 FROM logistica_barracoes b WHERE b.empresa_id=u.empresa_id
      AND b.filial=u.filial AND b.codigo=u.destino_barracao AND b.ativo))
    )
    AND COALESCE(f.epc,'') IN ('',u.epc)
    AND (CASE WHEN u.local_estoque=11 THEN f.quantidade_seminovos ELSE f.quantidade_fisico END)>0
    AND (f.localizacao,f.barracao,f.alteracao_origem)
      IS NOT DISTINCT FROM (u.retrato_localizacao,u.retrato_barracao,u.retrato_alteracao)`,
  [empresa,empresaDecis,escopo?.codigo??null]);
 const alterados=await c.query(`INSERT INTO logistica_conferencia_decis AS d(empresa_id,empresa_decis,filial,codigo,tipo,numero_serie,produto_id,descricao,epc,localizacao,entrada,saida,quantidade,quantidade_fisico,quantidade_seminovos,sem_serie,barracao,alteracao_origem)
 SELECT $1,$2,f.filial,f.codigo,f.tipo,f.numero_serie,p.produto_id,f.descricao,f.epc,f.localizacao,f.entrada,f.saida,f.quantidade,f.quantidade_fisico,f.quantidade_seminovos,f.sem_serie,f.barracao,f.alteracao_origem FROM wms_conf_fonte f
 LEFT JOIN (SELECT codigo_erp_decis,MIN(id) AS produto_id FROM produtos WHERE empresa_id=$1 AND NOT excluido AND UPPER(COALESCE(tipo_produto,'')) NOT IN (${tiposConjuntoSqlWms}) GROUP BY codigo_erp_decis HAVING COUNT(*)=1) p ON p.codigo_erp_decis=f.codigo
 ON CONFLICT(empresa_id,empresa_decis,filial,codigo,tipo,numero_serie) DO UPDATE SET produto_id=EXCLUDED.produto_id,descricao=EXCLUDED.descricao,epc=EXCLUDED.epc,localizacao=EXCLUDED.localizacao,entrada=EXCLUDED.entrada,saida=EXCLUDED.saida,quantidade=EXCLUDED.quantidade,quantidade_fisico=EXCLUDED.quantidade_fisico,quantidade_seminovos=EXCLUDED.quantidade_seminovos,sem_serie=EXCLUDED.sem_serie,barracao=EXCLUDED.barracao,alteracao_origem=EXCLUDED.alteracao_origem,ativo=TRUE,atualizado_em=NOW()
 WHERE (d.produto_id,d.descricao,d.epc,d.localizacao,d.entrada,d.saida,d.quantidade,d.quantidade_fisico,d.quantidade_seminovos,d.sem_serie,d.barracao,d.alteracao_origem,d.ativo) IS DISTINCT FROM (EXCLUDED.produto_id,EXCLUDED.descricao,EXCLUDED.epc,EXCLUDED.localizacao,EXCLUDED.entrada,EXCLUDED.saida,EXCLUDED.quantidade,EXCLUDED.quantidade_fisico,EXCLUDED.quantidade_seminovos,EXCLUDED.sem_serie,EXCLUDED.barracao,EXCLUDED.alteracao_origem,TRUE) RETURNING codigo`,[empresa,empresaDecis]);
 const removidos=await c.query(`UPDATE logistica_conferencia_decis d SET ativo=FALSE,atualizado_em=NOW() WHERE empresa_id=$1 AND empresa_decis=$2 AND ativo AND ($3::text IS NULL OR codigo=$3) AND NOT EXISTS(SELECT 1 FROM wms_conf_fonte f WHERE (f.filial,f.codigo,f.tipo,f.numero_serie)=(d.filial,d.codigo,d.tipo,d.numero_serie))`,[empresa,empresaDecis,escopo?.codigo??null]);
 const pendentes=(await c.query('SELECT COUNT(DISTINCT codigo)::int AS total FROM logistica_conferencia_decis WHERE empresa_id=$1 AND empresa_decis=$2 AND ativo AND produto_id IS NULL',[empresa,empresaDecis])).rows[0].total;
 return {linhas_lidas:linhas.length,linhas_alteradas:alterados.rowCount,linhas_removidas:removidos.rowCount,cadastros_pendentes:pendentes};
}
export async function executarConferenciaEstoque(empresa:number){
 const c=await banco.connect();let bloqueado=false,id:string|undefined;
 try{
  const cfg=(await c.query("SELECT * FROM logistica_jobs_wms WHERE empresa_id=$1 AND rotina='CONFERENCIA' AND ativo",[empresa])).rows[0];if(!cfg)return {status:'DESATIVADO'};
  bloqueado=(await c.query('SELECT pg_try_advisory_lock(hashtextextended($1,0)) AS ok',[`wms:jobs:${empresa}`])).rows[0].ok;if(!bloqueado)return {status:'IGNORADO',motivo:'Outra integracao em andamento.'};
  id=(await c.query("INSERT INTO logistica_jobs_execucoes_wms(empresa_id,rotina) VALUES($1,'CONFERENCIA') RETURNING id",[empresa])).rows[0].id;
  await c.query("UPDATE logistica_jobs_wms SET ultimo_inicio=NOW(),ultimo_status='EXECUTANDO',ultimo_erro=NULL WHERE empresa_id=$1 AND rotina='CONFERENCIA'",[empresa]);
  const fonteSql=await obterSqlEstoque(empresa);
  const {linhas}=await consultarFonteConferencia(empresa,cfg,fonteSql.consulta);
  if(!linhas.length)throw new Error('Consulta documental vazia. Retrato anterior preservado.');
  const codigos=[...new Set(linhas.map(l=>l.codigo))],cadastrados=(await c.query(`SELECT codigo_erp_decis FROM produtos WHERE empresa_id=$1 AND NOT excluido AND UPPER(COALESCE(tipo_produto,'')) NOT IN (${tiposConjuntoSqlWms}) AND codigo_erp_decis=ANY($2::text[])`,[empresa,codigos])).rows;
  const presentes=new Set(cadastrados.map(p=>p.codigo_erp_decis)),faltantes=codigos.filter(k=>!presentes.has(k));
  let fonte:Awaited<ReturnType<typeof lerDecis>>|undefined;
  for(let i=0;i<faltantes.length;i+=500){const f=await lerDecis(empresa,Number(cfg.conexao_id),Number(cfg.empresa_decis),faltantes.slice(i,i+500),undefined,'cadastros');if(!fonte)fonte=f;else fonte.produtos.push(...f.produtos);}
  await c.query('BEGIN');await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[`wms:${empresa}`]);
  const cadastro=fonte?await atualizarCadastros(c,empresa,Number(cfg.usuario_id),Number(cfg.empresa_decis),fonte):{produtos_inseridos:0};
  const resumo={...await aplicarRetratoConferencia(c,empresa,Number(cfg.empresa_decis),linhas),produtos_inseridos:cadastro.produtos_inseridos,sql_versao:fonteSql.versao};const status=resumo.cadastros_pendentes?'SUCESSO_COM_PENDENCIAS':'SUCESSO';
  await c.query('UPDATE logistica_jobs_execucoes_wms SET fim=NOW(),status=$2,resumo=$3 WHERE id=$1',[id,status,resumo]);
  await c.query("UPDATE logistica_jobs_wms SET ultimo_fim=NOW(),ultimo_status=$2,ultimo_resumo=$3,ultimo_erro=NULL,falhas_consecutivas=0 WHERE empresa_id=$1 AND rotina='CONFERENCIA'",[empresa,status,resumo]);
  await c.query('COMMIT');return {status,...resumo};
 }catch(e){await c.query('ROLLBACK');const erro=e instanceof Error?e.message:'Falha na conferencia';if(id)await c.query("UPDATE logistica_jobs_execucoes_wms SET fim=NOW(),status='ERRO',erro=$2 WHERE id=$1",[id,erro.slice(0,2000)]);if(bloqueado)await c.query("UPDATE logistica_jobs_wms SET ultimo_fim=NOW(),ultimo_status='ERRO',ultimo_erro=$2,falhas_consecutivas=falhas_consecutivas+1 WHERE empresa_id=$1 AND rotina='CONFERENCIA'",[empresa,erro.slice(0,2000)]);return {status:'ERRO',erro};
 }finally{if(bloqueado)await c.query('SELECT pg_advisory_unlock(hashtextextended($1,0))',[`wms:jobs:${empresa}`]);c.release();}
}

async function consultarFonteConferencia(empresa:number,cfg:Record<string,any>,consulta:string){
 validarSqlEstoque(consulta);
 const conn=(await banco.query('SELECT * FROM pim_conexoes_sqlserver WHERE empresa_id=$1 AND id=$2 AND ativo',[empresa,cfg.conexao_id])).rows[0];if(!conn)throw new Error('Conexão Decis não localizada.');
 const pool=await new sql.ConnectionPool({server:conn.host,port:Number(conn.porta||1433),database:conn.banco,user:conn.usuario,password:String(conn.senha??''),options:{encrypt:Boolean(conn.opcoes?.encrypt??false),trustServerCertificate:conn.opcoes?.trustServerCertificate!==false},connectionTimeout:15000,requestTimeout:180000}).connect();
 try{const r=await pool.request().input('empresa_contexto',sql.Int,Number(cfg.empresa_decis)).query(consulta);
  const colunas=Object.keys(r.recordset?.columns||r.recordset?.[0]||{}),obrigatorias=['Filial','Codigo','Descricao','Numero de Serie','EPC','Localizacao','Entrada','Saida','Quantidade','Ultima Alteracao'];
  const ausentes=obrigatorias.filter(k=>!colunas.includes(k));if(ausentes.length)throw new Error('A consulta precisa retornar as colunas: '+ausentes.join(', ')+'. Estoque anterior preservado.');
  const linhas=normalizarConferencia(r.recordset);if(!linhas.length)throw new Error('A consulta retornou vazia. Estoque anterior preservado.');
  return {linhas,colunas,amostra:r.recordset.slice(0,20)};
 }finally{await pool.close();}
}
export async function validarConsultaEstoqueNoDecis(empresa:number,body:unknown){
 const d=lerCorpoSqlEstoque(body),c=await banco.connect();let bloqueado=false;
 try{bloqueado=(await c.query('SELECT pg_try_advisory_lock(hashtextextended($1,0)) AS ok',[`wms:jobs:${empresa}`])).rows[0].ok;
  if(!bloqueado)throw new Error('A integração está em andamento. Aguarde sua conclusão e tente validar novamente.');
  const cfg=(await c.query("SELECT * FROM logistica_jobs_wms WHERE empresa_id=$1 AND rotina='CONFERENCIA'",[empresa])).rows[0];if(!cfg)throw new Error('Configure primeiro a conexão Decis da integração de estoque.');
  const inicio=Date.now(),r=await consultarFonteConferencia(empresa,cfg,d.consulta);
  return {linhas:r.linhas.length,produtos:new Set(r.linhas.map(l=>l.codigo)).size,filiais:[...new Set(r.linhas.map(l=>l.filial))].sort(),diferencas:r.linhas.filter(l=>l.tipo==='DIFERENCA').length,duracao_ms:Date.now()-inicio,colunas:r.colunas,amostra:r.amostra,validado_em:new Date().toISOString()};
 }catch(e){throw new Error((e as Error).message);}finally{if(bloqueado)await c.query('SELECT pg_advisory_unlock(hashtextextended($1,0))',[`wms:jobs:${empresa}`]);c.release();}
}
