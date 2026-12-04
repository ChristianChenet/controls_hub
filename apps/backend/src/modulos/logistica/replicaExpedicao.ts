import {etapasComConferencia,etapasAlertaCancelamento} from './sinaisPedidoWorkflow.js';
import {estruturaDivergencias,nomesDivergencias} from './divergenciasEstoqueExpedicao.js';
import {sqlCardsTrocasECancelados} from './trocasExpedicao.js';
import {sqlEtiquetasCardExpedicao} from './statusIntegracoesExpedicao.js';
import type {PendenciaFrete} from './fretePendenteExpedicao.js';
import type {PoolClient} from 'pg';
import {banco} from '../../banco/conexao.js';

export const estruturaReplicaExpedicao = estruturaDivergencias+`
CREATE TABLE IF NOT EXISTS logistica_expedicao_sincronizacoes (
 empresa_id bigint NOT NULL, etapa text NOT NULL, versao text NOT NULL,
 finalizacao_inicial date, finalizacao_final date, atualizado_em timestamptz NOT NULL,
 PRIMARY KEY (empresa_id, etapa)
);
ALTER TABLE logistica_expedicao_sincronizacoes ADD COLUMN IF NOT EXISTS totais jsonb;
ALTER TABLE logistica_expedicao_sincronizacoes ADD COLUMN IF NOT EXISTS ultima_tentativa_em timestamptz;
ALTER TABLE logistica_expedicao_sincronizacoes ADD COLUMN IF NOT EXISTS invalidado_em timestamptz;
ALTER TABLE logistica_expedicao_sincronizacoes ADD COLUMN IF NOT EXISTS historico_reconciliado_em timestamptz;
CREATE TABLE IF NOT EXISTS logistica_expedicao_cards (
 empresa_id bigint NOT NULL, etapa text NOT NULL, id text NOT NULL,
 pedido bigint NOT NULL, lote bigint, dados jsonb NOT NULL,
 dados_atualizados_em timestamptz NOT NULL,
 PRIMARY KEY (empresa_id, etapa, id)
);
ALTER TABLE logistica_expedicao_cards ADD COLUMN IF NOT EXISTS ordem integer;
CREATE INDEX IF NOT EXISTS logistica_expedicao_cards_ordem_idx
 ON logistica_expedicao_cards (empresa_id, etapa, ordem);
CREATE INDEX IF NOT EXISTS logistica_expedicao_cards_pedido_idx
 ON logistica_expedicao_cards (empresa_id, etapa, pedido, lote);
CREATE TABLE IF NOT EXISTS logistica_expedicao_detalhes (
 empresa_id bigint NOT NULL, chave text NOT NULL, versao text NOT NULL,
 dados json NOT NULL, atualizado_em timestamptz NOT NULL,
 PRIMARY KEY (empresa_id, chave)
);
DO $mig$
BEGIN
 IF EXISTS(SELECT 1 FROM pg_attribute
  WHERE attrelid='logistica_expedicao_detalhes'::regclass AND attname='dados' AND atttypid='jsonb'::regtype) THEN
  ALTER TABLE logistica_expedicao_detalhes ALTER COLUMN dados TYPE json USING dados::json;
 END IF;
END
$mig$;
`;

