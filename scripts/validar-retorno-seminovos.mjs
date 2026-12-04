import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import sql from 'mssql';
for(const l of (await readFile(new URL('../.env',import.meta.url),'utf8')).split(/\r?\n/)){
 const m=l.match(/^([A-Z_][A-Z_0-9]*)=(.*)$/);
 if(m&&!process.env[m[1]])process.env[m[1]]=m[2].trim().replace(/^['"]|['"]$/g,'');
}
process.env.BANCO_URL??=process.env.DATABASE_URL;
const d='../apps/backend/dist/modulos/logistica/';
const {banco}=await import('../apps/backend/dist/banco/conexao.js');
const {abrirDecisIdentificacao}=await import(d+'identificacaoDecis.js');
const {aplicarEstoqueSeminovos}=await import(d+'estoqueSeminovosDecisHistoricoQA.js');
const {saldosUnidadeSeminovos,origemUnidadeSeminovos}=await import(d+'saldoUnidadeSeminovosHistoricoQA.js');
const {validarFotoSeminovos}=await import(d+'fotoSeminovosHistoricoQA.js');
const {buscarProdutoRapido}=await import(d+'consultaConferenciaPortalHistoricoQA.js');
const {salvarTriagem}=await import(d+'seminovosHistoricoQA.js');
const ddl=await readFile(new URL('../database/decis/098_seminovos_retorno.sql',import.meta.url),'utf8');
const ddlHub=await readFile(new URL('../database/migrations/098_logistica_seminovos_historico_fotos.sql',import.meta.url),'utf8');
const a=await abrirDecisIdentificacao(1);
let transacao;
const instalar=t=>new sql.Request(t).input('empresa_contexto',sql.Int,a.empresa).input('usuario_contexto',sql.Int,419).query(ddl);
const normalizar=s=>s.map(x=>[x.filial,x.tipo,x.quantidade]).sort();
try{
 const fotos=await readFile(new URL('./seminovos-foto-qa.jpg',import.meta.url));
 assert.deepEqual(validarFotoSeminovos(fotos.toString('base64')).bytes,fotos);
 assert.throws(()=>validarFotoSeminovos(Buffer.from([255,216,255,217]).toString('base64')),/JPEG/);
 const res=(await a.pool.request().input('empresa',sql.Int,a.empresa).query(`
  SELECT TOP(15) u.EPC,u.Item,u.NumeroSerie,u.Filial,u.Barracao,u.Localizacao,i.ComposicaoVolume
  FROM dbo.CSH_WmsUnidades u JOIN dbo.CEITEM i ON i.EMPRESA=u.Empresa AND i.ITEM=u.Item
  WHERE u.Empresa=@empresa AND u.LocalEstoque=11 AND u.Filial=1 AND u.Barracao='3' ORDER BY u.AtualizadoEm DESC;
 `)).recordset;
 let unidade,antes,quantidade;
 for(const x of res){
  const q=Number(x.ComposicaoVolume)===2?0.5:1;
  const saldos=await saldosUnidadeSeminovos(a.pool,a.empresa,String(x.Item),x.EPC,x.NumeroSerie);
  try{origemUnidadeSeminovos(saldos,q);}catch{continue;}
  unidade=x;antes=saldos;quantidade=q;break;
 }
 assert.ok(unidade,'Sem unidade com saldo válido para a simulação.');
 const base={empresa:a.empresa,produto:String(unidade.Item),epc:unidade.EPC,serie:unidade.NumeroSerie,
  filialDestino:String(unidade.Filial),filialOrigem:String(unidade.Filial),localDestino:11,operacao:'AUTO',
  barracao:unidade.Barracao,localizacao:unidade.Localizacao,observacao:'Validação com rollback',caracteristicas:[{descricao:'Aguardando Análise'}],
  usuario:419,filiaisPermitidas:['1'],exigirFotoMovimento:true};
 const saldos=t=>saldosUnidadeSeminovos(t,a.empresa,base.produto,base.epc,base.serie);
 transacao=new sql.Transaction(a.pool);
 await transacao.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
 const configuracao=(await instalar(transacao)).recordset[0];
 assert.ok(configuracao?.Instrucao);
 const classe=await aplicarEstoqueSeminovos(transacao,{...base,chave:randomUUID(),trocaCaracteristica:true});
 assert.equal(classe.acao,'TROCA_CARACTERISTICA');
 assert.equal(classe.movimentos.length,0);
 const barracao=await aplicarEstoqueSeminovos(transacao,{...base,chave:randomUUID(),somenteTroca:true,barracao:'4',localizacao:null});
 assert.equal(barracao.acao,'TROCA_BARRACAO');
 assert.equal(barracao.movimentos.length,0);
 assert.deepEqual(normalizar(await saldos(transacao)),normalizar(antes));
 const retorno={...base,chave:randomUUID(),localDestino:9,barracao:undefined,localizacao:null,retornoEstoque:true};
 await assert.rejects(aplicarEstoqueSeminovos(transacao,retorno),/foto do produto é obrigatória/);
 await assert.rejects(aplicarEstoqueSeminovos(transacao,{...retorno,temFoto:true,observacao:''}),/observação do retorno/);
 const confirmado=await aplicarEstoqueSeminovos(transacao,{...retorno,temFoto:true});
 assert.equal(confirmado.acao,'RETORNO_ESTOQUE');
 assert.equal(confirmado.documentos.length,2);
 assert.deepEqual(confirmado.movimentos.map(m=>[m.tipo,m.delta]).sort(),[[1,quantidade],[9,quantidade],[11,-quantidade]].sort());
 const novaTentativa=await aplicarEstoqueSeminovos(transacao,{...retorno,temFoto:true});
 assert.equal(novaTentativa.documento,confirmado.documento);
 const pos=await saldos(transacao);
 assert.equal(pos.find(s=>s.tipo===11&&s.filial==='1')?.quantidade??0,0);
 assert.ok(pos.some(s=>s.tipo===1&&s.filial==='1'&&s.quantidade===quantidade));
 assert.ok(pos.some(s=>s.tipo===9&&s.filial==='1'&&s.quantidade===quantidade));
 await transacao.rollback();transacao=null;
 assert.deepEqual(normalizar(await saldos(a.pool)),normalizar(antes));
 console.log('DECIS_SIMULACAO_REVERTIDA',JSON.stringify({produto:base.produto,quantidade,documentos:confirmado.documentos.map(r=>r.instrucao)}));
 const consulta=await buscarProdutoRapido(1,{busca:base.produto});
 assert.ok(consulta.linhas.find(r=>r.codigo===base.produto&&Number(r.saldo_seminovos)>0),'Busca sem saldo de Semi Novos da unidade.');
 await banco.query(ddlHub);
 const cadastro=await banco.query("SELECT codigo,descricao FROM logistica_avarias WHERE empresa_id=1 AND ativo AND lower(trim(descricao))='aguardando análise'");
 assert.equal(cadastro.rowCount,1);
 const chave=randomUUID();
 await assert.rejects(salvarTriagem(1,10109,{finalidade:'RETORNO_ESTOQUE',epc:base.epc,chave,caracteristicas:[],observacao:'Validação do bloqueio'}),/Fotografe o produto/);
 assert.equal((await banco.query('SELECT id FROM logistica_seminovos WHERE chave=$1',[chave])).rowCount,0);
 transacao=new sql.Transaction(a.pool);
 await transacao.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
 const publicada=(await instalar(transacao)).recordset[0];
 await transacao.commit();transacao=null;
 console.log('EVOLUCAO_SEMINOVOS_VALIDADA',JSON.stringify({caracteristica:cadastro.rows[0],instrucao:publicada.Instrucao,busca:base.produto}));
}finally{
 if(transacao)await transacao.rollback().catch(()=>{});
 await a.pool.close();await banco.end();
}
