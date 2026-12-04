-- Integration journal and per-unit control. Existing Decis tables/triggers are not altered.
IF OBJECT_ID('dbo.CSH_WmsTriagens','U') IS NULL
CREATE TABLE dbo.CSH_WmsTriagens(
 Id BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,Empresa INT NOT NULL,Chave UNIQUEIDENTIFIER NOT NULL,
 Item INT NOT NULL,EPC VARCHAR(100) NOT NULL,NumeroSerie VARCHAR(100) NULL,
 FilialDestino INT NOT NULL,LocalDestino INT NOT NULL,Usuario INT NOT NULL,
 Documento VARCHAR(10) NULL,Observacao NVARCHAR(4000) NOT NULL,Caracteristicas NVARCHAR(MAX) NOT NULL,
 Resultado NVARCHAR(MAX) NULL,CriadoEm DATETIME2 NOT NULL DEFAULT GETDATE(),
 CONSTRAINT UQ_CSH_WmsTriagens_Chave UNIQUE(Empresa,Chave));
IF OBJECT_ID('dbo.CSH_WmsUnidades','U') IS NULL
CREATE TABLE dbo.CSH_WmsUnidades(
 Empresa INT NOT NULL,EPC VARCHAR(100) NOT NULL,Item INT NOT NULL,NumeroSerie VARCHAR(100) NULL,
 Filial INT NOT NULL,LocalEstoque INT NOT NULL,UltimaOperacao UNIQUEIDENTIFIER NOT NULL,
 UsuarioAlteracao INT NOT NULL,AtualizadoEm DATETIME2 NOT NULL DEFAULT GETDATE(),
 CONSTRAINT PK_CSH_WmsUnidades PRIMARY KEY(Empresa,EPC));
IF NOT EXISTS(SELECT 1 FROM sys.indexes WHERE object_id=OBJECT_ID('dbo.CSH_WmsUnidades') AND name='IX_CSH_WmsUnidades_Saldo')
CREATE INDEX IX_CSH_WmsUnidades_Saldo ON dbo.CSH_WmsUnidades(Empresa,Filial,Item,LocalEstoque);
