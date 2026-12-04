import {readFile} from 'node:fs/promises';
try{for(const linha of (await readFile(new URL('../.env',import.meta.url),'utf8')).split(/\r?\n/)){const m=linha.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);if(m&&!process.env[m[1]])process.env[m[1]]=m[2].trim().replace(/^['"]|['"]$/g,'');}}catch{}
const {banco}=await import('../apps/backend/dist/banco/conexao.js');
const {criarApp}=await import('../apps/backend/dist/app.js');
const app=await criarApp();
try{
  const u=(await banco.query('SELECT id,nome,email,administrador,superadmin FROM usuarios WHERE (administrador OR superadmin) AND ativo AND NOT excluido ORDER BY id LIMIT 1')).rows[0];
  const p=(await banco.query("SELECT id,empresa_id,codigo_erp_decis FROM produtos WHERE origem='DECIS_WMS' AND NOT excluido ORDER BY id LIMIT 1")).rows[0];
  const cfg=(await banco.query('SELECT id FROM pim_conexoes_sqlserver WHERE empresa_id=$1 AND ativo ORDER BY id LIMIT 1',[p.empresa_id])).rows[0];
  const token=app.jwt.sign({...u,empresaAtivaId:Number(p.empresa_id)},{expiresIn:'2m'});
  const antes=(await banco.query("SELECT COUNT(*)::INT AS registros,MD5(COALESCE(STRING_AGG(id||':'||quantidade||':'||COALESCE(endereco_id::TEXT,''),'|' ORDER BY id),'')) AS assinatura FROM logistica_estoque_wms WHERE empresa_id=$1 AND produto_id=$2",[p.empresa_id,p.id])).rows[0];
  const resultados=[];
  for(const caminho of ['previa','sincronizar']){
    const r=await fetch(`http://127.0.0.1:3334/api/logistica/wms/decis/${caminho}`,{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},
      body:JSON.stringify({escopo:'produtos',produto_ids:[Number(p.id)],conexao_id:Number(cfg.id),empresa_decis:1}),signal:AbortSignal.timeout(60000)});
    const json=await r.json();if(!r.ok||!json.sucesso)throw new Error(JSON.stringify({http:r.status,erro:json.erro}));
    resultados.push({caminho,http:r.status,resumo:json.dados});
  }
  const depois=(await banco.query("SELECT COUNT(*)::INT AS registros,MD5(COALESCE(STRING_AGG(id||':'||quantidade||':'||COALESCE(endereco_id::TEXT,''),'|' ORDER BY id),'')) AS assinatura FROM logistica_estoque_wms WHERE empresa_id=$1 AND produto_id=$2",[p.empresa_id,p.id])).rows[0];
  const preservado=antes.registros===depois.registros&&antes.assinatura===depois.assinatura;
  console.log(JSON.stringify({codigo_erp:p.codigo_erp_decis,resultados,estoque_e_localizacoes_preservados:preservado},null,2));
  if(!preservado)throw new Error('Estoque mudou durante a validacao.');
}catch(e){console.error(e.message);process.exitCode=1;}finally{await app.close();await banco.end();}
