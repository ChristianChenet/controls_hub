import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import sql from 'mssql';
for(const linha of (await readFile(new URL('../.env',import.meta.url),'utf8')).split(/\r?\n/)){
 const m=linha.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
 if(m&&!process.env[m[1]])process.env[m[1]]=m[2].trim().replace(/^['"]|['"]$/g,'');
}
process.env.BANCO_URL??=process.env.DATABASE_URL;
const {banco}=await import('../apps/backend/dist/banco/conexao.js');
const {abrirDecisIdentificacao}=await import('../apps/backend/dist/modulos/logistica/identificacaoDecis.js');
const {aplicarEstoqueSeminovos}=await import('../apps/backend/dist/modulos/logistica/estoqueSeminovosDecisEnderecoQA.js');
const {enderecosSeminovos,validarEscolhaEnderecoSeminovos,normalizarEnderecoSeminovos}=await import('../apps/backend/dist/modulos/logistica/seminovosEnderecoQA.js');
let a,t;
try{
 assert.equal(normalizarEnderecoSeminovos(' F11B2F302-1 '),'F11B2F3021');
 assert.throws(()=>validarEscolhaEnderecoSeminovos(true,null,false),/Sem localização/);
 assert.doesNotThrow(()=>validarEscolhaEnderecoSeminovos(true,null,true));
 assert.doesNotThrow(()=>validarEscolhaEnderecoSeminovos(true,1,false));
 assert.throws(()=>validarEscolhaEnderecoSeminovos(true,1,true));
 const b=(await banco.query(`
  SELECT b.id,e.localizacao,e.id AS endereco
  FROM logistica_enderecos_wms e JOIN logistica_barracoes b ON b.empresa_id=e.empresa_id AND b.filial=e.filial AND b.codigo=e.barracao AND b.ativo
  WHERE e.empresa_id=1 AND e.filial='11' AND e.ativo AND (e.localizacao='F11B2F3021' OR b.exige_enderecamento)
  ORDER BY (e.localizacao='F11B2F3021') DESC,e.id LIMIT 1;`)).rows[0];
 assert.ok(b,'Posição de testes não encontrada na filial 11.');
 const u=(await banco.query(`
  SELECT u.id FROM usuarios u JOIN usuarios_empresas e ON e.usuario_id=u.id AND e.empresa_id=1 AND e.ativo
  WHERE u.ativo AND NOT u.excluido AND u.codigo_usuario_decis>0 AND (u.administrador OR u.superadmin) LIMIT 1;`)).rows[0];
 assert.ok(u);
 const etiqueta=b.localizacao.slice(0,-1)+'-'+b.localizacao.slice(-1);
 const exata=await enderecosSeminovos(1,Number(u.id),{barracao_id:b.id,busca:etiqueta,exato:'1'});
 assert.equal(exata.length,1);
 assert.equal(exata[0].id,b.endereco);
 assert.deepEqual(await enderecosSeminovos(1,Number(u.id),{barracao_id:b.id,busca:etiqueta+'99999',exato:'1'}),[]);
 console.log('LEITURA_ENDERECO_OK',etiqueta,exata[0].localizacao);
 a=await abrirDecisIdentificacao(1);
 const epc='079992900000000000029100';
 const atual=(await a.pool.request().input('empresa',sql.Int,a.empresa).input('epc',sql.VarChar(100),epc).query(`
  SELECT Item,NumeroSerie,Filial,Barracao,Localizacao,LocalEstoque FROM dbo.CSH_WmsUnidades WHERE Empresa=@empresa AND EPC=@epc;
 `)).recordset[0];
 assert.equal(atual?.LocalEstoque,11);
 const consultarUnidade=ctx=>new sql.Request(ctx).input('empresa',sql.Int,a.empresa).input('epc',sql.VarChar(100),epc).query(`
  SELECT Item,NumeroSerie,Filial,Barracao,Localizacao,LocalEstoque FROM dbo.CSH_WmsUnidades WHERE Empresa=@empresa AND EPC=@epc;
 `).then(r=>r.recordset[0]);
 t=new sql.Transaction(a.pool);
 await t.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
 const retorno=await aplicarEstoqueSeminovos(t,{empresa:a.empresa,chave:randomUUID(),produto:String(atual.Item),epc,serie:atual.NumeroSerie,
  filialDestino:String(atual.Filial),filialOrigem:String(atual.Filial),localDestino:9,operacao:'AUTO',
  barracao:atual.Barracao,localizacao:null,observacao:'Teste de retorno sem localização com rollback',caracteristicas:[],
  usuario:419,retornoEstoque:true,temFoto:true,exigirFotoMovimento:true});
 assert.equal(retorno.acao,'RETORNO_ESTOQUE');
 const depois=await consultarUnidade(t);
 assert.equal(depois.Localizacao,null);
 assert.equal(depois.Barracao,atual.Barracao);
 assert.equal(depois.LocalEstoque,9);
 await t.rollback();t=null;
 assert.deepEqual(await consultarUnidade(a.pool),atual);
 console.log('ENDERECOS_SEMINOVOS_VALIDADOS');
}finally{
 if(t)await t.rollback().catch(()=>{});
 if(a)await a.pool.close();
 await banco.end();
}
