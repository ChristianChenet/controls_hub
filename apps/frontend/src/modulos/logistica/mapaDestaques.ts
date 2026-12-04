export function localizarPosicoes<T extends {id:unknown;localizacao:string}>(posicoes:T[],busca:string):Set<string>{
 const termo=busca.trim().toLocaleLowerCase('pt-BR');
 if(!termo)return new Set();
 const exatas=posicoes.filter(p=>p.localizacao.toLocaleLowerCase('pt-BR')===termo);
 return new Set((exatas.length?exatas:posicoes.filter(p=>p.localizacao.toLocaleLowerCase('pt-BR').includes(termo))).map(p=>String(p.id)));
}
export function filtrarMapa<T extends {id:unknown;localizacao:string;prateleira:string;corredor:unknown;andar:unknown;quantidade:unknown}>(posicoes:T[],filtros:{prateleira:string;corredor:string;andar:string},busca:string){
 const visiveis=posicoes.filter(p=>(!filtros.prateleira||p.prateleira===filtros.prateleira)&&(!filtros.corredor||String(p.corredor)===filtros.corredor)&&(!filtros.andar||String(p.andar)===filtros.andar));
 const destaques=localizarPosicoes(visiveis,busca);
 const resumo=busca.trim()?visiveis.filter(p=>destaques.has(String(p.id))):visiveis;
 const ocupadas=resumo.filter(p=>Number(p.quantidade)>0).length;
 return {visiveis,destaques,resumo,ocupadas};
}
