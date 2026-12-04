import { banco } from '../../banco/conexao.js';
import { normalizarEpc } from './modeloWms.js';

// Client environments and company identifiers must be supplied by deployment.
export function configuracaoItag(filial: string) {
  const mapa=JSON.parse(process.env.WMS_ITAG_FILIAIS ?? '{}') as Record<string,number>;
  const empresa=mapa[filial];
  const url=process.env.WMS_ITAG_URL;
  const usuario=process.env.WMS_ITAG_USUARIO, senha=process.env.WMS_ITAG_SENHA;
  if(!url||!usuario||!senha||!Number.isSafeInteger(empresa)||empresa<=0)throw new Error('Configure a URL, credenciais e mapeamento de filiais ITAG no servidor.');
  const base=new URL(url.endsWith('/')?url:`${url}/`);
  if(!['https:','http:'].includes(base.protocol))throw new Error('URL ITAG invalida.');
  return {base,empresa,authorization:`Basic ${Buffer.from(`${usuario}:${senha}`).toString('base64')}`};
}
export async function listarPaginaItag(filial:string,pagina:number,situacao:number){
  const c=configuracaoItag(filial);
  const url=new URL(`produtoIprint/findPageByPredicate?page=${pagina}&size=100&direction=ASC`,c.base);
  const resposta=await fetch(url,{method:'POST',headers:{Authorization:c.authorization,'Content-Type':'application/json'},
    body:JSON.stringify({codigoEmpresa:{valorCampo:c.empresa},situacao:{valorCampo:situacao}}),signal:AbortSignal.timeout(15000)});
  if(!resposta.ok)throw new Error(`ITAG indisponivel (HTTP ${resposta.status}).`);
  const json=await resposta.json() as {content?:unknown[];last?:boolean;totalPages?:number};
  if(!Array.isArray(json.content))throw new Error('Retorno ITAG sem lista de produtos.');
  return json;
}
export async function sincronizarItagWms(empresa:number,filial:string,pagina:number,situacao:number){
  const json=await listarPaginaItag(filial,pagina,situacao);
  const c=await banco.connect();
  try{
    await c.query('BEGIN');
    for(const valor of json.content!){
      const item=valor as Record<string,any>;
      const epc=normalizarEpc(item.produtoIprintCompl?.epc);
      if(!epc)throw new Error('ITAG retornou item sem EPC.');
      await c.query(`INSERT INTO logistica_itag_eventos_wms(empresa_id,filial,epc,situacao,payload)
        VALUES($1,$2,$3,$4,$5::JSONB) ON CONFLICT(empresa_id,filial,epc)
        DO UPDATE SET situacao=EXCLUDED.situacao,payload=EXCLUDED.payload,recebido_em=NOW()`,[empresa,filial,epc,item.situacao??situacao,JSON.stringify(item)]);
    }
    await c.query('COMMIT');
    return {recebidos:json.content!.length,pagina,ultima:json.last===true,total_paginas:json.totalPages??null};
  }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
}
export async function consultarEpcsWms(empresa:number,filial:string,busca:string){
  return (await banco.query(`SELECT i.epc,i.filial,i.situacao,i.recebido_em,
    s.id AS estoque_id,p.codigo_interno,p.nome_interno,e.localizacao,
    CASE WHEN s.id IS NULL THEN 'SEM_VINCULO' ELSE 'VINCULADO' END AS vinculo
    FROM logistica_itag_eventos_wms i LEFT JOIN logistica_estoque_wms s ON s.empresa_id=i.empresa_id AND s.epc=i.epc
    LEFT JOIN produtos p ON p.id=s.produto_id LEFT JOIN logistica_enderecos_wms e ON e.id=s.endereco_id
    WHERE i.empresa_id=$1 AND ($2::TEXT IS NULL OR i.filial=$2) AND i.epc ILIKE $3
    ORDER BY i.recebido_em DESC,i.id LIMIT 100`,[empresa,filial||null,`%${busca.slice(0,128)}%`])).rows;
}

