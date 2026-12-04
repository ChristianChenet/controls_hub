# Estoque fisico e armazenagem na Logistica

Implementacao inicial em `C:\Control S Hub`. Nao cria modulo novo.

## Dados e responsabilidades

- O produto continua sendo `produtos` do Cadastro Centralizado. Conjuntos ERP e kits nao sao listados como produto fisico.
- Codigo, descricao, referencia (`codigo_fabricante`) e EAN sao lidos desse cadastro. `logistica_produtos_wms` acrescenta a obrigatoriedade de EPC.
- Serie e EPC pertencem a uma unidade fisica de estoque; enderecos pertencem ao armazem. Um produto pode ocupar varias posicoes.
- EPC hexadecimal e normalizado para maiusculas, unico por empresa e identifica uma unidade. Sem EPC, a integracao exige identificador estavel da origem.
- Filial e barracao nao sao confundidos com empresa do portal. Toda consulta exige empresa ativa e permissao WMS.
- Recebimento, expedicao e ajuste do saldo oficial continuam no ERP. Finalizar contagem apenas registra divergencias.

## Endereco

Celula `2408`: lado 2 (esquerda), andar 4, apartamento 08.
Filial 11 + barracao 1 + prateleira C resulta em `F11B1C4082`.
O corredor e armazenado separadamente e nao integra o codigo visivel.
Localizacoes que produzam o mesmo codigo na mesma empresa sao rejeitadas.

## Rotinas

1. Produtos: consulta ao cadastro central e configuracao de EPC.
2. Estoque fisico: filtro por filial, produto, EAN, EPC, serie e localizacao; paginacao de 100 registros.
3. Enderecos: cadastro da estrutura e capacidade opcional em unidades.
4. Enderecamento: transferencia do estoque sem endereco para uma posicao real.
5. Movimentacoes: transferencia integral ou parcial; EPC/serie se move integralmente; historico com usuario, motivo e origem/destino.
6. Inventario: sessao sem lista predefinida; os itens sao incluidos durante a contagem.
7. Balanco: selecione os itens no estoque e crie a sessao antes de contar; itens fora do escopo sao rejeitados.
8. Mapa: vista em perspectiva 3D, rotacao e zoom, agrupada por filial/barracao/corredor/prateleira; clique na posicao para consultar produtos. Nao representa dimensoes em escala. Ate 2.000 posicoes por consulta; refine a filial e a pesquisa para armazens maiores. Capacidade desconhecida nao gera percentual ficticio.

Transferencias sao transacionais e idempotentes por UUID. Escritas sao serializadas por empresa para preservar o retrato da contagem. Inventario aberto bloqueia movimentos na filial; balanco bloqueia os itens definidos.

## Integracao Decis

`POST /api/logistica/wms/importar`, autenticado, permissao `LOGISTICA_WMS_INTEGRAR`.

```json
{
  "itens": [{
    "identificador": "identificador-estavel-do-registro-no-ERP",
    "produto_id": 123,
    "filial": "11",
    "endereco_id": null,
    "numero_serie": "",
    "epc": null,
    "quantidade": 10
  }]
}
```

Limite 1.000 registros por lote atomico. Repeticao atualiza o mesmo registro, sem somar saldos.
`produto_id` precisa ser resolvido pelo codigo do cadastro central; nao assumir que o ID do Decis e o ID do portal.
O endereco deve ser cadastrado antes de informar seu ID. Saldo zero e permitido e nao aparece na consulta operacional.
Uma carga ERP nao substitui silenciosamente estoque ja movimentado no WMS: retorna pendencia para conciliacao. Nenhum job periodico ERP foi ativado.

### Conector Decis publicado em 27/10/2026

Usa a conexao existente em `pim_conexoes_sqlserver`, sem nova credencial no navegador. A tela tem previa e sincronizacao manual, com permissao `LOGISTICA_WMS_INTEGRAR`.

