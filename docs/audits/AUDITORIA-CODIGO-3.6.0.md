# Auditoria de código do Adaptive Panel 3.6.0

**21 e 22 de dezembro de 2026 · auditoria no commit `c947002` · correções na 3.6.1**

A auditoria cobriu o código da 3.6.0: ciclo de vida, sinais e temporizadores, persistência e perfis, geometria, painel oculto, modo de edição, aparência, tela de configurações, instalador e compatibilidade com o Cinnamon 6.8.7 (Mint 27).

Não apareceu falha crítica nem perda de dados. AUD-01, 02, 03, 05 e 06 foram corrigidos (o AUD-06 apareceu depois, nos testes em sessão real). O QA de 22 de dezembro achou mais quatro, AUD-07 a 10, também corrigidos. AUD-04 foi mantido de propósito, com um número de uso real. A passada de estilo ficou mais leve.

## Método e limites

- Leitura de `src/` (exceto `i18n.ts`), `settingsPage.py`, `xappSettingsCompat.py`, `install.sh` e parte de `diagnose.sh`. O esquema foi cruzado por script com a tela e com o motor.
- Reproduções com os mocks de `tests/test-extension.js`. Elas mostram a lógica da extensão, não o desenho real do Cinnamon.
- Comparação com o JavaScript nativo do Cinnamon 6.6.9 (instalado) e 6.8.7 (cópia da auditoria Mint 27).
- Leitura do diagnóstico da extensão no Dell Latitude 3440 (LMDE 7, 6.6.9, X11), sem mudar nada.
- `npm test`: saída 0, 517 verificações.

**Não foi verificado:** nada nas máquinas do laboratório (Mint 27 em Wayland e X11, AMD), a janela de configurações em uso, HiDPI em tela real (só leitura do código) e o crescimento de memória em recargas, que segue aberto desde a auditoria geral (GER-03).

## Achados

| ID | Prioridade | Achado | Como foi confirmado | Estado |
| --- | --- | --- | --- | --- |
| AUD-01 | P3 | Painel novo herda a personalização de um painel removido | `r3-panel-id-reuse.js` | **Corrigido** |
| AUD-02 | P4 | Configuração recusada deixa a extensão parada sem avisar, e o log diz outra coisa | `r2-no-settings.js` | **Corrigido** |
| AUD-03 | P4 | O instalador aceita um pacote sem `nativeAutohideBridge.js` | `r7-installer.sh` | **Corrigido** |
| AUD-04 | P4 | Com o botão do mouse segurado sobre o painel, um ajuste pequeno vira uma passada completa | `r1-held-button.js` | Mantido |
| AUD-05 | P3 antes de publicar | Links quebrados e um caminho local na documentação | varredura dos `.md` versionados | **Corrigido** |
| AUD-06 | P4 | Cor nativa dos botões não é lida na lista de janelas clássica, e há um aviso no log a cada ativação | `nested/wl.py` e `nested/crit.py` | **Corrigido** |
| AUD-07 | P3 | O dock ajustado ao conteúdo não encolhe quando um applet do centro diminui | `qa/p13.py` e `qa/p14.py` | **Corrigido** |
| AUD-08 | P3 | Painel movido no modo de edição fica no tamanho nativo e pode cobrir o vizinho | `qa/p10.py` | **Corrigido** |
| AUD-09 | P4 | A extensão ainda lê elementos de um painel removido, com avisos no log | `qa/qa4.py` | **Corrigido** |
| AUD-10 | P3 | No Wayland, o dock flutuante não se esconde quando o mouse sai pelo vão junto à borda | `qa/m27/qa27.py gap` | **Corrigido** |

### AUD-01 · Painel novo herda o perfil do painel removido

Os perfis são guardados pelo ID do painel. Ao remover um painel, o perfil continua salvo e habilitado. O Cinnamon dá ao próximo painel o menor ID livre (`addPanel` em `panel.js`), então ele pode receber o mesmo número.

Na reprodução, o painel 2 tinha opacidade 0 e 90 px de altura. Depois de removido e de outro painel ser criado em outro monitor e posição, o novo nasceu transparente e com 90 px. A própria tela de configurações afirma, em comentário, que painéis novos começam nativos.

O Cinnamon também reaproveita altura e ocultação pelo ID, portanto parte disso é esperada. A aparência e o formato de dock voltarem sozinhos é o que surpreende.

**Correção:** quando um ID sai de `panels-enabled`, o perfil é desabilitado e os valores continuam salvos. Basta religar a personalização nesse painel para recuperá-los.

