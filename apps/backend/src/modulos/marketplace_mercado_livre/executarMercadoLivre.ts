import { banco } from '../../banco/conexao.js';
import { abrirDecisAmazon } from '../marketplace_amazon/decisAmazon.js';
import { jsonHistoricoAmazon } from '../marketplace_amazon/repositorioAmazon.js';
import { importarFinanceiroMercadoLivre } from './decisMercadoLivre.js';
import { atualizarCadastroMercadoLivre } from './cadastroMercadoLivre.js';
import { eventoMercadoLivre } from './repositorioMercadoLivre.js';

// O pedido é revalidado por empresa, vendedor e situação dentro da transação.
export function validarPedidoTesteMercadoLivre(pedido: number) {
  if(!Number.isSafeInteger(pedido) || pedido < 1) throw new Error('PEDIDO_INVALIDO');
}

export async function executarMercadoLivre(empresa: number, simular: boolean, pedidoDecis: number) {
  validarPedidoTesteMercadoLivre(pedidoDecis);
  if(empresa!==1)throw new Error('Empresa não autorizada');
  const controle=await banco.connect();
  let bloqueado=false;
  let pool:Awaited<ReturnType<typeof abrirDecisAmazon>>|undefined;
  let execucao:string|undefined;
  let id:string|undefined;
  try {
    // Mesmo lock empresarial do cadastro Amazon: evita consultas documentais concorrentes.
    bloqueado=(await controle.query('SELECT pg_try_advisory_lock(9996,$1) AS bloqueado',[empresa])).rows[0].bloqueado;
    if(!bloqueado)return {ocupado:true,resultados:[]};
    execucao=String((await controle.query('INSERT INTO marketplace_meli_execucoes(empresa_id,simulacao) VALUES($1,$2) RETURNING id',[empresa,simular])).rows[0].id);
    id=String((await controle.query(`INSERT INTO marketplace_meli_pedidos(empresa_id,empresa_decis,pedido_decis)
      VALUES($1,1,$2) ON CONFLICT(empresa_id,empresa_decis,pedido_decis) DO UPDATE SET atualizado_em=NOW()
      RETURNING id`,[empresa,pedidoDecis])).rows[0].id);
    await controle.query('UPDATE marketplace_meli_pedidos SET tentativas=tentativas+1,etapa=$2,atualizado_em=NOW() WHERE id=$1',[id,'ORIGEM_DECIS']);
    await eventoMercadoLivre(id,'ORIGEM_DECIS','SUCESSO','Integração Mercado Livre. Origem: atributo 9 do GED.',{pedidoDecis,simulacao:simular,usuario:9996});
    pool=await abrirDecisAmazon(empresa);
    const resultado=await importarFinanceiroMercadoLivre(pool,1,pedidoDecis,simular);
    await eventoMercadoLivre(id,'FINANCEIRO',resultado.status,
      resultado.status==='FATURADO'?'Pedido com nota vinculada não cancelada. Financeiro dispensado; cadastro CNPJ conferido quando aplicável.':'Resultado da conferência e integração financeira',resultado);
    const origem='origem' in resultado?resultado.origem:undefined;
    await controle.query(`UPDATE marketplace_meli_pedidos SET pedido_sequencial=$2,id_marketplace=COALESCE($3,id_marketplace),
      origem_hash=COALESCE($4,origem_hash),origem=COALESCE($5::jsonb,origem),dados_decis=$6,
      financeiro_confirmado=financeiro_confirmado OR $7,atualizado_em=NOW() WHERE id=$1`,
      [id,resultado.pedido.PEDIDOSEQUENCIAL,origem?.idMarketplace??null,origem?.hash??null,
       origem?jsonHistoricoAmazon(origem):null,jsonHistoricoAmazon(resultado),resultado.status==='SUCESSO']);
    let cadastroOk=true;
    if(!simular&&resultado.status==='SUCESSO')cadastroOk=await atualizarCadastroMercadoLivre(pool,resultado.pedido,empresa,id);
    else if(!simular&&resultado.status==='FATURADO')cadastroOk=await atualizarCadastroMercadoLivre(pool,resultado.pedido,empresa,id,true);
    const estado=simular?'SIMULACAO':!cadastroOk?'ERRO':resultado.status==='FATURADO'?'FATURADO':'SUCESSO';
    const motivo=cadastroOk?null:'Há pendência cadastral; conferir o histórico antes de repetir.';
    await controle.query(`UPDATE marketplace_meli_pedidos SET status=$2::varchar(30),etapa=$3,motivo=$4,atualizado_em=NOW(),
      finalizado_em=CASE WHEN $2::varchar(30) IN('SUCESSO','FATURADO') THEN NOW() ELSE NULL END WHERE id=$1`,[id,estado,cadastroOk?'FINALIZADO':'CADASTRO',motivo]);
    await controle.query(`UPDATE marketplace_meli_execucoes SET status=$2,motivo=$3,quantidade=1,finalizado_em=NOW() WHERE id=$1`,[execucao,estado==='ERRO'?'ERRO':'SUCESSO',motivo]);
    return {resultados:[{...resultado,status:estado,registro:id,cadastroOk}],simulacao:simular};
  }catch(erro){
    const mensagem=erro instanceof Error?erro.message:'Falha na integração Mercado Livre';
    if(id){
      await eventoMercadoLivre(id,'INTEGRACAO','ERRO',mensagem);
      await controle.query("UPDATE marketplace_meli_pedidos SET status='ERRO',motivo=$2,atualizado_em=NOW(),finalizado_em=NULL WHERE id=$1",[id,mensagem]);
    }
    if(execucao)await controle.query("UPDATE marketplace_meli_execucoes SET status='ERRO',motivo=$2,finalizado_em=NOW() WHERE id=$1",[execucao,mensagem]);
    throw erro;
  }finally{
    await pool?.close();
    if(bloqueado)await controle.query('SELECT pg_advisory_unlock(9996,$1)',[empresa]);
    controle.release();
  }
}


