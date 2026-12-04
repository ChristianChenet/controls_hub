import {readFile} from 'node:fs/promises';
import sql from 'mssql';
for (const l of (await readFile(new URL('../.env',import.meta.url),'utf8')).split(/\r?\n/)) {
  const m=l.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
  if(m&&!process.env[m[1]])process.env[m[1]]=m[2].trim().replace(/^['"]|['"]$/g,'');
}
process.env.BANCO_URL??=process.env.DATABASE_URL;
const {banco}=await import('../apps/backend/dist/banco/conexao.js');
const {abrirDecisIdentificacao}=await import('../apps/backend/dist/modulos/logistica/identificacaoDecis.js');
const {saldosUnidadeSeminovos}=await import('../apps/backend/dist/modulos/logistica/saldoUnidadeSeminovos.js');
const serie='02YJPXDX800246', item=34764, empresa=1;
let a;
try {
  const hub=(await banco.query("SELECT id,epc,chave,status,destino,retorno_decis,conexao_id,empresa_decis,codigo_usuario_decis FROM logistica_seminovos WHERE empresa_id=$1 AND codigo_produto=$2 AND numero_serie=$3 ORDER BY id",[empresa,String(item),serie])).rows;
  console.log('HUB',JSON.stringify(hub));
  console.log('CONFERENCIA',JSON.stringify((await banco.query("SELECT filial,codigo,numero_serie,epc,quantidade_fisico,quantidade_seminovos,localizacao,barracao,tipo,ativo FROM logistica_conferencia_decis WHERE empresa_id=$1 AND codigo=$2 AND numero_serie=$3",[empresa,String(item),serie])).rows));
  a=await abrirDecisIdentificacao(empresa);
  if(hub[0]) console.log('SALDO_ATUAL',JSON.stringify(await saldosUnidadeSeminovos(a.pool,a.empresa,String(item),hub[0].epc,serie)));
  const r=await a.pool.request().input('empresa',sql.Int,a.empresa).input('item',sql.Int,item).input('serie',sql.VarChar(100),serie).query(`
    SELECT ITEM,ComposicaoVolume FROM dbo.CEITEM WHERE EMPRESA=@empresa AND ITEM=@item;
    SELECT c.ORCAMENTO,c.FILIAL,c.FilialEstoque,c.SITUACAO,c.STATUS_ESTOQUE,c.INSTRUCAO,c.DATA_ORCAMENTO,i.SEQUENCIA,i.NO_SERIE,i.QUANTIDADE,i.TIPO_QTDE,n.NumeroSerie,n.Quantidade,n.QuantidadeMovimentada,v.ENTRADA_SAIDA,v.FLAG_ESTOQUE,v.FLAG_ESTOQUE_FINAL
    FROM dbo.VDORCAMENTOI i JOIN dbo.VDORCAMENTOC c ON c.EMPRESA=i.EMPRESA AND c.FILIAL=i.FILIAL AND c.ORCAMENTO=i.ORCAMENTO
    LEFT JOIN dbo.VDOrcamentoINumeroSerie n ON n.Empresa=i.EMPRESA AND n.Filial=i.FILIAL AND n.Orcamento=i.ORCAMENTO AND n.Item=i.ITEM AND n.Sequencia=i.SEQUENCIA AND LTRIM(RTRIM(n.NumeroSerie))=@serie
    LEFT JOIN dbo.VDINSTRUCAO v ON v.EMPRESA=c.EMPRESA AND v.INSTRUCAO=c.INSTRUCAO
    WHERE i.EMPRESA=@empresa AND i.ITEM=@item AND (LTRIM(RTRIM(i.NO_SERIE))=@serie OR n.NumeroSerie IS NOT NULL) ORDER BY c.DATA_ORCAMENTO,c.ORCAMENTO;
    SELECT m.FILIAL,m.TIPO_QTDE,m.DATA,m.DOCUMENTO,m.HIST_QTDE,h.DESCRICAO,h.ENTRADA_SAIDA,m.QTDE_MOVIMENTO,m.QTDE_SALDO
    FROM dbo.CEMOVQTDE m LEFT JOIN dbo.CEHISTQTDE h ON h.EMPRESA=m.EMPRESA AND h.HIST_QTDE=m.HIST_QTDE
    WHERE m.EMPRESA=@empresa AND m.ITEM=@item
      AND (m.DOCUMENTO IN('1104113','1105820','1105819','1109322','1124157','1207106','1253883','1253915','1257489','1297111','1297053','1297667','1336752') OR (m.FILIAL=1 AND m.DATA>='20260901'))
    ORDER BY m.DATA,m.SEQUENCIA,m.FILIAL,m.TIPO_QTDE;
    SELECT FILIAL,TIPO_QTDE,QTDE_SALDO FROM dbo.CEMOVQTDEITEM WHERE EMPRESA=@empresa AND ITEM=@item AND TIPO_QTDE IN(1,9,11) ORDER BY FILIAL,TIPO_QTDE;
    SELECT m.Sequencia,m.Item,m.NumeroSerie,m.EPC,m.FlagSituacao,m.QuantidadeEntrada,m.QuantidadeSaida,m.DataHoraInclusao,m.DataHoraAlteracao,m.Documento,m.CodigoReduzido,c.Descricao,a.Filial
    FROM dbo.CEMovimentacaoCelula m LEFT JOIN dbo.CECelula c ON c.CodigoReduzido=m.CodigoReduzido LEFT JOIN dbo.CEArmazem a ON a.Armazem=c.Armazem
    WHERE m.Item=@item AND RTRIM(m.NumeroSerie)=@serie ORDER BY m.Sequencia;
    SELECT name FROM sys.tables WHERE name LIKE '%Contagem%' OR name LIKE '%Inventario%' OR name LIKE '%Balanco%' ORDER BY name;
    SELECT * FROM dbo.CSH_WmsInstrucoes WHERE Empresa=@empresa AND TipoQuantidade IN(0,1,9,11);
  `);
  for (const [i,set] of r.recordsets.entries()) console.log('DECIS_'+i,JSON.stringify(set));
} finally {if(a)await a.pool.close();await banco.end();}
