import {banco} from '../../banco/conexao.js';
import sql from 'mssql';
import {abrirDecisIdentificacao} from './identificacaoDecis.js';
import {limitarRequestDecis} from './limiteConsultaDecis.js';
type Alvo={pedido:number;pedido_sequencial:number;lote:number};
export const estruturaCoberturaWorkflow=`CREATE TABLE IF NOT EXISTS logistica_expedicao_cobertura_controle(empresa_id bigint PRIMARY KEY,verificado_em timestamptz NOT NULL,pendentes jsonb NOT NULL DEFAULT '[]',dados jsonb NOT NULL DEFAULT '{}');`;
export function pedidosSemRepresentacao(alvos:Alvo[],representados:Iterable<string|number>){const vistos=new Set([...representados].map(String)),unicos=new Map<number,Alvo>();for(const a of alvos)if(!vistos.has(String(a.pedido_sequencial))&&(!unicos.has(a.pedido_sequencial)||unicos.get(a.pedido_sequencial)!.lote<a.lote))unicos.set(a.pedido_sequencial,a);return [...unicos.values()];}
export async function reconciliarCoberturaWorkflow(empresa:number,atualizar:(empresa:number,alvo:Record<string,any>)=>Promise<unknown>){
 const c=await banco.connect();let lock=false;
 try{
  lock=(await c.query('SELECT pg_try_advisory_lock(hashtextextended($1,0)) ok',['cobertura-workflow-'+empresa])).rows[0].ok;if(!lock)return;
  await c.query(estruturaCoberturaWorkflow);
  const {rows:[controle]}=await c.query("SELECT *,verificado_em>now()-interval '15 minutes' recente FROM logistica_expedicao_cobertura_controle WHERE empresa_id=$1",[empresa]);
  let pendentes:Alvo[]=controle?.pendentes??[],dados=controle?.dados??{};
  if(!controle?.recente){
   const a=await abrirDecisIdentificacao(empresa);let alvos:Alvo[];
   try{const r=await limitarRequestDecis(a.pool.request(),12000).input('empresa',sql.Int,a.empresa).query(`SET TRANSACTION ISOLATION LEVEL READ UNCOMMITTED;SET LOCK_TIMEOUT 1000;SET DEADLOCK_PRIORITY LOW;
    SELECT P.PEDIDO pedido,P.PEDIDOSEQUENCIAL pedido_sequencial,MAX(LI.Lote) lote FROM dbo.VDPVENDAC P
    JOIN dbo.VDPVendaLoteItem LI ON LI.PedidoSequencial=P.PEDIDOSEQUENCIAL AND LI.Quantidade>0
    JOIN dbo.VDPVENDALOTE L ON L.Lote=LI.Lote AND L.Situacao=1 AND (L.Empresa=P.EMPRESA OR (P.EMPRESA=1 AND L.Empresa IS NULL))
    WHERE P.EMPRESA=@empresa AND P.DATA_EMISSAO>='20250101' AND P.STATUS NOT LIKE 'C%'
    AND EXISTS(SELECT 1 FROM dbo.VDPVENDAI I WHERE I.EMPRESA=P.EMPRESA AND I.FILIAL=P.FILIAL AND I.COLECAO=P.COLECAO AND I.PESSOA=P.PESSOA AND I.PEDIDO=P.PEDIDO AND I.ITEM=LI.Item AND I.SEQUENCIA=LI.SequenciaItem AND I.QTDE_PEDIDA>0)
    GROUP BY P.PEDIDO,P.PEDIDOSEQUENCIAL OPTION(RECOMPILE,MAXDOP 1);`);alvos=r.recordset.map(v=>({pedido:Number(v.pedido),pedido_sequencial:Number(v.pedido_sequencial),lote:Number(v.lote)}));}finally{await a.pool.close();}
   const {rows}=await c.query("SELECT DISTINCT (dados->>'pedido_sequencial')::bigint id FROM logistica_expedicao_cards WHERE empresa_id=$1 UNION SELECT pedido_sequencial FROM logistica_expedicao_divergencias_estoque WHERE empresa_id=$1 AND ativa",[empresa]);
   pendentes=pedidosSemRepresentacao(alvos,rows.map(v=>v.id));dados={pedidos_ativos:alvos.length,ausentes_encontrados:pendentes.length};
   await c.query('INSERT INTO logistica_expedicao_cobertura_controle VALUES($1,now(),$2,$3) ON CONFLICT(empresa_id) DO UPDATE SET verificado_em=excluded.verificado_em,pendentes=excluded.pendentes,dados=excluded.dados',[empresa,JSON.stringify(pendentes),JSON.stringify(dados)]);
  }
  const restantes=[...pendentes],falhas:Record<string,any>[]=[];
  for(const alvo of pendentes.slice(0,3)){
   try{await atualizar(empresa,{pedido_sequencial:alvo.pedido_sequencial,lote:alvo.lote});const {rows:[r]}=await c.query("SELECT EXISTS(SELECT 1 FROM logistica_expedicao_cards WHERE empresa_id=$1 AND (dados->>'pedido_sequencial')::bigint=$2 UNION ALL SELECT 1 FROM logistica_expedicao_divergencias_estoque WHERE empresa_id=$1 AND pedido_sequencial=$2 AND ativa) presente",[empresa,alvo.pedido_sequencial]);if(r.presente)restantes.splice(restantes.findIndex(a=>a.pedido_sequencial===alvo.pedido_sequencial),1);else{restantes.push(...restantes.splice(restantes.findIndex(a=>a.pedido_sequencial===alvo.pedido_sequencial),1));falhas.push({pedido:alvo.pedido,motivo:'A consulta retornou sem classificação; permanece na fila de verificação.'});}}catch(e){restantes.push(...restantes.splice(restantes.findIndex(a=>a.pedido_sequencial===alvo.pedido_sequencial),1));falhas.push({pedido:alvo.pedido,motivo:e instanceof Error?e.message:String(e)});}
  }
  await c.query('UPDATE logistica_expedicao_cobertura_controle SET pendentes=$2,dados=dados||$3::jsonb WHERE empresa_id=$1',[empresa,JSON.stringify(restantes),JSON.stringify({ultimas_falhas:falhas,restantes:restantes.length})]);
  return {restantes:restantes.length};
 }catch(e){if(lock)await c.query(`INSERT INTO logistica_expedicao_cobertura_controle(empresa_id,verificado_em,dados) VALUES($1,now(),$2) ON CONFLICT(empresa_id) DO UPDATE SET verificado_em=excluded.verificado_em,dados=logistica_expedicao_cobertura_controle.dados||excluded.dados`,[empresa,JSON.stringify({erro_leitura:e instanceof Error?e.message:String(e)})]).catch(()=>{});throw e;}finally{if(lock)await c.query('SELECT pg_advisory_unlock(hashtextextended($1,0))',['cobertura-workflow-'+empresa]);c.release();}
}
