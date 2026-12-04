import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import pg from 'pg';
import sql from 'mssql';
for(const linha of (await readFile(new URL('../.env',import.meta.url),'utf8')).split(/\r?\n/)){
 const m=linha.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
 if(m&&!process.env[m[1]])process.env[m[1]]=m[2].trim().replace(/^['"]|['"]$/g,'');
}
process.env.BANCO_URL??=process.env.DATABASE_URL;
const dist='../apps/backend/dist/modulos/logistica/';
const {banco}=await import('../apps/backend/dist/banco/conexao.js');
const excecoes=await import(dist+'excecoesSerieQA.js');
const compras=await import(dist+'entradaComprasSerieQA.js');
const identificacao=await import(dist+'identificacaoDecisSerieQA.js');
const vinculo=await import(dist+'identificacaoWmsSerieQA.js');
const seminovos=await import(dist+'seminovosSerieQA.js');
const migration=await readFile(new URL('../database/migrations/096_logistica_excecoes_serie.sql',import.meta.url),'utf8');
const migrationCompras=await readFile(new URL('../database/migrations/094_logistica_entrada_compras.sql',import.meta.url),'utf8');
const adm=new pg.Client({connectionString:process.env.BANCO_URL});
await adm.connect();
const schema='qa_regras_serie_'+process.pid;
try{
 await adm.query(migration);
 await adm.query('CREATE SCHEMA '+schema);
 banco.options.options=(banco.options.options??'')+' -c search_path='+schema+',public';
 assert.equal((await banco.query('SELECT current_schema() atual')).rows[0].atual,schema);
 await banco.query(migration.slice(0,migration.indexOf('INSERT INTO acoes'))+'COMMIT;');
 await banco.query(migrationCompras.slice(0,migrationCompras.indexOf('INSERT INTO acoes'))+'COMMIT;');
 const usuario=10109;
 const seeds=(await excecoes.listarExcecoesSerie(1)).map(r=>r.trecho).sort();
 assert.deepEqual(seeds,['Controle','Cortina de Ar','Flauta','Kit Junta','Refinet']);
 assert.equal(excecoes.descricaoExigeSerie('Módulo de   Côntrole avançado',await excecoes.trechosSemSerie(1)),false);
 const nova=await excecoes.salvarExcecaoSerie(1,usuario,{trecho:'Teste QÁ'});
 await assert.rejects(excecoes.salvarExcecaoSerie(1,usuario,{trecho:'TESTE QA'}),/Já existe/);
 await excecoes.salvarExcecaoSerie(1,usuario,{id:nova.id,trecho:'Teste atualizado'});
 assert.equal(excecoes.descricaoExigeSerie('Unidade teste atualizado',await excecoes.trechosSemSerie(1)),false);
 await excecoes.excluirExcecaoSerie(1,Number(nova.id));
 assert.equal(excecoes.descricaoExigeSerie('Unidade teste atualizado',await excecoes.trechosSemSerie(1)),true);
 const produto=(await identificacao.pesquisarProdutosIdentificacao(1,{busca:'40994',pagina:0}))[0];
 assert.equal(produto.exige_serie,true);
 const controladores=await identificacao.pesquisarProdutosIdentificacao(1,{busca:'Controle remoto',pagina:0});
 assert.ok(controladores.length&&controladores.some(p=>p.exige_serie===false));
 const a=await identificacao.abrirDecisIdentificacao(1);
 const {conexao,empresa}=a;
 const etiqueta=(await a.pool.request().input('empresa',sql.Int,empresa).query(`
  SELECT TOP (1) RTRIM(b.CODIGOBARRAS) epc
   FROM dbo.CECODIGOBARRAS b JOIN dbo.CEITEM i ON i.EMPRESA=b.EMPRESA AND i.ITEM=b.ITEM
   WHERE b.EMPRESA=@empresa AND b.FlagTipo=6 AND i.DATAINATIVACAO IS NULL
    AND LEN(RTRIM(b.CODIGOBARRAS))=24 AND b.CODIGOBARRAS NOT LIKE '%[^0-9]%'
    AND (i.DESCRICAO LIKE '%Controle%' OR i.DESCRICAO LIKE '%Cortina de Ar%' OR i.DESCRICAO LIKE '%Kit Junta%')
   ORDER BY b.DataHoraInclusao DESC;
 `)).recordset[0]?.epc;
 await a.pool.close();
 if(etiqueta){
  const consulta=await seminovos.consultarTriagem(1,usuario,{identificacao:etiqueta});
  assert.equal(consulta.encontrado,true);
  assert.equal(consulta.numero_serie,null);
  assert.equal(consulta.produto.exige_serie,false);
  console.log('SEMINOVOS_POR_EPC_VALIDADO',consulta.produto.codigo);
 }
 await assert.rejects(vinculo.salvarIdentificacao(1,usuario,{epc:'000000000000092001000001',numero_serie:null,sem_serie:true,
  ean:'7892509149716',codigo_produto:'40994',chave:randomUUID()}),/número de série é obrigatório/);
 const controle=controladores.find(p=>p.exige_serie===false);
 await assert.rejects(vinculo.salvarIdentificacao(1,usuario,{epc:'000000000000092001000002',numero_serie:'QA-SERIE001',sem_serie:false,
  ean:'7892509149716',codigo_produto:String(controle.codigo),chave:randomUUID()}),/identificado pelo EPC/);
 const criar=async(sku,descricao,numero)=>(await banco.query(`
  INSERT INTO logistica_entradas_compras(empresa_id,conexao_id,empresa_decis,filial,fornecedor,numero,serie,nota,produtos,etapa,leitura,iniciado_por)
   VALUES(1,$1,$2,11,19138,$3,'17',$4::jsonb,$5::jsonb,'PRODUTO','{"ean":"7892509149716"}'::jsonb,$6) RETURNING id;
 `,[conexao,empresa,numero,JSON.stringify({filial:11,fornecedor:19138,numero,serie:'17'}),
  JSON.stringify([{codigo:sku,descricao,esperado:1,volumes:1}]),usuario])).rows[0].id;
 const normal=Number(await criar(40994,produto.descricao,2147000001));
 const especial=Number(await criar(Number(controle.codigo),controle.descricao,2147000002));
 const resolver=(id,sku)=>compras.operarEntradaCompras(1,usuario,id,{acao:'SELECIONAR',valor:String(sku),versao:0});
 const regular=await resolver(normal,40994);
 assert.equal(regular.etapa,'SERIE');
 const tentativa=await compras.operarEntradaCompras(1,usuario,normal,{acao:'LER',valor:'000000000000092001000003',versao:regular.versao});
 assert.ok(tentativa.erro);
 assert.equal(tentativa.produtos[0].contados,0);
 const semSerie=await resolver(especial,controle.codigo);
 assert.equal(semSerie.etapa,'EPC');
 assert.equal(semSerie.leitura.serie,null);
 console.log('EXCECOES_SERIE_VALIDADAS',JSON.stringify({seeds,regular:regular.etapa,excecao:semSerie.etapa,produtos:[produto.codigo,controle.codigo]}));
}finally{
 await banco.end();
 await adm.query('DROP SCHEMA IF EXISTS '+schema+' CASCADE');
 await adm.end();
}
