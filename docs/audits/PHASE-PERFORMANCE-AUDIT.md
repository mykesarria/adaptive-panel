# Auditoria — desempenho e fluidez

Data: 30/10/2026. Adaptive Panel 3.5.3, Cinnamon 6.6.9/X11, Intel i5-1335U,
Mesa Intel RPL-U 25.0.7, escala 1× e uma tela 1920×1080 a 60 Hz.

A fase identificou e corrigiu retrabalho com provas antes/depois, comparou a
extensão ativa/desativada e verificou a instalação e a restauração do ambiente.
**Não certifica fluidez sustentada a 60 FPS.** Permanecem custos mensuráveis de
pintura e de sincronização, especialmente nas transições do Overview e no hover.
As amostras não demonstram ganho geral de CPU ou de FPS após as correções.

## Correções e provas estruturais

| Caminho | Antes | Depois |
| --- | --- | --- |
| Editar somente o perfil 1, com dois painéis ativos | Processava 1, 2, 1, 2 | Processa 1, 1; mantém a reconciliação posterior |
| 60 movimentos + 60 redimensionamentos + diagnóstico | 121 buscas de executável em PATH | Zero; menus ainda detectam substituição/remoção e atualizam disponibilidade ao abrir |
| Mesmo cenário: reconstrução dos valores legados | 241 reconstruções | Zero após a migração |
| 120 consultas de seleção de painéis | 120 reconstruções legadas | Zero |
| 60 consultas de cor para o mesmo ícone ausente, transparente ou com erro de carga | 60 buscas GTK por caso | Uma por identidade serializada e tema |
| Entrar/sair de hover desligado, 20 ícones | 40 consultas dos ícones | Zero; deslocamentos externos permanecem intactos |
| Remover 20 registros de indicadores | 210 consultas dos ícones | Nove, somente os ícones efetivamente deslocados nesta fixture |
| 20 translações de fundo inteiramente contido no painel | 20 invalidações Canvas | Zero; o recorte nativo continua atualizado |

Esses números são contagens com os métodos reais e fixtures do projeto, **não
milissegundos nativos nem estimativas de ganho de FPS**. As reproduções falham no
snapshot anterior. Oito grupos de pipeline e 11 de estilo integram a CI.

A edição de perfis compara o estado efetivamente aplicado, limita invalidação e
settle aos painéis alterados, reúne edições independentes e preserva a passagem
global quando ela é pedida explicitamente. Remoção/recriação de perfis, callbacks
aposentados, edição nativa e Overview continuam cobertos. Dados idênticos não
agendam outra reconciliação. A cadência existente de 120 ms foi preservada.

O cache de cores distingue aplicativo e gicon; identidades não serializáveis
não são armazenadas. Resultados positivos e negativos são invalidados pelo tema
do Cinnamon, por `Gtk.IconTheme::changed` e pela restauração/descarte do último
painel. Isso inclui desativar/reativar o mesmo controlador. Os sinais têm limpeza
e proteção contra callbacks de uma geração anterior.

A limpeza de ícones restaura cada deslocamento próprio uma vez; os vizinhos
sobreviventes são reconciliados após o lote. O reaproveitamento de raster exige
contenção conservadora com margem de um pixel. Bordas/cantos, retorno de área
recortada e alterações de raio, lado ou tamanho continuam redesenhando.

Não houve redução de qualidade, novos controles, dependências, mudança de
valores padrão ou remoção dos cuidados com atores destruídos. O caminho de resize
corrigido anteriormente foi preservado, inclusive o snapshot necessário aos
backends que informam fullscreen/maximização por tamanho.

## Método das medições nativas

Três blocos finais usam a mesma sequência **ativa, desativada, desativada, ativa**:
antes da correção, candidato com um painel e candidato com dois painéis. Cada
bloco tem 24 amostras curtas: repouso, movimento, resize, três ciclos de Overview,
hover por movimento real do ponteiro e repouso posterior. Os testes criam cinco
janelas GTK próprias, com classes distintas, além das aplicações já abertas.
Isso não é apresentado como execução de cinco binários diferentes.

A extensão é desativada pelo carregador real do Cinnamon; o estado original da
lista de extensões é restaurado. Aquecimento e criação de janelas ficam fora das
fases. Movimento e resize são pedidos por um timer nativo de 16 ms durante cerca
de três segundos, com geometria inicial igual entre rodadas. Não há chamada D-Bus
por frame. Outras extensões e aplicações permanecem ativas; governadores de CPU,
GC, caches e a carga externa não foram controlados. São duas amostras por estado
e cenário, sem intervalo de confiança ou significância estatística estabelecida.

