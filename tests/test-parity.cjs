// SPDX-License-Identifier: GPL-3.0-or-later
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const previous = path.join(__dirname, 'fixtures', 'baseline-v2.6.2');
const after = path.join(root, 'dist/adaptive-panel@mykesarria');

// The stable window policy remains byte-identical to the accepted 2.6.2 baseline
// after removing the licensing-only SPDX line introduced in 3.1.0. This keeps
// the parity check strict for executable/runtime content while allowing the
// project to carry the required GPL-3.0-or-later notice.
function stripSpdx(text) {
    return text.replace(/^\/\/ SPDX-License-Identifier: GPL-3\.0-or-later\r?\n/gm, '');
}
// WindowRounder deliberately dropped the retired global.screen fallback in 2.13.13,
// so its behavior is covered by runtime tests instead of byte parity.
// The export statement differs: Cinnamon 6.8 deprecates module.exports.
const withoutExports = text => text.replace(/\n(?:\/\/ CommonJS is supplied[^\n]*\n)?(?:if \(typeof module !== "undefined"\)\n {4}module\.exports|var api) = ([^\n]*;)\n$/, '\nexports $1\n');
for (const name of ['windowPolicy.js']) {
    const current = withoutExports(stripSpdx(fs.readFileSync(path.join(after, name), 'utf8')));
    const baseline = withoutExports(stripSpdx(fs.readFileSync(path.join(previous, name), 'utf8')));
    assert.equal(current, baseline, name);
    console.log(`OK functional byte parity with 2.6.2 (ignoring SPDX): ${name}`);
}
const windowRounderSource = fs.readFileSync(path.join(root, 'src/windowRounder.ts'), 'utf8');
assert.ok(windowRounderSource.includes('global.workspace_manager'), 'window rounder must use workspace_manager');
assert.ok(!windowRounderSource.includes('global.screen'), 'retired global.screen fallback must stay removed');
console.log('OK window rounder keeps current workspace_manager contract without global.screen fallback');

const beforeSchema = JSON.parse(fs.readFileSync(path.join(previous, 'settings-schema.json')));
const schema = JSON.parse(fs.readFileSync(path.join(after, 'settings-schema.json')));
const profileKeys = [
    'normal-opacity','adaptive-enabled','window-opacity','touch-tolerance','transition-duration',
    'custom-height-enabled','panel-height','custom-width-enabled','width-mode','width-percent','width-pixels',
    'content-padding','alignment','side-margin','edge-offset-enabled','edge-margin','adaptive-attach-enabled',
    'adaptive-full-panel-enabled','use-custom-color','custom-color','rounded-corners-enabled','corner-radius',
    'style-shadow-enabled','shadow-blur','shadow-opacity','overlap-control-enabled','allow-window-overlap'
];
const windowIndicatorKeys = [
    'window-indicators-enabled','window-indicator-style','window-indicator-open-style',
    'window-indicator-focused-color-source','window-indicator-focused-color',
    'window-indicator-open-color-source','window-indicator-open-color',
    'window-indicator-size','window-indicator-length','window-indicator-focused-opacity','window-indicator-open-opacity',
    'window-indicator-focused-background-opacity','window-indicator-open-background-opacity'
];
const appIconHoverKeys = ['app-icon-hover-animation-enabled','app-icon-hover-animation-type','app-icon-hover-animation-travel','app-icon-hover-animation-background-enabled'];
const globalWindowKeys = ['window-corners-enabled','window-corner-radius','window-corners-skip-maximized','window-corners-skip-tiled','window-corners-exclude'];
for (const key of [...profileKeys, ...globalWindowKeys]) {
    assert.ok(beforeSchema[key], `2.6.2 missing ${key}`);
    assert.ok(schema[key], `2.7 missing ${key}`);
    // Existing storage/default/range contracts remain stable. 2.9 deliberately
    // uses orientation-neutral UI wording, so descriptions/tooltips and the
    // human labels of combobox options may change while stored option values do not.
    const stable = value => {
        const copy = {...value};
        delete copy.description; delete copy.tooltip;
        if (copy.options) copy.options = Object.values(copy.options).sort();
        return copy;
    };
    assert.deepEqual(stable(schema[key]), stable(beforeSchema[key]), `setting contract changed: ${key}`);
}
for (const key of windowIndicatorKeys) {
    assert.ok(schema[key], `missing opt-in window indicator setting ${key}`);
    assert.ok(profileKeys.includes(key) === false, `${key} must not be compared with the pre-feature baseline`);
}
for (const key of appIconHoverKeys)
    assert.ok(schema[key], `missing independent app icon hover setting ${key}`);
assert.equal(schema['window-indicators-enabled'].default, false, 'native Cinnamon indicators must remain the default');
assert.equal(schema['app-icon-hover-animation-background-enabled'].default, false);
assert.equal(schema['app-icon-hover-animation-enabled'].default, false, 'app icon animations must remain opt-in');
assert.deepEqual(Object.values(schema['window-indicator-style'].options), ['dots','squares','dashes','segmented','solid','ciliora','metro']);
assert.equal(schema['panel-profiles-json'].default, '');
assert.equal(schema['selected-panel-id'].default, '');
for (const page of ['opacity-page','geometry-page','style-page','behavior-page'])
    assert.equal(schema.layout[page]['profile-aware'], true, `${page} must be per-panel`);
