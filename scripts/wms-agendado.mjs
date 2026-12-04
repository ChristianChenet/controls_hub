import {readFile,mkdir,appendFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
try{for(const linha of (await readFile(new URL('../.env',import.meta.url),'utf8')).split(/\r?\n/)){const m=linha.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);if(m&&!process.env[m[1]])process.env[m[1]]=m[2].trim().replace(/^['"]|['"]$/g,'');}}catch{}
const {banco}=await import('../apps/backend/dist/banco/conexao.js');
const {executarJobWms}=await import('../apps/backend/dist/modulos/logistica/agendamentosWms.js');
const {executarConferenciaEstoque}=await import('../apps/backend/dist/modulos/logistica/conferenciaEstoque.js');
const rotina=String(process.argv[2]??'').toUpperCase();
const rotinas=rotina==='INICIAL'?['CADASTROS','SALDOS','CONCILIACAO']:[rotina];
if(rotinas.some(r=>!['CADASTROS','SALDOS','CONCILIACAO'].includes(r)))throw new Error('Rotina WMS invalida.');
const pasta=new URL('../logs/wms-auto/',import.meta.url);
try{
  await mkdir(pasta,{recursive:true});
  for(const tipo of rotinas){
    const empresas=(await banco.query('SELECT empresa_id FROM logistica_jobs_wms WHERE rotina=$1 AND ativo ORDER BY empresa_id',[tipo])).rows;
    for(const {empresa_id} of empresas){
      const resultado=await executarJobWms(Number(empresa_id),tipo);
      const registro={data:new Date().toISOString(),empresa_id:Number(empresa_id),...resultado};
      console.log(JSON.stringify(registro));
      await appendFile(fileURLToPath(new URL(`${new Date().toISOString().slice(0,10)}.jsonl`,pasta)),JSON.stringify(registro)+'\n');
      if(resultado.status==='ERRO')process.exitCode=1;
      if(tipo==='SALDOS'){
        const conferencia=await executarConferenciaEstoque(Number(empresa_id));
        console.log(JSON.stringify({data:new Date().toISOString(),empresa_id:Number(empresa_id),rotina:'CONFERENCIA',...conferencia}));
        await appendFile(fileURLToPath(new URL(`${new Date().toISOString().slice(0,10)}.jsonl`,pasta)),JSON.stringify({data:new Date().toISOString(),empresa_id:Number(empresa_id),rotina:'CONFERENCIA',...conferencia})+'\n');
        if(conferencia.status==='ERRO')process.exitCode=1;
      }
    }
  }
}finally{await banco.end();}
