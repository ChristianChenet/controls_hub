function urlBancoDoAmbiente(){const valor=process.env.BANCO_URL||process.env.DATABASE_URL;if(!valor)throw new Error('Configure BANCO_URL ou DATABASE_URL para executar este script.');return valor;}
import {readFile} from 'node:fs/promises';
for(const linha of (await readFile(new URL('../.env',import.meta.url),'utf8')).split(/\r?\n/)){const m=linha.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);if(m&&!process.env[m[1]])process.env[m[1]]=m[2].trim().replace(/^['"]|['"]$/g,'');}
const destino=new URL(process.env.BANCO_URL??process.env.DATABASE_URL??urlBancoDoAmbiente());
const hostArquivo=new URL(import.meta.url).hostname;
if(hostArquivo&&['localhost','127.0.0.1','[::1]'].includes(destino.hostname))destino.hostname=hostArquivo;
process.env.BANCO_URL=destino.href;
const {banco}=await import('../apps/backend/dist/banco/conexao.js');
try{
 await banco.query(await readFile(new URL('../database/migrations/088_logistica_seminovos.sql',import.meta.url),'utf8'));
 console.log(JSON.stringify({migracao:88,barracoes:Number((await banco.query('SELECT COUNT(*) n FROM logistica_barracoes')).rows[0].n),avarias:Number((await banco.query('SELECT COUNT(*) n FROM logistica_avarias')).rows[0].n),usuarios_mapeados:Number((await banco.query('SELECT COUNT(*) n FROM usuarios WHERE codigo_usuario_decis IS NOT NULL')).rows[0].n)}));
}catch(e){console.error(e.message);process.exitCode=1;}finally{await banco.end();}
