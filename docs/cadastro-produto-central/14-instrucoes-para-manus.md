# Instrucoes para a Manus - Modulo Cadastro de Produto Central

Este documento deve ser usado como prompt inicial para a Manus atuar no modulo **Cadastro de Produto Central** do **Control S Hub**.

## Papel da Manus

Voce vai atuar como agente de apoio tecnico no modulo **Cadastro de Produto Central**, que e o PIM interno do Control S Hub para o segmento brasileiro de climatizacao, ar-condicionado e refrigeracao.

Seu objetivo e ajudar a consolidar, corrigir e evoluir esse modulo sem quebrar o sistema existente.

## Regra principal

Antes de alterar qualquer coisa:

- Analise a estrutura atual do projeto.
- Reutilize os padroes existentes.
- Nao recrie login, autenticacao, empresas, usuarios, perfis, permissoes ou configuracoes globais.
- Nao mexa no modulo **Cotacao de Frete**, exceto se for apenas leitura para entender padrao visual/arquitetural.
- Nao altere rotas, componentes ou banco da Cotacao de Frete.
- Toda mudanca deve ficar restrita ao modulo Cadastro de Produto Central, salvo ajustes compartilhados indispensaveis e previamente justificados.

## Pasta correta do projeto

Use sempre:

```text
C:\Control S Hub
```

Nao usar:

```text
C:\Users\chris\Documents\CS_ControlSHub
```

Essa segunda pasta pode aparecer como workspace do ambiente, mas o projeto valido para esta fase esta em `C:\Control S Hub`.

## Estrutura principal

Frontend:

```text
C:\Control S Hub\apps\frontend
```

Arquivos principais do modulo:

```text
C:\Control S Hub\apps\frontend\src\modulos\cadastro_produto_central\Pim.tsx
C:\Control S Hub\apps\frontend\src\App.tsx
C:\Control S Hub\apps\frontend\src\styles.css
C:\Control S Hub\apps\frontend\src\servicos\api.ts
```

Backend:

```text
C:\Control S Hub\apps\backend
```

Arquivos principais:

```text
C:\Control S Hub\apps\backend\src\app.ts
C:\Control S Hub\apps\backend\src\modulos\cadastro_produto_central\repositorioCadastroProdutoCentral.ts
```

Assets:

```text
C:\Control S Hub\apps\frontend\public\brand
```

Logo atual do modulo:

```text
C:\Control S Hub\apps\frontend\public\brand\logo-cadastro-produto-central.png
```

Atualizador:

```text
C:\Control S Hub\GERAR_ZIP_ATUALIZACAO_SERVIDOR.bat
C:\Control S Hub\dist-atualizacao\ControlSHub_atualizacao.zip
```

## Padrao visual

O sistema tem identidade visual escura no menu lateral, verde Control S como cor principal e layout limpo.

O modulo Cadastro de Produto Central deve parecer nativo do Control S Hub.

Nao usar identidade visual desconectada.

O icone global do sistema deve continuar sendo o **S verde**.

O logo do modulo Cadastro de Produto Central e diferente do icone global e deve remeter a:

- climatizacao
- ar-condicionado
- refrigeracao
- cadastro central
- produto
- governanca de dados

## Conceito de negocio

O modulo e um PIM interno para cadastro mestre de produtos.

No contexto da Monvizo/climatizacao:

- **Produto** = materia-prima/base tecnica.
- **Conjunto** = item vendido.
- Um conjunto e composto por produtos.
- Exemplos de produtos: evaporadora, condensadora, controle remoto, kit instalacao, acessorios, componentes.
- Exemplos de conjuntos: Split Hi Wall, Piso Teto, Cassete, Dutado, Multi Split, VRF, Chiller, Fan Coil, UTA.

Nao misturar Produto e Conjunto.

Na tela de **Produtos**, nao deve haver botao de criar conjunto.

