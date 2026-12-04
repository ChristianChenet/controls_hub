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
 const {precosSeminovos}=await import('../apps/backend/dist/modulos/logistica/precificacaoSeminovos.js');console.log('PRECOS_VALIDADOS',JSON.stringify(await precosSeminovos(a.pool,1,'39508')));
 const {pedidosPorSerie}=await import('../apps/backend/dist/modulos/logistica/pedidosSeminovos.js');console.log('PEDIDOS_POR_SERIE',JSON.stringify(await pedidosPorSerie(a.pool,1,'39508','S2026B21636923')));
}catch(e){console.error(e.message);process.exitCode=1;}finally{if(a)await a.pool.close();await banco.end();}
