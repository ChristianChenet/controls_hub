type Linha=Record<string,any>;
export function agruparMinutosExpedicao(eventos:Linha[]){
 const grupos=new Map<string,{ocorreu_em:unknown;eventos:Linha[];ordem:number}>();
 eventos.forEach((evento,indice)=>{
  const texto=String(evento.ocorreu_em??''),instante=texto?new Date(/[Zz]|[+-]\d{2}:\d{2}$/.test(texto)?texto:texto+'-03:00').getTime():NaN;
  const chave=Number.isFinite(instante)?String(Math.floor(instante/60000)):'SEM_DATA:'+indice;
  const grupo:{ocorreu_em:unknown;eventos:Linha[];ordem:number}=grupos.get(chave)??{ocorreu_em:evento.ocorreu_em,eventos:[],ordem:Number.isFinite(instante)?instante:Infinity};
  const h={...evento,produtos:(evento.produtos??[]).map((p:Linha)=>({...p}))};
  const identidade=(x:Linha)=>JSON.stringify([x.descricao,x.tipo_evento,x.usuario,x.origem,x.escopo,x.lote,x.observacao,x.operacao_separacao,x.transportadora,x.valor_frete,x.valor_servico,x.documentos??[]]);
  // Une produtos distintos da mesma ação mesmo que haja outro evento no meio.
  // Uma repetição do mesmo produto permanece como outra ação, preservando o registro.
  const anterior=h.produtos.length?grupo.eventos.find(x=>x.produtos?.length&&identidade(x)===identidade(h)&&!h.produtos.some((p:Linha)=>x.produtos.some((q:Linha)=>String(q.codigo)===String(p.codigo)))):null;
  if(anterior)anterior.produtos.push(...h.produtos);else grupo.eventos.push(h);
  grupos.set(chave,grupo);
 });
 return [...grupos.values()].sort((a,b)=>a.ordem-b.ordem);
}
