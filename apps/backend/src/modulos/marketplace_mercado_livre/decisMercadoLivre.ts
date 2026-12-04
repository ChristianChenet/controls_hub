// Motor isolado baseado no financeiro Amazon publicado; não altera a integração Amazon.
import sql from 'mssql';
import { banco } from '../../banco/conexao.js';
import { centavosMercadoLivre as centavos, ratearMercadoLivre as ratear } from './valoresMercadoLivre.js';
import { localizarPedidoMercadoLivre, lerOrigemMercadoLivre } from './origemMercadoLivre.js';

type Linha = Record<string, any>;
const abs = (n: bigint) => n < 0n ? -n : n;
const chave = ['EMPRESA', 'FILIAL', 'COLECAO', 'PESSOA', 'PEDIDO'];
const condicao = chave.map(campo => `[${campo}]=@${campo}`).join(' AND ');
const usuario = 9996;
export const modelo = { empresa: 1, pessoa: 180014, titulo: 767576 }; // Modelo nativo Mercado Livre, com compensação negativa.

export function requisicao(origem: sql.ConnectionPool | sql.Transaction, valores: Linha = {}) {
  const req = origem.request();
  for (const [nome, valor] of Object.entries(valores)) {
    if (typeof valor === 'string' && nome === 'amazon') req.input(nome, sql.VarChar(100), valor);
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
  const mesmoValor = centavos(linha.valor_decimal) === centavos(valor);
  const pago = linha.pago_decimal == null ? 0n : centavos(linha.pago_decimal);
  if (mesmoValor && (!comissao || (linha.DATAPAGAMENTO && pago === centavos(valor)))) return {};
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
    const campos = ['VALOR','VALORORIGINAL','VALORPAGO','VALORCHEQUE','DATAPAGAMENTO','DATACHEQUE','FLAGPAGAMENTO','USUARIOBAIXA','DATAHORABAIXA','BANCOBAIXA','AGENCIABAIXA','CONTABAIXA','MULTAPAGA','JUROSPAGOS','USUARIOPAGAMENTO','DATAPAGAMENTOLOG','FlagSituacaoPagamento','FlagTipoPagamento'].filter(c => Object.hasOwn(novo,c));
    const atualizacao = await requisicao(tx, { ...parametros, ...novo }).query(`UPDATE dbo.${tabela}
      SET ${campos.map(c => c + (/^(VALOR|VALORORIGINAL|VALORPAGO|VALORCHEQUE)$/.test(c) ? '=CONVERT(DECIMAL(15,2),@' + c + ')' : '=@' + c)).join(',')},
      USUARIOALTERACAO=9996,${cp ? 'DATAALTERACAO' : 'DATAHORAALTERACAO'}=GETDATE() WHERE ${filtro}`);
    if (atualizacao.rowsAffected[0] !== 1) throw new Error('Título alterado de forma concorrente');
  }
  const tabelaRateio = cp ? 'CPRATEIO' : 'CRRATEIO';
  const rateios = (await requisicao(tx, parametros).query(`SELECT *,CONVERT(VARCHAR(40),CONVERT(DECIMAL(15,2),VALOR)) AS valor_rateio_decimal
    FROM dbo.${tabelaRateio} WITH(UPDLOCK,HOLDLOCK) WHERE ${filtro} ORDER BY SEQUENCIA`)).recordset;
  if (rateios.length) {
    const valores = ratear(novo.VALOR, rateios.map(r => abs(centavos(r.valor_rateio_decimal))));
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

export async function importarFinanceiroMercadoLivre(pool: sql.ConnectionPool, empresa: number, numeroPedido: number, simular: boolean) {
  const tx = new sql.Transaction(pool);
  await tx.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
  let terminou = false;
  try {
    const lock = await requisicao(tx, { recurso: 'MERCADO_LIVRE:' + empresa + ':' + numeroPedido }).query(`
      DECLARE @ret INT; EXEC @ret=sys.sp_getapplock @Resource=@recurso,@LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=15000;
      SELECT @ret AS codigo;`);
    if (lock.recordset[0].codigo < 0) throw new Error('Pedido em processamento concorrente');
    const pedido = await localizarPedidoMercadoLivre(tx, empresa, numeroPedido);
    const parametros = parametrosPedido(pedido);
    await requisicao(tx, parametros).query(`SELECT PEDIDO FROM dbo.VDPVENDAC WITH(UPDLOCK,HOLDLOCK) WHERE ${condicao}`);
    const notas = await notasVinculadas(tx, pedido);
    if (notas.length) {
      await tx.rollback(); terminou = true;
      return { status: 'FATURADO', pedido, notas, alteracoes: [] };
    }
    const entrada = await lerOrigemMercadoLivre(tx, pedido);
    const corpo = entrada.resumo;
    const sucesso = (await requisicao(tx, { amazon: entrada.chaveControle }).query(
      'SELECT * FROM dbo.MOM_MELI_IMPORTACAO WHERE chave_integracao=@amazon')).recordset;
    if (sucesso.length) {
      if (sucesso[0].origem_hash !== entrada.hash) throw new Error('ORIGEM_ALTERADA_APOS_INTEGRACAO: conferir alteração de taxa, desconto ou itens');
      if (chave.some(campo => Number(sucesso[0][campo.toLowerCase()]) !== pedido[campo])) throw new Error('Controle vinculado a outro pedido');
      const auditoria = (await requisicao(tx, { amazon: entrada.chaveControle }).query(
        'SELECT tabela,chave,anterior,novo FROM dbo.MOM_MELI_LOG WHERE chave_integracao=@amazon ORDER BY id')).recordset;
      await tx.rollback(); terminou = true;
      return { status: 'SUCESSO', pedido, alteracoes: auditoria, retomado: true, origem:entrada };
    }
    // D define a preferência quando há múltiplos vínculos. Um único pedido P
    // sem nota válida também pode ser integrado, preservando seu status.
    if (!['D', 'P'].includes(String(pedido.STATUS ?? '').trim())) throw new Error('PEDIDO_SEM_ABERTO: pedido ' + pedido.PEDIDO + ' em status ' + pedido.STATUS + ', esperado D ou P sem nota válida');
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
      if (existente) ajusteTituloExistente(existente, f.TIPO === 'E' ? entrada.tarifas : entrada.ganhos, f.TIPO === 'E');
    }
    if (cpExistente && cpExistente.PARCELA !== cp.PARCELA) throw new Error('CP_EXISTENTE_PARCELA_DIVERGENTE');
    if (cpExistente) ajusteTituloExistente(cpExistente, entrada.tarifas, true, true);
    const alteracoes: Linha[] = [];
    const data = (await requisicao(tx).query('SELECT GETDATE() AS agora,CONVERT(DATE,GETDATE()) AS hoje')).recordset[0];
    for (const item of entrada.componentes) {
      const novo = { PRECO_ECOMERC:item.preco, ENVIO_ECOMERC:item.envio, TARIFA_ECOMERC:item.tarifa, GANHOS_ECOMERC:item.ganhos };
      const anterior = copiar(item, Object.keys(novo).join(' '));
      alteracoes.push({tabela:'VDPVENDAI',chave:{...parametros,ITEM:item.ITEM,SEQUENCIA:item.SEQUENCIA},anterior,novo,
        origem:{taxaOriginal:item.taxaOriginal,desconto:item.desconto,conjunto:item.Conjunto}});
      if (!simular) await requisicao(tx,{...parametros,item:item.ITEM,sequencia:item.SEQUENCIA,...novo}).query(`
        UPDATE dbo.VDPVENDAI SET PRECO_ECOMERC=CONVERT(decimal(15,2),@PRECO_ECOMERC),
          ENVIO_ECOMERC=CONVERT(decimal(15,2),@ENVIO_ECOMERC),TARIFA_ECOMERC=CONVERT(decimal(15,2),@TARIFA_ECOMERC),
          GANHOS_ECOMERC=CONVERT(decimal(15,2),@GANHOS_ECOMERC),USUARIO_ALTERACAO=9996,DATA_ALTERACAO=GETDATE()
        WHERE ${condicao} AND ITEM=@item AND SEQUENCIA=@sequencia`);
    }
    for (const f of financeiro) {
      const valor = f.TIPO === 'E' ? entrada.tarifas : entrada.ganhos;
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
        DepartamentoVendedor: pedido.DEPARTAMENTOVENDEDOR, NumeroEmpenho: entrada.idMarketplace, QUANTIDADEPARCELA: financeiro.length,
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
      if (crExistente && f.TIPO === 'E' && !crExistente.DATAPAGAMENTO) Object.assign(ajusteCR,copiar(novoCR,'DATAPAGAMENTO VALORPAGO FLAGPAGAMENTO USUARIOBAIXA DATAHORABAIXA BANCOBAIXA AGENCIABAIXA CONTABAIXA MULTAPAGA JUROSPAGOS'));
      const atualizarCR = Object.keys(ajusteCR).length > 0;
      alteracoes.push({ tabela: 'CRTITULO', acao: crExistente ? atualizarCR ? 'ATUALIZADO' : 'REUTILIZADO' : 'CRIADO', chave: { CLIENTE: pedido.PESSOA, EMPRESA: pedido.EMPRESA, TITULO: f.TITULO, PARCELA: f.PARCELA }, anterior: crExistente ?? null, novo: crExistente ? { ...crExistente, ...ajusteCR } : novoCR });
      if (atualizarCR) await atualizarTituloExistente(tx, 'CRTITULO', crExistente!, ajusteCR, simular, alteracoes);
      if (!simular && !crExistente) {
        await inserir(tx, 'CRTITULO', novoCR);
        await inserir(tx, 'CROBSERVACAOTITULO', { CLIENTE: pedido.PESSOA, EMPRESA: pedido.EMPRESA, TITULO: f.TITULO, PARCELA: f.PARCELA, USUARIOINCLUSAO: usuario, DATAHORAINCLUSAO: data.agora, OBSERVACAO: entrada.chaveControle + '\r\nBaixa na Inclusão por Pedido de Venda' });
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
        const valores = ratear(valor, rateios.map(linha => abs(centavos(linha.valor_rateio_decimal))));
        for (let i = 0; i < rateios.length; i++) {
          const novo = { ...copiar(rateios[i], 'SEQUENCIA FILIAL DEPARTAMENTO GRUPOCUSTO CUSTO'), CLIENTE: pedido.PESSOA, EMPRESA: pedido.EMPRESA,
            TITULO: f.TITULO, PARCELA: f.PARCELA, VALOR: valores[i], PEDIDO: pedido.PEDIDOSEQUENCIAL, PESSOAPEDIDO: pedido.PESSOA, USUARIOINCLUSAO: usuario, DATAHORAINCLUSAO: data.agora };
          alteracoes.push({ tabela: 'CRRATEIO', novo });
          if (!simular) await inserir(tx, 'CRRATEIO', novo);
        }
      }
    }
    const taxa = financeiro.find(linha => linha.TIPO === 'E')!;
    const novoCP = {
      ...copiar(cp, 'PARCELA PORTADOR MOEDA PEDIDOCOMPRA MORADIARIA DESCONTOPONTUALIDADE JURO MULTA FLAGSITUACAO CODIGOPAGAMENTO HISTORICO FLAGEMISSAOCHEQUE BANCOPAGAMENTO AGENCIAPAGAMENTO CONTAPAGAMENTO DIFERENCAPAGA CODIGOINCLUSAO QUANTIDADEPARCELA FlagTipotitulo FlagSituacaoPagamento FlagTipoPagamento FlagSituacaoRegistro'),
      FORNECEDOR: pedido.PESSOA, EMPRESA: pedido.EMPRESA, FILIAL: pedido.FILIAL, TITULO: taxa.TITULO,
      VALOR: entrada.tarifas, VALORORIGINAL: entrada.tarifas, DATAVENCIMENTO: taxa.VENCIMENTO, DATAVENCIMENTOORIGINAL: taxa.VENCIMENTO,
      DATAEMISSAO: data.hoje, DATAPAGAMENTO: data.hoje, DATACHEQUE: data.hoje, VALORPAGO: entrada.tarifas, VALORCHEQUE: entrada.tarifas,
      USUARIOPAGAMENTO: usuario, DATAPAGAMENTOLOG: data.agora, USUARIOINCLUSAO: usuario, DATAINCLUSAO: data.agora,
      NumeroBaixa: null, NUMEROCHEQUE: null, CODIGOBARRAS: null, NumeroPagamento: null,
      DacNumeroPagamento: null, UsuarioConferencia: null, DataHoraConferencia: null,
      UsuarioAuditoria: null, DataHoraAuditoria: null
    };
    const ajusteCP = cpExistente ? ajusteTituloExistente(cpExistente, entrada.tarifas, true, true) : {};
    if (cpExistente && !cpExistente.DATAPAGAMENTO) Object.assign(ajusteCP,copiar(novoCP,'DATAPAGAMENTO DATACHEQUE VALORPAGO VALORCHEQUE USUARIOPAGAMENTO DATAPAGAMENTOLOG FlagSituacaoPagamento FlagTipoPagamento'));
    const atualizarCP = Object.keys(ajusteCP).length > 0;
    alteracoes.push({ tabela: 'CPTITULO', acao: cpExistente ? atualizarCP ? 'ATUALIZADO' : 'REUTILIZADO' : 'CRIADO', anterior: cpExistente ?? null, novo: cpExistente ? { ...cpExistente, ...ajusteCP } : novoCP });
    if (atualizarCP) await atualizarTituloExistente(tx, 'CPTITULO', cpExistente!, ajusteCP, simular, alteracoes);
    if (!simular && !cpExistente) {
      await inserir(tx, 'CPTITULO', novoCP);
      await inserir(tx, 'CPOBSERVACAOTITULO', { FORNECEDOR: pedido.PESSOA, EMPRESA: pedido.EMPRESA, TITULO: taxa.TITULO, PARCELA: cp.PARCELA, USUARIOINCLUSAO: usuario, DATAHORAINCLUSAO: data.agora, OBSERVACAO: 'Taxa de Administração do Cartão de Crédito. Baixa na Inclusão por Pedido de Venda. ' + entrada.chaveControle });
    }
    const valoresCP = ratear(entrada.tarifas, rateiosCP.map(linha => abs(centavos(linha.valor_rateio_decimal))));
    for (let i = 0; !cpExistente && i < rateiosCP.length; i++) {
      const novo = { ...copiar(rateiosCP[i], 'SEQUENCIA FILIAL DEPARTAMENTO GRUPOCUSTO CUSTO VEICULO KM'), FORNECEDOR: pedido.PESSOA,
        EMPRESA: pedido.EMPRESA, TITULO: taxa.TITULO, PARCELA: cp.PARCELA, VALOR: valoresCP[i],
        PEDIDO: pedido.PEDIDOSEQUENCIAL, PESSOAPEDIDO: pedido.PESSOA, USUARIOINCLUSAO: usuario, DATAINCLUSAO: data.agora };
      alteracoes.push({ tabela: 'CPRATEIO', novo });
      if (!simular) await inserir(tx, 'CPRATEIO', novo);
    }
    alteracoes.push({ tabela: 'VDPVENDAC', chave: parametros, anterior: { FLAG_FINANCEIRO: pedido.FLAG_FINANCEIRO }, novo: { FLAG_FINANCEIRO: 'S' } });
    if (simular) {
      await tx.rollback(); terminou = true;
      return { status: 'SIMULACAO', pedido, alteracoes, origem:entrada };
    }
    // Alteração de status desativada a pedido do usuário: preservar o status do DECIS.
    await requisicao(tx, parametros).query(`UPDATE dbo.VDPVENDAC SET
      -- STATUS='F',
      -- DATA_STATUS=GETDATE(),
      FLAG_FINANCEIRO='S',USUARIO_ALTERACAO=9996,DATA_ALTERACAO=GETDATE() WHERE ${condicao}`);
    const cabecalho = '-------------\r\nTaxa Mercado Livre atualizada em ' + new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'medium' }).format(new Date()) + ' por Integração Automática\r\n' + corpo + '\r\n-----\r\n';
    const anteriorObservacao = (await requisicao(tx, parametros).query(`SELECT CONVERT(VARCHAR(MAX),COMENTARIO) AS comentario
      FROM dbo.VDPVENDAOBS WHERE ${condicao}`)).recordset[0]?.comentario ?? '';
    await requisicao(tx, { ...parametros, texto: cabecalho }).query(`
      UPDATE dbo.VDPVENDAOBS SET COMENTARIO=@texto+COALESCE(CONVERT(VARCHAR(MAX),COMENTARIO),''),USUARIO_ALTERACAO=9996,DATA_ALTERACAO=GETDATE() WHERE ${condicao};
      IF @@ROWCOUNT=0 INSERT INTO dbo.VDPVENDAOBS(EMPRESA,FILIAL,COLECAO,PESSOA,PEDIDO,COMENTARIO,USUARIO_ALTERACAO,DATA_ALTERACAO)
        VALUES(@EMPRESA,@FILIAL,@COLECAO,@PESSOA,@PEDIDO,@texto,9996,GETDATE());`);
    alteracoes.push({ tabela: 'VDPVENDAOBS', chave: parametros, anterior: { COMENTARIO: anteriorObservacao },
      novo: { COMENTARIO: cabecalho + anteriorObservacao } });
    for (const alteracao of alteracoes) {
      await requisicao(tx, { amazon: entrada.chaveControle, tabela: alteracao.tabela, chave: JSON.stringify(alteracao.chave ?? {}),
        anterior: JSON.stringify(alteracao.anterior ?? null), novo: JSON.stringify(alteracao.novo) }).query(`
        INSERT INTO dbo.MOM_MELI_LOG(chave_integracao,etapa,tabela,chave,anterior,novo)
        VALUES(@amazon,'FINANCEIRO',@tabela,@chave,@anterior,@novo)`);
    }
    await requisicao(tx, { ...parametros, amazon: entrada.chaveControle, origem_hash: entrada.hash,
      origem: JSON.stringify(entrada), marketplace: entrada.idMarketplace }).query(`
      INSERT INTO dbo.MOM_MELI_IMPORTACAO(chave_integracao,empresa,filial,colecao,pessoa,pedido,origem_hash,origem,id_marketplace)
      VALUES(@amazon,@EMPRESA,@FILIAL,@COLECAO,@PESSOA,@PEDIDO,@origem_hash,@origem,@marketplace)`);
    await tx.commit(); terminou = true;
    return { status: 'SUCESSO', pedido, alteracoes, origem:entrada };
  } finally {
    if (!terminou) await tx.rollback().catch(() => {});
  }
}
