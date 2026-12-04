const exclusivosEmSeparacao=['origem_separacao','separador','separacao_inicial','separacao_final','coleta_inicial','coleta_final'] as const;
/** Não aplica critérios de uma operação já iniciada à fila de início. Preserva o formulário original. */
export function filtrosDaAbaSeparacao<T extends Record<string,any>>(filtros:T,aba:string):T{
 if(aba!=='AGUARDANDO')return filtros;const ativos={...filtros} as Record<string,any>;for(const campo of exclusivosEmSeparacao)ativos[campo]='';return ativos as T;
}
