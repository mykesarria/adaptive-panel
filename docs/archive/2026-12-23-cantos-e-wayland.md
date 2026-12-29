# Cantos das janelas e Wayland: saída do experimental

22 e 23 de dezembro de 2026. Objetivo: decidir, com testes, se "Cantos das janelas" e o suporte a Wayland podem deixar de ser experimentais.

## Resultado

| Item | Decisão | Pendência |
| --- | --- | --- |
| Cantos das janelas | Estável em X11 e Wayland, desligado por padrão | Nenhuma que impeça a promoção |
| Linux Mint 27 em X11 | Validado em máquina real | Uso prolongado de verdade; suspender e retomar |
| Linux Mint 22.3 em X11 (Cinnamon 6.6.9) | Validado em máquina real, com disco rígido | Uso prolongado de verdade; suspender e retomar |
| Wayland no Cinnamon 6.8 (Linux Mint 27) | Estável, confirmado na mesma bateria de X11 | Uso prolongado de verdade; suspender e retomar |
| Wayland no Cinnamon 6.6 | Segue experimental | O próprio Cinnamon 6.6 chama essa sessão de "Experimental" |

A regra do projeto era só declarar o Wayland estável depois do Cinnamon. Isso aconteceu no Linux Mint 27: a [página oficial](https://www.linuxmint.com/rel_adrien_whatsnew.php) diz que o Wayland é totalmente suportado, e a sessão agora se chama "Cinnamon (Wayland)", sem o "(Experimental)" que ainda existe no 6.6.9.

## Onde foi testado

- **Mint 27 real:** notebook i3-7100U com placa Intel, tela de 1366×768, Cinnamon 6.8.7, em X11 e em Wayland.
- **Mint 22.3 real:** PC AMD com disco rígido mecânico, tela de 1366×768, Cinnamon 6.6.9, em X11.
- **Sessões isoladas:** Cinnamon 6.6.9 em X11 e em Wayland, com um e dois monitores simulados e renderização por software.

## Defeitos encontrados e corrigidos

| ID | Defeito | Correção |
| --- | --- | --- |
| AUD-11 | A última linha de pixels das quatro bordas retas escurecia cerca de 5% (14 de 255). A suavização usava meia-largura de 0,7 pixel. | Meio pixel físico de cada lado, também em HiDPI |
| AUD-12 | Desmarcar "não arredondar lado a lado" não fazia nada com as opções de fábrica. O Cinnamon informa essas janelas como maximizadas na vertical, e a regra das maximizadas ganhava. | O lado a lado é decidido antes |
| AUD-13 | Cada pintura relia duas matrizes de 16 campos em JavaScript: 380 dos 521 µs. Todas as janelas visíveis pagavam isso a cada quadro. | A área de cada janela fica guardada até a textura mudar. O painel usa a mesma máscara, mas continua medindo sempre |
| AUD-14 | Com os perfis dos painéis ilegíveis dentro do arquivo, os painéis ficavam nativos e ninguém era avisado. | O mesmo aviso do arquivo ilegível |
| AUD-15 | Com o disco cheio, uma mudança esvaziava o arquivo de configurações. O GLib coloca a cópia cortada no lugar quando a escrita falha. | A extensão e a janela de configurações recusam a mudança e o arquivo antigo fica intacto |
| AUD-16 | Abrir e fechar o Overview refazia toda a decoração quatro vezes, sem escrever nenhum estilo. | Só geometria e janelas, mais o que mudou ou foi pedido: de 23 a 33 ms para 6 a 10 ms por passagem |
| AUD-17 | Cada janela minimizada, aberta ou fechada pedia redesenho completo do painel, em geral duas vezes. | Só os botões de janela são conferidos, inclusive os novos |
| AUD-18 | Na troca de área de trabalho, o Cinnamon esconde os botões das janelas das outras áreas. A extensão tirava a decoração deles e punha de novo na volta. | Os botões escondidos guardam a decoração, e cada fundo é pintado uma vez por passagem |
| AUD-19 | O dock ajustado ao conteúdo crescia demais e encolhia de volta ao abrir uma janela. A lista de janelas do 6.8 mostra uma seta de rolagem até caber, e o dock contava a seta. | A seta não entra no comprimento |
| AUD-20 | No Cinnamon 6.6, a borda do painel empurrava os ícones para fora do centro pela largura dela. | A borda é pintada em volta dos ícones; só as pontas do painel reservam espaço |
| AUD-21 | O instalador e o `diagnose.sh` importavam módulos Python da pasta de onde eram chamados. Um `json.py` em Downloads seria executado. Vale também para os pacotes até a 3.6.0. | Python em modo isolado (`-I`) |
| AUD-22 | Janelas arredondadas escondidas atrás de uma maximizada ou em tela cheia continuavam sendo desenhadas. Seis delas derrubavam um vídeo em tela cheia de 60 para 35 quadros por segundo. | Janela escondida fica sem o efeito, que volta assim que ela aparece, no máximo duas por quadro |
| AUD-23 | No Cinnamon 6.8, a borda deslocava os ícones em até 4 px nas espessuras que eles ocupam por inteiro (24, 32 e 48 px, por exemplo). A correção do AUD-20 usa uma camada que só existe no 6.6. | As zonas do painel recebem de volta a espessura que a borda tirou, por uma restrição do Clutter ligada só enquanto há borda |
| AUD-24 | Arrastar o controle de espessura gravava o arquivo de configurações duas vezes por passo, com espera do disco. Num disco rígido, o painel travava 0,37 s por passo, e até 1,2 s. O controle do próprio Cinnamon também ficava lento. | Uma gravação quando o arraste começa e outra quando para. Se o Cinnamon cair no meio, a espessura original volta |
| AUD-25 | Quando os botões das janelas voltavam ao painel, cada um media e pintava todos os outros durante a organização da tela: 102 pinturas para 7 botões. | Os botões são medidos e pintados juntos, logo antes de a tela ser desenhada |
| AUD-26 | No Cinnamon 6.6, arredondar uma janela apagava a sombra dela em cima e à esquerda. O Cinnamon começa a textura de qualquer efeito na janela, e não onde a sombra começa. | O desenho é deslocado para caber inteiro na textura e volta ao lugar na tela |

Cada correção tem um teste que falhou antes dela.

A primeira versão do AUD-13 também guardava a área do painel. A revisão mostrou que isso estava errado: um ícone animado pode deslocar a textura do painel sem mudar o tamanho dela. O caso virou teste. Nas janelas, a área guardada foi igual a uma medição nova em 54 de 54 comparações, com trocas de foco e movimentos.

## Cantos das janelas

**Aparência.** Capturas com o efeito ligado e desligado foram comparadas pixel a pixel. Fora dos cantos, nenhum pixel mudou em xed, Nemo, calculadora, Zenity, Celluloid, Nautilus, Pix e Drawing. As diferenças restantes eram conteúdo em movimento: cursor piscando, engrenagens e gráficos do Superlight. Firefox e LibreOffice abriram maximizados, então ali só se confirmou que ficam nativos.

**Estados.** Maximizar, tela cheia, lado a lado, minimizar, trocar de área de trabalho, opacidade, raios 0, 1 e 48, exceções por aplicativo, 40 redimensionamentos rápidos, Overview, Expo e diálogos: 24/24 no X11 isolado e 26/26 no Wayland isolado. No Mint 27, 22 de 23; o caso restante era o canto de outra janela, visto através da janela translúcida.

**Escala.** Em 2× e em 1,5× simulados, só os cantos mudaram.

**Vazamentos.** Depois de 220 janelas abertas e fechadas e 25 vezes ligando e desligando, não sobrou registro, conexão nem efeito.

**Peso no Mint 27.** Tempo a mais por segundo com o efeito ligado:

| Cena | CPU antes | CPU depois | Placa de vídeo |
| --- | --- | --- | --- |
| Janela de 420×300 repintando a 60 Hz | 80 ms | 42 ms | 12 ms |
| Janela de 1000×620 repintando a 60 Hz | 45 ms | 27 ms | 41 ms |
| Janela de 700×480 sendo movida | 107 ms | 72 ms | 32 ms |
| Oito janelas, uma repintando | 106 ms | 57 ms | 31 ms |

Mil milissegundos equivalem a um núcleo, ou à placa de vídeo, ocupados o tempo todo. O custo da placa é próprio da técnica, que redesenha a janela inteira numa textura. Por isso a opção continua desligada por padrão.

Só a linha das oito janelas foi medida com a versão final. As outras três são de antes do último ajuste, que evita o cálculo em janelas paradas.

## Wayland

| Teste | Onde | Resultado |
| --- | --- | --- |
| Desconectar e reconectar o segundo monitor e o principal, trocar a ordem, 12 ciclos rápidos | Isolado, dois monitores | 16/16, perfis idênticos |
| Trocar resolução, girar 90° e 180°, apagar e acender a tela três vezes | Mint 27 real | 10/10, mesmo layout |
| Dock em 2× e 1,5× | Isolado | 2/2 |
| Uso prolongado, com docks, ocultação inteligente e cantos ligados | Mint 27 real | 20 minutos, 480 rodadas, nenhum problema, layout sempre igual; memória de 291 MB no primeiro minuto e 297 MB no vigésimo |

## Bateria no Linux Mint 27 em X11

Cinnamon 6.8.7, i3-7100U. A ordem foi estabilidade, configurações, painéis, fluidez, leveza e segurança. Tudo que foi medido teve a extensão desligada como referência.

| Etapa | Resultado |
|---|---|
| Estabilidade | Nove ciclos de ligar e desligar e cinco reinícios do Cinnamon sem diferença |
| Configurações | 29 arquivos danificados, 73 opções, atualização da 3.6.0 e volta |
| Painéis | Dock, barra, mover, editar e ocultar: 57 de 57. O mesmo com as animações do Cinnamon desligadas: 38 de 38 |
| Fluidez | Igual a sem a extensão, fora a animação dos ícones |
| Leveza | Parada, não gasta nada que dê para medir |
| Segurança | Um defeito, corrigido (AUD-21) |

### Fluidez

Pausas acima de 25 ms na mesma sequência de ações:

| Cena | Desligada | Ligada | Com cantos |
|---|---|---|---|
| Ocultar e mostrar o dock | 2 | 0 | 1 |
| Passar o mouse nos ícones, com animação | 1 | 5 | 4 |
| Passar o mouse nos ícones, sem animação | 1 | 1 | 1 |
| Minimizar e restaurar | 2 | 2 | 2 |
| Trocar de área de trabalho | 4 | 4 | 4 |
| Abrir e fechar janela | 9 | 10 | 11 |
| Menu | 7 | 4 | 6 |
| Overview | 5 | 6 | 3 |

Arrastar deu 2 e 0; redimensionar, 0 e 1. Maximizar perdeu 19, 18 e 19 quadros. Antes do AUD-18, a troca de área de trabalho dava 8 com a extensão e 10 com os cantos.

Na troca de área de trabalho a animação é igual nos três casos. A extensão acrescenta um quadro de 20 a 25 ms cerca de 70 ms depois que o movimento acaba, para conferir os botões das janelas.

Mudar o comprimento do dock custa um quadro de 23 ms com sombra e fundo arredondado, e 13 ms sem um dos dois. É o Cinnamon refazendo a sombra no processador. Quem tem um PC fraco ganha com comprimento fixo ou sem sombra.

### Leveza

Milissegundos de processador por segundo:

| Cena | Desligada | Ligada | Com cantos |
|---|---|---|---|
| Parado | 6,0 | 2,4 | 4,0 |
| Mouse sobre a área de trabalho | 90 | 90 | 91 |
| Quatro trocas de foco por segundo | 126 | 135 | 137 |
| Arrastar uma janela | 280 | 324 | 371 |
| Mouse passeando no dock, com efeitos | 195 | 326 | 324 |
| Janela de 760×420 repintando a 60 Hz | 200 | 213 | 282 |

O Cinnamon leva 92 ms a mais para iniciar (947 para 1040 ms) e usa 6,5 MB a mais (124 para 130 MB).

### Cantos das janelas em X11

23 de 23 estados de janela certos. Em xed, Nemo, calculadora, Zenity, Celluloid, Pix e Drawing, nenhum pixel mudou fora dos cantos. A opção custa placa de vídeo só na janela que está mudando:

| Cena | Placa antes | Placa depois | Memória |
|---|---|---|---|
| Janela de 420×300 repintando | 22 ms/s | 37 ms/s | +8 MB |
| Janela de 1000×620 repintando | 44 ms/s | 93 ms/s | +16 MB |
| Janela de 700×480 sendo movida | 143 ms/s | 188 ms/s | +12 MB |
| Oito janelas, uma repintando | 37 ms/s | 111 ms/s | +59 MB |

Vídeo com seis janelas escondidas atrás, antes e depois do AUD-22:

| Cena | Sem cantos | Antes | Depois |
|---|---|---|---|
| Tela cheia | 60 quadros/s | 35 quadros/s | 60 quadros/s |
| Tela cheia, placa de vídeo | 258 ms/s | 243 ms/s, com menos quadros | 259 ms/s |
| Maximizado, placa de vídeo | 233 ms/s | 414 ms/s | 235 ms/s |

A versão final repetiu esses valores: 61 quadros por segundo, 260 ms/s em tela cheia e 236 ms/s maximizado.

As janelas escondidas foram conferidas em 20 situações, entre elas trazer para a frente, minimizar a da frente, Overview, Expo e trocar de área de trabalho: 20 de 20. A janela trazida para a frente já aparece arredondada no primeiro quadro.

### Tela cheia, temas e acessibilidade

- **Tela cheia:** 11 de 11 situações iguais às do Cinnamon sem a extensão, e nenhum pixel do painel sobre a janela. Um programa 3D em tela cheia fez 439 quadros por segundo sem a extensão, 442 com ela e 452 com os cantos.
- **Temas:** trocar entre cinco temas, incluindo o de alto contraste, dá a mesma imagem de ligar a extensão já no tema novo.
- **Texto maior:** 1,25×, 1,5× e 2×, mesma comparação, sem nada cortado.
- **Tela 2×:** 14 de 14 numa sessão isolada.

### Convivência

Desligar a extensão devolve tudo: nenhuma função do Cinnamon, configuração ou elemento visível fica diferente. No disco ficam as configurações, as traduções e as cópias de segurança do instalador.

Clima, Cinnametrics, Central de Controle e GPaste foram postos no dock e na barra de uma sessão isolada: 22 de 22, com os menus abrindo no lugar certo.

### Segurança

- **Comandos:** a extensão só inicia dois programas, com argumentos fixos: a janela de configurações dela e o gerenciador de processos do sistema.
- **Arquivos:** só escreve o arquivo de configurações e um arquivo de estado na pasta privada da sessão, apagado ao desligar.
- **Valores maliciosos:** textos hostis em 20 opções, na lista de exceções, no D-Bus e no nome das janelas: 24 de 24 sem efeito.

A conferência de arquivos e comandos foi feita rastreando uma sessão inteira com `strace`.

## A mesma bateria em Wayland

23 de dezembro de 2026, mesmo notebook, mesma versão e mesmos roteiros. Ficou de fora o que exige reiniciar o Cinnamon, porque em Wayland isso encerra a sessão.

| Etapa | X11 | Wayland |
|---|---|---|
| Ligar e desligar nove vezes | Sem diferença | Sem diferença |
| Arquivos danificados | 29, nenhum perdido | 29, nenhum perdido |
| Atualizar da 3.6.0 e voltar | Nada muda | Nada muda |
| Painéis | 57 de 57 | 57 de 57 |
| Painéis sem animações | 38 de 38 | 38 de 38 |
| Painel conferido após cada ação | 40 de 40 e 27 de 28 | 40 de 40 e 27 de 28, com a mesma exceção |
| Trocar resolução, girar e apagar a tela | Não se aplica | 10 de 10 |
| Estados de janela e janelas escondidas | 23 de 23 e 20 de 20 | 23 de 23 e 20 de 20 |
| Tela cheia | 11 de 11 | 11 de 11 |
| Valores maliciosos | 24 de 24 | 24 de 24 |

Pausas acima de 25 ms em Wayland:

| Cena | Desligada | Ligada | Com cantos |
|---|---|---|---|
| Passar o mouse nos ícones | 2 | 1 | 0 |
| Arrastar | 1 | 0 | 0 |
| Redimensionar | 0 | 0 | 1 |
| Maximizar | 0 | 0 | 1 |
| Minimizar e restaurar | 0 | 0 | 2 |
| Abrir e fechar janela | 4 | 6 | 4 |
| Menu | 7 | 4 | 5 |
| Overview | 5 | 3 | 3 |
| Trocar de área de trabalho, média de duas rodadas | 0,5 | 4 | 3,5 |
| Ocultar e mostrar o dock, duas medições | 0 e 1 | 2 e 6 | 3 e 6 |

As duas últimas linhas são as únicas em que a extensão pesa:

- **Área de trabalho:** a animação é igual. Depois dela vem um quadro de 20 a 30 ms, como em X11. Quando a troca também muda a opacidade do painel, o esmaecimento acrescenta outras pausas (11 no total), e elas somem com a duração da transição em zero.
- **Ocultar o dock:** nenhum quadro foi lento. O ponteiro entra e sai por cima de um ícone, e a pausa de 22 a 30 ms é o realce e a animação desse ícone.

Milissegundos de processador por segundo em Wayland:

| Cena | Desligada | Ligada | Com cantos |
|---|---|---|---|
| Parado | 3,8 | 3,4 | 2,9 |
| Mouse sobre a área de trabalho | 106 | 93 | 102 |
| Quatro trocas de foco por segundo | 92 | 108 | 138 |
| Arrastar uma janela | 227 | 283 | 336 |
| Mouse passeando no dock, com efeitos | 203 | 331 | 326 |

Custo dos cantos na placa de vídeo, em ms/s: janela de 420×300 repintando, 22 para 33; de 1000×620, 40 para 79; de 700×480 sendo movida, 95 para 124; oito janelas, 71 para 104 e 52 MB a mais. Vídeo em tela cheia ou maximizado com seis janelas escondidas atrás: 60 quadros por segundo com e sem cantos.

Temas, texto maior, pixels fora dos cantos em aplicativos reais e programa 3D em tela cheia (1457, 1464 e 1447 quadros por segundo) deram o mesmo resultado de X11.

**Memória:** depois de 15 recargas da extensão e 50 janelas com cantos, o Cinnamon ficou em 253 MB, contra 252 MB no início.

## Borda do painel no Cinnamon 6.8 (AUD-23)

Medido depois da bateria, no mesmo notebook, em Wayland. Bordas de 1, 2 e 4 px em todos os lados e de 4 px só no lado interno:

| Painel | Antes | Depois |
|---|---|---|
| Embaixo, 24, 40 e 48 px | Deslocado nos 12 casos, até 4 px | Igual a sem borda nos 12 |
| À esquerda, 40 px | Não medido | Igual a sem borda nos 4 |
| Dock flutuante ajustado ao conteúdo, 32 e 48 px | Não medido | Igual a sem borda nos 8 |

O mesmo caminho foi conferido em escala 2× e à direita num Cinnamon 6.6.9 isolado, com a camada do 6.6 desligada. O custo é de 0,04 ms cada vez que o painel se reorganiza, e só com a borda ligada. Desligar a extensão devolve as zonas ao Cinnamon.

## Bateria no Linux Mint 22.3 em X11

Cinnamon 6.6.9, PC AMD com disco rígido. A mesma bateria do Mint 27, com a extensão desligada como referência.

| Etapa | Resultado |
|---|---|
| Estabilidade | Nove ciclos de ligar e desligar: funções e configurações do Cinnamon idênticas |
| Configurações | 29 arquivos danificados, 73 opções, ida e volta entre a 3.6.0 e a 3.6.1: nada perdido |
| Painéis | Barra, dock, mover, editar, ocultar e pressionar: 39 de 39; sem animações, 14 de 14 |
| Listas de janelas | Agrupada 20 de 20, clássica 20 de 20 |
| Tela cheia, temas e texto | 10 de 10 estados, 5 temas e 4 tamanhos de texto |
| Cantos | Todos os estados certos; 20 de 20 com janelas escondidas; vídeo a 60 quadros por segundo |
| Segurança | 24 de 24 |

Dois testes falharam por motivos conhecidos. A janela aberta com o Overview aberto só ganha o indicador quando ele fecha, como já está nos limites. E abrir e fechar o Expo muito depressa trava a organização dos painéis no 6.6, também sem nenhuma extensão.

### Espessura do painel (AUD-24)

| Ação | Antes | Depois |
|---|---|---|
| Arrastar a nossa opção, tempo por passo | 363 a 373 ms, pior 1177 ms | 119 ms, pior 199 ms |
| Arrastar o controle do Cinnamon | 316 ms | 101 ms (103 ms sem a extensão) |
| Gravações em 12 passos | 24 | 2 |

Há uma pausa única quando o controle para, que é a gravação. Nesse disco ela chegou a 0,7 s.

### Troca de área de trabalho (AUD-25)

A organização da tela no quadro em que os botões voltam caiu de 31 a 33 ms para 6 a 12 ms. Depois de 16 ações diferentes, o dock na tela era idêntico, pixel por pixel, a um redesenho completo.

Com a sombra do dock ligada, esse quadro ainda leva de 53 a 66 ms, porque o Cinnamon refaz a sombra no processador. Sem a sombra, que vem desligada de fábrica, são 19 a 21 ms. Abrir uma janela tem o mesmo custo: cerca de 12 quadros de 50 ms com sombra e 3 acima de 17 ms sem ela.

### Sombra das janelas arredondadas (AUD-26)

O defeito passou despercebido porque as capturas anteriores tinham fundo escuro. Sobre fundo branco, a sombra é agora idêntica à original em sete situações: parada, 60 repinturas, troca de foco, redimensionar, mover, minimizar e Overview. O custo é de 22 µs por repintura, só nas janelas arredondadas.

### Leveza

Milissegundos de processador por segundo:

| Cena | Desligada | Ligada | Com cantos |
|---|---|---|---|
| Mouse sobre a área de trabalho | 98 | 75 | 72 |
| Quatro trocas de foco por segundo | 141 | 174 | 188 |
| Arrastar uma janela | 315 | 357 | 423 |
| Mouse passeando no dock, com efeitos | 187 | 368 | 373 |
| Janela repintando a 60 Hz | 278 | 267 | 338 |

Parado, o gasto é o mesmo com e sem a extensão: a limpeza de memória do Cinnamon, uns 60 ms a cada 10 a 20 segundos. O Cinnamon leva cerca de 50 ms a mais para iniciar e usa 5 MB a mais. A memória subiu até 139 MB nas primeiras dez recargas e se manteve em cerca de 154 MB depois de 50 janelas com cantos, igual com a extensão desligada. Um jogo em tela cheia fez 780 quadros por segundo sem a extensão, 765 com ela e 749 com os cantos; as rodadas de cada caso variaram até 50.

## Limites conhecidos

- **Realce sobre a borda:** o fundo do botão da janela ativa, ou do ícone sob o mouse, ocupa toda a espessura do painel e cobre a borda naquele trecho. Vale para o 6.6 e o 6.8.
- **Registro de espessura danificado à mão:** as espessuras personalizadas deixam de ser aplicadas; o painel fica na espessura nativa e o arquivo não é alterado.

- Janela aberta com o Overview aberto só ganha o indicador quando ele fecha. A versão anterior fazia igual.
- Com margem interna do dock abaixo de 8 px, ele ainda pode crescer 8 px a mais por um instante ao abrir uma janela.
- O Muffin não informa se uma janela é translúcida. Terminais nunca contam como janela que esconde as outras. Atrás de outro programa translúcido maximizado, as janelas ficam com cantos retos.
- No alternador de janelas (Alt+Tab), a miniatura de uma janela escondida aparece com cantos retos.

## O que não é da extensão

- **Expo aberto e fechado muito depressa no Cinnamon 6.6.9:** os painéis param de se reorganizar até o Cinnamon reiniciar. Acontece sem nenhuma extensão.
- **Queda do Cinnamon 6.6.9 ao abrir o Overview enquanto uma janela muda de tamanho.** Reproduzida em 6 de 6 tentativas: com o efeito ligado, com ele desligado e sem a extensão. A miniatura do Overview é recriada durante a alocação (`workspace.js`, `refreshClone`).
- **Aviso "already disposed" da lista de janelas agrupadas do 6.8.7** quando o applet é recriado. A pilha é toda do applet.
- **Avisos `nan` no Cinnamon 6.8.7** quando os applets do painel são recriados. Aparecem também sem nenhuma extensão.
- **Ícone do menu maior que a barra** em 2× com 28 px de espessura. O Cinnamon sozinho faz igual.
- **Erro do applet do GPaste** quando o programa GPaste não está instalado. O aviso dele falha e prende o mouse até apertar Esc.

## Não testado

- Uso realmente prolongado. O teste foi interrompido aos 20 minutos para dar lugar à bateria em X11. Ele usou a versão anterior ao último ajuste do AUD-13, que só afeta a máscara do painel.
- Suspender e retomar.
- Desconectar um cabo de verdade; a troca foi feita pelo serviço de monitores do Cinnamon.
- Placas NVIDIA com esta versão.
- As correções AUD-24, AUD-25 e AUD-26 no Mint 27 e em Wayland. Não se sabe se o 6.8 também perde a sombra; se perder, a correção vale para ele.
- Rastreio com `strace` no Mint 22.3, que o sistema não permite.
- Listas de janelas de terceiros, como Icing Task Manager e Cassia. Precisam ser baixadas.
- Tempo de início do Cinnamon e rastreio com `strace` em Wayland. A extensão levou cerca de 100 ms para carregar, segundo o log.
- Disco cheio no notebook. O teste foi feito só na sessão isolada.
