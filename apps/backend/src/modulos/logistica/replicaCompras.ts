import {banco} from '../../banco/conexao.js';

type R=Record<string,any>;
export type FonteCompras={notas:R[];itens:R[];conexao_id:number;empresa_decis:number};
type Origem={empresa_id:number;conexao_id:number;empresa_decis:number};
type Carregar=(empresa:number,inicio:string,fim:string)=>Promise<FonteCompras>;
async function origem(empresa:number):Promise<Origem>{
 const c=(await banco.query(`SELECT j.empresa_id,j.conexao_id,j.empresa_decis FROM logistica_jobs_wms j
 JOIN pim_conexoes_sqlserver c ON c.empresa_id=j.empresa_id AND c.id=j.conexao_id AND c.ativo
 WHERE j.empresa_id=$1 AND j.rotina='CONFERENCIA' AND j.empresa_decis>0`,[empresa])).rows[0];
 if(!c)throw new Error('Configure a conexão Decis da integração de estoque antes de consultar as compras.');
 return {empresa_id:empresa,conexao_id:Number(c.conexao_id),empresa_decis:Number(c.empresa_decis)};
}
function anosPeriodo(inicio:string,fim:string){
 const de=Number((inicio||'2025-01-01').slice(0,4)),ate=Number((fim||new Date().getFullYear()+'-12-31').slice(0,4));
 if(de<1900||ate>2100||ate<de||ate-de>50)throw new Error('Selecione um período válido de até 50 anos.');
 return Array.from({length:ate-de+1},(_,i)=>de+i);
}
function estado(rows:R[],anos:number[]){
 const prontas=rows.filter(r=>r.atualizado_em),pendentes=rows.filter(r=>!r.atualizado_em||!r.iniciado_em||new Date(r.iniciado_em)>new Date(r.atualizado_em)||new Date(r.solicitado_em)>new Date(r.iniciado_em)||new Date(r.proxima_tentativa_em).getTime()<=Date.now());
 return {atualizado_em:prontas.length?new Date(Math.min(...prontas.map(r=>new Date(r.atualizado_em).getTime()))).toISOString():null,
  sincronizacao:{pendente:pendentes.length>0,completa:prontas.length===anos.length,carregados:prontas.length,total:anos.length,
   versao:rows.map(r=>r.ano+':'+(r.atualizado_em?new Date(r.atualizado_em).toISOString():'')).join('|'),
   erro:rows.some(r=>r.erro)?'Não foi possível concluir a atualização no Decis. Os dados salvos foram preservados; a atualização será tentada novamente.':null}};
}
async function solicitar(o:Origem,anos:number[],forcar:boolean){
 await banco.query(`INSERT INTO logistica_compras_replicas(empresa_id,conexao_id,empresa_decis,ano)
 SELECT $1,$2,$3,unnest($4::int[]) ON CONFLICT(empresa_id,conexao_id,empresa_decis,ano) DO NOTHING`,[o.empresa_id,o.conexao_id,o.empresa_decis,anos]);
 if(forcar)await banco.query(`UPDATE logistica_compras_replicas SET solicitado_em=clock_timestamp(),proxima_tentativa_em=LEAST(proxima_tentativa_em,clock_timestamp())
 WHERE empresa_id=$1 AND conexao_id=$2 AND empresa_decis=$3 AND ano=ANY($4::int[])
 AND (iniciado_em IS NULL OR iniciado_em<atualizado_em OR iniciado_em<now()-interval '3 minutes')
 AND (iniciado_em IS NULL OR solicitado_em<=iniciado_em)`,[o.empresa_id,o.conexao_id,o.empresa_decis,anos]);
}
export async function estadoReplicaCompras(empresa:number,inicio:string,fim:string){
 const o=await origem(empresa),anos=anosPeriodo(inicio,fim);await solicitar(o,anos,false);
 const r=await banco.query(`SELECT ano,atualizado_em,solicitado_em,iniciado_em,proxima_tentativa_em,erro FROM logistica_compras_replicas
 WHERE empresa_id=$1 AND conexao_id=$2 AND empresa_decis=$3 AND ano=ANY($4::int[]) ORDER BY ano`,[empresa,o.conexao_id,o.empresa_decis,anos]);
 return estado(r.rows,anos);
}
export async function lerReplicaCompras(empresa:number,inicio:string,fim:string,forcar=false){
 const o=await origem(empresa),anos=anosPeriodo(inicio,fim);await solicitar(o,anos,forcar);
 const {rows}=await banco.query(`SELECT * FROM logistica_compras_replicas WHERE empresa_id=$1 AND conexao_id=$2 AND empresa_decis=$3 AND ano=ANY($4::int[]) ORDER BY ano`,[empresa,o.conexao_id,o.empresa_decis,anos]);
 const notas:R[]=[],itens:R[]=[],incluidas=new Set<string>();
 const chave=(n:R)=>[n.filial,n.fornecedor,n.numero,String(n.serie).trim()].join(':');
 for(const r of rows)for(const n of (r.dados?.notas??[]))if((!inicio||n.emissao>=inicio)&&(!fim||n.emissao<=fim)){notas.push(n);incluidas.add(chave(n));}
 for(const r of rows)for(const i of (r.dados?.itens??[]))if(incluidas.has(chave(i)))itens.push(i);
 return {notas,itens,conexao_id:o.conexao_id,empresa_decis:o.empresa_decis,...estado(rows,anos)};
}
export async function executarReplicaCompras(carregar:Carregar){
 const c=await banco.connect();let lock=false;
 try{
  lock=(await c.query('SELECT pg_try_advisory_lock(81729,2917) ok')).rows[0].ok;if(!lock)return false;
  const {rows:[t]}=await c.query(`SELECT r.* FROM logistica_compras_replicas r
   JOIN logistica_jobs_wms j ON j.empresa_id=r.empresa_id AND j.conexao_id=r.conexao_id AND j.empresa_decis=r.empresa_decis AND j.rotina='CONFERENCIA'
   JOIN pim_conexoes_sqlserver s ON s.empresa_id=j.empresa_id AND s.id=j.conexao_id AND s.ativo
   WHERE r.proxima_tentativa_em<=now() ORDER BY (r.dados IS NULL) DESC,r.proxima_tentativa_em,r.ano DESC LIMIT 1`);
  if(!t)return false;
  const params=[Number(t.empresa_id),Number(t.conexao_id),Number(t.empresa_decis),Number(t.ano)];
  await c.query(`UPDATE logistica_compras_replicas SET iniciado_em=clock_timestamp(),proxima_tentativa_em=now()+interval '3 minutes'
   WHERE empresa_id=$1 AND conexao_id=$2 AND empresa_decis=$3 AND ano=$4`,params);
  try{
   const dados=await carregar(params[0],t.ano+'-01-01',t.ano+'-12-31');
   if(dados.conexao_id!==params[1]||dados.empresa_decis!==params[2])throw new Error('A conexão de Compras mudou durante a atualização.');
   // Revalida o escopo antes de publicar o retrato inteiro de um ano, de forma atômica.
   const atual=await origem(params[0]);if(atual.conexao_id!==params[1]||atual.empresa_decis!==params[2])return false;
   await c.query(`UPDATE logistica_compras_replicas SET dados=$5::jsonb,atualizado_em=clock_timestamp(),erro=NULL,
    proxima_tentativa_em=CASE WHEN solicitado_em>iniciado_em THEN now() ELSE now()+interval '5 minutes' END
    WHERE empresa_id=$1 AND conexao_id=$2 AND empresa_decis=$3 AND ano=$4`,[...params,JSON.stringify(dados)]);
  }catch(e){
   await c.query(`UPDATE logistica_compras_replicas SET erro=$5,proxima_tentativa_em=now()+interval '2 minutes'
    WHERE empresa_id=$1 AND conexao_id=$2 AND empresa_decis=$3 AND ano=$4`,[...params,String((e as Error).message).slice(0,2000)]);throw e;
  }
  return true;
 }finally{try{if(lock)await c.query('SELECT pg_advisory_unlock(81729,2917)');}finally{c.release();}}
}
export function iniciarReplicaCompras(carregar:Carregar,log:{warn:(dados:object,mensagem:string)=>void}){
 let ativo=true,timer:ReturnType<typeof setTimeout>,ciclo=0;
 async function executar(){
  try{
   if(ciclo++%20===0)await banco.query(`INSERT INTO logistica_compras_replicas(empresa_id,conexao_id,empresa_decis,ano)
    SELECT j.empresa_id,j.conexao_id,j.empresa_decis,a FROM logistica_jobs_wms j
    JOIN pim_conexoes_sqlserver c ON c.empresa_id=j.empresa_id AND c.id=j.conexao_id AND c.ativo
    CROSS JOIN generate_series(2025,EXTRACT(YEAR FROM CURRENT_DATE)::int) a
    WHERE j.rotina='CONFERENCIA' AND j.empresa_decis>0 ON CONFLICT(empresa_id,conexao_id,empresa_decis,ano) DO NOTHING`);
   if(ativo)await executarReplicaCompras(carregar);
  }catch(e){log.warn({motivo:(e as Error).message},'Falha ao pré-carregar Workflow de Compras; réplica anterior preservada');}
  finally{if(ativo){timer=setTimeout(()=>void executar(),3000);timer.unref();}}
 }
 timer=setTimeout(()=>void executar(),1500);timer.unref();
 return ()=>{ativo=false;clearTimeout(timer);};
}
