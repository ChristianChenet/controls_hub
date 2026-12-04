import {banco} from '../../banco/conexao.js';
type L=Record<string,any>;
export const estruturaIdentificacoesAceitas=`CREATE TABLE IF NOT EXISTS logistica_conferencia_identificacoes_aceitas(
 empresa_id bigint NOT NULL,pedido_sequencial bigint NOT NULL,filial integer NOT NULL,romaneio bigint NOT NULL,sequencia integer NOT NULL,codigo bigint NOT NULL,serie text NOT NULL,
 quantidade numeric(28,6) NOT NULL CHECK(quantidade>0),observacao text NOT NULL,origem_autorizacao text NOT NULL,autorizado_em timestamptz NOT NULL DEFAULT clock_timestamp(),ativa boolean NOT NULL DEFAULT true,
 PRIMARY KEY(empresa_id,pedido_sequencial,filial,romaneio,sequencia,codigo,serie));`;
export async function lerIdentificacoesAceitas(empresa:number,pedidos:number[]){const{rows}=await banco.query('SELECT * FROM logistica_conferencia_identificacoes_aceitas WHERE empresa_id=$1 AND ativa AND pedido_sequencial=ANY($2::bigint[])',[empresa,pedidos]);return rows;}
const chave=(m:L)=>[m.pedido_sequencial,m.filial,m.romaneio,m.sequencia,m.codigo,String(m.serie??'').replace(/\s/g,'').toUpperCase()].join(':');
export function aplicarIdentificacoesAceitas<T extends L>(movimentos:T[],aceitas:L[]):T[]{const mapa=new Map(aceitas.map(a=>[chave(a),a]));return movimentos.map(m=>{const a=mapa.get(chave(m));return a&&Number(a.quantidade)<=Math.abs(Number(m.quantidade))+0.000001?{...m,quantidade_identificada:Number(a.quantidade),identificacao_aceita:true,observacao_identificacao:a.observacao}:m;});}
