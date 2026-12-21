# Auditoria da fase 4 — estilo, geometria e alinhamento

Data: 25/10/2026. Escopo: indicadores, ícones, hover, fundos, animações, altura,
comprimento e alinhamento; painéis horizontais/verticais, formatos quadrados e
arredondados, mudanças de estado e regressões anteriores. Inclui as correções
confirmadas. Sem publicação ou testes prolongados.

Esta etapa foi antecipada por solicitação do usuário. A etapa 3, de múltiplos
painéis/monitores e workspaces, permanece pendente de validação com o segundo
monitor. A inversão não exige refazer as auditorias de integração e persistência;
os cenários que dependem de topologia física continuam explicitamente pendentes.

Ambiente real: Cinnamon 6.6.9, X11, um monitor, um painel gerenciado, tema Cinnamon
e Modern Overview 0.20.0-alpha.56. O tema Mint-X instalado foi consultado e seus
estilos foram resolvidos em um contexto St isolado, sem trocar o tema da sessão.

## Problemas confirmados e correções

Todos os itens têm uma regressão que falha antes da correção. As provas não
estabelecem a causa dos crashes históricos do Cinnamon.

| ID | Situação e efeito | Correção |
| --- | --- | --- |
| F4-01 | Temas como Mint-X desenham o indicador nativo com `border-image`. Limpar apenas cor de borda/sombra não suprimia a imagem, permitindo indicador nativo e personalizado juntos. | Suprimir também `border-image` enquanto os indicadores personalizados estão ativos; restaurar o estilo nativo na saída. |
| F4-02 | Com indicadores personalizados desligados, ativar apenas arredondamento/hover podia limpar borda/sombra e apagar o indicador nativo. | Preservar bordas, imagens e sombras do tema quando a extensão não controla os indicadores; adaptar somente o fundo/raio correspondente. |
| F4-03 | Um fundo transferido para outro painel reutilizava o listener do painel anterior. A máscara de recorte deixava de acompanhar o tamanho do destino. | Recriar somente o registro do fundo na troca de ID, retirando os sinais anteriores e preservando o conteúdo nativo. |
| F4-04 | Entrar/sair do hover, com animação desligada mas outros efeitos ativos, zerava deslocamentos de um ícone que a extensão nunca animou. | Modificar somente a caixa cuja animação pertence ao registro; ao desativar um efeito próprio, zerar imediatamente seu deslocamento e liberar a autoria. |
| F4-05 | Mudar a borda com hover ativo conservava a animação no eixo antigo. | Tratar mudança de posição como alteração do efeito e recalcular a translação para a nova borda. |
| F4-06 | Em monitor pequeno/escala alta, painéis horizontais podiam consumir toda a altura e deixar um painel vertical abaixo da tela. | Confinar a origem da geometria desejada ao monitor, preservando o cálculo e a restauração nativos. Sem espaço físico, o fallback de 1px fica na tela, mas não se torna legível. |
| F4-07 | CSS externo do painel era descartado na próxima sincronização, alteração de perfil, tema ou desativação. O cache de estilo também era invalidado por mudanças de perfil. | Acompanhar o estilo realmente observado em uma referência fraca, preservar alterações externas literais e aplicar o estilo configurado sobre essa referência. Restaurar o original atualizado, sem acumular CSS. |
| F4-08 | Contêineres arredondados das extremidades também perdiam CSS externo, inclusive ao passar ao controle de um applet. | Usar a mesma captura de autoria para contêineres de borda e atualizar a referência antes da transferência; preservar append, substituição e limpeza do CSS. |
| F4-09 | Se o mesmo ator fosse reutilizado com outra classificação visual, um baseline antigo de applet podia competir com o registro de janela e apagar CSS externo recente. | Retirar o proprietário visual anterior antes de estilizar a nova classificação e liberar sua referência antiga; verificar ida e volta sem dois registros de estilo no mesmo ator. |

O indicador nativo continua sendo do tema quando os personalizados estão
desligados. Imagens opacas do tema podem determinar sua própria pintura nesse
modo; preservá-las evita remover sua indicação de janelas silenciosamente.
A opção de mover o fundo junto do ícone continua independente e desligada por
padrão; não houve alteração de schema, defaults ou preferências nesta etapa.

## Cobertura e evidências

As regressões novas integram o comando normal de testes:

- `tests/test-phase4-geometry.cjs`: quatro bordas, quatro modos de comprimento,
  três alinhamentos, escala 2, origem negativa, dimensões extremas e retorno entre
  normal/full/attached/flutuante.
- `tests/test-phase4-indicators.cjs`: propriedade do indicador nativo/personalizado,
  imagens de borda, sombras e raio/hover independentes.
- `tests/test-phase4-backgrounds.cjs`: troca de painel, autoria da translação,
  reorientação em quatro bordas, raios 0/64, fundo acompanhando ou estacionário e
  reclassificação de atores sem dois proprietários de estilo. O snapshot da árvore
  ignora filhos destruídos durante a própria transferência de autoria.
