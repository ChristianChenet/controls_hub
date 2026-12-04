import sql from 'mssql';
import { banco } from '../../banco/conexao.js';
import { centavos, ratear, validarPromocaoDescontoAmazon, type PedidoAmazon } from './regrasAmazon.js';

type Linha = Record<string, any>;
const chave = ['EMPRESA', 'FILIAL', 'COLECAO', 'PESSOA', 'PEDIDO'];
const condicao = chave.map(campo => `[${campo}]=@${campo}`).join(' AND ');
const usuario = 9996;
export const modelo = { empresa: 1, pessoa: 177102, titulo: 764535 };

export async function abrirDecisAmazon(empresa: number) {
  const conexao = (await banco.query(`SELECT * FROM pim_conexoes_sqlserver
    WHERE empresa_id=$1 AND ativo AND id=$2`, [empresa, Number(process.env.AMAZON_CONEXAO_DECIS_ID ?? 1)])).rows[0];
  if (!conexao) throw new Error('Conexão DECIS ausente para a empresa');
  return new sql.ConnectionPool({
    server: conexao.host, port: Number(conexao.porta || 1433), database: conexao.banco,
    user: conexao.usuario, password: conexao.senha,
    options: { encrypt: Boolean(conexao.opcoes?.encrypt ?? false), trustServerCertificate: conexao.opcoes?.trustServerCertificate !== false },
    connectionTimeout: 10000, requestTimeout: 60000
  }).connect();
}

export function requisicao(origem: sql.ConnectionPool | sql.Transaction, valores: Linha = {}) {
  const req = origem.request();
  for (const [nome, valor] of Object.entries(valores)) {
    if (typeof valor === 'string' && nome === 'amazon') req.input(nome, sql.VarChar(19), valor);
    else if (typeof valor === 'string') req.input(nome, sql.NVarChar(sql.MAX), valor);
    else if (typeof valor === 'number' && Number.isInteger(valor)) req.input(nome, sql.Int, valor);
    else if (valor instanceof Date) req.input(nome, sql.DateTime, valor);
    else req.input(nome, valor);
  }
  return req;
}

export function parametrosPedido(pedido: Linha) {
  return Object.fromEntries(chave.map(campo => [campo, pedido[campo]]));
}

async function inserir(tx: sql.Transaction, tabela: string, valores: Linha) {
  if (!/^(CRTITULO|CPTITULO|CPRATEIO|CRRATEIO|CRCOMISSAOTITULO|CROBSERVACAOTITULO|CPOBSERVACAOTITULO)$/.test(tabela)) throw new Error('Tabela não permitida');
  const campos = Object.keys(valores);
  if (campos.some(campo => !/^[A-Za-z_]+$/.test(campo))) throw new Error('Coluna inválida');
  const req = new sql.Request(tx);
  campos.forEach((campo, indice) => {
    const valor = valores[campo];
    if (typeof valor === 'string' && /^(VALOR|VALORORIGINAL|VALORPAGO|VALORCHEQUE)$/i.test(campo)) {
      // O driver recebe texto decimal, e o SQL faz a conversão sem float intermediário.
      req.input('p' + indice, sql.VarChar(40), valor);
    } else if (typeof valor === 'string') req.input('p' + indice, sql.NVarChar(sql.MAX), valor);
    else req.input('p' + indice, valor);
  });
  await req.query(`INSERT INTO dbo.[${tabela}] (${campos.map(campo => '[' + campo + ']').join(',')})
    VALUES (${campos.map((campo, indice) => /^(VALOR|VALORORIGINAL|VALORPAGO|VALORCHEQUE)$/i.test(campo)
      ? 'CONVERT(DECIMAL(15,2),@p' + indice + ')' : '@p' + indice).join(',')})`);
}

function copiar(linha: Linha, campos: string) {
  return Object.fromEntries(campos.split(' ').filter(Boolean).map(campo => [campo, linha[campo] ?? null]));
}

export function ajusteTituloExistente(linha: Linha, valor: string, comissao: boolean, cp = false): Linha {
  if (centavos(linha.valor_decimal) === centavos(valor)) return {};
  const pago = linha.pago_decimal == null ? 0n : centavos(linha.pago_decimal);
  const alteracao: Linha = { VALOR: valor, VALORORIGINAL: valor };
  if (pago || linha.DATAPAGAMENTO) {
    if (!comissao || !linha.DATAPAGAMENTO || pago !== centavos(linha.valor_decimal)) {
      throw new Error('TITULO_COM_BAIXA_DIVERGENTE: conferir recebimento ou pagamento parcial antes de ajustar o valor');
    }
    alteracao.VALORPAGO = valor;
  }
  if (cp && linha.cheque_decimal != null) {
    const cheque = centavos(linha.cheque_decimal);
    if (cheque && cheque !== centavos(linha.valor_decimal)) throw new Error('CP_VALORCHEQUE_DIVERGENTE');
    if (cheque) alteracao.VALORCHEQUE = valor;
  }
  return alteracao;
}

