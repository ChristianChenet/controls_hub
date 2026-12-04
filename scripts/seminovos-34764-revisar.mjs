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
const {saldosUnidadeSeminovos:revisado}=await import('../apps/backend/dist/modulos/logistica/saldoUnidadeSeminovos-revisao.js');
const registros=(await banco.query("SELECT id,empresa_id,empresa_decis,conexao_id,codigo_produto,epc,numero_serie,destino,retorno_decis FROM logistica_seminovos WHERE status='INTEGRADO' ORDER BY id")).rows;
const conexoes=new Map();
try {
 for(const r of registros){
  const chave=[r.empresa_id,r.conexao_id,r.empresa_decis].join(':');
  if(!conexoes.has(chave))conexoes.set(chave,await abrirDecisIdentificacao(Number(r.empresa_id),{conexao_id:Number(r.conexao_id),empresa_decis:Number(r.empresa_decis)}));
  const a=conexoes.get(chave);
  const args=[a.pool,a.empresa,r.codigo_produto,r.epc,r.numero_serie];
  const anterior=await saldosUnidadeSeminovos(...args),novo=await revisado(...args);
  console.log('APONTAMENTO',JSON.stringify({id:r.id,item:r.codigo_produto,serie:r.numero_serie,filial:r.destino.filial,acao:r.retorno_decis.acao,documento:r.retorno_decis.documento,anterior,novo}));
 }
 console.log('AUDITORIA_OK',registros.length);
}finally{
 for(const a of conexoes.values())await a.pool.close();
 await banco.end();
}
