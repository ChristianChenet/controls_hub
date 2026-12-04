import {normalizarSerieCompra,modeloNoLugarDaSerie,validarSerieCompraDecis} from './validacaoSerieCompras.js';
import {exigirFilialSaida} from './acessoFiliaisSaida.js';

import {unidadesRecebimentoCompras} from './configuracaoCompras.js';

import {divergenciaCompra,avariaCompra,validarDivergenciasCompras} from './divergenciasCompras.js';

import {lancarRecebimentoComprasDecis} from './recebimentoComprasDecis.js';

import sql from 'mssql';

import type {PoolClient} from 'pg';

import {randomUUID} from 'node:crypto';

import {z} from 'zod';

import {banco} from '../../banco/conexao.js';

import {abrirDecisIdentificacao,codigoDecis,eanLegadoValido,validarCodigosProduto} from './identificacaoDecis.js';

import {obterRegrasIdentificacao} from './configuracaoIdentificacao.js';

import {validarLeituraIdentificacao} from './validacaoLeitura.js';

import {ConflitoIdentificacao} from './errosIdentificacao.js';

import {lancarEntradaComprasDecis,type VolumeCompra} from './entradaComprasDecis.js';

import {operadorDecis} from './usuarioDecis.js';

import {produtoExigeSerie,produtosSemSerie,validarSerieProduto} from './excecoesSerie.js';



type Nota={numero:number;filial:number;fornecedor:number;serie:string;chave:string|null;nome:string;emissao:string;romaneio:number|null;filial_estoque:number|null;conferida:boolean;bloqueio?:string;destino_estoque?:number};

type Produto={codigo:number;descricao:string;referencia:string|null;volumes:number;esperado:number};

type Etapa='EAN'|'PRODUTO'|'SERIE'|'EPC'|'REVISAO';

type Rascunho={ean:string;produto?:number;serie?:string|null;corrigir_epc?:string;avariada?:boolean;serie_validada?:boolean};

type Entrada={

 empresa_id:string;recebimento_atual?:string|null;

 id:string;conexao_id:string;empresa_decis:number;versao:number;versao_entrada?:number;nota:Nota;produtos:Produto[];

 etapa:Etapa;leitura:Rascunho|null;status:'EM_CONFERENCIA'|'AGUARDANDO_INTEGRACAO'|'INTEGRADA';

 retorno_decis:{romaneio:number;filial:number;origem:number;instrucao:number}|null;

};

const inteiro=z.coerce.number().int().positive().max(2147483647);

const nf=z.string().trim().regex(/^(?:\d{1,10}|\d{44})$/,'Informe o número da nota ou a chave de 44 dígitos.');

const selecionar=z.object({numero:inteiro,filial:inteiro,fornecedor:inteiro,serie:z.string().max(12),filial_estoque:inteiro});

type Decis=Awaited<ReturnType<typeof abrirDecisIdentificacao>>;



async function consultarNotas(decis:Decis,filtro:{valor?:string;selecao?:z.infer<typeof selecionar>}){

 const d=filtro.selecao;

 const chave=filtro.valor?.length===44?filtro.valor:null;

 const numero=d?.numero??Number(chave?chave.slice(25,34):filtro.valor);

 const resultado=await decis.pool.request().input('empresa',sql.Int,decis.empresa)

  .input('numero',sql.Int,numero).input('chave',sql.VarChar(44),chave)

  .input('filial',sql.Int,d?.filial??null).input('fornecedor',sql.Int,d?.fornecedor??null)

  .input('serie',sql.VarChar(12),d?.serie??null).query<Nota>(`

   SELECT TOP (51) n.NOTA_FISCAL AS numero,n.FILIAL AS filial,n.PESSOA AS fornecedor,RTRIM(n.SERIE) AS serie,

    CASE WHEN LEN(COALESCE(e.chave,RTRIM(n.CODIGOACESSO)))=44

      AND COALESCE(e.chave,RTRIM(n.CODIGOACESSO)) NOT LIKE '%[^0-9]%'

      THEN COALESCE(e.chave,RTRIM(n.CODIGOACESSO)) END AS chave,

    COALESCE(NULLIF(RTRIM(n.NOMEPESSOA),''),CONVERT(varchar(20),n.PESSOA)) AS nome,

    CONVERT(varchar(10),n.DATA_EMISSAO,23) AS emissao,NULLIF(n.ROMANEIO,0) AS romaneio,

    COALESCE(NULLIF(c.FilialEstoque,0),NULLIF(n.FilialEstoque,0),n.FILIAL) AS filial_estoque,

    CONVERT(bit,CASE WHEN n.DataHoraConferencia IS NOT NULL

      OR (c.INSTRUCAO=52 AND c.SITUACAO='E' AND c.STATUS_ESTOQUE='E') THEN 1 ELSE 0 END) AS conferida

   FROM dbo.VDNOTAC n

   LEFT JOIN dbo.VDORCAMENTOC c ON c.EMPRESA=n.EMPRESA AND c.FILIAL=n.FILIAL AND c.ORCAMENTO=n.ROMANEIO

   OUTER APPLY (

     SELECT TOP (1) NULLIF(RTRIM(e.CHAVEACESSO),'') AS chave FROM dbo.VDNOTAELETRONICA e

     WHERE e.EMPRESA=n.EMPRESA AND e.FILIAL=n.FILIAL AND e.ENTRADA_SAIDA=n.ENTRADA_SAIDA

       AND e.PESSOA=n.PESSOA AND e.NOTA_FISCAL=n.NOTA_FISCAL AND e.SERIE=n.SERIE

       AND NULLIF(RTRIM(e.CHAVEACESSO),'') IS NOT NULL ORDER BY e.SEQUENCIA DESC

   ) e

   WHERE n.EMPRESA=@empresa AND n.ENTRADA_SAIDA='E' AND ISNULL(n.FLAG_CANCELADO,'N')='N'

     AND n.NOTA_FISCAL=@numero AND (@chave IS NULL OR @chave IN (e.chave,n.CODIGOACESSO))

     AND (@filial IS NULL OR (n.FILIAL=@filial AND n.PESSOA=@fornecedor AND RTRIM(n.SERIE)=@serie))

   ORDER BY n.DATA_EMISSAO DESC,n.FILIAL,n.PESSOA,n.SERIE OPTION(RECOMPILE);`);

 return resultado.recordset;

}



