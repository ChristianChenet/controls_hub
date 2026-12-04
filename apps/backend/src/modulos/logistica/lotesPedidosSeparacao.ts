import {z} from 'zod';
import {banco} from '../../banco/conexao.js';
export async function lotesPedidosSeparacao(empresa:number,query:unknown){
 const d=z.object({pedido_sequencial:z.coerce.number().int().positive().optional(),impressao_id:z.coerce.number().int().positive().optional()}).refine(q=>Boolean(q.pedido_sequencial)!==Boolean(q.impressao_id),'Informe o pedido ou o documento da separação.').parse(query);
 const{rows}=await banco.query(`SELECT I.id,I.tipo,I.status,I.criado_em,I.confirmado_em,
  (SELECT jsonb_agg(jsonb_build_object('pedido',P->>'pedido','filial',P->>'filial') ORDER BY O)
   FROM jsonb_array_elements(I.pedidos) WITH ORDINALITY AS L(P,O)) AS pedidos
 FROM logistica_separacao_impressoes I WHERE I.empresa_id=$1 AND I.status='CONFIRMADA'
 AND ($2::bigint IS NULL OR EXISTS(SELECT 1 FROM logistica_separacao_eventos E WHERE E.empresa_id=$1 AND E.pedido_sequencial=$2 AND E.impressao_id=I.id))
 AND ($3::bigint IS NULL OR I.id=$3) ORDER BY I.id DESC LIMIT 50`,[empresa,d.pedido_sequencial??null,d.impressao_id??null]);
 return {lotes:rows.map(l=>({...l,total_pedidos:new Set((l.pedidos??[]).map((p:{pedido:string})=>p.pedido)).size}))};
}
