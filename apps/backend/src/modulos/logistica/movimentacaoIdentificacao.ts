import sql from 'mssql';
import {ConflitoIdentificacao} from './errosIdentificacao.js';
export type MovimentoIdentificacao={sequencia:number;codigo:string;numero_serie:string|null;epc:string|null;situacao:number;codigo_reduzido:number};
const normal=(v:unknown)=>String(v??'').trim().toUpperCase();
export function selecionarMovimentoIdentificacao(linhas:MovimentoIdentificacao[],epc:string,serie:string|null=null,codigo?:string){
 if(linhas.length>=100)throw new ConflitoIdentificacao('Há muitos registros para esta identificação no Decis. Regularize os vínculos antes de continuar.');
 const ativos=linhas.filter(l=>Number(l.situacao)===1),base=ativos.length?ativos:linhas;
 const porEpc=base.filter(l=>normal(l.epc)===normal(epc)),porSerie=serie?base.filter(l=>normal(l.numero_serie)===normal(serie)&&(!codigo||l.codigo===codigo)):[];
 if(new Set(porEpc.filter(l=>l.numero_serie).map(l=>normal(l.numero_serie))).size>1||new Set(porEpc.map(l=>l.codigo)).size>1)throw new ConflitoIdentificacao('EPC vinculado a produtos ou séries diferentes em movimentos do Decis. Confira os registros antes de continuar.');
 if(porSerie.some(l=>l.epc&&normal(l.epc)!==normal(epc)))throw new ConflitoIdentificacao('Esta série já possui outro EPC na movimentação do Decis. O vínculo existente foi preservado.');
 const e=porEpc[0],s=porSerie[0];
 if(e&&s&&e.sequencia!==s.sequencia&&Number(e.situacao)===1&&Number(s.situacao)===1&&(!e.numero_serie||!s.epc))throw new ConflitoIdentificacao('O EPC e a série estão em registros ativos diferentes no Decis. Confira a movimentação antes de completar o vínculo.');
 const escolhido=e??s;if(!escolhido)return null;
 if(codigo&&escolhido.codigo!==codigo)throw new ConflitoIdentificacao('O EPC está ligado a outro produto na movimentação do Decis.');
 if(serie&&escolhido.numero_serie&&normal(escolhido.numero_serie)!==normal(serie))throw new ConflitoIdentificacao('O EPC já possui outra série na movimentação do Decis. O vínculo existente foi preservado.');
 return escolhido;
}
function req(pool:sql.ConnectionPool|sql.Transaction){return pool instanceof sql.Transaction?new sql.Request(pool):new sql.Request(pool);}
export async function buscarMovimentoIdentificacao(pool:sql.ConnectionPool|sql.Transaction,empresa:number,epc:string,serie:string|null=null,codigo?:string){
 const r=await req(pool).input('empresa',sql.Int,empresa).input('epc',sql.VarChar(100),epc).input('serie',sql.VarChar(100),serie).input('item',sql.Int,codigo?Number(codigo):null).query(`
 SELECT TOP(100) m.Sequencia AS sequencia,CONVERT(VARCHAR(80),m.Item) AS codigo,
 NULLIF(LTRIM(RTRIM(m.NumeroSerie)),'') AS numero_serie,NULLIF(LTRIM(RTRIM(m.EPC)),'') AS epc,
 m.FlagSituacao AS situacao,m.CodigoReduzido AS codigo_reduzido
 FROM dbo.CEMovimentacaoCelula m WITH(READCOMMITTED)
 WHERE EXISTS(SELECT 1 FROM dbo.CEITEM i WHERE i.EMPRESA=@empresa AND i.ITEM=m.Item)
 AND (m.EPC=@epc OR (@serie IS NOT NULL AND m.Item=@item AND m.NumeroSerie=@serie))
 ORDER BY CASE WHEN m.FlagSituacao=1 THEN 0 ELSE 1 END,COALESCE(m.DataHoraAlteracao,m.DataHoraInclusao) DESC,m.Sequencia DESC;`);
 return selecionarMovimentoIdentificacao(r.recordset as MovimentoIdentificacao[],epc,serie,codigo);
}
export async function completarMovimentoIdentificacao(t:sql.Transaction,empresa:number,epc:string,serie:string|null,codigo:string,usuarioDecis:number){
 if(!Number.isInteger(usuarioDecis)||usuarioDecis<=0)throw new Error('Código do usuário Decis obrigatório para atualizar a movimentação.');
 const m=await buscarMovimentoIdentificacao(t,empresa,epc,serie,codigo);if(!m)return {encontrado:false,atualizado:false,sequencia:null};
 if(!serie&&m.numero_serie)throw new ConflitoIdentificacao('Este EPC já possui série na movimentação do Decis. Utilize a série vinculada em vez de declarar produto sem série.');
 if((!serie||m.numero_serie)&&m.epc)return {encontrado:true,atualizado:false,sequencia:m.sequencia};
 const r=await new sql.Request(t).input('sequencia',sql.Int,m.sequencia).input('situacao',sql.Int,m.situacao).input('item',sql.Int,Number(codigo)).input('epc',sql.VarChar(100),epc).input('serie',sql.VarChar(100),serie).input('usuario',sql.Int,usuarioDecis).query(`
 UPDATE dbo.CEMovimentacaoCelula WITH(UPDLOCK,HOLDLOCK)
 SET EPC=COALESCE(NULLIF(LTRIM(RTRIM(EPC)),''),@epc),NumeroSerie=COALESCE(NULLIF(LTRIM(RTRIM(NumeroSerie)),''),@serie),UsuarioAlteracao=@usuario,DataHoraAlteracao=GETDATE()
 WHERE Sequencia=@sequencia AND Item=@item
 AND (FlagSituacao=@situacao OR (FlagSituacao IS NULL AND @situacao IS NULL))
 AND (NULLIF(LTRIM(RTRIM(EPC)),'') IS NULL OR EPC=@epc)
 AND (@serie IS NULL OR NULLIF(LTRIM(RTRIM(NumeroSerie)),'') IS NULL OR NumeroSerie=@serie)
 AND (NULLIF(LTRIM(RTRIM(EPC)),'') IS NULL OR (@serie IS NOT NULL AND NULLIF(LTRIM(RTRIM(NumeroSerie)),'') IS NULL));`);
 if(r.rowsAffected[0]!==1)throw new ConflitoIdentificacao('A movimentação do Decis mudou durante a leitura. Consulte o EPC novamente.');
 return {encontrado:true,atualizado:true,sequencia:m.sequencia};
}
