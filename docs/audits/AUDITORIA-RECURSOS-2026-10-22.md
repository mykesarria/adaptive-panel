# Auditoria de recursos — Adaptive Panel

Data: 22/10/2026. Código examinado: 3.5.3 com os ajustes locais de Overview.

**O que este projeto faz:** a extensão adapta a geometria e a aparência dos
painéis do Cinnamon, com indicadores, animações e cantos de janelas opcionais.
Seu código executa dentro do processo do Cinnamon. Trabalho desnecessário nesse
caminho pode atrasar a interface inteira.

A carga considerada foi uma sessão de desktop com movimentação e
redimensionamento contínuos, abertura e fechamento de aplicativos, Overview,
múltiplos painéis e alteração das preferências. A auditoria produziu oito
achados de desempenho; não alterou o código da extensão nem publicou uma versão.

**Escopo e método**

Foram lidos os 22 módulos de execução em `src/`, incluindo agendamento,
observação de eventos, ciclo de vida, geometria, reservas de área, estilos,
animações, Canvas/Cairo, shaders, diagnósticos e persistência. Também foram
examinados os caminhos de atualização e gravação da interface GTK de
configurações, os testes relacionados, as dependências e o fluxo de build.
O restante da interface GTK foi consultado nos pontos relevantes ao consumo de
recursos; não houve uma nova auditoria funcional completa dessa interface.

As verificações combinaram leitura de código, oito reproduções com as mesmas
simulações de Cinnamon usadas pelos testes existentes, contadores na sessão
real e amostras do processo por `/proc`. O ambiente nativo foi Cinnamon
6.6.9/X11, dois monitores 1920×1080, Intel Core i5-1335U e Mesa Intel Graphics
RPL-U com aceleração ativa. O perfil em uso tinha indicadores, fundos,
animações, sombra e cantos de janelas habilitados.

A instrumentação que contava e cronometrava cada visita à árvore de atores foi
descartada como base de tempo: ela própria acrescentava custo. Uma segunda
passagem contou visitas sem cronometrar cada nó. Os tempos abaixo vieram de uma
terceira passagem, usando os contadores internos já existentes, sem envolver
os métodos da extensão.

| Situação | Duração | Sincronizações / painéis processados | Tempo acumulado nas sincronizações | Escritas de geometria / estilo |
|---|---:|---:|---:|---:|
| Primeiro intervalo sem interação de teste | 6,00 s | 0 / 0 | 0 ms | 0 / 0 |
| 120 passos de movimento de janela normal | 4,34 s | 121 / 120 | 209 ms | 0 / 0 |
| 80 pedidos de redimensionamento de janela normal | 3,27 s | 121 / 79 | 1.003 ms | 0 / 0 |
| Último intervalo sem interação de teste | 6,01 s | 1 / 1 | 16 ms | 0 / 0 |

Esses tempos incluem as chamadas síncronas às APIs nativas feitas dentro da
sincronização. São amostras locais, não um benchmark universal. A CPU do processo
Cinnamon, que inclui outras extensões, aplicativos sendo compostos e threads
gráficas, foi respectivamente 23,2%, 44,7%, 73,4% e 23,6%, na escala em que
100% corresponde a um núcleo. Esses percentuais **não são a CPU isolada do
Adaptive Panel**. O RSS também pertence ao processo inteiro; variou de cerca
de 176 a 183 MiB nessa passagem, sem demonstrar um vazamento atribuível à extensão.

**Deve corrigir — ganhos mais relevantes**