async function atualizarTituloExistente(tx: sql.Transaction, tabela: 'CRTITULO' | 'CPTITULO', existente: Linha,
  novo: Linha, simular: boolean, alteracoes: Linha[]) {
  const cp = tabela === 'CPTITULO';
  const pessoa = cp ? 'FORNECEDOR' : 'CLIENTE';
  const parametros = copiar(existente, pessoa + ' EMPRESA TITULO PARCELA');
  const filtro = `${pessoa}=@${pessoa} AND EMPRESA=@EMPRESA AND TITULO=@TITULO AND PARCELA=@PARCELA`;
  if (!simular) {
    const campos = ['VALOR', 'VALORORIGINAL', 'VALORPAGO', 'VALORCHEQUE'].filter(c => Object.hasOwn(novo, c));
    const atualizacao = await requisicao(tx, { ...parametros, ...novo }).query(`UPDATE dbo.${tabela}
      SET ${campos.map(c => c + '=CONVERT(DECIMAL(15,2),@' + c + ')').join(',')},
      USUARIOALTERACAO=9996,${cp ? 'DATAALTERACAO' : 'DATAHORAALTERACAO'}=GETDATE() WHERE ${filtro}`);
    if (atualizacao.rowsAffected[0] !== 1) throw new Error('Título alterado de forma concorrente');
  }
  const tabelaRateio = cp ? 'CPRATEIO' : 'CRRATEIO';
  const rateios = (await requisicao(tx, parametros).query(`SELECT *,CONVERT(VARCHAR(40),CONVERT(DECIMAL(15,2),VALOR)) AS valor_rateio_decimal
    FROM dbo.${tabelaRateio} WITH(UPDLOCK,HOLDLOCK) WHERE ${filtro} ORDER BY SEQUENCIA`)).recordset;
  if (rateios.length) {
    const valores = ratear(novo.VALOR, rateios.map(r => centavos(r.valor_rateio_decimal)));
    for (let i = 0; i < rateios.length; i++) {
      const r = rateios[i];
      alteracoes.push({ tabela: tabelaRateio, acao: 'ATUALIZADO', chave: { ...parametros, SEQUENCIA: r.SEQUENCIA },
        anterior: { VALOR: r.valor_rateio_decimal }, novo: { VALOR: valores[i] } });
      if (!simular) await requisicao(tx, { ...parametros, sequencia: r.SEQUENCIA, valor: valores[i] }).query(`UPDATE dbo.${tabelaRateio}
        SET VALOR=CONVERT(DECIMAL(15,2),@valor),USUARIOALTERACAO=9996,${cp ? 'DATAALTERACAO' : 'DATAHORAALTERACAO'}=GETDATE()
        WHERE ${filtro} AND SEQUENCIA=@sequencia`);
    }
  }
  if (!cp) {
    const comissoes = (await requisicao(tx, parametros).query(`SELECT * FROM dbo.CRCOMISSAOTITULO WITH(UPDLOCK,HOLDLOCK) WHERE ${filtro}`)).recordset;
    for (const comissao of comissoes) alteracoes.push({ tabela: 'CRCOMISSAOTITULO', acao: 'ATUALIZADO',
      chave: { ...parametros, SEQUENCIA: comissao.SEQUENCIA, VENDEDOR: comissao.VENDEDOR }, anterior: { VALOR: comissao.VALOR }, novo: { VALOR: novo.VALOR } });
    if (comissoes.length && !simular) await requisicao(tx, { ...parametros, valor: novo.VALOR }).query(`UPDATE dbo.CRCOMISSAOTITULO
      SET VALOR=CONVERT(DECIMAL(15,2),@valor),USUARIOALTERACAO=9996,DATAHORAALTERACAO=GETDATE() WHERE ${filtro}`);
  }
}

export async function localizarPedido(pool: sql.ConnectionPool | sql.Transaction, amazon: string, aceitarTodosFaturados = false) {
  const linhas = (await requisicao(pool, { amazon, empresa: Number(process.env.AMAZON_EMPRESA_DECIS ?? 1) }).query(`
    SELECT DISTINCT v.* FROM dbo.VDPVendaCodigoAuxiliar a
    JOIN dbo.VDPVENDAC v ON v.EMPRESA=a.empresa AND v.FILIAL=a.filial AND v.COLECAO=a.colecao AND v.PESSOA=a.pessoa AND v.PEDIDO=a.pedido
    WHERE a.CodigoAuxiliar=@amazon AND a.FlagPerfilCodigo=901 AND a.empresa=@empresa`)).recordset;
  const abertos = linhas.filter(linha => String(linha.STATUS ?? '').trim() === 'D');
  if (linhas.length > 1 && abertos.length === 1) return abertos[0];
  if (abertos.length > 1) throw new Error('PEDIDO_AMBIGUO: mais de um pedido aberto (status D): ' + abertos.map(linha => linha.PEDIDO).join(', '));
  if (linhas.length > 1 && aceitarTodosFaturados) {
    const candidatos = linhas.filter(linha => String(linha.STATUS ?? '').trim() !== 'C');
    const faturados: boolean[] = [];
    for (const linha of candidatos) faturados.push(await estaFaturado(pool, linha));
    if (candidatos.length && faturados.every(Boolean)) return { ...candidatos[0], PEDIDOS_FATURADOS: candidatos.map(parametrosPedido) };
  }
  if (!linhas.length) throw new Error('PEDIDO_NAO_ENCONTRADO');
  if (linhas.length > 1) {
    throw new Error('PEDIDO_SEM_ABERTO: nenhum vínculo em status D. Pedidos: ' + linhas.map(linha => linha.PEDIDO).join(', '));
  }
  return linhas[0];
}

