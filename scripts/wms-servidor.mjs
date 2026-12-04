import {readFile} from 'node:fs/promises';

// Load only server-side environment; secrets are never printed.
try{const arquivo=await readFile(new URL('../.env',import.meta.url),'utf8');
  for(const linha of arquivo.split(/\r?\n/)){const m=linha.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);if(m&&!process.env[m[1]])process.env[m[1]]=m[2].trim().replace(/^['"]|['"]$/g,'');}
}catch{}
const {banco}=await import('../apps/backend/dist/banco/conexao.js');
const modo=process.argv[2]??'validar';
try{
  if(modo==='migrar'){
    await banco.query(await readFile(new URL('../database/migrations/077_logistica_estoque_wms.sql',import.meta.url),'utf8'));
    console.log('Migracao 077 aplicada. Nenhum saldo foi importado.');
  }
  if(modo==='migrar-selecao'){
    await banco.query(await readFile(new URL('../database/migrations/078_logistica_sincronizacao_selecionada.sql',import.meta.url),'utf8'));
    console.log('Migracao 078 aplicada. Saldos e localizacoes existentes preservados.');
  }
  const {consultarWms}=await import('../apps/backend/dist/modulos/logistica/repositorioWms.js');
  const empresas=(await banco.query('SELECT id FROM empresas ORDER BY id')).rows;
  const consultas=[];
  for(const empresa of empresas){for(const recurso of ['produtos','estoque','enderecos','movimentos','contagens','mapa']){
    const linhas=await consultarWms(Number(empresa.id),recurso,{});
    consultas.push({empresa:Number(empresa.id),recurso,registros:linhas.length,total:Number(linhas[0]?.total??0)});
  }}
  const conexoes=(await banco.query('SELECT id,empresa_id,nome,ambiente FROM pim_conexoes_sqlserver WHERE ativo ORDER BY id')).rows;
  const consultasErp=(await banco.query('SELECT id,empresa_id,conexao_id,nome,tipo_carga FROM pim_consultas_sqlserver WHERE ativo ORDER BY id')).rows;
  console.log(JSON.stringify({modo,consultas,conexoes_sqlserver:conexoes,consultas_erp:consultasErp,itag:{url_configurada:Boolean(process.env.WMS_ITAG_URL),credenciais_configuradas:Boolean(process.env.WMS_ITAG_USUARIO&&process.env.WMS_ITAG_SENHA),filiais_configuradas:Boolean(process.env.WMS_ITAG_FILIAIS)}},null,2));
}finally{await banco.end();}