- Produtos fisicos: `CEITEM`; insere os que faltam na tabela central `produtos`, sem sobrescrever conjuntos ou enriquecimento existente.
- EAN: `CECODIGOBARRAS`, tipo 2; referencia: tipo 4. Preenche apenas quando existe um unico valor para o produto, evitando escolher um codigo ambiguo.
- Estoque fisico: `CEMOVQTDEITEM`, `TIPO_QTDE = 9`, confirmado em `CETIPOQTDE`. Importa saldos positivos por produto/filial.
- Enderecos: `CECelula`, `CEArmazem`, `CECorredor`, `CEPrateleira`, `CGFILIAL`. Exige descricao, filial e celula coerentes com o padrao. Enderecos especiais ou ambiguos ficam pendentes.
- Existe serie/EPC em `CEMovimentacaoCelula`, mas ainda falta validar a regra do saldo atual das movimentacoes. Nao soma esse historico ao saldo fisico.

Carga inicial no servidor: 35.490 produtos inseridos, 2.820 enderecos validos, 10.278 saldos fisicos positivos. Os 854 conjuntos existentes mantiveram a mesma assinatura antes/depois.

Pendencias da origem: produtos 41142, 38188 e 34880 sem descricao valida; 213 enderecos especiais/fora do padrao; 9.620 registros de saldo negativo do tipo 9. Esses negativos nao foram convertidos em estoque positivo nem ajustados no ERP.

Os totais por filial ficam sem posicao atribuida ate a conciliacao por unidade. Endereco preferencial de um produto nao comprova onde esta toda a sua quantidade.

### Atualizacao selecionada e navegacao

As rotinas ficam no grupo Estoque da Logistica. Cadastros auxiliares, parametros e administracao ficam em Configuracoes. O historico de localizacoes e aberto por botao no estoque e nao tem menu lateral proprio.

Selecione produtos, linhas de estoque ou enderecos e abra Integracao Decis. A previa e a confirmacao enviam explicitamente o escopo e os IDs selecionados, com limite de 500 registros. No mapa, a integracao parte da posicao selecionada. Na contagem, o botao atualiza apenas os cadastros dos produtos listados, sem mexer nas quantidades contadas.

- Produtos: atualiza descricao interna, referencia e EAN quando o Decis fornece um valor valido. Nao substitui nome comercial, enriquecimento ou conjuntos.
- Estoque: registra o saldo ERP separado em `logistica_saldos_decis_wms`. Se o saldo local ja esta distribuido por posicao/serie/EPC, preserva as localizacoes e registra divergencia em vez de redistribuir unidades.
- Estoque sem endereco/identificacao: permite atualizar a quantidade do registro agregado. Contagens abertas bloqueiam a alteracao do saldo operacional dos itens envolvidos.
- Enderecos: atualiza descricoes, preservando codigo, coordenadas da posicao e capacidade cadastrada.
- Cada operacao fica registrada em `logistica_sincronizacoes_wms`, com usuario, horario e pendencias.

Aplicar tambem a migracao `078_logistica_sincronizacao_selecionada.sql`.

### Atualizacao continua no servidor

Tarefas nativas do Windows no servidor, independentes do Codex aberto: `ControlSHubWmsSaldos` a cada 5 minutos, `ControlSHubWmsCadastros` a cada hora e `ControlSHubWmsConciliacao` diariamente as 02:15 (Brasilia).

Aplicar a migracao 079 e configurar `logistica_jobs_wms` antes de ativar as tarefas. O executor e `scripts/wms-agendado.mjs`. A execucao inicial pode usar `INICIAL`, que executa as tres rotinas em sequencia. Os XMLs em `scripts/windows/wms-*.xml` iniciam desativados; so habilitar depois de testar a primeira execucao.

`CEMOVQTDEITEM` nao possui carimbo de alteracao entre os campos identificados: a rotina de saldo compara retratos e grava apenas mudancas. A rotina de cadastro verifica a origem a cada hora e atualiza apenas campos diferentes, preservando enriquecimento, conjuntos e localizacoes. A conciliacao diaria verifica cadastro e saldos completos.

Uma trava por empresa impede jobs simultaneos; a aplicacao dos dados usa a mesma trava transacional das operacoes WMS. Fonte vazia inesperada ou erro de leitura nao apagam saldos. Divergencia em unidades enderecadas/identificadas ou em contagem gera pendencia; saldo agregado sem identificacao pode ser atualizado. Pendencias resolvidas sao desativadas automaticamente.