export async function enviarProdutoItagWms(empresa:number,estoqueId:number){
  const s=(await banco.query(`SELECT s.*,p.nome_interno,p.codigo_fabricante,p.ean_gtin,e.localizacao
    FROM logistica_estoque_wms s JOIN produtos p ON p.id=s.produto_id AND p.empresa_id=s.empresa_id
    LEFT JOIN logistica_enderecos_wms e ON e.id=s.endereco_id AND e.empresa_id=s.empresa_id
    WHERE s.empresa_id=$1 AND s.id=$2`,[empresa,estoqueId])).rows[0];
  if(!s?.epc)throw new Error('Selecione uma unidade com EPC vinculado.');
  const c=configuracaoItag(s.filial);
  const item:Record<string,unknown>={produtoIprintCompl:{epc:s.epc,codigoEmpresa:c.empresa},nome:s.nome_interno,
    referencia:s.codigo_fabricante||null,ean13:s.ean_gtin||null,serial:s.numero_serie||null};
  const campo=process.env.WMS_ITAG_CAMPO_LOCALIZACAO;
  if(campo){
    if(!/^extra([1-9]|1[0-9]|20)$/.test(campo))throw new Error('Campo de localizacao ITAG deve ser extra1 a extra20.');
    item[campo]=s.localizacao||null;
  }
  const url=new URL('produtoIprint/itagListaProdutoIprintPreservandoDadosEmCasoDeCamposEnviadosNulos/',c.base);
  const resposta=await fetch(url,{method:'POST',headers:{Authorization:c.authorization,'Content-Type':'application/json'},body:JSON.stringify([item]),signal:AbortSignal.timeout(15000)});
  if(!resposta.ok)throw new Error(`ITAG recusou a atualizacao (HTTP ${resposta.status}).`);
  const texto=await resposta.text();
  if(texto){
    try{const json=JSON.parse(texto);if(json.sucesso===false||json.success===false)throw new Error('ITAG informou falha na atualizacao do EPC.');}
    catch(e){if(e instanceof SyntaxError)throw new Error('ITAG retornou resposta inesperada. Confira antes de reenviar.');throw e;}
  }
  return {epc:s.epc,enviado:true,localizacao_enviada:Boolean(campo&&s.localizacao)};
}

export async function enviarBalancoItagWms(empresa:number,sessao:number){
 const c=await banco.connect();let lock=false;try{
 lock=(await c.query('SELECT pg_try_advisory_lock(hashtextextended($1,0)) AS ok',[`wms:itag:balanco:${empresa}:${sessao}`])).rows[0].ok;if(!lock)throw new Error('Este Balanço já está sendo enviado.');
 const s=(await c.query('SELECT * FROM logistica_contagens_wms WHERE empresa_id=$1 AND id=$2',[empresa,sessao])).rows[0];if(!s)throw new Error('Balanço não localizado.');if(s.itag_enviado_em)return {ja_enviado:true,...s.itag_resumo};
 const rows=(await c.query(`SELECT i.*,COALESCE(i.retrato_decis->>'epc',st.epc) AS epc,COALESCE(i.retrato_decis->>'numero_serie',st.numero_serie) AS numero_serie,COALESCE(i.retrato_decis->>'descricao',p.nome_interno) AS nome,p.codigo_fabricante,p.ean_gtin,COALESCE(i.retrato_decis->>'localizacao',e.localizacao) AS localizacao FROM logistica_contagem_itens_wms i LEFT JOIN logistica_estoque_wms st ON st.empresa_id=i.empresa_id AND st.id=i.estoque_id LEFT JOIN produtos p ON p.empresa_id=i.empresa_id AND p.id=COALESCE(st.produto_id,(i.retrato_decis->>'produto_id')::bigint) LEFT JOIN logistica_enderecos_wms e ON e.empresa_id=st.empresa_id AND e.id=st.endereco_id WHERE i.empresa_id=$1 AND i.sessao_id=$2 ORDER BY i.id`,[empresa,sessao])).rows;
 const epcs=new Map<string,any>();for(const r of rows){if(r.epc)epcs.set(normalizarEpc(r.epc),r);}if(!epcs.size)throw new Error('Este Balanço não possui EPC. A ITAG exige EPC para enviar os produtos; diferenças sem identificação permanecem para contagem no Hub.');
 const cfg=configuracaoItag(s.filial),campo=process.env.WMS_ITAG_CAMPO_LOCALIZACAO;if(campo&&!/^extra([1-9]|1[0-9]|20)$/.test(campo))throw new Error('Campo de localização ITAG inválido.');
 const lista=[...epcs].map(([epc,r])=>({produtoIprintCompl:{epc,codigoEmpresa:cfg.empresa},nome:r.nome||null,referencia:r.codigo_fabricante||null,ean13:r.ean_gtin||null,serial:r.numero_serie||null,...(campo?{[campo]:r.localizacao||null}:{})}));
 for(let n=0;n<lista.length;n+=100){const r=await fetch(new URL('produtoIprint/itagListaProdutoIprintPreservandoDadosEmCasoDeCamposEnviadosNulos/',cfg.base),{method:'POST',headers:{Authorization:cfg.authorization,'Content-Type':'application/json'},body:JSON.stringify(lista.slice(n,n+100)),signal:AbortSignal.timeout(20000)});if(!r.ok)throw new Error(`ITAG recusou o lote (HTTP ${r.status}). Produtos de lotes anteriores podem ter sido recebidos; o reenvio preserva dados por EPC.`);const t=await r.text();if(t){let j:any;try{j=JSON.parse(t);}catch{throw new Error('Resposta ITAG inesperada. Confira o recebimento antes de reenviar.');}if(j.success===false||j.sucesso===false)throw new Error('ITAG informou falha no recebimento dos produtos.');}}
 const resumo={enviados:lista.length,sem_epc:rows.filter(r=>!r.epc).length,localizacao_enviada:Boolean(campo),observacao:'Produtos disponibilizados à ITAG; a contagem é iniciada no aplicativo ITAG pelos filtros dos produtos.'};await c.query('UPDATE logistica_contagens_wms SET itag_enviado_em=NOW(),itag_resumo=$3 WHERE empresa_id=$1 AND id=$2',[empresa,sessao,resumo]);return resumo;
 }finally{if(lock)await c.query('SELECT pg_advisory_unlock(hashtextextended($1,0))',[`wms:itag:balanco:${empresa}:${sessao}`]);c.release();}
}

