# Business Intelligence: importacao de dashboard JSON

O importador valida o arquivo antes de gravar qualquer dashboard. Quando o JSON e valido, a tela apresenta uma previa das paginas e dos componentes; a importacao somente acontece depois da confirmacao.

## Estrutura minima

### Cores dos widgets

Cada widget aceita `cor_principal` (cor do card ou serie) e `cor_fonte` (texto), em hexadecimal `#RRGGBB`. Exemplo: `"cor_principal": "#333333", "cor_fonte": "#ffffff"`. A cor da fonte vale nas visoes normal e TV e acompanha a exportacao, importacao e duplicacao. Omita `cor_fonte` ou use `null` para manter o tema padrao; na edicao, marque **Usar padrao** para remover a personalizacao. O detalhe do widget continua com o tema proprio para preservar sua leitura.

```json
{
  "versao": 1,
  "tipo": "CONTROL_S_HUB_BI_DASHBOARD",
  "dashboard": {
    "nome": "Meu dashboard",
    "paginas": [
      { "id": 1, "nome": "Visao Geral", "ordem": 1, "layout_colunas": 15 }
    ],
    "filtros": [],
    "widgets": []
  },
  "consultas": []
}
```

Cada widget deve indicar `consulta_nome` com o mesmo nome de uma consulta do arquivo. Para vincular a pagina, use `pagina_nome` ou IDs existentes somente dentro do proprio JSON.

## Filtros configuraveis

Os filtros exibidos no painel lateral sao lidos de `dashboard.filtros`; o visualizador nao cria campos fixos. O `nome` do filtro deve coincidir com o parametro da consulta sem `:`.

Tipos suportados:

- `TEXTO`: pesquisa livre.
- `NUMERO`: entrada numerica.
- `DATA`: seletor de data.
- `BOOLEANO`: Todos, Sim ou Nao.
- `SELECAO_UNICA`: lista definida em `opcoes_json`.
- `SELECAO_MULTIPLA`: selecao com busca por codigo/nome e checkboxes.

Exemplo para conciliacao de NFS-e:

```json
"filtros": [
  { "nome": "nota", "label": "Numero da nota", "tipo": "TEXTO", "campo": "nota", "global": true, "ordem": 1 },
  { "nome": "fornecedor", "label": "Fornecedor", "tipo": "TEXTO", "campo": "nome_fornecedor", "global": true, "ordem": 2 },
  { "nome": "data_inicial", "label": "Data inicial", "tipo": "DATA", "campo": "data_emissao_nota", "global": true, "ordem": 3 },
  { "nome": "data_final", "label": "Data final", "tipo": "DATA", "campo": "data_emissao_nota", "global": true, "ordem": 4 },
  { "nome": "filial", "label": "Filial", "tipo": "NUMERO", "campo": "filial_nota", "global": true, "ordem": 5 }
]
```

Exemplo SQL Server correspondente:

```sql
WHERE (NULLIF(:nota, '') IS NULL OR CAST(NF.NOTA_FISCAL AS VARCHAR(30)) = :nota)
  AND (NULLIF(:fornecedor, '') IS NULL
       OR PF.NOME LIKE '%' + :fornecedor + '%'
       OR CAST(NF.PESSOA AS VARCHAR(30)) = :fornecedor)
  AND (NULLIF(:data_inicial, '') IS NULL OR CAST(NF.DATA_EMISSAO AS DATE) >= CAST(:data_inicial AS DATE))
  AND (NULLIF(:data_final, '') IS NULL OR CAST(NF.DATA_EMISSAO AS DATE) <= CAST(:data_final AS DATE))
  AND (NULLIF(:filial, '') IS NULL OR CAST(NF.FILIAL AS VARCHAR(30)) = :filial)
```

Para uma selecao fixa:

```json
{
  "nome": "situacao",
  "label": "Situacao",
  "tipo": "SELECAO_UNICA",
  "campo": "situacao",
  "opcoes_json": [
    { "valor": "ABERTO", "label": "Em aberto" },
    { "valor": "CONCLUIDO", "label": "Concluido" }
  ]
}
```

Os filtros sao enviados a todos os widgets do dashboard. Consultas que nao usam determinado parametro continuam funcionando normalmente.

## Acesso por vendedor ou departamento

O painel Acompanhamento Logistico (ID 2) usa o contrato abaixo. A regra vale para visualizacao normal, TV, detalhes e os dados exportados pelo detalhe. O backend resolve o acesso novamente em cada execucao, antes de consultar ou ler o cache.

