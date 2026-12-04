import {readFile, writeFile} from 'node:fs/promises';
import sql from 'mssql';
for(const linha of (await readFile(new URL('../.env',import.meta.url),'utf8')).split(/\r?\n/)){
  const m=linha.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
  if(m&&!process.env[m[1]])process.env[m[1]]=m[2].trim().replace(/^['"]|['"]$/g,'');
}
process.env.BANCO_URL??=process.env.DATABASE_URL;
const {banco}=await import('../apps/backend/dist/banco/conexao.js');
const {abrirDecisIdentificacao}=await import('../apps/backend/dist/modulos/logistica/identificacaoDecis.js');
const {saldosUnidadeSeminovos}=await import('../apps/backend/dist/modulos/logistica/saldoUnidadeSeminovos.js');
let a;
try{a=await abrirDecisIdentificacao(1);const r=await a.pool.request().input('empresa',sql.Int,a.empresa).query("SELECT c.ORCAMENTO,c.PEDIDO,c.Vendedor,c.EMPRESAESPELHO,c.FILIALESPELHO,c.ORCAMENTOESPELHO,c.ValorFreteTotal,c.FORMA_PGTO,i.SEQUENCIA,i.QUANTIDADE,i.NO_SERIE,i.TIPO_QTDE,i.PRECO_UNITARIO,i.TIPO_PRECO,i.QUANTIDADEVOLUME,i.QUANTIDADEDEVOLVIDA,i.QUANTIDADEENTREGUE,i.VALORCUSTO,i.VALOR_DESC_TOTAL\nFROM dbo.VDORCAMENTOC c JOIN dbo.VDORCAMENTOI i ON i.EMPRESA=c.EMPRESA AND i.FILIAL=c.FILIAL AND i.ORCAMENTO=c.ORCAMENTO WHERE c.EMPRESA=@empresa AND c.ORCAMENTO IN(1104113,1105819,1105820,1109322) AND i.ITEM=34764;\nSELECT t.name tabela,STRING_AGG(c.name,',') campos FROM sys.tables t JOIN sys.columns c ON c.object_id=t.object_id WHERE t.name IN('VDPVENDAI','VDPVENDAC') GROUP BY t.name;\nSELECT m.DOCUMENTO,m.TIPO_QTDE,m.HIST_QTDE,m.QTDE_MOVIMENTO,m.QTDE_SALDO FROM dbo.CEMOVQTDE m WHERE m.EMPRESA=@empresa AND m.ITEM=34764 AND m.DOCUMENTO IN('1105819','1109322') ORDER BY m.DOCUMENTO,m.TIPO_QTDE;");
for(const [i,set] of r.recordsets.entries())console.log('DECIS_'+i,JSON.stringify(set));console.log('CONCLUIDO');
}finally{if(a)await a.pool.close();await banco.end();}
