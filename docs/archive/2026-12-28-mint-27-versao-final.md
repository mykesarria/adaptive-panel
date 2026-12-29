# 3.6.1 no Linux Mint 27 oficial

28/12/2026. Mint 27 instalado pela ISO beta e atualizado para a versão oficial: Cinnamon 6.8.7, Muffin 6.8.9, CJS 140.3. All-in-one Positivo Master A2100, i3-7100U, placa Intel, dois monitores de 1366×768. A mesma bateria rodou em Wayland e em X11.

O motivo principal era o carregamento novo dos arquivos, feito para o Cinnamon 6.8 e até então testado só em simulação.

## Resultado

| Área | Wayland | X11 |
|---|---|---|
| Carregar uma versão nova desligando e ligando, sem sair da sessão | Funciona | Já carregada no login |
| Falha ao ligar ou desligar, valor fora do limite, arquivo danificado, recuperação do README | Funciona | Funciona |
| Uso do dock, mover, ocultar, arrastar, modo de edição | 57 de 57 | 57 de 57 |
| Arquivos danificados | 29, nenhum perdido | 29, nenhum perdido |
| Opções nos limites e aleatórias | 73 de 73 | 73 de 73, também reiniciando o Cinnamon |
| 25 combinações aleatórias em dois painéis | Sem erro | Sem erro |
| Valores maliciosos | 24 de 24 | 24 de 24 |
| Atualizar da 3.6.0 e voltar | Nada muda | Nada muda |
| Ligar e desligar 6 vezes | Volta ao painel nativo | Volta ao painel nativo |
| Overview e Expo | 27 de 28, exceção conhecida | 27 de 28, mesma exceção |
| Janelas e áreas de trabalho, duas listas de janelas | 38 de 40 | 40 de 40 |
| Temas, alto contraste e texto maior | 9 de 9 | 9 de 9 |
| Tela cheia | 11 de 11 | 11 de 11 |
| Trocar resolução, girar e apagar a tela | 10 de 10 | Não se aplica |
| Reiniciar o Cinnamon | Não se aplica | 3 de 3, mesmo layout |

- **Overview, exceção conhecida:** uma janela aberta com o Overview aberto só ganha o indicador quando ele fecha.
- **As duas de Wayland:** o botão da lista clássica pisca quando uma janela pede atenção. É um temporizador do próprio applet, e as duas leituras caíram em fases diferentes.

## Correções de 23/12, agora também no 6.8

- **AUD-24, espessura:** 2 gravações em 12 passos, nas duas sessões.
- **AUD-25, botões:** cerca de 29 desenhos na volta de uma área de trabalho com 7 botões.
- **AUD-26, sombra:** idêntica à original fora dos cantos em 7 de 7 situações, nas duas sessões.

## Corrigido durante o teste

"Abrir gerenciador de Processos" chamava o Superlight com `--page=processes`. Isso ignorava a última tela usada e ainda a substituía. Agora o programa é aberto sem argumentos.

## Processador

Milissegundos por segundo do Cinnamon, desligada / ligada / com cantos:

| Cena | Wayland | X11 |
|---|---|---|
| Mouse sobre a área de trabalho | 117 / 117 / 126 | 91 / 87 / 89 |
| Quatro trocas de foco por segundo | 115 / 125 / 137 | 119 / 138 / 141 |
| Arrastar uma janela | 209 / 227 / 302 | 276 / 290 / 374 |
| Mouse passeando no dock, com efeitos | 200 / 349 / 341 | 171 / 324 / 326 |
| Janela repintando a 60 Hz | 330 / 321 / 341 | 217 / 205 / 247 |

## Cuidado com o método

Em X11, o mouse virtual do Clutter às vezes perde o aperto do botão. O arraste e o menu do painel pareciam falhar. Com eventos reais do X (XTest), tudo passou. Use XTest para testes de mouse em X11.

## Suspender e retomar

Testado pelo mantenedor no Mint 27, sem defeitos. Não fez parte desta bateria.
