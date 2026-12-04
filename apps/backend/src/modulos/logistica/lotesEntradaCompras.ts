import {z} from 'zod';
import {banco} from '../../banco/conexao.js';
import {exigirFilialSaida} from './acessoFiliaisSaida.js';
import {consultarEntradaCompras} from './entradaCompras.js';
const id=z.coerce.number().int().positive();
const consulta=z.object({filial:id,coletor:z.string().uuid(),lote:id.optional(),versao:z.string().max(5000).optional()});
async function loteAberto(empresa:number,usuario:number,filial:number,referencia?:number,ids:number[]=[],novo=false){
 await exigirFilialSaida(empresa,usuario,filial);
 if(referencia){const l=(await banco.query("SELECT * FROM logistica_compras_lotes WHERE empresa_id=$1 AND filial=$2 AND id=$3 AND status='ABERTO'",[empresa,filial,referencia])).rows[0];if(!l)throw new Error('Este lote foi encerrado ou excluído. Selecione outro lote da filial.');return l;}
 if(!novo){
  const l=ids.length?(await banco.query(`SELECT l.* FROM logistica_compras_lotes l WHERE l.empresa_id=$1 AND l.filial=$2 AND l.status='ABERTO'
   AND (l.chave_legada=$3 OR EXISTS(SELECT 1 FROM logistica_compras_lote_notas n WHERE n.lote_id=l.id AND n.entrada_id=ANY($4::bigint[]))) ORDER BY l.id LIMIT 1`,[empresa,filial,[...new Set(ids)].sort((a,b)=>a-b).join(','),ids])).rows[0]:
   (await banco.query(`SELECT l.* FROM logistica_compras_lotes l WHERE l.empresa_id=$1 AND l.filial=$2 AND l.status='ABERTO'
    ORDER BY (SELECT COUNT(*) FROM logistica_compras_lote_notas n JOIN logistica_entradas_compras_leituras r ON r.entrada_id=n.entrada_id WHERE n.lote_id=l.id) DESC,l.id DESC LIMIT 1`,[empresa,filial])).rows[0];
  if(l)return l;
 }
 const chave=novo?null:ids.length?[...new Set(ids)].sort((a,b)=>a-b).join(','):'PADRAO';
 return (await banco.query(`INSERT INTO logistica_compras_lotes(empresa_id,filial,criado_por,chave_legada) VALUES($1,$2,$3,$4)
  ON CONFLICT(empresa_id,filial,chave_legada) WHERE status='ABERTO' AND chave_legada IS NOT NULL DO UPDATE SET chave_legada=EXCLUDED.chave_legada RETURNING *`,[empresa,filial,usuario,chave])).rows[0];
}
export async function listarLotesEntradaCompras(empresa:number,usuario:number,body:unknown){
 const d=z.object({filial:id}).parse(body);await exigirFilialSaida(empresa,usuario,d.filial);
 return (await banco.query(`SELECT l.id,l.filial,l.status,l.alterado_em,COUNT(n.entrada_id)::int notas,
  COALESCE(jsonb_agg(jsonb_build_object('numero',e.numero,'fornecedor',e.nota->>'nome') ORDER BY n.adicionado_em) FILTER(WHERE e.id IS NOT NULL),'[]') documentos,
  COALESCE(SUM((SELECT COUNT(*) FROM logistica_entradas_compras_leituras r WHERE r.entrada_id=e.id)),0)::int volumes,
  EXISTS(SELECT 1 FROM logistica_compras_rascunhos r JOIN logistica_compras_lote_notas x ON x.entrada_id=r.entrada_id WHERE x.lote_id=l.id AND r.leitura IS NOT NULL) rascunhos
  FROM logistica_compras_lotes l LEFT JOIN logistica_compras_lote_notas n ON n.lote_id=l.id LEFT JOIN logistica_entradas_compras e ON e.id=n.entrada_id
  WHERE l.empresa_id=$1 AND l.filial=$2 AND l.status<>'EXCLUIDO' GROUP BY l.id ORDER BY l.id DESC LIMIT 100`,[empresa,d.filial])).rows;
}
export async function consultarLoteEntradaCompras(empresa:number,usuario:number,body:unknown){
 const d=consulta.parse(body),lote=await loteAberto(empresa,usuario,d.filial,d.lote);
 const {rows}=await banco.query(`SELECT e.id,e.versao FROM logistica_compras_lote_notas n
 JOIN logistica_entradas_compras e ON e.id=n.entrada_id AND e.empresa_id=$2 WHERE n.lote_id=$1 ORDER BY n.adicionado_em,n.entrada_id`,[lote.id,empresa]);
 const versao=lote.id+':'+new Date(lote.alterado_em).toISOString()+':'+rows.map(r=>r.id+'.'+r.versao).join(',');
 if(d.versao===versao)return {sem_alteracao:true,versao};
 const sessoes=[];
 // Limita o paralelismo para que o acompanhamento dos coletores não esgote o pool.
 for(let i=0;i<rows.length;i+=5)sessoes.push(...await Promise.all(rows.slice(i,i+5).map(r=>consultarEntradaCompras(empresa,Number(r.id),d.coletor,usuario))));
 const conferentes=(await banco.query(`SELECT DISTINCT u.nome FROM logistica_compras_rascunhos r
 JOIN logistica_compras_lote_notas n ON n.entrada_id=r.entrada_id JOIN usuarios u ON u.id=r.usuario_id
 WHERE n.lote_id=$1 AND r.alterado_em>now()-interval '15 minutes'`,[lote.id])).rows.map(r=>r.nome);
 return {id:lote.id,filial:d.filial,ids:rows.map(r=>String(r.id)),conferindo:lote.conferindo,sessoes,versao,conferentes};
}
export async function alterarLoteEntradaCompras(empresa:number,usuario:number,body:unknown){
 const d=consulta.extend({acao:z.enum(['ADOTAR','ADICIONAR','REMOVER','CONFERIR','NOVO','EXCLUIR']),entrada:id.optional(),ids:z.array(id).max(30).default([]),conferindo:z.boolean().optional()}).parse(body);
 const lote=await loteAberto(empresa,usuario,d.filial,d.lote,d.acao==='ADOTAR'?d.ids:[]),c=await banco.connect();
 try{
  await c.query('BEGIN');
  const l=(await c.query("SELECT * FROM logistica_compras_lotes WHERE id=$1 AND empresa_id=$2 AND status='ABERTO' FOR UPDATE",[lote.id,empresa])).rows[0];
  if(!l)throw new Error('O lote foi encerrado. Reabra a filial para carregar o lote atual.');
  if(d.acao==='ADOTAR'||d.acao==='ADICIONAR'){
   const ids=[...new Set([...d.ids,...(d.entrada?[d.entrada]:[])])];
   const {rows}=await c.query(`SELECT e.id,e.status,COALESCE((e.nota->>'destino_estoque')::int,(e.nota->>'filial_estoque')::int,e.filial) destino
    FROM logistica_entradas_compras e WHERE e.empresa_id=$1 AND e.id=ANY($2::bigint[]) ORDER BY e.id FOR UPDATE`,[empresa,ids]);
   if(rows.length!==ids.length)throw new Error('Uma das notas não foi encontrada nesta empresa. As leituras existentes foram preservadas.');
   let validas=rows.filter(r=>Number(r.destino)===d.filial&&(d.acao!=='ADOTAR'||r.status!=='INTEGRADA')); 
   if(d.acao==='ADICIONAR'&&validas.length!==ids.length)throw new Error('A filial de estoque da nota é diferente da filial deste lote.');
   if(d.acao==='ADICIONAR'){
    const outro=(await c.query(`SELECT l.id FROM logistica_compras_lote_notas n JOIN logistica_compras_lotes l ON l.id=n.lote_id WHERE l.empresa_id=$1 AND l.status='ABERTO' AND l.id<>$2 AND n.entrada_id=ANY($3::bigint[]) LIMIT 1`,[empresa,l.id,validas.map(r=>r.id)])).rows[0];
    if(outro)throw new Error('Esta nota já pertence ao lote '+outro.id+'. Abra esse lote para conferir em conjunto.');
   }
   const atuais=(await c.query('SELECT entrada_id FROM logistica_compras_lote_notas WHERE lote_id=$1',[l.id])).rows;
   if(d.acao==='ADOTAR'&&atuais.length)validas=validas.filter(r=>atuais.some(a=>String(a.entrada_id)===String(r.id)));
   if(new Set([...atuais.map(r=>String(r.entrada_id)),...validas.map(r=>String(r.id))]).size>30)throw new Error('O lote comporta até 30 notas.');
   for(const r of validas)await c.query('INSERT INTO logistica_compras_lote_notas(lote_id,entrada_id,adicionado_por) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[l.id,r.id,usuario]);
   if(d.acao==='ADOTAR'&&d.conferindo)await c.query('UPDATE logistica_compras_lotes SET conferindo=true WHERE id=$1',[l.id]);
  }
  if(d.acao==='REMOVER'){
   if(l.conferindo)throw new Error('Volte para a inclusão de notas antes de retirar uma nota do lote. Os bipes da nota serão preservados.');
   await c.query('DELETE FROM logistica_compras_lote_notas WHERE lote_id=$1 AND entrada_id=$2',[l.id,d.entrada??0]);
  }
  if(d.acao==='CONFERIR'){
   if(!d.conferindo&&(await c.query(`SELECT 1 FROM logistica_compras_rascunhos r JOIN logistica_compras_lote_notas n ON n.entrada_id=r.entrada_id
    WHERE n.lote_id=$1 AND r.leitura IS NOT NULL LIMIT 1`,[l.id])).rowCount)throw new Error('Conclua ou cancele os volumes em andamento antes de adicionar notas.');
   await c.query('UPDATE logistica_compras_lotes SET conferindo=$2 WHERE id=$1',[l.id,Boolean(d.conferindo)]);
  }
  if(d.acao==='EXCLUIR'){
   await c.query('SELECT e.id FROM logistica_compras_lote_notas n JOIN logistica_entradas_compras e ON e.id=n.entrada_id WHERE n.lote_id=$1 ORDER BY e.id FOR UPDATE OF e',[l.id]);
   if((await c.query(`SELECT 1 FROM logistica_compras_lote_notas n WHERE n.lote_id=$1 AND
    (EXISTS(SELECT 1 FROM logistica_entradas_compras_leituras r WHERE r.entrada_id=n.entrada_id)
     OR EXISTS(SELECT 1 FROM logistica_compras_rascunhos r WHERE r.entrada_id=n.entrada_id AND r.leitura IS NOT NULL)
     OR EXISTS(SELECT 1 FROM logistica_entradas_compras e WHERE e.id=n.entrada_id AND e.leitura IS NOT NULL)) LIMIT 1`,[l.id])).rowCount)throw new Error('Este lote tem volumes bipados ou leituras em andamento e não pode ser excluído.');
   await c.query("UPDATE logistica_compras_lotes SET status='EXCLUIDO',excluido_por=$2,excluido_em=now() WHERE id=$1",[l.id,usuario]);
  }
  // NOVO cria outro lote independente. O lote anterior e seus rascunhos continuam disponíveis.
  await c.query('UPDATE logistica_compras_lotes SET alterado_em=clock_timestamp() WHERE id=$1',[l.id]);
  await c.query('COMMIT');
 }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
 const proximo=['NOVO','EXCLUIR'].includes(d.acao)?await loteAberto(empresa,usuario,d.filial,undefined,[],d.acao==='NOVO'):lote;
 return consultarLoteEntradaCompras(empresa,usuario,{filial:d.filial,coletor:d.coletor,lote:Number(proximo.id)});
}
export async function historicoLoteEntradaCompras(empresa:number,usuario:number,body:unknown){
 const d=z.object({filial:id,lote:id,antes:id.optional()}).parse(body);await exigirFilialSaida(empresa,usuario,d.filial);
 return (await banco.query(`SELECT v.id,v.evento,v.detalhe,v.criado_em,u.nome usuario,e.numero,e.serie
 FROM logistica_compras_lotes l JOIN logistica_compras_lote_notas n ON n.lote_id=l.id
 JOIN logistica_entradas_compras e ON e.id=n.entrada_id JOIN logistica_entradas_compras_eventos v ON v.entrada_id=e.id
 JOIN usuarios u ON u.id=v.usuario_id WHERE l.empresa_id=$1 AND l.filial=$2 AND l.id=$3 AND ($4::bigint IS NULL OR v.id<$4)
 ORDER BY v.id DESC LIMIT 100`,[empresa,d.filial,d.lote,d.antes??null])).rows;
}
