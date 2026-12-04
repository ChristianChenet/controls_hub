# Dashboard Estoque do CD

Este dashboard foi criado no modulo Business Intelligence como painel nativo, com dados ficticios para avaliacao e estrutura pronta para trocar a origem pelo Decis.

## Servicos e consultas pendentes

- Substituir a CTE `BASE_PRODUTOS` das consultas `Estoque CD - ...` por consultas reais no SQL Server Decis.
- Manter os aliases retornados nas consultas para preservar widgets, filtros, mapa e exportacoes.
- Garantir na consulta real e na aplicacao a regra `saldo_estoque > 0`.
- Integrar os campos de produto, estoque, localizacao, numero de serie, giro e agregacoes por endereco.

## Parametros usados pelos filtros

- `:busca_rapida`
- `:numero_serie`
- `:modelo`
- `:produto_codigo`
- `:produto_descricao`
- `:marca`
- `:endereco`
- `:barracao`
- `:setor`
- `:com_localizacao`
- `:sem_localizacao`
- `:com_giro`
- `:sem_giro`
- `:classificacao_detalhada_giro`
- `:categoria`
- `:saldo_minimo`
- `:valor_minimo`
- `:volume_minimo`
- `:dias_sem_venda`
- `:vendas_90_dias`
- `:situacao_ocupacao`
- `:dimensoes_completas`
- `:dimensoes_incompletas`
- `:com_numero_serie`
- `:sem_numero_serie`

## Aliases principais esperados

- Produto e estoque: `empresa_id`, `estabelecimento_id`, `deposito_id`, `deposito_nome`, `produto_id`, `produto_codigo`, `produto_descricao`, `produto_modelo`, `marca_id`, `marca_nome`, `categoria_id`, `categoria_nome`, `unidade`, `saldo_estoque`, `saldo_disponivel`, `saldo_reservado`, `valor_unitario`, `valor_total_estoque`.
- Valor financeiro: `valor_unitario` e `valor_total_estoque` representam custo do estoque. Para a visao de sem giro, exibir tambem o valor parado em preco de venda quando o Decis fornecer esse campo.
- Dimensoes e ocupacao: `comprimento_cm`, `largura_cm`, `altura_cm`, `volume_unitario_m3`, `volume_total_m3`, `peso_unitario_kg`, `peso_total_kg`, `dimensoes_completas`.
- Localizacao: `localizacao_id`, `endereco_completo`, `setor`, `rua`, `coluna`, `nivel`, `posicao`, `tipo_estrutura`, `localizacao_valida`, `localizacao_bloqueada`, `capacidade_volume_m3`, `capacidade_util_volume_m3`, `capacidade_peso_kg`, `quantidade_posicoes_palete`, `fator_aproveitamento`, `ocupacao_percentual`.
- Estrutura fisica do mapa: `estrutura_mapa_id`, `barracao`, `setor`, `rua`, `colunas`, `niveis`, `posicoes_por_nivel`, `largura_coluna_cm`, `profundidade_coluna_cm`, `altura_nivel_cm`, `capacidade_util_coluna_m3`, `capacidade_peso_coluna_kg`, `bloqueada`.
- Numero de serie: `numeros_serie`, `quantidade_numeros_serie`, `data_ultima_movimentacao_numero_serie`.
- Giro: `data_ultima_venda`, `dias_sem_venda`, `quantidade_vendas_ultimos_90_dias`, `quantidade_vendida_ultimos_90_dias`, `valor_vendido_ultimos_90_dias`, `classificacao_giro`, `classificacao_detalhada_giro`, `motivo_classificacao_giro`.

## Regra de giro

Parametros centralizados nas consultas:

- `periodo_analise_giro_dias = 90`
- `limite_vendas_sem_giro = 3`

Produto sem giro:

- nunca vendido; ou
- ultima venda anterior a 90 dias; ou
- ate 3 vendas nos ultimos 90 dias.

## Estrutura fisica do mapa

Na versao com mocks, o cadastro completo do mapa fica separado da consulta de estoque e pode ser editado na tela do mapa 3D. O formato temporario aceita uma rua por linha:

```text
barracao=Barracao 01; rua=R01; setor=S1; colunas=8; niveis=4; posicoes=3; largura_cm=120; profundidade_cm=110; altura_nivel_cm=95; capacidade_m3=1.25
```

Ao integrar com o Decis/ERP, este cadastro deve vir de uma tabela propria de estrutura fisica do CD ou de uma consulta equivalente. A consulta de estoque informa somente saldos e produtos; a consulta de estrutura informa todas as posicoes existentes, inclusive livres.

## Observacoes

- Numero de serie fica em array para nao multiplicar saldo, valor ou volume.
- Produtos sem localizacao entram nos totais e tabelas, mas nao sao desenhados no mapa.
- Enderecos sem capacidade exibem volume conhecido e nao calculam percentual falso.
- O estoque geral deve ser avaliado a custo. Na analise de sem giro, o indicador financeiro deve comunicar o valor parado em preco de venda.
