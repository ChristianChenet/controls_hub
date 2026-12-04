import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {z} from 'zod';
import {banco} from '../../banco/conexao.js';
import {dependenciasFiscais} from './documentosImpressaoSeparacao.js';
type R=Record<string,any>;
export async function gerarTermoRecebimentoCompras(d:R,logo?:Uint8Array){
 const {PDFDocument,StandardFonts,rgb}=dependenciasFiscais(),pdf=await PDFDocument.create();
 const normal=await pdf.embedFont(StandardFonts.Helvetica),bold=await pdf.embedFont(StandardFonts.HelveticaBold);
 const navy=rgb(.06,.17,.25),vermelho=rgb(.65,.10,.21),muted=rgb(.35,.43,.48),linha=rgb(.79,.84,.87),claro=rgb(.94,.96,.97);
 const w=595.28,h=841.89,m=36,largo=w-m*2;let pagina:any,y=0;
 const limpar=(v:unknown)=>String(v??'').replace(/[\r\n\t]+/g,' ').replace(/[^\x20-\x7e\u00a0-\u00ff]/g,' ').trim();
 const quebrar=(v:unknown,max:number,size:number,font=normal)=>{const saida:string[]=[];let atual='';for(const palavra of limpar(v).split(' ').filter(Boolean)){if(font.widthOfTextAtSize(palavra,size)<=max){const linha=atual?atual+' '+palavra:palavra;if(font.widthOfTextAtSize(linha,size)<=max)atual=linha;else{if(atual)saida.push(atual);atual=palavra;}}else{if(atual){saida.push(atual);atual='';}for(const ch of palavra){if(font.widthOfTextAtSize(atual+ch,size)>max){saida.push(atual);atual='';}atual+=ch;}}}if(atual)saida.push(atual);return saida.length?saida:[''];};
 const dia=(v:unknown)=>{if(!v)return 'Não informado';const n=new Date(String(v));return Number.isNaN(+n)?limpar(v):n.toLocaleString('pt-BR',{timeZone:'America/Cuiaba'});};
 let imagem:any;try{if(logo)imagem=await pdf.embedPng(logo);}catch{/* Mantém identificação textual da empresa. */}
 const escrever=(v:unknown,x:number,top:number,size=9,b=false,cor=navy)=>pagina.drawText(limpar(v),{x,y:top-size,size,font:b?bold:normal,color:cor});
 const nova=()=>{pagina=pdf.addPage([w,h]);y=h-m;if(imagem){const f=Math.min(118/imagem.width,38/imagem.height);pagina.drawImage(imagem,{x:m,y:y-38,width:imagem.width*f,height:imagem.height*f});}
 const x=imagem?m+135:m;quebrar(d.empresa.razao_social||d.empresa.nome_fantasia,largo-(x-m),10,bold).forEach((s,i)=>escrever(s,x,y-i*12,10,true));escrever('CNPJ: '+(d.empresa.cnpj||'Não informado'),x,y-28,8,false,muted);
 y-=65;pagina.drawRectangle({x:m,y:y-37,width:largo,height:37,color:navy});escrever('TERMO DE OCORRÊNCIAS NO RECEBIMENTO',m+10,y-9,12,true,rgb(1,1,1));y-=48;
 escrever('NF '+d.nota.numero+'/'+d.nota.serie+' | Recebimento '+d.recebimento.id,m,y,10,true);escrever('Filial de estoque: '+d.recebimento.filial_estoque,w-m-140,y,9);y-=23;};
 const garantir=(altura:number)=>{if(y-altura<65)nova();};
 const texto=(v:unknown,{b=false,cor=navy,size=9,indent=0}:{b?:boolean;cor?:any;size?:number;indent?:number}={})=>{for(const l of quebrar(v,largo-indent,size,b?bold:normal)){garantir(size+6);escrever(l,m+indent,y,size,b,cor);y-=size+5;}};
 const titulo=(v:string)=>{garantir(46);y-=10;pagina.drawRectangle({x:m,y:y-22,width:largo,height:22,color:claro});escrever(v,m+8,y-5,10,true);y-=31;};
 nova();texto('Fornecedor: '+d.nota.nome,{b:true});texto('Nota emitida em: '+String(d.nota.emissao).slice(0,10).split('-').reverse().join('/')+' | Filial fiscal: '+d.nota.filial);if(d.nota.chave)texto('Chave NF-e: '+d.nota.chave,{size:8});texto('Conferência: '+dia(d.recebimento.criado_em)+' | Responsável: '+d.recebimento.conferente);texto('Transportadora: '+(d.transportadora||'________________________________________________'));texto('Motorista: '+(d.motorista||'________________________________')+' | Placa: '+(d.placa||'____________'));
 titulo('01  QUANTIDADES E DIVERGÊNCIAS');
 if(!d.recebimento.divergencias.length)texto('Quantidades conferidas conforme a nota. Ocorrências de avaria detalhadas abaixo.');
 for(const v of d.recebimento.divergencias){const p=d.produtos.find((p:R)=>Number(p.codigo)===v.produto);garantir(75);texto(v.produto+' - '+(p?.descricao||'Equipamento'),{b:true});texto('Na nota: '+v.previsto+' | Conferido acumulado: '+v.conferido+' | Diferença: '+v.pendente,{b:true,cor:vermelho});
 texto('Volumes recebidos nesta conferência: '+d.leituras.filter((l:R)=>Number(l.produto)===Number(v.produto)).length,{size:8});
 texto(v.tipo==='FALTA'?'Falta de equipamento':v.destino==='OUTRA_UNIDADE'?'Recebimento parcial - restante em outra unidade: '+v.filial+' - '+(d.unidades?.find((u:R)=>u.filial===v.filial)?.descricao||''):'Recebimento parcial - restante em outra carga');if(v.observacao)texto('Observação: '+v.observacao);y-=8;}
 titulo('02  EQUIPAMENTOS AVARIADOS');
 if(!d.recebimento.avarias.length)texto('Nenhuma avaria apontada neste recebimento.');
 for(const a of d.recebimento.avarias){const l=d.leituras.find((l:R)=>l.epc===a.epc),p=d.produtos.find((p:R)=>Number(p.codigo)===Number(l?.produto));garantir(90);texto((p?.codigo||'')+' - '+(p?.descricao||'Equipamento'),{b:true});texto('Série: '+(l?.numero_serie||'Não exigida')+' | EPC: '+a.epc);texto('Avaria: '+a.caracteristica,{cor:vermelho,b:true});if(a.observacao)texto('Observação: '+a.observacao);texto('Destino do estoque: Semi Novos',{size:8,cor:muted});y-=8;}
 titulo('03  IDENTIFICAÇÕES CONFERIDAS NESTE RECEBIMENTO');
 if(!d.leituras.length)texto('Nenhum equipamento conferido neste recebimento.');
 for(const l of d.leituras){const p=d.produtos.find((p:R)=>Number(p.codigo)===Number(l.produto));garantir(45);texto(l.produto+' - '+(p?.descricao||''),{b:true,size:8});texto('Série: '+(l.numero_serie||'Não exigida')+' | EPC: '+l.epc+(l.avariada?' | AVARIADO':''),{size:8,cor:l.avariada?vermelho:muted});}
 garantir(185);titulo('04  CIÊNCIA DAS OCORRÊNCIAS E ASSINATURAS');texto('As assinaturas registram a ciência das quantidades, identificações e condições de recebimento descritas neste termo.',{size:9});y-=30;
 const assinatura=y;for(const x of [m,m+largo/2+12])pagina.drawLine({start:{x,y:assinatura},end:{x:x+largo/2-18,y:assinatura},thickness:.6,color:linha});
 escrever('Responsável pelo recebimento',m,assinatura-7,9,true);escrever('Motorista / Representante da transportadora',m+largo/2+12,assinatura-7,8,true);y-=47;texto('Nome / documento da transportadora: _____________________________________________________',{size:8});texto('Local: _______________________________________  Data: ____/____/________  Hora: ____:____',{size:8});
 const paginas=pdf.getPages();for(let i=0;i<paginas.length;i++){pagina=paginas[i];pagina.drawLine({start:{x:m,y:47},end:{x:w-m,y:47},thickness:.4,color:linha});escrever('Termo REC-'+d.recebimento.id+' | NF '+d.nota.numero+'/'+d.nota.serie,m,40,7,false,muted);escrever('Página '+(i+1)+' de '+paginas.length,w-m-70,40,7,false,muted);}
 pdf.setTitle('Termo de recebimento - NF '+d.nota.numero);pdf.setAuthor(limpar(d.empresa.razao_social));return Buffer.from(await pdf.save());
}
export async function termoRecebimentoCompras(empresa:number,usuario:number,body:unknown){
 const d=z.object({recebimento:z.coerce.number().int().positive(),transportadora:z.string().trim().max(200).default(''),motorista:z.string().trim().max(150).default(''),placa:z.string().trim().max(20).default('')}).parse(body),c=await banco.connect();
 try{await c.query('BEGIN');const r=(await c.query(`SELECT r.*,u.nome conferente,e.nota,e.produtos,e.empresa_id FROM logistica_compras_recebimentos r JOIN logistica_entradas_compras e ON e.id=r.entrada_id JOIN usuarios u ON u.id=r.conferido_por WHERE r.id=$1 AND e.empresa_id=$2 FOR UPDATE OF r`,[d.recebimento,empresa])).rows[0];if(!r)throw new Error('Recebimento não encontrado nesta empresa.');if(!r.divergencias.length&&!r.avarias.length)throw new Error('Este recebimento não possui ocorrências para o termo.');
 let termo=(await c.query('SELECT * FROM logistica_compras_termos WHERE recebimento_id=$1 AND empresa_id=$2',[r.id,empresa])).rows[0];
 if(!termo){const leituras=(await c.query('SELECT produto,numero_serie,epc,avariada FROM logistica_entradas_compras_leituras WHERE entrada_id=$1 AND recebimento_id=$2 ORDER BY id',[r.entrada_id,r.id])).rows;
 const emp=(await c.query('SELECT razao_social,nome_fantasia,cnpj FROM empresas WHERE id=$1',[empresa])).rows[0];const unidades=(await c.query('SELECT filial,descricao FROM logistica_compras_unidades WHERE empresa_id=$1',[empresa])).rows;
 const dados={empresa:emp,nota:r.nota,produtos:r.produtos,recebimento:r,leituras,unidades,transportadora:d.transportadora,motorista:d.motorista,placa:d.placa};
 let logo:Buffer|undefined;if(/monvizo|aac/i.test(emp.razao_social+' '+emp.nome_fantasia))logo=await readFile(fileURLToPath(new URL('../../../../../impressao-separacao-20261127/logo-monvizo.png',import.meta.url))).catch(()=>undefined);
 const pdf=await gerarTermoRecebimentoCompras(dados,logo);termo=(await c.query('INSERT INTO logistica_compras_termos(empresa_id,recebimento_id,dados,pdf,gerado_por) VALUES($1,$2,$3,$4,$5) RETURNING *',[empresa,r.id,JSON.stringify(dados),pdf,usuario])).rows[0];}
 await c.query(`INSERT INTO logistica_entradas_compras_eventos(entrada_id,usuario_id,evento,detalhe) VALUES($1,$2,'TERMO_DISPONIVEL',$3)`,[r.entrada_id,usuario,'Termo REC-'+r.id+' disponível para impressão / assinatura da transportadora.']);await c.query('COMMIT');
 return {nome_arquivo:'Termo-Recebimento-NF-'+r.nota.numero+'-REC-'+r.id+'.pdf',pdf_base64:Buffer.from(termo.pdf).toString('base64')};
 }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
}
