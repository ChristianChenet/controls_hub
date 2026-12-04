from pathlib import Path
from reportlab.pdfgen import canvas
from reportlab.platypus import SimpleDocTemplate,Paragraph,Spacer,Table,TableStyle,PageBreak,KeepTogether
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet,ParagraphStyle
from reportlab.lib.enums import TA_LEFT
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.pagesizes import A4
from xml.sax.saxutils import escape
root=Path('C:/Control S Hub'); out=root/'output/pdf';out.mkdir(parents=True,exist_ok=True)
pdfmetrics.registerFont(TTFont('Arial','C:/Windows/Fonts/arial.ttf'));pdfmetrics.registerFont(TTFont('Arial-Bold','C:/Windows/Fonts/arialbd.ttf'))
pdfmetrics.registerFontFamily('Arial',normal='Arial',bold='Arial-Bold')
navy=colors.HexColor('#112e48');green=colors.HexColor('#17855e');muted=colors.HexColor('#51697c');line=colors.HexColor('#d6e3ed')
styles=getSampleStyleSheet(); styles.add(ParagraphStyle(name='BodyCS',fontName='Arial',fontSize=10,leading=14.5,textColor=navy,spaceAfter=9));styles.add(ParagraphStyle(name='TitleCS',fontName='Arial-Bold',fontSize=27,leading=31,textColor=navy,spaceAfter=16));styles.add(ParagraphStyle(name='HCS',fontName='Arial-Bold',fontSize=17,leading=22,textColor=navy,spaceAfter=13));styles.add(ParagraphStyle(name='SubCS',fontName='Arial-Bold',fontSize=11,leading=15,textColor=green,spaceBefore=10,spaceAfter=8));styles.add(ParagraphStyle(name='SmallCS',fontName='Arial',fontSize=8.4,leading=11.5,textColor=muted,spaceAfter=7));styles.add(ParagraphStyle(name='CellCS',fontName='Arial',fontSize=9,leading=12,textColor=navy));styles.add(ParagraphStyle(name='WhiteCS',fontName='Arial-Bold',fontSize=9,leading=12,textColor=colors.white))
story=[]
def p(t,style='BodyCS'):return Paragraph(t,styles[style])
def add(t,style='BodyCS'):story.append(p(t,style))
def h(t):add(t,'SubCS')
def table(headers,rows,widths):
 data=[[p(escape(str(x)),'WhiteCS') for x in headers]]+[[p(escape(str(x)),'CellCS') for x in r] for r in rows]
 t=Table(data,colWidths=widths,repeatRows=1,hAlign='LEFT');t.setStyle(TableStyle([('BACKGROUND',(0,0),(-1,0),navy),('ROWBACKGROUNDS',(0,1),(-1,-1),[colors.white,colors.HexColor('#f3f7fb')]),('VALIGN',(0,0),(-1,-1),'TOP'),('LEFTPADDING',(0,0),(-1,-1),10),('RIGHTPADDING',(0,0),(-1,-1),10),('TOPPADDING',(0,0),(-1,-1),8),('BOTTOMPADDING',(0,0),(-1,-1),8),('LINEBELOW',(0,0),(-1,0),.7,navy),('LINEBELOW',(0,1),(-1,-1),.3,line)]));story.append(t);story.append(Spacer(1,11))
def page(title):
 if story:story.append(PageBreak())
 add(title,'HCS')
