import {consultaDocumentosHubExpedicao} from './fatosHubExpedicao.js';
import sql from 'mssql';
import {banco} from '../../banco/conexao.js';
import {abrirDecisIdentificacao} from './identificacaoDecis.js';
import {executarServicosExpedicao} from './servicosExpedicao.js';
import {detalheExpedicao,obterConfiguracaoExpedicao} from './workflowExpedicao.js';

const numero=(v:unknown)=>Number(v??0).toLocaleString('pt-BR',{maximumFractionDigits:4});
const dia=(v:unknown)=>{const s=String(v??'').slice(0,10);return /^\d{4}-\d{2}-\d{2}$/.test(s)?s.split('-').reverse().join('/'):'data não informada';};
const etapas:Record<number,string>={0:'aguardando aprovação comercial',51:'aguardando aprovação de estoque',101:'aguardando aprovação de estoque',151:'em aprovação',181:'aguardando aprovação de estoque',201:'aguardando aprovação financeira / faturamento',211:'em aprovação',212:'aguardando aprovação de venda futura',251:'em faturamento',261:'em faturamento',262:'em faturamento',281:'em aprovação',291:'em aprovação',292:'em aprovação',301:'aguardando início da separação',351:'aguardando início da separação',352:'aguardando início da separação',401:'aguardando início da separação',451:'em separação',501:'separadas, aguardando expedição',601:'em transporte',701:'com entrega registrada no fluxo'};

