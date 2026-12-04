import {banco} from '../../banco/conexao.js';
type L=Record<string,any>;
const eventosMdfe=(m:string)=>`COALESCE((SELECT jsonb_agg(jsonb_build_object(
 'id',E.id,'tipo',E.tipo_evento,'codigo',E.codigo_evento,'descricao',E.descricao_evento,
 'cstat',E.cstat,'motivo',E.xmotivo,'protocolo',E.protocolo,'ocorreu_em',COALESCE(E.data_hora_evento,E.criado_em),
 'capturado_em',E.criado_em,'origem',E.origem,'usuario',U.nome)
 ORDER BY COALESCE(E.data_hora_evento,E.criado_em),E.id)
 FROM logistica_mdfe_eventos E LEFT JOIN usuarios U ON U.id=E.criado_por_usuario_id
 WHERE E.empresa_id=$1 AND NOT E.excluido AND (E.mdfe_id=${m}.id
  OR NULLIF(E.chave_acesso,'')=NULLIF(${m}.chave_acesso,''))),'[]'::jsonb)`;
const manifesto=(m:string)=>`jsonb_build_object('id',${m}.id,'numero',COALESCE(${m}.numero_mdfe,${m}.numero),
 'serie',${m}.serie,'situacao',${m}.situacao_mdfe,'status_transmissao',${m}.status_transmissao,'situacao_documento',${m}.situacao,'chave_acesso',${m}.chave_acesso,
 'data_hora_autorizacao',${m}.data_hora_autorizacao,'data_hora_encerramento',${m}.data_hora_encerramento,
 'eventos',${eventosMdfe(m)})`;

export function estadoRealMdfeExpedicao(mdfe:L):L{
 const pesos:Record<string,number>={CANCELAMENTO:4,ENCERRAMENTO:3,PASSAGEM:2,AUTORIZACAO:1};
 const eventos=(mdfe.eventos??[]) as L[];
 const confirmado=eventos.filter(e=>pesos[e.tipo]&&(!e.cstat||['100','135','136','155'].includes(String(e.cstat))))
  .sort((a,b)=>pesos[b.tipo]-pesos[a.tipo]||String(b.ocorreu_em).localeCompare(String(a.ocorreu_em)))[0];
 const estados=[mdfe.situacao_documento,mdfe.status_transmissao,mdfe.situacao].map(v=>String(v??'').toUpperCase());
 const tipo=confirmado?.tipo;
 const situacao=tipo==='CANCELAMENTO'||estados.some(s=>s.startsWith('CANCEL'))?'CANCELADO':
  tipo==='ENCERRAMENTO'||mdfe.data_hora_encerramento||estados.includes('ENCERRADO')?'ENCERRADO':
  tipo==='PASSAGEM'?'PASSOU_FISCALIZACAO':tipo==='AUTORIZACAO'||mdfe.data_hora_autorizacao||estados.includes('AUTORIZADO')?'AUTORIZADO':
  mdfe.status_transmissao||mdfe.situacao_documento||mdfe.situacao;
 return {...mdfe,situacao_cadastrada:mdfe.situacao,situacao,evento_atual:confirmado??null};
}
const notas=(vinculo:string,id:string)=>`COALESCE((SELECT JSONB_AGG(JSONB_BUILD_OBJECT('id',N.id,'pedido',N.numero_pedido,'numero',N.numero,'serie',N.serie,'filial',N.loja_emitente,'cliente',BTRIM(N.nome_cliente),'valor',N.valor_total,'peso',N.peso_total,'cubagem',N.cubagem_total) ORDER BY N.numero_pedido,N.numero)
 FROM ${vinculo} V JOIN logistica_notas_fiscais N ON N.id=V.nota_id AND N.empresa_id=$1 AND NOT N.excluido WHERE V.${id} AND NOT V.excluido),'[]'::JSONB) AS notas`;

