SET NOCOUNT ON;
IF NOT EXISTS(SELECT 1 FROM dbo.SGUSUARIO WHERE MATRICULA=@usuario_contexto)
 THROW 51001,'Usuário Decis inválido para configurar o retorno de Semi Novos.',1;
DECLARE @bloqueio INT;
SELECT TOP(1) @bloqueio=INSTRUCAO FROM dbo.VDINSTRUCAO WITH(TABLOCKX,HOLDLOCK);
SELECT TOP(1) @bloqueio=HIST_QTDE FROM dbo.CEHISTQTDE WITH(TABLOCKX,HOLDLOCK);
IF NOT EXISTS(SELECT 1 FROM dbo.CSH_WmsInstrucoes WHERE Empresa=@empresa_contexto AND TipoQuantidade=0 AND Direcao='E')
BEGIN
 DECLARE @instrucao INT,@hist INT,@pessoa INT,@nome VARCHAR(40)='Hub - Retorno de Semi Novos';
 SELECT @pessoa=Pessoa FROM dbo.CSH_WmsInstrucoes WHERE Empresa=@empresa_contexto AND TipoQuantidade=0 AND Direcao='S';
 IF @pessoa IS NULL THROW 51001,'A pessoa interna de ajuste não foi localizada.',1;
 SELECT @instrucao=ISNULL(MAX(INSTRUCAO),0)+1 FROM dbo.VDINSTRUCAO WHERE EMPRESA=@empresa_contexto;
 SELECT @hist=ISNULL(MAX(HIST_QTDE),0)+1 FROM dbo.CEHISTQTDE WHERE EMPRESA=@empresa_contexto;
 INSERT INTO dbo.CEHISTQTDE(EMPRESA,HIST_QTDE,DESCRICAO,ENTRADA_SAIDA,TIPO_MOV_QTDE,DATA_ALTERACAO,USUARIO_ALTERACAO)
 VALUES(@empresa_contexto,@hist,@nome,'E',1,GETDATE(),@usuario_contexto),
       (@empresa_contexto,@hist+1,'Estorno '+@nome,'S',1,GETDATE(),@usuario_contexto),
       (@empresa_contexto,@hist+2,'Cancela '+@nome,'S',1,GETDATE(),@usuario_contexto);
 INSERT INTO dbo.VDINSTRUCAO(EMPRESA,INSTRUCAO,DESCRICAO,ENTRADA_SAIDA,FLAG_ESTOQUE,FLAG_ESTOQUE_FINAL,FLAG_FINANCEIRO,FLAG_FISCAL,FLAG_ESTOQUE_FINANCEIRO,FLAG_ATUALIZA_CUSTO,FLAG_ATUALIZA_CC,FLAG_PEPS,TIPO_QTDE,HIST_QTDE_MOVIMENTO,HIST_QTDE_ESTORNO,HIST_QTDE_CANCELAMENTO,DATA_ALTERACAO,USUARIO_ALTERACAO,GRUPO,FlagSituacao,FLAG_ORCAMENTO,FLAG_ORDEMSERVICO,FLAG_PEDIDOVENDA,FLAG_PEDIDOCOMPRA)
 VALUES(@empresa_contexto,@instrucao,@nome,'E',0,1,0,0,0,0,0,0,9,@hist,@hist+1,@hist+2,GETDATE(),@usuario_contexto,'099.Expedição',1,0,0,0,0);
 INSERT INTO dbo.VDINSTRUCAO_MOVIMENTACAO(EMPRESA,INSTRUCAO,SEQUENCIA,TIPOQUANTIDADE,TIPOPRECO,EMPRESACOLIGADA,HISTORICO,HISTORICOESTORNO,HISTORICOCANCELAMENTO,USUARIOINCLUSAO,DATAHORAINCLUSAO)
 VALUES(@empresa_contexto,@instrucao,1,9,2,0,@hist,@hist+1,@hist+2,@usuario_contexto,GETDATE()),
       (@empresa_contexto,@instrucao,2,1,2,0,@hist,@hist+1,@hist+2,@usuario_contexto,GETDATE());
 INSERT INTO dbo.CSH_WmsInstrucoes(Empresa,TipoQuantidade,Direcao,Instrucao,Historico,Estorno,Cancelamento,Pessoa,Usuario)
 VALUES(@empresa_contexto,0,'E',@instrucao,@hist,@hist+1,@hist+2,@pessoa,@usuario_contexto);
END;
SELECT Instrucao,Historico FROM dbo.CSH_WmsInstrucoes WHERE Empresa=@empresa_contexto AND TipoQuantidade=0 AND Direcao='E';
