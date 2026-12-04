import {validarLeituraIdentificacao,type RegrasLeitura} from './validacaoLeitura.js';
/** Ajuste do leitor informado pelo operador, restrito ao EAN; séries nunca são convertidas. */
export function normalizarEanSaida(original:string,regras:RegrasLeitura){
 const v=original.trim();
 if(!validarLeituraIdentificacao('EAN',v,regras))return {codigo:v,original:v,corrigido:false};
 const candidato=v.replace(/[oO]/g,'2');
 if(candidato!==v&&!validarLeituraIdentificacao('EAN',candidato,regras))return {codigo:candidato,original:v,corrigido:true};
 return {codigo:null,original:v,corrigido:false};
}
export function eanNumericoSaida(v:string){
 if(!/^\d{8}$|^\d{12,14}$/.test(v))return false;
 let soma=0,peso=3;for(let i=v.length-2;i>=0;i--){soma+=Number(v[i])*peso;peso=peso===3?1:3;}
 return (10-soma%10)%10===Number(v.at(-1));
}
