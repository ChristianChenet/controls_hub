import {dependenciasFiscais} from './documentosImpressaoSeparacao.js';

/** Documento de consulta: não altera o EDI, a carga ou os documentos fiscais. */
export async function gerarPdfEdiTransportadora(edi:Record<string,any>){
 const {PDFDocument,StandardFonts,rgb,barcode}=dependenciasFiscais();
 const pdf=await PDFDocument.create(),normal=await pdf.embedFont(StandardFonts.Helvetica),bold=await pdf.embedFont(StandardFonts.HelveticaBold);
 const notas:Record<string,any>[]=Array.isArray(edi.notas)?edi.notas:[],codigo=String(edi.codigo_edi||edi.numero_edi||'').padStart(8,'0');
 const azul=rgb(.08,.2,.28),cinza=rgb(.91,.94,.96),linha=rgb(.75,.79,.82),preto=rgb(.08,.1,.12);
 const limpar=(v:unknown)=>String(v??'').replace(/[\r\n\t]+/g,' ').replace(/[^\x20-\x7e\u00a0-\u00ff]/g,' ').trim();
 const num=(v:unknown,d=2)=>Number(v??0).toLocaleString('pt-BR',{minimumFractionDigits:d,maximumFractionDigits:d});
 const campos=['numero','nome_cliente','cidade','numero_pedido','chave_acesso','valor_total','quantidade_volumes','peso_total','cubagem_total'];
 const titulos=['NF','Cliente','Cidade / UF','Pedido','Chave NF-e','Valor (R$)','Volumes','Peso (kg)','Cubagem (m³)'];
 const larguras=[40,137,88,44,160,70,48,50,49],m=28,w=842,h=595;
 let pagina:any,y=0;
 const escrever=(s:unknown,x:number,top:number,size=8,negrito=false,cor=preto)=>pagina.drawText(limpar(s),{x,y:top-size,font:negrito?bold:normal,size,color:cor});
 const quebrar=(valor:unknown,max:number,font=normal,size=8)=>{
  const t=limpar(valor),res:string[]=[];let atual='';
  for(const palavra of t.split(' ')){for(const ch of (atual?' ':'')+palavra){if(font.widthOfTextAtSize(atual+ch,size)>max&&atual){res.push(atual.trim());atual='';}atual+=ch;}}
  if(atual.trim())res.push(atual.trim());return res.length?res:[''];
 };
 const barras=await barcode.toBuffer({bcid:'code128',text:codigo,scale:2,height:8,includetext:false,padding:2});
 const imagem=await pdf.embedPng(barras);
 const cabecalhoTabela=()=>{pagina.drawRectangle({x:m,y:y-25,width:w-2*m,height:25,color:azul});let x=m;
  titulos.forEach((t,i)=>{quebrar(t,larguras[i]-8,bold,7).forEach((l,j)=>escrever(l,x+4,y-4-j*8,7,true,rgb(1,1,1)));x+=larguras[i];});y-=25;};
 const novaPagina=()=>{
  pagina=pdf.addPage([w,h]);y=h-m;
  escrever('EDI '+codigo,m,y,18,true,azul);
  const empresa=edi.empresa_nome_fantasia||edi.empresa_razao_social||'Empresa';
  quebrar(empresa,550,bold,10).forEach((l,j)=>escrever(l,m,y-27-j*12,10,true));
  quebrar('Transportadora: '+(edi.transportadora_exibicao||edi.transportadora_nome||'Não informada'),550,normal,9).forEach((l,j)=>escrever(l,m,y-53-j*11,9));
  escrever('CNPJ: '+(edi.transportadora_documento||'Não informado'),m,y-78,8);
  pagina.drawImage(imagem,{x:638,y:y-57,width:170,height:44});escrever(codigo,685,y-63,9,true);
  const totais=[['Notas',String(notas.length)],['Valor (R$)',num(notas.reduce((a,n)=>a+Number(n.valor_total??0),0))],['Volumes',num(notas.reduce((a,n)=>a+Number(n.quantidade_volumes??0),0))],['Peso (kg)',num(notas.reduce((a,n)=>a+Number(n.peso_total??0),0))],['Cubagem (m³)',num(notas.reduce((a,n)=>a+Number(n.cubagem_total??0),0),3)]];
  y-=99;totais.forEach(([t,v],i)=>{const x=m+i*(w-2*m)/5;pagina.drawRectangle({x,y:y-36,width:(w-2*m)/5-5,height:36,color:cinza});escrever(t,x+6,y-5,8);escrever(v,x+6,y-18,11,true,azul);});y-=48;cabecalhoTabela();
 };
 novaPagina();
 for(let indice=0;indice<notas.length;indice++){
  const n:Record<string,any>={...notas[indice],cidade:[notas[indice].cidade_destino,notas[indice].uf_destino].filter(Boolean).join(' / ')};
  const linhas=campos.map((c,i)=>quebrar(i===5?num(n[c]):i===6||i===7?num(n[c]):i===8?num(n[c],3):n[c],larguras[i]-8,normal,c==='chave_acesso'?7:8));
  const altura=Math.max(24,...linhas.map(l=>l.length*10+10));
  if(y-altura<72)novaPagina();
  if(indice%2===0)pagina.drawRectangle({x:m,y:y-altura,width:w-2*m,height:altura,color:cinza});
  let x=m;linhas.forEach((ls,i)=>{ls.forEach((l,j)=>escrever(l,x+4,y-5-j*10,i===4?7:8));x+=larguras[i];});
  pagina.drawLine({start:{x:m,y:y-altura},end:{x:w-m,y:y-altura},thickness:.4,color:linha});y-=altura;
 }
 if(y<110)novaPagina();
 y-=28;pagina.drawLine({start:{x:m,y},end:{x:340,y},thickness:.5,color:linha});pagina.drawLine({start:{x:480,y},end:{x:814,y},thickness:.5,color:linha});escrever('Empresa',m,y-5,8);escrever('Responsável / Transportadora',480,y-5,8);
 const paginas=pdf.getPages();for(let i=0;i<paginas.length;i++){pagina=paginas[i];escrever('EDI '+codigo+' · '+(i+1)+' / '+paginas.length,m,22,8);}
 pdf.setTitle('EDI '+codigo);pdf.setAuthor(limpar(edi.empresa_nome_fantasia||edi.empresa_razao_social));
 return {nome_arquivo:'EDI-'+codigo+'.pdf',pdf_base64:Buffer.from(await pdf.save()).toString('base64')};
}
