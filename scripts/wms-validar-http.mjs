import {readFile} from 'node:fs/promises';
try{for(const linha of (await readFile(new URL('../.env',import.meta.url),'utf8')).split(/\r?\n/)){const m=linha.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);if(m&&!process.env[m[1]])process.env[m[1]]=m[2].trim().replace(/^['"]|['"]$/g,'');}}catch{}
const {banco}=await import('../apps/backend/dist/banco/conexao.js');
const {criarApp}=await import('../apps/backend/dist/app.js');
const app=await criarApp();
try{
  const u=(await banco.query('SELECT id,nome,email,administrador,superadmin FROM usuarios WHERE (administrador=TRUE OR superadmin=TRUE) AND ativo=TRUE AND excluido=FALSE ORDER BY id LIMIT 1')).rows[0];
  const e=(await banco.query('SELECT id FROM empresas ORDER BY id LIMIT 1')).rows[0];
  if(!u||!e)throw new Error('Usuario administrador/empresa nao encontrado para validacao.');
  const token=app.jwt.sign({...u,empresaAtivaId:Number(e.id)},{expiresIn:'2m'});
  const base=`http://127.0.0.1:${process.env.WMS_VALIDAR_PORTA??3334}`;
  const resultados=[];
  for(const recurso of ['produtos','estoque','enderecos','movimentos','contagens','mapa']){
    const r=await fetch(`${base}/api/logistica/wms/${recurso}`,{headers:{Authorization:`Bearer ${token}`},signal:AbortSignal.timeout(10000)});
    const json=await r.json();resultados.push({recurso,http:r.status,sucesso:json.sucesso,registros:Array.isArray(json.dados)?json.dados.length:null});
    if(!r.ok||!json.sucesso)throw new Error(`Rota ${recurso} nao passou: HTTP ${r.status}.`);
  }
  const anonimo=await fetch(`${base}/api/logistica/wms/estoque`);
  if(anonimo.status!==401)throw new Error('Rota de estoque sem bloqueio de autenticacao.');
  console.log(JSON.stringify({rotas:resultados,sem_autenticacao:anonimo.status},null,2));
}finally{await app.close();await banco.end();}
