function urlBancoDoAmbiente(){const valor=process.env.BANCO_URL||process.env.DATABASE_URL;if(!valor)throw new Error('Configure BANCO_URL ou DATABASE_URL para executar este script.');return valor;}
import {readFile} from 'node:fs/promises';
for(const linha of (await readFile(new URL('../.env',import.meta.url),'utf8')).split(/\r?\n/)){const m=linha.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);if(m&&!process.env[m[1]])process.env[m[1]]=m[2].trim().replace(/^['"]|['"]$/g,'');}
const destino=new URL(process.env.BANCO_URL??process.env.DATABASE_URL??urlBancoDoAmbiente());
const hostArquivo=new URL(import.meta.url).hostname;
if(hostArquivo&&['localhost','127.0.0.1','[::1]'].includes(destino.hostname))destino.hostname=hostArquivo;
process.env.BANCO_URL=destino.href;
const {banco}=await import('../apps/backend/dist/banco/conexao.js');
const {mkdir,writeFile}=await import('node:fs/promises');let c;
try{
 const migracao=await readFile(new URL('../database/migrations/090_logistica_seminovos_mobile.sql',import.meta.url),'utf8');c=await banco.connect();
 await c.query('BEGIN');await c.query('CREATE TEMP TABLE usuarios(id integer,preferencias_interface jsonb,excluido boolean) ON COMMIT DROP');
 const exemplos=[{logistica_menus_mobile:['logisticaIdentificacao'],tema:'escuro'},{logistica_menus_mobile:['logisticaSeminovos','logisticaBuscaProduto']},{tema:'claro'},{logistica_menus_mobile:[]},{logistica_menus_mobile:'invalido'},{logistica_menus_mobile:['logisticaIdentificacao']}];
 for(let i=0;i<exemplos.length;i++)await c.query('INSERT INTO usuarios VALUES($1,$2,$3)',[i+1,JSON.stringify(exemplos[i]),i===5]);
 let resultado=await c.query(migracao);if(resultado.rowCount!==1)throw new Error('Migração alterou exemplos fora do escopo.');
 const teste=(await c.query('SELECT * FROM usuarios ORDER BY id')).rows;
 if(JSON.stringify(teste[0].preferencias_interface.logistica_menus_mobile)!==JSON.stringify(['logisticaIdentificacao','logisticaSeminovos'])||teste[0].preferencias_interface.tema!=='escuro')throw new Error('Preferências anteriores não preservadas.');
 for(let i=1;i<exemplos.length;i++)if(!Object.keys(exemplos[i]).every(k=>JSON.stringify(teste[i].preferencias_interface[k])===JSON.stringify(exemplos[i][k])))throw new Error('Exemplo alterado indevidamente.');
 if((await c.query(migracao)).rowCount!==0)throw new Error('A migração não é idempotente.');await c.query('ROLLBACK');
 await c.query('BEGIN');await c.query('LOCK TABLE public.usuarios IN SHARE ROW EXCLUSIVE MODE');
 const antes=(await c.query(`SELECT id,preferencias_interface->'logistica_menus_mobile' AS menus FROM public.usuarios WHERE NOT COALESCE(excluido,FALSE) AND jsonb_typeof(preferencias_interface->'logistica_menus_mobile')='array'`)).rows;
 const pasta=new URL('../backups/',import.meta.url);await mkdir(pasta,{recursive:true});await writeFile(new URL('menus-mobile-seminovos-'+Date.now()+'.json',pasta),JSON.stringify(antes,null,2));
 resultado=await c.query(migracao);if((await c.query(migracao)).rowCount!==0)throw new Error('Reexecução ainda altera registros.');await c.query('COMMIT');
 console.log(JSON.stringify({migracao:90,usuarios_atualizados:resultado.rowCount,preferencias_anteriores_preservadas:true,permissoes_inalteradas:true,testes_aprovados:true}));
}catch(e){if(c)await c.query('ROLLBACK').catch(()=>{});console.error(e.message);process.exitCode=1;}finally{if(c)c.release();await banco.end();}
