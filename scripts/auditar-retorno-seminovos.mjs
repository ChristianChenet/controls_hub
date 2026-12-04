import {readFile} from 'node:fs/promises';
import sql from 'mssql';
for(const l of (await readFile(new URL('../.env',import.meta.url),'utf8')).split(/\r?\n/)){
 const m=l.match(/^([A-Z_][A-Z_0-9]*)=(.*)$/);
 if(m&&!process.env[m[1]])process.env[m[1]]=m[2].trim().replace(/^['"]|['"]$/g,'');
}
process.env.BANCO_URL??=process.env.DATABASE_URL;
const {banco}=await import('../apps/backend/dist/banco/conexao.js');
const {abrirDecisIdentificacao}=await import('../apps/backend/dist/modulos/logistica/identificacaoDecis.js');
const a=await abrirDecisIdentificacao(1);
try{
 const r=await a.pool.request().input('empresa',sql.Int,a.empresa).query(`
 SELECT c.*,v.TIPOQUANTIDADE AS tipo_configurado,v.HISTORICO AS historico_configurado
 FROM dbo.CSH_WmsInstrucoes c JOIN dbo.VDINSTRUCAO_MOVIMENTACAO v ON v.EMPRESA=c.Empresa AND v.INSTRUCAO=c.Instrucao
 WHERE c.Empresa=@empresa ORDER BY c.TipoQuantidade,c.Direcao,v.TIPOQUANTIDADE;
 SELECT TOP (8) t.EPC,t.Item,t.NumeroSerie,t.Filial,t.Barracao FROM dbo.CSH_WmsUnidades t
  WHERE t.Empresa=@empresa AND t.LocalEstoque=11 ORDER BY t.AtualizadoEm DESC;`);
 console.log('INSTRUCOES_SEMINOVOS',JSON.stringify(r.recordsets[0]));
 console.log('AMOSTRA_SEMINOVOS',JSON.stringify(r.recordsets[1]));
 console.log('AUDITORIA_SEMINOVOS_OK');
}finally{await a.pool.close();await banco.end();}
