import type { PoolClient } from 'pg';
import { randomUUID } from 'node:crypto';
import { banco } from '../../banco/conexao.js';
import { listarCandidatosMidiaProduto, obterMatrizComparacaoProduto } from './repositorioCadastroProdutoCentral.js';
import { consolidarParaRevisao, hashRevisao, validarConfirmacaoRevisao } from './revisaoCadastroModelo.js';
type Dados = Record<string, any>;
export type AutorRevisao = {id: number; ip?: string; agente?: string};

export async function listarEstadosRevisao(empresa: number) {
  return (await banco.query(`SELECT e.*,r.usuario_nome,r.criado_em AS revisado_em,cardinality(r.atributos_vazios) AS total_vazios,
    p.codigo_erp_decis,p.nome_comercial,p.modelo,p.marca,
    (SELECT m->>'url' FROM jsonb_array_elements(r.snapshot->'midias') m WHERE m->>'tipo'='IMAGEM' ORDER BY (m->>'principal')::boolean DESC LIMIT 1) AS imagem
    FROM pim_revisoes_estado e JOIN pim_revisoes_cadastro r ON r.id=e.revisao_id
    JOIN produtos p ON p.id=e.produto_id AND p.empresa_id=e.empresa_id WHERE e.empresa_id=$1 AND NOT p.excluido
    ORDER BY r.criado_em DESC,e.produto_id`,[empresa])).rows;
}

export async function listarSolicitacoesAprovacao(empresa: number) {
  return (await banco.query(`SELECT s.id AS solicitacao_id,s.produto_id,s.revisao_id,s.etapa,s.vigente,
    e.versao,(e.revisao_id=s.revisao_id) AS atual,r.usuario_nome,r.criado_em AS revisado_em,
    cardinality(r.atributos_vazios) AS total_vazios,p.codigo_erp_decis,p.nome_comercial,p.modelo,p.marca,
    (SELECT observacao FROM pim_aprovacoes_eventos WHERE revisao_id=s.revisao_id ORDER BY id DESC LIMIT 1) AS motivo,
    (SELECT MAX(ev.criado_em) FROM pim_aprovacoes_eventos ev WHERE ev.revisao_id=s.revisao_id AND ev.etapa_nova='APROVADO') AS aprovado_em,
    (SELECT m->>'url' FROM jsonb_array_elements(r.snapshot->'midias') m WHERE m->>'tipo'='IMAGEM' ORDER BY (m->>'principal')::boolean DESC LIMIT 1) AS imagem
    FROM pim_aprovacoes_solicitacoes s JOIN pim_revisoes_cadastro r ON r.id=s.revisao_id
    JOIN produtos p ON p.id=s.produto_id AND p.empresa_id=s.empresa_id
    LEFT JOIN pim_revisoes_estado e ON e.empresa_id=s.empresa_id AND e.produto_id=s.produto_id
    WHERE s.empresa_id=$1 AND NOT p.excluido ORDER BY s.id DESC`,[empresa])).rows;
}

