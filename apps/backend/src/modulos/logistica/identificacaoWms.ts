import {prepararTrocaEpc} from './trocaEpcIdentificacao.js';
import {exigirUsuarioDecis,validarUsuarioDecis} from './usuarioDecis.js';
import {buscarMovimentoIdentificacao} from './movimentacaoIdentificacao.js';
import {sincronizarEpcsEstoque} from './sincronizacaoEpcsEstoque.js';
import {validarVinculoServidor} from './configuracaoIdentificacao.js';
import type {FastifyInstance} from 'fastify';
import {tiposConjuntoSqlWms} from './modeloWms.js';
import {banco} from '../../banco/conexao.js';
import {abrirDecisIdentificacao,dadosVinculo,validarCodigosProduto,codigoDecis,gravarCodigosDecis,produtoDecis,ConflitoIdentificacao} from './identificacaoDecis.js';
import {produtosSemSerie,validarSerieProduto} from './excecoesSerie.js';

async function conferirSerieIdentificacao(empresa:number,a:Awaited<ReturnType<typeof abrirDecisIdentificacao>>,codigo:string,serie:string|null){
 const produto=await produtoDecis(a.pool,a.empresa,codigo);
 if(!produto)throw new ConflitoIdentificacao('Produto não localizado ou inativo no Decis.');
 const erro=validarSerieProduto(produto,serie,await produtosSemSerie(empresa,a));
 if(erro)throw new ConflitoIdentificacao(erro);
}
export async function integrarIdentificacao(empresa:number,id:number){const c=await banco.connect();let lock=false,a:Awaited<ReturnType<typeof abrirDecisIdentificacao>>|undefined;try{
 lock=(await c.query('SELECT pg_try_advisory_lock(hashtextextended($1,0)) AS ok',[`wms:identificacao:${empresa}:${id}`])).rows[0].ok;if(!lock)return {status:'PENDENTE',mensagem:'O vínculo já está sendo integrado.'};
 const s=(await c.query('SELECT * FROM logistica_identificacoes_wms WHERE empresa_id=$1 AND id=$2',[empresa,id])).rows[0];if(!s)throw new Error('Vínculo não localizado.');if(s.status==='INTEGRADO')return s;if(s.status==='CONFLITO')return s;
 await c.query('UPDATE logistica_identificacoes_wms SET tentativas=tentativas+1,alterado_em=NOW() WHERE empresa_id=$1 AND id=$2',[empresa,id]);
 try{
 try{const codigo=await exigirUsuarioDecis(empresa,Number(s.usuario_id));if(s.codigo_usuario_decis&&Number(s.codigo_usuario_decis)!==codigo)throw new Error('O código Decis do operador mudou após a leitura. Revise este vínculo antes de reenviar.');s.codigo_usuario_decis=codigo;await validarVinculoServidor(empresa,s);}catch(e){throw new ConflitoIdentificacao((e as Error).message);}
 a=await abrirDecisIdentificacao(empresa,{conexao_id:Number(s.conexao_id),empresa_decis:Number(s.empresa_decis)});
 const d=dadosVinculo.parse({...s,numero_serie:s.numero_serie??null});
 await conferirSerieIdentificacao(empresa,a,d.codigo_produto,d.numero_serie);
 const retorno=await gravarCodigosDecis(a.pool,a.empresa,d,Number(s.codigo_usuario_decis),{epcAnteriorConfirmado:[...(s.historico??[])].reverse().find((h:any)=>h.tipo==='TROCA_EPC_CONFIRMADA'&&h.epc_novo===s.epc)?.epc_anterior,removerTipo6Legado:Boolean(s.numero_serie&&s.retorno_decis?.inseridos?.some((i:any)=>i.tipo===6&&i.codigo===s.epc))});
 await c.query('BEGIN');
 const produtos=(await c.query(`SELECT id FROM produtos WHERE empresa_id=$1 AND codigo_erp_decis=$2 AND NOT excluido AND UPPER(COALESCE(tipo_produto,'')) NOT IN (${tiposConjuntoSqlWms}) ORDER BY id FOR UPDATE`,[empresa,s.codigo_produto])).rows;
 if(produtos.length>1)throw new ConflitoIdentificacao('Códigos confirmados no Decis, mas o SKU está duplicado no cadastro central. Regularize o produto no Hub e consulte a integração novamente.');
 let produto=produtos[0]?.id;if(!produto){produto=(await c.query(`INSERT INTO produtos(empresa_id,codigo_interno,codigo_erp_decis,nome_interno,descricao_interna,codigo_fabricante,ean_gtin,tipo_produto,status,origem,criado_por_usuario_id) VALUES($1,$2,$3,LEFT($4,180),$4,LEFT($5,80),$6,'PRODUTO_SIMPLES','RASCUNHO','DECIS_WMS',$7) ON CONFLICT(empresa_id,codigo_interno) DO NOTHING RETURNING id`,[empresa,`DECIS-ITEM-${s.empresa_decis}-${s.codigo_produto}`,s.codigo_produto,retorno.produto.descricao,retorno.produto.referencia,s.ean,s.usuario_id])).rows[0]?.id;if(!produto)throw new ConflitoIdentificacao('Códigos confirmados no Decis, mas o código interno do cadastro central precisa ser regularizado.');}
 else await c.query("UPDATE produtos SET ean_gtin=COALESCE(NULLIF(ean_gtin,''),$3),alterado_em=NOW(),alterado_por_usuario_id=$4 WHERE empresa_id=$1 AND id=$2",[empresa,produto,s.ean,s.usuario_id]);
 const atualizado=(await c.query("UPDATE logistica_identificacoes_wms SET codigo_usuario_decis=$7,status='INTEGRADO',produto_id=$3,descricao=$4,referencia=$5,retorno_decis=$6,integrado_em=NOW(),alterado_em=NOW(),erro=NULL WHERE empresa_id=$1 AND id=$2 RETURNING *",[empresa,id,produto,retorno.produto.descricao,retorno.produto.referencia,JSON.stringify(retorno),s.codigo_usuario_decis])).rows[0];await c.query('COMMIT');return atualizado;
 }catch(e){await c.query('ROLLBACK').catch(()=>{});const err=e as any,conflito=err instanceof ConflitoIdentificacao||[2601,2627,51000].includes(Number(err.number));const status=conflito?'CONFLITO':[207,208,229,547,515].includes(Number(err.number))?'ERRO':'PENDENTE';const mensagem=err instanceof ConflitoIdentificacao?err.message:status==='CONFLITO'?'Um dos códigos foi cadastrado por outro processo. Confira no Decis antes de continuar.':status==='ERRO'?'O Decis não permitiu cadastrar os códigos. Revise a permissão de inclusão e a estrutura da integração.':'Não foi possível confirmar a integração agora. O vínculo está salvo e será consultado novamente para evitar duplicidade.';
 return (await c.query("UPDATE logistica_identificacoes_wms SET status=$3,erro=$4,alterado_em=NOW(),proxima_tentativa=NOW()+make_interval(secs=>LEAST(1800,120*GREATEST(tentativas,1))) WHERE empresa_id=$1 AND id=$2 RETURNING *",[empresa,id,status,mensagem])).rows[0];}
 }finally{if(a)await a.pool.close().catch(()=>{});if(lock)await c.query('SELECT pg_advisory_unlock(hashtextextended($1,0))',[`wms:identificacao:${empresa}:${id}`]);c.release();}}