// The documented inventory endpoint is read-only although its HTTP method is POST.
export async function consultarContagemItag(filial:string,inventario:number){
 if(!Number.isSafeInteger(inventario)||inventario<=0)throw new Error('Informe o número do inventário ITAG.');
 const cfg=configuracaoItag(filial),linhas:Record<string,unknown>[]=[],vistos=new Set<string>();
 for(let pagina=0;pagina<101;pagina++){
  const url=new URL(`itagInventarioIprintItem/findPageByPredicate?page=${pagina}&size=100&fieldSort=referencia&direction=ASC`,cfg.base);
  const r=await fetch(url,{method:'POST',headers:{Authorization:cfg.authorization,'Content-Type':'application/json'},body:JSON.stringify({codigoInventario:{valorCampo:inventario,contem:false}}),signal:AbortSignal.timeout(20000)});
  if(!r.ok)throw new Error(`Não foi possível consultar o inventário ITAG (HTTP ${r.status}).`);
  const j=await r.json() as any;if(!Array.isArray(j.content))throw new Error('ITAG retornou uma contagem sem lista de itens.');
  for(const i of j.content){const compl=i.itagInventarioIprintItemCompl;if(Number(compl?.codigoInventario)!==inventario)throw new Error('ITAG retornou um item de outro inventário.');const epc=String(compl?.epc??'').trim().toUpperCase();if(!epc||i.qtdLido==null||!Number.isFinite(Number(i.qtdLido))||Number(i.qtdLido)<0)throw new Error('Inventário ITAG contém EPC ou quantidade inválida.');if(vistos.has(epc))throw new Error('ITAG retornou EPC repetido. Nenhuma contagem foi importada.');vistos.add(epc);linhas.push({epc,quantidade:Number(i.qtdLido)});}
  if(linhas.length>10000)throw new Error('Inventário ITAG ultrapassa 10 mil itens. Importe um arquivo dividido por local.');
  if(j.last===true||j.totalPages!=null&&pagina+1>=Number(j.totalPages)||j.content.length<100)return linhas;
 }
 throw new Error('ITAG não concluiu a paginação. Nenhuma contagem foi importada.');
}