export async function prepararRevisaoEmTransacao(cliente: PoolClient, empresa: number, produto: number) {
  const matriz = await obterMatrizComparacaoProduto(empresa,produto,cliente);
  const atributos = consolidarParaRevisao(matriz);
  const candidatos = await listarCandidatosMidiaProduto(empresa,produto,cliente);
  const vinculados = (await cliente.query(`SELECT a.id AS ativo_id,a.url,a.nome,a.tipo,v.principal,v.ordem
    FROM ativos_digitais a JOIN ativos_digitais_produtos_vinculos v ON v.ativo_digital_id=a.id
    WHERE a.empresa_id=$1 AND v.produto_id=$2 AND a.status='ATIVO' AND a.url IS NOT NULL ORDER BY v.ordem,a.id`,[empresa,produto])).rows;
  const midias = new Map<string,Dados>();
  for (const m of candidatos) midias.set(`${m.tipo}:${m.url}`,{tipo:m.tipo,url:m.url,fonte_nome:m.fonte_nome,fonte_id:m.fonte_id ?? null,anuncio_url:m.anuncio_url ?? null,escolhido:false});
  for (const m of vinculados) {
    const tipo = String(m.tipo).startsWith('IMAGEM') ? 'IMAGEM' : m.tipo === 'MANUAL' ? 'MANUAL' : '';
    if (!tipo || !/^https?:\/\//i.test(m.url)) continue;
    const key = `${tipo}:${m.url}`;
    midias.set(key,{...midias.get(key),tipo,url:m.url,fonte_nome:midias.get(key)?.fonte_nome ?? 'Cadastro',escolhido:true,principal:m.principal});
  }
  const produtoSnapshot = {id:Number(matriz.produto.id),sku:String(matriz.produto.codigo_erp_decis ?? matriz.produto.codigo_interno ?? ''),nome:matriz.produto.nome_comercial,modelo:matriz.produto.modelo,marca:matriz.produto.marca};
  const materiais = [...midias.values()].sort((a,b)=>`${a.tipo}:${a.url}`.localeCompare(`${b.tipo}:${b.url}`));
  const conteudo = {produto:produtoSnapshot,atributos,midias:materiais};
  const estado = (await cliente.query('SELECT * FROM pim_revisoes_estado WHERE empresa_id=$1 AND produto_id=$2',[empresa,produto])).rows[0] ?? null;
  return {...conteudo,hash:hashRevisao(conteudo),chave_confirmacao:randomUUID(),vazios:atributos.filter(a=>!a.valor.trim()).map(a=>a.codigo),estado};
}

export async function prepararRevisaoCadastro(empresa: number,produto: number) {
  const cliente=await banco.connect();
  try {await cliente.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');const dados=await prepararRevisaoEmTransacao(cliente,empresa,produto);if(dados.estado?.bloqueado)throw new Error('Cadastro bloqueado. Reabra a revisao para editar e confirmar novamente.');await cliente.query('COMMIT');return dados;}
  catch(error){await cliente.query('ROLLBACK');throw error;}finally{cliente.release();}
}

export async function confirmarRevisaoEmTransacao(cliente: PoolClient,empresa: number,produto: number,dados: Dados,autor: AutorRevisao) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(dados.chave_confirmacao ?? ''))) throw new Error('Identificador da confirmacao invalido.');
  // Nenhuma coleta externa ocorre aqui. O bloqueio curto torna snapshot, materiais e auditoria uma unica confirmacao atomica.
  await cliente.query(`LOCK TABLE produtos,pim_comparacao_fontes,pim_comparacao_registros,pim_comparacao_atributos,
    atributos,atributos_grupos,ativos_digitais,ativos_digitais_produtos_vinculos,pim_revisoes_estado IN SHARE ROW EXCLUSIVE MODE`);
  const duplicada=(await cliente.query('SELECT * FROM pim_revisoes_cadastro WHERE empresa_id=$1 AND chave_confirmacao=$2',[empresa,dados.chave_confirmacao])).rows[0];
  if(duplicada){if(Number(duplicada.produto_id)!==produto || Number(duplicada.usuario_id)!==autor.id)throw new Error('Confirmacao ja utilizada em outra revisao.');const estado=(await cliente.query('SELECT * FROM pim_revisoes_estado WHERE empresa_id=$1 AND produto_id=$2',[empresa,produto])).rows[0];if(!estado?.bloqueado||Number(estado.revisao_id)!==Number(duplicada.id))throw new Error('Esta confirmacao foi encerrada. Abra uma nova revisao.');return duplicada;}
  const preparado=await prepararRevisaoEmTransacao(cliente,empresa,produto);
  if(preparado.estado?.bloqueado)throw new Error('Cadastro bloqueado. Reabra a revisao antes de confirmar outra revisao.');
  const selecionadas=validarConfirmacaoRevisao(dados,preparado);
  const usuario=(await cliente.query('SELECT nome FROM usuarios WHERE id=$1',[autor.id])).rows[0];
  if(!usuario)throw new Error('Usuario da revisao nao encontrado.');
  await cliente.query(`DELETE FROM ativos_digitais_produtos_vinculos v USING ativos_digitais a
    WHERE v.ativo_digital_id=a.id AND v.produto_id=$1 AND (a.tipo LIKE 'IMAGEM%' OR a.tipo='MANUAL')`,[produto]);
  const materiais: Dados[]=[];
  for(const [ordem,m] of selecionadas.entries()){
    const tipo=m.tipo==='IMAGEM'?'IMAGEM_PRINCIPAL':'MANUAL';
    let asset=(await cliente.query('SELECT id FROM ativos_digitais WHERE empresa_id=$1 AND url=$2 AND tipo=$3 AND status=$4 ORDER BY id LIMIT 1',[empresa,m.url,tipo,'ATIVO'])).rows[0];
    if(!asset)asset=(await cliente.query(`INSERT INTO ativos_digitais(empresa_id,nome,tipo,url,texto_alternativo,ordem,status,criado_por_usuario_id)
      VALUES($1,$2,$3,$4,$5,$6,'ATIVO',$7) RETURNING id`,[empresa,`${m.tipo==='IMAGEM'?'Imagem':'Manual'} - ${preparado.produto.sku}`,tipo,m.url,preparado.produto.nome,ordem,autor.id])).rows[0];
    const vinculo=m.tipo==='MANUAL'?'DOCUMENTO':m.principal?'PRINCIPAL':'SECUNDARIA';
    await cliente.query(`INSERT INTO ativos_digitais_produtos_vinculos(ativo_digital_id,produto_id,tipo_vinculo,ordem,principal)
      VALUES($1,$2,$3,$4,$5) ON CONFLICT(ativo_digital_id,produto_id,tipo_vinculo) DO UPDATE SET ordem=EXCLUDED.ordem,principal=EXCLUDED.principal`,[asset.id,produto,vinculo,ordem,m.principal]);
    materiais.push({...m,ativo_id:asset.id,ordem});
  }
  const snapshot={versao_formato:1,produto:preparado.produto,atributos:preparado.atributos,midias:materiais,
    declaracoes:{valores_e_materiais_conferidos:true,imagem_principal_confirmada:true,ciente_vazios:preparado.vazios.length?dados.ciente_vazios===true:false,total_vazios:preparado.vazios.length},
    revisao_anterior_id:preparado.estado?.revisao_id ?? null};
  const revisao=(await cliente.query(`INSERT INTO pim_revisoes_cadastro(empresa_id,produto_id,usuario_id,usuario_nome,chave_confirmacao,hash_conteudo,snapshot,atributos_vazios,ciente_vazios,observacao,ip_origem,agente_usuario)
    VALUES($1,$2,$3,$4,$5,$6,$7::jsonb,$8::text[],$9,$10,$11,$12) RETURNING *`,[empresa,produto,autor.id,usuario.nome,dados.chave_confirmacao,hashRevisao(snapshot),JSON.stringify(snapshot),preparado.vazios,preparado.vazios.length?dados.ciente_vazios===true:false,String(dados.observacao??'').slice(0,4000),autor.ip??null,autor.agente?.slice(0,1000)??null])).rows[0];
  const solicitacao=(await cliente.query("INSERT INTO pim_aprovacoes_solicitacoes(empresa_id,produto_id,revisao_id) VALUES($1,$2,$3) RETURNING id",[empresa,produto,revisao.id])).rows[0];
  await cliente.query(`INSERT INTO pim_revisoes_estado(empresa_id,produto_id,revisao_id,solicitacao_id,vigente,bloqueado,etapa) VALUES($1,$2,$3,$4,TRUE,TRUE,'REVISADO')
    ON CONFLICT(empresa_id,produto_id) DO UPDATE SET revisao_id=EXCLUDED.revisao_id,solicitacao_id=EXCLUDED.solicitacao_id,vigente=TRUE,bloqueado=TRUE,etapa='REVISADO',versao=pim_revisoes_estado.versao+1,invalidado_em=NULL,motivo=NULL`,[empresa,produto,revisao.id,solicitacao.id]);
  await cliente.query(`INSERT INTO pim_aprovacoes_eventos(empresa_id,produto_id,revisao_id,usuario_id,usuario_nome,etapa_anterior,etapa_nova,ciente_vazios,observacao,ip_origem,agente_usuario)
    VALUES($1,$2,$3,$4,$5,$6,'REVISADO',$7,'Cadastro revisado e enviado para diretoria.',$8,$9)`,[empresa,produto,revisao.id,autor.id,usuario.nome,preparado.estado?.etapa??null,revisao.ciente_vazios,autor.ip??null,autor.agente??null]);
  await cliente.query(`INSERT INTO auditorias(empresa_id,usuario_id,modulo_codigo,tela_codigo,tipo_evento,tabela_afetada,registro_id,descricao,dados_novos,ip_origem,agente_usuario)
    VALUES($1,$2,'CADASTRO_PRODUTO_CENTRAL','ENRIQUECIMENTO','CONFIRMAR_REVISAO_CADASTRO','pim_revisoes_cadastro',$3,$4,$5::jsonb,$6,$7)`,
    [empresa,autor.id,revisao.id,`Revisao do produto ${preparado.produto.sku}: ${preparado.atributos.length} atributos, ${preparado.vazios.length} vazios, ${materiais.length} materiais.`,JSON.stringify({produto_id:produto,revisao_id:revisao.id,hash:revisao.hash_conteudo,ciente_vazios:revisao.ciente_vazios,atributos_vazios:preparado.vazios,midias:materiais,observacao:revisao.observacao}),autor.ip??null,autor.agente??null]);
  return {...revisao,solicitacao_id:solicitacao.id};
}