export async function salvarIdentificacao(empresa:number,usuario:number,body:unknown){
 const codigoUsuarioDecis=await exigirUsuarioDecis(empresa,usuario);const d=dadosVinculo.parse(body);if(d.numero_serie)d.numero_serie=d.numero_serie.toUpperCase();await validarVinculoServidor(empresa,d);const a=await abrirDecisIdentificacao(empresa);let s:any;
 try{
  await validarUsuarioDecis(a.pool,codigoUsuarioDecis);
  await conferirSerieIdentificacao(empresa,a,d.codigo_produto,d.numero_serie);
  const troca=await prepararTrocaEpc(empresa,usuario,a,d,codigoUsuarioDecis);
  if(troca?.confirmacao)return troca.confirmacao;
  if(troca?.registro){s=troca.registro;}else{
  const anterior=(await banco.query('SELECT * FROM logistica_identificacoes_wms WHERE empresa_id=$1 AND (chave=$2 OR (conexao_id=$3 AND empresa_decis=$4 AND epc=$5))',[empresa,d.chave,a.conexao,a.empresa,d.epc])).rows[0];
  if(anterior){
   const mesmoProduto=anterior.epc===d.epc&&anterior.codigo_produto===d.codigo_produto&&anterior.ean===d.ean;
   if(mesmoProduto&&!anterior.numero_serie&&d.numero_serie){
    const mov=await buscarMovimentoIdentificacao(a.pool,a.empresa,d.epc,null,d.codigo_produto);
    if(mov?.numero_serie&&mov.numero_serie.toUpperCase()!==d.numero_serie.toUpperCase())throw new ConflitoIdentificacao('A complementação da série precisa corresponder ao vínculo existente na movimentação do Decis.');
    await validarCodigosProduto(a.pool,a.empresa,d);
    const c=await banco.connect();try{await c.query('BEGIN');await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[`wms:identificacao:${empresa}:${anterior.id}`]);
     const atual=(await c.query('SELECT * FROM logistica_identificacoes_wms WHERE empresa_id=$1 AND id=$2 FOR UPDATE',[empresa,anterior.id])).rows[0];
     if(atual.numero_serie&&atual.numero_serie!==d.numero_serie)throw new ConflitoIdentificacao('O vínculo foi alterado por outro operador. Consulte o EPC novamente.');
     s=atual.numero_serie?atual:(await c.query("UPDATE logistica_identificacoes_wms SET numero_serie=$3,sem_serie=FALSE,status='PENDENTE',alterado_em=NOW(),historico=historico||$4::jsonb WHERE empresa_id=$1 AND id=$2 RETURNING *",[empresa,anterior.id,d.numero_serie,JSON.stringify([{tipo:'COMPLEMENTO_SERIE_DECIS',numero_serie_anterior:null,numero_serie:d.numero_serie,usuario_id:usuario,alterado_em:new Date().toISOString(),sequencia_movimento:mov?.sequencia}])])).rows[0];
     await c.query('COMMIT');
    }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
   }else{
    if(!mesmoProduto||anterior.numero_serie!==d.numero_serie)throw new ConflitoIdentificacao('EPC ou chave já utilizados em outro vínculo. Consulte a identificação existente.');
    s=anterior;if(s.status==='INTEGRADO'){const mov=await buscarMovimentoIdentificacao(a.pool,a.empresa,d.epc,d.numero_serie,d.codigo_produto);if((d.numero_serie&&(await codigoDecis(a.pool,a.empresa,d.numero_serie))[0]?.referencia_epc!==d.epc)||(mov&&(!mov.epc||d.numero_serie&&!mov.numero_serie)))s=(await banco.query("UPDATE logistica_identificacoes_wms SET status='PENDENTE',alterado_em=NOW() WHERE empresa_id=$1 AND id=$2 RETURNING *",[empresa,s.id])).rows[0];}
   }
  }else{
   const validacao=await validarCodigosProduto(a.pool,a.empresa,d);
   s=(await banco.query(`INSERT INTO logistica_identificacoes_wms(empresa_id,conexao_id,empresa_decis,chave,epc,numero_serie,sem_serie,ean,codigo_produto,descricao,referencia,usuario_id,codigo_usuario_decis) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) ON CONFLICT DO NOTHING RETURNING *`,[empresa,a.conexao,a.empresa,d.chave,d.epc,d.numero_serie,d.sem_serie,d.ean,d.codigo_produto,validacao.produto.descricao,validacao.produto.referencia,usuario,codigoUsuarioDecis])).rows[0];
   if(!s)throw new ConflitoIdentificacao('Outro vínculo já utiliza este EPC ou número de série. Consulte o histórico.');
  }
  }
 }finally{await a.pool.close();}
 const resultado=await integrarIdentificacao(empresa,Number(s.id));
 if(resultado.status==='INTEGRADO'&&d.numero_serie){
  try{await sincronizarEpcsEstoque(empresa,{codigo:d.codigo_produto,serie:d.numero_serie});}catch{/* The confirmed native link remains valid; the lightweight worker retries the stock view. */}
 }
 return resultado;
}
export async function historicoIdentificacoes(empresa:number,q:any){const pagina=Math.max(0,Math.min(100000,Number(q.pagina)||0)),tamanho=q.exportar==='1'?1000:25,termo=String(q.busca??'').trim().slice(0,180),params=[empresa,termo,'%'+termo.replace(/[\\%_]/g,'\\$&')+'%',pagina*tamanho];return (await banco.query(`WITH base AS(SELECT i.*,u.nome AS operador FROM logistica_identificacoes_wms i LEFT JOIN usuarios u ON u.id=i.usuario_id WHERE i.empresa_id=$1), candidatos AS(SELECT * FROM base WHERE $2='' OR CASE WHEN EXISTS(SELECT 1 FROM base x WHERE upper(x.epc)=upper($2) OR upper(x.numero_serie)=upper($2) OR upper(x.ean)=upper($2) OR x.codigo_produto=$2) THEN upper(epc)=upper($2) OR upper(numero_serie)=upper($2) OR upper(ean)=upper($2) OR codigo_produto=$2 ELSE epc ILIKE $3 OR numero_serie ILIKE $3 OR ean ILIKE $3 OR codigo_produto ILIKE $3 OR descricao ILIKE $3 OR referencia ILIKE $3 OR historico::text ILIKE $3 END) SELECT *,COUNT(*) OVER()::int AS total FROM candidatos ORDER BY id DESC LIMIT ${tamanho} OFFSET $4`,params)).rows;}
export async function reenviarIdentificacao(empresa:number,id:number){const s=(await banco.query('SELECT status FROM logistica_identificacoes_wms WHERE empresa_id=$1 AND id=$2',[empresa,id])).rows[0];if(!s)throw new Error('Vínculo não localizado.');if(['ERRO','CONFLITO'].includes(s.status))await banco.query("UPDATE logistica_identificacoes_wms SET status='PENDENTE',proxima_tentativa=NOW(),alterado_em=NOW() WHERE empresa_id=$1 AND id=$2 AND status IN ('ERRO','CONFLITO')",[empresa,id]);return integrarIdentificacao(empresa,id);}
export function iniciarFilaIdentificacao(app:FastifyInstance){let executando=false;const timer=setInterval(async()=>{if(executando)return;executando=true;try{const linhas=(await banco.query("SELECT empresa_id,id FROM logistica_identificacoes_wms WHERE status='PENDENTE' AND proxima_tentativa<=NOW() ORDER BY proxima_tentativa,id LIMIT 5")).rows;for(const l of linhas)await integrarIdentificacao(Number(l.empresa_id),Number(l.id));}catch{/* Connections are retried on the next interval; no credentials are logged. */}finally{executando=false;}},120000);timer.unref();app.addHook('onClose',async()=>clearInterval(timer));}
