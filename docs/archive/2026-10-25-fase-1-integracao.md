# Auditoria da fase 1 — compatibilidade e integração com Cinnamon

Data: 25/10/2026. Escopo: contratos com Cinnamon, controle do painel, sinais,
métodos substituídos, temas/applets/extensões, Overview, Expo, edição, menus,
arrastar itens e ocultação automática. Inclui correção dos problemas confirmados.
Não inclui testes prolongados nem publicação.

Ambiente consultado: Cinnamon 6.6.9, X11, tema Cinnamon, Modern Overview
0.20.0-alpha.56, um monitor e um painel real gerenciado. A extensão declara
suporte à série Cinnamon 6.6. O código nativo instalado foi usado como referência;
as constatações abaixo não são uma certificação de outras versões/sessões.

## Problemas confirmados e correções

Todos os itens abaixo tiveram reprodução automatizada que falha no código
anterior. Gravidade P2: afetam integração, comportamento ou recuperação; estas
reproduções não demonstram, por si só, um crash do Cinnamon.

| ID | Situação e efeito | Correção |
| --- | --- | --- |
| F1-01 | Após usar comprimento por conteúdo, a restauração de `_calcBoxSizes` criava um método próprio permanente. Alterações posteriores no protótipo por outra extensão eram ignoradas. | Preservar se o método original era próprio ou herdado; restaurar por atribuição ou remoção, mantendo a proteção de identidade. |
| F1-02 | Os itens de menu reais não oferecem `is_destroyed()`. Se o mesmo menu fosse limpo, as ações da Adaptive Panel podiam desaparecer sem serem recriadas. | Acompanhar o sinal nativo `destroy` dos itens próprios. Repor as ações na próxima sincronização, sem modificar irmãos durante a destruição nativa. |
| F1-03 | Alterações externas no CSS de Mostrar área de trabalho/Corner Bar eram descartadas no hover, na sincronização ou na restauração. | Atualizar a referência do CSS original no caminho compartilhado, preservando alterações literais, inclusive caracteres de substituição. |
| F1-04 | Ao mover um applet para um painel não gerenciado, seus registros podiam ser descartados sem remover o CSS da extensão. | Restaurar o estilo dos atores sobreviventes antes de liberar os registros, preservar o destino já gerenciado e distinguir atores reutilizáveis de destruídos. |
| F1-05 | Mudança de tema/altura com rebuild pendente imediatamente antes do Overview podia manter o painel em largura total durante toda a visualização. | Permitir o passe específico de apresentação do Overview enquanto o rebuild aguarda; preservar os bloqueios de edição, DND, ponteiro, workspace e topologia. O rebuild executa após a saída. |
| F1-06 | Um job de geometria do ator antigo impedia o ator substituto, com o mesmo ID de painel, de agendar seu reparo. | Cancelar jobs da geração anterior no rebind e exigir a identidade do job antes de modificar os mapas de reparo. |
| F1-07 | Uma exceção após vincular parte das configurações perdia a referência da instância do SDK sem finalizar seus callbacks registrados. | Finalizar a instância parcial antes de descartá-la e permitir uma nova inicialização limpa. |

## Cobertura da revisão

| Área | Verificações |
| --- | --- |
| APIs e métodos substituídos | Contratos locais de Panel, Chrome, PopupMenu e Tooltips; métodos próprios/herdados; cadeias de wrappers de outras extensões; restauração por identidade. |
| Sinais e atores | Unmanaging/destroy/finalization, callbacks atrasados, troca de geração do painel, desligamento e inicialização parcial. |
| Controle do painel | Sobreposição entre Overview/Expo, edição, workspace, topologia, ponteiro pressionado e DND; reconstruções adiadas e preservação de trabalho pendente. |
| Ocultação automática e área útil | Capturas nativas de callbacks, eixo animado da borda, struts/helpers, reconstrução de ícones e espessura nativa. |
| Applets, tema e menus | CSS externo, mudanças de tema, transferência/reutilização de applets, remoção de ações do mesmo menu e sinais nativos dos itens. |
| Geometria | Quatro bordas, ocultação nativa/inteligente, trocas de ator e reparos após a alocação; sem restilizar filhos durante a iteração nativa. |

