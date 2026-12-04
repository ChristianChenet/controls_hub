import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';

for(const linha of (await readFile(new URL('../.env',import.meta.url),'utf8')).split(/\r?\n/)){
 const m=linha.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
 if(m&&!process.env[m[1]])process.env[m[1]]=m[2].trim().replace(/^['"]|['"]$/g,'');
}
process.env.BANCO_URL??=process.env.DATABASE_URL;
const {banco}=await import('../apps/backend/dist/banco/conexao.js');
const {buscarDestinoEnderecamento,estoqueEnderecavel}=await import('../apps/backend/dist/modulos/logistica/enderecamentoProdutoQA.js');
const {aplicarRetratoConferencia}=await import('../apps/backend/dist/modulos/logistica/conferenciaEstoqueEnderecoQA.js');
const c=await banco.connect();
try{
 const migracao=await readFile(new URL('../database/migrations/100_logistica_enderecamento_produto.sql',import.meta.url),'utf8');
 await c.query(migracao);
 assert.equal(estoqueEnderecavel([{filial:'11',tipo:9,quantidade:0.5},{filial:'11',tipo:1,quantidade:0.5}]).tipo,9);
 assert.equal(estoqueEnderecavel([{filial:'11',tipo:9,quantidade:1},{filial:'1',tipo:11,quantidade:1}]),null);
 const {rows:[e]}=await c.query(`SELECT a.usuario_id,e.id,e.empresa_id,e.filial,e.barracao,e.localizacao
 FROM logistica_enderecos_wms e JOIN logistica_usuario_locais_wms a USING(empresa_id,filial,barracao)
 WHERE e.ativo AND e.localizacao ~ '^F[0-9]+B' AND length(e.localizacao)>8 AND e.empresa_id=1
 ORDER BY (e.localizacao='F11B2F3021') DESC,e.id LIMIT 1`);
 assert.ok(e,'Nenhum endereço autorizado de teste encontrado.');
 const consulta={filial:e.filial,barracao:e.barracao,localizacao:e.localizacao.slice(0,-1)+'-'+e.localizacao.at(-1)};
 assert.equal((await buscarDestinoEnderecamento(Number(e.empresa_id),Number(e.usuario_id),consulta)).id,e.id);
 await assert.rejects(buscarDestinoEnderecamento(Number(e.empresa_id),2147483646,consulta),/não foi encontrada/);

 await c.query('BEGIN');
 const epc='000000000000000000000009',codigo='2147483645',serie='QA-ENDERECAMENTO';
 await c.query(`INSERT INTO logistica_enderecamento_produto
  (empresa_id,empresa_decis,usuario_id,chave,epc,codigo,descricao,numero_serie,identidade_retrato,filial,local_estoque,
  destino_barracao,destino_localizacao,destino_id,retrato_localizacao)
  VALUES($1,1,$2,$3,$4,$5,'Teste com rollback',$6,$6,$7,9,$8,$9,$10,'SEM LOCALIZACAO WMS')`,
  [e.empresa_id,e.usuario_id,randomUUID(),epc,codigo,serie,e.filial,e.barracao,e.localizacao,e.id]);
 const retrato={filial:e.filial,codigo,tipo:'SERIE',numero_serie:serie,descricao:'Teste com rollback',epc:'',
  localizacao:'SEM LOCALIZACAO WMS',entrada:0.5,saida:0,quantidade:0.5,quantidade_fisico:0.5,quantidade_seminovos:0,
  sem_serie:false,barracao:null,alteracao_origem:null};
 await aplicarRetratoConferencia(c,Number(e.empresa_id),1,[retrato],{codigo});
 const {rows:[r]}=await c.query('SELECT epc,barracao,localizacao,localizacao_mapa,quantidade FROM logistica_conferencia_decis WHERE empresa_id=$1 AND codigo=$2',[e.empresa_id,codigo]);
 assert.equal(r.epc,epc);
 assert.equal(r.barracao,e.barracao);
 assert.equal(r.localizacao,e.localizacao);
 assert.equal(r.localizacao_mapa,e.localizacao);
 assert.equal(Number(r.quantidade),0.5);
 await c.query('ROLLBACK');
 console.log('ENDERECAMENTO_VALIDADO',consulta.localizacao,e.localizacao);
}finally{
 await c.query('ROLLBACK').catch(()=>{});
 c.release();
 await banco.end();
}




