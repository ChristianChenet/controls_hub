IF OBJECT_ID('dbo.CSH_EntradaCompras','U') IS NULL
BEGIN
 CREATE TABLE dbo.CSH_EntradaCompras (
  Empresa int NOT NULL,
  Filial int NOT NULL,
  Fornecedor int NOT NULL,
  Nota int NOT NULL,
  Serie varchar(12) NOT NULL,
  FilialEstoque int NOT NULL,
  Origem int NOT NULL,
  Romaneio int NOT NULL,
  ChaveOperacao varchar(100) NOT NULL,
  Usuario int NOT NULL,
  DataHora datetime NOT NULL,
  CONSTRAINT PK_CSH_EntradaCompras PRIMARY KEY (Empresa,Filial,Fornecedor,Nota,Serie),
  CONSTRAINT UQ_CSH_EntradaCompras_Romaneio UNIQUE (Empresa,FilialEstoque,Romaneio)
 );
END;
