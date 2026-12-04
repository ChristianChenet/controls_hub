export function filtrarExatoOuContem<T extends Record<string,unknown>>(linhas:T[],busca:string,campos?:readonly string[]):T[]{
  const termo=busca.trim().toLocaleLowerCase('pt-BR');
  if(!termo)return linhas;
  const valores=(linha:T)=>(campos?campos.map(c=>linha[c]):Object.values(linha)).filter(v=>v!==null&&v!==undefined&&typeof v!=='object').map(v=>String(v).trim().toLocaleLowerCase('pt-BR'));
  const exatas=linhas.filter(l=>valores(l).some(v=>v===termo));
  return exatas.length?exatas:linhas.filter(l=>valores(l).some(v=>v.includes(termo)));
}
