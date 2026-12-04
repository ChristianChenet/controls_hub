import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
for(const linha of (await readFile(new URL('../.env',import.meta.url),'utf8')).split(/\r?\n/)){
 const m=linha.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
 if(m&&!process.env[m[1]])process.env[m[1]]=m[2].trim().replace(/^['"]|['"]$/g,'');
}
process.env.BANCO_URL??=process.env.DATABASE_URL;
const {banco}=await import('../apps/backend/dist/banco/conexao.js');
const api=await import('../apps/backend/dist/modulos/logistica/entradaComprasRecebidasQA.js');
try{
 const usuario=Number((await banco.query('SELECT id FROM usuarios WHERE ativo AND NOT excluido AND codigo_usuario_decis=419 LIMIT 1')).rows[0]?.id);
 assert.ok(usuario);
 const localizar=async numero=>{
  const nota=(await api.buscarNotasCompras(1,String(numero))).find(n=>n.filial===11&&n.fornecedor===19138);
  assert.ok(nota,'Nota de referência ausente '+numero);
  return nota;
 };
 const contar=async numero=>(await banco.query(`
   SELECT COUNT(*)::int qtd FROM logistica_entradas_compras
   WHERE empresa_id=1 AND filial=11 AND fornecedor=19138 AND numero=$1;`,[numero])).rows[0].qtd;
 for(const numero of [793984,817667]){
  const nota=await localizar(numero);
  assert.match(nota.bloqueio,/já foi recebida.*Nova entrada bloqueada/);
  assert.ok(nota.chave);
  const pelaChave=(await api.buscarNotasCompras(1,nota.chave)).find(n=>n.filial===11&&n.fornecedor===19138);
  assert.equal(pelaChave?.bloqueio,nota.bloqueio);
  const antes=await contar(numero);
  await assert.rejects(api.abrirEntradaCompras(1,usuario,nota),/Nova entrada bloqueada/);
  assert.equal(await contar(numero),antes);
  console.log('NOTA_BLOQUEADA',numero,nota.bloqueio);
 }
 const pendente=await localizar(823199);
 if(!pendente.conferida)assert.equal(pendente.bloqueio,undefined);
 console.log('NOTA_REFERENCIA',pendente.numero,pendente.bloqueio?'Recebida':'Disponível para busca');
 console.log('BLOQUEIO_COMPRAS_VALIDADO');
}finally{await banco.end();}
