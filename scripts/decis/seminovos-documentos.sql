SET NOCOUNT ON;
IF OBJECT_ID('dbo.CSH_WmsInstrucoes','U') IS NULL CREATE TABLE dbo.CSH_WmsInstrucoes(
 Empresa INT NOT NULL,TipoQuantidade INT NOT NULL,Direcao CHAR(1) NOT NULL,Instrucao INT NOT NULL,Historico INT NOT NULL,Estorno INT NOT NULL,Cancelamento INT NOT NULL,Pessoa INT NOT NULL,Usuario INT NOT NULL,CriadoEm DATETIME2 NOT NULL DEFAULT GETDATE(),PRIMARY KEY(Empresa,TipoQuantidade,Direcao));
IF OBJECT_ID('dbo.CSH_WmsDocumentos','U') IS NULL CREATE TABLE dbo.CSH_WmsDocumentos(
 Empresa INT NOT NULL,Chave UNIQUEIDENTIFIER NOT NULL,Filial INT NOT NULL,TipoQuantidade INT NOT NULL,Direcao CHAR(1) NOT NULL,Orcamento INT NOT NULL,Instrucao INT NOT NULL,DocumentoAnterior VARCHAR(10) NOT NULL,Item INT NOT NULL,EPC VARCHAR(100) NOT NULL,NumeroSerie VARCHAR(100) NULL,CriadoEm DATETIME2 NOT NULL DEFAULT GETDATE(),PRIMARY KEY(Empresa,Chave,Filial,TipoQuantidade,Direcao));
