# Auditoria da fase 3 — múltiplos painéis, monitores e workspaces

Data: 26/10/2026. Esta etapa foi retomada após a fase 4, agora com duas telas.
Escopo: isolamento de perfis e estados, criação/remoção, posição, monitor
principal, resolução/escala, workspaces e atores reutilizados. Inclui correções
confirmadas, sem publicação ou testes prolongados.

Ambiente consultado: Cinnamon 6.6.9, X11, HDMI-1 principal à esquerda e eDP-1 à
direita, ambas 1920×1080, escala 1, quatro workspaces. Um painel inicial no
monitor lógico 0. Modern Overview 0.20.0-alpha.56 habilitado. O Muffin expõe
`DisplayConfig` com backend XRandR, layout físico e escala global obrigatória.

## Problemas confirmados e correções

| ID | Situação e efeito | Correção |
| --- | --- | --- |
| F3-01 | No mesmo passe global, mudar a altura nativa de um segundo painel fazia o Cinnamon realocar todos. O guard global `isSyncing` deixava o painel anterior voltar à largura nativa, apesar de seu diagnóstico ainda conter a largura personalizada. | Permitir que o wrapper puro de argumentos preserve o retângulo desejado de um painel já sincronizado durante o passe global. Permanecem as proteções por ator, geração, monitor, posição, edição, DND, modo full e reparo. O observador e a rotina que efetivamente escreve reparos continuam bloqueados durante sincronização. |
| F3-02 | Um filho transitório maximizado/fullscreen no monitor 1 continuava adaptando seu painel após minimizar o pai no monitor 0. O filho não tem necessariamente `minimized=true`, embora o Muffin o considere logicamente invisível. | Consultar a cadeia de pais transitórios, incluindo ancestrais minimizados/finalizados e ciclos; manter independência da ocultação de pintura usada pelo Overview. |
| F3-03 | Ao mover um painel para outro seletor de borda/monitor, a cor nativa em cache continuava sendo a anterior. | Recapturar a cor com `St.ThemeNode.new` e o CSS original atualizado, sem restilizar o ator nem aposentar o hover. A criação/reutilização de ator também evita amostrar a cor inline da própria extensão. |
| F3-04 | O editor interpretava índices Xinerama como lógicos e marcava entradas configuradas de monitores desconectados como painéis presentes. | Usar `org.Cinnamon.GetMonitors` para converter os índices e reconhecer ausência física. Leitura limitada a 250ms com fallback quando indisponível; atualizar pela mudança física pública de `Muffin.DisplayConfig`, evitando o sinal genérico de workareas. |
| F3-05 | Na migração legada, um ID menor configurado em uma tela ausente recebia a seleção principal, deixando o painel realmente presente sem a migração esperada. | Migrar/habilitar somente novos perfis presentes e priorizar um painel presente para uma seleção inválida. Preservar ativação, valores e metadados já salvos dos perfis existentes. |

As regressões novas são `test-phase3-profiles.cjs` (três grupos),
`test-phase3-topology.cjs` (dois), `test-phase3-workspaces.cjs` (três) e
`test-phase3-profiles.py` (quatro). A regressão do guard geométrico também cobre
a preservação durante o passe global, atualização do próprio retângulo e retorno
nativo. As provas anteriores falham nos fontes anteriores; os resultados locais
ficam em `.build/phase3-audit/`, excluído dos pacotes.

## Autoridade e isolamento

- O Cinnamon controla quais painéis existem, posição e conversão de monitores.
  Os perfis continuam identificados pelo ID de painel, com estilo/ativação
  independentes. Um monitor principal diferente não muda a identidade do perfil.
- Perfis ausentes permanecem salvos. O Cinnamon reutiliza o menor ID disponível
  ao criar um painel; esse ID continua herdando seu perfil salvo. A extensão não
  apaga nem desativa silenciosamente esses valores para adivinhar uma nova
  identidade. Esse é um contrato por ID, não por identidade física do monitor.
  **Alterado na 3.6.1:** quando o Cinnamon remove um painel, a ativação do
  perfil é desligada e os valores continuam salvos. Ver AUD-01 em
  `AUDITORIA-CODIGO-3.6.0.md`.
