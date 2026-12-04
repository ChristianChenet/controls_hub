import {readFile,writeFile} from 'node:fs/promises';
import {randomUUID,randomInt} from 'node:crypto';
import assert from 'node:assert/strict';
for(const l of (await readFile(new URL('../.env',import.meta.url),'utf8')).split(/\r?\n/)){const m=l.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);if(m&&!process.env[m[1]])process.env[m[1]]=m[2].trim().replace(/^['"]|['"]$/g,'');}
process.env.BANCO_URL??=process.env.DATABASE_URL;
const {banco}=await import('../apps/backend/dist/banco/conexao.js'),{default:sql}=await import('../node_modules/mssql/index.js');
const {abrirDecisIdentificacao,produtoDecis,codigoDecis,pesquisarProdutosIdentificacao,gravarCodigosDecis,dadosVinculo}=await import('../apps/backend/dist/modulos/logistica/identificacaoDecis.js');
const {buscarMovimentoIdentificacao,completarMovimentoIdentificacao}=await import('../apps/backend/dist/modulos/logistica/movimentacaoIdentificacao.js');
const {corrigirEanLegado,consultarIdentificacaoDecis}=await import('../apps/backend/dist/modulos/logistica/identificacaoDecis.js');
let a,original=sql.Transaction.prototype.commit;
try{
 a=await abrirDecisIdentificacao(1);const ean='7908198017998';const ler=async()=> (await a.pool.request().input('ean',sql.VarChar(100),ean).query('SELECT * FROM dbo.CECODIGOBARRAS WHERE EMPRESA=1 AND CODIGOBARRAS=@ean')).recordset;
 const antes=await ler();assert.equal(antes.length,1);assert.equal(antes[0].FlagTipo,3);assert.equal(antes[0].ITEM,34633);
 const produto=await produtoDecis(a.pool,a.empresa,'34633');assert.ok(produto.eans.includes(ean));
 await writeFile(new URL('../logs/ean-importado-antes.json',import.meta.url),JSON.stringify(antes,null,2));let conferidas=0;
 sql.Transaction.prototype.commit=async function(){const r=(await new sql.Request(this).input('ean',sql.VarChar(100),ean).query('SELECT * FROM dbo.CECODIGOBARRAS WHERE EMPRESA=1 AND CODIGOBARRAS=@ean')).recordset;assert.equal(r.length,1);assert.equal(r[0].FlagTipo,2);for(const [k,v] of Object.entries(antes[0]))if(!['FlagTipo','DataHoraAlteracao'].includes(k))assert.deepEqual(r[0][k],v);assert.ok(r[0].DataHoraAlteracao);conferidas++;await this.rollback();};
 assert.equal(await corrigirEanLegado(a.pool,1,ean,'34633'),true);assert.deepEqual(await ler(),antes);
 const consulta=await consultarIdentificacaoDecis(1,{tipo:'EAN',codigo:ean});assert.equal(consulta.existe,true);assert.equal(consulta.produto.codigo,'34633');assert.equal(consulta.ean_corrigido,true);assert.deepEqual(await ler(),antes);assert.equal(conferidas,2);
 console.log(JSON.stringify({status:'OK',ean,produto:'34633',exclusao_reinclusao_tipo2_validada:true,dados_inclusao_e_quantidade_preservados:true,consulta_validada:true,rollback_confirmado:true,tipo_atual_preservado:3,aguardando_nova_leitura_usuario:true}));
}catch(e){console.error(e.stack);process.exitCode=1;}finally{sql.Transaction.prototype.commit=original;if(a)await a.pool.close();await banco.end();}
