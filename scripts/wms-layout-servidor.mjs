import {readFile} from 'node:fs/promises';
try{for(const linha of (await readFile(new URL('../.env',import.meta.url),'utf8')).split(/\r?\n/)){const m=linha.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);if(m&&!process.env[m[1]])process.env[m[1]]=m[2].trim().replace(/^['"]|['"]$/g,'');}}catch{}
const {banco}=await import('../apps/backend/dist/banco/conexao.js');
try{for(const arquivo of ['080_logistica_layout_armazem.sql','081_logistica_posicoes_oficiais.sql'])await banco.query(await readFile(new URL('../database/migrations/'+arquivo,import.meta.url),'utf8'));console.log('Estrutura e protecao de posicoes oficiais instaladas. Nenhum saldo ou endereco operacional alterado.');}finally{await banco.end();}
