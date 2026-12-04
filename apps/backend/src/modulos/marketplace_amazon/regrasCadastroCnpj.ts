export type DadosCnpj=Record<string,any>;
const texto=(v:unknown)=>String(v??'').trim().replace(/\s+/g,' ');
const digitos=(v:unknown)=>texto(v).replace(/\D/g,'');
export function reduzirRespostaCnpj(r:DadosCnpj,documento:string){
 const e=r.estabelecimento;if(!e||digitos(e.cnpj)!==documento)throw Error('CNPJ retornado diverge do cadastro');
 return {_versao_cadastro:2,razao_social:r.razao_social,estabelecimento:{cnpj:documento,tipo_logradouro:e.tipo_logradouro,logradouro:e.logradouro,numero:e.numero,complemento:e.complemento,bairro:e.bairro,cep:e.cep,estado:{sigla:e.estado?.sigla},cidade:{nome:e.cidade?.nome,ibge_id:e.cidade?.ibge_id},inscricoes_estaduais:Array.isArray(e.inscricoes_estaduais)?e.inscricoes_estaduais.map((i:DadosCnpj)=>({inscricao_estadual:i.inscricao_estadual,ativo:i.ativo,estado:{sigla:i.estado?.sigla}})):[]}};
}
export function planejarCadastroCnpj(r:DadosCnpj,documento:string){
 if(digitos(r.estabelecimento?.cnpj)!==documento)throw Error('CNPJ retornado diverge do cadastro');
 const e=r.estabelecimento,uf=texto(e.estado?.sigla).toUpperCase(),cep=digitos(e.cep),codigo=Number(e.cidade?.ibge_id);
 if(!/^[A-Z]{2}$/.test(uf)||!/^\d{8}$/.test(cep)||!Number.isInteger(codigo)||!/^\d{7}$/.test(String(codigo)))throw Error('Endereço CNPJ incompleto: conferir CEP, UF e código IBGE');
 const tipo=texto(e.tipo_logradouro),rua=texto(e.logradouro);if(!rua||!texto(e.cidade?.nome))throw Error('Endereço CNPJ sem logradouro ou município');
 const logradouro=tipo&&!rua.toUpperCase().startsWith(tipo.toUpperCase()+' ')?tipo+' '+rua:rua;
 const endereco:DadosCnpj={TIPO_LOGRADOURO:null,LOGRADOURO:logradouro,NUMERO:texto(e.numero),COMPLEMENTO:texto(e.complemento),BAIRRO:texto(e.bairro)||'Centro',CEP:Number(cep),CIDADE:texto(e.cidade.nome),UF:uf,CODIGOMUNICIPIO:codigo};
 for(const[k,max]of Object.entries({LOGRADOURO:50,NUMERO:10,COMPLEMENTO:50,BAIRRO:50,CIDADE:50,UF:2})){const v=String(endereco[k]);if(v.length>max||!/^[\u0020-\u00FF]*$/.test(v))throw Error('Endereço CNPJ não cabe em CGENDERECO.'+k);}
 const inscricoes=new Set<string>((e.inscricoes_estaduais??[]).filter((i:DadosCnpj)=>i.ativo===true&&texto(i.estado?.sigla).toUpperCase()===uf).map((i:DadosCnpj)=>texto(i.inscricao_estadual).replace(/[.\-\/\s]/g,'').toUpperCase()).filter((v:string)=>v&&v!=='ISENTO'));
 if(inscricoes.size>1)throw Error('IE_CNPJ_AMBIGUA: mais de uma inscrição ativa na UF '+uf);
 const ie=inscricoes.size===1?[...inscricoes][0]:undefined;if(ie&&!/^[A-Z0-9]{2,15}$/.test(ie))throw Error('Inscrição estadual inválida ou não cabe no campo da nota');
 return {endereco,ie,cep,uf};
}
export function elegibilidadeNotaCnpj(n:DadosCnpj,eletronicas:DadosCnpj[]){
 if(texto(n.FLAG_CANCELADO)!=='N')return {pode:false,motivo:'Nota cancelada ou situação não confirmada'};
 if(eletronicas.some(e=>Number(e.xml_autorizado)>0||Number(e.protocolo_retorno)>0))return {pode:false,motivo:'Nota com autorização ou protocolo registrado; preservada'};
 if(eletronicas.some(e=>Number(e.envio)>0||Number(e.retorno)>0||texto(e.CodigoRetorno)))return {pode:false,motivo:'Nota com transmissão ou histórico eletrônico: exige revisão antes de alterar o destinatário'};
 return {pode:true,motivo:'Nota ainda não autorizada nem transmitida'};
}
export function dadosNotaCnpj(plano:ReturnType<typeof planejarCadastroCnpj>){const e=plano.endereco;
 const novo:DadosCnpj={ENDERECO:e.LOGRADOURO,NUMEROENDERECO:e.NUMERO,Complemento:e.COMPLEMENTO,BAIRRO:e.BAIRRO,CEP:plano.cep,MUNICIPIO:e.CIDADE,UF:e.UF,CODIGOMUNICIPIO:e.CODIGOMUNICIPIO};
 if(plano.ie){novo.INSCR_ESTADUAL=plano.ie;novo.TipoInscricaoEstadual=1;} // UTipos: tTIEContribuinte = 1.
 if(novo.BAIRRO.length>30||novo.MUNICIPIO.length>40)throw Error('Endereço CNPJ não cabe no bairro ou município da nota; nenhum texto foi truncado');return novo;
}
