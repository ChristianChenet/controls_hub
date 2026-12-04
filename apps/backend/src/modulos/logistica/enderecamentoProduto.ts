import {createHash} from 'node:crypto';
import type {PoolClient} from 'pg';
import {z} from 'zod';
import {banco} from '../../banco/conexao.js';
import {abrirDecisIdentificacao,consultarIdentificacaoDecis,epcLido} from './identificacaoDecis.js';
import {saldosUnidadeSeminovos,type SaldoUnidade} from './saldoUnidadeSeminovos.js';
import {normalizarEnderecoSeminovos} from './seminovos.js';

const consulta=z.object({epc:epcLido});
const destino=z.object({filial:z.string().regex(/^\d+$/),barracao:z.string().trim().min(1).max(30),localizacao:z.string().trim().min(1).max(180)});
const confirmacao=consulta.extend({
 destino_id:z.coerce.number().int().positive().optional(),
 barracao_sem_posicao:z.string().trim().min(1).max(30).optional(),
 origem:z.string().regex(/^[a-f\d]{64}$/),trocar_barracao:z.boolean(),chave:z.string().uuid(),
}).refine(d=>Boolean(d.destino_id)!==Boolean(d.barracao_sem_posicao),'Selecione apenas um destino.');
type DB=Pick<PoolClient,'query'>;

export function estoqueEnderecavel(saldos:SaldoUnidade[]){
 const ativos=saldos.filter(s=>[9,11].includes(s.tipo)&&s.quantidade>0.000001);
 if(ativos.length!==1)return null;
 const origem=ativos[0];
 if(saldos.some(s=>s.tipo===1&&s.quantidade>0.000001&&(s.filial!==origem.filial||origem.tipo===11)))return null;
 return origem;
}

function locaisAutorizados(c:DB,empresa:number,usuario:number,filial:string){
 return c.query<{barracao:string;nome:string;tem_posicoes:boolean;permite_sem_posicao:boolean}>(`
 SELECT a.barracao,COALESCE(NULLIF(b.descricao,''),e.nome,'Barracão '||a.barracao) nome,
  e.tem_posicoes,COALESCE(NOT b.exige_enderecamento AND NOT e.tem_posicoes,false) permite_sem_posicao
 FROM logistica_usuario_locais_wms a
 LEFT JOIN logistica_barracoes b ON b.empresa_id=a.empresa_id AND b.filial=a.filial AND b.codigo=a.barracao AND b.ativo
 LEFT JOIN LATERAL (
  SELECT COUNT(*)>0 tem_posicoes,MAX(NULLIF(descricao_barracao,'')) nome
  FROM logistica_enderecos_wms WHERE empresa_id=a.empresa_id AND filial=a.filial AND barracao=a.barracao AND ativo
 ) e ON TRUE
 WHERE a.empresa_id=$1 AND a.usuario_id=$2 AND a.filial=$3
 ORDER BY a.barracao`,[empresa,usuario,filial]);
}

async function identificar(empresa:number,usuario:number,epc:string){
 const r=await consultarIdentificacaoDecis(empresa,{tipo:'EPC',codigo:epc},usuario);
 const produto=r.produto;
 if(!produto||(!r.existe&&r.vinculo?.status!=='INTEGRADO')||(produto.exige_serie&&!r.vinculo?.numero_serie))return null;
 const serie=produto.exige_serie?r.vinculo?.numero_serie??null:null;
 const a=await abrirDecisIdentificacao(empresa);
 try{
  const estoque=estoqueEnderecavel(await saldosUnidadeSeminovos(a.pool,a.empresa,produto.codigo,epc,serie));
  if(!estoque)throw new Error('O Decis precisa confirmar um único saldo positivo no Físico ou em Semi Novos para este EPC.');
  return {epc,produto,serie,estoque,empresaDecis:a.empresa};
 }finally{await a.pool.close();}
}

