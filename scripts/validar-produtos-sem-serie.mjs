import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import pg from 'pg';

for(const l of (await readFile(new URL('../.env',import.meta.url),'utf8')).split(/\r?\n/)){
 const m=l.match(/^([A-Z_][A-Z_0-9]*)=(.*)$/);
 if(m&&!process.env[m[1]])process.env[m[1]]=m[2].trim().replace(/^['"]|['"]$/g,'');
}
process.env.BANCO_URL??=process.env.DATABASE_URL;
const {banco}=await import('../apps/backend/dist/banco/conexao.js');
const dist='../apps/backend/dist/modulos/logistica/';
const regras=await import(dist+'excecoesSerieProdutoQA.js');
const catalogo=await import(dist+'identificacaoDecisProdutoQA.js');
const compras=await import(dist+'entradaComprasProdutoQA.js');
const vinculo=await import(dist+'identificacaoWmsProdutoQA.js');
const ddl=await readFile(new URL('../database/migrations/097_logistica_excecoes_serie_produto.sql',import.meta.url),'utf8');
const ddlCompras=await readFile(new URL('../database/migrations/094_logistica_entrada_compras.sql',import.meta.url),'utf8');
const adm=new pg.Client({connectionString:process.env.BANCO_URL});
await adm.connect();
const schema='qa_produtos_sem_serie_'+process.pid;
try{
 await adm.query('CREATE SCHEMA '+schema);
 banco.options.options=(banco.options.options??'')+' -c search_path='+schema+',public';
 assert.equal((await banco.query('SELECT current_schema() atual')).rows[0].atual,schema);
 await banco.query(ddl.slice(0,ddl.indexOf('UPDATE acoes')));
 await banco.query(ddlCompras.slice(0,ddlCompras.indexOf('INSERT INTO acoes'))+'COMMIT;');
 await banco.query(`
  INSERT INTO logistica_produtos_sem_serie(empresa_id,conexao_id,empresa_decis,codigo_produto,descricao,referencia)
  SELECT empresa_id,conexao_id,empresa_decis,codigo_produto,descricao,referencia FROM public.logistica_produtos_sem_serie WHERE empresa_id=1;
 `);
 const operador=10109;
 const dispensados=await regras.listarExcecoesSerie(1);
 assert.ok(dispensados.length>0);
 const controle=dispensados.find(p=>p.codigo==='23962');
 assert.ok(controle);
 const consultar=async codigo=>(await catalogo.pesquisarProdutosIdentificacao(1,{busca:codigo,pagina:0}))[0];
 const regular=await consultar('40994');
 assert.equal(regular.exige_serie,true);
 assert.equal((await consultar(controle.codigo)).exige_serie,false);
 const a=await catalogo.abrirDecisIdentificacao(1);
 await a.pool.close();
 const iguais={codigo:'2147000100',descricao:controle.descricao};
 assert.match(regras.validarSerieProduto(iguais,null,await regras.produtosSemSerie(1,a)),/série é obrigatório/);
 const incluido=await catalogo.salvarExcecaoSerie(1,operador,{codigo:regular.codigo});
 assert.equal((await consultar(regular.codigo)).exige_serie,false);
 await assert.rejects(catalogo.salvarExcecaoSerie(1,operador,{codigo:regular.codigo}),/já está dispensado/);
 const criar=async(numero)=>(await banco.query(`
  INSERT INTO logistica_entradas_compras(empresa_id,conexao_id,empresa_decis,filial,fornecedor,numero,serie,nota,produtos,etapa,leitura,iniciado_por)
   VALUES(1,$1,$2,11,19138,$3,'17',$4::jsonb,$5::jsonb,'PRODUTO','{"ean":"7892509149716"}',$6) RETURNING id;`,
  [a.conexao,a.empresa,numero,JSON.stringify({filial:11,fornecedor:19138,numero,serie:'17'}),
   JSON.stringify([{codigo:Number(regular.codigo),descricao:regular.descricao,esperado:1,volumes:1}]),operador])).rows[0].id;
 const selecionar=async numero=>compras.operarEntradaCompras(1,operador,Number(await criar(numero)),{acao:'SELECIONAR',versao:0,valor:regular.codigo});
 assert.equal((await selecionar(2147000101)).etapa,'EPC');
 await regras.excluirExcecaoSerie(1,Number(incluido.id));
 assert.equal((await consultar(regular.codigo)).exige_serie,true);
 assert.equal((await selecionar(2147000102)).etapa,'SERIE');
 await assert.rejects(vinculo.salvarIdentificacao(1,operador,{epc:'000000000000092001000001',numero_serie:null,sem_serie:true,
  ean:'7892509149716',codigo_produto:regular.codigo,chave:randomUUID()}),/série é obrigatório/);
 await regras.excluirExcecaoSerie(1,Number(controle.id));
 assert.equal((await consultar(controle.codigo)).exige_serie,true);
 console.log('PRODUTOS_SEM_SERIE_VALIDADOS',JSON.stringify({dispensados:dispensados.length,controle:controle.codigo,regular:regular.codigo}));
}finally{
 await banco.end();
 await adm.query('DROP SCHEMA IF EXISTS '+schema+' CASCADE');
 await adm.end();
}
