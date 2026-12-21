# Auditoria geral do Adaptive Panel 3.5.3 (pós-recursos de dezembro)

**12 de dezembro de 2026 · Cinnamon 6.6.9 (X11, sessão real) · Cinnamon 6.8.4 (código nativo da auditoria Mint 27) · Debian, kernel 7.3.4**

A auditoria cobriu o estado atual do projeto: a versão 3.5.3, as mudanças ainda não lançadas e os quatro recursos novos desta rodada:

- tamanho dos ícones por zona;
- fundo em gradiente;
- borda do painel;
- gatilho da opacidade adaptativa.

Ela combinou leitura do código, comparação com o JavaScript nativo do Cinnamon 6.6.9 e 6.8.4, testes automatizados e medições na sessão real.

Foi encontrado **um bug funcional**, corrigido nesta rodada com testes de regressão. Os demais pontos são observações de baixa prioridade ou comportamentos externos à extensão.

## Achados

| ID | Prioridade | Achado | Estado |
| --- | --- | --- | --- |
| GER-01 | P2 | Com a espessura personalizada ativa, a mudança feita no controle nativo do Cinnamon era revertida. O diário de restauração passava a guardar o valor rejeitado. | **Corrigido** |
| GER-02 | P4 | A borda ocupa espaço interno: as zonas de applets perdem `2 × largura` px de altura. | Documentado |
| GER-03 | P4 | Quinze recargas seguidas da extensão deixam cerca de 38 MB a mais no processo `cinnamon`, mesmo após GC. | Inconclusivo |
| EXT-01 | — | Avisos `Clutter-CRITICAL … StLabel natural width < minimum` a cada minuto. | Externo (applet de relógio ou métricas) |
| EXT-02 | — | `modern-overview@lhosty` também substitui `_updatePanelVisibility` e `_queueShowHidePanel` no painel. | Compatível |

### GER-01 · O controle nativo de espessura era sobrescrito

A espessura personalizada grava o valor em `org.cinnamon panels-height`, o que permite passar do limite de 60 px do controle nativo. Quando o usuário mudava a espessura pelas configurações do painel do Cinnamon, acontecia o seguinte:

1. o handler `changed::panels-height` agendava uma reconstrução;
2. `PanelHeightManager.sync()` tratava o valor nativo novo como "original";
3. o valor do perfil era regravado logo em seguida.

Na sessão real, mudar o painel 1 de 47 para 44 voltou a 47 em menos de 1,5 s. O diário `native-panel-heights-json` ficou com `original: "1:44"`. Ao desativar a extensão, o painel iria para 44, justamente o valor que ela tinha rejeitado. Isso contrariava a regra de integração do projeto: mudar um lado muda o outro.

**Correção:**

- `PanelHeightManager.externalThickness(panel)` identifica uma entrada nativa válida que diverge do valor que a extensão aplicou ou está aplicando.
- O controlador (`_adoptNativePanelHeights`) copia esse valor para `panelHeight` no perfil do painel. Isso vale apenas para perfis com espessura personalizada ativa.
- Em seguida, o perfil é salvo antes da reconstrução. Assim, a reconstrução encontra nativo e perfil iguais e não regrava nada.

O controle da extensão continua gravando acima de 60 px. Ao desativar a extensão, o painel fica com a última espessura escolhida no Cinnamon.

**Regressões:**

- Em `tests/test-extension.js`: o controle nativo edita o perfil; valores acima de 60 continuam a ser gravados; o disable preserva a escolha nativa; perfis sem espessura personalizada não são tocados.
- Em `tests/test-native-panel-height.cjs`: a detecção ignora entradas nunca assumidas, o próprio valor aplicado, entradas danificadas, painéis removidos e diários inválidos.

**Validação na sessão:** depois da instalação, a mudança para 44 permaneceu, o perfil adotou 44 e não houve erros. Em seguida, o estado anterior foi restaurado (47 px, baseline original 39).

### GER-02 · A borda reduz a área das zonas

O St desenha `border` dentro da caixa do ator, por isso as zonas recebem a caixa de conteúdo. Com borda interna de 2 px num painel de 47 px, as zonas passaram para 45 px de altura e desceram 1 px. Com a borda em todos os lados, ficaram com 43 px.

As capturas mostram ícones e textos centralizados e sem cortes. Mesmo assim, ícones no modo "altura do painel" (`-1`) podem perder até `2 × largura` px. Esse é o comportamento padrão de CSS; compensar a espessura do painel complicaria a integração com `panels-height`, por isso a recomendação é manter como está. A borda é limitada a 1–4 px.

### GER-03 · Memória após recargas repetidas

Foram feitas 15 recargas pelo mesmo caminho do `ReloadXlet`.

- Cada recarga levou cerca de 68 ms.
- Depois de cada uma: integridade `ok`, 114 conexões de sinal para 5 janelas e nenhum erro no log.
- O RSS do `cinnamon` foi de 293 MB para 337 MB, e para 331 MB após `imports.system.gc()`.
- `LoadedModules` manteve uma única entrada por módulo da extensão, então não houve acúmulo de módulos.

