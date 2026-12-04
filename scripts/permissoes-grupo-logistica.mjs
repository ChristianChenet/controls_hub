import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

for(const linha of (await readFile(new URL('../.env',import.meta.url),'utf8')).split(/\r?\n/)){
 const m=linha.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
 if(m&&!process.env[m[1]])process.env[m[1]]=m[2].trim().replace(/^['"]|['"]$/g,'');
}
process.env.BANCO_URL??=process.env.DATABASE_URL;
const {banco}=await import('../apps/backend/dist/banco/conexao.js');
const empresa=1;
const codigos=['LOGISTICA_ENTRADA_COMPRAS','LOGISTICA_WMS_CONSULTAR','LOGISTICA_WMS_ALTERAR','LOGISTICA_WMS_INTEGRAR'];
const c=await banco.connect();
try{
 await c.query('BEGIN');
 const {rows:perfis}=await c.query(`
   SELECT p.id,p.codigo,p.nome,(SELECT COUNT(*)::int FROM usuarios u
   JOIN usuarios_empresas ue ON ue.usuario_id=u.id AND ue.empresa_id=$1 AND ue.ativo
   WHERE u.perfil_id=p.id AND u.ativo AND NOT u.excluido) AS usuarios
   FROM perfis p WHERE p.ativo AND NOT p.excluido AND translate(lower(trim(p.nome)),'í','i')='logistica'
 `,[empresa]);
 assert.equal(perfis.length,1,'Perfil Logística ambíguo ou ausente');
 const perfil=perfis[0];
 assert.ok(perfil.usuarios>0,'Perfil sem usuários ativos na empresa');
 console.log('PERFIL',JSON.stringify(perfil));
 const ler=async()=>(await c.query(`
  SELECT a.codigo,COALESCE(BOOL_OR(pp.permitido),FALSE) permitido
   FROM acoes a LEFT JOIN perfis_permissoes pp ON pp.acao_id=a.id AND pp.perfil_id=$1
       AND (pp.empresa_id=$2 OR pp.empresa_id IS NULL)
   WHERE a.ativo AND a.codigo=ANY($3::text[]) GROUP BY a.codigo ORDER BY a.codigo
 `,[perfil.id,empresa,codigos])).rows;
 const inicial=await ler();
 assert.equal(inicial.length,codigos.length);
 console.log('ACOES_ANTES',JSON.stringify(inicial));
 const preferencias=(await c.query(`
   SELECT COUNT(*)::int quantidade,
    COUNT(*) FILTER(WHERE (u.preferencias_interface->'logistica_menus_mobile') ? 'logisticaContagens')::int com_balanco,
    COUNT(*) FILTER(WHERE (u.preferencias_interface->'logistica_menus_mobile') ? 'logisticaEntradaCompras')::int com_compras
   FROM usuarios u JOIN usuarios_empresas ue ON ue.usuario_id=u.id AND ue.empresa_id=$1 AND ue.ativo
   WHERE u.perfil_id=$2 AND u.ativo AND NOT u.excluido AND jsonb_typeof(u.preferencias_interface->'logistica_menus_mobile')='array'
 `,[empresa,perfil.id])).rows[0];
 console.log('PREFERENCIAS_MOBILE',JSON.stringify(preferencias));
 if(process.argv.includes('--aplicar')){
  assert.ok(inicial.filter(a=>a.codigo!=='LOGISTICA_ENTRADA_COMPRAS').every(a=>a.permitido),'As permissões existentes do RFID precisam ser preservadas.');
  await c.query('SELECT id FROM perfis WHERE id=$1 FOR UPDATE',[perfil.id]);
  const compras=await c.query(`
   INSERT INTO perfis_permissoes(perfil_id,empresa_id,acao_id,permitido)
   SELECT $1,$2,a.id,TRUE FROM acoes a
   WHERE a.ativo AND a.codigo='LOGISTICA_ENTRADA_COMPRAS'
    AND NOT EXISTS(SELECT 1 FROM perfis_permissoes pp
     WHERE pp.perfil_id=$1 AND (pp.empresa_id=$2 OR pp.empresa_id IS NULL) AND pp.acao_id=a.id AND pp.permitido)
  `,[perfil.id,empresa]);
  const mobile=await c.query(`
   UPDATE usuarios u SET preferencias_interface=jsonb_set(u.preferencias_interface,'{logistica_menus_mobile}',
     COALESCE((
       SELECT jsonb_agg(menu ORDER BY ordem) FROM (VALUES ('logisticaEntradaCompras',1),('logisticaContagens',2)) m(menu,ordem)
       WHERE NOT ((u.preferencias_interface->'logistica_menus_mobile') ? m.menu)
     ),'[]'::jsonb) || (u.preferencias_interface->'logistica_menus_mobile'),TRUE)
   WHERE u.ativo AND NOT u.excluido AND u.perfil_id=$1
    AND EXISTS(SELECT 1 FROM usuarios_empresas ue WHERE ue.usuario_id=u.id AND ue.empresa_id=$2 AND ue.ativo)
    AND jsonb_typeof(u.preferencias_interface->'logistica_menus_mobile')='array'
    AND NOT ((u.preferencias_interface->'logistica_menus_mobile') ?& ARRAY['logisticaEntradaCompras','logisticaContagens'])
  `,[perfil.id,empresa]);
  const final=await ler();
  assert.ok(final.every(a=>a.permitido));
  console.log('ACOES_DEPOIS',JSON.stringify(final));
  console.log('ALTERACOES',JSON.stringify({novasAcoes:compras.rowCount,menusMobile:mobile.rowCount}));
 }
 await c.query('COMMIT');
 console.log('PERMISSOES_CONFERIDAS');
}catch(e){await c.query('ROLLBACK');throw e;}
finally{c.release();await banco.end();}
