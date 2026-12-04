import sql from 'mssql';
import {ConflitoIdentificacao} from './errosIdentificacao.js';

/** Confirma a evidência nativa antes do commit e também ao retomar uma operação idempotente. */
export async function validarIntegridadeComprasDecis(t:sql.Transaction,empresa:number,
 nota:{numero:number;filial:number;fornecedor:number;serie:string;romaneio:number|null},
 volumes:{produto:number;numero_serie:string|null;epc:string;avariada?:boolean}[],
 retorno:{romaneio:number;filial:number}){
 const escapar=(s:string)=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');
 const xml='<l>'+volumes.map((v,i)=>`<i seq="${i+1}" item="${v.produto}" serie="${escapar((v.numero_serie||v.epc).trim().toUpperCase())}" epc="${escapar(v.epc)}" avariada="${v.avariada?1:0}"/>`).join('')+'</l>';
 const r=await new sql.Request(t).input('empresa',sql.Int,empresa).input('filial',sql.Int,retorno.filial)
  .input('romaneio',sql.Int,retorno.romaneio).input('origem',sql.Int,nota.romaneio)
  .input('notaFilial',sql.Int,nota.filial).input('fornecedor',sql.Int,nota.fornecedor)
  .input('nota',sql.Int,nota.numero).input('serieNF',sql.VarChar(12),nota.serie)
  .input('xml',sql.NVarChar(sql.MAX),xml).query(`SET NOCOUNT ON;
 DECLARE @x xml=CONVERT(xml,@xml);
 DECLARE @l TABLE(seq int,item int,serie varchar(100),epc varchar(100),avariada bit,q decimal(20,6));
 INSERT INTO @l SELECT N.value('@seq','int'),N.value('@item','int'),N.value('@serie','varchar(100)'),N.value('@epc','varchar(100)'),N.value('@avariada','bit'),CASE WHEN P.ComposicaoVolume=2 THEN 0.5 ELSE 1 END
 FROM @x.nodes('/l/i') X(N) JOIN dbo.CEITEM P ON P.EMPRESA=@empresa AND P.ITEM=N.value('@item','int');
 SELECT CASE WHEN (SELECT COUNT(*) FROM @l)<>(SELECT COUNT(*) FROM @x.nodes('/l/i') X(N)) THEN 1 ELSE 0 END AS produto_ausente,
 CASE WHEN NOT EXISTS(SELECT 1 FROM dbo.VDORCAMENTOC WITH(HOLDLOCK) WHERE EMPRESA=@empresa AND FILIAL=@filial AND ORCAMENTO=@romaneio AND INSTRUCAO=52 AND SITUACAO='E' AND STATUS_ESTOQUE='E') THEN 1 ELSE 0 END AS romaneio_invalido,
 (SELECT COUNT(*) FROM @l L WHERE NOT EXISTS(SELECT 1 FROM dbo.VDORCAMENTOI I WITH(HOLDLOCK) WHERE I.EMPRESA=@empresa AND I.FILIAL=@filial AND I.ORCAMENTO=@romaneio AND I.ITEM=L.item AND I.SEQUENCIA=L.seq AND ABS(I.QUANTIDADE-L.q)<0.000001 AND (L.avariada=1 OR UPPER(LTRIM(RTRIM(I.NO_SERIE)))=L.serie))) AS itens_ausentes,
 CASE WHEN (SELECT COUNT(*) FROM dbo.VDORCAMENTOI WITH(HOLDLOCK) WHERE EMPRESA=@empresa AND FILIAL=@filial AND ORCAMENTO=@romaneio)<>(SELECT COUNT(*) FROM @l) THEN 1 ELSE 0 END AS contagem_divergente,
 (SELECT COUNT(*) FROM @l L WHERE NOT EXISTS(SELECT 1 FROM dbo.CECODIGOBARRAS B WITH(HOLDLOCK) WHERE B.EMPRESA=@empresa AND B.ITEM=L.item AND B.CODIGOBARRAS=L.serie AND ((B.FlagTipo=3 AND LTRIM(RTRIM(B.REFERENCIA))=L.epc) OR (B.FlagTipo=6 AND L.serie=L.epc)))) AS identificacoes_ausentes,
 (SELECT COUNT(*) FROM (SELECT L.item,T.tipo,SUM(CASE WHEN T.tipo=8 THEN -L.q WHEN L.avariada=0 THEN L.q ELSE 0 END) q FROM @l L CROSS JOIN(SELECT 1 tipo UNION ALL SELECT 9 UNION ALL SELECT 8) T GROUP BY L.item,T.tipo) E OUTER APPLY(SELECT SUM(M.QTDE_MOVIMENTO*CASE H.ENTRADA_SAIDA WHEN 'E' THEN 1 ELSE -1 END) q FROM dbo.CEMOVQTDE M WITH(HOLDLOCK) JOIN dbo.CEHISTQTDE H ON H.EMPRESA=M.EMPRESA AND H.HIST_QTDE=M.HIST_QTDE WHERE M.EMPRESA=@empresa AND M.DOCUMENTO=CONVERT(varchar(10),@romaneio) AND M.ITEM=E.item AND M.TIPO_QTDE=E.tipo AND M.FILIAL=CASE WHEN E.tipo=8 THEN COALESCE((SELECT TOP(1) COALESCE(NULLIF(FilialEstoque,0),FILIAL) FROM dbo.VDORCAMENTOC WHERE EMPRESA=@empresa AND FILIAL=@notaFilial AND ORCAMENTO=@origem),@filial) ELSE @filial END) M WHERE ABS(ISNULL(M.q,0)-E.q)>0.000001) AS movimentos_divergentes OPTION(RECOMPILE,MAXDOP 1);
 `);
 const falhas=r.recordset[0];if(!falhas||Object.values(falhas).some(v=>Number(v)!==0))throw new ConflitoIdentificacao('Não foi possível confirmar todos os itens, séries/EPCs e movimentos desta entrada no Decis. Nenhum novo estoque foi lançado. Solicite a conciliação do romaneio '+retorno.romaneio+'.');
}
