import {ordenarPedidosImpressaoSeparacao} from './ordemImpressaoSeparacao.js';
import {createRequire} from 'node:module';
const barcode=createRequire(new URL('../../../../../impressao-separacao-20261127/runtime/package.json',import.meta.url))('bwip-js');
function codigoPedido(pedido:unknown){const n=String(pedido);if(!/^\d{1,15}$/.test(n))throw Error('Número do pedido inválido para impressão.');return `<div class="pedido-barcode" aria-label="Código de barras do pedido ${n}">${barcode.toSVG({bcid:'code128',text:n,scale:3,height:11,includetext:false,paddingwidth:10}).replace('<svg ','<svg preserveAspectRatio="none" ')}<small>${n}</small></div>`;}
type Registro=Record<string,any>;
const h=(v:unknown)=>String(v??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
const numero=(v:unknown)=>Number(v??0).toLocaleString('pt-BR',{maximumFractionDigits:6});
const dia=(v:unknown)=>{const s=v instanceof Date?v.toISOString():String(v);return /^\d{4}-\d{2}-\d{2}/.test(s)?s.slice(0,10).split('-').reverse().join('/'):'NÃO INFORMADA';};
const hora=(v:unknown)=>new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'medium',timeZone:'America/Sao_Paulo'}).format(new Date(String(v)));
const peso=(i:Registro)=>1.5+Math.ceil(String((i.localizacoes_bataguassu??[]).join(' · ')).length/80)*0.6+Math.max(1,Math.ceil(String(i.descricao??'').length/56),Math.ceil(String(i.modelo??'').length/22),Math.ceil(String(i.ean??'').length/20));

export function consolidarProdutosSeparacao(pedidos:Registro[]){
  const mapa=new Map<string,Registro>();
  for(const pedido of pedidos)for(const item of pedido.itens){
    const chave=JSON.stringify([item.Item,item.descricao,item.modelo,item.ean]);
    const grupo:Registro=mapa.get(chave)??{...item,quantidade:0,filiais:{}};
    if(!mapa.has(chave))mapa.set(chave,grupo);
    grupo.quantidade=Number((grupo.quantidade+Number(item.quantidade)).toFixed(6));
    const filial=String(item.filial_estoque??pedido.filial);
    grupo.filiais[filial]=Number(((grupo.filiais[filial]??0)+Number(item.quantidade)).toFixed(6));
  }
  return [...mapa.values()].sort((a,b)=>String(a.descricao).localeCompare(String(b.descricao),'pt-BR')||Number(a.Item)-Number(b.Item));
}

function paginas<T>(linhas:T[],custo:(v:T)=>number,limite=48){
  const resultado:T[][]=[];let atual:T[]=[],usado=0;
  for(const linha of linhas){const n=custo(linha);if(atual.length&&usado+n>limite){resultado.push(atual);atual=[];usado=0;}atual.push(linha);usado+=n;}
  if(atual.length)resultado.push(atual);return resultado;
}

const locaisReais=(i:Registro)=>(i.localizacoes_bataguassu??[]).map((v:unknown)=>String(v).trim()).filter((v:string)=>/^F11/i.test(v));
function tabelaProdutos(itens:Registro[],filiais=false){
  return `<table class="produtos"><thead><tr><th class="check">OK</th><th class="codigo">CÓDIGO</th><th>DESCRIÇÃO</th><th class="modelo">MODELO</th><th class="ean">EAN</th><th class="quantidade">QTD.</th></tr></thead><tbody>${itens.map(i=>`<tr><td class="check"><span class="quadrado"></span></td><td class="codigo"><b>${h(i.Item)}</b></td><td>${h(i.descricao)}<small class="estoque-local">BATAGUASSU · ESTOQUE FÍSICO: <b>${i.saldo_bataguassu===undefined?'—':numero(i.saldo_bataguassu)}</b>${filiais&&locaisReais(i).length?' · LOCALIZAÇÃO: '+h(locaisReais(i).join(' · ')):''}</small></td><td>${h(i.modelo||'—')}</td><td class="ean">${h(i.ean||'—')}</td><td class="quantidade"><b>${numero(i.quantidade)}</b></td></tr>`).join('')}</tbody></table>`;
}