export async function resumoPedidoExpedicao(empresa:number,pedido:number){
 const base=await detalheExpedicao(empresa,{pedido_sequencial:pedido,lote:null}),a=await abrirDecisIdentificacao(empresa);
 try{
  const r=await Object.assign(a.pool.request(),{overrides:{requestTimeout:10000}}).input('empresa',sql.Int,a.empresa).input('pedido',sql.Int,pedido).query(`
   SET TRANSACTION ISOLATION LEVEL READ UNCOMMITTED;SET LOCK_TIMEOUT 1500;SET DEADLOCK_PRIORITY LOW;SET NOCOUNT ON;
   SELECT I.ITEM AS codigo,I.SEQUENCIA AS sequencia,I.FlagEstagio AS estagio,I.QTDE_PEDIDA AS pedida,ISNULL(I.QTDE_ENTREGUE,0) AS entregue
   FROM dbo.VDPVENDAC P JOIN dbo.VDPVENDAI I ON I.EMPRESA=P.EMPRESA AND I.FILIAL=P.FILIAL AND I.COLECAO=P.COLECAO AND I.PESSOA=P.PESSOA AND I.PEDIDO=P.PEDIDO
   WHERE P.EMPRESA=@empresa AND P.PEDIDOSEQUENCIAL=@pedido;
   ;WITH ENTREGAS AS (
    SELECT H.Lote,H.SequenciaLoteItem,H.DataHoraInclusao,H.UsuarioInclusao,LI.Quantidade,
      ROW_NUMBER() OVER(PARTITION BY H.Lote,H.SequenciaLoteItem ORDER BY H.DataHoraInclusao DESC,H.Sequencia DESC) AS ordem
    FROM dbo.VDPVendaLoteItem LI JOIN dbo.VDPVENDALOTE L ON L.Lote=LI.Lote AND L.Empresa=@empresa
    JOIN dbo.VDPVendaLoteHistorico H ON H.Lote=LI.Lote AND H.SequenciaLoteItem=LI.Sequencia
    WHERE LI.PedidoSequencial=@pedido AND H.FlagEstagioAtual=701 AND (H.FlagEstagioAnterior IS NULL OR H.FlagEstagioAnterior<>701)
   ) SELECT CONVERT(VARCHAR(23),DataHoraInclusao,126) AS ocorreu_em,UsuarioInclusao AS usuario_decis,SUM(Quantidade) AS quantidade
     FROM ENTREGAS WHERE ordem=1 GROUP BY DataHoraInclusao,UsuarioInclusao ORDER BY DataHoraInclusao DESC;
   SELECT CONVERT(VARCHAR(23),MAX(COALESCE(C.DataHoraInclusao,C.DATA_ALTERACAO)),126) AS ocorreu_em,COUNT(DISTINCT C.ORCAMENTO) AS documentos
   FROM dbo.VDORCAMENTOC C WHERE C.EMPRESA=@empresa AND C.PEDIDO=@pedido AND C.INSTRUCAO=2908 AND C.SITUACAO='E';`);
  const sets=r.recordsets as sql.IRecordSet<any>[],entregas=sets[1]??[];
  const matriculas=[...new Set(entregas.map(v=>Number(v.usuario_decis)).filter(Number.isFinite))];
  const {rows:usuarios}=await banco.query(`SELECT DISTINCT ON(codigo_usuario_decis) codigo_usuario_decis,nome FROM usuarios U WHERE codigo_usuario_decis=ANY($2::INT[]) AND EXISTS(SELECT 1 FROM usuarios_empresas UE WHERE UE.usuario_id=U.id AND UE.empresa_id=$1) ORDER BY codigo_usuario_decis,ativo DESC,excluido,id DESC`,[empresa,matriculas]);
  const nomes=new Map<number,string>(usuarios.map(u=>[Number(u.codigo_usuario_decis),u.nome]));
  const faltantes=matriculas.filter(v=>!nomes.has(v));
  if(faltantes.length){const req=a.pool.request();faltantes.forEach((v,i)=>req.input('u'+i,sql.Int,v));const {recordset}=await req.query(`SET TRANSACTION ISOLATION LEVEL READ UNCOMMITTED;SET LOCK_TIMEOUT 1500;SELECT U.MATRICULA,COALESCE(NULLIF(RTRIM(P.NOME),''),RTRIM(U.USUARIO)) AS nome FROM dbo.SGUSUARIO U LEFT JOIN dbo.CGPESSOA P ON P.PESSOA=U.Pessoa WHERE U.MATRICULA IN(${faltantes.map((_,i)=>'@u'+i).join(',')})`);for(const u of recordset)nomes.set(Number(u.MATRICULA),u.nome);}
  const p=base.pedido,total=base.pedido_completo.resumo,textos:string[]=[];
  textos.push(`Pedido ${p.pedido}, de ${dia(p.data_pedido)}, para ${String(p.cliente??'').trim()}.`);
  const quantidadeRegularizada=Number(total.quantidade_regularizada??0),quantidadeIntegracao=Number(total.quantidade_adicional_integracao??0),entregueNativo=Math.max(0,Number(total.quantidade_entregue)-quantidadeRegularizada-quantidadeIntegracao);
  if(quantidadeRegularizada>0)textos.push(`Regularização autorizada: ${numero(quantidadeRegularizada)} unidades concluídas por comprovação fiscal e movimentação de estoque. ${base.pedido_completo.regularizacoes.some((p:Record<string,any>)=>p.tipo==='LEGADO')?'Inclui pedidos antigos emitidos até 31/05/2026. ':''}As quantidades originais do Decis foram preservadas; a regra está identificada no histórico do Hub.`);
  if(base.devolucao?.ativa){textos.push(base.devolucao.observacao);textos.push(`O Decis conserva ${numero(entregueNativo)} unidades no campo de entrega. As devoluções fiscais posteriores estão relacionadas abaixo; esse campo não encerra a análise do recebimento físico.`);}
  else if(entregueNativo>0){textos.push(`Entrega ${Number(total.quantidade_pendente)>0?'parcial':'concluída'}: ${numero(entregueNativo)} de ${numero(total.quantidade_pedida)} unidades constam entregues. ${entregas.length?entregas.slice(0,3).map(v=>`Registro de entrega em ${dia(v.ocorreu_em)}, por ${nomes.get(Number(v.usuario_decis))||'responsável não informado'}.`).join(' '):'O saldo de entrega está informado no Decis, sem data ou responsável de entrega identificados no histórico do fluxo.'}`);}
  else if(!quantidadeRegularizada&&!quantidadeIntegracao)textos.push(`Ainda não há unidades entregues no saldo do pedido. Total: ${numero(total.quantidade_pedida)} unidades.`);
  for(const c of base.entregas_confirmadas??[])textos.push(`Entrega confirmada pela integração Intelipost para a NF-e ${c.numero}/${c.serie}: status 831 — Entregue, atualizado no Decis em ${dia(c.confirmado_em)}, por ${c.usuario}. A data corresponde à confirmação recebida na integração.`);
  const pendencias=new Map<string,number>(base.itens.map((i:Record<string,any>)=>[String(i.codigo)+':'+String(i.sequencia),Number(i.quantidade)]));
  const grupos=new Map<string,number>();
  for(const i of sets[0]??[]){const pendente=Number(base.pedido_completo.itens.find((p:Record<string,any>)=>Number(p.codigo)===Number(i.codigo)&&Number(p.sequencia)===Number(i.sequencia))?.quantidade_pendente??Math.max(0,Number(i.pedida)-Number(i.entregue))),semFluxo=Math.min(pendente,pendencias.get(String(i.codigo)+':'+String(i.sequencia))??0),alocado=Math.max(0,pendente-semFluxo);if(alocado>0){const e=etapas[Number(i.estagio)]??'em andamento no fluxo';grupos.set(e,(grupos.get(e)??0)+alocado);}}
  if(Number(total.quantidade_pendente)>0){const partes=[...grupos].map(([e,q])=>`${numero(q)} unidades ${e}`);if(Number(base.pendencia.quantidade)>0)partes.push(`${numero(base.pendencia.quantidade)} unidades aguardando alocação do Fluxo`);textos.push(`Pendências: ${numero(total.quantidade_pendente)} unidades ainda não entregues.${partes.length?' Neste momento, '+partes.join('; ')+'.':''}`);}
  for(const ciclo of base.ciclos_fiscais??[]){textos.push(`Ciclo fiscal ${ciclo.numero}: NF-e ${ciclo.nota.numero}/${ciclo.nota.serie} emitida em ${dia(ciclo.nota.emissao)}, por ${ciclo.nota.usuario}. Produtos: ${ciclo.produtos.map((p:Record<string,any>)=>`${p.codigo} — ${p.descricao} (${numero(p.quantidade)} un.)`).join('; ')}. ${ciclo.devolucoes.map((r:Record<string,any>)=>`Devolução fiscal ${r.numero}/${r.serie} em ${dia(r.emissao)}, por ${r.usuario}.`).join(' ')} ${ciclo.ctes_retorno.map((c:Record<string,any>)=>`CT-e de retorno ${c.numero}/${c.serie}, de ${dia(c.emissao)}, ${c.transportadora}.`).join(' ')} ${ciclo.observacao_recebimento}`.trim());}
  if(base.devolucao?.ativa){for(const u of base.devolucao.series)textos.push(`${u.codigo} — ${u.descricao}. Série ${u.serie||'não identificada'}: ${u.status==='RECEBIDO'?'recebida em '+dia(u.retorno?.ocorreu_em)+' no romaneio '+u.retorno?.romaneio+', por '+u.retorno?.usuario:'aguardando retorno; saída em '+dia(u.saida?.ocorreu_em)+' no romaneio '+u.saida?.romaneio+', por '+u.saida?.usuario}.`);}
  const fiscais=base.documentos_pedido?.notas??[],futuras=fiscais.filter((n:Record<string,any>)=>n.venda_futura),normais=fiscais.filter((n:Record<string,any>)=>n.entrada_saida==='S'&&!n.cancelada&&!n.venda_futura);
  const canceladas=fiscais.filter((n:Record<string,any>)=>n.cancelada);if(canceladas.length)textos.push(`Há ${canceladas.length} NF-e(s) cancelada(s), preservadas no histórico: ${canceladas.slice(-3).map((n:Record<string,any>)=>n.numero+'/'+n.serie).join(', ')}.`);
  if(futuras.length)textos.push(`Venda futura: ${futuras.slice(-3).map((n:Record<string,any>)=>`NF-e ${n.numero}/${n.serie}, emitida em ${dia(n.emissao)}`).join('; ')}. Esse faturamento não consome o saldo físico: a remessa depende de liberação própria no fluxo.`);
  if(normais.length)textos.push(`Notas fiscais geradas: ${normais.length}. Últimas: ${normais.slice(-3).map((n:Record<string,any>)=>`${n.numero}/${n.serie} (${n.natureza}, ${dia(n.emissao)})`).join('; ')}.`);
  const ctes=[...new Map<string,Record<string,any>>((base.documentos_pedido?.ctes??[]).map((c:Record<string,any>)=>[[c.filial,c.numero,c.serie].join(':'),c])).values()];
  if(ctes.length)textos.push(`CT-e: ${ctes.slice(-3).map(c=>`${c.numero}/${c.serie}${c.transportadora?' — '+c.transportadora:''}`).join('; ')}.`);
  if(fiscais.length){const {rows:fatos}=await banco.query(consultaDocumentosHubExpedicao,[empresa,null,null,JSON.stringify(fiscais.filter((n:Record<string,any>)=>!n.cancelada).map((n:Record<string,any>)=>({filial:String(n.filial),serie:n.serie,numero:String(n.numero)}))),false]);const registros=new Set<string>();for(const f of fatos){if(f.carga_id)registros.add('carga '+f.numero_carga);if(f.mdfe_id)registros.add('MDF-e '+(f.mdfe_numero||f.mdfe_id));if(f.edi_id)registros.add('EDI '+f.numero_edi);}if(registros.size)textos.push('Expedição registrada no Hub: '+[...registros].join('; ')+'.');}
  if(p.transportadora_nome)textos.push(`Transportadora do pedido: ${p.transportadora_nome}.`);
  if(p.tem_servico){const cfg=await obterConfiguracaoExpedicao(empresa),servicos=await executarServicosExpedicao(empresa,{},cfg.consultas.servicos_decis,pedido),v=servicos.linhas[0];if(v){const moeda=(q:unknown)=>Number(q??0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});textos.push(`Serviços: total de ${moeda(v.valor_total_servico)}, faturado líquido de ${moeda(v.valor_emitido)} e saldo a faturar de ${moeda(v.valor_pendente)}.${p.obra_encerrada?' A obra consta encerrada em '+dia(p.data_encerramento_obra)+'.':''}`);}}
  const ids=base.lotes_relacionados?.length?base.lotes_relacionados.map((l:Record<string,any>)=>Number(l.lote)):[];
  const {rows:responsaveis}=await banco.query(`SELECT DISTINCT JSONB_ARRAY_ELEMENTS_TEXT(M.separadores) AS nome FROM logistica_separacao_pedidos M WHERE M.empresa_id=$1 AND M.pedido_sequencial=$2 AND M.ativo`,[empresa,pedido]);
  if(grupos.has('em separação')&&responsaveis.length)textos.push(`Separadores registrados no Hub: ${responsaveis.map(v=>v.nome).join(', ')}.`);
  if(Number(sets[2]?.[0]?.documentos)>0)textos.push(`Há ${numero(sets[2][0].documentos)} documento(s) de troca/devolução efetivado(s); o último é de ${dia(sets[2][0].ocorreu_em)}. Os lotes e seus históricos permanecem disponíveis no detalhe.`);
  const produtos=base.pedido_completo.itens.map((i:Record<string,any>)=>({...i,etapa:Number(i.quantidade_pendente)<=0?(Number(i.quantidade_regularizada)>0?'Concluído por regularização':'Entregue'):etapas[Number((sets[0]??[]).find(v=>Number(v.codigo)===Number(i.codigo)&&Number(v.sequencia)===Number(i.sequencia))?.estagio)]??'Em andamento',quantidade_sem_fluxo:pendencias.get(String(i.codigo)+':'+String(i.sequencia))??0}));
  return {pedido:p.pedido,cliente:p.cliente,textos,produtos,lotes:ids,atualizado_em:new Date().toISOString()};
 }finally{await a.pool.close();}
}
