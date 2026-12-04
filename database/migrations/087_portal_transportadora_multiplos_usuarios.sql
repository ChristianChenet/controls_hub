ALTER TABLE transportadoras_acessos
  DROP CONSTRAINT IF EXISTS transportadoras_acessos_transportadora_unico;

DO $$
DECLARE
  acesso RECORD;
  email_individual TEXT;
BEGIN
  FOR acesso IN
    SELECT *
    FROM transportadoras_acessos
    WHERE email ~ '[;,]'
  LOOP
    DELETE FROM transportadoras_acessos WHERE id = acesso.id;
    FOR email_individual IN
      SELECT DISTINCT LOWER(TRIM(valor))
      FROM REGEXP_SPLIT_TO_TABLE(acesso.email, '\s*[;,]\s*') AS valor
      WHERE TRIM(valor) <> ''
    LOOP
      INSERT INTO transportadoras_acessos (
        transportadora_id, email, senha_hash, ativo, ultimo_acesso_em,
        criado_em, criado_por_usuario_id, alterado_em, alterado_por_usuario_id
      ) VALUES (
        acesso.transportadora_id, email_individual, acesso.senha_hash, acesso.ativo,
        acesso.ultimo_acesso_em, acesso.criado_em, acesso.criado_por_usuario_id,
        acesso.alterado_em, acesso.alterado_por_usuario_id
      )
      ON CONFLICT (email) DO NOTHING;
    END LOOP;
  END LOOP;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_transportadoras_acessos_transportadora_email
  ON transportadoras_acessos (transportadora_id, LOWER(email));