- A descoberta no editor informa presença física; o runtime mantém os metadados
  canônicos e aplica somente aos atores existentes. Falha da API pública mantém
  o fallback anterior, sem inventar um índice lógico confiável para novos perfis.
- Cinco páginas do editor compartilham um bridge e uma assinatura física de
  monitores. O bridge acompanha o prazo do handler no processo Cinnamon Settings.
- Mudanças de janela invalidam os monitores pertinentes; minimizar um pai também
  chega pelo sinal global nativo de minimização. Sticky, workspaces e reservas
  continuam com regressões de isolamento e conclusão normal/reentrante.

## Evidências nativas e validação

A prova somente de leitura do editor confirmou o mapeamento real `[0,1]` e o
painel inicial no monitor lógico 0, inscrevendo/removendo uma assinatura temporária.
O St real confirmou mudança de cor bottom30 → top12 e respeito ao CSS externo,
com zero escritas, sem stage ou mudança do tema global (`theme-node-native.json`).

Uma reprodução com duas janelas GTK próprias confirmou o transiente: antes da
correção, minimizar o pai deixava `child.minimized=false`,
`child.showing_on_its_workspace()=false` e a política do monitor 1 maximizada.
O teste restaura workspace/foco e destrói somente suas próprias janelas.

O gate final `npm run ci` passou: 273 grupos de runtime, oito novos grupos
JavaScript focados e quatro Python, guard geométrico, renderização CJS/Cairo,
shader, configurações, traduções, tipos/loader, pacotes e instalador. As correções
foram instaladas com backup e recarregadas sem reiniciar o Cinnamon; os 22 módulos
e o editor instalados correspondem ao build validado.

A reprodução GTK do transiente confirmou a correção: filho no monitor 1
maximizado, pai no 0; a política do monitor 1 passou de maximizada para normal ao
minimizar o pai e voltou ao restaurá-lo. O filho continuou com `minimized=false`,
confirmando que era necessário verificar a visibilidade lógica dos ancestrais.

A matriz no desktop passou em 13 etapas com três painéis nativos e perfis
distintos. Incluiu alturas/comprimentos diferentes, captura imediatamente após
o passe global de altura, transferência de um ator de applet próprio entre dois
painéis, movimento do painel original pelas quatro bordas e duas telas,
remoção/retorno e reutilização de ID sem perder o perfil. Nenhum applet do usuário
foi transferido pelo teste.

Quatro alterações de display usaram a API pública do Muffin com verificação
prévia e aplicação temporária, restaurando a configuração entre elas:

- eDP como principal, depois retorno ao HDMI;
- HDMI em 1280×720, com reposicionamento do eDP;
- escala global 2 em ambas as telas, depois retorno a 1;
- desativação lógica do eDP e sua reativação, preservando o perfil ausente e
  retirando/recriando somente o estado do ator correspondente.

Geometria real/desejada, limites, mapeamento lógico/Xinerama, IDs e ausência de
jobs/posse pendentes passaram em cada configuração. Arquivos persistentes de
monitores e `scaling-factor` ficaram iguais; janelas normais não precisaram ser
reposicionadas na restauração observada. Watchdogs separados foram preparados
para recuperar a configuração em caso de interrupção, mas não precisaram agir.

A matriz normal de workspaces passou em sete etapas, aguardando a conclusão de
cada transição: janela maximizada no secundário, ausência em outro workspace,
sticky, retorno, transferência de workspace e movimento para o outro monitor.
O helper de reserva do painel secundário manteve a mesma identidade, com uma
única entrada registrada. Um botão de janela nativo foi reutilizado na troca de
monitor sem duplicação do registro de estilo; outras trocas recriaram os botões,
o que é permitido pelo Cinnamon.

