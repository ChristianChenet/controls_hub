-- CONTROL S HUB - LOGISTICA
-- Integracao banco x banco ERP/DECIS -> Control S Hub.
--
-- Ordem deste documento:
-- 1. Consultas que devem rodar no banco do ERP, sempre retornando os aliases certos.
-- 2. Inserts/upserts que devem rodar no banco do Control S Hub usando os mesmos aliases.
--
-- Observacao:
-- Troque apenas os nomes das tabelas/colunas de origem do ERP nas consultas SELECT.
-- Mantenha os aliases em CAIXA_ALTA, pois os INSERTs abaixo esperam estes nomes.

-- ============================================================
-- VALIDACAO DECIS - CONFERIR CAMPOS REAIS DAS TABELAS MDF-E
-- Rode no SQL Server do Decis quando precisar conferir se o ambiente
-- possui campos obrigatorios diferentes do exemplo enviado.
-- ============================================================

SELECT
  TABLE_NAME,
  COLUMN_NAME,
  ORDINAL_POSITION,
  DATA_TYPE,
  CHARACTER_MAXIMUM_LENGTH,
  NUMERIC_PRECISION,
  NUMERIC_SCALE,
  IS_NULLABLE
FROM INFORMATION_SCHEMA.COLUMNS
WHERE TABLE_NAME IN (
  'VDNOTAC',
  'VDNOTAELETRONICA',
  'VDNotaMDFe',
  'VDNotaMDFeCarregamento',
  'VDNotaMDFeDescarregamento',
  'VDNotaMDFePercurso',
  'VDNotaMDFeDocumento',
  'VDNotaMDFeCondutor',
  'VDNotaMDFeAverbacaoSeguro'
)
ORDER BY
  TABLE_NAME,
  ORDINAL_POSITION;

-- ============================================================
-- CONSULTA 1 - NOTAS FISCAIS DO ERP
-- Destino no HUB: public.logistica_notas_fiscais
-- Chave no HUB: EMPRESA_ID + LOJA_EMITENTE + SERIE + NUMERO
-- Obrigatorios para operar: EMPRESA_ID, LOJA_EMITENTE, SERIE, NUMERO.
-- Obrigatorios para MDF-e automatico: CHAVE_ACESSO, DATA_EMISSAO,
-- UF_LOCAL_ENTREGA ou UF_CLIENTE, CIDADE_LOCAL_ENTREGA ou MUNICIPIO_CLIENTE,
-- CODIGO_MUNICIPIO_LOCAL_ENTREGA ou CODIGO_MUNICIPIO_CLIENTE.
-- ============================================================

SELECT
  CAST(n.empresa_id AS BIGINT)                           AS EMPRESA_ID,
  CAST(n.loja_emitente AS VARCHAR(60))                   AS LOJA_EMITENTE,
  CAST(n.serie AS VARCHAR(20))                           AS SERIE,
  CAST(n.numero AS VARCHAR(30))                          AS NUMERO,
  CAST(n.chave_acesso AS VARCHAR(80))                    AS CHAVE_ACESSO,
  CAST(n.nome_loja_emitente AS VARCHAR(180))             AS NOME_LOJA_EMITENTE,
  CAST(n.numero_pedido AS VARCHAR(80))                   AS NUMERO_PEDIDO,
  CAST(n.data_emissao AS DATETIME)                       AS DATA_EMISSAO,
  CAST(n.data_hora_autorizacao AS DATETIME)              AS DATA_HORA_AUTORIZACAO,
  CAST(n.situacao_documento AS VARCHAR(80))              AS SITUACAO_DOCUMENTO,
  CAST(n.cnpj_loja_emitente AS VARCHAR(20))              AS CNPJ_LOJA_EMITENTE,
  CAST(n.nome_cliente AS VARCHAR(180))                   AS NOME_CLIENTE,
  CAST(n.documento_cliente AS VARCHAR(30))               AS DOCUMENTO_CLIENTE,
  CAST(n.cep_cliente AS VARCHAR(20))                     AS CEP_CLIENTE,
  CAST(n.municipio_cliente AS VARCHAR(120))              AS MUNICIPIO_CLIENTE,
  CAST(n.codigo_municipio_cliente AS VARCHAR(10))        AS CODIGO_MUNICIPIO_CLIENTE,
  CAST(n.bairro_cliente AS VARCHAR(120))                 AS BAIRRO_CLIENTE,
  CAST(n.uf_cliente AS VARCHAR(2))                       AS UF_CLIENTE,
  CAST(n.cep_local_entrega AS VARCHAR(20))               AS CEP_LOCAL_ENTREGA,
  CAST(n.bairro_local_entrega AS VARCHAR(120))           AS BAIRRO_LOCAL_ENTREGA,
  CAST(n.uf_local_entrega AS VARCHAR(2))                 AS UF_LOCAL_ENTREGA,
  CAST(n.cidade_local_entrega AS VARCHAR(120))           AS CIDADE_LOCAL_ENTREGA,
  CAST(n.codigo_municipio_local_entrega AS VARCHAR(10))  AS CODIGO_MUNICIPIO_LOCAL_ENTREGA,
  CAST(n.tipo_entrega AS VARCHAR(80))                    AS TIPO_ENTREGA,
  CAST(n.nome_vendedor AS VARCHAR(180))                  AS NOME_VENDEDOR,
  CAST(n.valor_total AS DECIMAL(15, 2))                  AS VALOR_TOTAL,
  CAST(n.peso_total AS DECIMAL(15, 4))                   AS PESO_TOTAL,
  CAST(n.cubagem_total AS DECIMAL(15, 6))                AS CUBAGEM_TOTAL,
  CAST(n.quantidade_volumes AS DECIMAL(15, 4))           AS QUANTIDADE_VOLUMES,
  CAST(n.conteudo_xml AS VARCHAR(MAX))                   AS CONTEUDO_XML,
  CAST(n.observacoes AS VARCHAR(MAX))                    AS OBSERVACOES,
  CAST(n.status_logistico AS VARCHAR(80))                AS STATUS_LOGISTICO,
  CAST(n.alterado_em AS DATETIME)                        AS ALTERADO_EM
FROM erp_notas_fiscais n
WHERE n.alterado_em >= :DATA_ULTIMA_SINCRONIZACAO;

-- ============================================================
-- INSERT 1 - NOTAS FISCAIS NO CONTROL S HUB
-- ============================================================

INSERT INTO public.logistica_notas_fiscais (
  empresa_id, loja_emitente, serie, numero, chave_acesso, nome_loja_emitente,
  numero_pedido, data_emissao, data_hora_autorizacao, situacao_documento,
  cnpj_loja_emitente, nome_cliente, documento_cliente, cep_cliente,
  municipio_cliente, codigo_municipio_cliente, bairro_cliente, uf_cliente,
  cep_local_entrega, bairro_local_entrega, uf_local_entrega, cidade_local_entrega,
  codigo_municipio_local_entrega, tipo_entrega, nome_vendedor, valor_total,
  peso_total, cubagem_total, quantidade_volumes, origem_integracao,
  payload_integracao, conteudo_xml, data_integracao_xml, observacoes,
  status_logistico, alterado_em
) VALUES (
  {{ $json.EMPRESA_ID }},
  {{ $json.LOJA_EMITENTE ? "'" + String($json.LOJA_EMITENTE).replaceAll("'", "''") + "'" : "'1'" }},
  {{ $json.SERIE ? "'" + String($json.SERIE).replaceAll("'", "''") + "'" : "'1'" }},
  {{ $json.NUMERO ? "'" + String($json.NUMERO).replaceAll("'", "''") + "'" : "NULL" }},
  {{ $json.CHAVE_ACESSO ? "'" + String($json.CHAVE_ACESSO).replaceAll("'", "''") + "'" : "NULL" }},
  {{ $json.NOME_LOJA_EMITENTE ? "'" + String($json.NOME_LOJA_EMITENTE).replaceAll("'", "''") + "'" : "NULL" }},
  {{ $json.NUMERO_PEDIDO ? "'" + String($json.NUMERO_PEDIDO).replaceAll("'", "''") + "'" : "NULL" }},
  {{ $json.DATA_EMISSAO ? "'" + new Date($json.DATA_EMISSAO).toISOString() + "'::TIMESTAMPTZ" : "NULL" }},
  {{ $json.DATA_HORA_AUTORIZACAO ? "'" + new Date($json.DATA_HORA_AUTORIZACAO).toISOString() + "'::TIMESTAMPTZ" : "NULL" }},
  {{ $json.SITUACAO_DOCUMENTO ? "'" + String($json.SITUACAO_DOCUMENTO).replaceAll("'", "''") + "'" : "NULL" }},
  {{ $json.CNPJ_LOJA_EMITENTE ? "'" + String($json.CNPJ_LOJA_EMITENTE).replaceAll("'", "''") + "'" : "NULL" }},
  {{ $json.NOME_CLIENTE ? "'" + String($json.NOME_CLIENTE).replaceAll("'", "''") + "'" : "NULL" }},
  {{ $json.DOCUMENTO_CLIENTE ? "'" + String($json.DOCUMENTO_CLIENTE).replaceAll("'", "''") + "'" : "NULL" }},
  {{ $json.CEP_CLIENTE ? "'" + String($json.CEP_CLIENTE).replaceAll("'", "''") + "'" : "NULL" }},
  {{ $json.MUNICIPIO_CLIENTE ? "'" + String($json.MUNICIPIO_CLIENTE).replaceAll("'", "''") + "'" : "NULL" }},
  {{ $json.CODIGO_MUNICIPIO_CLIENTE ? "'" + String($json.CODIGO_MUNICIPIO_CLIENTE).replaceAll("'", "''") + "'" : "NULL" }},
  {{ $json.BAIRRO_CLIENTE ? "'" + String($json.BAIRRO_CLIENTE).replaceAll("'", "''") + "'" : "NULL" }},
  {{ $json.UF_CLIENTE ? "'" + String($json.UF_CLIENTE).replaceAll("'", "''").toUpperCase().slice(0, 2) + "'" : "NULL" }},
  {{ $json.CEP_LOCAL_ENTREGA ? "'" + String($json.CEP_LOCAL_ENTREGA).replaceAll("'", "''") + "'" : "NULL" }},
  {{ $json.BAIRRO_LOCAL_ENTREGA ? "'" + String($json.BAIRRO_LOCAL_ENTREGA).replaceAll("'", "''") + "'" : "NULL" }},
  {{ $json.UF_LOCAL_ENTREGA ? "'" + String($json.UF_LOCAL_ENTREGA).replaceAll("'", "''").toUpperCase().slice(0, 2) + "'" : "NULL" }},
  {{ $json.CIDADE_LOCAL_ENTREGA ? "'" + String($json.CIDADE_LOCAL_ENTREGA).replaceAll("'", "''") + "'" : "NULL" }},
  {{ $json.CODIGO_MUNICIPIO_LOCAL_ENTREGA ? "'" + String($json.CODIGO_MUNICIPIO_LOCAL_ENTREGA).replaceAll("'", "''") + "'" : "NULL" }},
  {{ $json.TIPO_ENTREGA ? "'" + String($json.TIPO_ENTREGA).replaceAll("'", "''") + "'" : "NULL" }},
  {{ $json.NOME_VENDEDOR ? "'" + String($json.NOME_VENDEDOR).replaceAll("'", "''") + "'" : "NULL" }},
  {{ $json.VALOR_TOTAL ?? 0 }},
  {{ $json.PESO_TOTAL ?? 0 }},
  {{ $json.CUBAGEM_TOTAL ?? 0 }},
  {{ $json.QUANTIDADE_VOLUMES ?? 0 }},
  'DECIS_SQL_SERVER',
  {{ "'" + JSON.stringify($json).replaceAll("'", "''") + "'::JSONB" }},
  {{ $json.CONTEUDO_XML ? "'" + String($json.CONTEUDO_XML).replaceAll("'", "''") + "'" : "NULL" }},
  NOW(),
  {{ $json.OBSERVACOES ? "'" + String($json.OBSERVACOES).replaceAll("'", "''") + "'" : "NULL" }},
  {{ $json.STATUS_LOGISTICO ? "'" + String($json.STATUS_LOGISTICO).replaceAll("'", "''") + "'" : "NULL" }},
  {{ $json.ALTERADO_EM ? "'" + new Date($json.ALTERADO_EM).toISOString() + "'::TIMESTAMPTZ" : "NOW()" }}
)
ON CONFLICT (empresa_id, loja_emitente, serie, numero)
DO UPDATE SET
  chave_acesso = EXCLUDED.chave_acesso,
  nome_loja_emitente = EXCLUDED.nome_loja_emitente,
  numero_pedido = EXCLUDED.numero_pedido,
  data_emissao = EXCLUDED.data_emissao,
  data_hora_autorizacao = EXCLUDED.data_hora_autorizacao,
  situacao_documento = EXCLUDED.situacao_documento,
  cnpj_loja_emitente = EXCLUDED.cnpj_loja_emitente,
  nome_cliente = EXCLUDED.nome_cliente,
  documento_cliente = EXCLUDED.documento_cliente,
  cep_cliente = EXCLUDED.cep_cliente,
  municipio_cliente = EXCLUDED.municipio_cliente,
  codigo_municipio_cliente = EXCLUDED.codigo_municipio_cliente,
  bairro_cliente = EXCLUDED.bairro_cliente,
  uf_cliente = EXCLUDED.uf_cliente,
  cep_local_entrega = EXCLUDED.cep_local_entrega,
  bairro_local_entrega = EXCLUDED.bairro_local_entrega,
  uf_local_entrega = EXCLUDED.uf_local_entrega,
  cidade_local_entrega = EXCLUDED.cidade_local_entrega,
  codigo_municipio_local_entrega = EXCLUDED.codigo_municipio_local_entrega,
  tipo_entrega = EXCLUDED.tipo_entrega,
  nome_vendedor = EXCLUDED.nome_vendedor,
  valor_total = EXCLUDED.valor_total,
  peso_total = EXCLUDED.peso_total,
  cubagem_total = EXCLUDED.cubagem_total,
  quantidade_volumes = EXCLUDED.quantidade_volumes,
  origem_integracao = EXCLUDED.origem_integracao,
  payload_integracao = EXCLUDED.payload_integracao,
  conteudo_xml = EXCLUDED.conteudo_xml,
  data_integracao_xml = EXCLUDED.data_integracao_xml,
  observacoes = EXCLUDED.observacoes,
  status_logistico = EXCLUDED.status_logistico,
  alterado_em = EXCLUDED.alterado_em,
  excluido = FALSE;

