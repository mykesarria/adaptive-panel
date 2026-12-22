# Adaptive Panel 3.6.1 - instalacao de desenvolvimento

Instale como o usuário da sessão Cinnamon, sem `sudo`:

```bash
bash install-adaptive-panel-v3.6.1.sh
```

Preferências existentes do UUID público são preservadas. A migração do UUID legado continua disponível.

A série 3.6 traz suporte ao Linux Mint 27 / Cinnamon 6.8 e torna estável o modo **Ajustar ao conteúdo** (painéis estilo dock). Se uma instância antiga ainda estiver carregada, saia da sessão e entre de novo; no Wayland, reiniciar o Cinnamon encerra a sessão.

Diagnóstico:

```bash
bash "${XDG_DATA_HOME:-$HOME/.local/share}/cinnamon/extensions/adaptive-panel@mykesarria/diagnose.sh"
```

O arquivo de estado registra o resumo durante o uso. O comando consulta os detalhes atuais diretamente no Cinnamon.

Em painel flutuante com autohide ativo, o relatório continua mostrando `ponte autohide flutuante: paineis=...`.