export async function notasVinculadas(origem: sql.ConnectionPool | sql.Transaction, pedido: Linha) {
  // VDNOTAC.PEDIDO referencia PEDIDOSEQUENCIAL. A filial emitente pode diferir
  // da filial do pedido; empresa, pessoa e sequência identificam o vínculo.
  if (!Number.isInteger(pedido.PEDIDOSEQUENCIAL) || pedido.PEDIDOSEQUENCIAL <= 0) {
    throw new Error('PEDIDO_SEM_SEQUENCIAL: não foi possível conferir as notas vinculadas');
  }
  const resultado = await requisicao(origem, {
    empresa: pedido.EMPRESA, pessoa: pedido.PESSOA, sequencial: pedido.PEDIDOSEQUENCIAL
  }).query(`SELECT EMPRESA,FILIAL,PESSOA,PEDIDO,NOTA_FISCAL,RTRIM(SERIE) AS SERIE,
      DATA_EMISSAO,FLAG_CANCELADO FROM dbo.VDNOTAC
    WHERE EMPRESA=@empresa AND PESSOA=@pessoa AND PEDIDO=@sequencial
      AND ENTRADA_SAIDA='S' AND FLAG_CANCELADO='N' AND NOTA_FISCAL>0
    ORDER BY DATA_EMISSAO,NOTA_FISCAL`);
  return resultado.recordset;
}

export async function estaFaturado(origem: sql.ConnectionPool | sql.Transaction, pedido: Linha) {
  return (await notasVinculadas(origem, pedido)).length > 0;
}

