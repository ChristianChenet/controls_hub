-- CONTROL S HUB - LOGISTICA
-- DECIS: campo de vinculo da carga do Portal no MDF-e.
--
-- Execute uma vez no banco SQL Server do Decis antes de ativar a rotina
-- "MDF-e autorizado no Hub -> Decis" no n8n.

IF COL_LENGTH('dbo.VDNOTAMDFE', 'IDCARGAINT') IS NULL
BEGIN
  ALTER TABLE dbo.VDNOTAMDFE
    ADD IDCARGAINT BIGINT NULL;
END;

IF NOT EXISTS (
  SELECT 1
  FROM sys.indexes
  WHERE name = 'IX_VDNOTAMDFE_IDCARGAINT'
    AND object_id = OBJECT_ID('dbo.VDNOTAMDFE')
)
BEGIN
  CREATE INDEX IX_VDNOTAMDFE_IDCARGAINT
    ON dbo.VDNOTAMDFE (IDCARGAINT);
END;
