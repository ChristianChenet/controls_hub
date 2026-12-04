export type EscopoDadosBi = {
  restrito: boolean;
  tipo: 'TODOS' | 'VENDEDOR' | 'DEPARTAMENTO' | 'BLOQUEADO';
  codigo?: string;
  nome?: string;
  motivo?: string;
};

export function resolverEscopoDadosBi(restrito: boolean, pessoa?: Record<string, any> | null): EscopoDadosBi {
  if (!restrito) return { restrito: false, tipo: 'TODOS' };
  if (pessoa?.vendedor === true) {
    const codigo = String(pessoa.codigo_decis ?? '').trim();
    if (/^\d{1,10}$/.test(codigo) && Number(codigo) <= 2147483647) return { restrito: true, tipo: 'VENDEDOR', codigo, nome: pessoa.nome };
    return { restrito: true, tipo: 'BLOQUEADO', motivo: 'Vendedor vinculado sem codigo Decis. Revise Motorista / Pessoa.' };
  }
  const departamento = String(pessoa?.departamento_codigo_decis ?? '').trim();
  if (/^\d{1,10}$/.test(departamento) && Number(departamento) <= 2147483647) return { restrito: true, tipo: 'DEPARTAMENTO', codigo: departamento, nome: pessoa?.departamento_nome };
  return { restrito: true, tipo: 'BLOQUEADO', motivo: 'Usuario sem vendedor ou departamento valido vinculado em Motorista / Pessoa.' };
}

export function codigosSelecaoBi(valor: unknown): string[] {
  const lista = Array.isArray(valor) ? valor : String(valor ?? '').split(',');
  const codigos = [...new Set(lista.map((item) => String(item).trim()).filter(Boolean))];
  if (codigos.length > 1000 || codigos.some((codigo) => !/^\d{1,10}$/.test(codigo) || Number(codigo) > 2147483647)) throw new Error('Selecione codigos validos de vendedor e departamento.');
  return codigos;
}

const marcador = /\/\*BI_ESCOPO\s+([A-Za-z_][\w]*(?:\.[A-Za-z_][\w]*)?)\s+([A-Za-z_][\w]*(?:\.[A-Za-z_][\w]*)?)\s*\*\//g;

export function prepararEscopoSqlBi(sql: string, configurado: boolean, filtros: Record<string, any>, escopo: EscopoDadosBi) {
  if (escopo.tipo === 'BLOQUEADO') throw Object.assign(new Error(escopo.motivo), { statusCode: 403 });
  const vendedores = escopo.restrito ? (escopo.tipo === 'VENDEDOR' ? [escopo.codigo!] : []) : codigosSelecaoBi(filtros.vendedores);
  const departamentos = escopo.restrito ? (escopo.tipo === 'DEPARTAMENTO' ? [escopo.codigo!] : []) : codigosSelecaoBi(filtros.departamentos);
  const temMarcador = /\/\*BI_ESCOPO\s/.test(sql);
  if ((escopo.restrito || vendedores.length || departamentos.length) && (!configurado || !temMarcador)) {
    throw new Error('Consulta sem configuracao de acesso por vendedor/departamento. Solicite a adequacao deste indicador.');
  }
  if (!configurado) return { sql, filtros };
  if (!temMarcador) throw new Error('Consulta com acesso_dados habilitado, mas sem marcador BI_ESCOPO.');
  // Os valores sao parametros; somente identificadores SQL validados pelo marcador entram no texto.
  const compilar = (campo: string, parametro: string, codigos: string[]) => codigos.length
    ? `${campo} IN (${codigos.map((_, indice) => `:${parametro}_${indice}`).join(', ')})`
    : '1 = 1';
  const texto = sql.replace(marcador, (_, vendedor: string, departamento: string) => `(${compilar(vendedor, 'bi_vendedor', vendedores)} AND ${compilar(departamento, 'bi_departamento', departamentos)})`);
  if (/\/\*BI_ESCOPO\b/.test(texto)) throw new Error('Marcador BI_ESCOPO invalido.');
  const parametros = Object.fromEntries(Object.entries(filtros).filter(([chave]) => !/^bi_(vendedor|departamento)_/.test(chave)));
  vendedores.forEach((codigo, indice) => { parametros[`bi_vendedor_${indice}`] = codigo; });
  departamentos.forEach((codigo, indice) => { parametros[`bi_departamento_${indice}`] = codigo; });
  return { sql: texto, filtros: { ...parametros, vendedores, departamentos, bi_escopo_servidor: escopo } };
}
