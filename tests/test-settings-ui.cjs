// SPDX-License-Identifier: GPL-3.0-or-later
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const ts = require('typescript');
const asModule = require('./as-module.cjs');

const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'resources/settingsPage.py'), 'utf8');
const compat = fs.readFileSync(path.join(root, 'resources/xappSettingsCompat.py'), 'utf8');
const schema = JSON.parse(fs.readFileSync(path.join(root, 'resources/settings-schema.json'), 'utf8'));

const policyModule = {exports: {}};
vm.runInNewContext(asModule(ts.transpileModule(fs.readFileSync(path.join(root, 'src/panelSyncCoordinator.ts'), 'utf8'), {
    compilerOptions: {target: ts.ScriptTarget.ES2020}
}).outputText), {module: policyModule, imports:{ui:{}}, require: () => ({})});
const policy = new policyModule.exports.PanelSyncCoordinator({isOverviewActive: () => false});
for (const window of [{maximized: true, fullscreen: false}, {maximized: false, fullscreen: true}]) {
    const result = policy._resolveAdaptivePanel(window, {edgeOffsetEnabled: true, adaptiveAttachEnabled: true, adaptiveFullPanelEnabled: false});
    assert.equal(result.mode, 'edge-only', 'attachment applies to maximized and fullscreen windows');
}
for (const text of [schema.layout['adaptive-panel-section'].title, schema['adaptive-attach-enabled'].tooltip]) {
    assert.match(text, /maximized/i);
    assert.match(text, /fullscreen/i, 'adaptive geometry wording must cover both conditions implemented by the policy');
}

const expectedVisibility = {
    'app-icon-hover-color': ['app-icon-hover-color-source', ['custom']],
    'width-percent': ['width-mode', ['percent']],
    'width-pixels': ['width-mode', ['fixed']],
    'content-padding': ['width-mode', ['content']],
    'alignment': ['width-mode', ['percent', 'fixed', 'content']],
    'side-margin': ['width-mode', ['percent', 'fixed', 'content', 'full']],
    'window-indicator-focused-color': ['window-indicator-focused-color-source', ['custom']],
    'window-indicator-open-color': ['window-indicator-open-color-source', ['custom']],
};

for (const [key, [sourceKey, values]] of Object.entries(expectedVisibility)) {
    assert.ok(schema[key], `missing settings key ${key}`);
    const pattern = new RegExp(`"${key}"\\s*:\\s*\\(\\s*"${sourceKey}"\\s*,\\s*\\{([^}]*)\\}`);
    const match = source.match(pattern);
    assert.ok(match, `missing contextual visibility rule for ${key}`);
    for (const value of values)
        assert.ok(match[1].includes(`"${value}"`), `${key} missing value ${value}`);
}

assert.ok(source.includes('self._contextual_widgets[key] = widget'), 'contextual UI must retain canonical widgets until the final GTK hierarchy exists');
assert.ok(source.includes('XAppSettingsCompat.set_row_visible(widget, value in allowed)'), 'contextual visibility must delegate to XAppSettingsCompat');
assert.ok(source.includes('XAppSettingsCompat.set_row_visible('), 'vertical/contextual row visibility must use the XApp compatibility boundary');
assert.ok(source.includes('Path(__file__).with_name("xappSettingsCompat.py")'), 'custom settings page must load the sibling compatibility module explicitly');
assert.ok(source.includes('importlib.util.spec_from_file_location'), 'custom settings page must not depend on the xlet directory being present in sys.path');
assert.ok(!source.includes('Gtk.ListBoxRow'), 'settingsPage.py must not know the XApp SettingsSection row hierarchy');
assert.ok(!source.includes('Gtk.ListBox)'), 'settingsPage.py must not know the XApp SettingsSection list hierarchy');
assert.ok(!source.includes('row_group'), 'settingsPage.py must not expose XApp wrapper implementation details');
assert.ok(!source.includes('notice.set_no_show_all(True)'), 'vertical notice must not fight Cinnamon show_all');
assert.ok(source.includes('GLib.idle_add(self._refresh_post_show_visibility_idle)'), 'contextual filtering must be reapplied after Cinnamon show_all');
assert.ok(source.includes('return GLib.SOURCE_REMOVE'), 'post-show visibility refresh must be one-shot');
assert.ok(source.includes('I18N_DOMAIN = "adaptive-panel@mykesarria"'), 'custom settings page must use the public UUID as gettext domain');
assert.ok(source.includes('gettext.translation('), 'custom settings page must load gettext catalogs');
assert.ok(source.includes('_translate_schema_display_strings'), 'custom settings page must translate its local schema copy');
assert.ok(source.includes('self._bridge.subscribe(self._refresh_profile_context)'), 'profile changes must refresh contextual UI');
assert.ok(source.includes('position in ("left", "right")'), 'vertical compatibility notice must follow selected panel orientation');
assert.ok(source.includes('Vertical panel: some Cinnamon applets may not provide a vertical layout.'), 'vertical compatibility notice missing');
assert.ok(source.includes('Adaptive Panel does not modify the internal layout or applet menus.'), 'applet ownership boundary must be explicit');
assert.ok(source.includes('Each panel keeps its own profile.'), 'per-panel profile wording must stay unambiguous');
assert.ok(!source.includes('profile["lastMonitor"] = panel["monitor"]'), 'settings UI must not overwrite Cinnamon logical monitor metadata with raw Xinerama indices');
assert.ok(source.includes('monitor = profile.get("lastMonitor")'), 'panel labels must prefer runtime-authored logical monitor metadata');

