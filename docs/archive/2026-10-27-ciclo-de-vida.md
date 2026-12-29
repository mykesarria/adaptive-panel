# Auditoria adicional — estabilidade e ciclo de vida

Datas: 26–27/10/2026. Escopo: abrir/fechar aplicativos, especialmente Blueman;
ativar/desativar/recarregar; bloqueio/desbloqueio; caminhos de suspensão/retomada;
callbacks atrasados, atores destruídos e retenção de sinais, timers ou efeitos.
Inclui correções e endurecimentos confirmados, sem publicação ou stress prolongado.

Base: Cinnamon 6.6.9, X11, duas telas, Adaptive Panel 3.5.3 e Modern Overview.
O ambiente efetivamente testado é registrado no inventário local. As cinco
suítes novas integram o teste normal; não há nova dependência ou opção de usuário.

## Constatações e correções

| ID | Situação | Correção |
| --- | --- | --- |
| LC-01 | Idles/timers antigos retidos podiam zerar o ID atual, consumir trabalho ou liberar a posse de um agendamento substituto. | Conferir a identidade da fonte antes de alterar estado; conteúdo também revalida após refresh reentrante. Preservar o job novo e impedir repetição do antigo. |
| LC-02 | Após clear/rewatch da mesma Meta.Window viva, callbacks de uma inscrição anterior podiam atuar sobre a nova e desconectar seu grupo. | Comparar o grupo atual da inscrição; manter IDs de grupo monotônicos dentro do tracker, sem reutilizá-los em clear. |
| LC-03 | `DiagnosticsWriter.remove()` é terminal, mas a reativação direta da mesma instância do controlador reutilizava esse writer; o diagnóstico deixava de ser agendado. | Criar o writer em cada ativação efetiva, mantendo enable duplicado idempotente. O load normal do Cinnamon já cria controlador novo; essa distinção é preservada nos testes. |
| LC-04 | Uma nova chamada de remove no writer aposentado podia excluir o arquivo gravado pelo sucessor. | Remoção idempotente e exclusão condicionada à lane ainda registrada para aquele caminho. |
| LC-05 | Falha síncrona em `delete_async` podia reter a lane compartilhada e o writer, ou deixar o sucessor bloqueado. | Liberar/transferir a lane correta no tratamento da falha, respeitando sua identidade. A exclusão continua sendo best effort. |
| LC-06 | Um callback global de janela/workspace retido podia registrar recursos depois de desativar o controlador. | Verificar enable antes de registrar janelas; queue já tinha sua própria proteção. |
| LC-07 | Callbacks retidos de Canvas, ícone ou destroy podiam ler atores aposentados, alocar marcadores da geração nova ou remover seu registro. | Exigir identidade e vida útil do registro em draw/update/follow/destroy; o Corner Bar e o fundo de aplicativos não podem operar sobre o sucessor. |

As provas de callbacks retidos são adversariais: capturam a função, aposentam ou
substituem o registro e a invocam depois. Demonstram a proteção da geração, mas
não demonstram que GLib/GObject normalmente entregam uma fonte já removida ou
um sinal desconectado. Não são, por si só, a reprodução ou a causa dos crashes
históricos do Cinnamon/Blueman. Os casos de writer terminal, remove repetido e
falha síncrona de exclusão também têm reproduções determinísticas de API.

Suítes novas: `test-lifecycle-callbacks.cjs` (11 grupos),
`test-lifecycle-windows.cjs` (dois), `test-lifecycle-panels.cjs` (cinco),
`test-lifecycle-style.cjs` (cinco) e `test-lifecycle-controller.cjs` (dois).
Todas têm prova anterior que falha. As fixtures dos testes de renderização
continuam exercitando os callbacks de produção, incluindo a nova identidade,
e verificam que um callback aposentado não toca o Cairo.

WindowRounder foi revisado e sua suíte existente exerceu 100 ciclos com limpeza
de efeitos/sinais/timers. Nenhum novo defeito específico foi confirmado nesse
módulo; ele não foi alterado. Também não se adicionou um novo gerenciador de
sessão sem uma falha específica que o justificasse.

## Bloqueio e suspensão

A implementação instalada do protetor expõe `Lock`, `GetActive`, `ActiveChanged`
e `SetActive(false)`. Esse último chama `manager.unlock()`, que desativa o stage
e libera os grabs. O teste usa essa API oficial, sem mudar senha, grupos ou
configurações de segurança, com liberação em finally e recuperação preparada.