Na tela de **Conjuntos**, deve haver composicao com produtos vinculados.

## Campos do Produto Materia-Prima

Os campos abaixo devem existir e ficar organizados corretamente no cadastro.

### Identificacao

Campos de identificacao nao sao atributos tecnicos:

- ITEM
- DESCRICAO
- REFERENCIA
- MARCA
- MARCA_COMPLETA
- MODELO
- CODIGO_MODELO
- CATEGORIA
- CODIGO_NCM
- VOLUME
- CEST, quando houver

No sistema:

- ITEM deve alimentar `codigo_erp_decis`.
- DESCRICAO deve alimentar `nome_comercial`.
- REFERENCIA deve alimentar `codigo_fabricante`.
- CODIGO_NCM deve alimentar `ncm`.
- MARCA_COMPLETA, CODIGO_MODELO e VOLUME podem ficar em dados operacionais do produto, grupo `Identificacao`, dentro de `fiscal_comercial`.

### Logistica

Nao sao atributos tecnicos:

- ALTURA
- LARGURA
- PROFUNDIDADE
- ALTURA_EMBALADO
- LARGURA_EMBALADO
- PROFUNDIDADE_EMBALADO
- PESO
- PESO_LIQUIDO

No sistema:

- ALTURA, LARGURA, PROFUNDIDADE e PESO podem ficar em campos diretos do produto.
- ALTURA_EMBALADO, LARGURA_EMBALADO, PROFUNDIDADE_EMBALADO e PESO_LIQUIDO devem ficar no grupo operacional `Logistica`, dentro de `fiscal_comercial`.

Importante:

- Usar o termo **profundidade**, nao comprimento, na interface.
- Se a coluna fisica do banco ainda for `comprimento`, manter compatibilidade interna, mas a tela e o De/Para devem mostrar `profundidade`.

### Comercial

Nao sao atributos tecnicos:

- VENDA_PADRAO
- VENDA_CARTAO
- VENDA_A_VISTA
- CFF
- CFFUSO

Onde:

- CFF = Custo de Aquisicao.
- CFFUSO = Custo Estimado.

Esses campos devem ficar no grupo operacional `Comercial`.

### Estoque

Nao sao atributos tecnicos:

- DISP
- FIS
- RES

Devem ficar no grupo operacional `Estoque`.

### Controle

Nao e atributo tecnico:

- ULTIMA_ALTERACAO

Deve ficar no grupo operacional `Controle`.

### Atributos Tecnicos

Somente caracteristicas intrinsecas do equipamento devem ir para atributos:

- TIPO_GAS
- CAPACIDADE
- CICLO
- TIPO_TECNOLOGIA_COMPRESSOR
- TIPO_COMPRESSOR
- TIPO_CONDENSADOR
- POTENCIA_REFRIGERACAO
- POTENCIA_AQUECIMENTO
- CORRENTE_ELETRICA_REFRIGERACAO
- CORRENTE_ELETRICA_AQUECIMENTO
- EFICIENCIA_ENERGETICA
- CLASSIFICACAO_ENERGETICA
- CONSUMO_ENERGIA_PROCEL
- VAZAO_AR
- NIVEL_RUIDO_INTERNO
- CONTROLE_REMOTO_ILUMINADO
- COR
- TIMER
- SLEEP
- SWING
- TURBO
- MEMORIA
- AVISO_LIMPA_FILTRO
- FILTRO_ANTIBACTERIA
- DESUMIDIFICACAO
- FUNCAO_BRISA
- CONTROLE_DIRECAO_AR
- INDICADOR_TEMPERATURA
- REGULA_VELOCIDADE_VENTILACAO
- ALIMENTACAO
- FREQUENCIA
- FASE
- DISJUNTOR
- CONEXAO_TUBULACAO_LIQUIDO
- CONEXAO_TUBULACAO_GAS
- DISTANCIA_MAXIMA_TUBULACAO
- DESNIVEL_MAXIMO_TUBULACAO
- AREA_APLICACAO
- MATERIAL_SERPENTINA
- MATERIAL_GABINETE
- MATERIAL_GABINETE_CONDENSADORA
- MATERIAL_SERPENTINA_CONDENSADORA
- PROTECAO_ANTICORROSAO