-- ============================================================
-- CONSULTA 2 - PRODUTOS / ITENS DAS NOTAS DO ERP
-- Destino no HUB: public.logistica_notas_itens
-- Chave no HUB: NOTA encontrada por EMPRESA_ID + LOJA_EMITENTE + SERIE + NUMERO
--               e SEQUENCIA_ITEM dentro da nota.
-- Obrigatorios para conferencia: SEQUENCIA_ITEM, CODIGO_PRODUTO,
-- DESCRICAO_PRODUTO, QUANTIDADE.
-- ============================================================

SELECT
  CAST(i.empresa_id AS BIGINT)                    AS EMPRESA_ID,
  CAST(i.loja_emitente AS VARCHAR(60))            AS LOJA_EMITENTE,
  CAST(i.serie AS VARCHAR(20))                    AS SERIE,
  CAST(i.numero AS VARCHAR(30))                   AS NUMERO,
  CAST(i.sequencia_item AS INT)                   AS SEQUENCIA_ITEM,
  CAST(i.codigo_produto AS VARCHAR(80))           AS CODIGO_PRODUTO,
  CAST(i.descricao_produto AS VARCHAR(260))       AS DESCRICAO_PRODUTO,
  CAST(i.cfop AS VARCHAR(12))                     AS CFOP,
  CAST(i.unidade_medida AS VARCHAR(20))           AS UNIDADE_MEDIDA,
  CAST(i.ean_gtin AS VARCHAR(30))                 AS EAN_GTIN,
  CAST(i.ncm AS VARCHAR(20))                      AS NCM,
  CAST(i.quantidade AS DECIMAL(15, 4))            AS QUANTIDADE,
  CAST(i.valor_total_item AS DECIMAL(15, 2))      AS VALOR_TOTAL_ITEM,
  CAST(i.peso_unitario AS DECIMAL(15, 6))         AS PESO_UNITARIO,
  CAST(i.peso_total_item AS DECIMAL(15, 4))       AS PESO_TOTAL_ITEM,
  CAST(i.cubagem_total_item AS DECIMAL(15, 6))    AS CUBAGEM_TOTAL_ITEM,
  CAST(i.observacoes AS VARCHAR(MAX))             AS OBSERVACOES,
  CAST(i.alterado_em AS DATETIME)                 AS ALTERADO_EM
FROM erp_notas_fiscais_itens i
WHERE i.alterado_em >= :DATA_ULTIMA_SINCRONIZACAO;

-- ============================================================
-- INSERT 2 - PRODUTOS / ITENS DAS NOTAS NO CONTROL S HUB
-- ============================================================

WITH nota AS (
  SELECT id
  FROM public.logistica_notas_fiscais
  WHERE empresa_id = {{ $json.EMPRESA_ID }}
    AND loja_emitente = {{ $json.LOJA_EMITENTE ? "'" + String($json.LOJA_EMITENTE).replaceAll("'", "''") + "'" : "'1'" }}
    AND serie = {{ $json.SERIE ? "'" + String($json.SERIE).replaceAll("'", "''") + "'" : "'1'" }}
    AND numero = {{ $json.NUMERO ? "'" + String($json.NUMERO).replaceAll("'", "''") + "'" : "NULL" }}
  LIMIT 1
)
INSERT INTO public.logistica_notas_itens (
  nota_id, loja_emitente, serie, numero, sequencia_item, codigo_produto,
  descricao_produto, cfop, unidade_medida, ean_gtin, ncm, quantidade,
  valor_total_item, peso_unitario, peso_total_item, cubagem_total_item,
  payload_integracao, observacoes, alterado_em
)
SELECT
  nota.id,
  {{ $json.LOJA_EMITENTE ? "'" + String($json.LOJA_EMITENTE).replaceAll("'", "''") + "'" : "'1'" }},
  {{ $json.SERIE ? "'" + String($json.SERIE).replaceAll("'", "''") + "'" : "'1'" }},
  {{ $json.NUMERO ? "'" + String($json.NUMERO).replaceAll("'", "''") + "'" : "NULL" }},
  {{ $json.SEQUENCIA_ITEM ?? 1 }},
  {{ $json.CODIGO_PRODUTO ? "'" + String($json.CODIGO_PRODUTO).replaceAll("'", "''") + "'" : "NULL" }},
  {{ $json.DESCRICAO_PRODUTO ? "'" + String($json.DESCRICAO_PRODUTO).replaceAll("'", "''") + "'" : "NULL" }},
  {{ $json.CFOP ? "'" + String($json.CFOP).replaceAll("'", "''") + "'" : "NULL" }},
  {{ $json.UNIDADE_MEDIDA ? "'" + String($json.UNIDADE_MEDIDA).replaceAll("'", "''") + "'" : "NULL" }},
  {{ $json.EAN_GTIN ? "'" + String($json.EAN_GTIN).replaceAll("'", "''") + "'" : "NULL" }},
  {{ $json.NCM ? "'" + String($json.NCM).replaceAll("'", "''") + "'" : "NULL" }},
  {{ $json.QUANTIDADE ?? 0 }},
  {{ $json.VALOR_TOTAL_ITEM ?? 0 }},
  {{ $json.PESO_UNITARIO ?? 0 }},
  {{ $json.PESO_TOTAL_ITEM ?? 0 }},
  {{ $json.CUBAGEM_TOTAL_ITEM ?? 0 }},
  {{ "'" + JSON.stringify($json).replaceAll("'", "''") + "'::JSONB" }},
  {{ $json.OBSERVACOES ? "'" + String($json.OBSERVACOES).replaceAll("'", "''") + "'" : "NULL" }},
  {{ $json.ALTERADO_EM ? "'" + new Date($json.ALTERADO_EM).toISOString() + "'::TIMESTAMPTZ" : "NOW()" }}
FROM nota
ON CONFLICT (nota_id, sequencia_item)
DO UPDATE SET
  codigo_produto = EXCLUDED.codigo_produto,
  descricao_produto = EXCLUDED.descricao_produto,
  cfop = EXCLUDED.cfop,
  unidade_medida = EXCLUDED.unidade_medida,
  ean_gtin = EXCLUDED.ean_gtin,
  ncm = EXCLUDED.ncm,
  quantidade = EXCLUDED.quantidade,
  valor_total_item = EXCLUDED.valor_total_item,
  peso_unitario = EXCLUDED.peso_unitario,
  peso_total_item = EXCLUDED.peso_total_item,
  cubagem_total_item = EXCLUDED.cubagem_total_item,
  payload_integracao = EXCLUDED.payload_integracao,
  observacoes = EXCLUDED.observacoes,
  alterado_em = EXCLUDED.alterado_em,
  excluido = FALSE;

-- ============================================================
-- CONSULTA 3 - MDF-E DO ERP
-- Destino no HUB: public.logistica_mdfes
-- Use esta consulta apenas quando o MDF-e ja existir/autorizado no ERP.
-- Se o MDF-e for gerado/transmitido pelo HUB, use a consulta 5 para o ERP buscar o retorno.
-- Chave no HUB: EMPRESA_ID + LOJA_EMITENTE_MDFE + SERIE_MDFE + NUMERO_MDFE + MODELO_MDFE
-- ============================================================

