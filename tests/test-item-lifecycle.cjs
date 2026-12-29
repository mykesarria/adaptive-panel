// SPDX-License-Identifier: GPL-3.0-or-later
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const asModule = require('./as-module.cjs');
const root = process.env.AP_EXTENSION_ROOT || path.resolve(__dirname, '../.build');
let nativeWrites = 0;
const styleSources = new Map();
let styleSourceId = 0;
const mainloop = {
    timeout_add: (_delay, callback) => {styleSources.set(++styleSourceId, callback); return styleSourceId;},
    source_remove: id => styleSources.delete(id)
};

class Signals {
    constructor() { this.handlers = new Map(); this.next = 0; }
    connect(name, callback) { const id = ++this.next; this.handlers.set(id, {name, callback}); return id; }
    disconnect(id) { this.handlers.delete(id); }
    emit(name, ...args) { for (const h of [...this.handlers.values()]) if (h.name === name) h.callback(this, ...args); }
}
class Actor extends Signals {
    constructor() {
        super(); this.width = 60; this.height = 68; this.x = 0; this.y = 0; this.translation_x = 0; this.translation_y = 0;
        this.children = []; this.parent = null; this.stage = null; this.finalized = false; this.destroying = false; this.style = null; this.writes = 0;
    }
    // Clutter.Actor has is_finalized(), but no is_destroyed().
    is_finalized() { return this.finalized; }
    get_stage() { return this.parent ? this.parent.get_stage() : this.stage; }
    get_parent() { return this.parent; }
    get allocation() { return {x1:this.x, y1:this.y, x2:this.x + this.width, y2:this.y + this.height}; }
    get_style_class_name() { return 'grouped-window-list-item-box'; }
    has_style_pseudo_class() { return false; }
    get_style() { return this.style; }
    mutating(allowDetached = false) {
        nativeWrites++;
        let safeCleanup = false;
        for (let actor = this; actor; actor = actor.parent) {
            safeCleanup ||= !!actor.safeCleanup;
            assert.equal(actor.destroying || !!actor._delegate?.groupState?.willUnmount, false, 'extension mutated a closing native group');
        }
        if (!allowDetached && !safeCleanup) assert.ok(this.get_stage(), 'extension mutated an unmapped group');
        this.writes++;
    }
    set_style(style) { this.mutating(); this.style = style; this.emit('notify::style'); }
    set_content(content) { this.mutating(true); this.content = content; }
    get_content() { return this.content || null; }
    insert_child_at_index(child, index) { this.mutating(); child.parent = this; this.children.splice(index, 0, child); }
    add_child(child) { this.insert_child_at_index(child, this.children.length); }
    get_child() { return this.children[0] || null; }
    set_size(width, height) { this.width = width; this.height = height; }
    set_position(x, y) { this.x = x; this.y = y; }
    set_clip() {}
    allocate() { this.mutating(); }
    get_transition() { return null; }
    ease(properties) { this.mutating(); Object.assign(this, properties); }
    destroy() {
        this.mutating(); this.emit('destroy');
        if (this.parent) this.parent.children.splice(this.parent.children.indexOf(this), 1);
        this.parent = null; this.finalized = true; this.handlers.clear();
    }
}
class Canvas extends Signals {
    constructor() { super(); this.width = 0; this.height = 0; }
    set_size(width, height) { this.width = width; this.height = height; }
    invalidate() {}
}
const imports = {mainloop, gi:{St:{Widget:Actor}, Gtk:{}, Clutter:{Canvas, ActorBox:class {}, Color:{from_string:()=>[true, {red:80, green:120, blue:180}]}}}, ui:{panel:{PanelLoc:{top:0, bottom:1, left:2, right:3}}}};
function load(name) {
    const module = {exports:{}};
    vm.runInNewContext(asModule(fs.readFileSync(path.join(root, name + '.js'), 'utf8')), {
        imports, global:{ui_scale:1}, module,
        require:name=>name === './cinnamonAdapter' ? {
            setActorHiddenFromPick:()=>true, actorAllocationSignal:'allocation-changed',
            getActorHeight:actor=>actor.height,
            allocateActor:(actor,box,flags)=>actor.allocate(box,flags)
        } : {}
    }, {filename:name + '.js'});
    return module.exports;
}
const {StyleEngine} = load('styleEngine');
const prefs = {...load('panelProfiles').defaultValues(), windowIndicatorsEnabled:true, windowIndicatorBackgroundRadius:18, appIconHoverAnimationEnabled:true};

