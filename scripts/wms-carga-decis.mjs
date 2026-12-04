import {readFile} from 'node:fs/promises';
try{for(const linha of (await readFile(new URL('../.env',import.meta.url),'utf8')).split(/\r?\n/)){const m=linha.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);if(m&&!process.env[m[1]])process.env[m[1]]=m[2].trim().replace(/^['"]|['"]$/g,'');}}catch{}
const {banco}=await import('../apps/backend/dist/banco/conexao.js');
const {sincronizarDecisWms}=await import('../apps/backend/dist/modulos/logistica/integracaoDecisWms.js');
try{
  const aplicar=process.argv[2]==='aplicar';
  const resumoAntes=(await banco.query(`SELECT COUNT(*)::INT AS quantidade,MD5(STRING_AGG(MD5(TO_JSONB(p)::TEXT),'' ORDER BY id)) AS assinatura FROM produtos p WHERE empresa_id=1 AND tipo_produto='CONJUNTO_ERP' AND NOT excluido`)).rows[0];
  const resultado=await sincronizarDecisWms(1,1,1,1,aplicar);
  const resumoDepois=(await banco.query(`SELECT COUNT(*)::INT AS quantidade,MD5(STRING_AGG(MD5(TO_JSONB(p)::TEXT),'' ORDER BY id)) AS assinatura FROM produtos p WHERE empresa_id=1 AND tipo_produto='CONJUNTO_ERP' AND NOT excluido`)).rows[0];
  const preservados=resumoAntes.quantidade===resumoDepois.quantidade&&resumoAntes.assinatura===resumoDepois.assinatura;
  console.log(JSON.stringify({resultado,conjuntos_preservados:preservados,quantidade_conjuntos:resumoDepois.quantidade},null,2));
  if(!preservados)throw new Error('Conjuntos mudaram durante a execucao. Revise a concorrencia do cadastro central.');
}catch(e){console.error(e.code??e.message);process.exitCode=1;}finally{await banco.end();}
