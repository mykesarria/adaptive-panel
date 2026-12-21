// SPDX-License-Identifier: GPL-3.0-or-later
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = process.env.AP_EXTENSION_ROOT || path.resolve(__dirname, '../.build');

class Signals {
    constructor() { this.handlers = new Map(); this.nextId = 0; this.finalized = false; this.nativeCalls = 0; }
    is_finalized() { return this.finalized; }
    connect(signal, callback) { this.nativeCalls++; assert.equal(this.finalized, false); const id = ++this.nextId; this.handlers.set(id, {signal, callback}); return id; }
    disconnect(id) { this.nativeCalls++; assert.equal(this.finalized, false); this.handlers.delete(id); }
    emit(signal) { for (const h of [...this.handlers.values()]) if (h.signal === signal) h.callback(this); }
}
class Window extends Signals {
    constructor() { super(); this.monitor = 1; this.minimized = false; this.fullscreen = false; this.maximized_horizontally = false; this.maximized_vertically = false; this.closing = false; }
    get_monitor() { this.nativeCalls++; assert.equal(this.closing, false, 'closing window monitor must come from cache'); return this.monitor; }
    get_window_type() { assert.equal(this.closing, false); return 0; }
    get_frame_rect() { assert.equal(this.closing, false); return {x:100,y:100,width:800,height:600}; }
    get_buffer_rect() { return this.get_frame_rect(); }
    get_wm_class() { return 'blueman-manager'; }
    showing_on_its_workspace() { return true; }
    located_on_workspace() { return true; }
}
class Actor extends Signals {
    constructor(win) { super(); this.meta_window = win; this.visible = true; this.effects = new Map(); }
    is_destroyed() { this.nativeCalls++; assert.equal(this.finalized, false); return false; }
    get_meta_window() { this.nativeCalls++; assert.equal(this.finalized, false); return this.meta_window; }
    get_effect(name) { return this.effects.get(name); }
    add_effect_with_name(name, effect) { this.effects.set(name, effect); }
    remove_effect(effect) { this.nativeCalls++; assert.equal(this.finalized, false); for (const [name, current] of this.effects) if (current === effect) this.effects.delete(name); }
}
class Effect {
    constructor(...args) { this._init(...args); }
    _init() {}
    get_uniform_location(name) { return name; }
    set_uniform_float() {}
    queue_repaint() {}
}
let actors = [], windows = [];
const sources = new Map();
let nextSource = 0;
const mainloop = {
    idle_add(fn) { const id = ++nextSource; sources.set(id, fn); return id; },
    source_remove(id) { sources.delete(id); }
};
function flush() {
    for (let iteration = 0; sources.size; iteration++) {
        assert.ok(iteration < 10, 'updates must settle without a recurring source');
        const pending = [...sources]; sources.clear();
        for (const [, callback] of pending) assert.equal(callback(), false);
    }
}
const workspace = {list_windows:()=>windows, get_showing_desktop:()=>false};
const imports = {
    mainloop,
    gi: {
        Meta: {WindowType:{NORMAL:0,DIALOG:1,MODAL_DIALOG:2,UTILITY:3}},
        Cinnamon: {GLSLEffect:Effect,SnippetHook:{FRAGMENT:1}},
        Clutter: {},
        GObject: {registerClass:(_metadata, cls)=>cls},
        GLib: {getenv:()=> 'x11',get_monotonic_time:()=>1234567}
    },
    ui:{main:{layoutManager:new Signals()}}
};
const globalObj = {display:new Signals(),window_manager:new Signals(),workspace_manager:new Signals(),get_window_actors:()=>actors,ui_scale:1,logError:message=>assert.fail(message)};
globalObj.workspace_manager.get_active_workspace = ()=>workspace;
const cache = new Map();
function load(name) {
    if (cache.has(name)) return cache.get(name);
    const module = {exports:{}};
    vm.runInNewContext(fs.readFileSync(path.join(root, name+'.js'), 'utf8'), {imports,global:globalObj,module,require:name=>load(name.replace(/^\.\//,''))}, {filename:name+'.js'});
    cache.set(name, module.exports); return module.exports;
}
const {SignalRegistry} = load('signalRegistry');
const {WindowTracker} = load('windowTracker');
const {WindowRounder} = load('windowRounder');

const registry = new SignalRegistry();
const finalized = new Signals();
registry.connect(finalized, 'changed', ()=>{}, 'closed'); finalized.finalized = true;
const calls = finalized.nativeCalls;
assert.equal(registry.connect(finalized, 'changed', ()=>{}, 'closed'), false);
registry.disconnectGroup('closed');
assert.equal(finalized.nativeCalls, calls, 'finalized objects cannot be connected or disconnected');
const finalizedAll = new Signals(); registry.connect(finalizedAll, 'changed', ()=>{}); finalizedAll.finalized = true;
const allCalls = finalizedAll.nativeCalls; registry.disconnectAll();
assert.equal(finalizedAll.nativeCalls, allCalls);
assert.equal(registry.connectionCount, 0);

const affected = [];
const tracker = new WindowTracker({
    getActiveWorkspace:()=>workspace,getWindowActors:()=>actors,
    connect:(...args)=>registry.connect(...args),disconnectGroup:group=>registry.disconnectGroup(group),
    onWindowChanged:win=>affected.push([...tracker.affectedMonitors(win)]),
    metrics:{windowSnapshotBuilds:0,windowsScanned:0}
});
const settings = {radius:12,skipMaximized:true,skipTiled:true,exclude:''};
const rounder = new WindowRounder(()=>{});
for (let cycle = 0; cycle < 100; cycle++) {
    const win = new Window(), actor = new Actor(win);
    windows = [win]; actors = [actor];
    tracker.watchExistingWindows(); tracker.buildSnapshot(); rounder.configure(settings); flush();
    assert.equal(tracker.watchedCount, 1); assert.equal(actor.effects.size, 1);
    const latePositionCallback = [...win.handlers.values()].find(h=>h.signal === 'position-changed').callback;
    win.closing = true; win.emit('unmanaging');
    assert.equal(tracker.watchedCount, 0); assert.equal(tracker.snapshotReady, false);
    assert.deepEqual(affected.at(-1), [1], 'close still updates the original monitor');
    const updates = affected.length; latePositionCallback(win);
    assert.equal(affected.length, updates, 'already queued callbacks cannot resurrect an unmanaged window');
    // Cinnamon retains actors for the close animation after unmanaging.
    tracker.watchExistingWindows(); tracker.buildSnapshot(); rounder.configure(settings); flush();
    assert.equal(tracker.watchedCount, 0); assert.equal(tracker.getWindowsForMonitor(1).length, 0);
    assert.equal(rounder.getDiagnostics().trackedWindows, 0); assert.equal(actor.effects.size, 0);
    assert.equal(win.handlers.size, 0); assert.equal(actor.handlers.size, 0); assert.equal(registry.connectionCount, 0);
    win.finalized = true; actor.finalized = true;
    const actorCalls = actor.nativeCalls;
    tracker.watchExistingWindows(); rounder.configure(settings); flush();
    assert.equal(actor.nativeCalls, actorCalls, 'enumeration skips finalized actors before reading them');
}

// The fallback still cleans up if only unmanaged is emitted by an older backend.
const fallback = new Window(); windows = [fallback]; actors = [];
tracker.watchWindow(fallback); fallback.closing = true; fallback.emit('unmanaged');
assert.equal(tracker.watchedCount, 0); assert.equal(registry.connectionCount, 0);

// Finalization can precede the next enumeration without a delivered destroy callback.
const vanishedWindow = new Window(), vanishedActor = new Actor(vanishedWindow);
actors = [vanishedActor]; windows = [vanishedWindow]; rounder.configure(settings); flush();
vanishedActor.finalized = true; vanishedWindow.finalized = true;
const actorCalls = vanishedActor.nativeCalls, windowCalls = vanishedWindow.nativeCalls;
rounder.configure(settings); flush();
assert.equal(rounder.getDiagnostics().trackedWindows, 0);
assert.equal(vanishedActor.nativeCalls, actorCalls); assert.equal(vanishedWindow.nativeCalls, windowCalls);

// An orphaned effect with the same name must be replaced rather than permanently disabling rounding.
const orphanWin = new Window(), orphanActor = new Actor(orphanWin);
const staleEffect = new Effect();
orphanActor.add_effect_with_name('adaptive-panel-window-corners', staleEffect);
windows = [orphanWin]; actors = [orphanActor];
rounder.configure(settings); flush();
assert.equal(rounder.getDiagnostics().status, 'experimental');
assert.notEqual(orphanActor.get_effect('adaptive-panel-window-corners'), staleEffect);
assert.equal(rounder.getDiagnostics().attachedEffects, 1);

tracker.clear(); rounder.destroy(); registry.disconnectAll();
assert.equal(sources.size, 0);
assert.equal(globalObj.display.handlers.size, 0); assert.equal(globalObj.window_manager.handlers.size, 0);
console.log('OK window lifecycle: 100 open/close cycles, cached monitor cleanup, finalized-object guards and no retained listeners or idle sources');
