import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import sql from 'mssql';

for(const l of (await readFile(new URL('../.env',import.meta.url),'utf8')).split(/\r?\n/)){
 const m=l.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
 if(m&&!process.env[m[1]])process.env[m[1]]=m[2].trim().replace(/^['"]|['"]$/g,'');
}
process.env.BANCO_URL??=process.env.DATABASE_URL;
const {banco}=await import('../apps/backend/dist/banco/conexao.js');
const {abrirDecisIdentificacao}=await import('../apps/backend/dist/modulos/logistica/identificacaoDecis.js');
const termos=['Cortina de Ar','Controle','Flauta','Refinet','Kit Junta'];
const normalizar=v=>v.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim().replace(/\s+/g,' ');
const normalizados=termos.map(normalizar);
const empresa=1;
let a,c;
try{
 a=await abrirDecisIdentificacao(empresa);
 const catalogo=(await a.pool.request().input('empresa',sql.Int,a.empresa).query(`
  SELECT ITEM AS codigo,RTRIM(DESCRICAO) AS descricao FROM dbo.CEITEM
   WHERE EMPRESA=@empresa AND ITEM>0 AND DATAINATIVACAO IS NULL AND DESCRICAO IS NOT NULL;`)).recordset;
 const porTermo=Object.fromEntries(termos.map(termo=>[termo,0]));
 const selecionados=catalogo.filter(p=>{
  const nome=normalizar(p.descricao);
  let encontrado=false;
  for(const [i,t] of normalizados.entries()){
   if(nome.includes(t)){porTermo[termos[i]]++;encontrado=true;}
  }
  return encontrado;
 });
 assert.ok(selecionados.length>0,'Nenhum produto ativo encontrado para os termos iniciais.');
 assert.equal(new Set(selecionados.map(p=>p.codigo)).size,selecionados.length,'Há códigos repetidos no catálogo Decis.');
 c=await banco.connect();
 await c.query('BEGIN');
 await c.query(await readFile(new URL('../database/migrations/097_logistica_excecoes_serie_produto.sql',import.meta.url),'utf8'));
 const contexto=[empresa,a.conexao,a.empresa];
 const marca=await c.query(`
  INSERT INTO logistica_produtos_sem_serie_cargas(empresa_id,conexao_id,empresa_decis) VALUES ($1,$2,$3)
   ON CONFLICT DO NOTHING RETURNING empresa_id;`,contexto);
 let incluidos=0;
 if(marca.rowCount){
  for(let i=0;i<selecionados.length;i+=1000){
   const r=await c.query(`
    INSERT INTO logistica_produtos_sem_serie(empresa_id,conexao_id,empresa_decis,codigo_produto,descricao)
    SELECT $1,$2,$3,p.codigo,p.descricao
    FROM jsonb_to_recordset($4::jsonb) p(codigo integer,descricao text)
    ON CONFLICT (empresa_id,conexao_id,empresa_decis,codigo_produto) DO NOTHING;`,
   [...contexto,JSON.stringify(selecionados.slice(i,i+1000))]);
   incluidos+=r.rowCount;
  }
 }
 const {rows:[{total}]}=await c.query(`
  SELECT COUNT(*)::int total FROM logistica_produtos_sem_serie WHERE empresa_id=$1 AND conexao_id=$2 AND empresa_decis=$3;`,contexto);
 if(marca.rowCount)assert.ok(total>=selecionados.length);
 await c.query('COMMIT');
 console.log('CARGA_PRODUTOS_SEM_SERIE_OK',JSON.stringify({total,incluidos,porTermo}));
}catch(e){if(c)await c.query('ROLLBACK');throw e;}
finally{c?.release();if(a)await a.pool.close();await banco.end();}
