import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import sql from 'mssql';
for (const linha of (await readFile(new URL('../.env',import.meta.url),'utf8')).split(/\r?\n/)) {
  const m=linha.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
  if(m&&!process.env[m[1]])process.env[m[1]]=m[2].trim().replace(/^['"]|['"]$/g,'');
}
process.env.BANCO_URL??=process.env.DATABASE_URL;
const {banco}=await import('../apps/backend/dist/banco/conexao.js');
const {abrirDecisIdentificacao}=await import('../apps/backend/dist/modulos/logistica/identificacaoDecis.js');
const {saldosUnidadeSeminovos}=await import('../apps/backend/dist/modulos/logistica/saldoUnidadeSeminovos-revisao.js');
const {documentarSeminovos}=await import('../apps/backend/dist/modulos/logistica/documentoSeminovos.js');
const {obterSqlEstoque,salvarSqlEstoque}=await import('../apps/backend/dist/modulos/logistica/sqlEstoque.js');
const empresa=1, filial=1, item=34764, id=8, entrada=1336752;
const serie='02YJPXDX800246', epc='079992900000000000026691';
const aplicar=process.argv.includes('--aplicar');
const atualizarConsulta=process.argv.includes('--consulta');
const c=await banco.connect();
let a,t,lock=false,lockConferencia=false;
try {
  lock=(await c.query('SELECT pg_try_advisory_lock(hashtextextended($1,0)) ok',[`wms:triagem:${empresa}:${epc}`])).rows[0].ok;
  assert.ok(lock);
  for(let tentativa=0;tentativa<130&&!lockConferencia;tentativa++){
    lockConferencia=(await c.query('SELECT pg_try_advisory_lock(hashtextextended($1,0)) ok',[`wms:jobs:${empresa}`])).rows[0].ok;
    if(!lockConferencia)await new Promise(resolve=>setTimeout(resolve,1000));
  }
  assert.ok(lockConferencia,'A sincronização de estoque está em andamento.');
  const h=(await c.query("SELECT * FROM logistica_seminovos WHERE empresa_id=$1 AND id=$2 AND status='INTEGRADO'",[empresa,id])).rows[0];
  assert.ok(h && h.epc===epc && h.numero_serie===serie && Number(h.codigo_produto)===item && Number(h.destino.filial)===filial);
  assert.equal((await c.query('SELECT 1 FROM logistica_seminovos WHERE empresa_id=$1 AND epc=$2 AND id>$3',[empresa,epc,id])).rowCount,0,'Há apontamento posterior para esta série.');
  a=await abrirDecisIdentificacao(empresa,{conexao_id:Number(h.conexao_id),empresa_decis:Number(h.empresa_decis)});
  const fonte=await obterSqlEstoque(empresa);
  const filtro10800="AND ISNULL(c.INSTRUCAO,0)<>10800 ";
  const pontoInsercao="AND ISNULL(c.SITUACAO,'')<>'C' ";
  const totalPontos=fonte.consulta.split(pontoInsercao).length-1;
  const totalExclusoes=fonte.consulta.split(filtro10800).length-1;
  const consultaCompativel=totalPontos===2 && (totalExclusoes===0||totalExclusoes===2);
  const consulta=consultaCompativel&&totalExclusoes===0
    ? fonte.consulta.replaceAll(pontoInsercao,pontoInsercao+filtro10800) : fonte.consulta;
  console.log('CONSULTA_CONFIG',JSON.stringify({personalizada:fonte.personalizada,versao:fonte.versao,totalPontos,totalExclusoes,compativel:consultaCompativel}));
  t=new sql.Transaction(a.pool);
  await t.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
  const req=()=>new sql.Request(t).input('empresa',sql.Int,a.empresa).input('item',sql.Int,item).input('filial',sql.Int,filial)
    .input('epc',sql.VarChar(100),epc).input('serie',sql.VarChar(100),serie)
    .input('chave',sql.UniqueIdentifier,h.chave).input('entrada',sql.Int,entrada).input('usuario',sql.Int,h.codigo_usuario_decis);
  await req().query('SET XACT_ABORT ON; SET LOCK_TIMEOUT 10000; SELECT TOP (1) 1 AS bloqueio FROM dbo.CEMOVQTDE WITH(TABLOCKX,HOLDLOCK);');
  const spid=(await req().query('SELECT @@SPID spid')).recordset[0].spid;
  const diagnostico=setInterval(async()=>{
    try{
      const r=await a.pool.request().input('spid',sql.Int,spid).query(`
        SELECT r.blocking_session_id bloqueio,r.wait_type espera,r.wait_resource recurso,
           OBJECT_NAME(p.object_id) objeto
        FROM sys.dm_exec_requests r
        OUTER APPLY(SELECT TOP(1) object_id FROM sys.partitions
          WHERE hobt_id=TRY_CONVERT(bigint,PARSEName(REPLACE(SUBSTRING(r.wait_resource,5,CHARINDEX(' (',r.wait_resource+' (')-5),':','.'),1))) p
        WHERE r.session_id=@spid AND r.blocking_session_id<>0;
      `);
      if(r.recordset.length)console.log('BLOQUEIO',JSON.stringify(r.recordset));
    }catch{}
  },2000);
  diagnostico.unref();
  const gravado=(await req().query(`
    SELECT t.Resultado FROM dbo.CSH_WmsTriagens t JOIN dbo.CSH_WmsUnidades u ON u.Empresa=t.Empresa AND u.EPC=t.EPC AND u.UltimaOperacao=t.Chave
    WHERE t.Empresa=@empresa AND t.Chave=@chave AND t.Item=@item AND t.EPC=@epc AND t.NumeroSerie=@serie
      AND t.FilialDestino=@filial AND t.LocalDestino=11 AND u.Filial=@filial AND u.LocalEstoque=11 AND u.NumeroSerie=@serie
      AND t.Documento=CONVERT(VARCHAR(10),@entrada);
  `)).recordset;
  assert.equal(gravado.length,1);
  const original=JSON.parse(gravado[0].Resultado);
  const antes=await saldosUnidadeSeminovos(t,a.empresa,String(item),epc,serie);
  const saldo=(linhas,tipo)=>linhas.find(x=>x.filial===String(filial)&&x.tipo===tipo)?.quantidade??0;
  const agregado=async()=> (await req().query(`
    SELECT TIPO_QTDE tipo, QTDE_SALDO saldo, dbo.BUSCASALDO(@empresa,@filial,@item,TIPO_QTDE,GETDATE()) saldo_data
    FROM dbo.CEMOVQTDEITEM WHERE EMPRESA=@empresa AND FILIAL=@filial AND ITEM=@item AND TIPO_QTDE IN(1,9,11) ORDER BY tipo;
  `)).recordset;
  const agregadoAntes=await agregado();
  const documentoEntrada=await req().query(`
    SELECT m.FILIAL,m.TIPO_QTDE,m.QTDE_MOVIMENTO,m.QTDE_SALDO,m.DATA,m.SEQUENCIA
    FROM dbo.CSH_WmsDocumentos d JOIN dbo.CEMOVQTDE m
     ON m.EMPRESA=d.Empresa AND m.FILIAL=d.Filial AND m.ITEM=d.Item AND m.TIPO_QTDE=d.TipoQuantidade AND m.DOCUMENTO=CONVERT(VARCHAR(10),d.Orcamento)
    WHERE d.Empresa=@empresa AND d.Chave=@chave AND d.Orcamento=@entrada AND d.Item=@item AND d.EPC=@epc AND d.NumeroSerie=@serie AND d.Direcao='E' AND d.TipoQuantidade=11;
  `);
  assert.equal(documentoEntrada.recordset.length,1);
  assert.equal(documentoEntrada.recordset[0].QTDE_MOVIMENTO,1);
  assert.equal(saldo(antes,11),1);
  let retorno=original;
  if (original.acao==='INCLUSAO') {
    assert.equal(original.movimentos.length,1);
    assert.equal(saldo(antes,1),1);
    assert.equal(saldo(antes,9),1);
    assert.ok(/^HS\d{8}$/.test(original.documento_integracao));
    const movimentos=(await req().input('temporario',sql.VarChar(10),original.documento_integracao).query(`
      IF EXISTS(SELECT 1 FROM dbo.CSH_WmsDocumentos WHERE Empresa=@empresa AND Chave=@chave AND Direcao='S') THROW 51001,'A saída já está vinculada.',1;
      IF EXISTS(SELECT 1 FROM dbo.CEMOVQTDE WHERE EMPRESA=@empresa AND DOCUMENTO=@temporario) THROW 51001,'Documento temporário em uso.',1;
      DECLARE @dia DATETIME=CONVERT(DATE,GETDATE()), @idx INT=1, @tipo INT, @hist INT, @antes FLOAT, @depois FLOAT, @seq INT, @anterior FLOAT;
      DECLARE @mov TABLE(tipo INT, delta INT, filial INT, antes FLOAT, depois FLOAT);
      WHILE @idx<=2 BEGIN
        SET @tipo=CASE WHEN @idx=1 THEN 9 ELSE 1 END;
        SET @hist=CASE WHEN @tipo=9 THEN 277 ELSE 281 END;
        IF NOT EXISTS(SELECT 1 FROM dbo.CEHISTQTDE WHERE EMPRESA=@empresa AND HIST_QTDE=@hist AND ENTRADA_SAIDA='S') THROW 51001,'Histórico de saída inválido.',1;
        SET @antes=dbo.BUSCASALDO(@empresa,@filial,@item,@tipo,GETDATE());
        IF @antes IS NULL OR @antes<1 THROW 51001,'Estoque de origem insuficiente.',1;
        SELECT @seq=ISNULL(MAX(SEQUENCIA),0)+1 FROM dbo.CEMOVQTDE WHERE EMPRESA=@empresa AND FILIAL=@filial AND ITEM=@item AND TIPO_QTDE=@tipo AND DATA=@dia;
        SET @anterior=(SELECT TOP(1) QTDE_SALDO FROM dbo.CEMOVQTDE WHERE EMPRESA=@empresa AND FILIAL=@filial AND ITEM=@item AND TIPO_QTDE=@tipo AND DATA<=@dia ORDER BY DATA DESC,SEQUENCIA DESC);
        IF @anterior IS NULL OR ABS(@anterior-@antes)>0.000001 THROW 51001,'Saldo atual divergente do extrato.',1;
        INSERT INTO dbo.CEMOVQTDE(EMPRESA,FILIAL,ITEM,TIPO_QTDE,DATA,SEQUENCIA,HIST_QTDE,QTDE_MOVIMENTO,QTDE_SALDO,DATA_ALTERACAO,USUARIO_ALTERACAO,DOCUMENTO)
        VALUES(@empresa,@filial,@item,@tipo,@dia,@seq,@hist,1,@anterior-1,GETDATE(),@usuario,@temporario);
        SET @depois=dbo.BUSCASALDO(@empresa,@filial,@item,@tipo,GETDATE());
        IF @depois IS NULL OR ABS(@depois-@antes+1)>0.000001 THROW 51001,'A saída não baixou o saldo esperado.',1;
        INSERT INTO @mov VALUES(@tipo,-1,@filial,@antes,@depois);
        SET @idx=@idx+1;
      END;
      SELECT * FROM @mov ORDER BY tipo DESC;
    `)).recordset;
    console.log('DOCUMENTANDO',spid);
    const parcial=await documentarSeminovos(t,{
      empresa:a.empresa,chave:h.chave,produto:String(item),epc,serie,usuario:h.codigo_usuario_decis,
      observacao:`Regularização da baixa de origem da entrada ${entrada} em Semi Novos. ${h.observacao??''}`,
    },{...original,vinculo_documental:false,movimentos}).finally(()=>clearInterval(diagnostico));
    retorno={...original,acao:'TRANSFERENCIA',filial_origem:filial,
      movimentos:[...parcial.movimentos,...original.movimentos],documentos:[...parcial.documentos,...original.documentos]};
    const alteracao=await req().input('resultado',sql.NVarChar(sql.MAX),JSON.stringify(retorno)).query('UPDATE dbo.CSH_WmsTriagens SET Documento=CONVERT(VARCHAR(10),@entrada),Resultado=@resultado WHERE Empresa=@empresa AND Chave=@chave;');
    assert.equal(alteracao.rowsAffected[0],1);
  } else {
    clearInterval(diagnostico);
    assert.equal(original.acao,'TRANSFERENCIA');
  }
  const depois=await saldosUnidadeSeminovos(t,a.empresa,String(item),epc,serie);
  const agregadoDepois=await agregado();
  assert.equal(saldo(depois,1),0);
  assert.equal(saldo(depois,9),0);
  assert.equal(saldo(depois,11),1);
  assert.deepEqual(agregadoDepois,agregadoAntes.map(x=>({...x,saldo:x.saldo-(original.acao==='INCLUSAO'&&x.tipo!==11?1:0),saldo_data:x.saldo_data-(original.acao==='INCLUSAO'&&x.tipo!==11?1:0)})));
  let conferencia=[];
  if (consultaCompativel) {
    assert.match(consulta,/@Item INT=NULL,@NumeroSerie VARCHAR\(100\)=NULL/);
    const restrita=consulta.replace('@Item INT=NULL,@NumeroSerie VARCHAR(100)=NULL',`@Item INT=${item},@NumeroSerie VARCHAR(100)='${serie}'`);
    conferencia=(await new sql.Request(t).input('empresa_contexto',sql.Int,a.empresa).query(restrita)).recordset.filter(r=>r['Numero de Serie']===serie);
    const destino=conferencia.find(r=>Number(r.Filial)===filial);
    assert.equal(Number(destino?.Fisico),0);
    assert.equal(Number(destino?.SemiNovos),1);
  }
  if (aplicar) {
    const backup=new URL('../backups/seminovos-34764-'+new Date().toISOString().replace(/[:.]/g,'-')+'.json',import.meta.url);
    await writeFile(backup,JSON.stringify({hub:h,original,antes,agregadoAntes,agregadoDepois,retorno},null,2),{flag:'wx'});
    await t.commit();t=null;
    await c.query('UPDATE logistica_seminovos SET retorno_decis=$3::jsonb,alterado_em=NOW() WHERE empresa_id=$1 AND id=$2 AND retorno_decis IS DISTINCT FROM $3::jsonb',[empresa,id,JSON.stringify(retorno)]);
    if(atualizarConsulta&&fonte.personalizada&&consultaCompativel&&consulta!==fonte.consulta){
      const nova=await salvarSqlEstoque(empresa,Number(h.usuario_id),{consulta,versao:fonte.versao},{serie_validada:serie,exclui_contagens:true});
      console.log('CONSULTA_ATUALIZADA',nova.versao);
    }
  } else { await t.rollback();t=null; }
  console.log('CORRECAO_OK',JSON.stringify({aplicar,entrada,serie,antes,depois,agregadoAntes,agregadoDepois,conferencia,documentos:retorno.documentos}));
} finally {
  if(t)await t.rollback().catch(()=>{});
  if(a)await a.pool.close();
  if(lockConferencia)await c.query('SELECT pg_advisory_unlock(hashtextextended($1,0))',[`wms:jobs:${empresa}`]);
  if(lock)await c.query('SELECT pg_advisory_unlock(hashtextextended($1,0))',[`wms:triagem:${empresa}:${epc}`]);
  c.release();await banco.end();
}
