import {readFile,writeFile} from 'node:fs/promises';
import {randomUUID,randomInt} from 'node:crypto';
import assert from 'node:assert/strict';
for(const l of (await readFile(new URL('../.env',import.meta.url),'utf8')).split(/\r?\n/)){const m=l.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);if(m&&!process.env[m[1]])process.env[m[1]]=m[2].trim().replace(/^['"]|['"]$/g,'');}
process.env.BANCO_URL??=process.env.DATABASE_URL;
const {banco}=await import('../apps/backend/dist/banco/conexao.js'),{default:sql}=await import('../node_modules/mssql/index.js');
const {abrirDecisIdentificacao,produtoDecis,codigoDecis,pesquisarProdutosIdentificacao,gravarCodigosDecis,dadosVinculo}=await import('../apps/backend/dist/modulos/logistica/identificacaoDecis.js');
const {buscarMovimentoIdentificacao,completarMovimentoIdentificacao}=await import('../apps/backend/dist/modulos/logistica/movimentacaoIdentificacao.js');
const {aplicarEstoqueSeminovos}=await import('../apps/backend/dist/modulos/logistica/estoqueSeminovosDecis.js');
let a,t;
try{
 a=await abrirDecisIdentificacao(1);await a.pool.request().batch(await readFile(new URL('./decis/seminovos.sql',import.meta.url),'utf8'));console.log('ESTRUTURA_NATIVA_OK');
 const candidatos=[{produto:'38393',epc:'079992900000000000027121',serie:'032WPXCYC22167'},{produto:'39508',epc:'079992900000000000028404',serie:'S2026B21636923'},{produto:'39511',epc:'079992900000000000028405',serie:'S1626B21467141'}];
 const saldos=async(item)=> (await a.pool.request().input('item',sql.Int,Number(item)).query('SELECT ISNULL(dbo.BUSCASALDO(1,11,@item,9,GETDATE()),0) AS fisico,ISNULL(dbo.BUSCASALDO(1,11,@item,1,GETDATE()),0) AS disponivel,ISNULL(dbo.BUSCASALDO(1,11,@item,11,GETDATE()),0) AS seminovos')).recordset[0];
 let alvo,antes;for(const c of candidatos){const r=await saldos(c.produto);if(r.fisico>=1&&r.disponivel>=1&&r.seminovos>=0){alvo=c;antes=r;break;}}assert.ok(alvo,'Não há candidato seguro para teste de transferência.');
 t=new sql.Transaction(a.pool);await t.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
 const d={empresa:1,chave:randomUUID(),...alvo,filialDestino:'11',filialOrigem:'11',localDestino:11,operacao:'TRANSFERENCIA',observacao:'Validação técnica de triagem — todos os movimentos serão revertidos.',caracteristicas:[{descricao:'Teste reversível'}],usuario:580};
 const r=await aplicarEstoqueSeminovos(t,d);assert.equal(r.acao,'TRANSFERENCIA');assert.equal(r.movimentos.length,3);for(const [tipo,delta] of [[9,-1],[1,-1],[11,1]]){const m=r.movimentos.find(i=>i.tipo===tipo);assert.equal(m.delta,delta);assert.equal(m.depois,m.antes+delta);}
 const prova=(await new sql.Request(t).input('doc',sql.VarChar(10),r.documento).query('SELECT TIPO_QTDE,USUARIO_ALTERACAO,QTDE_MOVIMENTO FROM dbo.CEMOVQTDE WHERE DOCUMENTO=@doc;SELECT Observacao FROM dbo.CSH_WmsTriagens WHERE Documento=@doc;')).recordsets;assert.equal(prova[0].length,3);assert.ok(prova[0].every(l=>l.USUARIO_ALTERACAO===580&&l.QTDE_MOVIMENTO===1));assert.equal(prova[1][0].Observacao,d.observacao);
 const repetido=await aplicarEstoqueSeminovos(t,d);assert.equal(repetido.documento,r.documento);
 const reclass=await aplicarEstoqueSeminovos(t,{...d,chave:randomUUID()});console.log('RECLASS',JSON.stringify(reclass));assert.equal(reclass.acao,'RECLASSIFICACAO');assert.equal(reclass.movimentos.length,0);
 const excluirControle=()=>new sql.Request(t).input('epc',sql.VarChar(100),d.epc).query('DELETE FROM dbo.CSH_WmsUnidades WHERE Empresa=1 AND EPC=@epc');
 await excluirControle();const existente=await aplicarEstoqueSeminovos(t,{...d,chave:randomUUID(),operacao:'VINCULAR_EXISTENTE'});assert.equal(existente.acao,'VINCULAR_EXISTENTE');assert.equal(existente.movimentos.length,0);
 await excluirControle();const incluido=await aplicarEstoqueSeminovos(t,{...d,chave:randomUUID(),operacao:'INCLUSAO',filialOrigem:null});assert.equal(incluido.acao,'INCLUSAO');assert.equal(incluido.movimentos.length,1);assert.equal(incluido.movimentos[0].tipo,11);assert.equal(incluido.movimentos[0].delta,1);
 await t.rollback();t=null;assert.deepEqual(await saldos(alvo.produto),antes);const resto=(await a.pool.request().input('chave',sql.UniqueIdentifier,d.chave).input('doc',sql.VarChar(10),r.documento).query('SELECT COUNT(*) AS n FROM dbo.CSH_WmsTriagens WHERE Chave=@chave;SELECT COUNT(*) AS n FROM dbo.CEMOVQTDE WHERE DOCUMENTO=@doc;')).recordsets;assert.equal(resto[0][0].n,0);assert.equal(resto[1][0].n,0);
 console.log(JSON.stringify({validacao:'OK',produto:alvo.produto,baixa_fisico_e_disponivel:true,entrada_local_11:true,usuario_decis:580,observacao_preservada:true,reenvio_sem_duplicidade:true,reclassificacao_sem_duplicar_estoque:true,inclusao_local_11:true,vinculo_saldo_existente_sem_movimento:true,rollback_confirmado:true,saldos_originais_preservados:true}));
}catch(e){console.error(e.stack);process.exitCode=1;}finally{if(t)await t.rollback().catch(()=>{});if(a)await a.pool.close();await banco.end();}