assert.ok(schema['process-manager-shortcut-enabled'], 'global process-manager shortcut switch missing');
assert.equal(schema['process-manager-shortcut-enabled'].type, 'switch');
assert.equal(schema['process-manager-shortcut-enabled'].default, true, '2.24 behavior must remain enabled by default');
assert.ok(schema.layout['behavior-page'].sections.includes('panel-menu-section'), 'Behavior page must expose the global panel-menu section');
assert.deepEqual(schema.layout['panel-menu-section'].keys, ['process-manager-shortcut-enabled']);
assert.ok(source.includes('Panel menu (global)'), 'Behavior UI must clarify that panel-menu shortcuts are global');
assert.ok(!source.match(/"process-manager-shortcut-enabled"\s*:\s*"/), 'global panel-menu shortcut must not enter per-panel _PROFILE_FIELDS');

const indicatorSections = {
    'window-indicators-section': ['window-indicators-enabled'],
    'window-indicator-focused-section': [
        'window-indicator-style','window-indicator-focused-color-source','window-indicator-focused-color',
        'window-indicator-focused-opacity','window-indicator-focused-background-opacity'
    ],
    'window-indicator-open-section': [
        'window-indicator-open-style','window-indicator-open-color-source','window-indicator-open-color',
        'window-indicator-open-opacity','window-indicator-open-background-opacity'
    ],
    'window-indicator-geometry-section': ['window-indicator-size','window-indicator-length',
        'window-indicator-position','window-indicator-offset'],
};
const indicatorKeys = Object.values(indicatorSections).flat();
assert.equal(schema['window-indicators-enabled'].default, false, 'system indicators must remain the default');
for (const [section, keys] of Object.entries(indicatorSections)) {
    assert.deepEqual(schema.layout[section].keys, keys, `${section} must expose only its related controls`);
    assert.ok(schema.layout['style-page'].sections.includes(section), `${section} must be on the per-panel Style page`);
}
for (const section of Object.keys(indicatorSections).slice(1))
    assert.equal(schema.layout[section].dependency, 'window-indicators-enabled', `${section} must follow the master switch`);
for (const key of indicatorKeys.slice(1))
    assert.equal(schema[key].dependency, 'window-indicators-enabled', `${key} must stay hidden until customization is enabled`);
for (const key of indicatorKeys)
    assert.match(source, new RegExp(`"${key}"\\s*:\\s*"`), `${key} must persist in the selected panel profile`);

const appIconHoverKeys = ['app-icon-hover-animation-enabled','app-icon-hover-animation-type','app-icon-hover-animation-travel','app-icon-hover-animation-background-enabled'];
assert.ok(schema.layout['style-page'].sections.includes('app-icon-hover-section'), 'hover effects must have an independent Style section');
assert.deepEqual(schema.layout['app-icon-hover-section'].keys, appIconHoverKeys);
for (const key of appIconHoverKeys.slice(1))
    assert.equal(schema[key].dependency, 'app-icon-hover-animation-enabled', `${key} must depend only on hover animation`);
for (const key of appIconHoverKeys)
    assert.match(source, new RegExp(`"${key}"\\s*:\\s*"`), `${key} must persist independently in the panel profile`);

const desktopAppletKeys = ['desktop-applet-color','desktop-applet-opacity',
    'desktop-applet-hover-enabled','desktop-applet-hover-color','desktop-applet-hover-opacity'];
assert.equal(schema['app-icon-hover-color-source'].dependency, 'app-icon-hover-highlight-enabled');
assert.deepEqual(schema.layout['app-hover-highlight-section'].keys, [
    'app-icon-hover-highlight-enabled', 'app-icon-hover-color-source',
    'app-icon-hover-color', 'app-icon-hover-opacity'
]);
assert.ok(schema.layout['style-page'].sections.includes('desktop-applet-section'));
assert.deepEqual(schema.layout['desktop-applet-section'].keys, desktopAppletKeys);
for (const key of desktopAppletKeys)
    assert.match(source, new RegExp(`"${key}"\\s*:\\s*"`), `${key} must persist in the selected panel profile`);

for (const token of ['class XAppSettingsCompat', 'Gtk.ListBoxRow', 'Gtk.ListBox', 'wrapper = list_box.get_parent()', 'target.set_visible(bool(visible))'])
    assert.ok(compat.includes(token), `XApp compatibility boundary missing: ${token}`);
assert.ok(compat.includes('return widget'), 'XApp compatibility boundary must have a conservative fallback');
assert.ok(compat.includes('return row'), 'XApp compatibility boundary must fall back to the row if the wrapper changes');

// UI-only UX: no new persistent setting is required for mode-aware visibility.
for (const key of Object.keys(expectedVisibility).filter(key => key.startsWith('width-') || key === 'alignment' || key === 'side-margin'))
    assert.ok(schema.layout['width-section'].keys.includes(key), `${key} must remain in the canonical width section`);

console.log('OK settings UX: width and indicator color controls are contextual without changing persisted profile semantics');
console.log('OK settings UX: XApp SettingsSection hierarchy is isolated behind xappSettingsCompat.py');
console.log('OK settings UX: vertical panels expose the native applet-compatibility boundary');

assert.deepEqual(schema.layout['item-backgrounds-section'].keys,['window-indicator-background-radius','panel-item-background-radius']);
for(const key of schema.layout['item-backgrounds-section'].keys){
    assert.equal(schema[key].dependency,undefined,'background rounding is independent of indicators');
    assert.equal(schema[key].max,64);
    assert.match(source,new RegExp('"'+key+'"\\s*:\\s*"'),'radius persists per panel');
}
