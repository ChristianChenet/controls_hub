// Pure rules shared by the API and the browser so both validate the same reading.
export type TipoLeituraIdentificacao='EPC'|'SERIE'|'EAN';
export type RegrasLeitura={epc_tamanho:number;ean_tamanho:number;ean_validar_digito:boolean;serie_exigir_letra:boolean};
export const regrasLeituraPadrao:RegrasLeitura={epc_tamanho:24,ean_tamanho:13,ean_validar_digito:true,serie_exigir_letra:true};
export function validarLeituraIdentificacao(tipo:TipoLeituraIdentificacao,valor:string,regras:RegrasLeitura):string|null{
 const v=valor.trim();if(!v)return `Leia ${tipo==='SERIE'?'o número de série':`o ${tipo}`}.`;
 if(v.length>100||/[\x00-\x1F\x7F]/.test(v))return 'Código com tamanho ou caracteres inválidos.';
 if(tipo==='EPC'){
  if(v.length!==regras.epc_tamanho)return `O EPC deve ter exatamente ${regras.epc_tamanho} caracteres. Foram lidos ${v.length}.`;
  if(!/^\d+$/.test(v))return 'EPC inválido. Leia um código formado somente por números.';
 }
 if(tipo==='SERIE'&&regras.serie_exigir_letra&&!/\p{L}/u.test(v))return 'O número de série precisa conter pelo menos uma letra. Confira se não foi lido o EAN ou o EPC.';
 if(tipo==='EAN'){
  if(!/^\d+$/.test(v))return 'EAN inválido. Leia um código formado somente por números.';
  if(v.length!==regras.ean_tamanho)return `O EAN deve ter exatamente ${regras.ean_tamanho} dígitos. Foram lidos ${v.length}.`;
  if(regras.ean_validar_digito){let soma=0,peso=3;for(let i=v.length-2;i>=0;i--){soma+=Number(v[i])*peso;peso=peso===3?1:3;}if((10-soma%10)%10!==Number(v[v.length-1]))return 'EAN inválido: o dígito verificador não confere. Faça a leitura novamente.';}
 }
 return null;
}
