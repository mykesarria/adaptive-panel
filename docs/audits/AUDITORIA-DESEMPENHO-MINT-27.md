# Auditoria — leveza e fluidez em PC fraco (Mint 27)

Data: 17/12/2026. Adaptive Panel 3.6.0, Linux Mint 27 beta, Cinnamon 6.8.7 /
Muffin 6.8.9 em Wayland.

Máquina: Positivo A2100 com Intel Core i3-7100U (2 núcleos / 4 threads,
2,4 GHz, governador `powersave`), 4 GB de RAM, Intel HD 620, tela 1366×768.
É uma boa representante do público do Linux Mint em PCs fracos.

A auditoria anterior ([PHASE-PERFORMANCE-AUDIT](PHASE-PERFORMANCE-AUDIT.md),
Cinnamon 6.6.9/X11 num i5-1335U) já tinha visto um custo residual alto ao mover
janelas, sem chegar à causa. Esta fase achou a causa e corrigiu.

## Resumo

| Situação | Custo da extensão antes | Depois |
| --- | --- | --- |
| Mover uma janela, sua configuração (opacidade + modo adaptativo) | +10,1 pontos de CPU | **+1,8** |
| Redimensionar uma janela, sua configuração | +7,4 | **+1,6** (ruído) |
| Mover uma janela, todos os efeitos ligados | +15,5 | **+7,4** |
| Redimensionar, todos os efeitos ligados | +14,0 | **+7,5** |
| Repouso | +0,9 / +2,0 | dentro do ruído |

Pontos percentuais de **um núcleo** do processo `cinnamon`, com o controle
(extensão desligada) medido no mesmo bloco. Mover e redimensionar mantiveram
~57 quadros por segundo e p95 de 17,1–17,6 ms entre quadros nos três estados.

O que sobra no modo com tudo ligado vem quase todo dos **cantos arredondados das
janelas**. Esse efeito redesenha a janela em movimento com um shader e é custo
intrínseco do recurso, que é opcional e vem desligado.

## Causa

O modo adaptativo vem **ligado por padrão** e acompanha se alguma janela encosta
no painel. Para isso, a extensão escuta `position-changed` e `size-changed` de
cada janela. Arrastar uma janela emite um sinal por quadro, e cada sinal
agendava uma **sincronização completa do painel**, mesmo quando nada mudava.
Cada sincronização:

- percorria os painéis e reconciliava perfis;
- lia o modo de ocultação nativo do GSettings, umas 3 vezes por passagem;
- refazia a geometria, o estado das janelas, o estilo lido do ator e a integridade;
- montava o objeto de diagnóstico.

Medido com um perfilador de métodos dentro do Cinnamon, foram **~238 passagens
em 4 s de arrasto, ~1 ms cada**: cerca de 11% de um núcleo só em JavaScript, com
0 escritas de geometria ou CSS. Com tudo ligado, o arredondamento de janelas
pedia **mais uma** passagem por quadro só para atualizar o diagnóstico (478
passagens em 4 s de redimensionamento).

## Correções

1. **Caminho rápido de contato** (`extension.ts`, `_windowContactUnchanged`). Num
   movimento ou redimensionamento sem troca de monitor, a extensão compara o
   retângulo anterior e o atual da janela com a geometria de cada painel. Se o
   encosto não mudou, nenhuma passagem é agendada. Uma passagem só acontece
   quando a janela **começa ou deixa de encostar**. Mantêm o caminho completo:
   - redimensionamentos em que mudam as flags de maximizar ou tela cheia
     (alguns backends as publicam depois do sinal de tamanho);
   - janelas ainda sem retângulo conhecido;
   - encosto através da borda entre monitores;
   - painel sob controle nativo do Cinnamon;
   - qualquer atualização já pendente.

   Janelas minimizadas ou de outra área de trabalho não contam e são ignoradas.
   Os gatilhos "maximizada" e "em foco" consultam flags ou foco, não o retângulo.
