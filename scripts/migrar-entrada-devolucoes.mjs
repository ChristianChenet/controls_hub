import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import sql from 'mssql';
for(const linha of (await readFile(new URL('../.env',import.meta.url),'utf8')).split(/\r?\n/)){
  const m=linha.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
  if(m&&!process.env[m[1]])process.env[m[1]]=m[2].trim().replace(/^['"]|['"]$/g,'');
}
process.env.BANCO_URL??=process.env.DATABASE_URL;
const {banco}=await import('../apps/backend/dist/banco/conexao.js');
const c=await banco.connect();
try{
 await c.query(await readFile(new URL('../database/migrations/093_logistica_entrada_devolucoes.sql',import.meta.url),'utf8'));
 const r=(await c.query("SELECT (SELECT nome FROM menus WHERE codigo='LOGISTICA_SEMINOVOS') menu,(SELECT nome FROM acoes WHERE codigo='LOGISTICA_SEMINOVOS') acao,(SELECT is_nullable FROM information_schema.columns WHERE table_name='logistica_seminovos' AND column_name='barracao_id') campo")).rows[0];
 if(r.menu!=='Entrada Devoluções e Semi Novos'||r.acao!==r.menu||r.campo!=='YES')throw new Error('A estrutura de devolução não conferiu.');
 console.log('MIGRACAO_OK',JSON.stringify(r));
}finally{c.release();await banco.end();}
