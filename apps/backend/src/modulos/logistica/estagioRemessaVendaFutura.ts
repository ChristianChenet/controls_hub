// A remessa de venda futura possui liberação independente do faturamento anterior.
export function corrigirEstagioRemessaVendaFutura(consulta:string){
 const anterior="CASE WHEN @etapa IN('EM_FATURAMENTO','EM_COTACAO') AND LI.FlagSituacao NOT IN(251,261,262)";
 const regra="L.FlagOperacao=2 AND LI.FlagSituacao IN(251,261,262) AND PI_ATUAL.FlagEstagio IN(301,351,352,401)";
 const filtro="LI.FlagSituacao IN(251,261,262) AND COALESCE(PI_ATUAL.FlagEstagio,LI.FlagSituacao) IN(251,261,262)";
 if(!consulta.includes(anterior)||!consulta.includes(filtro))throw new Error('A consulta do Workflow mudou; revise a regra da remessa de venda futura.');
 return consulta.replace(anterior,'CASE WHEN '+regra+' THEN LI.FlagSituacao WHEN '+anterior.slice('CASE WHEN '.length))
  .replace(filtro,'LI.FlagSituacao IN(251,261,262) AND (COALESCE(PI_ATUAL.FlagEstagio,LI.FlagSituacao) IN(251,261,262) OR ('+regra+'))');
}