export async function gravarReplicaExpedicao(
 empresa: number, etapa: string, versao: string, inicio: string|null, fim: string|null,
 resultado: {linhas: Record<string,any>[];total:number;valor:number;quantidade:number;cubagem:number;itens_sem_cubagem:number},
 pedidos: readonly number[]|null=null,
 transacao:PoolClient|null=null,
 renovarFinalizacao=false,
){
 const {linhas,total,valor,quantidade,cubagem,itens_sem_cubagem}=resultado;
 const totais={etapa,total,valor,quantidade,cubagem,itens_sem_cubagem};

 const selecionados=pedidos?new Set(pedidos):null;
 if(selecionados&&(!selecionados.size||selecionados.size>100||[...selecionados].some(p=>!Number.isSafeInteger(p)||p<=0)||
   linhas.some(linha=>!selecionados.has(Number(linha.pedido))))){
  throw new Error('A atualização incremental retornou um pedido fora do escopo.');
 }
 if(linhas.length!==total||new Set(linhas.map(linha=>linha.id)).size!==total||
    linhas.some(linha=>!linha.id||!Number.isSafeInteger(Number(linha.pedido)))){
  throw new Error('A sincronização do Workflow retornou uma carga incompleta.');
 }
 const cliente=transacao??await banco.connect();
 try{
  if(!transacao)await cliente.query('BEGIN');
  await cliente.query("SET LOCAL lock_timeout = '2s'");
  await cliente.query("SET LOCAL statement_timeout = '30s'");
  const {rows:[trava]}=await cliente.query(
   'SELECT pg_try_advisory_xact_lock(hashtextextended($1,0)) AS obtida',
   [JSON.stringify(['gravar-replica-expedicao',empresa,etapa])],
  );
  if(!trava?.obtida)throw new Error('Uma carga do Workflow já está em gravação.');
  if(inicio&&inicio>'2025-01-01'&&!renovarFinalizacao&&!pedidos){
   const {rowCount}=await cliente.query(`
    SELECT 1 FROM logistica_expedicao_sincronizacoes
    WHERE empresa_id=$1 AND etapa=$2 AND versao=$3 AND finalizacao_inicial='2025-01-01'
   `,[empresa,etapa,versao]);
   if(rowCount)throw new Error('A carga recente precisa preservar o histórico da etapa.');
  }
  if(renovarFinalizacao&&(!inicio||!fim||linhas.some(linha=>{
   const evento=linha.entrou_em;
   const data=(evento instanceof Date?evento.toISOString():String(evento??'')).slice(0,10);
   return data<inicio||data>fim;
  })))throw new Error('A carga retornou uma finalização fora do período.');
  if(pedidos||renovarFinalizacao){
   const {rowCount}=await cliente.query(`
    SELECT 1 FROM logistica_expedicao_sincronizacoes
    WHERE empresa_id=$1 AND etapa=$2 AND versao=$3 AND totais IS NOT NULL
     AND (CASE WHEN $6::boolean THEN finalizacao_inicial='2025-01-01' AND finalizacao_final >= $4::date
      ELSE finalizacao_inicial IS NOT DISTINCT FROM $4::date AND finalizacao_final IS NOT DISTINCT FROM $5::date END)
   `,[empresa,etapa,versao,inicio,fim,renovarFinalizacao]);
   if(!rowCount)throw new Error('A atualização incremental precisa de uma carga inicial completa da etapa.');
  }
  await cliente.query('CREATE TEMP TABLE replica_exp_lote (id text PRIMARY KEY,pedido bigint NOT NULL,lote bigint,dados jsonb NOT NULL,ordem integer NOT NULL) ON COMMIT DROP');
  for(let posicao=0;posicao<linhas.length;posicao+=500){
   const lote=linhas.slice(posicao,posicao+500).map(linha=>{
    const {total,valor_total_etapa,quantidade_total_etapa,cubagem_total_etapa,itens_sem_cubagem_total,...dados}=linha;
    // These are read by full fiscal key when the detail opens. Keep the card
    // snapshot small; calculated percentages and totals remain available locally.
    if(dados.servico){
     for(const campo of ['notas_materiais','observacao_nota','observacao_interna_nota','descricao_completa'])delete dados[campo];
    }
    return dados;
   });
   await cliente.query(`
    INSERT INTO replica_exp_lote
    SELECT r->>'id',(r->>'pedido')::bigint,NULLIF(r->>'lote','')::bigint,r,($2+n)::int
    FROM jsonb_array_elements($1::jsonb) WITH ORDINALITY AS lista(r,n)
   `,[JSON.stringify(lote),posicao]);
  }
  await cliente.query(`
   INSERT INTO logistica_expedicao_cards AS atual (empresa_id,etapa,id,pedido,lote,dados,dados_atualizados_em,ordem)
   SELECT $1,$2,R.id,R.pedido,R.lote,R.dados||CASE WHEN $2=ANY(ARRAY[${etapasComConferencia.map(e=>"'"+e+"'").join(',')}]::text[]) THEN jsonb_build_object('conferencia_completa',COALESCE(D.dados->'conferencia_completa','false'::jsonb),'ultima_conferencia_em',D.dados->'ultima_conferencia_em') ELSE '{}'::jsonb END,transaction_timestamp(),R.ordem FROM replica_exp_lote R LEFT JOIN logistica_expedicao_conferencias_cards D ON D.empresa_id=$1 AND D.pedido_sequencial=(R.dados->>'pedido_sequencial')::bigint AND D.lote=R.lote
   ON CONFLICT (empresa_id,etapa,id) DO UPDATE
    SET pedido=excluded.pedido,lote=excluded.lote,dados=excluded.dados,
        ordem=excluded.ordem,
        dados_atualizados_em=CASE WHEN atual.dados IS DISTINCT FROM excluded.dados
          THEN excluded.dados_atualizados_em ELSE atual.dados_atualizados_em END
    WHERE atual.dados IS DISTINCT FROM excluded.dados OR atual.ordem IS DISTINCT FROM excluded.ordem
  `,[empresa,etapa]);
  await cliente.query(`
   DELETE FROM logistica_expedicao_cards AS atual WHERE empresa_id=$1 AND etapa=$2
   AND ($3::bigint[] IS NULL OR atual.pedido=ANY($3))
   AND (NOT $4::boolean OR left(atual.dados->>'entrou_em',10) BETWEEN $5::text AND $6::text)
   AND NOT EXISTS (SELECT 1 FROM replica_exp_lote novo WHERE novo.id=atual.id)
  `,[empresa,etapa,pedidos,renovarFinalizacao,inicio,fim]);
  if(pedidos||renovarFinalizacao){
   await atualizarTotaisAposPedidos(cliente,empresa,etapa);
   if(renovarFinalizacao)await cliente.query(`
    UPDATE logistica_expedicao_sincronizacoes
    SET finalizacao_final=GREATEST(finalizacao_final,$3::date),atualizado_em=transaction_timestamp()
    WHERE empresa_id=$1 AND etapa=$2
   `,[empresa,etapa,fim]);
   if(transacao)await cliente.query('DROP TABLE replica_exp_lote');
   else await cliente.query('COMMIT');
   return;
  }
  await cliente.query(`
   INSERT INTO logistica_expedicao_sincronizacoes
    (empresa_id,etapa,versao,finalizacao_inicial,finalizacao_final,atualizado_em,totais,historico_reconciliado_em)
   VALUES ($1,$2,$3,$4,$5,transaction_timestamp(),$6,CASE WHEN $4::date='2025-01-01' THEN transaction_timestamp() END)
   ON CONFLICT (empresa_id,etapa) DO UPDATE SET versao=excluded.versao,
    finalizacao_inicial=excluded.finalizacao_inicial,finalizacao_final=excluded.finalizacao_final,
    atualizado_em=excluded.atualizado_em,totais=excluded.totais,
    historico_reconciliado_em=excluded.historico_reconciliado_em
  `,[empresa,etapa,versao,inicio,fim,JSON.stringify(totais)]);
  if(transacao)await cliente.query('DROP TABLE replica_exp_lote');
  else await cliente.query('COMMIT');
 }catch(erro){
  if(!transacao)await cliente.query('ROLLBACK');
  throw erro;
 }finally{
  if(!transacao)cliente.release();
 }
}

