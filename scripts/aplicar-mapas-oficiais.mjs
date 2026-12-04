import {readFile,writeFile} from 'node:fs/promises';
for(const linha of (await readFile(new URL('../.env',import.meta.url),'utf8')).split(/\r?\n/)){const m=linha.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);if(m&&!process.env[m[1]])process.env[m[1]]=m[2].trim().replace(/^['"]|['"]$/g,'');}
const {banco}=await import('../apps/backend/dist/banco/conexao.js');
const mapas=JSON.parse(await readFile(new URL('../scripts/mapas-oficiais-bataguassu.json',import.meta.url),'utf8'));
const aplicar=process.argv.includes('--aplicar');
try{
 if(aplicar)await banco.query(await readFile(new URL('../database/migrations/081_logistica_posicoes_oficiais.sql',import.meta.url),'utf8'));
 const c=await banco.connect();try{
  await c.query('BEGIN');await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['wms:1']);
  const existentes=(await c.query("SELECT * FROM logistica_enderecos_wms WHERE empresa_id=1 AND filial='11' AND barracao IN ('1','2') FOR UPDATE")).rows;
  const layouts=(await c.query("SELECT * FROM logistica_layouts_wms WHERE empresa_id=1 AND filial='11' AND barracao IN ('1','2') FOR UPDATE")).rows;
  const esperado=new Set(mapas.flatMap(m=>m.posicoes.map(p=>p.localizacao))),invalidos=existentes.filter(e=>!esperado.has(e.localizacao));
  const bloqueios=(await c.query(`SELECT e.localizacao,s.quantidade FROM logistica_estoque_wms s JOIN logistica_enderecos_wms e ON e.empresa_id=s.empresa_id AND e.id=s.endereco_id WHERE e.empresa_id=1 AND e.filial='11' AND e.barracao IN ('1','2') AND s.quantidade>0 AND e.localizacao=ANY($1::text[])`,[invalidos.map(e=>e.localizacao)])).rows;
  const contagens=(await c.query(`SELECT DISTINCT e.localizacao FROM logistica_contagem_itens_wms i JOIN logistica_contagens_wms c ON c.id=i.sessao_id AND c.empresa_id=i.empresa_id JOIN logistica_estoque_wms s ON s.id=i.estoque_id AND s.empresa_id=i.empresa_id JOIN logistica_enderecos_wms e ON e.id=s.endereco_id AND e.empresa_id=s.empresa_id WHERE c.empresa_id=1 AND c.status='ABERTO' AND e.localizacao=ANY($1::text[])`,[invalidos.map(e=>e.localizacao)])).rows;
  const resumo={aplicar,oficiais:mapas.map(m=>({barracao:m.config.barracao,posicoes:m.posicoes.length})),existentes:existentes.length,fora_do_mapa:invalidos.filter(e=>e.ativo).length,novas:[...esperado].filter(k=>!existentes.some(e=>e.localizacao===k)).length,bloqueios,contagens};
  console.log(JSON.stringify(resumo,null,2));if(bloqueios.length||contagens.length)throw new Error('Ha estoque ou contagem em endereco fora do mapa. Nenhum endereco alterado.');
  if(!aplicar){await c.query('ROLLBACK');}else{
  await writeFile(new URL(`../logs/mapas-oficiais-backup-${Date.now()}.json`,import.meta.url),JSON.stringify({existentes,layouts},null,2));
  const {prepararLayout}=await import('../apps/backend/dist/modulos/logistica/layoutWms.js');
  for(const m of mapas){
   const {d,total}=prepararLayout(m.config);if(total!==m.posicoes.length)throw new Error('Contagem divergente do mapa');
   await c.query(`DELETE FROM logistica_posicoes_oficiais_wms WHERE empresa_id=1 AND filial='11' AND barracao=$1 AND NOT(localizacao=ANY($2::text[]))`,[d.barracao,m.posicoes.map(p=>p.localizacao)]);
   await c.query(`INSERT INTO logistica_posicoes_oficiais_wms(empresa_id,filial,barracao,localizacao,corredor,origem_celula) SELECT 1,'11',$1,x.localizacao,x.corredor,x.origem FROM jsonb_to_recordset($2::jsonb) AS x(localizacao text,corredor text,origem text) ON CONFLICT(empresa_id,localizacao) DO UPDATE SET corredor=EXCLUDED.corredor,origem_celula=EXCLUDED.origem_celula`,[d.barracao,JSON.stringify(m.posicoes)]);
   await c.query(`INSERT INTO logistica_layouts_wms(empresa_id,filial,barracao,configuracao,alterado_por) VALUES(1,'11',$1,$2,1) ON CONFLICT(empresa_id,filial,barracao) DO UPDATE SET configuracao=EXCLUDED.configuracao,alterado_em=NOW(),alterado_por=1`,[d.barracao,d]);
   await c.query(`UPDATE logistica_enderecos_wms SET ativo=FALSE,alterado_em=NOW() WHERE empresa_id=1 AND filial='11' AND barracao=$1 AND NOT(localizacao=ANY($2::text[]))`,[d.barracao,m.posicoes.map(p=>p.localizacao)]);
   await c.query(`INSERT INTO logistica_enderecos_wms(empresa_id,filial,nome_filial,barracao,descricao_barracao,corredor,prateleira,celula,lado,andar,apartamento,localizacao,descricao_posicao,ativo)
    SELECT 1,'11','AAC BATAGUASSU',$1::text,'Barracão '||$1::text,x.corredor,x.prateleira,x.celula,x.posicao,x.andar,x.apartamento,x.localizacao,'Posição '||x.posicao||' no apartamento',TRUE FROM jsonb_to_recordset($2::jsonb) AS x(corredor text,prateleira text,celula text,posicao smallint,andar smallint,apartamento smallint,localizacao text)
    ON CONFLICT(empresa_id,localizacao) DO UPDATE SET corredor=EXCLUDED.corredor,descricao_barracao=EXCLUDED.descricao_barracao,descricao_posicao=EXCLUDED.descricao_posicao,ativo=TRUE,alterado_em=NOW()`,[d.barracao,JSON.stringify(m.posicoes)]);
   const r=await c.query("SELECT localizacao FROM logistica_enderecos_wms WHERE empresa_id=1 AND filial='11' AND barracao=$1 AND ativo",[d.barracao]);
   if(r.rows.length!==total||r.rows.some(e=>!esperado.has(e.localizacao)))throw new Error('Validacao final dos enderecos falhou');
  }
  await c.query('COMMIT');console.log('APLICADO: 2376 posicoes B1; 2012 posicoes B2. Saldos e historicos preservados; enderecos fora do mapa inativados, sem exclusao.');
  }
 }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
}catch(e){console.error(e.message);process.exitCode=1;}finally{await banco.end();}
