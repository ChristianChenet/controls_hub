import {readFile,writeFile} from 'node:fs/promises';
import {randomUUID,randomInt} from 'node:crypto';
import assert from 'node:assert/strict';
for(const l of (await readFile(new URL('../.env',import.meta.url),'utf8')).split(/\r?\n/)){const m=l.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);if(m&&!process.env[m[1]])process.env[m[1]]=m[2].trim().replace(/^['"]|['"]$/g,'');}
process.env.BANCO_URL??=process.env.DATABASE_URL;
const {banco}=await import('../apps/backend/dist/banco/conexao.js'),{default:sql}=await import('../node_modules/mssql/index.js');
const {abrirDecisIdentificacao,produtoDecis,codigoDecis,pesquisarProdutosIdentificacao,gravarCodigosDecis,dadosVinculo}=await import('../apps/backend/dist/modulos/logistica/identificacaoDecis.js');
const {buscarMovimentoIdentificacao,completarMovimentoIdentificacao}=await import('../apps/backend/dist/modulos/logistica/movimentacaoIdentificacao.js');
const {consultarIdentificacaoDecis,serieReferenciaEpc}=await import('../apps/backend/dist/modulos/logistica/identificacaoDecis.js');
const {salvarIdentificacao}=await import('../apps/backend/dist/modulos/logistica/identificacaoWms.js');
const {sincronizarEpcsEstoque}=await import('../apps/backend/dist/modulos/logistica/sincronizacaoEpcsEstoque.js');
const {validarLeituraIdentificacao,regrasLeituraPadrao}=await import('../apps/backend/dist/modulos/logistica/validacaoLeitura.js');
let a,commit=sql.Transaction.prototype.commit;
try{
 const s=(await banco.query("SELECT * FROM logistica_identificacoes_wms WHERE empresa_id=1 AND epc='079992900000000000028405'")).rows[0];assert.ok(s);a=await abrirDecisIdentificacao(1);
 const antes=await codigoDecis(a.pool,a.empresa,s.numero_serie);assert.equal(antes[0].codigo,s.codigo_produto);
 await writeFile(new URL('../logs/epc-referencia-antes.json',import.meta.url),JSON.stringify({hub:s,serie:antes,epc:await codigoDecis(a.pool,a.empresa,s.epc)},null,2));
 sql.Transaction.prototype.commit=async function(){const serie=await codigoDecis(this,a.empresa,s.numero_serie);assert.equal(serie[0].referencia_epc,s.epc);assert.equal((await codigoDecis(this,a.empresa,s.epc)).length,0);await this.rollback();};
 await gravarCodigosDecis(a.pool,a.empresa,dadosVinculo.parse(s),{removerTipo6Legado:true});sql.Transaction.prototype.commit=commit;
 assert.deepEqual(await codigoDecis(a.pool,a.empresa,s.numero_serie),antes);console.log('ROLLBACK_OK: referência preenchida e tipo 6 legado removido atomicamente; teste revertido.');
 const quatro=await consultarIdentificacaoDecis(1,{tipo:'EPC',codigo:'079992900000000000028404'});assert.equal(quatro.vinculo.numero_serie,'S2026B21636923');assert.equal(quatro.produto.codigo,'39508');console.log('CONSULTA4_OK',JSON.stringify({produto:quatro.produto.codigo,serie:quatro.vinculo.numero_serie,epc:quatro.identificacao}));
 const t=Date.now();console.log('SINCRONIZACAO_RAPIDA',JSON.stringify({...(await sincronizarEpcsEstoque(1,{codigo:'39508',serie:'S2026B21636923'})),duracao_ms:Date.now()-t}));
 if(process.argv.includes('--aplicar')){
  await a.pool.close();a=null;
  const cinco=await salvarIdentificacao(1,Number(s.usuario_id),{...s,chave:randomUUID()});assert.equal(cinco.status,'INTEGRADO');
  const ean=quatro.produto.eans.find(e=>!validarLeituraIdentificacao('EAN',e,regrasLeituraPadrao));assert.ok(ean);
  const quatroSalvo=await salvarIdentificacao(1,Number(s.usuario_id),{epc:quatro.identificacao,numero_serie:quatro.vinculo.numero_serie,sem_serie:false,ean,codigo_produto:quatro.produto.codigo,chave:randomUUID()});assert.equal(quatroSalvo.status,'INTEGRADO');
  a=await abrirDecisIdentificacao(1);for(const v of [cinco,quatroSalvo]){const serie=await codigoDecis(a.pool,a.empresa,v.numero_serie);assert.equal(serie[0].referencia_epc,v.epc);assert.equal((await codigoDecis(a.pool,a.empresa,v.epc)).length,0);console.log('APLICADO',JSON.stringify({epc:v.epc,serie:v.numero_serie,produto:v.codigo_produto,referencia:serie[0].referencia_epc,tipo:3,sem_tipo6:true}));}
 }
 console.log('VALIDACAO_REFERENCIA_OK');
}catch(e){console.error(e.stack);process.exitCode=1;}finally{sql.Transaction.prototype.commit=commit;if(a)await a.pool.close();await banco.end();}
