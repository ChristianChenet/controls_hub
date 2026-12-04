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
try{
  const r=await banco.query(`
    WITH saldos AS(
      SELECT empresa_id,empresa_decis,codigo,upper(trim(numero_serie)) serie,filial,estoque,SUM(s.quantidade)::numeric saldo,
             MAX(NULLIF(epc,'')) epc
      FROM logistica_conferencia_decis d
      CROSS JOIN LATERAL (VALUES ('FISICO',d.quantidade_fisico),('SEMI_NOVOS',d.quantidade_seminovos)) s(estoque,quantidade)
      WHERE d.ativo AND d.tipo='SERIE' AND NOT COALESCE(d.sem_serie,FALSE)
        AND NULLIF(trim(d.numero_serie),'') IS NOT NULL AND s.quantidade<>0
      GROUP BY empresa_id,empresa_decis,codigo,upper(trim(numero_serie)),filial,estoque
    ), divergencias AS(
      SELECT empresa_id,empresa_decis,codigo,serie,COUNT(*) FILTER(WHERE saldo>0)::int locais_positivos,
        COUNT(*) FILTER(WHERE saldo<0)::int locais_negativos,MAX(saldo)::numeric maior_saldo,
        jsonb_agg(jsonb_build_object('filial',filial,'estoque',estoque,'saldo',saldo,'epc',epc) ORDER BY filial,estoque) locais
      FROM saldos GROUP BY empresa_id,empresa_decis,codigo,serie
    )
    SELECT *,COUNT(*) OVER()::int total FROM divergencias
    WHERE locais_positivos>1 OR locais_negativos>0 OR maior_saldo>1
    ORDER BY empresa_id,empresa_decis,locais_positivos DESC,locais_negativos DESC,serie,codigo;`);
  const porSituacao={};
  for(const v of r.rows){
    const k=v.locais_positivos>1?'SALDO_EM_MAIS_DE_UM_LOCAL':v.locais_negativos>0?'SALDO_NEGATIVO':'MAIS_DE_UMA_UNIDADE';
    porSituacao[k]=(porSituacao[k]??0)+1;
  }
  const jobs=(await banco.query(`SELECT empresa_id,empresa_decis,ultimo_fim,ultimo_status,ultimo_resumo->>'sql_versao' versao
    FROM logistica_jobs_wms WHERE rotina='CONFERENCIA' ORDER BY empresa_id`)).rows;
  const filiais=(await banco.query(`SELECT empresa_id,empresa_decis,array_agg(DISTINCT filial ORDER BY filial) filiais
    FROM logistica_conferencia_decis WHERE ativo AND tipo='SERIE' GROUP BY empresa_id,empresa_decis`)).rows;
  const cross=(await banco.query(`SELECT COUNT(*)::int series_em_mais_de_um_produto FROM (
    SELECT empresa_id,empresa_decis,upper(trim(numero_serie)) serie
    FROM logistica_conferencia_decis WHERE ativo AND tipo='SERIE' AND NOT COALESCE(sem_serie,FALSE)
      AND NULLIF(trim(numero_serie),'') IS NOT NULL AND (quantidade_fisico>0 OR quantidade_seminovos>0)
    GROUP BY empresa_id,empresa_decis,upper(trim(numero_serie)) HAVING COUNT(DISTINCT codigo)>1) d`)).rows;
  console.log('RESUMO',JSON.stringify({total:r.rows.length,porSituacao,jobs,filiais,cross}));
  console.log('AMOSTRA',JSON.stringify(r.rows.slice(0,8)));
  a=await abrirDecisIdentificacao(1);
  const serie='02YJPXDX800246',item='34764',epc='079992900000000000026691';
  const saldo=await saldosUnidadeSeminovos(a.pool,a.empresa,item,epc,serie);
  const fonte=(await a.pool.request().input('empresa',sql.Int,a.empresa).input('item',sql.Int,Number(item))
    .input('serie',sql.VarChar(100),serie).input('epc',sql.VarChar(100),epc).query(`
    SELECT c.FILIAL,c.FilialEstoque,c.ORCAMENTO,c.SITUACAO,c.INSTRUCAO,c.DATA_ORCAMENTO,
      i.NO_SERIE,i.QUANTIDADE,i.TIPO_QTDE,m.FILIAL filial_mov,m.DOCUMENTO,m.TIPO_QTDE estoque,h.ENTRADA_SAIDA,m.QTDE_MOVIMENTO
    FROM dbo.VDORCAMENTOI i JOIN dbo.VDORCAMENTOC c ON c.EMPRESA=i.EMPRESA AND c.FILIAL=i.FILIAL AND c.ORCAMENTO=i.ORCAMENTO
    LEFT JOIN dbo.CEMOVQTDE m ON m.EMPRESA=c.EMPRESA AND m.FILIAL=ISNULL(c.FilialEstoque,c.FILIAL) AND m.ITEM=i.ITEM AND m.DOCUMENTO=CONVERT(VARCHAR(10),c.ORCAMENTO)
    LEFT JOIN dbo.CEHISTQTDE h ON h.EMPRESA=m.EMPRESA AND h.HIST_QTDE=m.HIST_QTDE
    WHERE i.EMPRESA=@empresa AND i.ITEM=@item AND ISNULL(c.INSTRUCAO,0)<>10800
      AND (LTRIM(RTRIM(i.NO_SERIE)) IN(@serie,@epc) OR EXISTS(SELECT 1 FROM dbo.VDOrcamentoINumeroSerie n
        WHERE n.Empresa=i.EMPRESA AND n.Filial=i.FILIAL AND n.Orcamento=i.ORCAMENTO AND n.Item=i.ITEM AND n.Sequencia=i.SEQUENCIA
          AND LTRIM(RTRIM(n.NumeroSerie)) IN(@serie,@epc))) ORDER BY c.DATA_ORCAMENTO,c.FILIAL,c.ORCAMENTO,m.TIPO_QTDE;
    SELECT FILIAL,TIPO_QTDE,QTDE_SALDO FROM dbo.CEMOVQTDEITEM WHERE EMPRESA=@empresa AND ITEM=@item AND TIPO_QTDE IN(1,9,11) ORDER BY FILIAL,TIPO_QTDE;
  `)).recordsets;
  console.log('SERIE',JSON.stringify({serie,item,saldo,documentos:fonte[0],agregado:fonte[1]}));
  await writeFile(new URL('../logs/auditoria-series-lojas.json',import.meta.url),JSON.stringify({jobs,filiais,porSituacao,divergencias:r.rows,serie:{serie,item,saldo,fonte}},null,2));
  console.log('AUDITORIA_CONCLUIDA');
}finally{if(a)await a.pool.close();await banco.end();}
