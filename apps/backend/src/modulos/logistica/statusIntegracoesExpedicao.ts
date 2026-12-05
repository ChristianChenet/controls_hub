import {situacaoPedidoDecis} from './situacaoComercialPedido.js';
import {banco} from '../../banco/conexao.js';

type Registro=Record<string,any>;
export const sqlStatusIntegracoesExpedicao=`(
 SELECT A.FlagPerfilCodigo AS perfil,A.FlagSituacao AS codigo,RTRIM(A.CodigoAuxiliar) AS referencia,
  CONVERT(VARCHAR(23),A.DataHoraAlteracao,126) AS alterado_em,
  CONVERT(VARCHAR(23),A.DataHoraInclusao,126) AS incluido_em,A.Sequencia AS sequencia
 FROM dbo.VDPVendaCodigoAuxiliar A
 WHERE A.Empresa=P.EMPRESA AND A.Filial=P.FILIAL AND A.Colecao=P.COLECAO
 AND A.Pessoa=P.PESSOA AND A.Pedido=P.PEDIDO AND A.FlagPerfilCodigo IN(801,802,1001)
 FOR JSON PATH
)`;

const nomesIntelipost:Record<number,string>={
 801:'Pedido criado',802:'Nota fiscal emitida',803:'Aguardando despacho',
 811:'Despachado/Coletado',812:'Em trânsito',813:'Em transferência',814:'Em rota de entrega',
 821:'Tentativa de entrega',822:'Reagendado',831:'Entregue',832:'Entrega realizada parcialmente',
 841:'Atrasado',842:'Extraviado',843:'Devolvido ao remetente',844:'Recusado pelo destinatário',
 851:'Solicitação de devolução',852:'Coleta reversa em andamento',853:'Devolução concluída',
};
const nomesAnymarket:Record<number,string>={1:'Ativo',1001:'Pedido pendente',1005:'Enviado (já despachado)',1006:'Pedido entregue'};

const etapasDepoisSeparacao=['SEPARADO','EM_CARGA','AGUARDANDO_RETIRADA','CTE_EMITIDO','ENTREGUE_RETIRADA','AGUARDANDO_RETORNO','AGUARDANDO_CANCELAMENTO_DEVOLUCAO','DEVOLUCAO'];
export const etiquetaSemIntelipost='Intelipost - Sem Envio';
export const opcoesEtiquetasIntegracoes={
 intelipost:[...Object.entries(nomesIntelipost).map(([codigo,descricao])=>({codigo,descricao})),{codigo:'SEM_ENVIO',descricao:'Sem Envio'}],
 anymarket:Object.entries(nomesAnymarket).map(([codigo,descricao])=>({codigo,descricao})),
};
export function etiquetasIntegracaoSelecionadas(origem:'intelipost'|'anymarket',selecionadas:string){
 const mapa=origem==='intelipost'?nomesIntelipost:nomesAnymarket;
 return selecionadas.split(',').filter(Boolean).map(c=>c==='SEM_ENVIO'&&origem==='intelipost'?etiquetaSemIntelipost:(origem==='intelipost'?'Intelipost - ':'Any - ')+mapa[Number(c)]);
}
export function etiquetasCardExpedicao(card:Registro,integracoes:ReturnType<typeof statusIntegracoesExpedicao>,passouSeparado=false){
 const etiquetas=[...(card.etiquetas??(card.etiquetas_texto?String(card.etiquetas_texto).split('|'):card.etiqueta?[card.etiqueta]:[]))];
 if(card.parcial&&!card.servico)etiquetas.push('ENT. PARCIAL');
 if(Number(card.quantidade_devolvida)>0)etiquetas.push(Number(card.quantidade_devolvida)>=Number(card.quantidade)?'DEVOLVIDO':'DEVOLUÇÃO PARCIAL');
 if(card.pedido_cancelado)etiquetas.push('PEDIDO CANCELADO');
 if(!integracoes.intelipost&&(passouSeparado||etapasDepoisSeparacao.includes(card.etapa)))etiquetas.push(etiquetaSemIntelipost);
 for(const status of [integracoes.intelipost,integracoes.anymarket])if(status)etiquetas.push((status.origem==='Anymarket'?'Any - ':'Intelipost - ')+status.descricao);
 return [...new Set(etiquetas.filter(Boolean))];
}