- Mover o painel ou desligar o monitor não altera nada, porque o ID continua na lista.
- Um perfil importado para um painel que ainda não existe continua habilitado, à espera dele.
- Se a extensão estiver desligada no momento da remoção, a troca não é detectada.

**Mudança de contrato:** a fase 3 tinha documentado a herança por ID como decisão, para não adivinhar a identidade de um painel. A primeira versão deste relatório não citava isso. A correção não adivinha: usa a remoção explícita feita pelo Cinnamon. O documento da fase 3 e o teste que fixava a regra foram atualizados.

No Cinnamon 6.6.9 real isolado, com `removePanel` e `addPanel` nativos, a 3.6.0 falhou em 2 das 8 verificações (painel novo estilizado e com 70 px). A versão corrigida passou nas 8.

### AUD-02 · Extensão parada sem aviso quando a configuração é recusada

Um valor fora da faixa ou uma opção desconhecida no JSON faz a extensão recusar o arquivo inteiro. Isso é intencional e protege o arquivo: ele não é sobrescrito. Mas a extensão continua marcada como ativa, não faz nada e registra `using defaults`, embora nenhum padrão seja aplicado.

Só acontece com arquivo editado à mão ou vindo de uma versão mais nova. Comparei com o atual as 18 variantes de esquema guardadas nos backups de instalação da 3.5.3: nenhuma atualização a partir delas cai nesse caso.

**Correção:** a extensão mostra uma notificação por ativação, em português, inglês ou espanhol. O log diz que os painéis ficam nativos, e os dois erros de gravação que apareciam em seguida sumiram. No Cinnamon real isolado, com um valor inválido no arquivo, o aviso apareceu, o arquivo ficou intacto e a extensão voltou depois de restaurá-lo e religá-la.

### AUD-03 · Lista de arquivos do instalador incompleta

`install.sh` confere os módulos um a um e não inclui `nativeAutohideBridge.js`, que `extension.js` carrega ao iniciar. Um pacote sem ele é instalado com sucesso e depois não carrega.

**Correção:** o arquivo entrou na lista. O teste do instalador agora remove cada um dos 27 arquivos do pacote, um por vez, e exige que a instalação pare antes de tocar no que já existe.

### AUD-04 · Botão segurado sobre o painel

Se algo muda enquanto o botão está pressionado sobre o painel (um applet que muda de largura, o foco), a extensão adia o trabalho e, ao soltar, reaplica tudo em todos os painéis (`deferSync` chama `syncAll(true)`). A reprodução mostra janelas relidas e geometria, estilo e reserva revisitados, sem nenhuma gravação.

**Decisão: manter.** Em quase 2 horas de uso real no Dell, com 1.159 passadas, esse caminho rodou 0 vezes (`ownershipDeferrals`). A passada completa protege o arrastar e soltar de applets, área que já teve vários bugs. Mudar traria risco sem ganho mensurável.

### AUD-05 · Documentação antes de ir para o GitHub

- 1.211 links escritos a partir da raiz do repositório agora são relativos ao documento.
- 16 links no formato `arquivo.ts:44`, que a auditoria não tinha contado, agora usam `#L44`.
- 32 links para arquivos que só existem localmente viraram texto com o caminho da evidência.
- O caminho `/home/…` em `PHASE-PERFORMANCE-AUDIT.md` virou `~`.

`tests/test-release-engineering.py` passou a recusar links quebrados e caminhos pessoais na documentação.

### AUD-06 · Cor nativa sem estilo próprio

Para saber a cor que o tema daria a um elemento, a extensão cria um `St.ThemeNode` com o estilo original dele. Quando não há estilo original, o valor passado estava errado em dois lugares:

- **Botões de janela:** ia `null`, que o St recusa com erro. O `catch` escondia a falha e a cor do tema nunca era lida. Com o applet `window-list`, cantos arredondados nos botões e indicadores desligados, o botão em foco ficava com `rgb(82,148,226)` a 34%, em vez de `rgb(225,225,225)` a 20%. A lista agrupada, padrão do Mint, sempre tem estilo próprio e não era afetada.
- **Painel:** ia um texto vazio, que funciona, mas gera um par de avisos `St-CRITICAL cr_parser_new_from_buf` por painel personalizado a cada ativação.

**Correção:** os dois passam um espaço, que o St aceita como "sem estilo". No Cinnamon 6.6.9 isolado, os avisos caíram a zero e a cor pintada ficou igual à do tema. Os mocks aceitavam `null` e texto vazio, por isso os testes não viam o erro. Agora recusam os dois.

