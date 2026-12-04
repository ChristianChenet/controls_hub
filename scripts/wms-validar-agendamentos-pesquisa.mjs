import {readFile} from 'node:fs/promises';
try{for(const linha of (await readFile(new URL('../.env',import.meta.url),'utf8')).split(/\r?\n/)){const m=linha.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);if(m&&!process.env[m[1]])process.env[m[1]]=m[2].trim().replace(/^['"]|['"]$/g,'');}}catch{}
const {banco}=await import('../apps/backend/dist/banco/conexao.js');
const {criarApp}=await import('../apps/backend/dist/app.js');
const app=await criarApp();
try{
  const u=(await banco.query('SELECT id,nome,email,administrador,superadmin FROM usuarios WHERE (administrador OR superadmin) AND ativo AND NOT excluido ORDER BY id LIMIT 1')).rows[0];
  const token=app.jwt.sign({...u,empresaAtivaId:1},{expiresIn:'2m'});
  const get=async(path)=>{const r=await fetch(`http://127.0.0.1:3334/api/logistica/wms/${path}`,{headers:{Authorization:`Bearer ${token}`},signal:AbortSignal.timeout(15000)});const j=await r.json();if(!r.ok||!j.sucesso)throw new Error(`Falha HTTP ${r.status} em ${path}`);return j.dados;};
  const agenda=await get('decis/agendamentos');
  if(agenda.agendamentos.length!==3||agenda.agendamentos.some(j=>!j.ativo||!['SUCESSO','SUCESSO_COM_PENDENCIAS','EXECUTANDO'].includes(j.ultimo_status)))throw new Error('Uma rotina automatica nao esta ativa/validada.');
  const p=(await banco.query("SELECT p.codigo_erp_decis FROM logistica_estoque_wms s JOIN produtos p ON p.id=s.produto_id AND p.empresa_id=s.empresa_id WHERE s.empresa_id=1 AND s.quantidade>0 AND p.codigo_erp_decis ~ '^[0-9]{4,}$' ORDER BY p.codigo_erp_decis LIMIT 1")).rows[0];
  const exatos=await get(`estoque?busca=${encodeURIComponent(' '+p.codigo_erp_decis+' ')}`);
  if(!exatos.length||exatos.some(r=>r.codigo_erp_decis!==p.codigo_erp_decis))throw new Error('Pesquisa nao priorizou o codigo exato.');
  const consultas=[];for(const recurso of ['produtos','estoque','enderecos','contagens','mapa']){const r=await get(recurso);consultas.push({recurso,registros:r.length,total:Number(r[0]?.total??0)});}
  const anonimo=await fetch('http://127.0.0.1:3334/api/logistica/wms/estoque');if(anonimo.status!==401)throw new Error('Rota sem protecao de autenticacao.');
  const armazens=await get('layouts/armazens');
  for(const a of armazens){const posicoes=await get(`layouts/posicoes?${new URLSearchParams({filial:a.filial,barracao:a.barracao})}`);if(posicoes.length!==Number(a.posicoes))throw new Error('Mapa incompleto para barracao '+a.barracao);}
  await get('layouts');console.log('Mapa completo validado em '+armazens.length+' barracoes.');
  console.log(JSON.stringify({pesquisa_exata:{codigo:p.codigo_erp_decis,registros:exatos.length,correta:true},consultas,
    agendamentos:agenda.agendamentos.map(j=>({rotina:j.rotina,ativo:j.ativo,intervalo:j.intervalo_minutos,status:j.ultimo_status,ultimo_fim:j.ultimo_fim})),
    pendencias:agenda.pendencias,sem_autenticacao:anonimo.status},null,2));
}catch(e){console.error(e.message);process.exitCode=1;}finally{await app.close();await banco.end();}
