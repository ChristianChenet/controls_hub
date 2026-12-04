type Dados=Record<string,any>;
const normal=(v:unknown)=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9]/g,'');
export function camposFabricante(produto:Dados, atributos:{codigo:string;nome:string}[]){
 const disponiveis=new Set(atributos.map(a=>a.codigo));
 const aliases=new Map(atributos.flatMap(a=>[[normal(a.codigo),a.codigo],[normal(a.nome),a.codigo]] as [string,string][]));
 const conhecidos:Record<string,string[]>={CICLO:['CICLO'],COR:['COR'],CAPACIDADE:['CAPACIDADE_NOMINAL','CAPACIDADE','CAPACIDADE_REFRIGERACAO'],CLASSIFICACAOENERGETICA:['CLASSIFICACAO_ENERGETICA_INMETRO','CLASSIFICACAO_ENERGETICA'],FLUIDOREFRIGERANTE:['GAS_REFRIGERANTE','TIPO_GAS','FLUIDO_REFRIGERANTE'],FREQUENCIAHZ:['FREQUENCIA','FREQUENCIA_HZ'],TENSAOV:['VOLTAGEM','TENSAO','TENSAO_V','ALIMENTACAO'],VAZAODEARM3H:['VAZAO_AR'],COMPRESSOR:['TECNOLOGIA','TIPO_TECNOLOGIA_COMPRESSOR']};
 const campos:Dados={...produto};
 for(const p of [...(produto.properties??[]),...(produto.specificationGroups??[]).flatMap((g:Dados)=>g.specifications??[])])if(p.name)campos[p.name]=p.values;
 const dados:Dados={},origens:Dados={};
 for(const [k,original]of Object.entries(campos)){
  const valor=Array.isArray(original)?original.join(' | '):original;
  if(typeof valor!=='string'||!valor.trim()||/^(-|n[aã]o informado)$/i.test(valor.trim()))continue;
  const chave=normal(k);let destino=aliases.get(chave),convertido=valor;
  const medida=/^PRODUTO(EMBALADO)?(ALTURA|LARGURA|PROFUNDIDADE|PESO)(CONDENSADORA|EVAPORADORA)(CM|KG)$/.exec(chave);
  if(medida){
   const [,embalado,dimensao,unidade,medidaUnidade]=medida;
   destino=`${dimensao}_${embalado?'CE':'SE'}_${unidade==='CONDENSADORA'?'UE':'UI'}`;
   const numero=Number(valor.replace(/\s*(cm|kg)\s*$/i,'').replace(',','.'));
   if(!Number.isFinite(numero))continue;
   convertido=String(medidaUnidade==='CM'?Math.round(numero*10000)/1000:numero);
  }
  destino??=conhecidos[chave]?.find(c=>disponiveis.has(c));
  if(destino&&disponiveis.has(destino)){dados[destino]=convertido;origens[destino]={campo:k,valor_original:valor};}
 }
 if(disponiveis.has('DESCRICAO_PRODUTO')&&produto.productName){dados.DESCRICAO_PRODUTO=produto.productName;origens.DESCRICAO_PRODUTO={campo:'productName'};}
 return {dados,origens};
}
