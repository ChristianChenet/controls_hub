import {banco} from '../../banco/conexao.js';
import sql from 'mssql';
import {limitarRequestDecis} from './limiteConsultaDecis.js';
import {sqlSeriesDevolucao,conciliarSeriesDevolucao} from './seriesDevolucaoExpedicao.js';
type L=Record<string,any>;
export function extrairPedidosOrigem(texto:string,pedido:number):number[]{return [...new Set([...texto.matchAll(/\b(?:PEDIDO|PED|PV)\.?\s*(?:N[º°o.]?\s*)?[:#-]?\s*(\d{5,7})\b/gi)].map(m=>Number(m[1])))].filter(n=>n!==pedido);}
export function resumirProdutosRetorno(produtos:L[],series:L[]){
 const porCodigo=new Map<number,L>();for(const p of produtos){const codigo=Number(p.codigo),q=Number(p.quantidade??p.quantidade_pedida??0);if(q<=0)continue;const old=porCodigo.get(codigo);if(old)old.quantidade_esperada+=q;else porCodigo.set(codigo,{codigo,descricao:p.descricao,quantidade_esperada:q});}
 return [...porCodigo.values()].map(p=>{const xs=series.filter(s=>Number(s.codigo)===p.codigo),recebidas=xs.filter(s=>s.status==='RECEBIDO'),pendentes=xs.filter(s=>s.status!=='RECEBIDO');const recebida=Math.min(p.quantidade_esperada,recebidas.reduce((q,s)=>q+Number(s.retorno?.quantidade??1),0));return {...p,quantidade_recebida:recebida,quantidade_pendente:Math.max(0,p.quantidade_esperada-recebida),series_pendentes:pendentes,series_recebidas:recebidas,identificacao_pendente:!xs.length||xs.some(s=>!s.serie)};});
}
export async function completarDetalheRetorno(pool:sql.ConnectionPool,empresa:number,base:L,d:L,nomes:Map<number,string>,empresaHub:number){
 if(!base.devolucao?.ativa&&!base.pedido_troca)return base;
 const texto=(base.observacoes??[]).map((o:L)=>[o.observacao,o.observacao_interna].join('\n')).join('\n');
 const origens=base.pedido_troca?[...new Set([...(base.pedidos_origem??[]).map(Number),...extrairPedidosOrigem(texto,Number(base.pedido.pedido))])]:[];
 let produtos:L[]=base.pedido_troca?(base.pedido_completo?.itens??[]).map((i:L)=>({...i,quantidade:i.quantidade_pedida})):[];
 if(!base.pedido_troca){for(const c of base.ciclos_fiscais??[])if(d.lote==null||c.nota.lotes?.includes(Number(d.lote)))for(const p of c.produtos??[])if(Number(p.devolvida)>0)produtos.push({...p,quantidade:p.devolvida});}
 const req=limitarRequestDecis(pool.request(),15000).input('empresa_contexto',sql.Int,empresa).input('pedido_seq',sql.Int,Number(base.pedido.pedido_sequencial)).input('origens',sql.NVarChar(sql.MAX),'<p>'+origens.map(n=>'<i n="'+n+'"/>').join('')+'</p>');
 const r=await req.query(`SET NOCOUNT ON;SET TRANSACTION ISOLATION LEVEL READ UNCOMMITTED;SET LOCK_TIMEOUT 1000;SET DEADLOCK_PRIORITY LOW;
 DECLARE @x xml=CAST(@origens AS xml);
 SELECT P.PEDIDOSEQUENCIAL AS pedido_sequencial,P.PEDIDO AS pedido INTO #RET_ORIGEM FROM dbo.VDPVENDAC P WHERE P.EMPRESA=@empresa_contexto AND EXISTS(SELECT 1 FROM @x.nodes('/p/i') X(N) WHERE X.N.value('@n','int')=P.PEDIDO);
 SELECT pedido_sequencial,pedido FROM #RET_ORIGEM;
 SELECT I.ITEM AS codigo,I.DESCRICAO AS descricao,I.QTDE_PEDIDA AS quantidade FROM #RET_ORIGEM R JOIN dbo.VDPVENDAC P ON P.PEDIDOSEQUENCIAL=R.pedido_sequencial AND P.EMPRESA=@empresa_contexto JOIN dbo.VDPVENDAI I ON I.EMPRESA=P.EMPRESA AND I.FILIAL=P.FILIAL AND I.COLECAO=P.COLECAO AND I.PESSOA=P.PESSOA AND I.PEDIDO=P.PEDIDO WHERE I.QTDE_PEDIDA>0;
 IF NOT EXISTS(SELECT 1 FROM #RET_ORIGEM) INSERT INTO #RET_ORIGEM SELECT @pedido_seq,0;
 ${sqlSeriesDevolucao('#RET_ORIGEM','#RET_SERIES',true)}
 SELECT S.*,U.NOME AS usuario_nome FROM #RET_SERIES S LEFT JOIN dbo.SGUSUARIO G ON G.MATRICULA=S.usuario_decis LEFT JOIN dbo.CGPESSOA U ON U.PESSOA=G.Pessoa;
 SELECT E.ITEM AS codigo,RTRIM(E.DESCRICAO) AS descricao FROM dbo.CEITEM E WHERE E.EMPRESA=@empresa_contexto AND (EXISTS(SELECT 1 FROM #RET_SERIES S WHERE S.codigo=E.ITEM) OR EXISTS(SELECT 1 FROM dbo.VDNOTAC N JOIN dbo.VDNOTAI I ON I.EMPRESA=N.EMPRESA AND I.FILIAL=N.FILIAL AND I.PESSOA=N.PESSOA AND I.NOTA_FISCAL=N.NOTA_FISCAL AND I.SERIE=N.SERIE AND I.ENTRADA_SAIDA=N.ENTRADA_SAIDA WHERE N.EMPRESA=@empresa_contexto AND N.PEDIDO=@pedido_seq AND I.ITEM=E.ITEM)) OPTION(MAXDOP 1);`);
 const sets=r.recordsets as sql.IRecordSet<any>[];const origensConfirmadas=(sets[0]??[]).map(x=>Number(x.pedido));
 if(base.pedido_troca){base.pedidos_origem=origensConfirmadas;if((sets[1]??[]).length)produtos=sets[1];}
 const descricoes=new Map((sets[3]??[]).map(x=>[Number(x.codigo),x.descricao]));produtos=produtos.map(p=>({...p,descricao:descricoes.get(Number(p.codigo))??p.descricao}));
 const autor=new Map(nomes);for(const m of sets[2]??[])if(m.usuario_nome)autor.set(Number(m.usuario_decis),String(m.usuario_nome).trim());
 const movimentos=(sets[2]??[]).filter(m=>d.lote==null||base.pedido_troca||m.lote==null||Number(m.lote)===Number(d.lote));
 const limiteTroca=String(base.pedido.aberto_em??base.pedido.data_pedido??'');
 const movimentosOriginais=base.pedido_troca&&origensConfirmadas.length&&limiteTroca?movimentos.filter(m=>Number(m.instrucao)!==2902||String(m.ocorreu_em)<=limiteTroca):movimentos;
 const conciliado=conciliarSeriesDevolucao(movimentosOriginais,autor,produtos);
 const codigos=new Set(produtos.map(p=>Number(p.codigo)));const series=conciliado.linhas.filter((s:Record<string,any>)=>codigos.has(Number(s.codigo)));
 base.devolucao={...base.devolucao,series,pendentes:series.filter(s=>s.status==='AGUARDANDO_RETORNO'),recebidas:series.filter(s=>s.status==='RECEBIDO'),sem_identificacao:series.filter(s=>s.status==='IDENTIFICACAO_PENDENTE'),produtos:resumirProdutosRetorno(produtos,series),origem_series:base.pedido_troca&&origensConfirmadas.length?'PEDIDO ORIGINAL':base.pedido_troca?'PEDIDO DE TROCA · ORIGEM NÃO IDENTIFICADA':'PEDIDO',pedidos_origem:origensConfirmadas};
 // Uma troca sem pedido de origem comprovado não permite atribuir as séries novas às máquinas devolvidas.
 if(base.pedido_troca&&!origensConfirmadas.length){base.devolucao.series=[];base.devolucao.pendentes=[];base.devolucao.recebidas=[];base.devolucao.produtos=resumirProdutosRetorno(produtos,[]);}
 if(base.pedido_troca&&origensConfirmadas.length){
  const ps=base.devolucao.produtos,esperada=ps.reduce((q:number,p:L)=>q+p.quantidade_esperada,0),recebida=ps.reduce((q:number,p:L)=>q+p.quantidade_recebida,0),concluido=esperada>0&&ps.every((p:L)=>p.quantidade_pendente<=0);
  base.devolucao.quantidade_esperada=esperada;base.devolucao.quantidade_retornada=recebida;
  base.devolucao.retorno_conferido=concluido;
  if(concluido){base.etapa_atual='Devolvido/ Cancelado';base.devolucao.etiqueta='Retorno físico conferido';}
  await banco.query(`UPDATE logistica_expedicao_pedidos_busca SET dados=dados||jsonb_build_object('pedidos_origem',$3::jsonb,'troca_retorno_confirmado',$4::boolean,'troca_quantidade_esperada',$5::numeric,'troca_quantidade_retornada',$6::numeric) WHERE empresa_id=$1 AND pedido_sequencial=$2`,[empresaHub,base.pedido.pedido_sequencial,JSON.stringify(origensConfirmadas),concluido,esperada,recebida]);
 }
 const resumoRetorno=base.devolucao.produtos??[];
 base.devolucao.quantidade_esperada=resumoRetorno.reduce((q:number,p:L)=>q+Number(p.quantidade_esperada||0),0);base.devolucao.quantidade_retornada=resumoRetorno.reduce((q:number,p:L)=>q+Number(p.quantidade_recebida||0),0);base.devolucao.quantidade_pendente=resumoRetorno.reduce((q:number,p:L)=>q+Number(p.quantidade_pendente||0),0);
 base.devolucao.observacao=base.devolucao.quantidade_esperada<=0?'Devolução registrada. Falta identificar os produtos e quantidades do retorno; confira os documentos vinculados.':base.devolucao.quantidade_pendente>0?'Devolução registrada. Falta retornar '+base.devolucao.quantidade_pendente+' un. de '+base.devolucao.quantidade_esperada+' un.; '+base.devolucao.quantidade_retornada+' un. com entrada de retorno conferida. Consulte os produtos e séries abaixo.':'Retorno conferido: '+base.devolucao.quantidade_retornada+' de '+base.devolucao.quantidade_esperada+' un. recebidas. Confira a situação fiscal e o cancelamento do pedido, quando necessário.';
 if(d.lote==null){base.itens=(base.pedido_completo?.itens??[]).map((i:L)=>({...i,quantidade:i.quantidade_pedida,situacao:'Produtos do pedido · consulte o alerta de retorno'}));base.resumo_lote={...base.resumo_lote,itens:base.itens.length,quantidade:base.itens.reduce((q:number,i:L)=>q+Number(i.quantidade),0)};base.consulta_pedido=true;}
 return base;
}