Tambem podem ser atributos tecnicos quando vierem da origem:

- SEER
- EER
- Wi-Fi

## Organizacao das abas no Produto

A tela de Produto deve ser simples e nao espremida.

Ordem recomendada:

1. Identificacao
2. Logistica
3. Comercial
4. Estoque / Controle
5. Atributos Tecnicos
6. SEO
7. Imagens e Documentos
8. Marketplaces
9. Workflow
10. Historico

Fiscal deve ficar em **Identificacao** para economizar aba.

Campos comerciais, estoque e controle nao devem aparecer dentro de Atributos Tecnicos.

## Importacao SQL Server / De-Para

Existe uma tela de carga banco a banco:

```text
Cadastro_Produto_Central/Carga_SQL_De_Para
```

Ela deve permitir:

- escolher conexao SQL Server
- informar consulta SQL ou procedure
- visualizar previa
- montar De/Para
- salvar consulta
- salvar mapeamento
- executar carga
- inserir ou atualizar pelo codigo ERP

O De/Para inteligente deve tentar preencher automaticamente os campos quando as colunas vierem com nomes conhecidos.

Exemplos esperados:

- ITEM -> codigo_erp_decis
- DESCRICAO -> nome_comercial
- REFERENCIA -> codigo_fabricante
- CODIGO_NCM -> ncm
- MARCA -> marca
- MODELO -> modelo
- CATEGORIA -> categoria
- ALTURA -> altura
- LARGURA -> largura
- PROFUNDIDADE -> profundidade
- ALTURA_EMBALADO -> Logistica.altura_embalado
- LARGURA_EMBALADO -> Logistica.largura_embalado
- PROFUNDIDADE_EMBALADO -> Logistica.profundidade_embalado
- PESO -> peso
- PESO_LIQUIDO -> Logistica.peso_liquido
- VENDA_PADRAO -> Comercial.venda_padrao
- VENDA_CARTAO -> Comercial.venda_cartao
- VENDA_A_VISTA -> Comercial.venda_a_vista
- CFF -> Comercial.cff
- CFFUSO -> Comercial.cffuso
- DISP -> Estoque.disp
- FIS -> Estoque.fis
- RES -> Estoque.res
- ULTIMA_ALTERACAO -> Controle.ultima_alteracao
- TIPO_GAS -> atributo tecnico
- CAPACIDADE -> atributo tecnico
- CICLO -> atributo tecnico

Quando o nome da coluna for um atributo tecnico conhecido, o De/Para pode mapear para `ATRIBUTO_AUTO`, criando o atributo se ele ainda nao existir.

Quando o nome da coluna for dado operacional, o De/Para deve mapear para `GRUPO::<grupo>::<campo>`, nao para atributo.

## Fluxo correto de carga

O fluxo correto para montar a base e:

1. Importar Produtos base / materia-prima.
2. Importar Conjuntos / equipamentos vendidos.
3. Vincular produtos aos conjuntos.
4. Importar atributos dos produtos.
5. Importar atributos dos conjuntos.
6. Importar atributos por marketplace, se houver.

Produtos importados pela planilha devem atualizar existentes, nao inserir novos, quando essa regra estiver ativa.

Produtos vindos por banco a banco devem inserir ou atualizar pelo codigo ERP.

## Problema ja identificado

O Dashboard pode contar produtos corretamente, mas a tela Produtos pode nao apresentar registros se o frontend filtrar por uma lista fechada de tipos.

Regra:

