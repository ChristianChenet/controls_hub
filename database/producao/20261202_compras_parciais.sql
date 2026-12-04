IF OBJECT_ID('dbo.CSH_EntradaComprasParcelas','U') IS NULL
BEGIN
 CREATE TABLE dbo.CSH_EntradaComprasParcelas(Empresa int NOT NULL,Filial int NOT NULL,Fornecedor int NOT NULL,Nota int NOT NULL,Serie varchar(12) NOT NULL,FilialEstoque int NOT NULL,Origem int NOT NULL,Romaneio int NOT NULL,ChaveOperacao varchar(100) NOT NULL,Usuario int NOT NULL,DataHora datetime NOT NULL,
 CONSTRAINT PK_CSH_EntradaComprasParcelas PRIMARY KEY(Empresa,ChaveOperacao),CONSTRAINT UQ_CSH_EntradaComprasParcelasRom UNIQUE(Empresa,FilialEstoque,Romaneio));
 CREATE INDEX IX_CSH_EntradaComprasParcelasNota ON dbo.CSH_EntradaComprasParcelas(Empresa,Filial,Fornecedor,Nota,Serie);
END;
IF OBJECT_ID('dbo.CSH_EntradaComprasParcelaItens','U') IS NULL
 CREATE TABLE dbo.CSH_EntradaComprasParcelaItens(Empresa int NOT NULL,ChaveOperacao varchar(100) NOT NULL,Sequencia int NOT NULL,Item int NOT NULL,Quantidade decimal(20,6) NOT NULL,Avariada bit NOT NULL,CONSTRAINT PK_CSH_EntradaComprasParcelaItens PRIMARY KEY(Empresa,ChaveOperacao,Sequencia),CONSTRAINT FK_CSH_EntradaComprasParcelaItens FOREIGN KEY(Empresa,ChaveOperacao) REFERENCES dbo.CSH_EntradaComprasParcelas(Empresa,ChaveOperacao));