2. **Arredondamento de janelas só atualiza o diagnóstico** (com o atraso de
   400 ms que já existia) e não agenda mais uma passagem inteira por quadro.
3. **Eventos de janela não reconciliam perfis.** Essa reconciliação continua na
   passagem de sincronização e nas mudanças de topologia.
4. **O rastreador de janelas guarda cópias dos retângulos.** O "quadro anterior"
   nunca acompanha um objeto vivo, e a comparação fica correta em qualquer backend.

Os gatilhos de encosto não mudaram e nenhum recurso foi reduzido.

Uma consequência de contrato: um CSS do painel trocado por terceiros deixou de
ser corrigido "de carona" no próximo movimento de janela. A correção acontece
pelo sinal `style-changed`, que o St emite nesse caso e que a extensão já
observava. O teste foi atualizado para esse contrato.

## Validação

- Testes novos em `tests/test-extension.js`:
  - mover ou redimensionar longe do painel não custa passagem;
  - começar a encostar custa uma;
  - deslizar encostado não custa nenhuma;
  - uma segunda janela, maximizar via resize, outra área de trabalho e o gatilho
    "em foco" continuam corretos.
- `test-performance-pipeline.cjs` agora verifica que só a janela redimensionada
  tem o retângulo lido. São 2 leituras por quadro, porque janela e gerenciador
  emitem o sinal; nenhuma é de outra janela.
- `npm test`: 517 grupos OK. `check:release` e `check:artifacts` OK.
- Na máquina real (`contact687.py`, 9/9):
  - o encosto e a opacidade mudam exatamente na linha de pixel da borda do
    painel, nos dois sentidos;
  - deslizar encostado mantém o estado;
  - o gatilho "em foco" ignora a janela sem foco e acompanha a troca de foco;
  - maximizar e restaurar funcionam.

### Revalidação com a tela desbloqueada (21/12/2026)

As primeiras medições (17/12) rodaram com a sessão bloqueada pelo protetor de
tela, e os testes que dependem do ponteiro falharam, inclusive no painel puro do
Cinnamon. Com a tela desbloqueada, tudo foi repetido:

| Verificação | Resultado |
| --- | --- |
| `contact687.py` | 9/9 |
| `rec687.py` | 48/48 |
| `dock68.py` | 30/30 numa rodada e 29/30 na outra (um quadro em que o applet de métricas mudou de largura, corrigido no quadro seguinte) |

Custo da extensão no `perf687.py`, em pontos de um núcleo sobre o controle:

| Cenário | Sua config | Tudo ligado |
| --- | ---: | ---: |
| Repouso | ruído | ruído |
| Mover janela | +0,1 | +7,1 |
| Redimensionar | +3,6 | +8,8 |
| Overview | +1,6 | +3,9 |
| Troca de área de trabalho | +1,7 | +7,1 |

O p95 entre quadros ao mover e redimensionar ficou em 17,1 a 17,4 ms nos três
estados. O resultado confirma o ganho no arrasto. No redimensionamento com a sua
config, o custo variou entre +1,6 e +3,6 nas duas rodadas, com 0 passagens de
sincronização nas duas. Nesta rodada o passe do mouse com tudo ligado não é
comparável, porque pintou metade dos quadros do controle.

### Achado da revalidação: dock escondido não atualizava o comprimento

Com ocultação automática, um applet que mudava de largura com o painel escondido
não mudava o comprimento em "ajuste ao conteúdo". Ficou errado por 35 s numa
medição, e a reprodução determinística falhou nos dois sentidos, crescendo e
encolhendo. As falhas do `dock68.py` apareciam com o caminho rápido ligado e
desligado: o defeito é anterior a esta fase.

**Causa:** o Clutter não aloca um painel escondido. Ele só emite
`queue-relayout`, e a extensão escutava apenas a alocação das zonas.

