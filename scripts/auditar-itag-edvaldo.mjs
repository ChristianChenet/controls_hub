import {readFile} from 'node:fs/promises';
for(const l of (await readFile(new URL('../.env',import.meta.url),'utf8')).split(/\r?\n/)){
 const m=l.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);if(m&&!process.env[m[1]])process.env[m[1]]=m[2].trim().replace(/^['"]|['"]$/g,'');
}
process.env.BANCO_URL??=process.env.DATABASE_URL;
const {banco}=await import('../apps/backend/dist/banco/conexao.js');
try{
 const r=await banco.query(`
 SELECT u.id,u.nome,u.ativo,u.codigo_usuario_decis,p.codigo AS perfil,ue.empresa_id,
  (SELECT jsonb_agg(jsonb_build_object('filial',a.filial,'barracao',a.barracao,'catalogo',
    EXISTS(SELECT 1 FROM logistica_barracoes b WHERE b.empresa_id=a.empresa_id AND b.filial=a.filial AND b.codigo=a.barracao AND b.ativo),'enderecos',
    (SELECT count(*) FROM logistica_enderecos_wms e WHERE e.empresa_id=a.empresa_id AND e.filial=a.filial AND e.barracao=a.barracao AND e.ativo)))
   FROM logistica_usuario_locais_wms a WHERE a.usuario_id=u.id AND a.empresa_id=ue.empresa_id) locais,
  (SELECT jsonb_agg(DISTINCT ac.codigo) FROM perfis_permissoes pp JOIN acoes ac ON ac.id=pp.acao_id
    WHERE pp.perfil_id=u.perfil_id AND (pp.empresa_id=ue.empresa_id OR pp.empresa_id IS NULL)
     AND pp.permitido AND ac.ativo AND ac.codigo LIKE 'LOGISTICA_WMS_%') acoes
 FROM usuarios u LEFT JOIN perfis p ON p.id=u.perfil_id JOIN usuarios_empresas ue ON ue.usuario_id=u.id AND ue.ativo
 WHERE NOT u.excluido AND (u.nome ILIKE '%valdo%' OR u.email ILIKE '%ed%valdo%' OR u.codigo_usuario_decis=419) ORDER BY u.id,ue.empresa_id;
 `);
 console.log('EDVALDO',JSON.stringify(r.rows));
 if(process.argv.includes('--validar')){
  const assert=(await import('node:assert/strict')).default;
  const {locaisUsuario,validarLocalUsuario}=await import('../apps/backend/dist/modulos/logistica/balancoRfidQA.js');
  const locais=await locaisUsuario(1,10109);
  assert.deepEqual(locais.map(l=>l.filial+':'+l.barracao),['1:3','1:4','1:5']);
  await validarLocalUsuario(1,10109,'1','3');
  await assert.rejects(validarLocalUsuario(1,10109,'1','999999'),/local autorizado/);
  console.log('RFID_LOCAIS_VALIDADOS',JSON.stringify(locais));
 }
 console.log('CONCLUIDO');
}finally{await banco.end();}