export async function confirmarRevisaoCadastro(empresa: number,produto: number,dados: Dados,autor: AutorRevisao) {
  const cliente=await banco.connect();
  try{await cliente.query('BEGIN');await cliente.query("SET LOCAL lock_timeout='5s'");await cliente.query("SET LOCAL statement_timeout='20s'");const r=await confirmarRevisaoEmTransacao(cliente,empresa,produto,dados,autor);await cliente.query('COMMIT');return r;}
  catch(error){await cliente.query('ROLLBACK');throw error;}finally{cliente.release();}
}

export async function historicoRevisoes(empresa: number,produto: number,revisaoId?: number,antesId?: number) {
  if(!(await banco.query('SELECT id FROM produtos WHERE empresa_id=$1 AND id=$2 AND NOT excluido',[empresa,produto])).rowCount)throw new Error('Produto nao encontrado.');
  const revisoes=(await banco.query(`SELECT id,usuario_nome,criado_em,cardinality(atributos_vazios) AS total_vazios,ciente_vazios,observacao,hash_conteudo
    FROM pim_revisoes_cadastro WHERE empresa_id=$1 AND produto_id=$2 AND ($3::bigint IS NULL OR id<$3) ORDER BY id DESC LIMIT 50`,[empresa,produto,antesId??null])).rows;
  const detalhe=(await banco.query(`SELECT * FROM pim_revisoes_cadastro WHERE empresa_id=$1 AND produto_id=$2 AND ($3::bigint IS NULL OR id=$3) ORDER BY id DESC LIMIT 1`,[empresa,produto,revisaoId??null])).rows[0]??null;
  const eventos=(await banco.query('SELECT * FROM pim_aprovacoes_eventos WHERE empresa_id=$1 AND produto_id=$2 ORDER BY id DESC LIMIT 100',[empresa,produto])).rows;
  const estado=(await banco.query('SELECT * FROM pim_revisoes_estado WHERE empresa_id=$1 AND produto_id=$2',[empresa,produto])).rows[0]??null;
  const solicitacao=detalhe?(await banco.query('SELECT * FROM pim_aprovacoes_solicitacoes WHERE empresa_id=$1 AND revisao_id=$2',[empresa,detalhe.id])).rows[0]:null;
  const invalidacoes=(await banco.query(`SELECT criado_em,descricao,dados_novos FROM auditorias WHERE empresa_id=$1 AND tipo_evento='REVISAO_INVALIDADA' AND registro_id=$2 ORDER BY id DESC LIMIT 100`,[empresa,produto])).rows;
  return {revisoes,detalhe,eventos,estado,solicitacao,invalidacoes,proximo:revisoes.length===50?revisoes.at(-1)?.id:null};
}

