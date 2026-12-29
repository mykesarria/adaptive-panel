# Adaptive Panel no Mint 27 — anexo da auditoria

Referência de código da versão 3.5.3 auditada em 2 de dezembro de 2026. Os resultados e a matriz de execução estão no [relatório principal](2026-12-02-mint-27.md).

O índice cobre **625 rotinas nomeadas** nos 22 módulos TypeScript e nos dois módulos Python entregues com a extensão. Inclui também callbacks inline, rotinas de build e diagnóstico e os blocos de configuração. As faixas cobrem todas as linhas dos arquivos listados, incluindo declarações e código executado fora de funções.

A coluna de referências foi extraída da árvore sintática para localizar dependências e estado tocado em cada rotina. O contrato revisado e o método de verificação aparecem por faixa. A execução de um fluxo em sessão valida o comportamento observado naquele fluxo. A evidência de cada módulo inclui inspeção, suíte local ou sessão, conforme indicado.

## Módulos

- [src/cinnamonAdapter.ts](#srccinnamonadapterts)
- [src/diagnosticsWriter.ts](#srcdiagnosticswriterts)
- [src/extension.ts](#srcextensionts)
- [src/geometryEngine.ts](#srcgeometryenginets)
- [src/i18n.ts](#srci18nts)
- [src/nativeAutohideBridge.ts](#srcnativeautohidebridgets)
- [src/nativeInteractionCoordinator.ts](#srcnativeinteractioncoordinatorts)
- [src/panelContextMenuIntegration.ts](#srcpanelcontextmenuintegrationts)
- [src/panelGeometryManager.ts](#srcpanelgeometrymanagerts)
- [src/panelHeightManager.ts](#srcpanelheightmanagerts)
- [src/panelOwnership.ts](#srcpanelownershipts)
- [src/panelProfiles.ts](#srcpanelprofilests)
- [src/panelRuntimeObserver.ts](#srcpanelruntimeobserverts)
- [src/panelStateManager.ts](#srcpanelstatemanagerts)
- [src/panelSyncCoordinator.ts](#srcpanelsynccoordinatorts)
- [src/signalRegistry.ts](#srcsignalregistryts)
- [src/strutWorkareaManager.ts](#srcstrutworkareamanagerts)
- [src/styleEngine.ts](#srcstyleenginets)
- [src/updateScheduler.ts](#srcupdateschedulerts)
- [src/windowPolicy.ts](#srcwindowpolicyts)
- [src/windowRounder.ts](#srcwindowrounderts)
- [src/windowTracker.ts](#srcwindowtrackerts)
- [resources/settingsPage.py](#resourcessettingspagepy)
- [resources/xappSettingsCompat.py](#resourcesxappsettingscompatpy)
- [tools/audit.cjs](#toolsauditcjs)
- [tools/build.cjs](#toolsbuildcjs)
- [tools/clean.cjs](#toolscleancjs)
- [tools/projects.cjs](#toolsprojectscjs)
- [tools/typecheck.cjs](#toolstypecheckcjs)
- [tools/i18n.py](#toolsi18npy)
- [tools/package-spice.py](#toolspackage-spicepy)
- [tools/package.py](#toolspackagepy)
- [tools/release_check.py](#toolsrelease_checkpy)
- [tools/release_meta.py](#toolsrelease_metapy)
- [tools/test-session.py](#toolstest-sessionpy)
- [Instalação e diagnóstico](#instalação-e-diagnóstico)
- [Schema, metadata e contratos de build](#schema-metadata-e-contratos-de-build)

### src/cinnamonAdapter.ts

[Arquivo](../../src/cinnamonAdapter.ts#L1) · 610 linhas · 45 rotinas e callbacks listados

**[Linhas 1–87](../../src/cinnamonAdapter.ts#L1).** Adaptação de alocação, altura, seleção por ponteiro e descoberta de atores do painel. Aridade de `allocate` e ausência de `allocation-changed` conferidas na sessão 6.8.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [11–16](../../src/cinnamonAdapter.ts#L11) | `allocateActor` | `actor.allocate` |
| [18–21](../../src/cinnamonAdapter.ts#L18) | `getActorHeight` | `actor.get_height`, `actor.height` |
| [23–25](../../src/cinnamonAdapter.ts#L23) | `getActorRect` | `getActorHeight`, `actor.x`, `actor.y`, `actor.width` |
| [27–32](../../src/cinnamonAdapter.ts#L27) | `setActorHeight` | `actor.set_height`, `actor.height` |
| [46–55](../../src/cinnamonAdapter.ts#L46) | `setActorHiddenFromPick` | `Cinnamon.util_set_hidden_from_pick` |
| [57–65](../../src/cinnamonAdapter.ts#L57) | `getPanels` | `Main.getPanels` |
| [61](../../src/cinnamonAdapter.ts#L61) | `callback de filter` | Operação local no escopo indicado |
| [67–75](../../src/cinnamonAdapter.ts#L67) | `getPanelZones` | `panel._leftBox`, `panel._centerBox`, `panel._rightBox` |
| [77–87](../../src/cinnamonAdapter.ts#L77) | `getPanelCornerActors` | `corner.actor` |

**[Linhas 88–243](../../src/cinnamonAdapter.ts#L88).** Acesso a GSettings, geometria em cache, hints de strut, menu de contexto e estado de edição. Contratos de `Main` e `Panel` cruzados com os nativos e com os testes de altura e menu.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [89–106](../../src/cinnamonAdapter.ts#L89) | `isPanelHiddenOrDisabled` | `panel.getIsVisible`, `panel._hidden`, `panel._disabled`, `panel.actor`, `actor.visible` |
| [108–116](../../src/cinnamonAdapter.ts#L108) | `getPanelSetting` | `global.settings.get_strv`, `prefix.length` |
| [111](../../src/cinnamonAdapter.ts#L111) | `callback de find` | `item.startsWith` |
| [118–122](../../src/cinnamonAdapter.ts#L118) | `getNativeAutohideMode` | `getPanelSetting` |
| [124–135](../../src/cinnamonAdapter.ts#L124) | `getNativePanelThickness` | `getPanelSetting`, `global.ui_scale` |
| [137–154](../../src/cinnamonAdapter.ts#L137) | `getCachedPanelGeometry` | `state.actor.is_finalized`, `global.display.get_monitor_geometry`, `state.lastDesiredGeometryContext`, `state.lastDesiredGeometryRect`, `state.actor`, `panel.actor`, `context.panelPosition` |
| [156–165](../../src/cinnamonAdapter.ts#L156) | `invalidatePanelAffectsStrutsCache` | `WeakMap`, `panel.actor` |
| [167–188](../../src/cinnamonAdapter.ts#L167) | `setPanelAffectsStruts` | `chrome.modifyActorParams`, `panel.actor`, `Main.layoutManager._chrome` |
| [190–196](../../src/cinnamonAdapter.ts#L190) | `restoreNativeStrutPolicy` | `setPanelAffectsStruts`, `getNativeAutohideMode` |
| [198–204](../../src/cinnamonAdapter.ts#L198) | `getPanelContextMenu` | `panel._context_menu` |
| [206–224](../../src/cinnamonAdapter.ts#L206) | `getPanelContextMenuInsertPositionBeforeLast` | `menu._getMenuItems`, `items.length`, `menu.numMenuItems` |
| [226–235](../../src/cinnamonAdapter.ts#L226) | `isPanelContextMenuOpen` | `panel._context_menu`, `panel._context_menu.isOpen` |
| [237–243](../../src/cinnamonAdapter.ts#L237) | `isPanelEditMode` | `global.settings.get_boolean(panel-edit-mode)`, `global.settings` |

**[Linhas 244–416](../../src/cinnamonAdapter.ts#L244).** Diagnóstico de arraste, estado do slide e ancoragem de menus e tooltips em coordenadas de estágio. Capacidade do popup e tooltip conferida. O clique direito foi exercitado.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [245–318](../../src/cinnamonAdapter.ts#L245) | `getPanelDndDiagnostics` | `getPanelZones`, `isPanelEditMode`, `isPanelContextMenuOpen`, `inspectZone`, `panel.panelId`, `zones.start`, `zones.center` |
| [252–305](../../src/cinnamonAdapter.ts#L252) | `getPanelDndDiagnostics.inspectZone` | `actor.get_children`, `actor._delegate`, `child._applet`, `applet._draggable`, `actor.width`, `actor.height`, `children.length` |
| [335–337](../../src/cinnamonAdapter.ts#L335) | `panelSlideActive` | `actor.get_transition` |
| [339–342](../../src/cinnamonAdapter.ts#L339) | `setPanelSlideActive` | Operação local no escopo indicado |
| [344–352](../../src/cinnamonAdapter.ts#L344) | `popupPanel` | `actor.get_parent`, `panel.actor` |
| [354–389](../../src/cinnamonAdapter.ts#L354) | `anchorPopup` | `popupPanel`, `actor.get_preferred_size`, `global.display.get_monitor_geometry`, `source?.get_transformed_position`, `source?.get_transformed_size`, `getActorHeight`, `popup.sourceActor` |
| [391–415](../../src/cinnamonAdapter.ts#L391) | `installPopupAnchors` | `menu?._calculatePosition`, `tooltip?.show`, `menu._calculatePosition`, `tooltip.show` |
| [398–401](../../src/cinnamonAdapter.ts#L398) | `installPopupAnchors.replacementCalculate` | `calculate!.call`, `anchorPopup`, `actor` |
| [402–408](../../src/cinnamonAdapter.ts#L402) | `installPopupAnchors.replacementShow` | `show!.call`, `popupPanel`, `anchorPopup`, `_tooltip.set_position`, `_tooltip?.visible`, `_panelItem?.actor`, `_tooltip` |

**[Linhas 417–610](../../src/cinnamonAdapter.ts#L417).** Propriedade dos wrappers nativos de tamanho e posição, ajuste de zonas, cancelamento e restauração. Testes de ciclo de vida exercitam substituição de ator e devolução de métodos.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [417–463](../../src/cinnamonAdapter.ts#L417) | `syncPanelGeometryWrites` | `restorePanelGeometryWrites`, `Object.prototype.hasOwnProperty.call`, `previous.actor`, `panel.actor`, `existing.desired`, `actor.set_size`, `actor.set_position` |
| [434](../../src/cinnamonAdapter.ts#L434) | `syncPanelGeometryWrites.restore` | Operação local no escopo indicado |
| [436–440](../../src/cinnamonAdapter.ts#L436) | `syncPanelGeometryWrites.replacementSize` | `record.desired`, `size.call`, `panel.actor`, `panel.panelPosition`, `imports.ui.panel.PanelLoc.top`, `imports.ui.panel.PanelLoc.bottom`, `rect.width` |
| [441–449](../../src/cinnamonAdapter.ts#L441) | `syncPanelGeometryWrites.replacementPosition` | `record.desired`, `position.call`, `isPanelHiddenOrDisabled`, `panelSlideActive`, `panel.actor`, `panel.panelPosition`, `imports.ui.panel.PanelLoc.top` |
| [465–473](../../src/cinnamonAdapter.ts#L465) | `restorePanelGeometryWrites` | `record.restore`, `record.desired` |
| [475–519](../../src/cinnamonAdapter.ts#L475) | `syncPanelLayout` | `getPanels`, `restorePanelLayout`, `installPopupAnchors`, `syncPanelGeometryWrites`, `restoreContentLayout`, `Object.prototype.hasOwnProperty.call`, `existing.padding` |
| [503–507](../../src/cinnamonAdapter.ts#L503) | `syncPanelLayout.natural` | `actor?.get_preferred_height`, `actor?.get_preferred_width` |
| [521–530](../../src/cinnamonAdapter.ts#L521) | `restoreContentLayout` | `record.key`, `record.replacement`, `record.original` |
| [532–543](../../src/cinnamonAdapter.ts#L532) | `restorePanelLayout` | `restorePanelGeometryWrites`, `restoreContentLayout`, `restorePopupAnchors`, `floatingPanels.size` |
| [533](../../src/cinnamonAdapter.ts#L533) | `callback de filter` | `item.panelId` |
| [545–552](../../src/cinnamonAdapter.ts#L545) | `restoreAllPanelLayouts` | `restorePanelLayout`, `restorePopupAnchors`, `floatingPanels.size` |
| [554–560](../../src/cinnamonAdapter.ts#L554) | `isDragging` | `imports.ui.dnd.isDragging` |
| [562–579](../../src/cinnamonAdapter.ts#L562) | `isPointerBusy` | `global.get_pointer`, `isDragging`, `getPanels`, `imports.gi.Clutter.ModifierType.BUTTON1_MASK`, `imports.gi.Clutter.ModifierType.BUTTON2_MASK` |
| [572–576](../../src/cinnamonAdapter.ts#L572) | `callback de some` | `getActorHeight`, `panel.actor`, `actor.x`, `actor.width`, `actor.y` |

### src/diagnosticsWriter.ts

[Arquivo](../../src/diagnosticsWriter.ts#L1) · 174 linhas · 10 rotinas e callbacks listados

**[Linhas 1–38](../../src/diagnosticsWriter.ts#L1).** Opções da escrita, Gio.File e estado de coalescência por revisão. Contrato de escrita e cancelamento coberto por testes dedicados.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [22–38](../../src/diagnosticsWriter.ts#L22) | `DiagnosticsWriter.constructor` | `Gio.File.new_for_path`, `pendingSourceId`, `_path`, `_delayMs`, `_lastText`, `_onError`, `_file` |

**[Linhas 39–128](../../src/diagnosticsWriter.ts#L39).** Agendamento, flush, escrita assíncrona e descarte de resultados antigos. Testes de gravações pendentes, agendamento e erro.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [40–50](../../src/diagnosticsWriter.ts#L40) | `DiagnosticsWriter.schedule` | `Mainloop.timeout_add`, `_path`, `pendingSourceId`, `_removeRequested`, `_delayMs` |
| [43–48](../../src/diagnosticsWriter.ts#L43) | `callback de timeout_add` | `flush`, `pendingSourceId` |
| [52–78](../../src/diagnosticsWriter.ts#L52) | `DiagnosticsWriter.flush` | `builder`, `_onError`, `_writeNext`, `_path`, `_removeRequested`, `_activeText`, `_queuedText` |
| [80–128](../../src/diagnosticsWriter.ts#L80) | `DiagnosticsWriter._writeNext` | `_deleteFile`, `_file.replace_contents_async`, `ByteArray.fromString`, `_onError`, `_writeNext`, `_lane.busy`, `_lane.current` |
| [99–119](../../src/diagnosticsWriter.ts#L99) | `callback de replace_contents_async` | `file.replace_contents_finish`, `_onError`, `_lane.current._writeNext`, `_deleteFile`, `_writeNext`, `_removeRequested`, `_writeInFlight` |

**[Linhas 129–174](../../src/diagnosticsWriter.ts#L129).** Cancelamento, remoção do arquivo e proteção contra callback tardio. O diagnóstico é auxiliar. A UI também pode consultar o limite por D-Bus.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [130–135](../../src/diagnosticsWriter.ts#L130) | `DiagnosticsWriter.cancel` | `Mainloop.source_remove`, `pendingSourceId` |
| [137–148](../../src/diagnosticsWriter.ts#L137) | `DiagnosticsWriter.remove` | `cancel`, `_deleteFile`, `_lastText`, `_queuedText`, `_removeRequested`, `_path`, `_lane.busy` |
| [150–171](../../src/diagnosticsWriter.ts#L150) | `DiagnosticsWriter._deleteFile` | `_file.delete_async`, `_lane.current._writeNext`, `_lane.current`, `_lane.busy`, `_path`, `_lane`, `GLib.PRIORITY_DEFAULT` |
| [155–162](../../src/diagnosticsWriter.ts#L155) | `callback de delete_async` | `file.delete_finish`, `_lane.current._writeNext`, `_lane.busy`, `_lane.current`, `_path`, `_lane` |

### src/extension.ts

[Arquivo](../../src/extension.ts#L1) · 1358 linhas · 226 rotinas e callbacks listados

**[Linhas 1–79](../../src/extension.ts#L1).** Imports, constantes, D-Bus e ponto de entrada do controlador. APT-04 para o carregador. Hashes e execução da versão exata na VM.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [55–60](../../src/extension.ts#L55) | `clamp` | Operação local no escopo indicado |
| [62–72](../../src/extension.ts#L62) | `saveSetting` | `settings.getValue`, `settings.setValue` |
| [75–77](../../src/extension.ts#L75) | `AdaptivePanel` | `_init` |

**[Linhas 80–397](../../src/extension.ts#L80).** Composição dos gerenciadores, callbacks, responsabilidade por atores e encaminhamento de alterações. O encadeamento perfil, agendador, estado e reconciliação foi inspecionado.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [80–396](../../src/extension.ts#L80) | `_init` | `GLib.get_user_runtime_dir`, `GLib.get_tmp_dir`, `GLib.build_filenamev`, `SignalRegistryModule.SignalRegistry`, `PanelContextMenuIntegrationModule.PanelContextMenuIntegration`, `NativeAutohideBridgeModule.NativeAutohideBridge`, `PanelOwnershipModule.PanelOwnership` |
| [88–93](../../src/extension.ts#L88) | `_init.selectPanel` | `settings.setValue` |
| [94](../../src/extension.ts#L94) | `_init.showProcessManager` | `processManagerShortcutEnabled` |
| [95](../../src/extension.ts#L95) | `_init.onError` | `global.logError` |
| [98](../../src/extension.ts#L98) | `_init.getNativeAutohideMode` | `CinnamonAdapter.getNativeAutohideMode` |
| [99](../../src/extension.ts#L99) | `_init.panelPositionName` | `_panelPositionName` |
| [100](../../src/extension.ts#L100) | `_init.prepareReveal` | `_panelGeometryManager.prepareReveal` |
| [101](../../src/extension.ts#L101) | `_init.onError` | `global.logError` |
| [112](../../src/extension.ts#L112) | `_init.canInferShowingDesktop` | `_panelOwnership.isCinnamonOwned` |
| [113–121](../../src/extension.ts#L113) | `_init.getActiveWorkspace` | `global.workspace_manager.get_active_workspace`, `global.workspace_manager` |
| [122–125](../../src/extension.ts#L122) | `_init.getWindowActors` | `global.get_window_actors` |
| [126](../../src/extension.ts#L126) | `_init.connect` | `_signalRegistry.connect` |
| [127](../../src/extension.ts#L127) | `_init.disconnectGroup` | `_signalRegistry.disconnectGroup` |
| [128](../../src/extension.ts#L128) | `_init.onWindowChanged` | `_queueWindowUpdate` |
| [132](../../src/extension.ts#L132) | `_init.isEnabled` | `_enabled` |
| [133](../../src/extension.ts#L133) | `_init.isBlocked` | `_panelOwnership.isCinnamonOwned` |
| [134](../../src/extension.ts#L134) | `_init.invalidateWindows` | `_windowTracker.invalidateSnapshot` |
| [135](../../src/extension.ts#L135) | `_init.onSync` | `_syncAllPanels` |
| [136](../../src/extension.ts#L136) | `_init.onError` | `global.logError` |
| [144](../../src/extension.ts#L144) | `_init.isEnabled` | `_enabled` |
| [145](../../src/extension.ts#L145) | `_init.readPanelEditMode` | `CinnamonAdapter.isPanelEditMode` |
| [146](../../src/extension.ts#L146) | `_init.syncAll` | `_syncAllPanels` |
| [147](../../src/extension.ts#L147) | `_init.invalidateWindowSnapshot` | `_windowTracker.invalidateSnapshot` |
| [148](../../src/extension.ts#L148) | `_init.watchExistingWindows` | `_windowTracker.watchExistingWindows` |
| [149](../../src/extension.ts#L149) | `_init.prepareTopologyChange` | `_panelStateManager.prepareTopologyChange` |
| [150–158](../../src/extension.ts#L150) | `_init.performRebuild` | `_strutWorkareaManager.destroyReservation`, `_refreshNativeThemeState`, `_updateScheduler.clearPending`, `_windowTracker.invalidateSnapshot`, `_syncAllPanels` |
| [159](../../src/extension.ts#L159) | `_init.writeDiagnostics` | `_writeDiagnostics` |
| [160](../../src/extension.ts#L160) | `_init.onError` | `global.logError` |
| [164](../../src/extension.ts#L164) | `_init.onError` | `global.logError` |
| [168](../../src/extension.ts#L168) | `_init.requestRefresh` | `_panelGeometryManager.requestRefresh` |
| [169](../../src/extension.ts#L169) | `_init.onWindowItemsChanged` | `_queueUpdate` |
| [170](../../src/extension.ts#L170) | `_init.onError` | `global.logError` |
| [173](../../src/extension.ts#L173) | `_init.getCurrentPanelById` | `_getCurrentPanelById` |
| [174](../../src/extension.ts#L174) | `_init.panelKey` | `_panelKey` |
| [175](../../src/extension.ts#L175) | `_init.panelPositionName` | `_panelPositionName` |
| [176](../../src/extension.ts#L176) | `_init.watchPanelActor` | `_panelRuntimeObserver.watchPanelActor` |
| [177](../../src/extension.ts#L177) | `_init.cancelAutohideReconcile` | `_panelRuntimeObserver.cancelAutohideReconcile` |
| [275](../../src/extension.ts#L275) | `_init.panelKey` | `_panelKey` |
| [276](../../src/extension.ts#L276) | `_init.readJournal` | `nativePanelHeightsJson` |
| [277–279](../../src/extension.ts#L277) | `_init.writeJournal` | `saveSetting`, `settings` |
| [280](../../src/extension.ts#L280) | `_init.onError` | `global.logError` |
| [286](../../src/extension.ts#L286) | `_init.getPanels` | `_getPanels` |
| [287](../../src/extension.ts#L287) | `_init.getPanelState` | Operação local no escopo indicado |
| [288](../../src/extension.ts#L288) | `_init.panelKey` | `_panelKey` |
| [289](../../src/extension.ts#L289) | `_init.panelPositionName` | `_panelPositionName` |
| [290](../../src/extension.ts#L290) | `_init.isHorizontalPanel` | `_isHorizontalPanel` |
| [291](../../src/extension.ts#L291) | `_init.isSupportedPanel` | `_isSupportedPanel` |
| [292](../../src/extension.ts#L292) | `_init.isEnabled` | `_enabled` |
| [293](../../src/extension.ts#L293) | `_init.isSyncing` | `_syncing` |
| [294](../../src/extension.ts#L294) | `_init.isPanelEditModeActive` | `_nativeInteractionCoordinator.panelEditModeActive` |
| [295](../../src/extension.ts#L295) | `_init.cancelAutohideReconcile` | `_panelRuntimeObserver.cancelAutohideReconcile` |
| [296](../../src/extension.ts#L296) | `_init.scheduleAutohideReconcile` | `_panelRuntimeObserver.scheduleAutohideReconcile` |
| [297](../../src/extension.ts#L297) | `_init.scheduleRebuild` | `_nativeInteractionCoordinator.scheduleRebuild` |
| [298](../../src/extension.ts#L298) | `_init.onError` | `global.logError` |
| [304](../../src/extension.ts#L304) | `_init.panelKey` | `_panelKey` |
| [305](../../src/extension.ts#L305) | `_init.isEnabled` | `_enabled` |
| [306](../../src/extension.ts#L306) | `_init.isSyncing` | `_syncing` |
| [307](../../src/extension.ts#L307) | `_init.isPanelEditModeActive` | `_nativeInteractionCoordinator.panelEditModeActive` |
| [308](../../src/extension.ts#L308) | `_init.isCinnamonOwned` | `_panelOwnership.isCinnamonOwned` |
| [309](../../src/extension.ts#L309) | `_init.queueUpdate` | `_queueUpdate` |
| [317–340](../../src/extension.ts#L317) | `_init.refreshContentGeometry` | `CinnamonAdapter.isPointerBusy`, `CinnamonAdapter.isPanelHiddenOrDisabled`, `_getPanels`, `_getPanelProfile`, `_panelPositionName`, `_panelGeometryManager.prepareReveal`, `_panelGeometryManager.reassertCached` |
| [319](../../src/extension.ts#L319) | `callback de some` | Operação local no escopo indicado |
| [321](../../src/extension.ts#L321) | `callback de find` | `_panelKey` |
| [351](../../src/extension.ts#L351) | `_init.getTargetPanels` | `_getTargetPanels` |
| [352](../../src/extension.ts#L352) | `_init.panelKey` | `_panelKey` |
| [353](../../src/extension.ts#L353) | `_init.getCurrentPanelById` | `_getCurrentPanelById` |
| [354–364](../../src/extension.ts#L354) | `_init.disposePanelRuntime` | `_panelRuntimeObserver.forgetPanel`, `_restorePanel`, `_panelHeightManager.restoreById`, `_panelStateManager.disposeWithoutPanel`, `_nativeAutohideBridge.forget` |
| [365–376](../../src/extension.ts#L365) | `_init.getPanelProfile` | `_panelKey`, `_getPanelProfile` |
| [377](../../src/extension.ts#L377) | `_init.watchPanelContent` | `_panelRuntimeObserver.watchPanelContent` |
| [378](../../src/extension.ts#L378) | `_init.clearPanelContentWatch` | `_panelRuntimeObserver.clearPanelContentWatch` |
| [379](../../src/extension.ts#L379) | `_init.isPanelEditModeActive` | `_nativeInteractionCoordinator.panelEditModeActive` |
| [380](../../src/extension.ts#L380) | `_init.isPanelEditPreviewSync` | `_nativeInteractionCoordinator.panelEditPreviewSync` |
| [381–384](../../src/extension.ts#L381) | `_init.isOverviewActive` | `_panelOwnership.nativeReasons` |
| [385](../../src/extension.ts#L385) | `_init.isOverviewTransitionActive` | Operação local no escopo indicado |
| [386](../../src/extension.ts#L386) | `_init.isOverviewStyleDeferred` | `_nativeInteractionCoordinator.overviewStyleDeferred` |
| [387](../../src/extension.ts#L387) | `_init.scheduleGeometrySettle` | `_panelRuntimeObserver.scheduleGeometrySettle` |
| [389](../../src/extension.ts#L389) | `_init.panelPositionName` | `_panelPositionName` |
| [390](../../src/extension.ts#L390) | `_init.isHorizontalPanel` | `_isHorizontalPanel` |
| [391](../../src/extension.ts#L391) | `_init.scheduleRebuild` | `_nativeInteractionCoordinator.scheduleRebuild` |
| [392](../../src/extension.ts#L392) | `_init.writeDiagnostics` | `_writeDiagnostics` |
| [393](../../src/extension.ts#L393) | `_init.onError` | `global.logError` |

**[Linhas 398–566](../../src/extension.ts#L398).** Binding nativo, proteção de arquivo, carga/migração e defaults. Casos de arquivo inválido, paridade Python e preservação do documento na suíte local.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [398–565](../../src/extension.ts#L398) | `_initSettings` | `settings.bind`, `_onPanelMenuSettingsChanged.bind`, `_onProfilesChanged.bind`, `_onSettingsChanged.bind`, `global.logError`, `settings?.finalize`, `settings` |
| [408–433](../../src/extension.ts#L408) | `_initSettings._loadFromFile` | `file.load_contents`, `ByteArray.toString`, `_loadTemplate`, `Object.prototype.hasOwnProperty.call`, `_checkSanity`, `_readFailed`, `_schema` |
| [415–416](../../src/extension.ts#L415) | `callback de some` | Operação local no escopo indicado |
| [435–439](../../src/extension.ts#L435) | `_initSettings._doInstall` | `file.query_exists`, `super._doInstall` |
| [441–448](../../src/extension.ts#L441) | `_initSettings._checkSanity` | `super._checkSanity`, `spec.type`, `spec.options` |
| [450–466](../../src/extension.ts#L450) | `_initSettings._setValue` | `_checkSettings`, `PanelProfiles.mergeProfileChanges`, `Object.prototype.hasOwnProperty.call`, `_checkSanity`, `super._setValue`, `settingsData[key]?.value`, `settingsData[key].value` |
| [468–483](../../src/extension.ts#L468) | `_initSettings._saveToFile` | `file.load_contents`, `ByteArray.toString`, `file.query_exists`, `file.replace_contents`, `ByteArray.fromString`, `_sourceContents`, `settingsData` |
| [490](../../src/extension.ts#L490) | `callback de bind (normal-opacity)` | `_onLegacyPanelSettingChanged` |
| [491](../../src/extension.ts#L491) | `callback de bind (adaptive-enabled)` | `_onLegacyPanelSettingChanged` |
| [492](../../src/extension.ts#L492) | `callback de bind (window-opacity)` | `_onLegacyPanelSettingChanged` |
| [493](../../src/extension.ts#L493) | `callback de bind (touch-tolerance)` | `_onLegacyPanelSettingChanged` |
| [494](../../src/extension.ts#L494) | `callback de bind (transition-duration)` | `_onLegacyPanelSettingChanged` |
| [495](../../src/extension.ts#L495) | `callback de bind (target-mode)` | `_onLegacyPanelSettingChanged` |
| [498](../../src/extension.ts#L498) | `callback de bind (native-panel-heights-json)` | Operação local no escopo indicado |
| [500](../../src/extension.ts#L500) | `callback de bind (custom-height-enabled)` | `_onLegacyPanelSettingChanged` |
| [501](../../src/extension.ts#L501) | `callback de bind (panel-height)` | `_onLegacyPanelSettingChanged` |
| [502](../../src/extension.ts#L502) | `callback de bind (custom-width-enabled)` | `_onLegacyPanelSettingChanged` |
| [503](../../src/extension.ts#L503) | `callback de bind (width-mode)` | `_onLegacyPanelSettingChanged` |
| [504](../../src/extension.ts#L504) | `callback de bind (width-percent)` | `_onLegacyPanelSettingChanged` |
| [505](../../src/extension.ts#L505) | `callback de bind (width-pixels)` | `_onLegacyPanelSettingChanged` |
| [506](../../src/extension.ts#L506) | `callback de bind (content-padding)` | `_onLegacyPanelSettingChanged` |
| [507](../../src/extension.ts#L507) | `callback de bind (alignment)` | `_onLegacyPanelSettingChanged` |
| [508](../../src/extension.ts#L508) | `callback de bind (side-margin)` | `_onLegacyPanelSettingChanged` |
| [509](../../src/extension.ts#L509) | `callback de bind (edge-offset-enabled)` | `_onLegacyPanelSettingChanged` |
| [510](../../src/extension.ts#L510) | `callback de bind (edge-margin)` | `_onLegacyPanelSettingChanged` |
| [511](../../src/extension.ts#L511) | `callback de bind (adaptive-attach-enabled)` | `_onLegacyPanelSettingChanged` |
| [512](../../src/extension.ts#L512) | `callback de bind (adaptive-full-panel-enabled)` | `_onLegacyPanelSettingChanged` |
| [519](../../src/extension.ts#L519) | `callback de bind (use-custom-color)` | `_onLegacyPanelSettingChanged` |
| [520](../../src/extension.ts#L520) | `callback de bind (custom-color)` | `_onLegacyPanelSettingChanged` |
| [521](../../src/extension.ts#L521) | `callback de bind (rounded-corners-enabled)` | `_onLegacyPanelSettingChanged` |
| [522](../../src/extension.ts#L522) | `callback de bind (corner-radius)` | `_onLegacyPanelSettingChanged` |
| [523](../../src/extension.ts#L523) | `callback de bind (style-shadow-enabled)` | `_onLegacyPanelSettingChanged` |
| [524](../../src/extension.ts#L524) | `callback de bind (shadow-blur)` | `_onLegacyPanelSettingChanged` |
| [525](../../src/extension.ts#L525) | `callback de bind (shadow-opacity)` | `_onLegacyPanelSettingChanged` |
| [526](../../src/extension.ts#L526) | `callback de bind (desktop-applet-color)` | `_onLegacyPanelSettingChanged` |
| [527](../../src/extension.ts#L527) | `callback de bind (desktop-applet-opacity)` | `_onLegacyPanelSettingChanged` |
| [528](../../src/extension.ts#L528) | `callback de bind (window-indicators-enabled)` | `_onLegacyPanelSettingChanged` |
| [529](../../src/extension.ts#L529) | `callback de bind (window-indicator-style)` | `_onLegacyPanelSettingChanged` |
| [530](../../src/extension.ts#L530) | `callback de bind (window-indicator-open-style)` | `_onLegacyPanelSettingChanged` |
| [531](../../src/extension.ts#L531) | `callback de bind (window-indicator-focused-color-source)` | `_onLegacyPanelSettingChanged` |
| [532](../../src/extension.ts#L532) | `callback de bind (window-indicator-open-color-source)` | `_onLegacyPanelSettingChanged` |
| [533](../../src/extension.ts#L533) | `callback de bind (window-indicator-focused-color)` | `_onLegacyPanelSettingChanged` |
| [534](../../src/extension.ts#L534) | `callback de bind (window-indicator-open-color)` | `_onLegacyPanelSettingChanged` |
| [535](../../src/extension.ts#L535) | `callback de bind (window-indicator-size)` | `_onLegacyPanelSettingChanged` |
| [536](../../src/extension.ts#L536) | `callback de bind (window-indicator-length)` | `_onLegacyPanelSettingChanged` |
| [537](../../src/extension.ts#L537) | `callback de bind (window-indicator-position)` | `_onLegacyPanelSettingChanged` |
| [538](../../src/extension.ts#L538) | `callback de bind (window-indicator-offset)` | `_onLegacyPanelSettingChanged` |
| [539](../../src/extension.ts#L539) | `callback de bind (window-indicator-background-radius)` | `_onLegacyPanelSettingChanged` |
| [540](../../src/extension.ts#L540) | `callback de bind (panel-item-background-radius)` | `_onLegacyPanelSettingChanged` |
| [541](../../src/extension.ts#L541) | `callback de bind (app-icon-hover-highlight-enabled)` | `_onLegacyPanelSettingChanged` |
| [542](../../src/extension.ts#L542) | `callback de bind (app-icon-hover-color)` | `_onLegacyPanelSettingChanged` |
| [543](../../src/extension.ts#L543) | `callback de bind (app-icon-hover-color-source)` | `_onLegacyPanelSettingChanged` |
| [544](../../src/extension.ts#L544) | `callback de bind (app-icon-hover-opacity)` | `_onLegacyPanelSettingChanged` |
| [545](../../src/extension.ts#L545) | `callback de bind (desktop-applet-hover-enabled)` | `_onLegacyPanelSettingChanged` |
| [546](../../src/extension.ts#L546) | `callback de bind (desktop-applet-hover-color)` | `_onLegacyPanelSettingChanged` |
| [547](../../src/extension.ts#L547) | `callback de bind (desktop-applet-hover-opacity)` | `_onLegacyPanelSettingChanged` |
| [548](../../src/extension.ts#L548) | `callback de bind (window-indicator-focused-opacity)` | `_onLegacyPanelSettingChanged` |
| [549](../../src/extension.ts#L549) | `callback de bind (window-indicator-open-opacity)` | `_onLegacyPanelSettingChanged` |
| [550](../../src/extension.ts#L550) | `callback de bind (window-indicator-focused-background-opacity)` | `_onLegacyPanelSettingChanged` |
| [551](../../src/extension.ts#L551) | `callback de bind (window-indicator-open-background-opacity)` | `_onLegacyPanelSettingChanged` |
| [552](../../src/extension.ts#L552) | `callback de bind (app-icon-hover-animation-enabled)` | `_onLegacyPanelSettingChanged` |
| [553](../../src/extension.ts#L553) | `callback de bind (app-icon-hover-animation-background-enabled)` | `_onLegacyPanelSettingChanged` |
| [554](../../src/extension.ts#L554) | `callback de bind (app-icon-hover-animation-type)` | `_onLegacyPanelSettingChanged` |
| [555](../../src/extension.ts#L555) | `callback de bind (app-icon-hover-animation-travel)` | `_onLegacyPanelSettingChanged` |
| [557](../../src/extension.ts#L557) | `callback de bind (overlap-control-enabled)` | `_onLegacyPanelSettingChanged` |
| [558](../../src/extension.ts#L558) | `callback de bind (allow-window-overlap)` | `_onLegacyPanelSettingChanged` |

**[Linhas 567–763](../../src/extension.ts#L567).** Sinais de enable, bootstrap, tema/ícones, transições, disable e limpeza. Ciclo local e histórico de sessão. A rodada encerrou sem janelas ou helpers de teste.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [567–714](../../src/extension.ts#L567) | `enable` | `_signalRegistry.connect`, `_signalRegistry.connectPreferred`, `Diagnostics.DiagnosticsWriter`, `_initSettings`, `_exportDiagnostics`, `_nativeInteractionCoordinator.initialize`, `_nativeInteractionCoordinator.beginShellTransition` |
| [574](../../src/extension.ts#L574) | `callback inline` | `global.logError` |
| [603–607](../../src/extension.ts#L603) | `callback de connect (active-workspace-changed)` | `_windowTracker.watchExistingWindows`, `_nativeInteractionCoordinator.scheduleWorkspaceSync`, `_enabled` |
| [608–611](../../src/extension.ts#L608) | `callback de connect (showing-desktop-changed)` | `_windowTracker.handleShowingDesktopChanged`, `_queueUpdate` |
| [612–617](../../src/extension.ts#L612) | `callback de connect (window-created)` | `_windowTracker.watchWindow`, `_queueWindowUpdate`, `_enabled` |
| [618–621](../../src/extension.ts#L618) | `callback de connect (window-skip-taskbar-changed)` | `_queueWindowUpdate`, `_enabled` |
| [622](../../src/extension.ts#L622) | `callback de connect (restacked)` | `_queueUpdate` |
| [623](../../src/extension.ts#L623) | `callback de connect (workareas-changed)` | `_queueUpdate` |
| [624](../../src/extension.ts#L624) | `callback de connect (in-fullscreen-changed)` | `_queueUpdate` |
| [625](../../src/extension.ts#L625) | `callback de connect (notify::focus-window)` | `_queueUpdate` |
| [627](../../src/extension.ts#L627) | `callback de connect (map)` | `_queueUpdate` |
| [628](../../src/extension.ts#L628) | `callback de connect (destroy)` | `_queueUpdate` |
| [629](../../src/extension.ts#L629) | `callback de connect (minimize)` | `_queueUpdate` |
| [630](../../src/extension.ts#L630) | `callback de connect (unminimize)` | `_queueUpdate` |
| [631–638](../../src/extension.ts#L631) | `callback de connectPreferred` | `actor?.get_meta_window`, `_queueWindowUpdate`, `_queueUpdate`, `actor?.meta_window` |
| [639–642](../../src/extension.ts#L639) | `callback de connect (switch-workspace)` | `_nativeInteractionCoordinator.beginWorkspaceSwitch`, `global.get_window_actors`, `_enabled` |
| [643–645](../../src/extension.ts#L643) | `callback de connect (switch-workspace-complete)` | `_nativeInteractionCoordinator.completeWorkspaceSwitch` |
| [652–654](../../src/extension.ts#L652) | `enable.deferOverviewStyle` | `imports.gi.Meta.is_wayland_compositor` |
| [655–674](../../src/extension.ts#L655) | `callback de connect (showing)` | `CinnamonAdapter.isPanelHiddenOrDisabled`, `_nativeInteractionCoordinator.beginShellTransition`, `deferOverviewStyle`, `_nativeInteractionCoordinator.syncShellView`, `_getTargetPanels`, `_panelKey`, `_panelPositionName` |
| [659](../../src/extension.ts#L659) | `callback de some` | Operação local no escopo indicado |
| [676](../../src/extension.ts#L676) | `callback de connect (shown)` | `_nativeInteractionCoordinator.settleOverviewStyle` |
| [677–678](../../src/extension.ts#L677) | `callback de connect (hiding)` | `_nativeInteractionCoordinator.markShellTransitionHiding`, `deferOverviewStyle` |
| [679](../../src/extension.ts#L679) | `callback de connect (hidden)` | `_nativeInteractionCoordinator.completeShellTransition` |
| [683](../../src/extension.ts#L683) | `callback de connect (monitors-changed)` | `_nativeInteractionCoordinator.onPanelTopologyChanged` |
| [684](../../src/extension.ts#L684) | `callback de connect (monitors-changed)` | `_nativeInteractionCoordinator.onPanelTopologyChanged` |
| [685](../../src/extension.ts#L685) | `callback de connect (changed::panels-enabled)` | `_nativeInteractionCoordinator.onPanelTopologyChanged` |
| [687–695](../../src/extension.ts#L687) | `callback de connect (changed::panels-height)` | `_nativeInteractionCoordinator.scheduleRebuild`, `_panelHeightManager.writing` |
| [696–699](../../src/extension.ts#L696) | `callback de connect (changed::panel-edit-mode)` | `_panelRuntimeObserver.cancelGeometrySettles`, `_nativeInteractionCoordinator.onPanelEditModeChanged` |
| [700–704](../../src/extension.ts#L700) | `enable.onThemeChanged` | `_nativeInteractionCoordinator.scheduleRebuild`, `_enabled`, `_themeDirty` |
| [716–762](../../src/extension.ts#L716) | `disable` | `_diagnosticsBus?.unexport`, `global.logError`, `_nativeInteractionCoordinator.cancelAll`, `_updateScheduler.cancel`, `_panelRuntimeObserver.cancelGeometrySettles`, `_panelRuntimeObserver.cancelAutohideReconciles`, `_diagnosticsWriter.cancel` |

**[Linhas 764–1007](../../src/extension.ts#L764).** Mudanças por perfil, migração legada, altura e política do arredondamento de janelas. Perfil escolhido preservado após a interação real. Mosaico e XWayland em sessão.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [764–769](../../src/extension.ts#L764) | `_onSettingsChanged` | `_syncWindowRounder`, `_syncAllPanels` |
| [771–777](../../src/extension.ts#L771) | `_onPanelMenuSettingsChanged` | `_panelContextMenuIntegration.sync`, `_getPanels`, `_enabled` |
| [775](../../src/extension.ts#L775) | `callback de filter` | `_isSupportedPanel` |
| [779–788](../../src/extension.ts#L779) | `_onLegacyPanelSettingChanged` | `_ensurePanelProfiles`, `_syncAllPanels`, `_enabled`, `panelProfilesJson` |
| [790–825](../../src/extension.ts#L790) | `_onProfilesChanged` | `PanelProfiles.parseDocument`, `global.logError`, `_ensurePanelProfiles`, `_writeDiagnostics`, `_invalidateProfileApplicationState`, `_nativeInteractionCoordinator.syncPanelEditPreview`, `_syncAllPanels` |
| [821](../../src/extension.ts#L821) | `callback de from` | Operação local no escopo indicado |
| [827–838](../../src/extension.ts#L827) | `_invalidateProfileApplicationState` | `state.panelId`, `state.lastStyle`, `state.lastOpacity`, `state.lastProfileSignature`, `state.nativePolicySynced`, `state.lastStrutGeometry`, `state.lastReservationMode` |
| [840–879](../../src/extension.ts#L840) | `_legacyPanelValues` | `PanelProfiles.normalizeValues`, `normalOpacity`, `adaptiveEnabled`, `windowOpacity`, `touchTolerance`, `transitionDuration`, `customHeightEnabled` |
| [881–900](../../src/extension.ts#L881) | `_savePanelProfiles` | `PanelProfiles.serializeDocument`, `saveSetting`, `PanelProfiles.parseDocument`, `settings?.getValue`, `global.logError`, `panelProfilesJson`, `_profilesDoc` |
| [902–907](../../src/extension.ts#L902) | `_mainPanelId` | `_panelKey`, `panels.length` |
| [909–958](../../src/extension.ts#L909) | `_ensurePanelProfiles` | `_getPanels`, `PanelProfiles.parseDocument`, `global.logError`, `_mainPanelId`, `_panelKey`, `_legacyPanelValues`, `_panelPositionName` |
| [912](../../src/extension.ts#L912) | `callback de filter` | `_isSupportedPanel` |
| [960–963](../../src/extension.ts#L960) | `_getPanelProfile` | `_panelKey`, `PanelProfiles.normalizeProfile` |
| [965–994](../../src/extension.ts#L965) | `_syncWindowRounder` | `_rounder.destroy`, `require`, `Module.WindowRounder`, `_rounder.configure`, `clamp`, `global.logError`, `windowCornersEnabled` |
| [978](../../src/extension.ts#L978) | `callback inline` | `_queueUpdate` |
| [996–1006](../../src/extension.ts#L996) | `_onNativeStrutSettingsChanged` | `_strutWorkareaManager.invalidateNativePolicyCache`, `_queueUpdate`, `_enabled`, `state.nativeStrutDirty` |

**[Linhas 1008–1158](../../src/extension.ts#L1008).** Invalidação por movimento/resize, filas por painel, manutenção de identidade e sincronização. Deltas de chamadas e escritas cobertos por testes de desempenho e sessão.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [1008–1049](../../src/extension.ts#L1008) | `_queueWindowUpdate` | `_windowTracker.affectedMonitors`, `_windowTracker.getLastFrameRect`, `_windowTracker.noteGeometryChange`, `_queueUpdate`, `_getTargetPanels`, `_panelKey`, `_windowTracker.isRelevantWindow` |
| [1051–1060](../../src/extension.ts#L1051) | `_queueUpdate` | `_updateScheduler.queue`, `_panelOwnership.isCinnamonOwned`, `_panelRuntimeObserver.scheduleContentSettle` |
| [1062–1064](../../src/extension.ts#L1062) | `_getPanels` | `CinnamonAdapter.getPanels` |
| [1066–1068](../../src/extension.ts#L1066) | `_isHorizontalPanel` | `panel.panelPosition`, `Panel.PanelLoc.top`, `Panel.PanelLoc.bottom` |
| [1070–1072](../../src/extension.ts#L1070) | `_isVerticalPanel` | `panel.panelPosition`, `Panel.PanelLoc.left`, `Panel.PanelLoc.right` |
| [1074–1076](../../src/extension.ts#L1074) | `_isSupportedPanel` | `_isHorizontalPanel`, `_isVerticalPanel` |
| [1078–1083](../../src/extension.ts#L1078) | `_panelPositionName` | `panel.panelPosition`, `Panel.PanelLoc.top`, `Panel.PanelLoc.left`, `Panel.PanelLoc.right` |
| [1085–1094](../../src/extension.ts#L1085) | `_getTargetPanels` | `_ensurePanelProfiles`, `_getPanels` |
| [1088–1093](../../src/extension.ts#L1088) | `callback de filter` | `_isSupportedPanel`, `_panelKey`, `profile.enabled` |
| [1096–1108](../../src/extension.ts#L1096) | `_panelKey` | `panel.panelId` |
| [1110–1117](../../src/extension.ts#L1110) | `_getCurrentPanelById` | `_getPanels`, `_panelKey` |
| [1119–1127](../../src/extension.ts#L1119) | `_refreshNativeThemeState` | `_getCurrentPanelById`, `_styleEngine.refreshNativeTheme`, `state.panelId`, `state.actor`, `_themeDirty` |
| [1129–1157](../../src/extension.ts#L1129) | `_syncAllPanels` | `GLib.get_monotonic_time`, `_nativeInteractionCoordinator.deferSync`, `_updateScheduler.clearPending`, `_panelContextMenuIntegration.sync`, `_getPanels`, `_panelSyncCoordinator.syncAll`, `_enabled` |
| [1145](../../src/extension.ts#L1145) | `callback de filter` | `_isSupportedPanel` |

**[Linhas 1159–1358](../../src/extension.ts#L1159).** Restauração, exportação de diagnóstico, contadores e pontos de entrada do loader. Cleanup e contadores conferidos com testes locais e telemetria de sessão.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [1159–1191](../../src/extension.ts#L1159) | `_restorePanel` | `CinnamonAdapter.restorePanelLayout`, `_panelRuntimeObserver.cancelAutohideReconcile`, `_nativeAutohideBridge.restore`, `_strutWorkareaManager.destroyReservation`, `_panelHeightManager.restore`, `global.logError`, `_panelGeometryManager.needsNativeReconcile` |
| [1193–1215](../../src/extension.ts#L1193) | `_restoreAllPanels` | `CinnamonAdapter.restoreAllPanelLayouts`, `_getCurrentPanelById`, `_restorePanel`, `_panelRuntimeObserver.forgetPanel`, `_nativeAutohideBridge.forget`, `_panelHeightManager.restoreById`, `_panelStateManager.disposeWithoutPanel` |
| [1217–1221](../../src/extension.ts#L1217) | `_writeDiagnostics` | `_diagnosticsWriter.schedule`, `_enabled` |
| [1220](../../src/extension.ts#L1220) | `callback de schedule` | `_buildDiagnosticsJson`, `_diagnosticsBus` |
| [1223–1238](../../src/extension.ts#L1223) | `_exportDiagnostics` | `Gio.DBusExportedObject.wrapJSObject`, `endpoint.export`, `global.logError`, `Gio.DBusExportedObject`, `Gio.DBus?.session`, `Gio.DBus.session`, `_diagnosticsBus` |
| [1228](../../src/extension.ts#L1228) | `_exportDiagnostics.GetDiagnostics` | `_buildDiagnosticsJson` |
| [1229–1230](../../src/extension.ts#L1229) | `_exportDiagnostics.GetApplicationRadiusLimit` | `_styleEngine.applicationRadiusLimit`, `_enabled` |
| [1240–1340](../../src/extension.ts#L1240) | `_buildDiagnosticsJson` | `_styleEngine.applicationRadiusLimit`, `_getTargetPanels`, `_panelOwnership.snapshot`, `_nativeInteractionCoordinator.snapshot`, `_panelRuntimeObserver.snapshot`, `_panelHeightManager.readBaselines`, `clamp` |
| [1250](../../src/extension.ts#L1250) | `callback de sort` | `String(a.panelId).localeCompare`, `a.panelId`, `b.panelId` |
| [1252](../../src/extension.ts#L1252) | `callback de map` | `CinnamonAdapter.getPanelDndDiagnostics` |
| [1321](../../src/extension.ts#L1321) | `callback de every` | `panel.integrityOk` |
| [1322](../../src/extension.ts#L1322) | `callback de filter` | `panel.integrityOk` |
| [1322–1324](../../src/extension.ts#L1322) | `callback de map` | `panel.panelId`, `panel.integrityWarnings` |
| [1346–1348](../../src/extension.ts#L1346) | `init` | `(AdaptivePanel as unknown as AP.ControllerConstructor)` |
| [1350–1353](../../src/extension.ts#L1350) | `enable` | `extension.enable` |
| [1355–1358](../../src/extension.ts#L1355) | `disable` | `extension.disable` |

### src/geometryEngine.ts

[Arquivo](../../src/geometryEngine.ts#L1) · 160 linhas · 8 rotinas e callbacks listados

**[Linhas 1–43](../../src/geometryEngine.ts#L1).** Normalização numérica, espessura e bounds do painel nativo. Casos horizontais e verticais em `test-geometry-engine`.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [10–15](../../src/geometryEngine.ts#L10) | `clamp` | Operação local no escopo indicado |
| [17–20](../../src/geometryEngine.ts#L17) | `integer` | Operação local no escopo indicado |
| [22–24](../../src/geometryEngine.ts#L22) | `positive` | `integer` |
| [26–42](../../src/geometryEngine.ts#L26) | `nativePanelGeometry` | `positive`, `integer`, `input.monitor`, `input.thickness`, `input.position`, `monitor.y`, `monitor.height` |

**[Linhas 44–137](../../src/geometryEngine.ts#L44).** Comprimento em percentual, pixels e conteúdo, alinhamento, margens e clamp no monitor. Geometria do perfil real e modos pixels/conteúdo na rodada vertical anterior.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [44–136](../../src/geometryEngine.ts#L44) | `desiredPanelGeometry` | `positive`, `integer`, `clamp`, `input.monitor`, `input.nativeGeometry`, `input.prefs`, `input.horizontal` |

**[Linhas 138–160](../../src/geometryEngine.ts#L138).** Assinatura e igualdade de retângulos e teste de contato com tolerância. Limites e geometrias equivalentes nos testes puros.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [138–140](../../src/geometryEngine.ts#L138) | `geometryKey` | `geometry.x`, `geometry.y`, `geometry.width`, `geometry.height` |
| [142–147](../../src/geometryEngine.ts#L142) | `geometryEquals` | `geometryKey` |
| [149–152](../../src/geometryEngine.ts#L149) | `rectsTouchOrOverlap` | `a.x`, `b.x`, `b.width`, `a.width`, `a.y`, `b.y`, `b.height` |

### src/i18n.ts

[Arquivo](../../src/i18n.ts#L1) · 20 linhas · 1 rotinas e callbacks listados

**[Linhas 1–20](../../src/i18n.ts#L1).** Gettext pelo domínio do UUID e fallback do Cinnamon. Extração, catálogos e CJS validados na CI.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [11–18](../../src/i18n.ts#L11) | `_` | `Gettext.dgettext` |

### src/nativeAutohideBridge.ts

[Arquivo](../../src/nativeAutohideBridge.ts#L1) · 511 linhas · 23 rotinas e callbacks listados

**[Linhas 1–157](../../src/nativeAutohideBridge.ts#L1).** Instalação dos hooks de hit-test, visibilidade, show/hide, aceitação da geometria nativa. Auto-ocultar e modo inteligente exercitados na sessão anterior do mesmo build.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [40–42](../../src/nativeAutohideBridge.ts#L40) | `NativeAutohideBridge.constructor` | `_options` |
| [44–156](../../src/nativeAutohideBridge.ts#L44) | `NativeAutohideBridge.sync` | `restore`, `_options.getNativeAutohideMode`, `_refreshNativeBindings`, `Object.prototype.hasOwnProperty.call`, `previous.panelId`, `panel.panelId`, `prefs.edgeOffsetEnabled` |
| [109–120](../../src/nativeAutohideBridge.ts#L109) | `NativeAutohideBridge.sync.patchedMouseOnPanel` | `originalMouse.call`, `bridge._pointerInFloatingCorridor`, `bridge._syncGapWatch` |
| [124–128](../../src/nativeAutohideBridge.ts#L124) | `NativeAutohideBridge.sync.patchedUpdatePanelVisibility` | `bridge._updateFloatingVisibility`, `originalUpdate.call`, `Main?.overview?.visible`, `Main?.expo?.visible` |
| [134–140](../../src/nativeAutohideBridge.ts#L134) | `NativeAutohideBridge.sync.patchedShowPanel` | `originalShow.call`, `bridge._runNativeShowWithFloatingTarget` |
| [145–148](../../src/nativeAutohideBridge.ts#L145) | `NativeAutohideBridge.sync.patchedHidePanel` | `originalHide.call`, `_runNativeShowWithFloatingTarget` |

**[Linhas 158–260](../../src/nativeAutohideBridge.ts#L158).** Restauração, descarte de hooks e substituição das referências mantidas pelo painel. Testes de bindings, ownership e ciclo de vida.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [158–202](../../src/nativeAutohideBridge.ts#L158) | `NativeAutohideBridge.restore` | `_slides.get(panel)`, `_syncGapWatch`, `_refreshNativeBindings`, `_options.onError`, `record.mouseOnPanel`, `panel._mouseOnPanel`, `record.patchedMouseOnPanel` |
| [204–210](../../src/nativeAutohideBridge.ts#L204) | `NativeAutohideBridge.forget` | `restore`, `panel.panelId` |
| [212–216](../../src/nativeAutohideBridge.ts#L212) | `NativeAutohideBridge.clear` | `CinnamonAdapter.getPanels`, `restore` |
| [218–220](../../src/nativeAutohideBridge.ts#L218) | `NativeAutohideBridge.patchedPanelCount` | Operação local no escopo indicado |
| [222–258](../../src/nativeAutohideBridge.ts#L222) | `NativeAutohideBridge._refreshNativeBindings` | `Object.getPrototypeOf`, `replace`, `currentUpdate.call`, `panel._processPanelAutoHide`, `_options.onError`, `panel._signalManager`, `panel._updatePanelVisibility` |
| [232–247](../../src/nativeAutohideBridge.ts#L232) | `NativeAutohideBridge._refreshNativeBindings.replace` | `object.connect`, `object.is_finalized`, `manager.getSignals`, `currentUpdate.bind`, `object.disconnect` |

**[Linhas 261–404](../../src/nativeAutohideBridge.ts#L261).** Alvo adaptado para show, fade, slide por translação e cancelamento. Interação por ponteiro e recálculo nativo. Geometria precisa voltar ao alvo quando revelada.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [261–348](../../src/nativeAutohideBridge.ts#L261) | `NativeAutohideBridge._runNativeShowWithFloatingTarget` | `CinnamonAdapter.getPanelZones`, `original.call`, `Object.prototype.hasOwnProperty.call`, `_options.panelPositionName`, `restore`, `panel.actor`, `actor.ease` |
| [326–332](../../src/nativeAutohideBridge.ts#L326) | `NativeAutohideBridge._runNativeShowWithFloatingTarget.fadeIn` | `ease.call`, `params?.opacity`, `params.duration` |
| [334–338](../../src/nativeAutohideBridge.ts#L334) | `callback de push` | `zone.ease` |
| [350–356](../../src/nativeAutohideBridge.ts#L350) | `NativeAutohideBridge._canSlideWithTranslation` | `Meta.is_wayland_compositor`, `CinnamonAdapter.isPointerBusy`, `actor.get_transition`, `property.replace`, `panel._shouldClipPanel`, `actor.remove_transition`, `Main?.overview?.visible` |
| [358–403](../../src/nativeAutohideBridge.ts#L358) | `NativeAutohideBridge._slidePanel` | `CinnamonAdapter.setPanelSlideActive`, `ease.call`, `property.replace`, `stop`, `_options.onError`, `tween.onStopped` |
| [369–383](../../src/nativeAutohideBridge.ts#L369) | `NativeAutohideBridge._slidePanel.stop` | `CinnamonAdapter.setPanelSlideActive`, `actor.is_finalized`, `actor.remove_transition`, `complete`, `panel._destroyed` |

**[Linhas 405–511](../../src/nativeAutohideBridge.ts#L405).** Observação do corredor, limites por aresta, decisão de visibilidade e interseção com foco. APT-01. A política flutuante ignora o estado elevado do Cinnamon 6.8.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [405–434](../../src/nativeAutohideBridge.ts#L405) | `NativeAutohideBridge._syncGapWatch` | `Meta.is_wayland_compositor`, `Mainloop.source_remove`, `Mainloop.timeout_add`, `record.gapWatch`, `global.get_pointer` |
| [415–432](../../src/nativeAutohideBridge.ts#L415) | `callback de timeout_add` | `CinnamonAdapter.isPanelHiddenOrDisabled`, `CinnamonAdapter.getActorHeight`, `actor.is_finalized`, `readPointer.call`, `_pointerInFloatingCorridor`, `panel._updatePanelVisibility`, `record.gapWatch` |
| [436–467](../../src/nativeAutohideBridge.ts#L436) | `NativeAutohideBridge._pointerInFloatingCorridor` | `CinnamonAdapter.getCachedPanelGeometry`, `global.display.get_monitor_geometry`, `global.get_pointer`, `_options.panelPositionName`, `panel.monitorIndex`, `rect.x`, `rect.width` |
| [469–503](../../src/nativeAutohideBridge.ts#L469) | `NativeAutohideBridge._updateFloatingVisibility` | `CinnamonAdapter.getCachedPanelGeometry`, `_options.getNativeAutohideMode`, `panel._mouseOnPanel`, `panel._panelHasOpenMenus`, `focus.get_window_type`, `focus.get_monitor`, `focus.get_frame_rect` |
| [505–508](../../src/nativeAutohideBridge.ts#L505) | `NativeAutohideBridge._rectsOverlap` | `a.x`, `b.x`, `a.width`, `b.width`, `a.y`, `b.y`, `a.height` |

### src/nativeInteractionCoordinator.ts

[Arquivo](../../src/nativeInteractionCoordinator.ts#L1) · 579 linhas · 58 rotinas e callbacks listados

**[Linhas 1–139](../../src/nativeInteractionCoordinator.ts#L1).** Marcadores de animação da área de trabalho, getters, estado inicial e tarefas adiadas de perfil. Testes de suspensão, concorrência e cancelamento de callbacks.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [18–21](../../src/nativeInteractionCoordinator.ts#L18) | `hasWorkspaceAnimationMarker` | `actor.is_finalized`, `actor.is_destroyed`, `actor.origX`, `actor.origY` |
| [23–25](../../src/nativeInteractionCoordinator.ts#L23) | `hasWorkspaceMotion` | `hasWorkspaceAnimationMarker`, `actor.get_transition` |
| [55–57](../../src/nativeInteractionCoordinator.ts#L55) | `NativeInteractionCoordinator.constructor` | `_options` |
| [59](../../src/nativeInteractionCoordinator.ts#L59) | `NativeInteractionCoordinator.panelEditModeActive` | Operação local no escopo indicado |
| [60](../../src/nativeInteractionCoordinator.ts#L60) | `NativeInteractionCoordinator.panelEditPreviewSync` | Operação local no escopo indicado |
| [61](../../src/nativeInteractionCoordinator.ts#L61) | `NativeInteractionCoordinator.shellViewSync` | Operação local no escopo indicado |
| [62](../../src/nativeInteractionCoordinator.ts#L62) | `NativeInteractionCoordinator.overviewStyleDeferred` | Operação local no escopo indicado |
| [63](../../src/nativeInteractionCoordinator.ts#L63) | `NativeInteractionCoordinator.rebuildPending` | `_rebuildId` |
| [64](../../src/nativeInteractionCoordinator.ts#L64) | `NativeInteractionCoordinator.rebuildSourceId` | Operação local no escopo indicado |
| [65](../../src/nativeInteractionCoordinator.ts#L65) | `NativeInteractionCoordinator.profileSettleSourceId` | Operação local no escopo indicado |
| [66](../../src/nativeInteractionCoordinator.ts#L66) | `NativeInteractionCoordinator.workspaceSettleSourceId` | Operação local no escopo indicado |
| [67](../../src/nativeInteractionCoordinator.ts#L67) | `NativeInteractionCoordinator.workspaceCompletionLatchSourceId` | Operação local no escopo indicado |
| [68](../../src/nativeInteractionCoordinator.ts#L68) | `NativeInteractionCoordinator.shellSettleSourceId` | Operação local no escopo indicado |
| [69](../../src/nativeInteractionCoordinator.ts#L69) | `NativeInteractionCoordinator.panelTopologySettleSourceId` | Operação local no escopo indicado |
| [70](../../src/nativeInteractionCoordinator.ts#L70) | `NativeInteractionCoordinator.deferredRebuildReason` | Operação local no escopo indicado |
| [72–76](../../src/nativeInteractionCoordinator.ts#L72) | `NativeInteractionCoordinator.initialize` | `_options.readPanelEditMode`, `_options.ownership.acquire`, `_panelEditModeActive` |
| [78–95](../../src/nativeInteractionCoordinator.ts#L78) | `NativeInteractionCoordinator.cancelAll` | `cancelRebuild`, `cancelProfileSettledSync`, `cancelWorkspaceSync`, `cancelWorkspaceCompletionLatch`, `_stopWatchingWorkspaceAnimation`, `cancelShellSettledSync`, `_cancelOverviewStyleSync` |
| [97–131](../../src/nativeInteractionCoordinator.ts#L97) | `NativeInteractionCoordinator.scheduleProfileSettledSync` | `cancelProfileSettledSync`, `Mainloop.timeout_add`, `_profileSettlePanelIds`, `_profileSettleId` |
| [107–129](../../src/nativeInteractionCoordinator.ts#L107) | `callback de timeout_add` | `CinnamonAdapter.isPointerBusy`, `_options.isEnabled`, `syncPanelEditPreview`, `syncShellView`, `_options.syncAll`, `_options.onError`, `_profileSettleId` |
| [122](../../src/nativeInteractionCoordinator.ts#L122) | `callback de from` | `SchedulerModule.DIRTY_ALL` |
| [133–138](../../src/nativeInteractionCoordinator.ts#L133) | `NativeInteractionCoordinator.cancelProfileSettledSync` | `Mainloop.source_remove`, `_profileSettleId`, `_profileSettlePanelIds` |

**[Linhas 140–260](../../src/nativeInteractionCoordinator.ts#L140).** Edição nativa, prévia e views do shell, suspensão e reconciliação após devolução. Visão geral, edição e sobreposição exercitadas na sessão.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [140–159](../../src/nativeInteractionCoordinator.ts#L140) | `NativeInteractionCoordinator.onPanelEditModeChanged` | `_options.isEnabled`, `_options.readPanelEditMode`, `_options.ownership.acquire`, `_options.updateScheduler.cancel`, `_options.writeDiagnostics`, `_options.ownership.release`, `reconcileAfterOwnership` |
| [161–179](../../src/nativeInteractionCoordinator.ts#L161) | `NativeInteractionCoordinator.syncPanelEditPreview` | `CinnamonAdapter.isPointerBusy`, `_options.isEnabled`, `scheduleProfileSettledSync`, `_options.syncAll`, `_panelEditModeActive`, `_panelEditPreviewSync`, `SchedulerModule.DIRTY_GEOMETRY` |
| [181–193](../../src/nativeInteractionCoordinator.ts#L181) | `NativeInteractionCoordinator.syncShellView` | `_options.isEnabled`, `_options.syncAll`, `_options.onError`, `_shellViewSync` |
| [195–239](../../src/nativeInteractionCoordinator.ts#L195) | `NativeInteractionCoordinator.deferSync` | `CinnamonAdapter.isPointerBusy`, `scheduleProfileSettledSync`, `_options.ownership.isCinnamonOwned`, `_options.updateScheduler.markGlobal`, `_options.updateScheduler.markPanel`, `_options.invalidateWindowSnapshot`, `_options.writeDiagnostics` |
| [202–203](../../src/nativeInteractionCoordinator.ts#L202) | `callback de every` | Operação local no escopo indicado |
| [241–259](../../src/nativeInteractionCoordinator.ts#L241) | `NativeInteractionCoordinator.reconcileAfterOwnership` | `_options.isEnabled`, `_options.ownership.isCinnamonOwned`, `syncShellView`, `_options.watchExistingWindows`, `scheduleRebuild`, `_options.syncAll`, `_options.onError` |

**[Linhas 261–390](../../src/nativeInteractionCoordinator.ts#L261).** Início, término, latch, observação e settle da troca de workspace. Workspace real e testes de interrupção/sequência.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [261–284](../../src/nativeInteractionCoordinator.ts#L261) | `NativeInteractionCoordinator.beginWorkspaceSwitch` | `_options.isEnabled`, `_stopWatchingWorkspaceAnimation`, `cancelWorkspaceCompletionLatch`, `_finishWorkspaceSwitch`, `_options.ownership.acquire`, `cancelWorkspaceSync`, `_options.updateScheduler.cancel` |
| [266–267](../../src/nativeInteractionCoordinator.ts#L266) | `callback de filter` | `hasWorkspaceAnimationMarker`, `hasWorkspaceMotion` |
| [286–306](../../src/nativeInteractionCoordinator.ts#L286) | `NativeInteractionCoordinator.completeWorkspaceSwitch` | `_options.isEnabled`, `cancelWorkspaceCompletionLatch`, `Mainloop.timeout_add`, `_finishWorkspaceSwitch`, `_workspaceSwitching`, `_workspaceCompletionLatched`, `_workspaceCompletionLatchId` |
| [293–298](../../src/nativeInteractionCoordinator.ts#L293) | `callback de timeout_add` | `_workspaceCompletionLatchId`, `_workspaceCompletionLatched` |
| [308–314](../../src/nativeInteractionCoordinator.ts#L308) | `NativeInteractionCoordinator._finishWorkspaceSwitch` | `_stopWatchingWorkspaceAnimation`, `_options.ownership.release`, `_options.watchExistingWindows`, `scheduleWorkspaceSync`, `_workspaceSwitching` |
| [316–345](../../src/nativeInteractionCoordinator.ts#L316) | `NativeInteractionCoordinator._watchWorkspaceAnimation` | `_options.signals.connect`, `checkAfterSignal`, `_workspaceAnimation` |
| [319–335](../../src/nativeInteractionCoordinator.ts#L319) | `NativeInteractionCoordinator._watchWorkspaceAnimation.checkAfterSignal` | `Mainloop.idle_add`, `_workspaceAnimation`, `watch.idle` |
| [324–334](../../src/nativeInteractionCoordinator.ts#L324) | `callback de idle_add` | `_options.isEnabled`, `hasWorkspaceAnimationMarker`, `_finishWorkspaceSwitch`, `_workspaceAnimation`, `watch.idle` |
| [339–342](../../src/nativeInteractionCoordinator.ts#L339) | `callback de connect (destroy)` | `checkAfterSignal` |
| [347–355](../../src/nativeInteractionCoordinator.ts#L347) | `NativeInteractionCoordinator._stopWatchingWorkspaceAnimation` | `_options.signals.disconnectGroup`, `Mainloop.source_remove`, `_workspaceAnimation`, `watch.idle` |
| [357–373](../../src/nativeInteractionCoordinator.ts#L357) | `NativeInteractionCoordinator.scheduleWorkspaceSync` | `_options.isEnabled`, `cancelWorkspaceSync`, `_options.ownership.acquire`, `Mainloop.timeout_add`, `_workspaceSwitching`, `_workspaceSettleId` |
| [363–371](../../src/nativeInteractionCoordinator.ts#L363) | `callback de timeout_add` | `_options.ownership.release`, `_options.isEnabled`, `reconcileAfterOwnership`, `_workspaceSettleId` |
| [375–381](../../src/nativeInteractionCoordinator.ts#L375) | `NativeInteractionCoordinator.cancelWorkspaceSync` | `Mainloop.source_remove`, `_options.ownership.release`, `_workspaceSettleId` |
| [383–389](../../src/nativeInteractionCoordinator.ts#L383) | `NativeInteractionCoordinator.cancelWorkspaceCompletionLatch` | `Mainloop.source_remove`, `_workspaceCompletionLatched`, `_workspaceCompletionLatchId` |

**[Linhas 391–483](../../src/nativeInteractionCoordinator.ts#L391).** Entrada e saída de Overview/Expo, adiamento de estilo e settle. Visão geral nativa, integração com Modern Overview na sessão e fixtures.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [391–403](../../src/nativeInteractionCoordinator.ts#L391) | `NativeInteractionCoordinator.beginShellTransition` | `_options.isEnabled`, `_cancelOverviewStyleSync`, `_options.ownership.acquire`, `_options.ownership.release`, `cancelShellSettledSync`, `_options.updateScheduler.cancel`, `_overviewStyleDeferred` |
| [405–415](../../src/nativeInteractionCoordinator.ts#L405) | `NativeInteractionCoordinator.markShellTransitionHiding` | `_options.isEnabled`, `_cancelOverviewStyleSync`, `_options.ownership.acquire`, `syncShellView`, `_overviewStyleDeferred` |
| [417–433](../../src/nativeInteractionCoordinator.ts#L417) | `NativeInteractionCoordinator.settleOverviewStyle` | `Mainloop.timeout_add`, `_overviewStyleDeferred`, `_overviewStyleSettleId` |
| [422–431](../../src/nativeInteractionCoordinator.ts#L422) | `callback de timeout_add` | `_options.isEnabled`, `syncShellView`, `_overviewStyleSettleId`, `_overviewStyleDeferred`, `SchedulerModule.DIRTY_STYLE` |
| [435–440](../../src/nativeInteractionCoordinator.ts#L435) | `NativeInteractionCoordinator._cancelOverviewStyleSync` | `Mainloop.source_remove`, `_overviewStyleSettleId`, `_overviewStyleDeferred` |
| [442–454](../../src/nativeInteractionCoordinator.ts#L442) | `NativeInteractionCoordinator.completeShellTransition` | `_options.isEnabled`, `_cancelOverviewStyleSync`, `_options.ownership.release`, `syncShellView`, `scheduleShellSettledSync`, `_shellTransitionSources.size` |
| [456–474](../../src/nativeInteractionCoordinator.ts#L456) | `NativeInteractionCoordinator.scheduleShellSettledSync` | `_options.isEnabled`, `cancelShellSettledSync`, `_options.ownership.acquire`, `Mainloop.timeout_add`, `_shellSettleId` |
| [462–472](../../src/nativeInteractionCoordinator.ts#L462) | `callback de timeout_add` | `_options.ownership.release`, `_options.isEnabled`, `reconcileAfterOwnership`, `_shellSettleId`, `_shellTransitionSources.size` |
| [476–482](../../src/nativeInteractionCoordinator.ts#L476) | `NativeInteractionCoordinator.cancelShellSettledSync` | `Mainloop.source_remove`, `_options.ownership.release`, `_shellSettleId` |

**[Linhas 484–579](../../src/nativeInteractionCoordinator.ts#L484).** Mudança de topologia, rebuild adiado, cancelamento e diagnóstico. Substituição simulada. Hotplug físico e escalas distintas pendentes.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [484–506](../../src/nativeInteractionCoordinator.ts#L484) | `NativeInteractionCoordinator.onPanelTopologyChanged` | `_options.isEnabled`, `_options.prepareTopologyChange`, `_options.updateScheduler.cancel`, `cancelRebuild`, `cancelPanelTopologySettle`, `_options.ownership.acquire`, `Mainloop.timeout_add` |
| [493–503](../../src/nativeInteractionCoordinator.ts#L493) | `callback de timeout_add` | `_options.ownership.release`, `_options.isEnabled`, `scheduleRebuild`, `syncShellView`, `_panelTopologySettleId` |
| [508–514](../../src/nativeInteractionCoordinator.ts#L508) | `NativeInteractionCoordinator.cancelPanelTopologySettle` | `Mainloop.source_remove`, `_options.ownership.release`, `_panelTopologySettleId` |
| [516–550](../../src/nativeInteractionCoordinator.ts#L516) | `NativeInteractionCoordinator.scheduleRebuild` | `_options.isEnabled`, `_options.ownership.isCinnamonOwned`, `deferForOwnership`, `cancelRebuild`, `Mainloop.timeout_add`, `_rebuildId` |
| [519–525](../../src/nativeInteractionCoordinator.ts#L519) | `NativeInteractionCoordinator.scheduleRebuild.deferForOwnership` | `_options.updateScheduler.markGlobal`, `_options.invalidateWindowSnapshot`, `_options.writeDiagnostics`, `_deferredRebuildReason`, `_options.metrics.ownershipDeferrals`, `SchedulerModule.DIRTY_ALL` |
| [533–548](../../src/nativeInteractionCoordinator.ts#L533) | `callback de timeout_add` | `_options.isEnabled`, `_options.ownership.isCinnamonOwned`, `deferForOwnership`, `_options.performRebuild`, `_options.onError`, `_rebuildId` |
| [552–557](../../src/nativeInteractionCoordinator.ts#L552) | `NativeInteractionCoordinator.cancelRebuild` | `Mainloop.source_remove`, `_rebuildId` |
| [559–576](../../src/nativeInteractionCoordinator.ts#L559) | `NativeInteractionCoordinator.snapshot` | `_profileSettleId`, `_rebuildId`, `_deferredRebuildReason`, `_workspaceSwitching`, `_workspaceSettleId`, `_workspaceCompletionLatched`, `_shellTransitionSources.size` |

### src/panelContextMenuIntegration.ts

[Arquivo](../../src/panelContextMenuIntegration.ts#L1) · 157 linhas · 14 rotinas e callbacks listados

**[Linhas 1–46](../../src/panelContextMenuIntegration.ts#L1).** Identificação de ícone/UUID e mapa dos menus geridos. Contrato de popup e menu nativo cruzado com 6.8.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [19–26](../../src/panelContextMenuIntegration.ts#L19) | `resolveSettingsIcon` | `Gtk?.IconTheme?.get_default`, `theme.has_icon` |
| [43–45](../../src/panelContextMenuIntegration.ts#L43) | `PanelContextMenuIntegration.constructor` | `_options` |

**[Linhas 47–123](../../src/panelContextMenuIntegration.ts#L47).** Inserção de itens e ação para configurar painel/gerenciador de processos. Menu nativo por clique real. Disponibilidade do executável e layout em fixture.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [47–55](../../src/panelContextMenuIntegration.ts#L47) | `PanelContextMenuIntegration.sync` | `forget`, `ensure` |
| [48](../../src/panelContextMenuIntegration.ts#L48) | `callback de map` | `panel.panelId` |
| [57–122](../../src/panelContextMenuIntegration.ts#L57) | `PanelContextMenuIntegration.ensure` | `_options.signals.connect`, `_options.signals.disconnectGroup`, `CinnamonAdapter.getPanelContextMenu`, `CinnamonAdapter.getPanelContextMenuInsertPositionBeforeLast`, `_isItemDestroyed`, `_options.showProcessManager`, `_processManagerAvailable` |
| [83](../../src/panelContextMenuIntegration.ts#L83) | `callback de connect (destroy)` | Operação local no escopo indicado |
| [84–90](../../src/panelContextMenuIntegration.ts#L84) | `callback de connect (activate)` | `_options.selectPanel`, `Util.spawn`, `_options.onError`, `_options.uuid` |
| [94](../../src/panelContextMenuIntegration.ts#L94) | `callback de connect (destroy)` | Operação local no escopo indicado |
| [95–98](../../src/panelContextMenuIntegration.ts#L95) | `callback de connect (activate)` | `Util.spawn`, `_options.onError` |
| [104–107](../../src/panelContextMenuIntegration.ts#L104) | `callback de connect (open-state-changed)` | `ensure` |

**[Linhas 124–157](../../src/panelContextMenuIntegration.ts#L124).** Remoção, destruição de item, limpeza global e verificação de executável. Menu substituído e enable/disable na suíte local.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [124–137](../../src/panelContextMenuIntegration.ts#L124) | `PanelContextMenuIntegration.forget` | `_options.signals.disconnectGroup`, `_isItemDestroyed`, `item.destroy`, `entry.settingsItem`, `entry.processItem` |
| [139–142](../../src/panelContextMenuIntegration.ts#L139) | `PanelContextMenuIntegration.clear` | `forget` |
| [144–150](../../src/panelContextMenuIntegration.ts#L144) | `PanelContextMenuIntegration._processManagerAvailable` | `GLib.find_program_in_path` |
| [152–154](../../src/panelContextMenuIntegration.ts#L152) | `PanelContextMenuIntegration._isItemDestroyed` | Operação local no escopo indicado |

### src/panelGeometryManager.ts

[Arquivo](../../src/panelGeometryManager.ts#L1) · 413 linhas · 13 rotinas e callbacks listados

**[Linhas 1–144](../../src/panelGeometryManager.ts#L1).** Refresh, correção usando cache, proteção de transições e reconciliação incremental. Wrappers e evitar escritas repetidas nos testes de estabilidade.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [5–10](../../src/panelGeometryManager.ts#L5) | `clamp` | Operação local no escopo indicado |
| [22–24](../../src/panelGeometryManager.ts#L22) | `PanelGeometryManager.constructor` | `_options` |
| [26–40](../../src/panelGeometryManager.ts#L26) | `PanelGeometryManager.requestRefresh` | `CinnamonAdapter.getPanelZones`, `_options.isPanelEditModeActive`, `actor.queue_relayout`, `actor.queue_redraw`, `state.actor`, `zones.start`, `zones.center` |
| [42–143](../../src/panelGeometryManager.ts#L42) | `PanelGeometryManager.reassertCached` | `CinnamonAdapter.isPointerBusy`, `CinnamonAdapter.getCachedPanelGeometry`, `CinnamonAdapter.isPanelContextMenuOpen`, `CinnamonAdapter.isPanelHiddenOrDisabled`, `CinnamonAdapter.panelSlideActive`, `CinnamonAdapter.getActorHeight`, `CinnamonAdapter.getActorRect` |

**[Linhas 145–233](../../src/panelGeometryManager.ts#L145).** Referência nativa, detecção de divergência e devolução da geometria. Comparação de retângulos e restauração na suíte e nas sessões anteriores.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [145–191](../../src/panelGeometryManager.ts#L145) | `PanelGeometryManager.nativeGeometry` | `CinnamonAdapter.getCachedPanelGeometry`, `_options.isSupportedPanel`, `global.display.get_monitor_geometry`, `_options.isHorizontalPanel`, `_options.panelHeightManager.getNativeThickness`, `_options.getPanels`, `_options.getPanelState` |
| [193–201](../../src/panelGeometryManager.ts#L193) | `PanelGeometryManager.needsNativeReconcile` | `CinnamonAdapter.getActorRect`, `_options.strutWorkareaManager.getNativeAutohideMode`, `nativeGeometry`, `GeometryEngine.geometryEquals` |
| [203–232](../../src/panelGeometryManager.ts#L203) | `PanelGeometryManager.restoreNative` | `CinnamonAdapter.restorePanelLayout`, `CinnamonAdapter.getActorRect`, `_options.strutWorkareaManager.getNativeAutohideMode`, `nativeGeometry`, `GeometryEngine.geometryEquals`, `actor.set_size`, `actor.set_position` |

**[Linhas 234–369](../../src/panelGeometryManager.ts#L234).** Sincronização de altura/posição/comprimento, modo flutuante e preparo para revelar. Horizontal no perfil real, vertical/pixels/conteúdo na rodada anterior.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [234–356](../../src/panelGeometryManager.ts#L234) | `PanelGeometryManager.sync` | `CinnamonAdapter.syncPanelLayout`, `CinnamonAdapter.restorePanelLayout`, `CinnamonAdapter.isPanelHiddenOrDisabled`, `CinnamonAdapter.getActorHeight`, `CinnamonAdapter.setActorHeight`, `CinnamonAdapter.panelSlideActive`, `CinnamonAdapter.getActorRect` |
| [252–259](../../src/panelGeometryManager.ts#L252) | `callback de syncPanelLayout` | `CinnamonAdapter.isPointerBusy`, `CinnamonAdapter.isDragging`, `CinnamonAdapter.getCachedPanelGeometry`, `_options.isEnabled`, `_options.isPanelEditModeActive`, `state.geometryRepairing`, `state.geometryApplied` |
| [358–368](../../src/panelGeometryManager.ts#L358) | `PanelGeometryManager.prepareReveal` | `CinnamonAdapter.isPointerBusy`, `_options.isEnabled`, `_options.isSyncing`, `_options.isPanelEditModeActive`, `sync`, `reassertCached`, `state.profile?.values` |

**[Linhas 370–413](../../src/panelGeometryManager.ts#L370).** Leitura de bounds/alocação e medição do comprimento natural das zonas. Testes de fit-content e alterações de tamanho/conteúdo.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [370–385](../../src/panelGeometryManager.ts#L370) | `PanelGeometryManager.getActorGeometry` | `CinnamonAdapter.getActorHeight`, `global.display.get_monitor_geometry`, `_options.isHorizontalPanel`, `_options.panelHeightManager.getNativeThickness`, `panel.actor`, `panel.monitorIndex`, `currentActor.x` |
| [387–410](../../src/panelGeometryManager.ts#L387) | `PanelGeometryManager._calculateContentLength` | `CinnamonAdapter.getPanelZones`, `_options.isHorizontalPanel`, `natural`, `clamp`, `zones.start`, `zones.center`, `zones.end` |
| [389–403](../../src/panelGeometryManager.ts#L389) | `PanelGeometryManager._calculateContentLength.natural` | `box.get_preferred_width`, `box.get_preferred_height` |

### src/panelHeightManager.ts

[Arquivo](../../src/panelHeightManager.ts#L1) · 244 linhas · 20 rotinas e callbacks listados

**[Linhas 1–94](../../src/panelHeightManager.ts#L1).** Normalização por entrada, journal, espessura nativa e validação dos dados. GSettings do painel conferido na VM e casos legados/reinício locais.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [12–17](../../src/panelHeightManager.ts#L12) | `clamp` | Operação local no escopo indicado |
| [31–33](../../src/panelHeightManager.ts#L31) | `PanelHeightManager.constructor` | `_options` |
| [35–37](../../src/panelHeightManager.ts#L35) | `PanelHeightManager.writing` | Operação local no escopo indicado |
| [39–44](../../src/panelHeightManager.ts#L39) | `PanelHeightManager.readBaselines` | `_readEntries`, `_originalEntry` |
| [46–48](../../src/panelHeightManager.ts#L46) | `PanelHeightManager._originalEntry` | `entry.original` |
| [50–59](../../src/panelHeightManager.ts#L50) | `PanelHeightManager._validEntry` | `_validBaseline`, `record.original`, `record.applied`, `record.pending` |
| [53](../../src/panelHeightManager.ts#L53) | `callback de every` | Operação local no escopo indicado |
| [61–68](../../src/panelHeightManager.ts#L61) | `PanelHeightManager._validBaseline` | `/^[1-9]\d*$/.test`, `value.split`, `parts.length` |
| [70–89](../../src/panelHeightManager.ts#L70) | `PanelHeightManager._readEntries` | `_options.readJournal`, `_validEntry`, `_options.onError` |
| [91–93](../../src/panelHeightManager.ts#L91) | `PanelHeightManager.getNativeThickness` | `CinnamonAdapter.getNativePanelThickness` |

**[Linhas 95–167](../../src/panelHeightManager.ts#L95).** Aplicação, restauração do valor por painel e precedência da edição nativa. Perfil real com altura 47 e testes de edição externa.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [95–129](../../src/panelHeightManager.ts#L95) | `PanelHeightManager.sync` | `restore`, `_readEntries`, `clamp`, `_getPanelHeightEntry`, `_options.panelKey`, `_validBaseline`, `_options.onError` |
| [131–133](../../src/panelHeightManager.ts#L131) | `PanelHeightManager.restore` | `restoreById`, `_options.panelKey` |
| [135–166](../../src/panelHeightManager.ts#L135) | `PanelHeightManager.restoreById` | `global.settings.get_strv(panels-height)`, `_readEntries`, `Object.prototype.hasOwnProperty.call`, `_originalEntry`, `_validBaseline`, `_options.onError`, `_writePanelHeightEntries` |
| [149](../../src/panelHeightManager.ts#L149) | `callback de find` | `entry.split` |
| [152](../../src/panelHeightManager.ts#L152) | `callback de filter` | `entry.split` |

**[Linhas 168–244](../../src/panelHeightManager.ts#L168).** Persistência do journal e atualização seletiva das entradas de `panels-height`. Preservação de outros painéis e edição idempotente em fixtures.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [168–179](../../src/panelHeightManager.ts#L168) | `PanelHeightManager._writeBaselines` | `_options.readJournal`, `_options.writeJournal`, `_options.onError` |
| [181–194](../../src/panelHeightManager.ts#L181) | `PanelHeightManager._setPersistedNativeHeightEntry` | `_readEntries`, `_validEntry`, `_options.onError`, `_writeBaselines` |
| [196–205](../../src/panelHeightManager.ts#L196) | `PanelHeightManager._getPanelHeightEntry` | `global.settings.get_strv(panels-height)`, `entry.split`, `panel.panelId` |
| [207–221](../../src/panelHeightManager.ts#L207) | `PanelHeightManager._writePanelHeightEntries` | `global.settings.set_strv(panels-height)`, `_options.onError`, `_writing` |
| [223–241](../../src/panelHeightManager.ts#L223) | `PanelHeightManager._setPanelHeightEntry` | `global.settings.get_strv(panels-height)`, `values[i].split`, `_writePanelHeightEntries`, `panel.panelId`, `values.length` |

### src/panelOwnership.ts

[Arquivo](../../src/panelOwnership.ts#L1) · 51 linhas · 7 rotinas e callbacks listados

**[Linhas 1–51](../../src/panelOwnership.ts#L1).** Motivos simultâneos de ownership nativo, liberações independentes e snapshot. Testes por autoridade e sobreposição nativa de edição/visão geral.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [8–10](../../src/panelOwnership.ts#L8) | `PanelOwnership.authority` | `_nativeReasons.size` |
| [12–14](../../src/panelOwnership.ts#L12) | `PanelOwnership.nativeReasons` | `_nativeReasons` |
| [16–22](../../src/panelOwnership.ts#L16) | `PanelOwnership.acquire` | Operação local no escopo indicado |
| [24–29](../../src/panelOwnership.ts#L24) | `PanelOwnership.release` | Operação local no escopo indicado |
| [31–33](../../src/panelOwnership.ts#L31) | `PanelOwnership.isCinnamonOwned` | `_nativeReasons.size` |
| [35–37](../../src/panelOwnership.ts#L35) | `PanelOwnership.clear` | Operação local no escopo indicado |
| [39–44](../../src/panelOwnership.ts#L39) | `PanelOwnership.snapshot` | `authority`, `nativeReasons` |

### src/panelProfiles.ts

[Arquivo](../../src/panelProfiles.ts#L1) · 261 linhas · 12 rotinas e callbacks listados

**[Linhas 1–87](../../src/panelProfiles.ts#L1).** Coerção estrita, limites e defaults do perfil. Paridade com o editor Python para números, booleanos e enums.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [4–9](../../src/panelProfiles.ts#L4) | `scalarNumber` | `/^[+-]?(?:[0-9]+\.?[0-9]*\|\.[0-9]+)(?:[eE][+-]?[0-9]+)?$/.test` |
| [11–16](../../src/panelProfiles.ts#L11) | `numberValue` | `scalarNumber` |
| [18–20](../../src/panelProfiles.ts#L18) | `boolValue` | Operação local no escopo indicado |
| [22–24](../../src/panelProfiles.ts#L22) | `stringValue` | Operação local no escopo indicado |
| [26–86](../../src/panelProfiles.ts#L26) | `defaultValues` | Operação local no escopo indicado |

**[Linhas 88–176](../../src/panelProfiles.ts#L88).** Normalização das opções, migrações e estrutura vazia. Casos inválidos/legados, versão 2 e preferência moderna em testes locais.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [88–158](../../src/panelProfiles.ts#L88) | `normalizeValues` | `defaultValues`, `numberValue`, `boolValue`, `stringValue`, `source.normalOpacity`, `d.normalOpacity`, `source.adaptiveEnabled` |
| [160–171](../../src/panelProfiles.ts#L160) | `normalizeProfile` | `scalarNumber`, `boolValue`, `Number.isSafeInteger`, `normalizeValues`, `source.lastPosition`, `source.lastMonitor`, `source.enabled` |
| [173–175](../../src/panelProfiles.ts#L173) | `emptyDocument` | `Object.create` |

**[Linhas 177–261](../../src/panelProfiles.ts#L177).** Parse, serialização, merge seletivo, preservação de campos desconhecidos e clone. Perda de atualização e exclusão concorrente cobertas em cenários de persistência.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [177–199](../../src/panelProfiles.ts#L177) | `parseDocument` | `emptyDocument`, `Object.create`, `normalizeProfile`, `source.version`, `source.profiles`, `value.values` |
| [201–203](../../src/panelProfiles.ts#L201) | `serializeDocument` | `doc.profiles` |
| [205–245](../../src/panelProfiles.ts#L205) | `mergeProfileChanges` | `parseDocument`, `Object.create`, `defaultValues`, `Object.prototype.hasOwnProperty.call`, `normalizeProfile`, `merged.profiles`, `base.profiles` |
| [247–249](../../src/panelProfiles.ts#L247) | `cloneValues` | `normalizeValues` |

### src/panelRuntimeObserver.ts

[Arquivo](../../src/panelRuntimeObserver.ts#L1) · 447 linhas · 33 rotinas e callbacks listados

**[Linhas 1–204](../../src/panelRuntimeObserver.ts#L1).** Observação do ator, eventos de tamanho e fim de transição, filtragem de writes próprios. Contrato de sinais da 6.8 e testes de ciclo de vida.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [30–32](../../src/panelRuntimeObserver.ts#L30) | `PanelRuntimeObserver.constructor` | `_options` |
| [34–203](../../src/panelRuntimeObserver.ts#L34) | `PanelRuntimeObserver.watchPanelActor` | `_options.signals.disconnectGroup`, `_options.signals.connect`, `CinnamonAdapter.getActorRect`, `_restoreNativeHeight`, `cancelGeometrySettle`, `_deferNativeHeight`, `state.actor` |
| [54–112](../../src/panelRuntimeObserver.ts#L54) | `PanelRuntimeObserver.watchPanelActor.queueGeometryUpdate` | `CinnamonAdapter.getActorRect`, `CinnamonAdapter.getNativeAutohideMode`, `CinnamonAdapter.panelSlideActive`, `_options.isSyncing`, `_options.isPanelEditModeActive`, `Mainloop.source_remove`, `Mainloop.timeout_add` |
| [92–110](../../src/panelRuntimeObserver.ts#L92) | `callback de timeout_add` | `CinnamonAdapter.isPointerBusy`, `_options.isEnabled`, `_options.isSyncing`, `_options.isPanelEditModeActive`, `_options.panelGeometryManager.reassertCached`, `_options.isCinnamonOwned`, `_options.queueUpdate` |
| [116–122](../../src/panelRuntimeObserver.ts#L116) | `callback de connect` | `CinnamonAdapter.panelSlideActive`, `queueGeometryUpdate`, `panel.panelPosition`, `imports.ui.panel.PanelLoc.top`, `imports.ui.panel.PanelLoc.bottom` |
| [126–130](../../src/panelRuntimeObserver.ts#L126) | `callback de connect (notify::visible)` | `_options.isPanelEditModeActive`, `_options.queueUpdate`, `_options.windowStyleMask` |
| [132–138](../../src/panelRuntimeObserver.ts#L132) | `callback de connect (style-changed)` | `queueGeometryUpdate`, `_options.isSyncing`, `_options.isPanelEditModeActive`, `_options.isCinnamonOwned`, `_options.queueUpdate`, `state.geometryRepairing`, `_options.styleGeometryDiagnosticsMask` |
| [140–188](../../src/panelRuntimeObserver.ts#L140) | `callback de connect (button-press-event)` | `CinnamonAdapter.getPanelContextMenu`, `candidate.get_button`, `_options.isPanelEditModeActive`, `_options.panelGeometryManager.reassertCached`, `click.get_source`, `source?.get_style_class_name?.()?.split`, `source?.get_style_class_name` |
| [190–193](../../src/panelRuntimeObserver.ts#L190) | `PanelRuntimeObserver.watchPanelActor.transitionFinished` | `cancelAutohideReconcile`, `_options.queueUpdate`, `_options.geometryReservationMask` |
| [196–202](../../src/panelRuntimeObserver.ts#L196) | `callback de connect (destroy)` | `_restoreNativeHeight` |

**[Linhas 205–251](../../src/panelRuntimeObserver.ts#L205).** Adiamento e restauração do cálculo nativo de altura na troca de propriedade. Testes de estado nativo e de substituição de ator.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [205–244](../../src/panelRuntimeObserver.ts#L205) | `PanelRuntimeObserver._deferNativeHeight` | `Object.prototype.hasOwnProperty.call`, `state.panelId`, `panel._setPanelHeight` |
| [212–232](../../src/panelRuntimeObserver.ts#L212) | `PanelRuntimeObserver._deferNativeHeight.replacement` | `original.call`, `Mainloop.timeout_add` |
| [216–230](../../src/panelRuntimeObserver.ts#L216) | `callback de timeout_add` | `observer._options.isEnabled`, `actor.is_finalized`, `observer._options.isCinnamonOwned`, `observer._options.panelGeometryManager.reassertCached`, `original.call`, `panel._destroyed`, `panel.actor` |
| [233–242](../../src/panelRuntimeObserver.ts#L233) | `callback de set` | `Mainloop.source_remove`, `panel._setPanelHeight` |
| [246–250](../../src/panelRuntimeObserver.ts#L246) | `PanelRuntimeObserver._restoreNativeHeight` | `restore` |

**[Linhas 252–338](../../src/panelRuntimeObserver.ts#L252).** Observação de caixas de conteúdo e gestão do reconcile de auto-ocultar. O observador funciona quando instalado. APT-02 está na condição de assinatura.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [252–281](../../src/panelRuntimeObserver.ts#L252) | `PanelRuntimeObserver.watchPanelContent` | `CinnamonAdapter.getPanelZones`, `_options.panelKey`, `clearPanelContentWatch`, `_watchPanelContentActor`, `zones.start`, `zones.center`, `zones.end` |
| [283–293](../../src/panelRuntimeObserver.ts#L283) | `PanelRuntimeObserver.clearPanelContentWatch` | `_options.signals.disconnectGroup` |
| [295–307](../../src/panelRuntimeObserver.ts#L295) | `PanelRuntimeObserver.forgetPanel` | `_options.signals.disconnectGroup`, `CinnamonAdapter.restorePanelLayout`, `_restoreNativeHeight`, `clearPanelContentWatch`, `cancelGeometrySettle`, `cancelAutohideReconcile` |
| [309–321](../../src/panelRuntimeObserver.ts#L309) | `PanelRuntimeObserver.scheduleAutohideReconcile` | `_options.panelKey`, `Mainloop.timeout_add` |
| [313–319](../../src/panelRuntimeObserver.ts#L313) | `callback de timeout_add` | `_options.isEnabled`, `_options.queueUpdate`, `_options.geometryReservationMask` |
| [323–330](../../src/panelRuntimeObserver.ts#L323) | `PanelRuntimeObserver.cancelAutohideReconcile` | `Mainloop.source_remove` |
| [332–337](../../src/panelRuntimeObserver.ts#L332) | `PanelRuntimeObserver.cancelAutohideReconciles` | `Mainloop.source_remove` |

**[Linhas 339–447](../../src/panelRuntimeObserver.ts#L339).** Settle de geometria/conteúdo, limpeza e filtros de criação/remoção de filhos. Teste dedicado e resultados de limpeza da sessão.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [339–359](../../src/panelRuntimeObserver.ts#L339) | `PanelRuntimeObserver.scheduleGeometrySettle` | `_options.isEnabled`, `Mainloop.source_remove`, `Mainloop.timeout_add` |
| [350–357](../../src/panelRuntimeObserver.ts#L350) | `callback de timeout_add` | `_options.isEnabled`, `_options.queueUpdate`, `_options.windowLayoutMask` |
| [361–373](../../src/panelRuntimeObserver.ts#L361) | `PanelRuntimeObserver.scheduleContentSettle` | `_options.isEnabled`, `Mainloop.timeout_add` |
| [364–371](../../src/panelRuntimeObserver.ts#L364) | `callback de timeout_add` | `_options.isEnabled`, `_options.refreshContentGeometry` |
| [375–388](../../src/panelRuntimeObserver.ts#L375) | `PanelRuntimeObserver.cancelGeometrySettle` | `Mainloop.source_remove` |
| [390–397](../../src/panelRuntimeObserver.ts#L390) | `PanelRuntimeObserver.cancelGeometrySettles` | `cancelGeometrySettle`, `Mainloop.source_remove` |
| [399–406](../../src/panelRuntimeObserver.ts#L399) | `PanelRuntimeObserver.clearTracking` | `_restoreNativeHeight` |
| [408–415](../../src/panelRuntimeObserver.ts#L408) | `PanelRuntimeObserver.snapshot` | `watchedPanelActors.size`, `watchedPanelContentActors.size`, `autohideSettleIds.size`, `geometrySettleIds.size`, `_contentSettleIds.size`, `_nativeHeightIds.size` |
| [417–444](../../src/panelRuntimeObserver.ts#L417) | `PanelRuntimeObserver._watchPanelContentActor` | `_options.signals.connect`, `actor.allocation`, `CinnamonAdapter.actorAllocationSignal` |
| [421–426](../../src/panelRuntimeObserver.ts#L421) | `PanelRuntimeObserver._watchPanelContentActor.update` | `_options.queueUpdate`, `_options.contentStyleDiagnosticsMask`, `_options.styleGeometryDiagnosticsMask`, `_options.contentGeometryStrutDiagnosticsMask` |
| [430–443](../../src/panelRuntimeObserver.ts#L430) | `callback de connect` | `CinnamonAdapter.panelSlideActive`, `_options.queueUpdate`, `CinnamonAdapter.actorAllocationSignal`, `actor.allocation`, `previous.x1`, `box.x1`, `previous.y1` |

### src/panelStateManager.ts

[Arquivo](../../src/panelStateManager.ts#L1) · 177 linhas · 8 rotinas e callbacks listados

**[Linhas 1–101](../../src/panelStateManager.ts#L1).** Captura, mudança de orientação, topologia, invalidação e descarte por ID. Reuso e remoção de painéis em fixtures. Perfil real, painel inferior.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [13–15](../../src/panelStateManager.ts#L13) | `PanelStateManager.constructor` | `_options` |
| [17–33](../../src/panelStateManager.ts#L17) | `PanelStateManager.capture` | `_options.panelKey`, `_create`, `_options.watchPanelActor`, `_refreshActor` |
| [35–52](../../src/panelStateManager.ts#L35) | `PanelStateManager.handlePlacementChange` | `_options.panelPositionName`, `_options.styleEngine.restoreDecorations`, `_options.styleEngine.readThemeColor`, `_options.strutWorkareaManager.destroyReservation`, `invalidateDerived`, `panel.monitorIndex`, `state.lastPanelPosition` |
| [54–73](../../src/panelStateManager.ts#L54) | `PanelStateManager.prepareTopologyChange` | `_options.cancelAutohideReconcile`, `_options.strutWorkareaManager.destroyReservation`, `_options.getCurrentPanelById`, `state.actor?.is_finalized`, `state.actor?.is_destroyed`, `_options.styleEngine.forgetState`, `_options.styleEngine.forgetStaleDecorations` |
| [75–88](../../src/panelStateManager.ts#L75) | `PanelStateManager.invalidateDerived` | `state.lastStyle`, `state.lastOpacity`, `state.nativeStrutDirty`, `state.nativePolicySynced`, `state.lastStrutGeometry`, `state.lastReservationMode`, `state.lastDesiredGeometry` |
| [90–100](../../src/panelStateManager.ts#L90) | `PanelStateManager.disposeWithoutPanel` | `_options.cancelAutohideReconcile`, `_options.strutWorkareaManager.destroyReservation`, `_options.styleEngine.forgetState`, `state.panelId`, `state.actor`, `state.diagnostics` |

**[Linhas 102–177](../../src/panelStateManager.ts#L102).** Construção do estado e recaptura da linha de base se o ator for substituído. Restauração de CSS/contêiner e não reutilização de estado em ator retirado.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [102–144](../../src/panelStateManager.ts#L102) | `PanelStateManager._create` | `_options.styleEngine.readActorStyle`, `_options.panelKey`, `_options.styleEngine.readThemeColor`, `_options.panelPositionName`, `panel.actor`, `panel.monitorIndex` |
| [146–174](../../src/panelStateManager.ts#L146) | `PanelStateManager._refreshActor` | `_options.cancelAutohideReconcile`, `_options.strutWorkareaManager.destroyReservation`, `_options.styleEngine.forgetState`, `_options.styleEngine.readActorStyle`, `_options.styleEngine.readThemeColor`, `invalidateDerived`, `_options.panelPositionName` |

### src/panelSyncCoordinator.ts

[Arquivo](../../src/panelSyncCoordinator.ts#L1) · 372 linhas · 12 rotinas e callbacks listados

**[Linhas 1–105](../../src/panelSyncCoordinator.ts#L1).** Seleção dos painéis, refresh de tema e flags globais/painel. Edições independentes e scheduler coalescente exercitados localmente.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [17–22](../../src/panelSyncCoordinator.ts#L17) | `clamp` | Operação local no escopo indicado |
| [24–26](../../src/panelSyncCoordinator.ts#L24) | `clampPercent` | `clamp` |
| [39–41](../../src/panelSyncCoordinator.ts#L39) | `PanelSyncCoordinator.constructor` | `_options` |
| [43–104](../../src/panelSyncCoordinator.ts#L43) | `PanelSyncCoordinator.syncAll` | `_options.windowTracker.windowLayoutChanged`, `_options.windowTracker.invalidateSnapshot`, `_options.windowTracker.buildSnapshot`, `_options.getTargetPanels`, `_options.getCurrentPanelById`, `_options.disposePanelRuntime`, `_options.onError` |
| [57](../../src/panelSyncCoordinator.ts#L57) | `callback de some` | Operação local no escopo indicado |
| [68–69](../../src/panelSyncCoordinator.ts#L68) | `callback de sort` | `_options.isHorizontalPanel` |
| [70](../../src/panelSyncCoordinator.ts#L70) | `callback de map` | `_options.panelKey` |

**[Linhas 106–268](../../src/panelSyncCoordinator.ts#L106).** Decisão por perfil, vigia de conteúdo, geometria, estilo, strut, auto-ocultar e métricas. APT-02 para inserção dinâmica de Corner Bar com cor/opacidade isoladas.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [106–267](../../src/panelSyncCoordinator.ts#L106) | `PanelSyncCoordinator.syncPanel` | `_options.getPanelProfile`, `_options.panelStateManager.capture`, `_profileSignature`, `_options.panelStateManager.handlePlacementChange`, `_options.watchPanelContent`, `_options.clearPanelContentWatch`, `_options.windowTracker.buildSnapshot` |

**[Linhas 269–372](../../src/panelSyncCoordinator.ts#L269).** Assinatura, modos adaptativos, janela relevante e verificação de integridade. Opacidade adaptativa e contato no perfil real. Combinações em suíte local.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [269–278](../../src/panelSyncCoordinator.ts#L269) | `PanelSyncCoordinator._profileSignature` | `Date.now`, `profile.values` |
| [280–297](../../src/panelSyncCoordinator.ts#L280) | `PanelSyncCoordinator._resolveAdaptivePanel` | `_options.isOverviewActive`, `largeWindow.fullscreen`, `largeWindow.maximized`, `prefs.adaptiveFullPanelEnabled`, `prefs.edgeOffsetEnabled`, `prefs.adaptiveAttachEnabled` |
| [299–339](../../src/panelSyncCoordinator.ts#L299) | `PanelSyncCoordinator._getWindowState` | `_options.windowTracker.buildSnapshot`, `_options.windowTracker.getWindowsForMonitor`, `_options.windowTracker.isFullscreen`, `_options.windowTracker.getFrameRect`, `GeometryEngine.rectsTouchOrOverlap`, `_options.windowTracker.getWindowsOnOtherMonitors`, `panel.monitorIndex` |
| [341–369](../../src/panelSyncCoordinator.ts#L341) | `PanelSyncCoordinator._panelIntegrity` | `CinnamonAdapter.isPanelHiddenOrDisabled`, `_options.strutWorkareaManager.getNativeAutohideMode`, `_options.isHorizontalPanel`, `state.actor.get_transition`, `_options.styleEngine.readActorStyle`, `state.actor`, `geometry.x` |

### src/signalRegistry.ts

[Arquivo](../../src/signalRegistry.ts#L1) · 78 linhas · 7 rotinas e callbacks listados

**[Linhas 1–78](../../src/signalRegistry.ts#L1).** Inscrição por grupo, escolha de sinal por capacidade, conexão e desconexão idempotentes. Contagem antes/depois e callbacks atrasados em testes dedicados.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [13–15](../../src/signalRegistry.ts#L13) | `SignalRegistry.connectionCount` | Operação local no escopo indicado |
| [17–19](../../src/signalRegistry.ts#L17) | `SignalRegistry.groupCount` | Operação local no escopo indicado |
| [21–42](../../src/signalRegistry.ts#L21) | `SignalRegistry.connect` | `object.connect`, `object.is_finalized` |
| [44–50](../../src/signalRegistry.ts#L44) | `SignalRegistry.connectPreferred` | `connect` |
| [52–65](../../src/signalRegistry.ts#L52) | `SignalRegistry.disconnectGroup` | `pair[0].is_finalized`, `pair[0].disconnect`, `connections.length` |
| [61](../../src/signalRegistry.ts#L61) | `callback de filter` | Operação local no escopo indicado |
| [67–75](../../src/signalRegistry.ts#L67) | `SignalRegistry.disconnectAll` | `pair[0].is_finalized`, `pair[0].disconnect`, `connections.length` |

### src/strutWorkareaManager.ts

[Arquivo](../../src/strutWorkareaManager.ts#L1) · 213 linhas · 10 rotinas e callbacks listados

**[Linhas 1–73](../../src/strutWorkareaManager.ts#L1).** Escolha da política conforme modo, geometria e permissão de sobreposição. área útil real horizontal e testes de modos/reserva.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [18–20](../../src/strutWorkareaManager.ts#L18) | `StrutWorkareaManager.constructor` | `_options` |
| [22–24](../../src/strutWorkareaManager.ts#L22) | `StrutWorkareaManager.getNativeAutohideMode` | `CinnamonAdapter.getNativeAutohideMode` |
| [26–28](../../src/strutWorkareaManager.ts#L26) | `StrutWorkareaManager.invalidateNativePolicyCache` | `CinnamonAdapter.invalidatePanelAffectsStrutsCache` |
| [30–72](../../src/strutWorkareaManager.ts#L30) | `StrutWorkareaManager.sync` | `CinnamonAdapter.getCachedPanelGeometry`, `getNativeAutohideMode`, `_ensureReservationStrut`, `restoreNative`, `_setPanelAffectsStruts`, `destroyReservation`, `prefs.customWidthEnabled` |

**[Linhas 74–123](../../src/strutWorkareaManager.ts#L74).** Retorno à política nativa, remoção do ator e invalidação da workarea. Desativação e alternância de perfil exercitadas em fixtures.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [74–96](../../src/strutWorkareaManager.ts#L74) | `StrutWorkareaManager.restoreNative` | `CinnamonAdapter.restoreNativeStrutPolicy`, `destroyReservation`, `Main.layoutManager.updateChrome`, `_options.onError`, `_options.metrics.workareaUpdates`, `state.nativePolicySynced`, `state.nativeStrutDirty` |
| [98–109](../../src/strutWorkareaManager.ts#L98) | `StrutWorkareaManager.destroyReservation` | `Main.layoutManager.removeChrome`, `actor.destroy`, `state.strutActor`, `state.lastStrutGeometry`, `state.reservationPixels` |
| [111–113](../../src/strutWorkareaManager.ts#L111) | `StrutWorkareaManager.refreshWorkarea` | `Main.layoutManager.updateChrome` |
| [115–122](../../src/strutWorkareaManager.ts#L115) | `StrutWorkareaManager._setPanelAffectsStruts` | `CinnamonAdapter.setPanelAffectsStruts`, `_options.onError`, `state.nativeStrutDirty`, `state.nativeStrutError` |

**[Linhas 124–213](../../src/strutWorkareaManager.ts#L124).** Ator reserva não interativo, atualização ou reuso de bounds por painel. Reserva flutuante no perfil real. Multimonitor físico ainda pendente.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [124–156](../../src/strutWorkareaManager.ts#L124) | `StrutWorkareaManager._createReservationActor` | `St.Widget`, `CinnamonAdapter.setActorHiddenFromPick`, `_options.onError`, `Main.layoutManager.addChrome`, `strut.set_size`, `strut.set_position`, `Main.layoutManager.updateChrome` |
| [158–210](../../src/strutWorkareaManager.ts#L158) | `StrutWorkareaManager._ensureReservationStrut` | `_setPanelAffectsStruts`, `_createReservationActor`, `state.strutActor.set_size`, `state.strutActor.set_position`, `Main.layoutManager.updateChrome`, `destroyReservation`, `state.nativePolicySynced` |

### src/styleEngine.ts

[Arquivo](../../src/styleEngine.ts#L1) · 2029 linhas · 152 rotinas e callbacks listados

**[Linhas 1–198](../../src/styleEngine.ts#L1).** Geometria de fundo, CSS e clamping, sinal de dimensão e cache do limite de raio. Snapshot Cairo e testes de cache/alocação.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [80–89](../../src/styleEngine.ts#L80) | `itemBackgroundRect` | Operação local no escopo indicado |
| [99–102](../../src/styleEngine.ts#L99) | `backgroundRadius` | Operação local no escopo indicado |
| [101](../../src/styleEngine.ts#L101) | `callback de map` | Operação local no escopo indicado |
| [104–109](../../src/styleEngine.ts#L104) | `clamp` | Operação local no escopo indicado |
| [111–113](../../src/styleEngine.ts#L111) | `clampPercent` | `clamp` |
| [115–117](../../src/styleEngine.ts#L115) | `cssAlpha` | `(clampPercent(percent, 100) / 100).toFixed`, `clampPercent` |
| [119–128](../../src/styleEngine.ts#L119) | `parseColor` | `Clutter.Color.from_string`, `result[1].red`, `result[1].green`, `result[1].blue` |
| [130–142](../../src/styleEngine.ts#L130) | `focusColor` | `color.red`, `color.green`, `color.blue` |
| [144–157](../../src/styleEngine.ts#L144) | `connectSizeChanged` | `actor.connect`, `CinnamonAdapter.getActorHeight`, `actor.width`, `CinnamonAdapter.actorAllocationSignal` |
| [146–156](../../src/styleEngine.ts#L146) | `callback de connect` | `CinnamonAdapter.getActorHeight`, `actor.is_finalized`, `update`, `CinnamonAdapter.actorAllocationSignal`, `actor.allocation`, `box.x2`, `box.x1` |
| [181–183](../../src/styleEngine.ts#L181) | `StyleEngine.constructor` | `_options` |
| [185–197](../../src/styleEngine.ts#L185) | `StyleEngine.applicationRadiusLimit` | `_collectCurrentActorTree`, `_applicationBackgroundSide`, `global.ui_scale`, `panel.side`, `panel?.actor` |

**[Linhas 199–426](../../src/styleEngine.ts#L199).** Leitura de cor nativa, recaptura do tema, estilização incremental e restauração. Troca Mint-Y-Dark-Blue para Mint-L-Dark e retorno no Wayland.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [199–205](../../src/styleEngine.ts#L199) | `StyleEngine.readActorStyle` | `actor.get_style` |
| [207–229](../../src/styleEngine.ts#L207) | `StyleEngine.readThemeColor` | `St.ThemeNode.new`, `St.ThemeContext.get_for_stage`, `actor.get_theme_node`, `actor.get_stage`, `node.get_parent`, `node.get_theme`, `node.get_element_type` |
| [231–241](../../src/styleEngine.ts#L231) | `StyleEngine._nativeContainerStyle` | `readActorStyle`, `current.replace`, `owned.observed`, `owned.original` |
| [237](../../src/styleEngine.ts#L237) | `callback de replace` | `owned.original` |
| [243–261](../../src/styleEngine.ts#L243) | `StyleEngine.refreshNativeTheme` | `_nativeContainerStyle`, `restoreDecorations`, `_restoreWindowIndicators`, `actor.set_style`, `readThemeColor`, `panel.actor`, `state.actor` |
| [263–276](../../src/styleEngine.ts#L263) | `StyleEngine.sync` | `_applyStyle`, `_syncPanelAppletStyles`, `_syncWindowIndicators`, `_syncRoundedEdgeActors`, `_syncPanelMasks`, `_clipItemBackground`, `state.panelId` |
| [278–283](../../src/styleEngine.ts#L278) | `StyleEngine.syncFocusedIndicators` | `_layoutWindowIndicator`, `record.panelId` |
| [285–299](../../src/styleEngine.ts#L285) | `StyleEngine.syncAllocation` | `_actorAlive`, `hover.target.get_parent`, `_syncPanelAppletStyles`, `hover.canvas?.canvas.invalidate`, `_syncWindowIndicators`, `_syncRoundedEdgeActors`, `_clipItemBackground` |
| [301–309](../../src/styleEngine.ts#L301) | `StyleEngine.restoreDecorations` | `_restoreItemBackgrounds`, `_restorePanelMasks`, `_restoreEdgeActorStyles`, `_restoreNativePanelCorners`, `_restorePanelAppletStyles`, `state.panelId`, `_backgroundPanels.size` |
| [311–323](../../src/styleEngine.ts#L311) | `StyleEngine.restorePanel` | `_nativeContainerStyle`, `restoreDecorations`, `_restoreWindowIndicators`, `actor.set_style`, `panel.actor`, `state.actor`, `state.originalStyle` |
| [325–336](../../src/styleEngine.ts#L325) | `StyleEngine.forgetState` | `_restoreItemBackgrounds`, `_restorePanelMasks`, `_restoreWindowIndicators`, `_forgetPanelAppletStyles`, `state.panelId`, `_backgroundPanels.size` |
| [338–345](../../src/styleEngine.ts#L338) | `StyleEngine.forgetStaleDecorations` | `CinnamonAdapter.getPanelCornerActors`, `_getReachableCurrentActors`, `_actorAlive` |
| [347–351](../../src/styleEngine.ts#L347) | `StyleEngine._getBackgroundRgb` | `parseColor`, `prefs.customColor`, `state.themeColor` |
| [353–395](../../src/styleEngine.ts#L353) | `StyleEngine._buildStyle` | `_getBackgroundRgb`, `cssAlpha`, `clamp`, `base.endsWith`, `clampPercent`, `prefs.transitionDuration`, `state.originalStyle` |
| [394](../../src/styleEngine.ts#L394) | `callback de filter` | Operação local no escopo indicado |
| [397–425](../../src/styleEngine.ts#L397) | `StyleEngine._applyStyle` | `_nativeContainerStyle`, `_buildStyle`, `actor.get_style`, `actor.set_style`, `_options.requestRefresh`, `_options.onError`, `panel.actor` |

**[Linhas 427–568](../../src/styleEngine.ts#L427).** Atores vivos, árvore de filhos, classes do Corner Bar e estilo de superfície. Corner Bar e atores de grupos nativos vistos no perfil.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [427–451](../../src/styleEngine.ts#L427) | `StyleEngine._getVisibleEdgeChild` | `_actorAlive`, `box.get_children`, `children.length` |
| [432–444](../../src/styleEngine.ts#L432) | `callback de filter` | `actor.visible`, `actor.height`, `actor.width` |
| [453–458](../../src/styleEngine.ts#L453) | `StyleEngine._rememberActorStyle` | `_nativeContainerStyle`, `readActorStyle` |
| [460–465](../../src/styleEngine.ts#L460) | `StyleEngine._appendInlineStyle` | `base.endsWith` |
| [467–495](../../src/styleEngine.ts#L467) | `StyleEngine._styleEdgeActor` | `_actorAlive`, `_actorClass(actor).split`, `_actorClass`, `_rememberActorStyle`, `_nativeContainerStyle`, `_appendInlineStyle`, `readActorStyle` |
| [497–507](../../src/styleEngine.ts#L497) | `StyleEngine._collectCurrentActorTree` | `_actorAlive`, `root.get_children`, `_collectCurrentActorTree` |
| [509–512](../../src/styleEngine.ts#L509) | `StyleEngine._actorAlive` | `actor.is_finalized`, `actor.is_destroyed` |
| [514–521](../../src/styleEngine.ts#L514) | `StyleEngine._windowItemClosing` | `_actorAlive`, `delegate?.groupState?.willUnmount` |
| [523–527](../../src/styleEngine.ts#L523) | `StyleEngine._windowItemAlive` | `_windowItemClosing`, `actor.get_stage` |
| [529–533](../../src/styleEngine.ts#L529) | `StyleEngine._getReachableCurrentActors` | `_collectCurrentActorTree`, `panel.actor` |
| [535–541](../../src/styleEngine.ts#L535) | `StyleEngine._isDesktopApplet` | `actor._applet`, `actor._applet._uuid` |
| [543–550](../../src/styleEngine.ts#L543) | `StyleEngine._transparentAppletStyle` | Operação local no escopo indicado |
| [552–567](../../src/styleEngine.ts#L552) | `StyleEngine._interactiveAppletStyle` | `parseColor`, `focusColor`, `cssAlpha`, `backgroundRadius`, `record.hovered`, `record.prefs.desktopAppletHoverEnabled`, `record.prefs.desktopAppletHoverColor` |

**[Linhas 569–847](../../src/styleEngine.ts#L569).** Canvas da barra, hover, opacidade/cor, sinais e restauração de applets. APT-02 na inscrição do controlador. Canvas/hover do perfil real e render dedicado.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [569–581](../../src/styleEngine.ts#L569) | `StyleEngine._restoreBarCanvas` | `drawing.canvas.disconnect`, `_actorAlive`, `drawing.target.disconnect`, `drawing.target.get_content`, `drawing.target.set_content`, `record.canvas`, `drawing.draw` |
| [583–638](../../src/styleEngine.ts#L583) | `StyleEngine._syncBarCanvas` | `canvas.connect(draw)`, `target.connect`, `target.connect(destroy)`, `Clutter.Canvas`, `_restoreBarCanvas`, `target.set_content`, `target.get_content` |
| [593–620](../../src/styleEngine.ts#L593) | `callback de connect (draw)` | `_windowItemAlive`, `cr.setOperator`, `cr.paint`, `_panelLocalFrame`, `clamp`, `cr.translate`, `cr.newPath` |
| [621–627](../../src/styleEngine.ts#L621) | `StyleEngine._syncBarCanvas.update` | `_windowItemAlive`, `canvas.set_size`, `canvas.invalidate`, `record.canvas?.canvas`, `record.target`, `target.width`, `target.height` |
| [630–632](../../src/styleEngine.ts#L630) | `callback de connect (destroy)` | `_restoreBarCanvas`, `record.canvas?.canvas` |
| [640–675](../../src/styleEngine.ts#L640) | `StyleEngine._stylePanelAppletActor` | `actor.connect(destroy)`, `readActorStyle`, `current.replace`, `_appendInlineStyle`, `actor.set_style`, `_options.onError`, `record.destroySignal` |
| [652–657](../../src/styleEngine.ts#L652) | `callback de connect (destroy)` | `owned.destroySignal` |
| [663](../../src/styleEngine.ts#L663) | `callback de replace` | Operação local no escopo indicado |
| [677–684](../../src/styleEngine.ts#L677) | `StyleEngine._applyPanelAppletHover` | `_windowItemAlive`, `_syncBarCanvas`, `_stylePanelAppletActor`, `_transparentAppletStyle`, `_interactiveAppletStyle`, `record.actor`, `record.target` |
| [686–690](../../src/styleEngine.ts#L686) | `StyleEngine._disconnectPanelAppletHover` | `_restoreBarCanvas`, `record.actor.disconnect`, `record.hoverSignal`, `record.destroySignal` |
| [692–707](../../src/styleEngine.ts#L692) | `StyleEngine._retirePanelAppletStyle` | `_actorAlive`, `actor.disconnect`, `_windowItemClosing`, `readActorStyle`, `actor.set_style`, `current.replace`, `record.destroySignal` |
| [700](../../src/styleEngine.ts#L700) | `callback de replace` | `record.originalStyle` |
| [709–819](../../src/styleEngine.ts#L709) | `StyleEngine._syncPanelAppletStyles` | `actor.connect(notify::hover)`, `actor.connect(destroy)`, `_getReachableCurrentActors`, `_nativeContainerStyle`, `_removeItemBackground`, `_retirePanelAppletStyle`, `_disconnectPanelAppletHover` |
| [791–796](../../src/styleEngine.ts#L791) | `callback de connect (notify::hover)` | `_applyPanelAppletHover`, `hover.hovered`, `hover.actor.hover` |
| [797–806](../../src/styleEngine.ts#L797) | `callback de connect (destroy)` | `_disconnectPanelAppletHover`, `_retirePanelAppletStyle`, `hover.target` |
| [821–833](../../src/styleEngine.ts#L821) | `StyleEngine._restorePanelAppletStyles` | `_disconnectPanelAppletHover`, `_retirePanelAppletStyle`, `record.panelId` |
| [835–846](../../src/styleEngine.ts#L835) | `StyleEngine._forgetPanelAppletStyles` | `_disconnectPanelAppletHover`, `_retirePanelAppletStyle`, `record.panelId` |

**[Linhas 848–1032](../../src/styleEngine.ts#L848).** Limpeza, cantos nativos, máscaras nas zonas, detecção de applets de lista e pseudoestados. As três máscaras permaneceram em atividade durante a troca de tema.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [848–871](../../src/styleEngine.ts#L848) | `StyleEngine._restoreEdgeActorStyles` | `_getReachableCurrentActors`, `_nativeContainerStyle`, `readActorStyle`, `actor.set_style`, `state.edgeActorStyles`, `state.edgeActorStyles.size` |
| [873–882](../../src/styleEngine.ts#L873) | `StyleEngine._hideNativePanelCorners` | `CinnamonAdapter.getPanelCornerActors`, `actor.opacity` |
| [884–894](../../src/styleEngine.ts#L884) | `StyleEngine._restoreNativePanelCorners` | `CinnamonAdapter.getPanelCornerActors`, `state.cornerActorOpacities`, `state.cornerActorOpacities.size`, `actor.opacity` |
| [896–907](../../src/styleEngine.ts#L896) | `StyleEngine._removePanelMask` | `_actorAlive`, `signal.obj.disconnect`, `actor.remove_effect`, `signal.id`, `record.effect` |
| [909–914](../../src/styleEngine.ts#L909) | `StyleEngine._restorePanelMasks` | `_removePanelMask`, `record.panelId` |
| [916–963](../../src/styleEngine.ts#L916) | `StyleEngine._syncPanelMasks` | `actor.add_effect_with_name(adaptive-panel-content-corners)`, `actor.connect(destroy)`, `actor.connect`, `CinnamonAdapter.getPanelZones`, `Clutter.feature_available`, `_removePanelMask`, `_restorePanelMasks` |
| [918](../../src/styleEngine.ts#L918) | `callback de filter` | `_actorAlive` |
| [936–940](../../src/styleEngine.ts#L936) | `callback de createPanelMask` | `_options.onError`, `_options.onWindowItemsChanged`, `_maskUnavailable`, `state.panelId` |
| [941](../../src/styleEngine.ts#L941) | `StyleEngine._syncPanelMasks.update` | Operação local no escopo indicado |
| [944](../../src/styleEngine.ts#L944) | `callback de connect (destroy)` | `_removePanelMask` |
| [945](../../src/styleEngine.ts#L945) | `StyleEngine._syncPanelMasks.refresh` | `_panelMasks.get(actor)?.update` |
| [965–996](../../src/styleEngine.ts#L965) | `StyleEngine._syncRoundedEdgeActors` | `CinnamonAdapter.getPanelZones`, `_restoreEdgeActorStyles`, `_restoreNativePanelCorners`, `clamp`, `styleChain`, `_hideNativePanelCorners`, `prefs.roundedCornersEnabled` |
| [975–984](../../src/styleEngine.ts#L975) | `StyleEngine._syncRoundedEdgeActors.styleChain` | `_isWindowListItem`, `_styleEdgeActor`, `_getVisibleEdgeChild` |
| [998–1001](../../src/styleEngine.ts#L998) | `StyleEngine._actorClass` | `actor.get_style_class_name` |
| [1003–1006](../../src/styleEngine.ts#L1003) | `StyleEngine._isWindowListItem` | `_actorClass(actor).split`, `_actorClass` |
| [1008–1010](../../src/styleEngine.ts#L1008) | `StyleEngine._isGroupedWindowListItem` | `_actorClass(actor).split`, `_actorClass` |
| [1012–1026](../../src/styleEngine.ts#L1012) | `StyleEngine._windowCount` | `_isGroupedWindowListItem`, `delegate.groupState`, `state.metaWindows`, `state.windowCount` |
| [1028–1031](../../src/styleEngine.ts#L1028) | `StyleEngine._hasPseudo` | `actor.has_style_pseudo_class` |

**[Linhas 1033–1255](../../src/styleEngine.ts#L1033).** Cor por amostra de GIcon/pixbuf, dimensionamento, movimento do ícone e cancelamento. Cache, ícones recriados e animação por ponteiro real.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [1033–1080](../../src/styleEngine.ts#L1033) | `StyleEngine._dominantIconColor` | `pixbuf.get_pixels`, `pixbuf.get_width`, `pixbuf.get_height`, `pixbuf.get_n_channels`, `pixbuf.get_rowstride`, `bins.reduce`, `clamp` |
| [1041](../../src/styleEngine.ts#L1041) | `callback de from` | Operação local no escopo indicado |
| [1064](../../src/styleEngine.ts#L1064) | `callback de reduce` | `bin.weight`, `best.weight` |
| [1082–1114](../../src/styleEngine.ts#L1082) | `StyleEngine._iconColor` | `_windowIcon`, `app.get_app_info`, `icon.get_gicon`, `appInfo.get_icon`, `gicon.to_string`, `app?.get_id`, `Gtk.IconTheme.get_default().lookup_by_gicon` |
| [1116–1125](../../src/styleEngine.ts#L1116) | `StyleEngine._windowIconBox` | `_actorAlive`, `delegate.iconBox`, `delegate._iconBox` |
| [1127–1134](../../src/styleEngine.ts#L1127) | `StyleEngine._windowIcon` | `_windowIconBox`, `box?.get_child`, `_actorAlive` |
| [1136–1146](../../src/styleEngine.ts#L1136) | `StyleEngine._applicationBackgroundSide` | `_windowItemAlive`, `_isWindowListItem`, `actor.allocation`, `box.x2`, `box.x1`, `actor.width`, `box.y2` |
| [1148–1163](../../src/styleEngine.ts#L1148) | `StyleEngine._refreshApplicationBackgroundSide` | `_applicationBackgroundSide`, `_followItemBackground`, `drawing.canvas.invalidate`, `panel.side`, `drawing.panelId`, `drawing.side`, `drawing.clip` |
| [1152](../../src/styleEngine.ts#L1152) | `callback de filter` | `record.panelId` |
| [1152](../../src/styleEngine.ts#L1152) | `callback de map` | `record.actor` |
| [1165–1213](../../src/styleEngine.ts#L1165) | `StyleEngine._animateWindowIcons` | `_windowItemAlive`, `actor.get_parent`, `positions.findIndex`, `_setIconTranslation`, `clamp`, `_windowIconBox`, `Math.sign` |
| [1188](../../src/styleEngine.ts#L1188) | `callback de sort` | `a.offset`, `b.offset` |
| [1189](../../src/styleEngine.ts#L1189) | `callback de findIndex` | `entry.item` |
| [1192](../../src/styleEngine.ts#L1192) | `callback de map` | `entry.item` |
| [1215–1241](../../src/styleEngine.ts#L1215) | `StyleEngine._setIconTranslation` | `_actorAlive`, `box.ease`, `complete`, `_updateIconDecorations`, `record.animationTarget`, `record.animatedIconBox`, `target?.x` |
| [1225–1230](../../src/styleEngine.ts#L1225) | `StyleEngine._setIconTranslation.complete` | `record.animationTarget`, `record.animatedIconBox` |
| [1243–1254](../../src/styleEngine.ts#L1243) | `StyleEngine._updateIconDecorations` | `_translateItemBackground`, `_allocateWindowMarkers`, `record.prefs`, `prefs.appIconHoverAnimationEnabled`, `prefs.appIconHoverAnimationBackgroundEnabled`, `record.markers.length`, `prefs.windowIndicatorPosition` |

**[Linhas 1256–1467](../../src/styleEngine.ts#L1256).** Marcadores, alinhamento local, clipping, acompanhamento de backgrounds e simulação de CSS nativo. Recorte e posicionamento verificados por teste de render. Capacidade `St.ThemeNode` em sessão.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [1256–1259](../../src/styleEngine.ts#L1256) | `StyleEngine._indicatorColor` | `parseColor`, `_iconColor` |
| [1261–1263](../../src/styleEngine.ts#L1261) | `StyleEngine._indicatorRgba` | `cssAlpha` |
| [1265–1269](../../src/styleEngine.ts#L1265) | `StyleEngine._markerCount` | Operação local no escopo indicado |
| [1271–1291](../../src/styleEngine.ts#L1271) | `StyleEngine._ensureMarkers` | `St.Widget`, `CinnamonAdapter.setActorHiddenFromPick`, `record.actor.add_child`, `_options.onError`, `record.markers.pop`, `marker.destroy`, `record.markers.length` |
| [1293–1295](../../src/styleEngine.ts#L1293) | `StyleEngine._itemIconCenter` | `_localIconCenter`, `record.actor`, `record.iconBox` |
| [1297–1314](../../src/styleEngine.ts#L1297) | `StyleEngine._localIconCenter` | `_windowIcon`, `_windowIconBox`, `current.get_parent`, `icon.width`, `icon.height`, `actor.width`, `actor.height` |
| [1316–1333](../../src/styleEngine.ts#L1316) | `StyleEngine._panelLocalFrame` | `CinnamonAdapter.getActorHeight`, `_actorAlive`, `current.get_parent`, `current.allocation`, `box.x2`, `box.x1`, `box.y2` |
| [1335–1355](../../src/styleEngine.ts#L1335) | `StyleEngine._clipItemBackground` | `_panelLocalFrame`, `itemBackgroundRect`, `background.set_clip`, `record.canvas.invalidate`, `record.panelId`, `record.background`, `panel.actor` |
| [1341](../../src/styleEngine.ts#L1341) | `callback de some` | Operação local no escopo indicado |
| [1345–1348](../../src/styleEngine.ts#L1345) | `callback de every` | `rect.y`, `rect.height` |
| [1345–1348](../../src/styleEngine.ts#L1345) | `callback de every` | `Math.hypot` |
| [1357–1369](../../src/styleEngine.ts#L1357) | `StyleEngine._followItemBackground` | `_windowItemAlive`, `_itemIconCenter`, `_translateItemBackground`, `record.actor`, `record.canvas.width`, `record.canvas.height`, `record.side` |
| [1371–1383](../../src/styleEngine.ts#L1371) | `StyleEngine._translateItemBackground` | `_clipItemBackground`, `record.background`, `record.offsetX`, `record.iconBox?.translation_x`, `record.offsetY`, `record.iconBox?.translation_y`, `background.translation_x` |
| [1385–1416](../../src/styleEngine.ts#L1385) | `StyleEngine._bindItemBackgroundIcon` | `box.connect`, `box.connect(destroy)`, `_actorAlive`, `signal.obj.disconnect`, `_followItemBackground`, `record.iconBox`, `signal.id` |
| [1389](../../src/styleEngine.ts#L1389) | `callback de filter` | `signal.obj`, `record.iconBox` |
| [1391](../../src/styleEngine.ts#L1391) | `callback de filter` | `signal.obj`, `record.iconBox` |
| [1394–1399](../../src/styleEngine.ts#L1394) | `StyleEngine._bindItemBackgroundIcon.follow` | `_followItemBackground`, `_allocateWindowMarkers`, `record.actor`, `record.iconBox` |
| [1402–1405](../../src/styleEngine.ts#L1402) | `callback de connect` | `_updateIconDecorations`, `record.actor`, `record.iconBox` |
| [1406–1409](../../src/styleEngine.ts#L1406) | `callback de connect (destroy)` | `_windowItemAlive`, `_bindItemBackgroundIcon`, `record.actor`, `record.iconBox` |
| [1418–1433](../../src/styleEngine.ts#L1418) | `StyleEngine._removeItemBackground` | `_windowItemClosing`, `record.canvas.disconnect`, `_actorAlive`, `signal.obj.disconnect`, `record.background.destroy`, `actor.get_content`, `actor.set_content` |
| [1435–1440](../../src/styleEngine.ts#L1435) | `StyleEngine._restoreItemBackgrounds` | `_removeItemBackground`, `record.panelId` |
| [1442–1466](../../src/styleEngine.ts#L1442) | `StyleEngine._readItemNativeColor` | `St.ThemeNode.new`, `St.ThemeContext.get_for_stage`, `_windowItemAlive`, `_actorClass`, `_hasPseudo`, `(record.actor as Gjs.StActor).get_theme_node`, `record.actor.get_stage` |

**[Linhas 1468–1643](../../src/styleEngine.ts#L1468).** Fundo Cairo, pintura e troca de `content`, atualização e restauração de estilos. Testes de canvas, arredondamento e invalidação. Fundo do perfil visualizado em sessão.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [1468–1580](../../src/styleEngine.ts#L1468) | `StyleEngine._paintItemBackground` | `canvas.connect(draw)`, `background.connect`, `actor.connect`, `actor.connect(notify::hover)`, `actor.connect(destroy)`, `background.connect(destroy)`, `Clutter.Canvas` |
| [1490–1518](../../src/styleEngine.ts#L1490) | `callback de connect (draw)` | `_windowItemAlive`, `cr.setOperator`, `cr.paint`, `path`, `cr.clip`, `itemBackgroundRect`, `cr.setSourceRGBA` |
| [1496–1507](../../src/styleEngine.ts#L1496) | `StyleEngine._paintItemBackground.path` | `cr.newPath`, `cr.rectangle`, `cr.arc`, `cr.closePath`, `Math.PI` |
| [1519–1536](../../src/styleEngine.ts#L1519) | `StyleEngine._paintItemBackground.update` | `_windowItemAlive`, `_applicationBackgroundSide`, `_refreshApplicationBackgroundSide`, `canvas.set_size`, `canvas.invalidate`, `_followItemBackground`, `drawing.background` |
| [1539–1542](../../src/styleEngine.ts#L1539) | `callback de connect (notify::hover)` | `_readItemNativeColor`, `canvas.invalidate` |
| [1543–1545](../../src/styleEngine.ts#L1543) | `callback de connect (destroy)` | `_removeItemBackground` |
| [1546–1550](../../src/styleEngine.ts#L1546) | `callback de connect (destroy)` | `drawing.background`, `drawing.clip`, `drawing.signals` |
| [1549](../../src/styleEngine.ts#L1549) | `callback de filter` | `signal.obj` |
| [1553–1555](../../src/styleEngine.ts#L1553) | `callback de connectSizeChanged` | `_clipItemBackground` |
| [1582–1605](../../src/styleEngine.ts#L1582) | `StyleEngine._styleWindowItem` | `record.actor.set_style`, `record.actor.get_style`, `current.replace`, `base.endsWith`, `parseColor`, `cssAlpha`, `clampPercent` |
| [1588](../../src/styleEngine.ts#L1588) | `callback de replace` | `record.originalStyle` |
| [1607–1620](../../src/styleEngine.ts#L1607) | `StyleEngine._restoreWindowItemStyle` | `_actorAlive`, `record.actor.set_style`, `record.actor.get_style`, `current.replace`, `record.actor`, `record.appliedStyle`, `record.originalStyle` |
| [1615](../../src/styleEngine.ts#L1615) | `callback de replace` | `record.originalStyle` |
| [1622–1642](../../src/styleEngine.ts#L1622) | `StyleEngine._styleNativeWindowRadius` | `_hasPseudo`, `_restoreWindowItemStyle`, `_removeItemBackground`, `readActorStyle`, `current.replace`, `_paintItemBackground`, `backgroundRadius` |
| [1632](../../src/styleEngine.ts#L1632) | `callback de replace` | `record.originalStyle` |

**[Linhas 1644–2029](../../src/styleEngine.ts#L1644).** Comprimento/posição dos indicadores, alocação compatível, sinais de item e destruição. Grupos abertos e fixados no perfil real. Combinações demonstradas em fixture.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [1644–1754](../../src/styleEngine.ts#L1644) | `StyleEngine._layoutWindowIndicator` | `_windowItemAlive`, `_windowCount`, `_hasPseudo`, `_ensureMarkers`, `_styleWindowItem`, `_indicatorColor`, `_styleNativeWindowRadius` |
| [1718](../../src/styleEngine.ts#L1718) | `callback de reduce` | Operação local no escopo indicado |
| [1725](../../src/styleEngine.ts#L1725) | `callback de map` | Operação local no escopo indicado |
| [1727](../../src/styleEngine.ts#L1727) | `callback de reduce` | Operação local no escopo indicado |
| [1756–1770](../../src/styleEngine.ts#L1756) | `StyleEngine._allocateWindowIndicator` | `Clutter.ActorBox`, `CinnamonAdapter.allocateActor`, `_windowItemAlive`, `_allocateWindowMarkers`, `record.actor`, `record.actor.allocation`, `_itemBackgrounds.get(record.actor)?.background` |
| [1772–1827](../../src/styleEngine.ts#L1772) | `StyleEngine._allocateWindowMarkers` | `Clutter.ActorBox`, `CinnamonAdapter.allocateActor`, `_windowItemAlive`, `_localIconCenter`, `record.actor`, `record.markers.length`, `record.markerLayouts.length` |
| [1829–1933](../../src/styleEngine.ts#L1829) | `StyleEngine._createWindowIndicatorRecord` | `actor.connect(allocate)`, `actor.connect`, `actor.connect(enter-event)`, `actor.connect(leave-event)`, `actor.connect(notify::hover)`, `actor.connect(notify::style)`, `actor.connect(style-changed)` |
| [1840–1841](../../src/styleEngine.ts#L1840) | `callback de connect (allocate)` | `_allocateWindowIndicator` |
| [1844–1845](../../src/styleEngine.ts#L1844) | `callback de connect` | `_allocateWindowIndicator` |
| [1849–1858](../../src/styleEngine.ts#L1849) | `callback de connect (enter-event)` | `_windowItemAlive`, `_layoutWindowIndicator`, `_animateWindowIcons`, `actor.hover`, `record.sawNativeHover`, `record.hovered` |
| [1859–1867](../../src/styleEngine.ts#L1859) | `callback de connect (leave-event)` | `_windowItemAlive`, `_layoutWindowIndicator`, `_animateWindowIcons`, `record.sawNativeHover`, `record.hovered` |
| [1868–1883](../../src/styleEngine.ts#L1868) | `callback de connect (notify::hover)` | `_windowItemAlive`, `_layoutWindowIndicator`, `_animateWindowIcons`, `actor.hover`, `record.sawNativeHover`, `record.hovered` |
| [1885–1894](../../src/styleEngine.ts#L1885) | `StyleEngine._createWindowIndicatorRecord.scheduleLayoutRepair` | `Mainloop.timeout_add`, `record.styleSourceId` |
| [1888–1893](../../src/styleEngine.ts#L1888) | `callback de timeout_add` | `_layoutWindowIndicator`, `_options.onError`, `record.styleSourceId` |
| [1896–1900](../../src/styleEngine.ts#L1896) | `callback de connect (notify::style)` | `_windowItemAlive`, `readActorStyle`, `scheduleLayoutRepair`, `record.updating`, `record.styleSourceId`, `record.appliedStyle` |
| [1903–1913](../../src/styleEngine.ts#L1903) | `callback de connect (style-changed)` | `_windowItemAlive`, `_windowCount`, `_hasPseudo`, `scheduleLayoutRepair`, `record.updating`, `record.styleSourceId`, `record.prefs.windowIndicatorsEnabled` |
| [1916–1929](../../src/styleEngine.ts#L1916) | `callback de connect (destroy)` | `Mainloop.source_remove`, `_options.onWindowItemsChanged`, `record.styleSourceId`, `record.hovered`, `record.sawNativeHover`, `record.markers`, `record.panelId` |
| [1935–1974](../../src/styleEngine.ts#L1935) | `StyleEngine._restoreWindowIndicator` | `Mainloop.source_remove`, `_windowItemClosing`, `_removeItemBackground`, `_actorAlive`, `record.actor.disconnect`, `_windowIconBox`, `_setIconTranslation` |
| [1976–1982](../../src/styleEngine.ts#L1976) | `StyleEngine._restoreWindowIndicators` | `_restoreWindowIndicator`, `record.panelId` |
| [1984–2026](../../src/styleEngine.ts#L1984) | `StyleEngine._syncWindowIndicators` | `_restoreWindowIndicators`, `_getReachableCurrentActors`, `_windowItemAlive`, `_isWindowListItem`, `_applicationBackgroundSide`, `_createWindowIndicatorRecord`, `_layoutWindowIndicator` |
| [2021](../../src/styleEngine.ts#L2021) | `callback de filter` | `record.panelId`, `state.panelId` |
| [2022](../../src/styleEngine.ts#L2022) | `callback de find` | `record.hovered` |

### src/updateScheduler.ts

[Arquivo](../../src/updateScheduler.ts#L1) · 126 linhas · 13 rotinas e callbacks listados

**[Linhas 1–84](../../src/updateScheduler.ts#L1).** Máscaras por natureza do evento, agendamento global/perfil e cancelamento. Testes de dirty flags, escopo e descarte.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [15–17](../../src/updateScheduler.ts#L15) | `normalizeMask` | Operação local no escopo indicado |
| [25–27](../../src/updateScheduler.ts#L25) | `UpdateScheduler.constructor` | `_options` |
| [29](../../src/updateScheduler.ts#L29) | `UpdateScheduler.pendingGlobalDirtyMask` | Operação local no escopo indicado |
| [30](../../src/updateScheduler.ts#L30) | `UpdateScheduler.pendingPanelDirtyCount` | Operação local no escopo indicado |
| [31](../../src/updateScheduler.ts#L31) | `UpdateScheduler.pendingIdleUpdate` | `_idleSourceId` |
| [33–35](../../src/updateScheduler.ts#L33) | `UpdateScheduler.markGlobal` | `normalizeMask`, `_pendingGlobalDirtyMask` |
| [37–41](../../src/updateScheduler.ts#L37) | `UpdateScheduler.markPanel` | `normalizeMask` |
| [43–54](../../src/updateScheduler.ts#L43) | `UpdateScheduler.queue` | `_options.isEnabled`, `normalizeMask`, `_options.invalidateWindows`, `markGlobal`, `markPanel`, `_requestIdle` |
| [56–71](../../src/updateScheduler.ts#L56) | `UpdateScheduler.queuePanels` | `_options.isEnabled`, `normalizeMask`, `_options.invalidateWindows`, `markPanel`, `markGlobal`, `_requestIdle`, `panelIds.length` |
| [73–76](../../src/updateScheduler.ts#L73) | `UpdateScheduler.clearPending` | `_pendingGlobalDirtyMask` |
| [78–83](../../src/updateScheduler.ts#L78) | `UpdateScheduler.cancel` | `Mainloop.source_remove`, `_idleSourceId` |

**[Linhas 85–126](../../src/updateScheduler.ts#L85).** Única fonte GLib idle por lote e execução protegida do callback. Ciclos de movimento, resize e repouso no Wayland e stress simulado.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [85–111](../../src/updateScheduler.ts#L85) | `UpdateScheduler._requestIdle` | `_options.isBlocked`, `Mainloop.idle_add`, `_options.metrics.updateRequests`, `_options.metrics.coalescedUpdates`, `_idleSourceId` |
| [95–109](../../src/updateScheduler.ts#L95) | `callback de idle_add` | `_options.isEnabled`, `clearPending`, `_options.onSync`, `_options.onError`, `_idleSourceId`, `_pendingGlobalDirtyMask`, `_pendingPanelDirtyMasks` |

### src/windowPolicy.ts

[Arquivo](../../src/windowPolicy.ts#L1) · 56 linhas · 7 rotinas e callbacks listados

**[Linhas 1–56](../../src/windowPolicy.ts#L1).** Tela cheia, maximização por eixo, mosaico, mostrar desktop e exclusões. Mosaico via `tile_mode` na 6.8 e janelas normais/maximizadas/tela cheia na sessão.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [3–9](../../src/windowPolicy.ts#L3) | `isFullscreen` | `win.is_fullscreen`, `win.fullscreen` |
| [11–23](../../src/windowPolicy.ts#L11) | `maximizedAxes` | `win.get_maximized`, `win.maximized_horizontally`, `win.maximized_vertically` |
| [25–28](../../src/windowPolicy.ts#L25) | `isFullyMaximized` | `maximizedAxes` |
| [30–38](../../src/windowPolicy.ts#L30) | `isTiled` | `win[method]`, `win.tile_type`, `win.tile_mode` |
| [40–48](../../src/windowPolicy.ts#L40) | `showingDesktop` | `workspace.get_showing_desktop` |
| [50–52](../../src/windowPolicy.ts#L50) | `parseExclusions` | `String(text \|\| "").split` |
| [51](../../src/windowPolicy.ts#L51) | `callback de map` | `s.trim().toLowerCase` |

### src/windowRounder.ts

[Arquivo](../../src/windowRounder.ts#L1) · 769 linhas · 47 rotinas e callbacks listados

**[Linhas 1–197](../../src/windowRounder.ts#L1).** GLSL, cálculo de distância, transparência e geometria do frame. Compilação EGL/Mesa e três máscaras de painel mantidas em sessão.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [175–186](../../src/windowRounder.ts#L175) | `rectValues` | `(rect as AP.ForeignRect).origin`, `(rect as AP.ForeignRect).size`, `(rect as AP.ForeignRect).origin!.x`, `(rect as AP.ForeignRect).origin!.y`, `(rect as AP.ForeignRect).size!.width`, `(rect as AP.ForeignRect).size!.height`, `(rect as AP.ForeignRect).x1` |
| [188–191](../../src/windowRounder.ts#L188) | `validRect` | `rect.x`, `rect.y`, `rect.width`, `rect.height`, `Number.isFinite` |

**[Linhas 198–276](../../src/windowRounder.ts#L198).** Matriz, região local de pintura, offsets e fallbacks de modelo. Shader submetido por cliente Wayland e XWayland. GPU física pendente.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [198–229](../../src/windowRounder.ts#L198) | `matrixValues` | `(value as AP.ForeignMatrix).to_float!`, `(value as AP.ForeignMatrix).get_array!`, `(value as AP.ForeignMatrix).length`, `(value as AP.ForeignMatrix).xx`, `(value as AP.ForeignMatrix).yx`, `(value as AP.ForeignMatrix).zx`, `(value as AP.ForeignMatrix).wx` |
| [231–266](../../src/windowRounder.ts#L231) | `localPaintRect` | `before.length`, `after.length`, `textureSize.length`, `Number.isFinite` |
| [268–274](../../src/windowRounder.ts#L268) | `readModelview` | `(paintContext as Gjs.PaintContext).get_framebuffer!`, `matrixValues`, `framebuffer.get_modelview_matrix` |

**[Linhas 277–459](../../src/windowRounder.ts#L277).** Registro do efeito, uniforms, pipeline, limites e diagnóstico de pintura. Teste de canal alfa e sombra do shader. Efeito em atores reais.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [277–445](../../src/windowRounder.ts#L277) | `getMaskClass` | `GLib.get_monotonic_time`, `GObject.registerClass`, `Cinnamon.GLSLEffect`, `Cinnamon.SnippetHook` |
| [297–314](../../src/windowRounder.ts#L297) | `getMaskClass._init` | `super._init`, `get_uniform_location`, `_uniform`, `_onFailure`, `_failed`, `_locations`, `_uniformCache` |
| [315–317](../../src/windowRounder.ts#L315) | `getMaskClass.vfunc_build_pipeline` | `add_glsl_snippet`, `Cinnamon.SnippetHook.FRAGMENT` |
| [318–329](../../src/windowRounder.ts#L318) | `getMaskClass._uniform` | `set_uniform_float`, `previous.length`, `values.length` |
| [330–332](../../src/windowRounder.ts#L330) | `getMaskClass.setPanelClip` | `_uniform` |
| [333–339](../../src/windowRounder.ts#L333) | `getMaskClass.updateFrame` | `queue_repaint`, `_frame`, `_radius` |
| [334](../../src/windowRounder.ts#L334) | `callback de every` | Operação local no escopo indicado |
| [340–355](../../src/windowRounder.ts#L340) | `getMaskClass.vfunc_paint` | `readModelview`, `super.vfunc_paint`, `_beforeModelview` |
| [356–387](../../src/windowRounder.ts#L356) | `getMaskClass._paintBounds` | `get_target_size`, `get_target_rect`, `rectValues`, `readModelview`, `localPaintRect`, `_beforeModelview`, `_paintStatus` |
| [388–399](../../src/windowRounder.ts#L388) | `getMaskClass.getPaintDiagnostics` | `_paintStatus`, `_textureSize`, `_paintRect`, `_frame`, `_paintError` |
| [400–442](../../src/windowRounder.ts#L400) | `getMaskClass.vfunc_paint_target` | `get_actor`, `_uniform`, `_paintBounds`, `_onFailure`, `super.vfunc_paint_target`, `actor.scale_x`, `actor.scale_y` |

**[Linhas 460–598](../../src/windowRounder.ts#L460).** Configuração, sinais de display/ator, coalescência e observação de geometria. Ciclos reais de janelas e reuso sob foco/resize em testes de desempenho.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [460–495](../../src/windowRounder.ts#L460) | `WindowRounder.constructor` | `String(GLib.getenv("XDG_SESSION_TYPE") \|\| "unknown").toLowerCase`, `GLib.getenv`, `Meta.is_wayland_compositor`, `Clutter.feature_available`, `getMaskClass`, `WeakSet`, `_connect` |
| [485](../../src/windowRounder.ts#L485) | `WindowRounder.constructor.queue` | `_queue` |
| [491–492](../../src/windowRounder.ts#L491) | `callback de _connect (size-changed)` | `_queue` |
| [496–505](../../src/windowRounder.ts#L496) | `WindowRounder._connect` | `obj.connect`, `obj.is_finalized` |
| [506–513](../../src/windowRounder.ts#L506) | `WindowRounder._disconnect` | `signal.obj.is_finalized`, `signal.obj.disconnect`, `signal.obj`, `signal.id`, `list.length` |
| [514–518](../../src/windowRounder.ts#L514) | `WindowRounder.configure` | `Policy.parseExclusions`, `_queue`, `_settings`, `_exclusions`, `settings.exclude` |
| [519–538](../../src/windowRounder.ts#L519) | `WindowRounder._queue` | `Mainloop.idle_add`, `_dead`, `_failed`, `_pendingRecords`, `_idle` |
| [528–537](../../src/windowRounder.ts#L528) | `callback de idle_add` | `_reconcile`, `_fail`, `_idle`, `_pendingRecords`, `_dead` |
| [539–546](../../src/windowRounder.ts#L539) | `WindowRounder._fail` | `_queue`, `global.logError`, `_failed`, `_dead` |
| [547–553](../../src/windowRounder.ts#L547) | `WindowRounder._actors` | `Meta.get_window_actors`, `global.get_window_actors`, `global.display` |
| [554–557](../../src/windowRounder.ts#L554) | `WindowRounder._workspace` | `manager.get_active_workspace`, `global.workspace_manager` |
| [558–598](../../src/windowRounder.ts#L558) | `WindowRounder._track` | `_connect`, `record.signals` |
| [561–566](../../src/windowRounder.ts#L561) | `callback de _connect (destroy)` | `_forget`, `_queue`, `record.alive` |
| [568–572](../../src/windowRounder.ts#L568) | `callback de _connect (unmanaging)` | `_forget`, `_queue` |
| [573–577](../../src/windowRounder.ts#L573) | `callback de _connect (unmanaged)` | `_forget`, `_queue` |
| [578–587](../../src/windowRounder.ts#L578) | `WindowRounder._track.geometryChanged` | `actor.is_finalized`, `win.is_finalized`, `_queue`, `_updateFrame`, `_fail`, `record.alive`, `_dead` |
| [594](../../src/windowRounder.ts#L594) | `callback de _connect` | `_queue` |
| [596](../../src/windowRounder.ts#L596) | `callback de _connect` | `_queue` |

**[Linhas 599–769](../../src/windowRounder.ts#L599).** Política de exclusão/workspace, anexar/retirar, atualizar frame, métricas e descarte. Mosaico e fullscreen retiram efeito no Wayland. Janelas normais Wayland/XWayland submetem máscara.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [599–624](../../src/windowRounder.ts#L599) | `WindowRounder._reason` | `win.get_window_type`, `Policy.isFullscreen`, `Policy.showingDesktop`, `win.showing_on_its_workspace`, `win.located_on_workspace`, `Policy.maximizedAxes`, `Policy.isTiled` |
| [619](../../src/windowRounder.ts#L619) | `callback de some` | `String(value \|\| "").toLowerCase` |
| [625–635](../../src/windowRounder.ts#L625) | `WindowRounder._removeEffect` | `record.actor!.is_finalized`, `record.actor!.is_destroyed`, `record.actor!.remove_effect`, `record.effect` |
| [636–643](../../src/windowRounder.ts#L636) | `WindowRounder._forget` | `_removeEffect`, `_disconnect`, `record.signals`, `record.alive`, `record.actor`, `record.win` |
| [644–663](../../src/windowRounder.ts#L644) | `WindowRounder._updateFrame` | `record.actor!.get_effect`, `record.actor!.add_effect_with_name`, `record.win!.get_frame_rect`, `record.win!.get_buffer_rect`, `validRect`, `_removeEffect`, `record.actor!.remove_effect` |
| [657](../../src/windowRounder.ts#L657) | `callback inline` | `_fail` |
| [664–716](../../src/windowRounder.ts#L664) | `WindowRounder._reconcile` | `_disconnect`, `_forget`, `_onChanged`, `_actors`, `_workspace`, `actor.get_meta_window`, `win.is_finalized` |
| [672](../../src/windowRounder.ts#L672) | `callback de from` | `record.actor` |
| [673](../../src/windowRounder.ts#L673) | `callback de filter` | Operação local no escopo indicado |
| [674](../../src/windowRounder.ts#L674) | `callback de filter` | `actor.is_finalized`, `actor.is_destroyed` |
| [717–745](../../src/windowRounder.ts#L717) | `WindowRounder.getDiagnostics` | `record.effect.getPaintDiagnostics`, `record.reason`, `windows.length`, `record.effect`, `_failed`, `_records.size`, `_settings.radius` |
| [746–759](../../src/windowRounder.ts#L746) | `WindowRounder.destroy` | `Mainloop.source_remove`, `_disconnect`, `_forget`, `_dead`, `_pendingRecords`, `_idle`, `_signals` |
| [762–766](../../src/windowRounder.ts#L762) | `createPanelMask` | `(getMaskClass())`, `getMaskClass`, `mask.setPanelClip` |

### src/windowTracker.ts

[Arquivo](../../src/windowTracker.ts#L1) · 388 linhas · 28 rotinas e callbacks listados

**[Linhas 1–108](../../src/windowTracker.ts#L1).** Sinais por janela, observação, destruição e descoberta de atores. Ciclo real de janelas e contagem de grupos após limpeza.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [23–25](../../src/windowTracker.ts#L23) | `WindowTracker.constructor` | `_options` |
| [27](../../src/windowTracker.ts#L27) | `WindowTracker.watchedCount` | Operação local no escopo indicado |
| [28](../../src/windowTracker.ts#L28) | `WindowTracker.snapshotReady` | Operação local no escopo indicado |
| [29](../../src/windowTracker.ts#L29) | `WindowTracker.showingDesktopActive` | `_showingDesktopActive` |
| [31–33](../../src/windowTracker.ts#L31) | `WindowTracker.hasWindow` | Operação local no escopo indicado |
| [35–88](../../src/windowTracker.ts#L35) | `WindowTracker.watchWindow` | `_options.connect`, `win.is_finalized`, `win.get_monitor`, `_nextWindowGroupId` |
| [47–50](../../src/windowTracker.ts#L47) | `WindowTracker.watchWindow.update` | `_options.onWindowChanged` |
| [51–54](../../src/windowTracker.ts#L51) | `callback de connect (position-changed)` | `_options.onWindowChanged` |
| [55–58](../../src/windowTracker.ts#L55) | `callback de connect (size-changed)` | `_options.onWindowChanged` |
| [72–85](../../src/windowTracker.ts#L72) | `WindowTracker.watchWindow.unwatch` | `_options.disconnectGroup`, `invalidateSnapshot`, `_options.onWindowChanged` |
| [90–107](../../src/windowTracker.ts#L90) | `WindowTracker.watchExistingWindows` | `_options.getActiveWorkspace`, `workspace.list_windows`, `watchWindow`, `_options.getWindowActors`, `actor.is_finalized`, `actor.is_destroyed`, `actor.get_meta_window` |

**[Linhas 109–192](../../src/windowTracker.ts#L109).** Superfícies afetadas, retângulos atuais/anteriores e invalidadores de layout. Casos de mover/redimensionar e trocar monitor em fixtures.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [109–126](../../src/windowTracker.ts#L109) | `WindowTracker.affectedMonitors` | `win.is_finalized`, `win.get_monitor` |
| [128–135](../../src/windowTracker.ts#L128) | `WindowTracker.invalidateSnapshot` | `WeakMap`, `_snapshotReady`, `_frameRects` |
| [137–141](../../src/windowTracker.ts#L137) | `WindowTracker.noteGeometryChange` | Operação local no escopo indicado |
| [143–151](../../src/windowTracker.ts#L143) | `WindowTracker.getFrameRect` | `win.get_frame_rect` |
| [153](../../src/windowTracker.ts#L153) | `WindowTracker.getLastFrameRect` | Operação local no escopo indicado |
| [155–177](../../src/windowTracker.ts#L155) | `WindowTracker.windowLayoutChanged` | `_options.getActiveWorkspace`, `_isPolicyRelevantWindow`, `isRelevantWindow`, `_windowFlags`, `_snapshotReady`, `state.policy`, `state.visible` |
| [179–181](../../src/windowTracker.ts#L179) | `WindowTracker._windowFlags` | `WindowPolicy.isFullyMaximized`, `isFullscreen` |
| [183–191](../../src/windowTracker.ts#L183) | `WindowTracker._readShowingDesktopCompat` | `workspace.get_showing_desktop` |

**[Linhas 193–315](../../src/windowTracker.ts#L193).** Compatibilidade de Mostrar Área de Trabalho, snapshot e consultas por monitor. O applet real comandou Mostrar Área de Trabalho. Cache testado em mudanças de foco.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [193–239](../../src/windowTracker.ts#L193) | `WindowTracker.handleShowingDesktopChanged` | `_options.getActiveWorkspace`, `invalidateSnapshot`, `_readShowingDesktopCompat`, `workspace.list_windows`, `_isPolicyRelevantWindow`, `win.showing_on_its_workspace`, `win.is_hidden` |
| [241–298](../../src/windowTracker.ts#L241) | `WindowTracker.buildSnapshot` | `_options.getActiveWorkspace`, `_readShowingDesktopCompat`, `_options.canInferShowingDesktop`, `workspace.list_windows`, `_isPolicyRelevantWindow`, `isRelevantWindow`, `_windowFlags` |
| [300–304](../../src/windowTracker.ts#L300) | `WindowTracker.getLargeWindowState` | `buildSnapshot`, `cached.maximized`, `cached.fullscreen` |
| [306–309](../../src/windowTracker.ts#L306) | `WindowTracker.getWindowsForMonitor` | `buildSnapshot` |
| [311–314](../../src/windowTracker.ts#L311) | `WindowTracker.getWindowsOnOtherMonitors` | Operação local no escopo indicado |

**[Linhas 316–388](../../src/windowTracker.ts#L316).** Tipos de janela para a política, workspace, fullscreen e clear. Testes de relevância e ciclo real de foco.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [316–343](../../src/windowTracker.ts#L316) | `WindowTracker._isPolicyRelevantWindow` | `win.is_finalized`, `win.located_on_workspace`, `win.get_window_type`, `win.get_transient_for`, `parent.is_finalized`, `parent.get_transient_for`, `Meta.WindowType.NORMAL` |
| [345–366](../../src/windowTracker.ts#L345) | `WindowTracker.isRelevantWindow` | `win.is_finalized`, `win.showing_on_its_workspace`, `win.is_hidden`, `win.get_window_type`, `Meta.WindowType.NORMAL`, `Meta.WindowType.DIALOG`, `Meta.WindowType.MODAL_DIALOG` |
| [368–374](../../src/windowTracker.ts#L368) | `WindowTracker.isFullscreen` | `win.is_fullscreen`, `win.fullscreen` |
| [376–385](../../src/windowTracker.ts#L376) | `WindowTracker.clear` | `_options.disconnectGroup`, `WeakMap`, `invalidateSnapshot`, `_showingDesktopActive`, `_lastFrameRects` |

### resources/settingsPage.py

[Arquivo](../../resources/settingsPage.py#L1) · 1644 linhas · 86 rotinas e callbacks listados

**[Linhas 1–210](../../resources/settingsPage.py#L1).** Importação do XApp e tradução, mapeamento de schema/perfil, presets e ordenação. Cinco abas abriram via `xlet-settings` na sessão 6.8.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [34–43](../../resources/settingsPage.py#L34) | `_load_xapp_settings_compat` | `Path(__file__).with_name`, `Path`, `importlib.util.spec_from_file_location`, `ImportError`, `importlib.util.module_from_spec`, `spec.loader.exec_module` |
| [52–56](../../resources/settingsPage.py#L52) | `_load_translation` | `GLib.get_user_data_dir`, `Path`, `gettext.translation` |
| [62–76](../../resources/settingsPage.py#L62) | `_translate_schema_display_strings` | `_`, `options.items`, `value.values`, `_translate_schema_display_strings` |
| [204–208](../../resources/settingsPage.py#L204) | `_panel_sort_key` | Operação local no escopo indicado |

**[Linhas 211–309](../../resources/settingsPage.py#L211).** Proteção de escrita, ETags, revalidação dos bytes e reintrodução em bindings após falha. Casos de I/O e mudança concorrente no teste de persistência Python.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [211–308](../../resources/settingsPage.py#L211) | `_protect_settings_writes` | Operação local no escopo indicado |
| [220–236](../../resources/settingsPage.py#L220) | `_protect_settings_writes.set_value` | `bridge.selected_id`, `settings.get_value`, `dirty.setdefault`, `copy.deepcopy`, `original_set_value`, `reporter` |
| [238–286](../../resources/settingsPage.py#L238) | `_protect_settings_writes.save_settings` | `settings.file_obj.load_contents`, `OSError`, `json.loads`, `contents.decode`, `copy.deepcopy`, `dirty.keys`, `_PROFILE_FIELDS.keys` |
| [288–303](../../resources/settingsPage.py#L288) | `_protect_settings_writes.write_editor_values` | `values.items`, `settings.get_value`, `copy.deepcopy`, `settings.save_settings`, `notifier` |

**[Linhas 310–514](../../resources/settingsPage.py#L310).** Ponte do perfil, listeners, normalização, merge e propagação para o runtime. Paridade de gramática e persistência em teste, perfis reais conferidos no runtime.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [314–358](../../resources/settingsPage.py#L314) | `ProfileBridge.__init__` | `cinnamon.connect(changed::panels-enabled)`, `settings.listen(panel-profiles-json)`, `settings.listen(selected-panel-id)`, `settings.get_value(panel-profiles-json)`, `Gio.Settings.new`, `Gio.bus_get_sync`, `_protect_settings_writes` |
| [360–362](../../resources/settingsPage.py#L360) | `ProfileBridge.subscribe` | `callback`, `callbacks` |
| [364–368](../../resources/settingsPage.py#L364) | `ProfileBridge.unsubscribe` | `callbacks.remove`, `callbacks` |
| [370–375](../../resources/settingsPage.py#L370) | `ProfileBridge._notify` | `callback`, `callbacks` |
| [377–381](../../resources/settingsPage.py#L377) | `ProfileBridge._defaults` | `copy.deepcopy`, `_PROFILE_FIELDS.items`, `schema` |
| [383–387](../../resources/settingsPage.py#L383) | `ProfileBridge._editor_values` | `copy.deepcopy`, `settings.get_value`, `_PROFILE_FIELDS.items`, `settings` |
| [390–398](../../resources/settingsPage.py#L390) | `ProfileBridge._number` | `float`, `re.fullmatch`, `value.strip` |
| [401–403](../../resources/settingsPage.py#L401) | `ProfileBridge._reject_json_constant` | `ValueError` |
| [405–454](../../resources/settingsPage.py#L405) | `ProfileBridge._parse_document` | `ValueError`, `raw.strip`, `json.loads`, `_defaults`, `profiles.items`, `copy.deepcopy`, `schema['window-indicator-open-style']['options'].values` |
| [456–513](../../resources/settingsPage.py#L456) | `ProfileBridge._save` | `settings.get_value(panel-profiles-json)`, `settings.set_value(panel-profiles-json)`, `_parse_document`, `copy.deepcopy`, `settings.get_settings`, `json.dumps`, `current_raw.strip` |

**[Linhas 515–669](../../resources/settingsPage.py#L515).** Descoberta de monitor e painel, migração, seleção e descritor apresentável. `GetCurrentState` foi inspecionado. Perfis desconectados via fixture.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [515–533](../../resources/settingsPage.py#L515) | `ProfileBridge._monitor_indices` | `Gio.bus_get_sync`, `bus.call_sync('org.Cinnamon', '/org/Cinnamon', 'org.Cinnamon', 'GetMonitors', None, None, Gio.DBusCallFlags.NONE, 250, None).unpack`, `bus.call_sync`, `any`, `type`, `enumerate`, `_monitor_indices_cached` |
| [535–561](../../resources/settingsPage.py#L535) | `ProfileBridge._discover_panels` | `_monitor_indices`, `cinnamon.get_strv`, `panels.sort`, `cinnamon` |
| [560](../../resources/settingsPage.py#L560) | `lambda inline` | `_panel_sort_key` |
| [563–610](../../resources/settingsPage.py#L563) | `ProfileBridge._ensure_profiles` | `settings.get_value(target-mode)`, `settings.get_value(selected-panel-id)`, `settings.set_value(selected-panel-id)`, `_discover_panels`, `_editor_values`, `_defaults`, `next` |
| [612–643](../../resources/settingsPage.py#L612) | `ProfileBridge.entries` | `_discover_panels`, `_`, `doc` |
| [645–649](../../resources/settingsPage.py#L645) | `ProfileBridge.selected_id` | `settings.get_value(selected-panel-id)`, `settings`, `doc` |
| [651–653](../../resources/settingsPage.py#L651) | `ProfileBridge.selected_profile` | `selected_id`, `doc` |
| [655–668](../../resources/settingsPage.py#L655) | `ProfileBridge.select` | `settings.get_value(selected-panel-id)`, `settings.set_value(selected-panel-id)`, `selected_id`, `_flush_pending_edits`, `_load_selected_into_editor`, `_notify`, `doc` |

**[Linhas 670–930](../../resources/settingsPage.py#L670).** Flush/cancelamento GTK, ações de perfil, ativação, presets, cópia, reset e reidratação. Testes de troca de painel, edição pendente e concorrência.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [670–677](../../resources/settingsPage.py#L670) | `ProfileBridge.attach_editor_window` | `window.connect(set-focus)`, `window.connect(delete-event)`, `window.connect(destroy)`, `_remember_editor_focus`, `window.get_focus`, `_editor_window`, `_flush_on_close` |
| [679–682](../../resources/settingsPage.py#L679) | `ProfileBridge._remember_editor_focus` | `_focused_spin` |
| [684–691](../../resources/settingsPage.py#L684) | `ProfileBridge._flush_on_close` | `_flush_pending_edits`, `_report_editor_error`, `_editor_window`, `_focused_spin` |
| [694–697](../../resources/settingsPage.py#L694) | `ProfileBridge._cancel_timed_edit` | `GLib.source_remove` |
| [699–706](../../resources/settingsPage.py#L699) | `ProfileBridge._discard_pending_edits` | `spin.set_value`, `spin.get_value`, `_cancel_timed_edit` |
| [708–735](../../resources/settingsPage.py#L708) | `ProfileBridge._flush_pending_edits` | `spin.get_text`, `spin.set_value`, `spin.get_value`, `spin.set_text`, `spin.update`, `target.get_property`, `widget.map_set` |
| [737–743](../../resources/settingsPage.py#L737) | `ProfileBridge.set_enabled` | `selected_profile`, `_save`, `_notify` |
| [745–756](../../resources/settingsPage.py#L745) | `ProfileBridge.copy_from` | `selected_id`, `copy.deepcopy`, `_save`, `_reload_reset_profiles`, `doc` |
| [758–772](../../resources/settingsPage.py#L758) | `ProfileBridge.apply_preset` | `selected_profile`, `_defaults`, `_VISUAL_PRESETS.values`, `copy.deepcopy`, `profile['values'].update`, `_save`, `_reload_reset_profiles` |
| [774–782](../../resources/settingsPage.py#L774) | `ProfileBridge.reset_selected` | `selected_profile`, `_defaults`, `_save`, `_reload_reset_profiles` |
| [784–797](../../resources/settingsPage.py#L784) | `ProfileBridge.reset_all` | `_defaults`, `doc['profiles'].values`, `copy.deepcopy`, `_save`, `_reload_reset_profiles`, `doc` |
| [799–804](../../resources/settingsPage.py#L799) | `ProfileBridge._reload_reset_profiles` | `_load_selected_into_editor`, `_notify`, `_discard_pending_edits` |
| [806–821](../../resources/settingsPage.py#L806) | `ProfileBridge.selected_descriptor` | `_`, `selected_id`, `selected_profile`, `entries`, `invalid_profiles` |
| [823–861](../../resources/settingsPage.py#L823) | `ProfileBridge._load_selected_into_editor` | `settings.get_value(selected-panel-id)`, `selected_id`, `_discard_pending_edits`, `copy.deepcopy`, `_PROFILE_FIELDS.items`, `editor_values.items`, `settings.get_value` |
| [863–878](../../resources/settingsPage.py#L863) | `ProfileBridge._on_editor_changed` | `selected_profile`, `copy.deepcopy`, `_save`, `_report_editor_error`, `_notify`, `loading_editor`, `invalid_profiles` |
| [880–886](../../resources/settingsPage.py#L880) | `ProfileBridge._report_editor_error` | `_notify`, `reporter`, `write_error`, `settings` |
| [888–906](../../resources/settingsPage.py#L888) | `ProfileBridge._on_profiles_changed` | `_parse_document`, `copy.deepcopy`, `print`, `_notify`, `_ensure_profiles`, `_report_editor_error`, `saving_profiles` |
| [908–916](../../resources/settingsPage.py#L908) | `ProfileBridge._on_selected_changed` | `_load_selected_into_editor`, `_notify`, `_report_editor_error` |
| [918–928](../../resources/settingsPage.py#L918) | `ProfileBridge._on_panels_enabled_changed` | `_notify`, `_ensure_profiles`, `_report_editor_error`, `_monitor_indices_cached`, `_monitor_indices_cache` |

**[Linhas 931–1091](../../resources/settingsPage.py#L931).** Exportar, importar e resetar preferências com proteção do journal de altura. Casos válidos e inválidos, round-trip e falha de I/O nos testes.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [931–937](../../resources/settingsPage.py#L931) | `_bridge_for` | `id`, `ProfileBridge` |
| [940–1090](../../resources/settingsPage.py#L940) | `_protect_local_settings` | Operação local no escopo indicado |
| [946–954](../../resources/settingsPage.py#L946) | `_protect_local_settings.flush_pending_edits` | `bridge._flush_pending_edits`, `on_settings_error` |
| [956–990](../../resources/settingsPage.py#L956) | `_protect_local_settings.apply_values` | `copy.deepcopy`, `settings.get_settings`, `ValueError`, `values.items`, `dirty.update`, `settings.save_settings`, `settings.do_key_update` |
| [992–1017](../../resources/settingsPage.py#L992) | `_protect_local_settings.save_to_file` | `flush_pending_edits`, `Path`, `destination.exists`, `destination.samefile`, `ValueError`, `settings.get_settings().items`, `settings.get_settings` |
| [1019–1076](../../resources/settingsPage.py#L1019) | `_protect_local_settings.load_from_file` | `settings.get_value(selected-panel-id)`, `json.loads`, `Path(filepath).read_text`, `Path`, `ValueError`, `any`, `imported.items` |
| [1078–1085](../../resources/settingsPage.py#L1078) | `_protect_local_settings.reset_to_defaults` | `apply_values`, `copy.deepcopy`, `settings.settings.items`, `on_settings_error` |

**[Linhas 1092–1199](../../resources/settingsPage.py#L1092).** Controle de raio, criação das páginas, integração com XApp e timer. Editor real abriu. Limites e formatação também reproduzidos em fixture.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [1095–1098](../../resources/settingsPage.py#L1095) | `ApplicationRadiusRange.__init__` | `super().__init__`, `super`, `refreshing` |
| [1100–1110](../../resources/settingsPage.py#L1100) | `ApplicationRadiusRange.apply_later` | `GLib.source_remove`, `content_widget.get_value`, `float`, `get_value`, `content_widget.get_adjustment().get_upper`, `content_widget.get_adjustment`, `super().apply_later` |
| [1112–1118](../../resources/settingsPage.py#L1112) | `ApplicationRadiusRange.round_value_to_step` | `widget.get_adjustment().get_upper`, `widget.get_adjustment`, `widget.set_value`, `super().round_value_to_step`, `super` |
| [1120–1127](../../resources/settingsPage.py#L1120) | `ApplicationRadiusRange.refresh_limit` | `content_widget.set_range`, `content_widget.set_value`, `float`, `get_value`, `max_label.set_text`, `refreshing`, `content_widget` |
| [1133–1199](../../resources/settingsPage.py#L1133) | `ScrollableSettingsPage.__init__` | `connect(hierarchy-changed)`, `connect(destroy)`, `Gtk.ScrolledWindow`, `Gtk.Viewport`, `GLib.timeout_add`, `super().__init__`, `super` |
| [1170](../../resources/settingsPage.py#L1170) | `lambda de _protect_local_settings` | `_report_settings_error` |

**[Linhas 1200–1434](../../resources/settingsPage.py#L1200).** Relato de erro, controles, chamada assíncrona D-Bus, fallback e cancelamento. `GetApplicationRadiusLimit` e fallback testados pelo runner Python.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [1201–1204](../../resources/settingsPage.py#L1201) | `ScrollableSettingsPage._attach_editor_window` | `get_toplevel`, `_editor_bridge.attach_editor_window`, `_editor_bridge` |
| [1206–1209](../../resources/settingsPage.py#L1206) | `ScrollableSettingsPage._load_schema` | `Path(__file__).with_name`, `Path`, `schema_path.open`, `_translate_schema_display_strings`, `json.load` |
| [1211–1222](../../resources/settingsPage.py#L1211) | `ScrollableSettingsPage._report_import_error` | `Gtk.MessageDialog`, `print`, `get_toplevel`, `_`, `dialog.format_secondary_text`, `dialog.run`, `dialog.destroy` |
| [1224–1241](../../resources/settingsPage.py#L1224) | `ScrollableSettingsPage._report_settings_error` | `Gtk.MessageDialog`, `print`, `bridge._notify`, `get_toplevel`, `_`, `dialog.format_secondary_text`, `dialog.run` |
| [1243–1250](../../resources/settingsPage.py#L1243) | `ScrollableSettingsPage._run_profile_action` | `action`, `_bridge._notify`, `_report_settings_error`, `_bridge` |
| [1252–1264](../../resources/settingsPage.py#L1252) | `ScrollableSettingsPage._row` | `Gtk.Box`, `Gtk.Label`, `row.set_hexpand`, `label.set_xalign`, `label.set_hexpand`, `label.set_mnemonic_widget`, `label.set_tooltip_text` |
| [1266–1356](../../resources/settingsPage.py#L1266) | `ScrollableSettingsPage._build_panel_header` | `_panel_combo.connect(changed)`, `_enabled_switch.connect(notify::active)`, `apply_button.connect(clicked)`, `_copy_button.connect(clicked)`, `_reset_panel_button.connect(clicked)`, `_reset_all_button.connect(clicked)`, `Gtk.Box` |
| [1358–1362](../../resources/settingsPage.py#L1358) | `ScrollableSettingsPage._refresh_profile_context` | `_refresh_panel_header`, `_refresh_contextual_controls`, `_refresh_radius_limit`, `_radius_widget` |
| [1364–1385](../../resources/settingsPage.py#L1364) | `ScrollableSettingsPage._refresh_radius_limit` | `Gio.Cancellable`, `GLib.Variant`, `callable`, `mapped`, `_bridge.selected_id`, `_radius_widget.refresh_limit`, `_read_legacy_radius_limit` |
| [1387–1403](../../resources/settingsPage.py#L1387) | `ScrollableSettingsPage._on_radius_reply` | `_bridge.selected_id`, `_refresh_radius_limit`, `bus.call_finish(result).unpack`, `bus.call_finish`, `_read_legacy_radius_limit`, `math.isfinite`, `_radius_widget.refresh_limit` |
| [1405–1414](../../resources/settingsPage.py#L1405) | `ScrollableSettingsPage._read_legacy_radius_limit` | `GLib.get_user_runtime_dir`, `GLib.get_tmp_dir`, `Path`, `json.loads`, `path.read_text`, `next`, `float` |
| [1416–1422](../../resources/settingsPage.py#L1416) | `ScrollableSettingsPage._on_destroy` | `GLib.source_remove`, `_stop_radius_refresh`, `_bridge.unsubscribe`, `_contextual_refresh_id`, `_bridge`, `_refresh_profile_context` |
| [1424–1433](../../resources/settingsPage.py#L1424) | `ScrollableSettingsPage._stop_radius_refresh` | `GLib.source_remove`, `request.cancel`, `_radius_refresh_id`, `_radius_request`, `_radius_widget` |

**[Linhas 1435–1644](../../resources/settingsPage.py#L1435).** Rótulos, seleção, controles contextuais, operações do editor, widgets e limpeza. Testes de cabeçalho/feedback, abas reais e avisos por orientação em fixture.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [1435–1486](../../resources/settingsPage.py#L1435) | `ScrollableSettingsPage._refresh_panel_header` | `_bridge.selected_id`, `_bridge.entries`, `_panel_combo.remove_all`, `enumerate`, `_panel_combo.set_active_id`, `_panel_combo.set_active`, `_bridge.selected_profile` |
| [1488–1491](../../resources/settingsPage.py#L1488) | `ScrollableSettingsPage._schedule_post_show_visibility_refresh` | `GLib.idle_add`, `_contextual_refresh_id`, `_refresh_post_show_visibility_idle` |
| [1493–1497](../../resources/settingsPage.py#L1493) | `ScrollableSettingsPage._refresh_post_show_visibility_idle` | `_refresh_contextual_controls`, `_refresh_vertical_notice`, `_contextual_refresh_id` |
| [1499–1507](../../resources/settingsPage.py#L1499) | `ScrollableSettingsPage._refresh_vertical_notice` | `_bridge.selected_profile`, `XAppSettingsCompat.set_row_visible`, `_vertical_notice`, `_bridge` |
| [1509–1518](../../resources/settingsPage.py#L1509) | `ScrollableSettingsPage._refresh_contextual_controls` | `_contextual_widgets.items`, `_settings.get_value`, `XAppSettingsCompat.set_row_visible`, `_contextual_widgets`, `_settings` |
| [1520–1525](../../resources/settingsPage.py#L1520) | `ScrollableSettingsPage._on_panel_combo_changed` | `combo.get_active_id`, `_run_profile_action`, `_updating_header`, `_bridge` |
| [1527–1530](../../resources/settingsPage.py#L1527) | `ScrollableSettingsPage._on_enabled_changed` | `_run_profile_action`, `switch.get_active`, `_updating_header`, `_bridge` |
| [1532–1534](../../resources/settingsPage.py#L1532) | `ScrollableSettingsPage._on_preset_clicked` | `_run_profile_action`, `_preset_combo.get_active_id`, `_bridge`, `_preset_combo` |
| [1536–1541](../../resources/settingsPage.py#L1536) | `ScrollableSettingsPage._on_copy_clicked` | `_copy_combo.get_active_id`, `_run_profile_action`, `_bridge`, `_copy_combo` |
| [1543–1560](../../resources/settingsPage.py#L1543) | `ScrollableSettingsPage._confirm_reset` | `Gtk.MessageDialog`, `get_toplevel`, `dialog.format_secondary_text`, `dialog.add_button`, `_`, `dialog.get_widget_for_response`, `destructive.get_style_context().add_class` |
| [1562–1570](../../resources/settingsPage.py#L1562) | `ScrollableSettingsPage._on_reset_panel_clicked` | `_bridge.selected_descriptor`, `_confirm_reset`, `_`, `_run_profile_action`, `_bridge` |
| [1572–1579](../../resources/settingsPage.py#L1572) | `ScrollableSettingsPage._on_reset_all_clicked` | `_confirm_reset`, `_`, `_run_profile_action`, `_bridge` |
| [1581–1616](../../resources/settingsPage.py#L1581) | `ScrollableSettingsPage._build_sections` | `JSONSettingsRevealer`, `_content.add_reveal_section`, `_content.add_section`, `_create_widget`, `section.add_reveal_row`, `section.add_row`, `_page_info` |
| [1618–1640](../../resources/settingsPage.py#L1618) | `ScrollableSettingsPage._create_widget` | `widget.connect(destroy)`, `Text`, `globals`, `ApplicationRadiusRange`, `widget_class`, `_editor_bridge._timed_widgets.add`, `_radius_widget` |
| [1642–1644](../../resources/settingsPage.py#L1642) | `ScrollableSettingsPage._stop_timed_widget` | `_editor_bridge._cancel_timed_edit`, `_editor_bridge._timed_widgets.discard`, `_editor_bridge` |

### resources/xappSettingsCompat.py

[Arquivo](../../resources/xappSettingsCompat.py#L1) · 64 linhas · 3 rotinas e callbacks listados

**[Linhas 1–64](../../resources/xappSettingsCompat.py#L1).** Identificação da linha GTK do XApp, fallback para widget/linha e atualização de visibilidade. XApp 3.4.3 e testes da UI. A estrutura privada permanece isolada em um módulo.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [20–29](../../resources/xappSettingsCompat.py#L20) | `XAppSettingsCompat._find_ancestor` | `current.get_parent` |
| [32–57](../../resources/xappSettingsCompat.py#L32) | `XAppSettingsCompat.row_container` | `cls._find_ancestor`, `row.get_parent`, `list_box.get_parent` |
| [60–64](../../resources/xappSettingsCompat.py#L60) | `XAppSettingsCompat.set_row_visible` | `cls.row_container`, `target.set_visible` |

### tools/audit.cjs

[Arquivo](../../tools/audit.cjs#L1) · 647 linhas · 15 rotinas e callbacks listados

**[Linhas 1–647](../../tools/audit.cjs#L1).** Grafo de projetos, regras arquiteturais, flags e contratos de dependência do build. Rodou tanto no `npm test` da CI quanto no build de release. Validação estrutural.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [9–12](../../tools/audit.cjs#L9) | `fail` | `process.stderr.write` |
| [13–15](../../tools/audit.cjs#L13) | `ok` | `process.stdout.write` |
| [19](../../tools/audit.cjs#L19) | `callback de filter` | `name.endsWith` |
| [20](../../tools/audit.cjs#L20) | `callback de map` | `path.basename` |
| [30–32](../../tools/audit.cjs#L30) | `onUnRecoverableConfigFileDiagnostic` | `ts.flattenDiagnosticMessageText`, `diagnostic.messageText` |
| [50](../../tools/audit.cjs#L50) | `callback de filter` | `diagnostic.code` |
| [54](../../tools/audit.cjs#L54) | `getCurrentDirectory` | Operação local no escopo indicado |
| [55](../../tools/audit.cjs#L55) | `getCanonicalFileName` | Operação local no escopo indicado |
| [56](../../tools/audit.cjs#L56) | `getNewLine` | Operação local no escopo indicado |
| [80](../../tools/audit.cjs#L80) | `callback de map` | Operação local no escopo indicado |
| [81–86](../../tools/audit.cjs#L81) | `callback de filter` | `name.replace`, `extensionSource.match`, `RegExp`, `(extensionSource.match(new RegExp(\\bthis\\.${escaped}\\b, 'g')) \|\| []).length`, `(extensionSource.match(new RegExp(\\bextension\\.${escaped}\\b, 'g')) \|\| []).length` |
| [115](../../tools/audit.cjs#L115) | `callback de map` | `fs.readFileSync` |
| [611](../../tools/audit.cjs#L611) | `callback de filter` | `name.endsWith` |
| [637](../../tools/audit.cjs#L637) | `callback de filter` | Operação local no escopo indicado |
| [637](../../tools/audit.cjs#L637) | `callback de map` | `line.startsWith` |

### tools/build.cjs

[Arquivo](../../tools/build.cjs#L1) · 57 linhas · 2 rotinas e callbacks listados

**[Linhas 1–57](../../tools/build.cjs#L1).** Compilação de cada referência, montagem do dist, cópia de recursos e catálogo. Os 26 arquivos auditados do runtime são idênticos aos instalados.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [13](../../tools/build.cjs#L13) | `callback de map` | Operação local no escopo indicado |
| [14](../../tools/build.cjs#L14) | `callback de filter` | `line.startsWith` |

### tools/clean.cjs

[Arquivo](../../tools/clean.cjs#L1) · 7 linhas · 0 rotinas e callbacks listados

**[Linhas 1–7](../../tools/clean.cjs#L1).** Remoção de diretórios de saída conhecidos no próprio repositório. Entrada auxiliar. CI e reinstalação cobrem a recriação dos artefatos.

### tools/projects.cjs

[Arquivo](../../tools/projects.cjs#L1) · 25 linhas · 2 rotinas e callbacks listados

**[Linhas 1–25](../../tools/projects.cjs#L1).** Lista canônica das referências TS e detecção de nomes ausentes/duplicados. 22 configs e 22 módulos no build e na auditoria estrutural.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [8–23](../../tools/projects.cjs#L8) | `projectNames` | `fs.readFileSync`, `config.references`, `names.length`, `new Set(names).size` |
| [11–17](../../tools/projects.cjs#L11) | `callback de map` | `path.basename`, `path.extname`, `reference.path` |

### tools/typecheck.cjs

[Arquivo](../../tools/typecheck.cjs#L1) · 20 linhas · 4 rotinas e callbacks listados

**[Linhas 1–20](../../tools/typecheck.cjs#L1).** Resolução dos projetos e chamada do compilador com verificação estrita. TS 5.8.3 usado na CI. Assinaturas nativas críticas cruzadas separadamente.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [6](../../tools/typecheck.cjs#L6) | `onUnRecoverableConfigFileDiagnostic` | `ts.flattenDiagnosticMessageText`, `d.messageText` |
| [15](../../tools/typecheck.cjs#L15) | `getCanonicalFileName` | Operação local no escopo indicado |
| [15](../../tools/typecheck.cjs#L15) | `getCurrentDirectory` | Operação local no escopo indicado |
| [15](../../tools/typecheck.cjs#L15) | `getNewLine` | Operação local no escopo indicado |

### tools/i18n.py

[Arquivo](../../tools/i18n.py#L1) · 233 linhas · 15 rotinas e callbacks listados

**[Linhas 1–233](../../tools/i18n.py#L1).** Descoberta dos locales, extração do catálogo, verificação de cobertura e geração de MO. 183 mensagens e catálogos completos pt_BR/es na CI.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [19–28](../../tools/i18n.py#L19) | `maintained_locales` | `linguas.read_text(encoding='utf-8').splitlines`, `linguas.read_text`, `raw.strip`, `locale.startswith`, `SystemExit` |
| [31–32](../../tools/i18n.py#L31) | `_json_string` | `json.dumps` |
| [35–55](../../tools/i18n.py#L35) | `_extract_schema_strings` | `json.loads`, `path.read_text`, `walk` |
| [39–52](../../tools/i18n.py#L39) | `_extract_schema_strings.walk` | `text.strip`, `out.extend`, `label.strip`, `value.values`, `walk` |
| [58–60](../../tools/i18n.py#L58) | `_extract_metadata_strings` | `json.loads`, `path.read_text` |
| [63–73](../../tools/i18n.py#L63) | `_extract_python_strings` | `ast.parse`, `path.read_text`, `ast.walk` |
| [76–79](../../tools/i18n.py#L76) | `_extract_typescript_strings` | `path.read_text`, `re.compile`, `json.loads`, `match.group`, `pattern.finditer` |
| [82–89](../../tools/i18n.py#L82) | `messages` | `_extract_metadata_strings`, `_extract_schema_strings`, `_extract_python_strings`, `(ROOT / 'src').glob`, `_extract_typescript_strings`, `dict.fromkeys`, `text.strip` |
| [92–111](../../tools/i18n.py#L92) | `write_pot` | `_json_string`, `messages`, `path.parent.mkdir`, `path.write_text` |
| [114–143](../../tools/i18n.py#L114) | `parse_po` | `path.read_text(encoding='utf-8').splitlines`, `path.read_text`, `raw.strip`, `flush`, `line.startswith`, `ast.literal_eval`, `line[6:].strip` |
| [119–124](../../tools/i18n.py#L119) | `parse_po.flush` | Operação local no escopo indicado |
| [146–157](../../tools/i18n.py#L146) | `check_catalog` | `parse_po`, `messages`, `catalog.get(text, '').strip`, `repr`, `SystemExit` |
| [160–190](../../tools/i18n.py#L160) | `write_mo` | `parse_po`, `msgid.encode`, `msgstr.encode`, `catalog.items`, `bytearray`, `struct.pack`, `mo_path.parent.mkdir` |
| [193–197](../../tools/i18n.py#L193) | `compile_all` | `maintained_locales`, `check_catalog`, `write_mo` |
| [200–229](../../tools/i18n.py#L200) | `main` | `argparse.ArgumentParser`, `parser.add_subparsers`, `sub.add_parser`, `compile_parser.add_argument`, `parser.parse_args`, `write_pot`, `messages` |

### tools/package-spice.py

[Arquivo](../../tools/package-spice.py#L1) · 82 linhas · 5 rotinas e callbacks listados

**[Linhas 1–82](../../tools/package-spice.py#L1).** Estrutura do Spices, metadata, ícone, cópia de runtime e ZIP. Pacote validado pelos testes locais. `validate-spice` oficial pendente.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [21–22](../../tools/package-spice.py#L21) | `sha256` | `hashlib.sha256(path.read_bytes()).hexdigest`, `hashlib.sha256`, `path.read_bytes` |
| [25–37](../../tools/package-spice.py#L25) | `copy_runtime` | `shutil.copytree`, `po_dir.iterdir`, `path.is_file`, `path.unlink`, `shutil.rmtree`, `shutil.copyfile` |
| [40–47](../../tools/package-spice.py#L40) | `write_metadata` | `(OUT / 'info.json').write_text`, `json.dumps`, `shutil.copyfile` |
| [50–61](../../tools/package-spice.py#L50) | `write_zip` | `ZIP.exists`, `ZIP.unlink`, `zipfile.ZipFile`, `OUT.rglob`, `path.is_file`, `path.relative_to(OUT).as_posix`, `path.relative_to` |
| [64–78](../../tools/package-spice.py#L64) | `main` | `(DIST_UUID / 'extension.js').is_file`, `SystemExit`, `(ASSETS / asset).is_file`, `OUT.exists`, `shutil.rmtree`, `OUT.parent.mkdir`, `copy_runtime` |

### tools/package.py

[Arquivo](../../tools/package.py#L1) · 120 linhas · 5 rotinas e callbacks listados

**[Linhas 1–120](../../tools/package.py#L1).** ZIPs, launcher autoextraível e manifestos vinculados à versão. Checks de extração e paridade por SHA-256 concluídos.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [23–24](../../tools/package.py#L23) | `sha` | `hashlib.sha256(path.read_bytes()).hexdigest`, `hashlib.sha256`, `path.read_bytes` |
| [27–34](../../tools/package.py#L27) | `write_zip` | `zipfile.ZipFile`, `zipfile.ZipInfo`, `archive.writestr`, `path.read_bytes` |
| [29](../../tools/package.py#L29) | `lambda inline` | Operação local no escopo indicado |
| [37–116](../../tools/package.py#L37) | `main` | `(DIST / UUID / 'extension.js').is_file`, `SystemExit`, `RELEASE.mkdir`, `BUNDLE.exists`, `shutil.rmtree`, `shutil.copytree`, `shutil.copyfile` |
| [57](../../tools/package.py#L57) | `lambda inline` | Operação local no escopo indicado |

### tools/release_check.py

[Arquivo](../../tools/release_check.py#L1) · 254 linhas · 13 rotinas e callbacks listados

**[Linhas 1–254](../../tools/release_check.py#L1).** Contrato de versões/tags, manifestos, hashes, payload e árvore Spices. `check:release` e `check:artifacts` aprovados.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [22–23](../../tools/release_check.py#L22) | `fail` | `SystemExit` |
| [26–30](../../tools/release_check.py#L26) | `read_json` | `json.loads`, `path.read_text`, `fail`, `path.relative_to` |
| [33–37](../../tools/release_check.py#L33) | `require_semver` | `SEMVER_RE.fullmatch`, `fail` |
| [40–51](../../tools/release_check.py#L40) | `semver_key` | `require_semver`, `tuple`, `m.group`, `token.isdigit` |
| [54–55](../../tools/release_check.py#L54) | `sha256` | `hashlib.sha256(path.read_bytes()).hexdigest`, `hashlib.sha256`, `path.read_bytes` |
| [58–59](../../tools/release_check.py#L58) | `package_version` | `read_json` |
| [62–66](../../tools/release_check.py#L62) | `extract_one` | `re.search`, `fail`, `match.group` |
| [69–141](../../tools/release_check.py#L69) | `source_check` | `read_json`, `require_semver`, `fail`, `(ROOT / 'resources' / 'metadata.json').read_text`, `(ROOT / 'resources' / 'install.sh').read_text`, `extract_one`, `(ROOT / 'CHANGELOG.md').read_text` |
| [144–161](../../tools/release_check.py#L144) | `parse_checksum_file` | `path.read_text(encoding='utf-8').splitlines`, `path.read_text`, `line.strip`, `fail`, `name.strip`, `name.startswith`, `re.fullmatch` |
| [164–174](../../tools/release_check.py#L164) | `verify_checksum_manifest` | `parse_checksum_file`, `fail`, `entries.items`, `artifact.is_file`, `sha256` |
| [177–229](../../tools/release_check.py#L177) | `artifacts_check` | `package_version`, `require_semver`, `read_json`, `fail`, `verify_checksum_manifest`, `zipfile.ZipFile`, `zf.namelist` |
| [232–238](../../tools/release_check.py#L232) | `tag_check` | `package_version`, `fail`, `require_semver`, `print` |
| [241–250](../../tools/release_check.py#L241) | `main` | `source_check`, `artifacts_check`, `tag_check`, `fail` |

### tools/release_meta.py

[Arquivo](../../tools/release_meta.py#L1) · 36 linhas · 2 rotinas e callbacks listados

**[Linhas 1–36](../../tools/release_meta.py#L1).** Versão canônica e lista de fontes para empacotamento. Paridade de versão confirmada em CI.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [19–23](../../tools/release_meta.py#L19) | `version` | `json.loads`, `(ROOT / 'package.json').read_text`, `SEMVER_RE.fullmatch`, `SystemExit` |
| [26–36](../../tools/release_meta.py#L26) | `source_files` | `(ROOT / 'tools' / 'source-files.txt').read_text(encoding='utf-8').splitlines`, `(ROOT / 'tools' / 'source-files.txt').read_text`, `line.strip`, `name.startswith`, `Path(name).is_absolute`, `Path`, `path.resolve` |

### tools/test-session.py

[Arquivo](../../tools/test-session.py#L1) · 305 linhas · 25 rotinas e callbacks listados

**[Linhas 1–305](../../tools/test-session.py#L1).** Orquestração GTK, medição do processo, cenários, validação de integridade e limpeza. Executado antes com o mesmo build. CPU/RSS do processo Cinnamon e cadência de paint, cobertura sem GPU física.

| Linhas | Rotina | Referências diretas |
| --- | --- | --- |
| [23–29](../../tools/test-session.py#L23) | `bounded` | Operação local no escopo indicado |
| [24–28](../../tools/test-session.py#L24) | `bounded.parse` | `argparse.ArgumentTypeError` |
| [32–301](../../tools/test-session.py#L32) | `main` | `progress.connect(draw)`, `Gio.bus_get_sync`, `GLib.get_user_config_dir`, `GLib.get_user_data_dir`, `Gio.Settings.new`, `Gtk.ProgressBar`, `GLib.timeout_add` |
| [59–68](../../tools/test-session.py#L59) | `main.evaluate` | `GLib.Variant`, `bus.call_sync('org.Cinnamon', '/org/Cinnamon', 'org.Cinnamon', 'Eval', GLib.Variant('(s)', (code,)), None, Gio.DBusCallFlags.NONE, 10000, None).unpack`, `bus.call_sync`, `RuntimeError`, `json.loads` |
| [70–74](../../tools/test-session.py#L70) | `main.save` | `args.output.parent.mkdir`, `args.output.with_name`, `temporary.write_text`, `json.dumps`, `temporary.replace` |
| [76–81](../../tools/test-session.py#L76) | `main.pump` | `Gtk.events_pending`, `Gtk.main_iteration_do`, `time.monotonic`, `time.sleep` |
| [83–88](../../tools/test-session.py#L83) | `main.window` | `Gtk.Window`, `item.set_default_size`, `item.show_all` |
| [90–94](../../tools/test-session.py#L90) | `main.process_stats` | `Path(f'/proc/{pid}/stat').read_text().rsplit`, `Path(f'/proc/{pid}/stat').read_text`, `Path`, `Path(f'/proc/{pid}/status').read_text().splitlines`, `Path(f'/proc/{pid}/status').read_text`, `os.sysconf`, `next` |
| [96–117](../../tools/test-session.py#L96) | `main.phase` | `evaluate`, `process_stats`, `time.monotonic`, `work`, `zip`, `start['metrics'].items`, `round` |
| [105](../../tools/test-session.py#L105) | `lambda inline` | `math.ceil` |
| [148](../../tools/test-session.py#L148) | `lambda de phase` | `pump` |
| [159–167](../../tools/test-session.py#L159) | `main.move_resize` | `evaluate`, `pump` |
| [169](../../tools/test-session.py#L169) | `lambda de phase` | `move_resize` |
| [170](../../tools/test-session.py#L170) | `lambda de phase` | `move_resize` |
| [172–175](../../tools/test-session.py#L172) | `main.views` | `open_view`, `pump`, `close_view` |
| [177–184](../../tools/test-session.py#L177) | `main.open_view` | `evaluate`, `time.monotonic`, `pump`, `AssertionError` |
| [186–191](../../tools/test-session.py#L186) | `main.close_view` | `evaluate`, `time.monotonic`, `pump`, `AssertionError` |
| [195–205](../../tools/test-session.py#L195) | `main.overlapping_edit` | `evaluate`, `pump`, `open_view`, `AssertionError` |
| [208–211](../../tools/test-session.py#L208) | `main.lifecycle` | `window`, `pump`, `item.destroy`, `windows.remove` |
| [216](../../tools/test-session.py#L216) | `lambda inline` | `evaluate` |
| [220–236](../../tools/test-session.py#L220) | `main.bluetooth` | `subprocess.Popen`, `time.monotonic`, `count`, `pump`, `AssertionError`, `evaluate`, `process.poll` |
| [242–244](../../tools/test-session.py#L242) | `main.draw` | Operação local no escopo indicado |
| [245–248](../../tools/test-session.py#L245) | `main.pulse` | `progress.pulse` |
| [256](../../tools/test-session.py#L256) | `lambda de phase` | `pump` |
| [262](../../tools/test-session.py#L262) | `lambda de phase` | `pump` |

## Instalação e diagnóstico

| Arquivo e faixa | Contrato revisado | Resultado |
| --- | --- | --- |
| [resources/install.sh 1–34](../../resources/install.sh#L1) | UUID, diretórios XDG, nomes de backup, flags | CI de instalação e XDG. |
| [resources/install.sh 35–69](../../resources/install.sh#L35) | `cleanup` e rollback | APT-03 no marcador da cópia de preferências. |
| [resources/install.sh 70–125](../../resources/install.sh#L70) | Valida usuário, manifesto, locales, configuração e editor | CI de extração e instalação. |
| [resources/install.sh 126–159](../../resources/install.sh#L126) | Staging, permissões e cópias para backup | CI de atualização de UUID público. |
| [resources/install.sh 160–173](../../resources/install.sh#L160) | Copia e compara o JSON de preferências legado | APT-03 reproduzido com falha após cópia parcial. |
| [resources/install.sh 174–208](../../resources/install.sh#L174) | Arquiva extensões, publica locales e staging | Verificações de troca de diretório e paridade de catálogos. |
| [resources/install.sh 209–250](../../resources/install.sh#L209) | Migra enabled-extensions e preserva o override `!` | Casos legados, duplicatas e UUIDs independentes na CI. |
| [resources/install.sh 251–283](../../resources/install.sh#L251) | Resultado, instruções de sessão e diagnóstico | Caminhos conferidos com a instalação por XDG. |
| [resources/diagnose.sh 1–17](../../resources/diagnose.sh#L1) | Inicialização, paths e função `section` | Leitura e preparação dos pontos de coleta. |
| [resources/diagnose.sh 18–75](../../resources/diagnose.sh#L18) | Sessão, metadata e visualização da configuração efetiva | Leitura de settings e perfil por painel. |
| [resources/diagnose.sh 76–102](../../resources/diagnose.sh#L76) | GSettings, X11 e Wayland | Ferramentas X11 limitadas à ramificação de sessão X11. |
| [resources/diagnose.sh 103–227](../../resources/diagnose.sh#L103) | Diagnóstico ao vivo e fallback local | Contratos de exportação D-Bus e JSON com versão. |
| [resources/diagnose.sh 228–255](../../resources/diagnose.sh#L228) | Looking Glass, journal, erros de sessão e encerramento | Filtros relevantes ao UUID e suporte a arquivo ausente. |

## Schema, metadata e contratos de build

O número da linha de cada controle do editor permite cruzar o schema com `_PROFILE_FIELDS`, `normalizeValues` e os testes de paridade. As propriedades de seção, descrição, dependência e limites fazem parte da faixa do controle.

| Linhas | Chave no schema | Tipo | Dependência |
| --- | --- | --- | --- |
| [2–281](../../resources/settings-schema.json#L2) | `layout` | `layout` | — |
| [282–290](../../resources/settings-schema.json#L282) | `normal-opacity` | `scale` | — |
| [291–295](../../resources/settings-schema.json#L291) | `adaptive-enabled` | `switch` | — |
| [296–305](../../resources/settings-schema.json#L296) | `window-opacity` | `scale` | `adaptive-enabled` |
| [306–314](../../resources/settings-schema.json#L306) | `transition-duration` | `spinbutton` | — |
| [315–324](../../resources/settings-schema.json#L315) | `touch-tolerance` | `spinbutton` | `adaptive-enabled` |
| [325–333](../../resources/settings-schema.json#L325) | `target-mode` | `combobox` | — |
| [334–338](../../resources/settings-schema.json#L334) | `custom-height-enabled` | `switch` | — |
| [339–348](../../resources/settings-schema.json#L339) | `panel-height` | `spinbutton` | `custom-height-enabled` |
| [349–353](../../resources/settings-schema.json#L349) | `custom-width-enabled` | `switch` | — |
| [354–365](../../resources/settings-schema.json#L354) | `width-mode` | `combobox` | `custom-width-enabled` |
| [366–375](../../resources/settings-schema.json#L366) | `width-percent` | `scale` | `custom-width-enabled` |
| [376–385](../../resources/settings-schema.json#L376) | `width-pixels` | `spinbutton` | `custom-width-enabled` |
| [386–395](../../resources/settings-schema.json#L386) | `content-padding` | `spinbutton` | `custom-width-enabled` |
| [396–406](../../resources/settings-schema.json#L396) | `alignment` | `combobox` | `custom-width-enabled` |
| [407–416](../../resources/settings-schema.json#L407) | `side-margin` | `spinbutton` | `custom-width-enabled` |
| [417–421](../../resources/settings-schema.json#L417) | `edge-offset-enabled` | `switch` | — |
| [422–431](../../resources/settings-schema.json#L422) | `edge-margin` | `spinbutton` | `edge-offset-enabled` |
| [432–436](../../resources/settings-schema.json#L432) | `use-custom-color` | `switch` | — |
| [437–442](../../resources/settings-schema.json#L437) | `custom-color` | `colorchooser` | `use-custom-color` |
| [443–447](../../resources/settings-schema.json#L443) | `rounded-corners-enabled` | `switch` | — |
| [448–457](../../resources/settings-schema.json#L448) | `corner-radius` | `spinbutton` | `rounded-corners-enabled` |
| [458–462](../../resources/settings-schema.json#L458) | `style-shadow-enabled` | `switch` | — |
| [463–472](../../resources/settings-schema.json#L463) | `shadow-blur` | `spinbutton` | `style-shadow-enabled` |
| [473–482](../../resources/settings-schema.json#L473) | `shadow-opacity` | `scale` | `style-shadow-enabled` |
| [483–487](../../resources/settings-schema.json#L483) | `desktop-applet-color` | `colorchooser` | — |
| [488–497](../../resources/settings-schema.json#L488) | `desktop-applet-opacity` | `scale` | — |
| [498–510](../../resources/settings-schema.json#L498) | `window-indicator-position` | `combobox` | `window-indicators-enabled` |
| [511–520](../../resources/settings-schema.json#L511) | `window-indicator-offset` | `scale` | `window-indicators-enabled` |
| [521–530](../../resources/settings-schema.json#L521) | `window-indicator-background-radius` | `scale` | — |
| [531–535](../../resources/settings-schema.json#L531) | `app-icon-hover-highlight-enabled` | `switch` | — |
| [536–541](../../resources/settings-schema.json#L536) | `app-icon-hover-color` | `colorchooser` | `app-icon-hover-highlight-enabled` |
| [542–552](../../resources/settings-schema.json#L542) | `app-icon-hover-color-source` | `combobox` | `app-icon-hover-highlight-enabled` |
| [553–562](../../resources/settings-schema.json#L553) | `app-icon-hover-opacity` | `scale` | `app-icon-hover-highlight-enabled` |
| [563–567](../../resources/settings-schema.json#L563) | `desktop-applet-hover-enabled` | `switch` | — |
| [568–573](../../resources/settings-schema.json#L568) | `desktop-applet-hover-color` | `colorchooser` | `desktop-applet-hover-enabled` |
| [574–583](../../resources/settings-schema.json#L574) | `desktop-applet-hover-opacity` | `scale` | `desktop-applet-hover-enabled` |
| [584–589](../../resources/settings-schema.json#L584) | `window-indicators-enabled` | `switch` | — |
| [590–604](../../resources/settings-schema.json#L590) | `window-indicator-style` | `combobox` | `window-indicators-enabled` |
| [605–619](../../resources/settings-schema.json#L605) | `window-indicator-open-style` | `combobox` | `window-indicators-enabled` |
| [620–629](../../resources/settings-schema.json#L620) | `window-indicator-focused-color-source` | `combobox` | `window-indicators-enabled` |
| [630–635](../../resources/settings-schema.json#L630) | `window-indicator-focused-color` | `colorchooser` | `window-indicators-enabled` |
| [636–641](../../resources/settings-schema.json#L636) | `window-indicator-open-color` | `colorchooser` | `window-indicators-enabled` |
| [642–651](../../resources/settings-schema.json#L642) | `window-indicator-open-color-source` | `combobox` | `window-indicators-enabled` |
| [652–661](../../resources/settings-schema.json#L652) | `window-indicator-size` | `spinbutton` | `window-indicators-enabled` |
| [662–671](../../resources/settings-schema.json#L662) | `window-indicator-length` | `scale` | `window-indicators-enabled` |
| [672–681](../../resources/settings-schema.json#L672) | `window-indicator-focused-opacity` | `scale` | `window-indicators-enabled` |
| [682–691](../../resources/settings-schema.json#L682) | `window-indicator-open-opacity` | `scale` | `window-indicators-enabled` |
| [692–701](../../resources/settings-schema.json#L692) | `window-indicator-focused-background-opacity` | `scale` | `window-indicators-enabled` |
| [702–711](../../resources/settings-schema.json#L702) | `window-indicator-open-background-opacity` | `scale` | `window-indicators-enabled` |
| [712–716](../../resources/settings-schema.json#L712) | `app-icon-hover-animation-enabled` | `switch` | — |
| [717–727](../../resources/settings-schema.json#L717) | `app-icon-hover-animation-type` | `combobox` | `app-icon-hover-animation-enabled` |
| [728–738](../../resources/settings-schema.json#L728) | `app-icon-hover-animation-travel` | `scale` | `app-icon-hover-animation-enabled` |
| [739–745](../../resources/settings-schema.json#L739) | `app-icon-hover-animation-background-enabled` | `switch` | `app-icon-hover-animation-enabled` |
| [746–750](../../resources/settings-schema.json#L746) | `overlap-control-enabled` | `switch` | — |
| [751–756](../../resources/settings-schema.json#L751) | `allow-window-overlap` | `switch` | `overlap-control-enabled` |
| [757–762](../../resources/settings-schema.json#L757) | `process-manager-shortcut-enabled` | `switch` | — |
| [763–766](../../resources/settings-schema.json#L763) | `info-opacity` | `label` | — |
| [767–770](../../resources/settings-schema.json#L767) | `info-native` | `label` | — |
| [771–774](../../resources/settings-schema.json#L771) | `info-optional` | `label` | — |
| [775–781](../../resources/settings-schema.json#L775) | `adaptive-attach-enabled` | `switch` | `edge-offset-enabled` |
| [782–785](../../resources/settings-schema.json#L782) | `window-corners-info` | `label` | — |
| [786–790](../../resources/settings-schema.json#L786) | `window-corners-enabled` | `switch` | — |
| [791–800](../../resources/settings-schema.json#L791) | `window-corner-radius` | `spinbutton` | `window-corners-enabled` |
| [801–806](../../resources/settings-schema.json#L801) | `window-corners-skip-maximized` | `switch` | `window-corners-enabled` |
| [807–812](../../resources/settings-schema.json#L807) | `window-corners-skip-tiled` | `switch` | `window-corners-enabled` |
| [813–819](../../resources/settings-schema.json#L813) | `window-corners-exclude` | `entry` | `window-corners-enabled` |
| [820–823](../../resources/settings-schema.json#L820) | `adaptive-attach-info` | `label` | — |
| [824–829](../../resources/settings-schema.json#L824) | `adaptive-full-panel-enabled` | `switch` | — |
| [830–834](../../resources/settings-schema.json#L830) | `panel-profiles-json` | `entry` | — |
| [835–839](../../resources/settings-schema.json#L835) | `selected-panel-id` | `entry` | — |
| [840–844](../../resources/settings-schema.json#L840) | `native-panel-heights-json` | `entry` | — |
| [845–854](../../resources/settings-schema.json#L845) | `panel-item-background-radius` | `scale` | — |

| Arquivo | Contrato revisado |
| --- | --- |
| [resources/metadata.json](../../resources/metadata.json#L1) | UUID público, versão e mínimo aceito pelo loader. Ver APT-04. |
| [package.json](../../package.json#L1) | Comandos de auditoria, testes, empacotamento e dependência do compilador. |
| [package-lock.json](../../package-lock.json#L1) | Fixação da árvore TypeScript usada pelo build. |
| [tsconfig.base.json](../../tsconfig.base.json#L1) | ES2020, strict, emissão sem módulos ES, source map e declaração por projeto. |
| [tsconfig.json](../../tsconfig.json#L1) | Lista canônica dos 22 projetos usados em build, checagem e auditoria. |
| [tools/source-files.txt](../../tools/source-files.txt#L1) | Manifesto do código e arquivos de release. A saída auditada foi comparada ao runtime da VM. |
| [.github/workflows/ci.yml](../../.github/workflows/ci.yml#L1) | Instala dependências nativas e roda o gate local. A sessão do Cinnamon fica fora dessa matriz. |
| [.github/workflows/release-gate.yml](../../.github/workflows/release-gate.yml#L1) | Valida tag e reúne artefatos verificados. |
| [po/LINGUAS](../../po/LINGUAS#L1) | Conjunto canônico de locales consumido pelo instalador e empacotador. |
| [po/pt_BR.po](../../po/pt_BR.po#L1) | Catálogo pt_BR verificado por contagem de chaves, sincronismo e integridade. |
| [po/es.po](../../po/es.po#L1) | Catálogo espanhol verificado pelo mesmo contrato de tradução. |
| [configs/cinnamonAdapter.json](../../configs/cinnamonAdapter.json#L1) | Referência isolada de `cinnamonAdapter.ts` e das declarações compartilhadas, conferida no build. |
| [configs/diagnosticsWriter.json](../../configs/diagnosticsWriter.json#L1) | Referência isolada de `diagnosticsWriter.ts` e das declarações compartilhadas, conferida no build. |
| [configs/extension.json](../../configs/extension.json#L1) | Referência isolada de `extension.ts` e das declarações compartilhadas, conferida no build. |
| [configs/geometryEngine.json](../../configs/geometryEngine.json#L1) | Referência isolada de `geometryEngine.ts` e das declarações compartilhadas, conferida no build. |
| [configs/i18n.json](../../configs/i18n.json#L1) | Referência isolada de `i18n.ts` e das declarações compartilhadas, conferida no build. |
| [configs/nativeAutohideBridge.json](../../configs/nativeAutohideBridge.json#L1) | Referência isolada de `nativeAutohideBridge.ts` e das declarações compartilhadas, conferida no build. |
| [configs/nativeInteractionCoordinator.json](../../configs/nativeInteractionCoordinator.json#L1) | Referência isolada de `nativeInteractionCoordinator.ts` e das declarações compartilhadas, conferida no build. |
| [configs/panelContextMenuIntegration.json](../../configs/panelContextMenuIntegration.json#L1) | Referência isolada de `panelContextMenuIntegration.ts` e das declarações compartilhadas, conferida no build. |
| [configs/panelGeometryManager.json](../../configs/panelGeometryManager.json#L1) | Referência isolada de `panelGeometryManager.ts` e das declarações compartilhadas, conferida no build. |
| [configs/panelHeightManager.json](../../configs/panelHeightManager.json#L1) | Referência isolada de `panelHeightManager.ts` e das declarações compartilhadas, conferida no build. |
| [configs/panelOwnership.json](../../configs/panelOwnership.json#L1) | Referência isolada de `panelOwnership.ts` e das declarações compartilhadas, conferida no build. |
| [configs/panelProfiles.json](../../configs/panelProfiles.json#L1) | Referência isolada de `panelProfiles.ts` e das declarações compartilhadas, conferida no build. |
| [configs/panelRuntimeObserver.json](../../configs/panelRuntimeObserver.json#L1) | Referência isolada de `panelRuntimeObserver.ts` e das declarações compartilhadas, conferida no build. |
| [configs/panelStateManager.json](../../configs/panelStateManager.json#L1) | Referência isolada de `panelStateManager.ts` e das declarações compartilhadas, conferida no build. |
| [configs/panelSyncCoordinator.json](../../configs/panelSyncCoordinator.json#L1) | Referência isolada de `panelSyncCoordinator.ts` e das declarações compartilhadas, conferida no build. |
| [configs/signalRegistry.json](../../configs/signalRegistry.json#L1) | Referência isolada de `signalRegistry.ts` e das declarações compartilhadas, conferida no build. |
| [configs/strutWorkareaManager.json](../../configs/strutWorkareaManager.json#L1) | Referência isolada de `strutWorkareaManager.ts` e das declarações compartilhadas, conferida no build. |
| [configs/styleEngine.json](../../configs/styleEngine.json#L1) | Referência isolada de `styleEngine.ts` e das declarações compartilhadas, conferida no build. |
| [configs/updateScheduler.json](../../configs/updateScheduler.json#L1) | Referência isolada de `updateScheduler.ts` e das declarações compartilhadas, conferida no build. |
| [configs/windowPolicy.json](../../configs/windowPolicy.json#L1) | Referência isolada de `windowPolicy.ts` e das declarações compartilhadas, conferida no build. |
| [configs/windowRounder.json](../../configs/windowRounder.json#L1) | Referência isolada de `windowRounder.ts` e das declarações compartilhadas, conferida no build. |
| [configs/windowTracker.json](../../configs/windowTracker.json#L1) | Referência isolada de `windowTracker.ts` e das declarações compartilhadas, conferida no build. |
| [types/cinnamon.d.ts](../../types/cinnamon.d.ts#L1) | Ambient do CJS/Clutter, St, Meta, GSettings e Cinnamon. Capacidades críticas confrontadas com 6.8. |
| [types/cinnamonAdapter.d.ts](../../types/cinnamonAdapter.d.ts#L1) | Interfaces/assinaturas de `cinnamonAdapter` cruzadas com a compilação estrita e os contratos de módulo. |
| [types/controller.d.ts](../../types/controller.d.ts#L1) | Colaboração entre controlador, runtime e filas. |
| [types/diagnosticsWriter.d.ts](../../types/diagnosticsWriter.d.ts#L1) | Interfaces/assinaturas de `diagnosticsWriter` cruzadas com a compilação estrita e os contratos de módulo. |
| [types/domain.d.ts](../../types/domain.d.ts#L1) | Retângulos, estilos, estados e perfis usados entre os módulos. |
| [types/geometryEngine.d.ts](../../types/geometryEngine.d.ts#L1) | Interfaces/assinaturas de `geometryEngine` cruzadas com a compilação estrita e os contratos de módulo. |
| [types/i18n.d.ts](../../types/i18n.d.ts#L1) | Interfaces/assinaturas de `i18n` cruzadas com a compilação estrita e os contratos de módulo. |
| [types/nativeAutohideBridge.d.ts](../../types/nativeAutohideBridge.d.ts#L1) | Interfaces/assinaturas de `nativeAutohideBridge` cruzadas com a compilação estrita e os contratos de módulo. |
| [types/nativeInteractionCoordinator.d.ts](../../types/nativeInteractionCoordinator.d.ts#L1) | Interfaces/assinaturas de `nativeInteractionCoordinator` cruzadas com a compilação estrita e os contratos de módulo. |
| [types/panelContextMenuIntegration.d.ts](../../types/panelContextMenuIntegration.d.ts#L1) | Interfaces/assinaturas de `panelContextMenuIntegration` cruzadas com a compilação estrita e os contratos de módulo. |
| [types/panelGeometryManager.d.ts](../../types/panelGeometryManager.d.ts#L1) | Interfaces/assinaturas de `panelGeometryManager` cruzadas com a compilação estrita e os contratos de módulo. |
| [types/panelHeightManager.d.ts](../../types/panelHeightManager.d.ts#L1) | Interfaces/assinaturas de `panelHeightManager` cruzadas com a compilação estrita e os contratos de módulo. |
| [types/panelOwnership.d.ts](../../types/panelOwnership.d.ts#L1) | Interfaces/assinaturas de `panelOwnership` cruzadas com a compilação estrita e os contratos de módulo. |
| [types/panelProfiles.d.ts](../../types/panelProfiles.d.ts#L1) | Interfaces/assinaturas de `panelProfiles` cruzadas com a compilação estrita e os contratos de módulo. |
| [types/panelRuntimeObserver.d.ts](../../types/panelRuntimeObserver.d.ts#L1) | Interfaces/assinaturas de `panelRuntimeObserver` cruzadas com a compilação estrita e os contratos de módulo. |
| [types/panelStateManager.d.ts](../../types/panelStateManager.d.ts#L1) | Interfaces/assinaturas de `panelStateManager` cruzadas com a compilação estrita e os contratos de módulo. |
| [types/panelSyncCoordinator.d.ts](../../types/panelSyncCoordinator.d.ts#L1) | Interfaces/assinaturas de `panelSyncCoordinator` cruzadas com a compilação estrita e os contratos de módulo. |
| [types/settings.d.ts](../../types/settings.d.ts#L1) | Campos, enums, GSettings e contrato das opções persistidas. |
| [types/signalRegistry.d.ts](../../types/signalRegistry.d.ts#L1) | Interfaces/assinaturas de `signalRegistry` cruzadas com a compilação estrita e os contratos de módulo. |
| [types/strutWorkareaManager.d.ts](../../types/strutWorkareaManager.d.ts#L1) | Interfaces/assinaturas de `strutWorkareaManager` cruzadas com a compilação estrita e os contratos de módulo. |
| [types/styleEngine.d.ts](../../types/styleEngine.d.ts#L1) | Interfaces/assinaturas de `styleEngine` cruzadas com a compilação estrita e os contratos de módulo. |
| [types/updateScheduler.d.ts](../../types/updateScheduler.d.ts#L1) | Interfaces/assinaturas de `updateScheduler` cruzadas com a compilação estrita e os contratos de módulo. |
| [types/windowTracker.d.ts](../../types/windowTracker.d.ts#L1) | Interfaces/assinaturas de `windowTracker` cruzadas com a compilação estrita e os contratos de módulo. |
