import sql from 'mssql';
import {banco} from '../../banco/conexao.js';
import {validarCodigosProduto,codigoDecis,ConflitoIdentificacao,type DadosVinculo, type abrirDecisIdentificacao} from './identificacaoDecis.js';

export async function prepararTrocaEpc(empresa:number,usuario:number,a:Awaited<ReturnType<typeof abrirDecisIdentificacao>>,d:DadosVinculo,usuarioDecis:number){
 if(!d.numero_serie)return null;
 const locais=(await banco.query('SELECT * FROM logistica_identificacoes_wms WHERE empresa_id=$1 AND conexao_id=$2 AND empresa_decis=$3 AND UPPER(numero_serie)=UPPER($4)',[empresa,a.conexao,a.empresa,d.numero_serie])).rows;
 if(locais.length>1)throw new ConflitoIdentificacao('A série possui mais de um vínculo no Hub. Revise o histórico.');
 const local=locais[0],serie=(await codigoDecis(a.pool,a.empresa,d.numero_serie))[0];
 if(local&&String(local.codigo_produto)!==d.codigo_produto||serie&&String(serie.codigo)!==d.codigo_produto)throw new ConflitoIdentificacao('Esta série pertence a outro produto.');
 const mov=(await a.pool.request().input('item',sql.Int,Number(d.codigo_produto)).input('serie',sql.VarChar(100),d.numero_serie).query(`SELECT DISTINCT TOP(3) NULLIF(LTRIM(RTRIM(EPC)),'') epc FROM dbo.CEMovimentacaoCelula WHERE Item=@item AND NumeroSerie=@serie AND FlagSituacao=1 AND NULLIF(LTRIM(RTRIM(EPC)),'') IS NOT NULL;`)).recordset;
 const anteriores=[...new Set([local?.epc,serie?.referencia_epc,...mov.map((m:any)=>m.epc)].filter(Boolean).map(v=>String(v).trim()))];
 if(anteriores.length>1)throw new ConflitoIdentificacao('O EPC da série difere entre o Hub e o Decis. Revise os vínculos antes de trocar.');
 const anterior=anteriores[0];if(!anterior||anterior===d.epc)return null;
 if(d.epc_anterior_confirmado!==anterior)return {confirmacao:{status:'CONFIRMAR_TROCA_EPC',epc_anterior:anterior,epc_novo:d.epc,numero_serie:d.numero_serie,codigo_produto:d.codigo_produto,mensagem:'Esta série já possui outro EPC. Confirme para substituir o vínculo e registrar a alteração no histórico.'}};
 const validacao=await validarCodigosProduto(a.pool,a.empresa,d,false,anterior);
 const c=await banco.connect();try{
  await c.query('BEGIN');
  if(local)await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[`wms:identificacao:${empresa}:${local.id}`]);
  const existentes=(await c.query('SELECT * FROM logistica_identificacoes_wms WHERE empresa_id=$1 AND conexao_id=$2 AND empresa_decis=$3 AND (UPPER(numero_serie)=UPPER($4) OR epc=$5 OR chave=$6) FOR UPDATE',[empresa,a.conexao,a.empresa,d.numero_serie,d.epc,d.chave])).rows;
  if(existentes.some(r=>!local||String(r.id)!==String(local.id)))throw new ConflitoIdentificacao('O novo EPC ou a série foram vinculados por outro operador. Consulte novamente.');
  if(local&&(existentes.length!==1||existentes[0].epc!==anterior||existentes[0].status==='PENDENTE'))throw new ConflitoIdentificacao('O vínculo mudou ou está sendo integrado. Consulte novamente antes de trocar.');
  const nome=(await c.query('SELECT nome FROM usuarios WHERE id=$1',[usuario])).rows[0]?.nome;
  const evento={tipo:'TROCA_EPC_CONFIRMADA',epc_anterior:anterior,epc_novo:d.epc,numero_serie:d.numero_serie,codigo_produto:d.codigo_produto,usuario_id:usuario,usuario_nome:nome,codigo_usuario_decis:usuarioDecis,vinculo_anterior:local?{usuario_id:local.usuario_id,criado_em:local.criado_em,integrado_em:local.integrado_em}:null,alterado_em:new Date().toISOString()};
  let registro:any;
  if(local)registro=(await c.query(`UPDATE logistica_identificacoes_wms SET epc=$3,numero_serie=UPPER(numero_serie),chave=$4,ean=$5,usuario_id=$6,codigo_usuario_decis=$7,descricao=$9,referencia=$10,status='PENDENTE',erro=NULL,tentativas=0,proxima_tentativa=NOW(),alterado_em=NOW(),historico=COALESCE(historico,'[]'::jsonb)||$8::jsonb WHERE empresa_id=$1 AND id=$2 RETURNING *`,[empresa,local.id,d.epc,d.chave,d.ean,usuario,usuarioDecis,JSON.stringify([evento]),validacao.produto.descricao,validacao.produto.referencia??null])).rows[0];
  else registro=(await c.query(`INSERT INTO logistica_identificacoes_wms(empresa_id,conexao_id,empresa_decis,chave,epc,numero_serie,sem_serie,ean,codigo_produto,usuario_id,codigo_usuario_decis,historico,descricao,referencia) VALUES($1,$2,$3,$4,$5,$6,FALSE,$7,$8,$9,$10,$11::jsonb,$12,$13) RETURNING *`,[empresa,a.conexao,a.empresa,d.chave,d.epc,d.numero_serie,d.ean,d.codigo_produto,usuario,usuarioDecis,JSON.stringify([evento]),validacao.produto.descricao,validacao.produto.referencia??null])).rows[0];
  await c.query(`INSERT INTO auditorias(empresa_id,usuario_id,modulo_codigo,tela_codigo,tipo_evento,tabela_afetada,registro_id,descricao,dados_novos) VALUES($1,$2,'LOGISTICA','LOGISTICA_WMS_IDENTIFICAR','ALTERACAO','logistica_identificacoes_wms',$3,$4,$5::jsonb)`,[empresa,usuario,registro.id,'Troca de EPC confirmada pelo operador; integração com Decis solicitada.',JSON.stringify(evento)]);
  await c.query('COMMIT');return {registro};
 }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
}
