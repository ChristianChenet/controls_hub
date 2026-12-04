import { banco, consultar, consultarUm } from '../../banco/conexao.js';

export async function obterIdentidadePortalTransportadora() {
  return consultarUm(
    `SELECT
      COALESCE(NULLIF(nome_exibido, ''), NULLIF(nome_fantasia, ''), razao_social) AS nome,
      caminho_logo AS logo,
      caminho_imagem_fundo AS fundo,
      cor_primaria,
      cor_secundaria,
      cor_apoio
    FROM empresas
    WHERE ativa = TRUE
      AND excluido = FALSE
    ORDER BY id ASC
    LIMIT 1`
  );
}

export async function gerarAcessoPortalTransportadora(transportadoraId: number, usuarioId: number) {
  const transportadora = await consultarUm<{
    id: number;
    nome: string;
    email: string | null;
    documento: string | null;
  }>(
    `SELECT
      id,
      COALESCE(NULLIF(nome_fantasia, ''), razao_social) AS nome,
      NULLIF(LOWER(TRIM(email)), '') AS email,
      documento
    FROM transportadoras
    WHERE id = $1
      AND ativa = TRUE
      AND excluido = FALSE`,
    [transportadoraId]
  );

  if (!transportadora) {
    throw new Error('Transportadora não encontrada ou inativa.');
  }
  if (!transportadora.email) {
    throw new Error('Informe o e-mail da transportadora antes de gerar o acesso.');
  }

  const documento = String(transportadora.documento ?? '').replace(/\D/g, '');
  if (documento.length < 5) {
    throw new Error('Informe um CNPJ válido para gerar a senha inicial.');
  }
  const senhaInicial = documento.slice(0, 5);
  const emails = Array.from(new Set(
    transportadora.email
      .split(/[;,]/)
      .map((email) => email.trim().toLowerCase())
      .filter((email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
  ));
  if (!emails.length) {
    throw new Error('Nenhum e-mail válido foi encontrado no cadastro da transportadora.');
  }

  const cliente = await banco.connect();
  try {
    await cliente.query('BEGIN');
    const conflito = await cliente.query<{ email: string }>(
      `SELECT email
      FROM transportadoras_acessos
      WHERE LOWER(email) = ANY($1::TEXT[])
        AND transportadora_id <> $2
      LIMIT 1`,
      [emails, transportadora.id]
    );
    if (conflito.rows[0]) {
      throw new Error(`O e-mail ${conflito.rows[0].email} já pertence a outra transportadora.`);
    }

    await cliente.query(
      `UPDATE transportadoras_acessos
      SET ativo = FALSE,
        alterado_em = NOW(),
        alterado_por_usuario_id = $2
      WHERE transportadora_id = $1
        AND NOT (LOWER(email) = ANY($3::TEXT[]))`,
      [transportadora.id, usuarioId, emails]
    );

    const usuarios = [];
    for (const email of emails) {
      const resultado = await cliente.query<{ id: number; email: string }>(
        `INSERT INTO transportadoras_acessos (
          transportadora_id, email, senha_hash, ativo, criado_por_usuario_id
        ) VALUES ($1, $2, CRYPT($3, GEN_SALT('bf')), TRUE, $4)
        ON CONFLICT (email) DO UPDATE SET
          transportadora_id = EXCLUDED.transportadora_id,
          senha_hash = EXCLUDED.senha_hash,
          ativo = TRUE,
          alterado_em = NOW(),
          alterado_por_usuario_id = $4
        RETURNING id, email`,
        [transportadora.id, email, senhaInicial, usuarioId]
      );
      usuarios.push({ ...resultado.rows[0], senha_inicial: senhaInicial });
    }
    await cliente.query('COMMIT');

    return {
      id: usuarios[0]?.id,
      transportadora_id: transportadora.id,
      transportadora_nome: transportadora.nome,
      senha_inicial: senhaInicial,
      email: emails.join('; '),
      usuarios
    };
  } catch (error) {
    await cliente.query('ROLLBACK');
    throw error;
  } finally {
    cliente.release();
  }
}

export async function autenticarPortalTransportadora(email: string, senha: string) {
  return consultarUm<{
    acesso_id: number;
    transportadora_id: number;
    email: string;
    transportadora_nome: string;
  }>(
    `SELECT
      a.id AS acesso_id,
      a.transportadora_id,
      a.email,
      COALESCE(NULLIF(t.nome_fantasia, ''), t.razao_social) AS transportadora_nome
    FROM transportadoras_acessos a
    INNER JOIN transportadoras t ON t.id = a.transportadora_id
    WHERE EXISTS (
      SELECT 1
      FROM REGEXP_SPLIT_TO_TABLE(a.email, '\\s*[;,]\\s*') AS email_autorizado
      WHERE LOWER(TRIM(email_autorizado)) = LOWER(TRIM($1))
    )
      AND a.ativo = TRUE
      AND t.ativa = TRUE
      AND t.excluido = FALSE
      AND a.senha_hash = CRYPT($2, a.senha_hash)`,
    [email, senha]
  );
}

export async function registrarAcessoPortalTransportadora(acessoId: number) {
  await consultar(
    `UPDATE transportadoras_acessos
    SET ultimo_acesso_em = NOW()
    WHERE id = $1`,
    [acessoId]
  );
}

export async function listarCotacoesPortalTransportadora(transportadoraId: number) {
  return consultar(
    `WITH tokens_recentes AS (
      SELECT DISTINCT ON (tok.empresa_id, tok.tipo_documento, tok.numero_documento, tok.codigo_chave)
        tok.token_hash,
        tok.empresa_id,
        tok.tipo_documento,
        tok.numero_documento,
        tok.codigo_chave,
        tok.url_publica,
        tok.gerado_em,
        tok.expira_em,
        tok.status,
        tok.utilizado
      FROM cotacoes_frete_tokens tok
      WHERE tok.transportadora_id = $1
        AND tok.gerado_em >= NOW() - INTERVAL '30 days'
      ORDER BY tok.empresa_id, tok.tipo_documento, tok.numero_documento, tok.codigo_chave, tok.gerado_em DESC, tok.token_hash DESC
    )
    SELECT
      tr.token_hash AS token_id,
      tr.tipo_documento,
      tr.numero_documento,
      c.numero_pedido,
      tr.codigo_chave,
      c.nome_destinatario,
      c.cidade_destino,
      c.uf_destino,
      c.valor_mercadoria,
      c.peso_real,
      c.volumes_total,
      c.cubagem_total,
      tr.url_publica,
      tr.gerado_em,
      tr.expira_em,
      CASE
        WHEN tr.status = 'EXPIRADO' OR (tr.expira_em IS NOT NULL AND tr.expira_em < NOW()) THEN 'EXPIRADA'
        ELSE 'PENDENTE'
      END AS situacao
    FROM tokens_recentes tr
    INNER JOIN cotacoes_frete c
      ON c.empresa_id = tr.empresa_id
     AND c.tipo_documento = tr.tipo_documento
     AND c.numero_documento = tr.numero_documento
     AND c.codigo_chave = tr.codigo_chave
    WHERE tr.utilizado = FALSE
      AND tr.status IN ('ATIVO', 'EXPIRADO')
      AND COALESCE(c.excluido, FALSE) = FALSE
      AND c.transportadora_escolhida_id IS NULL
      AND UPPER(COALESCE(c.status, '')) NOT IN ('TRANSPORTADORA_ESCOLHIDA', 'CTE_EMITIDO', 'COTACAO_CANCELADA', 'CANCELADA')
      AND NOT EXISTS (
        SELECT 1
        FROM cotacoes_frete_transportadoras resposta
        WHERE resposta.empresa_id = tr.empresa_id
          AND resposta.tipo_documento = tr.tipo_documento
          AND resposta.numero_documento = tr.numero_documento
          AND resposta.codigo_chave = tr.codigo_chave
          AND resposta.transportadora_id = $1
          AND UPPER(COALESCE(resposta.origem_cotacao, '')) IN ('EXTERNA', 'LINK')
          AND (
            resposta.respondida_em IS NOT NULL
            OR UPPER(COALESCE(resposta.status, '')) IN ('RESPONDIDA', 'COTADA', 'COTACAO_TRANSPORTADORA_RECEBIDA')
          )
      )
    ORDER BY
      CASE WHEN tr.expira_em IS NULL OR tr.expira_em >= NOW() THEN 0 ELSE 1 END,
      COALESCE(tr.expira_em, tr.gerado_em + INTERVAL '365 days') ASC,
      tr.gerado_em DESC`,
    [transportadoraId]
  );
}