assert.equal(schema.layout['windows-page']['profile-aware'], false, 'Janelas must remain global');
const retiredFullscreenKeys = ['custom-fullscreen-enabled','fullscreen-behavior'];
for (const key of retiredFullscreenKeys) {
    assert.ok(beforeSchema[key], `2.6.2 baseline unexpectedly lacks retired ${key}`);
    assert.equal(schema[key], undefined, `retired duplicate fullscreen setting returned: ${key}`);
}
assert.ok(!schema.layout['fullscreen-section'], 'retired fullscreen behavior section returned');
console.log('OK stored active setting contracts preserved; duplicate fullscreen visibility settings are intentionally retired');

const metaBefore = JSON.parse(fs.readFileSync(path.join(previous, 'metadata.json')));
const metaNow = JSON.parse(fs.readFileSync(path.join(after, 'metadata.json')));
assert.equal(metaBefore.uuid, 'adaptive-panel-transparency@local');
assert.equal(metaNow.uuid, 'adaptive-panel@mykesarria');
assert.deepEqual(metaNow['cinnamon-version'], [...metaBefore['cinnamon-version'], '6.8']);
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json')));
assert.equal(metaNow.version, pkg.version);
console.log('OK public UUID migration and Cinnamon 6.6/6.8 compatibility metadata');

const ui = fs.readFileSync(path.join(root, 'resources/settingsPage.py'), 'utf8');
for (const token of ['class ProfileBridge', 'panel-profiles-json', 'selected-panel-id', '_("Selected panel")', '_("Customization")', '_("Copy from")', '_("Reset this panel")', '_("Reset all")', 'left', 'right', '_("Left")', '_("Right")'])
    assert.ok(ui.includes(token), `missing per-panel UI token: ${token}`);
console.log('OK settings UI contains explicit panel context, copy and reset actions');
for (const token of ['_CONTEXTUAL_VISIBILITY', '_refresh_contextual_controls', 'XAppSettingsCompat.set_row_visible(widget, value in allowed)', 'Vertical panel: some Cinnamon applets may not provide a vertical layout.', 'Each panel keeps its own profile.'])
    assert.ok(ui.includes(token), `missing contextual settings UX token: ${token}`);
assert.ok(!ui.includes('Gtk.ListBoxRow'), 'settingsPage.py must not know XApp SettingsSection row internals');
const xappCompat = fs.readFileSync(path.join(root, 'resources/xappSettingsCompat.py'), 'utf8');
for (const token of ['class XAppSettingsCompat', 'Gtk.ListBoxRow', 'Gtk.ListBox', 'target.set_visible(bool(visible))'])
    assert.ok(xappCompat.includes(token), `missing XApp compatibility token: ${token}`);
console.log('OK settings UX is contextual and XApp SettingsSection internals stay isolated behind a compatibility boundary');
const contextMenuSourceEarly = fs.readFileSync(path.join(root, 'src/panelContextMenuIntegration.ts'), 'utf8');
const compatibilityMenuSource = fs.readFileSync(path.join(root, 'src/cinnamonAdapter.ts'), 'utf8');
const extensionMenuSource = fs.readFileSync(path.join(root, 'src/extension.ts'), 'utf8');
for (const token of ['class PanelContextMenuIntegration', '_("Customize panel")', '_("Open Process Manager")', '["org.x.superlight.desktop", "superlight"]', '["org.gnome.SystemMonitor.desktop", "gnome-system-monitor"]', 'lookup_app(id)', 'Util.spawn([command])', 'Util.spawn(["xlet-settings", "extension", this._options.uuid])', 'selectPanel(panelId)', 'showProcessManager()', 'MENU_POSITION_AFTER_NATIVE_SETTINGS = 1', 'getPanelContextMenuInsertPositionBeforeLast'])
    assert.ok(contextMenuSourceEarly.includes(token), `missing panel context-menu token: ${token}`);
assert.ok(compatibilityMenuSource.includes('getPanelContextMenu'), 'context-menu private lookup must remain in cinnamonAdapter');
assert.ok(!contextMenuSourceEarly.includes('._context_menu'), 'integration must not access Cinnamon private context menu directly');
assert.ok(extensionMenuSource.includes('setValue("selected-panel-id", panelId)'), 'clicked panel selection must be persisted before settings launch');
assert.ok(extensionMenuSource.includes('process-manager-shortcut-enabled'), '2.25 process-manager shortcut setting must be bound by the controller');
assert.ok(compatibilityMenuSource.includes('typeof menu._getMenuItems === "function"'), '2.25 insertion must use PopupMenu menu-item indexing');
assert.ok(!compatibilityMenuSource.includes('const count = box.get_children().length'), '2.25 must not index PopupMenu positions from raw box actors');
console.log('OK 3.2 panel-menu shortcuts preserve clicked-panel settings access, gate unavailable GNOME System Monitor, use native item indexing and support the global switch');

