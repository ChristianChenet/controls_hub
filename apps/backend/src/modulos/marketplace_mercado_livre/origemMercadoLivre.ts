import { createHash } from 'node:crypto';
import sql from 'mssql';
import { parametrosPedido, requisicao } from '../marketplace_amazon/decisAmazon.js';
import { centavosMercadoLivre as centavos, dinheiroMercadoLivre as dinheiro, ratearMercadoLivre as ratear, totaisMercadoLivre } from './valoresMercadoLivre.js';

type Linha = Record<string, any>;
export const vendedorMercadoLivre = 55500; // Conferido em VDPVENDAC/CGPESSOA, pedido 767576.
export type OrigemMercadoLivre = Awaited<ReturnType<typeof lerOrigemMercadoLivre>>;

export async function localizarPedidoMercadoLivre(origem: sql.ConnectionPool | sql.Transaction, empresa: number, numero: number) {
  const pedidos = (await requisicao(origem, {empresa, numero, vendedor:vendedorMercadoLivre}).query(`
    SELECT c.* FROM dbo.VDPVENDAC c
    JOIN dbo.CGPESSOA v ON v.PESSOA=c.VENDEDOR
    WHERE c.EMPRESA=@empresa AND c.PEDIDO=@numero AND c.VENDEDOR=@vendedor
      AND UPPER(LTRIM(RTRIM(v.NOME)))='MERCADO LIVRE'`)).recordset;
  if (!pedidos.length) throw new Error('PEDIDO_NAO_ENCONTRADO: pedido não pertence ao vendedor MERCADO LIVRE');
  if (pedidos.length !== 1) throw new Error('PEDIDO_AMBIGUO: informe a chave completa antes de integrar');
  return pedidos[0];
}

