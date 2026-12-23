# Adaptive Panel — Roadmap para publicação

Data de referência: 2026-09-18  
Baseline atual: **3.6.1**

Este documento registra decisões fechadas e pendências que orientam o desenvolvimento até a primeira versão pública estável.

## Decisões fechadas

### Identidade pública / UUID — CONCLUÍDA NA 3.0.0

- Repositório/autoria pública: https://github.com/mykesarria
- Repositório do projeto: https://github.com/mykesarria/adaptive-panel
- UUID público definitivo: `adaptive-panel@mykesarria`
- Nome público: **Adaptive Panel**
- O UUID de desenvolvimento `adaptive-panel-transparency@local` é legado.
- O instalador migra automaticamente as preferências legadas quando o namespace público ainda não possui configuração.
- O UUID público é também o domínio gettext e será a identidade usada no Cinnamon Spices.

### Licença — CONCLUÍDA NA 3.1.0

- Licença: **GPL-3.0-or-later**.
- `LICENSE` contém o texto integral da GPLv3.
- `package.json` declara `GPL-3.0-or-later`.
- Código-fonte e JavaScript runtime gerado carregam identificadores SPDX.
- O runtime distribuído inclui o arquivo `LICENSE`.

### Internacionalização / gettext — INFRAESTRUTURA CONCLUÍDA NA 3.1.0; LOCALE AUTOMÁTICO TESTADO NA 3.2.0

- Idioma-fonte/padrão: **English (US)**.
- Domínio: `adaptive-panel@mykesarria`.
- Catálogo-base: `po/adaptive-panel@mykesarria.pot`.
- Idiomas mantidos inicialmente:
  - English (US) — fonte/fallback;
  - Português do Brasil — `pt_BR.po`;
  - Espanhol — `es.po`.
- Estado atual: **108 mensagens-fonte**, com `pt_BR` e `es` completos.
- Cobertura atual: metadata de exibição, schema, página Python/XApp e entradas do menu nativo da extensão.
- O build verifica catálogos e gera `.mo` com ferramenta Python própria, sem exigir `msgfmt` do usuário final.
- Novas strings visíveis ao usuário devem nascer em inglês e passar pelo gettext.
- Não existe seletor manual de idioma: GNU gettext segue automaticamente o locale da sessão/sistema.
- A 3.2.0 testa `pt_BR`, `es_ES`, fallback em locale sem catálogo e precedência de `LANGUAGE` sobre `LC_ALL`.
- Idiomas adicionais podem ser incluídos sem alterar a arquitetura; francês e alemão continuam candidatos naturais.

### Versionamento

- O projeto segue **Semantic Versioning 2.0.0**.
- `MAJOR`: quebra de contrato público/compatibilidade.
- `MINOR`: recurso compatível ou melhoria interna substancial.
- `PATCH`: correção compatível.
- Uma release publicada nunca deve ser alterada; qualquer mudança gera nova versão.

## Pendências obrigatórias antes da primeira release pública

### 1. UUID público e migração — CONCLUÍDA

Concluído na 3.0.0:

- runtime/build/diagnóstico usam `adaptive-panel@mykesarria`;
- instalador migra settings `@local` por cópia byte-idêntica sem sobrescrever settings públicos;
- extensão antiga é arquivada para evitar carregamento duplicado;
- estado `enabled-extensions` é migrado best-effort.

### 2. GPL-3.0-or-later — CONCLUÍDA

Concluído na 3.1.0:

- `LICENSE`;
- package metadata;
- SPDX em fontes e runtime gerado;
- licença incluída nos artefatos.

### 3. Gettext en_US + pt_BR + es — CONCLUÍDO PARA A UI CINNAMON

Concluído na 3.1.0:

- inglês como msgid/fallback;
- `.pot`, `pt_BR.po`, `es.po` e `LINGUAS`;
- runtime CJS via `src/i18n.ts`;
- página Python/XApp via Python gettext;
- schema traduzido apenas na camada de apresentação;
- 108 mensagens mantidas completas;
- geração de `.mo` sem dependência externa;
- testes que falham para traduções mantidas ausentes/vazias.

