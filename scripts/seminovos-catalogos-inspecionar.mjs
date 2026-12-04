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
 console.log('BARRACOES',JSON.stringify((await a.pool.request().query('SELECT Armazem,Descricao,Filial,FlagSituacao FROM dbo.CEArmazem ORDER BY Filial,Armazem')).recordset));
 console.log('LOCAIS',JSON.stringify((await a.pool.request().input('empresa',sql.Int,a.empresa).query('SELECT TIPO_QTDE,DESCRICAO FROM dbo.CETIPOQTDE WHERE EMPRESA=@empresa ORDER BY TIPO_QTDE')).recordset));
 console.log('FILIAL_COLUNAS',JSON.stringify((await a.pool.request().query("SELECT name FROM sys.columns WHERE object_id=OBJECT_ID('dbo.CGFILIAL')")).recordset));
}catch(e){console.error(e.message);process.exitCode=1;}finally{if(a)await a.pool.close();await banco.end();}
