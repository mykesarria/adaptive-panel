# Auditoria do Adaptive Panel no Cinnamon 6.8.7 (Wayland)

**16 de dezembro de 2026 · Linux Mint 27 Beta · Cinnamon 6.8.7 · Muffin 6.8.9 · Python 3.14.4 · kernel 7.0 · sessão Wayland real**

Esta rodada repete a validação do Mint 27 em um notebook real. A máquina é um Positivo com i3-7100U e Intel HD 620, tela de 1366×768, um painel inferior e a Modern Overview instalada. A [auditoria anterior](AUDITORIA-MINT-27.md) usou o Cinnamon 6.8.4 em VM. Desde então saíram o 6.8.5, o 6.8.6 e o 6.8.7. A sessão X11 ficou fora desta rodada por decisão do projeto.

O Adaptive Panel passou em todas as verificações no Wayland. Foi encontrado **um bug funcional na extensão**, já corrigido. Foram encontrados também **três problemas na Modern Overview**, extensão que convive com o Adaptive Panel na mesma sessão. Um deles travava a sessão inteira.

Os três problemas da Modern Overview foram corrigidos **no projeto dela**, em `~/Documentos/Cinnamon-Overview`, e estão documentados lá. Veja [Mudanças em outro projeto](#mudanças-em-outro-projeto).

## Achados

| ID | Prioridade | Componente | Achado | Estado |
| --- | --- | --- | --- | --- |
| W687-01 | P3 | Adaptive Panel | No modo "ajuste ao conteúdo", o comprimento não contava a borda do painel. Com espaçamento menor que a borda, as zonas eram comprimidas em até `2 × largura` px. | **Corrigido** |
| W687-02 | P1 | Modern Overview | O gesto de "seguir" do touchpad (novo no 6.8) para abrir o Overview deixava uma captura modal presa. O Overview não aparecia e a sessão parava de responder. | **Corrigido** |
| W687-03 | P3 | Modern Overview | Com a Modern Overview aberta, o gesto de deslizar entre workspaces do 6.8 não fazia nada. | **Corrigido** |
| W687-04 | P4 | Modern Overview | Atualizar a extensão sem sair da sessão mantinha o código antigo, porque o cache de `imports.extensions[UUID]` não é limpo. | **Corrigido** |
| W687-05 | P4 | Adaptive Panel | O instalador e o diagnóstico mandavam reiniciar o Cinnamon, o que no Wayland encerra a sessão. | **Corrigido** |
| W687-06 | P3 | Adaptive Panel | Um dock em "ajuste ao conteúdo" sem applets encolhia para 26 × 40 px, quase invisível, e no modo de edição só chegava a 68 px. | **Corrigido** |

### W687-01 · A borda reduz o espaço do ajuste ao conteúdo

A partir do 6.8.5, o `Panel.vfunc_allocate` posiciona as zonas de applets dentro da área interna do tema, descontando borda e padding ([linuxmint/cinnamon@d12a43f](https://github.com/linuxmint/cinnamon/commit/d12a43f)). O 6.6 já fazia isso pelo `GenericContainer`, e é a origem do GER-02 da [auditoria geral](AUDITORIA-GERAL-2026-12-12.md). O 6.8.4 era a exceção.

O problema estava em `_calculateContentLength`, que somava as zonas e o espaçamento mas ignorava a borda. Com espaçamento menor que a borda, a soma passava do espaço disponível. A sobrescrita de `_calculateBoxes` então devolvia o cálculo ao Cinnamon, que comprimia as zonas.

Prova na sessão, com borda de 4 px em todos os lados e espaçamento 0:

- **Antes da correção:** a zona esquerda recebeu 337 px para um conteúdo natural de 345 px.
- **Depois da correção:** largura 1030 = 1022 + 2 × 4, e todas as zonas com a largura natural.
- **Borda interna:** fica no eixo da espessura, então o comprimento não muda; a espessura útil cai 4 px, como no GER-02.

Mudanças:

- [panelGeometryManager.ts](../../src/panelGeometryManager.ts) passa a somar `2 × borda` quando a borda cobre todos os lados.
- O comentário de `_border` em [styleEngine.ts](../../src/styleEngine.ts) agora descreve o comportamento real.
- Regressão em `tests/test-panel-geometry-guard.cjs`: quatro arestas, borda em todos os lados, borda interna e borda desligada.

**Limite:** um tema de terceiros com `padding` ou `border` no próprio painel ainda tira espaço das zonas. Mint-Y, Mint-L e o tema padrão não têm nenhum dos dois; desenham a linha com `box-shadow inset`.

### W687-02 · Gesto de abrir o Overview travava a sessão com a Modern Overview

O 6.8 abre e fecha o Overview com um gesto que acompanha os dedos. Para isso, chama `Main.overview.gestureBegin()`, `gestureUpdate()` e `gestureEnd()` diretamente (`ui/gestures/actions.js`, `TrackedViewAction`). A ponte da Modern Overview redireciona `show`/`hide`/`toggle` para a implementação moderna, mas não redirecionava esses três métodos. O que acontecia:

1. O Overview nativo se abria por baixo: captura modal, `_shown = true` e o painel de cobertura.
2. A ponte espelhava `visible = false` e `animationInProgress = true` da Overview moderna no objeto nativo.
3. O `_gestureDone()` nativo via `visible = false` e saía cedo. A captura nunca era liberada (`Main.modalCount = 1`) e todo gesto seguinte era recusado.

**Isolamento**, sempre partindo de um estado limpo:

| Extensões ativas | Antes | Depois |
| --- | --- | --- |
| Nenhuma | abre e fecha | abre e fecha |
| Só Adaptive Panel | abre e fecha | abre e fecha |
| Só Modern Overview | **trava** | abre e fecha |
| Modern Overview + Adaptive Panel | **trava** | abre e fecha |

**Correção** em `~/Documentos/Cinnamon-Overview`:

- `overviewBridge.ts` inclui os três métodos na lista de métodos redirecionados.
- `overview.ts` implementa a API. Aceita um gesto por vez e o confirma quando os dedos são soltos, com o `show()` ou `hide()` normal. A Modern Overview não tem revelação progressiva, então o gesto não acompanha os dedos.
- Regressão em `tests/overview-workflow-regressions.js`, simulando a sequência do `TrackedViewAction`:
  - abrir cancelado e confirmado;
  - fechar cancelado e confirmado;
  - gesto sobreposto recusado;
  - nenhuma captura modal sobrando;
  - o caminho nativo nunca é chamado;
  - o `disable` restaura os métodos nativos.
- Resultados: `npm test` e `npm run validate` aprovados.
- A versão 0.20.0-alpha.57 anterior está guardada na máquina em `~/.local/state/claude-backups/`.

Durante a investigação, a sessão da máquina ficou travada por alguns minutos. Foi destravada pelo próprio caminho nativo de fechamento (`hide()` → `_hideDone()`), sem reiniciar o Cinnamon, o que no Wayland encerraria a sessão.

### W687-03 · Deslizar entre workspaces não funcionava com a Modern Overview aberta

O `TrackedWorkspaceSwitchAction` usa `Main.overview.workspacesView` sempre que `Main.overview.visible` é verdadeiro. Com a Modern Overview aberta, `visible` é espelhado como `true`, mas o `workspacesView` nativo é `null`. O gesto era recusado sem efeito: nada travava, só não funcionava.

**Correção** na Modern Overview:

- O Overview moderno implementa `workspaceScrollBegin`, `workspaceScrollUpdate` e `workspaceScrollEnd` sobre o deslizar do mouse que já existia. A faixa e a transição de opacidade acompanham os dedos, e o workspace é ativado uma vez, quando os dedos são soltos.
- Enquanto a Modern Overview está visível, a ponte coloca em `Main.overview.workspacesView` um único objeto de rolagem, com identidade estável. Ao fechar ou desativar, devolve o valor original.
- Fechar no meio do gesto cancela o deslizar.

**Validação ao vivo**, com 4 workspaces: 19/19, com e sem o Adaptive Panel. Ao final, nenhuma posse de transição sobrou no Adaptive Panel. (captura no progresso 0,5 (arquivo local `.build/mint27-687/scripts/ws-mid.png`))

### W687-04 · Atualização sem sair da sessão mantinha o código antigo

A Modern Overview importava os próprios módulos por `imports.extensions[UUID]`. O carregador do 6.8 só limpa o cache de `extension.imports`, que é outro importador. Por isso `ReloadXlet`, ou desativar e reativar, continuava rodando o código antigo até o fim da sessão. O CHANGELOG dela já registrava isso.

Para validar W687-02 e W687-03 na sessão, o cache foi limpo manualmente com `clearCache`, a mesma API que o 6.8 usa.

**Correção** na Modern Overview, no mesmo caminho que o Adaptive Panel seguiu no APT-04:

- cada um dos 9 módulos resolve os demais uma vez, ao carregar, por `getCurrentExtension().imports`, quando ele aponta para a própria extensão;
- no Cinnamon 6.6 e nos testes, usa `imports.extensions[UUID]`, que o 6.6 apaga ao descarregar;
- todas as mais de 30 consultas em tempo de execução passam por esse importador.

**Validação ao vivo:** 4/4 com `reloadprobe.py`. Um marcador acrescentado ao `overview.js` instalado apareceu a cada desativação e reativação, sem limpar caches à mão. As matrizes de gestos, de workspaces e de painel passaram de novo nessa versão.

### W687-05 · Instruções que encerram a sessão no Wayland

Duas mensagens recomendavam reiniciar o Cinnamon:

- `install.sh`, quando a instância com o UUID legado ainda está carregada;
- `diagnose.sh`, quando a versão em execução difere da instalada.

No Wayland, reiniciar o Cinnamon encerra a sessão e fecha todos os aplicativos.

**Correção:**

- o instalador agora manda sair da sessão e entrar de novo, avisando que no Wayland reiniciar o Cinnamon encerra a sessão;
- o diagnóstico manda primeiro desativar e ativar a extensão, o que basta desde o APT-04, e só depois sair da sessão.

Os testes do instalador (`tests/test-install.py`) e a suíte completa passam, e os pacotes foram gerados de novo.

### W687-06 · Dock vazio quase invisível

No modo "ajuste ao conteúdo", o comprimento era só o conteúdo mais preenchimento e borda. Sem applets, sobravam 26 px num painel de 40 px de espessura: o painel existia, mas parecia ter sumido e era difícil de alcançar com o botão direito. No modo de edição, as áreas de soltar do Cinnamon somavam 50 px, e o dock ficava com 68 px.

**Correção** em `geometryEngine.ts`, o único ponto que decide o comprimento final:

- em repouso, o comprimento mínimo é a espessura do painel: um dock vazio vira um quadrado arredondado;
- no modo de edição, o mínimo é 4 × a espessura, espaço para soltar applets;
- conteúdo maior que esses mínimos nunca é aumentado.

`panelGeometryManager.ts` passa o estado de edição do painel ao motor. O teste novo em `tests/test-geometry-engine.cjs` falhou antes da correção e passa nas quatro bordas, com escala 1 e 2.

**Ao vivo:** 40 × 40 px em repouso e 160 × 40 px no modo de edição. (repouso (arquivo local `.build/mint27-687/scripts/dock-empty-crop.png`), edição (arquivo local `.build/mint27-687/scripts/dock-empty-edit-crop.png`))

## Mudanças em outro projeto

As correções de W687-02, W687-03 e W687-04 foram feitas na **Modern Overview** (`~/Documentos/Cinnamon-Overview`, versão base 0.20.0-alpha.57), não neste repositório.

| Arquivo da Modern Overview | Conteúdo |
| --- | --- |
| `docs/CINNAMON-68-GESTURES.md` | Origem, causas, decisões, arquivos alterados, validação, limites e rollback |
| `CHANGELOG.md` | Três entradas em Unreleased › Fixed |
| `TESTING.md` | Seção de 16/12/2026 com a validação ao vivo |
| `ARCHITECTURE.md` | Descrição da ponte com a API de gestos e o objeto de rolagem, e de como os módulos se encontram |
| `benchmarks/native/a2100-gestos-cinnamon687-2026-12-16.{md,json}` e pasta homônima | Relatório da sessão real, roteiros e captura |
| `src/overviewBridge.ts`, `src/overview.ts` e os outros 7 módulos em `src/` | Código das correções |
| `tests/overview-workflow-regressions.js`, `tests/motion-regressions.js`, `tests/architecture-regressions.js` | Testes de regressão |

**Cópias anteriores às mudanças:**

- local: `~/.local/state/claude-backups/cinnamon-overview-backup-20261216-1631.tgz` (a pasta não usa git);
- na máquina: `~/.local/state/claude-backups/modern-overview-0.20.0-alpha.57-20261216-1636.tgz`.

## Cinnamon 6.8.4 → 6.8.7

O JS nativo e os applets foram copiados da máquina para `.build/mint27-687/native` e comparados com o material da auditoria anterior.

| Mudança | Efeito no Adaptive Panel |
| --- | --- |
| `panel.js` aloca as zonas pela área interna do tema | W687-01. |
| `panel.js` ganhou a guarda `_destroyed` em `_setPanelHeight` | Compatível. O `PanelRuntimeObserver` continua chamando o método original. |
| Lista agrupada: índice em `workspaceState`, janelas descartadas não voltam, ajuste em `set_important` do menu de miniaturas | Nenhum. A extensão usa `groupState` (`app`, `metaWindows`, `windowCount`, `willUnmount`) e as classes `grouped-window-list-*`, que continuam iguais. |
| `st-widget` rejeita classe vazia ([16516b6](https://github.com/linuxmint/cinnamon/commit/16516b6)) | Nenhum. A extensão não adiciona classes, e `_hasPseudo` só recebe `hover`, `focus` e `active`. |
| `overview.js`, `workspace*.js`, `gestures/*`: gestos de toque, espaços vazios, Overview por gesto | Afeta a Modern Overview (W687-02 e W687-03). O Adaptive Panel passou nos 16 cenários de gesto. |

**APIs privadas:** dos 335 membros privados que o código acessa, os nativos existem todos no 6.8.7. Os quatro ausentes são métodos da própria extensão (`_updateFloatingVisibility`, `_slidePanel`, `_canSlideWithTranslation` e `_adaptivePanelDiagnosticLanes`).

**Applets:** o 6.8 não traz applets novos em relação ao 6.6, mas 23 deles mudaram por dentro. A extensão trata de forma específica só o Corner Bar e as duas listas de janelas. Os demais recebem o fundo pela classe `applet-box` e por `_applet._uuid`, que continuam iguais. Testei com `inhibit` e `nightlight` inseridos e removidos com o painel ativo.

## Testes na sessão Wayland

Usei um perfil com todos os recursos ligados: flutuante, ajuste ao conteúdo, cantos, sombra, gradiente, borda, indicadores, fundos de applets, hover e animação.

**Painel e integração nativa**, 28/28, com e sem a Modern Overview:

- O perfil aplica e a integridade se mantém.
- Applets recebem o fundo arredondado.
- `GetApplicationRadiusLimit` responde por D-Bus.
- **Edição de painel:** o Cinnamon assume a edição, as zonas ficam dentro do painel e a geometria volta ao sair.
- **Applets inseridos e removidos:** recebem o fundo, o comprimento acompanha o conteúdo e a integridade se mantém.
- **Overview e Expo pelo atalho:** geometria e estilo restaurados.
- **Auto-ocultar `true` e `intel`:** a ponte é instalada, o comprimento é preservado e a posição flutuante volta ao desligar.
- **Desativar e reativar:** retângulo e estilo nativos, nenhum ator extra no painel, estilos dos applets restaurados e grupos de sinais estáveis.

**Gestos**, 28/28, com e sem a Modern Overview:

- Overview e Expo, abrir e fechar, confirmado e cancelado.
- Em cada cenário: visibilidade final correta, geometria e estilo do painel restaurados, nenhuma posse de transição do shell sobrando (`shellTransitionActive`, `nativeOwnershipReasons`, `pendingShellSettle`) e integridade no fim.

**Editor de configurações:** abre como cliente Wayland nativo com Python 3.14, sem erros, com as cinco abas e todo em pt_BR. Os arquivos Python compilam com `SyntaxWarning` tratado como erro. (captura (arquivo local `.build/mint27-687/scripts/ap-editor2.png`))

**Journal:** durante todas as rodadas, nenhum `JS ERROR`, `JS WARNING`, `Traceback` ou `CRITICAL`.

**Estado final da máquina:**

- Só a Modern Overview ativa, como antes dos testes.
- Perfil do Adaptive Panel restaurado.
- `panels-autohide`, `panel-edit-mode` e `enabled-applets` iguais ao início.
- Overview fechado e `modalCount = 0`.

Os roteiros estão em `.build/mint27-687/scripts`:

- `live687.py`: painel e integração nativa;
- `gestures687.py`: gestos;
- `isolate.py`: isolamento entre extensões;
- `setprof.py`: aplicação do perfil via `updateSetting`;
- `ev.sh`: `Eval` por SSH;
- `wsgesture.py`: deslizar entre workspaces com a Modern Overview aberta;
- `reloadprobe.py`: recarregamento da Modern Overview sem limpar caches;
- `rec687.py`: áreas com bugs recorrentes, com amostragem quadro a quadro;
- `dock68.py`: modo "ajuste ao conteúdo" (docks), com um segundo painel vazio.

Cada roteiro restaura o que altera.

## Instalação real

O instalador offline (`install-adaptive-panel-v3.5.3.sh`, gerado de novo com as correções) foi executado na máquina como usuário comum, em três cenários:

| Cenário | Resultado |
| --- | --- |
| Atualização sobre a instalação existente | Código igual ao do pacote; configuração e traduções preservadas, com hash idêntico; extensões ativas inalteradas. |
| Segunda execução seguida | Nada mudou; cada execução guardou uma cópia em `~/.local/state/adaptive-panel/backups`. |
| Instalação limpa, sem pasta, configuração nem traduções | Arquivos e traduções `pt_BR` e `es` instalados. Ao ativar, o Cinnamon criou a configuração, a integridade ficou ok e o journal ficou limpo. |

A configuração do usuário foi restaurada depois, com o mesmo hash do início.

O pacote do Spices passou na verificação estrutural local (`package:artifacts`, `check:artifacts`). Ele não leva `install.sh` nem `diagnose.sh`, porque o Cinnamon instala as traduções a partir de `po/`. A instalação pelo próprio "Baixar" das Configurações do Sistema só pode ser testada depois da publicação.

## Áreas com bugs recorrentes

O histórico do CHANGELOG concentra correções em cinco áreas: saltos de posição ou comprimento durante transições do shell, ocultação automática e inteligente, modo de edição, persistência das configurações e geometria ao mudar altura, posição ou topologia. O roteiro `rec687.py` cobre essas áreas, com perfil flutuante, centralizado, ajustado ao conteúdo e que se acopla à borda com janela maximizada.

**Saltos medidos quadro a quadro.** Um amostrador ligado a `after-paint` do palco registra o retângulo alocado do painel e o comprimento natural do conteúdo a cada quadro. Em cada quadro visível, o painel precisa estar centralizado, na borda certa e com comprimento igual ao conteúdo mais preenchimento e borda. Um atraso de até 15 quadros no ajuste do comprimento é registrado, mas não reprova.

**Resultado: 48/48 em duas rodadas seguidas**, sem nenhuma entrada física durante a execução.

| Área | O que foi verificado |
| --- | --- |
| Transições do shell | Overview e Expo, abrir e fechar; troca de workspace nos dois sentidos; 10 s parado. Nenhum quadro fora do lugar. |
| Janela maximizada | Acopla em largura total; cada quadro da animação fica entre flutuante e acoplado. Volta ao acoplado depois de Overview, Expo, tela cheia, troca para workspace vazio (flutua) e de volta, e "mostrar área de trabalho" (flutua) e de volta. Volta a flutuar ao restaurar a janela. |
| Ocultação automática | Esconde ao longo da borda sem mudar comprimento nem centro. O ponteiro na borda revela o painel flutuante; ao sair, esconde de novo. Depois de abrir e fechar o Overview, continua escondido e ajustado. |
| Ocultação inteligente | Janela longe: visível. Janela sobre o painel: esconde. Janela afastada: reaparece exatamente no lugar. |
| Modo de edição | Cinco ciclos de entrar e sair voltam ao mesmo painel. Overview aberto durante a edição mantém o painel centralizado e ajustado. |
| Persistência | Três ciclos de desativar e ativar e um `ReloadXlet` reproduzem o painel. O arquivo de configuração não foi reescrito por nenhum deles. |
| Altura nativa | Com altura própria de 36 px, mudar a altura nas configurações do Cinnamon para 48 é adotado no perfil, mantido ao desativar e ao reativar. |
| Posição | Topo, esquerda, direita e base: cada um na sua borda, a 8 px, ajustado ao conteúdo e com integridade. De volta à base, o painel é o mesmo. (captura vertical (arquivo local `.build/mint27-687/scripts/vert-ap.png`)) |
| Escala de texto | Com 1,25, o comprimento acompanha o conteúdo; ao voltar para 1,0, o painel volta. |

**Observações:**

- **O comprimento muda com o conteúdo.** Com o ajuste ao conteúdo, applets de largura variável, como um monitor de sistema com números, mudam o comprimento do painel: foram 2 mudanças em 10 s parado (1048 → 1008 → 1000 px). A troca de workspace também muda a lista de janelas. Em todos os casos o painel continua centralizado e na borda, e o ajuste chega em até 3 quadros. É o comportamento previsto, mas pode parecer que o painel "pula" para quem usa esses applets no centro.
- **Anomalia explicada: uso manual da máquina.** Nas primeiras execuções da tarde, o Overview reabriu logo depois de fechar e o workspace ativo mudou sem comando, em quatro ocasiões. O usuário confirmou que estava usando o touchpad do notebook entre 17h25 e 17h45 de 16/12, o que coincide com essas execuções. Gestos de três dedos abrem e fecham o Overview, e os de quatro trocam de workspace. Depois disso, com registro de toda entrada não virtual, não houve nenhuma entrada física nem repetição da anomalia: 2 rodadas completas, 8 ciclos rastreados e 9 ciclos comparando Cinnamon puro, só Modern Overview e as duas extensões. Não é um bug das extensões.
- **Dois falsos alarmes do próprio roteiro**, já corrigidos nele: `actor.height` de painel vertical devolve 40 px até no Cinnamon puro, e o retângulo fixo de referência não considerava o conteúdo variável.

## "Ajustar ao conteúdo" promovido a estável

Na 3.6.0, o modo "Ajustar ao conteúdo" (painéis estilo dock) deixou de ser experimental. A decisão se apoia numa matriz dedicada, `dock68.py`. Ela cria um segundo painel vazio no topo, amostra cada quadro e restaura tudo no fim. Resultado: **30/30**, sem entrada física durante a execução.

| Caso | Resultado |
| --- | --- |
| Dock vazio | Visível, centralizado, na borda, quadrado (W687-06). |
| Applets inseridos e removidos | O comprimento acompanha o conteúdo em até 3 quadros. Ao remover tudo, volta ao mesmo quadrado. |
| Applet que muda de largura | A lista de janelas cresce e encolhe ao abrir e fechar uma janela. O comprimento acompanha em 1 quadro, sempre centralizado. |
| Ajustes em tempo real | Preenchimento 8 → 20 → 8 e altura nativa 40 → 48 → 40: o dock se reajusta a cada mudança. |
| Ocultação automática | Conteúdo que cresce com o dock escondido já entra no comprimento escondido. A revelação mostra o comprimento novo desde o primeiro quadro. |
| Ocultação inteligente | Janela em foco longe do dock: visível. Janela sobre o dock: esconde. Janela fechada: reaparece ajustado. |
| Dock vazio com ocultação | Inteligente: visível sem janelas. Automática: o ponteiro na borda revela o dock. |
| Modo de edição | O dock vazio vira área de soltar com 160 px e volta ao quadrado ao sair. |

Dois "bugs" vistos na primeira execução eram falhas do roteiro:

- o atraso de 1,1 s ao fechar uma janela era o applet de métricas mudando de largura no último quadro amostrado; o fechamento em si se ajusta em 15–25 ms;
- a janela "sobre o dock" não tinha aceitado a posição pedida e ficou longe dele.

Na versão final, a matriz geral (`rec687.py`) passou de novo em 48/48.

O caso de uma janela ao lado do dock, sobre a área onde ficaria um painel de largura total mas não sobre o dock, não pôde ser montado: o xed exige 560 px de largura mínima, e o dock ocupava 1044 de 1366 px. A ocultação inteligente usa o retângulo flutuante real, e esse comportamento continua coberto pelos testes simulados (`test-extension.js`, cenário 3.5.1).

## Limites

- **X11:** a sessão X11 do login, padrão no Mint 27, ficou fora desta rodada.
- **Gestos simulados:** foram exercitados pela API que o `TrackedViewAction` chama (`gestureBegin/Update/End`). O touchpad físico e o toucheggd não foram usados.
- **Um monitor e um painel:** os casos com vários monitores, escala fracionária e hotplug continuam cobertos só pelos testes simulados.
- **Desempenho:** sem medições de quadros, tempo de GPU ou memória ao longo de ciclos repetidos nesta máquina.
- **Instalação pelo Spices:** só a estrutura do pacote foi verificada; a instalação pelas Configurações do Sistema depende da publicação.
