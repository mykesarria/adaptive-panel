# Auditoria da fase 2 — configurações e persistência

Data: 25/10/2026. Escopo: autoridade das configurações, gravação, inicialização,
recarga, migração, importação/exportação, limites e recuperação de dados inválidos.
Inclui correção dos problemas confirmados. Sem publicação ou testes prolongados.
Ambiente real: Cinnamon 6.6.9, X11, um monitor e um painel gerenciado.

## Quem controla cada configuração

| Configuração | Autoridade e regra |
| --- | --- |
| Existência, ID, borda e monitor do painel; applets; ocultação automática | Cinnamon. A extensão acompanha essas informações; não importa/exporta a topologia nem substitui a política nativa de ocultação. O runtime converte o índice de monitor para o índice lógico usado pelo Cinnamon. |
| Altura nativa, `org.cinnamon::panels-height` | Cinnamon. Quando a altura personalizada está ativa, a extensão registra o original antes de gravar sua altura temporária. Uma alteração nativa externa divergente passa a ser a nova referência e sobrevive à restauração. |
| Estilo, dimensões, alinhamento, adaptação e efeitos de cada painel | `panel-profiles-json`, por ID de painel. Perfis ausentes fisicamente permanecem salvos. Alterações de metadados de um perfil não podem substituir seus valores de estilo nem outros perfis. |
| Campos escalares de estilo no arquivo de configurações | Espelho do perfil selecionado e origem da migração legada. Selecionar outro painel carrega o espelho sem alterar seu perfil. Um arquivo antigo sem documento de perfis migra seus valores para os painéis inicialmente habilitados. |
| `selected-panel-id` | Seleção do editor; não habilita um painel por si só. Seleção inválida recebe uma alternativa existente. |
| Arredondamento de janelas, diagnóstico e ação do gerenciador de processos | Configurações globais da extensão. Não pertencem a um perfil de painel. |
| `native-panel-heights-json` | Diário local de recuperação do runtime. O editor preserva sua versão mais recente; importação e reset não o substituem, exportação o omite. |
| Valores padrão e limites | Schema instalado da extensão. O runtime não confia no tipo/limite declarado dentro de um arquivo de preferências editado externamente. |

A importação moderna substitui os valores explicitamente presentes no arquivo,
incluindo o documento de perfis quando fornecido. Uma importação legada parcial
altera apenas os campos fornecidos do perfil selecionado. O reset é uma ação
explícita que restaura as preferências portáveis; o diário de recuperação permanece
local. Atualizações concorrentes de folhas diferentes são mescladas. Para a mesma
folha, prevalece a edição explícita mais recente; uma exclusão concorrente de
perfil prevalece sobre uma edição antiga desse perfil. Um conflito entre leitura
e gravação atômica recusa a gravação e exige uma nova tentativa. As duas pontas
também conferem os bytes antes do commit: o Gio real reutilizou o mesmo etag em
substituições imediatas com conteúdo diferente durante esta auditoria.

## Problemas confirmados e correções

| ID | Situação e efeito | Correção |
| --- | --- | --- |
| F2-01 | O SDK nativo gravava seu cache completo antes de receber a notificação de uma alteração externa, apagando preferências mais recentes. A revisão Gio sozinha não detectava certas substituições imediatas. | Atualizar o cache e entregar callbacks externos antes da escrita; conferir conteúdo e substituir o arquivo atomicamente com a revisão lida; reverter o cache em falhas. Proteção restrita à instância da extensão. |
| F2-02 | O editor também salvava uma cópia antiga de todo o arquivo. Preservar apenas o diário não protegia os demais valores. | Gravar somente as chaves explicitamente editadas sobre o arquivo recém-lido, preservar seus metadados e recusar conflitos de revisão; restaurar cache e widgets em falhas. |
| F2-03 | Salvar um perfil normalizado podia apagar folhas concorrentes, campos desconhecidos ou recriar um perfil excluído. O mapa JavaScript ainda tratava `__proto__` como propriedade especial. | Mescla por folha sobre o documento bruto validado, com paridade entre runtime e editor; preservar campos opacos, adições e exclusões concorrentes; usar mapa sem protótipo. Adotar o resultado efetivamente gravado pelo SDK. |
| F2-04 | Um arquivo completo inválido podia acionar a instalação de defaults do SDK e destruir o original. Valores inválidos podiam contaminar a próxima inicialização. | Validar estrutura, tipos e limites contra o schema canônico; recusar sobrescrever um arquivo existente ilegível. Manter o último documento válido em memória e permitir nova tentativa após reparo. |
| F2-05 | A migração nativa usava limites estritos e descartava valores exatamente no mínimo/máximo. Python e JavaScript aceitavam números, enums e monitores de maneiras diferentes. | Limites inclusivos e validação equivalente: rejeitar booleanos/contêineres como números, aceitar apenas strings decimais reconhecidas nos perfis, validar enums e monitores inteiros seguros. Defaults/clamp continuam sendo a leitura de compatibilidade dos perfis; uma edição alheia não regrava folhas intocadas normalizadas. |
| F2-06 | Um diário de altura malformado era filtrado parcialmente e podia ser regravado, perdendo referências de restauração. | Recusar o documento inteiro inválido e bloquear escritas de altura dependentes dele; conservar os bytes para reparo e retomar após um diário válido. |
| F2-07 | Uma mudança nativa de altura feita por outro escritor podia ser substituída pelo original antigo na desativação ou após recarga. Falhas entre duas alturas personalizadas tornavam a autoria ambígua. | Registrar original, valor aplicado e transição pendente antes da escrita nativa; reconhecer intervenções externas, preservar exclusões e recuperar ambos os lados de uma transição interrompida. |
| F2-08 | Import/reset podiam disparar callbacks antes do commit, reintroduzir o espelho antigo ou importar valores globais fora dos limites. A importação legada parcial descartava campos opacos de perfis. | Validar antes de alterar, salvar uma transação antes dos callbacks, suspender o retorno do espelho durante a atualização em lote e preservar o documento bruto nas importações parciais. Exportar o arquivo mais recente, sem diário local. |
| F2-09 | A migração do instalador podia duplicar a extensão quando o UUID público aparecia com o prefixo `!`, ou impor o estado legado sobre o público. | Deduplicar por UUID normalizado e dar prioridade à identidade pública já existente, preservando as outras extensões. |

