export function analisarSequenciaEpcs(epcs:readonly string[],inicioInformado?:string|null,fimInformado?:string|null){
 const numericos=epcs.map(e=>String(e??'').trim()).filter(e=>/^\d+$/.test(e));
 const contagens=new Map<string,number>();for(const e of numericos)contagens.set(e,(contagens.get(e)??0)+1);
 const ordenados=[...contagens.keys()].sort((a,b)=>BigInt(a)<BigInt(b)?-1:BigInt(a)>BigInt(b)?1:0);
 const sugeridoInicial=ordenados[0]??'',sugeridoFinal=ordenados[ordenados.length-1]??'';
 const inicial=(inicioInformado??sugeridoInicial).trim(),final=(fimInformado??sugeridoFinal).trim();
 const base={inicial,final,sugeridoInicial,sugeridoFinal,distintos:ordenados.length,duplicados:ordenados.filter(e=>Number(contagens.get(e))>1),ausentes:[] as string[],foraDaFaixa:[] as string[],totalFaixa:0,bipadosNaFaixa:0,erro:''};
 if(!inicial&&!final)return base;
 if(!/^\d+$/.test(inicial)||!/^\d+$/.test(final)||inicial.length!==final.length||numericos.some(e=>e.length!==inicial.length))return {...base,erro:'Leia os EPCs completos, com a mesma quantidade de dígitos das etiquetas.'};
 const primeiro=BigInt(inicial),ultimo=BigInt(final);
 if(primeiro>ultimo)return {...base,erro:'O EPC inicial precisa ser menor ou igual ao EPC final.'};
 const total=ultimo-primeiro+1n;
 if(total>10000n)return {...base,erro:'Confira os limites. Consulte até 10.000 etiquetas por intervalo.'};
 const lidos=new Set(ordenados),ausentes:string[]=[];
 for(let e=primeiro;e<=ultimo;e++){const codigo=e.toString().padStart(inicial.length,'0');if(!lidos.has(codigo))ausentes.push(codigo);}
 const foraDaFaixa=ordenados.filter(e=>BigInt(e)<primeiro||BigInt(e)>ultimo);
 return {...base,totalFaixa:Number(total),bipadosNaFaixa:ordenados.length-foraDaFaixa.length,ausentes,foraDaFaixa};
}
