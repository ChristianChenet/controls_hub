type Dados = Record<string, unknown>;

export function normalizarCampoConcorrente(valor: unknown) {
  return String(valor ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '');
}

export function criarResolvedorDeParaConcorrente(regras: Dados, padrao: Record<string, string> = {}) {
  const configurado = regras.de_para && typeof regras.de_para === 'object' ? regras.de_para as Dados : {};
  const porCodigo = new Map(Object.entries(configurado).map(([origem, destino]) => [normalizarCampoConcorrente(origem), String(destino ?? '').trim()]));
  const multiplos = new Map(Object.entries((regras.de_para_multiplos ?? {}) as Dados)
    .map(([origem, destinos]) => [normalizarCampoConcorrente(origem), Array.isArray(destinos) ? destinos.map(String).map((item) => item.trim()).filter(Boolean) : []]));
  const catalogo = new Map((Array.isArray(regras.de_para_catalogo) ? regras.de_para_catalogo as Dados[] : [])
    .map((campo) => [normalizarCampoConcorrente(campo.codigo_normalizado ?? campo.campo_concorrente), campo]));
  return (origem: string) => {
    const codigo = normalizarCampoConcorrente(origem);
    const campo = catalogo.get(codigo);
    const duvida = regras.de_para_estrito === true && campo?.status === 'DUVIDA_UI_UE';
    const destinoConfigurado = Object.prototype.hasOwnProperty.call(configurado, origem)
      ? String(configurado[origem] ?? '').trim() : porCodigo.get(codigo);
    const principal = duvida ? '' : destinoConfigurado ?? (regras.de_para_estrito === true
      ? String(campo?.destino_sugerido ?? '').trim() : padrao[codigo] ?? codigo);
    const destinos = duvida ? [] : Array.from(new Set([principal, ...(multiplos.get(codigo) ?? [])].filter(Boolean)));
    const destino = destinos[0] ?? '';
    return { destino, destinos, sugestao: duvida ? String(campo?.destino_sugerido ?? '') : destino,
      status: duvida ? 'DUVIDA_UI_UE' : destino ? campo?.status === 'PROVAVEL' ? 'PROVAVEL' : 'VINCULADO' : 'SEM_DEPARA' };
  };
}

export function reconstruirDadosComparacao(persistido: Dados, regras: Dados, padrao: Record<string, string> = {}): Dados & {
  _DADOS_BRUTOS: Dados; _DEPARA_APLICADO: Record<string, string>; _DADOS_MAPEADOS: Dados;
} {
  const bruto = persistido._DADOS_BRUTOS && typeof persistido._DADOS_BRUTOS === 'object'
    ? persistido._DADOS_BRUTOS as Dados
    : Object.fromEntries(Object.entries(persistido).filter(([chave]) => !chave.startsWith('_')));
  const resolver = criarResolvedorDeParaConcorrente(regras, padrao);
  const aplicados: Record<string, string> = {};
  const multiplosAplicados: Record<string, string[]> = {};
  const mapeados: Dados = {};
  const prioridades = new Map<string, number>();
  const preferencias = (regras.de_para_preferencias ?? {}) as Dados;
  for (const [origem, valor] of Object.entries(bruto).sort(([a], [b]) => a.localeCompare(b))) {
    if (origem.startsWith('_')) continue;
    const { destino, destinos } = resolver(origem);
    if (!destino) continue;
    aplicados[origem] = destino;
    for (const codigo of destinos) {
      if (valor === null || valor === undefined || String(valor).trim() === '') continue;
      // A escolha explicita prevalece sobre aliases e destinos adicionais, independentemente da ordem da coleta.
      const prioridade = normalizarCampoConcorrente(preferencias[codigo]) === normalizarCampoConcorrente(origem) ? 100
        : (destino === codigo ? 20 : 10) + (codigo === 'DESCRICAO_PRODUTO' && normalizarCampoConcorrente(origem) === 'TITULO' ? 5 : 0);
      if (prioridade > (prioridades.get(codigo) ?? -1)) {
        mapeados[codigo] = valor;
        prioridades.set(codigo, prioridade);
      }
    }
    if (destinos.length > 1) multiplosAplicados[origem] = destinos;
  }
  const metadados = Object.fromEntries(Object.entries(persistido).filter(([chave]) => chave.startsWith('_')
    && !['_DADOS_BRUTOS', '_DEPARA_APLICADO', '_DADOS_MAPEADOS', '_DEPARA_MULTIPLOS_APLICADOS'].includes(chave)));
  return { ...(regras.de_para_estrito === true ? {} : bruto), ...mapeados,
    ...Object.fromEntries(Object.entries(bruto).filter(([chave]) => chave.startsWith('__'))), ...metadados,
    _DADOS_BRUTOS: bruto, _DEPARA_APLICADO: aplicados, _DADOS_MAPEADOS: mapeados,
    ...(Object.keys(multiplosAplicados).length ? { _DEPARA_MULTIPLOS_APLICADOS: multiplosAplicados } : {}) };
}
