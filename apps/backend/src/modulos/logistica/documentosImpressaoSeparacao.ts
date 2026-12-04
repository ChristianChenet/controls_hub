import {ordenarPedidosImpressaoSeparacao} from './ordemImpressaoSeparacao.js';
import {carregarDadosDanfe,situacaoDanfe} from './danfeDadosDecis.js';
import {fileURLToPath} from 'node:url';
import sql from 'mssql';
import {z} from 'zod';
import {createRequire} from 'node:module';
import {banco} from '../../banco/conexao.js';
import {abrirDecisIdentificacao} from './identificacaoDecis.js';
import {gerarEtiquetasSeparacao} from './etiquetasSeparacao.js';
const requireFiscal=createRequire(new URL('../../../../../impressao-separacao-20261127/runtime/package.json',import.meta.url));
const schema=z.object({pedidos:z.array(z.coerce.number().int().positive()).min(1).max(100),impressao_id:z.coerce.number().int().positive().optional(),tipo:z.enum(['DANFE','ETIQUETA']),origem:z.enum(['SEPARACAO','WORKFLOW']).default('SEPARACAO'),acao:z.enum(['LISTAR','GERAR']).default('GERAR'),notas:z.array(z.string().min(1).max(150)).min(1).max(300).optional(),volumes:z.record(z.string(),z.coerce.number().int().min(1).max(2000)).optional()});
type R=Record<string,any>;
export const dependenciasFiscais=()=>({gerarPdfDados:requireFiscal('nfe-danfe-pdf/lib/domain/use-cases/pdf/pdf-NFe.js').pdfNFe,PDFDocument:requireFiscal('pdf-lib').PDFDocument,rgb:requireFiscal('pdf-lib').rgb,degrees:requireFiscal('pdf-lib').degrees,StandardFonts:requireFiscal('pdf-lib').StandardFonts,barcode:requireFiscal('bwip-js')});
export async function documentosImpressaoSeparacao(empresa:number,body:unknown){
 const d=schema.parse(body);let pedidos:R[];
 if(d.impressao_id){const {rows:[doc]}=await banco.query('SELECT pedidos FROM logistica_separacao_impressoes WHERE empresa_id=$1 AND id=$2',[empresa,d.impressao_id]);if(!doc)throw Error('Impressão não encontrada nesta empresa.');pedidos=doc.pedidos.filter((p:R)=>d.pedidos.includes(Number(p.pedido_sequencial)));if(pedidos.length!==new Set(d.pedidos).size)throw Error('Pedido não pertence à impressão.');}
 else pedidos=d.pedidos.map(pedido_sequencial=>({pedido_sequencial,itens:[]}));
 if(!pedidos.length)throw Error('Nenhum pedido disponível nesta seleção.');
 const refs='<pedidos>'+pedidos.flatMap(p=>{const lotes=[...new Set(p.itens.map((i:R)=>Number(i.Lote)))].filter(n=>Number.isSafeInteger(n)&&Number(n)>0);return (lotes.length?lotes:[0]).map(l=>`<p id="${Number(p.pedido_sequencial)}" lote="${l}"/>`);}).join('')+'</pedidos>';
 const a=await abrirDecisIdentificacao(empresa);let notas:R[]=[];
 try{const r=await Object.assign(a.pool.request(),{overrides:{requestTimeout:30000}}).input('empresa',sql.Int,a.empresa).input('refs',sql.NVarChar(sql.MAX),refs).query(`
 SET TRANSACTION ISOLATION LEVEL READ COMMITTED;SET LOCK_TIMEOUT 1500;SET DEADLOCK_PRIORITY LOW;SET NOCOUNT ON;
 DECLARE @X xml=CONVERT(xml,@refs);
 CREATE TABLE #REFS(pedido int NOT NULL,lote int NOT NULL,PRIMARY KEY(pedido,lote));
 INSERT #REFS SELECT DISTINCT R.value('@id','int'),R.value('@lote','int') FROM @X.nodes('/pedidos/p') T(R);
 SELECT DISTINCT P.PEDIDO pedido,P.PEDIDOSEQUENCIAL pedido_sequencial,N.EMPRESA,N.FILIAL,N.PESSOA,N.ENTRADA_SAIDA,N.NOTA_FISCAL,N.SERIE,N.ROMANEIO,N.VALOR_TOTAL valor_nota,N.QTDE_VOLUMES volumes_nota,N.DATA_EMISSAO emissao,N.NOMEPESSOA destinatario,N.FLAG_CANCELADO cancelado,N.NATUREZA natureza,N.CODIGOACESSO,P.FILIAL filial_pedido,TR.NOME transportadora_pedido,C.INSTRUCAO instrucao_nf,INS.DESCRICAO instrucao_descricao
 INTO #NOTAS
 FROM (SELECT DISTINCT pedido FROM #REFS) R
 INNER LOOP JOIN dbo.VDPVENDAC P ON P.PEDIDOSEQUENCIAL=R.pedido AND P.EMPRESA=@empresa
 INNER LOOP JOIN dbo.VDNOTAC N ON N.PEDIDO=P.PEDIDOSEQUENCIAL AND N.EMPRESA=P.EMPRESA
 LEFT JOIN dbo.CGPESSOA TR ON TR.PESSOA=P.TRANSPORTADORA
 LEFT JOIN dbo.VDORCAMENTOC C ON C.EMPRESA=N.EMPRESA AND C.FILIAL=N.FILIAL AND C.ORCAMENTO=N.ROMANEIO
 LEFT JOIN dbo.VDINSTRUCAO INS ON INS.EMPRESA=C.EMPRESA AND INS.INSTRUCAO=C.INSTRUCAO
 WHERE N.ENTRADA_SAIDA='S' 
 OPTION(RECOMPILE,MAXDOP 1,FORCE ORDER);
 SELECT N.*,E.CHAVEACESSO chave_acesso,E.RESPOSTARECEITA resposta_receita,E.PROTOCOLORETORNO protocolo_retorno FROM #NOTAS N
 OUTER APPLY(SELECT TOP 1 CHAVEACESSO,RESPOSTARECEITA,PROTOCOLORETORNO FROM dbo.VDNOTAELETRONICA E WHERE E.EMPRESA=N.EMPRESA AND E.FILIAL=N.FILIAL AND E.PESSOA=N.PESSOA AND E.ENTRADA_SAIDA=N.ENTRADA_SAIDA AND E.NOTA_FISCAL=N.NOTA_FISCAL AND E.SERIE=N.SERIE ORDER BY CASE WHEN SEQUENCIA=1 THEN 0 ELSE 1 END,SEQUENCIA DESC) E
 WHERE EXISTS(SELECT 1 FROM #REFS R WHERE R.pedido=N.pedido_sequencial AND (R.lote=0 OR EXISTS(
 SELECT 1 FROM dbo.VDNOTAI NI WHERE NI.EMPRESA=N.EMPRESA AND NI.FILIAL=N.FILIAL AND NI.PESSOA=N.PESSOA AND NI.ENTRADA_SAIDA=N.ENTRADA_SAIDA AND NI.NOTA_FISCAL=N.NOTA_FISCAL AND NI.SERIE=N.SERIE AND NI.QUANTIDADE>0
 AND (NI.LotePedidoVenda=R.lote OR EXISTS(SELECT 1 FROM dbo.VDORCAMENTOIORIGEM O WHERE O.Empresa=N.EMPRESA AND O.Filial=N.FILIAL AND O.Orcamento=N.ROMANEIO AND O.Item=NI.ITEM AND O.TipoDocumentoOrigem='L' AND O.Documento=R.lote)))))
 ORDER BY N.pedido,N.FILIAL,N.NOTA_FISCAL OPTION(RECOMPILE,MAXDOP 1);
`);notas=r.recordset;
 }finally{await a.pool.close()}
 if(d.origem==='SEPARACAO'){
  const metadados=pedidos.map(p=>{const n=notas.find(n=>Number(n.pedido_sequencial)===Number(p.pedido_sequencial));return {...p,pedido:p.pedido??n?.pedido,filial:p.filial??n?.filial_pedido,transportadora:p.transportadora??n?.transportadora_pedido};});
  pedidos=ordenarPedidosImpressaoSeparacao(metadados);const ordem=new Map(pedidos.map((p,i)=>[Number(p.pedido_sequencial),i]));notas.sort((a,b)=>(ordem.get(Number(a.pedido_sequencial))??0)-(ordem.get(Number(b.pedido_sequencial))??0)||Number(a.FILIAL)-Number(b.FILIAL)||Number(a.NOTA_FISCAL)-Number(b.NOTA_FISCAL)||String(a.SERIE).localeCompare(String(b.SERIE)));
  if(d.tipo==='DANFE')notas=notas.filter(n=>String(n.cancelado).trim()!=='S'&&!transferenciaParaObra(n.natureza)&&!transferenciaParaObra(n.instrucao_descricao));
 }
 const identificar=identificarNotaDanfe,listar=listarNotaFiscalDanfe;
 if(d.acao==='LISTAR')return{notas:(d.tipo==='ETIQUETA'?notas.filter(n=>listar(n).disponivel&&situacaoDanfe(n).autorizada):notas).map(listar)};
 if(d.tipo==='ETIQUETA'&&!d.notas?.length)throw Error('Selecione as notas que deseja reimprimir antes de preparar as etiquetas.');
 if(d.volumes&&d.tipo!=='ETIQUETA')throw Error('A quantidade de volumes só pode ser ajustada na impressão de etiquetas.');
 if(d.volumes&&Object.keys(d.volumes).some(id=>!d.notas?.includes(id)))throw Error('Informe volumes somente para as notas selecionadas.');
 if(d.notas){const permitidas=new Set(notas.map(identificar));if(d.notas.some(id=>!permitidas.has(id)))throw Error('Uma das notas selecionadas não pertence a este pedido. Atualize a seleção.');notas=notas.filter(n=>d.notas!.includes(identificar(n)));if(notas.some(n=>!listar(n).disponivel))throw Error('Um dos documentos selecionados não é uma NF-e. Atualize a seleção.');}
 notas=notas.filter(n=>(d.tipo==='DANFE'&&d.notas)?listar(n).disponivel:situacaoDanfe(n).autorizada);
 if(d.origem==='SEPARACAO'&&d.tipo==='DANFE'&&!notas.length)return {tipo:d.tipo,notas:[],avisos:[],sem_documentos:true};
 return gerarDocumentosFiscaisSelecionados(empresa,notas,pedidos,d);
}

