BEGIN;
CREATE TABLE IF NOT EXISTS logistica_seminovos_fotos (
 apontamento_id bigint PRIMARY KEY REFERENCES logistica_seminovos(id) ON DELETE RESTRICT,
 conteudo bytea NOT NULL CHECK(octet_length(conteudo) BETWEEN 4 AND 700000),
 sha256 text NOT NULL CHECK(length(sha256)=64),
 registrado_em timestamptz NOT NULL DEFAULT now()
);
DO $$
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('wms:avaria:1',0));
 IF NOT EXISTS(SELECT 1 FROM logistica_avarias WHERE empresa_id=1 AND lower(trim(descricao))='aguardando análise') THEN
  INSERT INTO logistica_avarias(empresa_id,codigo,descricao,desconto_percentual,custo_fixo,acrescimo_custo_percentual,observacao,ativo,preco_base)
   SELECT 1,COALESCE(MAX(codigo),0)+1,'Aguardando Análise',0,0,0,'',TRUE,'PRECO_VENDA' FROM logistica_avarias WHERE empresa_id=1;
 END IF;
END $$;
COMMIT;