### AUD-07 · Dock que não encolhe

No modo ajustar ao conteúdo, a zona central recebe todo o espaço que as pontas deixam. Quando um applet do centro diminuía, a zona continuava do mesmo tamanho, o Clutter não emitia sinal e o dock ficava grande até outro evento, como abrir uma janela. O mesmo valia para um aumento que ainda coubesse na sobra. No Cinnamon isolado, 102 de 150 mudanças de tamanho não foram seguidas.

**Correção:** o cálculo das zonas já mede o conteúdo a cada alocação. Agora ele avisa quando a medida não cabe mais no comprimento atual, uma vez por medida, para que um dock limitado pelo monitor não entre em repetição. Depois da correção, 0 de 75 falhas, e nenhuma passada com o painel parado ou com 80 realocações do mesmo tamanho.

### AUD-08 · Painel movido no modo de edição

A atualização depois de mover um painel esperava o fim da edição. Até lá, o dock movido ficava com o comprimento inteiro do monitor. Um painel vertical personalizado ao lado não abria espaço, e os dois se cobriam. Agora a prévia do modo de edição roda assim que o painel assenta. Se o mouse estiver ocupado no painel, ela espera.

### AUD-09 · Elementos de um painel removido

Um temporizador nativo de ocultar ou mostrar podia disparar depois da remoção e passar pela nossa ponte, que mexia em zonas já destruídas. A passada de estilo também lia applets que já tinham saído do painel. Nada quebrava, mas o St registrava avisos `already disposed`. Os dois acessos acabaram. Nas sessões aleatórias ainda há avisos desse tipo, mas as pilhas deles passam só por arquivos do Cinnamon, como `popupMenu.js`. Um roteiro curto de mover, criar e remover painéis não os provocou nem com a extensão ligada, nem desligada (`qa/p30.py`). Por isso não dá para afirmar que ocorreriam sem ela.

### AUD-10 · Dock que não se esconde no Wayland

Entre um dock flutuante e a borda da tela há um vão, que conta como parte do dock. Esse vão não é um elemento da tela, então o Clutter não avisa quando o mouse sai dele. A extensão já vigiava o ponteiro nesse trecho, a cada 80 ms, mas só no X11. No Wayland, quem passava do dock para o vão e saía dali deixava o dock visível, na ocultação automática e na inteligente, até tocar nele de novo.

**Correção:** o vigia vale nos dois. Ele só existe enquanto o mouse está no vão. No Mint 27, o caso falhava em 2 de 6 trajetos do mouse e passou nos 6 depois da correção.

## Compatibilidade com o Mint 27 (Cinnamon 6.8.7)

- Todos os métodos do painel que a extensão altera continuam existindo. O par `_calcBoxSizes` (6.6) e `_calculateBoxes` (6.8) já é tratado.
- Os sinais `actor-added` e `actor-removed` continuam em uso no código nativo.
- A ancoragem de menus continua valendo: o menu liga `on_paint` ao abrir, não ao ser criado.
- **Observação, sem defeito:** o 6.8 já adia o ajuste de altura do painel (`_queueSetPanelHeight`), e a extensão adia mais 16 ms. Dá para dispensar o adiamento próprio no 6.8, mas não medi efeito visível e os testes ao vivo passaram.

## Desempenho e leveza

Leitura no Dell, com um painel em modo de barra inteira:

| Medida | Valor |
| --- | --- |
| Passadas desde o carregamento | 790 |
| Tempo total nelas | 8,1 s (Cinnamon com 1 h 28 min) |
| Média e pior caso por passada | 10 ms e 98 ms |
| Em 100 s de pouca atividade | 5 passadas, média de 12 ms |
| Autocorreções e falhas de integridade | 0 e 0 |

A frequência em repouso é baixa. O custo de cada passada era o ponto já registrado em `AUDITORIA-DESEMPENHO-MINT-27.md`: percorrer a árvore do painel mais de uma vez.

### Otimização da passada de estilo

O `styleEngine` respondia por mais de 90% de cada passada. Para achar os botões de janela, ele listava todos os atores do painel e testava cada um. Agora a busca para em cada botão, não entra nos atores internos dele e só confere o estado dos próprios botões. Nada fica guardado entre passadas, então não há risco de usar um ator antigo.

Medição no Cinnamon 6.6.9 isolado, com dois painéis, 129 atores no principal, quase tudo ligado e processo fixo em um núcleo. São 150 amostras intercaladas por tipo, em quatro rodadas por versão, com os núcleos trocados (menor e maior mediana, em ms):

