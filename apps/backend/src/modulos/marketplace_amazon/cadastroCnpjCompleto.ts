import sql from 'mssql';
import { requisicao,parametrosPedido } from './decisAmazon.js';
import { planejarCadastroCnpj,dadosNotaCnpj,elegibilidadeNotaCnpj } from './regrasCadastroCnpj.js';
import { consultarJson } from './consultasAmazon.js';
import { resolverEnderecoAmazon } from './enderecoAmazon.js';
type Linha=Record<string,any>;type Registrar=(resultado:string,descricao:string,dados:unknown)=>Promise<void>;
const igual=(a:any,b:any)=>String(a??'').trim()===String(b??'').trim();
export async function aplicarCadastroCnpj(pool:sql.ConnectionPool,pedido:Linha,documento:string,dados:Linha,registrar:Registrar,simular=false){
 let retorno=dados;
 if(!String(dados.estabelecimento?.bairro??'').trim()){
  const e=dados.estabelecimento,cep=String(e?.cep??'').replace(/\D/g,'');
  if(/^\d{8}$/.test(cep)){
   const r=await resolverEnderecoAmazon(cep,[e.tipo_logradouro,e.logradouro].filter(Boolean).join(' '),consultarJson,undefined,{uf:String(e.estado?.sigla??''),cidade:String(e.cidade?.nome??''),ibge:Number(e.cidade?.ibge_id)});
   if(r.dados.uf&&String(r.dados.uf).trim()!==String(e.estado?.sigla).trim())throw Error('UF do CEP diverge do CNPJ');
   retorno={...dados,estabelecimento:{...e,bairro:r.dados.bairro||'Centro'}};
  }
 }
 const plano=planejarCadastroCnpj(retorno,documento);const tx=new sql.Transaction(pool);await tx.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);let terminou=false;const alteracoes:Linha[]=[];const ignoradas:Linha[]=[];
 try{
 if(!Number.isInteger(pedido.PEDIDOSEQUENCIAL)||pedido.PEDIDOSEQUENCIAL<1)throw Error('Sequencial do pedido não confirmado');
 const par={...parametrosPedido(pedido),PEDIDOSEQUENCIAL:pedido.PEDIDOSEQUENCIAL};
 const lock=(await requisicao(tx,{recurso:'MARKETPLACE_CNPJ:'+pedido.PESSOA}).query("DECLARE @ret INT;EXEC @ret=sys.sp_getapplock @Resource=@recurso,@LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=15000;SELECT @ret AS codigo;")).recordset[0];if(lock.codigo<0)throw Error('Cadastro CNPJ em atualização concorrente');
 const res=await requisicao(tx,par).query(`SELECT J.* FROM dbo.CGJURIDICA J WITH(UPDLOCK,HOLDLOCK) WHERE J.PESSOA=@PESSOA AND NOT EXISTS(SELECT 1 FROM dbo.CGFISICA WHERE PESSOA=@PESSOA);
 SELECT * FROM dbo.CGENDERECO WITH(UPDLOCK,HOLDLOCK) WHERE PESSOA=@PESSOA AND TIPO_ENDERECO=1;
 SELECT TIPO_ENDERECO FROM dbo.CGTIPOENDER WHERE TIPO_ENDERECO=1 AND LTRIM(RTRIM(DESCRICAO)) COLLATE Latin1_General_CI_AI='Faturamento';
 SELECT * FROM dbo.VDNOTAC WITH(UPDLOCK,HOLDLOCK) WHERE EMPRESA=@EMPRESA AND PESSOA=@PESSOA AND PEDIDO=@PEDIDOSEQUENCIAL AND ENTRADA_SAIDA='S';`);
 const rs=res.recordsets as Linha[][];
 if(rs[0].length!==1||String(rs[0][0].CNPJ??'').replace(/\D/g,'')!==documento)throw Error('CNPJ do cliente mudou ou pessoa física/jurídica ambígua');if(rs[2].length!==1)throw Error('Tipo Faturamento não confirmado no DECIS');
 const atual=rs[1][0];const campos=Object.keys(plano.endereco);const alterou=!atual||campos.some(k=>!igual(atual[k],plano.endereco[k]));
 if(alterou){alteracoes.push({tabela:'CGENDERECO',chave:{PESSOA:pedido.PESSOA,TIPO_ENDERECO:1},anterior:atual??null,novo:plano.endereco});if(!simular){const req=requisicao(tx,{pessoa:pedido.PESSOA,...plano.endereco});if(atual)await req.query(`UPDATE dbo.CGENDERECO SET ${campos.map(k=>k+'=@'+k).join(',')} WHERE PESSOA=@pessoa AND TIPO_ENDERECO=1`);else await req.query(`INSERT INTO dbo.CGENDERECO(PESSOA,TIPO_ENDERECO,${campos.join(',')}) VALUES(@pessoa,1,${campos.map(k=>'@'+k).join(',')})`);}}
 if(plano.ie&&!igual(rs[0][0].INSCRICAO_ESTADUAL,plano.ie)){alteracoes.push({tabela:'CGJURIDICA',chave:{PESSOA:pedido.PESSOA},anterior:{INSCRICAO_ESTADUAL:rs[0][0].INSCRICAO_ESTADUAL},novo:{INSCRICAO_ESTADUAL:plano.ie}});if(!simular)await requisicao(tx,{pessoa:pedido.PESSOA,ie:plano.ie}).query('UPDATE dbo.CGJURIDICA SET INSCRICAO_ESTADUAL=@ie,USUARIO_ALTERACAO=9996,DATA_ALTERACAO=GETDATE() WHERE PESSOA=@pessoa');}
 if(!plano.ie)ignoradas.push({tabela:'CGJURIDICA',motivo:'API não confirmou inscrição estadual ativa na UF cadastral '+plano.uf+'. Inscrição existente preservada; não foi marcado isento.'});
 for(const nota of rs[3]){
 const chave={EMPRESA:nota.EMPRESA,FILIAL:nota.FILIAL,PESSOA:nota.PESSOA,ENTRADA_SAIDA:nota.ENTRADA_SAIDA,NOTA_FISCAL:nota.NOTA_FISCAL,SERIE:nota.SERIE};const filtro=Object.keys(chave).map(k=>'['+k+']=@'+k).join(' AND ');
 const eletronicas=(await requisicao(tx,chave).query(`SELECT CodigoRetorno,CASE WHEN DATALENGTH(XMLAUTORIZADO)>0 THEN 1 ELSE 0 END AS xml_autorizado,CASE WHEN NULLIF(RTRIM(PROTOCOLORETORNO),'') IS NOT NULL THEN 1 ELSE 0 END AS protocolo_retorno,CASE WHEN NULLIF(RTRIM(PROTOCOLOENVIO),'') IS NOT NULL OR NULLIF(RTRIM(DATAHORAENVIO),'') IS NOT NULL THEN 1 ELSE 0 END AS envio,CASE WHEN DATALENGTH(XMLRETORNO)>0 THEN 1 ELSE 0 END AS retorno FROM dbo.VDNOTAELETRONICA WITH(UPDLOCK,HOLDLOCK) WHERE ${filtro}`)).recordset;
 const elegivel=elegibilidadeNotaCnpj(nota,eletronicas);if(!elegivel.pode){ignoradas.push({tabela:'VDNOTAC',chave,motivo:elegivel.motivo});continue;}
 const novo=dadosNotaCnpj(plano);if(Object.keys(novo).every(k=>igual(nota[k],novo[k])))continue;
 alteracoes.push({tabela:'VDNOTAC',chave,anterior:Object.fromEntries(Object.keys(novo).map(k=>[k,nota[k]])),novo});
 if(!simular){const req=requisicao(tx,{...chave,...novo});const update=await req.query(`UPDATE dbo.VDNOTAC SET ${Object.keys(novo).map(k=>'['+k+']=@'+k).join(',')},USUARIO_ALTERACAO=9996,DATA_ALTERACAO=GETDATE() WHERE ${filtro} AND FLAG_CANCELADO='N' AND NOT EXISTS(SELECT 1 FROM dbo.VDNOTAELETRONICA E WHERE E.EMPRESA=@EMPRESA AND E.FILIAL=@FILIAL AND E.PESSOA=@PESSOA AND E.ENTRADA_SAIDA=@ENTRADA_SAIDA AND E.NOTA_FISCAL=@NOTA_FISCAL AND E.SERIE=@SERIE AND (DATALENGTH(E.XMLAUTORIZADO)>0 OR NULLIF(RTRIM(E.PROTOCOLORETORNO),'') IS NOT NULL OR NULLIF(RTRIM(E.PROTOCOLOENVIO),'') IS NOT NULL OR NULLIF(RTRIM(E.DATAHORAENVIO),'') IS NOT NULL OR DATALENGTH(E.XMLRETORNO)>0 OR NULLIF(RTRIM(E.CodigoRetorno),'') IS NOT NULL))`);if(update.rowsAffected[0]!==1)throw Error('Situação da nota mudou durante a atualização; cadastro revertido');}
 }
 if(alteracoes.length&&!simular)await requisicao(tx,{pessoa:pedido.PESSOA}).query('UPDATE dbo.CGPESSOA SET USUARIO_ALTERACAO=9996,DATA_ALTERACAO=GETDATE() WHERE PESSOA=@pessoa');
 if(simular)await tx.rollback();else await tx.commit();terminou=true;
 if(!simular){for(const a of alteracoes)await registrar('SUCESSO','Endereço cadastral/faturamento e inscrição estadual do CNPJ atualizados. Entrega preservada.',{...a,origem:'CNPJ_WS',usuario:9996});for(const a of ignoradas)await registrar('IGNORADO',a.motivo,a);}
 return {simulacao:simular,alteracoes,ignoradas};
 }catch(e){if(!terminou)await tx.rollback().catch(()=>{});throw e;}
}