export async function lerOrigemMercadoLivre(tx: sql.Transaction, pedido: Linha) {
  if (pedido.VENDEDOR !== vendedorMercadoLivre) throw new Error('VENDEDOR_NAO_AUTORIZADO');
  if (!Number.isInteger(pedido.PEDIDOSEQUENCIAL) || pedido.PEDIDOSEQUENCIAL < 1 || pedido.PEDIDOSEQUENCIAL > 99999999) throw new Error('SEQUENCIAL_INVALIDO');
  const parametros = parametrosPedido(pedido);
  const filtro = Object.keys(parametros).map(c => `[${c}]=@${c}`).join(' AND ');
  const atributos = (await requisicao(tx, {...parametros, sequencial:pedido.PEDIDOSEQUENCIAL}).query(`
    SELECT DAV.Documento,DAV.Atributo,DAV.Sequencia,DA.NomeTecnico,DA.Descricao,DA.TipoDado,
      CONVERT(varchar(40),CONVERT(decimal(15,2),DAV.ValorNumerico)) AS valor,
      DAV.Observacao,DAV.UsuarioInclusao,DAV.DataHoraInclusao,DAV.UsuarioAlteracao,DAV.DataHoraAlteracao
    FROM dbo.GDDocumentoAtributoValor DAV WITH(UPDLOCK,HOLDLOCK)
    JOIN dbo.GDDocumentoAtributo DA ON DA.Atributo=DAV.Atributo
    JOIN dbo.GDDocumento GD ON GD.Documento=DAV.Documento
    WHERE GD.ReferenciaDocumento='PV'+RIGHT('00000000'+CONVERT(varchar(20),@sequencial),8)
      AND GD.Pessoa=@PESSOA AND DAV.Atributo=9 AND DAV.ValorNumerico>0
      AND ISNULL(DA.FlagSituacao,1)=1 ORDER BY DAV.Documento,DAV.Sequencia`)).recordset;
  if (!atributos.length) throw new Error('TAXA_AUSENTE: atributo 9 ativo e positivo não encontrado');
  if (atributos.some(a => a.TipoDado !== 'N' || a.NomeTecnico !== 'marketplaceFee')) throw new Error('ATRIBUTO_DIVERGENTE: conferir configuração do atributo 9');
  if (new Set(atributos.map(a => a.Documento)).size !== 1) throw new Error('DOCUMENTO_AMBIGUO: múltiplos documentos GED para o pedido');
  const itens = (await requisicao(tx,parametros).query(`SELECT ITEM,SEQUENCIA,DESCRICAO,Conjunto,EmpresaConjunto,FilialConjunto,GRUPO,
      CONVERT(varchar(40),CONVERT(decimal(19,4),QTDE_PEDIDA)) AS quantidade,
      CONVERT(varchar(40),CONVERT(decimal(15,2),PRECO_UNITARIO*QTDE_PEDIDA)) AS bruto,
      CONVERT(varchar(40),CONVERT(decimal(19,6),VALORDESCONTO)) AS desconto_origem,
      SKU_ECOMERC,ITEM_ECOMERC,PRECO_ECOMERC,ENVIO_ECOMERC,TARIFA_ECOMERC,GANHOS_ECOMERC
    FROM dbo.VDPVENDAI WITH(UPDLOCK,HOLDLOCK) WHERE ${filtro} ORDER BY SEQUENCIA,ITEM`)).recordset;
  if (!itens.length || itens.some(i => !/^\d+\.\d{4}$/.test(i.quantidade) || BigInt(i.quantidade.replace('.','')) <= 0n || centavos(i.bruto) < 0n)) throw new Error('ITENS_INVALIDOS');
  const totaisDb = (await requisicao(tx,parametros).query(`SELECT
      CONVERT(varchar(40),CONVERT(decimal(15,2),VALOR_TOTAL_PRODUTOS)) AS liquido,
      CONVERT(varchar(40),CONVERT(decimal(15,2),VALOR_TOTAL_SERVICOS)) AS servicos,
      CONVERT(varchar(40),CONVERT(decimal(15,2),VALOR_FRETE)) AS frete,
      CONVERT(varchar(40),CONVERT(decimal(15,2),VALOR_TOTAL)) AS total
    FROM dbo.VDPVENDAC WITH(UPDLOCK,HOLDLOCK) WHERE ${filtro}`)).recordset[0];
  if (!totaisDb) throw new Error('TOTAIS_AUSENTES');
  const servicosPedido = (await requisicao(tx,parametros).query(`SELECT S.SERVICO,
      RTRIM(COALESCE(NULLIF(S.DESCRICAO,''),C.DESCRICAO)) AS descricao,
      CONVERT(varchar(40),CONVERT(decimal(15,2),S.QUANTIDADE*S.VALOR_UNITARIO)) AS valor
    FROM dbo.VDPVENDASERVICO S WITH(UPDLOCK,HOLDLOCK)
    LEFT JOIN dbo.CESERVICO C ON C.EMPRESA=S.EMPRESA AND C.SERVICO=S.SERVICO
    WHERE S.EMPRESA=@EMPRESA AND S.FILIAL=@FILIAL AND S.COLECAO=@COLECAO AND S.PESSOA=@PESSOA AND S.PEDIDO=@PEDIDO`)).recordset;
  if (servicosPedido.some(s => centavos(s.valor ?? '0.00') !== 0n && s.SERVICO !== 20 && !/frete/i.test(s.descricao ?? ''))) throw new Error('PEDIDO_COM_SERVICO: revisar composição financeira');
  // Há pedidos com o frete repetido no totalizador de serviços, sem serviço real.
  // Não somar o frete duas vezes; o total do pedido continua sendo validado abaixo.
  if (centavos(totaisDb.servicos ?? '0.00') !== 0n && centavos(totaisDb.servicos) !== centavos(totaisDb.frete)) throw new Error('TOTAL_SERVICOS_DIVERGENTE: revisar composição financeira');
  const taxaOriginal = dinheiro(atributos.reduce((s,a) => s+centavos(a.valor),0n));
  const bruto = dinheiro(itens.reduce((s,i) => s+centavos(i.bruto),0n));
  const totais = totaisMercadoLivre({produtosBrutos:bruto,produtosLiquidos:totaisDb.liquido,frete:totaisDb.frete,totalPedido:totaisDb.total,taxaOriginal});
  const codigos = (await requisicao(tx,parametros).query(`SELECT DISTINCT CodigoAuxiliar FROM dbo.VDPVendaCodigoAuxiliar
    WHERE ${filtro} AND FlagPerfilCodigo=901`)).recordset.map(l => String(l.CodigoAuxiliar).trim());
  if (codigos.length > 1) throw new Error('CODIGO_MARKETPLACE_AMBIGUO');
  const pesos = itens.map(i => centavos(i.bruto));
  const fretes = ratear(totais.frete,pesos);
  const taxasOriginais = ratear(totais.taxaOriginal,pesos);
  const descontos = ratear(totais.descontoProdutos,pesos);
  const componentes = itens.map((i,n) => ({...i,preco:i.bruto,envio:fretes[n],taxaOriginal:taxasOriginais[n],desconto:descontos[n],
    tarifa:dinheiro(centavos(taxasOriginais[n])-centavos(descontos[n])),
    ganhos:dinheiro(centavos(i.bruto)+centavos(fretes[n])-centavos(taxasOriginais[n]))}));
  const baseHash = {parametros,sequencial:pedido.PEDIDOSEQUENCIAL,vendedor:pedido.VENDEDOR,totais,
    atributos:atributos.map(a => ({Documento:a.Documento,Atributo:a.Atributo,Sequencia:a.Sequencia,valor:a.valor})),
    itens:itens.map(i => ({ITEM:i.ITEM,SEQUENCIA:i.SEQUENCIA,quantidade:i.quantidade,bruto:i.bruto,desconto_origem:i.desconto_origem}))};
  const hash = createHash('sha256').update(JSON.stringify(baseHash)).digest('hex');
  const idMarketplace = codigos[0] || String(pedido.PEDIDO);
  const chaveControle = `MELI:${pedido.EMPRESA}:${pedido.PEDIDOSEQUENCIAL}`;
  const resumo = `Mercado Livre · Pedido ${idMarketplace} · DECIS ${pedido.PEDIDO}\r\n`
    +`Documento GED: ${atributos[0].Documento}; atributo 9; sequências: ${atributos.map(a=>a.Sequencia).join(', ')}\r\n`
    +`Produtos antes do desconto: ${totais.produtosBrutos}\r\nDesconto dos produtos: ${totais.descontoProdutos}\r\nFrete: ${totais.frete}\r\n`
    +`Taxa original do marketplace: ${totais.taxaOriginal}\r\nTaxa ajustada (original menos desconto): ${totais.tarifas}\r\n`
    +`Valor a receber: ${totais.ganhos}\r\nTotal do pedido: ${totais.totalPedido}`;
  return {chaveControle,idMarketplace,hash,atributos,componentes,totais,tarifas:totais.tarifas,ganhos:totais.ganhos,resumo};
}

