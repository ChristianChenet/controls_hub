import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

for(const linha of (await readFile(new URL('../.env',import.meta.url),'utf8')).split(/\r?\n/)){
 const m=linha.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
 if(m&&!process.env[m[1]])process.env[m[1]]=m[2].trim().replace(/^['"]|['"]$/g,'');
}
process.env.BANCO_URL??=process.env.DATABASE_URL;
const {banco}=await import('../apps/backend/dist/banco/conexao.js');
const c=await banco.connect();
try{
 await c.query(await readFile(new URL('../database/migrations/094_logistica_entrada_compras.sql',import.meta.url),'utf8'));
 const {rows:[r]}=await c.query(`
  SELECT to_regclass('logistica_entradas_compras') AS entradas,
         to_regclass('logistica_entradas_compras_leituras') AS leituras,
         to_regclass('logistica_entradas_compras_eventos') AS eventos,
         (SELECT nome FROM menus WHERE codigo='LOGISTICA_ENTRADA_COMPRAS' AND ativo) AS menu;
 `);
 assert.ok(r.entradas&&r.leituras&&r.eventos);
 assert.equal(r.menu,'Entrada Compras');
 console.log('MIGRACAO_COMPRAS_OK');
}catch(e){await c.query('ROLLBACK').catch(()=>{});throw e;}
finally{c.release();await banco.end();}
