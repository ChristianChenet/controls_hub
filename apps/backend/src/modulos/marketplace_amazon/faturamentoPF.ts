import sql from 'mssql';
import { requisicao,parametrosPedido } from './decisAmazon.js';
import { planejarFaturamentoPF } from './regrasFaturamentoPF.js';
import { consultarJson } from './consultasAmazon.js';
import { resolverEnderecoAmazon } from './enderecoAmazon.js';
type Linha=Record<string,any>;
type Registrar=(resultado:string,descricao:string,dados:unknown)=>Promise<void>;
export async function copiarFaturamentoPF(pool:sql.ConnectionPool,pedido:Linha,registrar:Registrar,simular=false) {
 const pre=(await requisicao(pool,parametrosPedido(pedido)).query(`SELECT C.* FROM dbo.VDPVENDAC C WHERE C.EMPRESA=@EMPRESA AND C.FILIAL=@FILIAL AND C.COLECAO=@COLECAO AND C.PESSOA=@PESSOA AND C.PEDIDO=@PEDIDO
 AND EXISTS(SELECT 1 FROM dbo.CGFISICA WHERE PESSOA=C.PESSOA) AND NOT EXISTS(SELECT 1 FROM dbo.CGJURIDICA WHERE PESSOA=C.PESSOA)
 AND NOT EXISTS(SELECT 1 FROM dbo.CGENDERECO E WHERE E.PESSOA=C.PESSOA AND E.TIPO_ENDERECO=1 AND NULLIF(LTRIM(RTRIM(E.LOGRADOURO)),'') IS NOT NULL)`)).recordset[0];
 if(!pre||!String(pre.LogradouroObra??'').trim())return {copiado:false};
 const municipioPre=(await requisicao(pool,{pessoa:pre.PESSOA,cep:pre.CEPObra,uf:pre.UFObra}).query('SELECT DISTINCT CODIGOMUNICIPIO FROM dbo.CGENDERECO WHERE PESSOA=@pessoa AND CEP=@cep AND UF=@uf AND CODIGOMUNICIPIO>0')).recordset;
 let geo:Record<string,any>|undefined;
 if(!String(pre.BairroObra??'').trim()||municipioPre.length!==1)geo=(await resolverEnderecoAmazon(String(pre.CEPObra??'').replace(/\D/g,'').padStart(8,'0'),String(pre.LogradouroObra),consultarJson,undefined,{uf:String(pre.UFObra??'').trim(),cidade:String(pre.CidadeObra??'').trim()})).dados;
 const tx=new sql.Transaction(pool);await tx.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);let terminou=false;
 try{
  const p=parametrosPedido(pedido);
  const trava=(await requisicao(tx,{recurso:'MARKETPLACE_FATURAMENTO_PF:'+pedido.PESSOA}).query("DECLARE @ret INT; EXEC @ret=sys.sp_getapplock @Resource=@recurso,@LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=10000; SELECT @ret AS codigo;")).recordset[0];if(trava.codigo<0)throw Error('Endereço de faturamento em atualização concorrente');
  const dados=await requisicao(tx,p).query(`SELECT C.* FROM dbo.VDPVENDAC C WITH(UPDLOCK,HOLDLOCK) WHERE C.EMPRESA=@EMPRESA AND C.FILIAL=@FILIAL AND C.COLECAO=@COLECAO AND C.PESSOA=@PESSOA AND C.PEDIDO=@PEDIDO;
    SELECT CASE WHEN EXISTS(SELECT 1 FROM dbo.CGFISICA WHERE PESSOA=@PESSOA) THEN 1 ELSE 0 END AS fisica,CASE WHEN EXISTS(SELECT 1 FROM dbo.CGJURIDICA WHERE PESSOA=@PESSOA) THEN 1 ELSE 0 END AS juridica;
    SELECT * FROM dbo.CGENDERECO WITH(UPDLOCK,HOLDLOCK) WHERE PESSOA=@PESSOA AND TIPO_ENDERECO=1;
    SELECT TIPO_ENDERECO FROM dbo.CGTIPOENDER WHERE TIPO_ENDERECO=1 AND LTRIM(RTRIM(DESCRICAO)) COLLATE Latin1_General_CI_AI='Faturamento';`);
  if(!Array.isArray(dados.recordsets)||dados.recordsets.length!==4)throw Error('Retorno de validação do endereço inválido');
  const conjuntos=dados.recordsets as Linha[][];
  const atual=conjuntos[2][0];const pessoa=conjuntos[1][0];if(conjuntos[0].length!==1)throw Error('Pedido não localizado para copiar endereço de faturamento');if(conjuntos[3].length!==1)throw Error('Tipo de endereço de faturamento não confirmado no DECIS');
  const entrega=conjuntos[0][0];const geoCompativel=geo&&Number(pre.CEPObra)===Number(entrega.CEPObra)&&String(pre.UFObra).trim()===String(entrega.UFObra).trim();
  const entregaParaCopia={...entrega,BairroObra:String(entrega.BairroObra??'').trim()||(geoCompativel?String(geo?.bairro??'').trim():'')||'Centro'};
  const plano=planejarFaturamentoPF(!!pessoa.fisica,!!pessoa.juridica,entregaParaCopia,atual);
  if(!plano.copiar){await tx.rollback();terminou=true;return {copiado:false,motivo:plano.motivo};}
  const novo={...plano.novo};
  // Aproveitar o município já confirmado no cadastro do mesmo cliente e CEP.
  if(!atual?.CODIGOMUNICIPIO&&entrega.CEPObra&&entrega.UFObra){const municipios=(await requisicao(tx,{pessoa:pedido.PESSOA,cep:entrega.CEPObra,uf:entrega.UFObra}).query('SELECT DISTINCT CODIGOMUNICIPIO FROM dbo.CGENDERECO WHERE PESSOA=@pessoa AND CEP=@cep AND UF=@uf AND CODIGOMUNICIPIO>0')).recordset;if(municipios.length===1)novo.CODIGOMUNICIPIO=municipios[0].CODIGOMUNICIPIO;}
  if(!atual?.CODIGOMUNICIPIO&&!novo.CODIGOMUNICIPIO&&geoCompativel&&/^\d{7}$/.test(String(geo?.ibge??'')))novo.CODIGOMUNICIPIO=Number(geo!.ibge);
  if(!atual?.CODIGOMUNICIPIO&&!novo.CODIGOMUNICIPIO)throw new Error('FATURAMENTO_PF_MUNICIPIO_AUSENTE: não foi possível confirmar o município da entrega');
  if(simular){await tx.rollback();terminou=true;return {simulacao:true,novo,anterior:atual??null,pedido:pedido.PEDIDO};}
  const chaves={pessoa:pedido.PESSOA,tipo:1};const req=requisicao(tx,{...chaves,...novo});const campos=Object.keys(novo);
  if(atual){const condicoes=campos.map(k=>`(${k} IS NULL OR ${typeof novo[k]==='number'?k+'=0':"NULLIF(LTRIM(RTRIM("+k+")),'') IS NULL"})`).join(' AND ');const r=await req.query(`UPDATE dbo.CGENDERECO SET ${campos.map(k=>k+'=@'+k).join(',')} WHERE PESSOA=@pessoa AND TIPO_ENDERECO=@tipo AND ${condicoes}`);if(r.rowsAffected[0]!==1)throw Error('Endereço de faturamento mudou durante a cópia');}
  else await req.query(`INSERT INTO dbo.CGENDERECO(PESSOA,TIPO_ENDERECO,${campos.join(',')}) VALUES(@pessoa,@tipo,${campos.map(k=>'@'+k).join(',')})`);
  await tx.commit();terminou=true;
  await registrar('SUCESSO','Endereço de faturamento de pessoa física preenchido com os dados da entrega. Campos existentes preservados.',{tabela:'CGENDERECO',pessoa:pedido.PESSOA,pedido:pedido.PEDIDO,tipo:1,acao:atual?'PREENCHIDO':'CRIADO',anterior:atual??null,novo,origem:'ENDERECO_ENTREGA',usuario:9996});
  return {copiado:true};
 }catch(e){if(!terminou)await tx.rollback().catch(()=>{});throw e;}
}