| Passada | 3.6.0 | Agora | Redução |
| --- | --- | --- | --- |
| Conteúdo (a mais comum) | 1,74 a 2,02 | 0,85 a 1,21 | 48% |
| Estilo | 3,36 a 3,84 | 2,35 a 2,94 | 28% |
| Janelas | 3,50 a 3,90 | 2,47 a 3,01 | 28% |
| Completa | 4,30 a 4,85 | 3,22 a 3,85 | 23% |

Os valores são menores que os do Dell em uso porque ali o código roda poucas vezes e o núcleo varia. A comparação vale entre as colunas, não com a tabela anterior.

A comparação ator por ator entre as duas versões, em 6 perfis, não achou nenhuma diferença de posição, estilo, recorte ou opacidade.

Para manutenção: há cerca de cem blocos `catch` vazios em `src/`. A maioria protege contra atores destruídos, mas eles também escondem erros reais durante um diagnóstico.

## O que foi conferido e está correto

| Área | Verificação | Reprodução |
| --- | --- | --- |
| Ligar e desligar | 3 ciclos com quase tudo ligado: nenhum sinal ou temporizador sobrando; estilo, altura, ocultação e métodos nativos restaurados | `r5-teardown.js` |
| Conexões duplicadas | 10 repetições de 8 eventos (tema, monitores, painéis, edição, Overview, áreas de trabalho, perfil, janela): contagem estável em 77 | `r6-duplicates.js` |
| Painel oculto | Encosto e opacidade são recalculados quando o painel reaparece, fixo ou flutuante | `r4-hidden-contact.js` |
| Modo de edição | Ligar já em edição, sair e desligar durante a edição | `r8-edit-and-disabled.js` |
| Perfis | Editar um painel refaz só ele, mesmo com as chaves em outra ordem | `r9-one-panel-edit.js` |
| Padrões | Esquema, tela e motor têm os mesmos campos e valores padrão | script sobre o esquema |

## Validação das correções

- `npm test` em partes paralelas: sem falhas, 551 linhas de verificação aprovadas (528 antes do QA).
- Estresse com sementes: 48 rodadas de 240 passos. Shader, pacotes, pacote do Spices e instalador: sem falhas.
- Cinnamon 6.6.9 real em Xephyr, com HOME, D-Bus e dconf próprios: 28 verificações de comportamento, sem falhas. Cobrem dock ajustado ao conteúdo e painel de 90%, ocultação automática e inteligente, conteúdo mudando com o painel escondido, modo de edição, Overview, Expo, troca de área de trabalho e 5 ciclos de desligar e ligar.

### Sessão real do Dell (Cinnamon 6.6.9, X11)

Feita em 22 de dezembro, depois de um login novo, com autorização do usuário e com as correções instaladas, exceto a do AUD-06. No fim, o dconf do Cinnamon e as configurações da extensão ficaram iguais ao backup.

- **Painéis:** criados e removidos pelo Cinnamon no topo, na esquerda e na direita. O primeiro ainda veio com o dock antigo, porque o perfil 2 era de um painel removido antes da correção. Depois de removido, os seguintes nasceram nativos.
- **Perfil do usuário e dock:** ocultação automática e inteligente, janela maximizada, modo de edição, Overview, Expo, troca de área de trabalho, abrir e fechar janelas. Sem falhas.
- **Largura do dock:** em 237 amostras, sempre 68 px além do conteúdo. O CinnaMetrics muda de largura com os números, e o dock acompanha.
- **Desligar e ligar:** 3 vezes. Mesma posição, mesmos sinais e a mesma memória do processo (311 MB).
- **Em repouso:** 3 passadas em 20 s, 0,13% de um núcleo.

Tempo por passada no painel real, com 182 atores, alternando a busca antiga e a nova na mesma sessão (mediana de 110 amostras, em ms):

| Passada | Busca antiga | Busca nova | Redução |
| --- | --- | --- | --- |
| Conteúdo | 4,61 | 2,76 | 40% |
| Estilo | 5,99 | 4,60 | 23% |
| Janelas | 5,59 | 4,62 | 17% |
| Completa | 5,69 | 4,45 | 22% |

### QA de uso (22 de dezembro)

O mouse foi simulado por XTest, com eventos reais do X. As sessões isoladas usam o Cinnamon 6.6.9 instalado.

