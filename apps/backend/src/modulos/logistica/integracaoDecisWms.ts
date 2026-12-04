import sql from 'mssql';
import { banco } from '../../banco/conexao.js';
import { codigoLocalizacao, enderecoWmsSchema, tiposConjuntoSqlWms } from './modeloWms.js';

const conjuntos = tiposConjuntoSqlWms;

export async function conexoesDecisWms(empresa:number){
  return (await banco.query('SELECT id,nome,ambiente FROM pim_conexoes_sqlserver WHERE empresa_id=$1 AND ativo ORDER BY nome,id',[empresa])).rows;
}

export function prepararEnderecoDecis(linha:Record<string,any>){
  const rotulo=String(linha.descricao??'').trim().toUpperCase();
  const partes=rotulo.match(/^F(\d+)B(\d+)([A-Z]+)(\d{3})-([12])$/);
  if(!partes||Number(partes[1])!==Number(linha.filial))return null;
  const celula=String(linha.celula);
  if(!/^[12]\d{3}$/.test(celula)||celula!==`${partes[5]}${partes[4]}`)return null;
  const d=enderecoWmsSchema.parse({filial:String(Number(linha.filial)),nome_filial:String(linha.nome_filial??`Filial ${linha.filial}`).trim(),
    barracao:String(Number(partes[2])),descricao_barracao:String(linha.descricao_barracao??'').trim(),
    corredor:String(linha.corredor),descricao_corredor:String(linha.descricao_corredor??'').trim(),
    prateleira:partes[3],descricao_prateleira:String(linha.descricao_prateleira??'').trim(),celula,
    descricao_posicao:rotulo,capacidade:null});
  return {...d,localizacao:codigoLocalizacao(d),lado:Number(celula[0]),andar:Number(celula[1]),apartamento:Number(celula.slice(2))};
}