// Identical labels are used for the full-column inventory, SQL filtering, and rendered cards.
export function sqlEtiquetasCardExpedicao(alias:string){
 const c=`${alias}.dados`,empresa=`${alias}.empresa_id`,pedido=`(${c}->>'pedido_sequencial')::bigint`;
 const porNota=`(${c}->>'notas_lote' IS NULL OR (regexp_match(UPPER(COALESCE(I->>'referencia','')),'^PV[0-9]+-NF([0-9]+)$'))[1]=ANY(string_to_array(${c}->>'notas_lote',',')))`;
 const nomes=(map:Record<number,string>)=>`'${JSON.stringify(map).replace(/'/g,"''")}'::jsonb`;
 return `ARRAY(SELECT DISTINCT etiqueta FROM (
  SELECT jsonb_array_elements_text(COALESCE(${c}->'etiquetas',to_jsonb(string_to_array(COALESCE(${c}->>'etiquetas_texto',${c}->>'etiqueta',''),'|')))) AS etiqueta
  UNION ALL SELECT 'ENT. PARCIAL' WHERE COALESCE((${c}->>'parcial')::boolean,false) AND NOT COALESCE((${c}->>'servico')::boolean,false)
  UNION ALL SELECT CASE WHEN (${c}->>'quantidade_devolvida')::numeric>=(${c}->>'quantidade')::numeric THEN 'DEVOLVIDO' ELSE 'DEVOLUÇÃO PARCIAL' END WHERE (${c}->>'quantidade_devolvida')::numeric>0
  UNION ALL SELECT 'SEM TRANSPORTADORA ESCOLHIDA' WHERE EXISTS(SELECT 1 FROM jsonb_to_recordset($32::jsonb) F(pedido bigint,lote bigint) WHERE F.pedido=${alias}.pedido AND F.lote=${alias}.lote)
  UNION ALL SELECT 'PEDIDO CANCELADO' WHERE COALESCE(${c}->>'pedido_cancelado','0') IN('1','true')
  UNION ALL SELECT '${etiquetaSemIntelipost}' WHERE (
   ${alias}.etapa IN(${etapasDepoisSeparacao.map(e=>`'${e}'`).join(',')}) OR EXISTS(
    SELECT 1 FROM logistica_expedicao_passagens_busca H WHERE H.empresa_id=${empresa} AND H.pedido_sequencial=${pedido}
     AND H.lote=${alias}.lote AND H.etapa IN('SEPARADO','ENTREGUE_RETIRADA')))
   AND NOT EXISTS(SELECT 1 FROM logistica_expedicao_pedidos_busca B,
    LATERAL jsonb_array_elements(COALESCE(B.dados->'integracoes','[]'::jsonb)) I
    WHERE B.empresa_id=${empresa} AND B.pedido_sequencial=${pedido} AND I->>'perfil' IN('801','802') AND ${porNota})
  UNION ALL SELECT CASE WHEN I->>'perfil'='1001' THEN 'Any - '||COALESCE(${nomes(nomesAnymarket)}->>(I->>'codigo'),'Situação sem descrição na origem')
   ELSE 'Intelipost - '||COALESCE(${nomes(nomesIntelipost)}->>(I->>'codigo'),'Situação sem descrição na origem') END
   FROM logistica_expedicao_pedidos_busca B CROSS JOIN LATERAL (
    SELECT DISTINCT ON(CASE WHEN I->>'perfil'='1001' THEN 1 ELSE 0 END) I
    FROM jsonb_array_elements(COALESCE(B.dados->'integracoes','[]'::jsonb)) I WHERE I->>'perfil' IN('801','802','1001') AND (I->>'perfil'='1001' OR ${porNota})
    ORDER BY CASE WHEN I->>'perfil'='1001' THEN 1 ELSE 0 END,
     COALESCE(NULLIF(I->>'alterado_em',''),I->>'incluido_em','') DESC,COALESCE((I->>'sequencia')::int,0) DESC,
     CASE WHEN I->>'perfil'='802' THEN 0 ELSE 1 END
   ) X WHERE B.empresa_id=${empresa} AND B.pedido_sequencial=${pedido}
 ) T WHERE NULLIF(etiqueta,'') IS NOT NULL)`;
}