export function gerarImpressaoSeparacao(doc:Registro){
  const pedidos=doc.pedidos as Registro[],produtos=consolidarProdutosSeparacao(pedidos),corpos:{titulo:string;subtitulo:string;html:string}[]=[];
  const limite=Math.max(8,54-Math.max(0,Math.ceil(String(doc.separadores?.join(' · ')||'').length/40)-1)*2-Math.max(0,Math.ceil(String(doc.usuario_nome||'').length/30)-2)*2);
  for(const [indice,parte] of paginas(produtos,peso,limite).entries())corpos.push({
    titulo:'Separação das Mercadorias em Lote',subtitulo:indice?'PRODUTOS DO LOTE DE IMPRESSÃO · CONTINUAÇÃO':'TODOS OS PEDIDOS SELECIONADOS · AGRUPADO POR PRODUTO',
    html:`<div class="orientacao">Separe as quantidades totais abaixo e marque os produtos concluídos.</div>${tabelaProdutos(parte,true)}`
  });
  const transportadoras=new Map<string,Registro[]>();
  for(const pedido of ordenarPedidosImpressaoSeparacao(pedidos)){const chave=pedido.transportadora||'SEM TRANSPORTADORA';if(!transportadoras.has(chave))transportadoras.set(chave,[]);transportadoras.get(chave)!.push(pedido);}
  for(const [transportadora,grupo] of transportadoras){
    let conteudo='',usado=0,continuacao=false;
    const finalizar=()=>{if(conteudo)corpos.push({titulo:'Conferência de Separação',subtitulo:'Transportadora: '+transportadora+(continuacao?' · CONTINUAÇÃO':''),html:conteudo});conteudo='';usado=0;continuacao=true;};
    for(const pedido of grupo){
      const itens=consolidarProdutosSeparacao([pedido]);
      for(const [indice,parte] of paginas(itens,peso,Math.max(3,limite-8)).entries()){
        const unidades=8+parte.reduce((s,i)=>s+peso(i),0);
        if(conteudo&&usado+unidades>limite)finalizar();
        conteudo+=`<section class="pedido"><header><div><b>PEDIDO ${h(pedido.pedido)} · FILIAL ${h(pedido.filial)}</b>${indice?'<span>CONTINUAÇÃO</span>':''}<strong>${h(pedido.cliente)}</strong><small>${h(pedido.cidade||'')} ${pedido.uf?'/ '+h(pedido.uf):''}</small></div><div class="pedido-total">${codigoPedido(pedido.pedido)}<b>${numero(pedido.quantidade)} UN.</b><small>${h(pedido.lotes)} LOTE(S) LIBERADO(S)</small></div></header>${tabelaProdutos(parte)}</section>`;
        usado+=unidades;
      }
    }
    finalizar();
  }
  const total=pedidos.reduce((s,p)=>s+Number(p.quantidade),0),codigo='SEP-'+String(doc.id).padStart(8,'0');
  const logoBruto=String(doc.empresa?.caminho_logo||'/brand/logo-s-novo.jpg');
  const logo=/^(\/(?!\/)|https?:\/\/|data:image\/(png|jpeg|webp);base64,)/i.test(logoBruto)?logoBruto:'/brand/logo-s-novo.jpg';
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${h(codigo)} · Separação</title><style>
  *{box-sizing:border-box}body{margin:0;background:#e9eff2;font-family:Arial,Helvetica,sans-serif;color:#18394a}.pagina{width:190mm;min-height:274mm;margin:8mm auto;padding:7mm;border:1px solid #c9d9df;background:#fff;page-break-after:always;position:relative}.topo{display:grid;grid-template-columns:28mm 1fr 35mm;align-items:center;gap:4mm;border-bottom:2px solid #174b58;padding-bottom:4mm}.logo{height:23mm;display:flex;align-items:center;justify-content:center}.logo img{max-width:27mm;max-height:21mm;object-fit:contain}.topo h1{font-size:15px;margin:0 0 2mm}.topo p{font-size:9px;line-height:1.5;margin:0}.documento{text-align:right}.documento b{display:block;font-size:12px;letter-spacing:.4px}.documento span{display:block;font-size:8px;line-height:1.5}.documento em{display:inline-block;font-style:normal;font-size:9px;color:#9e5627;border:1px solid #d6aa8b;padding:1mm;margin-top:1mm}.titulo{margin:4mm 0 3mm}.titulo h2{font-size:14px;font-weight:800;margin:0 0 1.5mm}.titulo p{font-size:11px;margin:0;color:#4a6d7c;font-weight:bold}.dados{display:grid;grid-template-columns:1.7fr 1fr;gap:3mm;margin:3mm 0}.dados>div{border:1px solid #d8e3e7;border-radius:2mm;padding:2mm 3mm}.dados small{display:block;font-size:8px;color:#547383;margin-bottom:1mm}.dados b{font-size:10px;line-height:1.5;overflow-wrap:anywhere}.resumo{display:flex;gap:5mm;font-size:9px;margin:3mm 0 4mm;color:#4b6a78}.resumo b{color:#174b58}.orientacao{font-size:9px;border-left:2px solid #2b8d77;padding:2mm 3mm;background:#f2f8f5;margin-bottom:3mm}.produtos{width:100%;border-collapse:collapse;font-size:8.5px;table-layout:fixed;line-height:1.4}.produtos th{background:#eff4f6;color:#294e5e;font-size:8px;text-align:left;letter-spacing:.15px;padding:2mm 1.2mm;border-top:1px solid #b9ced7;border-bottom:1px solid #b9ced7}.produtos td{padding:1.6mm 1.2mm;border-bottom:1px solid #dce5e9;vertical-align:top;overflow-wrap:anywhere}.produtos small{display:block;font-size:6.5px;color:#587580;margin-top:1mm}.check{width:9mm;text-align:center!important}.codigo{width:17mm}.modelo{width:28mm}.ean{width:30mm;font-size:8px}.quantidade{width:15mm;text-align:right!important}.quadrado{display:inline-block;width:3.2mm;height:3.2mm;border:1px solid #5c7784;border-radius:.5mm}.pedido{margin:0 0 4mm}.pedido>header{display:flex;justify-content:space-between;gap:4mm;border:1px solid #cddfe4;border-left:3px solid #2b8d77;padding:2.5mm;background:#f5faf9}.pedido header b{display:block;font-size:10px}.pedido header strong{display:block;font-size:9px;margin:1mm 0}.pedido header small,.pedido header span{display:block;font-size:8px;color:#547383}.pedido-total{text-align:right;flex-shrink:0}.pedido-barcode{width:45mm;background:white;padding:1mm 0;text-align:center}.pedido-barcode svg{display:block;width:45mm;height:12mm}.pedido-barcode small{display:block;font-size:8px;letter-spacing:1px;margin:.5mm 0}.rodape{border-top:1px solid #bccfd7;margin-top:5mm;padding-top:2mm;display:flex;justify-content:space-between;gap:3mm;font-size:8px;color:#55717f}.assinaturas{display:flex;gap:8mm;margin-top:6mm;font-size:8px}.assinaturas span{border-top:1px solid #8ba5af;padding-top:1.5mm;flex:1}.pagina:last-child{page-break-after:auto}@page{size:A4 portrait;margin:10mm}@media print{body{background:white}.pagina{margin:0;padding:5mm;width:190mm;min-height:270mm;border-color:#a9bec7;break-after:page}.pagina:last-child{break-after:auto}thead{display:table-header-group}tr{break-inside:avoid}.produtos th,.pedido>header,.orientacao{print-color-adjust:exact;-webkit-print-color-adjust:exact}}
  </style></head><body>${corpos.map((pagina,n)=>`<main class="pagina"><header class="topo"><div class="logo"><img src="${h(logo)}" alt="Logo da empresa"></div><div><h1>${h(doc.empresa?.nome_fantasia||doc.empresa?.razao_social||'CONTROL S HUB')}</h1><p>LOGÍSTICA · SEPARAÇÃO DE PEDIDOS<br>Impresso por: <b>${h(doc.usuario_nome)}</b><br>${h(hora(doc.criado_em))}</p></div><div class="documento"><b>${h(codigo)}</b><span>IMPRESSÃO DE SEPARAÇÃO</span>${doc.tipo==='REIMPRIMIR'?'<em>REIMPRESSÃO</em>':''}<span>PÁGINA ${n+1} / ${corpos.length}</span></div></header><div class="titulo"><h2>${h(pagina.titulo)}</h2><p>${h(pagina.subtitulo)}</p></div><section class="dados"><div><small>SEPARADORES</small><b>${h(doc.separadores?.join(' · ')||'NÃO INFORMADOS')}</b></div><div><small>PREVISÃO DE COLETA</small><b>${h(dia(doc.previsao_coleta))}</b></div></section><div class="resumo"><span><b>${pedidos.length}</b> PEDIDOS</span><span><b>${produtos.length}</b> PRODUTOS</span><span><b>${numero(total)}</b> UNIDADES</span></div>${pagina.html}<footer class="rodape"><span>CONTROL S HUB · ${h(codigo)} · ${h(hora(doc.criado_em))}</span><span>${n+1} / ${corpos.length}</span></footer></main>`).join('')}</body></html>`;
}
