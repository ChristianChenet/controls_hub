import {z} from 'zod';
import {randomUUID} from 'node:crypto';
import {banco} from '../../banco/conexao.js';
import {exigirFilialSaida} from './acessoFiliaisSaida.js';
import {consultarEntradaCompras} from './entradaCompras.js';
import {abrirDecisIdentificacao,codigoDecis} from './identificacaoDecis.js';
import {salvarIdentificacao} from './identificacaoWms.js';
import {obterRegrasIdentificacao} from './configuracaoIdentificacao.js';
import {validarSerieCompraDecis} from './validacaoSerieCompras.js';
const pedido=z.object({acao:z.enum(['CONSULTAR','CONFIRMAR']),coletor:z.string().uuid(),versao:z.number().int().nonnegative().optional(),epc_novo:z.string().trim().regex(/^\d+$/).max(100).optional(),epc_anterior:z.string().trim().regex(/^\d+$/).max(100).optional(),chave:z.string().uuid().optional()});

export async function trocarEpcEntradaCompra(empresa:number,usuario:number,id:number,body:unknown){
 const d=pedido.parse(body),c=await banco.connect();let transacao=false;
 try{
  // Só a confirmação explícita inicia uma escrita. Consultar o aviso não troca códigos.
  if(d.acao==='CONFIRMAR'){await c.query('BEGIN');transacao=true;}
  const r=(await c.query('SELECT * FROM logistica_entradas_compras WHERE empresa_id=$1 AND id=$2'+(transacao?' FOR UPDATE':''),[empresa,id])).rows[0];
  if(!r||r.status!=='EM_CONFERENCIA')throw new Error('A troca só está disponível em uma conferência de entrada aberta.');
  await exigirFilialSaida(empresa,usuario,Number(r.nota.destino_estoque??r.nota.filial_estoque??r.nota.filial));
  const s=await consultarEntradaCompras(empresa,id,d.coletor,usuario),l=s.leitura;
  if(s.etapa!=='EPC'||!l?.serie||!l.produto)throw new Error('Confirme o produto e o número de série antes de solicitar a troca de EPC.');
  if(d.acao==='CONFIRMAR'&&s.versao!==d.versao)throw new Error('A leitura mudou. Consulte novamente antes de confirmar a troca.');
  const serie=l.serie.trim().toUpperCase(),produto=s.produtos.find(p=>p.codigo===l.produto);
  if(!produto)throw new Error('O produto da série não consta nesta nota.');
  const usada=(await c.query(`SELECT 1 FROM logistica_entradas_compras_leituras l JOIN logistica_entradas_compras e ON e.id=l.entrada_id WHERE e.empresa_id=$1 AND e.conexao_id=$2 AND e.empresa_decis=$3 AND UPPER(TRIM(l.numero_serie))=$4 LIMIT 1`,[empresa,r.conexao_id,r.empresa_decis,serie])).rowCount;
  if(usada)throw new Error('Esta série já possui um volume conferido. Consulte o histórico para revisar a leitura antes de trocar o EPC.');
  const contexto={conexao_id:Number(r.conexao_id),empresa_decis:Number(r.empresa_decis)};
  const erroSerie=await validarSerieCompraDecis(empresa,contexto,produto.codigo,serie,produto.referencia,produto.descricao);if(erroSerie)throw new Error(erroSerie);
  const a=await abrirDecisIdentificacao(empresa,contexto);let anterior:string;
  try{
   const rows=await codigoDecis(a.pool,a.empresa,serie);
   if(rows.length!==1||Number(rows[0].tipo)!==3||Number(rows[0].codigo)!==produto.codigo)throw new Error('A série não possui um vínculo único neste produto do Decis.');
   anterior=String(rows[0].referencia_epc??'').trim().toUpperCase();if(!anterior)throw new Error('A série não possui EPC anterior para substituir. Continue a leitura normal.');
  }finally{await a.pool.close();}
  if(d.acao==='CONSULTAR')return {numero_serie:serie,codigo_produto:produto.codigo,descricao:produto.descricao,epc_anterior:anterior,versao:s.versao,chave:randomUUID(),epc_tamanho:(await obterRegrasIdentificacao(empresa)).regras.epc_tamanho};
  if(!d.epc_novo||!d.epc_anterior||!d.chave)throw new Error('Leia o novo EPC e confirme o vínculo anterior.');
  if(d.epc_novo===d.epc_anterior)throw new Error('O novo EPC precisa ser diferente do anterior.');
  if(anterior!==d.epc_anterior&&anterior!==d.epc_novo)throw new Error('O EPC anterior mudou. Consulte novamente antes de trocar.');
  // Reaproveita a integração que valida colisões, confirma o vínculo anterior e audita a troca.
  const resultado=await salvarIdentificacao(empresa,usuario,{epc:d.epc_novo,numero_serie:serie,sem_serie:false,ean:l.ean,codigo_produto:String(produto.codigo),epc_anterior_confirmado:d.epc_anterior,chave:d.chave});
  if(resultado.status==='CONFIRMAR_TROCA_EPC')throw new Error('O vínculo mudou. Consulte novamente e confira o EPC anterior.');
  const detalhe={numero_serie:serie,produto:produto.codigo,epc_anterior:d.epc_anterior,epc_novo:d.epc_novo,identificacao_id:resultado.id,chave:d.chave,status:resultado.status};
  const tipo=resultado.status==='INTEGRADO'?'TROCA_EPC_CONFIRMADA':'TROCA_EPC_PENDENTE';
  const existe=(await c.query('SELECT 1 FROM logistica_entradas_compras_eventos WHERE entrada_id=$1 AND evento=$2 AND detalhe LIKE $3 LIMIT 1',[id,tipo,'%'+d.chave+'%'])).rowCount;
  if(!existe)await c.query('INSERT INTO logistica_entradas_compras_eventos(entrada_id,usuario_id,evento,detalhe) VALUES($1,$2,$3,$4)',[id,usuario,tipo,JSON.stringify(detalhe)]);
  await c.query('UPDATE logistica_entradas_compras SET versao=versao+1,alterado_em=clock_timestamp() WHERE id=$1',[id]);
  await c.query('COMMIT');transacao=false;
  return {status:resultado.status,epc_novo:d.epc_novo,sessao:await consultarEntradaCompras(empresa,id,d.coletor,usuario),mensagem:resultado.status==='INTEGRADO'?'EPC substituído e registrado no histórico.':'A solicitação ficou salva e aguarda confirmação no Decis. Aguarde a integração antes de continuar com o novo EPC.'};
 }catch(e){if(transacao)await c.query('ROLLBACK');throw e;}finally{c.release();}
}