// No production TypeScript silently opts out of type checking.
for (const name of ['extension', 'windowPolicy', 'windowRounder', 'panelProfiles', 'cinnamonAdapter', 'diagnosticsWriter', 'windowTracker', 'updateScheduler', 'geometryEngine', 'panelOwnership']) {
    const code = fs.readFileSync(path.join(root, 'src', name + '.ts'), 'utf8');
    assert.ok(!/@ts-(?:nocheck|ignore)/.test(code), name);
    assert.ok(!/\bany\b/.test(code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')), `explicit any in ${name}`);
}
console.log('OK production TypeScript: no explicit any, ts-ignore or ts-nocheck');

// Every runtime binding must exist in the schema and in the typed key map.
const source = fs.readFileSync(path.join(root, 'src/extension.ts'), 'utf8');
const settingsTypes = fs.readFileSync(path.join(root, 'types/settings.d.ts'), 'utf8');
const bound = [...source.matchAll(/this\.settings\.bind\("([^"]+)", "([^"]+)"/g)];
for (const [,key,property] of bound) {
    assert.ok(schema[key], 'Missing saved key ' + key);
    assert.match(settingsTypes, new RegExp('"' + key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '": "' + property + '";'));
}
console.log('OK settings schema and ' + bound.length + ' typed bindings');
for (const token of ['customFullscreenEnabled','fullscreenBehavior','_applyFullscreenVisibility','lastHiddenByExtension','originalActorOpacity']) {
    assert.ok(!source.includes(token), `retired fullscreen visibility runtime returned: ${token}`);
    assert.ok(!settingsTypes.includes(token), `retired fullscreen visibility type returned: ${token}`);
}
console.log('OK fullscreen visibility remains Cinnamon-owned; duplicate Adaptive Panel behavior is absent');

const extensionSource = fs.readFileSync(path.join(root, 'src/extension.ts'), 'utf8');
const signalRegistrySource = fs.readFileSync(path.join(root, 'src/signalRegistry.ts'), 'utf8');
const panelRuntimeObserverSource = fs.readFileSync(path.join(root, 'src/panelRuntimeObserver.ts'), 'utf8');
const panelContextMenuSource = fs.readFileSync(path.join(root, 'src/panelContextMenuIntegration.ts'), 'utf8');
assert.ok(!extensionSource.includes('POLL_INTERVAL_MS'), 'recurring poll constant must be removed');
assert.ok(!extensionSource.includes('_pollId'), 'recurring poll state must be removed');
const trackerSource = fs.readFileSync(path.join(root, 'src/windowTracker.ts'), 'utf8');
assert.ok(extensionSource.includes('changed::panels-height'), 'missing event-driven panels-height trigger');
assert.ok(panelRuntimeObserverSource.includes('CinnamonAdapter.actorAllocationSignal'), 'missing event-driven panel allocation trigger');
assert.ok(extensionSource.includes('event-driven'), 'event-driven runtime contract marker missing');
assert.ok(trackerSource.includes('position-changed'), 'window tracker must retain position-changed trigger');
console.log('OK 2.8 runtime is event-driven; no recurring panel/window polling loop');


assert.ok(signalRegistrySource.includes('connectPreferred('), 'SignalRegistry must expose preferred/fallback signal selection');
assert.ok(extensionSource.includes('this._signalRegistry.connectPreferred('), 'controller signal wiring must use SignalRegistry preferred/fallback selection');
assert.ok(!panelRuntimeObserverSource.includes('signals.connect(actor, "notify::allocation"'), 'allocation signal selection belongs to the adapter');
for (const token of ['notify::x', 'notify::y', 'notify::width', 'notify::height'])
    assert.ok(panelRuntimeObserverSource.includes(`"${token}"`), `missing direct Clutter geometry compatibility watcher: ${token}`);
assert.ok(panelRuntimeObserverSource.includes('this._options.isSyncing() || state.geometryRepairing'), 'geometry notify paths must ignore extension self-writes');
for (const token of ['notify::width', 'notify::height', 'notify::visible', 'style-changed'])
    assert.ok(!panelRuntimeObserverSource.includes(`signals.connect(actor, "${token}", queue`), `content actor churn watcher returned: ${token}`);
assert.ok(extensionSource.includes('if (!this._signalRegistry.connect(Main.layoutManager, "monitors-changed"'), 'monitor signal must prefer layoutManager and use display only as fallback');
assert.ok(trackerSource.includes('if (!this._options.connect(win, "monitor-changed"'), 'window monitor signal must prefer monitor-changed');
assert.equal((trackerSource.match(/connect\(win, \"notify::monitor\"/g) || []).length, 1, 'notify::monitor must be fallback-only');
console.log('OK 2.13.15 keeps required Clutter geometry coverage while preserving signal hardening');
assert.ok(extensionSource.includes('\"showing-desktop-changed\"'), 'Show Desktop must use WorkspaceManager semantic signal');
assert.ok(!extensionSource.includes('\"notify::showing-desktop\"'), 'nonexistent showing-desktop property fallback must stay removed');
assert.ok(trackerSource.includes('handleShowingDesktopChanged'), 'WindowTracker must own Show Desktop state transitions');
assert.ok(trackerSource.includes('showing_on_its_workspace'), 'signal edge must infer current Muffin Show Desktop state from MetaWindow semantics');
console.log('OK 2.13.16 Show Desktop uses semantic signal state without collapsing Overview paint hiding');

const compatibilitySource = fs.readFileSync(path.join(root, 'src/cinnamonAdapter.ts'), 'utf8');
const strutManagerSource = fs.readFileSync(path.join(root, 'src/strutWorkareaManager.ts'), 'utf8');
const styleEngineSource = fs.readFileSync(path.join(root, 'src/styleEngine.ts'), 'utf8');
const panelHeightManagerSource = fs.readFileSync(path.join(root, 'src/panelHeightManager.ts'), 'utf8');
const panelStateManagerSource = fs.readFileSync(path.join(root, 'src/panelStateManager.ts'), 'utf8');
const panelGeometryManagerSource = fs.readFileSync(path.join(root, 'src/panelGeometryManager.ts'), 'utf8');
const panelSyncCoordinatorSource = fs.readFileSync(path.join(root, 'src/panelSyncCoordinator.ts'), 'utf8');
const nativeInteractionSource = fs.readFileSync(path.join(root, 'src/nativeInteractionCoordinator.ts'), 'utf8');
const nativeAutohideBridgeSource = fs.readFileSync(path.join(root, 'src/nativeAutohideBridge.ts'), 'utf8');
for (const token of ['_leftBox','_centerBox','_rightBox','_leftCorner','_rightCorner','_context_menu','_chrome']) {
    assert.ok(!extensionSource.includes(token), `private Cinnamon API leaked back into extension.ts: ${token}`);
    assert.ok(compatibilitySource.includes(token), `compatibility adapter missing unavoidable private API boundary: ${token}`);
}
for (const token of [
    'panel._moveResizePanel', 'panel._processPanelAutoHide', 'panel._getProperty',
    'panel._getScaledPanelHeight', 'panel._autohideSettings',
    'panel._panelEditMode', 'chrome._findActor', 'chrome._trackedActors'
])
    assert.ok(!compatibilitySource.includes(token), `retired Cinnamon private dependency returned: ${token}`);
for (const file of ['extension.ts','cinnamonAdapter.ts','windowTracker.ts','windowRounder.ts']) {
    const code = fs.readFileSync(path.join(root, 'src', file), 'utf8');
    assert.ok(!code.includes('global.screen'), `retired global.screen fallback returned in ${file}`);
}
assert.ok(compatibilitySource.includes('get_strv(key)'), 'native panel state must come from canonical GSettings');
assert.ok(compatibilitySource.includes('"panels-autohide"'), 'autohide source must be panels-autohide');
assert.ok(compatibilitySource.includes('"panels-height"'), 'height source must be panels-height');
assert.ok(compatibilitySource.includes('global.ui_scale'), 'native height must preserve Cinnamon UI scaling');
assert.ok(compatibilitySource.includes('WeakMap<Gjs.Actor, boolean>'), 'strut writes must use a local cache');
assert.ok(compatibilitySource.includes('invalidatePanelAffectsStrutsCache'), 'strut cache must expose invalidation');
assert.ok(strutManagerSource.includes('CinnamonAdapter.invalidatePanelAffectsStrutsCache()'), 'strut/workarea manager must invalidate the local affectsStruts cache');
assert.ok(extensionSource.includes('this._strutWorkareaManager.invalidateNativePolicyCache()'), 'controller must delegate native strut cache invalidation');
assert.ok(compatibilitySource.includes('panel._hidden === true'), 'queued native reveal must use physical hidden state');
assert.ok(!/panel\._(?:hidden|disabled)\s*=(?!=)/.test(compatibilitySource), 'physical native flags are read-only');
console.log('OK 2.13.13 Cinnamon compatibility boundary removes dispensable private panel/chrome dependencies');


for (const token of ['_pointerInFloatingCorridor','_updateFloatingVisibility','_refreshNativeBindings','_runNativeShowWithFloatingTarget','getCachedPanelGeometry'])
    assert.ok(nativeAutohideBridgeSource.includes(token), `native auto-hide bridge missing floating geometry contract: ${token}`);
assert.ok(!nativeAutohideBridgeSource.includes('Panel.prototype'), 'native auto-hide bridge must stay per-panel, never global prototype monkey-patching');
assert.ok(nativeAutohideBridgeSource.includes('_runNativeShowWithFloatingTarget(panel, state, originalHide, floating, false)'),
    'the per-panel hide bridge must forward to the original Cinnamon method');
assert.ok(nativeAutohideBridgeSource.includes('panel._showPanel = patchedShowPanel'), 'floating reveal must redirect the native show destination per panel');
for (const token of ['panel._mouseOnPanel === record.patchedMouseOnPanel', 'panel._updatePanelVisibility === record.patchedUpdatePanelVisibility', 'panel._showPanel === record.patchedShowPanel', 'panel._hidePanel === record.patchedHidePanel'])
    assert.ok(nativeAutohideBridgeSource.includes(token), `native auto-hide teardown must preserve later third-party patches: ${token}`);
assert.ok(!nativeAutohideBridgeSource.includes('AUTOHIDE_ANIMATION_TIME') && !nativeAutohideBridgeSource.includes('AnimationMode'), 'show bridge must not reimplement Cinnamon animation timing/easing');
assert.ok(panelGeometryManagerSource.indexOf('state.lastDesiredGeometryRect =') < panelGeometryManagerSource.indexOf('CinnamonAdapter.isPanelHiddenOrDisabled(panel)', panelGeometryManagerSource.indexOf('    sync(')), 'hidden native panels must cache new floating reveal geometry before early return');
console.log('OK native auto-hide bridge keeps Cinnamon callbacks and timing while adapting floating position and movement');

for (const token of ['contextMenuOpen', 'forceNativeAutohideFull', 'const repairAnimatedAxis =', 'targetY = Number(actor.y)', 'targetHeight = Number(CinnamonAdapter.getActorHeight(actor))', 'targetX = Number(actor.x)', 'targetWidth = Number(actor.width)'])
    assert.ok(panelGeometryManagerSource.includes(token), `3.5.3 panel geometry missing native-autohide axis contract: ${token}`);
const reassertBody353=panelGeometryManagerSource.slice(panelGeometryManagerSource.indexOf('reassertCached(panel:'),panelGeometryManagerSource.indexOf('nativeGeometry(panel:'));
assert.ok(!reassertBody353.includes('getNativeAutohideMode(panel) !== "false")\n            return false;'), 'native auto-hide must no longer disable all cached geometry repair inside reassertCached');
assert.ok(panelRuntimeObserverSource.includes('if (button === 3)\n                this._options.panelGeometryManager.reassertCached(panel, state, false, true)'), 'normal right-click must force one synchronous full context repair');
assert.ok(panelRuntimeObserverSource.includes('reassertCached(panel, state, true, true)'), 'panel-edit right-click must force the same synchronous full context repair');
console.log('OK 3.5.3 native auto-hide preserves orthogonal length/alignment and right-click context geometry');

assert.ok(compatibilitySource.includes('util_set_hidden_from_pick'), 'compatibility adapter must expose Cinnamon hidden-from-pick boundary');
assert.ok(strutManagerSource.includes('setActorHiddenFromPick(strut, true)'), 'structural reservation helper must be excluded from Clutter picking at creation time');
console.log('OK 2.13.10 structural strut helpers are excluded from Clutter picking');

for (const token of ['addChrome(', 'removeChrome(', 'updateChrome()', 'new St.Widget', 'setPanelAffectsStruts(', 'restoreNativeStrutPolicy('])
    assert.ok(!extensionSource.includes(token), `strut/workarea implementation leaked back into extension.ts: ${token}`);
for (const token of ['addChrome(', 'removeChrome(', 'updateChrome()', 'new St.Widget', 'setPanelAffectsStruts(', 'restoreNativeStrutPolicy(', '_ensureReservationStrut(panel, state, geometry, "native")', '_ensureReservationStrut(panel, state, geometry, "explicit")'])
    assert.ok(strutManagerSource.includes(token), `strutWorkareaManager.ts missing responsibility: ${token}`);
for (const token of ['destroyReservation(state)', 'sync(panel, state, geometry, prefs, force)', 'restoreNative(panel, state)', 'refreshWorkarea()'])
    assert.ok(extensionSource.includes(`_strutWorkareaManager.${token}`) || strutManagerSource.includes(token) || panelSyncCoordinatorSource.includes(`strutWorkareaManager.${token}`), `missing delegated strut/workarea contract: ${token}`);
console.log('OK 2.14 strut/workarea helper lifecycle, reservation policy and chrome updates are isolated behind strutWorkareaManager.ts');


for (const token of ['set_style(', 'get_theme_node()', 'background-color:', 'box-shadow:', 'border-radius-topleft:', 'getPanelCornerActors(', '_styleEdgeActor', '_syncRoundedEdgeActors'])
    assert.ok(!extensionSource.includes(token), `style implementation leaked back into extension.ts: ${token}`);
for (const token of ['set_style(', 'get_theme_node()', 'background-color:', 'box-shadow:', 'border-radius-topleft:', 'getPanelCornerActors(', 'edgeActorStyles', 'cornerActorOpacities'])
    assert.ok(styleEngineSource.includes(token), `styleEngine.ts missing responsibility: ${token}`);
for (const token of ['sync(panel:', 'refreshNativeTheme(panel:', 'restoreDecorations(panel:', 'restorePanel(panel:', 'forgetState(state:'])
    assert.ok(styleEngineSource.includes(token), `styleEngine.ts missing public contract: ${token}`);
assert.ok(extensionSource.includes('new StyleEngineModule.StyleEngine'), 'controller must instantiate style engine');
console.log('OK 2.15 panel CSS, native theme capture, edge rounding and corner restoration are isolated behind styleEngine.ts');

for (const token of ['_createPanelState', '_invalidatePanelDerivedState', '_refreshStateActor', '_capturePanelState', '_handlePanelPlacementChange', '_disposeStateWithoutPanel'])
    assert.ok(!extensionSource.includes(token), `panel lifecycle implementation leaked back into extension.ts: ${token}`);
for (const token of ['capture(panel:', 'handlePlacementChange(panel:', 'invalidateDerived(state:', 'disposeWithoutPanel(state:', 'readonly states = new Map'])
    assert.ok(panelStateManagerSource.includes(token), `panelStateManager.ts missing responsibility: ${token}`);
for (const token of ['_readNativePanelHeightBaselines', '_writeNativePanelHeightBaselines', '_getPanelHeightEntry', '_writePanelHeightEntries', '_restorePanelHeightEntry', '_syncOptionalHeight', '_writingPanelHeight'])
    assert.ok(!extensionSource.includes(token), `panel-height implementation leaked back into extension.ts: ${token}`);
for (const token of ['get_strv("panels-height")', 'set_strv("panels-height"', 'readBaselines()', 'getNativeThickness(panel:', 'sync(panel:', 'restore(panel:'])
    assert.ok(panelHeightManagerSource.includes(token), `panelHeightManager.ts missing responsibility: ${token}`);
assert.ok(extensionSource.includes('new PanelHeightModule.PanelHeightManager'), 'controller must instantiate panel height manager');
assert.ok(extensionSource.includes('new PanelStateModule.PanelStateManager'), 'controller must instantiate panel state manager');
assert.ok(extensionSource.includes('this._panelStates = this._panelStateManager.states'), 'controller state map must alias lifecycle manager ownership');
console.log('OK 2.16 panel lifecycle and native panels-height ownership are isolated behind dedicated managers');

for (const token of ['onPanelTopologyChanged(): void', 'cancelPanelTopologySettle(): void', 'panel-topology', 'pendingPanelTopologyUpdate'])
    assert.ok(nativeInteractionSource.includes(token), `missing 2.16.1 topology contract in NativeInteractionCoordinator: ${token}`);
assert.ok(extensionSource.includes('this._nativeInteractionCoordinator.onPanelTopologyChanged()'), 'panels-enabled must delegate to topology barrier');
for (const token of ['prepareTopologyChange(): void', 'styleEngine.forgetState(state)', 'strutWorkareaManager.destroyReservation(state)', 'this.invalidateDerived(state)'])
    assert.ok(panelStateManagerSource.includes(token), `panelStateManager.ts missing topology responsibility: ${token}`);
for (const token of ['state.edgeActorStyles.size === 0', 'state.cornerActorOpacities.size === 0'])
    assert.ok(styleEngineSource.includes(token), `styleEngine.ts missing stale-actor fast path: ${token}`);
console.log('OK 2.16.1 panel moves are treated as native topology transitions; stale decoration actors are forgotten');

for (const token of ['_resolveAdaptivePanel:', '_getWindowState:', '_panelIntegrity:', '_profileSignature:'])
    assert.ok(!extensionSource.includes(token), `panel sync policy leaked back into extension.ts: ${token}`);
for (const token of ['class PanelSyncCoordinator', 'syncAll(force:', 'syncPanel(panel:', '_resolveAdaptivePanel(', '_getWindowState(', '_panelIntegrity(', 'panelHeightManager.sync(panel, state, prefs)', 'styleEngine.sync(panel, state, prefs, opacity, force, decorations)', 'strutWorkareaManager.sync(panel, state, geometry, prefs, force)'])
    assert.ok(panelSyncCoordinatorSource.includes(token), `panelSyncCoordinator.ts missing responsibility: ${token}`);
assert.ok(extensionSource.includes('new PanelSyncModule.PanelSyncCoordinator'), 'controller must instantiate PanelSyncCoordinator');
assert.ok(extensionSource.includes('this._panelSyncCoordinator.syncAll(force, globalMask, panelMasks)'), 'controller sync boundary must delegate');
assert.ok(panelSyncCoordinatorSource.includes('this.syncPanel(panel, !!force, dirty || DIRTY_DIAGNOSTICS)'), 'PanelSyncCoordinator must dispatch per-panel sync internally');
console.log('OK 2.17 panel adaptive decision and geometry/style/strut pipeline are isolated behind PanelSyncCoordinator');

for (const token of ['_reassertCachedGeometry:', '_requestPanelRefresh:', '_nativePanelGeometry:', '_nativeGeometryNeedsReconcile:', '_restoreNativeGeometry:', '_syncOptionalGeometry:', '_calculateContentLength:', '_getActorGeometry:'])
    assert.ok(!extensionSource.includes(token), `runtime geometry implementation leaked back into extension.ts: ${token}`);
for (const token of ['actor.set_size(', 'actor.set_position(', 'actor.remove_clip()', 'GeometryEngine.desiredPanelGeometry(', 'GeometryEngine.nativePanelGeometry('])
    assert.ok(!extensionSource.includes(token), `actor geometry mutation/calculation leaked back into extension.ts: ${token}`);
for (const token of ['class PanelGeometryManager', 'reassertCached(panel:', 'nativeGeometry(panel:', 'needsNativeReconcile(panel:', 'restoreNative(panel:', 'sync(panel:', 'getActorGeometry(panel:', 'requestRefresh(panel:', 'GeometryEngine.desiredPanelGeometry(', 'GeometryEngine.nativePanelGeometry(', 'actor.set_size(', 'actor.set_position(', 'actor.remove_clip()'])
    assert.ok(panelGeometryManagerSource.includes(token), `panelGeometryManager.ts missing responsibility: ${token}`);
assert.ok(extensionSource.includes('new PanelGeometryModule.PanelGeometryManager'), 'controller must instantiate PanelGeometryManager');
for (const token of ['panelGeometryManager.sync(panel, state, prefs, force)', 'panelGeometryManager.getActorGeometry(panel, state.actor)', 'panelGeometryManager.requestRefresh(panel, state)'])
    assert.ok(panelSyncCoordinatorSource.includes(token), `PanelSyncCoordinator missing runtime geometry delegation: ${token}`);
console.log('OK 2.18 imperative panel actor geometry is isolated behind PanelGeometryManager');


for (const token of ['_scheduleProfileSettledSync:', '_onPanelEditModeChanged:', '_deferSyncForNativeOwnership:', '_reconcileAfterNativeOwnership:', '_beginWorkspaceSwitch:', '_completeWorkspaceSwitch:', '_beginShellTransition:', '_completeShellTransition:', '_onNativePanelTopologyChanged:', '_cancelPanelTopologySettle:', '_cancelRebuild:'])
    assert.ok(!extensionSource.includes(token), `native interaction timing leaked back into extension.ts: ${token}`);
for (const token of ['class NativeInteractionCoordinator', 'scheduleProfileSettledSync(panelIds?', 'onPanelEditModeChanged()', 'deferSync(force:', 'reconcileAfterOwnership(context:', 'beginWorkspaceSwitch(', 'completeWorkspaceSwitch()', 'beginShellTransition(source:', 'completeShellTransition(source:', 'onPanelTopologyChanged()', 'scheduleRebuild(reason:', 'snapshot(): AP.NativeInteractionSnapshot'])
    assert.ok(nativeInteractionSource.includes(token), `nativeInteractionCoordinator.ts missing responsibility: ${token}`);
assert.ok(extensionSource.includes('new NativeInteractionModule.NativeInteractionCoordinator'), 'controller must instantiate NativeInteractionCoordinator');
assert.ok(extensionSource.includes('this._nativeInteractionCoordinator.deferSync(force, globalMask, panelMasks)'), 'sync path must delegate native ownership deferral');
console.log('OK 2.19 workspace/shell/edit/topology ownership and rebuild settles are isolated behind NativeInteractionCoordinator');

for (const token of ['_signals','_signalGroups','_tryConnect:','_tryConnectPreferred:','_disconnectSignalGroup:','_disconnectAll:'])
    assert.ok(!extensionSource.includes(token), `signal registry implementation leaked back into extension.ts: ${token}`);
for (const token of ['class SignalRegistry','connect(object:','connectPreferred(object:','disconnectGroup(group:','disconnectAll(): void'])
    assert.ok(signalRegistrySource.includes(token), `signalRegistry.ts missing responsibility: ${token}`);
for (const token of ['_panelActorById','_contentActorsByPanel','_watchedPanelActors','_watchedPanelContentActors','_autohideSettleIds','_geometrySettleIds','_watchPanelActor:','_watchPanelContent:','_scheduleAutohideReconcile:','_scheduleGeometrySettle:'])
    assert.ok(!extensionSource.includes(token), `panel runtime observation leaked back into extension.ts: ${token}`);
for (const token of ['class PanelRuntimeObserver','watchPanelActor(panel:','watchPanelContent(panel:','forgetPanel(panelId:','scheduleAutohideReconcile(panel:','scheduleGeometrySettle(panelId:','snapshot(): AP.PanelRuntimeObserverSnapshot'])
    assert.ok(panelRuntimeObserverSource.includes(token), `panelRuntimeObserver.ts missing responsibility: ${token}`);
for (const token of ['_watchWindow:','_watchExistingWindows:','_invalidateWindowSnapshot:','_syncAllPanelsNow:','_syncPanel:','_getActiveWorkspace:','_scheduleRebuild:','_cancelDiagnosticsWrite:','_removeDiagnosticsFile:'])
    assert.ok(!extensionSource.includes(token), `obsolete forwarding wrapper returned: ${token}`);
assert.ok(extensionSource.includes('new SignalRegistryModule.SignalRegistry'), 'controller must instantiate SignalRegistry');
assert.ok(extensionSource.includes('new PanelRuntimeObserverModule.PanelRuntimeObserver'), 'controller must instantiate PanelRuntimeObserver');
assert.ok(panelSyncCoordinatorSource.includes('this.syncPanel(panel, !!force, dirty || DIRTY_DIAGNOSTICS)'), 'PanelSyncCoordinator must call its own syncPanel directly');
console.log('OK 2.20 signal lifecycle and panel runtime observation are isolated; forwarding-only wrappers stay removed');


const diagnosticModuleSource = fs.readFileSync(path.join(root, 'src/diagnosticsWriter.ts'), 'utf8');
for (const token of ['replace_contents_async','replace_contents_finish','delete_async','delete_finish','timeout_add','source_remove'])
    assert.ok(diagnosticModuleSource.includes(token), `diagnostic writer missing ${token}`);
for (const token of ['file_set_contents','file_test','unlink'])
    assert.ok(!diagnosticModuleSource.includes(token), `diagnostic writer must not perform synchronous file I/O: ${token}`);
assert.ok(!extensionSource.includes('GLib.file_set_contents'), 'controller must not perform diagnostic file I/O directly');
console.log('OK 2.10 diagnostic debounce and file I/O are isolated from the controller');

for (const token of ['_watchedWindows','_windowGroupIds','_windowMonitorByWindow','_windowSnapshotByMonitor','_largeWindowSnapshot','Meta.WindowType'])
    assert.ok(!extensionSource.includes(token), `window tracking implementation leaked back into extension.ts: ${token}`);
for (const token of ['_watchedWindows','_windowMonitorByWindow','_windowSnapshotByMonitor','_largeWindowSnapshot','affectedMonitors','buildSnapshot','Meta.WindowType'])
    assert.ok(trackerSource.includes(token), `windowTracker.ts missing responsibility: ${token}`);
console.log('OK 2.11 window observation, monitor memory and snapshots are isolated behind windowTracker.ts');

const schedulerSource = fs.readFileSync(path.join(root, 'src/updateScheduler.ts'), 'utf8');
for (const token of ['_pendingGlobalDirtyMask','_pendingPanelDirtyMasks','idle_add','coalescedUpdates','queuePanels','DIRTY_WINDOWS'])
    assert.ok(schedulerSource.includes(token), `updateScheduler.ts missing responsibility: ${token}`);
for (const token of ['_pendingGlobalDirtyMask','_pendingPanelDirtyMasks','_updateId','Mainloop.idle_add'])
    assert.ok(!extensionSource.includes(token), `update scheduler implementation leaked back into extension.ts: ${token}`);
console.log('OK 2.12 dirty masks and idle coalescing are isolated behind updateScheduler.ts');


const geometrySource = fs.readFileSync(path.join(root, 'src/geometryEngine.ts'), 'utf8');
for (const token of ['nativePanelGeometry','desiredPanelGeometry','geometryKey','topObstacleHeight','bottomObstacleHeight','edgeOffsetEnabled','customWidthEnabled'])
    assert.ok(geometrySource.includes(token), `geometryEngine.ts missing responsibility: ${token}`);
for (const token of ['axisLength * clamp(prefs.widthPercent','axisStart + Math.round((axisLength - length) / 2)','monitor.height - topHeight - bottomHeight'])
    assert.ok(!extensionSource.includes(token), `pure geometry calculation leaked back into extension.ts: ${token}`);
console.log('OK 2.13 pure native/custom geometry calculations are isolated behind geometryEngine.ts');

const ownershipSource = fs.readFileSync(path.join(root, 'src/panelOwnership.ts'), 'utf8');
for (const token of ['AUTHORITY_ADAPTIVE','AUTHORITY_CINNAMON','nativeReasons','acquire(reason','release(reason','isCinnamonOwned'])
    assert.ok(ownershipSource.includes(token), `panelOwnership.ts missing ownership contract: ${token}`);
assert.ok(extensionSource.includes('this._panelOwnership.isCinnamonOwned()'), 'controller/scheduler must gate writes through the ownership coordinator');
assert.ok(nativeInteractionSource.includes('deferSync(force:'), 'direct sync paths must also honor native ownership through NativeInteractionCoordinator');
console.log('OK 2.13.10 panel-edit DND is non-reactive; height/context paths stay simplified');

assert.ok(!extensionSource.includes('_panelEditContextSyncId'), 'delayed panel-edit context timer field must stay removed');
assert.ok(!extensionSource.includes('_schedulePanelEditContextSync'), 'delayed panel-edit context workaround must stay removed');
assert.ok(compatibilitySource.includes('isPanelContextMenuOpen'), 'context-menu private API must remain isolated in compatibility adapter');
assert.ok(!extensionSource.includes('._context_menu'), 'controller must not access Cinnamon private context-menu state directly');
console.log('OK 2.13.11 panel-edit context repair is synchronous and private context state stays isolated');

for (const token of ['_workspaceUpdatePending', '_shellUpdatePending', '_markNativeOwnershipUpdatePending', '_isPanelRuntimeOwnedByCinnamon'])
    assert.ok(!extensionSource.includes(token), `retired mutable ownership compatibility state returned: ${token}`);
assert.ok(!schedulerSource.includes('onDeferred'), 'scheduler must retain dirty masks without controller-side deferred-state bookkeeping');
console.log('OK 2.13.12 ownership pending state is derived from authoritative transition state');


const runtimeSource = fs.readFileSync(path.join(root, 'src/extension.ts'), 'utf8');
assert.ok(runtimeSource.includes('this.metadata.version || \"unknown\"'), 'runtime version must come from metadata');
assert.ok(!/Adaptive Panel 2\.7\.[0-9]+/.test(runtimeSource), 'hardcoded runtime release label found');
console.log('OK runtime/log diagnostic version is sourced from metadata');
