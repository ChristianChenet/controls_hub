import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import sql from 'mssql';

for(const linha of (await readFile(new URL('../.env',import.meta.url),'utf8')).split(/\r?\n/)){
 const m=linha.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
 if(m&&!process.env[m[1]])process.env[m[1]]=m[2].trim().replace(/^['"]|['"]$/g,'');
}
process.env.BANCO_URL??=process.env.DATABASE_URL;
const {banco}=await import('../apps/backend/dist/banco/conexao.js');
const {abrirDecisIdentificacao}=await import('../apps/backend/dist/modulos/logistica/identificacaoDecis.js');
const empresa=1;
let decis;
try{
 decis=await abrirDecisIdentificacao(empresa);
 const req=()=>decis.pool.request().input('empresa',sql.Int,decis.empresa);
 const diretas=(await req().query(`
  SELECT n.FILIAL filial,n.PESSOA fornecedor,n.NOTA_FISCAL numero,RTRIM(n.SERIE) serie,
    CASE WHEN h.Romaneio IS NOT NULL THEN h.Romaneio
         WHEN c.INSTRUCAO=52 AND c.SITUACAO='E' AND c.STATUS_ESTOQUE='E' THEN c.ORCAMENTO END AS romaneio,
    CONVERT(varchar(10),COALESCE(h.DataHora,n.DataHoraConferencia,c.DATA_ESTOQUE),23) recebido_em,
    CASE WHEN h.Romaneio IS NOT NULL THEN 'HUB'
         WHEN c.INSTRUCAO=52 AND c.SITUACAO='E' AND c.STATUS_ESTOQUE='E' THEN 'ROMANEIO_FISCAL'
         ELSE 'NOTA_CONFERIDA' END origem
   FROM dbo.VDNOTAC n
   LEFT JOIN dbo.CSH_EntradaCompras h ON h.Empresa=n.EMPRESA AND h.Filial=n.FILIAL AND h.Fornecedor=n.PESSOA
     AND h.Nota=n.NOTA_FISCAL AND h.Serie=n.SERIE
   LEFT JOIN dbo.VDORCAMENTOC c ON c.EMPRESA=n.EMPRESA AND c.FILIAL=n.FILIAL AND c.ORCAMENTO=n.ROMANEIO
   WHERE n.EMPRESA=@empresa AND n.ENTRADA_SAIDA='E' AND ISNULL(n.FLAG_CANCELADO,'N')='N'
     AND n.FILIAL>0 AND n.PESSOA>0 AND n.NOTA_FISCAL>0 AND n.SERIE IS NOT NULL
     AND (n.DataHoraConferencia IS NOT NULL OR h.Romaneio IS NOT NULL OR (c.INSTRUCAO=52 AND c.SITUACAO='E' AND c.STATUS_ESTOQUE='E'));
 `)).recordset;
 console.log('FISCAIS_CONFERIDAS',diretas.length);
 const romaneios=(await req().query(`
   SELECT c.ORCAMENTO romaneio,COALESCE(NULLIF(c.FilialEstoque,0),c.FILIAL) filial,
     c.PESSOA fornecedor,CONVERT(varchar(10),COALESCE(c.DATA_ESTOQUE,c.DATA_ORCAMENTO),23) dia,
     CONVERT(nvarchar(max),o.OBSERVACAO) obs
    FROM dbo.VDORCAMENTOC c JOIN dbo.VDORCAMENTOOBS o
      ON o.EMPRESA=c.EMPRESA AND o.FILIAL=c.FILIAL AND o.ORCAMENTO=c.ORCAMENTO
    WHERE c.EMPRESA=@empresa AND c.INSTRUCAO=52 AND c.SITUACAO='E' AND c.STATUS_ESTOQUE='E'
      AND c.PESSOA>0 AND CONVERT(nvarchar(max),o.OBSERVACAO) LIKE N'%Notas Fiscais:%';
 `)).recordset;
 const referencias=[];
 for(const r of romaneios){
  if(!r.dia)continue;
  const numeros=new Set();
  for(const m of r.obs.matchAll(/Notas Fiscais:[ \t]*([\d. \t,;]+)/gi)){
   for(const texto of m[1].split(/[\s,;]+/)){
    const numero=Number(texto.replace(/\./g,''));
    if(Number.isInteger(numero)&&numero>0&&numero<=2147483647)numeros.add(numero);
   }
  }
  for(const numero of numeros)referencias.push({...r,numero});
 }
 console.log('REFERENCIAS_ROMANEIOS',referencias.length);
 const xml='<notas>'+referencias.map(r=>
   '<n numero="'+r.numero+'" fornecedor="'+r.fornecedor+'" filial="'+r.filial+'" romaneio="'+r.romaneio+'" dia="'+r.dia+'"/>',
 ).join('')+'</notas>';
 decis.pool.config.requestTimeout=90000;
 const legadas=(await req().input('dados',sql.NVarChar(sql.MAX),xml).query(`
   DECLARE @x xml=CONVERT(xml,@dados);
   SELECT x.n.value('@numero','int') numero,x.n.value('@fornecedor','int') fornecedor,
      x.n.value('@filial','int') destino,x.n.value('@romaneio','int') romaneio,x.n.value('@dia','date') dia
    INTO #referencias FROM @x.nodes('/notas/n') x(n);
   CREATE CLUSTERED INDEX ix_referencias ON #referencias(numero,fornecedor);
   WITH encontrados AS (
    SELECT n.FILIAL filial,n.PESSOA fornecedor,n.NOTA_FISCAL numero,RTRIM(n.SERIE) serie,
     r.romaneio,CONVERT(varchar(10),r.dia,23) recebido_em,
     COUNT(*) OVER(PARTITION BY r.romaneio,r.destino,r.numero) correspondencias
    FROM #referencias r JOIN dbo.VDNOTAC n ON n.EMPRESA=@empresa AND n.NOTA_FISCAL=r.numero AND n.PESSOA=r.fornecedor
    LEFT JOIN dbo.VDORCAMENTOC c ON c.EMPRESA=n.EMPRESA AND c.FILIAL=n.FILIAL AND c.ORCAMENTO=n.ROMANEIO
    WHERE n.ENTRADA_SAIDA='E' AND ISNULL(n.FLAG_CANCELADO,'N')='N' AND n.SERIE IS NOT NULL
     AND n.DATA_EMISSAO<DATEADD(day,1,r.dia)
     AND COALESCE(NULLIF(c.FilialEstoque,0),NULLIF(n.FilialEstoque,0),n.FILIAL)=r.destino
   )
   SELECT filial,fornecedor,numero,serie,romaneio,recebido_em,'ROMANEIO_LEGADO' origem
    FROM encontrados WHERE correspondencias=1 OPTION(RECOMPILE);
 `)).recordset;
 console.log('LEGADAS_IDENTIFICADAS',legadas.length);
 const rank={NOTA_CONFERIDA:0,ROMANEIO_LEGADO:1,ROMANEIO_FISCAL:2,HUB:3};
 const unicas=new Map();
 for(const n of [...legadas,...diretas]){
  const chave=[n.filial,n.fornecedor,n.numero,n.serie].join(':');
  const anterior=unicas.get(chave);
  if(!anterior||rank[n.origem]>rank[anterior.origem]
     ||(n.origem===anterior.origem&&(n.recebido_em??'')>(anterior.recebido_em??'')))unicas.set(chave,n);
 }
 assert.ok(unicas.size>0);
 const registros=[...unicas.values()];
 const c=await banco.connect();
 try{
  await c.query('BEGIN');
  await c.query(await readFile(new URL('../database/migrations/095_logistica_compras_recebidas_decis.sql',import.meta.url),'utf8'));
  for(let i=0;i<registros.length;i+=1000){
   await c.query(`
    INSERT INTO logistica_compras_recebidas_decis
     (empresa_id,conexao_id,empresa_decis,filial,fornecedor,numero,serie,romaneio,recebido_em,origem)
    SELECT $1,$2,$3,n.filial,n.fornecedor,n.numero,n.serie,n.romaneio,n.recebido_em,n.origem
     FROM jsonb_to_recordset($4::jsonb) AS n(filial int,fornecedor int,numero bigint,serie text,romaneio int,recebido_em date,origem text)
    ON CONFLICT (empresa_id,conexao_id,empresa_decis,filial,fornecedor,numero,serie)
     DO UPDATE SET romaneio=EXCLUDED.romaneio,recebido_em=EXCLUDED.recebido_em,origem=EXCLUDED.origem,importado_em=now();
   `,[empresa,decis.conexao,decis.empresa,JSON.stringify(registros.slice(i,i+1000))]);
  }
  const args=[empresa,decis.conexao,decis.empresa];
  const totais=(await c.query(`SELECT origem,COUNT(*)::int quantidade FROM logistica_compras_recebidas_decis
   WHERE empresa_id=$1 AND conexao_id=$2 AND empresa_decis=$3 GROUP BY origem ORDER BY origem;`,args)).rows;
  const exemplos=(await c.query(`SELECT numero,filial,romaneio,origem FROM logistica_compras_recebidas_decis
   WHERE empresa_id=$1 AND conexao_id=$2 AND empresa_decis=$3 AND filial=11
   AND fornecedor=19138 AND numero IN (793984,817667,823199) ORDER BY numero;`,args)).rows;
  assert.ok(exemplos.some(r=>Number(r.numero)===793984));
  assert.ok(exemplos.some(r=>Number(r.numero)===817667&&r.romaneio===1336647));
  await c.query('COMMIT');
  console.log('CARGA_RECEBIDAS_OK',JSON.stringify({totais,exemplos}));
 }catch(e){await c.query('ROLLBACK');throw e;}
 finally{c.release();}
}finally{if(decis)await decis.pool.close();await banco.end();}
