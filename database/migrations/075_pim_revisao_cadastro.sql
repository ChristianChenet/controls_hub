BEGIN;
CREATE TABLE IF NOT EXISTS pim_revisoes_cadastro (
  id BIGSERIAL PRIMARY KEY,
  empresa_id BIGINT NOT NULL REFERENCES empresas(id),
  produto_id BIGINT NOT NULL REFERENCES produtos(id),
  usuario_id BIGINT NOT NULL REFERENCES usuarios(id),
  usuario_nome TEXT NOT NULL,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  chave_confirmacao UUID NOT NULL,
  hash_conteudo TEXT NOT NULL,
  snapshot JSONB NOT NULL,
  atributos_vazios TEXT[] NOT NULL,
  ciente_vazios BOOLEAN NOT NULL,
  observacao TEXT NOT NULL DEFAULT '',
  ip_origem INET,
  agente_usuario TEXT,
  UNIQUE (empresa_id, chave_confirmacao)
);
CREATE INDEX IF NOT EXISTS pim_revisoes_produto_data ON pim_revisoes_cadastro(empresa_id, produto_id, id DESC);
CREATE TABLE IF NOT EXISTS pim_aprovacoes_solicitacoes (
  id BIGSERIAL PRIMARY KEY,
  empresa_id BIGINT NOT NULL REFERENCES empresas(id),
  produto_id BIGINT NOT NULL REFERENCES produtos(id),
  revisao_id BIGINT NOT NULL UNIQUE REFERENCES pim_revisoes_cadastro(id),
  etapa TEXT NOT NULL DEFAULT 'REVISADO',
  vigente BOOLEAN NOT NULL DEFAULT TRUE,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  alterado_em TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE IF NOT EXISTS pim_revisoes_estado (
  empresa_id BIGINT NOT NULL REFERENCES empresas(id),
  produto_id BIGINT NOT NULL REFERENCES produtos(id),
  revisao_id BIGINT NOT NULL REFERENCES pim_revisoes_cadastro(id),
  vigente BOOLEAN NOT NULL DEFAULT TRUE,
  etapa TEXT NOT NULL DEFAULT 'REVISADO' CHECK (etapa IN ('REVISADO','EM_ANALISE','APROVADO')),
  versao BIGINT NOT NULL DEFAULT 1,
  invalidado_em TIMESTAMPTZ,
  motivo TEXT,
  PRIMARY KEY (empresa_id, produto_id)
);
ALTER TABLE pim_revisoes_estado ADD COLUMN IF NOT EXISTS bloqueado BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE pim_revisoes_estado ADD COLUMN IF NOT EXISTS solicitacao_id BIGINT REFERENCES pim_aprovacoes_solicitacoes(id);
ALTER TABLE pim_revisoes_estado DROP CONSTRAINT IF EXISTS pim_revisoes_estado_etapa_check;
ALTER TABLE pim_revisoes_estado ADD CONSTRAINT pim_revisoes_estado_etapa_check CHECK(etapa IN ('REVISADO','EM_ANALISE','APROVADO','CANCELADO','NAO_APROVADO'));

CREATE OR REPLACE FUNCTION pim_sincronizar_solicitacao() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  UPDATE pim_aprovacoes_solicitacoes SET etapa=NEW.etapa,vigente=NEW.vigente,alterado_em=clock_timestamp() WHERE id=NEW.solicitacao_id;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS pim_solicitacao_estado ON pim_revisoes_estado;
CREATE TRIGGER pim_solicitacao_estado AFTER INSERT OR UPDATE ON pim_revisoes_estado FOR EACH ROW EXECUTE FUNCTION pim_sincronizar_solicitacao();

CREATE OR REPLACE FUNCTION pim_bloquear_edicao_revisada() RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE p BIGINT;
BEGIN
  IF TG_TABLE_NAME='produtos' THEN
    IF OLD.fiscal_comercial->'ComparacaoConcorrentes'->'Consolidado' IS NOT DISTINCT FROM NEW.fiscal_comercial->'ComparacaoConcorrentes'->'Consolidado' THEN RETURN NEW; END IF;
    p:=NEW.id;
  ELSIF TG_TABLE_NAME='ativos_digitais' THEN
    IF EXISTS(SELECT 1 FROM ativos_digitais_produtos_vinculos v JOIN pim_revisoes_estado e ON e.produto_id=v.produto_id WHERE v.ativo_digital_id=OLD.id AND e.bloqueado) THEN
      RAISE EXCEPTION 'Material de cadastro revisado bloqueado. Reabra a revisao antes de alterar.';
    END IF;
    RETURN COALESCE(NEW,OLD);
  ELSE p:=CASE WHEN TG_OP='DELETE' THEN OLD.produto_id ELSE NEW.produto_id END;
  END IF;
  IF EXISTS(SELECT 1 FROM pim_revisoes_estado WHERE produto_id=p AND bloqueado) THEN
    RAISE EXCEPTION 'Cadastro revisado bloqueado. Reabra a revisao antes de alterar o consolidado ou os materiais.';
  END IF;
  RETURN COALESCE(NEW,OLD);
END;
$$;
DROP TRIGGER IF EXISTS pim_bloqueio_consolidado ON produtos;
CREATE TRIGGER pim_bloqueio_consolidado BEFORE UPDATE ON produtos FOR EACH ROW EXECUTE FUNCTION pim_bloquear_edicao_revisada();
DROP TRIGGER IF EXISTS pim_bloqueio_materiais ON ativos_digitais_produtos_vinculos;
CREATE TRIGGER pim_bloqueio_materiais BEFORE INSERT OR UPDATE OR DELETE ON ativos_digitais_produtos_vinculos FOR EACH ROW EXECUTE FUNCTION pim_bloquear_edicao_revisada();
DROP TRIGGER IF EXISTS pim_bloqueio_ativo ON ativos_digitais;
CREATE TRIGGER pim_bloqueio_ativo BEFORE UPDATE OR DELETE ON ativos_digitais FOR EACH ROW EXECUTE FUNCTION pim_bloquear_edicao_revisada();
CREATE TABLE IF NOT EXISTS pim_aprovacoes_eventos (
  id BIGSERIAL PRIMARY KEY,
  empresa_id BIGINT NOT NULL REFERENCES empresas(id),
  produto_id BIGINT NOT NULL REFERENCES produtos(id),
  revisao_id BIGINT NOT NULL REFERENCES pim_revisoes_cadastro(id),
  usuario_id BIGINT REFERENCES usuarios(id),
  usuario_nome TEXT NOT NULL,
  etapa_anterior TEXT,
  etapa_nova TEXT NOT NULL,
  ciente_vazios BOOLEAN NOT NULL DEFAULT FALSE,
  observacao TEXT NOT NULL,
  ip_origem INET,
  agente_usuario TEXT,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS pim_aprovacoes_produto_data ON pim_aprovacoes_eventos(empresa_id,produto_id,id DESC);
INSERT INTO acoes(codigo,nome,descricao,ativo) VALUES
  ('PIM_REVISAR_CADASTRO','PIM - Revisar Cadastro','Confirma consolidado, imagens, manuais e ciencia de atributos vazios.',TRUE)
ON CONFLICT(codigo) DO NOTHING;
CREATE OR REPLACE FUNCTION pim_proteger_revisao() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'O historico de revisoes e imutavel; registre uma nova revisao.'; END;
$$;
DROP TRIGGER IF EXISTS pim_revisao_imutavel ON pim_revisoes_cadastro;
CREATE TRIGGER pim_revisao_imutavel BEFORE UPDATE OR DELETE ON pim_revisoes_cadastro FOR EACH ROW EXECUTE FUNCTION pim_proteger_revisao();
DROP TRIGGER IF EXISTS pim_aprovacao_imutavel ON pim_aprovacoes_eventos;
CREATE TRIGGER pim_aprovacao_imutavel BEFORE UPDATE OR DELETE ON pim_aprovacoes_eventos FOR EACH ROW EXECUTE FUNCTION pim_proteger_revisao();

CREATE OR REPLACE FUNCTION pim_invalidar_revisao() RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
  anterior JSONB := CASE WHEN TG_OP <> 'INSERT' THEN to_jsonb(OLD) ELSE '{}'::JSONB END;
  atual JSONB := CASE WHEN TG_OP <> 'DELETE' THEN to_jsonb(NEW) ELSE anterior END;
  empresa BIGINT;
  produto BIGINT;
  causa TEXT := TG_TABLE_NAME || ':' || TG_OP;
  estado RECORD;
BEGIN
  IF TG_OP = 'UPDATE' AND anterior = atual THEN RETURN NEW; END IF;
  IF TG_TABLE_NAME = 'produtos' THEN
    IF TG_OP = 'UPDATE' AND (anterior - ARRAY['alterado_em','alterado_por_usuario_id']) = (atual - ARRAY['alterado_em','alterado_por_usuario_id']) THEN RETURN NEW; END IF;
    empresa := (atual->>'empresa_id')::BIGINT; produto := (atual->>'id')::BIGINT;
  ELSIF TG_TABLE_NAME = 'pim_comparacao_registros' THEN
    IF TG_OP = 'UPDATE' AND anterior->'dados' = atual->'dados' AND anterior->'anuncio_url' IS NOT DISTINCT FROM atual->'anuncio_url' THEN RETURN NEW; END IF;
    empresa := (atual->>'empresa_id')::BIGINT; produto := (atual->>'produto_id')::BIGINT;
  ELSIF TG_TABLE_NAME = 'ativos_digitais_produtos_vinculos' THEN
    produto := (atual->>'produto_id')::BIGINT;
    SELECT empresa_id INTO empresa FROM produtos WHERE id = produto;
  ELSIF TG_TABLE_NAME = 'ativos_digitais' THEN
    FOR estado IN SELECT produto_id FROM ativos_digitais_produtos_vinculos WHERE ativo_digital_id = (atual->>'id')::BIGINT LOOP
      UPDATE pim_revisoes_estado SET vigente = FALSE, etapa = 'REVISADO', versao = versao + 1, invalidado_em = clock_timestamp(), motivo = causa WHERE produto_id = estado.produto_id AND vigente;
      IF FOUND THEN INSERT INTO auditorias(empresa_id,modulo_codigo,tipo_evento,tabela_afetada,registro_id,descricao,dados_novos)
        VALUES ((atual->>'empresa_id')::BIGINT,'CADASTRO_PRODUTO_CENTRAL','REVISAO_INVALIDADA',TG_TABLE_NAME,estado.produto_id,'Material alterado apos a revisao.',jsonb_build_object('origem',causa)); END IF;
    END LOOP;
    RETURN COALESCE(NEW,OLD);
  ELSE
    empresa := (atual->>'empresa_id')::BIGINT;
  END IF;
  FOR estado IN UPDATE pim_revisoes_estado SET vigente = FALSE, etapa = 'REVISADO', versao = versao + 1, invalidado_em = clock_timestamp(), motivo = causa
    WHERE empresa_id = empresa AND (produto IS NULL OR produto_id = produto) AND vigente RETURNING * LOOP
    INSERT INTO auditorias(empresa_id,modulo_codigo,tipo_evento,tabela_afetada,registro_id,descricao,dados_novos)
      VALUES (estado.empresa_id,'CADASTRO_PRODUTO_CENTRAL','REVISAO_INVALIDADA',TG_TABLE_NAME,estado.produto_id,
      'Cadastro voltou para revisao apos alteracao dos dados.',jsonb_build_object('revisao_id',estado.revisao_id,'origem',causa,'invalidado_em',estado.invalidado_em));
  END LOOP;
  RETURN COALESCE(NEW,OLD);
END;
$$;
DO $$ DECLARE tabela TEXT; BEGIN
  FOREACH tabela IN ARRAY ARRAY['produtos','pim_comparacao_registros','pim_comparacao_fontes','pim_comparacao_atributos','atributos','atributos_grupos','ativos_digitais','ativos_digitais_produtos_vinculos'] LOOP
    IF to_regclass('public.' || tabela) IS NOT NULL THEN
      EXECUTE format('DROP TRIGGER IF EXISTS pim_revisao_invalidar ON %I',tabela);
      EXECUTE format('CREATE TRIGGER pim_revisao_invalidar AFTER INSERT OR UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION pim_invalidar_revisao()',tabela);
    END IF;
  END LOOP;
END $$;
COMMIT;