O segundo painel é um painel nativo temporário no topo da mesma tela, com perfil
habilitado e sem transferir applets do usuário. Ele não equivale a dois monitores
ou a duas listas de janelas completas. Todos os painéis, perfis e preferências
originais foram restaurados ao término.

Coleta:

- CPU: delta de `utime+stime` por tempo monotônico. **100% corresponde a um núcleo**,
  não ao computador inteiro. Os números pertencem ao processo Cinnamon completo.
- Memória: RSS, PSS e páginas privadas em `smaps_rollup`, nas fronteiras das fases.
  Não isolam heap JS, buffers nativos ou a memória do Adaptive Panel.
- Trabalho da extensão: deltas dos contadores existentes, incluindo requisições,
  sincronizações, snapshots e escritas de geometria/CSS. O benchmark principal
  não envolve métodos ou cada nó da árvore com cronômetros.
- Pintura: timestamps em `before-paint`/`after-paint`, percentis 50/95/99, máximo
  e contagem de intervalos acima de 25/50/100 ms. O span before→after é tempo de
  parede do estágio, não CPU isolada. Segmentos diferentes do Overview não são
  unidos como se fossem animação contínua. Intervalos em repouso ou entre eventos
  de hover não são classificados como frames perdidos.
- GPU: contadores do cliente DRM do Cinnamon, deduplicados por dispositivo/client
  ID. Ocupação do motor render e buffers residentes em RAM compartilhada seguem
  a [documentação do kernel](https://docs.kernel.org/gpu/drm-usage-stats.html).
  Não são tempo de GPU por frame nem VRAM dedicada da extensão.

A API GI instalada não expõe timestamps de apresentação/vblank utilizáveis.
Logo, cadência de paint e um timer de 16 ms **não provam apresentação física a
60 FPS**. O PerfLog nativo não foi ativado porque seu estado anterior de habilitação
não possui getter disponível para restauração confiável.

## Resultados com um painel

CPU média ponderada pela duração das duas amostras de cada estado; valores em
percentual de um núcleo do processo Cinnamon:

| Cenário | Antes, ativa | Candidato, ativa | Controle desativado no bloco do candidato |
| --- | ---: | ---: | ---: |
| Repouso | 26,3% | 21,0% | 17,3% |
| Movimento | 64,7% | 68,5% | 46,1% |
| Resize | 87,0% | 83,7% | 72,9% |
| Overview | 55,0% | 61,9% | 39,9% |
| Hover | 49,6% | 50,8% | 40,0% |
| Repouso posterior | 27,3% | 23,5% | 17,8% |

O controle também mudou entre blocos: movimento desativado passou de 37,8% para
46,1%, por exemplo. Não é correto atribuir toda diferença antes/depois à correção,
nem declarar melhora global onde o candidato não a demonstra. Em movimento,
o tempo interno acumulado de sincronização caiu de 333/338 ms em 201/206 passagens
para 282/307 ms em 198/205 passagens. É uma observação do trecho instrumentado
pelo próprio runtime; o restante do processo continua consumindo recursos.

As duas amostras do candidato tiveram 0/1 sincronizações em repouso e 0/1 no
repouso posterior, sem escrita de geometria ou CSS. Em movimento, houve cerca de
80,4 requisições/s reunidas em 66,2 sincronizações/s; em resize, 135,9 requisições/s
em 45,0 sincronizações/s. Ambos tiveram zero escritas de geometria/CSS. Durante
Overview houve 9/10 sincronizações e seis escritas de geometria e CSS em cada
rodada, coerentes com três entradas e saídas de estado.

Os intervalos abaixo são **p95 por rodada**, em ms; não uma média dos percentis:

| Cenário | Candidato ativo | Controle desativado |
| --- | --- | --- |
| Movimento | 33,3 / 33,3 | 31,3 / 19,3 |
| Resize | 43,3 / 49,5 | 41,2 / 47,2 |
| Overview | 36,7 / 46,5 | 35,2 / 37,6 |
| Hover | 42,5 / 51,0 | 35,0 / 36,8 |

Em movimento, p99 ficou em 47,5/46,3 ms e o máximo em 73,5/51,9 ms. Em resize,
p99/máximo chegaram a 73,4/81,9 ms. No hover, p99 atingiu 88,7/72,5 ms, com dez
intervalos acima de 50 ms contra dois no controle. A carga de hover é intermitente;
essas contagens não são uma contagem de frames apresentados/perdidos. Mesmo
assim, mostram por que uma média de FPS seria insuficiente.

O span de pintura p95 no Overview ficou em 56,8/67,8 ms ativo contra 7,5/6,7 ms
no controle. Alguns picos ficam no primeiro paint de uma transição, cuja distância
ao segmento anterior é deliberadamente excluída dos intervalos contínuos.
**O custo residual merece acompanhamento; esta fase não aprova a meta de 16,7 ms
por quadro.**

PSS após as fases do candidato ativo variou aproximadamente de 235,4 a 243,4 MiB;
no controle, de 235,7 a 238,3 MiB. RSS ativo ficou entre 308,7 e 316,6 MiB. Essas
faixas são do processo aquecido e não demonstram vazamento ou custo de heap isolado.

Ocupação média do motor render do cliente Cinnamon, ativo/desativado: movimento
30,1/36,1%, resize 19,3/19,7%, Overview 17,3/23,3% e hover 25,6/25,3%. Menor
ocupação não significa maior fluidez: o número de pinturas e o trabalho submetido
mudam. Buffers residentes compartilhados do cliente variaram aproximadamente de
136 a 158 MiB no candidato e 127 a 134 MiB no controle durante as fases ativas;
caches e memória compartilhada impedem tratar a diferença como VRAM da extensão.

## Dois painéis e isolamento de custos

Com dois painéis, CPU ativa/desativada ficou em 31,5/30,6% no repouso,
63,0/38,0% em movimento, 85,0/77,5% em resize, 69,7/41,6% no Overview e
48,3/33,8% no hover. O p95 de movimento ativo foi 32,8/32,5 ms; o controle,
19,1/18,4 ms. Os registros confirmam dois painéis gerenciados quando ativa e
zero configurações perdidas após a restauração. A comparação cobre a topologia
real descrita acima, sem extrapolar para um segundo monitor.

Uma ablação adicional manteve o painel e as preferências, removendo apenas o
arredondamento das janelas em memória, na ordem completo/sem/sem/completo.
Em movimento, CPU foi 66,3/64,8% com o efeito e 67,3/55,3% sem ele. Os p95 ainda
ficaram perto de 33 ms. A amostra sugere participação do efeito no custo, mas
não explica sozinha os picos nem justifica reduzir qualidade ou trocar o shader.
O arredondamento original foi restaurado.

Uma passagem separada de perfilamento envolveu somente métodos de alto nível.
Seus tempos não substituem os do benchmark principal e são inclusivos, portanto
não devem ser somados entre pais e filhos. Em três ciclos de Overview, nove
sincronizações de estilo somaram cerca de 235 ms, com máximo de 43,6 ms; a
sincronização completa chegou a 49,7 ms. Os percursos de estilos de applets,
indicadores e bordas contribuíram com cerca de 48/54/57 ms acumulados. Estilos
podem recriar filhos do Cinnamon; compartilhar uma lista antiga entre esses
percursos sem invalidá-la reabriria riscos de atores destruídos.

Os diagnósticos também têm custo residual confirmado: oito limites de raio
somaram cerca de 49 ms no movimento perfilado, com máximo de 10,1 ms, fora do
contador `totalSyncMs`. A atualização já é agrupada a 400 ms e não faz polling em
repouso. Não foi introduzido cache: dimensões de descendentes, `_draggable.inhibit`,
`_delegate` e menu aberto podem mudar sem as invalidações atualmente disponíveis.
A reprodução demonstra estado obsoleto com um cache simples. Isso permanece um
alvo de otimização que exige invalidação segura, não uma correção simulada por
ocultar diagnósticos ou aumentar arbitrariamente seu atraso.

## Validação, instalação e recuperação

`npm run ci` passou: 274 grupos principais, 19 novos grupos de desempenho, testes
existentes de ciclo de vida, perfis, geometria, indicadores e renderização,
tipos, traduções, shader, contratos de release, pacotes e instalador. A revisão
independente não encontrou novo defeito nos patches. Defaults, schema, editor e
catálogos não foram modificados nesta fase.

A instalação foi feita com backup em
`~/.local/state/adaptive-panel/backups/20261030-094159-kOWi3X` e recarga real.
Os 22 módulos JS instalados coincidem com `dist`. O checkpoint final encontrou
cinco janelas reais/acompanhadas, zero referências obsoletas, 102 sinais, um painel
original e a geometria desejada aplicada. Não havia janelas/globais de QA, timers
de interação ou atualizações pendentes, falhas de invariantes ou novos criticals
no log da sessão. Os efeitos originais estavam restaurados.

As preferências de Adaptive Panel, Modern Overview e grouped-window-list foram
comparadas byte a byte ao snapshot desta fase. A lista de extensões e os valores
nativos de painel também foram restaurados. Nenhuma versão foi publicada.

Duas falhas do instrumental ficam explicitamente qualificadas:

- Uma primeira coleta DRM não aceitava zero sem unidade; ela abortou, restaurou
  a sessão e não entra nas tabelas. O coletor agora aceita bytes/KiB/MiB e possui
  verificação de duplicação dos quatro descritores que representam um só cliente.
- As 24 medições com dois painéis passaram, mas o auxiliar externo de restauração
  deixou GSettings em modo `delay` e omitiu `apply()` ao reativar a extensão. O
  painel temporário e o arquivo de preferências já tinham sido restaurados. A
  extensão foi reativada com uma instância nova, o auxiliar corrigido e a restauração
  integral verificada independentemente. Isso não foi um crash do Cinnamon e não
  é apresentado como execução original do auxiliar inteiramente sem erro.

## Evidências e limites

Fontes congeladas, reproduções, protocolo final, amostras, resumo, logs e hashes
ficam em `.build/performance-audit/`, excluídos dos pacotes por conter dados locais.
Os conjuntos principais são `before-final.json`, `after-final.json`,
`after-two-panels.json`, `rounder-ablation.json`, `profiled-paths.json`, `summary.json`,
`two-panels-recovery.json` e `native-final.json`. A coleta exploratória `before.json`
não é a linha de base final das tabelas.

Reprodução local: `npm run test:performance`; para o benchmark opcional, na sessão
X11 com a extensão ativa e sem interação nativa em andamento:
`/usr/bin/python3 .build/performance-audit/native-benchmark.py --label nova-amostra --seconds 3`.
Ele abre janelas próprias, movimenta o ponteiro e alterna Overview/extensão; os
arquivos privados de evidência não fazem parte do produto publicado.

Não certificados: apresentação física/FPS sustentado, segundo monitor conectado,
escala 2×, Wayland, outros drivers/versões/temas, energia/temperatura, vazamentos
no heap nativo e uso prolongado. Os picos observados e a falta de uma medição de
apresentação impedem usar esta auditoria como garantia de fluidez a 60 FPS ou de
prontidão para publicação sem a etapa de uso real.

## Modern Overview no X11 — 28/11/2026

O Adaptive Panel aplica posição, largura e altura na passagem normal do painel ao
abrir e fechar o Modern Overview. No X11, o trabalho de estilo fica fora do
movimento das miniaturas. Na abertura, uma única atualização de estilo é
agendada 130 ms depois de `shown`, após os primeiros quadros dos controles.
No fechamento, a atualização acontece no caminho existente de `hidden`,
depois da entrega do desktop. Reabrir, fechar ou desativar o Adaptive Panel
cancela a atualização pendente da abertura.

A comparação usou duas instalações do Adaptive Panel 3.5.3, separadas pela
correção acima. Foram quatro rodadas em ordem B/A/A/B, com oito ciclos medidos
por instalação e um aquecimento descartado por rodada. A sessão Cinnamon 6.6.9
estava em X11, com uma tela 1920×1080 a 60 Hz e nove miniaturas reais. A janela
em foco permaneceu maximizada.

| Medida | Abertura, anterior → corrigida | Fechamento, anterior → corrigida |
| --- | ---: | ---: |
| Até o primeiro quadro com movimento, mediana (ms) | 278 → 151 | 192 → 160 |
| FPS durante o movimento | 28,7 → 29,0 | 28,9 → 29,2 |
| Intervalo entre quadros durante o movimento, P95 (ms) | 33,3 → 50,0 | 35,0 → 33,3 |
| Intervalo no encaixe, P95 (ms) | 60,8 → 60,8 | 33,3 → 33,3 |

O FPS e os intervalos usam os timestamps de apresentação do X Present, casados
pelo número do quadro com a pintura da prévia focada. O encaixe mede o intervalo
em torno de `shown` na abertura e da entrega do desktop no fechamento. A
verificação ao vivo encontrou o mesmo retângulo do painel nas duas versões e
confirmou a aplicação da geometria antes do estilo. O perfil salvo foi conferido
ao final. A cadência durante o movimento ficou perto de 30 FPS neste cenário.

`npm test` passou, incluindo a regressão de geometria imediata, estilo adiado e
cancelamento de callbacks antigos. Dados brutos do teste local (arquivo local `.build/performance-audit/modern-overview-x11-2026-11-28.json`)