export async function operacoesHubPedidoExpedicao(empresa:number,tipo:'CARGA'|'MDFE'|'EDI',documentos:L[]){
 const chaves=documentos.filter(n=>!n.cancelada&&n.entrada_saida==='S').map(n=>({filial:String(n.filial),serie:String(n.serie).trim(),numero:String(n.numero)}));
 if(!chaves.length)return {tipo,documentos:[],consultado_em:new Date().toISOString()};
 const alvo=`WITH ALVO AS(SELECT N.id FROM logistica_notas_fiscais N WHERE N.empresa_id=$1 AND NOT N.excluido AND EXISTS(SELECT 1 FROM JSONB_ARRAY_ELEMENTS($2::JSONB) J WHERE N.loja_emitente=J->>'filial' AND BTRIM(N.serie)=J->>'serie' AND N.numero=J->>'numero')) `;
 const consultas={
 CARGA:`SELECT C.id,C.numero_carga AS numero,C.data_carga,C.status_consolidado AS situacao,C.encerrada,C.data_hora_encerramento,C.criado_em,C.observacao,U.nome AS usuario,R.nome AS responsavel,V.placa,M.nome AS motorista,
 ${notas('logistica_cargas_notas','carga_id=C.id AND NOT V.bloqueada')},
 COALESCE((SELECT jsonb_agg(${manifesto('MF')} ORDER BY MF.criado_em,MF.id)
  FROM logistica_mdfes MF WHERE MF.empresa_id=$1 AND NOT MF.excluido AND EXISTS(
   SELECT 1 FROM logistica_mdfe_notas MN JOIN logistica_cargas_notas CN ON CN.nota_id=MN.nota_id
   WHERE MN.mdfe_id=MF.id AND NOT MN.excluido AND CN.carga_id=C.id AND NOT CN.excluido AND NOT CN.bloqueada)),'[]'::jsonb) AS mdfes
 FROM logistica_cargas C LEFT JOIN usuarios U ON U.id=C.criado_por_usuario_id LEFT JOIN usuarios R ON R.id=C.usuario_responsavel_id LEFT JOIN frota_veiculos V ON V.id=C.veiculo_id LEFT JOIN frota_motoristas M ON M.id=C.motorista_id
 WHERE C.empresa_id=$1 AND NOT C.excluido AND EXISTS(SELECT 1 FROM logistica_cargas_notas X JOIN ALVO A ON A.id=X.nota_id WHERE X.carga_id=C.id AND NOT X.excluido AND NOT X.bloqueada) ORDER BY C.criado_em DESC,C.id DESC`,
 MDFE:`SELECT M.id,COALESCE(M.numero_mdfe,M.numero) AS numero,M.serie,M.situacao_mdfe AS situacao,M.status_transmissao,M.situacao AS situacao_documento,M.chave_acesso,M.data_hora_emissao,M.data_hora_autorizacao,M.protocolo_autorizacao,M.data_hora_encerramento,M.uf_carregamento,M.uf_descarga,M.placa_veiculo AS placa,M.motorista,M.valor_total,M.peso_total,M.cubagem_total,M.quantidade_volumes,M.observacoes AS observacao,U.nome AS usuario,
 ${notas('logistica_mdfe_notas','mdfe_id=M.id')},${eventosMdfe('M')} AS eventos
 FROM logistica_mdfes M LEFT JOIN usuarios U ON U.id=M.criado_por_usuario_id WHERE M.empresa_id=$1 AND NOT M.excluido
 AND EXISTS(SELECT 1 FROM logistica_mdfe_notas X JOIN ALVO A ON A.id=X.nota_id WHERE X.mdfe_id=M.id AND NOT X.excluido) ORDER BY COALESCE(M.data_hora_emissao,M.criado_em) DESC,M.id DESC`,
 EDI:`SELECT E.id,E.numero_edi AS numero,E.status AS situacao,E.transportadora_nome AS transportadora,E.origem,E.observacao,E.criado_em,U.nome AS usuario,
 ${notas('logistica_edi_notas','edi_id=E.id AND V.ativo')},
 COALESCE((SELECT JSONB_AGG(DISTINCT C.numero_carga) FROM logistica_edi_notas X JOIN logistica_cargas C ON C.id=X.carga_id AND C.empresa_id=$1 WHERE X.edi_id=E.id AND X.ativo AND NOT X.excluido),'[]'::JSONB) AS cargas
 FROM logistica_edis_transportadora E LEFT JOIN usuarios U ON U.id=E.criado_por_usuario_id WHERE E.empresa_id=$1 AND NOT E.excluido AND UPPER(COALESCE(E.status,'')) NOT LIKE 'CANCEL%'
 AND EXISTS(SELECT 1 FROM logistica_edi_notas X JOIN ALVO A ON A.id=X.nota_id WHERE X.edi_id=E.id AND NOT X.excluido AND X.ativo) ORDER BY E.criado_em DESC,E.id DESC`
 };
 const cliente=await banco.connect();
 try{await cliente.query('BEGIN READ ONLY');await cliente.query("SET LOCAL statement_timeout='10000'");const r=await cliente.query(alvo+consultas[tipo],[empresa,JSON.stringify(chaves)]);await cliente.query('COMMIT');return {tipo,documentos:r.rows.map(d=>tipo==='MDFE'?estadoRealMdfeExpedicao(d):tipo==='CARGA'?{...d,mdfes:(d.mdfes??[]).map(estadoRealMdfeExpedicao)}:d),consultado_em:new Date().toISOString()};}
 catch(e){await cliente.query('ROLLBACK');throw e;}finally{cliente.release();}
}

export async function resumirOperacoesHubExpedicao(empresa:number,fatos:L[]){
 const unicos=(id:string,numero:string)=>[...new Map(fatos.filter(f=>f[id]).map(f=>[String(f[id]),{id:f[id],numero:f[numero]??f[id]}])).values()];
 const ids=[...new Set(fatos.filter(f=>f.mdfe_id).map(f=>Number(f.mdfe_id)))];
 const {rows}=ids.length?await banco.query(`SELECT ${manifesto('M')} AS dados FROM logistica_mdfes M
  WHERE M.empresa_id=$1 AND M.id=ANY($2::bigint[]) AND NOT M.excluido`,[empresa,ids]):{rows:[]};
 return {cargas:unicos('carga_id','numero_carga'),mdfes:rows.map(r=>estadoRealMdfeExpedicao(r.dados)),edis:unicos('edi_id','numero_edi')};
}
