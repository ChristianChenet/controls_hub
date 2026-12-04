export type ItemAmazon = {
  sku: string; item: string; conjunto: number; quantidade: string;
  preco: string; envio: string; tarifa: string; ganhos: string;
  linhasEmail?: number; promocao?: string;
};
export type PedidoAmazon = { pedidoAmazon: string; itens: ItemAmazon[]; tarifas: string; ganhos: string; promocoes?: string };

// Usado no histórico antes de validar os itens, para erros também serem pesquisáveis pelo pedido.
export function extrairIdPedidoAmazon(texto: string) {
  const corpo = texto.replace(/\u00a0/g, ' ').replace(/^[ \t]*(?:>[ \t]*)+/gm, '');
  const ids = new Set([...corpo.matchAll(/^[ \t]*ID do pedido:[ \t]*(\d{3}-\d{7}-\d{7})\b/gmi)].map(campo => campo[1]));
  return ids.size === 1 ? [...ids][0] : null;
}

export function centavos(valor: string) {
  if (!/^-?\d{1,13}\.\d{2}$/.test(valor)) throw new Error('Valor monetário inválido');
  return BigInt(valor.replace('.', ''));
}

export function dinheiro(valor: bigint) {
  const absoluto = valor < 0n ? -valor : valor;
  if (absoluto > 999999999999999n) throw new Error('Valor excede numeric(15,2)');
  return `${valor < 0n ? '-' : ''}${absoluto / 100n}.${String(absoluto % 100n).padStart(2, '0')}`;
}

export function extrairAmazon(texto: string): PedidoAmazon | null {
  const corpo = texto.replace(/^\uFEFF/, '').normalize('NFC').trim();
  if (!corpo.startsWith('Parabéns, você tem um novo pedido na Amazon!')) return null;
  const linhas = corpo.split(/\r?\n/).map(linha => linha.trim());
  function campo(bloco: string[], nome: string) {
    const campos = bloco.filter(linha => linha.startsWith(nome + ':'));
    if (campos.length !== 1) throw new Error(`Campo ausente ou duplicado: ${nome}`);
    const valor = campos[0].slice(nome.length + 1).trim();
    if (!valor) throw new Error(`Campo vazio: ${nome}`);
    return valor;
  }
  function moeda(bloco: string[], nome: string, absoluto = false) {
    const valor = campo(bloco, nome).replace(/^(-?)BRL\s+/, '$1');
    const numero = centavos(valor);
    return dinheiro(absoluto && numero < 0n ? -numero : numero);
  }
  const pedidoAmazon = campo(linhas, 'ID do pedido');
  if (!/^\d{3}-\d{7}-\d{7}$/.test(pedidoAmazon)) throw new Error('ID Amazon inválido');
  const blocos: string[][] = [];
  for (const linha of linhas) {
    if (linha.startsWith('Data de envio:')) blocos.push([]);
    if (blocos.length) blocos[blocos.length - 1].push(linha);
  }
  if (!blocos.length) throw new Error('Pedido sem blocos de itens');
  const linhasItens = blocos.map(bloco => {
    const sku = campo(bloco, 'SKU');
    const identificador = /^(\d+)-AAC\d*(?:SC)?$/i.exec(sku);
    if (!identificador || Number(identificador[1]) > 2147483647) throw new Error(`SKU sem conjunto reconhecido: ${sku}`);
    const item = campo(bloco, 'Item');
    const quantidade = campo(bloco, 'Quantidade');
    if (sku.length > 60 || item.length > 500 || !/^[1-9]\d*$/.test(quantidade)) throw new Error('Descrição ou quantidade inválida');
    const preco = moeda(bloco, 'Preço');
    const tarifa = moeda(bloco, 'Tarifas da Amazon', true);
    const ganhos = moeda(bloco, 'Seus ganhos');
    const possuiEnvio = bloco.some(linha => linha.startsWith('Envio:'));
    const promocao = bloco.some(linha => linha.startsWith('Promoções:')) ? moeda(bloco,'Promoções',true) : '0.00';
    const envio = possuiEnvio ? moeda(bloco,'Envio') : '0.00';
    // A Amazon omite Envio nos e-mails sem frete. Só aceita zero se os totais comprovarem.
    if (!possuiEnvio && centavos(preco) - centavos(promocao) - centavos(tarifa) !== centavos(ganhos)) {
      throw new Error('Envio ausente e valores do item não comprovam frete zero');
    }
    if (centavos(promocao)>centavos(preco)) throw new Error('Promoção maior que o preço do item');
    if (centavos(promocao)>0n && centavos(preco)-centavos(promocao)+centavos(envio)-centavos(tarifa)!==centavos(ganhos)) throw new Error('Valores do item não conciliam preço, promoção, envio, tarifa e ganhos');
    return { sku, item, conjunto: Number(identificador[1]), quantidade, preco,promocao,
      envio, tarifa, ganhos };
  });
  const porSku = new Map<string, ItemAmazon>();
  for (const linha of linhasItens) {
    const chave = linha.sku.toUpperCase();
    const anterior = porSku.get(chave);
    if (!anterior) { porSku.set(chave, { ...linha, linhasEmail: 1 }); continue; }
    if (normalizarNome(anterior.item) !== normalizarNome(linha.item)) throw new Error('Descrições divergentes para o mesmo SKU: ' + linha.sku);
    anterior.quantidade = String(BigInt(anterior.quantidade) + BigInt(linha.quantidade));
    for (const campo of ['preco', 'envio', 'tarifa', 'ganhos'] as const) anterior[campo] = dinheiro(centavos(anterior[campo]) + centavos(linha[campo]));
    anterior.promocao = dinheiro(centavos(anterior.promocao ?? '0.00') + centavos(linha.promocao ?? '0.00'));
    anterior.linhasEmail = (anterior.linhasEmail ?? 1) + 1;
  }
  const itens = [...porSku.values()];
  if (new Set(itens.map(item => item.conjunto)).size !== itens.length) throw new Error('Conjunto repetido com SKUs diferentes no e-mail');
  return { pedidoAmazon, itens, promocoes:dinheiro(itens.reduce((soma,item)=>soma+centavos(item.promocao ?? '0.00'),0n)), tarifas: dinheiro(itens.reduce((soma, item) => soma + centavos(item.tarifa), 0n)),
    ganhos: dinheiro(itens.reduce((soma, item) => soma + centavos(item.ganhos), 0n)) };
}