export async function buscarNotasCompras(empresa:number,valor:unknown){

 const leitura=nf.parse(valor);

 if(leitura.length!==44)inteiro.parse(leitura);

 const decis=await abrirDecisIdentificacao(empresa);

 try{

  const notas=await consultarNotas(decis,{valor:leitura});

  if(notas.length>50)throw new Error('Há mais de 50 notas com este número. Informe a chave de acesso.');

  if(!notas.length)return notas;

  const recebidas=(await banco.query<{filial:number;fornecedor:number;serie:string;romaneio:number|null;origem:string}>(`

   SELECT filial,fornecedor,serie,romaneio,origem FROM logistica_compras_recebidas_decis

    WHERE empresa_id=$1 AND conexao_id=$2 AND empresa_decis=$3 AND numero=$4;`,

  [empresa,decis.conexao,decis.empresa,notas[0].numero])).rows;

  return notas.map(n=>{

   const recebida=recebidas.find(r=>r.filial===n.filial&&r.fornecedor===n.fornecedor&&r.serie===n.serie);

   return {...n,bloqueio:recebida?mensagemRecebida(n.numero,recebida):n.conferida?mensagemRecebida(n.numero):undefined};

  });

 }finally{await decis.pool.close();}

}



function mensagemRecebida(numero:number,r?:{romaneio:number|null;origem:string}){

 const detalhe=r?.romaneio&&r.origem!=='NOTA_CONFERIDA'?' no romaneio '+r.romaneio:'';

 return 'A NF '+numero+' já foi recebida no Decis'+detalhe+'. Nova entrada bloqueada.';

}



async function bloquearRecebida(c:PoolClient,empresa:number,conexao:number,empresaDecis:number,n:Nota){

 const r=(await c.query<{romaneio:number|null;origem:string}>(`

  SELECT romaneio,origem FROM logistica_compras_recebidas_decis

   WHERE empresa_id=$1 AND conexao_id=$2 AND empresa_decis=$3 AND filial=$4 AND fornecedor=$5 AND numero=$6 AND serie=$7;`,

 [empresa,conexao,empresaDecis,n.filial,n.fornecedor,n.numero,n.serie])).rows[0];

 return r?mensagemRecebida(n.numero,r):undefined;

}



async function itensNota(decis:Decis,nota:Nota){

 return (await decis.pool.request().input('empresa',sql.Int,decis.empresa).input('numero',sql.Int,nota.numero)

  .input('filial',sql.Int,nota.filial).input('fornecedor',sql.Int,nota.fornecedor)

  .input('serie',sql.VarChar(12),nota.serie).query<Produto>(`

   SELECT n.ITEM AS codigo,

     COALESCE(NULLIF(RTRIM(i.DESCRICAO),''),MAX(NULLIF(RTRIM(n.DESCRICAO),'')),CONVERT(varchar(20),n.ITEM)) AS descricao,

     r.referencia,CASE WHEN i.ComposicaoVolume=2 THEN 2 ELSE 1 END AS volumes,

     SUM(CONVERT(decimal(20,6),n.QUANTIDADE))*CASE WHEN i.ComposicaoVolume=2 THEN 2 ELSE 1 END AS esperado

   FROM dbo.VDNOTAI n JOIN dbo.CEITEM i ON i.EMPRESA=n.EMPRESA AND i.ITEM=n.ITEM

   OUTER APPLY (SELECT MAX(NULLIF(RTRIM(e.REFERENCIA),'')) AS referencia

     FROM dbo.CEESTRUTURA e WHERE e.EMPRESA=i.EMPRESA AND e.ITEM=i.ITEM) r

   WHERE n.EMPRESA=@empresa AND n.FILIAL=@filial AND n.PESSOA=@fornecedor

     AND n.ENTRADA_SAIDA='E' AND n.NOTA_FISCAL=@numero AND n.SERIE=@serie

   GROUP BY n.ITEM,i.DESCRICAO,i.ComposicaoVolume,r.referencia

   ORDER BY n.ITEM;`)).recordset.map(p=>({...p,esperado:Number(p.esperado)}));

}



async function conferirPreexistencia(decis:Decis,n:Nota){

 if(n.conferida)throw new Error('O Decis já registra uma conferência para esta nota.');

 if(!n.romaneio)throw new Error('A nota precisa estar vinculada ao romaneio de compra antes da conferência.');

 const anterior=await decis.pool.request().input('empresa',sql.Int,decis.empresa).input('filial',sql.Int,n.filial_estoque??n.filial)

  .input('pessoa',sql.Int,n.fornecedor).input('emissao',sql.VarChar(10),n.emissao).input('numero',sql.VarChar(12),String(n.numero)).query(`

   SELECT TOP(1) c.ORCAMENTO

   FROM dbo.VDORCAMENTOC c JOIN dbo.VDORCAMENTOOBS o ON o.EMPRESA=c.EMPRESA AND o.FILIAL=c.FILIAL AND o.ORCAMENTO=c.ORCAMENTO

   CROSS APPLY (SELECT CONVERT(nvarchar(max),o.OBSERVACAO) obs) a

   WHERE c.EMPRESA=@empresa AND c.FILIAL=@filial AND c.PESSOA=@pessoa AND c.INSTRUCAO=52

    AND c.STATUS_ESTOQUE='E' AND c.SITUACAO='E'

    AND NOT EXISTS(SELECT 1 FROM dbo.CSH_EntradaComprasParcelas r WHERE r.Empresa=c.EMPRESA AND r.FilialEstoque=c.FILIAL AND r.Romaneio=c.ORCAMENTO)

    AND c.DATA_ORCAMENTO>=CONVERT(date,@emissao,23)

    AND a.obs LIKE N'%Notas Fiscais:%'

    AND CHARINDEX(N' '+@numero+N' ',

       REPLACE(REPLACE(REPLACE(REPLACE(a.obs,N'.',N''),N':',N' '),CHAR(13),N' '),CHAR(10),N' ')+N' ')>0

   OPTION(RECOMPILE);

  `);

 if(anterior.recordset.length)throw new Error('A nota já consta na O.C. Baixa de Material '+anterior.recordset[0].ORCAMENTO+' do Decis.');

}



async function transacao<T>(trabalho:(c:PoolClient)=>Promise<T>){

 const c=await banco.connect();

 try{await c.query('BEGIN');const resultado=await trabalho(c);await c.query('COMMIT');return resultado;}

 catch(e){await c.query('ROLLBACK').catch(()=>{});throw e;}

 finally{c.release();}

}



async function evento(c:PoolClient,id:string,usuario:number,tipo:string,detalhe:string){

 await c.query('INSERT INTO logistica_entradas_compras_eventos(entrada_id,usuario_id,evento,detalhe) VALUES($1,$2,$3,$4)',[id,usuario,tipo,detalhe]);

}



async function entrada(empresa:number,id:number,c:PoolClient|typeof banco=banco,travar=false){

 const r=(await c.query<Entrada>('SELECT * FROM logistica_entradas_compras WHERE empresa_id=$1 AND id=$2'+(travar?' FOR UPDATE':''),[empresa,id])).rows[0];

 if(!r)throw new Error('Conferência não encontrada.');

 return r;

}



