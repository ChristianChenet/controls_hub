import {z} from 'zod';
import {banco} from '../../banco/conexao.js';
export async function unidadesRecebimentoCompras(empresa:number,todas=false){
 return(await banco.query('SELECT filial,descricao,ativo FROM logistica_compras_unidades WHERE empresa_id=$1 AND ($2 OR ativo) ORDER BY filial',[empresa,todas])).rows as {filial:number;descricao:string;ativo:boolean}[];
}
export async function salvarUnidadeRecebimentoCompras(empresa:number,usuario:number,body:unknown){
 const d=z.object({filial:z.coerce.number().int().positive().max(2147483647),descricao:z.string().trim().min(1).max(120),ativo:z.boolean().default(true)}).parse(body);
 await banco.query(`INSERT INTO logistica_compras_unidades(empresa_id,filial,descricao,ativo,alterado_por)
 VALUES($1,$2,$3,$4,$5) ON CONFLICT(empresa_id,filial) DO UPDATE SET descricao=EXCLUDED.descricao,
 ativo=EXCLUDED.ativo,alterado_por=EXCLUDED.alterado_por,alterado_em=now()`,[empresa,d.filial,d.descricao,d.ativo,usuario]);
 return unidadesRecebimentoCompras(empresa,true);
}
