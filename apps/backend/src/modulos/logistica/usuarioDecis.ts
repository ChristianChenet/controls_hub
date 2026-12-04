import sql from 'mssql';
import {banco} from '../../banco/conexao.js';
export async function operadorDecis(empresa:number,usuario:number){
 const u=(await banco.query(`SELECT u.codigo_usuario_decis FROM usuarios u JOIN usuarios_empresas e ON e.usuario_id=u.id AND e.empresa_id=$1 AND e.ativo WHERE u.id=$2 AND u.ativo AND NOT u.excluido`,[empresa,usuario])).rows[0];
 return {configurado:Boolean(u?.codigo_usuario_decis),codigo:u?.codigo_usuario_decis?Number(u.codigo_usuario_decis):null};
}
export async function exigirUsuarioDecis(empresa:number,usuario:number){const u=await operadorDecis(empresa,usuario);if(!u.codigo)throw new Error('Cadastre o código pessoal do usuário no Decis em Configurações → Usuários antes de vincular EPC ou operar Seminovos.');return u.codigo;}
export async function validarUsuarioDecis(pool:sql.ConnectionPool|sql.Transaction,codigo:number){
 if(!Number.isInteger(codigo)||codigo<=0)throw new Error('Código pessoal do usuário Decis não informado.');
 const requisicao=pool instanceof sql.Transaction?new sql.Request(pool):new sql.Request(pool);const r=await requisicao.input('usuario',sql.Int,codigo).query('SELECT TOP(1) MATRICULA AS codigo,USUARIO AS nome FROM dbo.SGUSUARIO WHERE MATRICULA=@usuario;');
 if(!r.recordset.length)throw new Error('O código pessoal informado não foi encontrado no cadastro de usuários do Decis.');return r.recordset[0];
}
