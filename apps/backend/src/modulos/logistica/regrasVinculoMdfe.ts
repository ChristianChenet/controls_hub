// O cancelamento pode chegar pela integração em campos diferentes do cabeçalho.
// A nota conserva seu histórico, mas o documento cancelado não bloqueia outro MDF-e.
export function sqlMdfeNaoCancelado(alias:string){
 if(!/^[a-z][a-z0-9_]*$/i.test(alias))throw new Error('Alias de MDF-e inválido.');
 const cancelado=(a:string)=>`('CANCELADO' = ANY(ARRAY[UPPER(BTRIM(COALESCE(${a}.situacao_mdfe, ''))), UPPER(BTRIM(COALESCE(${a}.situacao, ''))), UPPER(BTRIM(COALESCE(${a}.status_transmissao, '')))]) OR 'CANCELADA' = ANY(ARRAY[UPPER(BTRIM(COALESCE(${a}.situacao_mdfe, ''))), UPPER(BTRIM(COALESCE(${a}.situacao, ''))), UPPER(BTRIM(COALESCE(${a}.status_transmissao, '')))]))`;
 return `NOT ${cancelado(alias)}
 AND NOT EXISTS (
   SELECT 1 FROM logistica_mdfe_eventos ev_cancel
   WHERE ev_cancel.empresa_id = ${alias}.empresa_id AND NOT ev_cancel.excluido
     AND UPPER(BTRIM(ev_cancel.tipo_evento)) = 'CANCELAMENTO'
     AND (ev_cancel.cstat IS NULL OR BTRIM(ev_cancel.cstat::TEXT) IN ('135', '155'))
     AND (ev_cancel.mdfe_id = ${alias}.id OR ev_cancel.solicitacao_mdfe_id = ${alias}.id
       OR (NULLIF(${alias}.chave_acesso, '') IS NOT NULL AND ev_cancel.chave_acesso = ${alias}.chave_acesso))
 )
 AND NOT EXISTS (
   SELECT 1 FROM logistica_mdfes md_cancel
   WHERE md_cancel.empresa_id = ${alias}.empresa_id AND NOT md_cancel.excluido
     AND NULLIF(${alias}.chave_acesso, '') IS NOT NULL
     AND md_cancel.chave_acesso = ${alias}.chave_acesso
     AND ${cancelado('md_cancel')}
 )`;
}