async function atualizarTotaisAposPedidos(cliente:PoolClient,empresa:number,etapa:string){
 const desempate=['AGUARDANDO_NFSE','NFSE_EMITIDA','AGUARDANDO_RETORNO','AGUARDANDO_CANCELAMENTO_DEVOLUCAO','DEVOLUCAO','AGUARDANDO_SEPARACAO','EM_SEPARACAO'].includes(etapa)
  ?"(dados->>'pedido_sequencial')::bigint,lote NULLS FIRST,dados->>'documento_servico',id"
  :"pedido,lote NULLS FIRST,(dados->>'pedido_sequencial')::bigint,id";
 await cliente.query(`
  WITH nova_ordem AS (
   SELECT id,row_number() OVER(ORDER BY dados->>'entrou_em' NULLS FIRST,${desempate})::int AS ordem
   FROM logistica_expedicao_cards WHERE empresa_id=$1 AND etapa=$2
  )
  UPDATE logistica_expedicao_cards C SET ordem=N.ordem FROM nova_ordem N
  WHERE C.empresa_id=$1 AND C.etapa=$2 AND C.id=N.id AND C.ordem IS DISTINCT FROM N.ordem
 `,[empresa,etapa]);
 await cliente.query(`
  UPDATE logistica_expedicao_sincronizacoes S SET totais=(
   SELECT jsonb_build_object('etapa',$2::text,'total',count(*),
    'valor',COALESCE(sum((dados->>'valor')::numeric),0),
    'quantidade',COALESCE(sum((dados->>'quantidade')::numeric),0),
    'cubagem',COALESCE(sum((dados->>'cubagem')::numeric),0),
    'itens_sem_cubagem',COALESCE(sum((dados->>'itens_sem_cubagem')::numeric),0))
   FROM logistica_expedicao_cards WHERE empresa_id=$1 AND etapa=$2
  )
  WHERE S.empresa_id=$1 AND S.etapa=$2
 `,[empresa,etapa]);
}

