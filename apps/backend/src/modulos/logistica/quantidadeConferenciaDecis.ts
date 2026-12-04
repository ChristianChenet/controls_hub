type L=Record<string,any>;
const q=(v:unknown)=>Number.isFinite(Number(v))?Math.abs(Number(v)):0;
export function movimentoConferenciaEfetivado(m:L){return m.situacao==='E'&&m.status_estoque==='E'&&[2902,2908].includes(Number(m.instrucao));}
// Durante a operação paralela, o Decis é a origem dos movimentos efetivados.
// A validação de novas leituras no Hub permanece independente desta apuração.
export function quantidadeRegistradaConferencia(m:L,dispensado=false){
 if(m.situacao&&m.situacao!=='E'||m.status_estoque&&m.status_estoque!=='E')return 0;
 if(movimentoConferenciaEfetivado(m))return q(m.quantidade);
 if(m.serie_ean&&!m.identificacao_aceita)return 0;
 if(dispensado)return q(m.quantidade);
 return m.quantidade_identificada!=null?q(m.quantidade_identificada):String(m.serie??m.series??'').trim()?q(m.quantidade):0;
}
export function anotarMovimentoConferenciaDecis<T extends L>(m:T):T{
 if(!movimentoConferenciaEfetivado(m))return m;
 const identificacaoInadequada=m.serie_ean||!String(m.serie??m.series??'').trim()||m.quantidade_identificada!=null&&q(m.quantidade_identificada)<q(m.quantidade);
 return {...m,quantidade_conferida_decis:q(m.quantidade),conferencia_por_movimento_decis:true,...(identificacaoInadequada?{observacao_identificacao:m.observacao_identificacao||(m.serie_ean?'Registrado com EAN no lugar do número de série. ':'Identificação individual incompleta. ')+'Quantidade considerada pelo movimento efetivado no Decis, conforme regra de operação paralela. O registro não individualiza a máquina.'}:{})};
}
