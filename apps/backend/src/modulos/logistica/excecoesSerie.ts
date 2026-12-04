import type {PoolClient} from 'pg';
import {banco} from '../../banco/conexao.js';

type ContextoDecis={conexao:number;empresa:number};

async function contextoAtual(empresa:number){
 const r=(await banco.query(`
  SELECT j.conexao_id,j.empresa_decis FROM logistica_jobs_wms j
  JOIN pim_conexoes_sqlserver c ON c.empresa_id=j.empresa_id AND c.id=j.conexao_id AND c.ativo
  WHERE j.empresa_id=$1 AND j.rotina='CONFERENCIA';`,[empresa])).rows[0];
 if(!r)throw new Error('Configure a conexão Decis da integração de estoque.');
 return {conexao:Number(r.conexao_id),empresa:Number(r.empresa_decis)};
}

export function produtoExigeSerie(codigo:number|string,dispensados:ReadonlySet<string>){
 return !dispensados.has(String(codigo));
}

export async function listarExcecoesSerie(empresa:number){
 const decis=await contextoAtual(empresa);
 return (await banco.query(`
  SELECT id,codigo_produto::text AS codigo,descricao,referencia FROM logistica_produtos_sem_serie
   WHERE empresa_id=$1 AND conexao_id=$2 AND empresa_decis=$3 ORDER BY descricao,codigo_produto;`,
 [empresa,decis.conexao,decis.empresa])).rows;
}

export async function produtosSemSerie(empresa:number,decis:ContextoDecis,db:PoolClient|typeof banco=banco){
 const r=await db.query<{codigo:string}>(`
  SELECT codigo_produto::text AS codigo FROM logistica_produtos_sem_serie
   WHERE empresa_id=$1 AND conexao_id=$2 AND empresa_decis=$3;`,[empresa,decis.conexao,decis.empresa]);
 return new Set(r.rows.map(p=>p.codigo));
}

export function validarSerieProduto(produto:{codigo:number|string;descricao:string},serie:string|null|undefined,dispensados:ReadonlySet<string>){
 const exige=produtoExigeSerie(produto.codigo,dispensados);
 if(exige&&!serie?.trim())return 'O número de série é obrigatório para '+produto.descricao+'.';
 if(!exige&&serie?.trim())return 'Este produto é identificado pelo EPC. Retorne à identificação e prossiga sem número de série.';
 return null;
}

export async function registrarExcecaoSerie(empresa:number,usuario:number,decis:ContextoDecis,produto:{codigo:string;descricao:string;referencia:string|null}){
 const r=await banco.query(`
  INSERT INTO logistica_produtos_sem_serie (empresa_id,conexao_id,empresa_decis,codigo_produto,descricao,referencia,cadastrado_por)
  VALUES($1,$2,$3,$4,$5,$6,$7)
  ON CONFLICT (empresa_id,conexao_id,empresa_decis,codigo_produto) DO NOTHING
  RETURNING id,codigo_produto::text AS codigo,descricao,referencia;`,
 [empresa,decis.conexao,decis.empresa,produto.codigo,produto.descricao,produto.referencia,usuario]);
 if(!r.rowCount)throw new Error('O produto já está dispensado de número de série.');
 return r.rows[0];
}

export async function excluirExcecaoSerie(empresa:number,id:number){
 const decis=await contextoAtual(empresa);
 const r=await banco.query('DELETE FROM logistica_produtos_sem_serie WHERE empresa_id=$1 AND conexao_id=$2 AND empresa_decis=$3 AND id=$4',[empresa,decis.conexao,decis.empresa,id]);
 if(!r.rowCount)throw new Error('Produto dispensado não encontrado.');
 return {excluida:true};
}
