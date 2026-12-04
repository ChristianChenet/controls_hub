import {normalizarEanSaida,eanNumericoSaida} from './eanLeituraSaida.js';
import sql from 'mssql';
import {z} from 'zod';
import {abrirDecisIdentificacao,codigoLido,eanLegadoValido,ConflitoIdentificacao} from './identificacaoDecis.js';
import {exigirUsuarioDecis} from './usuarioDecis.js';
import {obterRegrasIdentificacao} from './configuracaoIdentificacao.js';
import {validarLeituraIdentificacao} from './validacaoLeitura.js';
import {produtosSemSerie} from './excecoesSerie.js';
type R=Record<string,any>;
const inteiro=z.number().int().positive().max(2147483647);
export const dadosLeituraRapida=z.object({codigo:codigoLido.transform(v=>v.toUpperCase()),versao:z.number().int().nonnegative(),numero_serie:codigoLido.transform(v=>v.toUpperCase()).nullable().optional(),ean:codigoLido.optional(),produto:inteiro.optional(),pedido_sequencial:inteiro.optional(),lote:inteiro.optional(),sequencia:inteiro.optional()});
export type DadosLeituraRapida=z.infer<typeof dadosLeituraRapida>;

/** Uma ida ao Decis por leitura; EAN só participa quando o operador o informou. */
export async function resolverLeituraRapida(empresa:number,usuario:number,s:R,d:DadosLeituraRapida){
 const [{regras},operador]=await Promise.all([obterRegrasIdentificacao(empresa),exigirUsuarioDecis(empresa,usuario)]);
 const eanNormalizado=d.ean?normalizarEanSaida(d.ean,regras):null;
 const a=await abrirDecisIdentificacao(empresa,{conexao_id:Number(s.conexao_id),empresa_decis:Number(s.empresa_decis)});
 try{
  const r=await a.pool.request().input('empresa',sql.Int,a.empresa).input('usuario',sql.Int,operador).input('codigo',sql.VarChar(100),d.codigo).input('serie',sql.VarChar(100),d.numero_serie??null).input('ean',sql.VarChar(100),eanNormalizado?.codigo??null).input('produto',sql.Int,d.produto??null).input('epc_possivel',sql.Bit,/^\d+$/.test(d.codigo)&&d.codigo.length===regras.epc_tamanho).query(sqlIdentificarSaidaRapida);
  const sets=r.recordsets as sql.IRecordSet<any>[],codigos=sets[0]??[],referencias=sets[1]??[],produtos=sets[2]??[];
  const iguais=(x:unknown,y:unknown)=>String(x??'').trim().toUpperCase()===String(y??'').trim().toUpperCase();
  const buscar=(codigo:string)=>{const rs=codigos.filter(c=>iguais(c.identificacao,codigo));if(rs.length>1)throw new ConflitoIdentificacao('Código duplicado no cadastro. Confira a identificação da máquina.');return rs[0];};
  const direto=buscar(d.codigo);
  const codigoDeProduto=!!direto&&eanNumericoSaida(d.codigo)&&(!direto.referencia_epc||Number(direto.tipo)!==3);
  if(direto&&![3,6].includes(Number(direto.tipo))&&!codigoDeProduto)throw new ConflitoIdentificacao('Leia a identificação individual da máquina ou procure o produto.');
  if(referencias.length>1)throw new ConflitoIdentificacao('O EPC está vinculado a mais de uma série. Confira o cadastro.');
  const tipo=codigoDeProduto?'EAN':direto?Number(direto.tipo)===3?'SERIE':'EPC':referencias.length?'EPC':/^\d+$/.test(d.codigo)&&d.codigo.length===regras.epc_tamanho?'EPC':'SERIE';
  const erro=validarLeituraIdentificacao(tipo,d.codigo,regras);if(erro)throw new Error(erro);
  const epc=tipo==='EPC'?d.codigo.toUpperCase():null;
  let serie=tipo==='SERIE'?d.codigo:referencias[0]?.identificacao??d.numero_serie??null;
  serie=serie?String(serie).trim().toUpperCase():null;
  if(tipo==='SERIE'&&d.numero_serie&&!iguais(d.numero_serie,d.codigo))throw new ConflitoIdentificacao('A série mudou durante a leitura. Bipe novamente.');
  if(referencias[0]&&d.numero_serie&&!iguais(referencias[0].identificacao,d.numero_serie))throw new ConflitoIdentificacao('A série não corresponde ao EPC informado.');
  let codigoProduto=direto?.codigo??referencias[0]?.codigo;
  const conferirProduto=(codigo:unknown)=>{if(codigoProduto&&Number(codigoProduto)!==Number(codigo))throw new ConflitoIdentificacao('As identificações pertencem a produtos diferentes. Nenhuma saída foi registrada.');codigoProduto=Number(codigo);};
  if(referencias[0])conferirProduto(referencias[0].codigo);
  if(serie){const erro=validarLeituraIdentificacao('SERIE',serie,regras);if(erro)throw new Error(erro);if(serie.length>50)throw new Error('A série deve ter até 50 caracteres.');const sr=buscar(serie);if(sr){if(Number(sr.tipo)!==3)throw new ConflitoIdentificacao('O código informado não é uma série.');conferirProduto(sr.codigo);if(epc&&sr.referencia_epc&&!iguais(sr.referencia_epc,epc))throw new ConflitoIdentificacao('Esta série está vinculada a outro EPC.');}}
  let ean=codigoDeProduto?d.codigo:'';
  let observacao='';
  if(eanNormalizado?.codigo){const er=buscar(eanNormalizado.codigo);if(er){conferirProduto(er.codigo);ean=eanNormalizado.codigo;if(Number(er.tipo)!==2)observacao='Código de produto identificado pelo cadastro existente; tipo original '+er.tipo+' preservado.';if(eanNormalizado.corrigido)observacao+=' EAN lido '+eanNormalizado.original+'; identificado como '+ean+'.';}}
  if(d.produto)conferirProduto(d.produto);
  const leitura={codigo:d.codigo,numero_serie:serie,epc,produto:codigoProduto?Number(codigoProduto):undefined,ean:ean||undefined,ean_original:d.ean,observacao:observacao.trim()};
  if(d.ean&&!eanNormalizado?.codigo&&!d.produto)return {acao:'PRODUTO',leitura,observacao:'EAN não identificado. Selecione o produto do pedido.'};
  if(!codigoProduto)return {acao:d.ean?'PRODUTO':serie?'EAN':'SERIE',leitura};
  const produto=produtos.find(p=>Number(p.codigo)===Number(codigoProduto));
  if(!produto)throw new ConflitoIdentificacao('Produto inativo ou não localizado. Confira o cadastro.');
  if(!serie&&!epc){const excecoes=await produtosSemSerie(empresa,a);if(!excecoes.has(String(codigoProduto)))return {acao:'SERIE',leitura};}
  if(!serie&&!epc)throw new Error('Leia a série ou o EPC.');
  return {acao:'IDENTIFICADO',leitura:{...leitura,produto:Number(codigoProduto),ean},produto};
 }finally{await a.pool.close();}
}