Pendência futura não bloqueante para a infraestrutura principal:

- decidir se o instalador offline e o relatório textual de diagnóstico também serão localizados ou permanecerão ferramentas técnicas em inglês/português fora da UI Cinnamon.

### 4. Hardening da dependência `gnome-system-monitor` — CONCLUÍDO NA 3.2.0

Concluído na 3.2.0:

- disponibilidade detectada via `GLib.find_program_in_path`;
- executável ausente -> entrada não é criada;
- nenhum spawn é tentado quando a dependência está ausente;
- preferência global é preservada e não é reescrita pela disponibilidade;
- disponibilidade pode ser reconciliada no próximo sincronismo do menu;
- diagnóstico informa se `gnome-system-monitor` está disponível.

Pendência de validação externa: confirmar o mesmo comportamento em uma distribuição Cinnamon não-Mint.

### 5. Validação X11 / Wayland — ESTÁVEL NO CINNAMON 6.8, EXPERIMENTAL NO 6.6

**Atualização de 22 de dezembro de 2026:** o Linux Mint 27 declara o Wayland [totalmente suportado](https://www.linuxmint.com/rel_adrien_whatsnew.php) e a sessão perdeu o rótulo "(Experimental)". Pela decisão abaixo, o Adaptive Panel passa a tratar o Wayland como estável no Cinnamon 6.8. No 6.6 ele segue experimental. Os testes estão em `docs/audits/AUDITORIA-CANTOS-E-WAYLAND-3.6.1.md`; das pendências listadas abaixo, faltam suspender e retomar, e a matriz de distribuições.

**Decisão de projeto:** o Adaptive Panel suporta Wayland em caráter experimental enquanto o próprio Cinnamon/Muffin mantiver a plataforma nesse estágio. O projeto não declarará Wayland estável antes do upstream.

Validação real já realizada em Cinnamon 6.6.9 / Wayland:

- core carregou normalmente e todas as personalizações de painel testadas funcionaram como no X11;
- edição do painel, geometria, opacidade, painel flutuante, estilo e perfis funcionaram visualmente;
- troca de tema não removeu o efeito configurado;
- diagnóstico reportou `integridade dos paineis: OK`, sem dirty state pendente e runtime event-driven;
- Window Corners foi validado com `Meta.WindowActor + Cinnamon.GLSLEffect (wayland)`, `attachedEffects > 0` e `error: None`;
- alteração do raio funcionou visualmente em Wayland;
- erros `St.Bin disposed` observados no teste anterior ocorreram antes do carregamento da extensão e ficaram no caminho nativo do Cinnamon;
- avisos/criticals do Muffin sem stack do Adaptive Panel não são atribuídos à extensão sem evidência adicional.

Pendências antes de elevar a classificação:

- soak test prolongado;
- hotplug de monitores;
- suspend/resume;
- mais aplicações Wayland nativas e XWayland;
- outras versões do Cinnamon/Muffin;
- matriz multi-distro.

Referências de direção upstream acompanhadas:

- https://diolinux.com.br/noticias/linux-mint-compativel-com-wayland.html
- https://www.heise.de/en/news/Linux-Mint-23-brings-full-support-for-Wayland-11359715.html

### 6. Cantos das janelas — ESTÁVEL DESDE A 3.6.1

**Atualização de 22 de dezembro de 2026:** promovido a estável, ainda desligado por padrão. Os pontos abaixo registram a decisão anterior.

- Permanecer desligado por padrão.
- Continuar isolado do core.
- Backend compositor habilitado em X11 e Wayland.
- Teste real Wayland confirmou aplicação do efeito, mudança de raio e persistência visual após troca de tema.
- Aplicativos Wayland podem já fornecer cantos transparentes via CSD; o efeito pode aumentar o recorte, mas não reconstruir pixels ausentes para reduzir abaixo do raio já desenhado pelo cliente.
- Permanecer classificado como experimental até completar soak/matriz e até que a plataforma Wayland do Cinnamon/Muffin amadureça upstream.
- Decidir antes da stable pública se o recurso permanece no pacote inicial; no estado atual ele pode permanecer desde que continue opt-in e claramente marcado como experimental.

### 7. Feature freeze e estabilização

- Evitar novas funcionalidades grandes durante a fase de publicação.
- Priorizar bugs, compatibilidade, regressões e UX necessária à release.
- Executar soak tests em sessões reais longas.
- Observar especialmente:
  - vazamentos de sinais/referências;
  - objetos `St.*` destruídos;
  - DND/edit mode;
  - Overview/Expo;
  - Show Desktop;
  - horizontal/vertical;
  - adicionar/remover/mover painéis;
  - multi-monitor/hotplug;
  - fullscreen/maximização;
  - suspend/resume;
  - enable/disable repetidos;
  - struts/workarea órfãos;
  - duplicação de menu.

### 8. Matriz de compatibilidade Cinnamon

- Não ampliar `cinnamon-version` sem teste real.
- Baseline confirmada: Cinnamon 6.6.x.
- Definir versões adicionais suportadas somente depois de validar cada uma.

### 9. Compatibilidade entre distribuições

Testar pelo menos:

- Linux Mint Cinnamon;
- LMDE Cinnamon;
- uma distribuição Cinnamon não-Mint.

Validar XApp, disponibilidade de utilitários externos, temas, applets nativos e caminhos assumidos.

### 10. Empacotamento Cinnamon Spices — TARGET CONCLUÍDO NA 3.4.0; VALIDAÇÃO UPSTREAM FINAL PENDENTE

Concluído na 3.4.0:

- target separado do pacote GitHub/offline;
- arvore `release/spices/adaptive-panel@mykesarria/`;
- `info.json` com `author: mykesarria`;
- `screenshot.png`, `README.md`, `CHANGELOG.md` e `LICENSE` no root da Spice;
- runtime em `files/adaptive-panel@mykesarria/`;
- `icon.png` quadrado dentro do runtime e ausente no root;
- `files/` contem somente o diretorio UUID;
- `.mo` compilado e `LINGUAS` sao excluidos do pacote Spices;
- `po/` submetido contem somente `.po/.pot`;
- preflight local espelha as regras estruturais publicadas pelo `validate-spice`;
- artifact ZIP separado para inspeção/transporte, sem substituir a arvore pronta para PR.

Pendência antes do PR:

- executar o `./validate-spice adaptive-panel@mykesarria` original dentro de um checkout atualizado de `linuxmint/cinnamon-spices-extensions`;
- executar `./test-spice adaptive-panel@mykesarria` quando aplicável;
- revisar o resultado do reviewer/AI review oficial;
- substituir/refinar o ícone de validação se desejado na etapa de identidade visual.

### 11. Identidade visual e material de publicação

Criar:

- `icon.png` definitivo;
- screenshot principal;
- screenshots secundárias das configurações e do painel;
- descrição curta/longa em inglês;
- material equivalente PT-BR/es quando o fluxo de publicação suportar.

### 12. CI / release engineering — CONCLUÍDA NA 3.5.0

Concluído na 3.5.0:

- `.github/workflows/ci.yml` executa o gate completo em pushes, pull requests e execução manual;
- `.github/workflows/release-gate.yml` valida tags `v<SemVer>` e produz um conjunto verificável de artifacts sem publicar automaticamente uma release;
- Node.js e Python são fixados explicitamente no runner;
- dependências nativas de shader/gettext são instaladas de forma declarativa;
- `npm ci` usa o lockfile antes dos testes;
- `npm run ci` executa SemVer/source gate, regressão, shader, packaging, artifact gate e testes de instalação/upgrade;
- `tools/release_check.py source` exige consistência entre `package.json`, lockfile, metadata Cinnamon, instalador, changelog e roadmap;
- `tools/release_check.py artifacts` confere nomes, versões embutidas e manifests SHA-256;
- `tools/release_check.py tag` exige tag exatamente `v<package-version>`;
- `VERSIONING.md` formaliza a superfície pública e as regras MAJOR/MINOR/PATCH/prerelease;
- o empacotamento aceita SemVer completo, preparando `beta` e `rc`;
- uma release já publicada continua imutável por contrato.

Pendência operacional externa:

- confirmar o primeiro run verde no GitHub quando o repositório público receber esta árvore;
- configurar branch protection para exigir o job `CI / verify` antes de merge, quando o fluxo de branches estiver ativo.


### 12.1. Compatibilidade autohide nativo + geometria personalizada — CONSOLIDADA NA 3.5.3

A estabilização foi dividida em dois patches, validada por teste real:

- **3.5.1:** eliminou o loop contínuo de esconder/revelar, criou o corredor de hover até a borda, passou o intellihide para a geometria flutuante real e preservou o alvo visível durante o estado oculto/transições;
- **3.5.2:** corrige aplicação de `true/intel` sem reiniciar Cinnamon/sessão e o pequeno salto único no final da revelação;
- **3.5.3:** corrige relayouts restantes: Overview/Expo preservam comprimento/alinhamento com autohide, e o clique direito deixa de produzir o piscar/pular da geometria nativa.

Contrato final:

- mudanças em `panels-autohide` são reconciliadas no próximo idle, sem rebuild estrutural;
- transições de modo nativo renovam bindings quando necessário, inclusive com a ponte já instalada;
- o `_showPanel()` original continua executando e mantém timers/easing/clipping/estado nativos; apenas o destino do `ease()` do ator do painel é redirecionado para `lastDesiredGeometryRect`;
- `_hidePanel()` permanece integralmente nativo;
- a implementação é por instância e nunca altera `Panel.prototype`;
- todos os métodos originais são restaurados no teardown;
- durante hide/reveal nativo, Cinnamon possui apenas o eixo animado da borda (Y em painel horizontal, X em painel vertical), enquanto o eixo ortogonal de comprimento/alinhamento continua autoritativo no Adaptive Panel;
- Overview/Expo e relayouts equivalentes podem ser reparados apenas no eixo ortogonal, evitando disputa com a animação nativa;
- clique direito/menu de contexto solicita uma restauração síncrona do retângulo completo, pois esse caminho mantém o painel visível e não é uma animação de hide/show.

A correção permanece em soak X11 e Wayland experimental antes da beta pública.

### 13. Documentação pública

Ainda faltam consolidar antes da publicação:

- `CONTRIBUTING.md`;
- troubleshooting público;
- matriz de compatibilidade;
- política X11/Wayland;
- instruções de bug report/diagnóstico;
- documentação final do recurso experimental Window Corners.

Já existentes na 3.4.0:

- README principal em inglês;
- README PT-BR;
- `CHANGELOG.md`;
- `LICENSE`;
- `TRANSLATING.md`;
- screenshot principal de validação Wayland (a identidade visual final ainda pode ser refinada).

### 14. Beta / RC / release estável

Sequência prevista:

1. feature freeze;
2. beta pública;
3. soak/feedback;
4. correções apenas;
5. release candidate;
6. validação curta final;
7. release estável.

## Ordem recomendada a partir da 3.5.3

1. ~~UUID público + migração.~~ **3.0.0**
2. ~~GPL-3.0-or-later + LICENSE/SPDX.~~ **3.1.0**
3. ~~gettext: inglês + pt_BR + es.~~ **3.1.0**
4. ~~Hardening do `gnome-system-monitor`.~~ **3.2.0**
5. ~~Validação real inicial X11/Wayland e Window Corners.~~ **3.3.0 — suporte experimental validado; soak continua.**
6. ~~Target de packaging Cinnamon Spices.~~ **3.4.0 — preflight concluído; `validate-spice` upstream final pendente.**
7. ~~CI e checagem automática de release/SemVer.~~ **3.5.0 — concluído.**
8. Documentação pública final, ícone e screenshots.
9. Matriz de compatibilidade e testes multi-distro.
10. Feature freeze final, beta, RC e stable.

## Regra para novas decisões

Toda decisão que altere identidade pública, compatibilidade, licença, i18n, packaging ou contratos persistentes deve ser registrada neste documento antes de entrar na primeira release pública.
