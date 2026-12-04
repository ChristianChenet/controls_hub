import type {PoolClient} from 'pg';
import {banco} from '../../banco/conexao.js';
import {lerDecis} from './integracaoDecisWms.js';
import {tiposConjuntoSqlWms} from './modeloWms.js';

type Fonte=Awaited<ReturnType<typeof lerDecis>>;
export type RotinaWms='SALDOS'|'CADASTROS'|'CONCILIACAO';

async function mapaProdutos(c:PoolClient,empresa:number){
  await c.query(`CREATE TEMP TABLE wms_auto_mapa ON COMMIT DROP AS
    SELECT codigo_erp_decis AS codigo,MIN(id) AS produto_id,COUNT(*) AS registros
    FROM produtos WHERE empresa_id=$1 AND NOT excluido AND codigo_erp_decis ~ '^[0-9]{1,10}$'
    AND UPPER(COALESCE(tipo_produto,'')) NOT IN (${tiposConjuntoSqlWms}) GROUP BY codigo_erp_decis`,[empresa]);
  await c.query('CREATE UNIQUE INDEX ON wms_auto_mapa(codigo)');
}

export async function atualizarCadastros(c:PoolClient,empresa:number,usuario:number,empresaDecis:number,fonte:Fonte){
  await c.query('CREATE TEMP TABLE wms_auto_produtos(codigo TEXT PRIMARY KEY,descricao TEXT,ean TEXT,referencia TEXT) ON COMMIT DROP');
  await c.query(`INSERT INTO wms_auto_produtos SELECT * FROM jsonb_to_recordset($1::JSONB) AS x(codigo TEXT,descricao TEXT,ean TEXT,referencia TEXT)`,[JSON.stringify(fonte.produtos)]);
  const novos=await c.query(`INSERT INTO produtos(empresa_id,codigo_interno,codigo_erp_decis,nome_interno,descricao_interna,codigo_fabricante,ean_gtin,tipo_produto,status,origem,criado_por_usuario_id)
    SELECT $1,'DECIS-ITEM-'||$3::TEXT||'-'||x.codigo,x.codigo,LEFT(x.descricao,180),x.descricao,LEFT(x.referencia,80),x.ean,'PRODUTO_SIMPLES','RASCUNHO','DECIS_WMS',$2
    FROM wms_auto_produtos x WHERE NOT EXISTS(SELECT 1 FROM produtos p WHERE p.empresa_id=$1 AND NOT p.excluido AND p.codigo_erp_decis=x.codigo
      AND UPPER(COALESCE(p.tipo_produto,'')) NOT IN (${tiposConjuntoSqlWms}))
    ON CONFLICT(empresa_id,codigo_interno) DO NOTHING RETURNING id`,[empresa,usuario,empresaDecis]);
  await mapaProdutos(c,empresa);
  const atualizados=await c.query(`UPDATE produtos p SET nome_interno=LEFT(x.descricao,180),descricao_interna=x.descricao,
    ean_gtin=COALESCE(x.ean,p.ean_gtin),codigo_fabricante=COALESCE(LEFT(x.referencia,80),p.codigo_fabricante),alterado_em=NOW(),alterado_por_usuario_id=$2
    FROM wms_auto_produtos x JOIN wms_auto_mapa m ON m.codigo=x.codigo AND m.registros=1
    WHERE p.empresa_id=$1 AND p.id=m.produto_id AND
    (p.nome_interno,p.descricao_interna,p.ean_gtin,p.codigo_fabricante) IS DISTINCT FROM
    (LEFT(x.descricao,180),x.descricao,COALESCE(x.ean,p.ean_gtin),COALESCE(LEFT(x.referencia,80),p.codigo_fabricante)) RETURNING p.id`,[empresa,usuario]);
  const enderecos=await c.query(`INSERT INTO logistica_enderecos_wms AS e(empresa_id,filial,nome_filial,barracao,descricao_barracao,corredor,descricao_corredor,prateleira,descricao_prateleira,celula,lado,andar,apartamento,descricao_posicao,localizacao)
    SELECT $1,x.filial,x.nome_filial,x.barracao,x.descricao_barracao,x.corredor,x.descricao_corredor,x.prateleira,x.descricao_prateleira,x.celula,x.lado,x.andar,x.apartamento,x.descricao_posicao,x.localizacao
    FROM jsonb_to_recordset($2::JSONB) AS x(filial TEXT,nome_filial TEXT,barracao TEXT,descricao_barracao TEXT,corredor TEXT,descricao_corredor TEXT,prateleira TEXT,descricao_prateleira TEXT,celula TEXT,lado SMALLINT,andar SMALLINT,apartamento SMALLINT,descricao_posicao TEXT,localizacao TEXT)
    ON CONFLICT(empresa_id,localizacao) DO UPDATE SET nome_filial=EXCLUDED.nome_filial,descricao_barracao=EXCLUDED.descricao_barracao,
    descricao_corredor=EXCLUDED.descricao_corredor,descricao_prateleira=EXCLUDED.descricao_prateleira,descricao_posicao=EXCLUDED.descricao_posicao,alterado_em=NOW()
    WHERE (e.nome_filial,e.descricao_barracao,e.descricao_corredor,e.descricao_prateleira,e.descricao_posicao) IS DISTINCT FROM
    (EXCLUDED.nome_filial,EXCLUDED.descricao_barracao,EXCLUDED.descricao_corredor,EXCLUDED.descricao_prateleira,EXCLUDED.descricao_posicao) RETURNING id`,[empresa,JSON.stringify(fonte.enderecos)]);
  return {produtos_verificados:fonte.produtos.length,produtos_inseridos:novos.rowCount,produtos_atualizados:atualizados.rowCount,enderecos_atualizados:enderecos.rowCount,
    produtos_pendentes:fonte.resumo.produtos_pendentes,enderecos_pendentes:fonte.resumo.enderecos_pendentes};
}

