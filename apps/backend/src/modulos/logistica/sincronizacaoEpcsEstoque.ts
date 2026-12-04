import sql from 'mssql';
import type {FastifyInstance} from 'fastify';
import type {PoolClient} from 'pg';
import {banco} from '../../banco/conexao.js';
import {abrirDecisIdentificacao} from './identificacaoDecis.js';

type MovimentoEpc={codigo:string;numero_serie:string;epc:string;filial:string|null;situacao:number|null;sequencia:number;incluido:string};
// Use the same precedence as the stock SQL: branch, active status, inclusion, sequence.
// This refresh changes identification only. Documentary balances and addresses remain authoritative.
export async function aplicarEpcsEstoque(c:PoolClient,empresa:number,empresaDecis:number,movimentos:MovimentoEpc[]){
 if(!movimentos.length)return 0;
 if(movimentos.length>=50001)throw new Error('Atualização rápida excedeu o limite; a integração completa continuará conciliando o estoque.');
 const r=await c.query(`WITH fonte AS(SELECT * FROM jsonb_to_recordset($3::jsonb)
 AS x(codigo text,numero_serie text,epc text,filial text,situacao integer,sequencia bigint,incluido timestamp)),
 alvos AS(SELECT DISTINCT ON(d.filial,d.codigo,d.numero_serie) d.filial,d.codigo,d.numero_serie,f.epc
 FROM logistica_conferencia_decis d JOIN fonte f ON f.codigo=d.codigo AND f.numero_serie=d.numero_serie
 WHERE d.empresa_id=$1 AND d.empresa_decis=$2 AND d.ativo AND d.tipo='SERIE'
 ORDER BY d.filial,d.codigo,d.numero_serie,CASE WHEN f.filial=d.filial THEN 0 ELSE 1 END,
 CASE WHEN f.situacao=1 THEN 0 ELSE 1 END,f.incluido DESC NULLS LAST,f.sequencia DESC)
 UPDATE logistica_conferencia_decis d SET epc=COALESCE(a.epc,''),atualizado_em=NOW()
 FROM alvos a WHERE d.empresa_id=$1 AND d.empresa_decis=$2 AND d.ativo AND d.tipo='SERIE'
 AND (d.filial,d.codigo,d.numero_serie)=(a.filial,a.codigo,a.numero_serie)
 AND d.epc IS DISTINCT FROM COALESCE(a.epc,'')`,[empresa,empresaDecis,JSON.stringify(movimentos)]);
 return r.rowCount??0;
}
export async function sincronizarEpcsEstoque(empresa:number,alvo?:{codigo:string;serie:string}){
 const c=await banco.connect();let a:Awaited<ReturnType<typeof abrirDecisIdentificacao>>|undefined,lock=false;
 try{
  lock=(await c.query('SELECT pg_try_advisory_lock(hashtextextended($1,0)) AS ok',[`wms:epcs:${empresa}`])).rows[0].ok;
  if(!lock)return {status:'EM_ANDAMENTO',atualizados:0};
  a=await abrirDecisIdentificacao(empresa);
  const r=await a.pool.request().input('empresa',sql.Int,a.empresa).input('item',sql.Int,alvo?Number(alvo.codigo):null).input('serie',sql.VarChar(100),alvo?.serie??null).query(`
  SET NOCOUNT ON;
  WITH alteradas AS(SELECT DISTINCT m.Item,LTRIM(RTRIM(m.NumeroSerie)) AS NumeroSerie
   FROM dbo.CEMovimentacaoCelula m
   WHERE NULLIF(LTRIM(RTRIM(m.NumeroSerie)),'') IS NOT NULL
   AND ((@item IS NOT NULL AND m.Item=@item AND m.NumeroSerie=@serie)
    OR (@item IS NULL AND (m.DataHoraAlteracao>=DATEADD(MINUTE,-10,GETDATE()) OR m.DataHoraInclusao>=DATEADD(MINUTE,-10,GETDATE()))))
   AND EXISTS(SELECT 1 FROM dbo.CEITEM i WHERE i.EMPRESA=@empresa AND i.ITEM=m.Item)
   UNION SELECT b.ITEM,LTRIM(RTRIM(b.CODIGOBARRAS)) FROM dbo.CECODIGOBARRAS b
   WHERE b.EMPRESA=@empresa AND b.FlagTipo=3
   AND ((@item IS NOT NULL AND b.ITEM=@item AND b.CODIGOBARRAS=@serie)
    OR (@item IS NULL AND (b.DataHoraAlteracao>=DATEADD(MINUTE,-10,GETDATE()) OR b.DataHoraInclusao>=DATEADD(MINUTE,-10,GETDATE())))))
  , fonte AS(SELECT CONVERT(VARCHAR(80),m.Item) AS codigo,LTRIM(RTRIM(m.NumeroSerie)) AS numero_serie,
   COALESCE(NULLIF(LTRIM(RTRIM(b.REFERENCIA)),''),LTRIM(RTRIM(COALESCE(m.EPC,'')))) AS epc,CONVERT(VARCHAR(30),a.Filial) AS filial,
   m.FlagSituacao AS situacao,m.Sequencia AS sequencia,CONVERT(VARCHAR(23),m.DataHoraInclusao,126) AS incluido
  FROM alteradas x JOIN dbo.CEMovimentacaoCelula m ON m.Item=x.Item AND LTRIM(RTRIM(m.NumeroSerie))=x.NumeroSerie
  LEFT JOIN dbo.CECelula cel ON cel.CodigoReduzido=m.CodigoReduzido
  LEFT JOIN dbo.CEArmazem a ON a.Armazem=cel.Armazem
  LEFT JOIN dbo.CECODIGOBARRAS b ON b.EMPRESA=@empresa AND b.ITEM=m.Item AND b.FlagTipo=3 AND b.CODIGOBARRAS=x.NumeroSerie
  UNION ALL
  SELECT CONVERT(VARCHAR(80),b.ITEM),LTRIM(RTRIM(b.CODIGOBARRAS)),LTRIM(RTRIM(COALESCE(b.REFERENCIA,''))),NULL,1,0,CONVERT(VARCHAR(23),b.DataHoraInclusao,126)
  FROM alteradas x JOIN dbo.CECODIGOBARRAS b ON b.EMPRESA=@empresa AND b.ITEM=x.Item AND b.FlagTipo=3 AND b.CODIGOBARRAS=x.NumeroSerie
  WHERE NOT EXISTS(SELECT 1 FROM dbo.CEMovimentacaoCelula m WHERE m.Item=x.Item AND LTRIM(RTRIM(m.NumeroSerie))=x.NumeroSerie)) SELECT TOP(50001) * FROM fonte;`);
  await c.query('BEGIN');
  await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[`wms:${empresa}`]);
  const atualizados=await aplicarEpcsEstoque(c,empresa,a.empresa,r.recordset);
  await c.query('COMMIT');return {status:'SUCESSO',atualizados};
 }catch(e){await c.query('ROLLBACK').catch(()=>{});throw e;}
 finally{if(a)await a.pool.close().catch(()=>{});if(lock)await c.query('SELECT pg_advisory_unlock(hashtextextended($1,0))',[`wms:epcs:${empresa}`]);c.release();}
}
export function iniciarSincronizacaoEpcs(app:FastifyInstance){
 let executando=false;
 const executar=async()=>{if(executando)return;executando=true;try{
  const empresas=(await banco.query("SELECT empresa_id FROM logistica_jobs_wms WHERE rotina='CONFERENCIA' AND ativo")).rows;
  for(const e of empresas)try{await sincronizarEpcsEstoque(Number(e.empresa_id));}catch{app.log.warn({empresa_id:e.empresa_id},'Atualização rápida de EPC indisponível; a integração completa permanece ativa.');}
 }catch{app.log.warn('Não foi possível iniciar a atualização rápida de EPC.');}finally{executando=false;}};
 const timer=setInterval(()=>void executar(),30000);timer.unref();void executar();
 app.addHook('onClose',async()=>clearInterval(timer));
}
