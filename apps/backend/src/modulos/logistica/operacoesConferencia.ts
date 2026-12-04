import {z} from 'zod';
import {banco} from '../../banco/conexao.js';
export function condicoesEstoqueMapa(q:Record<string,unknown>,params:unknown[]){
 const f=z.object({produto:z.string().trim().max(180).default(''),serie:z.string().trim().max(180).default(''),epc:z.string().trim().max(128).default('')}).parse(q),cond:string[]=[];
 for(const [campo,termo] of [['produto',f.produto],['numero_serie',f.serie],['epc',f.epc]] as const){if(!termo)continue;params.push(termo.toLowerCase());const n=params.length;params.push('%'+termo.toLowerCase().replace(/[\\%_]/g,'\\$&')+'%');
 if(campo==='produto')cond.push(`CASE WHEN EXISTS(SELECT 1 FROM logistica_conferencia_decis x WHERE x.empresa_id=$1 AND x.filial=$2 AND x.ativo AND (lower(x.codigo)=$${n} OR lower(x.descricao)=$${n})) THEN (lower(d.codigo)=$${n} OR lower(d.descricao)=$${n}) ELSE (lower(d.codigo) LIKE $${n+1} OR lower(d.descricao) LIKE $${n+1}) END`);
 else cond.push(`CASE WHEN EXISTS(SELECT 1 FROM logistica_conferencia_decis x WHERE x.empresa_id=$1 AND x.filial=$2 AND x.ativo AND lower(x.${campo})=$${n}) THEN lower(d.${campo})=$${n} ELSE lower(d.${campo}) LIKE $${n+1} END`);
 }return cond.length?' AND '+cond.join(' AND '):'';
}
export async function produtosPosicao(empresa:number,q:Record<string,unknown>){
 const d=z.object({endereco_id:z.coerce.number().int().positive(),pagina:z.coerce.number().int().min(0).default(0)}).parse(q);
 const endereco=(await banco.query('SELECT filial FROM logistica_enderecos_wms WHERE empresa_id=$1 AND id=$2 AND ativo',[empresa,d.endereco_id])).rows[0];if(!endereco)return [];
 const params:unknown[]=[empresa,endereco.filial,d.endereco_id],cond=condicoesEstoqueMapa(q,params),completo=String(q.conteudo_completo)==='1';params.push(d.pagina*100);
 return (await banco.query(`WITH linhas AS(SELECT d.*,(TRUE ${cond}) AS corresponde_filtro,ROW_NUMBER() OVER(PARTITION BY d.codigo ORDER BY CASE WHEN (TRUE ${cond}) THEN 0 ELSE 1 END,d.numero_serie,d.epc) AS ordem FROM logistica_conferencia_decis d JOIN logistica_enderecos_wms e ON e.empresa_id=d.empresa_id AND e.filial=d.filial AND e.localizacao=d.localizacao_mapa WHERE d.empresa_id=$1 AND d.filial=$2 AND d.ativo AND d.tipo='SERIE' AND d.quantidade>0 AND e.id=$3 ${completo?'':cond}) SELECT codigo AS codigo_erp_decis,MAX(descricao) AS nome_interno,SUM(quantidade) AS quantidade,SUM(quantidade_fisico) AS quantidade_fisico,SUM(quantidade_seminovos) AS quantidade_seminovos,COALESCE(SUM(quantidade) FILTER(WHERE corresponde_filtro),0) AS quantidade_filtrada,BOOL_OR(corresponde_filtro) AS produto_filtrado,COUNT(*)::int AS registros,JSONB_AGG(JSONB_BUILD_OBJECT('numero_serie',numero_serie,'epc',epc,'quantidade',quantidade,'quantidade_fisico',quantidade_fisico,'quantidade_seminovos',quantidade_seminovos,'corresponde_filtro',corresponde_filtro) ORDER BY corresponde_filtro DESC,numero_serie) FILTER(WHERE ordem<=20) AS unidades,COUNT(*) OVER()::int AS total FROM linhas GROUP BY codigo ORDER BY codigo LIMIT 100 OFFSET $${params.length}`,params)).rows;
}
export async function estoqueArmazem(empresa:number,q:Record<string,unknown>){
 const f=z.object({filial:z.string().trim().regex(/^[A-Z0-9]+$/),barracao:z.string().trim().regex(/^[A-Z0-9]+$/),prateleira:z.string().max(30).default(''),corredor:z.string().max(30).default(''),andar:z.string().regex(/^[0-9]?$/).default(''),localizacao:z.string().trim().max(180).default(''),pagina:z.coerce.number().int().min(0).max(100000).default(0)}).parse(q);
 const params:unknown[]=[empresa,f.filial,f.barracao],cond=condicoesEstoqueMapa(q,params),estrut:string[]=[];for(const campo of ['prateleira','corredor','andar'] as const){if(f[campo]!==''){params.push(f[campo]);estrut.push(`e.${campo}::text=$${params.length}`);}}if(f.localizacao){const local=f.localizacao.toUpperCase().replace(/[^A-Z0-9]/g,'');if(!local)throw new Error('Informe uma localização válida.');params.push(local);const exato='$'+params.length;params.push('%'+local+'%');const parcial='$'+params.length;estrut.push(`CASE WHEN EXISTS(SELECT 1 FROM logistica_enderecos_wms x WHERE x.empresa_id=$1 AND x.filial=$2 AND x.barracao=$3 AND x.ativo AND x.localizacao=${exato}) THEN e.localizacao=${exato} ELSE e.localizacao LIKE ${parcial} END`);}params.push(f.pagina*100);
 return (await banco.query(`SELECT d.codigo,MAX(d.descricao) AS descricao,e.id AS endereco_id,e.filial,e.barracao,e.localizacao,e.prateleira,e.corredor,e.andar,e.apartamento,e.lado,SUM(d.quantidade) AS quantidade,SUM(d.quantidade_fisico) AS quantidade_fisico,SUM(d.quantidade_seminovos) AS quantidade_seminovos,COUNT(*)::int AS registros,COUNT(*) OVER()::int AS total,SUM(SUM(d.quantidade)) OVER(PARTITION BY d.codigo) AS saldo_produto,COUNT(*) OVER(PARTITION BY d.codigo)::int AS localizacoes_produto,SUM(SUM(d.quantidade)) OVER() AS saldo_total FROM logistica_conferencia_decis d JOIN logistica_enderecos_wms e ON e.empresa_id=d.empresa_id AND e.filial=d.filial AND e.localizacao=d.localizacao_mapa AND e.ativo WHERE d.empresa_id=$1 AND d.filial=$2 AND e.barracao=$3 AND d.ativo AND d.tipo='SERIE' AND d.quantidade>0 ${cond} ${estrut.length?' AND '+estrut.join(' AND '):''} GROUP BY d.codigo,e.id ORDER BY d.codigo,e.corredor,e.prateleira,e.apartamento,e.andar,e.lado LIMIT 100 OFFSET $${params.length}`,params)).rows;
}
export async function localizarPosicao(empresa:number,q:Record<string,unknown>){
 const d=z.object({filial:z.string().min(1).max(30),localizacao:z.string().min(1).max(180)}).parse(q);
 const local=d.localizacao.toUpperCase().replace(/[^A-Z0-9]/g,'');
 const r=(await banco.query(`SELECT id,filial,nome_filial,barracao,descricao_barracao,corredor,descricao_corredor,prateleira,descricao_prateleira,andar,apartamento,lado,celula,descricao_posicao,localizacao FROM logistica_enderecos_wms WHERE empresa_id=$1 AND filial=$2 AND ativo AND localizacao=$3`,[empresa,d.filial,local.startsWith('F')?local:'F'+d.filial+local])).rows[0];
 if(!r)throw new Error('Esta localização ainda não está cadastrada no mapa desta filial.');return r;
}
export async function balancoConferencia(empresa:number,usuario:number,body:unknown){
 const d=z.object({codigos:z.array(z.string().regex(/^\d+$/)).min(1).max(500),filial:z.string().trim().max(30).default(''),chave:z.string().uuid()}).parse(body);
 const c=await banco.connect();try{await c.query('BEGIN');await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[`wms:${empresa}`]);
 const repetidas=(await c.query('SELECT * FROM logistica_contagens_wms WHERE empresa_id=$1 AND chave_origem=$2',[empresa,d.chave])).rows;if(repetidas.length){await c.query('COMMIT');return repetidas;}
 const fonte=(await c.query(`SELECT * FROM logistica_conferencia_decis WHERE empresa_id=$1 AND ativo AND codigo=ANY($2::text[]) AND ($3::text IS NULL OR filial=$3) ORDER BY filial,codigo,tipo,numero_serie`,[empresa,d.codigos,d.filial||null])).rows;
 const divergentes=fonte.filter(r=>r.tipo==='DIFERENCA'&&Number(r.quantidade)!==0);if(!divergentes.length)throw new Error('Nenhum produto selecionado possui diferença no escopo atual.');
 const pares=new Set(divergentes.map(r=>r.filial+':'+r.codigo)),linhas=fonte.filter(r=>pares.has(r.filial+':'+r.codigo));
 if(linhas.length>5000)throw new Error('Selecione menos produtos: limite de 5.000 linhas por envio ao Balanço.');
 const sessoes:Record<string,any>[]=[];for(const filial of [...new Set(linhas.map(r=>r.filial))]){
 const s=(await c.query(`INSERT INTO logistica_contagens_wms(empresa_id,tipo,filial,descricao,usuario_id,chave_origem) VALUES($1,'BALANCO',$2,'Diferenças da Análise de Estoque',$3,$4) RETURNING *`,[empresa,filial,usuario,d.chave])).rows[0];
 const itens=linhas.filter(r=>r.filial===filial).map(r=>({esperado:r.quantidade,retrato_decis:{codigo:r.codigo,descricao:r.descricao,produto_id:r.produto_id,filial:r.filial,numero_serie:r.numero_serie,epc:r.epc,localizacao:r.localizacao,tipo:r.tipo,origem_atualizado_em:r.atualizado_em}}));
 await c.query(`INSERT INTO logistica_contagem_itens_wms(empresa_id,sessao_id,esperado,retrato_decis) SELECT $1,$2,x.esperado,x.retrato_decis FROM jsonb_to_recordset($3::jsonb) x(esperado numeric,retrato_decis jsonb)`,[empresa,s.id,JSON.stringify(itens)]);sessoes.push({...s,itens:itens.length});
 }await c.query('COMMIT');return sessoes;
 }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
}
export async function contarRetrato(empresa:number,usuario:number,sessao:number,item:number,body:unknown){
 const d=z.object({quantidade:z.coerce.number().nonnegative().max(1000000000),chave:z.string().uuid()}).parse(body);
 const c=await banco.connect();try{await c.query('BEGIN');const s=(await c.query('SELECT * FROM logistica_contagens_wms WHERE empresa_id=$1 AND id=$2 FOR UPDATE',[empresa,sessao])).rows[0];if(!s||s.status!=='ABERTO')throw new Error('Balanço não está aberto.');
 const i=(await c.query('SELECT * FROM logistica_contagem_itens_wms WHERE empresa_id=$1 AND sessao_id=$2 AND id=$3 FOR UPDATE',[empresa,sessao,item])).rows[0];if(!i?.retrato_decis)throw new Error('Item não localizado neste Balanço.');
 if((i.retrato_decis.epc||i.retrato_decis.numero_serie)&&![0,1].includes(d.quantidade))throw new Error('Uma série/EPC permite contagem 0 ou 1.');
 const r=(await c.query('UPDATE logistica_contagem_itens_wms SET contado=$4,chave=$5,usuario_id=$6,contado_em=NOW() WHERE empresa_id=$1 AND sessao_id=$2 AND id=$3 RETURNING *',[empresa,sessao,item,d.quantidade,d.chave,usuario])).rows[0];await c.query('COMMIT');return r;
 }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
}
