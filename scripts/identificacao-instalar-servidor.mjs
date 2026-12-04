import {readFile} from 'node:fs/promises';
for(const l of (await readFile(new URL('../.env',import.meta.url),'utf8')).split(/\r?\n/)){const m=l.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);if(m&&!process.env[m[1]])process.env[m[1]]=m[2].trim().replace(/^['"]|['"]$/g,'');}
process.env.BANCO_URL??=process.env.DATABASE_URL;
const {banco}=await import('../apps/backend/dist/banco/conexao.js');
try{await banco.query(await readFile(new URL('../database/migrations/086_logistica_identificacao_produtos.sql',import.meta.url),'utf8'));console.log(JSON.stringify({migracao:86,status:'OK',vinculos:Number((await banco.query('SELECT COUNT(*) AS n FROM logistica_identificacoes_wms')).rows[0].n)}));}catch(e){console.error(e.message);process.exitCode=1;}finally{await banco.end();}
