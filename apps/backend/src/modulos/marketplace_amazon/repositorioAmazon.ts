import { banco } from '../../banco/conexao.js';
import { extrairIdPedidoAmazon } from './regrasAmazon.js';

// Observações legadas do DECIS podem terminar com NUL, proibido em JSONB.
// A limpeza ocorre somente na cópia destinada ao histórico PostgreSQL.
export function jsonHistoricoAmazon(dados: unknown) {
  return JSON.stringify(dados, (_chave, valor) => typeof valor === 'string' ? valor.replace(/\u0000/g, '') : valor);
}

export async function eventoAmazon(mensagem: string, etapa: string, resultado: string, descricao: string, dados: unknown = {}) {
  await banco.query(`INSERT INTO marketplace_amazon_eventos(mensagem_id,etapa,resultado,descricao,dados)
    VALUES($1,$2,$3,$4,$5)`, [mensagem, etapa, resultado, descricao, jsonHistoricoAmazon(dados)]);
}

export async function recuperarIdentificadoresAmazon(empresa: number) {
  const registros = (await banco.query(`SELECT id,corpo FROM marketplace_amazon_mensagens
    WHERE empresa_id=$1 AND pedido_amazon IS NULL AND status IN('ERRO','PENDENTE')`, [empresa])).rows;
  for (const registro of registros) {
    const pedido = extrairIdPedidoAmazon(registro.corpo);
    if (!pedido) continue;
    const alteracao = await banco.query(`UPDATE marketplace_amazon_mensagens SET pedido_amazon=$3,atualizado_em=NOW()
      WHERE empresa_id=$1 AND id=$2 AND pedido_amazon IS NULL`, [empresa, registro.id, pedido]);
    if (alteracao.rowCount) await eventoAmazon(String(registro.id), 'IDENTIFICACAO', 'SUCESSO',
      'Número do pedido recuperado do e-mail para permitir a busca no portal.', { pedidoAmazon: pedido });
  }
}

export async function listarAmazon(empresa: number, status: string, busca: string, pagina: number) {
  const parametros = [empresa, status, busca];
  const filtro = `empresa_id=$1 AND ($2='' OR status=$2)
    AND ($3='' OR pedido_amazon ILIKE '%' || $3 || '%' OR pedido_decis::TEXT=$3 OR assunto ILIKE '%' || $3 || '%')`;
  const [linhas, resumo, execucoes] = await Promise.all([
    banco.query(`SELECT id,pedido_amazon,pedido_decis,status,etapa,motivo,assunto,tentativas,
      financeiro_confirmado,criado_em,atualizado_em,finalizado_em,COUNT(*) OVER() AS total
      FROM marketplace_amazon_mensagens WHERE ${filtro}
      ORDER BY atualizado_em DESC,id DESC LIMIT 40 OFFSET $4`, [...parametros, (pagina - 1) * 40]),
    banco.query(`SELECT status,COUNT(*)::INT AS quantidade FROM marketplace_amazon_mensagens
      WHERE empresa_id=$1 GROUP BY status`, [empresa]),
    banco.query('SELECT * FROM marketplace_amazon_execucoes WHERE empresa_id=$1 ORDER BY id DESC LIMIT 5', [empresa])
  ]);
  return { mensagens: linhas.rows, resumo: resumo.rows, execucoes: execucoes.rows, pagina, total: Number(linhas.rows[0]?.total ?? 0) };
}

export async function detalheAmazon(empresa: number, id: string) {
  const mensagem = (await banco.query('SELECT * FROM marketplace_amazon_mensagens WHERE empresa_id=$1 AND id=$2', [empresa, id])).rows[0];
  if (!mensagem) return null;
  const eventos = (await banco.query('SELECT * FROM marketplace_amazon_eventos WHERE mensagem_id=$1 ORDER BY id', [id])).rows;
  return { mensagem, eventos };
}
