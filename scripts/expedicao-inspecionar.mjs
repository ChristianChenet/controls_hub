import {readFile,writeFile} from 'node:fs/promises';
import sqlite3Module from 'file:///C:/Users/Daikin/AppData/Roaming/npm/node_modules/n8n/node_modules/sqlite3/lib/sqlite3.js';
for(const linha of (await readFile(new URL('../.env',import.meta.url),'utf8')).split(/\r?\n/)){
 const m=linha.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
 if(m&&!process.env[m[1]])process.env[m[1]]=m[2].trim().replace(/^['"]|['"]$/g,'');
}
process.env.BANCO_URL??=process.env.DATABASE_URL;
const {banco}=await import('../apps/backend/dist/banco/conexao.js');
const {abrirDecisIdentificacao}=await import('../apps/backend/dist/modulos/logistica/identificacaoDecis.js');
const db=new sqlite3Module.Database('C:/Users/Daikin/.n8n/database.sqlite',sqlite3Module.OPEN_READONLY);
const all=(q,p=[])=>new Promise((ok,erro)=>db.all(q,p,(e,r)=>e?erro(e):ok(r)));
let decis;
try{
 const workflows=[];
 for(const id of ['hilHENNMwShfG0fB','V39yWIDv3BDlJcqV']){
  const [w]=await all('SELECT id,name,nodes FROM workflow_entity WHERE id=?',[id]);
  if(!w)throw new Error('Workflow não encontrado '+id);
  const nodes=JSON.parse(w.nodes);
  workflows.push({id:w.id,nome:w.name,nodes:nodes.map(n=>({nome:n.name,tipo:n.type,consulta:n.parameters?.query??null}))});
 }
 const tabelas=(await banco.query("SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND (table_name LIKE 'bi_%' OR table_name LIKE '%dashboard%' OR table_name LIKE '%cotac%' OR table_name LIKE 'logistica_%') ORDER BY table_name")).rows;
 const colunas=(await banco.query("SELECT table_name,column_name,data_type FROM information_schema.columns WHERE table_schema='public' AND (table_name LIKE 'bi_%' OR table_name LIKE '%dashboard%' OR table_name IN('cotacoes_frete','cotacoes_eventos','cotacoes_historico','logistica_cargas','logistica_cargas_notas','logistica_edi_arquivos')) ORDER BY table_name,ordinal_position")).rows;
 decis=await abrirDecisIdentificacao(1);
 const objetos=(await decis.pool.request().query("SELECT s.name esquema,t.name tabela FROM sys.tables t JOIN sys.schemas s ON s.schema_id=t.schema_id WHERE t.name LIKE '%Fluxo%' OR t.name LIKE '%Aprova%' OR t.name LIKE '%Separa%' OR t.name LIKE '%Fatura%' OR t.name IN('VDPEDIDOC','VDPEDIDOI','VDORCAMENTOC','SGUSUARIO','GFCOTACAO') ORDER BY t.name")).recordset;
 await writeFile('C:/Control S Hub/logs/expedicao-fontes.json',JSON.stringify({workflows,tabelas,colunas,objetos},null,2));
 console.log('EXPEDICAO_FONTES_OK',workflows.map(w=>({id:w.id,nome:w.nome,nodes:w.nodes.length})),objetos.length);
}finally{
 db.close();
 if(decis)await decis.pool.close();
 await banco.end();
}
