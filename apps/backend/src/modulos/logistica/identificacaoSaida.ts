import sql from 'mssql';
import {z} from 'zod';
import {abrirDecisIdentificacao,codigoDecis,codigoLido,produtoDecis,serieReferenciaEpc,consultarIdentificacaoDecis,ConflitoIdentificacao} from './identificacaoDecis.js';
import {exigirUsuarioDecis,validarUsuarioDecis} from './usuarioDecis.js';
import {obterRegrasIdentificacao,validarLeituraServidor} from './configuracaoIdentificacao.js';
import {produtosSemSerie,produtoExigeSerie} from './excecoesSerie.js';

export const identidadeSaida=z.object({epc:codigoLido.transform(v=>v.toUpperCase()).nullable().default(null),numero_serie:codigoLido.transform(v=>v.toUpperCase()).refine(v=>v.length<=50,'A série deve ter até 50 caracteres.').nullable(),ean:z.string().trim().max(100).default(''),codigo_produto:z.string().regex(/^[1-9][0-9]{0,9}$/)}).refine(d=>Boolean(d.epc||d.numero_serie),'Leia o número de série ou o EPC.').refine(d=>new Set([d.epc,d.numero_serie,d.ean].filter(Boolean).map(v=>v!.toUpperCase())).size===[d.epc,d.numero_serie,d.ean].filter(Boolean).length,'Série, EPC e EAN devem ser diferentes.');
export type IdentidadeSaida=z.infer<typeof identidadeSaida>;
export const chaveIdentidadeSaida=(l:{numero_serie:string|null;epc:string|null})=>String(l.numero_serie??l.epc??'').trim().toUpperCase();

/** Resolve a primeira leitura pelo cadastro; só usa o formato quando o código é novo. */
export async function identificarEquipamentoSaida(empresa:number,usuario:number,d:{tipo:'AUTO'|'EPC'|'SERIE'|'EAN';codigo:string}){
 const codigo=codigoLido.parse(d.codigo),a=await abrirDecisIdentificacao(empresa);
 let tipo=d.tipo;
 try{
  await validarUsuarioDecis(a.pool,await exigirUsuarioDecis(empresa,usuario));
  const rows=await codigoDecis(a.pool,a.empresa,codigo);
  if(rows.length>1)throw new ConflitoIdentificacao('Código duplicado no cadastro. Confira a identificação do equipamento.');
  if(tipo==='AUTO'){
   if(rows[0]){if(Number(rows[0].tipo)===3)tipo='SERIE';else if(Number(rows[0].tipo)===6)tipo='EPC';else throw new ConflitoIdentificacao('Foi lido um código de produto. Leia o número de série ou o EPC da máquina.');}
   else{const {regras}=await obterRegrasIdentificacao(empresa);tipo=/^\d+$/.test(codigo)&&codigo.length===regras.epc_tamanho?'EPC':'SERIE';}
  }
  if(tipo==='SERIE'){
   await validarLeituraServidor(empresa,'SERIE',codigo);
   if(rows[0]&&Number(rows[0].tipo)!==3)throw new ConflitoIdentificacao('Este código não é um número de série. Leia a identificação correta.');
   const produto=rows[0]?await produtoDecis(a.pool,a.empresa,rows[0].codigo):null;
   if(rows[0]&&!produto)throw new ConflitoIdentificacao('Série vinculada a um produto inativo. Regularize o cadastro.');
   return {tipo,identificacao:codigo,existe:!!rows[0],produto:produto?{...produto,exige_serie:produtoExigeSerie(produto.codigo,await produtosSemSerie(empresa,a))}:null,vinculo:{numero_serie:codigo,epc:rows[0]?.referencia_epc??null}};
  }
 }finally{await a.pool.close();}
 return consultarIdentificacaoDecis(empresa,{tipo,codigo},usuario);
}