async function retrato(c:PoolClient|typeof banco,r:Entrada){

 const excecoes=await produtosSemSerie(Number(r.empresa_id),{conexao:Number(r.conexao_id),empresa:r.empresa_decis},c);

 const l=(await c.query<{produto:number;quantidade:number;avariados:number}>(`SELECT produto,COUNT(*)::int AS quantidade,COUNT(*) FILTER(WHERE avariada)::int avariados FROM logistica_entradas_compras_leituras WHERE entrada_id=$1 GROUP BY produto`,[r.id])).rows;

 const leituras=(await c.query(`SELECT l.id,l.produto,l.ean,l.numero_serie,l.epc,l.avariada,l.recebimento_id,l.criado_em,u.nome usuario FROM logistica_entradas_compras_leituras l LEFT JOIN usuarios u ON u.id=l.usuario_id WHERE l.entrada_id=$1 ORDER BY l.id`,[r.id])).rows;

 const recebimentos=(await c.query(`SELECT r.*,u.nome conferente,u2.nome resolvido_por_nome FROM logistica_compras_recebimentos r JOIN usuarios u ON u.id=r.conferido_por LEFT JOIN usuarios u2 ON u2.id=r.resolvido_por WHERE entrada_id=$1 ORDER BY id DESC`,[r.id])).rows;

 const contados=new Map(l.map(v=>[v.produto,v.quantidade]));

 return {leituras,recebimentos,id:r.id,nota:r.nota,status:r.status,etapa:r.etapa,leitura:r.leitura,versao:r.versao,versao_entrada:r.versao_entrada??r.versao,retorno_decis:r.retorno_decis,

  produtos:r.produtos.map(p=>({...p,exige_serie:produtoExigeSerie(p.codigo,excecoes),contados:contados.get(p.codigo)??0,avariados:l.find(v=>v.produto===p.codigo)?.avariados??0}))};

}



export async function abrirEntradaCompras(empresa:number,usuario:number,dados:unknown){

 const selecao=selecionar.parse(dados);

 await exigirFilialSaida(empresa,usuario,selecao.filial_estoque);

 const decis=await abrirDecisIdentificacao(empresa);

 try{

  const [nota]=await consultarNotas(decis,{selecao});

  if(nota)nota.destino_estoque=selecao.filial_estoque;

  if(!nota)throw new Error('Nota não encontrada para conferência. Entre em contato com Compras.');

  return await transacao(async c=>{

   const bloqueio=await bloquearRecebida(c,empresa,decis.conexao,decis.empresa,nota);

   if(bloqueio)throw new Error(bloqueio);

   if(nota.conferida)throw new Error(mensagemRecebida(nota.numero));

   const args=[empresa,decis.conexao,decis.empresa,nota.filial,nota.fornecedor,nota.numero,nota.serie,nota.chave];

   const existente=async()=>(await c.query<Entrada>(`

    SELECT * FROM logistica_entradas_compras

    WHERE empresa_id=$1 AND conexao_id=$2 AND empresa_decis=$3 AND

      ((filial=$4 AND fornecedor=$5 AND numero=$6 AND serie=$7) OR ($8::varchar IS NOT NULL AND chave_nfe=$8))

    LIMIT 1;`,args)).rows[0];

   let atual=await existente();

   if(atual){if(atual.status==='EM_CONFERENCIA'&&Number(atual.nota.destino_estoque??atual.nota.filial_estoque??atual.nota.filial)!==selecao.filial_estoque)throw new Error('Esta nota está em conferência em outra filial de estoque. Retome a conferência na filial indicada no histórico.');return retrato(c,atual);}

   await conferirPreexistencia(decis,nota);

   const produtos=await itensNota(decis,nota);

   if(!produtos.length)throw new Error('A nota não possui itens de estoque para conferir.');

   if(produtos.some(p=>!Number.isSafeInteger(p.esperado)||p.esperado<=0))throw new Error('A nota contém quantidade incompatível com a conferência por etiqueta.');

   const nova=(await c.query<Entrada>(`

    INSERT INTO logistica_entradas_compras

      (empresa_id,conexao_id,empresa_decis,filial,fornecedor,numero,serie,chave_nfe,nota,produtos,iniciado_por)

    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) ON CONFLICT DO NOTHING RETURNING *;`,

    [...args,JSON.stringify(nota),JSON.stringify(produtos),usuario])).rows[0];

   atual=nova??await existente();

   if(!atual)throw new Error('Não foi possível abrir a conferência. Busque a nota novamente.');

   if(nova)await evento(c,atual.id,usuario,'INICIADA','Conferência aberta no Hub.');

   return retrato(c,atual);

  });

 }finally{await decis.pool.close();}

}



export async function listarEntradasCompras(empresa:number,busca:unknown){

 const d=z.object({antes:z.coerce.number().int().positive().optional(),nota:z.coerce.number().int().positive().max(2147483647).optional()}).parse(busca);

 return (await banco.query(`

  SELECT c.id,c.nota,c.status,c.alterado_em,u.nome AS iniciado_por,f.nome AS encerrado_por,

    (SELECT COUNT(*)::int FROM logistica_entradas_compras_leituras l WHERE l.entrada_id=c.id) AS contados

  FROM logistica_entradas_compras c JOIN usuarios u ON u.id=c.iniciado_por

  LEFT JOIN usuarios f ON f.id=c.encerrado_por

  WHERE c.empresa_id=$1 AND ($2::bigint IS NULL OR c.id<$2) AND ($3::bigint IS NULL OR c.numero=$3)

  ORDER BY c.id DESC LIMIT 50;`,[empresa,d.antes??null,d.nota??null])).rows;

}



export async function consultarEntradaCompras(empresa:number,id:number,coletor?:string,usuario?:number){

 const r=await entrada(empresa,id);

 if(coletor&&r.status==='EM_CONFERENCIA'){

  z.string().uuid().parse(coletor);

  const draft=(await banco.query('SELECT * FROM logistica_compras_rascunhos WHERE entrada_id=$1 AND coletor=$2',[id,coletor])).rows[0];

  if(draft&&Number(draft.usuario_id)!==usuario)throw new Error('Abra a conferência no seu próprio usuário/coletor.');

  r.versao_entrada=r.versao;r.versao=Number(draft?.versao??0);

  if(draft){r.leitura=draft.leitura;r.etapa=draft.etapa;}

 }

 const dados=await retrato(banco,r);

 if(coletor&&!dados.leitura&&dados.status==='EM_CONFERENCIA')dados.etapa=dados.produtos.every(p=>p.contados===p.esperado)?'REVISAO':'EAN';

 return dados;

}



