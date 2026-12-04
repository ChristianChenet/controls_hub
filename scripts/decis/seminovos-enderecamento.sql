IF COL_LENGTH('dbo.CSH_WmsUnidades','Barracao') IS NULL ALTER TABLE dbo.CSH_WmsUnidades ADD Barracao VARCHAR(30) NULL;
IF COL_LENGTH('dbo.CSH_WmsUnidades','Localizacao') IS NULL ALTER TABLE dbo.CSH_WmsUnidades ADD Localizacao VARCHAR(180) NULL;
IF COL_LENGTH('dbo.CSH_WmsTriagens','Barracao') IS NULL ALTER TABLE dbo.CSH_WmsTriagens ADD Barracao VARCHAR(30) NULL;
IF COL_LENGTH('dbo.CSH_WmsTriagens','Localizacao') IS NULL ALTER TABLE dbo.CSH_WmsTriagens ADD Localizacao VARCHAR(180) NULL;