- Sem `BI_VISUALIZAR_SOMENTE_PROPRIOS_DADOS`: pode selecionar varios vendedores e departamentos. Se ambos forem selecionados, aplica-se a intersecao: vendedor selecionado E departamento selecionado. Sem selecao, considera todos.
- Com a permissao: busca a pessoa ativa vinculada ao usuario em `frota_motoristas.usuario_id`. Se `vendedor = true`, fixa seu `codigo_decis`. Se nao for vendedor, fixa o `codigo_decis` do departamento ativo da pessoa, pertencente a empresa corrente.
- Os dois filtros ficam bloqueados para o usuario restrito. O servidor ignora selecoes enviadas pelo navegador e aplica o vinculo cadastrado.
- Usuario sem vinculo, vendedor sem codigo, departamento ausente/inativo ou mais de uma pessoa ativa vinculada recebe bloqueio com mensagem de cadastro. Nao ha retorno automatico para acesso livre.
- Administradores e superadministradores seguem o acesso integral previsto na plataforma; a lista de permissoes deles inclui todas as acoes automaticamente.
- As liberacoes do dashboard continuam obrigatorias, inclusive na execucao direta de um widget.

No JSON do dashboard, adicione:

```json
"filtros": [
  { "nome": "vendedores", "label": "Vendedores", "tipo": "SELECAO_MULTIPLA", "campo": "vendedor_id", "global": true, "ordem": 4, "opcoes_json": [] },
  { "nome": "departamentos", "label": "Departamentos", "tipo": "SELECAO_MULTIPLA", "campo": "departamento_id", "global": true, "ordem": 5, "opcoes_json": [] }
]
```

Esses nomes sao reservados ao contrato de acesso. As opcoes sao preenchidas pelo servidor com os cadastros ativos. Os vendedores usam `codigo_decis`, e nao o ID interno do motorista. O departamento vem de `frota_motoristas.departamento_id` vinculado a `frota_departamentos.id`; o parametro enviado a origem e `frota_departamentos.codigo_decis`.

Em **cada consulta** do arquivo, informe a configuracao e um marcador no WHERE, antes de GROUP BY, SUM, COUNT, TOP, ROW_NUMBER ou FOR JSON:

```json
{
  "nome": "Pedidos por vendedor",
  "fonte_dados_tipo": "SQLSERVER",
  "conexao_sqlserver_id": 1,
  "parametros_json": { "acesso_dados": { "versao": 1 } },
  "sql_consulta": "SELECT PVC.PEDIDO, PVC.VENDEDOR AS VENDEDOR_ID, PVC.DEPARTAMENTOVENDEDOR AS DEPARTAMENTO_ID, PVC.VALOR_TOTAL FROM VDPVENDAC PVC WITH (NOLOCK) WHERE /*BI_ESCOPO PVC.VENDEDOR PVC.DEPARTAMENTOVENDEDOR*/"
}
```

O primeiro identificador do marcador e a coluna de vendedor; o segundo e a de departamento. Aceitam-se `COLUNA` ou `ALIAS.COLUNA`. Os valores sao parametros SQL separados, nunca concatenacao de dados enviados pelo usuario. Nao use `:vendedor_id` opcional como substituto dessa protecao.

Em consultas com varias origens/CTEs, aplique o marcador em **todas as origens** que contribuem para valores, comparativos historicos e detalhes. Exemplo reutilizado pelo painel logistico:

```sql
FROM (
  SELECT PV_BI.*, DEP_BI.DESCRICAO AS BI_DEPARTAMENTO
  FROM VDPVENDAC PV_BI WITH (NOLOCK)
  LEFT JOIN CGDEPTO DEP_BI WITH (NOLOCK)
    ON DEP_BI.EMPRESA = PV_BI.EMPRESA
   AND DEP_BI.DEPARTAMENTO = PV_BI.DEPARTAMENTOVENDEDOR
  WHERE /*BI_ESCOPO PV_BI.VENDEDOR PV_BI.DEPARTAMENTOVENDEDOR*/
) PVC
```

O filtro acontece na origem, mesmo quando o resultado e agregado por transportadora ou quando vendedor/departamento nao sao colunas visiveis. Em consultas por nota fiscal, filtre tambem as notas por seu pedido vinculado. Preserve os filtros de negocio existentes, como filiais, estagios e departamentos fixos da rotina.

A importacao e o salvamento validam a configuracao e o marcador. Uma consulta sem suporte nao executa para usuario restrito: exibe erro, em vez de retornar dados de terceiros. O cache inclui os codigos e o escopo resolvidos no servidor; uma mudanca de vinculo/permissao usa outra chave.

Para habilitar outro dashboard, prepare todas as consultas, valide resultados livres e restritos, e so depois inclua os dois filtros. Se as consultas forem compartilhadas, crie copias para o painel que esta sendo adaptado. Exportar o dashboard preserva `parametros_json.acesso_dados`, os marcadores e os filtros; pode importar esse pacote em outra instalacao ajustando a conexao SQL Server.
