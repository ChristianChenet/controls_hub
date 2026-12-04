type Dados = Record<string, unknown>;

export function primeiroValorERP(...valores: unknown[]) {
  return valores.find((valor) => valor !== null && valor !== undefined && String(valor).trim() !== '');
}

export function identificacaoERP(produto: Dados, codigo: string) {
  const fiscal = (produto.fiscal_comercial ?? {}) as Dados;
  const dados = (fiscal.DadosERP ?? {}) as Dados;
  const identificacao = (fiscal.Identificacao ?? {}) as Dados;
  if (codigo === 'SKU_CJ') return primeiroValorERP(produto.codigo_erp_decis, dados.SKU_CJ, identificacao.ITEM, produto.codigo_interno);
  if (codigo === 'DESCRICAO_PRODUTO') return primeiroValorERP(dados.DESCRICAO_PRODUTO, dados.PRODUTO, identificacao.DESCRICAO, produto.nome_comercial, produto.descricao_interna);
  return undefined;
}

export function priorizaERP(codigo: string, configuracao: Dados = {}) {
  return codigo === 'SKU_CJ' || configuracao.priorizar_erp === true || configuracao.origem === 'ERP';
}

export function atualizarValidacaoConsolidado(anterior: Dados, dados: Dados, usuarioId: number, agora = new Date().toISOString()) {
  if (typeof dados.validado === 'boolean') {
    const valor = String(dados.valor ?? anterior.valor ?? '').trim();
    if (dados.validado && !valor) throw new Error('Preencha o valor antes de validar o atributo.');
    return { validado: dados.validado, validado_em: dados.validado ? agora : null, validado_por: dados.validado ? usuarioId : null };
  }
  if (Object.prototype.hasOwnProperty.call(dados, 'valor') || typeof dados.priorizar_erp === 'boolean') {
    return { validado: false, validado_em: null, validado_por: null };
  }
  return {};
}
