// SPDX-License-Identifier: GPL-3.0-or-later
'use strict';
// Import contract test based on Cinnamon 6.6.9 js/misc/fileUtils.js.
// Not a running CJS interpreter or real GI bindings.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const folder = path.resolve(__dirname, '../dist/adaptive-panel@mykesarria');
const nativeNames = ['mainloop', 'ui', 'meta', 'st', 'clutter', 'glib', 'cinnamon', 'gobject'];
const loaded = new Map();
const settings = class {
    bind() {}
    finalize() {}
};
class PopupIconMenuItem {
    connect() { return 1; }
    destroy() {}
    is_destroyed() { return false; }
}
const imports = {
    gettext: {bindtextdomain() {}, dgettext(_domain, text) { return text; }},
    mainloop: {},
    byteArray: {fromString: value => value},
    ui: { main: {}, panel: {}, popupMenu: { PopupIconMenuItem }, settings: { ExtensionSettings: settings } },
    misc: { util: { spawnCommandLine() {} } },
    gi: { Meta: {}, St: { IconType: { SYMBOLIC: 1 } }, Clutter: {}, GLib: { get_home_dir: () => '/home/test', get_user_runtime_dir: () => '/tmp', build_filenamev: p=>p.join('/'), PRIORITY_DEFAULT: 0 }, Gio: { File: { new_for_path: pathname => ({pathname}) }, FileCreateFlags: { REPLACE_DESTINATION: 1 } }, Cinnamon: {}, GObject: {} }
};
function load(name) {
    if (loaded.has(name)) return loaded.get(name);
    let js = fs.readFileSync(path.join(folder, name + '.js'), 'utf8');
    const exp = {}, mod = {exports: exp};
    // Entry point names must remain top-level for Cinnamon's automatic exports.
    const explicit = /^module\.exports(\.[a-zA-Z0-9_$]+)?\s*=/m;
    const symbols = /^(?:'use strict';){0,}(const|var|let|function|class)\s+([a-zA-Z0-9_$]+)/gm;
    if (!explicit.test(js)) for (const match of js.matchAll(symbols)) {
        if (!nativeNames.includes(match[2].toLowerCase()))
            js += `\nexports.${match[2]} = typeof ${match[2]} !== 'undefined' ? ${match[2]} : null;`;
    }
    const context = vm.createContext({imports, global: {logError: m=>{throw new Error(m);}}});
    const factory = vm.runInContext(`(function(require,exports,module,__meta,__dirname,__filename){'use strict';\n${js}\nreturn module.exports;})`, context, {filename: name + '.js'});
    const result = factory(p => {
        assert.ok(['./windowPolicy', './windowRounder', './panelProfiles', './cinnamonAdapter', './diagnosticsWriter', './windowTracker', './updateScheduler', './geometryEngine', './panelOwnership', './strutWorkareaManager', './styleEngine', './panelHeightManager', './panelStateManager', './panelGeometryManager', './panelSyncCoordinator', './nativeInteractionCoordinator', './signalRegistry', './panelRuntimeObserver', './panelContextMenuIntegration', './nativeAutohideBridge', './i18n'].includes(p), 'Unexpected runtime dependency: ' + p);
        return load(p.slice(2));
    }, exp, mod, {uuid: 'adaptive-panel@mykesarria'}, folder, name + '.js');
    loaded.set(name, result);
    return result;
}
const extension = load('extension');
for (const name of ['init','enable','disable']) assert.equal(typeof extension[name], 'function', name);
assert.equal(typeof extension.AdaptivePanel, 'function');
extension.init({uuid: 'adaptive-panel@mykesarria'});
extension.disable(); // initialized, not enabled; should be a safe no-op
assert.equal(typeof load('windowPolicy').isFullyMaximized, 'function');
assert.equal(typeof load('windowRounder').WindowRounder, 'function');
assert.equal(typeof load('panelProfiles').defaultValues, 'function');
assert.equal(typeof load('cinnamonAdapter').getPanels, 'function');
assert.equal(typeof load('diagnosticsWriter').DiagnosticsWriter, 'function');
assert.equal(typeof load('windowTracker').WindowTracker, 'function');
assert.equal(typeof load('updateScheduler').UpdateScheduler, 'function');
assert.equal(typeof load('geometryEngine').desiredPanelGeometry, 'function');
assert.equal(typeof load('panelOwnership').PanelOwnership, 'function');
assert.equal(typeof load('strutWorkareaManager').StrutWorkareaManager, 'function');
assert.equal(typeof load('styleEngine').StyleEngine, 'function');
assert.equal(typeof load('panelHeightManager').PanelHeightManager, 'function');
assert.equal(typeof load('panelStateManager').PanelStateManager, 'function');
assert.equal(typeof load('panelGeometryManager').PanelGeometryManager, 'function');
assert.equal(typeof load('panelSyncCoordinator').PanelSyncCoordinator, 'function');
assert.equal(typeof load('nativeInteractionCoordinator').NativeInteractionCoordinator, 'function');
assert.equal(typeof load('signalRegistry').SignalRegistry, 'function');
assert.equal(typeof load('panelRuntimeObserver').PanelRuntimeObserver, 'function');
assert.equal(typeof load('panelContextMenuIntegration').PanelContextMenuIntegration, 'function');
assert.equal(typeof load('nativeAutohideBridge').NativeAutohideBridge, 'function');
assert.equal(typeof load('i18n')._, 'function');
assert.equal(load('i18n')._('Opacity'), 'Opacity');
console.log('OK Cinnamon-style loader: init/enable/disable and local modules exported; no Node require at runtime');

const nativeModules = new Map();
const nativeImporter = new Proxy({}, {get(_target, name) {
    if (!nativeModules.has(name)) {
        const context = vm.createContext({imports, global: {logError: m=>{throw new Error(m);}}});
        const filename = path.join(folder, name + '.js');
        vm.runInContext(fs.readFileSync(filename, 'utf8'), context, {filename});
        nativeModules.set(name, context);
    }
    return nativeModules.get(name);
}});
imports.ui.extension = {getCurrentExtension:()=>({imports:nativeImporter})};
const nativeExtension = nativeImporter.extension;
nativeExtension.init({uuid: 'adaptive-panel@mykesarria'});
nativeExtension.disable();
assert.equal(typeof nativeExtension.enable, 'function');
assert.equal(typeof nativeImporter.windowRounder.api.WindowRounder, 'function');
assert.equal(nativeImporter.i18n.api._('Opacity'), 'Opacity');
assert.equal(nativeModules.size, loaded.size, 'both loaders reach the same local dependencies');
console.log('OK Cinnamon 6.8 importer: entry points and local var exports load without CommonJS');