export function candidatosComprasLote(notas:Pick<Entrada,'id'|'produtos'>[],contagens:Map<string,number>,codigo:number|null){

 return notas.flatMap(n=>n.produtos.filter(p=>codigo===null||p.codigo===codigo).map(p=>({

  id:n.id,codigo:p.codigo,descricao:p.descricao,referencia:p.referencia,restantes:p.esperado-(contagens.get(n.id+':'+p.codigo)??0),

 }))).filter(p=>p.restantes>0);

}



export async function prepararLeituraComprasLote(empresa:number,usuario:number,body:unknown){

 const d=z.object({entradas:z.array(inteiro).min(1).max(30),ean:z.string().trim().min(1).max(100)}).parse(body);

 const ids=[...new Set(d.entradas)];

 const {rows}=await banco.query<Entrada>('SELECT * FROM logistica_entradas_compras WHERE empresa_id=$1 AND id=ANY($2::bigint[]) ORDER BY array_position($2::bigint[],id)',[empresa,ids]);

 if(rows.length!==ids.length)throw new Error('Uma das conferências do lote não foi encontrada.');

 if(rows.some(r=>r.status==='EM_CONFERENCIA'&&r.leitura))throw new Error('Há uma leitura em andamento. Retome este volume para continuar o lote.');

 const disponiveis=rows.filter(r=>r.status==='EM_CONFERENCIA'&&r.etapa==='EAN');

 if(!disponiveis.length)throw new Error('Retome os volumes em andamento ou revise o encerramento do lote.');

 const r=disponiveis[0];

 if(rows.some(x=>x.empresa_decis!==r.empresa_decis||String(x.conexao_id)!==String(r.conexao_id)))throw new Error('As notas do lote precisam usar a mesma conexão Decis.');

 async function rejeitar(erro:string){

  await transacao(c=>evento(c,r.id,usuario,'ERRO','Conferência em lote · EAN '+d.ean+' · '+erro));

  return {erro,candidatos:[],cadastrado:false};

 }

 const regras=(await obterRegrasIdentificacao(empresa)).regras;

 const erro=validarLeituraIdentificacao('EAN',d.ean,regras);

 if(erro)return rejeitar(erro);

 const conexao=await abrirDecisIdentificacao(empresa,{conexao_id:Number(r.conexao_id),empresa_decis:r.empresa_decis});

 try{

  const codigos=await codigoDecis(conexao.pool,conexao.empresa,d.ean);

  const eans=codigos.filter(c=>Number(c.tipo)===2||eanLegadoValido(c));

  if(eans.length>1)return rejeitar('EAN duplicado no Decis.');

  if(!eans.length&&codigos.length)return rejeitar('O código está cadastrado com outro tipo de identificação.');

  const {rows:vinculos}=await banco.query<{produto:number}>(`

   SELECT DISTINCT produto FROM logistica_entradas_compras_leituras

   WHERE entrada_id=ANY($1::bigint[]) AND ean=$2`,[ids,d.ean]);

  if(vinculos.length>1||(eans[0]&&vinculos[0]&&vinculos[0].produto!==Number(eans[0].codigo)))

   return rejeitar('O EAN já foi conferido para um produto diferente no lote. Revise as leituras.');

  const codigo=eans[0]?Number(eans[0].codigo):vinculos[0]?.produto??null;

  const qualificados=codigo===null?disponiveis:disponiveis.filter(n=>n.produtos.some(p=>p.codigo===codigo));

  const {rows:leituras}=await banco.query<{entrada_id:string;produto:number;quantidade:number}>(`

   SELECT entrada_id,produto,COUNT(*)::int quantidade FROM logistica_entradas_compras_leituras

   WHERE entrada_id=ANY($1::bigint[]) GROUP BY entrada_id,produto`,[qualificados.map(n=>n.id)]);

  const contagens=new Map(leituras.map(l=>[l.entrada_id+':'+l.produto,l.quantidade]));

  const candidatos=candidatosComprasLote(qualificados,contagens,codigo);

  if(!candidatos.length)return rejeitar(codigo!==null&&!qualificados.length?'Produto não consta nas notas deste lote. Entre em contato com Compras.':codigo===null?'Nenhum volume pendente para este lote.':'O produto já atingiu a quantidade prevista nas notas disponíveis.');

  return {cadastrado:Boolean(eans[0]),produto_identificado:codigo!==null,candidatos};

 }finally{await conexao.pool.close();}

}



export async function historicoEntradaCompras(empresa:number,id:number,busca:unknown){

 const d=z.object({antes:z.coerce.number().int().positive().optional(),nota:z.coerce.number().int().positive().max(2147483647).optional()}).parse(busca);

 await entrada(empresa,id);

 return (await banco.query(`

  SELECT e.id,e.evento,e.detalhe,e.criado_em,u.nome AS usuario

  FROM logistica_entradas_compras_eventos e JOIN usuarios u ON u.id=e.usuario_id

  WHERE e.entrada_id=$1 AND ($2::bigint IS NULL OR e.id<$2) ORDER BY e.id DESC LIMIT 50;`,[id,d.antes??null])).rows;

}



const operacao=z.object({

 versao:z.number().int().nonnegative(),

 acao:z.enum(['LER','SELECIONAR','CANCELAR_ITEM','SALVAR','ENCERRAR','RETOMAR']),

 coletor:z.string().uuid().optional(),lote:inteiro.optional(),versao_entrada:z.number().int().nonnegative().optional(),

 valor:z.string().trim().max(100).optional(),avariada:z.boolean().optional(),divergencias:z.array(divergenciaCompra).max(1000).default([]),avarias:z.array(avariaCompra).max(10000).default([]),filial_estoque:inteiro.optional(),

});



async function integrarEntradaComprasLegada(empresa:number,usuario:number,id:number){

 return transacao(async c=>{

  const atual=await entrada(empresa,id,c,true);

  if(atual.status==='INTEGRADA')return retrato(c,atual);

  if(atual.status!=='AGUARDANDO_INTEGRACAO')throw new Error('Encerre a contagem antes de lançar no Decis.');

  const volumes=(await c.query<VolumeCompra>(

   'SELECT produto,ean,numero_serie,epc FROM logistica_entradas_compras_leituras WHERE entrada_id=$1 ORDER BY id',

   [id],

  )).rows;

  try{

   const excecoes=await produtosSemSerie(empresa,{conexao:Number(atual.conexao_id),empresa:atual.empresa_decis},c);

   for(const volume of volumes){

    const produto=atual.produtos.find(p=>p.codigo===volume.produto);

    if(!produto)throw new ConflitoIdentificacao('O produto da leitura não consta na nota.');

    const erro=validarSerieProduto(produto,volume.numero_serie,excecoes);

    if(erro)throw new ConflitoIdentificacao(erro);

   }

   const operador=await operadorDecis(empresa,usuario);

   if(!operador.codigo)throw new ConflitoIdentificacao('Vincule a matrícula pessoal do operador no Decis em Configurações → Usuários.');

   const retorno=await lancarEntradaComprasDecis(empresa,operador.codigo,{

    conexao_id:Number(atual.conexao_id),empresa_decis:atual.empresa_decis,

   },atual.nota,volumes,['ControlSHub','Compras',empresa,id].join(':'));

   await c.query(`

    UPDATE logistica_entradas_compras SET status='INTEGRADA',retorno_decis=$2,alterado_em=NOW(),versao=versao+1

    WHERE id=$1;`,[id,JSON.stringify(retorno)]);

   await evento(c,atual.id,usuario,'INTEGRADA','Romaneio '+retorno.romaneio+' · Filial '+retorno.filial+' · Instrução 52.');

   Object.assign(atual,{status:'INTEGRADA',retorno_decis:retorno,versao:atual.versao+1});

  }catch(e){

   const erro=e instanceof ConflitoIdentificacao?e.message:'Falha ao consultar ou lançar o romaneio no Decis. Consulte o histórico antes de tentar novamente.';

   if(!(e instanceof ConflitoIdentificacao))console.error('Falha na integração de Entrada Compras',{id,erro:(e as Error).message});

   await evento(c,atual.id,usuario,'ERRO',erro);

   return {...await retrato(c,atual),erro};

  }

  return retrato(c,atual);

 });

}



