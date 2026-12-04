import {z} from 'zod';
export const divergenciaCompra=z.object({produto:z.number().int().positive(),tipo:z.enum(['FALTA','PARCIAL']),
 destino:z.enum(['OUTRA_CARGA','OUTRA_UNIDADE']).optional(),filial:z.number().int().positive().optional(),observacao:z.string().trim().max(2000).default('')});
export const avariaCompra=z.object({epc:z.string().min(1).max(100),caracteristica:z.string().trim().min(1,'Descreva a avaria.').max(500),observacao:z.string().trim().max(2000).default('')});
export type DivergenciaCompra=z.infer<typeof divergenciaCompra>;
export function validarDivergenciasCompras(produtos:{codigo:number;esperado:number;contados:number}[],divergencias:DivergenciaCompra[],unidades:number[]){
 const faltantes=produtos.filter(p=>p.contados<p.esperado);
 if(produtos.some(p=>p.contados>p.esperado))throw new Error('A quantidade conferida ultrapassa a nota. Revise antes de finalizar.');
 if(divergencias.length!==faltantes.length||new Set(divergencias.map(d=>d.produto)).size!==faltantes.length)throw new Error('Classifique a divergência de cada equipamento antes de confirmar.');
 return faltantes.map(p=>{
  const d=divergencias.find(d=>d.produto===p.codigo);if(!d)throw new Error('Classifique a diferença do produto '+p.codigo+'.');
  if(d.tipo==='PARCIAL'&&!d.destino)throw new Error('Informe onde será entregue o restante do produto '+p.codigo+'.');
  if(d.tipo==='PARCIAL'&&d.destino==='OUTRA_UNIDADE'&&(!d.filial||!unidades.includes(d.filial)))throw new Error('Selecione uma unidade de recebimento ativa.');
  return {...d,previsto:p.esperado,conferido:p.contados,pendente:p.esperado-p.contados};
 });
}
