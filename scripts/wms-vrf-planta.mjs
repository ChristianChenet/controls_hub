import {readFile,writeFile} from 'node:fs/promises';
for(const linha of (await readFile(new URL('../.env',import.meta.url),'utf8')).split(/\r?\n/)){const m=linha.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);if(m&&!process.env[m[1]])process.env[m[1]]=m[2].trim().replace(/^['"]|['"]$/g,'');}
const {banco}=await import('../apps/backend/dist/banco/conexao.js');
const {prepararLayout}=await import('../apps/backend/dist/modulos/logistica/layoutWms.js');
const c=await banco.connect();try{
 await c.query('BEGIN');await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['wms:1']);
 const anterior=(await c.query("SELECT * FROM logistica_layouts_wms WHERE empresa_id=1 AND filial='11' AND barracao='1' FOR UPDATE")).rows[0];
 if(!anterior)throw new Error('Layout VRF inexistente.');
 await writeFile(new URL(`../logs/wms-vrf-planta-backup-${Date.now()}.json`,import.meta.url),JSON.stringify(anterior,null,2));
 const config=structuredClone(anterior.configuracao);
 if(config.prateleiras.length!==15||config.medidas_confirmadas!==false)throw new Error('Layout foi alterado; revisar antes de aplicar.');
 const ys=[39.8,35.7,34.4,29.9,28.7,25.1,23.9,20.8,15.8,14.6,10.5,9.3,5.7,4.5,.7];
 config.largura=49.8;config.profundidade=41;config.referencia_planta='Disposição aproximada da planta VRF; medidas físicas pendentes de confirmação';
 config.contorno=[{x:5.45,y:0},{x:49.8,y:0},{x:49.8,y:41},{x:0,y:41},{x:0,y:25.3},{x:5.45,y:25.3}];
 config.prateleiras=config.prateleiras.map((p,i)=>({...p,x:i<3?8.2:i<7?13:5.9,y:ys[i],largura:i<3?40.4:i<7?35.6:42.2,profundidade:.8}));
 config.areas_livres=[
 {tipo:'PORTA',nome:'PORTA',x:23.5,y:0,largura:4,profundidade:.5},
 {tipo:'PORTA',nome:'PORTA',x:5.45,y:1.8,largura:.4,profundidade:2.2},
 {tipo:'PORTA',nome:'PORTA',x:0,y:26.2,largura:.5,profundidade:3},
 {tipo:'PORTA',nome:'PORTA',x:0,y:31,largura:.5,profundidade:3},
 {tipo:'LIVRE',nome:'ÁREA LIVRE / ACESSO',x:.6,y:25.7,largura:11.6,profundidade:7.6},
 {tipo:'CIRCULACAO',nome:'CIRCULAÇÃO LATERAL',x:.6,y:33.5,largura:7,profundidade:6.8},
 {tipo:'CIRCULACAO',nome:'PASSAGEM CENTRAL',x:26,y:1.6,largura:1.5,profundidade:37.8}
 ];
 prepararLayout(config);
 await c.query("UPDATE logistica_layouts_wms SET configuracao=$1,alterado_em=NOW(),alterado_por=1 WHERE empresa_id=1 AND filial='11' AND barracao='1'",[config]);
 await c.query('COMMIT');console.log('Planta VRF atualizada: 15 prateleiras, contorno com recuo, portas, areas livres e circulacao. Medidas esquematicas. Nenhum endereco, estoque ou saldo alterado.');
}catch(e){await c.query('ROLLBACK');console.error(e);process.exitCode=1;}finally{c.release();await banco.end();}