def item(n,t):add(f'<b>{n}.</b> {t}')
page('Apontamento Semi Novos')
add('Regras de funcionamento e roteiro de validação','TitleCS')
add('Control S Hub | Logística | Monvizo','SubCS')
add('Versão de 10/11/2026. Documento descreve o funcionamento publicado, os cadastros, a integração com o Decis e os pontos que precisam ser conferidos pela operação.')
h('A regra principal')
add('<b>Filial + barracão físico + estoque 11 - Semi Novos.</b> O barracão tem um único cadastro, compartilhado pelos estoques. O apontamento não exige criar outro barracão para Semi Novos. A denominação Cemitério foi unificada com Semi Novos nas telas da rotina.')
table(['O que é','Como funciona'],[
('Filial','Define a unidade do ERP e a filial dos saldos.'),('Barracão','Identifica o depósito físico autorizado ao usuário. Continua ligado ao mapa e às posições existentes.'),('Local de estoque','É a categoria de saldo do Decis. Nesta rotina, o destino é fixo: 11 - Semi Novos.'),('Característica','Registra a condição física da unidade, sem cálculo financeiro no apontamento.')],[110,389])
h('O que foi entregue')
add('Apontamento por EPC ou série; vínculo de códigos quando necessário; múltiplas características; observação; pedidos relacionados à série; movimentação no Decis; histórico; exportação; cadastros em modal; filtros de usuários; seleção de usuário Decis pela matrícula.')
add('O fluxo foi preparado para desktop, celular e coletor, com leitura pelo gatilho configurado, Enter e câmera quando disponível. Os testes de software não substituem a validação nos aparelhos físicos.','SmallCS')
page('1. Cadastros e vínculos físicos')
h('Importação do Decis')
add('Foram importadas 16 filiais, seis barracões e nove locais de estoque. A opção <b>Configurações &gt; Barracões &gt; Atualizar Decis</b> permite atualizar novamente. A repetição não duplica o cadastro e não altera quantidades de estoque.')
table(['Filial','Código Decis','Descrição no Decis'],[
('1','3','F01 - MGA - BARRACAO 01'),('1','4','F01 - MGA - BARRACAO 02'),('1','5','F01 - MGA - BARRACAO 03'),('6','6','F06 - MGA - BARRACAO BENTO 01'),('11','1','F11 - BTG - BARRACAO 01'),('11','2','F11 - BTG - MEZANINO')],[60,100,339])
add('Na filial 11, os cadastros já usados no mapa foram preservados: Barracão 1 e Barracão 2. A descrição do Decis aparece separadamente. Portanto, o código 2 pode continuar exibido como Barracão 2 no Hub e como Mezanino na descrição do ERP.')
h('Locais de estoque separados dos barracões')
add('1 - Disponível; 2 - Reserva; 3 - Administrativa; 5 - Carteira; 7 - Terceiros; 8 - Comprado; 9 - Físico; 10 - Transporte; <b>11 - Semi Novos</b>. A lista é consultável no cadastro de barracões; não é uma lista de novos depósitos físicos. Cada barracão pode exigir endereçamento. Quando exigido, o operador seleciona uma posição ativa cadastrada na aplicação. Endereço de outra filial ou barracão é bloqueado.')
h('Permissões e atualização')
add('Importar um barracão não concede acesso automaticamente. O administrador deve conferir as filiais e os barracões permitidos no usuário. As permissões e os IDs existentes foram preservados. Novos barracões importados não recebem um desenho 3D automático.')
add('Não foi imposto um único barracão por filial: o Decis possui mais de um em algumas filiais. Foi mantido um cadastro único de cada par filial/barracão, sem cópias por categoria de estoque.','SmallCS')
page('2. Características e identificação')
table(['Código','Característica'],[('1','Descasado'),('2','Embalagem avariada'),('3','Já instalado'),('4','Médios detalhes'),('5','Pequenos detalhes'),('6','Recondicionado')],[70,429])
add('O código é inteiro positivo. No novo cadastro, pode ficar vazio para geração automática do próximo número por empresa. Texto, zero, negativos e decimais são rejeitados. A conversão dos códigos antigos preservou IDs, descrições, percentuais e vínculos históricos.')
h('Preços suspensos no apontamento')
add('Nesta revisão, o apontamento trabalha somente com identificação, características e estoque. Não consulta preço de venda nem custo, não calcula desconto ou acréscimo e não depende dessas informações para concluir o processo.')
add('As regras financeiras do cadastro de características e os valores históricos anteriores foram preservados para uma futura retomada. Eles não aparecem na consulta, nas etapas, na confirmação ou na exportação da rotina de apontamento.')
h('Condições e observações')
add('Selecione uma ou mais características e registre a observação da unidade. As condições físicas ficam associadas ao EPC e ao operador, com o destino informado. Na troca de barracão é possível preservar as características anteriores e informar o motivo da troca.')
page('3. Como usar o apontamento')
item(1,'Abra <b>Logística &gt; Estoque &gt; Apontamento Semi Novos</b>. O usuário deve possuir acesso à rotina e uma matrícula Decis válida.')
item(2,'Leia o EPC. Se o vínculo estiver incompleto, a etapa de identificação pede série e EAN. Ao confirmar o vínculo, o fluxo apresenta o produto para conferência.')
item(3,'Confira código, descrição, referência, EPC, série e pedidos relacionados. A série identifica o pedido em qualquer filial, incluindo observação e comentário, pelo vínculo interno do Decis.')
item(4,'Selecione a filial e o barracão autorizado. Se o barracão exigir endereçamento, escolha uma posição ativa cadastrada. O destino de estoque é sempre <b>11 - Semi Novos</b>.')
item(5,'Marque as características aplicáveis. Não há preço ou cálculo financeiro nesta etapa.')
item(6,'Preencha a observação, se desejar. O sistema verifica o saldo do EPC/série e decide automaticamente entre transferir ou dar entrada somente no estoque 11. Não há seleção de operação. A observação também pode ser preenchida na troca de barracão.')
item(7,'Confirme o apontamento. O servidor confere novamente a identificação e o saldo da unidade. A confirmação apresenta origem, destino, estoques, entradas e saídas, saldos antes e após, documento e usuário Decis.')
item(8,'Confira a confirmação do Decis. Se ficar pendente, consulte a mesma integração antes de iniciar outra operação para a unidade. Para um novo produto, use Próximo produto.')
h('Quando o EPC já foi apontado')
add('A consulta recupera a identificação, os saldos atuais da unidade e o último destino integrado, com observação. A leitura de uma unidade já em Semi Novos oferece Consultar identificação e estoque ou Trocar barracão. A consulta não grava apontamento nem movimenta saldo. Na troca, seleciona-se o novo barracão e, quando exigido, o endereço. Características desativadas não são automaticamente incluídas em um novo apontamento.')
h('Histórico e exportação')
add('O histórico aceita EPC, série ou produto exato, possui paginação de 25 registros e exportação Excel de todos os resultados filtrados. Registra características, observação, operador, destino e situação da integração. A exportação inclui tipo de movimentação, filiais de origem e destino, entradas, saídas e documento Decis, sem preços.')
page('4. Efeitos no estoque do Decis')
table(['Operação','Efeito esperado por unidade'],[
('Transferir estoque regular','Origem: Físico (9) -1 e Disponível (1) -1. Destino: Semi Novos (11) +1.'),('Incluir nova unidade','Semi Novos (11) +1. Utilizar somente quando não houver saldo documental positivo da unidade.'),('Reler unidade em Semi Novos','Consulta de identificação e estoque sem movimentação. Atualização da unidade já identificada no local 11 não repete a entrada.'),('Trocar barracão na mesma filial','Registra o novo barracão e o endereço selecionado, sem somar nem subtrair quantidades do estoque 11.'),('Transferir Semi Novos entre filiais','Unidade já controlada: local 11 da origem -1 e local 11 do destino +1.')],[140,359])
add('A decisão usa os movimentos confirmados da série/EPC e o histórico dessa unidade na integração. Se houver saldo positivo fora do estoque 11, os saldos identificados da unidade são baixados na origem e uma unidade entra no 11. Sem saldo fora do 11, somente o estoque 11 é alimentado. Unidade já no 11 não recebe outra entrada. Saldos conflitantes entre filiais ou quantidades duplicadas exigem conciliação, sem oferecer ao operador uma escolha de movimentação.')
h('O que a confirmação mostra')
add('Cada lançamento apresenta filial, categoria de estoque, quantidade de entrada ou saída e saldo do produto antes e após o movimento. Físico e Disponível são controles da mesma unidade; não devem ser somados como produtos diferentes. Troca de barracão e atualização de dados sem movimentos informam explicitamente que o saldo foi mantido. Em registros históricos sem detalhes, a tela informa essa ausência, sem inventar movimentações.')
h('Validação e confirmação')
add('O Decis precisa ter o produto configurado na filial de destino e saldo suficiente na origem. A operação confere os saldos antes e depois. Se houver falha ou divergência, a transação é revertida. São gravados o usuário Decis selecionado, a data de alteração e o documento interno de integração.')
add('A rotina gera romaneio efetivado no Decis, com cabeçalho, item, série e observação. A movimentação de quantidade é vinculada ao número desse documento. Cabeçalho, itens, série, estoque e auditoria são confirmados na mesma transação. A chave interna HS permanece apenas na rastreabilidade da integração.')
h('Limites importantes para validar')
add('A seleção do barracão identifica o depósito do apontamento. Quando o barracão exige endereço, a posição selecionada é validada no Hub e registrada no apontamento e nos controles nativos CSH_WmsUnidades/CSH_WmsTriagens. Este registro não cria uma célula nem reescreve a movimentação antiga da CEMovimentacaoCelula do Decis. O cadastro do mapa permanece preservado.')
add('A consulta considera Físico (9) e Semi Novos (11), em colunas separadas. O saldo por série vem dos documentos vinculados aos movimentos efetivados no Decis. Os dados permitem busca por EPC/série, conferência, exportação, mapa para posições existentes e Balanço. Um lançamento já efetuado pode receber o vínculo documental sem nova entrada ou saída.','SmallCS')
page('5. Usuários e identificação dos produtos')
h('Usuário do Decis por seleção')
add('Em Configurações &gt; Usuários, abra o cadastro em modal e selecione o <b>Usuário no Decis (matrícula)</b>. As opções são lidas da SGUSUARIO. A coluna MATRICULA é gravada no campo codigo_usuario_decis do Hub e utilizada em UsuarioInclusao, UsuarioAlteracao ou USUARIO_ALTERACAO, conforme a tabela nativa.')
add('A lista retorna somente matrícula, nome e rótulo de seleção. Não retorna senhas. Sem matrícula configurada e válida, Vincular EPC e Apontamento Semi Novos são bloqueados. A integração registra o operador original e não substitui silenciosamente a matrícula em uma tentativa posterior.')
h('Tela de usuários')
add('Filtros por nome/e-mail e por grupo/perfil, contagem de resultados, paginação de 25 registros e exportação dos usuários filtrados. Administrador e Superadmin foram ocultados na listagem; continuam disponíveis na edição administrativa. O código Decis ausente aparece como Não vinculado. Perfil/setor é carregado pelo respectivo ID.')
h('Vincular EPC: regras preservadas')
add('<b>EPC:</b> 24 dígitos numéricos, preservando os zeros iniciais. <b>EAN:</b> 13 dígitos e dígito verificador válido. <b>Série:</b> deve conter letra, ou o operador declara explicitamente que a unidade não tem série. As regras de leitura permanecem configuráveis.')
add('Com série, o Decis utiliza CECODIGOBARRAS tipo 3: CODIGOBARRAS contém a série e REFERENCIA contém o EPC. Sem série, o EPC é gravado como tipo 6. O EAN usa tipo 2. O par EPC/série também é mantido no Hub.')
add('EPC existente é conferido nos vínculos nativos e na CEMovimentacaoCelula. Vínculo incompleto pede complementação; associação conflitante com outro produto é bloqueada. EAN legado válido cadastrado incorretamente como série, sem EPC na referência, pode ser corrigido na leitura em transação, preservando a auditoria de inclusão.')
h('Leitura no celular e no coletor')
add('O coletor envia a leitura como teclado e Enter. A configuração do gatilho é do equipamento. O botão de câmera atende o celular: câmera ao vivo em ambiente seguro; no HTTP, captura de imagem quando suportada. A leitura por câmera é do código impresso, não do RFID por rádio.','SmallCS')
page('6. Integração, auditoria e roteiro de aceite')
h('Instruções exclusivas - empresa Decis 1')
add('A instrução 900 (código interno 1900) foi preservada. Foram criadas instruções exclusivas: <b>12929</b> entrada em Semi Novos; <b>12930</b> saída de Semi Novos; <b>12931</b> saída do Físico; <b>12932</b> saída do Disponível; <b>12933</b> saída conjunta de Físico e Disponível. A saída conjunta usa um único item/série, evitando duplicar a saída na consulta documental. Não há geração fiscal ou financeira.')
h('Fontes e gravações')
table(['Dado','Fonte ou destino'],[
('Filiais / barracões / locais','CGFILIAL; CEArmazem; CETIPOQTDE. Cache do catálogo no PostgreSQL.'),('Usuários / códigos','SGUSUARIO.MATRICULA; CECODIGOBARRAS; vínculo existente na CEMovimentacaoCelula.'),('Pedidos da série','VDORCAMENTOI e VDOrcamentoINumeroSerie; VDPVENDAC e VDPVENDAOBS.'),('Romaneio e estoque','VDORCAMENTOC; VDORCAMENTOI; VDOrcamentoINumeroSerie; VDORCAMENTOOBS; CEMOVQTDE e atualização nativa de CEMOVQTDEITEM.'),('Auditoria','logistica_seminovos; CSH_WmsTriagens, CSH_WmsUnidades, CSH_WmsDocumentos e CSH_WmsInstrucoes.')],[140,359])
add('A fila de integração é verificada a cada 30 segundos. Cada operação tem uma chave própria; reenviar a mesma chave não repete movimentos. A mesma unidade é processada de forma serializada. Conflitos e erros permanentes exigem revisão; falhas de comunicação ficam aguardando confirmação.')
add('As características, o destino, a observação e o operador ficam registrados. Alterar o cadastro de uma característica não muda os registros anteriores. <b>Preços e custos não são consultados nem alterados pelo apontamento nesta revisão.</b>')
page('7. Roteiro de validação')
h('Conferência pela operação')
for n,t in enumerate([
'Selecionar a matrícula correta de cada operador e confirmar as filiais, os barracões e a permissão de apontamento.',
'Conferir os seis barracões importados e a correspondência do Barracão 2 da filial 11 com a descrição Mezanino no Decis.',
'Selecionar características e observação, confirmando que o fluxo não exige informações financeiras.',
'Testar EPC com série, sem série, vínculo incompleto, consulta de identificação e estoque sem movimento e troca de barracão com ou sem endereço obrigatório.',
'Conferir uma transferência no ERP: Físico -1, Disponível -1 e Semi Novos +1. Reconsultar a mesma operação e verificar que não duplicou.',
'Validar inclusão automática para a unidade sem saldo, não duplicação na releitura, observação, usuário, documento e endereço registrados.',
'Conferir o efeito da movimentação na consulta documental de estoque e definir a conciliação das movimentações realizadas diretamente no ERP.'
],1):item(n,t)
add('Validações desta revisão: 53 verificações de estoque/WMS e 42 de identificação; fluxo sem preços testado em navegador nas larguras desktop e celular, incluindo resumo de entradas e saídas, modal fixo, consulta sem movimentação, observação e endereço condicional. Testes nativos confirmaram transferência do produto 39508, inclusão do produto 20855 e troca de barracão sem duplicar entrada. Todas as movimentações de teste foram revertidas. A série S2726B22211383 retornou o pedido 738993, da filial 5, com observações.','SmallCS')
page('8. Regularização confirmada')
h('Unidade apontada em 10/11/2026')
table(['Campo','Registro confirmado'],[('Produto','20855 - Condensadora Multi Springer Midea'),('Série','S2726B22211383'),('EPC','079992900000000000028277'),('Filial / barracão','Filial 1 / código de barracão 3 - F01 - MGA - BARRACAO 01'),('Romaneio','1331129'),('Instrução','12929 - Hub - Entrada Semi Novos'),('Estoque','11 - Semi Novos'),('Saldo por série','1 unidade em Semi Novos; 0 no Físico')],[130,369])
add('A movimentação anterior usava o documento interno HS00000024. Ela foi vinculada ao romaneio 1331129, com série no item e na tabela auxiliar, EPC identificado pelo vínculo de códigos e comentário do documento. O retorno do apontamento foi atualizado no Hub.')
add('<b>O saldo agregado e a quantidade de movimentos foram preservados.</b> Não foi feita uma segunda entrada. O procedimento é idempotente: repetir a mesma operação recupera o mesmo documento.')
add('Para conferir no Decis, atualize a consulta por número de série e procure o romaneio 1331129. No portal, procure o produto, o EPC ou a série e confira as colunas Físico e Semi Novos.')

def footer(c,d):
 c.saveState();w,h=A4;c.setStrokeColor(line);c.line(48,45,w-48,45);c.setFont('Arial',8);c.setFillColor(muted);c.drawString(48,31,'CONTROL S HUB | LOGÍSTICA | 10/11/2026');c.drawRightString(w-48,31,f'{d.page}');c.restoreState()
doc=SimpleDocTemplate(str(out/'Apontamento_Semi_Novos_Documentos_Serie_EPC.pdf'),pagesize=A4,rightMargin=48,leftMargin=48,topMargin=43,bottomMargin=57,title='Apontamento Semi Novos - regras e validação',author='Control S Hub')
doc.build(story,onFirstPage=footer,onLaterPages=footer)
from pypdf import PdfReader
r=PdfReader(str(out/'Apontamento_Semi_Novos_Documentos_Serie_EPC.pdf'));print('PAGINAS',len(r.pages));print('TAMANHO', (out/'Apontamento_Semi_Novos_Documentos_Serie_EPC.pdf').stat().st_size)