| Roteiro | O que cobre | Resultado |
| --- | --- | --- |
| `qa1.py` | Barra no topo e dock embaixo, janelas arrastadas, ocultação, tela cheia, reordenar ícones | 23/23 |
| `qa2.py` | Mover painéis clicando no destino, modo de edição, arrastar applets, menus | 31/32; 32/32 ao repetir |
| `qa3.py` | Quatro painéis, ocultação mista, espessura, temas, Overview e Expo | 19/20 |
| `qa5.py` | Sessão iniciada em escala 2x | 14 etapas, com um único aviso: o ícone do menu, descrito abaixo |
| `qa6.py` | Dois monitores em Wayland aninhado, borda compartilhada, applet arrastado entre monitores | 28/28 |
| `qa4.py` | Ações aleatórias com semente, 9 sessões, quatro delas com dois monitores | 1.123 ações, 0 falhas depois das correções |
| `qa7.py` | Sessão real do Dell (X11), dois monitores, com a 3.6.1 instalada **antes** de AUD-07 a 09 | 33/33 |

As falhas da tabela e outras diferenças vistas são do próprio Cinnamon, conferidas com a extensão desligada ou no código nativo:

- Com outro menu aberto, o primeiro clique direito no painel só fecha esse menu.
- Num painel de 24 px, o applet de lançadores pede 26 px. O ícone do menu passa 8 px de uma barra de 28 px em escala 2x.
- Na ocultação inteligente, o painel some quando a janela ativa está em outro monitor.
- No modo de edição, o vão entre duas zonas não aceita applets.

No fim do teste na sessão real, o dconf do Cinnamon e as configurações da extensão ficaram iguais ao backup.

**Repetição com as correções:** depois de instalar o commit `c79a7c1` e reiniciar o Cinnamon, `qa7.py` rodou de novo na sessão real do Dell. As partes A e B deram 33/33. A parte nova, D, deu 11/11: o dock seguiu o applet do centro em 13 de 13 mudanças (AUD-07), assumiu o tamanho certo nos quatro lados durante a edição (AUD-08) e foi removido três vezes durante a ocultação sem avisos no log (AUD-09).

### QA no Mint 27 em Wayland (22 de dezembro)

Máquina real, Cinnamon 6.8.7, uma tela de 1366×768, com a versão que inclui AUD-07 a 10. O mouse foi simulado por um dispositivo virtual do Clutter. O painel do usuário não foi movido.

| Parte de `m27/qa27.py` | O que cobre | Resultado |
| --- | --- | --- |
| `fix`, `vert` | AUD-07 com dock horizontal e vertical (26 de 26 mudanças), AUD-08 em três lados, AUD-09 três vezes | 13/13 |
| `use` | Dock em cima e barra embaixo, janelas maximizadas e arrastadas, ocultação inteligente | 14/14 |
| `move` | Mover o dock clicando no destino, ocultação em cada lado, applet arrastado entre docks, Overview e Expo | 19/19 |
| `gap` | Saída do mouse pelo vão, em seis trajetos | 7/7 |
| `press` | Ícone arrastado para fora do dock | 4/4 |

Nenhum erro no log. No fim, o dconf do Cinnamon e as configurações da extensão ficaram iguais ao backup.

O dispositivo virtual não inicia o arraste de uma janela Wayland nativa, nem com a extensão desligada. Por isso o arraste usou uma janela Xwayland, e a janela Wayland foi movida pelo próprio Cinnamon.

**Limite conhecido:** um painel vertical com a personalização desligada fica com o retângulo do Cinnamon, que não conta a margem de um dock flutuante. Se o dock ocupar quase toda a largura, os dois se cobrem no canto pela altura da margem (8 px no teste). Com a personalização ligada no painel vertical, isso não acontece.

**Observação em aberto:** em uma execução, um dock escondido na borda entre dois monitores deixou o fundo vazio na tela. Não se repetiu em mais de 300 verificações, inclusive em sessões recém-iniciadas. A causa não foi encontrada.

**Continua sem verificação:** AUD-06 na sessão do Dell, dois monitores no Cinnamon 6.8.7, o PC AMD, e desconectar um monitor de verdade.

## Reproduzir

Os scripts estão em `.build/audit-3.6.0/` (fora do Git). Depois de `npm run build`:

```bash
node .build/audit-3.6.0/r3-panel-id-reuse.js
```

As sessões isoladas ficam em `.build/audit-3.6.0/nested/`:

```bash
.build/audit-3.6.0/nested/round.sh "$PWD/dist/adaptive-panel@mykesarria" teste
```
