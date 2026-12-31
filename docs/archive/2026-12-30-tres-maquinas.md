# 3.6.1 final em três computadores

30/12/2026. Último teste antes do envio ao Cinnamon Spices. A primeira rodada não achou defeito novo na extensão. A verificação extra da ocultação achou um, já corrigido: veja [Ocultação](#ocultação).

| Computador | Sistema | Sessão |
|---|---|---|
| Positivo Master A2100, i3-7100U, dois monitores | Linux Mint 27, Cinnamon 6.8.7 | X11 e Wayland |
| AMD A10-9700, disco rígido | Linux Mint 22.3, Cinnamon 6.6.9 | X11 |
| O mesmo AMD, só ocultação e fluidez | Linux Mint 27, Cinnamon 6.8.7 | X11 |
| Dell Latitude 3440, dois monitores, uso diário | LMDE 7, Cinnamon 6.6.9 | X11 |

## Resultado

| Área | Mint 27 X11 | Mint 27 Wayland | Mint 22.3 X11 |
|---|---|---|---|
| Segundo monitor: desligar, religar, resolução, lado, principal, girar, espelhar | 28 de 28 | 28 de 28 | Um monitor só |
| Uso prolongado | 12 min, 289 rodadas, sem falha | 12 min, 283 rodadas, sem falha | 8 min, 173 rodadas, sem falha |
| Memória em 15 recargas e 50 janelas com cantos | Estabiliza | Estabiliza | Estabiliza |
| Carregar, falhar ao ligar e ao desligar, arquivo danificado | Sem falha | Sem falha | Sem falha |
| Uso do dock, mover, vertical, modo de edição, clique | Feito em 28/12 | 50 de 50 | 50 de 50 |
| Janelas e áreas de trabalho | Feito em 28/12 | 36 de 40 | 40 de 40 |
| Overview e Expo | Feito em 28/12 | 21 de 24 | 23 de 24 |
| Trocar resolução, girar e apagar a tela | Na primeira linha | 10 de 10 | Não se aplica |
| Arquivos danificados | Feito em 28/12 | Feito em 28/12 | 29, nenhum perdido |
| Valores maliciosos | Feito em 28/12 | Feito em 28/12 | 24 de 24 |
| Atualizar da 3.6.0 com o Cinnamon aberto, e voltar | Feito em 28/12 | Feito em 28/12 | Nada muda |
| Temas, tela cheia, sombra das janelas | Feito em 28/12 | Feito em 28/12 | Sem falha |
| Ligar e desligar 6 vezes, reiniciar o Cinnamon 3 vezes | Feito em 28/12 | Não se aplica | Sem diferença |

No Dell, a versão final substituiu a de 23/12: mesmo layout, mesmas configurações, três ciclos de ligar e desligar sem diferença e log limpo.

Instalar e desinstalar pelo código do próprio Cinnamon (`cinnamon.harvester`), a partir do zip do Spices, também funciona. A desinstalação não deixa arquivos.

## As exceções da tabela

- **Overview e Expo:** com o Overview aberto, o indicador da janela em foco só é atualizado quando ele fecha. O Cinnamon esconde os painéis enquanto o Overview está aberto, então isso não aparece na tela.
- **Janelas em Wayland:** os quatro casos são o botão que pisca quando uma janela pede atenção. A extensão não mexe nessa classe; as duas leituras caem em fases diferentes do piscar.

## Defeitos do Cinnamon, não da extensão

Cada um foi repetido com a extensão desligada.

- **Expo preso (6.6.9):** abrir e fechar o Expo várias vezes em menos de 0,1 s deixa bloqueios de teclado acumulados e pode prender o Expo na tela. Acontece sem nenhuma extensão. Só reiniciar o Cinnamon resolve.
- **Avisos no log (6.6.9):** `g_hash_table_iter_next` ao maximizar ou usar tela cheia, e `MetaWindowActorX11 already disposed` ao fechar uma janela durante a troca de área de trabalho.
- **Aviso no log (6.8.7, Wayland):** `clutter_actor_get_allocation_box` ao abrir janelas dentro do Overview.

## Limite de uso

Uma largura fixa menor que os ícones faz o conteúdo passar da borda do dock. Ele volta ao normal quando a largura aumenta, e o modo de ajuste ao conteúdo não tem esse problema.

## Processador

Mint 22.3, milissegundos por segundo do Cinnamon, desligada / ligada / com cantos:

| Cena | Tempo |
|---|---|
| Área de trabalho parada | 1,4 / 1,3 / 5,3 |
| Mouse sobre a área de trabalho | 72 / 70 / 66 |
| Quatro trocas de foco por segundo | 116 / 147 / 168 |
| Arrastar uma janela | 315 / 332 / 403 |
| Mouse passeando no dock, com efeitos | 134 / 344 / 354 |

O 5,3 da área de trabalho parada vem de uma das duas medições (9,7 e 1,0).

## Cuidado com o método

- Um applet que muda de largura, como um monitor de sistema, muda a largura do dock. Compare a folga em volta do conteúdo, não a largura.
- Depois de testar o Expo muito rápido no 6.6, reinicie o Cinnamon. O estado preso contamina os testes seguintes.

## Ocultação

Verificação extra pedida antes do envio, no Mint 27 (Wayland, dois monitores), no Mint 22.3 (X11) e no Mint 27 (X11, no AMD). Script `hide.py`: oito combinações de borda e estilo, com 47 ou 48 verificações cada. Cobre ocultação automática e inteligente, entradas e saídas rápidas, menu aberto, atrasos, conteúdo que muda com o painel escondido, janela movida, maximizada, minimizada e em tela cheia, troca de área de trabalho, Overview, e ligar e desligar a extensão com o painel escondido.

| | Mint 22.3 X11 | Mint 27 Wayland | Mint 27 X11 (AMD) |
|---|---|---|---|
| Com a correção | 380 de 380 | 379 de 380 | 380 de 380 |
| Uso prolongado, 3 a 4 min | 85 rodadas, sem falha, memória estável | 95 rodadas, sem falha, memória estável | 67 rodadas, sem falha, memória estável |

**Defeito corrigido:** no Cinnamon 6.6, um dock em "ajuste ao conteúdo" voltava com o espaço de um botão a mais quando uma janela fechava com ele escondido e nenhuma outra ficava em foco. O Clutter guarda a medida antiga de uma caixa que perde um filho enquanto o painel está escondido. Antes, 6 de 6 tentativas erradas; depois, nenhuma. O teste novo em `test-extension.js` falhou antes da correção.

**A falha que resta é do Cinnamon.** Na borda que divide dois monitores, um painel escondido deixa uma faixa de 1 px. Repetido com a extensão desligada:

- com 44 px de espessura, o painel pode não reaparecer se o ponteiro parar exatamente na divisa (3 de 3 sem a extensão, 3 de 3 com ela; com 36, 40, 48 e 52 px não acontece);
- sair e voltar à borda antes de a animação terminar pode não ser percebido (9 de 24 sem a extensão, 8 de 24 com ela).

## Fluidez

Quadro a quadro, extensão desligada / ligada. As três primeiras cenas do Mint 27 e as de esconder e do ponteiro no Mint 22.3 foram medidas com a correção; as outras, antes dela, em código que ela não toca. "Pausas" são intervalos acima de 25 ms no laço do Cinnamon, em duas rodadas de 3 a 5 s.

| Cena | Mint 27: trabalho por quadro | Pausas | Mint 22.3: trabalho por quadro | Pausas |
|---|---|---|---|---|
| Esconder e mostrar, ponteiro sobre os ícones | 4,3 / 2,3 ms | 2 / 11 | 5,0 / 4,6 ms | 2 / 12 |
| O mesmo, sem efeitos nos ícones | 4,3 / 3,0 ms | 4 / 6 | 5,1 / 4,6 ms | 4 / 6 |
| Arrastar janela com ocultação inteligente | 1,9 / 1,9 ms | 0 / 0 | 4,8 / 4,8 ms | 1 / 3 |
| Arrastar janela | 1,8 / 1,9 ms | 1 / 1 | 4,6 / 4,7 ms | 2 / 2 |
| Redimensionar janela | 1,4 / 1,2 ms | 2 / 0 | 4,1 / 4,2 ms | 1 / 3 |
| Abrir o menu | 6,7 / 6,9 ms | 11 / 11 | 23,5 / 24,2 ms | 66 / 67 |
| Ponteiro passeando no dock | 3,7 / 2,3 ms | 4 / 6 | 5,6 / 4,4 ms | 5 / 29 |

As pausas a mais, de 25 a 50 ms, vêm do realce e da animação do ícone sob o ponteiro. Quem quiser pode desligar esses efeitos nas configurações. Elas foram reduzidas depois desta tabela: veja [Ponteiro sobre os ícones](#ponteiro-sobre-os-ícones).

Em repouso não há diferença: 25 ms por segundo nos dois casos no Mint 27; 6 desligada e 5 ligada no Mint 22.3. Ligar a extensão leva cerca de 45 ms no Mint 27 e 260 ms no Mint 22.3. A conta do comprimento do dock, com a correção, leva 0,07 e 0,19 ms.

**Cuidado:** a cena de esconder precisa do dock no monitor da origem. Na primeira rodada do Mint 27 ele estava no outro e nunca apareceu; `flips.py` confere isso.

### Ponteiro sobre os ícones

Medido no AMD com Mint 27 (X11). Duas causas, as duas na extensão:

- ao passar de um botão para o vizinho, todos os ícones recebiam "volte" e "suba" no mesmo instante. No vão entre dois botões, eles chegavam a cair de 14 para 3,5 px e subiam de novo;
- os indicadores mediam o botão inteiro a cada quadro da animação, embora só o deslocamento mudasse.

Agora a volta espera 100 ms enquanto o ponteiro continua no painel, e os indicadores só somam o deslocamento.

| Três passadas pelo dock, efeito Plank | Desligada | Antes | Depois |
|---|---|---|---|
| Pausas acima de 25 ms | 0 a 4 | 11 a 12 | 4 a 6 |
| As mesmas, com cantos arredondados | - | 4 a 11 | 2 a 6 |
| Menor altura do ícone no vão | - | 3,5 px | 13,1 px |

As pausas que restam somam o trabalho do Cinnamon ao trocar o botão em destaque (5 a 12 ms) com o início da animação. A primeira versão da correção passava nos testes simulados, mas não no computador: no Cinnamon 6.8 o vão pertence à caixa de rolagem da lista, não à lista. O teste agora cobre esse caso.

A versão final repetida nos outros computadores. No Dell, só o painel de uso diário, sem abrir janelas:

| Pausas acima de 25 ms em três passadas | Desligada | Antes | Depois |
|---|---|---|---|
| Mint 27 Wayland (Positivo) | 1 a 2 | 3 e 5 | 2 e 3 |
| Mint 22.3 X11 (AMD) | 0 a 3 | 18 e 25 | 13 e 15 |
| LMDE 7 X11 (Dell) | 1 | não medido | 0 |

No vão, a menor altura do ícone foi de 2,8 a 6,3 px para 13,0 px no Wayland (de 14). No Mint 22.3 foi de 3,0 a 6,5 para 6,1 a 6,5 px (de 7).

A ocultação também foi repetida inteira com a versão final: 380 de 380 no Mint 22.3 e 379 de 380 no Wayland. A falha é a mesma da tabela em [Ocultação](#ocultação), na borda que divide os monitores. O log do Wayland tem um erro do Cinnamon no mesmo lugar, `panel is null` em `tooltips.js`: com o dock escondido na divisa, a dica de texto procura o painel no monitor vizinho. Já aparecia antes desta mudança e nada aparece na tela. Uso prolongado de 3 min sem falha nos dois.

#### Segunda redução

No Mint 22.3 ainda sobravam pausas. Medindo parte por parte a troca de botão, dois custos eram evitáveis:

- o `ease()` do Cinnamon liga sinais que só a volta do ícone usa. A subida agora usa a animação nativa do Clutter: 3,1 para 1,5 ms por troca;
- um aplicativo fixado, sem janelas, recebia o mesmo estilo escrito em outra ordem ao entrar e ao sair o ponteiro. O St refazia o botão inteiro por causa disso. O texto agora é sempre igual.

| Três passadas, Mint 22.3 X11 (AMD), duas rodadas | Desligada | Antes | Depois |
|---|---|---|---|
| Pausas acima de 25 ms | 2 a 5 | 12 e 14 | 9 e 10 |
| As mesmas, com cantos arredondados | - | 7 e 6 | 2 e 3 |

"Antes" é a tabela anterior, medida de novo com o Cinnamon recém-reiniciado. Uma rodada foi descartada: na sessão que já tinha passado pela bateria anterior, até a extensão desligada tinha 13 pausas. O que resta é o próprio St recalculando o botão em destaque.

As outras cenas no AMD com Mint 27, desligada / ligada, em duas rodadas:

| Cena | Trabalho por quadro | Pausas |
|---|---|---|
| Esconder e mostrar | 3,1 / 3,6 ms | 0 / 8 |
| Arrastar janela | 2,9 / 3,1 ms | 1 / 1 |
| Arrastar janela com ocultação inteligente | 2,8 / 2,9 ms | 1 / 1 |
| Redimensionar janela | 3,5 / 3,3 ms | 1 / 0 |
| Abrir o menu | 9,0 / 8,5 ms | 11 / 11 |

Arrastar, redimensionar e abrir o menu estão no nível do Cinnamon sem a extensão: não há o que ganhar neles pelo lado da extensão. As pausas ao esconder e mostrar variaram de 4 a 8 entre rodadas iguais.

## Revisão da geometria

Feita depois da tabela acima, antes do envio. O código foi relido e cada pulo ou perda foi reproduzido em teste antes da correção. Medido no Positivo (Mint 27, Wayland) e no AMD (Mint 22.3, X11). O Mint 27 com X11 foi conferido em 31/12 (última seção).

| Situação | Antes | Depois |
|---|---|---|
| Controle de espessura do Cinnamon que volta ao valor inicial | valor errado em 3 de 5 arrastes | 0 de 5 |
| Dock durante esse arraste (Wayland), passos no sentido contrário | 20 a 22 | 0 a 1 |
| Janela maximizada ao adicionar, remover ou afinar um painel | ia para trás do painel e voltava | fica no lugar |
| Painel movido pelo Cinnamon com o botão pressionado, em edição | ficava fora do lugar | volta ao soltar |
| Dock ajustado ao conteúdo ao soltar um applet, em edição | encolhia e crescia | mantém o tamanho |

A espessura se perdia porque o registro da altura em vigor ainda guardava o valor inicial: a volta a ele parecia uma escrita da própria extensão.

O arraste da espessura agora tem mais pausas do que antes: 35 a 38 no Wayland e cerca de 51 no AMD. O Cinnamon sem a extensão tem 32 a 34. A versão anterior tinha 4 a 6 no Wayland porque desfazia cada passo, e o painel quase não mudava de tamanho.

A volta dos ícones do dock também passou à animação nativa: 3,4 para 2,3 ms por troca no AMD e 2,7 para 1,2 ms no Wayland, com seis amostras em cada. As pausas ao esconder e mostrar não mudaram.

Bateria final: ocultação 380 de 380 no AMD e 379 de 380 no Wayland, com a falha já conhecida na borda entre os monitores. Uso prolongado de 3 min sem falha nos dois. Atualização a partir da 3.6.0 e volta sem perda. No Overview, as mesmas diferenças da versão anterior.

**Dois monitores (Wayland):** neste dia só a parte de resolução e posição terminou (9 de 9). As partes de desligar um monitor e trocar o principal foram interrompidas e passaram em 31/12 (última seção). Uma tentativa anterior delas não vale: partiu de dois painéis, e o teste espera um.

## Edição de estilo com o painel oculto

Feita no mesmo dia, longe das máquinas de teste: leitura do código e três sessões isoladas do Cinnamon 6.6.9 (Wayland aninhado, desenho por software) neste computador. Confirmada em computador real em 31/12 (última seção). Os tempos dessas sessões não servem como medida de fluidez.

Cada opção foi mudada com o dock visível e depois com o dock oculto. O estado de cada botão (indicador, fundo, recorte, posição do ícone, hover) tinha de ser igual no fim.

| Verificação | Resultado na versão final |
|---|---|
| 29 mudanças de indicador, ícone, hover, canto, borda, sombra, espessura; ocultação desligada depois | 29 de 29 |
| As mesmas, com ocultação inteligente e a janela saindo de cima | 29 de 29 |
| Espessura mudada com o dock oculto | 18 de 18 (antes, 14 de 18) |
| Borda mudada com o dock oculto, em três bordas da tela | 18 de 18 (antes, 11 de 18) |
| Doze mudanças seguidas com o dock oculto; painel à esquerda, à direita e em cima | sem diferença |
| Dock que se esconde com o ponteiro sobre um ícone, nos três efeitos | nenhum ícone levantado, nenhum hover preso |

A tabela acima é do dock flutuante ajustado ao conteúdo. Os outros tipos de painel passaram por oito mudanças cada (espessura, borda, indicadores, cantos), alternando os dois tipos de ocultação, e pelo teste do ponteiro:

| Tipo de painel | Versão anterior | Versão final |
|---|---|---|
| Inteiro, embaixo (duas rodadas) | sem falha | sem falha |
| Inteiro, à esquerda, à direita e em cima (só ocultação automática) | não testado | sem falha |
| Largura em porcentagem, encostado na borda | sem falha | sem falha |
| Quase inteiro, flutuante | sem falha | sem falha |
| Largura fixa, flutuante | 1 de 8 | sem falha |
| Dock que vira painel inteiro | 2 de 8 | sem falha |

A falha dependia do momento, então "sem falha" na versão anterior não prova que o tipo estava livre dela. Dois painéis ao mesmo tempo e dois monitores estão na seção seguinte.

**Causa das duas falhas:** no Cinnamon 6.6 a caixa que o sinal `allocation-changed` entrega é memória reaproveitada. O observador guardava essa caixa e, no sinal seguinte, comparava a caixa nova com ela mesma. Durante o deslizamento isso valia como "nada mudou". Agora ele guarda os quatro números.

**Fica como está:** depois de mudar a espessura com o dock oculto, o traço do indicador pode sair com a largura antiga em 1 a 3 quadros da primeira aparição (5 de 12 vezes nesta simulação, que é lenta), enquanto o dock ainda desliza.

**Defeito do Cinnamon, não da extensão:** ao ligar a ocultação inteligente de novo com a mesma janela em foco, o painel deixa de acompanhar essa janela até o foco mudar. Acontece também com a extensão desligada.

## Combinações de opções

Rodada simulada no Cinnamon 6.6.9 (Wayland aninhado). São 37 parâmetros da extensão e 258 combinações nas quatro bordas, montadas para que cada par de valores apareça ao menos uma vez em cada borda. Trios de valores não são garantidos. Cada combinação passa por regras de indicador, cor, fundo, movimento do ícone e hover com o painel visível; depois é aplicada de novo com o painel oculto e o resultado tem de ser igual.

| Verificação | Resultado na versão final |
|---|---|
| 258 combinações, com o ponteiro andando até a borda | 258 sem aviso |
| Mudar e desfazer com o painel oculto (12 casos, dois intervalos) | 24 de 24 (antes, 21 de 24) |
| Dois painéis no mesmo monitor; mudar um não altera o outro | 9 rodadas, sem falha (antes, 6 falhas em 15) |
| Um painel em cada um de dois monitores | 9 rodadas, sem falha (antes, 9 falhas em 14) |
| Hover de "Mostrar área de trabalho" e da barra de canto | 32 rodadas, sem falha |
| Desligar a extensão com o painel oculto ou com o ponteiro sobre um ícone | 14 rodadas, tudo volta ao original (21 de 21 também antes) |

**Defeito corrigido:** num painel inteiro ou de largura em porcentagem, a espessura que mudava e voltava com o painel oculto deixava o fundo dos botões de 1 a 21 px fora do centro. A lista de janelas troca os ícones, que ficam sem tamanho enquanto o painel está oculto, e o centro saía da largura pedida pelo botão em vez da que ele tem.

**Limite, com causa não encontrada:** se o ponteiro salta para a borda num único evento logo depois de uma mudança feita com o painel oculto, o Cinnamon às vezes não avisa que ele entrou, e o painel só volta no próximo movimento (19 de 145 e, no pior caso, 13 de 27). Sem mudança, ou sem a extensão, não aconteceu. Com o ponteiro andando até a borda foram 0 de 110. Na primeira rodada isso gerou 2 dos 5 avisos; os outros 3 eram combinações sem nenhum efeito ligado, que o teste não sabia conferir.

## Dell com LMDE 7 (sessão real, X11, Cinnamon 6.6.9)

A bateria de estilo rodou na sessão real, com os applets e as janelas do usuário. No fim, as configurações do Cinnamon e da extensão ficaram idênticas ao backup.

| Verificação | Resultado na versão final |
|---|---|
| Layout do próprio usuário: 8 opções mudadas e desfeitas com o painel oculto, dois intervalos, dois tipos de ocultação | 32 de 32 |
| Painel volta quando o ponteiro anda até a borda | 12 de 12 |
| Mudar e desfazer com o painel oculto (`back.py`) | 24 de 24 (na primeira rodada, 23 de 24) |
| Espessura mudada com o dock oculto | 18 de 18 |
| 29 mudanças de estilo, com ocultação automática e inteligente | 58 de 58 |
| 12 combinações, painel embaixo | sem defeito; 4 avisos do próprio teste |

**Defeito encontrado e corrigido aqui:** com muitos applets, os botões da lista encolhem até ficar mais estreitos que o ícone (19 px para 48 px). A primeira correção media pela caixa do ícone, que então não dá o centro. Na volta só o ícone muda de tamanho, e o fundo ficava 14,5 px fora. Agora o ícone sem tamanho é acompanhado até recebê-lo.

**Avisos que não são defeito:** três combinações encostam na borda ou viram painel inteiro porque havia uma janela maximizada, como a opção manda; a quarta tinha 700 px de largura, e os botões ficavam com 1 px. Com o ponteiro parado sobre um ícone enquanto o painel é escondido à força, o hover continua ativo no X11; acontece igual só com o Cinnamon.

**Cuidado com a simulação:** ao iniciar, o `xapp-sn-watcher` apaga `/dev/shm/xapp-tmp-*.png`, inclusive os da sessão real. As sessões simuladas agora usam um `/dev/shm` próprio.

## Conferência em computador real (31/12/2026)

Versão final (`f66ab3c`) no Positivo A2100 (Mint 27, dois monitores, em Wayland e depois em X11) e no AMD (Mint 22.3, X11). As duas máquinas foram restauradas no fim e conferidas com os backups.

| Verificação | Mint 27 Wayland | Mint 27 X11 | Mint 22.3 X11 |
|---|---|---|---|
| 258 combinações nas quatro bordas | 246 | 246 | 258 |
| 29 mudanças de estilo com o painel oculto, dois tipos de ocultação | 58 de 58 | 58 de 58 | 58 de 58 |
| Ocultação | 380 de 380 | 380 de 380 | 380 de 380 |
| Desligar monitor, trocar o principal, resolução e posição | 28 de 28 | 28 de 28 | um monitor só |
| Mudanças seguidas procurando layout antigo no fim | 222, nenhum | 160, nenhum | 88, nenhum |
| Uso prolongado de 3 min | 71 rodadas, 0 problemas | 73 rodadas, 0 problemas | 63 rodadas, 0 problemas |

Applets, dois painéis, dois monitores e desligar a extensão rodaram dezenas de vezes em cada sistema. No X11 do Mint 27 foram 62 rodadas sem aviso. No Wayland, uma rodada de dois monitores deu 2 avisos (abaixo).

**As 12 combinações que faltam no Mint 27** são todas do painel à esquerda, na borda comum aos dois monitores: depois de a espessura ir de 56 para 90 com o painel oculto, ele não volta pelo ponteiro. Acontece igual com a extensão desligada. No Wayland, outras 9 só passaram na repetição com a lista de janelas sozinha: os botões não cabiam e a lista do 6.8 rolava, então o teste apontava para o lugar errado.

**Fluidez no Mint 27 com X11:** 1 pausa acima de 25 ms em 10 aparições do painel com a extensão, 4 em 10 sem ela. No hover, 7 pausas com a extensão e 1 sem; a pior foi de 36 e 35 ms.

**Visto e não explicado por completo:** no Wayland, o traço do indicador apareceu com 54 px em vez de 39 em 1 de 20 rodadas de dois monitores. Não se repetiu em 41 rodadas. Parece um instante da transição, sem prova.

**Já conhecidos:** no X11 o hover continua ativo sob o ponteiro parado quando o painel é escondido à força, também sem a extensão. Mudar a espessura para 36 com o painel oculto ainda mostra um quadro com a medida antiga.

**Defeito encontrado pelo usuário durante os testes e corrigido:** com os indicadores personalizados desligados e "Arredondamento do fundo dos aplicativos" acima de zero, a linha azul do tema acompanhava os cantos do botão e as pontas subiam em volta do ícone. A linha é a borda de 2 px que o tema põe em um lado do botão, e a extensão arredondava o botão além do fundo que desenha. O fundo desenhado também cobria essa linha no app em foco, até com arredondamento zero quando a animação dos ícones estava ligada. Agora o botão fica reto quando o tema usa borda em um lado só, e o fundo deixa livre o lugar da linha visível. Um tema com contorno nos quatro lados continua com os cantos arredondados.

Com essa correção, em X11, foram repetidas só as verificações que passam por ela: 29 de 29 mudanças de estilo com o painel oculto em cada máquina, e as 131 combinações com os indicadores personalizados desligados. No Mint 22.3 passaram 131; no Mint 27, 124, e as outras 7 são da borda comum aos dois monitores, descrita acima.

**Menos avisos do verificador do Spices, no mesmo dia:** de 9 para 3. O menu do painel procura o monitor do sistema na lista de aplicativos do Cinnamon, não no disco, e usa um ícone fixo, o mesmo que já aparecia. A leitura das configurações ficou em um lugar só em cada programa, e a primeira gravação depende só da criação do arquivo, que falha se ele já existir. Conferido no Mint 27 e no Mint 22.3, em X11: primeira instalação, gravação, arquivo danificado, menu, monitor do sistema e janela de configurações, sem falha. Salvar uma opção leva o mesmo tempo de antes (cerca de 3,5 ms no Positivo; de 33 a 55 ms no AMD, que tem disco rígido).

**Versão final (`a7fc556`) no Wayland do Mint 27, no mesmo dia:** teste curto do que mudou desde `f66ab3c`. Configurações, primeira instalação, arquivo danificado, menu e monitor do sistema sem falha; 29 de 29 mudanças de estilo com o painel oculto; linha do tema reta nas imagens. Das 32 combinações da borda de baixo com os indicadores desligados, 24 passaram direto e 8 na repetição com a lista de janelas sozinha: os botões não cabiam e o ponteiro do teste não chegava a eles. As outras três bordas não foram repetidas no Wayland. A geometria e o modo de edição terminaram iguais aos de `f66ab3c` no Wayland e nos dois sistemas em X11. Logo depois de ligar a extensão, ou no instante em que o modo de edição começa, uma medida pode sair diferente enquanto o Cinnamon recalcula o painel. Isso acontece nas duas versões.
