import {dependenciasFiscais} from './documentosImpressaoSeparacao.js';
import {readFile} from 'node:fs/promises';
type R=Record<string,any>;
const mm=(n:number)=>n*72/25.4;
const txt=(v:unknown)=>String(v??'').normalize('NFC').replace(/[\u2010-\u2015\u2212]/g,'-').replace(/\s+/g,' ').trim();
const doc=(v:unknown)=>{const s=txt(v).replace(/\D/g,'');return s.length===11?s.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/,'$1.$2.$3-$4'):s.length===14?s.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/,'$1.$2.$3/$4-$5'):txt(v);};
const cep=(v:unknown)=>txt(v).replace(/^(\d{5})(\d{3})$/,'$1-$2');
export function volumesEtiqueta(n:R){const v=n.inf?.transp?.vol,vol=Array.isArray(v)?v:v?[v]:[];return Number(n.volumes_etiqueta??vol.reduce((s:number,x:R)=>s+Number(x.qVol??0),0));}
function linhasTexto(texto:string,fonte:any,tamanho:number,largura:number){const linhas:string[]=[];let linha='';for(const palavra of texto.split(' ')){if(fonte.widthOfTextAtSize(palavra,tamanho)>largura){if(linha){linhas.push(linha);linha='';}let parte='';for(const c of palavra){if(parte&&fonte.widthOfTextAtSize(parte+c,tamanho)>largura){linhas.push(parte);parte='';}parte+=c;}linha=parte;}else if(linha&&fonte.widthOfTextAtSize(linha+' '+palavra,tamanho)>largura){linhas.push(linha);linha=palavra;}else linha=linha?linha+' '+palavra:palavra;}if(linha)linhas.push(linha);return linhas;}
export async function gerarEtiquetasSeparacao(notas:R[]){
 const {barcode,PDFDocument,StandardFonts,rgb}=dependenciasFiscais(),pdf=await PDFDocument.create(),regular=await pdf.embedFont(StandardFonts.Helvetica),negrito=await pdf.embedFont(StandardFonts.HelveticaBold),logo=await pdf.embedPng(await readFile(new URL('../../../assets/monvizo-etiqueta-transparente.png',import.meta.url)));
 // Mantém a transparência e a geometria do logo original; renderiza as letras em preto puro no PDF.
 await logo.embed();pdf.context.lookup(logo.ref).dict.set(pdf.context.obj('Decode'),pdf.context.obj([0,0,0,0,0,0]));
 const preto=rgb(0,0,0),branco=rgb(1,1,1);let paginas=0;
 for(const n of notas){const i=n.inf,e=i.emit,d=i.dest,ent=i.entrega??d.enderDest,t=i.transp??{},total=volumesEtiqueta(n);if(!Number.isSafeInteger(total)||total<1||total>2000)throw Error(`NF ${n.NOTA_FISCAL}: informe de 1 a 2000 volumes para imprimir.`);if(paginas+total>2000)throw Error('Selecione até 2000 volumes por impressão de etiquetas.');
  for(let k=1;k<=total;k++){const page=pdf.addPage([mm(100),mm(60)]);paginas++;
   const caixa=(x:number,top:number,w:number,h:number,cor:any)=>page.drawRectangle({x:mm(x),y:mm(60-top-h),width:mm(w),height:mm(h),color:cor});
   const escrever=(valor:unknown,x:number,top:number,w:number,h:number,max=7,min=4.5,bold=false,cor=preto)=>{const s=txt(valor),font=bold?negrito:regular;if(!s)return;let size=max,linhas=linhasTexto(s,font,size,mm(w));while(size>min&&linhas.length*size*1.15>mm(h)){size=Math.max(min,size-.2);linhas=linhasTexto(s,font,size,mm(w));}if(linhas.length*size*1.15>mm(h)+.1)throw Error(`NF ${n.NOTA_FISCAL}: texto extenso demais para o campo da etiqueta. Confira ${s.slice(0,50)}.`);for(let l=0;l<linhas.length;l++)page.drawText(linhas[l],{font,size,x:mm(x),y:mm(60-top)-size-l*size*1.15,color:cor});};
   page.drawRectangle({x:mm(2),y:mm(2),width:mm(96),height:mm(56),borderColor:preto,borderWidth:.55});
   page.drawImage(logo,{x:mm(4),y:mm(60-3-9),width:mm(26),height:mm(9)});
   escrever(e.xNome,32,3.4,39,4.4,6.5,5.0,true);escrever('CNPJ: '+doc(e.CNPJ),72,3.6,24,3,5.0,4.0);
   const emit=e.enderEmit??{};escrever([emit.xLgr,emit.nro,emit.xCpl,emit.xBairro,emit.xMun+'/'+emit.UF,cep(emit.CEP),emit.fone?'Tel.: '+emit.fone:''].filter(Boolean).join(' - '),32,7.4,64,4.8,5.2,4.4,true);
   escrever('CLIENTE: '+txt(d.xNome),4,12.7,92,5.8,8.5,6.2,true);
   caixa(2.2,19,88.8,12,preto);caixa(92,19,5.8,21.5,preto);
   escrever(doc(d.CPF||d.CNPJ),4,20.0,28,3.2,7.0,5.4,true,branco);escrever('Ped. '+txt(n.pedido),4,23.6,28,3.0,6.7,5.2,false,branco);escrever('NF. '+txt(n.NOTA_FISCAL)+' / '+txt(n.SERIE),4,27.0,28,3.1,6.7,5.2,true,branco);
   escrever('VOLUME TOTAL',34,20.2,55,4.3,10.8,8.5,true,branco);escrever('Volumes - '+total+' | Sequencial - '+k,34,25.5,55,4.1,8.4,6.5,false,branco);
   escrever('End. de entrega: '+[ent.xLgr,ent.nro,ent.xCpl,ent.xBairro].filter(Boolean).join(', ')+' - '+[ent.xMun+'/'+ent.UF,'CEP '+cep(ent.CEP)].join(' - '),4,32.0,86,8.2,6.5,4.7,true);
   caixa(2.2,41.0,95.6,4,preto);escrever('Transportadora: '+txt(t.transporta?.xNome||n.transportadora_pedido||'Não informada'),4,41.5,73,3.0,6.0,4.5,true,branco);escrever(txt(i.ide.dhEmi||i.ide.dEmi).slice(0,10).split('-').reverse().join('/'),80,41.5,16,3.0,6.0,4.5,true,branco);
   const codigo=txt(n.chave)+String(k).padStart(4,'0');if(!/^\d{48}$/.test(codigo))throw Error(`NF ${n.NOTA_FISCAL}: chave de acesso inválida para a etiqueta.`);const png=await barcode.toBuffer({bcid:'code128',text:codigo,scale:3,height:12,includetext:false,padding:0});const imagem=await pdf.embedPng(png);page.drawImage(imagem,{x:mm(6),y:mm(60-45.8-9),width:mm(88),height:mm(9)});escrever(codigo,6,55.5,88,2,4.2,3.8);
  }
 }
 pdf.setTitle('Etiquetas 100 x 60 mm');pdf.setProducer('Impressão de etiquetas');return {pdf_base64:Buffer.from(await pdf.save()).toString('base64'),total_etiquetas:paginas,largura_mm:100,altura_mm:60};
}
