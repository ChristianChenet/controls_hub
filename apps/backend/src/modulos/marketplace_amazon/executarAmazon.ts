import { createHash } from 'node:crypto';
import { ImapFlow } from 'imapflow';
import { simpleParser } from 'mailparser';
import { banco } from '../../banco/conexao.js';
import { abrirDecisAmazon, importarFinanceiro } from './decisAmazon.js';
import { atualizarCadastro } from './cadastroAmazon.js';
import { extrairAmazon, extrairIdPedidoAmazon } from './regrasAmazon.js';
import { eventoAmazon, jsonHistoricoAmazon, recuperarIdentificadoresAmazon } from './repositorioAmazon.js';
import { credenciaisAmazon } from './configuracaoAmazon.js';
import { identificarEmailAmazon } from './emailAmazon.js';

export async function executarAmazon(empresa: number, simular: boolean, pedidoAmazon?: string) {
  const controle = await banco.connect();
  let imap: ImapFlow | undefined;
  let pool: Awaited<ReturnType<typeof abrirDecisAmazon>> | undefined;
  const resultados: Record<string, unknown>[] = [];
  let bloqueado = false;
  let execucao: string | undefined;
  let erroExecucao: string | null = null;
  try {
    bloqueado = (await controle.query('SELECT pg_try_advisory_lock(9996,$1) AS bloqueado', [empresa])).rows[0].bloqueado;
    if (!bloqueado) return { ocupado: true, resultados };
    execucao = String((await controle.query('INSERT INTO marketplace_amazon_execucoes(empresa_id,simulacao) VALUES($1,$2) RETURNING id', [empresa, simular])).rows[0].id);
    await recuperarIdentificadoresAmazon(empresa);
    const config = await credenciaisAmazon(empresa);
    if (!config.senha) throw new Error('Configure a senha do e-mail em Business Intelligence → Configurações → Integração Amazon');
    imap = new ImapFlow({
      host: config.host, port: config.porta, secure: true,
      auth: { user: config.email, pass: config.senha },
      logger: false, connectionTimeout: 15000, socketTimeout: 60000
    });
    await imap.connect();
    const destino = config.pasta;
    const pastas = await imap.list();
    if (!pastas.some(pasta => pasta.path === destino)) throw new Error('Pasta IMAP ausente: ' + destino);
    const pendentes = (await banco.query(`SELECT id,chave_mensagem,dados_decis FROM marketplace_amazon_mensagens
      WHERE empresa_id=$1 AND status IN('PENDENTE','ERRO')
      AND (financeiro_confirmado OR dados_decis->>'status'='FATURADO') ORDER BY id`, [empresa])).rows;
    if (!simular && pendentes.length) {
      const travaDestino = await imap.getMailboxLock(destino);
      try {
        for (const pendente of pendentes) {
          if (!pendente.chave_mensagem.startsWith('<')) continue;
          const encontrados = await imap.search({ header: { 'Message-ID': pendente.chave_mensagem } }, { uid: true });
          if (!encontrados || !encontrados.length) continue;
          await imap.messageFlagsAdd(encontrados, ['\\Seen'], { uid: true });
          await eventoAmazon(String(pendente.id), 'EMAIL', 'SUCESSO', 'Finalização recuperada. Mensagem já estava na pasta de destino.');
          await banco.query(`UPDATE marketplace_amazon_mensagens SET status=$2,etapa='FINALIZADO',motivo=NULL,
            pasta_destino=$3,atualizado_em=NOW(),finalizado_em=NOW() WHERE id=$1`,
            [pendente.id, pendente.dados_decis.status === 'FATURADO' ? 'FATURADO' : 'SUCESSO', destino]);
        }
      } finally { travaDestino.release(); }
    }
    pool = await abrirDecisAmazon(empresa);
    const lock = await imap.getMailboxLock('INBOX');
    try {
      const mailbox = imap.mailbox;
      if (!mailbox) throw new Error('Caixa de entrada indisponível');
      const validade = String(mailbox.uidValidity);
      // A busca BODY do servidor não encontra alguns pedidos presentes em HTML.
      // Busca por pasta e aplica o filtro exato após decodificar cada mensagem.
      const uids = await imap.search({ all: true }, { uid: true });
      if (!uids) return { resultados };
      // Processa a janela completa para pedidos pendentes antigos não bloquearem os novos.
      const candidatos = pedidoAmazon ? [...uids].reverse() : uids;
      for (const uid of candidatos) {
        let id: string | undefined;
        try {
          const mensagem = await imap.fetchOne(uid, { source: true }, { uid: true });
          if (!mensagem || !mensagem.source) continue;
          const email = await simpleParser(mensagem.source);
          const identificado = identificarEmailAmazon(email);
          if (!identificado) continue;
          const corpo = identificado.corpo;
          if (pedidoAmazon && !corpo.split(/\r?\n/).some(linha => linha.trim() === 'ID do pedido: ' + pedidoAmazon)) continue;
          const remetentes = email.from?.value.map(valor => valor.address ?? '') ?? [];
          const chave = email.messageId ?? 'sha256:' + createHash('sha256').update(mensagem.source).digest('hex');
          const idAmazon = extrairIdPedidoAmazon(corpo);
          const registro = await banco.query(`INSERT INTO marketplace_amazon_mensagens(empresa_id,chave_mensagem,remetente,assunto,corpo,pedido_amazon)
            VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(empresa_id,chave_mensagem)
            DO UPDATE SET atualizado_em=NOW(),pedido_amazon=COALESCE(marketplace_amazon_mensagens.pedido_amazon,EXCLUDED.pedido_amazon)
            RETURNING id,financeiro_confirmado,pedido_amazon`,
            [empresa, chave, remetentes.join(', '), email.subject ?? '', identificado.corpoRecebido, idAmazon]);
          id = String(registro.rows[0].id);
          if (idAmazon && registro.rows[0].pedido_amazon !== idAmazon) throw new Error('Mensagem já vinculada a outro pedido Amazon');
          await banco.query('UPDATE marketplace_amazon_mensagens SET tentativas=tentativas+1 WHERE id=$1', [id]);
          await eventoAmazon(id, 'EMAIL', 'SUCESSO', identificado.encaminhado
            ? 'Pedido Amazon capturado de e-mail encaminhado pela equipe.' : 'Mensagem capturada da Entrada',
            { uid, uidvalidity: validade, simulacao: simular, encaminhado: identificado.encaminhado, remetenteOriginal: identificado.remetenteOriginal });
          const pedido = extrairAmazon(corpo);
          if (!pedido) continue;
          await banco.query('UPDATE marketplace_amazon_mensagens SET pedido_amazon=$2,dados_email=$3 WHERE id=$1', [id, pedido.pedidoAmazon, JSON.stringify(pedido)]);
          const resultado = await importarFinanceiro(pool, pedido, corpo, simular);
          const faturado = resultado.status === 'FATURADO';
          await eventoAmazon(id, 'DECIS', resultado.status, faturado
            ? 'Pedido com nota fiscal vinculada não cancelada: ' + resultado.notas!.map(nota =>
              'NF ' + nota.NOTA_FISCAL + ', série ' + nota.SERIE + ', filial ' + nota.FILIAL).join('; ')
              + '. Financeiro dispensado. Cadastro CNPJ será conferido quando aplicável.'
            : 'Resultado do processamento financeiro', resultado);
          await banco.query(`UPDATE marketplace_amazon_mensagens SET pedido_decis=$2,dados_decis=$3,
            financeiro_confirmado=financeiro_confirmado OR $4,etapa='DECIS',status=$5,motivo=NULL,atualizado_em=NOW() WHERE id=$1`,
            [id, resultado.pedido.PEDIDO, jsonHistoricoAmazon(resultado), resultado.status === 'SUCESSO', simular ? 'SIMULACAO' : 'PENDENTE']);
          if (simular) {
            resultados.push({ id, status: 'SIMULACAO' });
            if (pedidoAmazon) break;
            continue;
          }
          if (!faturado) {
            const cadastroOk = await atualizarCadastro(pool, resultado.pedido, empresa, id);
            if (!cadastroOk) throw new Error('CADASTRO_OU_CEP_PENDENTE: consulte os eventos. Financeiro confirmado, próxima tentativa retoma cadastro.');
          } else {
            const cadastroOk=await atualizarCadastro(pool,resultado.pedido,empresa,id,true);
            if(!cadastroOk)throw new Error('CNPJ_CADASTRO_PENDENTE: financeiro dispensado; confira cadastro/nota no histórico');
          }
          // A marcação ocorre no destino. Se a movimentação falhar, a mensagem permanece não lida.
          const movida = await imap.messageMove(uid, destino, { uid: true });
          if (!movida) throw new Error('Servidor não confirmou a movimentação IMAP');
          const uidDestino = movida.uidMap?.get(uid);
          await banco.query('UPDATE marketplace_amazon_mensagens SET pasta_destino=$2,etapa=$3 WHERE id=$1', [id, destino, 'EMAIL_MOVIDO']);
          await eventoAmazon(id, 'EMAIL', 'SUCESSO', 'Mensagem movida após confirmação do DECIS', { destino, uidDestino });
          if (uidDestino) {
            // O lock da Entrada é liberado ao final. SELECT temporário exige restaurar a caixa.
            await imap.mailboxOpen(destino);
            try { await imap.messageFlagsAdd(uidDestino, ['\\Seen'], { uid: true }); }
            finally { await imap.mailboxOpen('INBOX'); }
          }
          await banco.query(`UPDATE marketplace_amazon_mensagens SET status=$2,etapa='FINALIZADO',motivo=NULL,
            atualizado_em=NOW(),finalizado_em=NOW() WHERE id=$1`, [id, faturado ? 'FATURADO' : 'SUCESSO']);
          resultados.push({ id, status: faturado ? 'FATURADO' : 'SUCESSO' });
        } catch (erro) {
          const motivo = erro instanceof Error ? erro.message : 'Falha no processamento';
          if (id) {
            await eventoAmazon(id, 'PROCESSAMENTO', 'ERRO', motivo);
            await banco.query(`UPDATE marketplace_amazon_mensagens SET status=$2,motivo=$3,etapa='PENDENCIA',atualizado_em=NOW()
              WHERE id=$1`, [id, motivo.includes('NAO_ENCONTRADO') ? 'PENDENTE' : 'ERRO', motivo]);
          }
          resultados.push({ id, status: 'ERRO', motivo });
        }
        if (pedidoAmazon && id) break;
      }
    } finally { lock.release(); }
    return { resultados };
  } catch (erro) {
    erroExecucao = erro instanceof Error ? erro.message : 'Falha na execução';
    throw erro;
  } finally {
    await imap?.logout().catch(() => {});
    await pool?.close().catch(() => {});
    try {
      if (execucao) await controle.query(`UPDATE marketplace_amazon_execucoes SET status=$2,motivo=$3,quantidade=$4,finalizado_em=NOW() WHERE id=$1`,
        [execucao, erroExecucao ? 'ERRO' : resultados.some(item => item.status === 'ERRO') ? 'COM_PENDENCIAS' : 'SUCESSO', erroExecucao, resultados.length]);
    } finally {
      try { if (bloqueado) await controle.query('SELECT pg_advisory_unlock(9996,$1)', [empresa]); }
      finally { controle.release(); }
    }
  }
}
