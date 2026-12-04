function texto(valor: unknown) {
  return String(valor ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
}

export function normalizarCodigoModeloClimatizacao(valor: unknown) {
  return texto(valor).replace(/[^A-Z0-9]+/g, '').replace(/^(A[SO]KA\d{2}[CK]PB[AB])Z$/, '$1');
}

export function marcaCompativel(marcaCadastro: unknown, textoAnuncio: unknown) {
  const marcas = texto(marcaCadastro).split(/[^A-Z0-9]+/).filter(p => p.length >= 2);
  if (!marcas.length) return true;
  if (marcas.includes('AIRSTAGE')) marcas.push('FUJITSU');
  if (marcas.includes('FUJITSU')) marcas.push('AIRSTAGE');
  const palavras = new Set(texto(textoAnuncio).split(/[^A-Z0-9]+/));
  return marcas.some(marca => palavras.has(marca));
}

export function validarContextoAnuncio(descricaoCadastro: unknown, tituloAnuncio: unknown) {
  const cadastro = texto(descricaoCadastro);
  const anuncio = texto(tituloAnuncio);
  const peca = (s: string) => /^\s*(?:KIT\s+(?:DE\s+)?)?(HELICE|PLACA|MOTOR|SENSOR|VALVULA|TURBINA|COMPRESSOR|FILTRO|SUPORTE|TAMPA|CAPACITOR|CONTROLE\s+REMOTO)\b/.exec(s)?.[1];
  if (peca(anuncio) && peca(anuncio) !== peca(cadastro)) return { valido: false, motivo: 'O anuncio e de uma peca ou acessorio, nao do equipamento cadastrado.' };
  const tipo = (s: string) => /^\s*(?:UNIDADE\s+)?(CONDENSADORA|EVAPORADORA|EXTERNA|INTERNA)\b/.exec(s)?.[1];
  const normalizarTipo = (s?: string) => s === 'EXTERNA' ? 'CONDENSADORA' : s === 'INTERNA' ? 'EVAPORADORA' : s;
  const tipoCadastro = normalizarTipo(tipo(cadastro));
  const tipoAnuncio = normalizarTipo(tipo(anuncio));
  if (tipoCadastro && tipoCadastro !== tipoAnuncio) return { valido: false, motivo: 'O cadastro e de uma unidade avulsa; o anuncio nao confirma o mesmo tipo de unidade.' };
  if (!tipoCadastro && tipoAnuncio) return { valido: false, motivo: 'O anuncio e de uma unidade avulsa, nao do conjunto cadastrado.' };
  const tensoes = (s: string) => [...s.matchAll(/\b(110|115|127|220|230|380|440)\s*V(?:OLTS?)?\b/g)].map(m => m[1]);
  const tensoesCadastro = tensoes(cadastro);
  const tensoesAnuncio = tensoes(anuncio);
  if (tensoesCadastro.length && tensoesAnuncio.length && !tensoesCadastro.some(v => tensoesAnuncio.includes(v))) return { valido: false, motivo: 'A tensao do anuncio difere da tensao do cadastro.' };
  const capacidade = (s: string) => {
    const btu = /\b(\d{1,3}[.,]\d{3}|\d{4,6})\s*BTU/.exec(s);
    if (btu) return Number(btu[1].replace(/\D/g, ''));
    const tr = /\b(\d+(?:[.,]\d+)?)\s*TR\b/.exec(s);
    return tr ? Number(tr[1].replace(',', '.')) * 12000 : null;
  };
  const capacidadeCadastro = capacidade(cadastro);
  const capacidadeAnuncio = capacidade(anuncio);
  if (capacidadeCadastro && capacidadeAnuncio && capacidadeCadastro !== capacidadeAnuncio) return { valido: false, motivo: 'A capacidade do anuncio difere da capacidade do cadastro.' };
  const formato = (s: string) => /\bCASSET?TE\b/.test(s) ? 'CASSETE' : /\bTETO\b/.test(s) ? 'TETO' : /\bJANELA\b/.test(s) ? 'JANELA' : /\bDUTO\b|\bDUTADO\b|\bBUILT[ -]?IN\b/.test(s) ? 'DUTO' : /\bPORTATIL\b/.test(s) ? 'PORTATIL' : /\bHW\b|HI(?:GH)?[ -]?WALL/.test(s) ? 'HW' : '';
  if (formato(cadastro) && formato(anuncio) && formato(cadastro) !== formato(anuncio)) return { valido: false, motivo: 'O formato do equipamento no anuncio difere do cadastro.' };
  if (!tipoCadastro && /\bMULTI[ -]?SPLIT\b/.test(anuncio) && !/\bMULTI\b|MULTISPLIT/.test(cadastro)) return { valido: false, motivo: 'O anuncio e de um multi split, nao do conjunto simples cadastrado.' };
  const ciclo = (s: string) => /QUENTE\s*(?:[/ -]|E)*\s*FRIO|\bQF\b/.test(s) ? 'QF' : /SO\s+FRIO|\bFR\b/.test(s) ? 'FR' : '';
  if (ciclo(cadastro) && ciclo(anuncio) && ciclo(cadastro) !== ciclo(anuncio)) return { valido: false, motivo: 'O ciclo do anuncio difere do ciclo do cadastro.' };
  return { valido: true, motivo: '' };
}