SELECT
  CAST(m.empresa_id AS BIGINT)                     AS EMPRESA_ID,
  CAST(m.loja_emitente AS VARCHAR(60))             AS LOJA_EMITENTE_MDFE,
  CAST(m.serie AS VARCHAR(20))                     AS SERIE_MDFE,
  CAST(m.numero AS VARCHAR(30))                    AS NUMERO_MDFE,
  CAST(ISNULL(m.modelo, '58') AS VARCHAR(20))      AS MODELO_MDFE,
  CAST(m.chave_acesso AS VARCHAR(80))              AS CHAVE_ACESSO_MDFE,
  CAST(m.nome_loja_emitente AS VARCHAR(180))       AS NOME_LOJA_EMITENTE,
  CAST(m.data_hora_emissao AS DATETIME)            AS DATA_HORA_EMISSAO_MDFE,
  CAST(m.uf_carregamento AS VARCHAR(2))            AS UF_CARREGAMENTO,
  CAST(m.uf_descarga AS VARCHAR(2))                AS UF_DESCARGA,
  CAST(m.placa_veiculo AS VARCHAR(12))             AS PLACA_VEICULO,
  CAST(m.motorista AS VARCHAR(180))                AS MOTORISTA,
  CAST(m.cpf_motorista AS VARCHAR(20))             AS CPF_MOTORISTA,
  CAST(m.valor_total AS DECIMAL(15, 2))            AS VALOR_TOTAL,
  CAST(m.peso_total AS DECIMAL(15, 4))             AS PESO_TOTAL,
  CAST(m.cubagem_total AS DECIMAL(15, 6))          AS CUBAGEM_TOTAL,
  CAST(m.quantidade_volumes AS DECIMAL(15, 4))     AS QUANTIDADE_VOLUMES,
  CAST(m.situacao_mdfe AS VARCHAR(80))             AS SITUACAO_MDFE,
  CAST(m.data_hora_autorizacao AS DATETIME)        AS DATA_HORA_AUTORIZACAO_MDFE,
  CAST(m.protocolo_autorizacao AS VARCHAR(80))     AS PROTOCOLO_AUTORIZACAO,
  CAST(m.data_hora_cancelamento AS DATETIME)       AS DATA_HORA_CANCELAMENTO,
  CAST(m.protocolo_cancelamento AS VARCHAR(80))    AS PROTOCOLO_CANCELAMENTO,
  CAST(m.data_hora_encerramento AS DATETIME)       AS DATA_HORA_ENCERRAMENTO,
  CAST(m.protocolo_encerramento AS VARCHAR(80))    AS PROTOCOLO_ENCERRAMENTO,
  CAST(m.conteudo_xml AS VARCHAR(MAX))             AS CONTEUDO_XML_MDFE,
  CAST(m.observacoes AS VARCHAR(MAX))              AS OBSERVACOES,
  CAST(m.alterado_em AS DATETIME)                  AS ALTERADO_EM
FROM erp_mdfes m
WHERE m.alterado_em >= :DATA_ULTIMA_SINCRONIZACAO;

-- ============================================================
-- INSERT 3 - MDF-E DO ERP NO CONTROL S HUB
-- ============================================================

