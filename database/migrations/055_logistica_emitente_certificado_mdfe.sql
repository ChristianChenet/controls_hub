-- CONTROL S HUB
-- Logistica: dados completos do emitente e upload do certificado A1 para MDF-e.

BEGIN;

UPDATE logistica_configuracoes
SET valor = valor
  || '{
    "MDFE_CERTIFICADO_A1_NOME":"",
    "MDFE_CERTIFICADO_A1_BASE64":"",
    "MDFE_EMITENTE_LOGRADOURO":"",
    "MDFE_EMITENTE_NUMERO":"",
    "MDFE_EMITENTE_COMPLEMENTO":"",
    "MDFE_EMITENTE_BAIRRO":"",
    "MDFE_EMITENTE_CODIGO_MUNICIPIO":"",
    "MDFE_EMITENTE_MUNICIPIO":"",
    "MDFE_EMITENTE_UF":"",
    "MDFE_EMITENTE_CEP":"",
    "MDFE_EMITENTE_TELEFONE":""
  }'::JSONB
WHERE chave = 'LOGISTICA_GERAL';

COMMIT;
