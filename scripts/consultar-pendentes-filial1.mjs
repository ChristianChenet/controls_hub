import {readFile} from 'node:fs/promises';
import sql from 'mssql';
for(const linha of (await readFile(new URL('../.env',import.meta.url),'utf8')).split(/\r?\n/)){
 const m=linha.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
 if(m&&!process.env[m[1]])process.env[m[1]]=m[2].trim().replace(/^['"]|['"]$/g,'');
}
process.env.BANCO_URL??=process.env.DATABASE_URL;
const {banco}=await import('../apps/backend/dist/banco/conexao.js');
const {abrirDecisIdentificacao}=await import('../apps/backend/dist/modulos/logistica/identificacaoDecis.js');
let decis;
try{
 decis=await abrirDecisIdentificacao(1);
 const req=()=>decis.pool.request().input('empresa',sql.Int,decis.empresa);
 const notas=(await req().query(`
  SELECT TOP (100) n.NOTA_FISCAL numero,RTRIM(n.SERIE) serie,n.PESSOA pessoa,n.FILIAL filial,
    RTRIM(n.NOMEPESSOA) fornecedor,n.ROMANEIO origem,CONVERT(varchar(10),n.DATA_EMISSAO,23) emissao,c.INSTRUCAO instrucao
  FROM dbo.VDNOTAC n JOIN dbo.VDORCAMENTOC c ON c.EMPRESA=n.EMPRESA AND c.FILIAL=n.FILIAL AND c.ORCAMENTO=n.ROMANEIO
  WHERE n.EMPRESA=@empresa AND n.ENTRADA_SAIDA='E' AND ISNULL(n.FLAG_CANCELADO,'N')='N'
    AND n.DataHoraConferencia IS NULL AND n.DATA_MOVIMENTACAO>=DATEADD(day,-365,GETDATE())
    AND COALESCE(NULLIF(c.FilialEstoque,0),NULLIF(n.FilialEstoque,0),n.FILIAL)=1
    AND c.INSTRUCAO<>52 AND c.SITUACAO='E' AND c.STATUS_ESTOQUE='E'
  ORDER BY n.DATA_MOVIMENTACAO DESC,n.NOTA_FISCAL DESC;
 `)).recordset;
 console.log('CANDIDATAS',notas.length,JSON.stringify(notas.slice(0,3)));
 const conferencias=(await banco.query(`
  SELECT numero,fornecedor,serie,status,filial FROM logistica_entradas_compras
   WHERE empresa_id=1 AND conexao_id=$1 AND empresa_decis=$2 AND numero=ANY($3::bigint[])
 `,[decis.conexao,decis.empresa,notas.map(n=>n.numero)])).rows;
 const resultado=[];
 for(const n of notas){
  if(conferencias.some(c=>Number(c.numero)===n.numero&&c.fornecedor===n.pessoa&&c.serie===n.serie&&c.filial===n.filial))continue;
  const r=await req().input('nota',sql.Int,n.numero).input('serie',sql.VarChar(12),n.serie).input('filialNota',sql.Int,n.filial)
   .input('pessoa',sql.Int,n.pessoa).input('origem',sql.VarChar(10),String(n.origem))
   .input('emissao',sql.VarChar(10),n.emissao).query(`
    WITH itens AS (
      SELECT i.ITEM,SUM(i.QUANTIDADE) quantidade,MAX(CASE WHEN p.ComposicaoVolume=2 THEN 2 ELSE 1 END) fator
      FROM dbo.VDNOTAI i JOIN dbo.CEITEM p ON p.EMPRESA=i.EMPRESA AND p.ITEM=i.ITEM
      WHERE i.EMPRESA=@empresa AND i.FILIAL=@filialNota AND i.PESSOA=@pessoa AND i.NOTA_FISCAL=@nota
        AND i.SERIE=@serie AND i.ENTRADA_SAIDA='E' GROUP BY i.ITEM
    )
    SELECT COUNT(*) produtos,SUM(i.quantidade) unidades,SUM(i.quantidade*i.fator) volumes,
     SUM(CASE WHEN i.quantidade>0 AND i.quantidade*i.fator=FLOOR(i.quantidade*i.fator)
      AND ABS(ISNULL(m.quantidade,0)-i.quantidade)<0.000001 AND ISNULL(s.QTDE_SALDO,0)>=i.quantidade
      AND ce.existe=1
      THEN 0 ELSE 1 END) divergentes
    FROM itens i LEFT JOIN dbo.CEMOVQTDEITEM s ON s.EMPRESA=@empresa AND s.FILIAL=1 AND s.ITEM=i.ITEM AND s.TIPO_QTDE=8
    OUTER APPLY (SELECT TOP(1) 1 existe FROM dbo.CEESTOQUE e WHERE e.EMPRESA=@empresa AND e.FILIAL=1 AND e.ITEM=i.ITEM) ce
    OUTER APPLY (
      SELECT SUM(m.QTDE_MOVIMENTO*CASE h.ENTRADA_SAIDA WHEN 'E' THEN 1 ELSE -1 END) quantidade
      FROM dbo.CEMOVQTDE m JOIN dbo.CEHISTQTDE h ON h.EMPRESA=m.EMPRESA AND h.HIST_QTDE=m.HIST_QTDE
      WHERE m.EMPRESA=@empresa AND m.FILIAL=1 AND m.ITEM=i.ITEM AND m.TIPO_QTDE=8 AND m.DOCUMENTO=@origem
    ) m OPTION(RECOMPILE);
    SELECT TOP(1) c.ORCAMENTO
     FROM dbo.VDORCAMENTOC c JOIN dbo.VDORCAMENTOOBS o ON o.EMPRESA=c.EMPRESA AND o.FILIAL=c.FILIAL AND o.ORCAMENTO=c.ORCAMENTO
     CROSS APPLY (SELECT CONVERT(nvarchar(max),o.OBSERVACAO) obs) a
     WHERE c.EMPRESA=@empresa AND c.FILIAL=1 AND c.PESSOA=@pessoa AND c.INSTRUCAO=52
      AND c.STATUS_ESTOQUE='E' AND c.SITUACAO='E' AND c.DATA_ORCAMENTO>=CONVERT(date,@emissao,23)
      AND a.obs LIKE N'%Notas Fiscais:%'
      AND CHARINDEX(N' '+CONVERT(nvarchar(12),@nota)+N' ',
        REPLACE(REPLACE(REPLACE(REPLACE(a.obs,N'.',N''),N':',N' '),CHAR(13),N' '),CHAR(10),N' ')+N' ')>0
     OPTION(RECOMPILE);
    SELECT TOP(1) Romaneio FROM dbo.CSH_EntradaCompras
     WHERE Empresa=@empresa AND Filial=@filialNota AND Fornecedor=@pessoa AND Nota=@nota AND Serie=@serie;
   `);
  if(r.recordset[0]?.produtos&&r.recordset[0].divergentes===0&&!r.recordsets[1].length&&!r.recordsets[2].length){
   resultado.push({...n,...r.recordset[0]});
   console.log('PENDENTE',JSON.stringify(resultado.at(-1)));
   if(resultado.length>=5)break;
  }else console.log('SEM_VALIDACAO',JSON.stringify({...n,...r.recordset[0],baixaDecis:r.recordsets[1][0],entradaHub:r.recordsets[2][0]}));
 }
 console.log('CONCLUIDO',resultado.length);
}finally{if(decis)await decis.pool.close();await banco.end();}