export async function importarFinanceiro(pool: sql.ConnectionPool, email: PedidoAmazon, corpo: string, simular: boolean) {
  const tx = new sql.Transaction(pool);
  await tx.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
  let terminou = false;
  try {
    const lock = await requisicao(tx, { recurso: 'AMAZON:' + email.pedidoAmazon }).query(`
      DECLARE @ret INT; EXEC @ret=sys.sp_getapplock @Resource=@recurso,@LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=15000;
      SELECT @ret AS codigo;`);
    if (lock.recordset[0].codigo < 0) throw new Error('Pedido em processamento concorrente');
    const pedido = await localizarPedido(tx, email.pedidoAmazon, true);
    const parametros = parametrosPedido(pedido);
    await requisicao(tx, parametros).query(`SELECT PEDIDO FROM dbo.VDPVENDAC WITH(UPDLOCK,HOLDLOCK) WHERE ${condicao}`);
    const notas = await notasVinculadas(tx, pedido);
    if (notas.length) {
      await tx.rollback(); terminou = true;
      return { status: 'FATURADO', pedido, notas, alteracoes: [] };
    }
    const sucesso = (await requisicao(tx, { amazon: email.pedidoAmazon }).query(
      'SELECT * FROM dbo.MOM_AMAZON_IMPORTACAO WHERE pedido_amazon=@amazon')).recordset;
    if (sucesso.length) {
      if (chave.some(campo => Number(sucesso[0][campo.toLowerCase()]) !== pedido[campo])) throw new Error('Controle vinculado a outro pedido');
      const auditoria = (await requisicao(tx, { amazon: email.pedidoAmazon }).query(
        'SELECT tabela,chave,anterior,novo FROM dbo.MOM_AMAZON_LOG WHERE pedido_amazon=@amazon ORDER BY id')).recordset;
      await tx.rollback(); terminou = true;
      return { status: 'SUCESSO', pedido, alteracoes: auditoria, retomado: true };
    }
    // D define a preferência quando há múltiplos vínculos. Um único pedido P
    // sem nota válida também pode ser integrado, preservando seu status.
    if (!['D', 'P'].includes(String(pedido.STATUS ?? '').trim())) throw new Error('PEDIDO_SEM_ABERTO: pedido ' + pedido.PEDIDO + ' em status ' + pedido.STATUS + ', esperado D ou P sem nota válida');
    if (centavos(email.promocoes ?? '0.00')>0n) {
      const totaisPromocao=(await requisicao(tx,parametros).query(`SELECT
        CONVERT(VARCHAR(40),CONVERT(DECIMAL(15,2),(SELECT SUM(CONVERT(DECIMAL(15,2),I.PRECO_UNITARIO*I.QTDE_PEDIDA)) FROM dbo.VDPVENDAI I WITH(UPDLOCK,HOLDLOCK) WHERE I.EMPRESA=C.EMPRESA AND I.FILIAL=C.FILIAL AND I.COLECAO=C.COLECAO AND I.PESSOA=C.PESSOA AND I.PEDIDO=C.PEDIDO))) AS bruto,
        CONVERT(VARCHAR(40),CONVERT(DECIMAL(15,2),C.VALOR_TOTAL_PRODUTOS)) AS liquido,
        CONVERT(VARCHAR(40),CONVERT(DECIMAL(15,2),C.VALOR_FRETE)) AS frete,
        CONVERT(VARCHAR(40),CONVERT(DECIMAL(15,2),C.VALOR_TOTAL)) AS total
        FROM dbo.VDPVENDAC C WITH(UPDLOCK,HOLDLOCK) WHERE C.EMPRESA=@EMPRESA AND C.FILIAL=@FILIAL AND C.COLECAO=@COLECAO AND C.PESSOA=@PESSOA AND C.PEDIDO=@PEDIDO`)).recordset[0];
      if(!totaisPromocao)throw new Error('Totais do pedido não encontrados');
      validarPromocaoDescontoAmazon(email,totaisPromocao);
    }
    const financeiro = (await requisicao(tx, parametros).query(`SELECT * FROM dbo.VDPVENDAFINANCEIRO WITH(UPDLOCK,HOLDLOCK) WHERE ${condicao} ORDER BY SEQUENCIA`)).recordset;
    if (financeiro.length !== 2 || financeiro.filter(f => f.TIPO === 'E').length !== 1) throw new Error('Pedido deve conter uma parcela de comissão E e uma única parcela de recebimento');
    const financeiroAnterior = financeiro.map(linha => ({ ...linha }));
    if (financeiro.some(linha => linha.TITULO == null || linha.PARCELA == null)) {
      const referencia = (await requisicao(tx, modelo).query('SELECT TIPO,PARCELA FROM dbo.VDPVENDAFINANCEIRO WHERE EMPRESA=@empresa AND PESSOA=@pessoa AND TITULO=@titulo')).recordset;
      for (const linha of financeiro) {
        const parcelas = referencia.filter(item => (item.TIPO === 'E') === (linha.TIPO === 'E'));
        if (parcelas.length !== 1 || !parcelas[0].PARCELA) throw new Error('Parcela do modelo ausente ou ambígua');
        linha.TITULO ??= pedido.PEDIDO;
        linha.PARCELA ??= parcelas[0].PARCELA;
      }
    }
    if (financeiro.some(f => !f.TITULO || !f.PARCELA || !f.VENCIMENTO || f.TITULO !== pedido.PEDIDO)) throw new Error('Chave ou vencimento financeiro inválido');
    const crExistentes = new Map<number, Linha>();
    let cpExistente: Linha | undefined;
    for (const f of financeiro) {
      const existente = await requisicao(tx, { pessoa: pedido.PESSOA, empresa: pedido.EMPRESA, titulo: f.TITULO, parcela: f.PARCELA, pedido: pedido.PEDIDO }).query(`
        SELECT *,CONVERT(VARCHAR(40),VALOR) AS valor_decimal,CONVERT(VARCHAR(40),CONVERT(DECIMAL(15,2),VALORPAGO)) AS pago_decimal FROM dbo.CRTITULO WITH(UPDLOCK,HOLDLOCK) WHERE CLIENTE=@pessoa AND EMPRESA=@empresa AND TITULO=@titulo AND PARCELA=@parcela;
        SELECT *,CONVERT(VARCHAR(40),VALOR) AS valor_decimal,CONVERT(VARCHAR(40),CONVERT(DECIMAL(15,2),VALORPAGO)) AS pago_decimal,
          CONVERT(VARCHAR(40),CONVERT(DECIMAL(15,2),VALORCHEQUE)) AS cheque_decimal FROM dbo.CPTITULO WITH(UPDLOCK,HOLDLOCK) WHERE FORNECEDOR=@pessoa AND EMPRESA=@empresa AND TITULO IN(@titulo,@pedido);`);
      const [crs, cps] = existente.recordsets as Linha[][];
      if (crs.length > 1 || cps.length > 1) throw new Error('TITULO_EXISTENTE_AMBIGUO');
      if (crs.length) crExistentes.set(f.PARCELA, crs[0]);
      if (cps.length) cpExistente = cps[0];
    }
    const modelos = await requisicao(tx, modelo).query(`
      SELECT f.TIPO,c.* FROM dbo.VDPVENDAFINANCEIRO f JOIN dbo.CRTITULO c ON c.EMPRESA=f.EMPRESA AND c.CLIENTE=f.PESSOA AND c.TITULO=f.TITULO AND c.PARCELA=f.PARCELA
      WHERE f.EMPRESA=@empresa AND f.PESSOA=@pessoa AND f.TITULO=@titulo;
      SELECT * FROM dbo.CPTITULO WHERE EMPRESA=@empresa AND FORNECEDOR=@pessoa AND TITULO=@titulo;
      SELECT *,CONVERT(VARCHAR(40),VALOR) AS valor_rateio_decimal FROM dbo.CPRATEIO WHERE EMPRESA=@empresa AND FORNECEDOR=@pessoa AND TITULO=@titulo;
      SELECT * FROM dbo.CRCOMISSAOTITULO WHERE EMPRESA=@empresa AND CLIENTE=@pessoa AND TITULO=@titulo;
      SELECT *,CONVERT(VARCHAR(40),VALOR) AS valor_rateio_decimal FROM dbo.CRRATEIO WHERE EMPRESA=@empresa AND CLIENTE=@pessoa AND TITULO=@titulo;`);
    const [modelosCR, modelosCP, rateiosCP, comissoes, rateiosCR] = modelos.recordsets as Linha[][];
    if (modelosCR.length !== 2 || modelosCP.length !== 1 || !rateiosCP.length) throw new Error('Modelo financeiro incompleto');
    const cp = modelosCP[0];
    if (!cp.DATAPAGAMENTO || Number(cp.VALORPAGO) !== Number(cp.VALOR) || cp.PARCELA !== 501) throw new Error('Modelo CP sem baixa ou parcela divergente');
    const crE = modelosCR.find(linha => linha.TIPO === 'E');
    if (!crE?.DATAPAGAMENTO || Number(crE.VALORPAGO) !== Number(crE.VALOR)) throw new Error('Modelo CR E sem baixa');
    for (const f of financeiro) {
      const existente = crExistentes.get(f.PARCELA);
      if (existente) ajusteTituloExistente(existente, f.TIPO === 'E' ? email.tarifas : email.ganhos, f.TIPO === 'E');
    }
    if (cpExistente && cpExistente.PARCELA !== cp.PARCELA) throw new Error('CP_EXISTENTE_PARCELA_DIVERGENTE');
    if (cpExistente) ajusteTituloExistente(cpExistente, email.tarifas, true, true);
    const itens = (await requisicao(tx, parametros).query(`SELECT *,CONVERT(VARCHAR(40),CONVERT(DECIMAL(19,4),PRECO_UNITARIO*QTDE_PEDIDA)) AS peso FROM dbo.VDPVENDAI WITH(UPDLOCK,HOLDLOCK) WHERE ${condicao} ORDER BY SEQUENCIA,ITEM`)).recordset;
    const alteracoes: Linha[] = [];
    const vinculados = new Set<string>();
    const data = (await requisicao(tx).query('SELECT GETDATE() AS agora,CONVERT(DATE,GETDATE()) AS hoje')).recordset[0];
    for (const item of email.itens) {
      const componentes = itens.filter(linha => linha.Conjunto === item.conjunto && linha.EmpresaConjunto === pedido.EMPRESA);
      if (!componentes.length || componentes.some(linha => !linha.FilialConjunto || !linha.peso)) throw new Error('SKU_SEM_ITEM: ' + item.sku);
      if (new Set(componentes.map(linha => linha.FilialConjunto)).size !== 1) throw new Error('SKU_AMBIGUO: ' + item.sku);
      // O mesmo SKU consolidado pode ocupar vários GRUPOs do pedido, um por conjunto vendido.
      // Todos os componentes são rateados uma única vez pelo peso PRECO_UNITARIO × QTDE_PEDIDA.
      const pesos = componentes.map(linha => BigInt(String(linha.peso).replace('.', '')));
      const valores = [item.preco, item.envio, item.tarifa, item.ganhos].map(valor => ratear(valor, pesos));
      for (let indice = 0; indice < componentes.length; indice++) {
        const linha = componentes[indice];
        vinculados.add(linha.ITEM + ':' + linha.SEQUENCIA);
        const novo = { SKU_ECOMERC: item.sku, ITEM_ECOMERC: item.item, PRECO_ECOMERC: valores[0][indice],
          ENVIO_ECOMERC: valores[1][indice], TARIFA_ECOMERC: valores[2][indice], GANHOS_ECOMERC: valores[3][indice] };
        alteracoes.push({ tabela: 'VDPVENDAI', chave: { ...parametros, ITEM: linha.ITEM, SEQUENCIA: linha.SEQUENCIA }, anterior: copiar(linha, Object.keys(novo).join(' ')), novo });
        if (!simular) await requisicao(tx, { ...parametros, item: linha.ITEM, sequencia: linha.SEQUENCIA, ...novo }).query(`
          UPDATE dbo.VDPVENDAI SET SKU_ECOMERC=@SKU_ECOMERC,ITEM_ECOMERC=@ITEM_ECOMERC,
          PRECO_ECOMERC=CONVERT(DECIMAL(15,2),@PRECO_ECOMERC),ENVIO_ECOMERC=CONVERT(DECIMAL(15,2),@ENVIO_ECOMERC),
          TARIFA_ECOMERC=CONVERT(DECIMAL(15,2),@TARIFA_ECOMERC),GANHOS_ECOMERC=CONVERT(DECIMAL(15,2),@GANHOS_ECOMERC),
          USUARIO_ALTERACAO=9996,DATA_ALTERACAO=GETDATE() WHERE ${condicao} AND ITEM=@item AND SEQUENCIA=@sequencia`);
      }
    }
    if (vinculados.size !== itens.length) throw new Error('Itens do pedido sem correspondência no e-mail');
    for (const f of financeiro) {
      const valor = f.TIPO === 'E' ? email.tarifas : email.ganhos;
      const anterior = financeiroAnterior.find(linha => linha.SEQUENCIA === f.SEQUENCIA)!;
      alteracoes.push({ tabela: 'VDPVENDAFINANCEIRO', chave: { ...parametros, SEQUENCIA: f.SEQUENCIA },
        anterior: { VALOR: anterior.VALOR, TITULO: anterior.TITULO, PARCELA: anterior.PARCELA }, novo: { VALOR: valor, TITULO: f.TITULO, PARCELA: f.PARCELA } });
      if (!simular) await requisicao(tx, { ...parametros, sequencia: f.SEQUENCIA, valor, titulo: f.TITULO, parcela: f.PARCELA }).query(`
        UPDATE dbo.VDPVENDAFINANCEIRO SET VALOR=CONVERT(DECIMAL(15,2),@valor),TITULO=@titulo,PARCELA=@parcela WHERE ${condicao} AND SEQUENCIA=@sequencia`);
      // O modelo fornece os códigos internos por função (comissão/recebimento),
      // preservando o TIPO e o portador já escolhidos pelo DECIS no pedido.
      const candidatosModelo = modelosCR.filter(linha => (linha.TIPO === 'E') === (f.TIPO === 'E'));
      if (candidatosModelo.length !== 1) throw new Error('Modelo CR por função ausente ou ambíguo');
      const m = candidatosModelo[0];
      const novoCR = {
        ...copiar(m, 'MOEDA FLAGTIPOTITULO FLAGSITUACAO FLAGINCLUSAO FLAGCOBRANCA FLAGCOMISSAO COMISSAOFATURAMENTO COMISSAORECEBIMENTO TAXADESCONTO ATUALIZACAOFINANCEIRA LocalPagamento Historico FlagCanalPagamento TarifaCobranca DescontoPontualidade ValorAbatimento FlagSituacaoCobranca FlagSituacaoRegistro FLAGPAGAMENTO BANCOBAIXA AGENCIABAIXA CONTABAIXA MULTAPAGA JUROSPAGOS'),
        CLIENTE: pedido.PESSOA, EMPRESA: pedido.EMPRESA, FILIAL: pedido.FILIAL, TITULO: f.TITULO, PARCELA: f.PARCELA,
        DOCUMENTO: String(pedido.PEDIDO), VALOR: valor, VALORORIGINAL: valor, DATAVENCIMENTO: f.VENCIMENTO, DATAVENCIMENTOORIGINAL: f.VENCIMENTO,
        PORTADOR: f.PORTADOR, DATAEMISSAO: pedido.DATA_EMISSAO ? new Date(pedido.DATA_EMISSAO.toISOString().slice(0,10)) : null,
        FORMAVENDA: pedido.FORMA_PGTO, ORCAMENTO: pedido.PEDIDOSEQUENCIAL, PedidoSequencial: pedido.PEDIDOSEQUENCIAL,
        VENDEDOR: pedido.VENDEDOR, REPRESENTANTE: pedido.REPRESENTANTE, DEPARTAMENTO: pedido.DEPARTAMENTO,
        DepartamentoVendedor: pedido.DEPARTAMENTOVENDEDOR, NumeroEmpenho: email.pedidoAmazon, QUANTIDADEPARCELA: financeiro.length,
        USUARIOINCLUSAO: usuario, DATAHORAINCLUSAO: data.agora,
        DATAPAGAMENTO: f.TIPO === 'E' ? data.hoje : null, VALORPAGO: f.TIPO === 'E' ? valor : null,
        USUARIOBAIXA: f.TIPO === 'E' ? usuario : null, DATAHORABAIXA: f.TIPO === 'E' ? data.agora : null,
        NUMEROBANCO: null, DACNUMEROBANCO: null, NUMEROBAIXA: null, BANCOCHEQUE: null,
        AGENCIACHEQUE: null, CONTACHEQUE: null, NumeroCheque: null, TitularCheque: null,
        FlagExportado: null, UsuarioConferencia: null, DataHoraConferencia: null,
        UsuarioAuditoria: null, DataHoraAuditoria: null
      };
      const crExistente = crExistentes.get(f.PARCELA);
      const ajusteCR = crExistente ? ajusteTituloExistente(crExistente, valor, f.TIPO === 'E') : {};
      const atualizarCR = Object.keys(ajusteCR).length > 0;
      alteracoes.push({ tabela: 'CRTITULO', acao: crExistente ? atualizarCR ? 'ATUALIZADO' : 'REUTILIZADO' : 'CRIADO', chave: { CLIENTE: pedido.PESSOA, EMPRESA: pedido.EMPRESA, TITULO: f.TITULO, PARCELA: f.PARCELA }, anterior: crExistente ?? null, novo: crExistente ? { ...crExistente, ...ajusteCR } : novoCR });
      if (atualizarCR) await atualizarTituloExistente(tx, 'CRTITULO', crExistente!, ajusteCR, simular, alteracoes);
      if (!simular && !crExistente) {
        await inserir(tx, 'CRTITULO', novoCR);
        await inserir(tx, 'CROBSERVACAOTITULO', { CLIENTE: pedido.PESSOA, EMPRESA: pedido.EMPRESA, TITULO: f.TITULO, PARCELA: f.PARCELA, USUARIOINCLUSAO: usuario, DATAHORAINCLUSAO: data.agora, OBSERVACAO: email.pedidoAmazon + '\r\nBaixa na Inclusão por Pedido de Venda' });
      }
      // Títulos já gerados pelo DECIS conservam baixas, dados bancários, comissão e rateios.
      if (crExistente) continue;
      const filhos = comissoes.filter(linha => linha.PARCELA === m.PARCELA);
      if (!filhos.length) throw new Error('Comissão do modelo ausente');
      for (const filho of filhos) {
        const novo = { ...copiar(filho, 'SEQUENCIA FLAGCOMISSAO COMISSAOFATURAMENTO COMISSAORECEBIMENTO FlagTipoComissao'), CLIENTE: pedido.PESSOA, EMPRESA: pedido.EMPRESA,
          TITULO: f.TITULO, PARCELA: f.PARCELA, VENDEDOR: pedido.VENDEDOR, VALOR: valor, USUARIOINCLUSAO: usuario, DATAHORAINCLUSAO: data.agora };
        alteracoes.push({ tabela: 'CRCOMISSAOTITULO', novo });
        if (!simular) await inserir(tx, 'CRCOMISSAOTITULO', novo);
      }
      const rateios = rateiosCR.filter(linha => linha.PARCELA === m.PARCELA);
      if (rateios.length) {
        const valores = ratear(valor, rateios.map(linha => centavos(linha.valor_rateio_decimal)));
        for (let i = 0; i < rateios.length; i++) {
          const novo = { ...copiar(rateios[i], 'SEQUENCIA FILIAL DEPARTAMENTO GRUPOCUSTO CUSTO'), CLIENTE: pedido.PESSOA, EMPRESA: pedido.EMPRESA,
            TITULO: f.TITULO, PARCELA: f.PARCELA, VALOR: valores[i], PEDIDO: pedido.PEDIDO, PESSOAPEDIDO: pedido.PESSOA, USUARIOINCLUSAO: usuario, DATAHORAINCLUSAO: data.agora };
          alteracoes.push({ tabela: 'CRRATEIO', novo });
          if (!simular) await inserir(tx, 'CRRATEIO', novo);
        }
      }
    }
    const taxa = financeiro.find(linha => linha.TIPO === 'E')!;
    const novoCP = {
      ...copiar(cp, 'PARCELA PORTADOR MOEDA PEDIDOCOMPRA MORADIARIA DESCONTOPONTUALIDADE JURO MULTA FLAGSITUACAO CODIGOPAGAMENTO HISTORICO FLAGEMISSAOCHEQUE BANCOPAGAMENTO AGENCIAPAGAMENTO CONTAPAGAMENTO DIFERENCAPAGA CODIGOINCLUSAO QUANTIDADEPARCELA FlagTipotitulo FlagSituacaoPagamento FlagTipoPagamento FlagSituacaoRegistro'),
      FORNECEDOR: pedido.PESSOA, EMPRESA: pedido.EMPRESA, FILIAL: pedido.FILIAL, TITULO: taxa.TITULO,
      VALOR: email.tarifas, VALORORIGINAL: email.tarifas, DATAVENCIMENTO: taxa.VENCIMENTO, DATAVENCIMENTOORIGINAL: taxa.VENCIMENTO,
      DATAEMISSAO: data.hoje, DATAPAGAMENTO: data.hoje, DATACHEQUE: data.hoje, VALORPAGO: email.tarifas, VALORCHEQUE: email.tarifas,
      USUARIOPAGAMENTO: usuario, DATAPAGAMENTOLOG: data.agora, USUARIOINCLUSAO: usuario, DATAINCLUSAO: data.agora,
      NumeroBaixa: null, NUMEROCHEQUE: null, CODIGOBARRAS: null, NumeroPagamento: null,
      DacNumeroPagamento: null, UsuarioConferencia: null, DataHoraConferencia: null,
      UsuarioAuditoria: null, DataHoraAuditoria: null
    };
    const ajusteCP = cpExistente ? ajusteTituloExistente(cpExistente, email.tarifas, true, true) : {};
    const atualizarCP = Object.keys(ajusteCP).length > 0;
    alteracoes.push({ tabela: 'CPTITULO', acao: cpExistente ? atualizarCP ? 'ATUALIZADO' : 'REUTILIZADO' : 'CRIADO', anterior: cpExistente ?? null, novo: cpExistente ? { ...cpExistente, ...ajusteCP } : novoCP });
    if (atualizarCP) await atualizarTituloExistente(tx, 'CPTITULO', cpExistente!, ajusteCP, simular, alteracoes);
    if (!simular && !cpExistente) {
      await inserir(tx, 'CPTITULO', novoCP);
      await inserir(tx, 'CPOBSERVACAOTITULO', { FORNECEDOR: pedido.PESSOA, EMPRESA: pedido.EMPRESA, TITULO: taxa.TITULO, PARCELA: cp.PARCELA, USUARIOINCLUSAO: usuario, DATAHORAINCLUSAO: data.agora, OBSERVACAO: 'Taxa de Administração do Cartão de Crédito. Baixa na Inclusão por Pedido de Venda. ' + email.pedidoAmazon });
    }
    const valoresCP = ratear(email.tarifas, rateiosCP.map(linha => centavos(linha.valor_rateio_decimal)));
    for (let i = 0; !cpExistente && i < rateiosCP.length; i++) {
      const novo = { ...copiar(rateiosCP[i], 'SEQUENCIA FILIAL DEPARTAMENTO GRUPOCUSTO CUSTO VEICULO KM'), FORNECEDOR: pedido.PESSOA,
        EMPRESA: pedido.EMPRESA, TITULO: taxa.TITULO, PARCELA: cp.PARCELA, VALOR: valoresCP[i],
        PEDIDO: pedido.PEDIDO, PESSOAPEDIDO: pedido.PESSOA, USUARIOINCLUSAO: usuario, DATAINCLUSAO: data.agora };
      alteracoes.push({ tabela: 'CPRATEIO', novo });
      if (!simular) await inserir(tx, 'CPRATEIO', novo);
    }
    alteracoes.push({ tabela: 'VDPVENDAC', chave: parametros, anterior: { FLAG_FINANCEIRO: pedido.FLAG_FINANCEIRO }, novo: { FLAG_FINANCEIRO: 'S' } });
    if (simular) {
      await tx.rollback(); terminou = true;
      return { status: 'SIMULACAO', pedido, alteracoes };
    }
    // Alteração de status desativada a pedido do usuário: preservar o status do DECIS.
    await requisicao(tx, parametros).query(`UPDATE dbo.VDPVENDAC SET
      -- STATUS='F',
      -- DATA_STATUS=GETDATE(),
      FLAG_FINANCEIRO='S',USUARIO_ALTERACAO=9996,DATA_ALTERACAO=GETDATE() WHERE ${condicao}`);
    const cabecalho = '-------------\r\nTaxa Amazon atualizada em ' + new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'medium' }).format(new Date()) + ' por Integração Automática\r\n' + corpo + '\r\n-----\r\n';
    const anteriorObservacao = (await requisicao(tx, parametros).query(`SELECT CONVERT(VARCHAR(MAX),COMENTARIO) AS comentario
      FROM dbo.VDPVENDAOBS WHERE ${condicao}`)).recordset[0]?.comentario ?? '';
    await requisicao(tx, { ...parametros, texto: cabecalho }).query(`
      UPDATE dbo.VDPVENDAOBS SET COMENTARIO=@texto+COALESCE(CONVERT(VARCHAR(MAX),COMENTARIO),''),USUARIO_ALTERACAO=9996,DATA_ALTERACAO=GETDATE() WHERE ${condicao};
      IF @@ROWCOUNT=0 INSERT INTO dbo.VDPVENDAOBS(EMPRESA,FILIAL,COLECAO,PESSOA,PEDIDO,COMENTARIO,USUARIO_ALTERACAO,DATA_ALTERACAO)
        VALUES(@EMPRESA,@FILIAL,@COLECAO,@PESSOA,@PEDIDO,@texto,9996,GETDATE());`);
    alteracoes.push({ tabela: 'VDPVENDAOBS', chave: parametros, anterior: { COMENTARIO: anteriorObservacao },
      novo: { COMENTARIO: cabecalho + anteriorObservacao } });
    for (const alteracao of alteracoes) {
      await requisicao(tx, { amazon: email.pedidoAmazon, tabela: alteracao.tabela, chave: JSON.stringify(alteracao.chave ?? {}),
        anterior: JSON.stringify(alteracao.anterior ?? null), novo: JSON.stringify(alteracao.novo) }).query(`
        INSERT INTO dbo.MOM_AMAZON_LOG(pedido_amazon,etapa,tabela,chave,anterior,novo)
        VALUES(@amazon,'FINANCEIRO',@tabela,@chave,@anterior,@novo)`);
    }
    await requisicao(tx, { ...parametros, amazon: email.pedidoAmazon }).query(`
      INSERT INTO dbo.MOM_AMAZON_IMPORTACAO(pedido_amazon,empresa,filial,colecao,pessoa,pedido)
      VALUES(@amazon,@EMPRESA,@FILIAL,@COLECAO,@PESSOA,@PEDIDO)`);
    await tx.commit(); terminou = true;
    return { status: 'SUCESSO', pedido, alteracoes };
  } finally {
    if (!terminou) await tx.rollback().catch(() => {});
  }
}
