import {readFile,writeFile} from 'node:fs/promises';
import {randomUUID,randomInt} from 'node:crypto';
import assert from 'node:assert/strict';
for(const l of (await readFile(new URL('../.env',import.meta.url),'utf8')).split(/\r?\n/)){const m=l.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);if(m&&!process.env[m[1]])process.env[m[1]]=m[2].trim().replace(/^['"]|['"]$/g,'');}
process.env.BANCO_URL??=process.env.DATABASE_URL;
const {banco}=await import('../apps/backend/dist/banco/conexao.js'),{default:sql}=await import('../node_modules/mssql/index.js');
const {abrirDecisIdentificacao,produtoDecis,codigoDecis,pesquisarProdutosIdentificacao,gravarCodigosDecis,dadosVinculo}=await import('../apps/backend/dist/modulos/logistica/identificacaoDecis.js');
const {buscarMovimentoIdentificacao,completarMovimentoIdentificacao}=await import('../apps/backend/dist/modulos/logistica/movimentacaoIdentificacao.js');
let a;try{
 const epc='079992900000000000028404',serie='';
 const hub=(await banco.query('SELECT id,empresa_id,epc,numero_serie,ean,codigo_produto,status,erro,retorno_decis,integrado_em,alterado_em FROM logistica_identificacoes_wms WHERE epc=$1',[epc])).rows;
 console.log('HUB',JSON.stringify(hub)); console.log('JOBS',JSON.stringify((await banco.query('SELECT rotina,ativo,intervalo_minutos,ultimo_inicio,ultimo_fim,ultimo_status,ultimo_erro,ultimo_resumo FROM logistica_jobs_wms WHERE empresa_id=1')).rows));console.log('RETRATO',JSON.stringify((await banco.query('SELECT filial,codigo,numero_serie,epc,ativo,atualizado_em FROM logistica_conferencia_decis WHERE empresa_id=1 AND (epc=$1 OR (codigo=$2 AND numero_serie=$3))',[epc,'39511','S1626B21467141'])).rows));
 const empresa=Number(hub[0]?.empresa_id??1);a=await abrirDecisIdentificacao(empresa);  console.log('INSTRUCOES5',JSON.stringify((await a.pool.request().query("SELECT INSTRUCAO,ENTRADA_SAIDA FROM dbo.VDINSTRUCAO WHERE EMPRESA=1 AND INSTRUCAO IN (52,12915)")).recordset));
 console.log('ESTOQUEFINAIS4',JSON.stringify((await banco.query("SELECT filial,codigo,numero_serie,epc,quantidade,ativo,atualizado_em FROM logistica_conferencia_decis WHERE empresa_id=1 AND epc IN ('079992900000000000039364','079992900000000000038794','079992900000000000005044','079992900000000000035594') ORDER BY epc,filial")).rows));
 console.log('ESTOQUE39511',JSON.stringify((await banco.query("SELECT filial,numero_serie,epc,quantidade,ativo FROM logistica_conferencia_decis WHERE empresa_id=1 AND codigo='39511' AND (numero_serie ILIKE '%1626%' OR epc LIKE '%2840%') LIMIT 30")).rows));
 console.log('DOCSERIE5',JSON.stringify((await a.pool.request().query("SELECT c.EMPRESA,c.FILIAL,c.FilialEstoque,c.ORCAMENTO,c.SITUACAO,c.INSTRUCAO,i.ITEM,i.NO_SERIE,i.QUANTIDADE FROM dbo.VDORCAMENTOI i JOIN dbo.VDORCAMENTOC c ON c.EMPRESA=i.EMPRESA AND c.FILIAL=i.FILIAL AND c.ORCAMENTO=i.ORCAMENTO WHERE i.ITEM=39511 AND i.NO_SERIE LIKE '%1626B21467141%'")).recordset));
 console.log('BARFINAL4',JSON.stringify((await a.pool.request().query("SELECT TOP(10) ITEM,CODIGOBARRAS,FlagTipo,DataHoraInclusao,DataHoraAlteracao FROM dbo.CECODIGOBARRAS WHERE FlagTipo=6 AND CODIGOBARRAS LIKE '%4' AND (DataHoraAlteracao>=CONVERT(date,GETDATE()) OR DataHoraInclusao>=CONVERT(date,GETDATE())) ORDER BY COALESCE(DataHoraAlteracao,DataHoraInclusao) DESC")).recordset));
 console.log('FINAIS4',JSON.stringify((await a.pool.request().query("SELECT TOP(10) Item,NumeroSerie,EPC,Sequencia,DataHoraAlteracao,DataHoraInclusao FROM dbo.CEMovimentacaoCelula WHERE EPC LIKE '%4' AND (DataHoraAlteracao>=CONVERT(date,GETDATE()) OR DataHoraInclusao>=CONVERT(date,GETDATE())) ORDER BY COALESCE(DataHoraAlteracao,DataHoraInclusao) DESC")).recordset));console.log('CODIGOS',JSON.stringify((await a.pool.request().input('empresa',sql.Int,a.empresa).input('epc',sql.VarChar(100),epc).input('serie',sql.VarChar(100),serie).query('SELECT EMPRESA,ITEM,CODIGOBARRAS,FlagTipo,DataHoraInclusao,DataHoraAlteracao FROM dbo.CECODIGOBARRAS WHERE EMPRESA=@empresa AND CODIGOBARRAS IN (@epc,@serie)')).recordset));
 console.log('MOVIMENTOS',JSON.stringify((await a.pool.request().input('epc',sql.VarChar(100),epc).input('serie',sql.VarChar(100),serie).query('SELECT TOP(30) Sequencia,Item,NumeroSerie,EPC,FlagSituacao,CodigoReduzido,QuantidadeEntrada,QuantidadeSaida,DataHoraInclusao,DataHoraAlteracao FROM dbo.CEMovimentacaoCelula WHERE EPC=@epc OR NumeroSerie=@serie ORDER BY Sequencia DESC')).recordset));
}catch(e){console.error(e.message);process.exitCode=1;}finally{if(a)await a.pool.close();await banco.end();}