- `tests/test-extension.js`: preservação do CSS do painel e das bordas em
  sincronização, perfil, tema, transferência e desativação. A regressão de contato
  continua exigindo que o CSS configurado prevaleça e não haja trabalho por frame
  sem mudanças; agora também preserva a referência externa para restauração.

Os testes existentes continuam cobrindo largura do dock no Overview, indicadores
após resets de estilo nativos, ausência de mutações durante alocação/destruição,
clipping dos cantos, ícones/fundos alinhados, formas circulares, DND, ocultação,
edição, reconstrução, retorno pendente da animação e reutilização de atores.

Uma prova com `St.ThemeNode` real reproduziu e corrigiu a imagem nativa dupla do
Mint-X e o apagamento da borda nativa do Cinnamon. Não criou atores no stage nem
alterou configurações/tema da sessão. Uma matriz complementar de indicadores
exercitou 840 combinações e 2.640 alocações: sete estilos, quatro bordas, escalas
1/2, botões estreitos e centros extremos; coordenadas finitas e confinadas, sem
restilização durante alocação. Isso verifica contratos geométricos e CSS, não
substitui inspeção da pintura real.

Snapshots de fontes e preferências, falhas anteriores, logs e provas nativas
ficam em `.build/phase4-audit/`, excluído dos pacotes públicos. Esses arquivos
contêm preferências locais e não devem ser publicados. A base anterior passou
no CI da fase 2 com 271 grupos de runtime.

O CI final `npm run ci` passou: 273 grupos de runtime, as três suítes novas,
geometria/altura/atores/menu, renderização CJS/Cairo, shader, configurações,
traduções, contratos de tipos/loader, empacotamento e instalador. A revisão cruzada
encontrou F4-09 depois do primeiro gate; a correção teve reprodução anterior e um
novo gate completo antes da instalação. Não houve repetição de stress prolongado.

A prova de pintura final passou em oito casos com atores isolados no stage:
quatro bordas, quadrado/arredondado, indicadores personalizados/nativos e fundo
animado ligado/desligado. Usou St.Icon, Cinnamon.GenericContainer, easing e Canvas
reais, além da máscara de produção. Centros e limites ficaram corretos; ícones
moveram 10px na normal da borda; o fundo desligado ficou parado e o ligado
acompanhou. Uma borda azul colocada somente nos atores de teste permaneceu no modo
nativo e desapareceu no personalizado. Não houve aviso/erro novo. Essa borda é
uma referência controlada, não uma reprodução completa de cada tema.

A captura `native-style.png` foi inspecionada. A limpeza removeu a sobreposição,
descarregou os módulos do diretório exclusivo e zerou os sete mapas/sets de
atores/jobs. Os hashes em `native-style.json` correspondem às fontes finais.
Nenhum painel real, protótipo global ou preferência foi alterado por essa prova.

As correções foram instaladas com backup e recarregadas sem reiniciar o Cinnamon.
Os 22 módulos instalados correspondem ao build validado. Uma regressão curta no
painel real executou sete cenários: repouso, movimentação/redimensionamento de
janela própria, Overview, sobreposição Overview/edição, criação/fechamento e
retorno ao repouso. Parâmetros: `--cycles 1 --steps 1 --overview-cycles 1
--blueman-cycles 0 --frame-seconds 0`. Não houve divergência de geometria em pintura,
retenção de janelas de teste, crítico nativo ou aviso/erro novo de Looking Glass.

O probe adicional leu os ThemeNodes dos botões reais com o Overview aberto,
fechado e após liberar a edição: os indicadores personalizados estavam presentes,
sem imagem de borda nativa e com alpha zero nas quatro bordas. Essa leitura após
estabilização não é uma medição de cada frame da pintura dos indicadores.

Todas as janelas/observadores de teste foram retirados e o modo de edição foi
restaurado. As preferências da Adaptive Panel e do Modern Overview permaneceram
byte a byte iguais às do início; altura, ocultação, topologia, lista de extensões,
perfis e diário nativos também ficaram iguais. Ao término, nenhum rebuild ou job
de geometria/ocultação pendente. Evidências: `ci-final.log`, `install.log`,
`native-session.json`, `native-final.json` e `final-verification.json`.

## Limites

- Segundo monitor, hotplug, escalas/resoluções físicas diferentes e transferências
  interativas entre telas ficam para a etapa adiada. Simulações não certificam
  esses cenários físicos nem a pendência fullscreen/Modern Overview da fase 1.
- Wayland, outras versões do Cinnamon e temas/extensões não examinados não estão
  certificados. A matriz de escalas não altera a escala real da sessão.
- Sem logout/reboot, benchmark prolongado de FPS, stress extensivo ou publicação.
  A etapa de desempenho e o uso prolongado permanecem separados.
