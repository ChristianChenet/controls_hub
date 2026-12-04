import {conciliarSeriesDevolucao} from './seriesDevolucaoExpedicao.js';
import {cfopsEntregaFisica} from './operacaoLoteLegado.js';
type L=Record<string,any>;
const fisicos=new Set(cfopsEntregaFisica.split(',').map(Number)),devolucoes=new Set([1201,1202,1410,1411,2201,2202,2410,2411]);
const chave=(n:L,prefixo='')=>[n[prefixo+'filial'],n[prefixo+'pessoa'],n[prefixo+'entrada_saida'],n[prefixo+'numero'],String(n[prefixo+'serie']??'').trim()].join(':');
const dia=(v:unknown)=>String(v??'').slice(0,10).split('-').reverse().join('/');
export function montarCiclosPedido(documentos:L,nomes:Map<number,string>,produtos:L[]):L[]{
 const notas:L[]=documentos.notas??[],refs:L[]=documentos.referencias??[],itens:L[]=documentos.itens_notas??[],romaneios:L[]=documentos.romaneios??[],movimentos:L[]=documentos.movimentos??[];
 const nome=(n:L)=>nomes.get(Number(n.usuario_decis))??'Responsável não identificado no Decis';
 const produtosDoc=(n:L):L[]=>itens.filter(i=>chave(i)===chave(n)).map(i=>({...i,descricao:produtos.find(p=>Number(p.codigo)===Number(i.codigo))?.descricao??String(i.codigo)}));
 const vendas=notas.filter(n=>!n.cancelada&&n.entrada_saida==='S'&&fisicos.has(Number(n.cfop))).sort((a,b)=>String(a.emissao).localeCompare(String(b.emissao))||Number(a.numero)-Number(b.numero));
 return vendas.map((n,index)=>{
  const devolvidas=notas.filter(r=>!r.cancelada&&r.entrada_saida==='E'&&devolucoes.has(Number(r.cfop))&&refs.some(x=>chave(x)===chave(r)&&chave(x,'origem_')===chave(n)));
  const vinculadas=devolvidas.filter(r=>new Set(refs.filter(x=>chave(x)===chave(r)&&x.origem_entrada_saida==='S').map(x=>chave(x,'origem_'))).size===1);
  const produtosNota:L[]=produtosDoc(n).map(i=>({...i,devolvida:vinculadas.reduce((s,r)=>s+produtosDoc(r).filter(ri=>Number(ri.codigo)===Number(i.codigo)).reduce((q,ri)=>q+Number(ri.quantidade),0),0)}));
  const encerrado=produtosNota.length>0&&produtosNota.every(i=>Number(i.quantidade)>0&&i.devolvida>=Number(i.quantidade));
  const proxima=vendas[index+1],ultima=devolvidas.reduce((d,r)=>String(r.emissao)>d?String(r.emissao):d,'');
  const retornos:L[]=romaneios.filter(r=>Number(r.instrucao)===2908&&r.situacao==='E'&&String(r.ocorreu_em)>=String(n.emissao)&&(!proxima||String(r.ocorreu_em)<String(proxima.emissao))).map(r=>({...r,usuario:nome(r),descricao:produtos.find(p=>Number(p.codigo)===Number(r.codigo))?.descricao??String(r.codigo)}));
  const registrosEstoque=movimentos.filter(m=>devolvidas.some(r=>Number(r.romaneio)===Number(m.romaneio))||retornos.some(r=>Number(r.romaneio)===Number(m.romaneio)));
  const retornoFisico=produtosNota.length>0&&produtosNota.every(i=>retornos.some(r=>r.status_estoque==='E'&&Number(r.codigo)===Number(i.codigo)&&Number(r.quantidade)>=Number(i.quantidade))||registrosEstoque.some(m=>Number(m.codigo)===Number(i.codigo)&&[9,11].includes(Number(m.tipo_estoque))&&Number(m.entradas)-Number(m.saidas)>=Number(i.quantidade)));
  const ctes=(documentos.ctes??[]).filter((c:L)=>c.sentido==='RETORNO'&&devolvidas.some(r=>Number(r.numero)===Number(c.numero_nota)&&Number(r.filial)===Number(c.filial_nota)&&String(r.serie).trim()===String(c.serie_nota).trim()));
  return {numero:index+1,nota:{...n,usuario:nome(n)},produtos:produtosNota,encerrado,ultima_devolucao:ultima,
   devolucoes:devolvidas.map(r=>({...r,usuario:nome(r),produtos:produtosDoc(r)})),ctes_retorno:ctes.map((c:L)=>({...c,usuario:nome(c)})),retornos_estoque:retornos,registros_estoque:registrosEstoque,retorno_fisico_identificado:retornoFisico,
   observacao_recebimento:devolvidas.length&&!retornoFisico?'Entrada física vinculada a este ciclo não identificada nos registros consultados.':''};
 });
}
export function aplicarCiclosPedido(base:L,documentos:L,nomes:Map<number,string>,d:L){
 const ciclos=montarCiclosPedido(documentos,nomes,base.pedido_completo.itens),temDevolucao=ciclos.some(c=>c.devolucoes.length>0),ultima=ciclos.reduce((v,c)=>c.ultima_devolucao>v?c.ultima_devolucao:v,'');
 const novoFluxo=(base.lotes_relacionados??[]).some((l:L)=>l.quantidade>0&&l.liberado_em&&String(l.liberado_em)>ultima);
 const fiscalDevolvido=ciclos.length>0&&ciclos.every(c=>c.encerrado)&&!novoFluxo;
 const series=conciliarSeriesDevolucao(documentos.series??[],nomes,base.pedido_completo.itens);
 const ciclosDoLote=ciclos.filter(c=>d.lote==null||c.nota.lotes.includes(Number(d.lote))||!c.nota.lotes.length&&base.lotes_relacionados.length===1&&Number(base.lotes_relacionados[0].lote)===Number(d.lote));
 const ultimosPorProduto=new Map<number,L>();for(const c of ciclosDoLote)for(const p of c.produtos)ultimosPorProduto.set(Number(p.codigo),{ciclo:c,produto:p});
 const produtosDevolucao=new Set([...ultimosPorProduto].filter(([,v])=>v.produto.devolvida>0).map(([codigo])=>codigo));
 const selecionadas=series.linhas.filter((u:L)=>produtosDevolucao.has(Number(u.codigo))&&(d.lote==null||Number(u.lote)===Number(d.lote)||u.lote==null&&base.lotes_relacionados.length===1&&Number(base.lotes_relacionados[0].lote)===Number(d.lote)));
 const pendentes=selecionadas.filter((u:L)=>u.status==='AGUARDANDO_RETORNO'),recebidas=selecionadas.filter((u:L)=>u.status==='RECEBIDO'),semIdentificacao=selecionadas.filter((u:L)=>u.status==='IDENTIFICACAO_PENDENTE');
 const reenvioComprovado=d.lote!=null&&selecionadas.length>0&&!pendentes.length&&!semIdentificacao.length&&ciclos.some(c=>c.nota.lotes.some((l:number)=>l!==Number(d.lote))&&String(c.nota.emissao)>ultima&&c.produtos.some((p:L)=>produtosDevolucao.has(Number(p.codigo))));
 const devolucaoAtiva=produtosDevolucao.size>0&&!reenvioComprovado;
 const etiqueta=pendentes.length?'Aguardando retorno da mercadoria':!selecionadas.length||semIdentificacao.length?'Conferir retorno / identificação':'Aguardando estorno/cancelamento';
 const ultimosPedido=new Map<number,L[]>();
 for(const c of ciclos)for(const p of c.produtos){const xs=ultimosPedido.get(Number(p.codigo))??[];const lote=(c.nota.lotes??[]).join(',');const anterior=xs.findIndex(x=>x.lote===lote);const registro={lote,produto:p,ciclo:c};if(anterior>=0)xs[anterior]=registro;else xs.push(registro);ultimosPedido.set(Number(p.codigo),xs);}
 const metas=new Map<number,number>();for(const i of base.pedido_completo.itens)metas.set(Number(i.codigo),(metas.get(Number(i.codigo))??0)+Number(i.quantidade_pedida));
 const integral=metas.size>0&&[...metas].every(([codigo,qtd])=>(ultimosPedido.get(codigo)??[]).reduce((s,x)=>s+Math.min(Number(x.produto.quantidade),Number(x.produto.devolvida)),0)>=qtd);
 const cancelado=String(base.pedido.situacao_pedido??'').startsWith('C');
 const etapaDevolucao=etiqueta==='Aguardando estorno/cancelamento'?(integral&&!cancelado?'Aguardando Cancelamento Pedido - Devolução':'Devolvido'):'Aguardando Retorno - Devolução';
 const movimentosSerie=(documentos.series??[]).map((r:L)=>({
  codigo:r.codigo,descricao:r.descricao??base.pedido_completo.itens.find((i:L)=>Number(i.codigo)===Number(r.codigo))?.descricao,
  serie:r.serie,sequencia:r.sequencia,entrada:Number(r.instrucao)===2908,lote:r.lote,filial:r.filial,romaneio:r.romaneio,quantidade:r.quantidade,serie_ean:r.serie_ean,identificacao_aceita:r.identificacao_aceita,observacao_identificacao:r.observacao_identificacao,quantidade_identificada:r.quantidade_identificada,
  ocorreu_em:r.ocorreu_em,usa_dados_romaneio:Boolean(r.usa_dados_romaneio),usuario:nomes.get(Number(r.usuario_decis))??'Responsável não identificado no Decis',
  movimento:Number(r.instrucao)===2902?'Saída por conferência':'Entrada por devolução'
 })).filter((r:L)=>r.serie);
 const conferenciasNaoEfetivadas=(documentos.series_nao_efetivadas??[]).filter((r:L)=>r.serie).map((r:L)=>({...r,
  descricao:r.descricao??base.pedido_completo.itens.find((i:L)=>Number(i.codigo)===Number(r.codigo))?.descricao,
  entrada:Number(r.instrucao)===2908,usuario:nomes.get(Number(r.usuario_decis))??'Usuário Decis '+String(r.usuario_decis??'não informado'),
  movimento:Number(r.instrucao)===2902?'Leitura de saída · não efetivada':'Leitura de devolução · não efetivada'}));
 const historico=[...base.historico];
 const existe=(n:L)=>historico.some(h=>(h.documentos??[]).some((x:L)=>Number(x.numero)===Number(n.numero)&&Number(x.filial)===Number(n.filial)&&String(x.serie).trim()===String(n.serie).trim()&&Number(x.pessoa)===Number(n.pessoa)&&x.entrada_saida===n.entrada_saida));
 for(const n of documentos.notas??[]){if(!fisicos.has(Number(n.cfop))&&!devolucoes.has(Number(n.cfop))||existe(n))continue;const devolucao=n.entrada_saida==='E';historico.push({descricao:devolucao?'Devolução fiscal registrada':n.cancelada?'NF-e cancelada':'NF-e de mercadoria emitida',ocorreu_em:n.ocorreu_em,usuario:nomes.get(Number(n.usuario_decis))??'Responsável não identificado no Decis',origem:'DECIS',escopo:'PEDIDO',devolucao,observacao:'Documento do pedido'+(!n.lotes?.length?' sem vínculo de lote no Decis':'')+'. '+n.natureza,documentos:[{...n,tipo:'NF'}],produtos:[]});}
 for(const c of documentos.ctes??[])historico.push({descricao:c.sentido==='RETORNO'?'CT-e de retorno registrado':'CT-e registrado',ocorreu_em:c.ocorreu_em,usuario:nomes.get(Number(c.usuario_decis))??'Responsável não identificado no Decis',origem:'DECIS',escopo:'PEDIDO',devolucao:c.sentido==='RETORNO',observacao:'Referente à NF '+c.numero_nota+'/'+c.serie_nota+(c.sentido==='RETORNO'?' de devolução.':'.'),documentos:[{...c,tipo:'CT-e'}],produtos:[]});
 const grupos=new Map<string,L[]>();for(const r of documentos.romaneios??[]){const k=r.filial+':'+r.romaneio;grupos.set(k,[...(grupos.get(k)??[]),r]);}
 for(const rs of grupos.values()){const r=rs[0];historico.push({descricao:Number(r.instrucao)===2908?'Entrada de devolução no estoque':'Romaneio de conferência do pedido',ocorreu_em:r.ocorreu_em,usa_dados_romaneio:Boolean(r.usa_dados_romaneio),usuario:nomes.get(Number(r.usuario_decis))??'Responsável não identificado no Decis',origem:'DECIS',escopo:'PEDIDO',devolucao:Number(r.instrucao)===2908,observacao:'Romaneio '+r.romaneio+' · Filial '+r.filial+' · '+(r.situacao==='E'?'Efetivado':'Situação '+r.situacao)+' · '+(r.status_estoque==='E'?'Estoque efetivado':'Sem efetivação de estoque registrada'),produtos:rs.map(i=>({codigo:i.codigo,descricao:i.descricao??base.pedido_completo.itens.find((p:L)=>Number(p.codigo)===Number(i.codigo))?.descricao??String(i.codigo),quantidade:i.quantidade}))});}
 const devolvidos=new Set<number>();for(const i of base.pedido_completo.itens){const relacionados=ciclos.filter(c=>c.produtos.some((p:L)=>Number(p.codigo)===Number(i.codigo)));if(relacionados.length&&relacionados.every(c=>c.encerrado))devolvidos.add(Number(i.codigo));}
 const pedido_completo={...base.pedido_completo,itens:base.pedido_completo.itens.map((i:L)=>devolvidos.has(Number(i.codigo))?{...i,entrega_status:'DEVOLVIDO',devolvido_fiscalmente:true}:i)};
 const lotes=(base.lotes_relacionados??[]).map((l:L)=>{const cs=ciclos.filter(c=>c.nota.lotes.includes(Number(l.lote)));return cs.length&&cs.some(c=>c.devolucoes.length)&&devolucaoAtiva&&Number(l.lote)===Number(d.lote)?{...l,tem_estorno:false,estornado:false,status_estorno:null,etapa:etapaDevolucao,etiqueta_devolucao:etiqueta}:l;});
 for(const l of lotes as L[])l.conferencia_nao_efetivada=conferenciasNaoEfetivadas.filter((r:L)=>!r.entrada&&Number(r.lote)===Number(l.lote)).reduce((n:number,r:L)=>n+Math.abs(Number(r.quantidade)||0),0);
 const selecionado=lotes.find((l:L)=>Number(l.lote)===Number(d.lote)&&l.tem_estorno);
 const observacao=devolucaoAtiva?`Há devolução fiscal vinculada a este pedido/lote. ${etiqueta}. ${pendentes.length} série(s) com saída sem retorno vinculado; ${recebidas.length} série(s) recebida(s). A nota de devolução não comprova a chegada da mercadoria. O estorno/cancelamento e a liberação da reserva dependem da conclusão no Decis.`:'';
 let itens=base.itens.map((i:L)=>devolvidos.has(Number(i.codigo))?{...i,situacao:'Devolvido fiscalmente',quantidade_devolvida:Number(i.quantidade)}:i),resumo_lote=base.resumo_lote;
 if(d.consulta_pedido==='1'&&d.lote==null){itens=pedido_completo.itens.map((i:L)=>({...i,quantidade:i.quantidade_pedida,valor_unitario:i.valor_unitario??0,situacao:i.devolvido_fiscalmente?'Devolvido fiscalmente':i.quantidade_pendente>0?'Pendente de entrega':'Entrega registrada no Decis'}));resumo_lote={itens:itens.length,quantidade:itens.reduce((s:number,i:L)=>s+Number(i.quantidade),0),valor:itens.reduce((s:number,i:L)=>s+Number(i.quantidade)*Number(i.valor_unitario),0),cubagem:0,itens_sem_cubagem:itens.length};}
 const fechadas=new Set(ciclos.filter(c=>c.encerrado).map(c=>chave(c.nota)));const documentosComStatus=(v:L)=>({...v,notas:(v?.notas??[]).map((n:L)=>({...n,devolvida_fiscalmente:fechadas.has(chave(n))}))});
 return {...base,conferencias_nao_efetivadas:conferenciasNaoEfetivadas,itens_lotes_serie:documentos.itens_lotes_serie??[],movimentos_serie:movimentosSerie.filter((r:L)=>d.lote==null||r.lote==null||Number(r.lote)===Number(d.lote)),documentos:documentosComStatus(base.documentos),documentos_pedido:documentosComStatus(base.documentos_pedido),itens,resumo_lote,pedido_completo:{...pedido_completo,movimentos_serie:movimentosSerie},historico,lotes_relacionados:lotes,ciclos_fiscais:temDevolucao?ciclos:[],devolucao:temDevolucao?{ativa:devolucaoAtiva,integral,pedido_cancelado:cancelado,etiqueta:etapaDevolucao==='Devolvido'?'Devolvido':etapaDevolucao==='Aguardando Cancelamento Pedido - Devolução'?'Devolução integral · aguardando cancelamento do pedido':etiqueta,series:selecionadas,pendentes,recebidas,sem_identificacao:semIdentificacao,observacao}:null,diagnostico_fiscal:{fiscal_integralmente_devolvido:fiscalDevolvido,encerrado_por_devolucao:false,ultima_devolucao:ultima,observacao},
 etapa_atual:devolucaoAtiva?etapaDevolucao:selecionado?.status_estorno??(d.consulta_pedido==='1'&&d.lote==null?(base.pedido.situacao_pedido==='E'?'Pedido concluído no Decis':'Visão geral do pedido'):base.etapa_atual),
 estorno:devolucaoAtiva?null:base.estorno};
}
