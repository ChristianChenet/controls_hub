// Regras isoladas: a integração Amazon mantém seu rateio e sua execução atuais.
export function centavosMercadoLivre(valor: string): bigint {
  if (!/^-?\d{1,13}\.\d{2}$/.test(valor)) throw new Error('Valor monetário inválido');
  return BigInt(valor.replace('.', ''));
}

export function dinheiroMercadoLivre(valor: bigint): string {
  const absoluto = valor < 0n ? -valor : valor;
  if (absoluto > 999999999999999n) throw new Error('Valor excede decimal(15,2)');
  return `${valor < 0n ? '-' : ''}${absoluto / 100n}.${String(absoluto % 100n).padStart(2, '0')}`;
}

// Distribui o valor absoluto e aplica o sinal só no final. O total permanece
// exato, inclusive em comissão negativa, sem arredondamento em ponto flutuante.
export function ratearMercadoLivre(total: string, pesos: bigint[]): string[] {
  const soma = pesos.reduce((a, b) => a + b, 0n);
  if (!pesos.length || soma <= 0n || pesos.some(peso => peso < 0n)) throw new Error('Pesos de rateio inválidos');
  const original = centavosMercadoLivre(total);
  const sinal = original < 0n ? -1n : 1n;
  const valor = original * sinal;
  const partes = pesos.map((peso, indice) => ({ indice, valor: valor * peso / soma, resto: valor * peso % soma }));
  const faltante = Number(valor - partes.reduce((a, b) => a + b.valor, 0n));
  const ordem = [...partes].sort((a, b) => a.resto === b.resto ? a.indice - b.indice : a.resto > b.resto ? -1 : 1);
  for (let i = 0; i < faltante; i++) ordem[i].valor += 1n;
  return partes.map(parte => dinheiroMercadoLivre(parte.valor * sinal));
}

export function taxaAjustadaMercadoLivre(taxaOriginal: string, descontoProdutos: string): string {
  const taxa = centavosMercadoLivre(taxaOriginal);
  const desconto = centavosMercadoLivre(descontoProdutos);
  if (taxa < 0n || desconto < 0n) throw new Error('Taxa de origem e desconto devem ser não negativos');
  return dinheiroMercadoLivre(taxa - desconto);
}

export function totaisMercadoLivre(entrada: {
  produtosBrutos: string; produtosLiquidos: string; frete: string;
  totalPedido: string; taxaOriginal: string;
}) {
  const bruto = centavosMercadoLivre(entrada.produtosBrutos);
  const liquido = centavosMercadoLivre(entrada.produtosLiquidos);
  const frete = centavosMercadoLivre(entrada.frete);
  const taxa = centavosMercadoLivre(entrada.taxaOriginal);
  const total = centavosMercadoLivre(entrada.totalPedido);
  if (bruto <= 0n || liquido < 0n || bruto < liquido || frete < 0n || taxa <= 0n) {
    throw new Error('Valores da origem inconsistentes');
  }
  if (liquido + frete !== total) throw new Error('TOTAL_PEDIDO_DIVERGENTE: produtos e frete não fecham o pedido');
  const desconto = bruto - liquido;
  const tarifas = taxa - desconto;
  const ganhos = bruto + frete - taxa;
  if (ganhos < 0n) throw new Error('RECEBIMENTO_NEGATIVO: conferir valores de origem');
  if (ganhos + tarifas !== total) throw new Error('Totais financeiros divergentes');
  return {
    taxaOriginal: dinheiroMercadoLivre(taxa), descontoProdutos: dinheiroMercadoLivre(desconto),
    tarifas: dinheiroMercadoLivre(tarifas), ganhos: dinheiroMercadoLivre(ganhos),
    produtosBrutos: dinheiroMercadoLivre(bruto), produtosLiquidos: dinheiroMercadoLivre(liquido),
    frete: dinheiroMercadoLivre(frete), totalPedido: dinheiroMercadoLivre(total)
  };
}