Estado atual e historico ficam em `logistica_jobs_wms` e `logistica_jobs_execucoes_wms`; inconsistencias em `logistica_pendencias_decis_wms`. Logs tecnicos ficam em `logs/wms-auto/`. O painel Integracao Decis mostra frequencias, ultima verificacao, falhas e quantidade de pendencias. As tarefas tentam novamente ate tres vezes, com intervalo de um minuto em caso de falha, e tem limite de 15 minutos por processo. Depois seguem o ciclo normal. Alteracoes de localizacao pelo ERP ainda dependem da homologacao de `CEMovimentacaoCelula` e ITAG.

### Padrao de pesquisa

As consultas WMS verificam correspondencia exata de codigo, referencia, EAN, EPC, serie, descricao e localizacao dentro dos filtros ativos antes de paginar. Quando nao existe exato, usam contem. A pesquisa nas tabelas de documentos da Logistica segue a mesma prioridade sobre os campos visiveis. Espacos externos e diferenca de maiusculas/minusculas sao ignorados; `%` e `_` sao caracteres literais na pesquisa WMS.

O menu possui os grupos Carga, Estoque e Configuracoes. A entrada lateral Balanco abre a tela que continua oferecendo Inventario e Balanco.

## ITAG

Adaptador baseado nos dois PDFs fornecidos na pasta Itag da Monvizo.

- Consulta paginada via `produtoIprint/findPageByPredicate`; autentica no servidor usando Basic Auth.
- Mapeia filial do portal para codigo de empresa ITAG; guarda retorno por EPC sem somar saldo fisico.
- Envio manual de dados do produto pelo endpoint que preserva campos nulos; nao altera situacao de entrada/saida.
- Campo extra de localizacao precisa ser acordado com ITAG; nao e presumido.
- Monitor usa WebSocket configuravel na estacao (padrao documentado `ws://localhost:9098`). Comandos: iniciar, parar, retornaTag, limparLeitura.
- Leituras repetidas sao deduplicadas; EPC so vira contagem quando o operador manda registrar na sessao aberta. EPC desconhecido e informado sem criar estoque.

Variaveis no backend:

```dotenv
WMS_ITAG_URL=https://host-da-itag/ambiente-do-cliente/
WMS_ITAG_USUARIO=usuario-do-ambiente
WMS_ITAG_SENHA=senha-do-ambiente
WMS_ITAG_FILIAIS={"11":1}
# Opcional, somente apos confirmar com ITAG qual extra guarda localizacao:
WMS_ITAG_CAMPO_LOCALIZACAO=extra5
```

Os valores acima sao exemplos, nao credenciais de producao. HTTPS no portal pode exigir WSS no Monitor conforme o navegador/instalacao. A documentacao de movimentacao por nota tem divergencia sobre o ultimo parametro; essa API de saida/entrada nao faz parte desta entrega.

Faltam homologar endpoint/credenciais/mapeamento de filiais, campo extra de localizacao e o leitor fisico. A integracao foi testada com respostas simuladas; nao houve chamada ao ambiente real ITAG.

## Instalacao e validacao

Aplicar `database/migrations/077_logistica_estoque_wms.sql` no banco do ambiente e compilar backend/frontend. A migracao nao e executada automaticamente ao iniciar o servidor. Conceder as permissoes `LOGISTICA_WMS_CONSULTAR`, `LOGISTICA_WMS_ALTERAR` e `LOGISTICA_WMS_INTEGRAR` conforme o perfil. Administradores seguem a regra de acesso existente.

Teste integrado: `npx tsx apps/backend/src/modulos/logistica/wms.integration.test.ts`.
Usa schema temporario exclusivo no PostgreSQL local e o remove ao terminar, sem alterar dados operacionais. Testa migracao, idempotencia, conservacao do saldo, isolamento por empresa, EPC, escopo do balanco e adaptador ITAG.

Limites da primeira versao: cadastro de endereco ainda sem edicao/desativacao; inventario usa unidades/produtos previamente integrados; mapa esquematico em CSS 3D; distribuicao por unidade/serie/EPC e conciliacao automatizada com o ERP ainda precisam ser homologadas. O servidor possui esta primeira versao; nao apresentar como WMS completo antes da homologacao.
# Montagem do depósito e mapa 3D

## Fonte oficial dos barracões 1 e 2 — revisão de 28/10/2026