export const identificarNotaDanfe=(n:R)=>[n.EMPRESA,n.FILIAL,n.PESSOA,n.ENTRADA_SAIDA,n.NOTA_FISCAL,String(n.SERIE).trim()].join(':');
export const listarNotaFiscalDanfe=(n:R)=>{const estado=situacaoDanfe(n);return{id:identificarNotaDanfe(n),pedido:n.pedido,numero:n.NOTA_FISCAL,serie:String(n.SERIE).trim(),filial:n.FILIAL,emissao:n.emissao,destinatario:n.destinatario,natureza:String(n.natureza??'').trim(),volumes:Number(n.volumes_nota??0),valor:Number(n.valor_nota),cancelada:estado.situacao==='CANCELADA',situacao:estado.situacao,marca_dagua:estado.marca_dagua,disponivel:/^\d+$/.test(String(n.SERIE).trim())&&(!String(n.chave_acesso??n.CODIGOACESSO??'').trim()||String(n.chave_acesso??n.CODIGOACESSO).slice(20,22)==='55')};};

export async function gerarDocumentosFiscaisSelecionados(empresa:number,notas:R[],pedidos:R[],d:R){
 const identificar=identificarNotaDanfe;
 const {gerarPdfDados,PDFDocument,rgb,degrees,StandardFonts}=dependenciasFiscais();
 const validas:R[]=[],avisos:string[]=[];
 const origem=await abrirDecisIdentificacao(empresa);
 try{for(const n of notas){try{const fiscal=await carregarDadosDanfe(origem.pool,n,d.tipo==='DANFE'&&Boolean(d.notas));validas.push({...n,...fiscal,...(d.tipo==='ETIQUETA'&&d.volumes?.[identificar(n)]!=null?{volumes_etiqueta:d.volumes[identificar(n)]}:{})});}
 catch(e){avisos.push(`Pedido ${n.pedido} · NF ${n.NOTA_FISCAL}: ${e instanceof Error?e.message:String(e)}`);}}}finally{await origem.pool.close();}
 for(const p of pedidos)if(!notas.some(n=>Number(n.pedido_sequencial)===Number(p.pedido_sequencial)))avisos.push(`Pedido ${p.pedido??p.pedido_sequencial}: ainda não há NF-e válida vinculada aos lotes selecionados.`);
 if(!validas.length){if(d.origem==='SEPARACAO'&&d.tipo==='DANFE'&&!notas.length)return {tipo:d.tipo,notas:[],avisos:[],sem_documentos:true};throw Error(avisos.join('\n')||'Nenhuma NF-e autorizada disponível para estes lotes.');}
 const resumo=validas.map(n=>({id:identificar(n),volumes_nota:Number(n.volumes_nota??0),volumes_impressao:Number(n.volumes_etiqueta??n.volumes_nota??0),pedido:n.pedido,numero:n.NOTA_FISCAL,serie:String(n.SERIE).trim(),filial:n.FILIAL,natureza:String(n.natureza??'').trim(),emissao:n.emissao,valor:Number(n.valor_nota),destinatario:n.destinatario,situacao:n.situacao,marca_dagua:n.marca_dagua,fonte:'Banco Decis · Campos do relatório'}));
 if(d.tipo==='ETIQUETA')return {tipo:d.tipo,...await gerarEtiquetasSeparacao(validas),notas:resumo,avisos};
 const merged=await PDFDocument.create(),fonteMarca=await merged.embedFont(StandardFonts.HelveticaBold);
 for(const n of validas){const aac=/\bAAC\b|AAC\s*[-–]?\s*AR\s*CONDICIONADO/i.test(String(n.inf.emit?.xNome));const opts={textoRodape:'CONTROL S HUB'+(n.origem==='DADOS_DECIS'?' · Dados fiscais do Decis':''),...(aac&&!n.ecommerce?{pathLogo:fileURLToPath(new URL('../../../../../impressao-separacao-20261127/logo-monvizo.png',import.meta.url))}:{})};
  const stream=await gerarPdfDados(n.proc,opts);const bytes=await new Promise<Buffer>((resolve,reject)=>{const chunks:Buffer[]=[];stream.on('data',(x:Buffer)=>chunks.push(x));stream.on('end',()=>resolve(Buffer.concat(chunks)));stream.on('error',reject)});const paginas=await merged.embedPdf(bytes);for(const pagina of paginas){const margem=18,w=pagina.width,h=pagina.height,escala=Math.min((w-2*margem)/w,(h-2*margem)/h);const folha=merged.addPage([w,h]);folha.drawPage(pagina,{x:(w-w*escala)/2,y:(h-h*escala)/2,width:w*escala,height:h*escala});if(n.marca_dagua)desenharMarcaDanfe(folha,n.marca_dagua,fonteMarca,rgb,degrees);}}
 return {tipo:d.tipo,pdf_base64:Buffer.from(await merged.save()).toString('base64'),notas:resumo,avisos};
}

export function desenharMarcaDanfe(folha:any,texto:string,fonte:any,rgb:any,degrees:any){const {width:w,height:h}=folha.getSize(),tamanho=Math.min(45,(w-70)/fonte.widthOfTextAtSize(texto,1)),largura=fonte.widthOfTextAtSize(texto,tamanho),angulo=Math.PI/6;folha.drawText(texto,{font:fonte,size:tamanho,x:(w-largura*Math.cos(angulo))/2,y:(h-largura*Math.sin(angulo))/2,rotate:degrees(30),color:rgb(.75,.10,.14),opacity:.25});}

export function transferenciaParaObra(natureza:unknown){const n=String(natureza??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9]/g,' ');return /\bTRANSF(?:ERENCIA)?\b/.test(n)&&/\bOBRA\b/.test(n)&&!/\bDEVOLUCAO\b/.test(n);}
