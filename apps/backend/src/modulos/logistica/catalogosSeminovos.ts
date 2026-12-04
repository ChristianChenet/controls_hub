import sql from 'mssql';
import {banco} from '../../banco/conexao.js';
import {abrirDecisIdentificacao} from './identificacaoDecis.js';
export async function opcoesCatalogosSeminovos(empresa:number){const [f,l]=await Promise.all([banco.query('SELECT codigo,descricao,ativo FROM logistica_filiais_decis WHERE empresa_id=$1 ORDER BY codigo',[empresa]),banco.query('SELECT codigo,descricao FROM logistica_locais_estoque_decis WHERE empresa_id=$1 ORDER BY codigo',[empresa])]);return {filiais:f.rows,locais:l.rows,local_seminovos:11};}
export async function sincronizarCatalogosSeminovos(empresa:number){
 const a=await abrirDecisIdentificacao(empresa);try{
  const filiais=(await a.pool.request().input('empresa',sql.Int,a.empresa).query('SELECT FILIAL AS codigo,LTRIM(RTRIM(DESCRICAO)) AS descricao,FlagSituacao AS situacao FROM dbo.CGFILIAL WHERE EMPRESA=@empresa ORDER BY FILIAL')).recordset;
  const armazens=(await a.pool.request().input('empresa',sql.Int,a.empresa).query('SELECT a.Armazem AS codigo,LTRIM(RTRIM(a.Descricao)) AS descricao,a.Filial AS filial,a.FlagSituacao AS situacao FROM dbo.CEArmazem a WHERE EXISTS(SELECT 1 FROM dbo.CGFILIAL f WHERE f.EMPRESA=@empresa AND f.FILIAL=a.Filial) ORDER BY a.Filial,a.Armazem')).recordset;
  const locais=(await a.pool.request().input('empresa',sql.Int,a.empresa).query('SELECT TIPO_QTDE AS codigo,LTRIM(RTRIM(DESCRICAO)) AS descricao FROM dbo.CETIPOQTDE WHERE EMPRESA=@empresa ORDER BY TIPO_QTDE')).recordset;
  if(armazens.some(b=>!Number.isInteger(Number(b.codigo))||Number(b.codigo)<1||!Number.isInteger(Number(b.filial))||Number(b.filial)<1))throw new Error('O Decis retornou um barracão sem código ou filial válidos. Nenhum cadastro foi alterado.');
  if(!filiais.length||!locais.some(l=>Number(l.codigo)===11))throw new Error('O Decis não retornou as filiais e o local 11 — Semi Novos. Nenhum cadastro foi alterado.');
  const c=await banco.connect();try{await c.query('BEGIN');await c.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))",['wms:catalogos:'+empresa]);
   for(const f of filiais)await c.query(`INSERT INTO logistica_filiais_decis(empresa_id,codigo,descricao,ativo) VALUES($1,$2,$3,$4) ON CONFLICT(empresa_id,codigo) DO UPDATE SET descricao=EXCLUDED.descricao,ativo=EXCLUDED.ativo,sincronizado_em=NOW()`,[empresa,f.codigo,f.descricao,Number(f.situacao)===1]);
   for(const l of locais)await c.query(`INSERT INTO logistica_locais_estoque_decis(empresa_id,codigo,descricao) VALUES($1,$2,$3) ON CONFLICT(empresa_id,codigo) DO UPDATE SET descricao=EXCLUDED.descricao,sincronizado_em=NOW()`,[empresa,l.codigo,Number(l.codigo)===11?'Semi Novos':l.descricao]);
   for(const b of armazens){const f=filiais.find(f=>Number(f.codigo)===Number(b.filial));await c.query(`INSERT INTO logistica_barracoes(empresa_id,filial,codigo,descricao,codigo_armazem_decis,descricao_decis,nome_filial,ativo) VALUES($1,$2,$3,$4::varchar(180),$5,$4::varchar(180),$6,$7) ON CONFLICT(empresa_id,filial,codigo) DO UPDATE SET codigo_armazem_decis=EXCLUDED.codigo_armazem_decis,descricao_decis=EXCLUDED.descricao_decis,nome_filial=EXCLUDED.nome_filial,ativo=CASE WHEN NOT EXCLUDED.ativo THEN FALSE ELSE logistica_barracoes.ativo END,alterado_em=NOW()`,[empresa,String(b.filial),String(b.codigo),b.descricao,b.codigo,f?.descricao??'Filial '+b.filial,Number(b.situacao)===1]);}
   await c.query('COMMIT');return {filiais:filiais.length,barracoes:armazens.length,locais:locais.length,local_seminovos:11};
  }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
 }finally{await a.pool.close();}
}

export async function listarUsuariosDecisSeminovos(empresa:number){const a=await abrirDecisIdentificacao(empresa);try{return (await a.pool.request().query("SELECT MATRICULA AS codigo,LTRIM(RTRIM(USUARIO)) AS nome,CONVERT(VARCHAR(20),MATRICULA)+' — '+LTRIM(RTRIM(USUARIO)) AS rotulo FROM dbo.SGUSUARIO WHERE MATRICULA>0 ORDER BY USUARIO,MATRICULA")).recordset;}finally{await a.pool.close();}}
