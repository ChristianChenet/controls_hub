import type { FastifyInstance,FastifyRequest,FastifyReply } from 'fastify';
import type {} from '@fastify/jwt';
import { timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { banco } from '../../banco/conexao.js';
import { sucesso,falha } from '../../http/respostas.js';
import type { UsuarioSessao } from '../../seguranca/sessao.js';
import { listarMarketplace,detalheMarketplace } from './repositorioMercadoLivre.js';
import { executarMercadoLivre } from './executarMercadoLivre.js';
import { executarLoteMercadoLivre } from './executarLoteMercadoLivre.js';
type Permissao=(r:FastifyRequest,p:FastifyReply,c:string,m:string)=>Promise<UsuarioSessao|null|undefined>;

export function registrarRotasMarketplace(app:FastifyInstance,exigirPermissao:Permissao){
  const autenticado={preHandler:(app as any).autenticar};
  async function autorizar(request:FastifyRequest,reply:FastifyReply){
    const u=await exigirPermissao(request,reply,'BI_VISUALIZAR_AMAZON','Sem acesso ao monitor Marketplace');
    if(!u?.empresaAtivaId)return null;
    if(u.superadmin)return u;
    const r=await banco.query(`SELECT 1 FROM usuarios u JOIN perfis p ON p.id=u.perfil_id AND p.ativo AND NOT p.excluido
      JOIN perfis_permissoes pp ON pp.perfil_id=p.id AND pp.permitido JOIN acoes a ON a.id=pp.acao_id AND a.ativo
      WHERE u.id=$1 AND u.ativo AND NOT u.excluido AND a.codigo='BI_VISUALIZAR_AMAZON'
        AND (pp.empresa_id=$2 OR pp.empresa_id IS NULL) LIMIT 1`,[u.id,u.empresaAtivaId]);
    if(r.rowCount)return u;
    reply.code(403).send(falha('ACESSO_NEGADO','Sem acesso ao monitor Marketplace'));return null;
  }
  app.get('/api/dashboard/marketplace',autenticado,async(request,reply)=>{
    const u=await autorizar(request,reply);if(!u?.empresaAtivaId)return;
    const q=z.object({canal:z.enum(['','AMAZON','MERCADO_LIVRE']).default(''),status:z.enum(['','PENDENTE','ERRO','SUCESSO','FATURADO','SIMULACAO']).default(''),
      busca:z.string().max(100).default(''),pagina:z.coerce.number().int().min(1).max(100000).default(1)}).parse(request.query);
    return sucesso(await listarMarketplace(u.empresaAtivaId,q.canal,q.status,q.busca,q.pagina));
  });
  app.get('/api/dashboard/marketplace/:canal/:id',autenticado,async(request,reply)=>{
    const u=await autorizar(request,reply);if(!u?.empresaAtivaId)return;
    const p=z.object({canal:z.enum(['AMAZON','MERCADO_LIVRE']),id:z.string().regex(/^\d+$/)}).parse(request.params);
    const d=await detalheMarketplace(u.empresaAtivaId,p.canal,p.id);
    if(!d)return reply.code(404).send(falha('NAO_ENCONTRADO','Registro não encontrado'));return sucesso(d);
  });
  app.post('/api/integracoes/mercado-livre/executar',async(request,reply)=>{
    const p=z.object({empresa:z.literal(1),pedidoDecis:z.number().int().positive().max(2147483647),simulacao:z.boolean().default(true)}).strict().parse(request.body);
    const config=(await banco.query('SELECT token_integracao FROM marketplace_amazon_configuracao WHERE empresa_id=$1',[p.empresa])).rows[0];
    const esperado=String(config?.token_integracao??'');const recebido=String(request.headers['x-integracao-token']??'');
    if(esperado.length<32||Buffer.byteLength(esperado)!==Buffer.byteLength(recebido)||!timingSafeEqual(Buffer.from(esperado),Buffer.from(recebido)))
      return reply.code(401).send(falha('NAO_AUTENTICADO','Credencial de integração inválida'));
    return sucesso(await executarMercadoLivre(p.empresa,p.simulacao,p.pedidoDecis));
  });
  app.post('/api/integracoes/mercado-livre/lote',async(request,reply)=>{
    const p=z.object({empresa:z.literal(1),simulacao:z.boolean().default(true)}).strict().parse(request.body);
    const config=(await banco.query('SELECT token_integracao FROM marketplace_amazon_configuracao WHERE empresa_id=$1',[p.empresa])).rows[0];
    const esperado=String(config?.token_integracao??'');const recebido=String(request.headers['x-integracao-token']??'');
    if(esperado.length<32||Buffer.byteLength(esperado)!==Buffer.byteLength(recebido)||!timingSafeEqual(Buffer.from(esperado),Buffer.from(recebido)))
      return reply.code(401).send(falha('NAO_AUTENTICADO','Credencial de integração inválida'));
    return sucesso(await executarLoteMercadoLivre(p.empresa,p.simulacao));
  });}