export async function lerDecis(empresa:number,conexaoId:number,empresaDecis:number,codigos?:string[],filial?:string,modo:'completo'|'cadastros'|'saldos'='completo'){
  const cfg=(await banco.query('SELECT * FROM pim_conexoes_sqlserver WHERE empresa_id=$1 AND id=$2 AND ativo',[empresa,conexaoId])).rows[0];
  if(!cfg)throw new Error('Conexao Decis nao configurada nesta empresa.');
  const pool=await new sql.ConnectionPool({server:cfg.host,port:Number(cfg.porta||1433),database:cfg.banco,user:cfg.usuario,password:String(cfg.senha??''),
    options:{encrypt:Boolean(cfg.opcoes?.encrypt??false),trustServerCertificate:cfg.opcoes?.trustServerCertificate!==false},connectionTimeout:15000,requestTimeout:60000}).connect();
  try{
    const request=pool.request().input('empresa',sql.Int,empresaDecis).input('filial',sql.VarChar(30),filial||null);
    const nomes=(codigos??[]).map((codigo,i)=>{if(!/^\d{1,10}$/.test(codigo))throw new Error('Produto selecionado sem codigo numerico valido no Decis.');request.input(`item${i}`,sql.Int,Number(codigo));return `@item${i}`;});
    const filtroItem=modo==='saldos'?'1=0':codigos===undefined?'1=1':nomes.length?`i.ITEM IN (${nomes.join(',')})`:'1=0';
    const filtroSaldo=modo==='cadastros'?'1=0':codigos===undefined?'1=1':nomes.length?`s.ITEM IN (${nomes.join(',')})`:'1=0';
    const r=await request.query(`
      SELECT CONVERT(VARCHAR(80),i.ITEM) AS codigo,RTRIM(i.DESCRICAO) AS descricao,
        (SELECT CASE WHEN COUNT(DISTINCT RTRIM(b.CODIGOBARRAS))=1 THEN MIN(RTRIM(b.CODIGOBARRAS)) END FROM dbo.CECODIGOBARRAS b WHERE b.EMPRESA=i.EMPRESA AND b.ITEM=i.ITEM AND b.FlagTipo=2) AS ean,
        (SELECT CASE WHEN COUNT(DISTINCT RTRIM(b.CODIGOBARRAS))=1 THEN MIN(RTRIM(b.CODIGOBARRAS)) END FROM dbo.CECODIGOBARRAS b WHERE b.EMPRESA=i.EMPRESA AND b.ITEM=i.ITEM AND b.FlagTipo=4) AS referencia
      FROM dbo.CEITEM i WHERE i.EMPRESA=@empresa AND i.ITEM>0 AND ${filtroItem} AND (${codigos===undefined?'i.DATAINATIVACAO IS NULL OR EXISTS(SELECT 1 FROM dbo.CEMOVQTDEITEM s WHERE s.EMPRESA=i.EMPRESA AND s.ITEM=i.ITEM AND s.TIPO_QTDE=9 AND ROUND(s.QTDE_SALDO,4)>0)':'1=1'});
      SELECT c.CodigoReduzido AS codigo_reduzido,a.Filial AS filial,RTRIM(f.DESCRICAO) AS nome_filial,
        RTRIM(a.Descricao) AS descricao_barracao,c.Corredor AS corredor,RTRIM(co.Descricao) AS descricao_corredor,
        RTRIM(p.Descricao) AS descricao_prateleira,c.Celula AS celula,RTRIM(c.Descricao) AS descricao
      FROM dbo.CECelula c JOIN dbo.CEArmazem a ON a.Armazem=c.Armazem
        JOIN dbo.CGFILIAL f ON f.EMPRESA=@empresa AND f.FILIAL=a.Filial
        JOIN dbo.CEPrateleira p ON p.Armazem=c.Armazem AND p.Zona=c.Zona AND p.Corredor=c.Corredor AND p.Prateleira=c.Prateleira
        JOIN dbo.CECorredor co ON co.Armazem=c.Armazem AND co.Zona=c.Zona AND co.Corredor=c.Corredor
      WHERE c.FlagSituacao=1 AND a.FlagSituacao=1 AND p.FlagSituacao=1 AND co.FlagSituacao=1 AND ${modo!=='saldos'&&(codigos===undefined||codigos.length===0)?'1=1':'1=0'};
      SELECT CONVERT(VARCHAR(80),s.ITEM) AS codigo,CONVERT(VARCHAR(30),s.FILIAL) AS filial,
        CAST(ROUND(s.QTDE_SALDO,4) AS DECIMAL(18,4)) AS quantidade
      FROM dbo.CEMOVQTDEITEM s WHERE s.EMPRESA=@empresa AND s.ITEM>0 AND s.TIPO_QTDE=9 AND ${filtroSaldo}
        AND (@filial IS NULL OR CONVERT(VARCHAR(30),s.FILIAL)=@filial) AND ROUND(s.QTDE_SALDO,4)<>0;`);
    const sets=r.recordsets as sql.IRecordSet<Record<string,any>>[];
    const candidatos=(sets[0]??[]).map(p=>({codigo:String(p.codigo),descricao:String(p.descricao??'').trim(),
      ean:p.ean&&/^\d{8}$|^\d{12,14}$/.test(String(p.ean).trim())?String(p.ean).trim():null,
      referencia:p.referencia?String(p.referencia).trim():null}));
    if(!candidatos.length&&codigos?.length!==0&&modo!=='saldos')throw new Error('Cadastro retornou vazio; carga interrompida.');
    const invalidos=candidatos.filter(p=>!p.descricao||p.codigo.length>80);
    const invalidosComSaldo=invalidos.filter(p=>(sets[2]??[]).some(s=>String(s.codigo)===p.codigo&&Number(s.quantidade)>0));
    if(invalidosComSaldo.length)throw new Error(`Ha produto com saldo e cadastro incompleto. Codigos: ${invalidosComSaldo.slice(0,15).map(p=>p.codigo).join(', ')}. Nenhum dado foi alterado.`);
    const produtos=candidatos.filter(p=>p.descricao&&p.codigo.length<=80);
    const origemEnderecos=sets[1]??[],normalizados=origemEnderecos.map(l=>prepararEnderecoDecis(l)).filter((e):e is NonNullable<typeof e>=>Boolean(e));
    const frequencia=new Map<string,number>();for(const e of normalizados)frequencia.set(e.localizacao,(frequencia.get(e.localizacao)??0)+1);
    const enderecos=normalizados.filter(e=>frequencia.get(e.localizacao)===1);
    const saldos=(sets[2]??[]).filter(s=>Number(s.quantidade)>0),negativos=(sets[2]??[]).filter(s=>Number(s.quantidade)<0);
    const resumo={produtos:produtos.length,produtos_pendentes:invalidos.map(p=>p.codigo),enderecos_validos:enderecos.length,enderecos_pendentes:origemEnderecos.length-enderecos.length,
      saldos_fisicos:saldos.length,saldos_negativos_pendentes:negativos.length,tipo_quantidade:9};
    return {produtos,enderecos,saldos,negativos,resumo};
  }finally{await pool.close();}
}
export async function sincronizarDecisWms(empresa:number,usuario:number,conexao:number,empresaDecis:number,aplicar=false){
  const fonte=await lerDecis(empresa,conexao,empresaDecis);
  if(!aplicar)return {...fonte.resumo,aplicado:false};
  const c=await banco.connect();
  try{
    await c.query('BEGIN');
    await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[`wms:${empresa}`]);
    if((await c.query(`SELECT id FROM logistica_movimentos_wms WHERE empresa_id=$1 LIMIT 1`,[empresa])).rowCount ||
      (await c.query(`SELECT id FROM logistica_contagens_wms WHERE empresa_id=$1 AND status='ABERTO' LIMIT 1`,[empresa])).rowCount)throw new Error('Existem movimentos ou contagens. Concilie o estoque antes de substituir o retrato do Decis.');
    if((await c.query(`SELECT id FROM logistica_estoque_wms WHERE empresa_id=$1 AND quantidade>0
      AND (origem<>'DECIS' OR identificador_origem NOT LIKE $2) LIMIT 1`,[empresa,`DECIS:${empresaDecis}:%`])).rowCount)throw new Error('Ha estoque de outra carga/unidades identificadas. Concilie antes de importar totais para nao duplicar quantidades.');
    await c.query('CREATE TEMP TABLE wms_carga_produto(codigo TEXT,descricao TEXT,ean TEXT,referencia TEXT) ON COMMIT DROP');
    await c.query(`INSERT INTO wms_carga_produto SELECT * FROM jsonb_to_recordset($1::JSONB) AS x(codigo TEXT,descricao TEXT,ean TEXT,referencia TEXT)`,[JSON.stringify(fonte.produtos)]);
    const ambiguo=await c.query(`SELECT p.codigo_erp_decis FROM produtos p JOIN wms_carga_produto x ON x.codigo=p.codigo_erp_decis
      WHERE p.empresa_id=$1 AND NOT p.excluido AND UPPER(COALESCE(p.tipo_produto,'')) NOT IN (${conjuntos})
      GROUP BY p.codigo_erp_decis HAVING COUNT(*)>1 LIMIT 1`,[empresa]);
    if(ambiguo.rowCount)throw new Error('Codigo ERP duplicado no cadastro central; carga interrompida.');
    const novos=await c.query(`INSERT INTO produtos(empresa_id,codigo_interno,codigo_erp_decis,nome_interno,descricao_interna,codigo_fabricante,ean_gtin,tipo_produto,status,origem,criado_por_usuario_id)
      SELECT $1,'DECIS-ITEM-'||$3::TEXT||'-'||x.codigo,x.codigo,LEFT(x.descricao,180),x.descricao,LEFT(x.referencia,80),x.ean,'PRODUTO_SIMPLES','RASCUNHO','DECIS_WMS',$2
      FROM wms_carga_produto x WHERE NOT EXISTS(SELECT 1 FROM produtos p WHERE p.empresa_id=$1 AND NOT p.excluido AND p.codigo_erp_decis=x.codigo
        AND UPPER(COALESCE(p.tipo_produto,'')) NOT IN (${conjuntos}))
      ON CONFLICT(empresa_id,codigo_interno) DO NOTHING RETURNING id`,[empresa,usuario,empresaDecis]);
    const mapa=(await c.query(`SELECT p.id,p.codigo_erp_decis FROM produtos p JOIN wms_carga_produto x ON x.codigo=p.codigo_erp_decis
      WHERE p.empresa_id=$1 AND NOT p.excluido AND UPPER(COALESCE(p.tipo_produto,'')) NOT IN (${conjuntos})`,[empresa])).rows;
    const ids=new Map(mapa.map(p=>[String(p.codigo_erp_decis),Number(p.id)]));
    if(ids.size!==fonte.produtos.length)throw new Error('Nem todos os produtos foram vinculados; nenhuma alteracao foi mantida.');
    await c.query(`INSERT INTO logistica_enderecos_wms(empresa_id,filial,nome_filial,barracao,descricao_barracao,corredor,descricao_corredor,prateleira,descricao_prateleira,celula,lado,andar,apartamento,descricao_posicao,localizacao)
      SELECT $1,x.filial,x.nome_filial,x.barracao,x.descricao_barracao,x.corredor,x.descricao_corredor,x.prateleira,x.descricao_prateleira,x.celula,x.lado,x.andar,x.apartamento,x.descricao_posicao,x.localizacao
      FROM jsonb_to_recordset($2::JSONB) AS x(filial TEXT,nome_filial TEXT,barracao TEXT,descricao_barracao TEXT,corredor TEXT,descricao_corredor TEXT,prateleira TEXT,descricao_prateleira TEXT,celula TEXT,lado SMALLINT,andar SMALLINT,apartamento SMALLINT,descricao_posicao TEXT,localizacao TEXT)
      ON CONFLICT(empresa_id,localizacao) DO NOTHING`,[empresa,JSON.stringify(fonte.enderecos)]);
    const saldos=fonte.saldos.map(s=>({produto_id:ids.get(String(s.codigo)),filial:s.filial,quantidade:s.quantidade,identificador:`DECIS:${empresaDecis}:${s.filial}:${s.codigo}:FISICO`}));
    if(saldos.some(s=>!s.produto_id))throw new Error('Saldo sem cadastro mestre; carga interrompida.');
    await c.query(`CREATE TEMP TABLE wms_carga_saldo(produto_id BIGINT,filial TEXT,quantidade NUMERIC(18,4),identificador TEXT PRIMARY KEY) ON COMMIT DROP`);
    await c.query(`INSERT INTO wms_carga_saldo SELECT * FROM jsonb_to_recordset($1::JSONB) AS x(produto_id BIGINT,filial TEXT,quantidade NUMERIC(18,4),identificador TEXT)`,[JSON.stringify(saldos)]);
    await c.query(`UPDATE logistica_estoque_wms s SET quantidade=0,atualizado_em=NOW() WHERE s.empresa_id=$1 AND s.origem='DECIS' AND s.identificador_origem LIKE $2
      AND s.quantidade<>0 AND NOT(s.identificador_origem=ANY($3::TEXT[]))
      AND NOT EXISTS(SELECT 1 FROM wms_carga_saldo x WHERE x.identificador=s.identificador_origem)`,[empresa,`DECIS:${empresaDecis}:%`,fonte.negativos.map(s=>`DECIS:${empresaDecis}:${s.filial}:${s.codigo}:FISICO`)]);
    await c.query(`INSERT INTO logistica_estoque_wms(empresa_id,produto_id,filial,quantidade,origem,identificador_origem)
      SELECT $1,x.produto_id,x.filial,x.quantidade,'DECIS',x.identificador FROM wms_carga_saldo x
      ON CONFLICT(empresa_id,origem,identificador_origem) DO UPDATE SET quantidade=EXCLUDED.quantidade,atualizado_em=NOW()
      WHERE logistica_estoque_wms.quantidade IS DISTINCT FROM EXCLUDED.quantidade`,[empresa]);
    await c.query('COMMIT');
    return {...fonte.resumo,produtos_inseridos:novos.rowCount,aplicado:true,enderecamento:'PENDENTE_CONCILIACAO_POR_UNIDADE'};
  }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
}