-- Two stock controls may share one source romaneio (Físico + Disponível).
DECLARE @uq SYSNAME;SELECT @uq=kc.name FROM sys.key_constraints kc WHERE kc.parent_object_id=OBJECT_ID('dbo.CSH_WmsDocumentos') AND kc.type='UQ';
IF @uq IS NOT NULL BEGIN DECLARE @ddl NVARCHAR(500)='ALTER TABLE dbo.CSH_WmsDocumentos DROP CONSTRAINT '+QUOTENAME(@uq);EXEC(@ddl);END;
IF NOT EXISTS(SELECT 1 FROM sys.indexes WHERE object_id=OBJECT_ID('dbo.CSH_WmsDocumentos') AND name='IX_CSH_WmsDocumentos_Orcamento') CREATE INDEX IX_CSH_WmsDocumentos_Orcamento ON dbo.CSH_WmsDocumentos(Empresa,Filial,Orcamento);
IF NOT EXISTS(SELECT 1 FROM dbo.SGUSUARIO WHERE MATRICULA=@usuario_contexto) THROW 51001,'Usuário Decis inválido para instalar as instruções.',1;
DECLARE @pessoaInterna INT;SELECT TOP(1) @pessoaInterna=PESSOA FROM dbo.VDORCAMENTOC WHERE EMPRESA=@empresa_contexto AND INSTRUCAO=1900 AND PESSOA IS NOT NULL ORDER BY DATA_ORCAMENTO DESC,ORCAMENTO DESC;
IF @pessoaInterna IS NULL THROW 51001,'Pessoa interna de ajuste não encontrada. Configure antes de instalar.',1;
DECLARE @bloqueio INT;SELECT TOP(1) @bloqueio=INSTRUCAO FROM dbo.VDINSTRUCAO WITH(TABLOCKX,HOLDLOCK);SELECT TOP(1) @bloqueio=HIST_QTDE FROM dbo.CEHISTQTDE WITH(TABLOCKX,HOLDLOCK);
DECLARE @tipos TABLE(n INT IDENTITY(1,1),tipo INT,direcao CHAR(1),nome VARCHAR(40));
INSERT INTO @tipos(tipo,direcao,nome) VALUES(11,'E','Hub - Entrada Semi Novos'),(11,'S','Hub - Saida Semi Novos'),(9,'S','Hub - Saida Fisico para Semi Novos'),(1,'S','Hub - Saida Disponivel para Semi Novos'),(0,'S','Hub - Saida Fisico/Disp Semi Novos');
DECLARE @n INT=1,@tipo INT,@direcao CHAR(1),@nome VARCHAR(40),@instrucao INT,@hist INT,@inversa CHAR(1),@tipoReal INT;
WHILE @n<=5 BEGIN
 SELECT @tipo=tipo,@direcao=direcao,@nome=nome FROM @tipos WHERE n=@n;SET @tipoReal=CASE WHEN @tipo=0 THEN 9 ELSE @tipo END;
 IF NOT EXISTS(SELECT 1 FROM dbo.CSH_WmsInstrucoes WHERE Empresa=@empresa_contexto AND TipoQuantidade=@tipo AND Direcao=@direcao) BEGIN
  SELECT @instrucao=ISNULL(MAX(INSTRUCAO),0)+1 FROM dbo.VDINSTRUCAO WHERE EMPRESA=@empresa_contexto;
  SELECT @hist=ISNULL(MAX(HIST_QTDE),0)+1 FROM dbo.CEHISTQTDE WHERE EMPRESA=@empresa_contexto;
  SET @inversa=CASE @direcao WHEN 'E' THEN 'S' ELSE 'E' END;
  INSERT INTO dbo.CEHISTQTDE(EMPRESA,HIST_QTDE,DESCRICAO,ENTRADA_SAIDA,TIPO_MOV_QTDE,DATA_ALTERACAO,USUARIO_ALTERACAO) VALUES(@empresa_contexto,@hist,@nome,@direcao,1,GETDATE(),@usuario_contexto),(@empresa_contexto,@hist+1,'Estorno '+@nome,@inversa,1,GETDATE(),@usuario_contexto),(@empresa_contexto,@hist+2,'Cancela '+@nome,@inversa,1,GETDATE(),@usuario_contexto);
  INSERT INTO dbo.VDINSTRUCAO(EMPRESA,INSTRUCAO,DESCRICAO,ENTRADA_SAIDA,FLAG_ESTOQUE,FLAG_ESTOQUE_FINAL,FLAG_FINANCEIRO,FLAG_FISCAL,FLAG_ESTOQUE_FINANCEIRO,FLAG_ATUALIZA_CUSTO,FLAG_ATUALIZA_CC,FLAG_PEPS,TIPO_QTDE,HIST_QTDE_MOVIMENTO,HIST_QTDE_ESTORNO,HIST_QTDE_CANCELAMENTO,DATA_ALTERACAO,USUARIO_ALTERACAO,GRUPO,FlagSituacao,FLAG_ORCAMENTO,FLAG_ORDEMSERVICO,FLAG_PEDIDOVENDA,FLAG_PEDIDOCOMPRA)
  VALUES(@empresa_contexto,@instrucao,@nome,@direcao,0,1,0,0,0,0,0,0,@tipoReal,@hist,@hist+1,@hist+2,GETDATE(),@usuario_contexto,'099.Expedição',1,0,0,0,0);
  INSERT INTO dbo.VDINSTRUCAO_MOVIMENTACAO(EMPRESA,INSTRUCAO,SEQUENCIA,TIPOQUANTIDADE,TIPOPRECO,EMPRESACOLIGADA,HISTORICO,HISTORICOESTORNO,HISTORICOCANCELAMENTO,USUARIOINCLUSAO,DATAHORAINCLUSAO) VALUES(@empresa_contexto,@instrucao,1,@tipoReal,2,0,@hist,@hist+1,@hist+2,@usuario_contexto,GETDATE());
  IF @tipo=0 INSERT INTO dbo.VDINSTRUCAO_MOVIMENTACAO(EMPRESA,INSTRUCAO,SEQUENCIA,TIPOQUANTIDADE,TIPOPRECO,EMPRESACOLIGADA,HISTORICO,HISTORICOESTORNO,HISTORICOCANCELAMENTO,USUARIOINCLUSAO,DATAHORAINCLUSAO) VALUES(@empresa_contexto,@instrucao,2,1,2,0,@hist,@hist+1,@hist+2,@usuario_contexto,GETDATE());
  INSERT INTO dbo.CSH_WmsInstrucoes(Empresa,TipoQuantidade,Direcao,Instrucao,Historico,Estorno,Cancelamento,Pessoa,Usuario) VALUES(@empresa_contexto,@tipo,@direcao,@instrucao,@hist,@hist+1,@hist+2,@pessoaInterna,@usuario_contexto);
 END;
 SET @n=@n+1;
END;
SELECT * FROM dbo.CSH_WmsInstrucoes WHERE Empresa=@empresa_contexto ORDER BY TipoQuantidade,Direcao;
