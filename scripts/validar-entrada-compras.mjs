import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import sql from 'mssql';
import pg from 'pg';

for(const linha of (await readFile(new URL('../.env',import.meta.url),'utf8')).split(/\r?\n/)){
 const m=linha.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
 if(m&&!process.env[m[1]])process.env[m[1]]=m[2].trim().replace(/^['"]|['"]$/g,'');
}
process.env.BANCO_URL??=process.env.DATABASE_URL;
const {banco}=await import('../apps/backend/dist/banco/conexao.js');
const {abrirDecisIdentificacao}=await import('../apps/backend/dist/modulos/logistica/identificacaoDecisComprasQA.js');
const {lancarEntradaComprasDecis}=await import('../apps/backend/dist/modulos/logistica/entradaComprasDecisQA.js');
const api=await import('../apps/backend/dist/modulos/logistica/entradaComprasQA.js');
const empresa=1;
const operadorDecis=419;
const admin=new pg.Client({connectionString:process.env.BANCO_URL});
await admin.connect();
const schema='qa_entrada_compras_'+process.pid;
let decis;
try{
 await admin.query('CREATE SCHEMA '+schema);
 banco.options.options=(banco.options.options??'')+' -c search_path='+schema+',public';
 decis=await abrirDecisIdentificacao(empresa);
 console.log('QA_CONEXAO');
 await decis.pool.request().batch(await readFile(new URL('../database/producao/entrada-compras-decis.sql',import.meta.url),'utf8'));
 console.log('QA_DDL_DECIS');
 const usuarios=(await admin.query('SELECT id,nome FROM usuarios WHERE codigo_usuario_decis=$1 AND ativo AND NOT excluido ORDER BY id LIMIT 1',[operadorDecis])).rows;
 assert.ok(usuarios[0],'Operador QA precisa existir no Hub');
 const usuario=Number(usuarios[0].id);
 const migracao=await readFile(new URL('../database/migrations/094_logistica_entrada_compras.sql',import.meta.url),'utf8');
 const c=await banco.connect();
 try{
  assert.equal((await c.query('SELECT current_schema() AS atual')).rows[0].atual,schema);
  await c.query(migracao.slice(0,migracao.indexOf('INSERT INTO acoes'))+'COMMIT;');
 } 
 finally{c.release();}
 console.log('QA_ESTRUTURA_HUB');

 const localizar=async numero=>{
  console.log('QA_BUSCA_NF',numero);
  const notas=await api.buscarNotasCompras(empresa,String(numero));
  const nota=notas.find(n=>n.filial===11&&n.fornecedor===19138);
  assert.ok(nota,'Nota de referência não encontrada '+numero);
  return nota;
 };
 const jaConferida=await localizar(793984);
 await assert.rejects(api.abrirEntradaCompras(empresa,usuario,jaConferida),/Decis já registra/);
 const legado=await localizar(817667);
 await assert.rejects(api.abrirEntradaCompras(empresa,usuario,legado),/O.C. Baixa de Material 1336647/);
 const nota=await localizar(823199);
 assert.equal(nota.romaneio,1337055);
 assert.equal(nota.chave?.length,44);
 assert.ok((await api.buscarNotasCompras(empresa,nota.chave)).some(n=>n.romaneio===nota.romaneio));
 let s=await api.abrirEntradaCompras(empresa,usuario,nota);
 const id=Number(s.id);
 assert.equal((await api.abrirEntradaCompras(empresa,usuario,nota)).id,s.id);
 assert.equal(s.produtos[0].esperado,2);
 console.log('QA_NF_ABERTA');
 const executar=async(acao,valor)=>s=await api.operarEntradaCompras(empresa,usuario,id,{acao,valor,versao:s.versao});
 await executar('LER','0000000000017');
 assert.equal(s.etapa,'PRODUTO');
 await executar('SELECIONAR','123');
 assert.match(s.erro,/não consta nesta nota/);
 assert.equal(s.produtos[0].contados,0);
 await executar('CANCELAR_ITEM');
 await executar('LER','7892509149716');
 assert.equal(s.etapa,'SERIE');
 await executar('LER','QAENTRADACOMPRAS823199A');
 assert.equal(s.etapa,'EPC');
 await executar('SALVAR');
 assert.equal((await api.consultarEntradaCompras(empresa,id)).leitura.serie,'QAENTRADACOMPRAS823199A');
 await executar('LER','000008231992026111700001');
 assert.ifError(s.erro);
 await executar('LER','7892509149716');
 await executar('SEM_SERIE');
 await executar('LER','000008231992026111700001');
 assert.match(s.erro,/já foi conferido/);
 await executar('LER','000008231992026111700002');
 assert.ifError(s.erro);
 assert.equal(s.etapa,'REVISAO');
 console.log('QA_LEITURAS_COMPLETAS');
 const historico=await api.historicoEntradaCompras(empresa,id,{});
 assert.equal(historico.filter(e=>e.evento==='CONTADA').length,2);
 assert.equal(historico.filter(e=>e.evento==='ERRO').length,2);
 assert.ok(historico.every(e=>e.usuario===usuarios[0].nome));
 const volumes=(await banco.query('SELECT produto,ean,numero_serie,epc FROM logistica_entradas_compras_leituras ORDER BY id')).rows;
 const saldos=async()=>(await decis.pool.request().input('empresa',sql.Int,decis.empresa).query(`
  SELECT TIPO_QTDE,QTDE_SALDO FROM dbo.CEMOVQTDEITEM
   WHERE EMPRESA=@empresa AND FILIAL=11 AND ITEM=40994 AND TIPO_QTDE IN(1,8,9) ORDER BY TIPO_QTDE;
 `)).recordset;
 const antes=await saldos();
 console.log('QA_INICIO_SIMULACAO');
 const resultado=await lancarEntradaComprasDecis(empresa,operadorDecis,{conexao_id:decis.conexao,empresa_decis:decis.empresa},nota,volumes,'QA-ENTRADA-COMPRAS',{simular:true});
 assert.equal(resultado.instrucao,52);
 assert.equal(resultado.origem,1337055);
 assert.deepEqual(await saldos(),antes);
 assert.equal((await localizar(823199)).conferida,false);
 const registros=(await decis.pool.request().input('empresa',sql.Int,decis.empresa).query(`
   SELECT COUNT(*) quantidade FROM dbo.CSH_EntradaCompras WHERE Empresa=@empresa AND Filial=11 AND Fornecedor=19138 AND Nota=823199;
   SELECT COUNT(*) quantidade FROM dbo.CECODIGOBARRAS WHERE EMPRESA=@empresa AND
    (CODIGOBARRAS IN ('QAENTRADACOMPRAS823199A','000008231992026111700002') OR REFERENCIA='000008231992026111700001');
 `)).recordsets;
 assert.ok(registros.every(t=>t[0].quantidade===0));
 console.log('COMPRA_VALIDADA_SEM_LANCAMENTO',JSON.stringify({nota:nota.numero,filial:nota.filial,origem:nota.romaneio,volumes:volumes.length,rejeicoes:2,romaneioSimulado:resultado.romaneio}));
}finally{
 await banco.end();
 if(decis)await decis.pool.close();
 await admin.query('DROP SCHEMA IF EXISTS '+schema+' CASCADE');
 await admin.end();
}
