import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { sucesso, falha } from '../../http/respostas.js';
import { detalheAmazon, listarAmazon } from './repositorioAmazon.js';
import { executarAmazon } from './executarAmazon.js';
import type { UsuarioSessao } from '../../seguranca/sessao.js';
import { banco } from '../../banco/conexao.js';
import { formularioAmazon, lerConfiguracaoAmazon, salvarConfiguracaoAmazon, testarConfiguracaoAmazon } from './configuracaoAmazon.js';

type Permissao = (request: FastifyRequest, reply: FastifyReply, codigo: string, mensagem: string) => Promise<UsuarioSessao | null | undefined>;

export function registrarRotasAmazon(app: FastifyInstance, exigirPermissao: Permissao) {
  const autenticado = { preHandler: (app as any).autenticar };
  async function autorizarConfiguracao(request: FastifyRequest, reply: FastifyReply) {
    const usuario=await exigirPermissao(request,reply,'BI_CONFIGURAR_AMAZON','Sem acesso à configuração Amazon');
    if(!usuario?.empresaAtivaId)return null;
    if(usuario.superadmin)return usuario;
    const permitido=await banco.query(`SELECT 1 FROM usuarios u
      JOIN perfis p ON p.id=u.perfil_id AND p.ativo AND NOT p.excluido
      JOIN perfis_permissoes pp ON pp.perfil_id=p.id AND pp.permitido
      JOIN menus m ON m.id=pp.menu_id AND m.ativo AND m.codigo='BI_CONFIG_AMAZON'
      WHERE u.id=$1 AND u.ativo AND NOT u.excluido AND (pp.empresa_id=$2 OR pp.empresa_id IS NULL) LIMIT 1`,[usuario.id,usuario.empresaAtivaId]);
    if(permitido.rowCount)return usuario;
    reply.code(403).send(falha('ACESSO_NEGADO','Sem acesso à configuração Amazon'));return null;
  }
  async function autorizar(request: FastifyRequest, reply: FastifyReply) {
    const usuario = await exigirPermissao(request, reply, 'BI_VISUALIZAR_AMAZON', 'Sem acesso à integração Amazon');
    if (!usuario?.empresaAtivaId) return null;
    if (usuario.superadmin) return usuario;
    const permitido = await banco.query(`SELECT 1 FROM usuarios u
      JOIN perfis p ON p.id=u.perfil_id AND p.ativo AND NOT p.excluido
      JOIN perfis_permissoes pp ON pp.perfil_id=p.id AND pp.permitido
      JOIN acoes a ON a.id=pp.acao_id AND a.ativo
      WHERE u.id=$1 AND u.ativo AND NOT u.excluido AND a.codigo='BI_VISUALIZAR_AMAZON'
        AND (pp.empresa_id=$2 OR pp.empresa_id IS NULL) LIMIT 1`, [usuario.id, usuario.empresaAtivaId]);
    if (permitido.rowCount) return usuario;
    reply.code(403).send(falha('ACESSO_NEGADO', 'Sem acesso à integração Amazon'));
    return null;
  }
  app.get('/api/dashboard/amazon/configuracao', autenticado, async (request, reply) => {
    const usuario = await autorizarConfiguracao(request, reply);
    if (!usuario?.empresaAtivaId) return;
    return sucesso(await lerConfiguracaoAmazon(usuario.empresaAtivaId));
  });
  app.post('/api/dashboard/amazon/configuracao', autenticado, async (request, reply) => {
    const usuario = await autorizarConfiguracao(request, reply);
    if (!usuario?.empresaAtivaId) return;
    return sucesso(await salvarConfiguracaoAmazon(usuario.empresaAtivaId, usuario.id, formularioAmazon.parse(request.body)));
  });
  app.get('/api/dashboard/amazon', autenticado, async (request, reply) => {
    const usuario = await autorizar(request, reply);
    if (!usuario?.empresaAtivaId) return;
    const filtros = z.object({
      status: z.enum(['', 'PENDENTE', 'ERRO', 'SUCESSO', 'FATURADO', 'SIMULACAO']).default(''),
      busca: z.string().max(100).default(''),
      pagina: z.coerce.number().int().min(1).max(100000).default(1)
    }).parse(request.query);
    return sucesso(await listarAmazon(usuario.empresaAtivaId, filtros.status, filtros.busca, filtros.pagina));
  });
  app.post('/api/dashboard/amazon/configuracao/testar', autenticado, async (request, reply) => {
    const usuario = await autorizarConfiguracao(request, reply);
    if (!usuario?.empresaAtivaId) return;
    try {
      const teste = await testarConfiguracaoAmazon(usuario.empresaAtivaId);
      await banco.query(`INSERT INTO marketplace_amazon_execucoes(empresa_id,simulacao,status,motivo,finalizado_em)
        VALUES($1,TRUE,'SUCESSO','Teste de conexão IMAP confirmado',NOW())`, [usuario.empresaAtivaId]);
      return sucesso(teste);
    } catch (erro) {
      const falhaImap = erro as Error & { authenticationFailed?: boolean };
      const mensagem = falhaImap.authenticationFailed
        ? 'O servidor IMAP recusou a autenticação. Confira o e-mail e a senha desta caixa e salve novamente.'
        : falhaImap.message;
      await banco.query(`INSERT INTO marketplace_amazon_execucoes(empresa_id,simulacao,status,motivo,finalizado_em)
        VALUES($1,TRUE,'ERRO',$2,NOW())`, [usuario.empresaAtivaId,mensagem]);
      return reply.code(400).send(falha('FALHA_CONEXAO_IMAP',mensagem));
    }
  });
  app.get('/api/dashboard/amazon/:id', autenticado, async (request, reply) => {
    const usuario = await autorizar(request, reply);
    if (!usuario?.empresaAtivaId) return;
    const { id } = z.object({ id: z.string().regex(/^\d+$/) }).parse(request.params);
    const detalhe = await detalheAmazon(usuario.empresaAtivaId, id);
    if (!detalhe) return reply.code(404).send(falha('NAO_ENCONTRADO', 'Mensagem não encontrada'));
    return sucesso(detalhe);
  });
  app.post('/api/integracoes/amazon/executar', async (request, reply) => {
    const entrada = z.object({
      empresa: z.number().int().positive(),
      simulacao: z.boolean().default(true),
      pedidoAmazon: z.string().regex(/^\d{3}-\d{7}-\d{7}$/).optional()
    }).strict().parse(request.body);
    const config = (await banco.query('SELECT token_integracao,simulacao FROM marketplace_amazon_configuracao WHERE empresa_id=$1', [entrada.empresa])).rows[0];
    const segredo = config?.token_integracao;
    const recebido = String(request.headers['x-integracao-token'] ?? '');
    if (!segredo || segredo.length < 32 || Buffer.byteLength(segredo) !== Buffer.byteLength(recebido)
      || !timingSafeEqual(Buffer.from(segredo), Buffer.from(recebido))) {
      return reply.code(401).send(falha('NAO_AUTENTICADO', 'Credencial de integração inválida'));
    }
    return sucesso(await executarAmazon(entrada.empresa, entrada.simulacao || config.simulacao, entrada.pedidoAmazon));
  });
}
