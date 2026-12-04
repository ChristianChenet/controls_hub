import assert from 'node:assert/strict';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import sql from 'mssql';

for (const linha of (await readFile(new URL('../.env', import.meta.url), 'utf8')).split(/\r?\n/)) {
  const m = linha.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim().replace(/^['"]|['"]$/g, '');
}
process.env.BANCO_URL ??= process.env.DATABASE_URL;
const {banco} = await import('../apps/backend/dist/banco/conexao.js');
const {abrirDecisIdentificacao} = await import('../apps/backend/dist/modulos/logistica/identificacaoDecis.js');
const {saldosUnidadeSeminovos} = await import('../apps/backend/dist/modulos/logistica/saldoUnidadeSeminovos.js');

const empresa = 1;
const filial = 1;
const item = 39186;
const alvos = new Map([[4, 1331405], [5, 1331414]]);
const aplicar = process.argv.includes('--aplicar');
let conexao, transacao;
try {
  const hub = (await banco.query("SELECT * FROM logistica_seminovos WHERE empresa_id=$1 AND id=ANY($2::bigint[]) AND status='INTEGRADO' ORDER BY id", [empresa, [...alvos.keys()]])).rows;
  assert.equal(hub.length, alvos.size);
  assert.ok(hub.every(r => Number(r.codigo_produto) === item && Number(r.destino.filial) === filial && r.numero_serie && r.conexao_id === hub[0].conexao_id && r.empresa_decis === hub[0].empresa_decis));
  conexao = await abrirDecisIdentificacao(empresa, {conexao_id:Number(hub[0].conexao_id),empresa_decis:Number(hub[0].empresa_decis)});
  transacao = new sql.Transaction(conexao.pool);
  await transacao.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
  const req = () => new sql.Request(transacao).input('empresa',sql.Int,conexao.empresa).input('filial',sql.Int,filial).input('item',sql.Int,item);
  const saldos = () => req().query(`
    SELECT DATA,SEQUENCIA,DOCUMENTO,QTDE_MOVIMENTO,QTDE_SALDO FROM dbo.CEMOVQTDE WHERE EMPRESA=@empresa AND FILIAL=@filial AND ITEM=@item AND TIPO_QTDE=11 ORDER BY DATA,SEQUENCIA;
    SELECT QTDE_SALDO AS cache,dbo.BUSCASALDO(@empresa,@filial,@item,11,GETDATE()) AS saldo FROM dbo.CEMOVQTDEITEM WHERE EMPRESA=@empresa AND FILIAL=@filial AND ITEM=@item AND TIPO_QTDE=11;
  `);
  await req().query('SET XACT_ABORT ON; SET LOCK_TIMEOUT 10000; SELECT TOP(1) 1 AS bloqueio FROM dbo.CEMOVQTDE WITH(TABLOCKX,HOLDLOCK)');
  const antes = (await saldos()).recordsets;
  assert.equal(antes[1].length,1);
  assert.equal(antes[1][0].saldo,antes[1][0].cache);
  const backup = [];
  const resultados = [];
  let totalReduzido = 0;
  for (const h of hub) {
    const romaneio = alvos.get(Number(h.id));
    const doc = () => req().input('chave',sql.UniqueIdentifier,h.chave).input('epc',sql.VarChar(100),h.epc).input('serie',sql.VarChar(100),h.numero_serie).input('romaneio',sql.Int,romaneio);
    const selecao = (await doc().query(`
      SELECT t.Resultado,i.SEQUENCIA,i.QUANTIDADE,n.Quantidade AS quantidade_serie,n.QuantidadeMovimentada,m.DATA,m.SEQUENCIA AS sequencia_mov,m.QTDE_MOVIMENTO,m.QTDE_SALDO
      FROM dbo.CSH_WmsTriagens t
      JOIN dbo.CEITEM p ON p.EMPRESA=t.Empresa AND p.ITEM=t.Item AND p.ComposicaoVolume=2
      JOIN dbo.CSH_WmsDocumentos d ON d.Empresa=t.Empresa AND d.Chave=t.Chave AND d.Filial=t.FilialDestino AND d.TipoQuantidade=11 AND d.Direcao='E' AND d.Item=t.Item AND d.EPC=t.EPC AND d.NumeroSerie=t.NumeroSerie AND d.Orcamento=@romaneio
      JOIN dbo.VDORCAMENTOC c ON c.EMPRESA=d.Empresa AND c.FILIAL=d.Filial AND c.ORCAMENTO=d.Orcamento AND c.INSTRUCAO=d.Instrucao AND c.SITUACAO='E'
      JOIN dbo.VDORCAMENTOI i ON i.EMPRESA=c.EMPRESA AND i.FILIAL=c.FILIAL AND i.ORCAMENTO=c.ORCAMENTO AND i.ITEM=t.Item AND i.NO_SERIE=@serie
      JOIN dbo.VDOrcamentoINumeroSerie n ON n.Empresa=i.EMPRESA AND n.Filial=i.FILIAL AND n.Orcamento=i.ORCAMENTO AND n.Item=i.ITEM AND n.Sequencia=i.SEQUENCIA AND n.NumeroSerie=@serie
      JOIN dbo.CEMOVQTDE m ON m.EMPRESA=d.Empresa AND m.FILIAL=d.Filial AND m.ITEM=t.Item AND m.TIPO_QTDE=11 AND m.DOCUMENTO=CONVERT(VARCHAR(10),@romaneio)
      JOIN dbo.CEHISTQTDE hist ON hist.EMPRESA=m.EMPRESA AND hist.HIST_QTDE=m.HIST_QTDE AND hist.ENTRADA_SAIDA='E'
      WHERE t.Empresa=@empresa AND t.Chave=@chave AND t.Item=@item AND t.EPC=@epc AND t.NumeroSerie=@serie AND t.FilialDestino=@filial AND t.LocalDestino=11 AND t.Documento=CONVERT(VARCHAR(10),@romaneio);
    `)).recordset;
    assert.equal(selecao.length,1);
    const linha = selecao[0];
    const retorno = JSON.parse(linha.Resultado);
    assert.equal(retorno.acao,'INCLUSAO');
    assert.equal(retorno.movimentos.length,1);
    const movimento = retorno.movimentos[0];
    const quantidade = linha.QTDE_MOVIMENTO;
    assert.ok(quantidade === 1 || quantidade === 0.5);
    assert.ok([linha.QUANTIDADE,linha.quantidade_serie,linha.QuantidadeMovimentada,movimento.delta].every(q => q === quantidade));
    const saldoUnidade = async () => (await saldosUnidadeSeminovos(transacao,conexao.empresa,String(item),h.epc,h.numero_serie)).find(s => s.filial===String(filial) && s.tipo===11)?.quantidade;
    assert.equal(await saldoUnidade(),quantidade);
    backup.push({hub:h,decis:linha});
    if (quantidade === 1) {
      movimento.delta = 0.5;
      movimento.antes = linha.QTDE_SALDO - 1;
      movimento.depois = linha.QTDE_SALDO - 0.5;
      await doc().input('sequencia',sql.Int,linha.SEQUENCIA).input('sequencia_mov',sql.Int,linha.sequencia_mov).input('data',sql.DateTime,linha.DATA).input('resultado',sql.NVarChar(sql.MAX),JSON.stringify(retorno)).query(`
        UPDATE dbo.VDORCAMENTOI SET QUANTIDADE=0.5,DATA_ALTERACAO=GETDATE() WHERE EMPRESA=@empresa AND FILIAL=@filial AND ORCAMENTO=@romaneio AND ITEM=@item AND SEQUENCIA=@sequencia AND NO_SERIE=@serie AND QUANTIDADE=1;
        IF @@ROWCOUNT<>1 THROW 51001,'Item do romaneio divergente.',1;
        UPDATE dbo.VDOrcamentoINumeroSerie SET Quantidade=0.5,QuantidadeMovimentada=0.5 WHERE Empresa=@empresa AND Filial=@filial AND Orcamento=@romaneio AND Item=@item AND Sequencia=@sequencia AND NumeroSerie=@serie AND Quantidade=1 AND QuantidadeMovimentada=1;
        IF @@ROWCOUNT<>1 THROW 51001,'Quantidade da série divergente.',1;
        UPDATE dbo.CEMOVQTDE SET QTDE_MOVIMENTO=0.5,DATA_ALTERACAO=GETDATE() WHERE EMPRESA=@empresa AND FILIAL=@filial AND ITEM=@item AND TIPO_QTDE=11 AND DATA=@data AND SEQUENCIA=@sequencia_mov AND DOCUMENTO=CONVERT(VARCHAR(10),@romaneio) AND QTDE_MOVIMENTO=1;
        IF @@ROWCOUNT<>1 THROW 51001,'Movimento do estoque divergente.',1;
        UPDATE dbo.CEMOVQTDE SET QTDE_SALDO=QTDE_SALDO-0.5 WHERE EMPRESA=@empresa AND FILIAL=@filial AND ITEM=@item AND TIPO_QTDE=11 AND (DATA>@data OR (DATA=@data AND SEQUENCIA>=@sequencia_mov));
        IF EXISTS(SELECT 1 FROM dbo.CEMOVQTDE WHERE EMPRESA=@empresa AND FILIAL=@filial AND ITEM=@item AND TIPO_QTDE=11 AND (DATA>@data OR (DATA=@data AND SEQUENCIA>=@sequencia_mov)) AND QTDE_SALDO<0) THROW 51001,'O ajuste gera saldo histórico negativo.',1;
        UPDATE dbo.CEMOVQTDEITEM SET QTDE_SALDO=QTDE_SALDO-0.5 WHERE EMPRESA=@empresa AND FILIAL=@filial AND ITEM=@item AND TIPO_QTDE=11 AND QTDE_SALDO>=0.5;
        IF @@ROWCOUNT<>1 THROW 51001,'Saldo acumulado insuficiente.',1;
        UPDATE dbo.VDORCAMENTOC SET DATA_ALTERACAO=GETDATE() WHERE EMPRESA=@empresa AND FILIAL=@filial AND ORCAMENTO=@romaneio;
        UPDATE dbo.CSH_WmsTriagens SET Resultado=@resultado WHERE Empresa=@empresa AND Chave=@chave;
        IF @@ROWCOUNT<>1 THROW 51001,'Registro de integração divergente.',1;
      `);
      totalReduzido += 0.5;
    }
    assert.equal(await saldoUnidade(),0.5);
    resultados.push({id:h.id,romaneio,epc:h.epc,serie:h.numero_serie,antes:quantidade,depois:0.5,retorno});
  }
  const depois = (await saldos()).recordsets;
  assert.equal(depois[0].length,antes[0].length);
  assert.equal(depois[1][0].saldo,antes[1][0].saldo-totalReduzido);
  assert.equal(depois[1][0].cache,depois[1][0].saldo);
  if (aplicar) {
    const pasta = new URL('../backups/',import.meta.url);
    await mkdir(pasta,{recursive:true});
    const arquivo = new URL('seminovos-volume-39186-'+new Date().toISOString().replace(/[:.]/g,'-')+'.json',pasta);
    await writeFile(arquivo,JSON.stringify({backup,antes,depois,resultados},null,2),{flag:'wx'});
    await transacao.commit();
    transacao = null;
    for (const r of resultados) {
      const atual = await banco.query("UPDATE logistica_seminovos SET retorno_decis=$3,alterado_em=NOW() WHERE empresa_id=$1 AND id=$2 AND status='INTEGRADO' AND retorno_decis IS DISTINCT FROM $3::jsonb",[empresa,r.id,JSON.stringify(r.retorno)]);
      console.log('HUB_ATUALIZADO',r.id,atual.rowCount);
    }
  } else {
    await transacao.rollback();
    transacao = null;
  }
  console.log(JSON.stringify({aplicar,item,filial,estoque:11,antes:antes[1][0].saldo,depois:depois[1][0].saldo,registros:resultados.map(({retorno,...r})=>r)}));
} finally {
  if (transacao) await transacao.rollback().catch(()=>{});
  if (conexao) await conexao.pool.close();
  await banco.end();
}