export async function lerReplicaExpedicao(
 empresa:number, etapa:string, versao:string, inicio:string|null, fim:string|null, pagina:number,
){
 const comeco=Date.now();
 const {rows:[resultado]}=await banco.query(`
  SELECT S.totais,S.atualizado_em,
   COALESCE((SELECT jsonb_agg(dados || jsonb_build_object('dados_atualizados_em',dados_atualizados_em) ORDER BY ordem)
    FROM (SELECT dados,dados_atualizados_em,ordem FROM logistica_expedicao_cards
     WHERE empresa_id=S.empresa_id AND etapa=S.etapa ORDER BY ordem LIMIT 20 OFFSET $6) C),'[]') AS linhas
  FROM logistica_expedicao_sincronizacoes S
  WHERE S.empresa_id=$1 AND S.etapa=$2 AND S.versao=$3
   AND S.finalizacao_inicial IS NOT DISTINCT FROM $4::date
   AND S.finalizacao_final IS NOT DISTINCT FROM $5::date
   AND S.totais IS NOT NULL
   AND S.atualizado_em > now()-CASE WHEN S.etapa='SEPARADO' THEN interval '90 minutes' ELSE interval '45 minutes' END
   AND (S.invalidado_em IS NULL OR S.invalidado_em<S.atualizado_em)
 `,[empresa,etapa,versao,inicio,fim,pagina*20]);
 return resultado?{...resultado.totais,linhas:resultado.linhas,atualizado_em:resultado.atualizado_em,consulta_ms:Date.now()-comeco}:null;
}

const ordenacoes={
 DATA_ASC:"dados->>'entrou_em' ASC NULLS FIRST",DATA_DESC:"dados->>'entrou_em' DESC NULLS LAST",
 PEDIDO_ASC:'pedido ASC',PEDIDO_DESC:'pedido DESC',
 VALOR_ASC:"(dados->>'valor')::numeric ASC NULLS FIRST",VALOR_DESC:"(dados->>'valor')::numeric DESC NULLS LAST",
} as const;
const ordenarEtiqueta={
 separacao:"(dados->>'parcial')::boolean DESC NULLS LAST",
 servico:"(dados->>'obra_encerrada')::boolean DESC NULLS LAST,(dados->>'parcial')::int DESC NULLS LAST",
 devolucao:"dados->>'etiqueta' ASC NULLS FIRST",
 normal:"COALESCE(NULLIF(CONCAT(CASE WHEN (dados->>'quantidade_devolvida')::numeric>0 THEN 'DEVOLVIDO|' END,CASE WHEN (dados->>'parcial')::boolean THEN 'ENT. PARCIAL|' END,COALESCE(dados->>'etiquetas_texto',dados->>'etiqueta')),''),'~')",
} as const;

