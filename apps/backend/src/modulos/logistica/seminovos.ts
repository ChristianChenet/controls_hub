import {saldosUnidadeSeminovos,planejarUnidadeSeminovos,origemUnidadeSeminovos} from './saldoUnidadeSeminovos.js';
import {consultarSaidaDevolucao} from './devolucaoSeminovos.js';
import {pedidosPorSerie} from './pedidosSeminovos.js';
import {integrarTriagem} from './filaSeminovos.js';
import sql from 'mssql';
import {z} from 'zod';
import {banco} from '../../banco/conexao.js';
import {abrirDecisIdentificacao,codigoDecis,consultarIdentificacaoDecis} from './identificacaoDecis.js';
import {exigirUsuarioDecis,validarUsuarioDecis} from './usuarioDecis.js';
import {validarFotoSeminovos} from './fotoSeminovos.js';
import {createHash} from 'node:crypto';
const texto=z.string().trim().max(180),codigo=z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]+$/).max(30);
const codigoNumerico=z.preprocess(v=>v===''||v==null?undefined:v,z.coerce.number().int().min(1).max(2147483647).optional());
const avariaSchema=z.object({preco_base:z.enum(['PRECO_VENDA','CUSTO']).default('PRECO_VENDA'),id:z.coerce.number().int().positive().optional(),codigo:codigoNumerico,descricao:texto.min(2),desconto_percentual:z.coerce.number().min(0).max(100),custo_fixo:z.coerce.number().min(0).max(99999999),acrescimo_custo_percentual:z.coerce.number().min(0).max(10000),observacao:z.string().trim().max(4000).default(''),ativo:z.boolean().default(true)});
const barracaoSchema=z.object({exige_enderecamento:z.boolean().default(false),id:z.coerce.number().int().positive().optional(),filial:z.string().trim().regex(/^[0-9]+$/).refine(v=>Number(v)>0&&Number(v)<=2147483647).transform(v=>String(Number(v))),codigo,descricao:texto.min(2),codigo_local_decis:z.coerce.number().int().positive().nullable().default(null),destinacao:z.enum(['REGULAR','SEMINOVOS','CEMITERIO']).default('REGULAR'),ativo:z.boolean().default(true)});
export function calcularAvarias(caracteristicas:{desconto_percentual:unknown;custo_fixo:unknown;acrescimo_custo_percentual:unknown}[]){
 return {desconto_percentual:Math.max(0,...caracteristicas.map(c=>Number(c.desconto_percentual))),custo_fixo:Math.round(caracteristicas.reduce((n,c)=>n+Number(c.custo_fixo),0)*100)/100,acrescimo_custo_percentual:Math.round(caracteristicas.reduce((n,c)=>n+Number(c.acrescimo_custo_percentual),0)*10000)/10000,regra_desconto:'MAIOR'};
}
export async function listarCadastrosSeminovos(empresa:number,tipo:'avarias'|'barracoes'){
 const tabela=tipo==='avarias'?'logistica_avarias':'logistica_barracoes';return (await banco.query(`SELECT * FROM ${tabela} WHERE empresa_id=$1 ORDER BY ativo DESC,${tipo==='barracoes'?'filial,':''}codigo`,[empresa])).rows;
}
export async function salvarCadastroSeminovos(empresa:number,usuario:number,tipo:'avarias'|'barracoes',body:unknown){
 if(tipo==='avarias'){
  const d=avariaSchema.parse(body);const c=await banco.connect();try{await c.query('BEGIN');await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['wms:avaria:'+empresa]);
  const numero=d.codigo??(d.id?Number((await c.query('SELECT codigo FROM logistica_avarias WHERE empresa_id=$1 AND id=$2',[empresa,d.id])).rows[0]?.codigo):Number((await c.query('SELECT COALESCE(MAX(codigo),0)+1 AS codigo FROM logistica_avarias WHERE empresa_id=$1',[empresa])).rows[0].codigo));
  if(!Number.isInteger(numero)||numero<1||numero>2147483647)throw new Error('Código numérico da característica inválido.');
  const r=d.id?await c.query(`UPDATE logistica_avarias SET codigo=$3,descricao=$4,desconto_percentual=$5,custo_fixo=$6,acrescimo_custo_percentual=$7,observacao=$8,ativo=$9,alterado_em=NOW(),alterado_por=$10,preco_base=$11 WHERE empresa_id=$1 AND id=$2 RETURNING *`,[empresa,d.id,numero,d.descricao,d.desconto_percentual,d.custo_fixo,d.acrescimo_custo_percentual,d.observacao,d.ativo,usuario,d.preco_base]):await c.query(`INSERT INTO logistica_avarias(empresa_id,codigo,descricao,desconto_percentual,custo_fixo,acrescimo_custo_percentual,observacao,ativo,criado_por,preco_base) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,[empresa,numero,d.descricao,d.desconto_percentual,d.custo_fixo,d.acrescimo_custo_percentual,d.observacao,d.ativo,usuario,d.preco_base]);if(!r.rows[0])throw new Error('Característica não encontrada.');await c.query('COMMIT');return r.rows[0];
  }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}

 }
 const d=barracaoSchema.parse(body);
 if(d.id)return (await banco.query(`UPDATE logistica_barracoes SET filial=$3,codigo=$4,descricao=$5,ativo=$6,alterado_em=NOW(),alterado_por=$7,exige_enderecamento=$8 WHERE empresa_id=$1 AND id=$2 RETURNING *`,[empresa,d.id,d.filial,d.codigo,d.descricao,d.ativo,usuario,d.exige_enderecamento])).rows[0]??Promise.reject(new Error('Barracão não encontrado.'));
 return (await banco.query(`INSERT INTO logistica_barracoes(empresa_id,filial,codigo,descricao,ativo,criado_por,exige_enderecamento) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *`,[empresa,d.filial,d.codigo,d.descricao,d.ativo,usuario,d.exige_enderecamento])).rows[0];
}

// Financial configuration remains in its own register; stock pointing does not read or calculate prices.
export function apontamentoSemPrecos(registro:any){if(!registro)return registro;const {avaliacao,avaliacao_atual,precos,desconto_percentual,custo_fixo,acrescimo_custo_percentual,regra_desconto,...dados}=registro;return {...dados,...(Array.isArray(dados.caracteristicas)?{caracteristicas:dados.caracteristicas.map(caracteristicaSemPrecos)}:{})};}
function caracteristicaSemPrecos(c:any){const {preco_base,desconto_percentual,custo_fixo,acrescimo_custo_percentual,...dados}=c;return dados;}
export async function opcoesSeminovos(empresa:number,usuario:number){
 const [avarias,barracoes,operador]=await Promise.all([listarCadastrosSeminovos(empresa,'avarias'),listarCadastrosSeminovos(empresa,'barracoes'),exigirUsuarioDecis(empresa,usuario)]);
 const locais=(await banco.query('SELECT filial,barracao FROM logistica_usuario_locais_wms WHERE empresa_id=$1 AND usuario_id=$2',[empresa,usuario])).rows;
 const u=(await banco.query('SELECT administrador,superadmin FROM usuarios WHERE id=$1',[usuario])).rows[0];
 return {avarias:avarias.filter(a=>a.ativo).map(caracteristicaSemPrecos),barracoes:barracoes.filter(b=>b.ativo&&(u?.administrador||u?.superadmin||locais.some(l=>l.filial===b.filial&&l.barracao===b.codigo))),codigo_usuario_decis:operador,local_seminovos:{codigo:11,descricao:'Semi Novos'}};
}
export async function consultarTriagem(empresa:number,usuario:number,body:unknown){
 const {identificacao}=z.object({identificacao:z.string().trim().min(1).max(100)}).parse(body),tipo=/^\d{24}$/.test(identificacao)?'EPC':'SERIE';
 const identificado=await consultarIdentificacaoDecis(empresa,{tipo,codigo:identificacao},usuario);
 if(!identificado.produto)return {encontrado:false,identificacao,tipo};
 const a=await abrirDecisIdentificacao(empresa);try{
  let epc=tipo==='EPC'?identificacao:'',serie=tipo==='SERIE'?identificacao:identificado.vinculo?.numero_serie??null;
  if(tipo==='SERIE')epc=(await codigoDecis(a.pool,a.empresa,identificacao))[0]?.referencia_epc??'';
  if(identificado.produto.exige_serie&&!serie)return {encontrado:false,identificacao,tipo,epc,produto:identificado.produto,necessita_vinculo:true};
  if(!identificado.produto.exige_serie)serie=null;
  if(!epc)return {encontrado:false,identificacao,tipo,produto:identificado.produto,necessita_vinculo:true};
  const pedidos=await pedidosPorSerie(a.pool,a.empresa,identificado.produto.codigo,serie??epc);
  const origens=(await banco.query(`SELECT filial,localizacao,localizacao_mapa,numero_serie,epc,quantidade,atualizado_em FROM logistica_conferencia_decis WHERE empresa_id=$1 AND empresa_decis=$2 AND codigo=$3 AND ativo AND tipo='SERIE' AND (epc=$4 OR ($5::text IS NOT NULL AND numero_serie=$5)) ORDER BY filial,localizacao`,[empresa,a.empresa,identificado.produto.codigo,epc,serie])).rows;
  const anteriores=(await banco.query(`
   SELECT DISTINCT ON (tipo) r.* FROM (
    SELECT s.*,u.nome AS operador,CASE WHEN COALESCE(s.destino->>'finalidade','APONTAMENTO') IN ('APONTAMENTO','TROCA_CARACTERISTICA')
     THEN 'CARACTERISTICA' ELSE 'LOCAL' END tipo
    FROM logistica_seminovos s JOIN usuarios u ON u.id=s.usuario_id
    WHERE s.empresa_id=$1 AND s.conexao_id=$2 AND s.empresa_decis=$3 AND s.epc=$4 AND s.status='INTEGRADO'
     AND COALESCE(s.destino->>'finalidade','APONTAMENTO') NOT IN ('DEVOLUCAO_ESTOQUE','RETORNO_ESTOQUE')
   ) r ORDER BY tipo,id DESC;`,[empresa,a.conexao,a.empresa,epc])).rows;
  const ultima=anteriores.find(r=>r.tipo==='CARACTERISTICA')??null;
  const classificacao=anteriores.reduce((recente,r)=>!recente||BigInt(r.id)>BigInt(recente.id)?r:recente,null);
  const saldos_unidade=await saldosUnidadeSeminovos(a.pool,a.empresa,identificado.produto.codigo,epc,serie);
  const semSaldo=!saldos_unidade.some(s=>[1,9,11].includes(s.tipo)&&s.quantidade>0);
  const volume=(await a.pool.request().input('empresa',a.empresa).input('item',Number(identificado.produto.codigo))
   .query('SELECT ComposicaoVolume FROM dbo.CEITEM WHERE EMPRESA=@empresa AND ITEM=@item')).recordset[0]?.ComposicaoVolume;
  const devolucao=semSaldo?await consultarSaidaDevolucao(a.pool,a.empresa,identificado.produto.codigo,serie??epc,Number(volume)===2?0.5:1):null;
  return {encontrado:true,epc,numero_serie:serie,produto:identificado.produto,pedidos,origens,classificacao:apontamentoSemPrecos(classificacao),ultima_caracteristica:apontamentoSemPrecos(ultima),saldos_unidade,devolucao,quantidade_unidade:Number(volume)===2?0.5:1,ja_seminovos:saldos_unidade.some(s=>s.tipo===11&&s.quantidade>0)};
 }finally{await a.pool.close();}
}
export async function salvarTriagem(empresa:number,usuario:number,body:unknown){
 const d=z.object({
  finalidade:z.enum(['APONTAMENTO','TROCA_BARRACAO','TROCA_CARACTERISTICA','DEVOLUCAO_ESTOQUE','RETORNO_ESTOQUE']).default('APONTAMENTO'),
  endereco_id:z.coerce.number().int().positive().nullable().default(null),
  chave:z.string().uuid(),epc:z.string().regex(/^\d{24}$/),
  barracao_id:z.coerce.number().int().positive().nullable().default(null),
  filial_recebimento:z.string().regex(/^\d+$/).nullable().default(null),
  caracteristicas:z.array(z.coerce.number().int().positive()).max(30),
  observacao:z.string().trim().max(4000).default(''),
  devolucao_saida:z.string().regex(/^\d+:\d+$/).nullable().default(null),
  classificacao_id:z.coerce.number().int().positive().nullable().optional(),
  foto:z.string().max(933336).optional(),
  sem_localizacao:z.boolean().default(false),
 }).parse(body);
 const foto=validarFotoSeminovos(d.foto);
 const ids=[...new Set(d.caracteristicas)].sort((a,b)=>a-b);
 const {sem_localizacao,...solicitacao}=d;
 const assinatura=createHash('sha256').update(JSON.stringify({...solicitacao,caracteristicas:ids,foto:foto?.hash??null,...(sem_localizacao&&{sem_localizacao:true})})).digest('hex');
 const anterior=async()=>{
  const r=(await banco.query('SELECT s.*,EXISTS(SELECT 1 FROM logistica_seminovos_fotos f WHERE f.apontamento_id=s.id) AS tem_foto FROM logistica_seminovos s WHERE empresa_id=$1 AND chave=$2',[empresa,d.chave])).rows[0];
  if(r&&(r.epc!==d.epc||Number(r.usuario_id)!==usuario||
   (r.destino?.solicitacao_hash?r.destino.solicitacao_hash!==assinatura:(r.destino?.finalidade??'APONTAMENTO')!==d.finalidade)))
   throw new Error('Esta operação já foi usada em outro apontamento. Inicie nova leitura.');
  return r;
 };
 const existente=await anterior();
 if(existente){
  const integrado=await integrarTriagem(empresa,Number(existente.id));
  return apontamentoSemPrecos({...integrado,tem_foto:existente.tem_foto});
 }
 const [opcoes,encontrado]=await Promise.all([opcoesSeminovos(empresa,usuario),consultarTriagem(empresa,usuario,{identificacao:d.epc})]);
 if(!encontrado.encontrado||!encontrado.produto)throw new Error('Vincule o EPC ao produto antes de registrar o apontamento.');
 if(!encontrado.saldos_unidade)throw new Error('Saldo da unidade indisponível. Consulte o EPC novamente.');
 const direta=d.finalidade==='DEVOLUCAO_ESTOQUE';
 const retorno=d.finalidade==='RETORNO_ESTOQUE';
 const trocarCaracteristica=d.finalidade==='TROCA_CARACTERISTICA';
 const trocarBarracao=d.finalidade==='TROCA_BARRACAO';
 const anteriorSemi=encontrado.classificacao;
 const alterarAtual=retorno||trocarCaracteristica||trocarBarracao;
 if(alterarAtual&&!encontrado.ja_seminovos)throw new Error('A unidade não está mais no estoque Semi Novos. Leia o EPC novamente.');
 if(alterarAtual&&d.classificacao_id!==undefined&&d.classificacao_id!==(anteriorSemi?Number(anteriorSemi.id):null))
  throw new Error('O apontamento atual mudou. Leia o EPC novamente.');
 const origemSemi=alterarAtual?origemUnidadeSeminovos(encontrado.saldos_unidade,encontrado.quantidade_unidade):null;
 const enderecoAtual=origemSemi&&anteriorSemi?.destino?.filial===origemSemi?anteriorSemi.destino.endereco??null:null;
 const barracaoAtual=origemSemi&&anteriorSemi?.destino?.filial===origemSemi?anteriorSemi.destino.codigo??null:null;
 if(origemSemi&&!opcoes.barracoes.some(b=>b.filial===origemSemi&&(!barracaoAtual||String(b.codigo)===String(barracaoAtual))))
  throw new Error('Usuário não autorizado para o local atual da unidade.');
 const barracao=trocarCaracteristica?null:opcoes.barracoes.find(b=>Number(b.id)===d.barracao_id);
 const filial=direta?d.filial_recebimento:retorno||trocarCaracteristica?origemSemi:barracao?.filial;
 if(!filial||(!trocarCaracteristica&&barracao?.filial!==filial))throw new Error('Selecione um barracão autorizado na filial de destino.');
 if(direta&&(!d.devolucao_saida||ids.length))
  throw new Error('Confirme a devolução com a saída do pedido e uma filial autorizada.');
 if(retorno&&!d.observacao)throw new Error('Informe a observação do retorno ao estoque.');
 if((d.finalidade==='APONTAMENTO'||trocarCaracteristica)&&!ids.length)
  throw new Error('Selecione ao menos uma característica do produto.');
 const avarias=trocarBarracao||retorno?(anteriorSemi?.caracteristicas??[]):ids.map(id=>opcoes.avarias.find(a=>Number(a.id)===id));
 if(avarias.some((a:unknown)=>!a))throw new Error('Uma característica foi desativada. Recarregue o cadastro.');
 if(trocarCaracteristica&&JSON.stringify(ids)===JSON.stringify((anteriorSemi?.caracteristicas??[]).map((a:{id:number})=>Number(a.id)).sort((a:number,b:number)=>a-b)))
  throw new Error('Selecione uma característica diferente para registrar a troca.');
 const destino={...barracao,filial,
  codigo:trocarCaracteristica?barracaoAtual:barracao?.codigo,
  descricao:direta||retorno?'Físico e Disponível':trocarCaracteristica?anteriorSemi?.destino?.descricao??'Semi Novos':barracao?.descricao,
  finalidade:d.finalidade,devolucao_saida:direta||d.finalidade==='APONTAMENTO'?d.devolucao_saida:null,
  endereco:trocarCaracteristica?enderecoAtual:null as any,
  sem_localizacao:trocarCaracteristica?Boolean(anteriorSemi?.destino?.sem_localizacao):sem_localizacao,
  barracao_descricao:trocarCaracteristica?anteriorSemi?.destino?.barracao_descricao??anteriorSemi?.destino?.descricao:barracao?.descricao,
  codigo_local_decis:direta||retorno?9:11,tipo_local_decis:'LOCAL_ERP',
  destinacao:direta||retorno?'REGULAR':'SEMINOVOS',local_descricao:direta||retorno?'Físico e Disponível':'Semi Novos',
  anterior:anteriorSemi?{id:anteriorSemi.id,filial:anteriorSemi.destino?.filial,barracao:anteriorSemi.destino?.codigo,
   descricao:anteriorSemi.destino?.descricao,endereco:anteriorSemi.destino?.endereco?.localizacao,
   caracteristicas:(anteriorSemi.caracteristicas??[]).map((a:{id:number;descricao:string})=>({id:a.id,descricao:a.descricao}))}:null,
  exige_foto_movimento:true,solicitacao_hash:assinatura,
 };
 validarEscolhaEnderecoSeminovos(Boolean(barracao?.exige_enderecamento),d.endereco_id,sem_localizacao);
 if(d.endereco_id&&barracao){
  destino.endereco=(await banco.query('SELECT id,localizacao,corredor,prateleira,andar,apartamento,lado,celula FROM logistica_enderecos_wms WHERE empresa_id=$1 AND filial=$2 AND barracao=$3 AND id=$4 AND ativo',[empresa,barracao.filial,barracao.codigo,d.endereco_id])).rows[0];
  if(!destino.endereco)throw new Error('Endereço inválido para o barracão selecionado.');
 }
 const haMovimento=retorno||direta||(!trocarCaracteristica&&planejarUnidadeSeminovos(encontrado.saldos_unidade,filial,encontrado.quantidade_unidade).movimentos.length>0);
 if(haMovimento&&!foto)throw new Error('Fotografe o produto para confirmar a movimentação de estoque.');
 const a=await abrirDecisIdentificacao(empresa);
 try{
  await validarUsuarioDecis(a.pool,opcoes.codigo_usuario_decis);
  const r=(await banco.query(`
   WITH apontamento AS (
    INSERT INTO logistica_seminovos(empresa_id,conexao_id,empresa_decis,chave,epc,numero_serie,codigo_produto,descricao,barracao_id,
     caracteristicas,regra_desconto,desconto_percentual,custo_fixo,acrescimo_custo_percentual,observacao,origem,pedidos,usuario_id,codigo_usuario_decis,destino,operacao,filial_origem)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'MAIOR',0,0,0,$11,$12,$13,$14,$15,$16,'AUTO',$17)
    ON CONFLICT(empresa_id,chave) DO NOTHING RETURNING id
   ), imagem AS (
    INSERT INTO logistica_seminovos_fotos(apontamento_id,conteudo,sha256)
     SELECT id,$18,$19 FROM apontamento WHERE $18::bytea IS NOT NULL RETURNING apontamento_id
   )
   SELECT a.id,EXISTS(SELECT 1 FROM imagem) AS tem_foto FROM apontamento a;`,
  [empresa,a.conexao,a.empresa,d.chave,d.epc,encontrado.numero_serie,encontrado.produto.codigo,encontrado.produto.descricao,
   barracao?.id??(trocarCaracteristica?anteriorSemi?.barracao_id??null:null),JSON.stringify(avarias),d.observacao,
   JSON.stringify(encontrado.origens),JSON.stringify(encontrado.pedidos),usuario,opcoes.codigo_usuario_decis,JSON.stringify(destino),
   origemSemi,haMovimento?foto?.bytes??null:null,haMovimento?foto?.hash??null:null])).rows[0]??await anterior();
  if(!r)throw new Error('Não foi possível registrar o apontamento. Tente novamente.');
  return apontamentoSemPrecos({...await integrarTriagem(empresa,Number(r.id)),tem_foto:r.tem_foto});
 }finally{await a.pool.close();}
}

export async function historicoTriagem(empresa:number,q:any){const pagina=Math.max(0,Number(q.pagina)||0),tamanho=q.exportar==='1'?1000:25;return (await banco.query(`SELECT s.*,EXISTS(SELECT 1 FROM logistica_seminovos_fotos f WHERE f.apontamento_id=s.id) AS tem_foto,s.destino AS destino_dados,COALESCE(s.destino->>'filial',b.filial) AS filial,COALESCE(s.destino->>'codigo',b.codigo) AS barracao,COALESCE(s.destino->>'descricao',b.descricao) AS destino,COALESCE(s.destino->>'destinacao',b.destinacao) AS destinacao,u.nome AS operador,COUNT(*) OVER()::int AS total FROM logistica_seminovos s LEFT JOIN logistica_barracoes b ON b.empresa_id=s.empresa_id AND b.id=s.barracao_id JOIN usuarios u ON u.id=s.usuario_id WHERE s.empresa_id=$1 AND ($2='' OR s.epc=$2 OR s.numero_serie=$2 OR s.codigo_produto=$2) ORDER BY s.id DESC LIMIT ${tamanho} OFFSET $3`,[empresa,String(q.busca??'').trim(),pagina*tamanho] )).rows.map(apontamentoSemPrecos);}

export function normalizarEnderecoSeminovos(valor:string){
 return valor.trim().toUpperCase().replace(/[^A-Z0-9]/g,'');
}
export function validarEscolhaEnderecoSeminovos(exige:boolean,endereco:number|null,semLocalizacao:boolean){
 if(semLocalizacao&&endereco)throw new Error('Selecione um endereço ou marque Sem localização.');
 if(exige&&!endereco&&!semLocalizacao)throw new Error('Leia a localização de destino ou selecione Sem localização.');
}
export async function enderecosSeminovos(empresa:number,usuario:number,query:unknown){
 const q=z.object({
  barracao_id:z.coerce.number().int().positive(),
  busca:z.string().trim().max(180).default(''),
  pagina:z.coerce.number().int().min(0).max(100000).default(0),
  exato:z.enum(['0','1']).default('0'),
 }).parse(query);
 const opcoes=await opcoesSeminovos(empresa,usuario);
 const b=opcoes.barracoes.find(b=>Number(b.id)===q.barracao_id);
 if(!b)throw new Error('Barracão não autorizado.');
 const codigo=normalizarEnderecoSeminovos(q.busca);
 if(q.busca&&!codigo)throw new Error('Informe um código de localização válido.');
 if(q.exato==='1'&&!codigo)throw new Error('Leia o código de localização.');
 const completo=codigo.startsWith('B')?'F'+b.filial+codigo:codigo;
 return (await banco.query(`
  WITH escopo AS (
   SELECT id,localizacao,corredor,prateleira,andar,apartamento,lado,
    regexp_replace(upper(localizacao),'[^A-Z0-9]','','g') AS normalizada
   FROM logistica_enderecos_wms
   WHERE empresa_id=$1 AND filial=$2 AND barracao=$3 AND ativo
  ), candidatos AS (
   SELECT id,localizacao,corredor,prateleira,andar,apartamento,lado,
    (normalizada=$4 OR normalizada=$5) AS corresponde
   FROM escopo
   WHERE CASE WHEN $7::boolean THEN (normalizada=$4 OR normalizada=$5)
     ELSE $4='' OR normalizada LIKE '%'||$4||'%' END
  )
  SELECT *,COUNT(*) OVER()::int total FROM candidatos
  WHERE corresponde OR NOT EXISTS(SELECT 1 FROM candidatos WHERE corresponde)
  ORDER BY localizacao,id LIMIT 25 OFFSET $6;`,
 [empresa,b.filial,b.codigo,codigo,completo,q.pagina*25,q.exato==='1'])).rows;
}