export async function integrarEntradaCompras(empresa:number,usuario:number,id:number){

 const antes=await entrada(empresa,id);

 await exigirFilialSaida(empresa,usuario,antes.nota.destino_estoque??antes.nota.filial_estoque??antes.nota.filial);

 if(!antes.recebimento_atual)return integrarEntradaComprasLegada(empresa,usuario,id);

 return transacao(async c=>{

  // Same lock order as receipt capture. Native key survives a crash before PostgreSQL commits.

  const atual=await entrada(empresa,id,c,true);

  if(atual.status!=='AGUARDANDO_INTEGRACAO')return retrato(c,atual);

  const r=(await c.query('SELECT * FROM logistica_compras_recebimentos WHERE id=$1 AND entrada_id=$2 FOR UPDATE',[atual.recebimento_atual,id])).rows[0];

  if(!r)throw new Error('Recebimento não encontrado. Nenhum estoque alterado.');

  const volumes=(await c.query<VolumeCompra&{avariada:boolean}>('SELECT produto,ean,numero_serie,epc,avariada FROM logistica_entradas_compras_leituras WHERE entrada_id=$1 AND recebimento_id=$2 ORDER BY id',[id,r.id])).rows;

  try{

   const operador=await operadorDecis(empresa,usuario);

   if(!operador.codigo)throw new ConflitoIdentificacao('Vincule a matrícula pessoal do operador no Decis em Configurações → Usuários.');

   const retorno=volumes.length?await lancarRecebimentoComprasDecis(empresa,operador.codigo,{conexao_id:Number(atual.conexao_id),empresa_decis:atual.empresa_decis},{...atual.nota,destino_estoque:r.filial_estoque,previstos:atual.produtos.map(p=>({produto:p.codigo,quantidade:p.esperado/p.volumes,volumes:p.volumes}))},volumes.map(v=>({...v,...r.avarias.find((a:{epc:string})=>a.epc===v.epc)})),['CSH','Compras',empresa,id,r.id].join(':')):null;

   await c.query('UPDATE logistica_compras_recebimentos SET integrado_em=now(),retorno_decis=$2 WHERE id=$1',[r.id,retorno?JSON.stringify(retorno):null]);

   await c.query("UPDATE logistica_entradas_compras SET status='INTEGRADA',retorno_decis=$2,alterado_em=now(),versao=versao+1 WHERE id=$1",[id,retorno?JSON.stringify(retorno):null]);

   Object.assign(atual,{status:'INTEGRADA',retorno_decis:retorno,versao:atual.versao+1});

   await evento(c,atual.id,usuario,'INTEGRADA',retorno?'Recebimento '+r.id+' · Romaneio '+retorno.romaneio+' · Filial '+retorno.filial:'Ocorrências registradas sem unidades recebidas. Nenhuma entrada de estoque gerada.');

   return retrato(c,atual);

  }catch(e){

   const erro=e instanceof ConflitoIdentificacao?e.message:'Não foi possível integrar este recebimento. As leituras estão salvas; tente novamente sem rebipar.';

   console.error('Integração de recebimento de compras',{id,recebimento:r.id,erro:(e as Error).message});

   await evento(c,atual.id,usuario,'ERRO',erro);return {...await retrato(c,atual),erro};

  }

 });

}