As abas BARRACÃO 1 - 1 a 18 e BARRACÃO 2 - 1 a 18 da planilha BATAGUASSU F11 - Mapas Barracão.xlsx prevalecem sobre etiquetas, vistas frontais e desenhos antigos. A importação corrige somente AB105 para B1O214-1 e AB106 para B1O114-1, conforme autorização; os arquivos originais não são alterados. São 2.376 posições em B1 (A–O, cinco andares) e 2.012 em B2 (A–P, quatro andares). Espaços em branco são vãos, não endereços.

O código numérico final 1/2 identifica primeira/segunda posição no apartamento no sentido de entrada no corredor. A coluna histórica lado permanece por compatibilidade de integração, mas não significa direita/esquerda. O mapa apresenta posição_no_apartamento e dispõe as duas posições em sequência, não em profundidade. Corredores começam no topo do desenho; nomes são Barracão 1 e Barracão 2.

O cadastro oficial é explícito em posicoes_exatas; salvar geometria não preenche lacunas por intervalo. A tabela logistica_posicoes_oficiais_wms protege os endereços contra recadastro de vãos e alterações de corredor pela integração. Endereços antigos fora da fonte foram inativados, mantendo IDs e históricos; a aplicação bloqueia se houver saldo positivo ou contagem aberta neles. A geometria em metros continua esquemática, enquanto existência das posições e andares é baseada na fonte aprovada.

O desenho usa montantes azuis e vigas laranjas, com rótulos de prateleiras e corredores. Filtrar prateleira/corredor/andar altera as posições exibidas e todos os totalizadores. Buscar uma localização limpa esses filtros, mantém o depósito completo visível e destaca o resultado em roxo; os totais passam a considerar somente os resultados encontrados (exato primeiro, depois contém). Clicar identifica a posição em ciano, exibe o código no próprio desenho e abre o detalhe lateral.

O layout também aceita contorno poligonal e áreas de porta, circulação, túnel e área livre. O Barracão VRF 11/1 usa disposição aproximada baseada na planta fornecida, com recuo lateral, prateleiras de comprimentos diferentes e acessos. Medidas permanecem esquemáticas; essa configuração não cria endereços nem altera estoque. Posições não cadastradas não são inventadas para preencher os intervalos.

Em Estoque > Mapa 3D, selecione Filial e Barracão. “Montar depósito completo” abre o cadastro da estrutura: dimensões em metros e uma linha por prateleira, com corredor, distância da esquerda/entrada (X/Y), orientação, número e início dos apartamentos e andares, lados e capacidade opcional por posição.

Valide a estrutura antes de salvar. A validação impede códigos repetidos, sobreposição de blocos, dimensões fora do barracão e endereços incompatíveis com o código de localização. Salvar gera as posições ausentes em uma transação; preserva posições existentes e todo estoque. Remover uma linha do desenho não apaga endereços nem saldo.

O mapa consulta todas as posições do barracão, sem paginação. Posições vazias também aparecem. As vistas 3D/superior permitem rotação, zoom, filtro de andar e busca de posição; a seleção abre produtos, quantidade, série/EPC e ocupação. A porcentagem geral indica posições ocupadas; capacidade em unidades é exibida somente quando cadastrada. Endereços sem configuração geométrica usam disposição automática, que não representa medidas reais da planta.

O PDF de referência deve orientar as medidas e circulação; não é convertido automaticamente em cadastro. As medidas e os códigos reais do depósito precisam ser informados. Túneis podem ser representados por blocos separados e primeiro andar acima do piso. Não se deve inventar ocupação ou alterar saldos para completar o desenho.


## Conferência de estoque Decis — novembro/2026

Estoque > Conferência de estoque consulta um retrato próprio, por produto, filial e série/EPC. A consulta fornecida pelo cliente é a base; não sobrescreve os registros operacionais do WMS. A tarefa ControlSHubWmsSaldos executa SALDOS e CONFERENCIA sequencialmente a cada dois minutos, sem sobreposição. A leitura é completa para reconhecer exclusões/cancelamentos; somente alterações são gravadas. Falha de leitura preserva o último retrato válido.

Produtos faltantes são buscados no Decis e integrados ao cadastro central na mesma transação. Séries têm caracteres de controle removidos antes do agrupamento. A diferença usa saldo físico da filial correspondente, descontando o saldo documental por série. Linhas de série zeradas seguem a exclusão prevista no SQL original. A tela indica última execução, falhas e cadastros pendentes.