## Evidências e validação

Cada correção possui regressão focada. As reproduções anteriores, snapshot dos
fontes, preferências de referência e resultados locais ficam em
`.build/phase2-audit/`, excluído dos pacotes distribuídos. Esses arquivos contêm
preferências locais e não devem ser publicados.

As suítes cobrem revisão concorrente antes e durante o commit, merge de campos,
exclusão/adição de perfis, IDs reservados, erro de disco, falha de leitura/escrita,
arquivo reparado e nova tentativa; schema e valores extremos; migração legada;
importação parcial/moderna, reset e exportação; diário inválido e transições de
altura com falhas em cada fronteira de persistência. A suíte do editor também é
executada com o Gio real, usando arquivos temporários.

O gate final `npm run ci` passou com 271 grupos de runtime, suítes focadas,
renderização CJS/Cairo, shader, configurações, traduções, contratos de tipos e
loader, pacotes e instalador. O CI inclui `tests/test-native-settings.cjs`, que
executa o inicializador de produção com o contrato do SDK, e as novas regressões
do editor e do diário. Uma asserção antiga de journal foi atualizada para verificar
`original` e `applied`, mantendo a checagem de restauração e retry.

Uma prova isolada adicional executou oito verificações com o SDK JavaScript e o
Gio reais do Cinnamon: extremos em upgrade, callbacks externos, merge de perfil,
conflito e retry, concorrentes Gio/GLib com etag idêntico, arquivo inválido intacto
e reparo. O teste anterior reproduz a perda por colisão de etag; a classe final
recusa os bytes divergentes. Nenhuma instância de teste foi registrada no gerenciador
global de configurações, nenhum monitor de arquivo foi criado e os diretórios
temporários foram removidos. Evidências: `sdk-native-content-before.json`,
`sdk-native.json` e `etag-native.json`.

O backend Python `JSONSettingsHandler` instalado também foi exercitado diretamente
com Gio e uma propriedade GObject real, em arquivos temporários: gravação apenas
das folhas editadas, arquivo anterior íntegro após substituição, callbacks depois
do commit, falha de disco sem notificação de sucesso, rollback de cache/widget,
retry, importação legada, exportação e reset. Diário e campos opacos foram
preservados. O monitor foi desconectado/cancelado e os arquivos removidos.
Evidência: `editor-native.json`. Essa prova não abre a janela GTK nem exercita a
descoberta interativa de painéis; os contratos de seleção/migração têm regressões
próprias nas suítes do editor e do runtime.

As correções foram instaladas com backup e a Adaptive Panel foi recarregada sem
reiniciar o Cinnamon. Os 22 módulos JavaScript e o editor Python instalados
correspondem aos fontes/build validados. As preferências da Adaptive Panel e do
Modern Overview ficaram byte a byte iguais às do início. Altura, ocultação,
topologia, lista de extensões, documento de perfis e diário também permaneceram
iguais; não houve aviso/erro novo no Looking Glass durante instalação/recarga.
Ao término: 80 sinais, nenhum rebuild pendente e nenhum job de geometria ou
ocultação pendente. Evidências: `ci-final.log`, `install.log` e `native-final.json`.

## Limites e recuperação

- Arquivos completos inválidos são preservados e bloqueiam a inicialização ou a
  gravação dependente deles. A extensão não adivinha dados perdidos nem substitui
  silenciosamente o arquivo por defaults. Corrigir/restaurar o arquivo permite
  nova tentativa; uma instância que não inicializou precisa ser recarregada.
- O diário novo aceita as referências legadas `string`/`null`, mas passa a salvar
  registros de autoria. Versões antigas não entendem esses registros. Antes de
  voltar a uma versão antiga, restaurar as alturas nativas e o backup compatível.
  Diários legados não identificam a última altura aplicada e conservam a antiga
  regra de restauração até uma escrita bem-sucedida estabelecer a autoria.
- Recarga da extensão e inicialização a partir de arquivos são verificadas sem
  encerrar a sessão. Reboot/logout completos não fazem parte desta execução.
- Wayland, outras versões do Cinnamon e falhas físicas de energia/disco não são
  certificadas. Falhas de commit são injetadas em arquivos isolados; nenhum arquivo
  inválido é colocado nas preferências reais do usuário.
- A comparação de bytes fecha as colisões de etag observadas antes do commit.
  O Gio não fornece uma operação atômica de comparação do conteúdo completo:
  uma substituição externa na janela entre a última comparação e o commit ainda
  depende de um etag distinto. Não há garantia absoluta contra escritores
  externos arbitrários que colidam nessa janela. Evidência: `etag-native.json`.
- Os limites de monitor/topologia e a pendência fullscreen/Modern Overview da
  fase 1 continuam em aberto. Desempenho, UX completa e testes prolongados pertencem
  às etapas posteriores.