export async function operarEntradaCompras(empresa:number,usuario:number,id:number,dados:unknown){

 const d=operacao.parse(dados);

 const resultado=await transacao(async c=>{

  const atual=await entrada(empresa,id,c,true);

  if(d.lote&&!(await c.query(`SELECT 1 FROM logistica_compras_lotes l JOIN logistica_compras_lote_notas n ON n.lote_id=l.id WHERE l.id=$1 AND l.empresa_id=$2 AND n.entrada_id=$3 AND l.status='ABERTO'`,[d.lote,empresa,id])).rowCount)throw new Error('Este lote foi encerrado ou a nota foi retirada dele. Atualize os lotes da filial.');

  const pessoal=Boolean(d.coletor&&['LER','SELECIONAR','CANCELAR_ITEM','SALVAR'].includes(d.acao)&&atual.status==='EM_CONFERENCIA');

  if(pessoal){

   const criada=(await c.query(`INSERT INTO logistica_compras_rascunhos(entrada_id,coletor,usuario_id,etapa,leitura)

    VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING RETURNING entrada_id`,[id,d.coletor,usuario,atual.leitura?atual.etapa:'EAN',atual.leitura?JSON.stringify(atual.leitura):null])).rowCount;

   if(criada&&atual.leitura){

    await c.query("UPDATE logistica_entradas_compras SET leitura=NULL,etapa='EAN',versao=versao+1 WHERE id=$1",[id]);atual.versao++;

   }

   const draft=(await c.query('SELECT * FROM logistica_compras_rascunhos WHERE entrada_id=$1 AND coletor=$2 FOR UPDATE',[id,d.coletor])).rows[0];

   if(Number(draft.usuario_id)!==usuario)throw new Error('Abra a conferência no seu próprio usuário/coletor.');

   atual.versao_entrada=atual.versao;atual.versao=Number(draft.versao);atual.etapa=draft.etapa;atual.leitura=draft.leitura;

  }

  const responder=async(erro?:string)=>({...await retrato(c,atual),erro});

  const rejeitar=async(msg:string)=>{

   await evento(c,atual.id,usuario,'ERRO',msg);

   return responder(msg);

  };

  if(d.acao==='RETOMAR'){

   if(atual.versao!==d.versao)return responder('A nota foi atualizada em outro aparelho. Atualize antes de continuar.');

   const estado=await retrato(c,atual);

   if(atual.status!=='INTEGRADA'||estado.produtos.every(p=>p.contados>=p.esperado))return responder('Não há saldo pendente para nova conferência.');

   const destino=d.filial_estoque??atual.nota.destino_estoque??atual.nota.filial_estoque??atual.nota.filial;

   await exigirFilialSaida(empresa,usuario,destino);

   await c.query("UPDATE logistica_entradas_compras SET status='EM_CONFERENCIA',etapa='EAN',leitura=NULL,recebimento_atual=NULL,recebido_liberado_em=NULL,recebido_liberado_por=NULL,nota=jsonb_set(nota,'{destino_estoque}',to_jsonb($2::int)),versao=versao+1,alterado_em=now() WHERE id=$1",[id,destino]);

   Object.assign(atual,{status:'EM_CONFERENCIA',etapa:'EAN',leitura:null,recebimento_atual:null,nota:{...atual.nota,destino_estoque:destino},versao:atual.versao+1});

   await evento(c,atual.id,usuario,'RETOMADA','Novo recebimento · Filial '+destino);return responder();

  }

  if(atual.status!=='EM_CONFERENCIA')return responder('Esta conferência já foi encerrada.');

  await exigirFilialSaida(empresa,usuario,atual.nota.destino_estoque??atual.nota.filial_estoque??atual.nota.filial);

  const bloqueio=await bloquearRecebida(c,empresa,Number(atual.conexao_id),atual.empresa_decis,atual.nota);

  if(bloqueio)return rejeitar(bloqueio);

  if(atual.versao!==(d.coletor&&!pessoal?(d.versao_entrada??d.versao):d.versao))return rejeitar('A conferência foi atualizada. O progresso foi preservado; atualize o histórico antes de continuar.');

  const salvar=async(etapa:Etapa,leitura:Rascunho|null,tipo:string,detalhe:string)=>{

   if(pessoal){

    await c.query('UPDATE logistica_compras_rascunhos SET etapa=$3,leitura=$4,versao=versao+1,alterado_em=now() WHERE entrada_id=$1 AND coletor=$2',[id,d.coletor,etapa,leitura?JSON.stringify(leitura):null]);

    await c.query("UPDATE logistica_entradas_compras SET etapa=$2,versao=versao+1,alterado_em=now() WHERE id=$1",[id,etapa==='REVISAO'?'REVISAO':'EAN']);

    atual.versao_entrada=(atual.versao_entrada??0)+1;

   }else await c.query('UPDATE logistica_entradas_compras SET etapa=$2,leitura=$3,versao=versao+1,alterado_em=now() WHERE id=$1',[id,etapa,leitura?JSON.stringify(leitura):null]);

   Object.assign(atual,{etapa,leitura,versao:atual.versao+1});

   await evento(c,atual.id,usuario,tipo,detalhe);

   return responder();

  };

  const estado=await retrato(c,atual);

  const completo=estado.produtos.every(p=>p.contados===p.esperado);

  if(pessoal&&!atual.leitura&&atual.etapa==='REVISAO'&&!completo)atual.etapa='EAN';

  if(d.acao==='SALVAR')return salvar(atual.etapa,atual.leitura,'SALVA','Progresso salvo na etapa '+atual.etapa+'.');

  if(d.acao==='ENCERRAR'){

   if(atual.leitura||(await c.query('SELECT 1 FROM logistica_compras_rascunhos WHERE entrada_id=$1 AND leitura IS NOT NULL LIMIT 1',[id])).rowCount)return rejeitar('Há um volume em leitura. Cada conferente precisa concluir ou cancelar seu volume antes de finalizar.');

   let divergencias;try{divergencias=validarDivergenciasCompras(estado.produtos,d.divergencias,(await unidadesRecebimentoCompras(empresa)).map(u=>u.filial));}catch(e){return rejeitar((e as Error).message);}

   const novas=estado.leituras.filter(l=>!l.recebimento_id);

   const avariadas=novas.filter(l=>l.avariada);

   if(d.avarias.length!==avariadas.length||new Set(d.avarias.map(a=>a.epc)).size!==avariadas.length||avariadas.some(l=>!d.avarias.some(a=>a.epc===l.epc)))return rejeitar('Informe a característica de cada unidade avariada.');

   const destino=Number((atual.nota as Nota&{destino_estoque?:number}).destino_estoque??atual.nota.filial_estoque??atual.nota.filial);

   const excecoes=await produtosSemSerie(empresa,{conexao:Number(atual.conexao_id),empresa:atual.empresa_decis},c);

   const lidas=(await c.query<VolumeCompra>('SELECT produto,ean,numero_serie,epc FROM logistica_entradas_compras_leituras WHERE entrada_id=$1 ORDER BY id',[id])).rows;

   for(const lida of lidas){

    const item=estado.produtos.find(p=>p.codigo===lida.produto);

    if(!item)return rejeitar('O produto da leitura não consta na nota.');

    const erro=validarSerieProduto(item,lida.numero_serie,excecoes);

    if(erro&&produtoExigeSerie(item.codigo,excecoes))return salvar('SERIE',{ean:lida.ean,produto:lida.produto,corrigir_epc:lida.epc},'REVISAR_SERIE',erro+' EPC '+lida.epc+'.');

    if(erro){

     await c.query('UPDATE logistica_entradas_compras_leituras SET numero_serie=NULL WHERE entrada_id=$1 AND epc=$2',[id,lida.epc]);

     await evento(c,atual.id,usuario,'EXCECAO_SERIE','A conferência passou a usar somente o EPC '+lida.epc+' para esta unidade.');

    }

   }

   const recebimento=(await c.query(`INSERT INTO logistica_compras_recebimentos(entrada_id,divergencias,avarias,filial_estoque,conferido_por) VALUES($1,$2,$3,$4,$5) RETURNING id`,[id,JSON.stringify(divergencias),JSON.stringify(d.avarias),destino,usuario])).rows[0];

   await c.query('UPDATE logistica_entradas_compras_leituras SET recebimento_id=$2 WHERE entrada_id=$1 AND recebimento_id IS NULL',[id,recebimento.id]);

   await c.query('UPDATE logistica_entradas_compras SET recebimento_atual=$2 WHERE id=$1',[id,recebimento.id]);

   atual.recebimento_atual=recebimento.id;

   await evento(c,atual.id,usuario,'DIVERGENCIAS',JSON.stringify({divergencias,avarias:d.avarias}));

   await c.query(`

    UPDATE logistica_entradas_compras SET status='AGUARDANDO_INTEGRACAO',encerrado_por=$2,

      encerrado_em=NOW(),alterado_em=NOW(),versao=versao+1 WHERE id=$1;`,[atual.id,usuario]);

   atual.status='AGUARDANDO_INTEGRACAO';

   atual.versao++;

   await evento(c,atual.id,usuario,'ENCERRADA','Contagem encerrada e aguardando lançamento no Decis.');

   return responder();

  }

  if(d.acao==='CANCELAR_ITEM'&&atual.leitura)return salvar(completo?'REVISAO':'EAN',null,'ITEM_CANCELADO','Leitura em andamento cancelada.');

  if(completo&&!atual.leitura?.corrigir_epc)return {...await rejeitar('Todos os volumes já foram conferidos. Confirme o encerramento.'),...(d.lote&&atual.etapa==='EPC'&&{codigo_erro:'QUANTIDADE_CONFERIDA_NOTA'})};

  const valor=d.valor??'';

  const regras=(await obterRegrasIdentificacao(empresa)).regras;

  const leitura=atual.leitura;

  const escolher=async(codigo:number,ean:string)=>{

   const p=estado.produtos.find(p=>p.codigo===codigo);

   if(!p)return rejeitar('Produto '+codigo+' não consta nesta nota. Entre em contato com Compras.');

   if(p.contados>=p.esperado)return rejeitar('O produto '+codigo+' já atingiu a quantidade da nota. EAN '+ean+'.');

   if((await c.query('SELECT 1 FROM logistica_entradas_compras_leituras WHERE entrada_id=$1 AND ean=$2 AND produto<>$3 LIMIT 1',[id,ean,codigo])).rowCount)

    return rejeitar('O EAN '+ean+' já foi conferido em outro produto desta nota.');

   return salvar(p.exige_serie?'SERIE':'EPC',{ean,produto:codigo,avariada:leitura?.avariada??d.avariada??false,...(!p.exige_serie&&{serie:null})},'PRODUTO','EAN '+ean+' · Produto '+codigo+' · '+p.descricao);

  };

  if(atual.etapa==='PRODUTO'&&d.acao==='SELECIONAR'&&leitura){

   const codigo=inteiro.safeParse(valor);

   if(!codigo.success)return rejeitar('Informe um código de produto válido.');

   return escolher(codigo.data,leitura.ean);

  }

  if(atual.etapa==='SERIE'&&leitura){

   if(d.acao==='LER'){

    const p=estado.produtos.find(p=>p.codigo===leitura.produto);

    if(p&&!p.exige_serie)return salvar(leitura.corrigir_epc?'REVISAO':'EPC',leitura.corrigir_epc?null:{...leitura,serie:null},'EXCECAO_SERIE','Produto identificado apenas pelo EPC.');

    const serie=normalizarSerieCompra(valor);
    const erro=validarLeituraIdentificacao('SERIE',serie,regras);

    if(erro||valor.length>50)return rejeitar('Série '+valor+' · '+(erro??'O romaneio aceita até 50 caracteres.'));

    if(p&&modeloNoLugarDaSerie(serie,[p.referencia],p.descricao))return rejeitar('O código '+serie+' é o modelo/referência do produto '+p.codigo+', não o número de série. Leia a etiqueta S/N ou número de série do equipamento.');

    const existente=(await c.query(`SELECT l.*,u.nome usuario,e.numero nota_numero,e.filial nota_filial FROM logistica_entradas_compras_leituras l
     JOIN logistica_entradas_compras e ON e.id=l.entrada_id LEFT JOIN usuarios u ON u.id=l.usuario_id
     WHERE e.empresa_id=$1 AND e.conexao_id=$2 AND e.empresa_decis=$3 AND UPPER(TRIM(l.numero_serie))=$4
     AND NOT(l.entrada_id=$5 AND l.epc=COALESCE($6,'')) ORDER BY l.id LIMIT 1`,[empresa,atual.conexao_id,atual.empresa_decis,serie,id,leitura.corrigir_epc??null])).rows[0];
    if(existente)return rejeitar('A série '+serie+' já foi utilizada na NF '+existente.nota_numero+' · Filial '+existente.nota_filial+' · Produto '+existente.produto+' · EPC '+existente.epc+' · registrada por '+(existente.usuario??'operador')+' em '+new Date(existente.criado_em).toLocaleString('pt-BR',{timeZone:'America/Cuiaba'})+'. Leia outra série ou consulte o histórico para revisar o registro.');
    const erroSerie=await validarSerieCompraDecis(empresa,{conexao_id:Number(atual.conexao_id),empresa_decis:atual.empresa_decis},Number(leitura.produto),serie,p?.referencia,p?.descricao);
    if(erroSerie)return rejeitar(erroSerie);
    if(leitura.corrigir_epc){

     const decis=await abrirDecisIdentificacao(empresa,{conexao_id:Number(atual.conexao_id),empresa_decis:atual.empresa_decis});

     try{

      await validarCodigosProduto(decis.pool,decis.empresa,{epc:leitura.corrigir_epc,numero_serie:serie,sem_serie:false,

       ean:leitura.ean,codigo_produto:String(leitura.produto),chave:randomUUID()});

     }catch(e){if(e instanceof ConflitoIdentificacao)return rejeitar(e.message);throw e;}

     finally{await decis.pool.close();}

     await c.query('UPDATE logistica_entradas_compras_leituras SET numero_serie=$3 WHERE entrada_id=$1 AND epc=$2',[id,leitura.corrigir_epc,serie]);

     return salvar('REVISAO',null,'SERIE','Série '+serie+' vinculada à leitura do EPC '+leitura.corrigir_epc+'.');

    }

    return salvar('EPC',{...leitura,serie,serie_validada:true},'SERIE','Série '+serie+'.');

   }

  }

  if(d.acao!=='LER'||(atual.etapa!=='EAN'&&atual.etapa!=='EPC'))return rejeitar('A ação não corresponde à etapa atual.');

  const etapa=atual.etapa;

  const erro=validarLeituraIdentificacao(etapa,valor,regras);

  if(erro)return rejeitar(etapa+' '+valor+' · '+erro);

  const decis=await abrirDecisIdentificacao(empresa,{conexao_id:Number(atual.conexao_id),empresa_decis:atual.empresa_decis});

  try{

   if(etapa==='EAN'){

    const codigos=await codigoDecis(decis.pool,decis.empresa,valor);

    const eans=codigos.filter(r=>Number(r.tipo)===2||eanLegadoValido(r));

    if(eans.length>1)return rejeitar('O EAN '+valor+' está duplicado no Decis.');

    if(eans[0])return escolher(Number(eans[0].codigo),valor);

    if(codigos.length)return rejeitar('O código '+valor+' está cadastrado com outro tipo de identificação.');

    return salvar('PRODUTO',{ean:valor,avariada:d.avariada??false},'EAN_NAO_LOCALIZADO','EAN '+valor+' ainda não consta no cadastro do Decis.');

   }

   if(!leitura?.produto||leitura.serie===undefined)return rejeitar('Identifique o produto e indique a série antes de bipar o EPC.');

   if(valor===leitura.ean||valor===leitura.serie)return rejeitar('O EPC deve ser diferente do EAN e do número de série.');

   const produto=estado.produtos.find(p=>p.codigo===leitura.produto);

   if(!produto||produto.contados>=produto.esperado)return {...await rejeitar('O produto já atingiu a quantidade da nota.'),...(produto&&d.lote&&{codigo_erro:'QUANTIDADE_CONFERIDA_NOTA'})};

   if(produto.exige_serie&&!leitura.serie)return salvar('SERIE',{ean:leitura.ean,produto:leitura.produto},'REVISAR_SERIE','O número de série agora é obrigatório para este produto.');

   const serie=produto.exige_serie?normalizarSerieCompra(leitura.serie??''):null;
   if(serie&&modeloNoLugarDaSerie(serie,[produto.referencia],produto.descricao)){const mensagem='O código '+serie+' é o modelo/referência. Leia o número de série correto antes do EPC.';return {...await salvar('SERIE',{...leitura,serie:undefined,serie_validada:false},'REVISAR_SERIE',mensagem),erro:mensagem};}

   if(serie&&!leitura.serie_validada){
    const erroAntigo=await validarSerieCompraDecis(empresa,{conexao_id:Number(atual.conexao_id),empresa_decis:atual.empresa_decis},produto.codigo,serie,produto.referencia,produto.descricao);
    if(erroAntigo)return {...await salvar('SERIE',{...leitura,serie:undefined,serie_validada:false},'REVISAR_SERIE',erroAntigo),erro:erroAntigo};
   }
   const chaves=[['entrada-compras',empresa,atual.conexao_id,atual.empresa_decis,valor].join(':'),...(serie?[['entrada-compras-serie',empresa,atual.conexao_id,atual.empresa_decis,serie].join(':')]:[])].sort();

   for(const chave of chaves)await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[chave]);

   if(serie){

    const outra=(await c.query(`SELECT l.epc,l.produto,e.numero FROM logistica_entradas_compras_leituras l JOIN logistica_entradas_compras e ON e.id=l.entrada_id

     WHERE e.empresa_id=$1 AND e.conexao_id=$2 AND e.empresa_decis=$3 AND UPPER(l.numero_serie)=$4

     AND (e.id=$5 OR e.status IN('EM_CONFERENCIA','AGUARDANDO_INTEGRACAO')) LIMIT 1`,[empresa,atual.conexao_id,atual.empresa_decis,serie,id])).rows[0];

    if(outra)return rejeitar('A série '+serie+' já está salva na NF '+outra.numero+' com o EPC '+outra.epc+'. Consulte o histórico para conferir ou corrigir o registro antes de bipar novamente.');

   }

   const usado=await c.query(`

    SELECT 1 FROM logistica_entradas_compras_leituras l JOIN logistica_entradas_compras e ON e.id=l.entrada_id

    WHERE l.epc=$1 AND e.empresa_id=$2 AND e.conexao_id=$3 AND e.empresa_decis=$4 LIMIT 1;`,

    [valor,empresa,atual.conexao_id,atual.empresa_decis]);

   if(usado.rowCount)return rejeitar('O EPC '+valor+' já foi conferido em uma entrada.');

   try{

    await validarCodigosProduto(decis.pool,decis.empresa,{epc:valor,numero_serie:serie,sem_serie:serie===null,

     ean:leitura.ean,codigo_produto:String(leitura.produto),chave:randomUUID()});

   }catch(e){

    if(e instanceof ConflitoIdentificacao)return {...await rejeitar('EPC '+valor+' · '+e.message),...(/s[eé]rie j[aá] possui outro EPC/i.test(e.message)&&{troca_epc_disponivel:true})};

    throw e;

   }

   await c.query(`

    INSERT INTO logistica_entradas_compras_leituras(entrada_id,produto,ean,numero_serie,epc,usuario_id,avariada)

    VALUES($1,$2,$3,$4,$5,$6,$7);`,[id,leitura.produto,leitura.ean,serie,valor,usuario,leitura.avariada??false]);

   const ultima=estado.produtos.every(p=>p.contados+(p.codigo===leitura.produto?1:0)===p.esperado);

   return salvar(ultima?'REVISAO':'EAN',null,'CONTADA',

    'Produto '+leitura.produto+' · EAN '+leitura.ean+(serie?' · Série '+serie:'')+' · EPC '+valor);

  }finally{await decis.pool.close();}

 });

 if(d.acao==='RETOMAR'&&d.coletor&&resultado.status==='EM_CONFERENCIA'&&!resultado.erro)return consultarEntradaCompras(empresa,id,d.coletor,usuario);
 return d.acao==='ENCERRAR'&&resultado.status==='AGUARDANDO_INTEGRACAO'&&!resultado.erro

  ? integrarEntradaCompras(empresa,usuario,id)

  : resultado;

}



