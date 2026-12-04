import { z } from 'zod';

// Same equipment-set categories used by Cadastro Centralizado.
export const tiposConjuntoSqlWms = "'CONJUNTO','KIT','PRODUTO_CONJUNTO','CONJUNTO_ERP','SPLIT_HI_WALL','PISO_TETO','CASSETE_1_VIA','CASSETE_2_VIAS','CASSETE_4_VIAS','CASSETE_COMPACTO','DUTADO','MULTI_SPLIT','VRF','CHILLER','FAN_COIL','UTA','JANELA','PORTATIL'";

const codigo = z.string().trim().toUpperCase().regex(/^[A-Z0-9]+$/).max(30);
export const enderecoWmsSchema = z.object({
  filial: codigo, nome_filial: z.string().trim().min(1).max(180),
  barracao: codigo, descricao_barracao: z.string().trim().max(180).default(''),
  corredor: codigo, descricao_corredor: z.string().trim().max(180).default(''),
  prateleira: codigo, descricao_prateleira: z.string().trim().max(180).default(''),
  celula: z.string().regex(/^[12][0-9][0-9]{2}$/),
  descricao_posicao: z.string().trim().max(180).default(''),
  capacidade: z.coerce.number().positive().max(1000000).nullable().default(null)
});
export function decomporCelula(celula: string) {
  if (!/^[12][0-9][0-9]{2}$/.test(celula)) throw new Error('Celula deve conter posicao no apartamento (1/2), andar e apartamento com dois digitos.');
  return { lado: Number(celula[0]), andar: Number(celula[1]), apartamento: Number(celula.slice(2)) };
}
export function codigoLocalizacao(dados: Pick<z.infer<typeof enderecoWmsSchema>, 'filial'|'barracao'|'prateleira'|'celula'>) {
  const { lado, andar, apartamento } = decomporCelula(dados.celula);
  return `F${dados.filial}B${dados.barracao}${dados.prateleira}${andar}${String(apartamento).padStart(2, '0')}${lado}`;
}
export function normalizarEpc(valor: unknown) {
  const epc = String(valor ?? '').trim().toUpperCase();
  if (epc && (!/^[A-F0-9]+$/.test(epc) || epc.length % 2 || epc.length < 8 || epc.length > 128)) throw new Error('EPC invalido: informe o hexadecimal completo da etiqueta.');
  return epc;
}
export const transferenciaWmsSchema = z.object({
  chave: z.string().uuid(), estoque_id: z.coerce.number().int().positive(),
  destino_id: z.coerce.number().int().positive(), quantidade: z.coerce.number().positive().max(1000000),
  motivo: z.string().trim().min(3).max(500)
});
export const sessaoWmsSchema = z.object({ tipo: z.enum(['INVENTARIO','BALANCO']), filial: codigo,
  descricao: z.string().trim().min(3).max(180), estoque_ids: z.array(z.coerce.number().int().positive()).max(5000).default([])
}).refine(d => d.tipo !== 'BALANCO' || d.estoque_ids.length > 0, 'Defina os itens do balanco antes de contar.');
export const contagemWmsSchema = z.object({ chave: z.string().uuid(), estoque_id: z.coerce.number().int().positive(), quantidade: z.coerce.number().nonnegative().max(1000000) });
