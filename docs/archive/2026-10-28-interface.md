# Auditoria — experiência do usuário e interface

Datas: 27–28/10/2026. Base: Cinnamon 6.6.9/X11, GTK 3 e backend
JSONSettingsHandler instalado. Escopo: clareza, organização e dependências,
resposta das alterações, recuperação, teclado, acessibilidade, traduções e
coerência entre o editor e os perfis. Sem publicação ou uso prolongado.

## Problemas confirmados e correções

| ID | Problema | Resultado |
| --- | --- | --- |
| UX-01 | Cada atualização reconstruía “Copiar de” e selecionava a primeira origem, descartando uma escolha ainda válida. | Preservar a origem por ID; usar o primeiro perfil somente quando a origem deixou de ser elegível. |
| UX-02 | Os seletores de painel, preset e cópia e o switch de personalização não tinham relação ATK com os rótulos; o switch também não tinha nome acessível próprio. | Associar cada rótulo ao controle real, inclusive os combos dentro das linhas compostas. As relações LABELLED_BY foram medidas nos três idiomas. |
| UX-03 | A confirmação de reset não definia explicitamente a resposta padrão. | Cancelar passa a ser a resposta padrão; Reset continua exigindo confirmação explícita. É um endurecimento: não se afirma que Enter antes executava reset. |
| UX-04 | Falhas de gravação podiam deixar o switch no valor tentado e aparecer somente como exceção; uma falha ao salvar o perfil após um scalar podia sugerir aplicação bem-sucedida. | Mostrar erro neutro, atualizar o cabeçalho a partir do perfil preservado e bloquear edição de perfil até reabrir. Falhas na construção inicial também permitem abrir a página em recuperação. |
| UX-05 | Perfis inválidos preservavam o último documento bom, mas não avisavam as páginas; o cabeçalho continuava normal e controles ignoravam edições. | Notificar todas as páginas, exibir estado inválido e desabilitar ações/seções de perfil. Importar documento válido recupera esse estado. A seção global de menu permanece independente. |
| UX-06 | Importação/reset/exportação podiam falhar sem mensagem. Arquivos vazios ou só com chaves desconhecidas eram aceitos sem uma configuração reconhecida. | Separar rejeição de validação de erro operacional; rejeitar importações sem valores portáteis reconhecidos e manter importações parciais válidas. Erro de exportação orienta destino gravável e preserva a edição. |
| UX-07 | Título e tooltip do acoplamento citavam só maximização, embora o runtime também atue em tela cheia. | Ajustar os textos e catálogos pt_BR/es. O status diz “Personalização habilitada”, referindo-se à configuração, sem inventar o estado global de execução. |
| UX-08 | Slider/SpinButton com gravação pendente de 300 ms podia escrever no painel recém-selecionado quando o destino tinha o mesmo valor anterior. | Capturar todos os drafts antes de atualizar qualquer controle, cancelar os timers e gravar no perfil de origem antes de trocar. Repropagar bindings do destino mesmo com cache igual. Cancelar timers ao destruir os controles. |

Não se alteraram valores padrão, IDs de configurações, políticas do painel,
cadência nativa de 300 ms, dependências de software ou APIs globais do Cinnamon.
As dependências examinadas de indicadores, hover, raios, comprimento e controles
globais correspondem às respectivas condições do runtime. Os textos de escopo
por painel e global foram mantidos.

## Gravação e recuperação

O backend nativo pode salvar primeiro a chave escalar do editor e depois o
documento canônico de perfis. Se o segundo passo falha, o efeito continua seguindo
o perfil anterior, e a chave auxiliar pode conter o valor tentado. A correção não
promete uma transação única ou rollback de uma gravação já concluída: mostra o
erro e exige reabrir para recarregar os valores canônicos antes de outra edição.
Não há nova tentativa automática de gravação. Configurações globais mantêm seu
escopo; exportação mal-sucedida não impõe esse bloqueio.

O aviso de importação inválida afirma que nenhuma preferência mudou somente na
etapa de parsing/validação, antes de aplicar valores. Falha de commit ou de
atualização após o commit usa mensagem diferente, sem essa promessa. O journal
local de alturas continua fora dos arquivos portáteis.

## Validação

