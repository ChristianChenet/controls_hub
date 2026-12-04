import {readFile} from 'node:fs/promises';
import sql from 'mssql';
for (const l of (await readFile(new URL('../.env',import.meta.url),'utf8')).split(/\r?\n/)) {
  const m=l.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
  if(m&&!process.env[m[1]])process.env[m[1]]=m[2].trim().replace(/^['"]|['"]$/g,'');
}
process.env.BANCO_URL??=process.env.DATABASE_URL;
const {banco}=await import('../apps/backend/dist/banco/conexao.js');
const {abrirDecisIdentificacao}=await import('../apps/backend/dist/modulos/logistica/identificacaoDecis.js');
const {saldosUnidadeSeminovos}=await import('../apps/backend/dist/modulos/logistica/saldoUnidadeSeminovos.js');
const serie='02YJPXDX800246', item='34764', empresa=1;
let a;
try{
 const h=(await banco.query("SELECT epc,retorno_decis FROM logistica_seminovos WHERE empresa_id=$1 AND id=8",[empresa])).rows[0];
 a=await abrirDecisIdentificacao(empresa);
 console.log('LANCAMENTO',JSON.stringify(h.retorno_decis));
 console.log('SALDO_ATUAL',JSON.stringify(await saldosUnidadeSeminovos(a.pool,a.empresa,item,h.epc,serie)));
 const confer=(await banco.query("SELECT filial,quantidade_fisico,quantidade_seminovos,entrada,saida,ativo FROM logistica_conferencia_decis WHERE empresa_id=$1 AND codigo=$2 AND numero_serie=$3 ORDER BY filial",[empresa,item,serie])).rows;
 console.log('CONFERENCIA',JSON.stringify(confer));
 console.log('JOB',JSON.stringify((await banco.query("SELECT ultimo_status,ultimo_inicio,ultimo_fim,ultimo_erro,ultimo_resumo->>'sql_versao' versao FROM logistica_jobs_wms WHERE empresa_id=$1 AND rotina='CONFERENCIA'",[empresa])).rows));
}finally{if(a)await a.pool.close();await banco.end();}
