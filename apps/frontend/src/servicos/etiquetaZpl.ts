export type ResolucaoZebra=203|300;
export function dimensoesZebra(dpi:ResolucaoZebra){
 if(dpi!==203&&dpi!==300)throw Error('Selecione a resolução da Zebra: 203 ou 300 dpi.');
 const pontosMm=dpi===203?8:12;
 return {largura:100*pontosMm,altura:60*pontosMm,pontosMm};
}
// Um bit por ponto físico, sem a escala/margens do driver de PDF.
export function imagemParaZpl(rgba:ArrayLike<number>,largura:number,altura:number,dpi:ResolucaoZebra){
 const d=dimensoesZebra(dpi);
 if(largura!==d.largura||altura!==d.altura||rgba.length!==largura*altura*4)throw Error('A imagem da etiqueta precisa ter exatamente 100 × 60 mm na resolução selecionada.');
 const bytesLinha=Math.ceil(largura/8),linhasFaixa=Math.floor(99000/bytesLinha),comandos=[`^XA^PON^PMN^PW${largura}^LL${altura}^LH0,0^LT0^LS0`];
 // ^GF admite até 99.999 bytes por campo; em 300 dpi são necessárias duas faixas.
 for(let inicio=0;inicio<altura;inicio+=linhasFaixa){
  const fim=Math.min(altura,inicio+linhasFaixa),bytes=new Uint8Array(bytesLinha*(fim-inicio));
  for(let y=inicio;y<fim;y++)for(let x=0;x<largura;x++){
   const k=(y*largura+x)*4,alpha=rgba[k+3]/255,cinza=(rgba[k]*.2126+rgba[k+1]*.7152+rgba[k+2]*.0722)*alpha+255*(1-alpha);
   if(cinza<180)bytes[(y-inicio)*bytesLinha+(x>>3)]|=128>>(x&7);
  }
  const hex=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('').toUpperCase();
  comandos.push(`^FO0,${inicio}^GFA,${bytes.length},${bytes.length},${bytesLinha},${hex}^FS`);
 }
 return comandos.join('\n')+'\n^PQ1,0,1,N^XZ\n';
}
