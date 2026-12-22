# Auditoria de compatibilidade do Adaptive Panel 3.5.3 com o Linux Mint 27

**2 de dezembro de 2026 · Linux Mint 27 Beta · Cinnamon 6.8.4 · Muffin 6.8.6 · CJS 140.3 · XApp 3.4.3**

O Adaptive Panel carregou e executou os fluxos principais no Mint 27 Beta. A auditoria reproduziu **duas regressões funcionais no Wayland**, uma **falha de recuperação na migração do instalador** e um **aviso de depreciação no carregador do Cinnamon**. A homologação integral depende dos casos abaixo e da repetição da matriz no Mint 27 estável. [Anúncio oficial da beta](https://blog.linuxmint.com/?p=5120)

A análise cobre os **22 módulos TypeScript** e os **dois módulos Python** entregues com a extensão, com **625 rotinas nomeadas** e os callbacks associados. Inclui schema, tipos, instalador, diagnóstico, build, empacotamento e contratos dos testes. O anexo aponta as faixas de código, o papel de cada bloco, as dependências diretas e o tipo de evidência. [Índice por função e linha](AUDITORIA-MINT-27-FUNCOES.md)

## Achados priorizados

| ID | Prioridade | Achado | Evidência |
| --- | --- | --- | --- |
| APT-01 | P2 | O painel flutuante volta a se esconder durante a elevação nativa em tela cheia. | Reproduzido na VM Wayland e comparado à política original do Cinnamon na mesma sessão. |
| APT-02 | P2 | Corner Bar recém-adicionado perde a personalização quando o perfil altera apenas cor e opacidade. | Inserção real do applet e reprodução em teste isolado. |
| APT-03 | P3 | Falha parcial na cópia das preferências antigas deixa JSON inválido aceito pela reinstalação. | Injeção de falha em instalação com diretórios XDG temporários. |
| APT-04 | P3 | O Cinnamon 6.8 ainda carrega o esquema CommonJS da extensão e emite aviso de depreciação. | Código e aviso nativo, sem falha de carga nesta beta. |

### APT-01 · A política flutuante perde a elevação nativa sobre tela cheia

`_updateFloatingVisibility()` decide a visibilidade pelo estado do ponteiro, edição, destaque, prévia, menus e janela em foco. O Cinnamon 6.8 também consulta `Main.chromeRaiseManager.isPanelRaised(panel)` para manter o painel visível durante a elevação temporária. Esse estado fica fora da decisão da ponte que a extensão instala para a geometria flutuante. [Política da extensão](../../src/nativeAutohideBridge.ts#L469) · Política nativa (arquivo local `.build/mint27/native/js/ui/panel.js`)

Na VM, com um painel inferior flutuante, `panels-autohide` em `true` e um cliente Wayland em tela cheia, a ação nativa revelou o painel. Movi o ponteiro para dentro e depois para fora. O painel passou de `y=1028` para `y=1079` e ficou oculto com `isPanelRaised=true`. Na mesma sessão e com a mesma geometria, a política nativa manteve `shouldShow=true` e o painel ficou em `y=1028`. Com a extensão ativa, o usuário perde acesso ao painel antes de encerrar a elevação. Prova na sessão (arquivo local `.build/mint27-audit/native-contracts-final.log`)

A correção proposta é preservar a decisão nativa durante a elevação, com detecção da capacidade para as versões que expõem `chromeRaiseManager`. O teste de regressão deve levantar o painel com uma janela em tela cheia, entrar e sair com o ponteiro, encerrar a elevação e verificar a retomada do auto-ocultar. Repetir nos modos `true` e `intel`.

### APT-02 · A cor e a opacidade não chegam ao Corner Bar recém-adicionado

`syncPanel()` observa mudanças nas zonas quando geometria por conteúdo, indicadores, hover ou raios estão ativos. O motor de estilo também usa `desktopAppletColor` e `desktopAppletOpacity` fora dessas opções. Num painel com comprimento fixo e apenas essas duas personalizações, a inclusão de um applet pode deixar o tamanho do painel intacto. O evento de inserção fica sem observador e nenhum estilo novo é aplicado. [Condição de observação](../../src/panelSyncCoordinator.ts#L126) · [Consumo das opções](../../src/styleEngine.ts#L727)

Na sessão Wayland, adicionei temporariamente uma instância oficial de `cornerbar@cinnamon.org` ao painel em uso. A inserção terminou com `style=null`, sem registro de estilo e com zero zonas observadas. O recálculo forçado no mesmo painel aplicou `background-color: rgba(24, 210, 90, 0.420)` imediatamente. O teste isolado reproduziu a mesma sequência. Também verifiquei a remoção da instância de teste e a restauração do perfil. Prova na sessão (arquivo local `.build/mint27-audit/native-contracts-final.log`) · Reprodução isolada (arquivo local `.build/mint27-audit/cornerbar-live-add-reproduction.log`)

A correção proposta é observar a inserção e remoção de applets quando a personalização visual do Corner Bar estiver em uso, independentemente do modo de comprimento. O teste de regressão deve adicionar, remover e adicionar de novo o applet com cor e opacidade personalizadas, manter o mesmo tamanho do painel e verificar o estilo imediato e a limpeza dos registros. Medir a contagem de sincronizações para resguardar a otimização no repouso.

### APT-03 · Migração pode publicar preferências parciais após erro de cópia

O instalador copia o JSON legado diretamente para o caminho público. O marcador lido pelo rollback só é definido depois que `cp` termina. Com uma cópia parcial, a limpeza deixa o destino incompleto. Na tentativa seguinte, a existência do arquivo dá precedência ao destino público. [Cópia e verificação](../../resources/install.sh#L158) · [Rollback](../../resources/install.sh#L35)

Em um `HOME` descartável, simulei `cp` escrevendo um prefixo do JSON e retornando código 1. A primeira instalação falhou e deixou o prefixo no UUID público. A segunda retornou código 0 com o JSON truncado, embora o arquivo legado ainda estivesse íntegro. O caminho afeta a atualização a partir do UUID de desenvolvimento. Reprodução e resultado (arquivo local `.build/mint27-audit/install-partial-copy.log`)

A correção proposta é copiar e verificar em um arquivo temporário no mesmo diretório do destino e publicar o arquivo completo em uma operação atômica que respeite a precedência de uma configuração pública criada nesse intervalo. O teste deve introduzir falha após escrita parcial e verificar a reinstalação e a preservação das preferências em ambos os UUIDs.

### APT-04 · O carregador atual aceita a extensão e avisa sobre CommonJS

O código de entrada importa módulos com `require()` e os módulos compilados publicam exportações com `module.exports`. O loader 6.8 mantém esse caminho e registra uma depreciação, indicando `Extension.getCurrentExtension().imports`. A versão auditada carregou no Wayland e no X11 aninhado. O `cinnamon-version` também passa por comparação de **versão mínima** no loader. As entradas `6.6` e `6.8` permitem versões intermediárias e futuras, cujo comportamento precisa de validação própria. [Imports](../../src/extension.ts#L10) · [Metadata](../../resources/metadata.json#L7) · Loader nativo (arquivo local `.build/mint27/native/js/ui/extension.js`) · Comparador nativo (arquivo local `.build/mint27/native/js/ui/extension.js`)

Tratar a migração do loader como uma mudança própria, testada em Cinnamon 6.6 e 6.8 com instalação, ativação, desativação e reativação pelo carregador real. O aviso atual permite manter esse trabalho depois das regressões funcionais. Aviso em sessão X11 (arquivo local `.build/mint27/x11-final.log`)

## Contratos nativos conferidos

Cruzei as assinaturas do Cinnamon no projeto com as APIs em execução e com o código instalado do Cinnamon. Os 22 JavaScript compilados, `metadata.json`, `settings-schema.json` e os dois arquivos Python da VM têm o mesmo SHA-256 dos 26 arquivos no `dist`. Os hashes de `panel.js`, `extension.js` e `chromeRaise.js` também conferem com o material nativo inspecionado. Inventário, perfil e hashes (arquivo local `.build/mint27-audit/session-inventory.log`)

| API ou integração | Resultado no Cinnamon 6.8.4 |
| --- | --- |
| `Clutter.Actor.allocate`, `notify::allocation`, `allocation-changed` | `allocate` expõe um argumento e `allocation-changed` está ausente. O caminho da extensão usa a assinatura nova e mantém seleção de sinal por capacidade. |
| `Cinnamon.util_set_hidden_from_pick`, `St.ThemeNode.new`, classes e `get_important` | As APIs estão disponíveis. Elas sustentam pick de Canvas/atores auxiliares e leitura de cor sem refazer o estilo dos filhos. |
| `Panel`, menu, popup `_calculatePosition`, `PanelItemTooltip.show` | Métodos de ancoragem presentes. Clique real abriu o menu do painel dentro do fluxo nativo. |
| `ChromeRaiseManager` | Em tela cheia, `isPanelRaised()` faz parte da política nativa de visibilidade. APT-01 registra a diferença com geometria flutuante. |
| `Meta.Window.tile_mode` | Propriedade disponível. Métodos `get_tile_mode`, `get_tile_type` e `tile()` ausentes na introspecção observada. O atalho efetivamente colocou uma janela em mosaico, retornou `tile_mode=1` e retirou a máscara. |
| Muffin `DisplayConfig` e monitores | Interface real expõe `GetCurrentState` e `ApplyMonitorsConfig`. A VM apresentou um monitor virtual. A descoberta e a troca de perfis por topologia têm testes simulados. |
| XApp, `xlet-settings` e D-Bus da extensão | As cinco abas abriram na sessão. Persistência, limite dinâmico de raio, importação/exportação e reset têm verificações locais dedicadas. |

## Matriz de funções e execução

A matriz inclui a rodada atual e provas anteriores do mesmo build. A VM QEMU de referência usou um monitor de 1920×1080. O perfil principal auditado estava num painel inferior e tinha geometria efetiva `[6, 1028, 1908, 47]`. As provas anteriores preservam o estado usado em cada rodada. A configuração atual do auto-ocultar era `intel` e as provas que precisaram de `true` restauraram esse valor no fim.

| Família | Exercitado | Resultado |
| --- | --- | --- |
| Geometria, comprimento, alinhamento, margens e espessura | Perfil horizontal real. Rodada vertical anterior com lista clássica, pixels e ajuste ao conteúdo. Cálculo das quatro arestas em teste local. | Geometria desejada igual à aplicada nos casos observados. Reserva e retorno ao painel nativo cobertos nos casos registrados. |
| Opacidade, cor, tema, sombra e cantos do painel | Opacidade adaptativa de 75% a 95%, cor nativa, sombra e máscara do perfil. Troca real `Mint-Y-Dark-Blue` → `Mint-L-Dark` → tema original. | Tom capturado mudou de `[29,29,33]` para `[47,47,47]` e voltou ao original. Três máscaras e seis registros de indicadores permaneceram durante a transição. |
| Mostrar Área de Trabalho | Clique no Corner Bar real e Canvas arredondado, além do teste de inserção dinâmica. | Applet com estilo já aplicado respondeu ao clique. Inserção no perfil de cor/opacidade isoladas reproduziu APT-02. |
| Indicadores, fundos e hover dos aplicativos | Lista agrupada no painel inferior, lista clássica na rodada vertical, estados aberto/focado/fixado, cor por ícone e fundo arredondado. | Marcadores presentes nos grupos com janela. O caminho de ícone fixado sem janela, estilos e orientações tem testes próprios. |
| Animações e vistas do shell | Ponteiro virtual do Clutter no Wayland, troca de workspace, visão geral, edição e transição com Modern Overview instalado. | Fluxos observados passaram. Fixtures cobrem interrupção, supersessão e limpeza de tarefas. |
| Auto-ocultar e ocultar de forma inteligente | Interação real nos modos `true` e `intel`, estabilidade do comprimento e geometria após revelar, mais elevação nativa. | Fluxos comuns passaram no perfil testado. A elevação sobre fullscreen com modo `true` reproduziu APT-01. |
| Arredondamento das janelas | Wayland nativo, XWayland, mosaico, maximizada e tela cheia. Compilação e render GLSL por EGL/Mesa llvmpipe. | `mask-submitted` no cliente Wayland e no XWayland. Remoção no mosaico e nos fluxos de exclusão observados. |
| Sessão X11 | Cinnamon 6.8.4 aninhado com applet, fundos de aplicativos, indicadores e máscaras. | Smoke test passou. A sessão X11 do login e a matriz completa de regressões em X11 permanecem pendentes. |
| Editor, configurações e instalação | Editor real aberto na sessão. Testes de schema, perfis, presets, importação, exportação, persistência, traduções, pacote e XDG. | Suíte verde. A falha injetada adicional reproduziu APT-03. |

Provas da rodada atual (arquivo local `.build/mint27-audit/native-contracts-final.log`) · Mosaico e XWayland (arquivo local `.build/mint27-audit/native-input.log`) · Interação com o perfil (arquivo local `.build/mint27-profile/interativo-wayland.json`) · Painel vertical (arquivo local `.build/mint27/vertical.log`) · Sessão X11 aninhada (arquivo local `.build/mint27/x11-final.log`)

## Ciclo de vida e uso de recursos

O fluxo de edição passa por `settingsPage.py`, documento de perfis, `extension.ts`, fila do `updateScheduler` e aplicação por painel no `panelSyncCoordinator`. A geometria combina preferências, medidas de conteúdo e geometria do monitor. Estilo, reserva de área útil, auto-ocultar e animações aplicam alterações incrementais. Quando Cinnamon assume a edição ou uma vista do shell, a extensão adia alterações incompatíveis e reconcilia o estado quando a propriedade volta. Revisei também o caminho inverso de desativação e substituição de atores, incluindo sinais, GLib sources, efeitos, Canvas, menus e restauração dos métodos nativos. [Blocos e funções](AUDITORIA-MINT-27-FUNCOES.md)

No ensaio Wayland com o mesmo build e o perfil personalizado, foram oito cenários, incluindo o ciclo de 24 janelas e animação contínua de um cliente GTK. O repouso final registrou **zero sincronizações e zero escritas de geometria ou estilo**. Ao final, as contagens voltaram de **7 para 7 janelas observadas, 136 para 136 sinais, 11 para 11 grupos e 3 para 3 máscaras**. Houve zero janelas de teste retidas e zero sinais críticos da extensão capturados. A rodada interativa anterior passou em **11 de 11** verificações e restaurou as preferências. Nesta rodada, os ensaios de tela cheia, Corner Bar, tema, mosaico e XWayland restauraram preferências e estado nativo e retiraram os objetos de teste. Ensaio de sessão (arquivo local `.build/mint27-profile/session-wayland.json`) · Verificações interativas (arquivo local `.build/mint27-profile/interativo-wayland.json`)

`npm run ci` terminou com código 0. Inclui **286 testes de runtime simulado**, testes adicionais de ciclo de vida, persistência e desempenho, verificação de Cairo/CJS, shader, catálogo, instalador e artefatos. `npm run test:stress` percorreu **48 sequências e 11.520 ações simuladas**, com **4.316 verificações de política estável**. CPU e RSS nas provas de sessão são do processo Cinnamon inteiro. A cadência de pintura é medida no compositor. Tempo de GPU, VRAM e drivers de hardware continuam sem medição nesta auditoria. CI (arquivo local `.build/mint27-audit/ci.log`) · Stress (arquivo local `.build/mint27-audit/stress.log`)

O primeiro ensaio isolado de mosaico/XWayland teve timeouts do roteiro ao iniciar clientes e enviar a entrada. Repeti os dois casos com o ambiente gráfico exportado pelo gerenciador da sessão. Ambos passaram. Mantive os dois logs para rastreabilidade. A análise de funções usa navegação por árvore sintática e revisão do contrato por blocos, com execução direta para os cenários acima. Primeiro ensaio (arquivo local `.build/mint27-audit/native-contracts-final.log`) · Repetição isolada (arquivo local `.build/mint27-audit/native-input.log`)

## Critérios de homologação

- Corrigir APT-01 e APT-02, converter as duas reproduções em regressões permanentes e repetir os caminhos no Wayland e em uma sessão X11. Resolver APT-03 antes de distribuir o instalador como caminho de migração.
- Repetir a matriz na imagem estável do Mint 27 e verificar carregamento e regressões também na versão 6.6 suportada. Para publicação no canal Spices, executar o `validate-spice` oficial no checkout upstream.
- Exercitar dois monitores, painéis simultâneos, as quatro arestas, escala fracionária e mista, hotplug e mudanças de monitor com janelas ocupando a área útil. A VM desta rodada tinha uma saída virtual.
- Medir animação e shader com aceleração gráfica física e resolução/escala variadas. Verificar quadros, custo do compositor e evolução de memória ao repetir enable/disable, hover, Overview e abertura de janelas.

As alterações desta entrega são o relatório e o anexo. Os logs detalhados estão na pasta de trabalho `.build`. A sessão terminou com a extensão ativa, o modo `intel` restaurado e zero janelas ou auxiliares de teste. Estado final da VM (arquivo local `.build/mint27-audit/final-vm.log`)
