import sql from 'mssql';
import {z} from 'zod';
import {banco} from '../../banco/conexao.js';
import {abrirDecisIdentificacao} from './identificacaoDecis.js';
import {listarNotaFiscalDanfe,identificarNotaDanfe,gerarDocumentosFiscaisSelecionados} from './documentosImpressaoSeparacao.js';
type R=Record<string,any>;
const schema=z.object({tipo:z.literal('DANFE').default('DANFE'),acao:z.enum(['LISTAR','GERAR']).default('GERAR'),notas:z.array(z.string().min(1).max(150)).min(1).max(300).optional()});
const chaveNfe=(v:unknown)=>String(v??'').trim().replace(/^NFe/i,'');

export async function danfesCarga(empresa:number,carga:number,body:unknown){
 const d=schema.parse(body);
 const existente=(await banco.query('SELECT id,numero_carga FROM logistica_cargas WHERE empresa_id=$1 AND id=$2 AND NOT excluido',[empresa,carga])).rows[0];
 if(!existente)throw Object.assign(new Error('Carga não localizada nesta empresa.'),{statusCode:404});
 const vinculadas=(await banco.query(`SELECT N.id,N.numero,N.serie,N.chave_acesso,N.nome_cliente,N.data_emissao,N.valor_total,CN.bloqueada
 FROM logistica_cargas_notas CN JOIN logistica_notas_fiscais N ON N.id=CN.nota_id AND N.empresa_id=$1 AND NOT N.excluido
 WHERE CN.carga_id=$2 AND NOT CN.excluido ORDER BY CN.id`,[empresa,carga])).rows;
 const chaves=[...new Set(vinculadas.map(n=>chaveNfe(n.chave_acesso)).filter(c=>/^\d{44}$/.test(c)&&c.slice(20,22)==='55'))];
 let fiscais:R[]=[];
 if(chaves.length){
  const a=await abrirDecisIdentificacao(empresa);
  try{const r=await Object.assign(a.pool.request(),{overrides:{requestTimeout:30000}}).input('empresa',sql.Int,a.empresa).input('chaves',sql.NVarChar(sql.MAX),'<n>'+chaves.map(c=>'<c>'+c+'</c>').join('')+'</n>').query(sqlNotasDanfeCarga);fiscais=r.recordset;}
  finally{await a.pool.close();}
 }
 const porChave=new Map<string,R[]>();
 for(const n of fiscais){const chave=chaveNfe(n.chave_carga),itens=porChave.get(chave)??[];if(!itens.some(i=>identificarNotaDanfe(i)===identificarNotaDanfe(n)))itens.push(n);porChave.set(chave,itens);}
 const lista=vinculadas.map(n=>{
  const chave=chaveNfe(n.chave_acesso),candidatas=porChave.get(chave)??[],fiscal=candidatas.length===1?candidatas[0]:null;
  const base=fiscal?listarNotaFiscalDanfe(fiscal):{id:'CARGA_NOTA:'+n.id,numero:n.numero,serie:n.serie,emissao:n.data_emissao,destinatario:n.nome_cliente,valor:Number(n.valor_total),natureza:'',situacao:'NAO_LOCALIZADA',disponivel:false};
  const motivo=n.bloqueada?'Nota removida/bloqueada na carga.':candidatas.length>1?'Mais de um registro fiscal corresponde a esta chave. Confira o cadastro.':!/^\d{44}$/.test(chave)?'Chave de acesso ausente ou inválida.':chave.slice(20,22)!=='55'?'Documento de outro modelo; não possui DANFE de NF-e.':!fiscal?'Dados fiscais não localizados no Decis para esta chave.':!base.disponivel?'Documento de outro modelo; DANFE indisponível.':null;
  return {...base,nota_id:n.id,disponivel:Boolean(base.disponivel&&!motivo),motivo_indisponivel:motivo,fiscal};
 });
 const unicas=[...new Map(lista.map(n=>[n.id,n])).values()];
 if(d.acao==='LISTAR')return {carga:existente.numero_carga,notas:unicas.map(({fiscal,...n})=>n)};
 if(!d.notas?.length)throw new Error('Selecione as notas da carga para gerar as DANFEs.');
 const ids=new Set(d.notas),permitidas=new Map(unicas.map(n=>[n.id,n]));
 for(const id of ids){const n=permitidas.get(id);if(!n||!n.disponivel||!n.fiscal)throw new Error('Uma das notas selecionadas não está disponível nesta carga. Atualize a seleção.');}
 const selecionadas=unicas.filter(n=>ids.has(n.id)).map(n=>n.fiscal!);
 return gerarDocumentosFiscaisSelecionados(empresa,selecionadas,[],{tipo:'DANFE',origem:'CARGA',notas:[...ids]});
}