INSERT INTO public.logistica_mdfes (
  empresa_id, loja_emitente, serie, numero, modelo, chave_acesso,
  nome_loja_emitente, data_hora_emissao, uf_carregamento, uf_descarga,
  placa_veiculo, motorista, cpf_motorista, valor_total, peso_total,
  cubagem_total, quantidade_volumes, situacao_mdfe, data_hora_autorizacao,
  protocolo_autorizacao, data_hora_cancelamento, protocolo_cancelamento,
  data_hora_encerramento, protocolo_encerramento, origem_integracao,
  payload_integracao, conteudo_xml, data_integracao_xml, observacoes,
  alterado_em
) VALUES (
  {{ $json.EMPRESA_ID }},
  {{ $json.LOJA_EMITENTE_MDFE ? "'" + String($json.LOJA_EMITENTE_MDFE).replaceAll("'", "''") + "'" : "'1'" }},
  {{ $json.SERIE_MDFE ? "'" + String($json.SERIE_MDFE).replaceAll("'", "''") + "'" : "'1'" }},
  {{ $json.NUMERO_MDFE ? "'" + String($json.NUMERO_MDFE).replaceAll("'", "''") + "'" : "NULL" }},
  {{ $json.MODELO_MDFE ? "'" + String($json.MODELO_MDFE).replaceAll("'", "''") + "'" : "'58'" }},
  {{ $json.CHAVE_ACESSO_MDFE ? "'" + String($json.CHAVE_ACESSO_MDFE).replaceAll("'", "''") + "'" : "NULL" }},
  {{ $json.NOME_LOJA_EMITENTE ? "'" + String($json.NOME_LOJA_EMITENTE).replaceAll("'", "''") + "'" : "NULL" }},
  {{ $json.DATA_HORA_EMISSAO_MDFE ? "'" + new Date($json.DATA_HORA_EMISSAO_MDFE).toISOString() + "'::TIMESTAMPTZ" : "NULL" }},
  {{ $json.UF_CARREGAMENTO ? "'" + String($json.UF_CARREGAMENTO).replaceAll("'", "''").toUpperCase().slice(0, 2) + "'" : "NULL" }},
  {{ $json.UF_DESCARGA ? "'" + String($json.UF_DESCARGA).replaceAll("'", "''").toUpperCase().slice(0, 2) + "'" : "NULL" }},
  {{ $json.PLACA_VEICULO ? "'" + String($json.PLACA_VEICULO).replaceAll("'", "''").toUpperCase() + "'" : "NULL" }},
  {{ $json.MOTORISTA ? "'" + String($json.MOTORISTA).replaceAll("'", "''") + "'" : "NULL" }},
  {{ $json.CPF_MOTORISTA ? "'" + String($json.CPF_MOTORISTA).replaceAll("'", "''") + "'" : "NULL" }},
  {{ $json.VALOR_TOTAL ?? 0 }},
  {{ $json.PESO_TOTAL ?? 0 }},
  {{ $json.CUBAGEM_TOTAL ?? 0 }},
  {{ $json.QUANTIDADE_VOLUMES ?? 0 }},
  {{ $json.SITUACAO_MDFE ? "'" + String($json.SITUACAO_MDFE).replaceAll("'", "''") + "'" : "NULL" }},
  {{ $json.DATA_HORA_AUTORIZACAO_MDFE ? "'" + new Date($json.DATA_HORA_AUTORIZACAO_MDFE).toISOString() + "'::TIMESTAMPTZ" : "NULL" }},
  {{ $json.PROTOCOLO_AUTORIZACAO ? "'" + String($json.PROTOCOLO_AUTORIZACAO).replaceAll("'", "''") + "'" : "NULL" }},
  {{ $json.DATA_HORA_CANCELAMENTO ? "'" + new Date($json.DATA_HORA_CANCELAMENTO).toISOString() + "'::TIMESTAMPTZ" : "NULL" }},
  {{ $json.PROTOCOLO_CANCELAMENTO ? "'" + String($json.PROTOCOLO_CANCELAMENTO).replaceAll("'", "''") + "'" : "NULL" }},
  {{ $json.DATA_HORA_ENCERRAMENTO ? "'" + new Date($json.DATA_HORA_ENCERRAMENTO).toISOString() + "'::TIMESTAMPTZ" : "NULL" }},
  {{ $json.PROTOCOLO_ENCERRAMENTO ? "'" + String($json.PROTOCOLO_ENCERRAMENTO).replaceAll("'", "''") + "'" : "NULL" }},
  'DECIS_SQL_SERVER',
  {{ "'" + JSON.stringify(Object.fromEntries(Object.entries($json).map(([chave, valor]) => [chave, typeof valor === "string" ? valor.replace(/\u0000/g, "").replace(/[\u0001-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g, "").trim() : valor]))).replaceAll("'", "''") + "'::JSONB" }},
  {{ $json.CONTEUDO_XML_MDFE ? "'" + String($json.CONTEUDO_XML_MDFE).replace(/\u0000/g, "").replace(/[\u0001-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g, "").trim().replaceAll("'", "''") + "'" : "NULL" }},
  NOW(),
  {{ $json.OBSERVACOES ? "'" + String($json.OBSERVACOES).replaceAll("'", "''") + "'" : "NULL" }},
  {{ $json.ALTERADO_EM ? "'" + new Date($json.ALTERADO_EM).toISOString() + "'::TIMESTAMPTZ" : "NOW()" }}
)
ON CONFLICT (empresa_id, loja_emitente, serie, numero, modelo)
DO UPDATE SET
  chave_acesso = EXCLUDED.chave_acesso,
  nome_loja_emitente = EXCLUDED.nome_loja_emitente,
  data_hora_emissao = EXCLUDED.data_hora_emissao,
  uf_carregamento = EXCLUDED.uf_carregamento,
  uf_descarga = EXCLUDED.uf_descarga,
  placa_veiculo = EXCLUDED.placa_veiculo,
  motorista = EXCLUDED.motorista,
  cpf_motorista = EXCLUDED.cpf_motorista,
  valor_total = EXCLUDED.valor_total,
  peso_total = EXCLUDED.peso_total,
  cubagem_total = EXCLUDED.cubagem_total,
  quantidade_volumes = EXCLUDED.quantidade_volumes,
  situacao_mdfe = EXCLUDED.situacao_mdfe,
  data_hora_autorizacao = EXCLUDED.data_hora_autorizacao,
  protocolo_autorizacao = EXCLUDED.protocolo_autorizacao,
  data_hora_cancelamento = EXCLUDED.data_hora_cancelamento,
  protocolo_cancelamento = EXCLUDED.protocolo_cancelamento,
  data_hora_encerramento = EXCLUDED.data_hora_encerramento,
  protocolo_encerramento = EXCLUDED.protocolo_encerramento,
  origem_integracao = EXCLUDED.origem_integracao,
  payload_integracao = EXCLUDED.payload_integracao,
  conteudo_xml = EXCLUDED.conteudo_xml,
  data_integracao_xml = EXCLUDED.data_integracao_xml,
  observacoes = EXCLUDED.observacoes,
  alterado_em = EXCLUDED.alterado_em,
  excluido = FALSE;

UPDATE public.logistica_solicitacoes_mdfe s
SET
  status_transmissao = CASE
    WHEN UPPER(COALESCE({{ $json.SITUACAO_MDFE ? "'" + String($json.SITUACAO_MDFE).replaceAll("'", "''") + "'" : "NULL" }}, '')) IN ('CANCELADO', 'CANCELADA') THEN 'CANCELADO'
    WHEN UPPER(COALESCE({{ $json.SITUACAO_MDFE ? "'" + String($json.SITUACAO_MDFE).replaceAll("'", "''") + "'" : "NULL" }}, '')) IN ('ENCERRADO', 'ENCERRADA') THEN 'ENCERRADO'
    WHEN UPPER(COALESCE({{ $json.SITUACAO_MDFE ? "'" + String($json.SITUACAO_MDFE).replaceAll("'", "''") + "'" : "NULL" }}, '')) = 'AUTORIZADO' THEN 'AUTORIZADO'
    ELSE s.status_transmissao
  END,
  situacao = CASE
    WHEN UPPER(COALESCE({{ $json.SITUACAO_MDFE ? "'" + String($json.SITUACAO_MDFE).replaceAll("'", "''") + "'" : "NULL" }}, '')) IN ('CANCELADO', 'CANCELADA') THEN 'CANCELADO'
    WHEN UPPER(COALESCE({{ $json.SITUACAO_MDFE ? "'" + String($json.SITUACAO_MDFE).replaceAll("'", "''") + "'" : "NULL" }}, '')) IN ('ENCERRADO', 'ENCERRADA') THEN 'ENCERRADO'
    WHEN UPPER(COALESCE({{ $json.SITUACAO_MDFE ? "'" + String($json.SITUACAO_MDFE).replaceAll("'", "''") + "'" : "NULL" }}, '')) = 'AUTORIZADO' THEN 'AUTORIZADO'
    ELSE s.situacao
  END,
  protocolo_autorizacao = COALESCE({{ $json.PROTOCOLO_AUTORIZACAO ? "'" + String($json.PROTOCOLO_AUTORIZACAO).replaceAll("'", "''") + "'" : "NULL" }}, s.protocolo_autorizacao),
  data_hora_autorizacao = COALESCE({{ $json.DATA_HORA_AUTORIZACAO_MDFE ? "'" + new Date($json.DATA_HORA_AUTORIZACAO_MDFE).toISOString() + "'::TIMESTAMPTZ" : "NULL" }}, s.data_hora_autorizacao),
  protocolo_cancelamento = COALESCE({{ $json.PROTOCOLO_CANCELAMENTO ? "'" + String($json.PROTOCOLO_CANCELAMENTO).replaceAll("'", "''") + "'" : "NULL" }}, s.protocolo_cancelamento),
  data_hora_cancelamento = COALESCE({{ $json.DATA_HORA_CANCELAMENTO ? "'" + new Date($json.DATA_HORA_CANCELAMENTO).toISOString() + "'::TIMESTAMPTZ" : "NULL" }}, s.data_hora_cancelamento),
  mensagem_transmissao = COALESCE({{ $json.OBSERVACOES ? "'" + String($json.OBSERVACOES).replaceAll("'", "''") + "'" : "NULL" }}, s.mensagem_transmissao),
  retorno_integracao = COALESCE(s.retorno_integracao, '{}'::JSONB) || jsonb_build_object(
    'decis', {{ "'" + JSON.stringify($json).replaceAll("'", "''") + "'::JSONB" }},
    'sincronizadoEm', NOW()
  ),
  alterado_em = NOW()
WHERE s.empresa_id = {{ $json.EMPRESA_ID }}
  AND s.excluido = FALSE
  AND (
    s.chave_acesso = {{ $json.CHAVE_ACESSO_MDFE ? "'" + String($json.CHAVE_ACESSO_MDFE).replaceAll("'", "''") + "'" : "NULL" }}
    OR (
      s.carga_id = {{ Number($json.IDCARGAINT ?? 0) }}
      AND TRIM(COALESCE(s.serie_mdfe, '')) = TRIM({{ $json.SERIE_MDFE ? "'" + String($json.SERIE_MDFE).replaceAll("'", "''") + "'" : "'1'" }})
      AND TRIM(COALESCE(s.numero_mdfe, '')) = TRIM({{ $json.NUMERO_MDFE ? "'" + String($json.NUMERO_MDFE).replaceAll("'", "''") + "'" : "NULL" }})
    )
  );

-- ============================================================
-- CONSULTA 4 - VINCULO MDF-E X NOTA FISCAL DO ERP
-- Destino no HUB: public.logistica_mdfe_notas
-- Esta consulta liga cada MDF-e as NF-es transportadas.
-- ============================================================

SELECT
  CAST(v.empresa_id AS BIGINT)                      AS EMPRESA_ID,
  CAST(v.loja_emitente_mdfe AS VARCHAR(60))         AS LOJA_EMITENTE_MDFE,
  CAST(v.serie_mdfe AS VARCHAR(20))                 AS SERIE_MDFE,
  CAST(v.numero_mdfe AS VARCHAR(30))                AS NUMERO_MDFE,
  CAST(ISNULL(v.modelo_mdfe, '58') AS VARCHAR(20))  AS MODELO_MDFE,
  CAST(v.loja_emitente_nota AS VARCHAR(60))         AS LOJA_EMITENTE_NOTA,
  CAST(v.serie_nota AS VARCHAR(20))                 AS SERIE_NOTA,
  CAST(v.numero_nota AS VARCHAR(30))                AS NUMERO_NOTA,
  CAST(v.ativo_operacional AS BIT)                  AS ATIVO_OPERACIONAL,
  CAST(v.alterado_em AS DATETIME)                   AS ALTERADO_EM
FROM erp_mdfes_notas v
WHERE v.alterado_em >= :DATA_ULTIMA_SINCRONIZACAO;

-- ============================================================
-- INSERT 4 - VINCULO MDF-E X NOTA FISCAL NO CONTROL S HUB
-- ============================================================

WITH entrada AS (
  SELECT
    {{ $json.EMPRESA_ID }}::BIGINT AS empresa_id,
    {{ $json.LOJA_EMITENTE_MDFE ? "'" + String($json.LOJA_EMITENTE_MDFE).trim().replaceAll("'", "''") + "'" : "'1'" }}::VARCHAR AS loja_emitente_mdfe,
    {{ $json.SERIE_MDFE ? "'" + String($json.SERIE_MDFE).trim().replaceAll("'", "''") + "'" : "'1'" }}::VARCHAR AS serie_mdfe,
    {{ $json.NUMERO_MDFE ? "'" + String($json.NUMERO_MDFE).trim().replaceAll("'", "''") + "'" : "NULL" }}::VARCHAR AS numero_mdfe,
    {{ $json.MODELO_MDFE ? "'" + String($json.MODELO_MDFE).trim().replaceAll("'", "''") + "'" : "'58'" }}::VARCHAR AS modelo_mdfe,
    {{ $json.LOJA_EMITENTE_NOTA ? "'" + String($json.LOJA_EMITENTE_NOTA).trim().replaceAll("'", "''") + "'" : ($json.LOJA_EMITENTE ? "'" + String($json.LOJA_EMITENTE).trim().replaceAll("'", "''") + "'" : "'1'") }}::VARCHAR AS loja_emitente_nota,
    {{ $json.SERIE_NOTA ? "'" + String($json.SERIE_NOTA).trim().replaceAll("'", "''") + "'" : ($json.SERIE ? "'" + String($json.SERIE).trim().replaceAll("'", "''") + "'" : "'1'") }}::VARCHAR AS serie_nota,
    {{ $json.NUMERO_NOTA ? "'" + String($json.NUMERO_NOTA).trim().replaceAll("'", "''") + "'" : ($json.NUMERO ? "'" + String($json.NUMERO).trim().replaceAll("'", "''") + "'" : "NULL") }}::VARCHAR AS numero_nota
),
mdfe AS (
  SELECT id
  FROM public.logistica_mdfes
  CROSS JOIN entrada e
  WHERE logistica_mdfes.empresa_id = e.empresa_id
    AND TRIM(logistica_mdfes.loja_emitente) = e.loja_emitente_mdfe
    AND TRIM(logistica_mdfes.serie) = e.serie_mdfe
    AND TRIM(logistica_mdfes.numero) = e.numero_mdfe
    AND TRIM(logistica_mdfes.modelo) = e.modelo_mdfe
    AND logistica_mdfes.excluido = FALSE
  LIMIT 1
),
nota AS (
  SELECT id
  FROM (
    SELECT nf.id,
      CASE WHEN TRIM(nf.serie) = e.serie_nota THEN 0 ELSE 1 END AS prioridade
    FROM public.logistica_notas_fiscais nf
    CROSS JOIN entrada e
    WHERE nf.empresa_id = e.empresa_id
      AND TRIM(nf.loja_emitente) = e.loja_emitente_nota
      AND TRIM(nf.numero) = e.numero_nota
      AND nf.excluido = FALSE
    ORDER BY prioridade, nf.data_emissao DESC NULLS LAST, nf.id DESC
  ) localizadas
  LIMIT 1
)
INSERT INTO public.logistica_mdfe_notas (
  mdfe_id, nota_id, loja_emitente_mdfe, serie_mdfe, numero_mdfe,
  loja_emitente_nota, serie_nota, numero_nota, ativo_operacional, alterado_em
)
SELECT
  mdfe.id,
  nota.id,
  entrada.loja_emitente_mdfe,
  entrada.serie_mdfe,
  entrada.numero_mdfe,
  entrada.loja_emitente_nota,
  entrada.serie_nota,
  entrada.numero_nota,
  {{ $json.ATIVO_OPERACIONAL === false ? "FALSE" : "TRUE" }},
  {{ $json.ALTERADO_EM ? "'" + new Date($json.ALTERADO_EM).toISOString() + "'::TIMESTAMPTZ" : "NOW()" }}
FROM mdfe
CROSS JOIN nota
CROSS JOIN entrada
ON CONFLICT (mdfe_id, nota_id)
DO UPDATE SET
  ativo_operacional = EXCLUDED.ativo_operacional,
  alterado_em = EXCLUDED.alterado_em,
  excluido = FALSE;

-- ============================================================
-- CONSULTA 5 - ERP BUSCAR MDF-E GERADO/AUTORIZADO NO HUB
-- Origem: Control S Hub
-- Use quando a transmissao for feita pelo Control S Hub.
-- O ERP deve importar somente registros liberado_erp = TRUE e enviado_erp = FALSE.
-- Depois de importar com sucesso, marcar enviado_erp = TRUE no HUB.
-- ============================================================

WITH configuracao AS (
  SELECT empresa_id, valor
  FROM public.logistica_configuracoes
  WHERE chave = 'LOGISTICA_GERAL'
),
notas_manifesto AS (
  SELECT
    s.id AS solicitacao_id,
    JSONB_AGG(
      JSONB_BUILD_OBJECT(
        'nota_id', nf.id,
        'empresa_documento', COALESCE(NULLIF(nf.payload_integracao->>'EMPRESA_ID', '')::BIGINT, nf.empresa_id),
        'filial_documento', COALESCE(NULLIF(nf.payload_integracao->>'FILIAL_DECIS', ''), NULLIF(nf.loja_emitente, ''), '11'),
        'entrada_saida_documento', COALESCE(NULLIF(nf.payload_integracao->>'ENTRADA_SAIDA_DECIS', ''), 'S'),
        'pessoa_documento', NULLIF(nf.payload_integracao->>'PESSOA_DECIS', '')::BIGINT,
        'nota_fiscal_documento', COALESCE(NULLIF(nf.payload_integracao->>'NOTA_FISCAL_DECIS', '')::BIGINT, NULLIF(REGEXP_REPLACE(COALESCE(nf.numero, ''), '\D', '', 'g'), '')::BIGINT),
        'serie_documento', COALESCE(NULLIF(nf.payload_integracao->>'SERIE_DECIS', ''), NULLIF(nf.serie, ''), '1'),
        'chave_acesso', nf.chave_acesso,
        'peso_carga', COALESCE(nf.peso_total, 0),
        'valor_total', COALESCE(nf.valor_total, 0),
        'volumes', COALESCE(nf.quantidade_volumes, 0),
        'municipio_descarregamento', NULLIF(COALESCE(nf.codigo_municipio_local_entrega, nf.codigo_municipio_cliente, ''), '')::BIGINT,
        'numero', nf.numero,
        'cliente', nf.nome_cliente,
        'cidade_destino', COALESCE(NULLIF(nf.cidade_local_entrega, ''), nf.municipio_cliente),
        'uf_destino', COALESCE(NULLIF(nf.uf_local_entrega, ''), nf.uf_cliente)
      )
      ORDER BY NULLIF(REGEXP_REPLACE(COALESCE(nf.numero, ''), '\D', '', 'g'), '')::BIGINT NULLS LAST, nf.numero
    ) FILTER (WHERE nf.id IS NOT NULL) AS notas,
    COUNT(nf.id) FILTER (WHERE nf.id IS NOT NULL) AS quantidade_notas,
    SUM(COALESCE(nf.valor_total, 0)) FILTER (WHERE nf.id IS NOT NULL) AS valor_total,
    SUM(COALESCE(nf.peso_total, 0)) FILTER (WHERE nf.id IS NOT NULL) AS peso_total,
    SUM(COALESCE(nf.cubagem_total, 0)) FILTER (WHERE nf.id IS NOT NULL) AS cubagem_total,
    SUM(COALESCE(nf.quantidade_volumes, 0)) FILTER (WHERE nf.id IS NOT NULL) AS quantidade_volumes,
    MIN(NULLIF(nf.loja_emitente, '')) FILTER (WHERE nf.id IS NOT NULL) AS filial_decis
  FROM public.logistica_solicitacoes_mdfe s
  LEFT JOIN LATERAL JSONB_ARRAY_ELEMENTS(COALESCE(s.notas_selecionadas, '[]'::JSONB)) item ON TRUE
  LEFT JOIN public.logistica_notas_fiscais nf
    ON nf.id = NULLIF(COALESCE(item->>'id', item->>'nota_id'), '')::BIGINT
   AND nf.excluido = FALSE
  GROUP BY s.id
),
descarregamentos AS (
  SELECT
    solicitacao_id,
    JSONB_AGG(DISTINCT JSONB_BUILD_OBJECT('municipio', nota->>'municipio_descarregamento')) FILTER (
      WHERE NULLIF(nota->>'municipio_descarregamento', '') IS NOT NULL
    ) AS municipios
  FROM notas_manifesto nm
  CROSS JOIN LATERAL JSONB_ARRAY_ELEMENTS(COALESCE(nm.notas, '[]'::JSONB)) nota
  GROUP BY solicitacao_id
)
SELECT
  s.id AS SOLICITACAO_ID,
  s.empresa_id AS EMPRESA_ID,
  COALESCE(NULLIF(nm.filial_decis, '')::INT, 11) AS FILIAL_DECIS,
  99450 AS PESSOA_DECIS,
  s.carga_id AS IDCARGAINT,
  s.carga_id AS CARGA_ID,
  c.numero_carga AS NUMERO_CARGA,
  s.uf_destino AS UF_DESTINO,
  s.ambiente_transmissao AS AMBIENTE_TRANSMISSAO,
  COALESCE(NULLIF(s.serie_mdfe, ''), '1') AS SERIE_MDFE_PORTAL,
  CASE WHEN COALESCE(NULLIF(s.serie_mdfe, ''), '1') = '1' THEN 'Y' ELSE COALESCE(NULLIF(s.serie_mdfe, ''), 'Y') END AS SERIE_MDFE_DECIS,
  NULLIF(REGEXP_REPLACE(COALESCE(s.numero_mdfe, ''), '\D', '', 'g'), '')::BIGINT AS NUMERO_MDFE,
  s.chave_acesso AS CHAVE_ACESSO_MDFE,
  s.protocolo_autorizacao AS PROTOCOLO_AUTORIZACAO,
  s.data_hora_autorizacao AS DATA_HORA_AUTORIZACAO_MDFE,
  COALESCE(s.xml_assinado, s.xml_mdfe) AS XML_AUTORIZADO_MDFE,
  s.retorno_sefaz AS XML_RETORNO_SEFAZ,
  COALESCE(s.retorno_sefaz->>'cStat', s.retorno_sefaz->'retorno'->>'cStat', '100') AS CSTAT_SEFAZ,
  COALESCE(s.retorno_sefaz->>'xMotivo', s.retorno_sefaz->'retorno'->>'xMotivo', s.mensagem_transmissao, 'Autorizado o uso do MDF-e') AS MOTIVO_SEFAZ,
  c.data_carga AS DATA_CARGA,
  c.previsao_saida AS PREVISAO_SAIDA,
  COALESCE(cfg.valor->>'MDFE_TIPO_EMITENTE', '2') AS TIPO_EMITENTE,
  COALESCE(cfg.valor->>'MDFE_MODAL', '1') AS MODALIDADE_TRANSPORTE,
  COALESCE(cfg.valor->>'MDFE_TIPO_CARGA', '4') AS TIPO_CARGA,
  COALESCE(cfg.valor->>'MDFE_UF_CARREGAMENTO', cfg.valor->>'MDFE_EMITENTE_UF') AS UF_CARREGAMENTO,
  NULLIF(REGEXP_REPLACE(COALESCE(cfg.valor->>'MDFE_CODIGO_MUNICIPIO_CARREGAMENTO', ''), '\D', '', 'g'), '')::BIGINT AS CODIGO_MUNICIPIO_CARREGAMENTO,
  NULLIF(REGEXP_REPLACE(COALESCE(cfg.valor->>'MDFE_CEP_ORIGEM', ''), '\D', '', 'g'), '') AS CEP_ORIGEM,
  NULLIF(REGEXP_REPLACE(COALESCE(cfg.valor->>'MDFE_CEP_DESTINO', ''), '\D', '', 'g'), '') AS CEP_DESTINO,
  NULLIF(cfg.valor->>'MDFE_RNTRC', '') AS RNTRC,
  NULLIF(cfg.valor->>'MDFE_APOLICE_SEGURO', '') AS APOLICE_SEGURO,
  NULLIF(cfg.valor->>'MDFE_CIOT', '') AS CIOT,
  NULLIF(v.codigo_decis, '') AS VEICULO_DECIS,
  v.placa AS PLACA_VEICULO,
  COALESCE(NULLIF(v.uf_licenciamento_mdfe, ''), cfg.valor->>'MDFE_UF_LICENCIAMENTO', cfg.valor->>'MDFE_EMITENTE_UF') AS UF_VEICULO,
  NULLIF(m.codigo_decis, '') AS CONDUTOR_DECIS,
  m.nome AS NOME_CONDUTOR,
  m.cpf AS CPF_CONDUTOR,
  COALESCE(nm.quantidade_notas, 0) AS QUANTIDADE_NOTAS,
  COALESCE(nm.valor_total, 0) AS VALOR_TOTAL,
  COALESCE(nm.peso_total, 0) AS PESO_TOTAL,
  COALESCE(nm.cubagem_total, 0) AS CUBAGEM_TOTAL,
  COALESCE(nm.quantidade_volumes, 0) AS QUANTIDADE_VOLUMES,
  COALESCE(nm.notas, '[]'::JSONB) AS NOTAS_DECIS,
  COALESCE(d.municipios, '[]'::JSONB) AS DESCARREGAMENTOS_DECIS,
  COALESCE(s.percurso_ufs, '[]'::JSONB) AS PERCURSO_UFS,
  s.notas_selecionadas AS NOTAS_SELECIONADAS,
  s.payload_integracao AS PAYLOAD_INTEGRACAO
FROM public.logistica_solicitacoes_mdfe s
INNER JOIN public.logistica_cargas c ON c.id = s.carga_id
LEFT JOIN public.frota_veiculos v ON v.id = c.veiculo_id
LEFT JOIN public.frota_motoristas m ON m.id = c.motorista_id
LEFT JOIN configuracao cfg ON cfg.empresa_id = s.empresa_id
LEFT JOIN notas_manifesto nm ON nm.solicitacao_id = s.id
LEFT JOIN descarregamentos d ON d.solicitacao_id = s.id
WHERE s.liberado_erp = TRUE
  AND s.enviado_erp = FALSE
  AND s.status_transmissao = 'AUTORIZADO'
  AND s.protocolo_autorizacao IS NOT NULL
  AND s.excluido = FALSE
ORDER BY s.data_hora_autorizacao NULLS LAST, s.id;

-- ============================================================
-- INSERT 5 - MDF-E DO HUB NO DECIS
-- Roda no banco SQL Server do Decis. O usuario fixo da integracao e 9980.
-- Requer o campo dbo.VDNotaMDFe.IDCARGAINT criado pelo comando enviado abaixo.
-- Mapeado conforme exemplo completo enviado em 15/09/2026.
-- ============================================================

SET XACT_ABORT ON;
BEGIN TRAN;

DECLARE @Empresa INT = {{ Number($json.EMPRESA_ID ?? 1) }};
DECLARE @Filial INT = {{ Number($json.FILIAL_DECIS ?? 11) }};
DECLARE @EntradaSaida CHAR(1) = 'S';
DECLARE @Pessoa INT = {{ Number($json.PESSOA_DECIS ?? 99450) }};
DECLARE @NotaFiscal BIGINT = {{ Number($json.NUMERO_MDFE ?? 0) }};
DECLARE @Serie VARCHAR(5) = {{ "'" + String($json.SERIE_MDFE_DECIS ?? ($json.SERIE_MDFE_PORTAL === '1' ? 'Y' : ($json.SERIE_MDFE_PORTAL ?? 'Y'))).replaceAll("'", "''").padEnd(5, ' ').slice(0, 5) + "'" }};
DECLARE @Sequencia INT = 1;
DECLARE @Usuario INT = 9980;
DECLARE @Agora DATETIME = GETDATE();
DECLARE @IdCargaInt BIGINT = {{ Number($json.IDCARGAINT ?? $json.CARGA_ID ?? 0) }};
DECLARE @MovimentacaoFiscal INT = 5102;
DECLARE @ValorTotal NUMERIC(15,4) = {{ Number($json.VALOR_TOTAL ?? 0) }};
DECLARE @PesoTotal NUMERIC(15,4) = {{ Number($json.PESO_TOTAL ?? 0) }};
DECLARE @QtdVolumes NUMERIC(15,4) = {{ Number($json.QUANTIDADE_VOLUMES ?? 0) }};
DECLARE @ChaveAcesso VARCHAR(80) = {{ $json.CHAVE_ACESSO_MDFE ? "'" + String($json.CHAVE_ACESSO_MDFE).replaceAll("'", "''") + "'" : "NULL" }};
DECLARE @Protocolo VARCHAR(80) = {{ $json.PROTOCOLO_AUTORIZACAO ? "'" + String($json.PROTOCOLO_AUTORIZACAO).replaceAll("'", "''") + "'" : "NULL" }};
DECLARE @XmlAutorizado VARCHAR(MAX) = {{ $json.XML_AUTORIZADO_MDFE ? "'" + String($json.XML_AUTORIZADO_MDFE).replace(/\u0000/g, "").replace(/[\u0001-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g, "").trim().replaceAll("'", "''") + "'" : "NULL" }};
DECLARE @XmlRetorno VARCHAR(MAX) = {{ $json.XML_RETORNO_SEFAZ ? "'" + String(typeof $json.XML_RETORNO_SEFAZ === 'string' ? $json.XML_RETORNO_SEFAZ : JSON.stringify($json.XML_RETORNO_SEFAZ)).replace(/\u0000/g, "").replace(/[\u0001-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g, "").trim().replaceAll("'", "''") + "'" : "NULL" }};
DECLARE @RespostaReceita VARCHAR(MAX) = {{ $json.MOTIVO_SEFAZ ? "'" + String($json.MOTIVO_SEFAZ).replace(/\u0000/g, "").replace(/[\u0001-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g, "").replaceAll("'", "''") + "'" : "'Autorizado o uso do MDF-e'" }};
DECLARE @CodigoRetorno INT = {{ Number($json.CSTAT_SEFAZ ?? 100) }};
DECLARE @DataEmissao DATETIME = {{ $json.DATA_HORA_AUTORIZACAO_MDFE ? "'" + new Date($json.DATA_HORA_AUTORIZACAO_MDFE).toISOString().slice(0, 19).replace("T", " ") + "'" : "GETDATE()" }};
DECLARE @TipoEmitente INT = {{ Number($json.TIPO_EMITENTE ?? 2) }};
DECLARE @ModalidadeTransporte INT = {{ Number($json.MODALIDADE_TRANSPORTE ?? 1) }};
DECLARE @TipoCarga INT = {{ Number($json.TIPO_CARGA ?? 4) }};
DECLARE @UFCarregamento VARCHAR(2) = {{ $json.UF_CARREGAMENTO ? "'" + String($json.UF_CARREGAMENTO).replaceAll("'", "''").toUpperCase().slice(0, 2) + "'" : "NULL" }};
DECLARE @CodigoMunicipioCarregamento INT = {{ Number($json.CODIGO_MUNICIPIO_CARREGAMENTO ?? 0) }};
DECLARE @Veiculo INT = {{ Number($json.VEICULO_DECIS ?? 0) }};
DECLARE @Condutor INT = {{ Number($json.CONDUTOR_DECIS ?? 0) }};
DECLARE @NomeCondutor VARCHAR(180) = {{ $json.NOME_CONDUTOR ? "'" + String($json.NOME_CONDUTOR).replaceAll("'", "''").slice(0, 180) + "'" : "NULL" }};
DECLARE @CpfCondutor VARCHAR(20) = {{ $json.CPF_CONDUTOR ? "'" + String($json.CPF_CONDUTOR).replace(/\D/g, '').slice(0, 20) + "'" : "NULL" }};
DECLARE @CEPOrigem VARCHAR(8) = {{ $json.CEP_ORIGEM ? "'" + String($json.CEP_ORIGEM).replace(/\D/g, '').slice(0, 8) + "'" : "NULL" }};
DECLARE @CEPDestino VARCHAR(8) = {{ $json.CEP_DESTINO ? "'" + String($json.CEP_DESTINO).replace(/\D/g, '').slice(0, 8) + "'" : "NULL" }};
DECLARE @RNTRC VARCHAR(40) = {{ $json.RNTRC ? "'" + String($json.RNTRC).replaceAll("'", "''").slice(0, 40) + "'" : "NULL" }};
DECLARE @ApoliceSeguro VARCHAR(80) = {{ $json.APOLICE_SEGURO ? "'" + String($json.APOLICE_SEGURO).replaceAll("'", "''").slice(0, 80) + "'" : "NULL" }};
DECLARE @CIOT VARCHAR(80) = {{ $json.CIOT ? "'" + String($json.CIOT).replaceAll("'", "''").slice(0, 80) + "'" : "NULL" }};

IF @NotaFiscal IS NULL OR @NotaFiscal = 0 THROW 51001, 'MDF-e autorizado no Hub sem numero fiscal para gravar no Decis.', 1;
IF @ChaveAcesso IS NULL OR LTRIM(RTRIM(@ChaveAcesso)) = '' THROW 51002, 'MDF-e autorizado no Hub sem chave de acesso para gravar no Decis.', 1;
IF @Protocolo IS NULL OR LTRIM(RTRIM(@Protocolo)) = '' THROW 51003, 'MDF-e autorizado no Hub sem protocolo de autorizacao para gravar no Decis.', 1;
IF @XmlAutorizado IS NULL OR LTRIM(RTRIM(@XmlAutorizado)) = '' THROW 51004, 'MDF-e autorizado no Hub sem XML autorizado para gravar no Decis.', 1;
IF @Veiculo IS NULL OR @Veiculo = 0 THROW 51006, 'Veiculo da carga sem codigo Decis para gravar o MDF-e.', 1;
IF @Condutor IS NULL OR @Condutor = 0 THROW 51007, 'Motorista da carga sem codigo Decis para gravar o MDF-e.', 1;

DECLARE @PessoaNome VARCHAR(180) = NULL;
DECLARE @PessoaDoc VARCHAR(30) = NULL;
DECLARE @PessoaCep INT = NULL;
DECLARE @PessoaMunicipio VARCHAR(120) = NULL;
DECLARE @PessoaBairro VARCHAR(120) = NULL;
DECLARE @PessoaUf VARCHAR(2) = NULL;
DECLARE @PessoaCodigoMunicipio INT = NULL;

SELECT TOP 1
  @PessoaNome = NULLIF(RTRIM(ISNULL(P.NOME, '')), ''),
  @PessoaDoc = NULLIF(RTRIM(ISNULL(COALESCE(PF.CPF, PJ.CNPJ), '')), ''),
  @PessoaCep = E.CEP,
  @PessoaMunicipio = NULLIF(RTRIM(ISNULL(E.CIDADE, '')), ''),
  @PessoaBairro = NULLIF(RTRIM(ISNULL(E.BAIRRO, '')), ''),
  @PessoaUf = NULLIF(RTRIM(ISNULL(E.UF, '')), ''),
  @PessoaCodigoMunicipio = E.CODIGOMUNICIPIO
FROM CGPESSOA P WITH (NOLOCK)
LEFT JOIN CGFISICA PF WITH (NOLOCK) ON PF.PESSOA = P.PESSOA
LEFT JOIN CGJURIDICA PJ WITH (NOLOCK) ON PJ.PESSOA = P.PESSOA
OUTER APPLY (
  SELECT TOP 1 E1.CEP, E1.CIDADE, E1.BAIRRO, E1.UF, E1.CODIGOMUNICIPIO
  FROM CGENDERECO E1 WITH (NOLOCK)
  WHERE E1.PESSOA = P.PESSOA
  ORDER BY E1.TIPO_ENDERECO
) E
WHERE P.PESSOA = @Pessoa;

IF @PessoaNome IS NULL THROW 51008, 'Pessoa do MDF-e nao localizada no Decis.', 1;

IF OBJECT_ID('tempdb..#DocsMdfe') IS NOT NULL DROP TABLE #DocsMdfe;
CREATE TABLE #DocsMdfe (
  SequenciaDocumento INT NOT NULL,
  chaveAcesso VARCHAR(80) NULL,
  ValorCarga NUMERIC(15,4) NULL,
  PesoCarga NUMERIC(15,4) NULL,
  TipoDocumento INT NULL,
  MunicipioDescarregamento INT NULL
);

{{ (() => {
  const sql = (valor) => valor === null || valor === undefined || valor === '' ? 'NULL' : "'" + String(valor).replace(/\u0000/g, '').replace(/[\u0001-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g, '').replace(/'/g, "''") + "'";
  const num = (valor, padrao = 0) => {
    const n = Number(valor);
    return Number.isFinite(n) ? String(n) : String(padrao);
  };
  const notas = Array.isArray($json.NOTAS_DECIS) ? $json.NOTAS_DECIS : [];
  if (!notas.length) return "THROW 51009, 'MDF-e sem notas para gravar no Decis.', 1;";
  return `INSERT INTO #DocsMdfe (SequenciaDocumento, chaveAcesso, ValorCarga, PesoCarga, TipoDocumento, MunicipioDescarregamento) VALUES\n${notas.map((nota, indice) => `(${indice + 1}, ${sql(nota.chave_acesso)}, ${num(nota.valor_total)}, ${num(nota.peso_carga)}, NULL, ${num(nota.municipio_descarregamento)})`).join(",\n")};`;
})() }}

IF EXISTS (
  SELECT 1
  FROM #DocsMdfe D
  OUTER APPLY (
    SELECT TOP 1 NE.EMPRESA, NE.FILIAL, NE.ENTRADA_SAIDA, NE.PESSOA, NE.NOTA_FISCAL, NE.SERIE, NE.CHAVEACESSO
    FROM VDNOTAELETRONICA NE WITH (NOLOCK)
    WHERE NE.CHAVEACESSO = D.chaveAcesso
    ORDER BY NE.DATAHORAALTERACAO DESC
  ) NE
  WHERE NE.CHAVEACESSO IS NULL OR NE.NOTA_FISCAL IS NULL OR NE.PESSOA IS NULL
)
  THROW 51005, 'Nao foi possivel localizar no Decis uma ou mais NF-e do MDF-e pela chave de acesso.', 1;

UPDATE VDNOTAC
   SET MOVIMENTACAO_FISCAL = @MovimentacaoFiscal,
       DATA_EMISSAO = @DataEmissao,
       DATA_MOVIMENTACAO = @DataEmissao,
       VALOR_SERVICO = 0,
       VALOR_PRODUTO = 0,
       VALOR_DESCONTO = NULL,
       VALOR_DESCONTO_ITEM = NULL,
       VALOR_OUTRAS_DESPESAS = 0,
       PERC_DESCONTO = NULL,
       VALOR_SEGURO = 0,
       QUANTIDADE_PECAS = NULL,
       VALOR_TOTAL = @ValorTotal,
       VALOR_BASE_ICMS = 0,
       VALOR_ISENTO_ICMS = NULL,
       VALOR_OUTROS_ICMS = NULL,
       ALIQUOTA_ICMS = NULL,
       VALOR_ICMS = 0,
       VALOR_BASE_SUBS_TRIB = 0,
       VALOR_SUBS_TRIB = 0,
       VALOR_BASE_IPI = NULL,
       VALOR_ISENTO_IPI = NULL,
       VALOR_OUTROS_IPI = NULL,
       VALOR_IPI = 0,
       VALOR_BASE_ISS = NULL,
       VALOR_ISS = 0,
       ALIQUOTA_ISS = NULL,
       TIPO_FRETE = 1,
       VALOR_FRETE = 0,
       TRANSPORTADORA = NULL,
       REDESPACHO = NULL,
       FORMA_PGTO = NULL,
       PESO_BRUTO = @PesoTotal,
       PESO_LIQUIDO = @PesoTotal,
       MOEDA = NULL,
       DATA_ALTERACAO = @Agora,
       USUARIO_ALTERACAO = @Usuario,
       VALOR_DESCONTO_SERVICO = NULL,
       QTDE_VOLUMES = @QtdVolumes,
       ESPECIE = NULL,
       MARCA = NULL,
       NUMERO = NULL,
       BAIRRO = @PessoaBairro,
       CEP = @PessoaCep,
       MUNICIPIO = @PessoaMunicipio,
       FONE = NULL,
       UF = @PessoaUf,
       CNPJ = @PessoaDoc,
       NATUREZA = 'MANIFESTO ELETRONICO DE DOCUMENTOS FISCAIS',
       INSCR_ESTADUAL = NULL,
       INSCR_SUBST_TRIB = NULL,
       NOME_TRANSP = NULL,
       ENDERECO_TRANSP = NULL,
       PLACA_TRANSP = NULL,
       UF_VEICULO_TRANSP = NULL,
       CNPF_TRANSP = NULL,
       MUNICIPIO_TRANSP = NULL,
       UF_TRANSP = NULL,
       INSCR_ESTADUAL_TRANSP = NULL,
       FLAG_FINANCEIRO = 'R',
       FLAG_CANCELADO = 'N',
       ENDERECO = NULL,
       PEDIDO = NULL,
       ROMANEIO = NULL,
       VENDEDOR = NULL,
       FLAG_ESTOQUE = 'N',
       NOMEPESSOA = @PessoaNome,
       INSTRUCAO_PROCESSADA = NULL,
       OBSERVACAO = NULL,
       DADOS_ADICIONAIS = NULL,
       USUARIOIMPRESSAO = NULL,
       CODIGOMUNICIPIO = @PessoaCodigoMunicipio,
       CODIGOACESSO = @ChaveAcesso,
       FLAGFRETEINCLUIVALORTOTAL = 1,
       NUMEROENDERECO = NULL,
       FLAGGERADOFINANCEIRO = NULL,
       Exportado = NULL,
       ModeloDocumento = 58,
       CalculoAutomatico = NULL,
       FlagEmissaoPropria = NULL,
       NumeroDocumentoImportacao = NULL,
       DataRegisto = NULL,
       CodigoExportador = NULL,
       UFDesembaracoAduaneiro = NULL,
       LocalDesembaracoAduaneiro = NULL,
       DataDesembaracoRegisto = NULL,
       ComentarioInterno = NULL,
       Pais = NULL,
       ValorTotalTributacao = NULL,
       unidade = NULL,
       FlagPerfilPessoa = NULL,
       FlagIndicadorPresenca = NULL,
       FlagInclusao = NULL,
       TipoInscricaoEstadual = NULL,
       TipoContabilizacao = NULL,
       Complemento = NULL,
       MunicipioOrigem = NULL,
       MunicipioDestino = NULL,
       FilialEstoque = NULL,
       OBSERVACAOAUX = NULL,
       DADOS_ADICIONAISAUX = NULL,
       nomepessoaX = NULL,
       DataHoraConferencia = NULL,
       UsuarioConferencia = NULL,
       FlagFinalidade = NULL,
       CNPJIntermediarioFinanceiro = NULL,
       IdentificadorIntermediario = NULL,
       IdentificadorPresenca = NULL,
       FlagIntermediador = NULL,
       CodigoObra = NULL,
       ART = NULL,
       ValorFinanceiroContabil = NULL
 WHERE EMPRESA = @Empresa AND FILIAL = @Filial AND ENTRADA_SAIDA = @EntradaSaida
   AND PESSOA = @Pessoa AND NOTA_FISCAL = @NotaFiscal AND SERIE = @Serie;

IF @@ROWCOUNT = 0
BEGIN
  INSERT INTO VDNOTAC (
    EMPRESA, FILIAL, ENTRADA_SAIDA, PESSOA, NOTA_FISCAL, SERIE, MOVIMENTACAO_FISCAL,
    DATA_EMISSAO, DATA_MOVIMENTACAO, VALOR_SERVICO, VALOR_PRODUTO, VALOR_DESCONTO,
    VALOR_DESCONTO_ITEM, VALOR_OUTRAS_DESPESAS, PERC_DESCONTO, VALOR_SEGURO,
    QUANTIDADE_PECAS, VALOR_TOTAL, VALOR_BASE_ICMS, VALOR_ISENTO_ICMS, VALOR_OUTROS_ICMS,
    ALIQUOTA_ICMS, VALOR_ICMS, VALOR_BASE_SUBS_TRIB, VALOR_SUBS_TRIB, VALOR_BASE_IPI,
    VALOR_ISENTO_IPI, VALOR_OUTROS_IPI, VALOR_IPI, VALOR_BASE_ISS, VALOR_ISS,
    ALIQUOTA_ISS, TIPO_FRETE, VALOR_FRETE, TRANSPORTADORA, REDESPACHO, FORMA_PGTO,
    PESO_BRUTO, PESO_LIQUIDO, MOEDA, DATA_INCLUSAO, USUARIO_INCLUSAO, DATA_ALTERACAO,
    USUARIO_ALTERACAO, VALOR_DESCONTO_SERVICO, QTDE_VOLUMES, ESPECIE, MARCA, NUMERO,
    BAIRRO, CEP, MUNICIPIO, FONE, UF, CNPJ, NATUREZA, INSCR_ESTADUAL, INSCR_SUBST_TRIB,
    NOME_TRANSP, ENDERECO_TRANSP, PLACA_TRANSP, UF_VEICULO_TRANSP, CNPF_TRANSP,
    MUNICIPIO_TRANSP, UF_TRANSP, INSCR_ESTADUAL_TRANSP, FLAG_FINANCEIRO, FLAG_CANCELADO,
    ENDERECO, PEDIDO, ROMANEIO, VENDEDOR, FLAG_ESTOQUE, NOMEPESSOA, INSTRUCAO_PROCESSADA,
    OBSERVACAO, DADOS_ADICIONAIS, USUARIOIMPRESSAO, CODIGOMUNICIPIO, CODIGOACESSO,
    FLAGFRETEINCLUIVALORTOTAL, NUMEROENDERECO, FLAGGERADOFINANCEIRO, Exportado,
    ModeloDocumento, CalculoAutomatico, FlagEmissaoPropria, NumeroDocumentoImportacao,
    DataRegisto, CodigoExportador, UFDesembaracoAduaneiro, LocalDesembaracoAduaneiro,
    DataDesembaracoRegisto, ComentarioInterno, Pais, ValorTotalTributacao, unidade,
    FlagPerfilPessoa, FlagIndicadorPresenca, FlagInclusao, TipoInscricaoEstadual,
    TipoContabilizacao, Complemento, MunicipioOrigem, MunicipioDestino, FilialEstoque,
    OBSERVACAOAUX, DADOS_ADICIONAISAUX, nomepessoaX, DataHoraConferencia, UsuarioConferencia,
    FlagFinalidade, CNPJIntermediarioFinanceiro, IdentificadorIntermediario,
    IdentificadorPresenca, FlagIntermediador, CodigoObra, ART, ValorFinanceiroContabil
  ) VALUES (
    @Empresa, @Filial, @EntradaSaida, @Pessoa, @NotaFiscal, @Serie, @MovimentacaoFiscal,
    @DataEmissao, @DataEmissao, 0, 0, NULL,
    NULL, 0, NULL, 0,
    NULL, @ValorTotal, 0, NULL, NULL,
    NULL, 0, 0, 0, NULL,
    NULL, NULL, 0, NULL, 0,
    NULL, 1, 0, NULL, NULL, NULL,
    @PesoTotal, @PesoTotal, NULL, @Agora, @Usuario, @Agora,
    @Usuario, NULL, @QtdVolumes, NULL, NULL, NULL,
    @PessoaBairro, @PessoaCep, @PessoaMunicipio, NULL, @PessoaUf, @PessoaDoc,
    'MANIFESTO ELETRONICO DE DOCUMENTOS FISCAIS', NULL, NULL,
    NULL, NULL, NULL, NULL, NULL,
    NULL, NULL, NULL, 'R', 'N',
    NULL, NULL, NULL, NULL, 'N', @PessoaNome, NULL,
    NULL, NULL, NULL, @PessoaCodigoMunicipio, @ChaveAcesso,
    1, NULL, NULL, NULL,
    58, NULL, NULL, NULL,
    NULL, NULL, NULL, NULL,
    NULL, NULL, NULL, NULL, NULL,
    NULL, NULL, NULL, NULL,
    NULL, NULL, NULL, NULL, NULL,
    NULL, NULL, NULL, NULL, NULL,
    NULL, NULL, NULL,
    NULL, NULL, NULL, NULL, NULL
  );
END;

UPDATE VDNOTAELETRONICA
   SET XMLAUTORIZADO = @XmlAutorizado,
       LOTE = NULL,
       CHAVEACESSO = @ChaveAcesso,
       XMLRETORNO = @XmlRetorno,
       PROTOCOLOENVIO = @Protocolo,
       NOMECERTIFICADO = NULL,
       RESPOSTARECEITA = @RespostaReceita,
       SERVIDORWEBSERVICE = NULL,
       SERVIDORENTREGA = NULL,
       USUARIOALTERACAO = @Usuario,
       DATAHORAALTERACAO = @Agora,
       PROTOCOLORETORNO = @Protocolo,
       codigobarras = @ChaveAcesso,
       ALTERACAO = NULL,
       VERSAOMODULO = NULL,
       DATAHORAENVIO = @DataEmissao,
       CodigoRetorno = @CodigoRetorno,
       TipoEmissao = 1,
       NumeroRPS = NULL,
       CodigoAutomatico = NULL
 WHERE EMPRESA = @Empresa AND FILIAL = @Filial AND ENTRADA_SAIDA = @EntradaSaida
   AND PESSOA = @Pessoa AND NOTA_FISCAL = @NotaFiscal AND SERIE = @Serie AND SEQUENCIA = @Sequencia;

IF @@ROWCOUNT = 0
BEGIN
  INSERT INTO VDNOTAELETRONICA (
    EMPRESA, FILIAL, ENTRADA_SAIDA, PESSOA, NOTA_FISCAL, SERIE, SEQUENCIA,
    XMLAUTORIZADO, LOTE, CHAVEACESSO, XMLRETORNO, PROTOCOLOENVIO, NOMECERTIFICADO,
    RESPOSTARECEITA, SERVIDORWEBSERVICE, SERVIDORENTREGA, USUARIOINCLUSAO,
    DATAHORAINCLUSAO, USUARIOALTERACAO, DATAHORAALTERACAO, PROTOCOLORETORNO,
    codigobarras, ALTERACAO, VERSAOMODULO, DATAHORAENVIO, CodigoRetorno,
    TipoEmissao, NumeroRPS, CodigoAutomatico
  ) VALUES (
    @Empresa, @Filial, @EntradaSaida, @Pessoa, @NotaFiscal, @Serie, @Sequencia,
    @XmlAutorizado, NULL, @ChaveAcesso, @XmlRetorno, @Protocolo, NULL,
    @RespostaReceita, NULL, NULL, @Usuario,
    @Agora, @Usuario, @Agora, @Protocolo,
    @ChaveAcesso, NULL, NULL, @DataEmissao, @CodigoRetorno,
    1, NULL, NULL
  );
END;

UPDATE VDNotaMDFe
   SET TipoEmitente = @TipoEmitente,
       ModalidadeTransporte = @ModalidadeTransporte,
       UFCarregamento = @UFCarregamento,
       CodigoMunicipioCarregamento = @CodigoMunicipioCarregamento,
       Veiculo = @Veiculo,
       VeiculoReboque = NULL,
       TipoUnidadeTransporte = 1,
       PessoaValePedagio = NULL,
       UsuarioAlteracao = @Usuario,
       DataHoraAlteracao = @Agora,
       TipoCarga = @TipoCarga,
       CEPOrigem = @CEPOrigem,
       CEPDestino = @CEPDestino,
       PessoaResponsavelPagamento = NULL,
       RNTRC = @RNTRC,
       PessoaSeguradora = NULL,
       PessoaResponsavelSeguro = NULL,
       ApoliceSeguro = @ApoliceSeguro,
       CIOT = @CIOT,
       PessoaResponsavelCIOT = NULL,
       IDCARGAINT = @IdCargaInt
 WHERE Empresa = @Empresa AND Filial = @Filial AND Entrada_Saida = @EntradaSaida
   AND Pessoa = @Pessoa AND Nota_Fiscal = @NotaFiscal AND Serie = @Serie AND Sequencia = @Sequencia;

IF @@ROWCOUNT = 0
BEGIN
  INSERT INTO VDNotaMDFe (
    Empresa, Filial, Entrada_Saida, Pessoa, Nota_Fiscal, Serie, Sequencia,
    TipoEmitente, ModalidadeTransporte, UFCarregamento, CodigoMunicipioCarregamento,
    Veiculo, VeiculoReboque, TipoUnidadeTransporte, PessoaValePedagio,
    UsuarioInclusao, DataHoraInclusao, UsuarioAlteracao, DataHoraAlteracao,
    TipoCarga, CEPOrigem, CEPDestino, PessoaResponsavelPagamento, RNTRC,
    PessoaSeguradora, PessoaResponsavelSeguro, ApoliceSeguro, CIOT,
    PessoaResponsavelCIOT, IDCARGAINT
  ) VALUES (
    @Empresa, @Filial, @EntradaSaida, @Pessoa, @NotaFiscal, @Serie, @Sequencia,
    @TipoEmitente, @ModalidadeTransporte, @UFCarregamento, @CodigoMunicipioCarregamento,
    @Veiculo, NULL, 1, NULL,
    @Usuario, @Agora, @Usuario, @Agora,
    @TipoCarga, @CEPOrigem, @CEPDestino, NULL, @RNTRC,
    NULL, NULL, @ApoliceSeguro, @CIOT,
    NULL, @IdCargaInt
  );
END;

DELETE FROM VDNotaMDFeCarregamento WHERE Empresa = @Empresa AND Filial = @Filial AND Entrada_Saida = @EntradaSaida AND Pessoa = @Pessoa AND Nota_Fiscal = @NotaFiscal AND Serie = @Serie AND Sequencia = @Sequencia;
DELETE FROM VDNotaMDFeDescarregamento WHERE Empresa = @Empresa AND Filial = @Filial AND Entrada_Saida = @EntradaSaida AND Pessoa = @Pessoa AND Nota_Fiscal = @NotaFiscal AND Serie = @Serie AND Sequencia = @Sequencia;
DELETE FROM VDNotaMDFePercurso WHERE Empresa = @Empresa AND Filial = @Filial AND Entrada_Saida = @EntradaSaida AND Pessoa = @Pessoa AND Nota_Fiscal = @NotaFiscal AND Serie = @Serie AND Sequencia = @Sequencia;
DELETE FROM VDNotaMDFeDocumento WHERE Empresa = @Empresa AND Filial = @Filial AND Entrada_Saida = @EntradaSaida AND Pessoa = @Pessoa AND Nota_Fiscal = @NotaFiscal AND Serie = @Serie AND Sequencia = @Sequencia;
DELETE FROM VDNotaMDFeCondutor WHERE Empresa = @Empresa AND Filial = @Filial AND Entrada_Saida = @EntradaSaida AND Pessoa = @Pessoa AND Nota_Fiscal = @NotaFiscal AND Serie = @Serie AND Sequencia = @Sequencia;
DELETE FROM VDNotaMDFeAverbacaoSeguro WHERE Empresa = @Empresa AND Filial = @Filial AND Entrada_Saida = @EntradaSaida AND Pessoa = @Pessoa AND Nota_Fiscal = @NotaFiscal AND Serie = @Serie AND Sequencia = @Sequencia;

INSERT INTO VDNotaMDFeCarregamento (
  Empresa, Filial, Entrada_Saida, Pessoa, Nota_Fiscal, Serie, Sequencia,
  SequenciaCarregamento, Municipio, UsuarioInclusao, DataHoraInclusao,
  UsuarioAlteracao, DataHoraAlteracao
) VALUES (
  @Empresa, @Filial, @EntradaSaida, @Pessoa, @NotaFiscal, @Serie, @Sequencia,
  1, @CodigoMunicipioCarregamento, @Usuario, @Agora,
  NULL, NULL
);

{{ (() => {
  const numeros = [];
  const vistos = new Set();
  for (const item of Array.isArray($json.DESCARREGAMENTOS_DECIS) ? $json.DESCARREGAMENTOS_DECIS : []) {
    const municipio = Number(item?.municipio ?? 0);
    if (municipio && !vistos.has(municipio)) {
      vistos.add(municipio);
      numeros.push(municipio);
    }
  }
  if (!numeros.length) return "-- Sem municipios de descarregamento para inserir.";
  return `INSERT INTO VDNotaMDFeDescarregamento (
  Empresa, Filial, Entrada_Saida, Pessoa, Nota_Fiscal, Serie, Sequencia,
  SequenciaDescarregamento, Municipio, UsuarioInclusao, DataHoraInclusao,
  UsuarioAlteracao, DataHoraAlteracao
) VALUES\n${numeros.map((municipio, indice) => `(@Empresa, @Filial, @EntradaSaida, @Pessoa, @NotaFiscal, @Serie, @Sequencia, ${indice + 1}, ${municipio}, @Usuario, @Agora, NULL, NULL)`).join(",\n")};`;
})() }}

{{ (() => {
  const percurso = Array.isArray($json.PERCURSO_UFS) ? $json.PERCURSO_UFS : [];
  const ufs = [];
  const vistos = new Set();
  for (const item of percurso) {
    const uf = String(typeof item === 'string' ? item : item?.uf ?? item?.uf_percurso ?? '').replace(/'/g, "''").trim().toUpperCase().slice(0, 2);
    if (uf && !vistos.has(uf)) {
      vistos.add(uf);
      ufs.push(uf);
    }
  }
  if (!ufs.length) return "-- Sem UFs de percurso para inserir.";
  return `INSERT INTO VDNotaMDFePercurso (
  Empresa, Filial, Entrada_Saida, Pessoa, Nota_Fiscal, Serie, Sequencia,
  SequenciaPercurso, UF, UsuarioInclusao, DataHoraInclusao,
  UsuarioAlteracao, DataHoraAlteracao
) VALUES\n${ufs.map((uf, indice) => `(@Empresa, @Filial, @EntradaSaida, @Pessoa, @NotaFiscal, @Serie, @Sequencia, ${indice + 1}, '${uf}', @Usuario, @Agora, @Usuario, @Agora)`).join(",\n")};`;
})() }}

INSERT INTO VDNotaMDFeDocumento (
  Empresa, Filial, Entrada_Saida, Pessoa, Nota_Fiscal, Serie, Sequencia,
  SequenciaDocumento, chaveAcesso, ValorCarga, PesoCarga, TipoDocumento,
  UsuarioInclusao, DataHoraInclusao, UsuarioAlteracao, DataHoraAlteracao,
  EmpresaDocumento, FilialDocumento, EntradaSaidaDocumento, PessoaDocumento,
  NotaFiscalDocumento, SerieDocumento, MunicipioDescarregamento
)
SELECT
  @Empresa, @Filial, @EntradaSaida, @Pessoa, @NotaFiscal, @Serie, @Sequencia,
  D.SequenciaDocumento, D.chaveAcesso, D.ValorCarga, D.PesoCarga, D.TipoDocumento,
  @Usuario, @Agora, NULL, NULL,
  NE.EMPRESA, NE.FILIAL, NE.ENTRADA_SAIDA, NE.PESSOA,
  NE.NOTA_FISCAL, NE.SERIE, D.MunicipioDescarregamento
FROM #DocsMdfe D
CROSS APPLY (
  SELECT TOP 1 NE.EMPRESA, NE.FILIAL, NE.ENTRADA_SAIDA, NE.PESSOA, NE.NOTA_FISCAL, NE.SERIE
  FROM VDNOTAELETRONICA NE WITH (NOLOCK)
  WHERE NE.CHAVEACESSO = D.chaveAcesso
  ORDER BY NE.DATAHORAALTERACAO DESC
) NE;

INSERT INTO VDNotaMDFeCondutor (
  Empresa, Filial, Entrada_Saida, Pessoa, Nota_Fiscal, Serie, Sequencia,
  SequenciaCondutor, Condutor, NomeCondutor, TipoCondutor, CPF,
  UsuarioInclusao, DataHoraInclusao, UsuarioAlteracao, DataHoraAlteracao
) VALUES (
  @Empresa, @Filial, @EntradaSaida, @Pessoa, @NotaFiscal, @Serie, @Sequencia,
  1, @Condutor, @NomeCondutor, NULL, @CpfCondutor,
  @Usuario, @Agora, NULL, NULL
);

INSERT INTO VDNotaMDFeAverbacaoSeguro (
  Empresa, Filial, Entrada_Saida, Pessoa, Nota_Fiscal, Serie, Sequencia,
  SequenciaAverbacao, Averbacao, UsuarioInclusao, DataHoraInclusao,
  UsuarioAlteracao, DataHoraAlteracao
) VALUES (
  @Empresa, @Filial, @EntradaSaida, @Pessoa, @NotaFiscal, @Serie, @Sequencia,
  1, NULL, @Usuario, @Agora,
  NULL, NULL
);

COMMIT TRAN;

SELECT
  {{ Number($json.SOLICITACAO_ID ?? 0) }} AS SOLICITACAO_ID,
  @Empresa AS EMPRESA,
  @Filial AS FILIAL,
  @Pessoa AS PESSOA,
  @NotaFiscal AS NOTA_FISCAL,
  @Serie AS SERIE,
  @Sequencia AS SEQUENCIA,
  @IdCargaInt AS IDCARGAINT;

-- ============================================================-- UPDATE 5 - ERP CONFIRMAR QUE IMPORTOU O MDF-E DO HUB
-- Rodar no Control S Hub depois que o ERP gravar o MDF-e com sucesso.
-- ============================================================

UPDATE public.logistica_solicitacoes_mdfe
SET enviado_erp = TRUE,
    enviado_erp_em = NOW(),
    payload_integracao = COALESCE(payload_integracao, '{}'::JSONB) || jsonb_build_object(
      'retornoErp', {{ "'" + JSON.stringify($json).replaceAll("'", "''") + "'::JSONB" }},
      'confirmadoEm', NOW()
    )
WHERE id = {{ $json.SOLICITACAO_ID }}
  AND liberado_erp = TRUE
  AND enviado_erp = FALSE
  AND excluido = FALSE;