export async function moverAprovacaoEmTransacao(cliente: PoolClient,empresa: number,produto: number,dados: Dados,autor: AutorRevisao) {
  if(!['REVISADO','EM_ANALISE','APROVADO','NAO_APROVADO'].includes(dados.etapa))throw new Error('Etapa invalida. Cancelamento somente pela reabertura.');
  const estado=(await cliente.query('SELECT * FROM pim_revisoes_estado WHERE empresa_id=$1 AND produto_id=$2 FOR UPDATE',[empresa,produto])).rows[0];
  if(!estado || Number(estado.versao)!==Number(dados.versao) || Number(estado.revisao_id)!==Number(dados.revisao_id))throw new Error('O card mudou. Atualize o Kanban antes de continuar.');
  if(!estado.bloqueado)throw new Error('Solicitacao encerrada. E obrigatoria uma nova revisao.');
  if(!estado.vigente&&dados.etapa!=='NAO_APROVADO')throw new Error('Cadastro alterado apos a revisao. E obrigatorio revisar novamente antes da analise ou aprovacao.');
  if(estado.etapa===dados.etapa)return estado;
  const revisao=(await cliente.query('SELECT * FROM pim_revisoes_cadastro WHERE id=$1 AND empresa_id=$2',[estado.revisao_id,empresa])).rows[0];
  if(dados.etapa==='APROVADO' && dados.confirmado!==true)throw new Error('Abra e confirme os dados revisados antes da aprovacao.');
  if(dados.etapa==='APROVADO' && revisao.atributos_vazios.length && dados.ciente_vazios!==true)throw new Error('A diretoria deve confirmar ciencia dos atributos vazios.');
  const observacao=String(dados.observacao??'').trim().slice(0,4000);
  if(dados.etapa==='NAO_APROVADO' && (!observacao||dados.confirmado!==true))throw new Error('Confirme a nao autorizacao e informe o motivo.');
  if(estado.etapa==='APROVADO' && !observacao)throw new Error('Informe o motivo para reabrir um cadastro aprovado.');
  const usuario=(await cliente.query('SELECT nome FROM usuarios WHERE id=$1',[autor.id])).rows[0];
  const atualizado=(await cliente.query("UPDATE pim_revisoes_estado SET etapa=$3,versao=versao+1,vigente=CASE WHEN $3='NAO_APROVADO' THEN FALSE ELSE vigente END,bloqueado=CASE WHEN $3='NAO_APROVADO' THEN FALSE ELSE bloqueado END,motivo=CASE WHEN $3='NAO_APROVADO' THEN $4 ELSE motivo END WHERE empresa_id=$1 AND produto_id=$2 RETURNING *",[empresa,produto,dados.etapa,observacao])).rows[0];
  const evento=(await cliente.query(`INSERT INTO pim_aprovacoes_eventos(empresa_id,produto_id,revisao_id,usuario_id,usuario_nome,etapa_anterior,etapa_nova,ciente_vazios,observacao,ip_origem,agente_usuario)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,[empresa,produto,estado.revisao_id,autor.id,usuario.nome,estado.etapa,dados.etapa,dados.ciente_vazios===true,observacao,autor.ip??null,autor.agente??null])).rows[0];
  await cliente.query(`INSERT INTO auditorias(empresa_id,usuario_id,modulo_codigo,tipo_evento,tabela_afetada,registro_id,descricao,dados_anteriores,dados_novos,ip_origem,agente_usuario)
    VALUES($1,$2,'CADASTRO_PRODUTO_CENTRAL','MOVIMENTAR_APROVACAO_CADASTRO','pim_revisoes_estado',$3,$4,$5::jsonb,$6::jsonb,$7,$8)`,[empresa,autor.id,produto,`${estado.etapa} para ${dados.etapa}`,JSON.stringify(estado),JSON.stringify({estado:atualizado,evento,hash_conteudo:revisao.hash_conteudo}),autor.ip??null,autor.agente??null]);
  return atualizado;
}

export async function moverAprovacaoCadastro(empresa: number,produto: number,dados: Dados,autor: AutorRevisao) {
  const cliente=await banco.connect();
  try{await cliente.query('BEGIN');const r=await moverAprovacaoEmTransacao(cliente,empresa,produto,dados,autor);await cliente.query('COMMIT');return r;}
  catch(error){await cliente.query('ROLLBACK');throw error;}finally{cliente.release();}
}

export async function reabrirRevisaoEmTransacao(cliente: PoolClient,empresa:number,produto:number,dados:Dados,autor:AutorRevisao){
  await cliente.query('SELECT id FROM produtos WHERE empresa_id=$1 AND id=$2 FOR UPDATE',[empresa,produto]);
  const estado=(await cliente.query('SELECT * FROM pim_revisoes_estado WHERE empresa_id=$1 AND produto_id=$2 FOR UPDATE',[empresa,produto])).rows[0];
  if(!estado?.bloqueado||Number(estado.versao)!==Number(dados.versao)||Number(estado.solicitacao_id)!==Number(dados.solicitacao_id))throw new Error('A revisao mudou ou ja foi reaberta. Atualize os dados.');
  const motivo=String(dados.observacao??'').trim().slice(0,4000);
  if(!motivo||dados.confirmado!==true)throw new Error('Informe o motivo e confirme o cancelamento da solicitacao por reabertura.');
  const usuario=(await cliente.query('SELECT nome FROM usuarios WHERE id=$1',[autor.id])).rows[0];
  const novo=(await cliente.query("UPDATE pim_revisoes_estado SET vigente=FALSE,bloqueado=FALSE,etapa='CANCELADO',versao=versao+1,invalidado_em=clock_timestamp(),motivo=$3 WHERE empresa_id=$1 AND produto_id=$2 RETURNING *",[empresa,produto,motivo])).rows[0];
  await cliente.query(`INSERT INTO pim_aprovacoes_eventos(empresa_id,produto_id,revisao_id,usuario_id,usuario_nome,etapa_anterior,etapa_nova,observacao,ip_origem,agente_usuario)
    VALUES($1,$2,$3,$4,$5,$6,'CANCELADO',$7,$8,$9)`,[empresa,produto,estado.revisao_id,autor.id,usuario.nome,estado.etapa,`Solicitacao #${estado.solicitacao_id} cancelada por reabertura: ${motivo}`,autor.ip??null,autor.agente??null]);
  await cliente.query(`INSERT INTO auditorias(empresa_id,usuario_id,modulo_codigo,tipo_evento,tabela_afetada,registro_id,descricao,dados_anteriores,dados_novos,ip_origem,agente_usuario)
    VALUES($1,$2,'CADASTRO_PRODUTO_CENTRAL','REABRIR_REVISAO_CANCELAR_SOLICITACAO','produtos',$3,$4,$5::jsonb,$6::jsonb,$7,$8)`,[empresa,autor.id,produto,`Solicitacao #${estado.solicitacao_id} cancelada por reabertura. ${motivo}`,JSON.stringify(estado),JSON.stringify(novo),autor.ip??null,autor.agente??null]);
  return novo;
}

export async function reabrirRevisaoCadastro(empresa:number,produto:number,dados:Dados,autor:AutorRevisao){
  const cliente=await banco.connect();try{await cliente.query('BEGIN');const r=await reabrirRevisaoEmTransacao(cliente,empresa,produto,dados,autor);await cliente.query('COMMIT');return r;}catch(error){await cliente.query('ROLLBACK');throw error;}finally{cliente.release();}
}
