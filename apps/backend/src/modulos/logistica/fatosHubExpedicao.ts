import {sqlMdfeNaoCancelado} from './regrasVinculoMdfe.js';

export const consultaDocumentosHubExpedicao=`
WITH VINCULADAS AS MATERIALIZED (
 SELECT X.nota_id FROM logistica_cargas_notas X JOIN logistica_cargas C ON C.id=X.carga_id WHERE C.empresa_id=$1
 UNION SELECT X.nota_id FROM logistica_mdfe_notas X JOIN logistica_mdfes M ON M.id=X.mdfe_id WHERE M.empresa_id=$1
 UNION SELECT X.nota_id FROM logistica_edi_notas X JOIN logistica_edis_transportadora E ON E.id=X.edi_id WHERE E.empresa_id=$1
), NOTAS AS MATERIALIZED (
 SELECT N.id,N.empresa_id,N.loja_emitente,N.serie,N.numero,N.chave_acesso,N.tipo_entrega,N.uf_local_entrega,N.uf_cliente FROM logistica_notas_fiscais N WHERE N.empresa_id=$1 AND NOT N.excluido
  AND UPPER(COALESCE(N.situacao_documento,'')) NOT LIKE 'CANCEL%'
  AND N.loja_emitente ~ '^[0-9]{1,8}$'
  AND (UPPER(N.tipo_entrega)='RETIRADA' OR N.id IN(SELECT nota_id FROM VINCULADAS))
  AND ($4::JSONB IS NULL OR EXISTS(SELECT 1 FROM JSONB_ARRAY_ELEMENTS($4::JSONB) J WHERE N.loja_emitente=J->>'filial' AND BTRIM(N.serie)=J->>'serie' AND N.numero=J->>'numero'))
  AND ($2::DATE IS NULL OR N.data_emissao IS NULL OR N.data_emissao >= $2::DATE)
  AND ($3::TEXT IS NULL OR N.numero_pedido=$3::TEXT OR NULLIF(N.numero_pedido,'') IS NULL)
), PASSAGENS_BASE AS (
 SELECT CN.nota_id,1 AS carga,0 AS mdfe,0 AS mdfe_emitido,0 AS edi
 FROM NOTAS N JOIN logistica_cargas_notas CN ON CN.nota_id=N.id JOIN logistica_cargas C ON C.id=CN.carga_id AND C.empresa_id=$1 WHERE $5::BOOL AND NOT COALESCE(CN.bloqueada,FALSE)
 UNION ALL
 SELECT MN.nota_id,0,1,CASE WHEN M.data_hora_autorizacao IS NOT NULL OR UPPER(COALESCE(M.situacao_mdfe,'')) IN('AUTORIZADO','ENCERRADO','PASSOU_FISCALIZACAO') THEN 1 ELSE 0 END,0
 FROM NOTAS N JOIN logistica_mdfe_notas MN ON MN.nota_id=N.id JOIN logistica_mdfes M ON M.id=MN.mdfe_id AND M.empresa_id=$1 WHERE $5::BOOL
 UNION ALL
 SELECT EN.nota_id,0,0,0,1 FROM NOTAS N JOIN logistica_edi_notas EN ON EN.nota_id=N.id
 JOIN logistica_edis_transportadora E ON E.id=EN.edi_id AND E.empresa_id=$1 WHERE $5::BOOL
), PASSAGENS AS (
 SELECT nota_id,MAX(carga) AS passou_carga,MAX(mdfe) AS passou_mdfe,MAX(mdfe_emitido) AS passou_mdfe_emitido,MAX(edi) AS passou_edi FROM PASSAGENS_BASE GROUP BY nota_id
), CARGAS AS (
 SELECT DISTINCT ON(CN.nota_id) CN.nota_id,C.id,C.numero_carga,CN.criado_em,C.encerrada,CN.criado_por_usuario_id
 FROM NOTAS N JOIN logistica_cargas_notas CN ON CN.nota_id=N.id AND NOT CN.excluido AND NOT COALESCE(CN.bloqueada,FALSE)
 JOIN logistica_cargas C ON C.id=CN.carga_id AND C.empresa_id=$1 AND NOT C.excluido
 ORDER BY CN.nota_id,CN.criado_em DESC,C.id DESC
), MDFES_VALIDOS AS MATERIALIZED (
 SELECT M.* FROM logistica_mdfes M WHERE M.empresa_id=$1 AND NOT M.excluido AND ${sqlMdfeNaoCancelado('M')}
), MDFES AS (
 SELECT DISTINCT ON(MN.nota_id) MN.nota_id,M.*,
  ('AUTORIZADO'=ANY(ARRAY[UPPER(COALESCE(M.situacao_mdfe,'')),UPPER(COALESCE(M.situacao,'')),UPPER(COALESCE(M.status_transmissao,''))]) OR UPPER(COALESCE(M.situacao_mdfe,'')) IN('ENCERRADO','ENCERRADA','PASSOU_FISCALIZACAO') OR M.data_hora_autorizacao IS NOT NULL) AS autorizado
 FROM NOTAS N JOIN logistica_mdfe_notas MN ON MN.nota_id=N.id AND NOT MN.excluido
 JOIN MDFES_VALIDOS M ON M.id=MN.mdfe_id
 ORDER BY MN.nota_id,MN.ativo_operacional DESC,M.criado_em DESC,M.id DESC
), EDIS AS (
 SELECT DISTINCT ON(EN.nota_id) EN.nota_id,E.id,E.numero_edi,E.status,EN.criado_em,EN.criado_por_usuario_id
 FROM NOTAS N JOIN logistica_edi_notas EN ON EN.nota_id=N.id AND EN.ativo AND NOT EN.excluido
 JOIN logistica_edis_transportadora E ON E.id=EN.edi_id AND E.empresa_id=$1 AND NOT E.excluido AND UPPER(COALESCE(E.status,'')) NOT LIKE 'CANCEL%'
 ORDER BY EN.nota_id,EN.criado_em DESC,E.id DESC
)
SELECT N.id AS nota_id,N.loja_emitente AS filial,N.serie,N.numero,N.chave_acesso,N.tipo_entrega,
 PS.passou_carga,PS.passou_mdfe,PS.passou_mdfe_emitido,PS.passou_edi,
 C.id AS carga_id,C.numero_carga,C.criado_em AS carga_em,C.encerrada AS carga_encerrada,U.nome AS carga_usuario,
 M.id AS mdfe_id,COALESCE(M.numero_mdfe,M.numero) AS mdfe_numero,
 CASE WHEN M.autorizado THEN COALESCE(M.data_hora_autorizacao,M.data_hora_emissao,M.criado_em) ELSE M.criado_em END AS mdfe_em,
 M.autorizado AS mdfe_autorizado,UM.nome AS mdfe_usuario,
 E.id AS edi_id,E.numero_edi,E.status AS edi_status,E.criado_em AS edi_em,UE.nome AS edi_usuario,
 EXISTS(SELECT 1 FROM logistica_percursos_uf P WHERE P.empresa_id=N.empresa_id AND P.uf_destino=COALESCE(NULLIF(N.uf_local_entrega,''),N.uf_cliente) AND P.gera_mdfe AND P.ativo AND NOT P.excluido)
   AND UPPER(BTRIM(N.serie)) NOT IN('R','PV') AS exige_mdfe
FROM NOTAS N LEFT JOIN PASSAGENS PS ON PS.nota_id=N.id LEFT JOIN CARGAS C ON C.nota_id=N.id LEFT JOIN MDFES M ON M.nota_id=N.id LEFT JOIN EDIS E ON E.nota_id=N.id
LEFT JOIN usuarios U ON U.id=C.criado_por_usuario_id LEFT JOIN usuarios UM ON UM.id=M.criado_por_usuario_id LEFT JOIN usuarios UE ON UE.id=E.criado_por_usuario_id
WHERE PS.nota_id IS NOT NULL OR C.id IS NOT NULL OR M.id IS NOT NULL OR E.id IS NOT NULL OR UPPER(N.tipo_entrega)='RETIRADA'
`;

export function xmlDocumentosExpedicao(rows:Record<string,any>[]){
 const escape=(v:unknown)=>String(v??'').replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
 return '<documentos>'+rows.map(r=>'<d '+Object.entries(r).map(([k,v])=>k+'="'+escape(v instanceof Date?v.toISOString():typeof v==='boolean'?v?1:0:v)+'"').join(' ')+'/>').join('')+'</documentos>';
}
