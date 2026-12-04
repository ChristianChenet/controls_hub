import {readFile} from 'node:fs/promises';
for(const l of (await readFile(new URL('../.env',import.meta.url),'utf8')).split(/\r?\n/)){const m=l.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);if(m&&!process.env[m[1]])process.env[m[1]]=m[2].trim().replace(/^['"]|['"]$/g,'');}process.env.BANCO_URL??=process.env.DATABASE_URL;
const {banco}=await import('../apps/backend/dist/banco/conexao.js');
const {abrirDecisIdentificacao}=await import('../apps/backend/dist/modulos/logistica/identificacaoDecis.js');
let a;
try{
 const hub=(await banco.query("SELECT empresa_id,id,status,epc,numero_serie,codigo_produto,chave,empresa_decis,conexao_id,retorno_decis->>'acao' acao FROM logistica_seminovos ORDER BY id")).rows;
 console.log('HUB',JSON.stringify((await banco.query("SELECT id,retorno_decis->'movimentos'->0->>'delta' quantidade FROM logistica_seminovos WHERE empresa_id=1 AND id IN (4,5) ORDER BY id")).rows));
console.log('CONFERENCIA',JSON.stringify((await banco.query("SELECT filial,codigo,numero_serie,quantidade_seminovos,ativo FROM logistica_conferencia_decis WHERE empresa_id=1 AND codigo='39186' AND numero_serie IN ('ASKA12CPBBB007539','AOKA12CPBBB008051') ORDER BY filial,numero_serie")).rows));
console.log('JOB',JSON.stringify((await banco.query("SELECT ultimo_status,ultimo_inicio,ultimo_fim,ultimo_erro FROM logistica_jobs_wms WHERE empresa_id=1 AND rotina='CONFERENCIA'")).rows));
 for(const r of new Map(hub.map(r=>[r.empresa_id+':'+r.conexao_id+':'+r.empresa_decis,r])).values()){
 a=await abrirDecisIdentificacao(Number(r.empresa_id),{conexao_id:Number(r.conexao_id),empresa_decis:Number(r.empresa_decis)});
 const q=await a.pool.request().input('empresa',a.empresa).query(`
 SELECT t.Id,t.Chave,t.EPC,t.NumeroSerie,t.Item,i.ComposicaoVolume,t.FilialDestino,t.Documento,t.Resultado FROM dbo.CSH_WmsTriagens t JOIN dbo.CEITEM i ON i.EMPRESA=t.Empresa AND i.ITEM=t.Item WHERE t.Empresa=@empresa AND i.ComposicaoVolume=2 ORDER BY t.Id;
 SELECT d.Chave,d.Filial,d.TipoQuantidade,d.Direcao,d.Orcamento,d.Instrucao,d.Item,i.QUANTIDADE,c.SITUACAO,m.QTDE_MOVIMENTO,m.QTDE_SALDO,m.DATA,m.SEQUENCIA,n.Quantidade qtdSerie,n.QuantidadeMovimentada FROM dbo.CSH_WmsDocumentos d JOIN dbo.CEITEM p ON p.EMPRESA=d.Empresa AND p.ITEM=d.Item AND p.ComposicaoVolume=2 LEFT JOIN dbo.VDORCAMENTOC c ON c.EMPRESA=d.Empresa AND c.FILIAL=d.Filial AND c.ORCAMENTO=d.Orcamento LEFT JOIN dbo.VDORCAMENTOI i ON i.EMPRESA=c.EMPRESA AND i.FILIAL=c.FILIAL AND i.ORCAMENTO=c.ORCAMENTO AND i.ITEM=d.Item LEFT JOIN dbo.VDOrcamentoINumeroSerie n ON n.Empresa=i.EMPRESA AND n.Filial=i.FILIAL AND n.Orcamento=i.ORCAMENTO AND n.Item=i.ITEM AND n.Sequencia=i.SEQUENCIA LEFT JOIN dbo.CEMOVQTDE m ON m.EMPRESA=d.Empresa AND m.FILIAL=d.Filial AND m.ITEM=d.Item AND m.TIPO_QTDE=d.TipoQuantidade AND m.DOCUMENTO=CONVERT(VARCHAR(10),d.Orcamento) WHERE d.Empresa=@empresa ORDER BY d.Orcamento,d.TipoQuantidade;
 SELECT c.FILIAL,c.ORCAMENTO,c.SITUACAO,c.INSTRUCAO,i.DESCRICAO instrucao,i.ENTRADA_SAIDA,d.ITEM,d.NO_SERIE,d.QUANTIDADE,n.NumeroSerie,n.Quantidade,q.OBSERVACAO,q.Comentario FROM dbo.VDORCAMENTOC c JOIN dbo.VDINSTRUCAO i ON i.EMPRESA=c.EMPRESA AND i.INSTRUCAO=c.INSTRUCAO JOIN dbo.VDORCAMENTOI d ON d.EMPRESA=c.EMPRESA AND d.FILIAL=c.FILIAL AND d.ORCAMENTO=c.ORCAMENTO LEFT JOIN dbo.VDOrcamentoINumeroSerie n ON n.EMPRESA=d.EMPRESA AND n.FILIAL=d.FILIAL AND n.ORCAMENTO=d.ORCAMENTO AND n.ITEM=d.ITEM AND n.SEQUENCIA=d.SEQUENCIA LEFT JOIN dbo.VDORCAMENTOOBS q ON q.EMPRESA=c.EMPRESA AND q.FILIAL=c.FILIAL AND q.ORCAMENTO=c.ORCAMENTO WHERE c.EMPRESA=@empresa AND c.ORCAMENTO=1332060;
SELECT EMPRESA,FILIAL,ITEM,TIPO_QTDE,DATA,SEQUENCIA,HIST_QTDE,QTDE_MOVIMENTO,QTDE_SALDO,DOCUMENTO FROM dbo.CEMOVQTDE WHERE EMPRESA=@empresa AND FILIAL=1 AND ITEM=39186 AND TIPO_QTDE=11 ORDER BY DATA,SEQUENCIA;
SELECT * FROM dbo.CEMOVQTDEITEM WHERE EMPRESA=@empresa AND FILIAL=1 AND ITEM=39186 AND TIPO_QTDE=11;
SELECT OBJECT_NAME(parent_id) tabela,name,is_disabled FROM sys.triggers WHERE parent_id=OBJECT_ID('dbo.CEMOVQTDEITEM');
SELECT OBJECT_NAME(object_id) tabela,name,TYPE_NAME(system_type_id) tipo,scale FROM sys.columns WHERE object_id IN(OBJECT_ID('dbo.CEMOVQTDE'),OBJECT_ID('dbo.CEMOVQTDEITEM'),OBJECT_ID('dbo.VDORCAMENTOI'),OBJECT_ID('dbo.VDOrcamentoINumeroSerie')) AND name IN('QUANTIDADE','QuantidadeMovimentada','QTDE_MOVIMENTO','QTDE_SALDO');
 `);console.log('DECIS',JSON.stringify(q.recordsets));await a.pool.close();a=null;
 }
}finally{if(a)await a.pool.close();await banco.end();}