export function statusIntegracoesExpedicao(valores:string|Registro[]|null|undefined){
 const registros:Registro[]=typeof valores==='string'?JSON.parse(valores||'[]'):valores??[];
 const data=(r:Registro)=>String(r.alterado_em||r.incluido_em||'');
 const ordem=(a:Registro,b:Registro)=>data(b).localeCompare(data(a))||Number(b.sequencia)-Number(a.sequencia);
 const normalizar=(r:Registro,origem:string,nomes:Record<number,string>)=>({
  origem,codigo:Number(r.codigo),descricao:nomes[Number(r.codigo)]??'Situação sem descrição na origem',
  atualizado_em:r.alterado_em||r.incluido_em||null,referencia:r.referencia,
 });
 // O perfil amigável possui a situação legível usada na tela do Decis.
 const intelipost=registros.filter(r=>[801,802].includes(Number(r.perfil))).sort((a,b)=>ordem(a,b)||Number(b.perfil)-Number(a.perfil));
 const anymarket=registros.filter(r=>Number(r.perfil)===1001).sort(ordem);
 return {
  intelipost:intelipost[0]?normalizar(intelipost[0],'Intelipost',nomesIntelipost):null,
  anymarket:anymarket[0]?normalizar(anymarket[0],'Anymarket',nomesAnymarket):null,
 };
}

export function statusIntegracoesDasNotas(valores:string|Registro[]|null|undefined,notas?:string|number[]){
 if(notas===undefined)return statusIntegracoesExpedicao(valores);
 const ns=new Set((Array.isArray(notas)?notas.map(String):notas.split(',')).filter(Boolean));
 const registros:Registro[]=typeof valores==='string'?JSON.parse(valores||'[]'):valores??[];
 return statusIntegracoesExpedicao(registros.filter(i=>![801,802].includes(Number(i.perfil))||ns.has(String(i.referencia??'').trim().toUpperCase().match(/^PV\d+-NF(\d+)$/)?.[1]??'')));
}

export async function enriquecerStatusCardsExpedicao<T extends {linhas:Registro[]}>(empresa:number,coluna:T):Promise<T>{
 const ids=[...new Set(coluna.linhas.map(l=>Number(l.pedido_sequencial)).filter(Number.isSafeInteger))];
 if(!ids.length)return coluna;
 const {rows}=await banco.query(`SELECT pedido_sequencial,dados->'integracoes' AS integracoes,dados AS comercial
  FROM logistica_expedicao_pedidos_busca WHERE empresa_id=$1 AND pedido_sequencial=ANY($2::bigint[])`,[empresa,ids]);
 const porPedido=new Map(rows.map(r=>[Number(r.pedido_sequencial),r.integracoes]));
 const comercial=new Map(rows.map(r=>[Number(r.pedido_sequencial),r.comercial]));
 const {rows:passagens}=await banco.query(`SELECT pedido_sequencial,lote FROM logistica_expedicao_passagens_busca
  WHERE empresa_id=$1 AND pedido_sequencial=ANY($2::bigint[]) AND etapa IN('SEPARADO','ENTREGUE_RETIRADA')`,[empresa,ids]);
 const passou=new Set(passagens.map(p=>p.pedido_sequencial+':'+p.lote));
 return {...coluna,linhas:coluna.linhas.map(l=>{const integracoes=statusIntegracoesDasNotas(porPedido.get(Number(l.pedido_sequencial)),l.notas_lote??undefined);return {...l,status_integracoes:integracoes,situacao_pedido_decis:situacaoPedidoDecis(comercial.get(Number(l.pedido_sequencial))?.status_pedido),situacao_pedido_decis_codigo:comercial.get(Number(l.pedido_sequencial))?.status_pedido??null,quantidade_faturada_pedido:comercial.get(Number(l.pedido_sequencial))?.quantidade_faturada_pedido??null,quantidade_conferida_pedido:comercial.get(Number(l.pedido_sequencial))?.quantidade_conferida_pedido??null,
  etiquetas:etiquetasCardExpedicao(l,integracoes,passou.has(l.pedido_sequencial+':'+(l.lote??0)))
   .filter(t=>(!t.startsWith('Any - ')&&!t.startsWith('Intelipost - ')||t===etiquetaSemIntelipost)&&!(t==='ENT. PARCIAL'&&l.parcial&&!l.servico)&&!(['DEVOLVIDO','DEVOLUÇÃO PARCIAL'].includes(t)&&Number(l.quantidade_devolvida)>0))};})};
}