async function atualizarSaldos(c:PoolClient,empresa:number,empresaDecis:number,fonte:Fonte,mapaCriado:boolean){
  const saldos=[...fonte.saldos,...fonte.negativos];
  if(!saldos.length&&(await c.query('SELECT id FROM logistica_estoque_wms WHERE empresa_id=$1 AND quantidade>0 LIMIT 1',[empresa])).rowCount){
    throw new Error('Fonte de saldos retornou vazia. Estoque existente preservado para verificacao.');
  }
  if(!mapaCriado)await mapaProdutos(c,empresa);
  await c.query('CREATE TEMP TABLE wms_auto_saldos(codigo TEXT,filial TEXT,quantidade NUMERIC(18,4),PRIMARY KEY(codigo,filial)) ON COMMIT DROP');
  await c.query(`INSERT INTO wms_auto_saldos SELECT * FROM jsonb_to_recordset($1::JSONB) AS x(codigo TEXT,filial TEXT,quantidade NUMERIC(18,4))`,[JSON.stringify(saldos)]);
  await c.query(`CREATE TEMP TABLE wms_auto_alvos ON COMMIT DROP AS
    WITH pares AS (
      SELECT m.produto_id,m.codigo,s.filial FROM wms_auto_saldos s JOIN wms_auto_mapa m ON m.codigo=s.codigo AND m.registros=1
      UNION SELECT s.produto_id,m.codigo,s.filial FROM logistica_estoque_wms s JOIN wms_auto_mapa m ON m.produto_id=s.produto_id AND m.registros=1 WHERE s.empresa_id=$1
      UNION SELECT d.produto_id,m.codigo,d.filial FROM logistica_saldos_decis_wms d JOIN wms_auto_mapa m ON m.produto_id=d.produto_id AND m.registros=1 WHERE d.empresa_id=$1 AND d.empresa_decis=$2
    ), local AS (
      SELECT s.produto_id,s.filial,SUM(s.quantidade) AS saldo,COUNT(*) FILTER(WHERE s.quantidade>0) AS unidades,
        COALESCE(BOOL_OR((s.quantidade>0 OR s.identificador_origem=('DECIS:'||$2::TEXT||':'||s.filial||':'||m.codigo||':FISICO')) AND (s.endereco_id IS NOT NULL OR s.epc IS NOT NULL OR s.numero_serie<>'')),FALSE) AS identificado,
        COUNT(*) FILTER(WHERE s.quantidade>0 AND s.endereco_id IS NOT NULL) AS localizacoes,
        COALESCE(BOOL_OR(s.quantidade>0 AND (s.origem<>'DECIS' OR s.identificador_origem<>('DECIS:'||$2::TEXT||':'||s.filial||':'||m.codigo||':FISICO'))),FALSE) AS outra_origem
      FROM logistica_estoque_wms s JOIN wms_auto_mapa m ON m.produto_id=s.produto_id AND m.registros=1 WHERE s.empresa_id=$1 GROUP BY s.produto_id,s.filial
    ) SELECT p.*,COALESCE(s.quantidade,0)::NUMERIC(18,4) AS alvo,COALESCE(l.saldo,0)::NUMERIC(18,4) AS atual,
      COALESCE(l.unidades,0) AS unidades,COALESCE(l.identificado,FALSE) AS identificado,COALESCE(l.outra_origem,FALSE) AS outra_origem,COALESCE(l.localizacoes,0) AS localizacoes,
      EXISTS(SELECT 1 FROM logistica_contagens_wms t WHERE t.empresa_id=$1 AND t.filial=p.filial AND t.status='ABERTO'
        AND (t.tipo='INVENTARIO' OR EXISTS(SELECT 1 FROM logistica_contagem_itens_wms i JOIN logistica_estoque_wms e ON e.id=i.estoque_id AND e.empresa_id=i.empresa_id WHERE i.sessao_id=t.id AND i.empresa_id=$1 AND e.produto_id=p.produto_id))) AS contando
    FROM pares p LEFT JOIN wms_auto_saldos s ON s.codigo=p.codigo AND s.filial=p.filial LEFT JOIN local l ON l.produto_id=p.produto_id AND l.filial=p.filial`,[empresa,empresaDecis]);
  const retratos=await c.query(`INSERT INTO logistica_saldos_decis_wms AS d(empresa_id,produto_id,empresa_decis,filial,saldo)
    SELECT $1,produto_id,$2,filial,alvo FROM wms_auto_alvos
    ON CONFLICT(empresa_id,produto_id,empresa_decis,filial) DO UPDATE SET saldo=EXCLUDED.saldo,consultado_em=NOW()
    WHERE d.saldo IS DISTINCT FROM EXCLUDED.saldo RETURNING produto_id`,[empresa,empresaDecis]);
  await c.query(`CREATE TEMP TABLE wms_auto_pendencias ON COMMIT DROP AS
    SELECT s.codigo,s.filial,CASE WHEN s.quantidade<0 THEN 'SALDO_NEGATIVO' WHEN m.registros>1 THEN 'CODIGO_ERP_AMBIGUO' ELSE 'CADASTRO_AUSENTE' END AS motivo,
      s.quantidade AS saldo_decis,NULL::NUMERIC(18,4) AS saldo_portal FROM wms_auto_saldos s LEFT JOIN wms_auto_mapa m ON m.codigo=s.codigo WHERE m.produto_id IS NULL OR m.registros<>1
    UNION ALL SELECT codigo,filial,CASE WHEN alvo<0 THEN 'SALDO_NEGATIVO' WHEN contando THEN 'CONTAGEM_ABERTA' WHEN outra_origem THEN 'ORIGEM_DIFERENTE' ELSE 'DIVERGENCIA_LOCALIZACAO' END,
      alvo,atual FROM wms_auto_alvos WHERE alvo<0 OR (alvo<>atual AND (contando OR identificado OR unidades>1 OR outra_origem))`);
  const permitidos=await c.query(`SELECT COUNT(*)::INT AS total FROM wms_auto_alvos WHERE alvo>=0 AND alvo<>atual AND NOT contando AND NOT identificado AND unidades<=1 AND NOT outra_origem`);
  const operacionais=await c.query(`INSERT INTO logistica_estoque_wms AS e(empresa_id,produto_id,filial,quantidade,origem,identificador_origem)
    SELECT $1,produto_id,filial,alvo,'DECIS','DECIS:'||$2::TEXT||':'||filial||':'||codigo||':FISICO' FROM wms_auto_alvos
    WHERE alvo>=0 AND alvo<>atual AND NOT contando AND NOT identificado AND unidades<=1 AND NOT outra_origem
    ON CONFLICT(empresa_id,origem,identificador_origem) DO UPDATE SET quantidade=EXCLUDED.quantidade,atualizado_em=NOW()
    WHERE e.produto_id=EXCLUDED.produto_id AND e.filial=EXCLUDED.filial AND e.endereco_id IS NULL AND e.epc IS NULL AND e.numero_serie='' RETURNING id`,[empresa,empresaDecis]);
  if(operacionais.rowCount!==permitidos.rows[0].total)throw new Error('Identificador de saldo inconsistente. Atualizacao revertida.');
  await c.query(`INSERT INTO logistica_pendencias_decis_wms AS p(empresa_id,empresa_decis,codigo_produto,filial,motivo,saldo_decis,saldo_portal)
    SELECT $1,$2,codigo,filial,motivo,saldo_decis,saldo_portal FROM wms_auto_pendencias
    ON CONFLICT(empresa_id,empresa_decis,codigo_produto,filial,motivo) DO UPDATE SET saldo_decis=EXCLUDED.saldo_decis,saldo_portal=EXCLUDED.saldo_portal,ativo=TRUE,alterado_em=NOW()
    WHERE NOT p.ativo OR (p.saldo_decis,p.saldo_portal) IS DISTINCT FROM (EXCLUDED.saldo_decis,EXCLUDED.saldo_portal)`,[empresa,empresaDecis]);
  await c.query(`UPDATE logistica_pendencias_decis_wms p SET ativo=FALSE,alterado_em=NOW() WHERE p.empresa_id=$1 AND p.empresa_decis=$2 AND p.ativo
    AND NOT EXISTS(SELECT 1 FROM wms_auto_pendencias x WHERE x.codigo=p.codigo_produto AND x.filial=p.filial AND x.motivo=p.motivo)`,[empresa,empresaDecis]);
  const pendencias=(await c.query('SELECT motivo,COUNT(*)::INT AS quantidade FROM wms_auto_pendencias GROUP BY motivo ORDER BY motivo')).rows;
  return {saldos_lidos:saldos.length,retratos_alterados:retratos.rowCount,saldos_atualizados:operacionais.rowCount,
    localizacoes_preservadas:Number((await c.query('SELECT COALESCE(SUM(localizacoes),0) AS total FROM wms_auto_alvos')).rows[0].total),
    pendencias_qtd:pendencias.reduce((n,p)=>n+p.quantidade,0),pendencias_por_motivo:pendencias,
    amostra_pendencias:(await c.query('SELECT codigo,filial,motivo FROM wms_auto_pendencias ORDER BY codigo,filial LIMIT 20')).rows};
}