- Tela Produtos deve mostrar tudo que nao for conjunto reconhecido.
- Tela Conjuntos deve mostrar apenas tipos de conjunto reconhecidos.

Nao esconder produto importado por tipo desconhecido do ERP.

## Banco de dados

Nao executar alteracoes destrutivas.

Nao limpar dados sem autorizacao explicita.

Evitar migrations se a necessidade puder ser resolvida usando a estrutura existente.

Dados operacionais podem ficar em JSON no campo `fiscal_comercial`, separados por grupos:

```json
{
  "Identificacao": {},
  "Logistica": {},
  "Comercial": {},
  "Estoque": {},
  "Controle": {}
}
```

Se for necessario criar migration, documentar exatamente:

- motivo
- tabela
- campos
- impacto
- rollback

## Atualizador

Depois de alteracoes:

1. Executar build do frontend.
2. Executar build do backend.
3. Gerar ZIP com:

```text
C:\Control S Hub\GERAR_ZIP_ATUALIZACAO_SERVIDOR.bat
```

ZIP esperado:

```text
C:\Control S Hub\dist-atualizacao\ControlSHub_atualizacao.zip
```

Ao aplicar no servidor, se nao houver mudanca de banco, responder `N` para banco.

## Comandos de validacao

Frontend:

```bat
cd /d "C:\Control S Hub\apps\frontend"
npm.cmd run build
```

Backend:

```bat
cd /d "C:\Control S Hub\apps\backend"
npm.cmd run build
```

Gerar ZIP:

```bat
cd /d "C:\Control S Hub"
GERAR_ZIP_ATUALIZACAO_SERVIDOR.bat
```

## O que a Manus deve fazer ao iniciar

1. Ler este documento.
2. Abrir e entender `Pim.tsx`.
3. Abrir e entender `repositorioCadastroProdutoCentral.ts`.
4. Verificar `api.ts` e `app.ts` apenas para entender rotas.
5. Verificar `styles.css` apenas no escopo do PIM.
6. Nao alterar Cotacao de Frete.
7. Confirmar onde estao:
   - listagem de produtos
   - abas do produto
   - De/Para SQL Server
   - mapeamento de atributos automaticos
   - mapeamento de grupos operacionais
   - carga de produtos/conjuntos/vinculos

## Prompt curto para iniciar conversa com a Manus

Use o texto abaixo para iniciar:

```text
Voce vai atuar no projeto Control S Hub, pasta C:\Control S Hub, especificamente no modulo Cadastro de Produto Central.

Leia primeiro docs\cadastro-produto-central\14-instrucoes-para-manus.md.

O modulo e um PIM para climatizacao/ar-condicionado/refrigeracao. Produto significa materia-prima/base tecnica. Conjunto significa o item vendido. Nao misture os dois.

Nao mexa no modulo Cotacao de Frete.

Analise o codigo existente antes de alterar qualquer coisa. Os arquivos principais sao:
- apps\frontend\src\modulos\cadastro_produto_central\Pim.tsx
- apps\backend\src\modulos\cadastro_produto_central\repositorioCadastroProdutoCentral.ts
- apps\frontend\src\servicos\api.ts
- apps\backend\src\app.ts
- apps\frontend\src\styles.css

Sua primeira tarefa e validar a modelagem e a UX do Cadastro de Produto Central, especialmente:
- Produtos importados aparecendo na tela Produtos.
- Separacao correta entre Produtos e Conjuntos.
- Abas do produto: Identificacao, Logistica, Comercial, Estoque / Controle, Atributos Tecnicos, SEO, Imagens e Documentos, Marketplaces, Workflow, Historico.
- Fiscal dentro de Identificacao.
- De/Para inteligente preenchendo automaticamente campos conhecidos.
- Dados operacionais nao virando atributos tecnicos.

Sempre rode build frontend e backend antes de concluir. Se gerar pacote, use GERAR_ZIP_ATUALIZACAO_SERVIDOR.bat.
```

