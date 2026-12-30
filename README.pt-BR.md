# Adaptive Panel 3.6.1

Dê a cada painel do Cinnamon sua própria aparência e tamanho: transparência que reage às janelas, docks flutuantes, cantos arredondados, bordas, gradientes, indicadores de janelas e mais. Tudo o que você não ativar continua como o Cinnamon e o seu tema definem.

[Read in English](README.md)

![Seis áreas de trabalho com painéis diferentes, claros e escuros: docks flutuantes com barra superior, uma barra flutuante, um dock lateral, um painel lateral e uma barra com gradiente](spices-assets/screenshot.png)

## O que ela faz

- **Opacidade:** escolha a transparência do painel e deixe-o mais sólido quando uma janela encosta nele, quando há uma janela maximizada ou quando a janela em foco encosta nele.
- **Tamanho e posição:** espessura, comprimento, alinhamento e painel flutuante, com um vão até a borda da tela. **Ajustar ao conteúdo** cria um dock centralizado que cresce e encolhe com os applets.
- **Estilo:** cor de fundo ou gradiente, borda, cantos arredondados e sombra.
- **Lista de janelas:** sete estilos de indicador para janelas em foco e abertas, efeitos ao passar o mouse e fundos arredondados nos botões, na Lista de janelas e na Lista de janelas agrupadas.
- **Janelas maximizadas:** o painel pode voltar à borda da tela ou ao comprimento total enquanto houver uma janela maximizada.
- **Ocultação:** funciona com a ocultação automática e a inteligente do Cinnamon, também com o dock flutuante.
- **Cantos das janelas:** arredonde, se quiser, os cantos das janelas dos aplicativos.

![Oito estilos de painel com formas, cores e indicadores de janelas diferentes](docs/images/styles.png)

Cada painel tem seu próprio perfil, em qualquer lado de qualquer monitor. Os cantos das janelas e o atalho no menu do painel valem para toda a área de trabalho.

## Instalar

Abra **Configurações do sistema → Extensões → Download**, procure **Adaptive Panel**, instale e ative na aba **Gerenciamento**.

Na primeira vez, só o painel principal é personalizado, com 75% de opacidade. Ative os outros painéis um a um nas configurações.

Para compilar e instalar a partir deste repositório, veja [docs/INSTALL.md](docs/INSTALL.md) (em inglês).

## Usar

1. Clique com o botão direito numa área vazia do painel e escolha **Personalizar painel**. O botão de engrenagem em **Configurações do sistema → Extensões** abre a mesma janela.
2. Escolha o painel em **Painel selecionado** e ative **Personalização**.
3. Mude o que quiser. As mudanças valem na hora.

**Para ter um dock em dois cliques:** na aba **Estilo**, escolha **Preset visual → Dock flutuante** e clique em **Aplicar preset**.

Bom saber:

- Desligar **Personalização** devolve a aparência do Cinnamon e guarda seus valores para depois.
- **Copiar de** copia as configurações de outro painel.
- **Restaurar este painel** volta aos valores padrão.
- O menu no canto superior direito da janela de configurações exporta e importa suas configurações.

## Compatibilidade

| Sistema | X11 | Wayland |
| --- | --- | --- |
| Cinnamon 6.8 (Linux Mint 27) | Compatível | Compatível |
| Cinnamon 6.6 (Linux Mint 22.3, LMDE 7) | Compatível | Experimental, como no próprio Cinnamon |

**Cantos das janelas** vem desligado. Uma janela arredondada que muda o tempo todo, como um vídeo, pode dobrar o trabalho da placa de vídeo. Janelas paradas, ou escondidas atrás de uma maximizada, quase não custam nada. Alguns aplicativos no Wayland já desenham seus próprios cantos; a extensão só consegue aumentá-los.

## Solução de problemas

- **O painel não mudou:** confira se **Personalização** está ativada para ele e se o painel certo está selecionado.
- **As janelas ficam atrás do painel, ou sobra um vão:** veja **Comportamento → Sobreposição de janelas**.
- **Uma notificação diz que as configurações não puderam ser lidas:** o arquivo está danificado. Os painéis ficam com a aparência do Cinnamon e o arquivo não é alterado. Desative a extensão, renomeie `~/.config/cinnamon/spices/adaptive-panel@mykesarria/adaptive-panel@mykesarria.json` e ative de novo: ela recomeça com os valores padrão. Se você tinha exportado suas configurações, importe-as em seguida.
- **Algo ficou estranho depois de atualizar:** desative e ative a extensão. Se continuar, saia da sessão e entre de novo. No Wayland, reiniciar o Cinnamon encerra a sessão.
- **"Abrir gerenciador de Processos" não aparece no menu do painel:** ele precisa do Superlight ou do GNOME System Monitor.

## Relatar um problema

Abra um relato no lugar onde você obteve a extensão, cite `adaptive-panel@mykesarria` e inclua:

- a distribuição, a versão do Cinnamon (`cinnamon --version`) e se a sessão é X11 ou Wayland;
- o que você fez, o que esperava e o que aconteceu, com uma captura de tela se possível;
- as mensagens da extensão no **Looking Glass** (`Alt+F2`, digite `lg`, aba **Log**);
- a saída deste comando, executado enquanto o problema aparece:

```bash
gdbus call --session --dest org.Cinnamon --object-path /org/Cinnamon/AdaptivePanel --method org.Cinnamon.AdaptivePanel.GetDiagnostics
```

Essa saída lista seus painéis, as configurações da extensão e, com os cantos das janelas ligados, os nomes dos aplicativos abertos. Leia antes de publicar.

Erros, dicas e ideias também são bem-vindos por e-mail: <mykesarria@gmail.com>.

## Contribuir

[CONTRIBUTING.md](CONTRIBUTING.md) explica como compilar, testar e traduzir. [docs/](docs/README.md) lista a documentação técnica. Ambos em inglês.

## Idiomas e licença

Inglês, português do Brasil e espanhol, conforme o idioma do sistema. Licença: GPL-3.0-or-later. Os arquivos JavaScript são gerados a partir de TypeScript; o código-fonte está em <https://github.com/mykesarria/adaptive-panel>.
