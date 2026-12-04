import {readFile,writeFile} from 'node:fs/promises';
import {randomUUID,randomInt} from 'node:crypto';
import assert from 'node:assert/strict';
for(const l of (await readFile(new URL('../.env',import.meta.url),'utf8')).split(/\r?\n/)){const m=l.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);if(m&&!process.env[m[1]])process.env[m[1]]=m[2].trim().replace(/^['"]|['"]$/g,'');}
process.env.BANCO_URL??=process.env.DATABASE_URL;
const {banco}=await import('../apps/backend/dist/banco/conexao.js'),{default:sql}=await import('../node_modules/mssql/index.js');
const {abrirDecisIdentificacao,produtoDecis,codigoDecis,pesquisarProdutosIdentificacao,gravarCodigosDecis,dadosVinculo}=await import('../apps/backend/dist/modulos/logistica/identificacaoDecis.js');
const {buscarMovimentoIdentificacao,completarMovimentoIdentificacao}=await import('../apps/backend/dist/modulos/logistica/movimentacaoIdentificacao.js');
let a;
try{a=await abrirDecisIdentificacao(1);
 const {saldosUnidadeSeminovos}=await import('../apps/backend/dist/modulos/logistica/saldoUnidadeSeminovos.js');
 for(const [item,epc,serie] of [['20855','079992900000000000028277','S2726B22211383'],['38393','079992900000000000027121','032WPXCYC22167'],['39508','079992900000000000028404','S2026B21636923'],['39511','079992900000000000028405','S1626B21467141']])console.log('SALDO_UNIDADE',JSON.stringify({item,serie,saldos:await saldosUnidadeSeminovos(a.pool,1,item,epc,serie)}));
 const {pedidosPorSerie}=await import('../apps/backend/dist/modulos/logistica/pedidosSeminovos.js');console.log('PEDIDO_CORRIGIDO',JSON.stringify(await pedidosPorSerie(a.pool,1,'20855','S2726B22211383')));
 const {precosSeminovos}=await import('../apps/backend/dist/modulos/logistica/precificacaoSeminovos.js');console.log('PRECOS_PORTAL',JSON.stringify(await precosSeminovos(a.pool,1,'20855')));
}catch(e){console.error(JSON.stringify({mensagem:e.message,linha:e.lineNumber,numero:e.number,erros:e.precedingErrors?.map(x=>({mensagem:x.message,linha:x.lineNumber}))}));process.exitCode=1;}finally{if(a)await a.pool.close();await banco.end();}

