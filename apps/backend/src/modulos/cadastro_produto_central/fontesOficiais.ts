import {banco} from '../../banco/conexao.js';
import {extrairAnuncioComparacao,salvarComparacaoAnuncio} from './repositorioCadastroProdutoCentral.js';
import {normalizarCodigoModeloClimatizacao as codigo} from './validacaoAnuncio.js';
import {produtoVtexDaPagina} from './produtoVtexConcorrente.js';
import {camposFabricante} from './camposFabricante.js';
type Dados=Record<string,any>;
const fabricantes=[
 {marcas:/\bTCL\b/i,dominios:['tcl.com'],semente:'https://www.tcl.com/br/pt/air-conditioners/t-pro-2-0'},
 {marcas:/\bLG\b/i,dominios:['lg.com']},
 {marcas:/SAMSUNG/i,dominios:['samsung.com']},
 {marcas:/^(?!.*(?:MIDEA|SPRINGER)).*CARRIER/i,dominios:['carrierdobrasil.com.br','midea.com.br'],semente:'https://carrierdobrasil.com.br/blog/produtos/cassette-4-vias-inverter-connect/'},
 {marcas:/MIDEA|SPRINGER/i,dominios:['midea.com.br'],semente:'https://www.midea.com.br/ar-condicionado-split-12000-btus-ai-airvolution-frio-midea-1/p'},
 {marcas:/FUJITSU|AIRSTAGE/i,dominios:['fujitsu-general.com']},
 {marcas:/DAIKIN/i,dominios:['daikin.com.br']},
 {marcas:/GREE/i,dominios:['gree.com.br']},
 {marcas:/ELGIN/i,dominios:['elgin.com.br']},
 {marcas:/AGRATTO/i,dominios:['agratto.com.br']}
];
const cache=new Map<string,Promise<string>>();
const catalogos=new Map<number,Promise<string[]>>();
let catalogoMidea:Promise<Dados[]>|undefined;
async function buscarCatalogoMidea(){
 if(!catalogoMidea)catalogoMidea=(async()=>{
  const produtos:Dados[]=[];
  for(let inicio=0;inicio<1000;inicio+=50){
   const r=await fetch(`https://www.midea.com.br/api/catalog_system/pub/products/search?ft=ar%20condicionado&_from=${inicio}&_to=${inicio+49}`,{signal:AbortSignal.timeout(15000)});
   if(!r.ok)break;const pagina=await r.json() as Dados[];if(!Array.isArray(pagina)||!pagina.length)break;
   produtos.push(...pagina);if(pagina.length<50)break;
  }return produtos;
 })().catch(e=>{catalogoMidea=undefined;throw e;});
 return catalogoMidea;
}
async function textoUrl(url:string,pdf=false){
 const chave=`${pdf}:${url}`;if(cache.has(chave))return cache.get(chave)!;
 const promessa=(async()=>{
  const r=await fetch(url,{signal:AbortSignal.timeout(10000),headers:{'User-Agent':'ControlS-Hub-PIM/1.0'}});
  if(!r.ok)throw new Error(`HTTP ${r.status}`);
  if(Number(r.headers.get('content-length'))>12_000_000)throw new Error('Documento excede 12 MB.');
  if(!pdf)return (await r.text()).slice(0,4_000_000);
  const bytes=new Uint8Array(await r.arrayBuffer());if(bytes.length>12_000_000)throw new Error('Documento excede 12 MB.');
  const lib=await import('pdfjs-dist/legacy/build/pdf.mjs');
  const task=lib.getDocument({data:bytes,useSystemFonts:true});
  try{const doc=await task.promise;const linhas:string[]=[];for(let n=1;n<=Math.min(doc.numPages,80);n++){
    const pagina=await doc.getPage(n),t=await pagina.getTextContent();let linha='';
    for(const item of t.items){if('str' in item){linha+=item.str+' ';if(item.hasEOL){linhas.push(linha.trim());linha='';}}}if(linha)linhas.push(linha.trim());
  }return linhas.join('\n').slice(0,500000);}finally{await task.destroy();}
 })();cache.set(chave,promessa);if(cache.size>150)cache.delete(cache.keys().next().value!);return promessa;
}
const normal=(v:unknown)=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9]/g,'');
function referencias(p:Dados){return String(p.modelo??p.codigo_fabricante??'').split('|').map(s=>s.trim()).filter(Boolean);}
function referenciaOficial(r:string,marca:string){return /^LG$/i.test(marca)?r.split('.')[0]:r;}
export async function enriquecerFontesOficiais(empresa:number,produtoId:number,usuario:number|null){
 const p=(await banco.query('SELECT * FROM produtos WHERE empresa_id=$1 AND id=$2 AND NOT excluido',[empresa,produtoId])).rows[0];
 if(!p)throw new Error('Produto não encontrado.');
 if((await banco.query('SELECT 1 FROM pim_revisoes_estado WHERE empresa_id=$1 AND produto_id=$2 AND bloqueado',[empresa,produtoId])).rowCount)return {produto_id:produtoId,status:'REVISAO_BLOQUEADA'};
 const refs=referencias(p),config=fabricantes.find(f=>f.marcas.test(String(p.marca))),relatorio:Dados={produto_id:produtoId,sku:p.codigo_erp_decis,fabricante:[],manuais:[],falhas:[]};
 const atributos=(await banco.query('SELECT codigo,nome_exibido AS nome FROM atributos WHERE empresa_id=$1 AND ativo',[empresa])).rows;
 const aliases=new Map(atributos.flatMap(a=>[[normal(a.codigo),a.codigo],[normal(a.nome),a.codigo]] as [string,string][]));
 async function fonte(tipo:string){const chave=tipo==='MANUAL'?'MANUAIS_IDENTIFICADOS':'FABRICANTE_OFICIAL';const existente=(await banco.query('SELECT id FROM pim_comparacao_fontes WHERE empresa_id=$1 AND codigo=$2',[empresa,chave])).rows[0];if(existente)return existente.id;
  const novo=(await banco.query(`INSERT INTO pim_comparacao_fontes(empresa_id,codigo,nome,tipo_fonte,prioridade,regras) VALUES($1,$2,$3,$4,30,$5::jsonb)
   ON CONFLICT(empresa_id,codigo) DO NOTHING RETURNING id`,[empresa,chave,tipo==='MANUAL'?'Manuais identificados':'Fabricante oficial',tipo,JSON.stringify({de_para:Object.fromEntries(atributos.map(a=>[a.codigo,a.codigo]))})])).rows[0];return novo?.id??(await banco.query('SELECT id FROM pim_comparacao_fontes WHERE empresa_id=$1 AND codigo=$2',[empresa,chave])).rows[0].id;}
 async function gravar(tipo:string,url:string,conteudo:string,dados:Dados,titulo:string){
  const encontrados=refs.filter(r=>normal(conteudo).includes(codigo(referenciaOficial(r,p.marca))));if(!encontrados.length)return false;
  await salvarComparacaoAnuncio(empresa,{fonte_id:await fonte(tipo),produto_id:produtoId,chave_original:refs.join(' | '),anuncio_url:url,titulo,marca:p.marca,modelo:encontrados.join(' | '),origem:tipo,
   dados:{...dados,_REFERENCIAS_OFICIAIS:encontrados.map(r=>({cadastro:r,fabricante:referenciaOficial(r,p.marca)})),_CONFIANCA_MODELO:{codigos_encontrados:encontrados,correspondencias:encontrados.length,codigos_total:refs.length},_EVIDENCIA_TEXTO:conteudo.slice(0,20000)}},usuario);
  return true;
 }
 await fonte('FABRICANTE');await fonte('MANUAL');
 if(config&&refs.length){
  const urls=new Set<string>();if(config.semente)urls.add(config.semente);
  const produtosOficiais=new Map<string,Dados>();
  if(config.dominios.includes('midea.com.br'))try{
   const combinacoes=refs.length===2?[refs.join('x'),[...refs].reverse().join('x'),refs.join(''),[...refs].reverse().join('')]:refs;
   for(const referencia of combinacoes){
    const encontrados=JSON.parse(await textoUrl('https://www.midea.com.br/api/catalog_system/pub/products/search?fq=alternateIds_RefId:'+encodeURIComponent(referencia))) as Dados[];
    for(const item of encontrados)if(item.link&&new URL(item.link).hostname.endsWith('.midea.com.br')){urls.add(item.link);produtosOficiais.set(item.link,item);}
    if(produtosOficiais.size)break;
   }
   const produtos=await buscarCatalogoMidea();
   for(const item of produtos){
    const identidade=normal([item.productReference,item.productReferenceCode,item['Código do Produto'],...(item.items??[]).map((i:Dados)=>[i.name,i.nameComplete,...(i.referenceId??[]).map((r:Dados)=>r.Value)].join(' '))].join(' '));
    if(refs.some(r=>identidade.includes(codigo(r)))&&item.link&&new URL(item.link).hostname.endsWith('.midea.com.br')){urls.add(item.link);produtosOficiais.set(item.link,item);}
   }
  }catch(e){relatorio.falhas.push({etapa:'CATALOGO_FABRICANTE',erro:String(e)});}
  if(/^LG$/i.test(p.marca)){
   const base=referenciaOficial(refs[0],p.marca).toLowerCase();
   if(/^s\d[un]w/.test(base))urls.add(`https://www.lg.com/br/ar-condicionado-residencial/${base.replace(/^s(\d)[un]w/,'s$1-w')}/`);
   urls.add(`https://www.lg.com/br/search/?search=${encodeURIComponent(base)}&tab=produto`);
  }
  if(!produtosOficiais.size)try{
   const consulta=`site:${config.dominios[0]} "${referenciaOficial(refs[0],p.marca)}"`;
   const html=await textoUrl('https://www.google.com/search?q='+encodeURIComponent(consulta));
   for(const m of html.matchAll(/https?:\/\/[^\s"<>]+/g)){try{const url=new URL(m[0].replace(/&amp;/g,'&'));if(config.dominios.some(d=>url.hostname===d||url.hostname.endsWith('.'+d))&&!/\.(pdf|png|jpg|webp)(\?|$)/i.test(url.pathname))urls.add(url.href);}catch{}}
  }catch(e){relatorio.falhas.push({etapa:'BUSCA_FABRICANTE',erro:String(e)});}
  for(const url of [...new Set([...produtosOficiais.keys(),...urls])].slice(0,6)){try{
   const pagina=await textoUrl(url),texto=pagina.replace(/<[^>]*>/g,' ');if(!refs.some(r=>normal(texto).includes(codigo(referenciaOficial(r,p.marca)))))continue;
   if(/[?&](search|q)=/i.test(url))continue;
   const extraido=await extrairAnuncioComparacao(empresa,{anuncio_url:url,chave_original:refs.join('|')});
   const dados:Dados={};for(const [k,v]of Object.entries(extraido.dados??{})){const destino=aliases.get(normal(k));if(destino)dados[destino]=v;}
   let estruturado=produtosOficiais.get(url)??produtoVtexDaPagina(pagina,url);
   if(!estruturado&&new URL(url).hostname.endsWith('.midea.com.br')){
    const caminho=new URL(url).pathname.replace(/\/$/,'');
    const resposta=JSON.parse(await textoUrl('https://www.midea.com.br/api/catalog_system/pub/products/search'+caminho));
    if(Array.isArray(resposta)&&resposta.length===1)estruturado=resposta[0];
   }
   const identidade=estruturado?normal([estruturado.productReference,estruturado.productReferenceCode,estruturado['Código do Produto'],...(estruturado.items??[]).map((i:Dados)=>i.name)].join(' ')):'';
   if(estruturado&&!refs.some(r=>identidade.includes(codigo(r))))continue;
   if(new URL(url).hostname.endsWith('.midea.com.br')&&!estruturado)continue;
   const produtoExato=refs.every(r=>identidade.includes(codigo(r)));
   if(estruturado&&produtoExato){
    const convertido=camposFabricante(estruturado,atributos);Object.assign(dados,convertido.dados);
    dados._EVIDENCIAS=Object.fromEntries(Object.entries(convertido.origens).map(([k,v])=>[k,{...(v as Dados),url}]));
    dados._CAMPOS_FABRICANTE=Object.fromEntries((estruturado.allSpecifications??[]).map((k:string)=>[k,estruturado[k]]));
   }
   // Uma pagina de familia nao identifica a capacidade selecionada. Nao copie numeros de outra variante.
   const modelos=String(extraido.modelo??'').split('|').filter(Boolean);
   const unidadeLG=/^LG$/i.test(p.marca)&&refs.some(r=>{const base=codigo(referenciaOficial(r,p.marca)).replace(/^S(\d)[UN]W/,'S$1W');return codigo(new URL(url).pathname.split('/').filter(Boolean).at(-1))===base;});
   if(!produtoExato&&!unidadeLG&&!modelos.some(m=>refs.some(r=>codigo(referenciaOficial(r,p.marca))===codigo(m))))for(const k of Object.keys(dados))delete dados[k];
   const midiaExtraida=(extraido.dados as Dados)?.__MIDIA_CANDIDATOS??{};
   const midia=produtoExato?{imagens:[...new Set([...(midiaExtraida.imagens??[]),...(estruturado?.items??[]).flatMap((i:Dados)=>(i.images??[]).map((im:Dados)=>im.imageUrl))])],manuais:[...new Set([...(midiaExtraida.manuais??[]),...(estruturado?.['Manual do produto']??[])])]}:midiaExtraida;
   if(await gravar('FABRICANTE',url,texto,{...dados,__MIDIA_CANDIDATOS:midia},String(estruturado?.productName??extraido.titulo??'Fabricante oficial'))){relatorio.fabricante.push(url);break;}
  }catch(e){relatorio.falhas.push({url,erro:String(e)});}}
 }else relatorio.falhas.push({etapa:'FABRICANTE',erro:config?'Produto sem referência':'Domínio oficial ainda não identificado para a marca'});
 const registros=(await banco.query(`SELECT dados FROM pim_comparacao_registros WHERE empresa_id=$1 AND produto_id=$2`,[empresa,produtoId])).rows;
 const links=(await banco.query(`SELECT a.url FROM ativos_digitais a JOIN ativos_digitais_produtos_vinculos v ON v.ativo_digital_id=a.id WHERE a.empresa_id=$1 AND v.produto_id=$2 AND a.tipo='MANUAL' AND a.status='ATIVO'`,[empresa,produtoId])).rows.map(r=>r.url);
 const urls=[...new Set<string>([...links,...registros.flatMap(r=>r.dados?.__MIDIA_CANDIDATOS?.manuais??[])])].filter(u=>/^https?:\/\//i.test(u));
 const dadosManuais:Dados={},evidencias:Dados={};let primeiro='',textoEvidencia='';
 if(!catalogos.has(empresa))catalogos.set(empresa,banco.query('SELECT modelo FROM produtos WHERE empresa_id=$1 AND NOT excluido',[empresa]).then(r=>[...new Set(r.rows.flatMap(p=>String(p.modelo??'').split('|')).filter(r=>r.trim().length>=8).map(codigo))]));
 const outrosModelos=(await catalogos.get(empresa)!).filter(r=>!refs.some(ref=>codigo(ref)===r));
 for(const url of urls){try{
  const texto=await textoUrl(url,true),normalizado=normal(texto);if(!refs.some(r=>normalizado.includes(codigo(referenciaOficial(r,p.marca))))){relatorio.falhas.push({url,erro:'Manual não confirmou referência'});continue;}
  const multiplos=outrosModelos.some(r=>normalizado.includes(r));
  primeiro||=url;textoEvidencia+=texto+'\n';relatorio.manuais.push(url);
  // Apenas rotulos inequivocos: tabelas multi-modelo e dimensoes sem UI/UE ficam para validacao humana.
  for(const linha of texto.split('\n')){const par=/^(.{3,100}?)\s*:\s*(.{1,180})$/.exec(linha);if(!par)continue;const destino=aliases.get(normal(par[1]));if(destino&&(!multiplos||!/[0-9]/.test(par[2]))&&dadosManuais[destino]===undefined){dadosManuais[destino]=par[2].trim();evidencias[destino]={url};}}
 }catch(e){relatorio.falhas.push({url,erro:String(e)});}}
 if(primeiro)await gravar('MANUAL',primeiro,textoEvidencia,{...dadosManuais,_EVIDENCIAS:evidencias,__MIDIA_CANDIDATOS:{manuais:relatorio.manuais}},'Manuais com referência confirmada');
 await banco.query(`INSERT INTO auditorias(empresa_id,usuario_id,modulo_codigo,tipo_evento,tabela_afetada,registro_id,descricao,dados_novos) VALUES($1,$2,'CADASTRO_PRODUTO_CENTRAL','BUSCAR_FONTES_OFICIAIS','produtos',$3,'Pesquisa no fabricante e nos manuais identificados',$4::jsonb)`,[empresa,usuario,produtoId,JSON.stringify(relatorio)]);
 return relatorio;
}
