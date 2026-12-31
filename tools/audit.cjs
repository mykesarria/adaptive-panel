// SPDX-License-Identifier: GPL-3.0-or-later
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const {root, projectNames} = require('./projects.cjs');

let failures = 0;
function fail(message) {
    failures++;
    process.stderr.write(`AUDIT FAIL: ${message}\n`);
}
function ok(message) {
    process.stdout.write(`OK audit: ${message}\n`);
}

const projects = projectNames();
const configNames = fs.readdirSync(path.join(root, 'configs'))
    .filter(name => name.endsWith('.json'))
    .map(name => path.basename(name, '.json'))
    .sort();
const referenced = [...projects].sort();
if (JSON.stringify(configNames) !== JSON.stringify(referenced))
    fail(`configs/ and tsconfig.json references differ: configs=${configNames.join(',')} refs=${referenced.join(',')}`);
else
    ok(`${projects.length} TypeScript projects share one canonical registry`);

const host = {
    ...ts.sys,
    onUnRecoverableConfigFileDiagnostic: diagnostic => {
        throw new Error(ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'));
    }
};
for (const name of projects) {
    const configPath = path.join(root, 'configs', `${name}.json`);
    const config = ts.getParsedCommandLineOfConfigFile(configPath, {}, host);
    if (!config) {
        fail(`missing compiler configuration for ${name}`);
        continue;
    }
    const program = ts.createProgram(config.fileNames, {
        ...config.options,
        noEmit: true,
        incremental: false,
        composite: false,
        noUnusedLocals: true,
        noUnusedParameters: true
    });
    const diagnostics = [...config.errors, ...ts.getPreEmitDiagnostics(program)]
        .filter(diagnostic => [6133, 6192, 6196, 6198].includes(diagnostic.code));
    if (diagnostics.length) {
        failures += diagnostics.length;
        process.stderr.write(ts.formatDiagnosticsWithColorAndContext(diagnostics, {
            getCurrentDirectory: () => root,
            getCanonicalFileName: file => file,
            getNewLine: () => '\n'
        }));
    }
}
if (!failures)
    ok('no TypeScript unused locals/parameters in production projects');

const extensionPath = path.join(root, 'src', 'extension.ts');
const extensionSource = fs.readFileSync(extensionPath, 'utf8');
const styleEngineSource = fs.readFileSync(path.join(root, 'src', 'styleEngine.ts'), 'utf8');
for (const name of ['styleEngine', 'panelGeometryManager', 'panelRuntimeObserver']) {
    if (fs.readFileSync(path.join(root, 'src', `${name}.ts`), 'utf8').includes('get_allocation_box'))
        fail(`${name} must read the passive allocation property; allocation-box getters can reenter native layout`);
}
const panelHeightManagerSource = fs.readFileSync(path.join(root, 'src', 'panelHeightManager.ts'), 'utf8');
const panelStateManagerSource = fs.readFileSync(path.join(root, 'src', 'panelStateManager.ts'), 'utf8');
const panelGeometryManagerSource = fs.readFileSync(path.join(root, 'src', 'panelGeometryManager.ts'), 'utf8');
const panelSyncCoordinatorSource = fs.readFileSync(path.join(root, 'src', 'panelSyncCoordinator.ts'), 'utf8');
const nativeInteractionSource = fs.readFileSync(path.join(root, 'src', 'nativeInteractionCoordinator.ts'), 'utf8');
const signalRegistrySource = fs.readFileSync(path.join(root, 'src', 'signalRegistry.ts'), 'utf8');
const panelRuntimeObserverSource = fs.readFileSync(path.join(root, 'src', 'panelRuntimeObserver.ts'), 'utf8');
const panelContextMenuSource = fs.readFileSync(path.join(root, 'src', 'panelContextMenuIntegration.ts'), 'utf8');
const nativeAutohideBridgeSource = fs.readFileSync(path.join(root, 'src', 'nativeAutohideBridge.ts'), 'utf8');
const diagnoseSource = fs.readFileSync(path.join(root, 'resources', 'diagnose.sh'), 'utf8');
const methodDefinitions = [...extensionSource.matchAll(/^    ([A-Za-z_]\w+): function/gm)].map(match => match[1]);
const deadMethods = methodDefinitions.filter(name => {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const thisRefs = (extensionSource.match(new RegExp(`\\bthis\\.${escaped}\\b`, 'g')) || []).length;
    const externalRefs = (extensionSource.match(new RegExp(`\\bextension\\.${escaped}\\b`, 'g')) || []).length;
    return thisRefs + externalRefs === 0;
});
if (deadMethods.length)
    fail(`unreferenced controller methods: ${deadMethods.join(', ')}`);
else
    ok(`${methodDefinitions.length} controller methods are referenced`);

for (const token of [
    '_workspaceUpdatePending',
    '_shellUpdatePending',
    '_markNativeOwnershipUpdatePending',
    '_panelEditSettle',
    '_panelEditUpdatePending',
    '_panelEditContextSyncId',
    '_schedulePanelEditContextSync',
    '_isPanelRuntimeOwnedByCinnamon'
]) {
    if (extensionSource.includes(token))
        fail(`retired compatibility state returned: ${token}`);
}
if (!failures)
    ok('retired panel-edit/ownership compatibility state remains absent');

// Compatibility hardening: keep optional Cinnamon internals behind one boundary,
// prefer canonical settings/public actors, and do not reconnect alias signals in
// parallel. These checks turn the 2.13.13 maintenance rules into CI contracts.
const adapterSource = fs.readFileSync(path.join(root, 'src', 'cinnamonAdapter.ts'), 'utf8');
const trackerSource = fs.readFileSync(path.join(root, 'src', 'windowTracker.ts'), 'utf8');
const rounderSource = fs.readFileSync(path.join(root, 'src', 'windowRounder.ts'), 'utf8');
const strutManagerSource = fs.readFileSync(path.join(root, 'src', 'strutWorkareaManager.ts'), 'utf8');
const production = projects.map(name => [name, fs.readFileSync(path.join(root, 'src', `${name}.ts`), 'utf8')]);

for (const [name, code] of production) {
    if (code.includes('global.screen'))
        fail(`retired global.screen fallback returned in ${name}.ts`);
}

for (const token of [
    'panel._moveResizePanel', 'panel._processPanelAutoHide', 'panel._getProperty',
    'panel._getScaledPanelHeight', 'panel._autohideSettings',
    'panel._panelEditMode', 'chrome._findActor', 'chrome._trackedActors'
]) {
    if (adapterSource.includes(token))
        fail(`retired Cinnamon private dependency returned: ${token}`);
}

if (/panel\._(?:hidden|disabled)\s*=(?!=)/.test(adapterSource))
    fail('physical native hidden/disabled flags must remain read-only');

const privateBoundaryTokens = ['_leftBox', '_centerBox', '_rightBox', '_leftCorner', '_rightCorner', '_context_menu', '._chrome', '._hidden', '._disabled'];
for (const [name, code] of production) {
    if (name === 'cinnamonAdapter')
        continue;
    for (const token of privateBoundaryTokens) {
        if (code.includes(token))
            fail(`Cinnamon private boundary leaked into ${name}.ts: ${token}`);
    }
}

if (!adapterSource.includes('get_strv(key)') || !adapterSource.includes('"panels-height"') || !adapterSource.includes('"panels-autohide"'))
    fail('panel native height/autohide must use canonical GSettings');
if (!adapterSource.includes('WeakMap<Gjs.Actor, boolean>') || !adapterSource.includes('invalidatePanelAffectsStrutsCache'))
    fail('private chrome strut writes must be shielded by the local cache');
if (!signalRegistrySource.includes('connectPreferred(') || !extensionSource.includes('this._signalRegistry.connectPreferred('))
    fail('preferred/fallback signal selection must be owned by SignalRegistry');
if (panelRuntimeObserverSource.includes('signals.connect(actor, "notify::allocation"'))
    fail('redundant notify::allocation panel geometry signal returned');
for (const signal of ['notify::x', 'notify::y', 'notify::width', 'notify::height']) {
    if (!panelRuntimeObserverSource.includes(`"${signal}"`))
        fail(`required Clutter direct-geometry compatibility signal missing: ${signal}`);
}
if (!panelRuntimeObserverSource.includes('this._options.isSyncing() || state.geometryRepairing'))
    fail('panel geometry compatibility notifications must filter Adaptive Panel self-writes');
if ((trackerSource.match(/connect\(win, "notify::monitor"/g) || []).length !== 1 ||
    !trackerSource.includes('if (!this._options.connect(win, "monitor-changed"'))
    fail('window monitor aliases must use monitor-changed with one notify::monitor fallback');
if (!rounderSource.includes('global.workspace_manager'))
    fail('windowRounder must use workspace_manager');
if (rounderSource.includes('restricted to X11') || rounderSource.includes('!== "x11"'))
    fail('3.3 windowRounder must not carry the retired X11-only gate');
if (!rounderSource.includes('["x11", "wayland"].includes(sessionType)') ||
    !rounderSource.includes('Meta.WindowActor (${this._sessionType})'))
    fail('3.3 windowRounder must explicitly support X11/Wayland compositor sessions and report the active backend');

if (!failures)
    ok('2.13.16 signal/private-API hardening contracts remain enforced');


// 3.5.2: Cinnamon native auto-hide/intellihide remains policy owner.
// Per-panel private-method adaptation is isolated in NativeAutohideBridge.
// It adapts the native slide's animated property where safe. Cinnamon still
// owns the callbacks, timers, easing and visibility policy.
{
    for (const token of ['_mouseOnPanel', '_updatePanelVisibility', '_showPanel', '_hidePanel', '_queueShowHidePanel', '_processPanelAutoHide']) {
        if (!nativeAutohideBridgeSource.includes(token))
            fail(`3.5.2 native auto-hide bridge missing capability: ${token}`);
        for (const [name, code] of production) {
            if (name !== 'nativeAutohideBridge' && code.includes(`panel.${token}`))
                fail(`3.5.2 native auto-hide private method leaked into ${name}.ts: ${token}`);
        }
    }
    for (const forbidden of ['Panel.prototype', 'AUTOHIDE_ANIMATION_TIME', 'AnimationMode']) {
        if (nativeAutohideBridgeSource.includes(forbidden))
            fail(`3.5.2 native auto-hide bridge must not reimplement native animation/policy: ${forbidden}`);
    }
    if (!nativeAutohideBridgeSource.includes('panel._showPanel = patchedShowPanel') ||
        !nativeAutohideBridgeSource.includes('_runNativeShowWithFloatingTarget'))
        fail('3.5.2 floating reveal must redirect the native show destination per panel');
    for (const token of [
        'panel._mouseOnPanel === record.patchedMouseOnPanel',
        'panel._updatePanelVisibility === record.patchedUpdatePanelVisibility',
        'panel._showPanel === record.patchedShowPanel',
        'panel._hidePanel === record.patchedHidePanel'
    ]) {
        if (!nativeAutohideBridgeSource.includes(token))
            fail(`3.5.2 native auto-hide teardown must preserve later third-party patches: ${token}`);
    }
    for (const token of ['_pointerInFloatingCorridor', '_updateFloatingVisibility', '_runNativeShowWithFloatingTarget', 'getCachedPanelGeometry', '_refreshNativeBindings']) {
        if (!nativeAutohideBridgeSource.includes(token))
            fail(`3.5.2 native auto-hide floating geometry contract missing: ${token}`);
    }
    const cacheIndex = panelGeometryManagerSource.indexOf('state.lastDesiredGeometryRect =');
    const hiddenIndex = panelGeometryManagerSource.indexOf('CinnamonAdapter.isPanelHiddenOrDisabled(panel)', panelGeometryManagerSource.indexOf('    sync('));
    if (cacheIndex < 0 || hiddenIndex < 0 || cacheIndex > hiddenIndex)
        fail('3.5.2 desired floating geometry must be cached before native hidden/transition early returns');
    if (!extensionSource.includes('new NativeAutohideBridgeModule.NativeAutohideBridge') ||
        !extensionSource.includes('this._nativeAutohideBridge.clear()') ||
        !extensionSource.includes('this._nativeAutohideBridge.restore(panel)'))
        fail('3.5.2 controller must own and fully tear down NativeAutohideBridge');
    if (!failures)
        ok('3.5.2 floating panels bridge native auto-hide and reveal geometry without taking timing/easing ownership');
}

// 3.5.3: native auto-hide owns only the animated monitor-edge axis.
// Adaptive Panel must continue defending custom length/alignment during
// Overview/Expo/native relayouts, while right-click context toggles repair the
// complete visible rectangle synchronously to avoid one-frame jumps.
{
    for (const token of ['const nativeHide =', 'contextMenuOpen', 'forceNativeAutohideFull', 'const repairAnimatedAxis =', 'if (horizontal)', 'targetY = Number(actor.y)', 'targetHeight = Number(CinnamonAdapter.getActorHeight(actor))', 'targetX = Number(actor.x)', 'targetWidth = Number(actor.width)']) {
        if (!panelGeometryManagerSource.includes(token))
            fail(`3.5.3 panel geometry native-autohide axis contract missing: ${token}`);
    }
    const reassertBody = panelGeometryManagerSource.slice(
        panelGeometryManagerSource.indexOf('reassertCached(panel:'),
        panelGeometryManagerSource.indexOf('nativeGeometry(panel:')
    );
    if (reassertBody.includes('getNativeAutohideMode(panel) !== "false")\n            return false;'))
        fail('3.5.3 reassertCached must not abandon all geometry repair merely because native auto-hide is enabled');
    if (!panelRuntimeObserverSource.includes('if (button === 3)\n                this._options.panelGeometryManager.reassertCached(panel, state, false, true)') ||
        !panelRuntimeObserverSource.includes('reassertCached(panel, state, true, true)'))
        fail('3.5.3 right-click must request a synchronous full cached-geometry repair in normal and panel-edit modes');
    if (!failures)
        ok('3.5.3 native auto-hide yields only its animated edge axis; Overview alignment and right-click context remain stable');
}

for (const token of ['Main.layoutManager.addChrome', 'Main.layoutManager.removeChrome', 'Main.layoutManager.updateChrome', 'new St.Widget', '_syncOptionalOverlap', '_destroyStrutActor', '_restoreNativeStrut']) {
    if (extensionSource.includes(token))
        fail(`2.14 strut/workarea implementation leaked into extension.ts: ${token}`);
}
for (const token of ['Main.layoutManager.addChrome', 'Main.layoutManager.removeChrome', 'Main.layoutManager.updateChrome', 'new St.Widget', 'CinnamonAdapter.setPanelAffectsStruts', 'CinnamonAdapter.restoreNativeStrutPolicy']) {
    if (!strutManagerSource.includes(token))
        fail(`strutWorkareaManager.ts missing responsibility: ${token}`);
}
if (!extensionSource.includes('new StrutWorkareaModule.StrutWorkareaManager'))
    fail('controller must own one StrutWorkareaManager instance');
if (!failures)
    ok('2.14.0 strut/workarea implementation remains isolated from the controller');


for (const token of ['set_style(', 'get_theme_node()', 'background-color:', 'box-shadow:', 'border-radius-topleft:', 'getPanelCornerActors(', '_styleEdgeActor', '_syncRoundedEdgeActors']) {
    if (extensionSource.includes(token))
        fail(`2.15 style implementation leaked into extension.ts: ${token}`);
}
for (const token of ['set_style(', 'get_theme_node()', 'background-color:', 'box-shadow:', 'border-radius-topleft:', 'getPanelCornerActors(', 'edgeActorStyles', 'cornerActorOpacities', 'requestRefresh(panel, state)']) {
    if (!styleEngineSource.includes(token))
        fail(`styleEngine.ts missing responsibility: ${token}`);
}
if (!extensionSource.includes('new StyleEngineModule.StyleEngine'))
    fail('controller must own one StyleEngine instance');
for (const token of ['_styleEngine.refreshNativeTheme(panel, state)', '_styleEngine.restorePanel(panel, state)', '_styleEngine.forgetState(state)']) {
    if (!extensionSource.includes(token))
        fail(`controller missing delegated style lifecycle contract: ${token}`);
}
if (!panelSyncCoordinatorSource.includes('styleEngine.sync(panel, state, prefs, opacity, force, decorations)'))
    fail('PanelSyncCoordinator must own per-pass style synchronization');
if (!panelStateManagerSource.includes('styleEngine.restoreDecorations(panel, state)'))
    fail('panel lifecycle manager must delegate orientation-specific style restoration');
if (!failures)
    ok('2.15.0 panel style/theme/corner implementation remains isolated from the controller');

for (const token of [
    '_createPanelState', '_invalidatePanelDerivedState', '_refreshStateActor',
    '_capturePanelState', '_handlePanelPlacementChange', '_disposeStateWithoutPanel'
]) {
    if (extensionSource.includes(token))
        fail(`2.16 panel lifecycle implementation leaked into extension.ts: ${token}`);
}
for (const token of ['capture(panel:', 'handlePlacementChange(panel:', 'invalidateDerived(state:', 'disposeWithoutPanel(state:', 'readonly states = new Map']) {
    if (!panelStateManagerSource.includes(token))
        fail(`panelStateManager.ts missing lifecycle responsibility: ${token}`);
}
for (const token of [
    '_readNativePanelHeightBaselines', '_writeNativePanelHeightBaselines',
    '_getPersistedNativeHeightEntry', '_setPersistedNativeHeightEntry',
    '_getPanelHeightEntry', '_writePanelHeightEntries', '_setPanelHeightEntry',
    '_restorePanelHeightEntry', '_syncOptionalHeight', '_writingPanelHeight'
]) {
    if (extensionSource.includes(token))
        fail(`2.16 panel-height implementation leaked into extension.ts: ${token}`);
}
for (const token of ['global.settings.get_strv("panels-height")', 'global.settings.set_strv("panels-height"', 'readJournal()', 'writeJournal(raw)', 'state.heightApplied', 'state.originalHeightEntry', 'getNativePanelThickness']) {
    if (!panelHeightManagerSource.includes(token))
        fail(`panelHeightManager.ts missing height responsibility: ${token}`);
}
for (const token of [
    'new PanelHeightModule.PanelHeightManager', 'new PanelStateModule.PanelStateManager',
    '_panelHeightManager.restore(panel, state)'
]) {
    if (!extensionSource.includes(token))
        fail(`controller missing 2.16 lifecycle contract: ${token}`);
}
for (const token of ['panelHeightManager.sync(panel, state, prefs)', 'panelStateManager.capture(panel)', 'panelStateManager.handlePlacementChange(panel, state)']) {
    if (!panelSyncCoordinatorSource.includes(token))
        fail(`PanelSyncCoordinator missing delegated panel-pass contract: ${token}`);
}
if (!extensionSource.includes('if (this._panelHeightManager.writing)\n                return;\n            // Cinnamon') || !extensionSource.includes('this._adoptNativePanelHeights();'))
    fail('native panels-height signal must ignore guarded Adaptive Panel writes through PanelHeightManager and adopt native thickness edits');
if (!failures)
    ok('2.16.0 panel lifecycle and native height ownership are isolated behind dedicated managers');

// 2.16.1 behavior is retained, but the temporal topology barrier moved to
// NativeInteractionCoordinator in 2.19. The controller only routes the signal.
for (const token of ['onPanelTopologyChanged(): void', 'cancelPanelTopologySettle(): void', 'panel-topology', 'pendingPanelTopologyUpdate']) {
    if (!nativeInteractionSource.includes(token))
        fail(`nativeInteractionCoordinator.ts missing topology barrier contract: ${token}`);
}
if (!extensionSource.includes('changed::panels-enabled') || !extensionSource.includes('this._nativeInteractionCoordinator.onPanelTopologyChanged()'))
    fail('panels-enabled must delegate to NativeInteractionCoordinator topology barrier');
for (const token of ['prepareTopologyChange(): void', 'styleEngine.forgetState(state)', 'strutWorkareaManager.destroyReservation(state)', 'this.invalidateDerived(state)']) {
    if (!panelStateManagerSource.includes(token))
        fail(`PanelStateManager missing topology invalidation responsibility: ${token}`);
}
for (const token of ['state.edgeActorStyles.size === 0', 'state.cornerActorOpacities.size === 0']) {
    if (!styleEngineSource.includes(token))
        fail(`StyleEngine stale-actor fast path missing: ${token}`);
}
const topologyStart = panelStateManagerSource.indexOf('prepareTopologyChange(): void');
const topologyEnd = topologyStart >= 0 ? panelStateManagerSource.indexOf('invalidateDerived(state:', topologyStart) : -1;
const topologyBody = topologyStart >= 0 && topologyEnd > topologyStart ? panelStateManagerSource.slice(topologyStart, topologyEnd) : '';
if (topologyBody.includes('styleEngine.restoreDecorations'))
    fail('topology preparation must forget stale Cinnamon actors, never restore/dereference them');
if (!failures)
    ok('2.16.1 panel topology moves drop stale decoration generations before deferred reapply');

// 2.17: per-panel policy ordering belongs to PanelSyncCoordinator. Controller
// wrappers remain only as ownership/timing and instrumentation boundaries.
for (const token of ['_resolveAdaptivePanel:', '_getWindowState:', '_panelIntegrity:', '_profileSignature:']) {
    if (extensionSource.includes(token))
        fail(`2.17 panel sync policy leaked back into controller: ${token}`);
}
for (const token of [
    'class PanelSyncCoordinator', 'syncAll(force:', 'syncPanel(panel:',
    '_resolveAdaptivePanel(', '_getWindowState(', '_panelIntegrity(',
    'panelHeightManager.sync(panel, state, prefs)',
    'styleEngine.sync(panel, state, prefs, opacity, force, decorations)',
    'strutWorkareaManager.sync(panel, state, geometry, prefs, force)'
]) {
    if (!panelSyncCoordinatorSource.includes(token))
        fail(`panelSyncCoordinator.ts missing orchestration responsibility: ${token}`);
}
if (!extensionSource.includes('new PanelSyncModule.PanelSyncCoordinator'))
    fail('controller must own one PanelSyncCoordinator instance');
if (!extensionSource.includes('this._panelSyncCoordinator.syncAll(force, globalMask, panelMasks)'))
    fail('controller sync boundary must delegate to PanelSyncCoordinator');
if (!panelSyncCoordinatorSource.includes('this.syncPanel(panel, !!force, dirty || DIRTY_DIAGNOSTICS)'))
    fail('PanelSyncCoordinator must invoke its own per-panel implementation without a controller bounce');
if (!failures)
    ok('2.17 panel synchronization policy and engine ordering are isolated behind panelSyncCoordinator.ts');

// 2.18: runtime actor geometry application/reconciliation belongs to one
// imperative boundary; geometryEngine remains pure.
for (const token of [
    '_reassertCachedGeometry:', '_requestPanelRefresh:', '_nativePanelGeometry:',
    '_nativeGeometryNeedsReconcile:', '_restoreNativeGeometry:',
    '_syncOptionalGeometry:', '_calculateContentLength:', '_getActorGeometry:'
]) {
    if (extensionSource.includes(token))
        fail(`2.18 actor geometry implementation leaked back into controller: ${token}`);
}
for (const token of ['actor.set_size(', 'actor.set_position(', 'actor.remove_clip()', 'GeometryEngine.desiredPanelGeometry(', 'GeometryEngine.nativePanelGeometry(']) {
    if (extensionSource.includes(token))
        fail(`2.18 actor geometry mutation/calculation leaked back into controller: ${token}`);
}
for (const token of [
    'class PanelGeometryManager', 'reassertCached(panel:', 'nativeGeometry(panel:',
    'needsNativeReconcile(panel:', 'restoreNative(panel:', 'sync(panel:',
    'getActorGeometry(panel:', 'requestRefresh(panel:',
    'GeometryEngine.desiredPanelGeometry(', 'GeometryEngine.nativePanelGeometry(',
    'actor.set_size(', 'actor.set_position(', 'actor.remove_clip()'
]) {
    if (!panelGeometryManagerSource.includes(token))
        fail(`panelGeometryManager.ts missing runtime geometry responsibility: ${token}`);
}
for (const token of [
    'panelGeometryManager.sync(panel, state, prefs, force)',
    'panelGeometryManager.getActorGeometry(panel, state.actor)',
    'panelGeometryManager.requestRefresh(panel, state)'
]) {
    if (!panelSyncCoordinatorSource.includes(token))
        fail(`PanelSyncCoordinator missing geometry-manager delegation: ${token}`);
}
if (!extensionSource.includes('new PanelGeometryModule.PanelGeometryManager'))
    fail('controller must own one PanelGeometryManager instance');
if (!failures)
    ok('2.18 runtime actor geometry apply/repair/restore is isolated behind panelGeometryManager.ts');


// 2.19: Cinnamon-owned interaction timing and deferred rebuild policy live in
// NativeInteractionCoordinator. Controller retains signal registration only.
for (const token of [
    '_scheduleProfileSettledSync:', '_onPanelEditModeChanged:', '_syncPanelEditPreview:',
    '_deferSyncForNativeOwnership:', '_reconcileAfterNativeOwnership:',
    '_beginWorkspaceSwitch:', '_completeWorkspaceSwitch:', '_scheduleWorkspaceSync:',
    '_beginShellTransition:', '_markShellTransitionHiding:', '_completeShellTransition:',
    '_scheduleShellSettledSync:', '_onNativePanelTopologyChanged:', '_cancelPanelTopologySettle:',
    '_cancelRebuild:'
]) {
    if (extensionSource.includes(token))
        fail(`2.19 native interaction timing leaked back into controller: ${token}`);
}
for (const token of [
    '_profileSyncId', '_workspaceSettleId', '_workspaceSwitching', '_workspaceCompletionLatched',
    '_workspaceCompletionLatchId', '_shellTransitionSources', '_shellSettleId',
    '_panelTopologySettleId', '_deferredRebuildReason', '_panelEditModeActive', '_panelEditPreviewSync'
]) {
    if (extensionSource.includes(token))
        fail(`2.19 native interaction state leaked back into controller: ${token}`);
}
for (const token of [
    'class NativeInteractionCoordinator', 'scheduleProfileSettledSync()', 'onPanelEditModeChanged()',
    'syncPanelEditPreview(force', 'deferSync(force:', 'reconcileAfterOwnership(context:',
    'beginWorkspaceSwitch(', 'completeWorkspaceSwitch()', 'scheduleWorkspaceSync(delay',
    'beginShellTransition(source:', 'completeShellTransition(source:', 'scheduleShellSettledSync(delay',
    'onPanelTopologyChanged()', 'scheduleRebuild(reason:', 'snapshot(): AP.NativeInteractionSnapshot'
]) {
    if (!nativeInteractionSource.includes(token))
        fail(`nativeInteractionCoordinator.ts missing temporal responsibility: ${token}`);
}
if (!extensionSource.includes('new NativeInteractionModule.NativeInteractionCoordinator'))
    fail('controller must own one NativeInteractionCoordinator instance');
if (!extensionSource.includes('this._nativeInteractionCoordinator.deferSync(force, globalMask, panelMasks)'))
    fail('direct sync path must delegate ownership deferral to NativeInteractionCoordinator');
if (!failures)
    ok('2.19 Cinnamon interaction ownership, settles and deferred rebuild timing are isolated behind nativeInteractionCoordinator.ts');

// 2.20: signal bookkeeping and panel actor/content observation are real
// infrastructure responsibilities and must not drift back into the controller.
for (const token of ['_signals', '_signalGroups', '_tryConnect:', '_tryConnectPreferred:', '_disconnectSignalGroup:', '_disconnectAll:']) {
    if (extensionSource.includes(token))
        fail(`2.20 signal bookkeeping leaked back into controller: ${token}`);
}
for (const token of ['class SignalRegistry', 'connect(object:', 'connectPreferred(object:', 'disconnectGroup(group:', 'disconnectAll(): void', 'readonly groups']) {
    if (!signalRegistrySource.includes(token))
        fail(`signalRegistry.ts missing responsibility: ${token}`);
}
for (const token of ['_panelActorById', '_contentActorsByPanel', '_watchedPanelActors', '_watchedPanelContentActors', '_autohideSettleIds', '_geometrySettleIds', '_watchPanelActor:', '_watchPanelContent:', '_scheduleAutohideReconcile:', '_scheduleGeometrySettle:']) {
    if (extensionSource.includes(token))
        fail(`2.20 panel runtime observation leaked back into controller: ${token}`);
}
for (const token of ['class PanelRuntimeObserver', 'watchPanelActor(panel:', 'watchPanelContent(panel:', 'forgetPanel(panelId:', 'scheduleAutohideReconcile(panel:', 'scheduleGeometrySettle(panelId:', 'snapshot(): AP.PanelRuntimeObserverSnapshot']) {
    if (!panelRuntimeObserverSource.includes(token))
        fail(`panelRuntimeObserver.ts missing responsibility: ${token}`);
}
for (const token of ['_watchWindow:', '_watchExistingWindows:', '_invalidateWindowSnapshot:', '_syncAllPanelsNow:', '_syncPanel:', '_getActiveWorkspace:', '_scheduleRebuild:', '_cancelDiagnosticsWrite:', '_removeDiagnosticsFile:']) {
    if (extensionSource.includes(token))
        fail(`2.20 obsolete controller forwarding wrapper returned: ${token}`);
}
if (!extensionSource.includes('new SignalRegistryModule.SignalRegistry') || !extensionSource.includes('new PanelRuntimeObserverModule.PanelRuntimeObserver'))
    fail('controller must instantiate SignalRegistry and PanelRuntimeObserver');
if (!failures)
    ok('2.20 signal lifecycle and panel runtime observation are isolated; obsolete forwarding wrappers stay removed');

for (const token of ['customFullscreenEnabled', 'fullscreenBehavior', '_applyFullscreenVisibility', 'lastHiddenByExtension', 'originalActorOpacity']) {
    if (extensionSource.includes(token))
        fail(`retired duplicate fullscreen visibility behavior returned: ${token}`);
}
const schemaSource = fs.readFileSync(path.join(root, 'resources', 'settings-schema.json'), 'utf8');
for (const token of ['custom-fullscreen-enabled', 'fullscreen-behavior', 'fullscreen-section']) {
    if (schemaSource.includes(token))
        fail(`retired duplicate fullscreen setting returned: ${token}`);
}
if (!trackerSource.includes('_isPolicyRelevantWindow') || !trackerSource.includes('located_on_workspace'))
    fail('logical large-window policy snapshot must survive transient shell paint hiding');
if (!panelRuntimeObserverSource.includes('Mainloop.timeout_add(16, () => {') ||
    !panelRuntimeObserverSource.includes('const repaired = this._options.panelGeometryManager.reassertCached(panel, state, editing, editing);'))
    fail('external panel geometry mutations must defer cached outer geometry repair until native allocation finishes');
if (!failures)
    ok('2.13.15 Overview policy is paint-state independent and fullscreen visibility stays Cinnamon-owned');

if (!extensionSource.includes('"showing-desktop-changed"') || !extensionSource.includes('handleShowingDesktopChanged'))
    fail('Show Desktop must be driven by WorkspaceManager::showing-desktop-changed into WindowTracker');
if (extensionSource.includes('"notify::showing-desktop"'))
    fail('unsupported notify::showing-desktop fallback must not return');
if (!trackerSource.includes('_showingDesktopActive') || !trackerSource.includes('showing_on_its_workspace'))
    fail('WindowTracker must keep semantic Show Desktop state independent from ordinary Overview paint filtering');
if (!failures)
    ok('2.13.16 Show Desktop state is signal-driven and isolated from Overview paint state');

// 2.21/2.23: settings UX is contextual presentation only; runtime/profile
// semantics remain in the existing schema and ProfileBridge.  Knowledge of
// XApp SettingsSection's private GTK hierarchy is isolated in one Python
// compatibility boundary instead of leaking into settingsPage.py.
{
    const settingsPageSource = fs.readFileSync(path.join(root, 'resources', 'settingsPage.py'), 'utf8');
    const xappCompatSource = fs.readFileSync(path.join(root, 'resources', 'xappSettingsCompat.py'), 'utf8');
    for (const token of ['_CONTEXTUAL_VISIBILITY', '_refresh_contextual_controls', 'XAppSettingsCompat.set_row_visible(widget, value in allowed)']) {
        if (!settingsPageSource.includes(token))
            fail(`2.21 contextual settings UX contract missing: ${token}`);
    }
    for (const forbidden of ['Gtk.ListBoxRow', 'row_group', 'list_box = row.get_parent()']) {
        if (settingsPageSource.includes(forbidden))
            fail(`2.23 settingsPage.py must not know XApp row hierarchy: ${forbidden}`);
    }
    for (const token of ['class XAppSettingsCompat', 'Gtk.ListBoxRow', 'Gtk.ListBox', 'wrapper = list_box.get_parent()', 'target.set_visible(bool(visible))']) {
        if (!xappCompatSource.includes(token))
            fail(`2.23 XApp compatibility boundary missing: ${token}`);
    }
    for (const token of ['"width-percent": ("width-mode", {"percent"})', '"width-pixels": ("width-mode", {"fixed"})', '"content-padding": ("width-mode", {"content"})']) {
        if (!settingsPageSource.includes(token))
            fail(`2.21 width-mode visibility mapping missing: ${token}`);
    }
    if (!settingsPageSource.includes('position in ("left", "right")') ||
        !settingsPageSource.includes('Vertical panel: some Cinnamon applets may not provide a vertical layout.'))
        fail('2.21 vertical applet compatibility notice must follow selected panel orientation');
    if (!settingsPageSource.includes('Path(__file__).with_name("xappSettingsCompat.py")') ||
        !settingsPageSource.includes('importlib.util.spec_from_file_location'))
        fail('2.23 custom page must load the sibling XApp compatibility module without relying on sys.path');
    if (!failures)
        ok('2.23 XApp settings internals are isolated behind xappSettingsCompat.py');
}


// 2.22: context-menu integration is additive, panel-specific and isolated
// from the controller/private Cinnamon boundary.
for (const token of ['class PanelContextMenuIntegration', 'PopupIconMenuItem', 'Util.spawn(["xlet-settings", "extension", this._options.uuid])', 'menu.addMenuItem(settingsItem, MENU_POSITION_AFTER_NATIVE_SETTINGS)', 'selectPanel(panelId)', 'signals.connect(settingsItem, "activate"']) {
    if (!panelContextMenuSource.includes(token))
        fail(`2.22 panel context-menu integration missing: ${token}`);
}
if (!adapterSource.includes('getPanelContextMenu(panel:'))
    fail('2.22 private panel context-menu lookup must stay isolated in cinnamonAdapter.ts');
if (!extensionSource.includes('new PanelContextMenuIntegrationModule.PanelContextMenuIntegration') ||
    !extensionSource.includes('this._panelContextMenuIntegration.sync(') ||
    !extensionSource.includes('this._panelContextMenuIntegration.clear()'))
    fail('2.22 controller must own/sync/clear exactly one panel context-menu integration');
if (!extensionSource.includes('setValue("selected-panel-id", panelId)'))
    fail('2.22 clicked panel must be selected before opening Adaptive Panel settings');
if (!failures)
    ok('2.22 native panel context-menu shortcut remains additive, panel-specific and private-API isolated');

// 2.25/3.2: the process manager (Superlight or GNOME System Monitor) is launched without a shell, can be toggled
// globally, is hidden when the executable is unavailable, and is indexed in
// PopupMenu's menu-item domain. Raw box children are not equivalent because
// submenus contribute extra actors.
for (const token of ['_("Open Process Manager")', '["org.x.superlight.desktop", "superlight"]', '["org.gnome.SystemMonitor.desktop", "gnome-system-monitor"]', 'Util.spawn([command])', 'showProcessManager()', 'lookup_app(id)', 'getPanelContextMenuInsertPositionBeforeLast(menu)', 'menu.addMenuItem(processItem']) {
    if (!panelContextMenuSource.includes(token))
        fail(`3.2 process-manager menu integration missing: ${token}`);
}
if (!adapterSource.includes('getPanelContextMenuInsertPositionBeforeLast(menu:') ||
    !adapterSource.includes('typeof menu._getMenuItems === "function"') ||
    !adapterSource.includes('items.length - 1') ||
    adapterSource.includes('const count = box.get_children().length'))
    fail('2.25 process-manager insertion must use PopupMenu menu-item indexing, isolated in cinnamonAdapter.ts');
if (!extensionSource.includes('process-manager-shortcut-enabled') ||
    !extensionSource.includes('_onPanelMenuSettingsChanged'))
    fail('2.25 global process-manager shortcut setting must be bound and resync panel menus directly');
const settingsSchemaSource = fs.readFileSync(path.join(root, 'resources', 'settings-schema.json'), 'utf8');
if (!settingsSchemaSource.includes('"process-manager-shortcut-enabled"') ||
    !settingsSchemaSource.includes('"panel-menu-section"'))
    fail('2.25 settings schema must expose the global panel-menu shortcut switch');
if (!diagnoseSource.includes('command -v gnome-system-monitor') ||
    !diagnoseSource.includes('atalho oculto'))
    fail('3.2 diagnostics must report GNOME System Monitor availability');
if (!failures)
    ok('3.2 process-manager shortcut is configurable, availability-gated and positioned using native PopupMenu item indexing');

// 3.0.0: public UUID is authoritative in runtime/build metadata while the
// legacy development UUID exists only inside the installer migration path.
{
    const metadataSource = fs.readFileSync(path.join(root, 'resources', 'metadata.json'), 'utf8');
    const installSource = fs.readFileSync(path.join(root, 'resources', 'install.sh'), 'utf8');
    const buildSource = fs.readFileSync(path.join(root, 'tools', 'build.cjs'), 'utf8');
    const packageSource = fs.readFileSync(path.join(root, 'tools', 'package.py'), 'utf8');
    const releaseMetaSource = fs.readFileSync(path.join(root, 'tools', 'release_meta.py'), 'utf8');
    const publicUuid = 'adaptive-panel@mykesarria';
    const legacyUuid = 'adaptive-panel-transparency@local';
    for (const [name, source] of [['extension.ts', extensionSource], ['metadata.json', metadataSource], ['build.cjs', buildSource], ['release_meta.py', releaseMetaSource]]) {
        if (!source.includes(publicUuid))
            fail(`3.0.0 public UUID missing from ${name}`);
    }
    if (!packageSource.includes('from release_meta import ROOT, UUID'))
        fail('3.5.0 package.py must consume the centralized public UUID from release_meta.py');
    for (const [name, source] of [['extension.ts', extensionSource], ['metadata.json', metadataSource], ['build.cjs', buildSource], ['package.py', packageSource], ['release_meta.py', releaseMetaSource]]) {
        if (source.includes(legacyUuid))
            fail(`3.0.0 legacy UUID leaked into public runtime/build identity: ${name}`);
    }
    for (const token of ['LEGACY_UUID="adaptive-panel-transparency@local"', 'cmp -s -- "${LEGACY_CFG_FILE}" "${CFG_STAGE}"', 'ln -T -- "${CFG_STAGE}" "${TARGET_CFG_FILE}"', 'Existing public settings always win', 'gsettings get org.cinnamon enabled-extensions']) {
        if (!installSource.includes(token))
            fail(`3.0.0 UUID migration installer contract missing: ${token}`);
    }
    if (!metadataSource.includes('https://github.com/mykesarria/adaptive-panel'))
        fail('3.0.0 metadata must point to the public project repository');
    if (!failures)
        ok('3.0.0 public UUID is authoritative and legacy settings migration stays installer-isolated');
}


// 3.1.0: repository licensing and gettext are part of the public release contract.
{
    const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
    const licensePath = path.join(root, 'LICENSE');
    const i18nSource = fs.readFileSync(path.join(root, 'src', 'i18n.ts'), 'utf8');
    const settingsPageSource = fs.readFileSync(path.join(root, 'resources', 'settingsPage.py'), 'utf8');
    const schema = fs.readFileSync(path.join(root, 'resources', 'settings-schema.json'), 'utf8');
    const buildSource = fs.readFileSync(path.join(root, 'tools', 'build.cjs'), 'utf8');
    if (pkg.license !== 'GPL-3.0-or-later' || !fs.existsSync(licensePath))
        fail('3.1.0 project must be licensed GPL-3.0-or-later with a LICENSE file');
    for (const file of fs.readdirSync(path.join(root, 'src')).filter(name => name.endsWith('.ts'))) {
        const source = fs.readFileSync(path.join(root, 'src', file), 'utf8');
        if (!source.includes('SPDX-License-Identifier: GPL-3.0-or-later'))
            fail(`3.1.0 SPDX header missing from src/${file}`);
    }
    for (const token of ['Gettext.bindtextdomain', 'Gettext.dgettext', 'adaptive-panel@mykesarria']) {
        if (!i18nSource.includes(token))
            fail(`3.1.0 runtime gettext contract missing: ${token}`);
    }
    for (const token of ['I18N_DOMAIN = "adaptive-panel@mykesarria"', 'gettext.translation(', '_translate_schema_display_strings']) {
        if (!settingsPageSource.includes(token))
            fail(`3.1.0 settings gettext contract missing: ${token}`);
    }
    for (const old of ['Opacidade normal', 'Geometria', 'Comportamento', 'Mostrar atalho']) {
        if (schema.includes(old))
            fail(`3.1.0 settings source language must be English; found ${old}`);
    }
    for (const file of ['adaptive-panel@mykesarria.pot', 'pt_BR.po', 'es.po', 'LINGUAS']) {
        if (!fs.existsSync(path.join(root, 'po', file)))
            fail(`3.1.0 gettext catalog file missing: po/${file}`);
    }
    for (const token of ['tools/i18n.py', "'compile'", "path.join(stage, 'locale')", "sourceLanguage: 'en_US'", "po', 'LINGUAS", 'translations']) {
        if (!buildSource.includes(token))
            fail(`3.1.0 build gettext contract missing: ${token}`);
    }
    const linguas = fs.readFileSync(path.join(root, 'po', 'LINGUAS'), 'utf8')
        .split(/\r?\n/).map(line => line.trim()).filter(line => line && !line.startsWith('#'));
    if (JSON.stringify(linguas) !== JSON.stringify(['pt_BR', 'es']))
        fail(`3.1.0 maintained locale list changed unexpectedly: ${JSON.stringify(linguas)}`);
    if (!buildSource.includes('const translations = fs.readFileSync') || !buildSource.includes('if (!translations.length)'))
        fail('3.1.0 build must derive maintained translations from po/LINGUAS');
    if (!failures)
        ok('3.1.0 GPL-3.0-or-later + gettext en_US/pt_BR/es release contract is explicit');
}

if (failures)
    process.exitCode = 1;