**Correção** (`panelRuntimeObserver.ts`): escutar `queue-relayout` nas zonas,
agir só em "ajuste ao conteúdo" com o painel escondido, agrupar num temporizador
curto e gravar apenas se o comprimento mudou. Teste novo em
`test-extension.js`, que falhou antes da correção. Depois dela, a reprodução
passou 8/8 e o atraso máximo caiu para 100 ms.

## Custos que continuam

| Onde | Custo medido | Observação |
| --- | --- | --- |
| Overview (abrir ou fechar) | ~12 ms por passagem com a sua config, ~23–25 ms com tudo ligado; 3 passagens por ciclo | A passagem de estilo percorre a árvore de atores do painel (~190–385 atores) mais de uma vez. Com tudo ligado, pode custar 1 quadro na borda da transição. |
| Troca de área de trabalho | ~6 ms por troca com a sua config, ~24 ms com tudo ligado | Mesma causa: a reconciliação depois do controle nativo usa a máscara completa. |
| Repouso com tudo ligado | ~2 passagens de ~10 ms a cada 8 s | Applets de largura variável (o de métricas) mudam o conteúdo e os indicadores são reposicionados. |
| Memória | Sem diferença mensurável | O PSS do Cinnamon variou ±2 MiB entre blocos, sem padrão por estado. |

O próximo alvo é a passagem de estilo pós-Overview e pós-troca de área de
trabalho: reconciliar só o que mudou, ou percorrer a árvore uma vez por
passagem com revalidação dos atores. A auditoria anterior registrou o risco de
reaproveitar uma lista antiga de atores. Por isso esse trabalho precisa de testes
próprios e não entrou nesta fase.

## Scripts

Em `.build/mint27-687/scripts/`:

- `perf687.py`: CPU do processo, intervalos e tempo de pintura por quadro e
  contadores da extensão. Os blocos seguem a ordem desligada, sua config, tudo
  ligado, tudo ligado, sua config, desligada. Os drivers de movimento rodam
  dentro do Cinnamon a 16 ms, sem D-Bus por quadro. Resultados em
  `perf687-before.json`, `perf687-after.json`, `perf687-after2.json` e
  `perf687-unlocked.json`.
- `prof687.py`: perfil por método, com tempo inclusivo. Envolve os protótipos
  dos módulos vivos e desfaz tudo no fim.
- `contact687.py`: encosto e opacidade ao vivo, linha a linha.

Todos registram a entrada física durante a execução (0 eventos em todas as
rodadas) e restauram extensões, ajustes e arquivos.

## Cinnamon 6.6.9 em X11, dois monitores (21/12/2026)

A 3.6.0 foi instalada no computador de uso diário do autor (dois monitores
1920×1080, perfis próprios, cantos de janela ligados) e verificada com
`local661.py`, numa área de trabalho vazia: **39/39**.

- Encosto e opacidade mudam na linha exata da borda do painel. Uma janela no
  outro monitor não conta; uma janela atravessando a divisa sobre o painel conta.
- Maximizar e restaurar, com o modo de painel inteiro.
- Dock em "ajuste ao conteúdo" nos **dois monitores**: vazio, com applets, com
  ocultação automática e inteligente (inclusive conteúdo mudando escondido),
  revelação e modo de edição.
- Overview, Expo e troca de área de trabalho com dois painéis.
- 10 ciclos de desligar e ligar: mesmo número de sinais (189) e integridade ok.
- Ao desligar, o painel volta à largura do monitor.

**Memória ao ligar e desligar:** o PSS do Cinnamon cresce cerca de 0,6 MiB por
ciclo, mesmo com coleta de lixo forçada, em 30 ciclos. A 3.5.3 mostrou o mesmo
(0,60 contra 0,64 e 0,68 na 3.6.0), então não é regressão. Não foi separado o
que é da extensão e o que é do carregador do Cinnamon; outra extensão cresceu
2,4 MiB por ciclo no mesmo teste. Em uso normal a extensão não é religada.

Um aviso `St-CRITICAL` de CSS aparece uma vez a cada ativação, igual na 3.5.3.

