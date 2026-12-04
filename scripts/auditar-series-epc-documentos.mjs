import {readFile, writeFile} from 'node:fs/promises';
import sql from 'mssql';
for(const linha of (await readFile(new URL('../.env',import.meta.url),'utf8')).split(/\r?\n/)){
  const m=linha.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
  if(m&&!process.env[m[1]])process.env[m[1]]=m[2].trim().replace(/^['"]|['"]$/g,'');
}
process.env.BANCO_URL??=process.env.DATABASE_URL;
const {banco}=await import('../apps/backend/dist/banco/conexao.js');
const {abrirDecisIdentificacao}=await import('../apps/backend/dist/modulos/logistica/identificacaoDecis.js');
const {saldosUnidadeSeminovos}=await import('../apps/backend/dist/modulos/logistica/saldoUnidadeSeminovos.js');
let a;
try {
 const audit=JSON.parse(await readFile(new URL('../logs/auditoria-series-lojas.json',import.meta.url),'utf8'));
 const filtro=audit.divergencias.filter(x=>x.locais_positivos>1&&Number(x.maior_saldo)<=1&&x.locais.some(l=>l.saldo>0&&l.epc))
  .map(x=>({item:Number(x.codigo),serie:x.serie}));
 filtro.push({item:34764,serie:'02YJPXDX800246'});
 a=await abrirDecisIdentificacao(1);
 const lotes=[];
 for(let i=0;i<filtro.length;i+=15){
  const req=a.pool.request().input('empresa',sql.Int,a.empresa);
  const lote=filtro.slice(i,i+15);
  for(const [pos,x] of lote.entries())req.input('item'+pos,sql.Int,x.item).input('serie'+pos,sql.VarChar(100),x.serie);
  const valores=lote.map((_,pos)=>`(@item${pos},@serie${pos})`).join(',');
  const grupos=(await req.query(`
   CREATE TABLE #Alvo(item INT,serie VARCHAR(100) COLLATE DATABASE_DEFAULT);
   INSERT INTO #Alvo(item,serie) VALUES${valores};
   CREATE UNIQUE CLUSTERED INDEX IX_Alvo ON #Alvo(item,serie);
   SELECT a.item,a.serie,m.Sequencia,m.EPC,m.FlagSituacao,m.QuantidadeEntrada,m.QuantidadeSaida,m.Documento,
          c.Descricao,arm.Filial,m.DataHoraInclusao,m.DataHoraAlteracao
   FROM #Alvo a JOIN dbo.CEMovimentacaoCelula m ON m.Item=a.item AND m.NumeroSerie=a.serie
   LEFT JOIN dbo.CECelula c ON c.CodigoReduzido=m.CodigoReduzido
   LEFT JOIN dbo.CEArmazem arm ON arm.Armazem=c.Armazem
   ORDER BY a.item,a.serie,m.Sequencia;
   ;WITH linhas AS(
     SELECT a.item,a.serie,i.EMPRESA,i.FILIAL,i.ORCAMENTO,i.SEQUENCIA,i.QUANTIDADE
     FROM #Alvo a JOIN dbo.VDORCAMENTOI i ON i.EMPRESA=@empresa AND i.ITEM=a.item AND i.NO_SERIE=a.serie
     UNION ALL
     SELECT a.item,a.serie,i.EMPRESA,i.FILIAL,i.ORCAMENTO,i.SEQUENCIA,n.Quantidade
     FROM #Alvo a JOIN dbo.VDOrcamentoINumeroSerie n ON n.Empresa=@empresa AND n.Item=a.item AND n.NumeroSerie=a.serie
     JOIN dbo.VDORCAMENTOI i ON i.EMPRESA=n.Empresa AND i.FILIAL=n.Filial AND i.ORCAMENTO=n.Orcamento AND i.ITEM=n.Item AND i.SEQUENCIA=n.Sequencia
     WHERE ISNULL(RTRIM(i.NO_SERIE),'')<>a.serie
   )
   SELECT a.item,a.serie,c.FILIAL,c.FilialEstoque,c.ORCAMENTO,c.INSTRUCAO,v.DESCRICAO descricao,c.SITUACAO,c.STATUS_ESTOQUE,
          c.DATA_ORCAMENTO,a.QUANTIDADE,m.TIPO_QTDE,h.ENTRADA_SAIDA,m.QTDE_MOVIMENTO,m.HIST_QTDE
   FROM linhas a JOIN dbo.VDORCAMENTOC c ON c.EMPRESA=a.EMPRESA AND c.FILIAL=a.FILIAL AND c.ORCAMENTO=a.ORCAMENTO
   LEFT JOIN dbo.VDINSTRUCAO v ON v.EMPRESA=c.EMPRESA AND v.INSTRUCAO=c.INSTRUCAO
   LEFT JOIN dbo.CEMOVQTDE m ON m.EMPRESA=c.EMPRESA AND m.ITEM=a.item AND m.FILIAL=ISNULL(c.FilialEstoque,c.FILIAL) AND m.DOCUMENTO=CONVERT(VARCHAR(10),c.ORCAMENTO)
   LEFT JOIN dbo.CEHISTQTDE h ON h.EMPRESA=m.EMPRESA AND h.HIST_QTDE=m.HIST_QTDE
   WHERE ISNULL(c.SITUACAO,'')<>'C' AND ISNULL(c.INSTRUCAO,0)<>10800
   ORDER BY a.item,a.serie,c.DATA_ORCAMENTO,c.ORCAMENTO,m.TIPO_QTDE;
  `)).recordsets;
  lotes.push(grupos);
  console.log('LOTE',i,grupos.map(x=>x.length));
 }
 await writeFile(new URL('../logs/auditoria-series-epc-documentos.json',import.meta.url),JSON.stringify({filtro,lotes},null,2));
 console.log('DOCUMENTOS_CONCLUIDOS',filtro.length);
} finally {if(a)await a.pool.close();await banco.end();}
