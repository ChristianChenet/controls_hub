export type LinhaEndereco = Record<string,any>;
const vazio=(v:unknown)=>v==null||String(v).trim()===''||(typeof v==='number'&&v===0);
const igual=(a:unknown,b:unknown)=>String(a??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().replace(/\s+/g,' ').toUpperCase()===String(b??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().replace(/\s+/g,' ').toUpperCase();
export function planejarFaturamentoPF(fisica:boolean,juridica:boolean,entrega:LinhaEndereco,atual?:LinhaEndereco) {
  if(!fisica||juridica)return {copiar:false,motivo:'Cliente não identificado exclusivamente como pessoa física',novo:{}};
  if(!vazio(atual?.LOGRADOURO))return {copiar:false,motivo:'Endereço de faturamento já preenchido',novo:{}};
  if(vazio(entrega.LogradouroObra))return {copiar:false,motivo:'Endereço de entrega sem logradouro para copiar',novo:{}};
  const pares:[string,string,number][]=[['TIPO_LOGRADOURO','TipoLogradouroObra',5],['LOGRADOURO','LogradouroObra',50],['COMPLEMENTO','ComplementoObra',50],['CIDADE','CidadeObra',50],['UF','UFObra',2],['BAIRRO','BairroObra',50],['NUMERO','NumeroObra',10]];
  const novo:LinhaEndereco={};
  for(const[destino,origem,limite]of pares){if(vazio(entrega[origem]))continue;const v=String(entrega[origem]).trim();if(v.length>limite||!/^[\u0020-\u00FF]+$/.test(v))throw new Error('FATURAMENTO_PF_CAMPO_INVALIDO: '+destino+' não cabe no campo DECIS');if(!vazio(atual?.[destino])&&!igual(atual![destino],v))throw new Error('FATURAMENTO_PF_PARCIAL_DIVERGENTE: '+destino+' já preenchido difere da entrega');if(vazio(atual?.[destino]))novo[destino]=v;}
  if(!vazio(entrega.CEPObra)){const cep=Number(entrega.CEPObra);if(!Number.isInteger(cep)||cep<1||cep>99999999)throw new Error('FATURAMENTO_PF_CEP_INVALIDO');if(!vazio(atual?.CEP)&&Number(atual!.CEP)!==cep)throw new Error('FATURAMENTO_PF_PARCIAL_DIVERGENTE: CEP já preenchido difere da entrega');if(vazio(atual?.CEP))novo.CEP=cep;}
  return {copiar:Object.keys(novo).length>0,motivo:'Endereço de entrega do pedido',novo};
}
