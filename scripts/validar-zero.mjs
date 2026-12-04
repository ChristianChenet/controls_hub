import {readFile, writeFile} from 'node:fs/promises';
import sql from 'mssql';
for(const linha of (await readFile(new URL('../.env',import.meta.url),'utf8')).split(/\r?\n/)){
  const m=linha.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
  if(m&&!process.env[m[1]])process.env[m[1]]=m[2].trim().replace(/^['"]|['"]$/g,'');
}
process.env.BANCO_URL??=process.env.DATABASE_URL;
const {banco}=await import('../apps/backend/dist/banco/conexao.js');
const {abrirDecisIdentificacao}=await import('../apps/backend/dist/modulos/logistica/identificacaoDecis.js');
const {saldosUnidadeSeminovos}=await import('../apps/backend/dist/modulos/logistica/saldoUnidadeSeminovos.js');
import assert from 'node:assert/strict';
const {saldosUnidadeSeminovos:revisao}=await import('../apps/backend/dist/modulos/logistica/saldoUnidadeSeminovos-revisao-zero.js');
const {consultaConferencia}=await import('../apps/backend/dist/modulos/logistica/consultaConferencia-revisao-zero.js');
const {validarSqlEstoque}=await import('../apps/backend/dist/modulos/logistica/sqlEstoque.js');
let a;
try{
 validarSqlEstoque(consultaConferencia);
 a=await abrirDecisIdentificacao(1);
 const d=JSON.parse(await readFile(new URL('../logs/auditoria-series-epc-documentos.json',import.meta.url),'utf8'));
 const porSerie=new Map();
 for(const l of d.lotes)for(const x of l[1])if(x.TIPO_QTDE===9&&(x.ORCAMENTO===1172910||x.ORCAMENTO===1158261)){
  const k=JSON.stringify([x.item,x.serie]), valor=porSerie.get(k)??new Set();
  valor.add(x.ORCAMENTO);porSerie.set(k,valor);
 }
 const previstos=[...porSerie.entries()].filter(([,v])=>v.size===2).map(([k])=>JSON.parse(k));
 assert.equal(previstos.length,19);
 for(const item of new Set(previstos.map(([i])=>i))){
  const validos=new Set(previstos.filter(([i])=>i===item).map(([,s])=>s));
  const consulta=consultaConferencia.replace('@Item INT=NULL','@Item INT='+item);
  const linhas=(await a.pool.request().input('empresa_contexto',sql.Int,a.empresa).query(consulta)).recordset;
  const mantidos=linhas.filter(x=>x.Filial===1&&validos.has(x['Numero de Serie'])&&x.Fisico===1);
  const falsos=linhas.filter(x=>x.Filial===8&&validos.has(x['Numero de Serie'])&&x.Fisico!==0);
  assert.equal(mantidos.length,validos.size);
  assert.equal(falsos.length,0);
  for(const linha of mantidos){
   const saldos=await revisao(a.pool,a.empresa,String(item),linha.EPC,linha['Numero de Serie']);
   assert.equal(saldos.find(x=>x.filial==='1'&&x.tipo===9)?.quantidade,1);
   assert.ok(!saldos.some(x=>x.filial==='8'&&x.tipo===9));
  }
  console.log('VALIDADO',item,validos.size);
 }
 for(const [item,epc,serie] of [['34764','079992900000000000026691','02YJPXDX800246'],['39186','079992900000000000029091','ASKA12CPBBB007539'],['39186','079992900000000000029092','AOKA12CPBBB008051']]){
  const anterior=await saldosUnidadeSeminovos(a.pool,a.empresa,item,epc,serie);
  const novo=await revisao(a.pool,a.empresa,item,epc,serie);
  assert.deepEqual(novo.filter(x=>x.tipo===11),anterior.filter(x=>x.tipo===11));
 }
 console.log('VALIDACAO_OK');
}finally{if(a)await a.pool.close();await banco.end();}
