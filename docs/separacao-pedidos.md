# Separação de pedidos — Logística / Estoque

Implementação: 24/11/2026. Rota: `/Logistica/Separacao`.

## Operação

1. Na aba **Aguardando início**, filtre e selecione os pedidos.
2. A seleção reúne todos os lotes atualmente liberados de cada pedido. Partes ainda fora do fluxo não impedem a separação das partes liberadas.
3. Informe os separadores e a previsão de coleta, se desejar. Nomes são armazenados em caixa alta; os recentes podem ser reutilizados.
4. Gere a prévia, imprima e clique em **Confirmar impressão e iniciar separação**. Gerar a prévia não modifica o Decis. O navegador não informa se a impressão física foi concluída; por isso a confirmação é explícita.
5. Em **Em separação**, é possível reimprimir, alterar separadores/coleta e retirar da separação. A retirada restaura o estágio anterior de cada item, sem alterar quantidades ou saldos.

## Relatório

Primeiras páginas: mapa consolidado por código, descrição, modelo e EAN, quantidade total, filial de estoque e espaço para marcar OK. Páginas seguintes: pedidos agrupados por transportadora. Cabeçalho com logo, documento, usuário, data/hora, separadores e coleta. Relatórios extensos continuam em novas páginas sem truncar produtos.

## Elegibilidade e consistência

A consulta utiliza a chave interna do pedido, empresa, lote e sequência do item. O número visível do pedido pode se repetir entre filiais. Considera lotes ativos, estágios liberados 301/351/352/401 ou em separação 451, histórico nativo, devoluções efetivadas 2908 e documentos não cancelados. Quantidades já avançadas para carga, MDF-e, EDI ou CT-e são excluídas da fila. A correspondência documental usa filial, série, número e vínculo explícito ao lote/item.

Antes de iniciar ou retirar, os itens são consultados novamente e comparados com a impressão. Mudanças no pedido invalidam a operação. As confirmações utilizam travas por pedido, transação serializável no Decis e identificador idempotente. Se a gravação no Decis concluir e houver falha posterior no Hub, a mesma confirmação recupera o histórico sem duplicar o lançamento.

## Dados alterados

Decis: `VDPVendaLoteItem` (estágio/usuário/data), `VDPVENDAI` (estágio/usuário/data), `VDPVendaLote` (usuário/data/entrada na etapa quando uniforme), `VDPVendaLoteHistorico` (evento 200, anterior/atual, usuário e observação). Histórico marcado com `[CSH-SEP:UUID]`. Não altera estoque, quantidades ou valores. Exige usuário Decis configurado e matrícula válida em `SGUSUARIO`.

Hub: `logistica_separacao_impressoes`, `logistica_separacao_pedidos`, `logistica_separacao_operacoes`, `logistica_separacao_eventos`. Registra preparação, cancelamento, início, reimpressão, alterações de separadores/coleta, retirada e conflitos. Mantém o documento e os dados históricos imutáveis. O histórico também aparece no Workflow — Expedição, com os lotes participantes, produtos e informações da operação.

Direitos: `LOGISTICA_SEPARACAO_CONSULTAR` e `LOGISTICA_SEPARACAO_OPERAR`. A migração 102 segue os direitos já existentes de consulta/alteração de estoque, preservando permissões explícitas.

## Validação

TypeScript frontend/backend sem erros nos arquivos alterados. Comparação da fila com o Workflow em 24/11: 22 pedidos/lotes, 1.048 unidades, sem diferenças (fotografia dos dados naquele momento). Testes de preparação, confirmação idempotente, cancelamento, reimpressão, edição, retirada e histórico executados com rollback no Decis e no PostgreSQL: nenhum pedido de teste foi alterado permanentemente. Interface desktop/mobile e PDF validados em navegador; relatório normal de 3 páginas e teste de conteúdo extenso de 40 páginas. Impressora física não foi acionada nos testes.
