import {readFile,writeFile} from 'node:fs/promises';
import {randomUUID,randomInt} from 'node:crypto';
import assert from 'node:assert/strict';
for(const l of (await readFile(new URL('../.env',import.meta.url),'utf8')).split(/\r?\n/)){const m=l.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);if(m&&!process.env[m[1]])process.env[m[1]]=m[2].trim().replace(/^['"]|['"]$/g,'');}
process.env.BANCO_URL??=process.env.DATABASE_URL;
const {banco}=await import('../apps/backend/dist/banco/conexao.js'),{default:sql}=await import('../node_modules/mssql/index.js');
const {abrirDecisIdentificacao,produtoDecis,codigoDecis,pesquisarProdutosIdentificacao,gravarCodigosDecis,dadosVinculo}=await import('../apps/backend/dist/modulos/logistica/identificacaoDecis.js');
const {buscarMovimentoIdentificacao,completarMovimentoIdentificacao}=await import('../apps/backend/dist/modulos/logistica/movimentacaoIdentificacao.js');
const {aplicarEstoqueSeminovos}=await import('../apps/backend/dist/modulos/logistica/estoqueSeminovosDecis.js');
const {saldosUnidadeSeminovos,planejarUnidadeSeminovos}=await import('../apps/backend/dist/modulos/logistica/saldoUnidadeSeminovos.js');let a,t;
try{a=await abrirDecisIdentificacao(1);await a.pool.request().batch(await readFile(new URL('./decis/seminovos-enderecamento.sql',import.meta.url),'utf8'));
 const saldos=async(item)=>(await a.pool.request().input('item',sql.Int,Number(item)).query('SELECT FILIAL,TIPO_QTDE,QTDE_SALDO FROM dbo.CEMOVQTDEITEM WHERE EMPRESA=1 AND ITEM=@item ORDER BY FILIAL,TIPO_QTDE')).recordset;
 const endereco=(await banco.query("SELECT localizacao FROM logistica_enderecos_wms WHERE empresa_id=1 AND filial='11' AND barracao='2' AND ativo ORDER BY id LIMIT 1")).rows[0]?.localizacao;
 assert.ok(endereco);const casos=[{produto:'39508',epc:'079992900000000000028404',serie:'S2026B21636923',acao:'TRANSFERENCIA'},{produto:'20855',epc:'079992900000000000028277',serie:'S2726B22211383',acao:'INCLUSAO'}];
 for(const caso of casos){const antes=await saldos(caso.produto);t=new sql.Transaction(a.pool);await t.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);const d={empresa:1,chave:randomUUID(),...caso,filialDestino:'11',filialOrigem:null,localDestino:11,operacao:'AUTO',barracao:'1',localizacao:'F11B1N3071',observacao:'Validação reversível do apontamento automático',caracteristicas:[],usuario:580};
 const r=await aplicarEstoqueSeminovos(t,d);assert.equal(r.acao,caso.acao);assert.equal(r.movimentos.length,caso.acao==='TRANSFERENCIA'?3:1);assert.equal((await aplicarEstoqueSeminovos(t,d)).documento,r.documento);
 const outro=await aplicarEstoqueSeminovos(t,{...d,chave:randomUUID()});assert.equal(outro.acao,'RECLASSIFICACAO');assert.equal(outro.movimentos.length,0);
 const troca=await aplicarEstoqueSeminovos(t,{...d,chave:randomUUID(),barracao:'2',localizacao:endereco,somenteTroca:true});assert.equal(troca.acao,'TROCA_BARRACAO');assert.equal(troca.movimentos.length,0);assert.equal(troca.localizacao,endereco);
 await t.rollback();t=null;assert.deepEqual(await saldos(caso.produto),antes);console.log(JSON.stringify({produto:caso.produto,acao:caso.acao,reenvio_sem_duplicar:true,reclassificacao_sem_entrada:true,troca_barracao_sem_entrada:true,endereco_preservado:true,rollback:true,saldos_originais_preservados:true}));
 }
 const {pedidosPorSerie}=await import('../apps/backend/dist/modulos/logistica/pedidosSeminovos.js');const pedido=await pedidosPorSerie(a.pool,1,'20855','S2726B22211383');assert.ok(pedido.some(p=>Number(p.pedido)===738993&&Number(p.filial)===5&&p.observacao));console.log(JSON.stringify({pedido:738993,filial:5,serie:'S2726B22211383',observacoes_encontradas:true}));
}catch(e){console.error(e.stack);console.error(JSON.stringify({linha:e.lineNumber,numero:e.number}));process.exitCode=1;}finally{if(t)await t.rollback().catch(()=>{});if(a)await a.pool.close();await banco.end();}