export async function executarJobWms(empresa:number,rotina:RotinaWms){
  const c=await banco.connect();const chave=`wms:jobs:${empresa}`;let bloqueado=false,id:string|undefined;
  try{
    const cfg=(await c.query('SELECT * FROM logistica_jobs_wms WHERE empresa_id=$1 AND rotina=$2 AND ativo',[empresa,rotina])).rows[0];
    if(!cfg)return {status:'DESATIVADO',rotina};
    bloqueado=(await c.query('SELECT pg_try_advisory_lock(hashtextextended($1,0)) AS ok',[chave])).rows[0].ok;
    if(!bloqueado)return {status:'IGNORADO',rotina,motivo:'Outra sincronizacao da empresa esta em andamento.'};
    await c.query(`UPDATE logistica_jobs_execucoes_wms SET status='INTERROMPIDO',fim=NOW(),erro='Processo anterior foi interrompido.' WHERE empresa_id=$1 AND status='EXECUTANDO'`,[empresa]);
    await c.query(`UPDATE logistica_jobs_wms SET ultimo_status='INTERROMPIDO',ultimo_fim=NOW(),ultimo_erro='Processo anterior foi interrompido.' WHERE empresa_id=$1 AND ultimo_status='EXECUTANDO'`,[empresa]);
    id=(await c.query('INSERT INTO logistica_jobs_execucoes_wms(empresa_id,rotina) VALUES($1,$2) RETURNING id',[empresa,rotina])).rows[0].id;
    await c.query(`UPDATE logistica_jobs_wms SET ultimo_inicio=NOW(),ultimo_status='EXECUTANDO',ultimo_erro=NULL WHERE empresa_id=$1 AND rotina=$2`,[empresa,rotina]);
    const fonte=await lerDecis(empresa,Number(cfg.conexao_id),Number(cfg.empresa_decis),undefined,undefined,rotina==='SALDOS'?'saldos':rotina==='CADASTROS'?'cadastros':'completo');
    await c.query('BEGIN');await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[`wms:${empresa}`]);
    const cadastro=rotina!=='SALDOS'?await atualizarCadastros(c,empresa,Number(cfg.usuario_id),Number(cfg.empresa_decis),fonte):{};
    const saldo=rotina!=='CADASTROS'?await atualizarSaldos(c,empresa,Number(cfg.empresa_decis),fonte,rotina!=='SALDOS'):{};
    const resumo={rotina,origem:'AGENDADO',...cadastro,...saldo};
    const pendentes=('pendencias_qtd' in saldo?Number(saldo.pendencias_qtd):0)+(fonte.resumo.produtos_pendentes?.length??0)+(rotina!=='SALDOS'?fonte.resumo.enderecos_pendentes:0);
    const status=pendentes?'SUCESSO_COM_PENDENCIAS':'SUCESSO';
    await c.query('UPDATE logistica_jobs_execucoes_wms SET fim=NOW(),status=$2,resumo=$3::JSONB WHERE id=$1',[id,status,JSON.stringify(resumo)]);
    await c.query(`UPDATE logistica_jobs_wms SET ultimo_fim=NOW(),ultimo_status=$3,ultimo_resumo=$4::JSONB,ultimo_erro=NULL,falhas_consecutivas=0 WHERE empresa_id=$1 AND rotina=$2`,[empresa,rotina,status,JSON.stringify(resumo)]);
    await c.query('INSERT INTO logistica_sincronizacoes_wms(empresa_id,usuario_id,escopo,resumo) VALUES($1,$2,$3,$4::JSONB)',[empresa,cfg.usuario_id,`AUTO_${rotina}`,JSON.stringify(resumo)]);
    await c.query('COMMIT');return {status,...resumo};
  }catch(e){
    await c.query('ROLLBACK');const erro=e instanceof Error?e.message:'Falha na sincronizacao.';
    if(id)await c.query(`UPDATE logistica_jobs_execucoes_wms SET fim=NOW(),status='ERRO',erro=$2 WHERE id=$1`,[id,erro.slice(0,2000)]);
    if(bloqueado)await c.query(`UPDATE logistica_jobs_wms SET ultimo_fim=NOW(),ultimo_status='ERRO',ultimo_erro=$3,falhas_consecutivas=falhas_consecutivas+1 WHERE empresa_id=$1 AND rotina=$2`,[empresa,rotina,erro.slice(0,2000)]);
    return {status:'ERRO',rotina,erro};
  }finally{if(bloqueado)await c.query('SELECT pg_advisory_unlock(hashtextextended($1,0))',[chave]);c.release();}
}

export async function consultarAgendamentosWms(empresa:number){
  const agendamentos=(await banco.query('SELECT rotina,ativo,intervalo_minutos,ultimo_inicio,ultimo_fim,ultimo_status,ultimo_resumo,ultimo_erro,falhas_consecutivas FROM logistica_jobs_wms WHERE empresa_id=$1 ORDER BY intervalo_minutos',[empresa])).rows;
  const pendencias=(await banco.query('SELECT motivo,COUNT(*)::INT AS quantidade FROM logistica_pendencias_decis_wms WHERE empresa_id=$1 AND ativo GROUP BY motivo ORDER BY motivo',[empresa])).rows;
  return {agendamentos,pendencias};
}
