// SPDX-License-Identifier: GPL-3.0-or-later
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const asModule = require('./as-module.cjs');
const project = path.join(__dirname, '..');

function load(name, globals = {}) {
    const filename = name === 'styleEngine' && process.env.AP_PHASE4_STYLE_SOURCE || path.join(project, 'src', name + '.ts');
    const module = {exports: {}};
    const code = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {compilerOptions: {target: ts.ScriptTarget.ES2020}}).outputText;
    vm.runInNewContext(asModule(code), {module, ...globals}, {filename});
    return module.exports;
}

function stylesFor(enabled, radius, painted, originalStyle = null, hover = false) {
    const {StyleEngine} = load('styleEngine', {
        imports: {mainloop: {}, ui: {panel: {}}, gi: {Clutter: {}, St: {}, Gtk: {}}},
        global: {ui_scale: 1}, require: () => ({})
    });
    const engine = new StyleEngine({metrics: {}, onError: message => assert.fail(message)});
    engine._paintItemBackground = () => painted;
    engine._removeItemBackground = () => {};
    const prefs = {...load('panelProfiles').defaultValues(), windowIndicatorsEnabled: enabled,
        windowIndicatorBackgroundRadius: radius, appIconHoverAnimationEnabled: true,
        appIconHoverHighlightEnabled: hover};
    const actor = {style: originalStyle, get_style() {return this.style;}, set_style(style) {this.style = style;}};
    const record = {actor, prefs, panelId: '1', hovered: hover, originalStyle, appliedStyle: null};
    if (enabled || hover) engine._styleWindowItem(record, {red: 80, green: 120, blue: 180}, 0);
    else engine._styleNativeWindowRadius(record);
    return actor.style;
}

function value(css, property) {
    let result;
    for (const match of String(css).matchAll(new RegExp('(?:^|;)\\s*' + property + '\\s*:\\s*([^;]*)', 'g'))) result = match[1].trim();
    return result;
}

if (require.main === module) {
    const nativeStyle = 'border-color: rgb(20, 80, 160); border-image: url(native-marker.svg) 6; box-shadow: inset 0 -2px rgb(20,80,160); background-image: url(native-running.svg);';
    const selected = process.env.AP_PHASE4_CASE;
    if (!selected || selected === 'custom') for (const radius of [0, 18]) for (const painted of [false, true]) {
        const css = stylesFor(true, radius, painted, nativeStyle);
        assert.equal(value(css, 'border-color'), 'transparent');
        assert.equal(value(css, 'border-image'), 'none', 'custom markers suppress a theme border-image as well as a coloured border');
        assert.equal(value(css, 'background-image'), 'none');
        assert.equal(value(css, 'box-shadow'), 'none');
    }
    if (!selected || selected === 'native') for (const radius of [0, 18]) for (const painted of [false, true]) for (const hover of [false, true]) {
        const css = stylesFor(false, radius, painted, nativeStyle, hover);
        assert.equal(value(css, 'border-color'), 'rgb(20, 80, 160)', 'independent rounding/hover preserves native coloured indicators');
        assert.equal(value(css, 'border-image'), 'url(native-marker.svg) 6', 'independent rounding/hover preserves native image indicators');
        assert.equal(value(css, 'background-image'), 'url(native-running.svg)', 'a theme image may include its running indicator');
        assert.equal(value(css, 'box-shadow'), 'inset 0 -2px rgb(20,80,160)', 'native shadow indicators remain enabled');
    }
    console.log('OK indicator theme ownership: custom markers suppress native borders/images/shadows; independent radius/hover retains native indicators');
}

module.exports = {stylesFor};