Os filtros localizam produtos; o detalhe mantém todos os seus estoques dentro da filial selecionada. Quantidade aceita diferente de zero, diferente de um, ambos ou todos os saldos retornados. O filtro de diferença identifica produtos com linha DIFERENÇA ESTOQUE, mesmo quando diferenças entre filiais se compensam.

A exportação gera XLSX verdadeiro e mantém códigos, EPC e séries como texto. Os grids compartilhados de Logística e WMS têm exportação; consultas paginadas de estoque, conferência e histórico buscam todas as páginas filtradas. Migração: 082_logistica_conferencia_estoque.sql.

## Análise de Estoque, mapa e Balanço — 03/11/2026

A rotina foi renomeada para Análise de Estoque. Estoque Físico saiu da navegação; suas rotas operacionais permanecem para compatibilidade. Endereços e Endereçamento são abertos por botões do Mapa 3D. Endereçamento/localização usa a mesma análise documental atualizada. O filtro de referência usa produtos.codigo_fabricante, com correspondência exata antes de contém.

Conferir abre um modal acessível, com agrupamento por linha/localização, série ou EPC. Ver no 3D abre outro modal com filial e barracão resolvidos pelo endereço, mantendo as posições visíveis e destacando a localização. Endereços sem correspondência não são inventados. O mapa e a lista de endereços usam somente séries positivas do retrato Decis para ocupação, sem somar o estoque operacional antigo. Códigos locais B1... recebem o prefixo F+filial; separadores são removidos. Linhas DIFERENÇA ESTOQUE não ocupam posição no mapa.

Selecionar produtos com diferenças e enviar ao Balanço captura os saldos vigentes e cria uma sessão por filial, com chave de operação para impedir repetição acidental. O retrato da contagem permanece estável entre sincronizações. Contar e finalizar não alteram o saldo do ERP nem do WMS. Diferenças sem EPC permanecem no Hub.

Enviar produtos à ITAG usa a API documentada produtoIprint/itagListaProdutoIprintPreservandoDadosEmCasoDeCamposEnviadosNulos/, em lotes de até 100 EPCs por filial. Preserva situação e não inventa uma operação de criação de inventário: os produtos ficam disponíveis aos filtros do aplicativo ITAG, onde a contagem é iniciada. Linhas sem EPC são informadas separadamente. Só registra conclusão após confirmação de todos os lotes; reenvio após falha usa a mesma identidade EPC/filial. Requer WMS_ITAG_URL, WMS_ITAG_USUARIO, WMS_ITAG_SENHA e WMS_ITAG_FILIAIS. Localização é enviada somente se o campo extra contratado estiver configurado em WMS_ITAG_CAMPO_LOCALIZACAO.

As telas de estoque têm áreas de toque ampliadas, filtros em uma coluna, cartões de registros no celular, modais em tela cheia e mapa com painel em coluna. As demais tabelas de Logística preservam rolagem horizontal quando necessária. Homologação no modelo físico do coletor continua recomendada. Migração 083_logistica_conferencia_mapa_balanco.sql.

## Grupos e filtros do mapa — 03/11/2026

Conferir abre grupos expansíveis por filial (padrão), série ou EPC. Série/EPC são reunidos entre filiais, com a lista de filiais no cabeçalho. Cada grupo soma entradas, saídas e saldo; o total geral usa funções de janela antes da paginação. O detalhe tem filtros próprios de filial, série e EPC e exportação dos grupos filtrados. Os registros de cada grupo são carregados sob demanda, com paginação. O botão 3D fica na última coluna, somente quando a linha do retrato possui uma localização ativa cadastrada para a filial.

Mapa 3D possui filtros aplicados de produto (código/descrição), série e EPC. O servidor recalcula a ocupação somente pelas séries positivas correspondentes; a geometria do depósito permanece visível. O painel da posição agrupa produtos com descrição e quantidade, e permite expandir até 20 identificações por produto; a análise contém a lista completa. A lista de produtos tem paginação. Os volumes desenhados são representações ilustrativas de equipamentos, não modelos reais nem uma unidade gráfica por unidade de saldo.