type Unidade=NonNullable<Awaited<ReturnType<typeof identificar>>>;
async function lerOrigem(c:DB,empresa:number,u:Unidade){
 const dados=[empresa,u.empresaDecis,u.estoque.filial,u.produto.codigo,u.epc,u.serie,u.estoque.tipo];
 const {rows}=await c.query(`SELECT d.numero_serie AS identidade,d.localizacao,d.alteracao_origem::text AS alteracao_retrato,
   COALESCE(e.barracao,d.barracao) AS barracao,d.barracao AS barracao_retrato,e.localizacao AS endereco
 FROM logistica_conferencia_decis d
 LEFT JOIN logistica_enderecos_wms e ON e.empresa_id=d.empresa_id AND e.filial=d.filial AND e.localizacao=d.localizacao_mapa AND e.ativo
 WHERE d.empresa_id=$1 AND d.empresa_decis=$2 AND d.filial=$3 AND d.codigo=$4 AND d.ativo AND d.tipo='SERIE'
  AND (d.epc=$5 OR d.numero_serie=$5 OR (d.numero_serie=$6 AND COALESCE(d.epc,'') IN ('',$5)))
  AND (CASE WHEN $7=11 THEN d.quantidade_seminovos ELSE d.quantidade_fisico END)>0
 LIMIT 2`,dados);
 if(rows.length!==1)throw new Error('O estoque confirmou a unidade, mas o retrato da Análise de Estoque ainda não identificou um único registro. Atualize a integração e leia o EPC novamente.');
 const row=rows[0];
 const {rows:[historico]}=await c.query(`SELECT id,destino_barracao,destino_localizacao,retrato_barracao,retrato_localizacao,
  retrato_alteracao::text AS retrato_alteracao,filial,local_estoque,codigo
 FROM logistica_enderecamento_produto WHERE empresa_id=$1 AND empresa_decis=$2 AND epc=$3 ORDER BY id DESC LIMIT 1`,[empresa,u.empresaDecis,u.epc]);
 const vigente=historico?.filial===u.estoque.filial&&historico.local_estoque===u.estoque.tipo
  &&historico.codigo===u.produto.codigo&&historico.destino_barracao===row.barracao_retrato&&historico.destino_localizacao===row.localizacao;
 const localizacao=row.endereco??(row.localizacao&&!/^(SEM |OUTRA FILIAL|DIFEREN)/i.test(row.localizacao)?row.localizacao:null);
 const versao=createHash('sha256').update(JSON.stringify([u.empresaDecis,u.estoque,u.produto.codigo,u.serie,
  row.identidade,row.barracao,row.localizacao,row.alteracao_retrato,historico?.id])).digest('hex');
 return {
  ...row,localizacao,versao,
  retrato_barracao:vigente?historico.retrato_barracao:row.barracao_retrato,
  retrato_localizacao:vigente?historico.retrato_localizacao:row.localizacao,
  retrato_alteracao:vigente?historico.retrato_alteracao:row.alteracao_retrato,
 };
}

export async function consultarEnderecamento(empresa:number,usuario:number,body:unknown){
 const {epc}=consulta.parse(body),u=await identificar(empresa,usuario,epc);
 if(!u)return {encontrado:false,epc};
 const [{rows:locais},origem]=await Promise.all([locaisAutorizados(banco,empresa,usuario,u.estoque.filial),lerOrigem(banco,empresa,u)]);
 const atual=locais.find(l=>l.barracao===origem.barracao);
 const motivo_transferencia=origem.barracao&&!atual?.tem_posicoes?(atual?'SEM_POSICOES':'SEM_ACESSO'):null;
 const destinos=locais.filter(l=>l.tem_posicoes||(origem.barracao&&l.barracao!==origem.barracao&&l.permite_sem_posicao));
 return {encontrado:true,epc,produto:u.produto,numero_serie:u.serie,filial:u.estoque.filial,
  local_estoque:u.estoque.tipo,origem:{barracao:origem.barracao,localizacao:origem.localizacao,versao:origem.versao},
  motivo_transferencia,locais:destinos};
}

export async function buscarDestinoEnderecamento(empresa:number,usuario:number,query:unknown){
 const d=destino.parse(query),codigo=normalizarEnderecoSeminovos(d.localizacao);
 if(!codigo)throw new Error('Leia um código de localização válido.');
 const completo=codigo.startsWith('B')?'F'+d.filial+codigo:codigo;
 const {rows}=await banco.query(`SELECT e.id,e.filial,e.barracao,e.localizacao,e.corredor,e.prateleira,e.andar,e.apartamento,e.lado
 FROM logistica_enderecos_wms e JOIN logistica_usuario_locais_wms a USING(empresa_id,filial,barracao)
 WHERE e.empresa_id=$1 AND a.usuario_id=$2 AND e.filial=$3 AND e.barracao=$4 AND e.ativo
  AND regexp_replace(upper(e.localizacao),'[^A-Z0-9]','','g') IN($5,$6) LIMIT 2`,[empresa,usuario,d.filial,d.barracao,codigo,completo]);
 if(rows.length!==1)throw new Error('A localização não foi encontrada de forma única no barracão selecionado. Confira a etiqueta.');
 return rows[0];
}