export async function retirarLeituraCompra(empresa:number,usuario:number,id:number,body:unknown){

 const d=z.object({leitura:z.coerce.number().int().positive(),coletor:z.string().uuid().optional()}).parse(body);

 await transacao(async c=>{

  const r=await entrada(empresa,id,c,true);

  await exigirFilialSaida(empresa,usuario,r.nota.destino_estoque??r.nota.filial_estoque??r.nota.filial);

  if(r.status!=='EM_CONFERENCIA')throw new Error('A nota já foi finalizada. A retirada de leitura só é permitida antes da finalização e integração.');

  const l=(await c.query('SELECT * FROM logistica_entradas_compras_leituras WHERE entrada_id=$1 AND id=$2 FOR UPDATE',[id,d.leitura])).rows[0];

  if(!l) return;

  if(l.recebimento_id)throw new Error('Esta leitura pertence a um recebimento já finalizado. Nenhum estoque foi alterado.');

  if(r.leitura?.corrigir_epc===l.epc||(await c.query("SELECT 1 FROM logistica_compras_rascunhos WHERE entrada_id=$1 AND leitura->>'corrigir_epc'=$2 LIMIT 1",[id,l.epc])).rowCount)throw new Error('Cancele a correção em andamento deste EPC antes de retirar a leitura.');

  await evento(c,r.id,usuario,'LEITURA_RETIRADA',JSON.stringify({observacao:'Retirada antes da finalização para nova conferência',...l}));

  await c.query('DELETE FROM logistica_entradas_compras_leituras WHERE entrada_id=$1 AND id=$2',[id,d.leitura]);

  await c.query("UPDATE logistica_entradas_compras SET etapa=CASE WHEN leitura IS NULL THEN 'EAN' ELSE etapa END,versao=versao+1,alterado_em=now() WHERE id=$1",[id]);

 });

 return consultarEntradaCompras(empresa,id,d.coletor,usuario);

}