// Pesos inteiros em 1/10000. O resto em centavos vai para a maior fração, por sequência estável.
export function ratear(total: string, pesos: bigint[]) {
  const soma = pesos.reduce((a, b) => a + b, 0n);
  if (!pesos.length || soma <= 0n || pesos.some(peso => peso < 0n)) throw new Error('Pesos de rateio inválidos');
  const valor = centavos(total);
  if (valor < 0n) throw new Error('Rateio negativo');
  const partes = pesos.map((peso, indice) => ({ indice, valor: valor * peso / soma, resto: valor * peso % soma }));
  const faltante = Number(valor - partes.reduce((a, b) => a + b.valor, 0n));
  const ordem = [...partes].sort((a, b) => a.resto === b.resto ? a.indice - b.indice : a.resto > b.resto ? -1 : 1);
  for (let i = 0; i < faltante; i++) ordem[i].valor += 1n;
  return partes.map(parte => dinheiro(parte.valor));
}

export function documentoValido(documento: string) {
  if (!/^\d{11}$|^\d{14}$/.test(documento) || /^(\d)\1+$/.test(documento)) return false;
  const digito = (base: string, pesos: number[]) => {
    const resto = [...base].reduce((soma, numero, indice) => soma + Number(numero) * pesos[indice], 0) % 11;
    return resto < 2 ? 0 : 11 - resto;
  };
  const pesos = documento.length === 11 ? [10,9,8,7,6,5,4,3,2] : [5,4,3,2,9,8,7,6,5,4,3,2];
  const base = documento.slice(0, -2);
  const primeiro = digito(base, pesos);
  const segundo = digito(base + primeiro, documento.length === 11 ? [11,...pesos] : [6,...pesos]);
  return documento.endsWith(String(primeiro) + segundo);
}

export function normalizarNome(nome: string) {
  return nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().replace(/\s+/g, ' ').toUpperCase();
}


// A promoção já está no desconto comercial do DECIS. Valida sem gravar novo desconto.
export function validarPromocaoDescontoAmazon(email: PedidoAmazon, totais: {bruto:string;liquido:string;frete:string;total:string}) {
  const promocao=centavos(email.promocoes ?? '0.00');
  if(promocao===0n)return;
  if(centavos(totais.bruto)-centavos(totais.liquido)!==promocao)throw new Error('PROMOCAO_DESCONTO_DIVERGENTE: promoção do e-mail não corresponde ao desconto dos produtos no DECIS');
  if(email.itens.reduce((s,i)=>s+centavos(i.preco),0n)!==centavos(totais.bruto))throw new Error('PROMOCAO_PRECO_DIVERGENTE: conferir preço bruto dos produtos');
  if(email.itens.reduce((s,i)=>s+centavos(i.envio),0n)!==centavos(totais.frete))throw new Error('PROMOCAO_FRETE_DIVERGENTE: conferir frete do pedido');
  if(centavos(email.ganhos)+centavos(email.tarifas)!==centavos(totais.total))throw new Error('PROMOCAO_TOTAL_DIVERGENTE: recebimento e comissão não conciliam com o total do pedido');
}
