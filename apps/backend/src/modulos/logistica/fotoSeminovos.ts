import {createHash} from 'node:crypto';
import {banco} from '../../banco/conexao.js';

export const limiteFotoSeminovos=700000;

function jpegComDimensoes(bytes:Buffer){
 let pos=2,temQuadro=false;
 while(pos+4<bytes.length&&bytes[pos]===0xff){
  const tipo=bytes[pos+1],tamanho=bytes.readUInt16BE(pos+2);
  if(tamanho<2||pos+2+tamanho>=bytes.length)return false;
  if(tipo===0xda)return temQuadro;
  if([0xc0,0xc1,0xc2].includes(tipo)&&tamanho>=8){
   const altura=bytes.readUInt16BE(pos+5),largura=bytes.readUInt16BE(pos+7);
   temQuadro=altura>0&&largura>0&&altura<=1440&&largura<=1440;
  }
  pos+=2+tamanho;
 }
 return false;
}

export function validarFotoSeminovos(data:string|undefined){
 if(!data)return null;
 if(!/^[A-Za-z0-9+/]+={0,2}$/.test(data)||data.length>Math.ceil(limiteFotoSeminovos/3)*4)
  throw new Error('Foto inválida ou acima do limite. Fotografe o produto novamente.');
 const bytes=Buffer.from(data,'base64');
 if(bytes.length<4||bytes.length>limiteFotoSeminovos||bytes.toString('base64')!==data||
    bytes[0]!==0xff||bytes[1]!==0xd8||bytes[2]!==0xff||bytes.at(-2)!==0xff||bytes.at(-1)!==0xd9||!jpegComDimensoes(bytes))
  throw new Error('A foto deve estar no formato JPEG. Fotografe o produto novamente.');
 return {bytes,hash:createHash('sha256').update(bytes).digest('hex')};
}

export async function consultarFotoSeminovos(empresa:number,id:number){
 const r=(await banco.query(`
  SELECT encode(f.conteudo,'base64') AS foto FROM logistica_seminovos_fotos f
  JOIN logistica_seminovos s ON s.id=f.apontamento_id WHERE s.empresa_id=$1 AND s.id=$2;`,[empresa,id])).rows[0];
 if(!r)throw new Error('Foto não encontrada neste apontamento.');
 return {foto:r.foto.replace(/\s/g,'')};
}
