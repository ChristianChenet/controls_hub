function urlBancoDoAmbiente(){const valor=process.env.BANCO_URL||process.env.DATABASE_URL;if(!valor)throw new Error('Configure BANCO_URL ou DATABASE_URL para executar este script.');return valor;}
import {readFile} from 'node:fs/promises';
for(const linha of (await readFile(new URL('../.env',import.meta.url),'utf8')).split(/\r?\n/)){const m=linha.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);if(m&&!process.env[m[1]])process.env[m[1]]=m[2].trim().replace(/^['"]|['"]$/g,'');}
const destino=new URL(process.env.BANCO_URL??process.env.DATABASE_URL??urlBancoDoAmbiente());
const hostArquivo=new URL(import.meta.url).hostname;
if(hostArquivo&&['localhost','127.0.0.1','[::1]'].includes(destino.hostname))destino.hostname=hostArquivo;
process.env.BANCO_URL=destino.href;
const {banco}=await import('../apps/backend/dist/banco/conexao.js');
try{
 const estrutura=(await banco.query("SELECT EXISTS(SELECT 1 FROM information_schema.columns WHERE table_name='logistica_contagem_itens_wms' AND column_name='retrato_decis') AS pronta")).rows[0];
 if(!estrutura.pronta)throw new Error('Banco de destino sem a estrutura de estoque atual. Nenhuma alteração foi aplicada.');
 await banco.query(await readFile(new URL('../database/migrations/085_logistica_balanco_escopo.sql',import.meta.url),'utf8'));
 console.log(JSON.stringify({migracao:85,locais_disponiveis:Number((await banco.query('SELECT COUNT(DISTINCT (empresa_id,filial,barracao)) AS n FROM logistica_enderecos_wms WHERE ativo')).rows[0].n),usuarios_configurados:Number((await banco.query('SELECT COUNT(DISTINCT (empresa_id,usuario_id)) AS n FROM logistica_usuario_locais_wms')).rows[0].n),itag_configurada:Boolean(process.env.WMS_ITAG_URL&&process.env.WMS_ITAG_USUARIO&&process.env.WMS_ITAG_SENHA&&process.env.WMS_ITAG_FILIAIS),contagens_anteriores_preservadas:true,saldo_inalterado:true}));
}catch(e){console.error(e.message);process.exitCode=1;}finally{await banco.end();}
