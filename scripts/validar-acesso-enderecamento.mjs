import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';

for(const linha of (await readFile(new URL('../.env',import.meta.url),'utf8')).split(/\r?\n/)){
 const m=linha.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
 if(m&&!process.env[m[1]])process.env[m[1]]=m[2].trim().replace(/^['"]|['"]$/g,'');
}
process.env.BANCO_URL??=process.env.DATABASE_URL;
const {banco}=await import('../apps/backend/dist/banco/conexao.js');
const {validarModoEnderecamento}=await import('../apps/backend/dist/modulos/logistica/enderecamentoAcessoQA.js');
const {aplicarRetratoConferencia}=await import('../apps/backend/dist/modulos/logistica/conferenciaAcessoQA.js');
const c=await banco.connect();
try{
 await c.query(await readFile(new URL('../database/migrations/101_logistica_transferencia_sem_posicao.sql',import.meta.url),'utf8'));
 assert.doesNotThrow(()=>validarModoEnderecamento('3','4',true,true));
 assert.doesNotThrow(()=>validarModoEnderecamento('1','2',true,false));
 assert.throws(()=>validarModoEnderecamento('3','3',true,true),/outro barracão/);
 assert.throws(()=>validarModoEnderecamento('1','2',false,false),/Alterar barracão/);
 assert.throws(()=>validarModoEnderecamento(null,'3',false,true),/outro barracão/);

 await c.query('BEGIN');
 const {rows:[destino]}=await c.query(`SELECT b.filial,b.codigo FROM logistica_barracoes b WHERE b.empresa_id=1
  AND b.ativo AND NOT b.exige_enderecamento AND NOT EXISTS(SELECT 1 FROM logistica_enderecos_wms e
   WHERE e.empresa_id=b.empresa_id AND e.filial=b.filial AND e.barracao=b.codigo AND e.ativo)
  ORDER BY b.filial,b.codigo LIMIT 1`);
 assert.ok(destino,'Nenhum barracão permite transferência sem posição.');
 const epc='000000000000000000000009',codigo='2147483645',serie='QA-ENDERECAMENTO';
 const localizacao='SEM ENDERECO - BARRACAO '+destino.codigo;
 await c.query(`INSERT INTO logistica_enderecamento_produto
  (empresa_id,empresa_decis,usuario_id,chave,epc,codigo,descricao,numero_serie,identidade_retrato,filial,local_estoque,
  destino_barracao,destino_localizacao,destino_id,retrato_localizacao)
  VALUES(1,1,10109,$1,$2,$3,'Teste com rollback',$4,$4,$5,9,$6,$7,NULL,'SEM LOCALIZACAO WMS')`,
  [randomUUID(),epc,codigo,serie,destino.filial,destino.codigo,localizacao]);
 const retrato={filial:destino.filial,codigo,tipo:'SERIE',numero_serie:serie,descricao:'Teste com rollback',epc:'',
  localizacao:'SEM LOCALIZACAO WMS',entrada:0.5,saida:0,quantidade:0.5,quantidade_fisico:0.5,quantidade_seminovos:0,
  sem_serie:false,barracao:null,alteracao_origem:null};
 await aplicarRetratoConferencia(c,1,1,[retrato],{codigo});
 const {rows:[r]}=await c.query('SELECT epc,barracao,localizacao,localizacao_mapa,quantidade FROM logistica_conferencia_decis WHERE empresa_id=1 AND codigo=$1',[codigo]);
 assert.equal(r.epc,epc);
 assert.equal(r.barracao,destino.codigo);
 assert.equal(r.localizacao,localizacao);
 assert.equal(r.localizacao_mapa,null);
 assert.equal(Number(r.quantidade),0.5);
 await c.query('ROLLBACK');

 await c.query('BEGIN');
 const {rows:[u]}=await c.query(`SELECT u.id FROM usuarios u JOIN usuarios_empresas e ON e.usuario_id=u.id AND e.ativo
  WHERE e.empresa_id=1 AND u.id=10109 AND u.ativo AND NOT u.excluido AND u.codigo_usuario_decis=419
   AND u.nome='EDIVALDO LOURENCO DE MOURA'`);
 assert.ok(u,'Conta do Edvaldo não conferiu.');
 const {rows:[administrador]}=await c.query(`SELECT a.id FROM usuarios a WHERE a.id=1 AND a.ativo AND NOT a.excluido
  AND (a.administrador OR a.superadmin) AND EXISTS(SELECT 1 FROM logistica_usuario_locais_auditoria_wms h
   WHERE h.empresa_id=1 AND h.usuario_id=$1 AND h.alterado_por=a.id)`,[u.id]);
 assert.ok(administrador,'Conta administrativa responsável pelo cadastro não conferiu.');
 await c.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))",['wms:acesso:1:'+u.id]);
 const listar=()=>c.query('SELECT filial,barracao FROM logistica_usuario_locais_wms WHERE empresa_id=1 AND usuario_id=$1 ORDER BY filial,barracao',[u.id]);
 const antes=(await listar()).rows;
 const {rows:novos}=await c.query(`INSERT INTO logistica_usuario_locais_wms(empresa_id,usuario_id,filial,barracao,alterado_por)
  SELECT 1,$1,l.filial,l.barracao,$2 FROM (
   SELECT filial,barracao FROM logistica_enderecos_wms WHERE empresa_id=1 AND ativo
   UNION SELECT filial,codigo AS barracao FROM logistica_barracoes WHERE empresa_id=1 AND ativo
  ) l ON CONFLICT DO NOTHING RETURNING filial,barracao`,[u.id,administrador.id]);
 const depois=(await listar()).rows;
 if(novos.length)await c.query(`INSERT INTO logistica_usuario_locais_auditoria_wms(empresa_id,usuario_id,alterado_por,antes,depois)
  VALUES(1,$1,$2,$3,$4)`,[u.id,administrador.id,JSON.stringify(antes),JSON.stringify(depois)]);
 await c.query('COMMIT');
 console.log('EDVALDO_ACESSOS_ATUALIZADOS',JSON.stringify({antes:antes.length,depois:depois.length,adicionados:novos}));
 console.log('ACESSO_ENDERECAMENTO_VALIDADO');
}finally{
 await c.query('ROLLBACK').catch(()=>{});
 c.release();await banco.end();
}
