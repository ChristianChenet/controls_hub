function urlBancoDoAmbiente(){const valor=process.env.BANCO_URL||process.env.DATABASE_URL;if(!valor)throw new Error('Configure BANCO_URL ou DATABASE_URL para executar este script.');return valor;}
import {readFile} from 'node:fs/promises';
for(const linha of (await readFile(new URL('../.env',import.meta.url),'utf8')).split(/\r?\n/)){const m=linha.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);if(m&&!process.env[m[1]])process.env[m[1]]=m[2].trim().replace(/^['"]|['"]$/g,'');}
const destino=new URL(process.env.BANCO_URL??process.env.DATABASE_URL??urlBancoDoAmbiente());
const hostArquivo=new URL(import.meta.url).hostname;
if(hostArquivo&&['localhost','127.0.0.1','[::1]'].includes(destino.hostname))destino.hostname=hostArquivo;
process.env.BANCO_URL=destino.href;
const {banco}=await import('../apps/backend/dist/banco/conexao.js');
try{
 await banco.query(await readFile(new URL('../database/migrations/089_logistica_seminovos_cadastros.sql',import.meta.url),'utf8'));
 const {sincronizarCatalogosSeminovos,listarUsuariosDecisSeminovos}=await import('../apps/backend/dist/modulos/logistica/catalogosSeminovos.js');
 const catalogos=await sincronizarCatalogosSeminovos(1);const novamente=await sincronizarCatalogosSeminovos(1);if(JSON.stringify(catalogos)!==JSON.stringify(novamente))throw new Error('Catálogo mudou entre validações.');
 const usuarios=await listarUsuariosDecisSeminovos(1);if(usuarios.some(u=>!Number.isInteger(u.codigo)||u.codigo<=0||Object.keys(u).some(k=>/senha|password/i.test(k))))throw new Error('Lista de usuários inválida.');
 const codigos=(await banco.query('SELECT codigo,descricao FROM logistica_avarias WHERE empresa_id=1 ORDER BY codigo')).rows;
 const barracoes=(await banco.query('SELECT filial,codigo,descricao,codigo_armazem_decis,descricao_decis FROM logistica_barracoes WHERE empresa_id=1 ORDER BY filial,codigo')).rows;
 console.log(JSON.stringify({migracao:89,catalogos,usuarios_disponiveis:usuarios.length,avarias:codigos,barracoes,importacao_idempotente:true,saldos_alterados:false}));
}catch(e){console.error(e.stack);process.exitCode=1;}finally{await banco.end();}
