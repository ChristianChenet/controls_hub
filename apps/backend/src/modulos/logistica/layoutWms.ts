import {condicoesEstoqueMapa} from './operacoesConferencia.js';
import {z} from 'zod';
import {banco} from '../../banco/conexao.js';
import {codigoLocalizacao} from './modeloWms.js';
const codigo=z.string().trim().toUpperCase().regex(/^[A-Z0-9]+$/).max(30);
const medida=z.coerce.number().positive().max(1000);
export const layoutSchema=z.object({filial:codigo,nome_filial:z.string().trim().min(1).max(180),barracao:codigo,
 descricao_barracao:z.string().trim().max(180).default(''),medidas_confirmadas:z.boolean().default(false),
 modo_posicoes:z.enum(['SEQUENCIA_ENTRADA','PROFUNDIDADE']).default('SEQUENCIA_ENTRADA'),
 fonte_oficial:z.string().max(300).optional(),fonte_sha256:z.string().max(64).optional(),correcoes_importacao:z.record(z.string()).optional(),
 posicoes_exatas:z.array(z.object({prateleira:codigo,celula:z.string().regex(/^[12][0-9][0-9]{2}$/),origem:z.string().max(20).optional(),codigo_fonte:z.string().max(50).optional()})).max(20000).optional(),
 contorno:z.array(z.object({x:z.coerce.number().min(0).max(1000),y:z.coerce.number().min(0).max(1000)})).min(3).max(50).optional(),
 areas_livres:z.array(z.object({tipo:z.enum(['PORTA','TUNEL','CIRCULACAO','LIVRE']),nome:z.string().max(100),x:z.coerce.number().min(0).max(1000),y:z.coerce.number().min(0).max(1000),largura:medida,profundidade:medida})).max(100).optional(),
 largura:medida,profundidade:medida,altura:medida,
 prateleiras:z.array(z.object({codigo:codigo,corredor:codigo,x:z.coerce.number().min(0).max(1000),y:z.coerce.number().min(0).max(1000),
  apartamentos:z.coerce.number().int().min(1).max(99),inicio:z.coerce.number().int().min(0).max(99).default(1),
  andares:z.coerce.number().int().min(1).max(10),andar_inicial:z.coerce.number().int().min(0).max(9).default(1),
  lados:z.enum(['1','2','AMBOS']),largura:medida,profundidade:medida,altura:medida,
  orientacao:z.enum(['0','90']).default('0'),capacidade:z.coerce.number().positive().nullable().default(null)
 })).min(1).max(200)
});
export function prepararLayout(dados:unknown){
 const d=layoutSchema.parse(dados),codigos=new Set<string>();let total=0;
 for(const p of d.prateleiras){
  if(codigos.has(p.codigo))throw new Error('Cada prateleira deve ter um codigo unico dentro do barracao.');codigos.add(p.codigo);
  if(p.inicio+p.apartamentos>100||p.andar_inicial+p.andares>10)throw new Error('Apartamento deve ficar entre 00 e 99 e andar entre 0 e 9.');
  const w=p.orientacao==='90'?p.profundidade:p.largura,h=p.orientacao==='90'?p.largura:p.profundidade;
  if(p.x+w>d.largura||p.y+h>d.profundidade||p.altura>d.altura)throw new Error(`Prateleira ${p.codigo} ultrapassa as medidas do barracao.`);
  for(const anterior of d.prateleiras.slice(0,d.prateleiras.indexOf(p))){
   const aw=anterior.orientacao==='90'?anterior.profundidade:anterior.largura,ah=anterior.orientacao==='90'?anterior.largura:anterior.profundidade;
   if(p.x<anterior.x+aw&&p.x+w>anterior.x&&p.y<anterior.y+ah&&p.y+h>anterior.y)throw new Error(`Prateleiras ${p.codigo} e ${anterior.codigo} se sobrepoem. Ajuste X e Y para manter o corredor livre.`);
  }
  total+=p.apartamentos*p.andares*(p.lados==='AMBOS'?2:1);
 }
 if(d.posicoes_exatas){
  const unicas=new Set<string>();for(const v of d.posicoes_exatas){const p=d.prateleiras.find(p=>p.codigo===v.prateleira),andar=Number(v.celula[1]),apto=Number(v.celula.slice(2));
   if(!p||andar<p.andar_inicial||andar>=p.andar_inicial+p.andares||apto<p.inicio||apto>=p.inicio+p.apartamentos)throw new Error('Posicao exata fora da estrutura: '+v.prateleira+v.celula);
   const chave=v.prateleira+':'+v.celula;if(unicas.has(chave))throw new Error('Posicao exata duplicada.');unicas.add(chave);
  }total=d.posicoes_exatas.length;
 }
 if(total>20000)throw new Error('Limite de 20 mil posicoes por barracao.');
 return {d,total};
}
export async function consultarLayout(empresa:number,q:Record<string,unknown>){
 return (await banco.query(`SELECT filial,barracao,configuracao,alterado_em FROM logistica_layouts_wms WHERE empresa_id=$1 AND ($2::text IS NULL OR filial=$2) AND ($3::text IS NULL OR barracao=$3) ORDER BY filial,barracao`,[empresa,q.filial||null,q.barracao||null])).rows;
}
export async function armazensLayout(empresa:number){
 return (await banco.query(`SELECT filial,barracao,MAX(nome_filial) AS nome_filial,COUNT(*)::int AS posicoes FROM logistica_enderecos_wms WHERE empresa_id=$1 AND ativo GROUP BY filial,barracao ORDER BY filial,barracao`,[empresa])).rows;
}
export async function posicoesLayout(empresa:number,q:Record<string,unknown>){
 const filial=codigo.parse(q.filial),barracao=codigo.parse(q.barracao),params:unknown[]=[empresa,filial,barracao],cond=condicoesEstoqueMapa(q,params);
 return (await banco.query(`SELECT e.*,e.lado AS posicao_no_apartamento,COALESCE(s.quantidade,0) AS quantidade,COALESCE(t.quantidade_total,0) AS quantidade_total,COALESCE(s.produtos,0) AS produtos,s.produto_destaque,s.descricao_destaque,(COALESCE(s.quantidade,0)>0) AS corresponde_filtro,CASE WHEN e.capacidade IS NULL THEN NULL ELSE COALESCE(s.quantidade,0)/e.capacidade*100 END AS ocupacao FROM logistica_enderecos_wms e LEFT JOIN (SELECT d.localizacao_mapa,SUM(d.quantidade) AS quantidade,COUNT(DISTINCT d.codigo)::int AS produtos,MIN(d.codigo) AS produto_destaque,MIN(d.descricao) AS descricao_destaque FROM logistica_conferencia_decis d WHERE d.empresa_id=$1 AND d.filial=$2 AND d.ativo AND d.tipo='SERIE' AND d.quantidade>0 ${cond} GROUP BY d.localizacao_mapa) s ON s.localizacao_mapa=e.localizacao LEFT JOIN (SELECT localizacao_mapa,SUM(quantidade) AS quantidade_total FROM logistica_conferencia_decis WHERE empresa_id=$1 AND filial=$2 AND ativo AND tipo='SERIE' AND quantidade>0 GROUP BY localizacao_mapa) t ON t.localizacao_mapa=e.localizacao WHERE e.empresa_id=$1 AND e.filial=$2 AND e.barracao=$3 AND e.ativo ORDER BY e.corredor,e.prateleira,e.andar,e.apartamento,e.lado`,params)).rows;
}
export async function salvarLayout(empresa:number,usuario:number,dados:unknown){
 const {d,total}=prepararLayout(dados);if((dados as any)?.previa===true)return {total,configuracao:d};
 const c=await banco.connect();try{await c.query('BEGIN');await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[`wms:${empresa}`]);
 const linhas=[];
 for(const p of d.prateleiras)for(let a=p.andar_inicial;a<p.andar_inicial+p.andares;a++)for(let n=p.inicio;n<p.inicio+p.apartamentos;n++)for(const lado of p.lados==='AMBOS'?[1,2]:[Number(p.lados)]){
  const celula=`${lado}${a}${String(n).padStart(2,'0')}`;
  if(d.posicoes_exatas&&!d.posicoes_exatas.some(v=>v.prateleira===p.codigo&&v.celula===celula))continue;
  linhas.push({filial:d.filial,nome_filial:d.nome_filial,barracao:d.barracao,corredor:p.corredor,prateleira:p.codigo,celula,lado,andar:a,apartamento:n,capacidade:p.capacidade,localizacao:codigoLocalizacao({filial:d.filial,barracao:d.barracao,prateleira:p.codigo,celula})});
 }
 const conflito=await c.query(`SELECT e.localizacao FROM logistica_enderecos_wms e JOIN jsonb_to_recordset($2::jsonb) AS x(localizacao text,corredor text) ON x.localizacao=e.localizacao WHERE e.empresa_id=$1 AND (e.corredor<>x.corredor OR NOT e.ativo) LIMIT 1`,[empresa,JSON.stringify(linhas)]);
 if(conflito.rowCount)throw new Error(`Revise o corredor ou a situacao do endereco existente ${conflito.rows[0].localizacao}.`);
 const r=await c.query(`INSERT INTO logistica_enderecos_wms(empresa_id,filial,nome_filial,barracao,corredor,prateleira,celula,lado,andar,apartamento,capacidade,localizacao)
 SELECT $1,x.* FROM jsonb_to_recordset($2::jsonb) AS x(filial text,nome_filial text,barracao text,corredor text,prateleira text,celula text,lado smallint,andar smallint,apartamento smallint,capacidade numeric,localizacao text)
 ON CONFLICT(empresa_id,localizacao) DO NOTHING`,[empresa,JSON.stringify(linhas)]);
 await c.query(`UPDATE logistica_enderecos_wms e SET capacidade=x.capacidade,alterado_em=NOW() FROM jsonb_to_recordset($2::jsonb) AS x(localizacao text,capacidade numeric) WHERE e.empresa_id=$1 AND e.localizacao=x.localizacao AND e.capacidade IS NULL AND x.capacidade IS NOT NULL`,[empresa,JSON.stringify(linhas)]);
 await c.query(`INSERT INTO logistica_layouts_wms(empresa_id,filial,barracao,configuracao,alterado_por) VALUES($1,$2,$3,$4,$5) ON CONFLICT(empresa_id,filial,barracao) DO UPDATE SET configuracao=EXCLUDED.configuracao,alterado_em=NOW(),alterado_por=EXCLUDED.alterado_por`,[empresa,d.filial,d.barracao,d,usuario]);
 await c.query('COMMIT');return {total,criadas:r.rowCount,preservadas:total-(r.rowCount??0)};
 }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
}
