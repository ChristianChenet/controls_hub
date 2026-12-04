import type { FastifyInstance } from 'fastify';
import { banco } from '../../banco/conexao.js';
import { falha, sucesso } from '../../http/respostas.js';
import {enriquecerFontesOficiais} from './fontesOficiais.js';
import { confirmarRevisaoCadastro, historicoRevisoes, listarEstadosRevisao, listarSolicitacoesAprovacao, moverAprovacaoCadastro, prepararRevisaoCadastro, reabrirRevisaoCadastro } from './revisaoCadastro.js';

export function registrarRotasRevisaoCadastro(app: FastifyInstance, autorizar: (...args: any[]) => Promise<any>) {
  const leitura=['PIM_REVISAR_CADASTRO','PIM_VISUALIZAR_PRODUTOS','VISUALIZAR_CADASTRO_PRODUTO_CENTRAL','PIM_VISUALIZAR_APROVACAO','PIM_APROVAR','PIM_REJEITAR','APROVAR_PRODUTO_PIM'];
  const rota=(metodo: 'GET'|'POST',caminho: string,permissoes: string[],executar: (empresa: number,produto: number,request: any,usuario: any)=>Promise<unknown>)=>{
    app.route({method:metodo,url:`/api/cadastro-produto-central/${caminho}`,preHandler:(app as any).autenticar,
      handler:async(request: any,reply)=>{
        const usuario=await autorizar(request,reply,permissoes,'Seu perfil nao permite executar esta rotina.');
        if(!usuario)return;
        const empresa=Number(usuario.empresaAtivaId),produto=Number(request.params?.produtoId);
        if(!Number.isSafeInteger(empresa)||empresa<=0 || (request.params?.produtoId && (!Number.isSafeInteger(produto)||produto<=0)))return reply.status(400).send(falha('DADOS_INVALIDOS','Empresa ou produto invalido.'));
        try{return sucesso(await executar(empresa,produto,request,usuario));}
        catch(error){
          const err=error as Error & {code?:string};
          const mensagem=err.code?'Nao foi possivel concluir com seguranca. Atualize a tela e tente novamente.':err.message;
          if(metodo==='POST')await banco.query(`INSERT INTO auditorias(empresa_id,usuario_id,modulo_codigo,tipo_evento,tabela_afetada,registro_id,descricao,dados_novos,ip_origem,agente_usuario)
            VALUES($1,$2,'CADASTRO_PRODUTO_CENTRAL','CONFIRMACAO_CADASTRO_RECUSADA','produtos',$3,$4,$5::jsonb,$6,$7)`,[empresa,usuario.id,produto,mensagem,JSON.stringify({rotina:caminho,revisao_id:request.body?.revisao_id ?? null,hash:request.body?.hash ?? null}),request.ip,request.headers['user-agent']??null]);
          return reply.status(/mudou|atualize|novamente/i.test(mensagem)?409:400).send(falha('REVISAO_INVALIDA',mensagem));
        }
      }});
  };
  const autor=(request:any,usuario:any)=>({id:Number(usuario.id),ip:request.ip,agente:request.headers['user-agent']});
  rota('POST','fontes-oficiais/:produtoId/buscar',['PIM_REVISAR_CADASTRO','GERENCIAR_INTEGRACOES_PIM','PIM_IMPORTAR'],(e,p,r,u)=>enriquecerFontesOficiais(e,p,Number(u.id)));
  rota('GET','revisoes/estados',leitura,(e)=>listarEstadosRevisao(e));
  rota('GET','revisoes/:produtoId/preparar',leitura,(e,p)=>prepararRevisaoCadastro(e,p));
  rota('GET','revisoes/:produtoId/historico',leitura,(e,p,r)=>historicoRevisoes(e,p,r.query?.revisao_id?Number(r.query.revisao_id):undefined,r.query?.antes_id?Number(r.query.antes_id):undefined));
  rota('POST','revisoes/:produtoId/confirmar',['PIM_REVISAR_CADASTRO'],(e,p,r,u)=>confirmarRevisaoCadastro(e,p,r.body??{},autor(r,u)));
  rota('POST','revisoes/:produtoId/reabrir',['PIM_REVISAR_CADASTRO'],(e,p,r,u)=>reabrirRevisaoCadastro(e,p,r.body??{},autor(r,u)));
  rota('GET','aprovacao-cadastro',['PIM_VISUALIZAR_APROVACAO','PIM_APROVAR','PIM_REJEITAR','APROVAR_PRODUTO_PIM'],(e)=>listarSolicitacoesAprovacao(e));
  rota('POST','aprovacao-cadastro/:produtoId',['PIM_APROVAR','APROVAR_PRODUTO_PIM'],(e,p,r,u)=>moverAprovacaoCadastro(e,p,r.body??{},autor(r,u)));
  rota('POST','aprovacao-cadastro/:produtoId/nao-autorizar',['PIM_APROVAR','PIM_REJEITAR','APROVAR_PRODUTO_PIM'],(e,p,r,u)=>moverAprovacaoCadastro(e,p,{...(r.body??{}),etapa:'NAO_APROVADO'},autor(r,u)));
}
