import {readFile, writeFile} from 'node:fs/promises';
import sql from 'mssql';
for(const linha of (await readFile(new URL('../.env',import.meta.url),'utf8')).split(/\r?\n/)){
  const m=linha.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
  if(m&&!process.env[m[1]])process.env[m[1]]=m[2].trim().replace(/^['"]|['"]$/g,'');
}
process.env.BANCO_URL??=process.env.DATABASE_URL;
const {banco}=await import('../apps/backend/dist/banco/conexao.js');
const {abrirDecisIdentificacao}=await import('../apps/backend/dist/modulos/logistica/identificacaoDecis.js');
const {saldosUnidadeSeminovos}=await import('../apps/backend/dist/modulos/logistica/saldoUnidadeSeminovos.js');
const {versaoSqlPadrao}=await import('../apps/backend/dist/modulos/logistica/sqlEstoque.js');
const {executarConferenciaEstoque}=await import('../apps/backend/dist/modulos/logistica/conferenciaEstoque.js');
try{
 const rodar=async()=> (await banco.query("SELECT ultimo_status,ultimo_inicio,ultimo_fim,ultimo_erro,ultimo_resumo->>'sql_versao' versao FROM logistica_jobs_wms WHERE empresa_id=1 AND rotina='CONFERENCIA'")).rows[0];
 const antes=await rodar();
 console.log('ANTES',JSON.stringify(antes),'ALVO',versaoSqlPadrao);
 if(antes.versao!==versaoSqlPadrao&&process.argv.includes('--sincronizar')){
  const r=await executarConferenciaEstoque(1);
  console.log('CICLO',JSON.stringify(r));
 }
 const job=await rodar();
 console.log('JOB',JSON.stringify(job));
 if(job.versao===versaoSqlPadrao){
  const {divergencias}=JSON.parse(await readFile(new URL('../logs/auditoria-series-lojas.json',import.meta.url),'utf8'));
  const prior=divergencias.filter(x=>x.locais_positivos>1);
  const novo=(await banco.query(`
  WITH ativos AS (
   SELECT empresa_id,empresa_decis,codigo,upper(trim(d.numero_serie)) serie,filial,estoque,SUM(s.quantidade)::numeric saldo,
          MAX(NULLIF(epc,'')) epc
   FROM logistica_conferencia_decis d
   CROSS JOIN LATERAL (VALUES ('FISICO',d.quantidade_fisico),('SEMI_NOVOS',d.quantidade_seminovos)) s(estoque,quantidade)
   WHERE d.ativo AND d.tipo='SERIE' AND NOT COALESCE(d.sem_serie,FALSE) AND NULLIF(trim(d.numero_serie),'') IS NOT NULL
     AND s.quantidade>0
   GROUP BY empresa_id,empresa_decis,codigo,upper(trim(d.numero_serie)),filial,estoque
  )
  SELECT empresa_id,empresa_decis,codigo,serie,COUNT(*)::int locais_positivos,
         jsonb_agg(jsonb_build_object('filial',filial,'estoque',estoque,'saldo',saldo,'epc',epc) ORDER BY filial,estoque) locais
  FROM ativos
  GROUP BY empresa_id,empresa_decis,codigo,serie HAVING COUNT(*)>1
  ORDER BY codigo,serie;
  `)).rows;
  const k=x=>JSON.stringify([x.empresa_id,x.empresa_decis,x.codigo,x.serie]);
  const anteriores=new Set(prior.map(k)),atuais=new Set(novo.map(k));
  const sanadas=prior.filter(x=>!atuais.has(k(x)));
  const novas=novo.filter(x=>!anteriores.has(k(x)));
  await writeFile(new URL('../logs/auditoria-series-zero-resultado.json',import.meta.url),JSON.stringify({job,sanadas,novas,pendentes:novo},null,2));
  console.log('RECONTAGEM_OK',JSON.stringify({antes:prior.length,agora:novo.length,sanadas:sanadas.length,novas:novas.length,nosProdutosDoPrimeiroLote:sanadas.filter(x=>['31006','31007','33939'].includes(x.codigo)).length}));
 }
} finally {await banco.end();}
