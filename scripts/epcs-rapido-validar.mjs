import {readFile,writeFile} from 'node:fs/promises';
import {randomUUID,randomInt} from 'node:crypto';
import assert from 'node:assert/strict';
for(const l of (await readFile(new URL('../.env',import.meta.url),'utf8')).split(/\r?\n/)){const m=l.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);if(m&&!process.env[m[1]])process.env[m[1]]=m[2].trim().replace(/^['"]|['"]$/g,'');}
process.env.BANCO_URL??=process.env.DATABASE_URL;
const {banco}=await import('../apps/backend/dist/banco/conexao.js'),{default:sql}=await import('../node_modules/mssql/index.js');
const {sincronizarEpcsEstoque}=await import('../apps/backend/dist/modulos/logistica/sincronizacaoEpcsEstoque.js');
try{
 const inicio=Date.now();console.log('RAPIDA',JSON.stringify({...(await sincronizarEpcsEstoque(1)),duracao_ms:Date.now()-inicio}));
 const t=Date.now();console.log('ALVO5',JSON.stringify({...(await sincronizarEpcsEstoque(1,{codigo:'39511',serie:'S1626B21467141'})),duracao_ms:Date.now()-t}));
 console.log('PROVA5',JSON.stringify((await banco.query("SELECT filial,codigo,numero_serie,epc,quantidade,localizacao,ativo,atualizado_em FROM logistica_conferencia_decis WHERE empresa_id=1 AND codigo='39511' AND numero_serie='S1626B21467141'")).rows));
}catch(e){console.error(e.message);process.exitCode=1;}finally{await banco.end();}