Ao final, painéis/atores/janelas de teste e observadores foram removidos. O painel
original, monitor principal, resolução, escala, workspace e valores nativos foram
restaurados. Os arquivos da Adaptive Panel e Modern Overview ficaram byte a byte
iguais aos do início. Não restou rebuild, job de geometria/ocultação ou posse de
workspace. Havia 11 janelas reais e 11 registros de janela, zero registros
obsoletos e zero janelas dos testes. O aumento de sinais de 90 para 160 acompanha
as sete janelas adicionais da sessão, não um acúmulo de atores de teste.

Quatro avisos do Control Center sobre `WifiNetworkNotFound` apareceram durante o
intervalo amplo da auditoria. Foram preservados nos logs e classificados como
externos; não houve novo aviso/erro relevante da extensão. A primeira checagem
genérica falhou por incluir esses avisos; a verificação final os separa
explicitamente, sem apagar os registros brutos.

Evidências: `ci-final.log`, `topology-native.json`, `display-native.json`,
`workspace-native.json`, `transient-native-before.json`, `transient-native.json`,
`resource-final.json`, `native-final.json` e `final-verification.json`.

## Interação fullscreen/Overview confirmada separadamente

O problema pendente da fase 1 foi reproduzido com a segunda tela: fullscreen no
monitor 0 e o modal do Modern Overview no monitor 1 deixam o painel do monitor 0
com `Main.uiGroup.get_skip_paint(actor)=true`, mesmo com retângulo correto.
Ocorreu também em um ciclo iniciado com a Adaptive Panel desativada. A extensão
foi reativada e o workspace/foco originais foram restaurados ao terminar.

O código instalado do Chrome em `/usr/share/cinnamon/js/ui/layout.js`,
`_updateVisibility`, trata `stage_input_mode=FULLSCREEN` antes de `_inOverview`;
com duas telas, a comparação com o monitor do modal mantém essa supressão de
pintura. A reprodução distingue essa interação da perda de geometria da extensão.
Não foi aplicado um override global para forçar a pintura ou modificar a política
de fullscreen do Cinnamon. Essa incompatibilidade permanece em aberto para um
ajuste coordenado no Cinnamon/Overview; os arquivos do sistema e a outra extensão
não foram alterados.

Evidências: `fullscreen-native.json`, `fullscreen-native-without.json` e seus logs.
Não demonstram a causa dos crashes históricos com Blueman.

## Interrupção nativa da animação de workspace

Mover e maximizar a janela de teste no mesmo comando que ativa outro workspace
interrompeu a animação do Cinnamon. O sinal `switch-workspace` chegou, mas o de
conclusão não; a extensão permaneceu respeitando a posse nativa. A comparação
controlada repetiu a ausência de conclusão com a Adaptive Panel desligada.
Em ambos os casos, o ator reteve `origX/origY` da animação, sem transições X/Y
ativas. A execução foi recuperada restaurando a sessão, sem liberar a posse por
um timeout arbitrário ou alterar o gerenciador de janelas.

O código instalado em `/usr/share/cinnamon/js/ui/windowManager.js`,
`_switchWorkspace`, usa callbacks `onComplete` para concluir o conjunto de
atores. A prova identifica uma limitação na interrupção nativa, distinta de uma
falha normal de troca de workspace. A matriz sequenciada passou; a sequência
interrompida continua pendente para correção coordenada no Cinnamon. Evidência:
`workspace-animation-native.json`, com a extensão ligada e desligada, e
`workspace-native-interrupted-animation.json`.

## Limites

- A sessão é X11/Cinnamon 6.6.9. Wayland, outros compositores/versões e outros
  temas/extensões não estão certificados.
- Mudanças eletrônicas de configuração não equivalem a retirar fisicamente o
  cabo, falha de GPU ou suspensão/retomada do sistema.
- A topologia física examinada foi estendida e sem rotação/espelhamento. O backend
  exige escala global e anunciou apenas fatores inteiros para os modos atuais;
  escala fracionária e fatores diferentes por tela não foram certificados.
- Sem logout/reboot, benchmark prolongado de FPS, stress extensivo ou publicação.
  Desempenho e UX completa continuam nas etapas próprias.