export const sqlIdentificarSaidaRapida=`SET NOCOUNT ON;SET LOCK_TIMEOUT 1500;SET DEADLOCK_PRIORITY LOW;
 IF NOT EXISTS(SELECT 1 FROM dbo.SGUSUARIO WHERE MATRICULA=@usuario) THROW 51001,'Usuário Decis não encontrado. Confira seu cadastro no Hub.',1;
 SELECT CONVERT(VARCHAR(80),ITEM) codigo,FlagTipo tipo,LTRIM(RTRIM(CODIGOBARRAS)) identificacao,NULLIF(LTRIM(RTRIM(REFERENCIA)),'') referencia_epc
 INTO #SAIDA_CODIGOS FROM dbo.CECODIGOBARRAS WHERE EMPRESA=@empresa AND CODIGOBARRAS IN(@codigo,@serie,@ean,' '+@codigo,' '+@serie,' '+@ean);
 CREATE TABLE #SAIDA_REFERENCIAS(codigo VARCHAR(80),identificacao VARCHAR(100));
 IF @epc_possivel=1 OR EXISTS(SELECT 1 FROM #SAIDA_CODIGOS WHERE tipo=6)
 INSERT INTO #SAIDA_REFERENCIAS SELECT TOP(2) CONVERT(VARCHAR(80),ITEM),LTRIM(RTRIM(CODIGOBARRAS)) FROM dbo.CECODIGOBARRAS WHERE EMPRESA=@empresa AND FlagTipo=3 AND REFERENCIA=@codigo;
 SELECT * FROM #SAIDA_CODIGOS;SELECT * FROM #SAIDA_REFERENCIAS;
 SELECT CONVERT(VARCHAR(80),ITEM) codigo,RTRIM(DESCRICAO) descricao FROM dbo.CEITEM
 WHERE EMPRESA=@empresa AND DATAINATIVACAO IS NULL AND (ITEM=@produto OR ITEM IN(SELECT CONVERT(INT,codigo) FROM #SAIDA_CODIGOS UNION SELECT CONVERT(INT,codigo) FROM #SAIDA_REFERENCIAS));
 DROP TABLE #SAIDA_CODIGOS;DROP TABLE #SAIDA_REFERENCIAS;`;
