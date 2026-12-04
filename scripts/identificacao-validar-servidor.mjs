import {readFile,writeFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
for(const l of (await readFile(new URL('../.env',import.meta.url),'utf8')).split(/\r?\n/)){const m=l.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);if(m&&!process.env[m[1]])process.env[m[1]]=m[2].trim().replace(/^['"]|['"]$/g,'');}
process.env.BANCO_URL??=process.env.DATABASE_URL;
const {banco}=await import('../apps/backend/dist/banco/conexao.js'),{default:sql}=await import('../node_modules/mssql/index.js');
const {abrirDecisIdentificacao,produtoDecis,codigoDecis,pesquisarProdutosIdentificacao,gravarCodigosDecis,dadosVinculo}=await import('../apps/backend/dist/modulos/logistica/identificacaoDecis.js');
const {buscarMovimentoIdentificacao,completarMovimentoIdentificacao}=await import('../apps/backend/dist/modulos/logistica/movimentacaoIdentificacao.js');
let a,commitOriginal=sql.Transaction.prototype.commit;
try{
 const empresa=Number((await banco.query("SELECT empresa_id FROM logistica_jobs_wms WHERE rotina='CONFERENCIA' ORDER BY empresa_id LIMIT 1")).rows[0].empresa_id);
 a=await abrirDecisIdentificacao(empresa);const p=await produtoDecis(a.pool,a.empresa,'38393');assert.ok(p?.eans.length);assert.equal(p.codigo,'38393');
 for(const termo of ['38393',p.referencia]){const r=await pesquisarProdutosIdentificacao(empresa,{busca:termo});assert.ok(r.some(i=>i.codigo==='38393'));}
 const porDescricao=await pesquisarProdutosIdentificacao(empresa,{busca:'WINDFREE'});assert.ok(porDescricao.length>0);assert.ok(porDescricao.every(i=>i.descricao.includes('WINDFREE')));
 const epc=('A0'+randomUUID().replaceAll('-','').toUpperCase()).slice(0,24),serie='CSH-VALIDACAO-'+randomUUID();assert.equal((await codigoDecis(a.pool,a.empresa,epc)).length,0);
 const d=dadosVinculo.parse({epc,numero_serie:serie,sem_serie:false,ean:p.eans[0],codigo_produto:'38393',chave:randomUUID()});let inclusoesConferidas=0;
 // Exercise the real insertion code, but replace COMMIT with ROLLBACK in this isolated process.
 sql.Transaction.prototype.commit=async function(){const r=await new sql.Request(this).input('empresa',sql.Int,a.empresa).input('epc',sql.VarChar(100),epc).input('serie',sql.VarChar(100),serie).query('SELECT FlagTipo,QUANTIDADE,DataHoraInclusao,DataHoraAlteracao FROM dbo.CECODIGOBARRAS WHERE EMPRESA=@empresa AND CODIGOBARRAS IN (@epc,@serie);');assert.equal(r.recordset.length,2);assert.ok(r.recordset.every(i=>i.QUANTIDADE===1&&i.DataHoraInclusao&&i.DataHoraAlteracao));inclusoesConferidas=r.recordset.length;await this.rollback();};
 await gravarCodigosDecis(a.pool,a.empresa,d);sql.Transaction.prototype.commit=commitOriginal;
 assert.equal((await codigoDecis(a.pool,a.empresa,epc)).length,0);assert.equal((await codigoDecis(a.pool,a.empresa,serie)).length,0);assert.equal(inclusoesConferidas,2);
 const vinculoReal=await buscarMovimentoIdentificacao(a.pool,a.empresa,'079992900000000000027121');assert.equal(vinculoReal?.codigo,'38393');assert.equal(vinculoReal?.numero_serie,'032WPXCYC22167');
 const candidatos=(await a.pool.request().query("SELECT TOP(10) Sequencia,Item,NumeroSerie FROM dbo.CEMovimentacaoCelula WHERE FlagSituacao=1 AND NULLIF(LTRIM(RTRIM(EPC)),'') IS NULL AND NumeroSerie LIKE '%[A-Z]%' ORDER BY Sequencia DESC")).recordset;
 let movimentoAtualizado=false;
 for(const linha of candidatos){
  let mov;try{mov=await buscarMovimentoIdentificacao(a.pool,a.empresa,epc,linha.NumeroSerie,String(linha.Item));}catch{continue;}if(!mov||mov.epc)continue;
  const t=new sql.Transaction(a.pool);await t.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);let antes;
  try{antes=(await new sql.Request(t).input('id',sql.Int,mov.sequencia).query('SELECT * FROM dbo.CEMovimentacaoCelula WHERE Sequencia=@id')).recordset[0];const atualizacao=await completarMovimentoIdentificacao(t,a.empresa,epc,linha.NumeroSerie,String(linha.Item));assert.equal(atualizacao.atualizado,true);const depois=(await new sql.Request(t).input('id',sql.Int,mov.sequencia).query('SELECT * FROM dbo.CEMovimentacaoCelula WHERE Sequencia=@id')).recordset[0];assert.equal(depois.EPC,epc);for(const campo of ['Item','CodigoReduzido','NumeroSerie','QuantidadeEntrada','QuantidadeSaida','FlagSituacao','UsuarioInclusao','DataHoraInclusao'])assert.deepEqual(depois[campo],antes[campo]);assert.ok(depois.DataHoraAlteracao);movimentoAtualizado=true;}finally{await t.rollback();}
  const restaurado=(await a.pool.request().input('id',sql.Int,mov.sequencia).query('SELECT * FROM dbo.CEMovimentacaoCelula WHERE Sequencia=@id')).recordset[0];assert.deepEqual(restaurado,antes);break;
 }
 assert.equal(movimentoAtualizado,true,'Não houve registro vazio disponível para validar a atualização com ROLLBACK.');
 const resultado={validacao:'OK',empresa_hub:empresa,produto:'38393',busca_sku_referencia_descricao:true,serie_obtida_movimento:true,atualizacao_movimento_validada:true,quantidades_endereco_preservados:true,inclusoes_conferidas:inclusoesConferidas,datas_inclusao_alteracao:true,rollback_confirmado:true,registros_de_teste_persistidos:0};
 await writeFile(new URL('../logs/identificacao-validacao.json',import.meta.url),JSON.stringify(resultado,null,2));console.log(JSON.stringify(resultado));
}catch(e){console.error(e.message);process.exitCode=1;}finally{sql.Transaction.prototype.commit=commitOriginal;if(a)await a.pool.close();await banco.end();}