A sobra provavelmente vem das arenas do alocador do GJS e de código compilado, que o processo não devolve ao sistema. Um usuário normal não faz recargas em série. Fica registrado para comparar com outras extensões numa próxima rodada.

## Uso de recursos (sessão real)

- **Sistema parado:** nenhuma passagem de sincronização em 12 s de amostragem, porque o runtime é orientado a eventos e não tem polling.
- **Abrir e fechar o Overview:** 3 a 4 passagens por transição.
- **Média de sincronização:** 12,6 ms por passagem; pior caso de 45 ms, durante transições do Overview.
- **Arquivo de diagnóstico** `$XDG_RUNTIME_DIR/adaptive-panel@mykesarria-state.json`: só é regravado quando o conteúdo muda; a escrita é assíncrona e serializada entre recargas.
- **Carga no login:** 468 ms, contra cerca de 68 ms numa recarga a quente. A diferença vem de I/O e da compilação a frio do GJS.

## Compatibilidade com Cinnamon 6.6, 6.7 e 6.8

- `metadata.json` declara `["6.6", "6.8"]`. Nas duas versões, `versionCheck()` trata cada item como versão **mínima**. Por isso, qualquer 6.7.x (série de desenvolvimento entre as duas) e as futuras 6.8.x carregam a extensão.
- No 6.8, `panel.js` foi reescrito com classes. Os métodos privados usados pela extensão continuam existindo com os mesmos nomes: `_updatePanelVisibility`, `_mouseOnPanel`, `_showPanel`, `_hidePanel`, `_queueShowHidePanel`, `_processPanelAutoHide`, `_setPanelHeight` e `_shouldClipPanel`.
- Os patches da extensão são propriedades da instância e sobrepõem o protótipo da classe da mesma forma que no 6.6.
- `_calculateBoxes` (6.8) e `_calcBoxSizes` (6.6) são detectados por capacidade.
- Os achados da auditoria do Mint 27 foram conferidos no código atual:

| ID | Achado | Onde foi verificado |
| --- | --- | --- |
| APT-01 | Elevação nativa sobre tela cheia | `chromeRaiseManager.isPanelRaised` em `nativeAutohideBridge.ts` |
| APT-02 | Corner Bar sem cor e opacidade ao ser adicionado | Modo de observação `applets` em `panelSyncCoordinator.ts` |
| APT-03 | Cópia parcial das preferências na migração do instalador | Cópia para área temporária, comparação com `cmp` e publicação atômica em `install.sh` |
| APT-04 | Aviso de depreciação do carregador CommonJS | Importador `localModules` |

## Recursos novos validados na sessão real

Os recursos foram ligados temporariamente no perfil do painel 1, aplicados pelo mesmo caminho D-Bus usado pela janela de configurações (`updateSetting`) e depois restaurados.

- **Gradiente:** gerou `background-gradient-direction: vertical`, com a cor de destaque na borda interna e a cor de fundo na borda da tela, ambas com a mesma opacidade adaptativa.
- **Borda interna:** gerou `border: 0px` mais `border-top: 2px` no painel inferior.
- **Borda em todos os lados:** com cantos de 14 px, painel flutuante e sombra, o St desenhou a borda acompanhando o arredondamento.
  - A faixa mais clara no canto direito é o applet Corner Bar com a cor configurada; ela também aparece sem borda.
- **Tamanho de ícones por zona:** testado pelo usuário sem problemas.
- **Gatilho adaptativo:** coberto por testes unitários dos três modos ("tocando", "maximizada", "em foco"). O teste manual na sessão fica com o usuário.

## Varredura de estabilidade

- **Timers:** todas as fontes `timeout_add` e `idle_add` são canceladas em `disable()`/`destroy()` ou se invalidam pela própria identidade. Nenhuma é periódica sem condição de parada.
- **Sinais:** as conexões feitas fora do `SignalRegistry` (em `styleEngine`) ficam em registros por ator, com desconexão no `destroy` e na restauração.
- **Patches de métodos nativos:** a ponte de autohide restaura apenas os wrappers que ainda são seus. Isso preserva as substituições feitas depois por outras extensões, como `modern-overview`.
- **Persistência:**
  - as gravações de `panel-profiles-json` passam por merge com base de três vias;
  - leituras inválidas bloqueiam a escrita e preservam o arquivo original;
  - o diário de espessura recusa entradas malformadas e registra os dois lados de uma transição antes de gravar.
- **Logs:** desde o login, nenhum `JS ERROR` ou aviso atribuível à extensão em `~/.xsession-errors` ou no journal.

## Limites

- A sessão real é Cinnamon 6.6.9 em X11 com um único monitor e um único painel ativo. Os casos com 6.8, Wayland e vários painéis se apoiam na auditoria do Mint 27 e nos testes simulados (`test-phase3-*`, `test-extension.js`).
- O gatilho adaptativo e as combinações de borda e gradiente em painéis verticais não foram exercitados na sessão real.