1. **[P2] Redimensionar uma janela normal refaz as decorações do painel a cada passo.**

   **O que é:** o observador distingue movimento de janela e alterações mais
   amplas. O movimento já usa um caminho que verifica contato sem reconstruir
   as decorações. Referências: [windowTracker.ts:44](../../src/windowTracker.ts#L44),
   [extension.ts:506](../../src/extension.ts#L506),
   [extension.ts:851](../../src/extension.ts#L851) e
   [panelSyncCoordinator.ts:151](../../src/panelSyncCoordinator.ts#L151).

   **Problema:** `size-changed` de uma janela comum pede o mesmo conjunto amplo
   de trabalho usado para mudanças de estado. Na reprodução, 60 passos
   produziram 60 sincronizações de decorações e 180 passagens pelo cálculo de
   geometria; os mesmos 60 movimentos produziram zero de ambos. Na sessão real,
   79 processamentos do painel reconstruíram 79 snapshots de janelas sem uma
   única escrita de geometria ou CSS. A passagem instrumentada separada confirmou
   78 sincronizações completas de estilo, com 50.525 visitas recursivas a atores.

   **Correção mínima:** tratar o redimensionamento comum no mesmo monitor como
   atualização de contato, preservando as invalidações completas de maximização,
   tela cheia, minimização, workspace e troca de monitor. É necessário alcançar
   tanto o sinal da janela quanto o sinal global do gerenciador de janelas;
   corrigir somente um deixa o outro pedindo o trabalho amplo.

   **Se ficar:** arrastar a borda de uma janela continua consumindo tempo da
   sessão refazendo ícones, indicadores e cálculos cujo resultado permanece igual.

2. **[P2] Alterar um perfil invalida também os painéis que não foram editados.**

   **O que é:** uma alteração nas preferências aplica o perfil imediatamente e
   faz uma reconciliação posterior para absorver a realocação nativa do Cinnamon.
   Referência: [extension.ts:642](../../src/extension.ts#L642).

   **Problema:** a invalidação e as duas passagens são globais. Com dois painéis
   habilitados, mudar somente a opacidade do painel 1 processou estilos na ordem
   `1, 2, 1, 2`, incluindo uma escrita de CSS no painel 2 sem mudança no seu perfil.

   **Correção mínima:** comparar os perfis e direcionar a aplicação e a
   reconciliação aos painéis alterados, usando as máscaras por painel já
   existentes. Preservar a passagem posterior onde ela protege a alocação nativa;
   a primeira melhoria deve ser limitar seu alcance.

   **Se ficar:** o custo dos controles cresce com o número de painéis, e uma
   edição local provoca trabalho e realocações desnecessários em outros monitores.

3. **[P2] Hover com animação desligada percorre todos os ícones; a limpeza repete esse trabalho.**

   **O que é:** a rotina de animação também reposiciona marcadores e restaura o
   deslocamento dos ícones. Referências:
   [styleEngine.ts:1004](../../src/styleEngine.ts#L1004),
   [styleEngine.ts:1564](../../src/styleEngine.ts#L1564) e
   [styleEngine.ts:1633](../../src/styleEngine.ts#L1633).

   **Problema:** entrar e sair de um único botão chama essa rotina mesmo com a
   animação desativada. Com 20 botões, os dois eventos fizeram 40 visitas de
   alocação de marcadores. Remover os 20 registros fez 210 visitas, pois cada
   remoção volta a percorrer os registros restantes.

   **Correção mínima:** evitar o percurso de animação quando não há animação
   ativa nem deslocamento próprio a restaurar. Na limpeza em lote, restaurar os
   deslocamentos uma vez e depois remover cada registro. Manter a atualização do
   hover do botão atual e a restauração ao desligar uma animação em andamento.

   **Se ficar:** mesmo o usuário que desligou a animação paga pelo percurso de
   todos os ícones; painéis com muitos botões ampliam o custo de limpeza.

4. **[P2] Falhas ao obter a cor de um ícone provocam buscas síncronas repetidas.**

   **O que é:** a cor predominante do ícone pode alimentar indicadores e hover.
   Cores encontradas ficam em cache. Referência:
   [styleEngine.ts:925](../../src/styleEngine.ts#L925).

   **Problema:** o cache guarda somente resultados positivos. Um ícone sem
   resultado faz uma nova busca GTK a cada atualização; na reprodução, 60
   atualizações do mesmo botão fizeram 60 buscas síncronas. Uma falha em
   `load_icon()` também retorna sem registrar a falha.

   **Correção mínima:** guardar também a falha por identidade do ícone e
   invalidá-la quando o ícone ou o tema mudar, mantendo a cor de fallback. Não é
   necessário adicionar um timer de repetição nem uma nova dependência.

   **Se ficar:** aplicativos com ícones ausentes, transparentes ou problemáticos
   continuam repetindo busca e possível carga de imagem no caminho da interface.

**Melhorias menores — aplicar depois das prioridades acima**

5. **[P3] Mover um fundo animado solicita nova rasterização mesmo quando o recorte não altera seus pixels.**

   **O que é:** o fundo acompanha o ícone e o Cairo mantém seu desenho dentro do
   contorno do painel. Referência:
   [styleEngine.ts:1139](../../src/styleEngine.ts#L1139).

   **Problema:** qualquer mudança nas coordenadas relativas do recorte invalida
   o Canvas. Num caso válido com painel de 100 px e botão de 60 px inteiramente
   no interior, 20 passos de translação solicitaram 20 invalidações, embora o
   recorte cobrisse o Canvas inteiro em todos eles. São solicitações de desenho;
   não foi medido um desenho efetivo para cada solicitação.

   **Correção mínima:** reutilizar a imagem quando o recorte não interfere no
   fundo e deixar a translação ao compositor. Continuar redesenhando quando a
   interseção com bordas ou cantos realmente mudar, preservando os testes de
   cores, transparência, escala e retorno da animação.

   **Se ficar:** algumas combinações de altura e animação mantêm trabalho Cairo
   e atualização de textura evitáveis. O ganho depende da configuração; o recorte
   continua necessário quando o fundo cruza o contorno.

6. **[P3] Até uma atualização de contato consulta o executável do Gerenciador de Processos.**

   **O que é:** o menu detecta a presença de `gnome-system-monitor` antes de
   oferecer o atalho. Referências:
   [extension.ts:964](../../src/extension.ts#L964) e
   [panelContextMenuIntegration.ts:52](../../src/panelContextMenuIntegration.ts#L52).

   **Problema:** a consulta ocorre antes do retorno que reconhece um menu já
   sincronizado. Na reprodução, 60 movimentos fizeram 60 buscas em `PATH`; na
   sessão instrumentada, foram 121 buscas durante os 120 passos de movimento.

   **Correção mínima:** retirar a descoberta de programas das passagens somente
   de contato ou diagnóstico. Mantê-la na abertura/reconstrução do menu e na
   sincronização explícita, para preservar a detecção de instalação e remoção
   coberta pelos testes atuais. Evitar um cache permanente sem invalidação.

   **Se ficar:** cada atualização rápida continua podendo consultar o sistema de
   arquivos sem relação com a geometria da janela ou do painel.

7. **[P3] A seleção de painéis reconstrói valores legados já migrados.**

   **O que é:** a rotina garante que os painéis tenham perfis válidos e mantém a
   migração de configurações antigas. Referência:
   [extension.ts:773](../../src/extension.ts#L773).

   **Problema:** `_legacyPanelValues()` monta e normaliza todas as preferências
   mesmo quando todos os painéis já têm perfil. A reprodução de 120 consultas de
   painéis-alvo reconstruiu esses valores 120 vezes, sem criar ou migrar perfil.

   **Correção mínima:** calcular os valores legados somente no ramo que cria o
   perfil migrado. Manter a validação na entrada das configurações e na aplicação
   dos perfis; não é preciso acrescentar outro cache global.

   **Se ficar:** movimentos e outras atualizações continuam criando objetos e
   normalizando valores que não serão utilizados.

8. **[P3] Snapshots de diagnóstico repetem a varredura do painel para metadados estáveis.**

   **O que é:** o arquivo de diagnóstico também fornece o limite de raio à
   interface de configurações. Sua gravação já é assíncrona e agrupada a 400 ms.
   Referências: [extension.ts:1040](../../src/extension.ts#L1040),
   [styleEngine.ts:159](../../src/styleEngine.ts#L159) e
   [diagnosticsWriter.ts:44](../../src/diagnosticsWriter.ts#L44).

   **Problema:** cada snapshot percorre a árvore para recalcular o limite e
   inspeciona zonas/DND, mesmo se apenas os contadores de desempenho mudaram.
   A passagem instrumentada de movimento fez 10 snapshots em 4,39 s, sem
   nenhuma escrita de tamanho, posição ou CSS do painel.

   **Correção mínima:** reutilizar os metadados estáveis até alteração de
   conteúdo, alocação, tema ou edição, preservando a atualização dos contadores
   e o limite necessário ao editor. Não desativar o diagnóstico nem aumentar
   arbitrariamente o atraso da interface para mascarar esse custo.

   **Se ficar:** o arraste continua provocando varreduras periódicas de metadados
   do painel. O desperdício principal aqui é de processamento; não foi
   demonstrado um problema de desgaste de armazenamento.

**O que já está bem encaminhado e deve ser preservado**

- O agendador reúne eventos pendentes em uma tarefa e usa máscaras por painel.
  Não há polling global permanente de sincronização.
- O movimento no mesmo monitor já evita reconstrução de decorações, escritas de
  geometria e novas enumerações completas de janelas na maior parte do percurso.
- Escritas de estilo, reservas de área e valores enviados ao shader têm caches.
  A geometria de cantos de uma janela em movimento atualiza o registro existente;
  não recria o efeito nem enumera todas as janelas a cada movimento.
- Timers de reconciliação são agrupados e cancelados no desligamento. Alguns
  aguardam o fim de um gesto; isso não equivale a um ciclo global permanente.
- Após oito ciclos de criação/destruição de janelas temporárias, o rastreamento
  voltou a 9 janelas, 138 sinais no registro central, 4 registros de indicadores
  e 4 fundos, como antes. Não houve crescimento persistente nessas estruturas.
- O timer de 500 ms do limite de raio pertence ao processo GTK de configurações,
  é instalado na página que contém esse controle e tem limpeza em `destroy`.
  Não deve ser confundido com polling permanente dentro do Cinnamon.
- Não há dependência de Node.js na execução da extensão, nem processo auxiliar
  contínuo criado por ela. TypeScript e Node.js pertencem ao build/testes.

As três varreduras da árvore observadas em algumas passagens de estilo não foram
registradas como um defeito independente: escrever estilos pode fazer o Cinnamon
destruir e recriar filhos. Reutilizar uma lista antiga indiscriminadamente
reintroduziria o risco que os cuidados de ciclo de vida procuram evitar. O
primeiro ganho seguro é não pedir a passagem completa quando ela não é necessária.

**Renderização, GPU e limites das medições**

Os shaders de cantos usam efeitos com renderização intermediária, que têm custo
de composição e de memória gráfica mesmo quando seu resultado visual parece
pequeno. O código evita uploads de valores inalterados e restringe a máscara de
janelas aos estados elegíveis. Isso não fornece uma medida de VRAM ou de tempo
de GPU por si só.

Foi feita uma comparação temporária com uma janela normal no monitor do painel:
um efeito de janela e três máscaras de zonas estavam ativos. Em intervalos de
4 s, o Cinnamon ficou em 6,24% de CPU com tudo ativo, 5,00% com o efeito de janela
desligado, 4,25% com os quatro desligados e 5,25% após restaurar tudo. Foram
apenas 1–3 pinturas do palco por intervalo. Essa amostra estática e a variação
entre os controles **não permitem quantificar ganho de FPS ou custo de GPU sob
animação**. Uma amostra anterior sem efeitos aplicáveis foi descartada; outra
que tinha somente efeitos de janelas foi mantida apenas como controle.

Não há base suficiente para remover os efeitos, trocar seu shader ou reduzir a
qualidade visual nesta auditoria. A comparação seguinte deve usar a mesma
animação contínua, contagem de frames e carga visual, em 1×/2× de escala, medindo
tempo por frame e uso gráfico. O mesmo vale para caches de texturas e memória:
RSS do Cinnamon não separa heap JS, buffers nativos, outras extensões e GPU.

**Verificação e evidências**

Os 250 testes de execução existentes passaram novamente. As oito reproduções
adicionais confirmam o trabalho atual descrito no relatório; são instrumentos
de auditoria em `/tmp`, não testes permanentes que devem exigir a conservação
desse desperdício depois de uma correção.

Evidências temporárias: reproduções (arquivo local `/tmp/ap-resource-audit/reproductions.json`),
amostra com contadores internos (arquivo local `/tmp/ap-resource-audit/native-measurements.json`),
contagem instrumentada (arquivo local `/tmp/ap-resource-audit/native-instrumented.json`),
efeitos gráficos (arquivo local `/tmp/ap-resource-audit/effects-measurements.json`) e
verificação final (arquivo local `/tmp/ap-resource-audit/final-verification.json`).

O código e os efeitos temporariamente envolvidos foram restaurados. As janelas
de teste e os observadores foram removidos, e os arquivos de preferências do
Adaptive Panel e Modern Overview permaneceram byte a byte iguais. A verificação
final compara também os 22 módulos JavaScript instalados com `dist` e consulta
avisos/erros novos no Looking Glass. Não encontrou divergências, avisos ou erros;
todas as janelas ainda observadas correspondiam a atores atuais da sessão.

**Veredito:** a base já evita polling e contém bons caminhos incrementais.
O maior ganho demonstrado está em reduzir o trabalho acionado por redimensionar
janelas e editar perfis; em seguida vêm o percurso de hover e as buscas de ícone
que falham. Essas correções devem preservar os limites de propriedade nativa,
as reconciliações necessárias e a segurança ao destruir atores.

Não verificados: FPS sustentado, tempo de GPU/VRAM, energia e temperatura,
Wayland, outros drivers/versões do Cinnamon, hotplug físico, uso prolongado e
vazamentos no heap nativo/GObject. Esta auditoria não substitui os testes de
estabilidade e não conclui que os crashes anteriormente relatados estejam resolvidos.

**Atualização de 23/10/2026**

O achado 1 foi corrigido nos sinais da janela e do gerenciador de janelas.
Redimensionar preserva a atualização do snapshot, necessária aos backends que
informam maximização/tela cheia somente por tamanho, sem refazer decorações e
geometria quando o modo adaptativo não mudou. Uma regressão exige zero dessas
passagens em 120 redimensionamentos comuns; falhava com 120 passagens de
decoração antes da correção. Na sessão real, 120 pedidos acumularam 237,65 ms de
sincronização, sem escritas de geometria, CSS ou reserva.

A bateria ampliada também corrigiu a expansão indevida de máscaras globais
explícitas e a retomada do Overview após outra interação nativa liberar o painel.
O ajuste das máscaras não encerra o achado 8, sobre metadados de diagnóstico.
Os achados 2 a 8 continuam pendentes; não foram declarados corrigidos por esta
rodada. Resultados, comandos reproduzíveis e limites estão em
[TESTES.md](../TESTES.md).