export const sqlNotasDanfeCarga=`SET NOCOUNT ON;SET TRANSACTION ISOLATION LEVEL READ COMMITTED;SET LOCK_TIMEOUT 1500;SET DEADLOCK_PRIORITY LOW;
 DECLARE @X XML=CAST(@chaves AS XML);
 SELECT DISTINCT X.N.value('.','varchar(44)') chave INTO #CARGA_CHAVES FROM @X.nodes('/n/c') X(N);
 CREATE UNIQUE CLUSTERED INDEX IX_CARGA_CHAVE ON #CARGA_CHAVES(chave);
 SELECT DISTINCT R.chave,E.EMPRESA,E.FILIAL,E.PESSOA,E.ENTRADA_SAIDA,E.NOTA_FISCAL,E.SERIE INTO #CARGA_NOTAS
 FROM #CARGA_CHAVES R INNER JOIN dbo.VDNOTAELETRONICA E ON E.CHAVEACESSO=R.chave AND E.EMPRESA=@empresa;
 SELECT D.chave chave_carga,N.EMPRESA,N.FILIAL,N.PESSOA,N.ENTRADA_SAIDA,N.NOTA_FISCAL,N.SERIE,N.ROMANEIO,
 N.PEDIDO pedido_sequencial,P.PEDIDO pedido,N.VALOR_TOTAL valor_nota,N.QTDE_VOLUMES volumes_nota,N.DATA_EMISSAO emissao,N.NOMEPESSOA destinatario,
 N.FLAG_CANCELADO cancelado,N.NATUREZA natureza,N.CODIGOACESSO,E.CHAVEACESSO chave_acesso,E.RESPOSTARECEITA resposta_receita,E.PROTOCOLORETORNO protocolo_retorno
 FROM #CARGA_NOTAS D JOIN dbo.VDNOTAC N ON N.EMPRESA=D.EMPRESA AND N.FILIAL=D.FILIAL AND N.PESSOA=D.PESSOA AND N.ENTRADA_SAIDA=D.ENTRADA_SAIDA AND N.NOTA_FISCAL=D.NOTA_FISCAL AND N.SERIE=D.SERIE
 LEFT JOIN dbo.VDPVENDAC P ON P.EMPRESA=N.EMPRESA AND P.PEDIDOSEQUENCIAL=N.PEDIDO
 OUTER APPLY(SELECT TOP 1 CHAVEACESSO,RESPOSTARECEITA,PROTOCOLORETORNO FROM dbo.VDNOTAELETRONICA E
 WHERE E.EMPRESA=N.EMPRESA AND E.FILIAL=N.FILIAL AND E.PESSOA=N.PESSOA AND E.ENTRADA_SAIDA=N.ENTRADA_SAIDA AND E.NOTA_FISCAL=N.NOTA_FISCAL AND E.SERIE=N.SERIE
 ORDER BY CASE WHEN SEQUENCIA=1 THEN 0 ELSE 1 END,SEQUENCIA DESC) E
 WHERE N.EMPRESA=@empresa AND N.ENTRADA_SAIDA='S' OPTION(RECOMPILE,MAXDOP 1);
 DROP TABLE #CARGA_NOTAS;DROP TABLE #CARGA_CHAVES;`;
