import {createHash,randomUUID} from 'node:crypto';
import {z} from 'zod';
import {banco} from '../../banco/conexao.js';
import {consultaConferencia} from './consultaConferencia.js';

const chave='SQL_INTEGRACAO_ESTOQUE';
const corpo=z.object({consulta:z.string().trim().min(20).max(200000),versao:z.string().min(1).max(80)});
export const versaoSqlPadrao='padrao-'+createHash('sha256').update(consultaConferencia).digest('hex').slice(0,24);
// Ignore comments/literals before inspecting SQL verbs; preserve temporary-table identifiers.
export function validarSqlEstoque(consulta:string){
 if(consulta.length>200000||!consulta.trim())throw new Error('Informe a consulta de estoque (até 200.000 caracteres).');
 let limpo='',i=0;
 while(i<consulta.length){const c=consulta[i],n=consulta[i+1];
  if(c==='-'&&n==='-'){while(i<consulta.length&&consulta[i]!=='\n')i++;limpo+=' ';continue;}
  if(c==='/'&&n==='*'){let nivel=1;i+=2;while(i<consulta.length&&nivel){if(consulta[i]==='/'&&consulta[i+1]==='*'){nivel++;i+=2;}else if(consulta[i]==='*'&&consulta[i+1]==='/'){nivel--;i+=2;}else i++;}if(nivel)throw new Error('Comentário SQL não foi fechado.');limpo+=' ';continue;}
  if(c==="'"){i++;let fechou=false;while(i<consulta.length){if(consulta[i]==="'"){if(consulta[i+1]==="'"){i+=2;continue;}i++;fechou=true;break;}i++;}if(!fechou)throw new Error('Texto SQL não foi fechado.');limpo+=' __TEXTO__ ';continue;}
  if(c==='['||c==='"'){const fim=c==='['?']':'"';let id='';i++;let fechou=false;while(i<consulta.length){if(consulta[i]===fim){if(consulta[i+1]===fim){id+=fim;i+=2;continue;}i++;fechou=true;break;}id+=consulta[i++];}if(!fechou)throw new Error('Identificador SQL não foi fechado.');limpo+=' '+(/^#[A-Za-z_][A-Za-z0-9_]*$/.test(id)?id:'__IDENTIFICADOR__')+' ';continue;}
  limpo+=c;i++;
 }
 const t=(limpo.match(/@[A-Za-z_][A-Za-z0-9_]*|##?[A-Za-z_][A-Za-z0-9_]*|[A-Za-z_][A-Za-z0-9_]*|[^\s]/g)||[]).map(x=>x.toUpperCase());
 if(!t.includes('@EMPRESA_CONTEXTO'))throw new Error('Mantenha o parâmetro @empresa_contexto para a empresa Decis configurada.');
 if(!t.includes('SELECT'))throw new Error('A consulta precisa retornar o estoque com SELECT.');
 const temp=(v:string|undefined)=>Boolean(v&&/^#[A-Z_][A-Z0-9_]*$/.test(v));
 for(let p=0;p<t.length;p++){
  if(['INSERT','UPDATE','DELETE','MERGE','TRUNCATE','ALTER','EXEC','EXECUTE','GRANT','REVOKE','DENY','BACKUP','RESTORE','DBCC','USE','WAITFOR','SHUTDOWN','RECONFIGURE','BULK','OPENROWSET','OPENDATASOURCE','OPENQUERY','KILL','COMMIT','ROLLBACK','BEGIN','INVOKE'].includes(t[p]))throw new Error('Use apenas consultas de leitura. Alterações no Decis e execução de comandos não são permitidas.');
  if(t[p]==='INTO'&&!temp(t[p+1]))throw new Error('SELECT INTO só é permitido em tabelas temporárias locais (#nome).');
  if(t[p]==='DROP'&&!(t[p+1]==='TABLE'&&temp(t[p+2])&&!['.',','].includes(t[p+3])))throw new Error('DROP só é permitido para uma tabela temporária local (#nome).');
  if(t[p]==='CREATE'){let x=p+1;if(t[x]==='UNIQUE')x++;if(['CLUSTERED','NONCLUSTERED'].includes(t[x]))x++;if(!(t[x]==='INDEX'&&t[x+2]==='ON'&&temp(t[x+3])&&t[x+4]==='('))throw new Error('CREATE só é permitido para índices em tabelas temporárias locais.');}
  if(t[p]==='SET'&&!(t[p+1]?.startsWith('@')||(t[p+1]==='NOCOUNT'&&['ON','OFF'].includes(t[p+2]))))throw new Error('SET só é permitido para NOCOUNT ou variáveis da consulta.');
 }
 return consulta.trim();
}
export function lerCorpoSqlEstoque(body:unknown){const d=corpo.parse(body);validarSqlEstoque(d.consulta);return d;}
export async function obterSqlEstoque(empresa:number){
 const r=(await banco.query(`SELECT c.valor,c.alterado_em,u.nome AS alterado_por FROM logistica_configuracoes c JOIN modulos m ON m.id=c.modulo_id AND m.codigo='LOGISTICA' LEFT JOIN usuarios u ON u.id=c.alterado_por_usuario_id WHERE c.empresa_id=$1 AND c.chave=$2`,[empresa,chave])).rows[0];
 return {consulta:r?.valor?.consulta||consultaConferencia,padrao:consultaConferencia,versao:r?.valor?.versao||versaoSqlPadrao,personalizada:Boolean(r?.valor?.consulta),alterado_em:r?.alterado_em||null,alterado_por:r?.alterado_por||null};
}
export async function salvarSqlEstoque(empresa:number,usuario:number,body:unknown,validacao:Record<string,unknown>){
 const d=lerCorpoSqlEstoque(body),c=await banco.connect();
 try{await c.query('BEGIN');await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[`wms:sql-estoque:${empresa}`]);
 const modulo=(await c.query("SELECT id FROM modulos WHERE codigo='LOGISTICA'")).rows[0];if(!modulo)throw new Error('Módulo Logística não encontrado.');
 const anterior=(await c.query('SELECT valor FROM logistica_configuracoes WHERE empresa_id=$1 AND modulo_id=$2 AND chave=$3 FOR UPDATE',[empresa,modulo.id,chave])).rows[0]?.valor;
 if((anterior?.versao||versaoSqlPadrao)!==d.versao)throw new Error('A consulta foi alterada por outro usuário. Recarregue antes de salvar.');
 const historico=[...(anterior?.historico||[]),{consulta:anterior?.consulta||consultaConferencia,versao:anterior?.versao||versaoSqlPadrao,substituido_em:new Date().toISOString(),usuario_id:usuario}].slice(-10);
 const valor={consulta:d.consulta,versao:randomUUID(),validacao,historico};
 await c.query(`INSERT INTO logistica_configuracoes(empresa_id,modulo_id,chave,valor,sensivel,alterado_em,alterado_por_usuario_id) VALUES($1,$2,$3,$4::jsonb,FALSE,NOW(),$5) ON CONFLICT(empresa_id,modulo_id,chave) DO UPDATE SET valor=EXCLUDED.valor,alterado_em=NOW(),alterado_por_usuario_id=EXCLUDED.alterado_por_usuario_id`,[empresa,modulo.id,chave,JSON.stringify(valor),usuario]);
 await c.query('COMMIT');return {...await obterSqlEstoque(empresa),validacao};
 }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
}
