import type {RegistroGenerico as Linha} from '../../servicos/api';
import type {PosicaoMapa} from './DepositoPortaPaletes';
export function gerarFormasMapa(posicoes:Linha[],definicoes:Linha[],planta:boolean,modo='SEQUENCIA_ENTRADA'):PosicaoMapa[]{
 return posicoes.flatMap(e=>{
  const p=definicoes.find(p=>p.codigo===e.prateleira);if(!p)return [];
  const passo=Number(p.largura)/Number(p.apartamentos),pos=Number(e.posicao_no_apartamento??e.lado),sequencia=modo==='SEQUENCIA_ENTRADA';
  const u=(Number(e.apartamento)-Number(p.inicio))*passo+(sequencia?(pos-1)*passo/2:0),v=sequencia?0:(pos-1)*Number(p.profundidade)/2;
  const w=sequencia?passo/2:passo,d=sequencia?Number(p.profundidade):Number(p.profundidade)/2,giro=p.orientacao==='90';
  return [{e,x:Number(p.x)+(giro?v:u),y:Number(p.y)+(giro?u:v),z:planta?0:(Number(e.andar)-Number(p.andar_inicial))*Number(p.altura)/Number(p.andares),w:giro?d:w,d:giro?w:d,h:planta?.15:Number(p.altura)/Number(p.andares)*.82}];
 });
}