async function codigoProdutoSaida(db:sql.ConnectionPool|sql.Transaction,empresa:number,codigo:string,produto:string,travar=false){
 const exatos=await codigoDecis(db,empresa,codigo,travar);if(exatos.length)return exatos;
 // Cadastros antigos podem ter espaços antes da série; consulta restrita ao SKU.
 const req=db instanceof sql.Transaction?new sql.Request(db):new sql.Request(db);
 return(await req.input('empresa',sql.Int,empresa).input('item',sql.Int,Number(produto)).input('codigo',sql.VarChar(100),codigo).query(`SELECT CONVERT(VARCHAR(80),ITEM) codigo,FlagTipo tipo,LTRIM(RTRIM(CODIGOBARRAS)) identificacao,NULLIF(LTRIM(RTRIM(REFERENCIA)),'') referencia_epc FROM dbo.CECODIGOBARRAS ${travar?'WITH(UPDLOCK,HOLDLOCK)':''} WHERE EMPRESA=@empresa AND ITEM=@item AND LTRIM(RTRIM(CODIGOBARRAS))=@codigo;`)).recordset;
}
/** Série sem EPC não altera a referência existente nem cria uma etiqueta fictícia. */
export async function validarSerieSaida(db:sql.ConnectionPool|sql.Transaction,empresa:number,d:IdentidadeSaida,travar=false){
 if(!d.numero_serie&&!d.epc)throw new ConflitoIdentificacao('Informe a série ou o EPC do equipamento.');
 const produto=await produtoDecis(db,empresa,d.codigo_produto);
 if(!produto)throw new ConflitoIdentificacao('Produto inativo ou não localizado.');
 const serie=d.numero_serie?await codigoProdutoSaida(db,empresa,d.numero_serie,d.codigo_produto,travar):[],ean=d.ean?await codigoProdutoSaida(db,empresa,d.ean,d.codigo_produto,travar):[];
 if(d.epc){const epc=await codigoDecis(db,empresa,d.epc,travar);if(epc.length>1||epc.some(r=>r.codigo!==d.codigo_produto||Number(r.tipo)!==6))throw new ConflitoIdentificacao('EPC vinculado a outro produto ou tipo.');const par=await serieReferenciaEpc(db,empresa,d.epc);if(par&&(par.codigo!==d.codigo_produto||String(par.numero_serie).trim().toUpperCase()!==d.numero_serie?.toUpperCase()))throw new ConflitoIdentificacao('EPC vinculado a outra série.');if(serie[0]?.referencia_epc&&serie[0].referencia_epc!==d.epc)throw new ConflitoIdentificacao('Série vinculada a outro EPC.');}
 if(serie.length>1||serie.some(r=>r.codigo!==d.codigo_produto||Number(r.tipo)!==3))throw new ConflitoIdentificacao('A série pertence a outro produto ou tipo de identificação. Nenhuma saída foi realizada.');
 if(d.ean&&(ean.length!==1||ean[0].codigo!==d.codigo_produto))throw new ConflitoIdentificacao('O EAN não corresponde ao produto da série. Nenhuma saída foi realizada.');
 return {produto,existe:serie.length===1};
}
export async function registrarSerieSaida(t:sql.Transaction,empresa:number,d:IdentidadeSaida,usuario:number){
 d=identidadeSaida.parse(d);
 const r=await new sql.Request(t).input('recurso',sql.NVarChar(255),`ControlSHub:SerieSaida:${empresa}:${chaveIdentidadeSaida(d)}`).query("DECLARE @r INT;EXEC @r=sys.sp_getapplock @Resource=@recurso,@LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=10000;SELECT @r resultado;");
 if(Number(r.recordset[0]?.resultado)<0)throw new Error('Outro operador está identificando esta série. Tente novamente.');
 const v=await validarSerieSaida(t,empresa,d,true);
 if(d.numero_serie&&!v.existe)await new sql.Request(t).input('empresa',sql.Int,empresa).input('produto',sql.Int,Number(d.codigo_produto)).input('serie',sql.VarChar(50),d.numero_serie).input('usuario',sql.Int,usuario).query('INSERT INTO dbo.CECODIGOBARRAS(EMPRESA,CODIGOBARRAS,ITEM,QUANTIDADE,FlagTipo,UsuarioInclusao,DataHoraInclusao,UsuarioAlteracao,DataHoraAlteracao) VALUES(@empresa,@serie,@produto,1,3,@usuario,GETDATE(),@usuario,GETDATE());');
 if(d.epc){
  if(d.numero_serie)await new sql.Request(t).input('empresa',sql.Int,empresa).input('produto',sql.Int,Number(d.codigo_produto)).input('serie',sql.VarChar(50),d.numero_serie).input('epc',sql.VarChar(100),d.epc).input('usuario',sql.Int,usuario).query("UPDATE dbo.CECODIGOBARRAS WITH(UPDLOCK,HOLDLOCK) SET REFERENCIA=@epc,UsuarioAlteracao=@usuario,DataHoraAlteracao=GETDATE() WHERE EMPRESA=@empresa AND ITEM=@produto AND FlagTipo=3 AND LTRIM(RTRIM(CODIGOBARRAS))=@serie AND (NULLIF(LTRIM(RTRIM(REFERENCIA)),'') IS NULL OR REFERENCIA=@epc);");
  else if(!(await codigoDecis(t,empresa,d.epc,true)).length)await new sql.Request(t).input('empresa',sql.Int,empresa).input('produto',sql.Int,Number(d.codigo_produto)).input('epc',sql.VarChar(100),d.epc).input('usuario',sql.Int,usuario).query('INSERT INTO dbo.CECODIGOBARRAS(EMPRESA,CODIGOBARRAS,ITEM,QUANTIDADE,FlagTipo,UsuarioInclusao,DataHoraInclusao) VALUES(@empresa,@epc,@produto,1,6,@usuario,GETDATE());');
 }
 if(d.numero_serie&&!(await validarSerieSaida(t,empresa,d,true)).existe)throw new Error('Não foi possível confirmar o cadastro da série. A operação foi revertida.');
}
