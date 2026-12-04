import {banco} from '../../banco/conexao.js';

// Exact matches are resolved over the full filtered dataset, before pagination.
export async function pesquisarExatoOuContemSql(sql:string,parametros:unknown[],termo:string,campos:readonly string[]){
  if(!termo)return (await banco.query(sql,parametros)).rows;
  const inicioOrdem=sql.toUpperCase().lastIndexOf('ORDER BY');
  if(inicioOrdem<0)throw new Error('Consulta de pesquisa sem ordenacao.');
  const base=sql.slice(0,inicioOrdem).replace(/,\s*COUNT\(\*\)\s+OVER\(\)\s+AS\s+total/gi,'');
  const ordem=sql.slice(inicioOrdem).replace(/\b[a-z]+\./g,'');
  for(const campo of campos)if(!/^[a-z_]+$/.test(campo))throw new Error('Campo de pesquisa invalido.');
  const exato=campos.map(c=>`LOWER(BTRIM(COALESCE(c."${c}"::TEXT,'')))=LOWER($${parametros.length+1}::TEXT)`).join(' OR ');
  const resultado=await banco.query(`WITH candidatos AS (${base}), marcados AS (
    SELECT c.*,(${exato}) AS _wms_exato FROM candidatos c
  ), filtrados AS (
    SELECT * FROM marcados WHERE _wms_exato OR NOT EXISTS(SELECT 1 FROM marcados WHERE _wms_exato)
  ) SELECT f.*,COUNT(*) OVER() AS total FROM filtrados f ${ordem}`,[...parametros,termo]);
  return resultado.rows.map(({_wms_exato,...linha})=>linha);
}
