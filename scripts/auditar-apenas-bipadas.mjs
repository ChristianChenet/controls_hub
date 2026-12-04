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
const conexoes=new Map();
try{
 const registros=(await banco.query(`
   SELECT DISTINCT ON (empresa_id,conexao_id,empresa_decis,epc)
     id,empresa_id,conexao_id,empresa_decis,codigo_produto,epc,numero_serie,destino,status,retorno_decis
   FROM logistica_seminovos WHERE status='INTEGRADO'
   ORDER BY empresa_id,conexao_id,empresa_decis,epc,id DESC
 `)).rows;
 for(const h of registros){
   const k=[h.empresa_id,h.conexao_id,h.empresa_decis].join(':');
   if(!conexoes.has(k))conexoes.set(k,await abrirDecisIdentificacao(Number(h.empresa_id),{conexao_id:Number(h.conexao_id),empresa_decis:Number(h.empresa_decis)}));
   const a=conexoes.get(k);
   const produto=(await a.pool.request().input('empresa',sql.Int,a.empresa).input('item',sql.Int,Number(h.codigo_produto))
     .query('SELECT ComposicaoVolume FROM dbo.CEITEM WHERE EMPRESA=@empresa AND ITEM=@item')).recordset[0];
   const saldos=await saldosUnidadeSeminovos(a.pool,a.empresa,h.codigo_produto,h.epc,h.numero_serie);
   const positivos=saldos.filter(s=>[9,11].includes(s.tipo)&&s.quantidade>0);
   const negativos=saldos.filter(s=>[1,9,11].includes(s.tipo)&&s.quantidade<0);
   const total=positivos.reduce((acc,s)=>acc+s.quantidade,0);
   const dois=Number(produto?.ComposicaoVolume)===2;
   const irregular=dois?(positivos.length>2||total>1||positivos.some(s=>![0.5,1].includes(s.quantidade))):(positivos.length>1||total>1);
   console.log('BIPAGEM',JSON.stringify({id:h.id,codigo:h.codigo_produto,serie:h.numero_serie,
      composicao:produto?.ComposicaoVolume??null,positivos,negativos,irregular,documento:h.retorno_decis?.documento}));
 }
 console.log('CONCLUIDO',registros.length);
}finally{for(const a of conexoes.values())await a.pool.close();await banco.end();}