A revisão de desempenho, persistência completa, estilo completo, UX e múltiplos
monitores/painéis continua pertencendo às próximas etapas. A revisão desta fase
examinou esses pontos apenas onde cruzam contratos e responsabilidades do Cinnamon.

## Evidências e validação

A base anterior passou em `npm test` com 261 grupos de runtime. Evidências locais
antes/depois e o inventário da sessão ficam em `.build/phase1-audit/`, excluído dos
pacotes públicos. O inventário contém configurações locais e não deve ser publicado.

Os testes focados cobrem contratos nativos difíceis de reproduzir por uso repetido:
API de menu sem `is_destroyed`, método herdado alterado por terceiros, limpeza do
mesmo menu, CSS externo, transferências de applet, rebuild na entrada do Overview,
job de ator aposentado e falha parcial de vínculo do SDK. Isso não substitui a
validação na sessão real nem comprova ausência de todos os defeitos possíveis.

A versão final passou em `npm run ci`: 265 grupos de runtime, suítes focadas de
geometria/altura/atores/applets/menu, renderização Cairo, shader, configurações,
traduções, contratos de tipos/loader, pacotes e instalador. A nova suíte de menu
está incluída no comando normal de testes. Os testes antigos de transferência
entre estilo de borda e estilo do applet também permaneceram ativos, com uma
separação explícita entre CSS realmente gerado pela extensão e CSS de terceiros.

As correções foram instaladas com backup e recarregadas sem reiniciar o Cinnamon.
Os 22 módulos JavaScript instalados correspondem ao build validado. A instalação
também incorpora a proteção de geração do callback de altura que anteriormente
estava corrigida no código local, mas ainda não instalada.

A checagem nativa curta executou repouso, movimentação/redimensionamento de uma
janela própria, Overview, sobreposição Overview/edição, dois ciclos adicionais de
criação/fechamento e retorno ao repouso. Houve zero divergências de geometria em
pintura, zero referências retidas às janelas fechadas e nenhum crítico nativo ou
aviso/erro novo de Looking Glass durante a execução.

Uma checagem complementar removeu somente uma ação de menu pertencente à Adaptive
Panel, confirmou sua recuperação preservando os itens nativos, abriu/fechou o
menu e entrou/saiu do Expo. A propriedade `shell:expo` foi adquirida e liberada;
os delegates nativos das três zonas ficaram intactos. A contagem de sinais foi
90 antes e depois, sem jobs de geometria/ocultação pendentes no encerramento.

Os observadores e janelas temporários foram removidos, o modo de edição foi
restaurado e os arquivos de preferências da Adaptive Panel e Modern Overview
permaneceram byte a byte iguais aos do início. Evidências: `ci-final.log`,
`native-session.json`, `native-contracts.json` e `final-verification.json` em
`.build/phase1-audit/`. Não foram executados ciclos de Blueman, medições prolongadas
de FPS nem stress extensivo; pertencem às etapas posteriores.

## Pendências explícitas

- A interação já registrada entre fullscreen, dois monitores e Modern Overview
  permanece sem resolução. A evidência anterior mostra geometria correta e
  `skip_paint` do Chrome, mas não prova que a Adaptive Panel seja independente
  do problema. A sessão atual tem um monitor e não permite reconfirmá-lo.
- Wayland, outras versões do Cinnamon, hotplug físico e temas/extensões diferentes
  dos aqui identificados não foram certificados nesta etapa.
- As transferências de applets e os conflitos de métodos foram exercitados com
  regressões controladas baseadas no contrato nativo. Não houve arraste interativo
  de applets nem alteração física da topologia na sessão do usuário.
- A validação nativa manteve o tema atual; mudanças de tema e modos de ocultação
  alternativos foram cobertos pelas regressões automatizadas.
- Nenhum teste de longa duração ou publicação faz parte desta entrega.
