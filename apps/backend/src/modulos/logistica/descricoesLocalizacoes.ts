import {z} from 'zod';
import {banco} from '../../banco/conexao.js';
const consulta=z.object({localizacoes:z.array(z.string().trim().min(1).max(80).regex(/^F[A-Z0-9 -]+$/i)).min(1).max(200)});
// Somente metadados das posições solicitadas; nunca movimenta ou consulta saldos do Decis.
export async function descricoesLocalizacoes(empresa:number,body:unknown){
 const d=consulta.parse(body),codigos=[...new Set(d.localizacoes.map(c=>c.replace(/[\s-]/g,'').toUpperCase()))];
 return(await banco.query(`SELECT localizacao,filial,barracao,corredor,prateleira,andar,apartamento,lado,descricao_posicao,descricao_barracao,descricao_corredor,descricao_prateleira FROM logistica_enderecos_wms WHERE empresa_id=$1 AND ativo AND localizacao=ANY($2::text[])`,[empresa,codigos])).rows;
}
