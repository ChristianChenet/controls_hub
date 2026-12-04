import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
for(const linha of (await readFile(new URL('../.env',import.meta.url),'utf8')).split(/\r?\n/)){
 const m=linha.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
 if(m&&!process.env[m[1]])process.env[m[1]]=m[2].trim().replace(/^['"]|['"]$/g,'');
}
process.env.BANCO_URL??=process.env.DATABASE_URL;
const {banco}=await import('../apps/backend/dist/banco/conexao.js');
const {candidatosComprasLote,prepararLeituraComprasLote}=await import('../apps/backend/dist/modulos/logistica/entradaComprasLoteQA.js');
try{
 const produto=(codigo,esperado)=>({codigo,esperado,descricao:'Produto '+codigo,referencia:null,volumes:1});
 const notas=[{id:'12',produtos:[produto(7,2),produto(8,3)]},{id:'13',produtos:[produto(7,4)]},{id:'14',produtos:[produto(9,3)]}];
 const contagens=new Map([['12:7',1],['12:8',3]]);
 assert.deepEqual(candidatosComprasLote(notas,contagens,7).map(({id,restantes})=>[id,restantes]),[['12',1],['13',4]]);
 contagens.set('12:7',2);
 assert.deepEqual(candidatosComprasLote(notas,contagens,7).map(({id})=>id),['13']);
 assert.deepEqual(candidatosComprasLote(notas,contagens,null).map(({codigo})=>codigo),[7,9]);
 assert.equal(candidatosComprasLote(notas,contagens,20).length,0);
 await assert.rejects(prepararLeituraComprasLote(1,10109,{entradas:[2147483647],ean:'7892509126281'}),/não foi encontrada/);
 console.log('LOTES_LOGISTICA_VALIDADOS');
}finally{await banco.end();}
