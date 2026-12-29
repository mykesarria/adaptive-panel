// SPDX-License-Identifier: GPL-3.0-or-later
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const asModule = require('./as-module.cjs');
const root = process.env.AP_EXTENSION_ROOT || path.resolve(__dirname, '../.build');

class Signals {
    constructor() { this.handlers = new Map(); this.next = 0; }
    connect(name, callback) { const id = ++this.next; this.handlers.set(id, {name, callback}); return id; }
    disconnect(id) { this.handlers.delete(id); }
    emit(name) { for (const handler of [...this.handlers.values()]) if (handler.name === name) handler.callback(this); }
}
class Actor extends Signals {
    constructor(styleClass = '') {
        super(); this.styleClass = styleClass; this.children = []; this.parent = null;
        this.destroyed = false; this.width = 8; this.height = 40; this.style = null; this.content = null; this.hover = false;
    }
    is_finalized() { return false; } // A retained CJS wrapper survives native actor destruction.
    get_stage() { return this.destroyed ? null : this.parent?.get_stage() || this.stage || null; }
    get_children() { assert.ok(!this.destroyed); return this.children; }
    get_style_class_name() { assert.ok(!this.destroyed); return this.styleClass; }
    get_style() { assert.ok(!this.destroyed); return this.style; }
    set_style(style) { assert.ok(!this.destroyed); this.style = style; }
    get_content() { assert.ok(!this.destroyed); return this.content; }
    set_content(content) { assert.ok(!this.destroyed); this.content = content; }
    connect(name, callback) { assert.ok(!this.destroyed, 'callback connected to a destroyed native strip'); return super.connect(name, callback); }
    add_child(child) { child.parent = this; this.children.push(child); }
    destroy() {
        this.emit('destroy');
        this.parent.children.splice(this.parent.children.indexOf(this), 1);
        this.parent = null; this.destroyed = true; this.handlers.clear();
    }
}
class Canvas extends Signals {
    set_size(width, height) { this.width = width; this.height = height; }
    invalidate() { this.invalidations = (this.invalidations || 0) + 1; }
}
const imports = {gi:{St:{}, Gtk:{}, Clutter:{Canvas, Color:{from_string:()=>[true, {red:255, green:255, blue:255}]}}}, ui:{panel:{PanelLoc:{top:0, bottom:1, left:2, right:3}}}};
function load(name) {
    const module = {exports:{}};
    vm.runInNewContext(asModule(fs.readFileSync(path.join(root, name + '.js'), 'utf8')), {
        imports, global:{ui_scale:1}, module, require:()=>({actorAllocationSignal:'allocation-changed'})
    }, {filename:name + '.js'});
    return module.exports;
}
const {StyleEngine} = load('styleEngine');
for (const roundedCornersEnabled of [false, true]) {
    const errors = [], engine = new StyleEngine({metrics:{}, onError:message=>errors.push(message)});
    const rootActor = new Actor(), outer = new Actor('applet-cornerbar-box'); rootActor.stage = {};
    outer._applet = {_uuid:'cornerbar@cinnamon.org'}; rootActor.add_child(outer);
    const panel = {actor:rootActor}, state = {actor:rootActor, panelId:'1', edgeActorStyles:new Map()};
    const prefs = {...load('panelProfiles').defaultValues(), roundedCornersEnabled, cornerRadius:20};
    const strip = new Actor('applet-cornerbar'); outer.add_child(strip);
    engine._syncPanelAppletStyles(panel, state, prefs);
    const retiredCanvas = strip.content;
    // Native Corner Bar replaces its strip on panel height/orientation changes.
    strip.destroy();
    const replacement = new Actor('applet-cornerbar'); replacement.content = {native:true}; replacement.style = 'padding: 2px;';
    const nativeContent = replacement.content; outer.add_child(replacement);
    outer.hover = true;
    assert.doesNotThrow(()=>outer.emit('notify::hover'));
    assert.deepEqual(errors, [], 'late hover must not style a destroyed strip');
    if (retiredCanvas) assert.equal(retiredCanvas.handlers.size, 0);
    engine._syncPanelAppletStyles(panel, state, prefs);
    assert.equal(engine._panelAppletHovers.get(outer).target, replacement);
    assert.equal(engine._panelAppletHovers.get(outer).hovered, true);
    if (roundedCornersEnabled) assert.ok(replacement.content instanceof Canvas);
    else assert.ok(replacement.style.includes('1.000'), 'replacement receives the current hover');
    engine._restorePanelAppletStyles('1');
    assert.equal(replacement.style, 'padding: 2px;');
    assert.equal(replacement.content, nativeContent);
    assert.equal(engine._panelAppletHovers.size, 0);
    assert.deepEqual(errors, []);
}
for (const roundedCornersEnabled of [false, true]) for (const edit of ['append', 'replace', 'clear']) {
    const errors = [], engine = new StyleEngine({metrics:{}, onError:message=>errors.push(message)});
    const rootActor = new Actor(), outer = new Actor('applet-cornerbar-box'), strip = new Actor('applet-cornerbar');
    rootActor.stage = {}; outer._applet = {_uuid:'cornerbar@cinnamon.org'};
    const original = "/* native $& $$ $' $` */ padding: 4px;";
    const external = "/* external $& $$ $' $` */ margin: 7px;";
    outer.style = original; strip.style = original;
    rootActor.add_child(outer); outer.add_child(strip);
    const panel = {actor:rootActor}, state = {actor:rootActor, panelId:'1', edgeActorStyles:new Map()};
    const prefs = {...load('panelProfiles').defaultValues(), roundedCornersEnabled, cornerRadius:20};
    engine._syncPanelAppletStyles(panel, state, prefs);
    const expected = edit === 'clear' ? null : edit === 'replace' ? external : original + '\n' + external;
    for (const actor of [outer, strip])
        actor.set_style(edit === 'clear' ? null : edit === 'replace' ? external : actor.style + '\n' + external);
    // Another extension's edit must survive both immediate hover and the next panel sync.
    outer.hover = true; outer.emit('notify::hover');
    const styled = [outer.style, strip.style];
    for (const actor of [outer, strip]) {
        if (expected) assert.ok(actor.style.startsWith(expected), `${edit}: preserve external native CSS during hover`);
        else assert.equal(actor.style.includes(original), false, 'cleared native CSS must not return');
    }
    for (let pass = 0; pass < 5; pass++) {
        engine._syncPanelAppletStyles(panel, state, prefs);
        outer.emit('notify::hover');
        assert.deepEqual([outer.style, strip.style], styled, 'unchanged resync/hover must not accumulate generated CSS');
    }
    engine._restorePanelAppletStyles('1');
    assert.equal(outer.style, expected, `${edit}: restore the current outer native style literally`);
    assert.equal(strip.style, expected, `${edit}: restore the current strip native style literally`);
    assert.deepEqual(errors, []);
}
for (const kind of ['cornerbar', 'applet']) for (const transfer of ['unmanaged', 'source-first', 'destination-first', 'detached', 'destroyed']) {
    const errors = [], engine = new StyleEngine({metrics:{}, onError:message=>errors.push(message)});
    const source = new Actor(), destination = new Actor(), outer = new Actor(kind === 'cornerbar' ? 'applet-cornerbar-box' : 'applet-box');
    source.stage = {}; destination.stage = {}; outer._applet = {_uuid:kind === 'cornerbar' ? 'cornerbar@cinnamon.org' : 'ordinary@test'};
    outer.style = 'padding: 3px;'; source.add_child(outer);
    const targets = [outer];
    if (kind === 'cornerbar') {
        const strip = new Actor('applet-cornerbar'); strip.style = 'margin: 2px;'; outer.add_child(strip); targets.push(strip);
    }
    const panel = {actor:source}, state = {actor:source, panelId:'1', edgeActorStyles:new Map()};
    const nextPanel = {actor:destination}, nextState = {actor:destination, panelId:'2', edgeActorStyles:new Map()};
    const prefs = {...load('panelProfiles').defaultValues(), roundedCornersEnabled:true, cornerRadius:20, panelItemBackgroundRadius:12};
    engine._syncPanelAppletStyles(panel, state, prefs);
    const originals = targets.map(actor=>actor.style);
    const native = targets.map(actor=>engine._panelAppletStyles.get(actor).originalStyle);
    const external = "\n/* external $& $$ $' $` */ margin-left: 7px;";
    for (const actor of targets) actor.style += external;
    source.children = [];
    outer.parent = null;
    if (transfer === 'destroyed') {
        // Emulate native destroy notification before the wrappers finalize.
        for (const actor of targets) actor.emit('destroy');
        for (const actor of targets) {
            actor.destroyed = true;
            actor.get_style = ()=>assert.fail('destroyed applet style must not be read');
            actor.set_style = ()=>assert.fail('destroyed applet style must not be written');
        }
        assert.equal(engine._panelAppletStyles.size, 0);
        assert.equal(engine._panelAppletHovers.size, 0);
    } else if (transfer !== 'detached') destination.add_child(outer);
    if (transfer === 'destination-first') engine._syncPanelAppletStyles(nextPanel, nextState, {...prefs, panelItemBackgroundRadius:8});
    engine._syncPanelAppletStyles(panel, state, prefs);
    if (transfer === 'source-first' || transfer === 'detached') {
        for (let i = 0; i < targets.length; i++) assert.equal(targets[i].style, native[i] + external, `${kind}/${transfer}: removed applet restores native CSS before record retirement`);
        if (transfer === 'detached') {
            // A cached native actor may change CSS while detached and later be reused.
            for (const actor of targets) actor.style += '\npadding-bottom: 9px;';
            destination.add_child(outer);
        }
        engine._syncPanelAppletStyles(nextPanel, nextState, {...prefs, panelItemBackgroundRadius:8});
    }
    if (transfer === 'source-first' || transfer === 'destination-first' || transfer === 'detached') {
        const applied = targets.map(actor=>actor.style);
        engine._syncPanelAppletStyles(panel, state, prefs);
        assert.deepEqual(targets.map(actor=>actor.style), applied, 'old panel must not alter the destination panel overrides');
        assert.ok(targets.every(actor=>engine._panelAppletStyles.get(actor).panelId === '2'));
        engine._restorePanelAppletStyles('2');
    }
    if (transfer !== 'destroyed') for (let i = 0; i < targets.length; i++)
        assert.equal(targets[i].style, native[i] + external + (transfer === 'detached' ? '\npadding-bottom: 9px;' : ''), `${kind}/${transfer}: final restoration keeps external native edits`);
    engine._restorePanelAppletStyles('1');
    assert.equal(engine._panelAppletStyles.size, 0); assert.equal(engine._panelAppletHovers.size, 0);
    if (transfer !== 'destroyed') for (const actor of targets) assert.equal(actor.handlers.size, 0, 'retired applet records release their signal connections');
    assert.deepEqual(errors, []);
}
for (const kind of ['cornerbar', 'applet']) {
    const errors = [], engine = new StyleEngine({metrics:{}, onError:message=>errors.push(message)});
    const rootActor = new Actor(), outer = new Actor(kind === 'cornerbar' ? 'applet-cornerbar-box' : 'applet-box');
    rootActor.stage = {}; outer._applet = {_uuid:kind === 'cornerbar' ? 'cornerbar@cinnamon.org' : 'ordinary@test'};
    outer.style = 'padding: 3px;'; rootActor.add_child(outer);
    const targets = [outer];
    if (kind === 'cornerbar') {
        const strip = new Actor('applet-cornerbar'); strip.style = 'margin: 2px;'; outer.add_child(strip); targets.push(strip);
    }
    const panel = {actor:rootActor}, state = {actor:rootActor, panelId:'1', edgeActorStyles:new Map()};
    const prefs = {...load('panelProfiles').defaultValues(), roundedCornersEnabled:true, cornerRadius:20, panelItemBackgroundRadius:12};
    const native = targets.map(actor=>actor.style);
    engine._syncPanelAppletStyles(panel, state, prefs);
    const applied = targets.map(actor=>actor.style);
    const lateDestroy = targets.map(actor=>actor.handlers.get(engine._panelAppletStyles.get(actor).destroySignal).callback);
    // A native topology rebuild can reuse actors whose styles must not be touched during forget.
    engine._forgetPanelAppletStyles('1');
    assert.deepEqual(targets.map(actor=>actor.style), applied, 'forget must leave native actors untouched');
    assert.equal(engine._panelAppletStyles.size, 0); assert.equal(engine._panelAppletHovers.size, 0);
    assert.ok(targets.every(actor=>actor.handlers.size === 0), 'forget disconnects all owned listeners');
    engine._syncPanelAppletStyles(panel, state, prefs);
    assert.deepEqual(targets.map(actor=>engine._panelAppletStyles.get(actor).originalStyle), native, `${kind}: topology reuse retains the native CSS baseline`);
    assert.deepEqual(targets.map(actor=>actor.style), applied, 'rebind must not accumulate generated CSS');
    for (const callback of lateDestroy) callback();
    assert.ok(targets.every(actor=>engine._panelAppletStyles.has(actor)), 'retired destroy callbacks cannot remove rebound records');
    engine._restorePanelAppletStyles('1');
    assert.deepEqual(targets.map(actor=>actor.style), native, 'disable after topology reuse restores only native CSS');
    assert.ok(targets.every(actor=>actor.handlers.size === 0));
    assert.deepEqual(errors, []);
}
console.log('OK Corner Bar lifecycle: late hover ignores destroyed strips; replacement restores native CSS/content');
