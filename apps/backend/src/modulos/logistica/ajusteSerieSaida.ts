import sql from 'mssql';
type AjusteSerie={empresa:number;filial:number;produto:number;serie:string|null;quantidade:number;direcao:'E'|'S';usuario:number;observacao:string};
/** Ajuste não fiscal e não financeiro, na mesma transação da conferência. */
export async function registrarAjusteSerieSaida(t:sql.Transaction,d:AjusteSerie){
 const r=await new sql.Request(t).input('empresa',sql.Int,d.empresa).input('filial',sql.Int,d.filial).input('item',sql.Int,d.produto).input('serie',sql.VarChar(50),d.serie).input('q',sql.Decimal(28,6),d.quantidade).input('direcao',sql.Char(1),d.direcao).input('usuario',sql.Int,d.usuario).input('obs',sql.VarChar(2000),d.observacao.slice(0,2000)).query(`
 SET NOCOUNT ON;SET XACT_ABORT ON;SET LOCK_TIMEOUT 10000;
 DECLARE @instrucao INT,@hist INT,@pessoa INT,@numero INT,@numeracao INT,@dia DATETIME=CONVERT(DATE,GETDATE()),@agora DATETIME=GETDATE(),@sinal INT=CASE WHEN @direcao='E' THEN 1 ELSE -1 END;
 SELECT @instrucao=C.Instrucao,@hist=C.Historico,@pessoa=C.Pessoa FROM dbo.CSH_WmsInstrucoes C
 JOIN dbo.VDINSTRUCAO I ON I.EMPRESA=C.Empresa AND I.INSTRUCAO=C.Instrucao AND I.ENTRADA_SAIDA=C.Direcao
 WHERE C.Empresa=@empresa AND C.TipoQuantidade=0 AND C.Direcao=@direcao AND ISNULL(I.FLAG_FISCAL,0)=0 AND ISNULL(I.FLAG_FINANCEIRO,0)=0 AND ISNULL(I.FLAG_ESTOQUE_FINANCEIRO,0)=0 AND ISNULL(I.FLAG_ATUALIZA_CUSTO,0)=0;
 IF @instrucao IS NULL OR (SELECT COUNT(*) FROM dbo.VDINSTRUCAO_MOVIMENTACAO WHERE EMPRESA=@empresa AND INSTRUCAO=@instrucao)<>2
 OR (SELECT COUNT(*) FROM dbo.VDINSTRUCAO_MOVIMENTACAO M JOIN dbo.CEHISTQTDE H ON H.EMPRESA=M.EMPRESA AND H.HIST_QTDE=M.HISTORICO WHERE M.EMPRESA=@empresa AND M.INSTRUCAO=@instrucao AND M.TIPOQUANTIDADE IN(1,9) AND M.HISTORICO=@hist AND H.ENTRADA_SAIDA=@direcao)<>2
 THROW 51001,'Configure as instruções internas de entrada/saída de estoque físico e disponível antes da regularização.',1;
 IF NOT EXISTS(SELECT 1 FROM dbo.CEESTOQUE WHERE EMPRESA=@empresa AND FILIAL=@filial AND ITEM=@item) THROW 51001,'Produto sem cadastro de estoque na filial de regularização. Nenhuma saída foi realizada.',1;
 IF @q<=0 OR @q>1 THROW 51001,'Quantidade da unidade inválida para regularização.',1;
 IF @direcao='S' AND EXISTS(SELECT 1 FROM(SELECT 9 tipo) T OUTER APPLY(SELECT TOP(1) M.QTDE_SALDO FROM dbo.CEMOVQTDE M WITH(UPDLOCK,HOLDLOCK) WHERE M.EMPRESA=@empresa AND M.FILIAL=@filial AND M.ITEM=@item AND M.TIPO_QTDE=T.tipo AND M.DATA<=@dia ORDER BY M.DATA DESC,M.SEQUENCIA DESC) S WHERE ISNULL(S.QTDE_SALDO,0)+0.000001<@q) THROW 51001,'O estoque genérico mudou durante a conferência. A operação foi revertida.',1;
 IF NOT EXISTS(SELECT 1 FROM dbo.CGPESSOA WHERE EMPRESA=@empresa AND PESSOA=@pessoa) THROW 51001,'Pessoa interna da regularização não configurada.',1;
 SET @numeracao=CASE WHEN EXISTS(SELECT 1 FROM dbo.SGPARAMETRO WHERE EMPRESA=@empresa AND FILIAL=@filial AND PARAMETRO=3 AND LEN(LTRIM(RTRIM(VALOR))) BETWEEN 1 AND 9 AND LTRIM(RTRIM(VALOR)) NOT LIKE '%[^0-9]%') THEN @filial ELSE 1 END;
 IF EXISTS(SELECT 1 FROM dbo.SGPARAMETRO WHERE EMPRESA=@empresa AND FILIAL=@numeracao AND PARAMETRO=2024 AND VALOR='S') THROW 51001,'Numeração de romaneio por instrução exige configuração específica.',1;
 SELECT @numero=CASE WHEN LEN(LTRIM(RTRIM(VALOR))) BETWEEN 1 AND 9 AND LTRIM(RTRIM(VALOR)) NOT LIKE '%[^0-9]%' THEN CONVERT(INT,VALOR) END FROM dbo.SGPARAMETRO WITH(UPDLOCK,HOLDLOCK) WHERE EMPRESA=@empresa AND FILIAL=@numeracao AND PARAMETRO=3;
 IF @numero IS NULL OR @numero<=0 THROW 51001,'Numeração de romaneio indisponível.',1;
 WHILE EXISTS(SELECT 1 FROM dbo.VDORCAMENTOC WITH(UPDLOCK,HOLDLOCK) WHERE EMPRESA=@empresa AND FILIAL=@filial AND ORCAMENTO=@numero) SET @numero=@numero+1;
 IF @numero>=2147483646 THROW 51001,'Limite da numeração de romaneio atingido.',1;
 INSERT INTO dbo.VDORCAMENTOC(EMPRESA,FILIAL,ORCAMENTO,DATA_ORCAMENTO,DATA_ESTOQUE,INSTRUCAO,PESSOA,STATUS_ESTOQUE,SITUACAO,FilialEstoque,DataHoraInclusao,UsuarioInclusao,DATA_ALTERACAO,USUARIO_ALTERACAO,FLAG_BLOQUEADO,VALOR_TOTAL,PERC_DESCONTO,VALOR_DESCONTO,VALOR_DESCONTO_ITEM,VALOR_BASE_DESCONTO,VALOR_DESC_TOTAL,VALOR_DESCONTO_SERVICO,NOSEQUENCIAL,Revisao)
 VALUES(@empresa,@filial,@numero,@dia,@dia,@instrucao,@pessoa,'E','E',@filial,@agora,@usuario,@agora,@usuario,0,0,0,0,0,0,0,0,1,1);
 INSERT INTO dbo.VDORCAMENTOI(EMPRESA,FILIAL,ORCAMENTO,ITEM,SEQUENCIA,QUANTIDADE,NO_SERIE,DATA_ALTERACAO,USUARIO_ALTERACAO,PRECO_UNITARIO,PERC_DESCONTO,VALOR_DESCONTO,VALOR_DESC_TOTAL,PERC_DESC_TOTAL,unidade,Descricao)
 SELECT @empresa,@filial,@numero,ITEM,1,@q,@serie,@agora,@usuario,0,0,0,0,0,UNIDADE,LEFT(DESCRICAO,250) FROM dbo.CEITEM WHERE EMPRESA=@empresa AND ITEM=@item;
 IF @serie IS NOT NULL INSERT INTO dbo.VDOrcamentoINumeroSerie(Empresa,Filial,Orcamento,Item,Sequencia,SequenciaNumeroSerie,NumeroSerie,Quantidade,QuantidadeMovimentada,UsuarioInclusao,DataHoraInclusao) VALUES(@empresa,@filial,@numero,@item,1,1,@serie,@q,@q,@usuario,@agora);
 INSERT INTO dbo.VDORCAMENTOOBS(EMPRESA,FILIAL,ORCAMENTO,DATA_ALTERACAO,USUARIO_ALTERACAO,OBSERVACAO,Comentario) VALUES(@empresa,@filial,@numero,@agora,@usuario,@obs,@obs);
 DECLARE @tipo INT=1,@seq INT,@saldo FLOAT,@antes FLOAT,@depois FLOAT;
 WHILE @tipo<=9 BEGIN
 SELECT @seq=ISNULL(MAX(SEQUENCIA),0)+1 FROM dbo.CEMOVQTDE WITH(UPDLOCK,HOLDLOCK) WHERE EMPRESA=@empresa AND FILIAL=@filial AND ITEM=@item AND TIPO_QTDE=@tipo AND DATA=@dia;
 SET @saldo=ISNULL((SELECT TOP 1 QTDE_SALDO FROM dbo.CEMOVQTDE WHERE EMPRESA=@empresa AND FILIAL=@filial AND ITEM=@item AND TIPO_QTDE=@tipo AND DATA<=@dia ORDER BY DATA DESC,SEQUENCIA DESC),0);
 SET @antes=ISNULL(dbo.BUSCASALDO(@empresa,@filial,@item,@tipo,@agora),0);
 INSERT INTO dbo.CEMOVQTDE(EMPRESA,FILIAL,ITEM,TIPO_QTDE,DATA,SEQUENCIA,HIST_QTDE,QTDE_MOVIMENTO,QTDE_SALDO,DATA_ALTERACAO,USUARIO_ALTERACAO,DOCUMENTO) VALUES(@empresa,@filial,@item,@tipo,@dia,@seq,@hist,@q,@saldo+@sinal*@q,@agora,@usuario,CONVERT(VARCHAR(10),@numero));
 SET @depois=ISNULL(dbo.BUSCASALDO(@empresa,@filial,@item,@tipo,@agora),0);
 IF ABS(@depois-@antes-@sinal*@q)>0.000001 THROW 51001,'Saldo divergente após regularização. A operação foi revertida.',1;
 SET @tipo=@tipo+8;END;
 UPDATE dbo.SGPARAMETRO SET VALOR=CONVERT(VARCHAR(20),@numero+1),DATAHORAALTERACAO=@agora,USUARIOALTERACAO=@usuario WHERE EMPRESA=@empresa AND FILIAL=@numeracao AND PARAMETRO=3;
 SELECT @numero romaneio,@filial filial,@instrucao instrucao,@direcao direcao,@q quantidade,@serie numero_serie;
 `);
 if(!r.recordset[0])throw new Error('O Decis não confirmou o ajuste da série.');return r.recordset[0];
}
