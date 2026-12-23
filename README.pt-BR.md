# Adaptive Panel 3.6.1

Adaptive Panel é uma extensão event-driven para Cinnamon com perfis por painel, opacidade, geometria, painel flutuante, cantos arredondados e comportamentos adaptativos, preservando a soberania do Cinnamon durante interações nativas.

## 3.6.1 — Correções e atualizações mais leves

- Um painel novo não começa mais com a aparência de um painel removido. Os valores salvos ficam guardados e voltam quando você religa a personalização.
- Uma notificação aparece quando as configurações salvas não podem ser lidas. O arquivo não é alterado.
- Os botões da Lista de janelas clássica usam a cor do tema quando têm fundo arredondado e indicadores desligados.
- Um dock ajustado ao conteúdo agora encolhe quando um applet do centro diminui.
- Um painel movido durante o modo de edição assume o tamanho certo na hora, sem cobrir o vizinho.
- No Wayland, um dock flutuante volta a se esconder quando o mouse sai pelo vão junto à borda da tela.
- “Abrir gerenciador de Processos” funciona no Linux Mint 27, com o novo monitor do sistema, o Superlight.
- **Mais leve:** num painel real, a atualização mais comum leva cerca de 40% menos tempo.

Detalhes em `CHANGELOG.md` e em `docs/audits/AUDITORIA-CODIGO-3.6.0.md`.

## 3.6.0 — Linux Mint 27 e docks estáveis

- **Linux Mint 27 / Cinnamon 6.8:** validado em Wayland numa máquina real com Cinnamon 6.8.7. O teste cobriu perfis, edição do painel, applets novos, Overview e Expo, gestos do touchpad, ocultação automática e inteligente, janelas maximizadas e em tela cheia, mudanças de posição e altura, persistência e a instalação. O "ajuste ao conteúdo" passou a contar a borda do painel, que o Cinnamon 6.8.5+ desconta do espaço dos applets.
- **Ajustar ao conteúdo agora é estável.** É o modo para montar um painel estilo dock, centralizado e do tamanho dos applets. Ele foi verificado quadro a quadro: o comprimento acompanha applets inseridos, removidos ou que mudam de largura em até 3 quadros, sem o painel sair do lugar, inclusive com ocultação automática e inteligente. Um dock vazio continua visível como um quadrado clicável e, no modo de edição, cresce para receber applets.
- **Mais leve em PCs fracos:** arrastar ou redimensionar uma janela não dispara mais uma sincronização do painel a cada quadro; o painel só é reavaliado quando a janela começa ou deixa de encostar nele. Num i3-7100U, o custo extra da extensão ao arrastar caiu de cerca de 10 para menos de 2 pontos de um núcleo.
- As mensagens do instalador e do diagnóstico não mandam mais reiniciar o Cinnamon, o que no Wayland encerra a sessão.

Detalhes em `CHANGELOG.md` e em `docs/audits/AUDITORIA-MINT-27-WAYLAND-6.8.7.md`.

## Indicadores de janelas

Na aba **Estilo**, cada perfil de painel pode ativar indicadores personalizados para a Lista de janelas e a Lista de janelas agrupadas. O padrão permanece **desativado**, preservando integralmente o tema do Cinnamon. Quando ativado, foco e janela apenas aberta têm estilos, cores e opacidades independentes; a cor pode ser personalizada ou derivada do ícone do aplicativo. Há ainda espessura, comprimento e sete estilos: Bolinhas, Quadrados, Traços, Segmentado, Sólido, Ciliora e Metro. Os estilos funcionam também em painéis verticais e representam até quatro janelas de um grupo.

## Plataformas

- Cinnamon 6.6.x / X11: validado.
- Linux Mint 27 / Cinnamon 6.8.7 / Wayland: estável, validado em máquina real. Suspender e retomar ainda não foi testado.
- Cinnamon 6.6.9 / Wayland: funciona, mas segue experimental, como o próprio Cinnamon classifica essa sessão.
- Linux Mint 27 / Cinnamon 6.8.7 / X11: validado em máquina real. Suspender e retomar ainda não foi testado.
- Cantos das janelas: estável em X11 e Wayland, desligado por padrão. Uma janela arredondada que muda o tempo todo, como um vídeo, pode dobrar o trabalho da placa de vídeo. Janelas paradas, ou escondidas atrás de uma maximizada ou em tela cheia, quase não custam nada.

UUID público: `adaptive-panel@mykesarria`. Licença: GPL-3.0-or-later.