export async function confirmarEnderecamento(empresa:number,usuario:number,body:unknown){
 const d=confirmacao.parse(body);
 async function repeticao(c:DB){
  const {rows:[r]}=await c.query('SELECT * FROM logistica_enderecamento_produto WHERE empresa_id=$1 AND chave=$2',[empresa,d.chave]);
  if(r&&(String(r.usuario_id)!==String(usuario)||r.epc!==d.epc||
   (d.destino_id?Number(r.destino_id)!==d.destino_id:r.destino_id!==null||r.destino_barracao!==d.barracao_sem_posicao)))
   throw new Error('A confirmação já foi utilizada em outro endereçamento.');
  return r;
 }
 const repetido=await repeticao(banco);
 if(repetido)return repetido;
 const u=await identificar(empresa,usuario,d.epc);
 if(!u)throw new Error('Conclua o vínculo do EPC antes de endereçar.');
 const c=await banco.connect();
 try{
  await c.query('BEGIN');
  await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['wms:'+empresa]);
  const repetido=await repeticao(c);
  if(repetido){await c.query('COMMIT');return repetido;}
  const anterior=await lerOrigem(c,empresa,u);
  if(anterior.versao!==d.origem)throw new Error('A posição ou o saldo mudou. Leia o EPC de novo antes de confirmar.');
  const {rows:[destinoComEndereco]}=d.destino_id?await c.query(`SELECT e.id,e.barracao,e.localizacao FROM logistica_enderecos_wms e
   JOIN logistica_usuario_locais_wms a USING(empresa_id,filial,barracao)
   WHERE e.empresa_id=$1 AND a.usuario_id=$2 AND e.filial=$3 AND e.id=$4 AND e.ativo FOR SHARE OF e,a`,
   [empresa,usuario,u.estoque.filial,d.destino_id]):{rows:[]};
  let posicao:{id:string|null;barracao:string;localizacao:string}|undefined=destinoComEndereco;
  if(d.barracao_sem_posicao){
   const {rows:[b]}=await c.query(`SELECT b.codigo AS barracao FROM logistica_barracoes b
    JOIN logistica_usuario_locais_wms a ON a.empresa_id=b.empresa_id AND a.filial=b.filial AND a.barracao=b.codigo
    WHERE b.empresa_id=$1 AND a.usuario_id=$2 AND b.filial=$3 AND b.codigo=$4 AND b.ativo AND NOT b.exige_enderecamento
     AND NOT EXISTS(SELECT 1 FROM logistica_enderecos_wms e WHERE e.empresa_id=b.empresa_id AND e.filial=b.filial AND e.barracao=b.codigo AND e.ativo)
    FOR SHARE OF b,a`,[empresa,usuario,u.estoque.filial,d.barracao_sem_posicao]);
   if(b)posicao={id:null,barracao:b.barracao,localizacao:'SEM ENDERECO - BARRACAO '+b.barracao};
  }
  if(!posicao)throw new Error('Selecione um destino ativo e autorizado na filial atual.');
  validarModoEnderecamento(anterior.barracao,posicao.barracao,d.trocar_barracao,posicao.id===null);
  if(posicao.barracao===anterior.barracao&&posicao.localizacao===anterior.localizacao)throw new Error('O produto já está neste endereço.');
  const params=[empresa,u.empresaDecis,u.estoque.filial,u.produto.codigo,anterior.identidade];
  const alterado=await c.query(`UPDATE logistica_conferencia_decis SET epc=$6,barracao=$7,localizacao=$8,atualizado_em=NOW()
   WHERE empresa_id=$1 AND empresa_decis=$2 AND filial=$3 AND codigo=$4 AND numero_serie=$5 AND tipo='SERIE' AND ativo`,
   [...params,u.epc,posicao.barracao,posicao.localizacao]);
  if(alterado.rowCount!==1)throw new Error('O registro de estoque mudou. Leia o EPC novamente.');
  const {rows:[log]}=await c.query(`INSERT INTO logistica_enderecamento_produto
   (empresa_id,empresa_decis,usuario_id,chave,epc,codigo,descricao,numero_serie,filial,local_estoque,origem_barracao,origem_localizacao,
    destino_barracao,destino_localizacao,destino_id,retrato_barracao,retrato_localizacao,identidade_retrato,retrato_alteracao)
   VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19) RETURNING *`,
   [empresa,u.empresaDecis,usuario,d.chave,u.epc,u.produto.codigo,u.produto.descricao,u.serie,u.estoque.filial,u.estoque.tipo,
    anterior.barracao,anterior.localizacao,posicao.barracao,posicao.localizacao,posicao.id,anterior.retrato_barracao,anterior.retrato_localizacao,
    anterior.identidade,anterior.retrato_alteracao]);
  await c.query('COMMIT');return log;
 }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
}

export function validarModoEnderecamento(origem:string|null,destino:string,transferencia:boolean,semPosicao:boolean){
 const troca=Boolean(origem&&origem!==destino);
 if(transferencia&&!troca)throw new Error('Escolha outro barracão para a transferência.');
 if(troca&&!transferencia)throw new Error('Selecione Alterar barracão para confirmar a transferência.');
 if(semPosicao&&!troca)throw new Error('O registro sem posição só está disponível na transferência para outro barracão.');
}

export async function historicoEnderecamento(empresa:number,usuario:number,query:unknown){
 const q=z.object({busca:z.string().trim().max(100).default(''),pagina:z.coerce.number().int().min(0).max(10000).default(0)}).parse(query);
 return (await banco.query(`SELECT h.*,u.nome operador,COUNT(*) OVER()::int total
 FROM logistica_enderecamento_produto h JOIN usuarios u ON u.id=h.usuario_id
 WHERE h.empresa_id=$1 AND EXISTS(SELECT 1 FROM logistica_usuario_locais_wms a WHERE a.empresa_id=$1 AND a.usuario_id=$2
  AND a.filial=h.filial AND a.barracao IN(h.origem_barracao,h.destino_barracao))
 AND ($3='' OR h.epc=$3 OR h.codigo=$3 OR upper(h.numero_serie)=upper($3))
 ORDER BY h.id DESC LIMIT 25 OFFSET $4`,[empresa,usuario,q.busca,q.pagina*25])).rows;
}
