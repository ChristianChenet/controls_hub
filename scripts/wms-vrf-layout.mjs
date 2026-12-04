import {readFile,writeFile} from 'node:fs/promises';
for(const linha of (await readFile(new URL('../.env',import.meta.url),'utf8')).split(/\r?\n/)){const m=linha.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);if(m&&!process.env[m[1]])process.env[m[1]]=m[2].trim().replace(/^['"]|['"]$/g,'');}
const {banco}=await import('../apps/backend/dist/banco/conexao.js');
try{
 const racks=(await banco.query(`SELECT prateleira,corredor,MIN(andar) AS andar_min,MAX(andar) AS andar_max,MIN(apartamento) AS apto_min,MAX(apartamento) AS apto_max,ARRAY_AGG(DISTINCT lado ORDER BY lado) AS lados,COUNT(*)::int AS posicoes FROM logistica_enderecos_wms WHERE empresa_id=1 AND filial='11' AND barracao='1' AND ativo GROUP BY prateleira,corredor ORDER BY prateleira,corredor`)).rows;
 console.log(JSON.stringify(racks,null,2));
 await writeFile(new URL('../logs/wms-vrf-enderecos.json',import.meta.url),JSON.stringify(racks,null,2));
 if(process.argv.includes('--aplicar')){
  if(racks.length!==15||racks.some((r,i)=>r.prateleira!==String.fromCharCode(65+i)||r.andar_min!==1||r.andar_max!==5))throw new Error('Estrutura diferente da revisada; nenhum layout aplicado.');
  const config={filial:'11',nome_filial:'AAC BATAGUASSU',barracao:'1',descricao_barracao:'Barracão VRF',medidas_confirmadas:false,largura:52,profundidade:70,altura:12,
   prateleiras:racks.map((r,i)=>({codigo:r.prateleira,corredor:r.corredor,x:2,y:65-i*4.3,apartamentos:20,inicio:1,andares:5,andar_inicial:1,lados:'AMBOS',largura:46,profundidade:2.4,altura:10,orientacao:'0',capacidade:null}))};
  const {prepararLayout}=await import('../apps/backend/dist/modulos/logistica/layoutWms.js');prepararLayout(config);
  const c=await banco.connect();try{await c.query('BEGIN');await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['wms:1']);
   const anterior=(await c.query("SELECT * FROM logistica_layouts_wms WHERE empresa_id=1 AND filial='11' AND barracao='1' FOR UPDATE")).rows;
   await writeFile(new URL(`../logs/wms-vrf-layout-anterior-${Date.now()}.json`,import.meta.url),JSON.stringify(anterior,null,2));
   if(anterior.length)throw new Error('Ja existe layout salvo. Revise antes de substituir.');
   await c.query(`INSERT INTO logistica_layouts_wms(empresa_id,filial,barracao,configuracao,alterado_por) VALUES(1,'11','1',$1,1)`,[config]);
   const r=await c.query(`UPDATE logistica_enderecos_wms SET descricao_barracao='Barracão VRF',alterado_em=NOW() WHERE empresa_id=1 AND filial='11' AND barracao='1' AND descricao_barracao IS DISTINCT FROM 'Barracão VRF'`);
   await c.query('COMMIT');console.log('Layout VRF salvo: A embaixo, O acima, 5 andares. Somente desenho e descricao; nenhum endereco criado nem saldo alterado. Descricoes atualizadas: '+r.rowCount);
  }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
 }
}finally{await banco.end();}