const normalizarBusca=(valor?:string)=>(valor??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();

export async function lerPedidosReplicaExpedicao(
 empresa:number, etapa:string, versao:string, inicio:string|null, fim:string|null,
 filtro:{conferencia_inicial?:string|null;conferencia_final?:string|null;limite_expedicao_inicial?:string|null;limite_expedicao_final?:string|null;pedido:number|null;lote:number|null;pagina:number;departamento:number|null;filial:number|null;departamentos:string;filiais:string;transportadoras:string;ordenacao:keyof typeof ordenacoes;priorizar_etiqueta:string;valor_minimo:number|null;valor_maximo:number|null;etiquetas:string;data_inicial:string|null;data_final:string|null;entrada_inicial:string|null;entrada_final:string|null;intelipost_etiquetas?:string;anymarket_etiquetas?:string;etiquetas_card?:string;vinculosEtiquetas?:Record<string,any>[];tipo_pedido?:string;cliente_busca?:string;vendedor_busca?:string;codigo_marketplace?:string;pedido_busca?:string;pedido_observacao?:string;nao_etapas?:string;divergencias_estoque?:string},
 transferencias:number[]|null=null,
 fretePendente?:PendenciaFrete[],
 limite=20,
){
 const grupo=['AGUARDANDO_SEPARACAO','EM_SEPARACAO'].includes(etapa)?'separacao':
  ['AGUARDANDO_NFSE','NFSE_EMITIDA'].includes(etapa)?'servico':
  ['AGUARDANDO_RETORNO','AGUARDANDO_CANCELAMENTO_DEVOLUCAO','DEVOLUCAO'].includes(etapa)?'devolucao':'normal';
 const ordemBase=ordenacoes[filtro.ordenacao];
 const ordem=(filtro.priorizar_etiqueta==='1'?ordenarEtiqueta[grupo]+','+ordemBase:ordemBase)+",dados->>'id'";
 const comeco=Date.now();
 const {rows:[resultado]}=await banco.query(`
  WITH ${sqlCardsTrocasECancelados.replace('($6::bigint IS NULL OR $28::boolean OR',"($6::bigint IS NULL OR $28::boolean OR $27::text<>'' OR")}, sincronizacao AS (
   SELECT atualizado_em,(atualizado_em<now()-interval '15 minutes' OR invalidado_em>=atualizado_em) AS desatualizado FROM logistica_expedicao_sincronizacoes
   WHERE empresa_id=$1 AND etapa=$2 AND versao=$3 AND totais IS NOT NULL
    AND (($24::text='' AND $25::text='' AND $26::text='' AND NOT $28::boolean AND $29::text='AMBOS')
     OR EXISTS(SELECT 1 FROM logistica_expedicao_busca_controle WHERE empresa_id=$1))
    AND (($36::text IS NULL AND $37::text IS NULL) OR EXISTS(SELECT 1 FROM logistica_expedicao_busca_controle WHERE empresa_id=$1))
    AND ($30::text='' OR EXISTS(SELECT 1 FROM logistica_expedicao_passagens_controle WHERE empresa_id=$1))
    AND (($4::date IS NULL AND finalizacao_inicial IS NULL AND finalizacao_final IS NULL)
     OR ($4::date IS NOT NULL AND $5::date IS NOT NULL
      AND (finalizacao_inicial='2025-01-01' OR (finalizacao_inicial<=$19::date AND finalizacao_final>=$20::date))))
  ), registros AS MATERIALIZED (
   SELECT ordem,pedido,dados,dados_atualizados_em,(${sqlEtiquetasCardExpedicao('logistica_expedicao_cards')} || CASE WHEN $2=ANY(ARRAY[${etapasAlertaCancelamento.map(e=>"'"+e+"'").join(',')}]::text[]) AND EXISTS(SELECT 1 FROM logistica_expedicao_pedidos_busca B WHERE B.empresa_id=$1 AND B.pedido_sequencial=(logistica_expedicao_cards.dados->>'pedido_sequencial')::bigint AND B.dados->>'possivel_cancelamento'='true') THEN ARRAY['Possível Cancelamento']::text[] ELSE ARRAY[]::text[] END) AS etiquetas_card FROM cards_base AS logistica_expedicao_cards
   WHERE empresa_id=$1 AND etapa=$2 AND ($6::bigint IS NULL OR pedido=$6 OR $28::boolean OR $27::text<>'' OR EXISTS(SELECT 1 FROM busca B WHERE B.pedido_sequencial=(logistica_expedicao_cards.dados->>'pedido_sequencial')::bigint AND B.dados->'pedidos_origem' @> jsonb_build_array($6::bigint)))
    AND ($7::bigint IS NULL OR lote=$7)
    AND (($36::text IS NULL AND $37::text IS NULL) OR EXISTS (
     SELECT 1 FROM logistica_expedicao_pedidos_busca B
     WHERE B.empresa_id=logistica_expedicao_cards.empresa_id
      AND B.pedido_sequencial=(logistica_expedicao_cards.dados->>'pedido_sequencial')::bigint
      AND NULLIF(B.dados->>'data_limite_envio','') IS NOT NULL
      AND ($36::text IS NULL OR B.dados->>'data_limite_envio'>=$36)
      AND ($37::text IS NULL OR B.dados->>'data_limite_envio'<=$37)
    ))
    AND (($39::text IS NULL AND $40::text IS NULL) OR ($2=ANY(ARRAY[${etapasComConferencia.map(e=>"'"+e+"'").join(',')}]::text[])
      AND dados->>'conferencia_completa'='true' AND NULLIF(dados->>'ultima_conferencia_em','') IS NOT NULL
      AND ($39::text IS NULL OR left(dados->>'ultima_conferencia_em',10)>=$39)
      AND ($40::text IS NULL OR left(dados->>'ultima_conferencia_em',10)<=$40)))
    AND ($9::text IS NULL OR dados->>'departamento_id'=$9)
    AND ($10::text IS NULL OR dados->>'filial'=$10)
    AND ($11::text IS NULL OR dados->>'departamento_id'=ANY(string_to_array($11,',')))
    AND ($12::text IS NULL OR dados->>'filial'=ANY(string_to_array($12,',')))
    AND ($13::text IS NULL OR dados->>'transportadora_id'=ANY(string_to_array($13,',')))
    AND ($14::numeric IS NULL OR (dados->>'valor')::numeric >= $14)
    AND ($15::numeric IS NULL OR (dados->>'valor')::numeric <= $15)
    AND ($17::text IS NULL OR dados->>'data_pedido'>=$17)
    AND ($18::text IS NULL OR dados->>'data_pedido'<=$18)
    AND ($19::date IS NULL OR left(dados->>'entrou_em',10)>=$19::date::text)
    AND ($20::date IS NULL OR left(dados->>'entrou_em',10)<=$20::date::text)
    AND ($30::text='' OR (NOT $2=ANY(string_to_array($30,','))
     AND NOT ($2='DEVOLUCAO' AND 'AGUARDANDO_RETORNO'=ANY(string_to_array($30,',')))
     AND NOT EXISTS(
     SELECT 1 FROM logistica_expedicao_passagens_busca H
     WHERE H.empresa_id=logistica_expedicao_cards.empresa_id
      AND H.pedido_sequencial=(logistica_expedicao_cards.dados->>'pedido_sequencial')::bigint AND H.lote=logistica_expedicao_cards.lote
      AND H.etapa=ANY(string_to_array($30,','))
    )))
    AND ($24::text='' OR EXISTS(SELECT 1 FROM logistica_expedicao_pedidos_busca B
     WHERE B.empresa_id=logistica_expedicao_cards.empresa_id AND B.pedido_sequencial=(logistica_expedicao_cards.dados->>'pedido_sequencial')::bigint
     AND (B.dados->>'vendedor_codigo'=$24 OR strpos(translate(lower(B.dados->>'vendedor'),'áàâãäéèêëíìîïóòôõöúùûüçñ','aaaaaeeeeiiiiooooouuuucn'),$24)>0)))
    AND ($25::text='' OR EXISTS(SELECT 1 FROM logistica_expedicao_pedidos_busca B
     WHERE B.empresa_id=logistica_expedicao_cards.empresa_id AND B.pedido_sequencial=(logistica_expedicao_cards.dados->>'pedido_sequencial')::bigint
     AND (B.dados->>'cliente_codigo'=$25 OR strpos(translate(lower(B.dados->>'cliente'),'áàâãäéèêëíìîïóòôõöúùûüçñ','aaaaaeeeeiiiiooooouuuucn'),$25)>0)))
    AND ($26::text='' OR EXISTS(SELECT 1 FROM logistica_expedicao_pedidos_busca B,
      jsonb_array_elements_text(B.dados->'codigos_marketplace') M(codigo)
     WHERE B.empresa_id=logistica_expedicao_cards.empresa_id AND B.pedido_sequencial=(logistica_expedicao_cards.dados->>'pedido_sequencial')::bigint
      AND strpos(lower(M.codigo),$26)>0))
    AND (($27::text='' AND NOT $28::boolean) OR ($6::bigint IS NULL AND $27::text='') OR pedido=$6 OR EXISTS(SELECT 1 FROM busca B WHERE B.pedido_sequencial=(logistica_expedicao_cards.dados->>'pedido_sequencial')::bigint AND B.dados->'pedidos_origem' @> jsonb_build_array($6::bigint)) OR EXISTS(SELECT 1 FROM busca B,jsonb_array_elements_text(COALESCE(B.dados->'codigos_marketplace','[]'::jsonb)) M(codigo) WHERE B.pedido_sequencial=(logistica_expedicao_cards.dados->>'pedido_sequencial')::bigint AND lower(trim(M.codigo))=$27) OR ($28::boolean AND EXISTS(
     SELECT 1 FROM logistica_expedicao_pedidos_busca B WHERE B.empresa_id=logistica_expedicao_cards.empresa_id
      AND B.pedido_sequencial=(logistica_expedicao_cards.dados->>'pedido_sequencial')::bigint
      AND (strpos(translate(lower(B.dados->>'observacao'),'áàâãäéèêëíìîïóòôõöúùûüçñ','aaaaaeeeeiiiiooooouuuucn'),$27)>0
       OR strpos(translate(lower(B.dados->>'observacao_interna'),'áàâãäéèêëíìîïóòôõöúùûüçñ','aaaaaeeeeiiiiooooouuuucn'),$27)>0))))
    AND ($29::text='AMBOS' OR EXISTS(SELECT 1 FROM logistica_expedicao_pedidos_busca B
     WHERE B.empresa_id=logistica_expedicao_cards.empresa_id AND B.pedido_sequencial=(logistica_expedicao_cards.dados->>'pedido_sequencial')::bigint
      AND (B.dados->>'transferencia'='1')=($29='TRANSFERENCIAS')))
    AND ($21::integer[] IS NULL OR ((dados->>'pedido_sequencial')::integer=ANY($21))=$22::boolean)
    AND ($23::jsonb IS NULL OR EXISTS(
     SELECT 1 FROM jsonb_to_recordset($23::jsonb) AS F(pedido bigint,lote bigint)
     WHERE F.pedido=logistica_expedicao_cards.pedido
      AND F.lote=logistica_expedicao_cards.lote
    ))
    AND ($16::text IS NULL OR EXISTS (
     SELECT 1 FROM unnest(string_to_array($16,',')) tipo
     WHERE strpos(COALESCE(dados->>'etiquetas_texto',dados->>'etiqueta',''),'AGUARD. APROVAÇÃO '||tipo)>0
    ))
  ), filtrados AS MATERIALIZED (
   SELECT * FROM registros WHERE ($31::jsonb='[]'::jsonb OR etiquetas_card && ARRAY(SELECT jsonb_array_elements_text($31::jsonb)))
    AND ($33::jsonb='[]'::jsonb OR etiquetas_card && ARRAY(SELECT jsonb_array_elements_text($33::jsonb)))
    AND ($34::jsonb='[]'::jsonb OR etiquetas_card && ARRAY(SELECT jsonb_array_elements_text($34::jsonb)))
    AND ($35::jsonb='[]'::jsonb OR etiquetas_card && ARRAY(SELECT jsonb_array_elements_text($35::jsonb)))
  ), totais AS (
   SELECT count(*)::integer AS total,count(DISTINCT dados->>'pedido_sequencial')::integer AS pedidos,
    COALESCE(sum((dados->>'valor')::numeric),0) AS valor,
    COALESCE(sum((dados->>'quantidade')::numeric),0) AS quantidade,
    COALESCE(sum((dados->>'cubagem')::numeric),0) AS cubagem,
    COALESCE(sum((dados->>'itens_sem_cubagem')::numeric),0) AS itens_sem_cubagem
   FROM filtrados
  )
  SELECT S.atualizado_em,S.desatualizado,T.*,COALESCE((SELECT jsonb_agg(E ORDER BY E) FROM (SELECT DISTINCT unnest(etiquetas_card) E FROM registros) X),'[]'::jsonb) AS etiquetas_disponiveis,
   COALESCE((SELECT jsonb_agg(dados||jsonb_build_object('dados_atualizados_em',dados_atualizados_em) ORDER BY ${ordem},ordem)
     FROM (SELECT * FROM filtrados ORDER BY ${ordem},ordem LIMIT $38::int OFFSET $8) C),'[]') AS linhas
  FROM sincronizacao S CROSS JOIN totais T
 `,[empresa,etapa,versao,inicio,fim,filtro.pedido,filtro.lote,filtro.pagina*20,
  filtro.departamento,filtro.filial,filtro.departamentos||null,filtro.filiais||null,filtro.transportadoras||null,filtro.valor_minimo,filtro.valor_maximo,etapa==='EM_APROVACAO'?filtro.etiquetas||null:null,
  filtro.data_inicial,filtro.data_final,filtro.entrada_inicial,filtro.entrada_final,transferencias,filtro.tipo_pedido==='TRANSFERENCIAS',fretePendente?JSON.stringify(fretePendente):null,
  normalizarBusca(filtro.vendedor_busca),normalizarBusca(filtro.cliente_busca),normalizarBusca(filtro.codigo_marketplace),
  normalizarBusca(filtro.pedido_busca),filtro.pedido_observacao==='1',filtro.tipo_pedido??'AMBOS',filtro.nao_etapas??'',filtro.etiquetas_card??'[]',JSON.stringify(filtro.vinculosEtiquetas??[]),filtro.intelipost_etiquetas??'[]',filtro.anymarket_etiquetas??'[]',JSON.stringify((filtro.divergencias_estoque??'').split(',').map(c=>nomesDivergencias[c]).filter(Boolean)),filtro.limite_expedicao_inicial||null,filtro.limite_expedicao_final||null,Math.min(50000,Math.max(1,Math.floor(limite))),filtro.conferencia_inicial||null,filtro.conferencia_final||null]);
 if(!resultado)return null;
 return {etapa,replica_desatualizada:Boolean(resultado.desatualizado),linhas:resultado.linhas,etiquetas_disponiveis:resultado.etiquetas_disponiveis,total:Number(resultado.total),pedidos:Number(resultado.pedidos),valor:Number(resultado.valor),
  quantidade:Number(resultado.quantidade),cubagem:Number(resultado.cubagem),itens_sem_cubagem:Number(resultado.itens_sem_cubagem),
  atualizado_em:resultado.atualizado_em,consulta_ms:Date.now()-comeco};
}

export async function lerDetalheReplica(empresa:number,chave:string,versao:string){
 const {rows:[encontrado]}=await banco.query(`
  SELECT dados,atualizado_em FROM logistica_expedicao_detalhes
  WHERE empresa_id=$1 AND chave=$2 AND versao=$3 AND atualizado_em>now()-interval '2 minutes'
 `,[empresa,chave,versao]);
 return encontrado?{...encontrado.dados,dados_atualizados_em:encontrado.atualizado_em}:null;
}

export async function gravarDetalheReplica(empresa:number,chave:string,versao:string,dados:Record<string,any>){
 await banco.query(`
  INSERT INTO logistica_expedicao_detalhes VALUES ($1,$2,$3,$4::json,clock_timestamp())
  ON CONFLICT(empresa_id,chave) DO UPDATE SET versao=excluded.versao,
   dados=excluded.dados,atualizado_em=excluded.atualizado_em
 `,[empresa,chave,versao,JSON.stringify(dados)]);
}
