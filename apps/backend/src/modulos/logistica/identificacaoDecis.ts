import {exigirUsuarioDecis,validarUsuarioDecis} from './usuarioDecis.js';
import {validarLeituraIdentificacao,regrasLeituraPadrao} from './validacaoLeitura.js';
import {validarLeituraServidor} from './configuracaoIdentificacao.js';
import sql from 'mssql';
import {banco} from '../../banco/conexao.js';
import {z} from 'zod';
import {ConflitoIdentificacao} from './errosIdentificacao.js';
export {ConflitoIdentificacao} from './errosIdentificacao.js';
import {buscarMovimentoIdentificacao,completarMovimentoIdentificacao} from './movimentacaoIdentificacao.js';
import {produtoExigeSerie,produtosSemSerie,registrarExcecaoSerie} from './excecoesSerie.js';
export const codigoLido=z.string().trim().min(1).max(100).refine(v=>!/[\x00-\x1F\x7F]/.test(v),'Código contém caracteres inválidos.');
export const epcLido=codigoLido.refine(v=>/^\d+$/.test(v),'EPC inválido. Leia um código formado somente por números.');
export type ProdutoIdentificado={codigo:string;descricao:string;referencia:string|null;eans:string[]};
export function eanLegadoValido(r:{tipo:number;identificacao:string;referencia_epc?:string|null}){return Number(r.tipo)===3&&!r.referencia_epc&&!validarLeituraIdentificacao('EAN',r.identificacao,{...regrasLeituraPadrao,ean_tamanho:13});}
function requisicao(c:sql.ConnectionPool|sql.Transaction){return c instanceof sql.Transaction?new sql.Request(c):new sql.Request(c);}
export async function abrirDecisIdentificacao(empresa:number,fixa?:{conexao_id:number;empresa_decis:number}){
 const cfg=(await banco.query(`SELECT c.*,j.empresa_decis FROM logistica_jobs_wms j JOIN pim_conexoes_sqlserver c ON c.empresa_id=j.empresa_id AND c.id=j.conexao_id AND c.ativo WHERE j.empresa_id=$1 AND j.rotina='CONFERENCIA'`,[empresa])).rows[0];
 if(!cfg)throw new Error('Configure a conexão Decis da integração de estoque antes de identificar produtos.');
 if(fixa&&(Number(cfg.id)!==fixa.conexao_id||Number(cfg.empresa_decis)!==fixa.empresa_decis))throw new ConflitoIdentificacao('A conexão Decis mudou desde a criação do vínculo. Revise a integração antes de reenviar.');
 const pool=await new sql.ConnectionPool({server:cfg.host,port:Number(cfg.porta||1433),database:cfg.banco,user:cfg.usuario,password:String(cfg.senha??''),options:{encrypt:Boolean(cfg.opcoes?.encrypt??false),trustServerCertificate:cfg.opcoes?.trustServerCertificate!==false},connectionTimeout:10000,requestTimeout:20000}).connect();
 return {pool,empresa:Number(cfg.empresa_decis),conexao:Number(cfg.id)};
}
export async function produtoDecis(pool:sql.ConnectionPool|sql.Transaction,empresa:number,codigo:string):Promise<ProdutoIdentificado|null>{
 const r=await requisicao(pool).input('empresa',sql.Int,empresa).input('item',sql.Int,Number(codigo)).query(`
 SELECT CONVERT(VARCHAR(80),i.ITEM) AS codigo,RTRIM(i.DESCRICAO) AS descricao,
   (SELECT MAX(NULLIF(RTRIM(e.REFERENCIA),'')) FROM dbo.CEESTRUTURA e WHERE e.EMPRESA=i.EMPRESA AND e.ITEM=i.ITEM) AS referencia
 FROM dbo.CEITEM i WHERE i.EMPRESA=@empresa AND i.ITEM=@item AND i.DATAINATIVACAO IS NULL;
 SELECT DISTINCT RTRIM(CODIGOBARRAS) AS ean,FlagTipo AS tipo FROM dbo.CECODIGOBARRAS WHERE EMPRESA=@empresa AND ITEM=@item AND (FlagTipo=2 OR (FlagTipo=3 AND NULLIF(LTRIM(RTRIM(REFERENCIA)),'') IS NULL AND LEN(RTRIM(CODIGOBARRAS))=13 AND CODIGOBARRAS NOT LIKE '%[^0-9]%')) ORDER BY ean;`);
 const sets=r.recordsets as sql.IRecordSet<any>[];return sets[0]?.[0]?{...sets[0][0],eans:(sets[1]??[]).filter(i=>Number(i.tipo??2)===2||eanLegadoValido({tipo:3,identificacao:String(i.ean).trim()})).map(i=>String(i.ean).trim()).filter(Boolean)}:null;
}
export async function codigoDecis(pool:sql.ConnectionPool|sql.Transaction,empresa:number,codigo:string,travar=false){return (await requisicao(pool).input('empresa',sql.Int,empresa).input('codigo',sql.VarChar(100),codigo).query(`SELECT CONVERT(VARCHAR(80),ITEM) AS codigo,FlagTipo AS tipo,RTRIM(CODIGOBARRAS) AS identificacao,NULLIF(LTRIM(RTRIM(REFERENCIA)),'') AS referencia_epc FROM dbo.CECODIGOBARRAS ${travar?'WITH(UPDLOCK,HOLDLOCK)':''} WHERE EMPRESA=@empresa AND CODIGOBARRAS=@codigo;`)).recordset;}
export async function serieReferenciaEpc(pool:sql.ConnectionPool|sql.Transaction,empresa:number,epc:string){
 const rows=(await requisicao(pool).input('empresa',sql.Int,empresa).input('epc',sql.VarChar(100),epc).query(`SELECT TOP(2) CONVERT(VARCHAR(80),ITEM) AS codigo,LTRIM(RTRIM(CODIGOBARRAS)) AS numero_serie FROM dbo.CECODIGOBARRAS WHERE EMPRESA=@empresa AND FlagTipo=3 AND REFERENCIA=@epc;`)).recordset;
 if(rows.length>1)throw new ConflitoIdentificacao('O EPC está na referência de mais de uma série no Decis. Confira os vínculos antes de continuar.');
 return rows[0]??null;
}
async function recriarEanLegado(t:sql.Transaction,empresa:number,ean:string,produto:string,usuarioDecis:number){
 const rows=await codigoDecis(t,empresa,ean,true);
 if(rows.length===1&&rows[0].codigo===produto&&Number(rows[0].tipo)===2)return false;
 if(rows.length!==1||rows[0].codigo!==produto||!eanLegadoValido(rows[0]))throw new ConflitoIdentificacao('O cadastro do EAN mudou durante a leitura. Leia novamente para conferir o produto e o tipo.');
 // Preserve the existing record's business data and inclusion audit. Delete and reinsert
 // share the caller's transaction, so a failed insert restores the original type 3.
 await new sql.Request(t).input('empresa',sql.Int,empresa).input('item',sql.Int,Number(produto)).input('ean',sql.VarChar(100),ean).input('usuario',sql.Int,usuarioDecis).query(`
 -- CSH_CORRIGIR_EAN_LEGADO
 DECLARE @anterior TABLE(EMPRESA INT,CODIGOBARRAS VARCHAR(100),ITEM INT,QUANTIDADE FLOAT,UsuarioInclusao INT,DataHoraInclusao DATETIME,UsuarioAlteracao INT,FlagInclusao INT,Referencia VARCHAR(100));
 DELETE FROM dbo.CECODIGOBARRAS WITH(UPDLOCK,HOLDLOCK)
 OUTPUT deleted.EMPRESA,deleted.CODIGOBARRAS,deleted.ITEM,deleted.QUANTIDADE,deleted.UsuarioInclusao,deleted.DataHoraInclusao,deleted.UsuarioAlteracao,deleted.FlagInclusao,deleted.Referencia INTO @anterior
 WHERE EMPRESA=@empresa AND ITEM=@item AND CODIGOBARRAS=@ean AND FlagTipo=3 AND NULLIF(LTRIM(RTRIM(Referencia)),'') IS NULL;
 IF (SELECT COUNT(*) FROM @anterior)<>1 THROW 51001,'O cadastro do EAN mudou durante a leitura.',1;
 INSERT INTO dbo.CECODIGOBARRAS(EMPRESA,CODIGOBARRAS,ITEM,QUANTIDADE,FlagTipo,UsuarioInclusao,DataHoraInclusao,UsuarioAlteracao,DataHoraAlteracao,FlagInclusao,Referencia)
 SELECT EMPRESA,CODIGOBARRAS,ITEM,QUANTIDADE,2,UsuarioInclusao,DataHoraInclusao,@usuario,GETDATE(),FlagInclusao,Referencia FROM @anterior;`);
 const depois=await codigoDecis(t,empresa,ean,true);
 if(depois.length!==1||Number(depois[0].tipo)!==2||depois[0].codigo!==produto)throw new Error('Não foi possível confirmar a correção do EAN no Decis.');
 return true;
}
export async function corrigirEanLegado(pool:sql.ConnectionPool,empresa:number,ean:string,produto:string,usuarioDecis:number){
 const t=new sql.Transaction(pool);let ativa=false;
 try{await t.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);ativa=true;await validarUsuarioDecis(t,usuarioDecis);if(!await produtoDecis(t,empresa,produto))throw new ConflitoIdentificacao('Produto não localizado ou inativo no Decis.');const corrigido=await recriarEanLegado(t,empresa,ean,produto,usuarioDecis);await t.commit();ativa=false;return corrigido;}
 catch(e){if(ativa)await t.rollback().catch(()=>{});throw e;}
}
export async function consultarIdentificacaoDecis(empresa:number,query:unknown,usuario:number){
 const usuarioDecis=await exigirUsuarioDecis(empresa,usuario);
 const d=z.object({tipo:z.enum(['EPC','SERIE','EAN']),codigo:codigoLido}).parse(query),valor=d.tipo==='EPC'?epcLido.parse(d.codigo):d.codigo;
 await validarLeituraServidor(empresa,d.tipo,valor);
 const a=await abrirDecisIdentificacao(empresa);
 try{
  await validarUsuarioDecis(a.pool,usuarioDecis);
  const rows=await codigoDecis(a.pool,a.empresa,valor),tipo={EPC:6,SERIE:3,EAN:2}[d.tipo];
  if(rows.length>1)throw new ConflitoIdentificacao('Código duplicado no Decis. Regularize o cadastro antes de continuar.');
  if(rows.length&&Number(rows[0].tipo)!==tipo&&!(d.tipo==='EAN'&&eanLegadoValido(rows[0])))throw new ConflitoIdentificacao('Este código já está cadastrado no Decis com outro tipo de identificação.');
  const eanCorrigido=d.tipo==='EAN'&&rows[0]&&eanLegadoValido(rows[0])?await corrigirEanLegado(a.pool,a.empresa,valor,rows[0].codigo,usuarioDecis):false;
  const movimento=d.tipo==='EPC'?await buscarMovimentoIdentificacao(a.pool,a.empresa,valor):null;
  const referencia=d.tipo==='EPC'?await serieReferenciaEpc(a.pool,a.empresa,valor):null;
  if(referencia&&((rows[0]&&rows[0].codigo!==referencia.codigo)||(movimento&&(movimento.codigo!==referencia.codigo||movimento.numero_serie&&movimento.numero_serie.toUpperCase()!==referencia.numero_serie.toUpperCase()))))throw new ConflitoIdentificacao('O vínculo EPC/série difere entre a referência e a movimentação do Decis.');
  if(rows.length&&movimento&&rows[0].codigo!==movimento.codigo)throw new ConflitoIdentificacao('O produto do EPC difere entre o cadastro de códigos e a movimentação do Decis. Confira os registros.');
  const codigoProduto=rows[0]?.codigo??movimento?.codigo??referencia?.codigo,produto=codigoProduto?await produtoDecis(a.pool,a.empresa,codigoProduto):null;
  if(codigoProduto&&!produto)throw new ConflitoIdentificacao('Código já cadastrado em produto inativo ou não localizado. Regularize o Decis.');
  const local=d.tipo==='EPC'?(await banco.query('SELECT id,status,erro,numero_serie,sem_serie,ean,codigo_produto,descricao FROM logistica_identificacoes_wms WHERE empresa_id=$1 AND conexao_id=$2 AND empresa_decis=$3 AND epc=$4',[empresa,a.conexao,a.empresa,valor])).rows[0]:null;
  if(local?.numero_serie&&movimento?.numero_serie&&local.numero_serie.trim().toUpperCase()!==movimento.numero_serie.toUpperCase())throw new ConflitoIdentificacao('A série do Hub difere da série vinculada ao EPC na movimentação do Decis. Confira o histórico antes de alterar o vínculo.');
  const serieNativa=referencia?.numero_serie??movimento?.numero_serie??null;
  if(local?.numero_serie&&serieNativa&&local.numero_serie.toUpperCase()!==serieNativa.toUpperCase())throw new ConflitoIdentificacao('A série do Hub difere da série vinculada na referência do Decis.');
  const numeroSerie=serieNativa??local?.numero_serie;let cadastroSeriePendente=false,referenciaPendente=false;
  if(numeroSerie){const serie=await codigoDecis(a.pool,a.empresa,numeroSerie);if(serie.length&&(serie[0].codigo!==codigoProduto||Number(serie[0].tipo)!==3))throw new ConflitoIdentificacao('A série está cadastrada em outro produto ou tipo.');
   if(serie[0]?.referencia_epc&&serie[0].referencia_epc!==valor)throw new ConflitoIdentificacao('A série já possui outro EPC na referência do Decis.');
   cadastroSeriePendente=!serie.length;referenciaPendente=serie[0]?.referencia_epc!==valor;
  }
  const vinculo=local?{...local,numero_serie:serieNativa??local.numero_serie,sem_serie:serieNativa?false:local.sem_serie}:(serieNativa?{status:'INTEGRADO',numero_serie:serieNativa,sem_serie:false,ean:null,codigo_produto:codigoProduto,descricao:produto?.descricao,origem:'DECIS'}:null);
  const produtoComRegra=produto?{...produto,exige_serie:produtoExigeSerie(produto.codigo,await produtosSemSerie(empresa,a))}:null;
  if(d.tipo==='SERIE'&&produtoComRegra?.exige_serie===false)throw new ConflitoIdentificacao('Este produto é identificado pelo EPC. Leia a etiqueta EPC.');
  return {tipo:d.tipo,identificacao:valor,existe:rows.length>0||Boolean(referencia),produto:produtoComRegra,vinculo,movimentacao:movimento,referencia_serie:referencia,complementar_hub:!local?.numero_serie&&Boolean(serieNativa),complementar_movimento:Boolean(local?.numero_serie&&movimento&&!movimento.numero_serie),cadastro_serie_pendente:cadastroSeriePendente,complementar_referencia:referenciaPendente,ean_corrigido:eanCorrigido};
 }finally{await a.pool.close();}
}
export async function pesquisarProdutosIdentificacao(empresa:number,query:unknown){
 const q=z.object({busca:z.string().trim().min(1).max(180),pagina:z.coerce.number().int().min(0).max(10000).default(0)}).parse(query),a=await abrirDecisIdentificacao(empresa);
 try{
  const excecoes=await produtosSemSerie(empresa,a);
  if(/^[1-9][0-9]{0,9}$/.test(q.busca)&&Number(q.busca)<=2147483647){const p=await produtoDecis(a.pool,a.empresa,q.busca);if(p)return q.pagina===0?[{codigo:p.codigo,descricao:p.descricao,referencia:p.referencia,exige_serie:produtoExigeSerie(p.codigo,excecoes),total:1}]:[];}
  const r=await a.pool.request().input('empresa',sql.Int,a.empresa).input('exato',sql.VarChar(180),q.busca).input('contem',sql.VarChar(370),'%'+q.busca.replace(/[~%_\[]/g,'~$&')+'%').input('offset',sql.Int,q.pagina*25).query(`
  SET NOCOUNT ON;
  CREATE TABLE #IdentCandidatos(ITEM INT NOT NULL PRIMARY KEY);
  INSERT INTO #IdentCandidatos(ITEM)
  SELECT i.ITEM FROM dbo.CEITEM i WHERE i.EMPRESA=@empresa AND i.DATAINATIVACAO IS NULL AND i.DESCRICAO=@exato
  UNION
  SELECT i.ITEM FROM dbo.CEESTRUTURA e JOIN dbo.CEITEM i ON i.EMPRESA=e.EMPRESA AND i.ITEM=e.ITEM WHERE e.EMPRESA=@empresa AND i.DATAINATIVACAO IS NULL AND e.REFERENCIA=@exato;
  IF NOT EXISTS(SELECT 1 FROM #IdentCandidatos)
  BEGIN
   INSERT INTO #IdentCandidatos(ITEM)
   SELECT i.ITEM FROM dbo.CEITEM i WHERE i.EMPRESA=@empresa AND i.DATAINATIVACAO IS NULL AND (i.DESCRICAO LIKE @contem ESCAPE '~' OR CONVERT(VARCHAR(80),i.ITEM) LIKE @contem ESCAPE '~')
   UNION
   SELECT i.ITEM FROM dbo.CEESTRUTURA e JOIN dbo.CEITEM i ON i.EMPRESA=e.EMPRESA AND i.ITEM=e.ITEM WHERE e.EMPRESA=@empresa AND i.DATAINATIVACAO IS NULL AND e.REFERENCIA LIKE @contem ESCAPE '~';
  END;
  WITH pagina AS(SELECT ITEM,COUNT(*) OVER() AS total FROM #IdentCandidatos ORDER BY ITEM OFFSET @offset ROWS FETCH NEXT 25 ROWS ONLY)
  SELECT CONVERT(VARCHAR(80),i.ITEM) AS codigo,RTRIM(i.DESCRICAO) AS descricao,r.referencia,p.total FROM pagina p JOIN dbo.CEITEM i ON i.EMPRESA=@empresa AND i.ITEM=p.ITEM
  OUTER APPLY(SELECT MAX(NULLIF(RTRIM(e.REFERENCIA),'')) AS referencia FROM dbo.CEESTRUTURA e WHERE e.EMPRESA=i.EMPRESA AND e.ITEM=i.ITEM) r ORDER BY i.ITEM;
  DROP TABLE #IdentCandidatos;`);
  return r.recordset.map(p=>({...p,exige_serie:produtoExigeSerie(p.codigo,excecoes)}));
 }finally{await a.pool.close();}
}

export async function salvarExcecaoSerie(empresa:number,usuario:number,body:unknown){
 const d=z.object({codigo:z.coerce.number().int().positive().max(2147483647)}).parse(body);
 const a=await abrirDecisIdentificacao(empresa);
 try{
  const produto=await produtoDecis(a.pool,a.empresa,String(d.codigo));
  if(!produto)throw new Error('Produto não localizado ou inativo no Decis.');
  return await registrarExcecaoSerie(empresa,usuario,a,produto);
 }finally{await a.pool.close();}
}
export const dadosVinculo=z.object({epc:epcLido,numero_serie:codigoLido.nullable(),sem_serie:z.boolean(),ean:codigoLido,codigo_produto:z.string().regex(/^[1-9][0-9]{0,9}$/).refine(v=>Number(v)<=2147483647),epc_anterior_confirmado:epcLido.optional(),chave:z.string().uuid()}).refine(d=>d.sem_serie?d.numero_serie===null:d.numero_serie!==null,'Informe a série ou confirme que não existe.').refine(d=>new Set([d.epc,d.numero_serie,d.ean].filter(Boolean).map(v=>v!.toUpperCase())).size===(d.sem_serie?2:3),'EPC, série e EAN precisam ser códigos diferentes.');
export type DadosVinculo=z.infer<typeof dadosVinculo>;
export async function validarCodigosProduto(pool:sql.ConnectionPool|sql.Transaction,empresa:number,d:DadosVinculo,travar=false,epcAnteriorConfirmado?:string){const produto=await produtoDecis(pool,empresa,d.codigo_produto);if(!produto)throw new ConflitoIdentificacao('Produto não localizado ou inativo no Decis.');const epcExistente=await codigoDecis(pool,empresa,d.epc,travar);if(epcExistente.length>1||epcExistente.some(r=>r.codigo!==d.codigo_produto||Number(r.tipo)!==6))throw new ConflitoIdentificacao('O EPC já está cadastrado em outro produto ou tipo.');const par=await serieReferenciaEpc(pool,empresa,d.epc);if(par&&(par.codigo!==d.codigo_produto||par.numero_serie!==d.numero_serie))throw new ConflitoIdentificacao('O EPC já está vinculado à REFERENCIA de outra série ou produto.');const pares:[string,number][]=[[d.ean,2],...(d.numero_serie?[[d.numero_serie,3] as [string,number]]:[[d.epc,6] as [string,number]])];const existentes=new Map<string,any>();for(const [codigo,tipo] of [...pares].sort((a,b)=>a[0].localeCompare(b[0]))){const rows=await codigoDecis(pool,empresa,codigo,travar);if(rows.length>1)throw new ConflitoIdentificacao('Código duplicado no Decis.');if(rows.length&&(rows[0].codigo!==d.codigo_produto||(Number(rows[0].tipo)!==tipo&&!(tipo===2&&eanLegadoValido(rows[0])))))throw new ConflitoIdentificacao(`O código ${codigo} já pertence a outro produto ou tipo no Decis. Nenhum código foi alterado.`);if(tipo===3&&rows[0]?.referencia_epc&&rows[0].referencia_epc!==d.epc&&rows[0].referencia_epc!==epcAnteriorConfirmado)throw new ConflitoIdentificacao('Esta série já possui outro EPC no campo REFERENCIA do Decis. O vínculo anterior foi preservado.');if(rows.length)existentes.set(codigo,rows[0]);}return {produto,pares,existentes};}
export async function gravarCodigosDecisNaTransacao(t:sql.Transaction,empresa:number,d:DadosVinculo,usuarioDecis:number,opcoes:{removerTipo6Legado?:boolean;epcAnteriorConfirmado?:string}={}){
 const r=await new sql.Request(t).input('recurso',sql.NVarChar(255),`ControlSHub:Identificacao:${empresa}:${d.epc}`).query("DECLARE @ret INT; EXEC @ret=sys.sp_getapplock @Resource=@recurso,@LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=10000; SELECT @ret AS resultado;");if(Number(r.recordset[0]?.resultado)<0)throw new Error('Outro operador está identificando este EPC. Tente novamente.');
 if(d.numero_serie){const travaSerie=await new sql.Request(t).input('recurso',sql.NVarChar(255),`ControlSHub:SerieEpc:${empresa}:${d.codigo_produto}:${d.numero_serie}`).query("DECLARE @ret INT; EXEC @ret=sys.sp_getapplock @Resource=@recurso,@LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=10000; SELECT @ret AS resultado;");if(Number(travaSerie.recordset[0]?.resultado)<0)throw new Error('Outro operador está vinculando esta série. Tente novamente.');}
 const troca=opcoes.epcAnteriorConfirmado&&d.numero_serie?await aplicarTrocaEpcConfirmada(t,empresa,d,opcoes.epcAnteriorConfirmado,usuarioDecis):null;
 const v=await validarCodigosProduto(t,empresa,d,true);const inseridos:{codigo:string;tipo:number}[]=[];
 const eanCorrigido=v.existentes.get(d.ean)&&eanLegadoValido(v.existentes.get(d.ean))?await recriarEanLegado(t,empresa,d.ean,d.codigo_produto,usuarioDecis):false;
 // An existing EPC may receive its missing series/EAN only on the same product.
 // validarCodigosProduto rejects reassignment and conflicting code types.
 for(const [codigo,tipo] of v.pares){if(v.existentes.has(codigo))continue;await new sql.Request(t).input('empresa',sql.Int,empresa).input('item',sql.Int,Number(d.codigo_produto)).input('codigo',sql.VarChar(100),codigo).input('tipo',sql.Int,tipo).input('usuario',sql.Int,usuarioDecis).query(`INSERT INTO dbo.CECODIGOBARRAS(EMPRESA,CODIGOBARRAS,ITEM,QUANTIDADE,FlagTipo,UsuarioInclusao,DataHoraInclusao,UsuarioAlteracao,DataHoraAlteracao) VALUES(@empresa,@codigo,@item,1,@tipo,@usuario,GETDATE(),@usuario,GETDATE());`);inseridos.push({codigo,tipo});}
 if(d.numero_serie){
  const serie=v.existentes.get(d.numero_serie);
  if(serie?.referencia_epc!==d.epc){
   const atualizado=await new sql.Request(t).input('empresa',sql.Int,empresa).input('item',sql.Int,Number(d.codigo_produto)).input('serie',sql.VarChar(100),d.numero_serie).input('epc',sql.VarChar(100),d.epc).input('usuario',sql.Int,usuarioDecis).query(`UPDATE dbo.CECODIGOBARRAS WITH(UPDLOCK,HOLDLOCK) SET REFERENCIA=@epc,UsuarioAlteracao=@usuario,DataHoraAlteracao=GETDATE() WHERE EMPRESA=@empresa AND ITEM=@item AND FlagTipo=3 AND CODIGOBARRAS=@serie AND (NULLIF(LTRIM(RTRIM(REFERENCIA)),'') IS NULL OR REFERENCIA=@epc);`);
   if(atualizado.rowsAffected[0]!==1)throw new ConflitoIdentificacao('A referência da série mudou durante a leitura. Consulte novamente o EPC.');
  }
 }
 const movimentacao=await completarMovimentoIdentificacao(t,empresa,d.epc,d.numero_serie,d.codigo_produto,usuarioDecis);
 const confirmados=await validarCodigosProduto(t,empresa,d,true);if(d.numero_serie&&confirmados.existentes.get(d.numero_serie)?.referencia_epc!==d.epc)throw new Error('Não foi possível confirmar o EPC na referência da série.');if(confirmados.existentes.size!==confirmados.pares.length)throw new Error('Não foi possível confirmar todos os códigos no Decis.');let tipo6LegadoRemovido=false;
 if(d.numero_serie&&opcoes.removerTipo6Legado){const rem=await new sql.Request(t).input('empresa',sql.Int,empresa).input('item',sql.Int,Number(d.codigo_produto)).input('epc',sql.VarChar(100),d.epc).input('serie',sql.VarChar(100),d.numero_serie).query(`DELETE FROM dbo.CECODIGOBARRAS WHERE EMPRESA=@empresa AND ITEM=@item AND FlagTipo=6 AND CODIGOBARRAS=@epc AND EXISTS(SELECT 1 FROM dbo.CECODIGOBARRAS s WHERE s.EMPRESA=@empresa AND s.ITEM=@item AND s.FlagTipo=3 AND s.CODIGOBARRAS=@serie AND s.REFERENCIA=@epc);`);tipo6LegadoRemovido=rem.rowsAffected[0]>0;}
 return {produto:v.produto,inseridos,confirmados:v.pares.length,movimentacao,tipo6_legado_removido:tipo6LegadoRemovido,ean_corrigido:eanCorrigido,troca_epc:troca};
}

export async function gravarCodigosDecis(pool:sql.ConnectionPool,empresa:number,d:DadosVinculo,usuarioDecis:number,opcoes:{removerTipo6Legado?:boolean;epcAnteriorConfirmado?:string}={}){
 const t=new sql.Transaction(pool);
 let ativa=false;
 try{
  await t.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
  ativa=true;
  await validarUsuarioDecis(t,usuarioDecis);
  const resultado=await gravarCodigosDecisNaTransacao(t,empresa,d,usuarioDecis,opcoes);
  await t.commit();
  ativa=false;
  return resultado;
 }catch(e){if(ativa)await t.rollback().catch(()=>{});throw e;}
}

export async function aplicarTrocaEpcConfirmada(t:sql.Transaction,empresa:number,d:DadosVinculo,anterior:string,usuario:number){
 if(!d.numero_serie||anterior===d.epc)throw new ConflitoIdentificacao('Confirmação de troca EPC inválida.');
 const series=await codigoDecis(t,empresa,d.numero_serie,true);
 if(series.length>1||series[0]&&(series[0].codigo!==d.codigo_produto||Number(series[0].tipo)!==3))throw new ConflitoIdentificacao('A série pertence a outro produto ou está duplicada.');
 const atual=series[0]?.referencia_epc;
 if(atual&&atual!==anterior&&atual!==d.epc)throw new ConflitoIdentificacao('O EPC anterior mudou depois da confirmação. Consulte novamente antes de trocar.');
 const par=await serieReferenciaEpc(t,empresa,d.epc);
 if(par&&(par.codigo!==d.codigo_produto||par.numero_serie.toUpperCase()!==d.numero_serie.toUpperCase()))throw new ConflitoIdentificacao('O novo EPC pertence a outra série.');
 const epcs=await codigoDecis(t,empresa,d.epc,true);
 if(epcs.length>1||epcs.some(r=>r.codigo!==d.codigo_produto||Number(r.tipo)!==6))throw new ConflitoIdentificacao('O novo EPC pertence a outro produto ou tipo.');
 const destino=await buscarMovimentoIdentificacao(t,empresa,d.epc,null,d.codigo_produto);
 if(destino?.numero_serie&&destino.numero_serie.toUpperCase()!==d.numero_serie.toUpperCase())throw new ConflitoIdentificacao('O novo EPC possui outra série na movimentação.');
 // O EPC anterior pode ser um EAN legado compartilhado. A troca abaixo é
 // limitada ao SKU e à série confirmada; outros equipamentos não são alterados.
 const r=await new sql.Request(t).input('empresa',sql.Int,empresa).input('item',sql.Int,Number(d.codigo_produto)).input('serie',sql.VarChar(100),d.numero_serie).input('anterior',sql.VarChar(100),anterior).input('novo',sql.VarChar(100),d.epc).input('usuario',sql.Int,usuario).query(`
 IF EXISTS(SELECT 1 FROM dbo.CEMovimentacaoCelula WITH(UPDLOCK,HOLDLOCK) WHERE Item=@item AND NumeroSerie=@serie AND FlagSituacao=1 AND NULLIF(LTRIM(RTRIM(EPC)),'') IS NOT NULL AND EPC NOT IN(@anterior,@novo)) THROW 51000,'O EPC da movimentação mudou após a confirmação.',1;
 UPDATE dbo.CECODIGOBARRAS WITH(UPDLOCK,HOLDLOCK) SET REFERENCIA=@novo,UsuarioAlteracao=@usuario,DataHoraAlteracao=GETDATE() WHERE EMPRESA=@empresa AND ITEM=@item AND FlagTipo=3 AND CODIGOBARRAS=@serie AND (REFERENCIA=@anterior OR NULLIF(LTRIM(RTRIM(REFERENCIA)),'') IS NULL);
 UPDATE dbo.CEMovimentacaoCelula WITH(UPDLOCK,HOLDLOCK) SET EPC=@novo,UsuarioAlteracao=@usuario,DataHoraAlteracao=GETDATE() OUTPUT inserted.Sequencia AS sequencia WHERE Item=@item AND NumeroSerie=@serie AND EPC=@anterior;`);
 return {epc_anterior:anterior,epc_novo:d.epc,numero_serie:d.numero_serie,usuario_decis:usuario,movimentos:r.recordset??[],confirmado_em:new Date().toISOString()};
}
