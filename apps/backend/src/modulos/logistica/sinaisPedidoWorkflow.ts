export const etapasAlertaCancelamento:string[]=['AGUARDANDO_ALOCACAO','EM_APROVACAO','EM_COTACAO','EM_FATURAMENTO','AGUARDANDO_SEPARACAO','EM_SEPARACAO','SEPARADO','EM_CARGA'];
export const etapasComConferencia:string[]=['SEPARADO','EM_CARGA','AGUARDANDO_RETIRADA','CTE_EMITIDO','ENTREGUE_RETIRADA','AGUARDANDO_RETORNO','AGUARDANDO_CANCELAMENTO_DEVOLUCAO','DEVOLUCAO'];
export function possivelCancelamento(...observacoes:unknown[]){return observacoes.some(v=>/\b(?:DEVOLVIDO|DEVOLUCAO|CANCELAMENTO|CANCELAR|CANCELADO|BARRAR\s+ENTREGA)\b/.test(String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase()));}
export const estruturaConferenciasCardsWorkflow=`CREATE TABLE IF NOT EXISTS logistica_expedicao_conferencias_cards(
 empresa_id bigint NOT NULL,pedido_sequencial bigint NOT NULL,lote bigint NOT NULL,dados jsonb NOT NULL,processado_em timestamptz NOT NULL DEFAULT clock_timestamp(),PRIMARY KEY(empresa_id,pedido_sequencial,lote));`;
type L=Record<string,any>;
export function resumoConferenciaCard(itens:L[]){
 const numero=(v:any)=>Number.isFinite(Number(v))?Number(v):0;
 const esperado=itens.reduce((s,i)=>s+numero(i.esperada_lote??i.quantidade),0),conferido=itens.reduce((s,i)=>s+numero(i.conferida_atual),0);
 const ultima=itens.map(i=>String(i.ultima_conferencia??'')).filter(v=>/^\d{4}-\d{2}-\d{2}T/.test(v)).sort().at(-1)??null;
 const completa=itens.length>0&&esperado>0&&itens.every(i=>Math.abs(numero(i.conferida_atual)-numero(i.esperada_lote??i.quantidade))<0.000001);
 return {conferencia_completa:completa,ultima_conferencia_em:completa?ultima:null,quantidade_esperada:esperado,quantidade_conferida:conferido};
}
export async function salvarConferenciasProcessadas(c:{query:(...args:any[])=>Promise<any>},empresa:number,avaliados:L[],ids:number[]){
 await c.query(estruturaConferenciasCardsWorkflow);
 const linhas=avaliados.filter(a=>Number(a.lote)>0).map(a=>({pedido_sequencial:Number(a.pedido_sequencial),lote:Number(a.lote),dados:resumoConferenciaCard(a.itens??[])}));
 await c.query(`UPDATE logistica_expedicao_conferencias_cards SET dados=dados||'{"conferencia_completa":false,"ultima_conferencia_em":null}'::jsonb,processado_em=clock_timestamp() WHERE empresa_id=$1 AND pedido_sequencial=ANY($2::bigint[]) AND NOT EXISTS(SELECT 1 FROM jsonb_to_recordset($3::jsonb) N(pedido_sequencial bigint,lote bigint) WHERE N.pedido_sequencial=logistica_expedicao_conferencias_cards.pedido_sequencial AND N.lote=logistica_expedicao_conferencias_cards.lote)`,[empresa,ids,JSON.stringify(linhas)]);
 for(let k=0;k<linhas.length;k+=500)await c.query(`INSERT INTO logistica_expedicao_conferencias_cards SELECT $1,N.pedido_sequencial,N.lote,N.dados,clock_timestamp() FROM jsonb_to_recordset($2::jsonb) N(pedido_sequencial bigint,lote bigint,dados jsonb) ON CONFLICT(empresa_id,pedido_sequencial,lote) DO UPDATE SET dados=excluded.dados,processado_em=excluded.processado_em`,[empresa,JSON.stringify(linhas.slice(k,k+500))]);
 await c.query(`UPDATE logistica_expedicao_cards C SET dados=C.dados||jsonb_build_object('conferencia_completa',D.dados->'conferencia_completa','ultima_conferencia_em',D.dados->'ultima_conferencia_em') FROM logistica_expedicao_conferencias_cards D WHERE C.empresa_id=$1 AND D.empresa_id=C.empresa_id AND D.pedido_sequencial=(C.dados->>'pedido_sequencial')::bigint AND D.lote=C.lote AND D.pedido_sequencial=ANY($2::bigint[]) AND C.etapa=ANY($3::text[])`,[empresa,ids,etapasComConferencia]);
}