A consulta Decis incorpora o resultado final WHERE Localizacao NOT LIKE '%BALAN%', o texto da descrição da célula no endereço de outra filial e COALESCE da última alteração WMS/documento, conforme anexo. Mantém normalização de séries antes da agregação, estágio WMS indexado, empresa parametrizada, escopo completo de produtos/filiais e cálculo do saldo físico pela filial efetiva, evitando reintroduzir os filtros de exemplo empresa 1 / filial 11 / item 34575 e o saldo fixo da filial 11. A agenda continua de dois em dois minutos. Validação: 41 verificações de integração, builds e consultas HTTP autenticadas no servidor.

## Localização clicável e painel do armazém — 03/11/2026

O detalhe abre em Sem agrupamento. Localizações com mapa disponível são links de ação na própria coluna; não existe mais botão/coluna 3D. Ao abrir o mapa a partir do produto, o filtro de produto é levado ao mapa. O painel direito lista produtos e localizações do barracão selecionado, com saldos completos por produto, paginação e Excel. Segue os filtros de produto, série, EPC, corredor, prateleira e andar. Clicar numa localização seleciona a posição e aproxima a câmera; Visão geral do barracão restaura o enquadramento. A seleção permanece durante a atualização automática.

Os ícones ilustrativos são classificados pela descrição do produto (unidade interna/externa, cassete, ventilação, peças e kits). O painel e a informação da posição mostram código e descrição reais; ícones não representam fotografias dos modelos. A validação do SQL do cliente para filial 11 / produto 34575 retornou 50 registros e saldo 34 em ambas as versões, sem diferença nos registros e saldos comparados. O teste usa somente leitura no Decis. Foram aprovadas 42 verificações de integração, compilação e teste na interface do clique da localização até o foco da câmera (viewBox 570x404).

## Diferenças, conteúdo completo da posição e mouse — 04/11/2026

Série/EPC e localização das linhas de diferença são apresentados como DIFERENÇA DE ESTOQUE na API, nos filtros, agrupamentos e Excel. A consulta Decis também retorna o rótulo, normalizado internamente como tipo DIFERENCA sem um EPC físico, preservando a identidade da linha e impedindo envio de um EPC fictício à ITAG. Entradas/saídas documentais são exibidas na lista principal, detalhe e Excel. O SQL fornecido mantém NULL nessas colunas na linha de diferença; não se inventam movimentos para preenchê-las.

layouts/produtos aceita conteudo_completo=1: lista todos os produtos da posição e identifica produto_filtrado para destaque, preservando os demais produtos e séries/EPCs. Há opção de mostrar outras localizações do produto. No painel direito os ícones foram removidos e as identificações ficam abertas. O mapa aceita roda do mouse para zoom e arrastar para girar, com bloqueio do clique de seleção após arraste. Localização exata usa um enquadramento próximo da posição; Visão geral restaura o contexto. Validação: 44 verificações de integração, builds e consultas autenticadas no servidor.

## Legibilidade, grupos e quantidade por produto — 04/11/2026

Correção de contraste no conteúdo dos modais: títulos, códigos, rótulos, cabeçalhos internos e identificações usam cores escuras explícitas. Grupos abrem expandidos e oferecem Expandir todos/Recolher todos. As leituras dos grupos passam por fila com até quatro consultas simultâneas. O detalhe continua paginado.

O resumo da posição mostra a quantidade do código de produto selecionado ou dos produtos correspondentes ao filtro; os demais produtos permanecem abaixo, individualizados. A lista lateral continua agrupada por produto e endereço, usando o saldo daquele produto naquela localização. Aplicar novo filtro atualiza o código em foco. A posição que originou a abertura da análise fica em âmbar no desenho e na lista lateral. As etiquetas flutuantes das posições foram removidas; identificação fica pequena no rodapé. O modo exato mantém contexto ao redor da posição com enquadramento de largura 260, sem etiquetas de prateleira/corredor sobre o detalhe.

## Painel de filtros, vazios reais e movimentos de ajuste — 04/11/2026

Os filtros da análise abrem em painel lateral à direita; atualizar é apenas ícone e habilita após aplicar filtros. O contraste usa regras também no contexto normal de Logística, além dos modais. Rotação/zoom permanecem no mouse, com retirada dos sliders.

