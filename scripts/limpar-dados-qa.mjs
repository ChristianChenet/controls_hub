import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
for(const linha of (await readFile(new URL('../.env',import.meta.url),'utf8')).split(/\r?\n/)){
 const m=linha.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
 if(m&&!process.env[m[1]])process.env[m[1]]=m[2].trim().replace(/^['"]|['"]$/g,'');
}
process.env.BANCO_URL??=process.env.DATABASE_URL;
const {banco}=await import('../apps/backend/dist/banco/conexao.js');
const c=await banco.connect();
try{
 await c.query('BEGIN');
 const {rows}=await c.query(`SELECT id,status,etapa FROM public.logistica_entradas_compras
  WHERE empresa_id=1 AND filial=11 AND fornecedor=19138 AND numero=823199 AND serie='17' FOR UPDATE`);
 for(const r of rows){
  const {rows:lidos}=await c.query('SELECT epc,numero_serie,usuario_id FROM public.logistica_entradas_compras_leituras WHERE entrada_id=$1 ORDER BY id',[r.id]);
  const {rows:eventos}=await c.query('SELECT evento,detalhe FROM public.logistica_entradas_compras_eventos WHERE entrada_id=$1 ORDER BY id',[r.id]);
  assert.equal(r.status,'EM_CONFERENCIA');
  assert.equal(r.etapa,'REVISAO');
  assert.deepEqual(lidos.map(l=>l.epc),['000008231992026111700001','000008231992026111700002']);
  assert.equal(lidos[0].numero_serie,'QAENTRADACOMPRAS823199A');
  assert.equal(lidos[1].numero_serie,null);
  assert.ok(!eventos.some(e=>e.evento==='ENCERRADA'||e.evento==='INTEGRADA'));
  await c.query('DELETE FROM public.logistica_entradas_compras_eventos WHERE entrada_id=$1',[r.id]);
  await c.query('DELETE FROM public.logistica_entradas_compras_leituras WHERE entrada_id=$1',[r.id]);
  await c.query('DELETE FROM public.logistica_entradas_compras WHERE id=$1',[r.id]);
 }
 await c.query('COMMIT');
 console.log('DADOS_QA_LIMPOS',rows.length);
}catch(e){await c.query('ROLLBACK');throw e;}
finally{c.release();await banco.end();}