for (const closing of ['willUnmount', 'detached', 'destroy-signal']) {
    const engine = new StyleEngine({metrics:{}, onWindowItemsChanged(){}, onError:message=>assert.fail(message)});
    const item = new Actor(); item.stage = {};
    const box = new Actor(), icon = new Actor();
    item.add_child(box); box.add_child(icon);
    item._delegate = {iconBox:box, groupState:{metaWindows:[{}], willUnmount:false}};
    const record = engine._createWindowIndicatorRecord(item, '1', prefs, 'bottom');
    engine._layoutWindowIndicator(record);
    assert.ok(record.markers.length);
    const drawing = engine._itemBackgrounds.get(item);
    assert.ok(drawing?.background);
    item.emit('enter-event');
    const enter = [...item.handlers.values()].find(h=>h.name === 'enter-event').callback;
    const leave = [...item.handlers.values()].find(h=>h.name === 'leave-event').callback;
    const allocate = [...item.handlers.values()].find(h=>h.name === 'allocate').callback;
    const notifyStyle = [...item.handlers.values()].find(h=>h.name === 'notify::style').callback;
    item.set_style('padding-left: 3px;');
    const deferredStyle = styleSources.get(record.styleSourceId);
    assert.equal(typeof deferredStyle, 'function');
    const children = [...item.children], writes = nativeWrites;

    if (closing === 'willUnmount') item._delegate.groupState.willUnmount = true;
    if (closing === 'detached') item.stage = null;
    if (closing === 'destroy-signal') {
        item.destroying = true;
        item.emit('destroy');
        assert.equal(engine._windowIndicators.has(item), false);
        assert.equal(engine._itemBackgrounds.has(item), false);
        assert.equal(styleSources.size, 0, 'destroy cancels the queued repair before native children disappear');
    }
    item._delegate.groupState.metaWindows = [];
    // Native unmapping may deliver leave after the group starts closing, or a queued callback after destroy.
    enter(item); leave(item); allocate(item, {}, 0); notifyStyle(item);
    styleSources.delete(record.styleSourceId); deferredStyle();
    if (closing !== 'destroy-signal') {
        engine._layoutWindowIndicator(record);
        engine._animateWindowIcons(record, false);
        engine._followItemBackground(drawing);
    }
    assert.equal(nativeWrites, writes, 'closing callbacks attempted native writes');
    if (closing === 'detached') {
        // A cached workspace group remains reusable. The scheduled restoration runs after unmapping.
        item.safeCleanup = true;
        engine._restoreWindowIndicator(record);
        assert.equal(box.translation_x, 0);
        assert.equal(box.translation_y, 0, 'cached workspace icons must clear the extension hover displacement');
        assert.equal(item.style, 'padding-left: 3px;', 'cached groups retain their latest native CSS baseline');
        assert.deepEqual(item.children, [box], 'detach cleanup removes only extension-owned children');
        item.safeCleanup = false; item.stage = {}; item._delegate.groupState.metaWindows = [{}];
        const reused = engine._createWindowIndicatorRecord(item, '1', prefs, 'bottom');
        engine._layoutWindowIndicator(reused);
        assert.equal(box.translation_y, 0, 'reattaching must be centered before any new hover event');
        assert.equal(item.children.length, children.length, 'reattaching a cached group must not duplicate backgrounds or markers');
        assert.equal(reused.originalStyle, 'padding-left: 3px;');
        engine._restoreWindowIndicators('1');
        assert.equal(engine._animationResets.size, 0);
    } else {
        if (closing === 'willUnmount') engine._restoreWindowIndicators('1');
        assert.equal(nativeWrites, writes);
        assert.deepEqual(item.children, children, 'native teardown owns child removal');
        assert.ok(children.every(child=>!child.finalized), 'extension must not destroy children during native disposal');
        if (closing === 'willUnmount') assert.equal(engine._animationResets.size, 0, 'restoration must not retain a pending animation reset');
    }
    assert.equal(engine._windowIndicators.has(item), false);
    assert.equal(engine._itemBackgrounds.has(item), false);
    assert.equal(styleSources.size, 0, 'native teardown leaves no queued style repairs');
    notifyStyle(item); deferredStyle();
    assert.equal(styleSources.size, 0, 'retired callbacks cannot enqueue repairs');
}
{
    const engine = new StyleEngine({metrics:{}, onWindowItemsChanged(){}, onError:message=>assert.fail(message)});
    const item = new Actor(); item.stage = {};
    const box = new Actor(); item.add_child(box);
    item._delegate = {iconBox:box, groupState:{metaWindows:[{}], willUnmount:false}};
    const record = engine._createWindowIndicatorRecord(item, '1', prefs, 'bottom');
    engine._layoutWindowIndicator(record); item.emit('enter-event');
    assert.equal(box.translation_y, -20);
    box.ease = properties => { box.mutating(); if (!properties.duration) Object.assign(box, properties); };
    item.emit('leave-event'); // The native return animation is still running when the workspace detaches.
    item.stage = null; item.safeCleanup = true;
    engine._restoreWindowIndicator(record);
    assert.equal(box.translation_y, 0, 'detach cancels an unfinished return animation as well as an active hover');
}
{
    const engine = new StyleEngine({metrics:{}, onWindowItemsChanged(){}, onError:message=>assert.fail(message)});
    const item = new Actor(); item.stage = {};
    const box = new Actor(); item.add_child(box);
    item._delegate = {iconBox:box, groupState:{metaWindows:[{}], willUnmount:false}};
    box.translation_x = 7; box.translation_y = 11;
    const record = engine._createWindowIndicatorRecord(item, '1', {...prefs, appIconHoverAnimationEnabled:false}, 'bottom');
    engine._layoutWindowIndicator(record);
    item.stage = null; item.safeCleanup = true;
    engine._restoreWindowIndicator(record);
    assert.equal(box.translation_x, 7);
    assert.equal(box.translation_y, 11, 'detached cleanup must preserve translations the extension never animated');
}
console.log('OK item lifecycle: closing/destroyed groups leave native children untouched; detached cached groups restore and reattach without duplicate decorations');