Um pedido `Lock` pode ativar somente o protetor quando a configuração/conta não
permite autenticação (lock-disabled, nopasswdlogin, sessão live/guest). Como o
usuário relatou sessão sem senha, a prova é qualificada pelo estado efetivamente
observado; não é uma certificação do mecanismo de autenticação.

`login1.CanSuspend` retornou `yes`, mas `/dev/rtc0` é restrito a root e a conta não
tem permissão administrativa para programar o RTC. Sem um despertar automático
preparável e sem acompanhamento físico para acordar a máquina, a suspensão real
fica pendente. Não se altera a política do sistema nem se suspende contando com
uma retomada não validada. O código mantém os caminhos normais de topologia,
alocação e reaquisição de atores; suspensão física não pode ser certificada por
simplesmente injetar eventos em uma fixture.

## Validação e evidências

Snapshots de fontes/preferências, inventário, offset do log da sessão e provas
antes/depois ficam em `.build/lifecycle-audit/`, excluído dos pacotes públicos.
Esses arquivos contêm configurações locais e não devem ser publicados.

- `npm run ci` passou: 273 grupos da suíte principal, os 25 grupos novos e as
  verificações existentes de renderização Cairo, shader, configurações,
  traduções, contratos de tipos, empacotamento e instalação. Uma revisão
  independente reexecutou as cinco suítes novas, sem novos achados.
- O teste real de sessão completou oito aberturas/fechamentos do Blueman,
  três ciclos de janelas GTK, movimento/redimensionamento e transição de
  Overview/edição. Não houve crash observado, erro crítico nativo ou divergência
  de geometria nos paints monitorados. As oito amostras entre ciclos Blueman
  ficaram iguais: 13 janelas reais/acompanhadas, zero referências obsoletas,
  180 sinais, um painel e três zonas observadas, seis indicadores e seis fundos,
  sem reconciliação de autohide/geometria pendente. As duas janelas auxiliares
  desse teste foram removidas ao final.
- Sete ciclos reais do controlador passaram: três disable/enable na mesma
  instância, dois desligamentos/ativações pelo loader e duas chamadas ReloadXlet.
  Os controladores aposentados ficaram sem sinais, janelas, estados de painel,
  jobs, registros visuais ou rounder. O writer novo voltou a gravar o diagnóstico
  a cada ativação; enable duplicado permaneceu idempotente. A lista de extensões
  foi restaurada e os objetos temporários do teste foram removidos.
- O ciclo automático `Lock` → `SetActive(false)` em 27/10 observou os dois eventos
  ActiveChanged, terminou com o protetor inativo e preservou a geometria do
  painel no perfil full então configurado. Antes/depois: seis janelas reais e
  acompanhadas, 110 sinais, zero referências obsoletas e nenhuma posse nativa
  ou job pendente. As duas janelas transitórias do protetor deixaram de ser
  acompanhadas após sua saída. Não foi testada autenticação.
- A instalação tem backup da versão anterior. Os 22 módulos instalados e o
  editor correspondem à compilação validada. As preferências do Adaptive Panel
  e do Modern Overview continuam byte a byte iguais aos snapshots; altura,
  autohide, lista de painéis/extensões, perfis e journal nativo também coincidem.
  O checkpoint final não encontrou janelas/globais de QA, trabalho de atualização
  pendente ou novos avisos/erros no Looking Glass.
- A sessão de 27/10 é uma sessão nova. A conferência leu tanto o trecho preservado
  de `.xsession-errors.old` desde o offset inicial quanto o log atual. O único
  critical encontrado nesses trechos é de `csd-print-notifications`, no
  encerramento de 26/10; ele permanece na evidência bruta e é separado
  explicitamente dos resultados do Cinnamon/extensão. Não se afirma continuidade
  da mesma sessão entre os dois dias.

Resultados brutos: `ci-final.log`, `blueman-native.json`,
`controller-native.json`, `lock-native.json`, `native-final.json` e
`resources-final.json`, sob o diretório local de evidências. Os pacotes locais
foram regenerados com este relatório; nenhuma versão foi publicada.

## Limites

- A ausência de crash em ciclos curtos não garante ausência de falhas no uso
  prolongado, em outras versões/sessões ou com outras combinações de extensões.
- A suspensão/retomada física e o uso prolongado permanecem pendentes.
- As duas limitações nativas da fase 3 (fullscreen/Overview e interrupção da
  animação de workspace sem conclusão) continuam documentadas separadamente.
