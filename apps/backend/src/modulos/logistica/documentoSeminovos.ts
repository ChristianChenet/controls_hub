import sql from 'mssql';
import type {MovimentoSeminovos} from './estoqueSeminovosDecis.js';
import {ConflitoIdentificacao} from './identificacaoDecis.js';
type Retorno=Record<string,any>;
/** Associates the already posted rows with native serialized documents in the SAME transaction.
 * No stock row is inserted here. This also repairs legacy HS documents without another entry. */
export async function documentarSeminovos(t:sql.Transaction,d:MovimentoSeminovos,r:Retorno):Promise<Retorno>{
 if(r.vinculo_documental)return r;
 const movimentos:Array<Retorno>=r.movimentos??[];
 if(!movimentos.length)return {...r,vinculo_documental:true,documentos:[]};
 const documentos:Retorno[]=[];
 const documentoAnterior=String(r.documento_integracao??r.documento);
 const usados=new Set<Retorno>();
 for(const inicial of movimentos){
  if(usados.has(inicial))continue;const par=[1,9].includes(Number(inicial.tipo))?movimentos.find(x=>!usados.has(x)&&x!==inicial&&Math.sign(Number(x.delta))===Math.sign(Number(inicial.delta))&&Number(x.filial)===Number(inicial.filial)&&Number(x.tipo)===([1,9].find(n=>n!==Number(inicial.tipo)))):undefined;
  const grupo=par?[inicial,par]:[inicial],composto=grupo.length===2,m=grupo.find(x=>Number(x.tipo)===9)??inicial;grupo.forEach(x=>usados.add(x));
  const quantidade=Math.abs(Number(m.delta));
  if(![0.5,1].includes(quantidade)||grupo.some(x=>Math.abs(Number(x.delta))!==quantidade)||!Number.isInteger(Number(m.filial))||![1,9,11].includes(Number(m.tipo)))throw new ConflitoIdentificacao('Movimento fora do escopo Físico/Disponível/Semi Novos. Revise a unidade antes de gerar o romaneio.');
  const direcao=Number(m.delta)>0?'E':'S',identidade=d.serie??d.epc;
  const resposta=await new sql.Request(t).input('empresa',sql.Int,d.empresa).input('chave',sql.UniqueIdentifier,d.chave).input('filial',sql.Int,Number(m.filial)).input('tipo',sql.Int,Number(m.tipo)).input('composto',sql.Bit,composto).input('direcao',sql.Char(1),direcao).input('quantidade',sql.Decimal(28,6),quantidade).input('item',sql.Int,Number(d.produto)).input('serie',sql.VarChar(100),d.serie).input('identidade',sql.VarChar(100),identidade).input('epc',sql.VarChar(100),d.epc).input('anterior',sql.VarChar(10),documentoAnterior).input('usuario',sql.Int,d.usuario).input('observacao',sql.NVarChar(4000),d.observacao.replace(/\u0000/g,''))
  .query(`SET NOCOUNT ON;SET LOCK_TIMEOUT 10000;
   IF OBJECT_ID('dbo.CSH_WmsInstrucoes','U') IS NULL OR OBJECT_ID('dbo.CSH_WmsDocumentos','U') IS NULL THROW 51001,'Instale as instruções exclusivas de Semi Novos antes de apontar.',1;
   DECLARE @instrucao INT,@historico INT,@numero INT,@proximo INT,@maximo INT,@filialNumeracao INT,@pessoa INT,@dia DATETIME=CONVERT(DATE,GETDATE()),@agora DATETIME=GETDATE(),@saldoAntes FLOAT,@tipo2 INT=CASE WHEN @composto=1 THEN 1 ELSE @tipo END,@numeroMovimentos INT=CASE WHEN @composto=1 THEN 2 ELSE 1 END;
   SELECT @instrucao=c.Instrucao,@historico=c.Historico,@pessoa=c.Pessoa FROM dbo.CSH_WmsInstrucoes c JOIN dbo.VDINSTRUCAO i ON i.EMPRESA=c.Empresa AND i.INSTRUCAO=c.Instrucao JOIN dbo.VDINSTRUCAO_MOVIMENTACAO v ON v.EMPRESA=i.EMPRESA AND v.INSTRUCAO=i.INSTRUCAO AND v.TIPOQUANTIDADE=@tipo AND v.HISTORICO=c.Historico JOIN dbo.CEHISTQTDE h ON h.EMPRESA=c.Empresa AND h.HIST_QTDE=c.Historico AND h.ENTRADA_SAIDA=c.Direcao
   WHERE c.Empresa=@empresa AND c.TipoQuantidade=CASE WHEN @composto=1 THEN 0 ELSE @tipo END AND c.Direcao=@direcao AND i.ENTRADA_SAIDA=@direcao AND ISNULL(i.FLAG_FISCAL,0)=0 AND ISNULL(i.FLAG_FINANCEIRO,0)=0 AND ISNULL(i.FLAG_ESTOQUE_FINANCEIRO,0)=0;
   IF @instrucao IS NULL OR (SELECT COUNT(*) FROM dbo.VDINSTRUCAO_MOVIMENTACAO WHERE EMPRESA=@empresa AND INSTRUCAO=@instrucao)<>@numeroMovimentos OR EXISTS(SELECT 1 FROM dbo.VDINSTRUCAO_MOVIMENTACAO WHERE EMPRESA=@empresa AND INSTRUCAO=@instrucao AND (TIPOQUANTIDADE NOT IN(@tipo,@tipo2) OR HISTORICO<>@historico)) THROW 51001,'A instrução exclusiva de Semi Novos foi alterada ou está incompleta. Nenhum lançamento será efetivado.',1;
   SELECT @numero=Orcamento FROM dbo.CSH_WmsDocumentos WITH(UPDLOCK,HOLDLOCK) WHERE Empresa=@empresa AND Chave=@chave AND Filial=@filial AND TipoQuantidade=@tipo AND Direcao=@direcao;
   IF @numero IS NULL BEGIN
    IF (SELECT COUNT(*) FROM dbo.CEMOVQTDE WHERE EMPRESA=@empresa AND FILIAL=@filial AND ITEM=@item AND TIPO_QTDE IN(@tipo,@tipo2) AND DOCUMENTO=@anterior)<>@numeroMovimentos THROW 51001,'Movimentação original não confere. Regularização interrompida para evitar duplicidade.',1;
    IF @numeroMovimentos<>(SELECT COUNT(*) FROM dbo.CEMOVQTDE m JOIN dbo.CEHISTQTDE h ON h.EMPRESA=m.EMPRESA AND h.HIST_QTDE=m.HIST_QTDE WHERE m.EMPRESA=@empresa AND m.FILIAL=@filial AND m.ITEM=@item AND m.TIPO_QTDE IN(@tipo,@tipo2) AND m.DOCUMENTO=@anterior AND m.QTDE_MOVIMENTO=@quantidade AND h.ENTRADA_SAIDA=@direcao) THROW 51001,'Quantidade ou direção da movimentação original divergente.',1;
    SELECT @dia=DATA FROM dbo.CEMOVQTDE WHERE EMPRESA=@empresa AND FILIAL=@filial AND ITEM=@item AND TIPO_QTDE IN(@tipo,@tipo2) AND DOCUMENTO=@anterior;
    SELECT @saldoAntes=ISNULL(SUM(QTDE_SALDO),0) FROM dbo.CEMOVQTDEITEM WHERE EMPRESA=@empresa AND FILIAL=@filial AND ITEM=@item AND TIPO_QTDE IN(@tipo,@tipo2);
    SET @filialNumeracao=CASE WHEN EXISTS(SELECT 1 FROM dbo.SGPARAMETRO WHERE EMPRESA=@empresa AND FILIAL=@filial AND PARAMETRO=3 AND CASE WHEN LEN(LTRIM(RTRIM(VALOR))) BETWEEN 1 AND 9 AND LTRIM(RTRIM(VALOR)) NOT LIKE '%[^0-9]%' THEN CONVERT(INT,VALOR) ELSE NULL END>0) THEN @filial ELSE 1 END;
    IF EXISTS(SELECT 1 FROM dbo.SGPARAMETRO WHERE EMPRESA=@empresa AND FILIAL=@filialNumeracao AND PARAMETRO=2024 AND VALOR='S') THROW 51001,'Numeração de romaneio por instrução exige configuração específica. Operação revertida.',1;
    SELECT @proximo=CASE WHEN LEN(LTRIM(RTRIM(VALOR))) BETWEEN 1 AND 9 AND LTRIM(RTRIM(VALOR)) NOT LIKE '%[^0-9]%' THEN CONVERT(INT,VALOR) ELSE NULL END FROM dbo.SGPARAMETRO WITH(UPDLOCK,HOLDLOCK) WHERE EMPRESA=@empresa AND FILIAL=@filialNumeracao AND PARAMETRO=3;
    IF @proximo IS NULL THROW 51001,'Parâmetro de numeração de romaneio não configurado no Decis.',1;
    SET @numero=@proximo;
    WHILE EXISTS(SELECT 1 FROM dbo.VDORCAMENTOC WITH(UPDLOCK,HOLDLOCK) WHERE EMPRESA=@empresa AND FILIAL=@filial AND ORCAMENTO=@numero) SET @numero=@numero+1;
    IF @numero>=2147483646 THROW 51001,'Limite de numeração de romaneio atingido.',1;
    IF NOT EXISTS(SELECT 1 FROM dbo.CGPESSOA WHERE EMPRESA=@empresa AND PESSOA=@pessoa) THROW 51001,'Pessoa interna do ajuste não foi encontrada no Decis.',1;
    IF @pessoa IS NULL THROW 51001,'Pessoa interna de ajuste de estoque não configurada no Decis.',1;
    INSERT INTO dbo.VDORCAMENTOC(EMPRESA,FILIAL,ORCAMENTO,DATA_ORCAMENTO,DATA_ESTOQUE,INSTRUCAO,PESSOA,STATUS_ESTOQUE,SITUACAO,FilialEstoque,DataHoraInclusao,UsuarioInclusao,DATA_ALTERACAO,USUARIO_ALTERACAO,FLAG_BLOQUEADO,VALOR_TOTAL,PERC_DESCONTO,VALOR_DESCONTO,VALOR_DESCONTO_ITEM,VALOR_BASE_DESCONTO,VALOR_DESC_TOTAL,VALOR_DESCONTO_SERVICO,NOSEQUENCIAL,DOCTO_INTEGRACAO,Revisao)
    VALUES(@empresa,@filial,@numero,@dia,@dia,@instrucao,@pessoa,'E','E',@filial,@agora,@usuario,@agora,@usuario,0,0,0,0,0,0,0,0,1,NULL,1);
    INSERT INTO dbo.VDORCAMENTOI(EMPRESA,FILIAL,ORCAMENTO,ITEM,SEQUENCIA,QUANTIDADE,TIPO_QTDE,NO_SERIE,DATA_ALTERACAO,USUARIO_ALTERACAO,PRECO_UNITARIO,TIPO_PRECO,PERC_DESCONTO,VALOR_DESCONTO,VALOR_DESC_TOTAL,PERC_DESC_TOTAL,unidade,Descricao)
    SELECT @empresa,@filial,@numero,ITEM,1,@quantidade,@tipo,@identidade,@agora,@usuario,0,2,0,0,0,0,UNIDADE,LEFT(DESCRICAO,250) FROM dbo.CEITEM WHERE EMPRESA=@empresa AND ITEM=@item;
    IF LEN(@identidade)<=50 INSERT INTO dbo.VDOrcamentoINumeroSerie(Empresa,Filial,Orcamento,Item,Sequencia,SequenciaNumeroSerie,NumeroSerie,Quantidade,QuantidadeMovimentada,UsuarioInclusao,DataHoraInclusao) VALUES(@empresa,@filial,@numero,@item,1,1,@identidade,@quantidade,@quantidade,@usuario,@agora);
    INSERT INTO dbo.VDORCAMENTOOBS(EMPRESA,FILIAL,ORCAMENTO,DATA_ALTERACAO,USUARIO_ALTERACAO,OBSERVACAO,Comentario) VALUES(@empresa,@filial,@numero,@agora,@usuario,@observacao,N'Control S Hub | EPC '+@epc+N' | Série '+COALESCE(@serie,N'Sem série')+N' | Operação '+CONVERT(NVARCHAR(36),@chave));
    UPDATE dbo.CEMOVQTDE SET DOCUMENTO=CONVERT(VARCHAR(10),@numero),HIST_QTDE=@historico WHERE EMPRESA=@empresa AND FILIAL=@filial AND ITEM=@item AND TIPO_QTDE IN(@tipo,@tipo2) AND DOCUMENTO=@anterior;
    IF @@ROWCOUNT<>@numeroMovimentos THROW 51001,'Não foi possível vincular a movimentação ao romaneio.',1;
    IF ABS(ISNULL((SELECT SUM(QTDE_SALDO) FROM dbo.CEMOVQTDEITEM WHERE EMPRESA=@empresa AND FILIAL=@filial AND ITEM=@item AND TIPO_QTDE IN(@tipo,@tipo2)),0)-ISNULL(@saldoAntes,0))>0.000001 THROW 51001,'Saldo alterado durante a vinculação documental. Operação revertida.',1;
    UPDATE dbo.SGPARAMETRO SET VALOR=CONVERT(VARCHAR(20),@numero+1),DATAHORAALTERACAO=@agora,USUARIOALTERACAO=@usuario WHERE EMPRESA=@empresa AND FILIAL=@filialNumeracao AND PARAMETRO=3;
    INSERT INTO dbo.CSH_WmsDocumentos(Empresa,Chave,Filial,TipoQuantidade,Direcao,Orcamento,Instrucao,DocumentoAnterior,Item,EPC,NumeroSerie) SELECT @empresa,@chave,@filial,v.tipo,@direcao,@numero,@instrucao,@anterior,@item,@epc,@serie FROM (SELECT @tipo tipo UNION SELECT @tipo2) v;
   END;
   IF NOT EXISTS(SELECT 1 FROM dbo.VDORCAMENTOC c JOIN dbo.VDORCAMENTOI i ON i.EMPRESA=c.EMPRESA AND i.FILIAL=c.FILIAL AND i.ORCAMENTO=c.ORCAMENTO WHERE c.EMPRESA=@empresa AND c.FILIAL=@filial AND c.ORCAMENTO=@numero AND c.INSTRUCAO=@instrucao AND c.SITUACAO='E' AND i.ITEM=@item AND i.NO_SERIE=@identidade AND i.QUANTIDADE=@quantidade) THROW 51001,'Romaneio vinculado foi alterado no Decis. Revise a unidade.',1;
   SELECT @numero AS numero,@filial AS filial,@tipo AS estoque,@direcao AS direcao,@instrucao AS instrucao,CASE WHEN @composto=1 THEN '1,9' ELSE CONVERT(VARCHAR(20),@tipo) END estoques;`);
  const doc=resposta.recordset[0];documentos.push(doc);grupo.forEach(x=>{x.documento=String(doc.numero);x.instrucao=doc.instrucao;});
 }
 const entrada=documentos.find(doc=>doc.direcao==='E')??documentos[0];
 const retorno={...r,documento_integracao:documentoAnterior,documento:String(entrada.numero),documentos,vinculo_documental:true,movimentos};
 await new sql.Request(t).input('empresa',sql.Int,d.empresa).input('chave',sql.UniqueIdentifier,d.chave).input('documento',sql.VarChar(10),retorno.documento).input('resultado',sql.NVarChar(sql.MAX),JSON.stringify(retorno)).query('UPDATE dbo.CSH_WmsTriagens SET Documento=@documento,Resultado=@resultado WHERE Empresa=@empresa AND Chave=@chave');
 return retorno;
}
