function urlBancoDoAmbiente(){const valor=process.env.BANCO_URL||process.env.DATABASE_URL;if(!valor)throw new Error('Configure BANCO_URL ou DATABASE_URL para executar este script.');return valor;}
import {readFile} from 'node:fs/promises';
for(const linha of (await readFile(new URL('../.env',import.meta.url),'utf8')).split(/\r?\n/)){const m=linha.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);if(m&&!process.env[m[1]])process.env[m[1]]=m[2].trim().replace(/^['"]|['"]$/g,'');}
const destino=new URL(process.env.BANCO_URL??process.env.DATABASE_URL??urlBancoDoAmbiente());
const hostArquivo=new URL(import.meta.url).hostname;
if(hostArquivo&&['localhost','127.0.0.1','[::1]'].includes(destino.hostname))destino.hostname=hostArquivo;
process.env.BANCO_URL=destino.href;
const {banco}=await import('../apps/backend/dist/banco/conexao.js');
try{await banco.query(await readFile(new URL('../database/migrations/091_logistica_seminovos_enderecamento.sql',import.meta.url),'utf8'));const b=(await banco.query('SELECT filial,codigo,exige_enderecamento FROM logistica_barracoes WHERE empresa_id=1 ORDER BY filial,codigo')).rows;console.log(JSON.stringify({migracao:91,barracoes:b,saldos_alterados:false}));}catch(e){console.error(e.stack);process.exitCode=1;}finally{await banco.end();}
