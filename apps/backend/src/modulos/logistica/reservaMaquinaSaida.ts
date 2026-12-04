import type {PoolClient} from 'pg';
import {abrirDecisIdentificacao} from './identificacaoDecis.js';
import {consultarSaidaDevolucao} from './devolucaoSeminovos.js';
import {consultarSaldosSerieSaida} from './saldoSaidaEquipamentos.js';
type R=Record<string,any>;

/** Executada com os locks transacionais da série/EPC já adquiridos pelo gravador. */
export async function validarReservaMaquinaSaida(c:Pick<PoolClient,'query'>,empresa:number,s:R,d:{epc:string|null;numero_serie:string|null}){
 const anterior=(await c.query(`SELECT S.id,S.status,S.pedidos,S.filial,L.produto,L.numero_serie,L.epc,L.quantidade
 FROM logistica_saidas_leituras L JOIN logistica_saidas_sessoes S ON S.id=L.sessao_id
 WHERE S.empresa_id=$1 AND S.id<>$2 AND S.status IN('EM_CONFERENCIA','AGUARDANDO_INTEGRACAO','INTEGRADA')
 AND (($3::text IS NOT NULL AND UPPER(BTRIM(L.epc))=UPPER(BTRIM($3))) OR ($4::text IS NOT NULL AND UPPER(BTRIM(L.numero_serie))=UPPER(BTRIM($4))))
 ORDER BY CASE WHEN S.status='INTEGRADA' THEN 1 ELSE 0 END,S.alterado_em DESC,S.id DESC LIMIT 1`,[empresa,s.id,d.epc,d.numero_serie])).rows[0];
 if(!anterior)return;
 const maquina=d.numero_serie??d.epc,pedido=anterior.pedidos.join(', ');
 const bloqueio=()=>Object.assign(new Error('Máquina '+maquina+' já vinculada ao pedido '+pedido+'. Não foi adicionada ao pedido atual. Utilize outra máquina ou regularize o vínculo anterior.'),{statusCode:409});
 if(anterior.status!=='INTEGRADA')throw bloqueio();
 // Uma confirmação na fila não libera a identidade. Apenas o retorno real ao estoque.
 // Esta consulta adicional só acontece quando já existe uma conferência integrada para a máquina.
 const a=await abrirDecisIdentificacao(empresa,{conexao_id:Number(s.conexao_id),empresa_decis:Number(s.empresa_decis)});
 try{
  const identidade=String(anterior.numero_serie??anterior.epc),q=Number(anterior.quantidade);
  const historico=await consultarSaidaDevolucao(a.pool,a.empresa,String(anterior.produto),identidade,q,Number(s.filial));
  if(historico.saida||historico.motivo&&/andamento|ambígu/i.test(historico.motivo))throw bloqueio();
  const saldo=await consultarSaldosSerieSaida(a.pool,a.empresa,Number(anterior.produto),identidade);
  if(!saldo.series.some(i=>i.serie.trim().toUpperCase()===identidade.trim().toUpperCase()&&Number(i.quantidade)+0.000001>=q))throw bloqueio();
 }finally{await a.pool.close();}
}
