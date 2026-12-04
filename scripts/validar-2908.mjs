import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import sql from 'mssql';
for(const linha of (await readFile(new URL('../.env',import.meta.url),'utf8')).split(/\r?\n/)){
  const m=linha.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
  if(m&&!process.env[m[1]])process.env[m[1]]=m[2].trim().replace(/^['"]|['"]$/g,'');
}
process.env.BANCO_URL??=process.env.DATABASE_URL;
const {banco}=await import('../apps/backend/dist/banco/conexao.js');
const {abrirDecisIdentificacao}=await import('../apps/backend/dist/modulos/logistica/identificacaoDecis.js');
const {saldosUnidadeSeminovos}=await import('../apps/backend/dist/modulos/logistica/saldoUnidadeSeminovos.js');
const {consultarSaidaDevolucao,selecionarSaidaDevolucao}=await import('../apps/backend/dist/modulos/logistica/devolucaoSeminovos.js');
const {aplicarEstoqueSeminovos}=await import('../apps/backend/dist/modulos/logistica/estoqueSeminovosDecis-revisao2908.js');
let a,t;
const c=await banco.connect();
let lock;
try{
  const saida={filial:11,romaneio:1104113,pedido:213214,pessoa:131057,instrucao:2902,quantidade:1,efetivado:true};
  const retorno={...saida,filial:1,romaneio:1105819,instrucao:2908};
  assert.equal(selecionarSaidaDevolucao([saida],1).saida,saida);
  assert.equal(selecionarSaidaDevolucao([saida,retorno],1).saida,null);
  assert.equal(selecionarSaidaDevolucao([saida,{...retorno,quantidade:0.5}],0.5).saida,saida);
  assert.equal(selecionarSaidaDevolucao([saida,{...retorno,efetivado:false}],1).saida,null);
  assert.equal(selecionarSaidaDevolucao([saida,{...saida,romaneio:1105820}],1).saida,null);
  assert.ok(selecionarSaidaDevolucao([{...saida,efetivado:false}],1).motivo);
  assert.equal(selecionarSaidaDevolucao([],1).motivo,null);
  a=await abrirDecisIdentificacao(1);
  const manual=await consultarSaidaDevolucao(a.pool,a.empresa,'34764','02YJPXDX800246',1);
  assert.equal(manual.saida,null);
  assert.ok(manual.motivo);
  console.log('DEVOLUCOES_MANUAIS_RECONHECIDAS');
  const candidatos=(await a.pool.request().input('empresa',sql.Int,a.empresa).query(`
    SELECT DISTINCT TOP(80) i.ITEM item, RTRIM(LTRIM(i.NO_SERIE)) serie, RTRIM(LTRIM(b.REFERENCIA)) epc,
      ISNULL(p.ComposicaoVolume,1) volume,c.DATA_ESTOQUE
    FROM dbo.VDORCAMENTOC c JOIN dbo.VDORCAMENTOI i ON i.EMPRESA=c.EMPRESA AND i.FILIAL=c.FILIAL AND i.ORCAMENTO=c.ORCAMENTO
    JOIN dbo.CEITEM p ON p.EMPRESA=i.EMPRESA AND p.ITEM=i.ITEM AND p.DATAINATIVACAO IS NULL
    JOIN dbo.CECODIGOBARRAS b ON b.EMPRESA=i.EMPRESA AND b.ITEM=i.ITEM AND b.FlagTipo=3 AND b.CODIGOBARRAS=i.NO_SERIE
    JOIN dbo.CEESTOQUE e ON e.EMPRESA=i.EMPRESA AND e.FILIAL=1 AND e.ITEM=i.ITEM
    WHERE c.EMPRESA=@empresa AND c.INSTRUCAO=2902 AND c.PEDIDO>0 AND c.DATA_ESTOQUE>=DATEADD(DAY,-45,GETDATE())
      AND c.SITUACAO='E' AND c.STATUS_ESTOQUE='E' AND LEN(RTRIM(b.REFERENCIA))=24 AND b.REFERENCIA NOT LIKE '%[^0-9]%'
    ORDER BY c.DATA_ESTOQUE DESC
  `)).recordset;
  console.log('CANDIDATOS',candidatos.length);
  let caso;
  for(const x of candidatos){
    const quantidade=x.volume===2?0.5:1;
    const historico=await consultarSaidaDevolucao(a.pool,a.empresa,String(x.item),x.serie,quantidade);
    if(!historico.saida)continue;
    const saldo=await saldosUnidadeSeminovos(a.pool,a.empresa,String(x.item),x.epc,x.serie);
    if(saldo.some(s=>[1,9,11].includes(s.tipo)&&s.quantidade>0))continue;
    caso={...x,quantidade,saida:historico.saida};break;
  }
  assert.ok(caso,'Sem candidato com saída em aberto e EPC para simular.');
  for(let i=0;i<105&&!lock;i++){
    lock=(await c.query("SELECT pg_try_advisory_lock(hashtextextended('wms:jobs:1',0)) ok")).rows[0].ok;
    if(!lock)await new Promise(resolve=>setTimeout(resolve,1000));
  }
  assert.ok(lock,'A sincronização de estoque está em execução.');
  for(const direta of [false,true]){
  t=new sql.Transaction(a.pool);await t.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
  const d={empresa:a.empresa,chave:randomUUID(),produto:String(caso.item),epc:caso.epc,serie:caso.serie,filialDestino:'1',
    filialOrigem:null,localDestino:direta?9:11,operacao:'AUTO',observacao:'Validação técnica 2908 revertida ao final',caracteristicas:[],
    usuario:419,barracao:direta?undefined:'3',devolucaoSaida:caso.saida.filial+':'+caso.saida.romaneio};
  const foto=async()=> (await new sql.Request(t).input('empresa',sql.Int,d.empresa).input('item',sql.Int,caso.item).query(`
    SELECT tipo,ISNULL(dbo.BUSCASALDO(@empresa,1,@item,tipo,GETDATE()),0) saldo
    FROM(SELECT 1 tipo UNION ALL SELECT 9 UNION ALL SELECT 11)v ORDER BY tipo;
  `)).recordset;
  const antes=await foto();
  const resultado=await aplicarEstoqueSeminovos(t,d);
  assert.equal(resultado.devolucao.pedido,caso.saida.pedido);
  assert.equal(resultado.devolucao.romaneio_saida,caso.saida.romaneio);
  assert.equal(resultado.movimentos.length,direta?2:5);
  assert.equal(resultado.acao,direta?'DEVOLUCAO_ESTOQUE':'TRANSFERENCIA');
  assert.deepEqual(resultado.documentos.map(x=>x.instrucao),direta?[2908]:[2908,12933,12929]);
  assert.equal(resultado.documentos.filter(x=>x.instrucao===2908).length,1);
  assert.deepEqual(await foto(),antes.map(x=>({...x,saldo:x.saldo+((direta?x.tipo!==11:x.tipo===11)?caso.quantidade:0)})));
  assert.deepEqual(await aplicarEstoqueSeminovos(t,d),resultado);
  await t.rollback();t=null;
  const persistiu=(await a.pool.request().input('empresa',sql.Int,d.empresa).input('chave',sql.UniqueIdentifier,d.chave)
    .query('SELECT 1 FROM dbo.CSH_WmsTriagens WHERE Empresa=@empresa AND Chave=@chave')).recordset;
  assert.equal(persistiu.length,0);
  console.log(direta?'DIRETA_OK':'TRANSFERENCIA_OK',JSON.stringify({saida:caso.saida.romaneio,pedido:caso.saida.pedido,quantidade:caso.quantidade,
    documentos:resultado.documentos.map(x=>x.instrucao),movimentos:resultado.movimentos.length,rollback:true}));
  }
  console.log('VALIDACAO_DUAS_ROTINAS_OK');
}finally{
 if(t)await t.rollback().catch(()=>{});
 if(a)await a.pool.close();
 if(lock)await c.query("SELECT pg_advisory_unlock(hashtextextended('wms:jobs:1',0))");
 c.release();await banco.end();
}
