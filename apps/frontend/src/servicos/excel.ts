export function prepararDadosExcel(linhas:Record<string,any>[],colunas:{chave:string;titulo:string}[]){
 const valor=(v:any)=>v==null?'':Array.isArray(v)?v.join(', '):typeof v==='object'?JSON.stringify(v):v;
 const numericos=new Set(['quantidade','entrada','saida','saldo_series','saldo_total','diferenca','registros','capacidade','peso','cubagem','valor_total','esperado','contado','divergencia']);
 return [colunas.map(c=>c.titulo),...linhas.map(l=>colunas.map(c=>numericos.has(c.chave)&&l[c.chave]!=null&&l[c.chave]!==''&&Number.isFinite(Number(l[c.chave]))?Number(l[c.chave]):valor(l[c.chave])))];
}
export async function exportarExcel(nome:string,linhas:Record<string,any>[],colunas:{chave:string;titulo:string}[]){
 const XLSX=await import('xlsx');
 const dados=prepararDadosExcel(linhas,colunas);
 const planilha=XLSX.utils.aoa_to_sheet(dados);planilha['!cols']=colunas.map(c=>({wch:Math.min(55,Math.max(14,c.titulo.length+3))}));
 planilha['!autofilter']={ref:XLSX.utils.encode_range({s:{r:0,c:0},e:{r:linhas.length,c:Math.max(0,colunas.length-1)}})};
 const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,planilha,'Dados');
 XLSX.writeFile(wb,nome.replace(/[^\p{L}\p{N}_-]/gu,'_')+'.xlsx',{compression:true});
}