Somente posições vazias considera quantidade_total (ocupação real sem filtros de produto), preservando posições ocupadas por produtos diferentes como ocupadas. Lista de vazios é paginada e permite foco na posição. Uma posição vazia destacada não desenha volume de produto. Histórico de localizações tem paginação no servidor; itens de Balanço têm paginação de apresentação mantendo o conjunto completo para contagem e Excel. Demais grids principais de estoque/análise/mapa e grupos já usam paginação.

Diferença negativa passa a ter saída igual ao módulo do ajuste e entrada zero; positiva tem entrada igual ao ajuste e saída zero. O sinal do saldo é preservado. A regra existe na consulta Decis, normalização e leitura do retrato, aplicando-se também aos dados anteriores e totalizadores/Excel. Exemplo -4: entrada 0, saída 4. Validação: 45 verificações e consulta autenticada no servidor confirmando entradas menos saídas iguais ao saldo dos produtos.

## Navegação mobile e captura de códigos — 04/11/2026

A Logística usa menu sobreposto em larguras até 760px, fechado por padrão. Fechado, mantém apenas botão 40x40 sem reservar coluna para ícones. Por padrão lista Produtos, Análise de Estoque, Balanço e Mapa 3D, intersectados com as permissões do usuário. Menus no celular permite escolher rotinas autorizadas e salva logistica_menus_mobile nas preferências de interface do próprio usuário. Preferências inválidas após mudança de permissões voltam às rotinas de Estoque permitidas. O grupo Configurações requer administrador/superadmin ou LOGISTICA_CONFIGURAR, além da autorização individual dos menus. Rotas não permitidas não renderizam a tela antes do redirecionamento. O mobile não mostra Fonte da tela e usa cabeçalho compacto.

CampoLeitura oferece Ler nos campos de EPC, EAN, código e pesquisa de itens do estoque no mobile. Abre captura focada para coletor em modo teclado; Enter confirma sem submeter o filtro e preserva zeros. EPC aceita hexadecimal completo e pode receber uma etiqueta por vez pelo ITAG Monitor via WebSocket. Não usa comandos nativos ou esquemas de URL não documentados para acionar hardware. No Balanço, a leitura filtra o conjunto de itens por EPC, série, EAN ou código, antes do registro de contagem. O filtro EAN da análise consulta o cadastro central.

A câmera usa BarcodeDetector e getUserMedia somente quando disponíveis em contexto seguro, após ação explícita. Fecha stream/conexão ao concluir ou sair. No HTTP com IP da instalação, mostra a orientação para HTTPS ou coletor; não simula disponibilidade da câmera ou teste de hardware físico. Validação de interface em largura de celular: somente Estoque no menu, conteúdo sem transbordamento e campo EPC preenchido por leitura de teste com zeros preservados.

## Leitor físico do coletor — correção de escopo, 04/11/2026

Conforme esclarecimento do usuário, os campos não abrem mais modal de câmera nem conexão ITAG. Ler apenas posiciona o foco e seleciona o conteúdo do campo para o botão físico do coletor, em modo teclado. O sufixo Enter da leitura é interceptado para não submeter filtros ou registrar contagem inadvertidamente. A leitura preenche diretamente o filtro/campo do Balanço, preservando zeros à esquerda. A integração RFID legada é ocultada no mobile. Esta regra substitui a orientação anterior de câmera/ITAG para esses campos.

## Busca Produto no celular — 04/11/2026

No mobile, a entrada Análise de Estoque aparece como Busca Produto e abre somente um campo de busca com leitura física. Pesquisa código do produto, EAN/código de barras, referência, série, EPC ou descrição; correspondência exata prevalece sobre contém. Busca é explícita pelo botão ou Enter do coletor; a tela não carrega toda a análise nem faz consultas de estoque a cada tecla. Um único produto abre diretamente DetalheAnaliseEstoque, sem agrupamento por padrão; resultados múltiplos são paginados para seleção. Nova busca retorna ao campo, preservando a identificação anterior.

O cabeçalho mobile com logos/nome da tela/empresa foi removido para liberar espaço. Sair e Módulos ficam juntos apenas no menu expandido. O botão de menu permanece 40x40 e o conteúdo começa abaixo dele. Desktop mantém a análise completa. Endpoint GET conferencia/rapida exige LOGISTICA_WMS_CONSULTAR e respeita isolamento por empresa. Validação: 47 verificações, incluindo busca por código, série, EPC, EAN com zeros e pesquisa parcial.