- Três grupos de cabeçalho e nove de feedback exercitam os métodos reais por AST;
  a suíte normal também testa os textos de fullscreen contra a política real.
  Provas anteriores dos problemas originais falham no snapshot congelado.
  O erro de exportação que bloqueava edição foi corrigido na revisão do candidato;
  sua observação anterior está registrada separadamente.
- A prova de timers falha no candidato anterior: dois drafts, opacidade e raio,
  precisavam ser salvos no painel original. A correção passa e preserva o destino,
  incluindo valores anteriores iguais e refresh reentrante.
- A matriz GTK usou cinco páginas em inglês, português e espanhol, arquivos
  temporários, descoberta de painéis controlada e notifier de runtime desativado.
  As 15 combinações couberam na largura nativa de 800 px. Foram verificadas troca
  compartilhada de perfil, perfil ausente/vertical, dependências de comprimento,
  origem de cópia, quatro relações de rótulo e foco dirigido.
- Também passaram: Cancelar padrão e Reset explícito no diálogo nativo; dois
  sliders pendentes antes da troca; falha no segundo commit; reabertura com perfil
  canônico; perfil inválido seguido de importação válida; e recusa na migração
  inicial. O log final dessa matriz não contém critical GTK ou traceback.
- A primeira matriz tinha asserções aprovadas, mas produzia avisos ao manter o
  processo de testes vivo após destruir controles com timers nativos. Ela não é
  usada como prova de ausência de erros. As evidências originais foram mantidas;
  a matriz final foi repetida após os ajustes de timers, com log limpo.
- Os catálogos contêm 183 mensagens atuais, pt_BR/es completos e placeholders
  verificados. Capturas em português/espanhol e de recuperação foram inspecionadas
  visualmente. As relações ATK receberam os rótulos traduzidos.

`npm run ci` passou: 274 grupos da suíte principal, os 12 grupos novos de
cabeçalho/feedback, a regressão de texto/política e as verificações existentes de
renderização Cairo, shader, tipos, configurações, traduções, pacotes e instalador.
A revisão independente final não encontrou novos defeitos nas alterações.

A instalação foi concluída com backup. Os 22 módulos JS, o editor, schema,
compatibilidade XApp e catálogos instalados coincidem com os arquivos validados.
O runtime TypeScript e os defaults do schema permanecem idênticos ao início.
Adaptive Panel e Modern Overview ficaram byte a byte iguais aos snapshots
iniciais. Todos os arquivos de preferências acompanhados também coincidem com
o snapshot da retomada de 28/10; mudanças externas entre os dias foram preservadas.
O checkpoint final encontrou dez janelas reais/acompanhadas, zero referências
obsoletas, 150 sinais, nenhuma janela/global de QA, posse nativa ou job pendente,
e nenhum novo critical no log da sessão desde a retomada.

Os pacotes locais incluem este relatório e passaram na verificação de contratos
e manifests. A evidência particular continua excluída; nenhuma versão foi publicada.

## Limitação confirmada de teclado

Tab/Shift+Tab pode ficar preso na hierarquia instalada de SettingsSection do
XApp/Cinnamon. O comportamento foi reproduzido no editor anterior e no atual,
e em uma página nativa, sem importar Adaptive Panel. Um controle GTK simples
com Entry, ComboBox, Switch e Button avançou pelos mesmos eventos AT-SPI com
keycodes reais. Espaço alternou o switch e atualizou o perfil temporário.

Injeções preliminares por APIs GTK deram resultados diferentes, inclusive no
controle simples, e não são usadas para atribuir o problema à extensão.
Forçar can_focus nos combos não resolveu e prejudicou o controle simples; esse
ajuste foi rejeitado. Não se adicionou override de teclado ou patch global.
A navegação sequencial completa permanece pendente de solução no framework;
o foco dirigido validado não é apresentado como prova de Tab completo.

## Evidências e limites

Fontes/preferências congeladas, logs antes/depois, matriz GTK, capturas,
`gtk-keyboard-summary.json` e verificações finais ficam em `.build/ux-audit/`.
São evidências locais, excluídas dos pacotes; contêm preferências particulares
e não devem ser publicadas.

Leitor de tela manual, Wayland, outras versões/temas e uso prolongado não foram
certificados. Janelas de configurações já abertas precisam ser reabertas para
carregar o editor e as traduções instalados.
