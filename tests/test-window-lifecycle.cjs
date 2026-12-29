// SPDX-License-Identifier: GPL-3.0-or-later
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const asModule = require('./as-module.cjs');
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
    vm.runInNewContext(asModule(fs.readFileSync(path.join(root, name+'.js'), 'utf8')), {imports,global:globalObj,module,require:name=>load(name.replace(/^\.\//,''))}, {filename:name+'.js'});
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
assert.equal(rounder.getDiagnostics().status, 'active');
assert.notEqual(orphanActor.get_effect('adaptive-panel-window-corners'), staleEffect);
assert.equal(rounder.getDiagnostics().attachedEffects, 1);

tracker.clear(); rounder.destroy(); registry.disconnectAll();

// Muffin leaves out what a maximized or full-screen window hides, but always draws a window that has an
// effect: six rounded windows behind a full-screen video took it from 60 to 35 frames per second.
{
    const timers = new Map(), soon = new Map(), removeIdle = mainloop.source_remove, main = imports.ui.main;
    mainloop.timeout_add = (delay, fn) => { const id = ++nextSource; (delay < 100 ? soon : timers).set(id, fn); return id; };
    mainloop.source_remove = id => { timers.delete(id); soon.delete(id); removeIdle(id); };
    const fire = list => { for (const [id, fn] of [...list]) { list.delete(id); assert.equal(fn(), false); } flush(); };
    const frames = () => { flush(); while (soon.size) fire(soon); }, calm = () => { frames(); fire(timers); frames(); };
    for (const view of ['overview', 'expo']) { main[view] = new Signals(); main[view].visible = false; }
    const place = (x, y, width, height, state = {}) => {
        const win = Object.assign(new Window(), state); win.get_frame_rect = () => ({x, y, width, height});
        return [win, new Actor(win)];
    };
    const [, back] = place(100, 100, 800, 600), [, side] = place(1800, 100, 400, 300), [, front] = place(300, 200, 500, 400);
    const [big, bigActor] = place(0, 0, 1920, 1040, {maximized_horizontally: true, maximized_vertically: true});
    const stack = [back, side, bigActor, front], rounded = () => [back, side, bigActor, front].map(actor => actor.effects.size).join('');
    const corners = new WindowRounder(() => {}); actors = stack; corners.configure(settings); frames();
    assert.equal(rounded(), '1101', 'the window that covers the others may still be opening: nothing changes yet');
    calm(); assert.equal(rounded(), '0101', 'only a window that is completely hidden loses the effect');
    assert.equal(corners.getDiagnostics().reasons.covered, 1); assert.equal(timers.size, 0, 'nothing keeps running');

    actors = [side, bigActor, front, back]; globalObj.display.emit('restacked');
    assert.equal(rounded(), '1101', 'a window brought to the front is rounded before it is drawn');
    actors = stack; globalObj.display.emit('restacked'); calm(); assert.equal(rounded(), '0101');

    globalObj.display.emit('restacked'); frames(); assert.equal(rounded(), '0101', 'a hidden window stays without the effect when something else changes');

    const moved = (x, y) => { back.meta_window.get_frame_rect = () => ({x, y, width: 800, height: 600}); back.meta_window.emit('position-changed'); frames(); };
    for (const [side, x, y] of [['right', 1500, 100], ['left', -50, 100], ['bottom', 100, 700], ['top', 100, -50]]) {
        moved(x, y); assert.equal(rounded(), '1101', `sticks out on the ${side}`);
        moved(100, 100); globalObj.display.emit('restacked'); calm(); assert.equal(rounded(), '0101');
    }

    for (const view of ['overview', 'expo']) { // Their miniatures show the hidden windows, corners included.
        main[view].visible = true; main[view].emit('showing'); calm(); assert.equal(rounded(), '1101', view);
        main[view].visible = false; main[view].emit('hidden'); frames(); assert.equal(rounded(), '1101', view);
        calm(); assert.equal(rounded(), '0101', view);
    }
    const change = (state, signal, expected, text) => { Object.assign(big, state); big.emit(signal); frames(); assert.equal(rounded(), expected, text); };
    change({minimized: true}, 'notify::minimized', '1101', 'minimized: the windows behind it show up at once');
    change({minimized: false}, 'notify::minimized', '1101'); calm(); assert.equal(rounded(), '0101');
    change({maximized_vertically: false}, 'notify::maximized-vertically', '1101', 'half the screen covers nothing');
    change({fullscreen: true}, 'notify::fullscreen', '1101'); calm(); assert.equal(rounded(), '0101', 'full screen');
    change({located_on_workspace: () => false}, 'workspace-changed', '1101', 'gone to another workspace');
    change({located_on_workspace: () => true}, 'workspace-changed', '1101'); calm(); assert.equal(rounded(), '0101');
    for (const [see, signal] of [[{get_opacity: () => 200}, 'notify::opacity'], [{get_opacity: () => 255, get_wm_class: () => 'Gnome-terminal'}, 'notify::wm-class']]) {
        change(see, signal, '1101'); calm(); assert.equal(rounded(), '1101', 'a window that may be translucent hides nothing');
    }
    change({get_wm_class: () => 'firefox'}, 'size-changed', '1101'); calm(); assert.equal(rounded(), '0101');
    big.closing = true; big.emit('unmanaging'); frames(); assert.equal(rounded(), '1101', 'closed');
    big.closing = false; const [, again] = place(0, 0, 1920, 1040, {fullscreen: true}); actors = [back, side, again]; corners.configure(settings); frames();
    assert.equal(timers.size, 1); corners.destroy(); assert.equal(timers.size, 0); assert.equal(back.effects.size, 0);
    assert.equal(main.overview.handlers.size + main.expo.handlers.size, 0);

    // The first frame of each new effect is slow: many at once would stall the animation that shows them.
    const crowd = Array.from({length: 5}, (_, k) => place(50 * k, 40 * k, 700, 500)[1]), many = new WindowRounder(() => {});
    actors = crowd; many.configure(settings); flush();
    assert.equal(crowd.map(actor => actor.effects.size).join(''), '00011', 'two at a time, from the front');
    assert.equal(many.getDiagnostics().reasons.queued, 3);
    fire(soon); assert.equal(crowd.map(actor => actor.effects.size).join(''), '01111');
    fire(soon); assert.equal(crowd.map(actor => actor.effects.size).join(''), '11111'); assert.equal(soon.size, 0);
    many.configure({...settings, radius: 20}); flush(); assert.equal(soon.size, 0, 'windows that are already rounded do not wait');
    actors = [...crowd, place(9, 9, 700, 500)[1], place(8, 8, 700, 500)[1], place(7, 7, 700, 500)[1]]; many.configure(settings); flush();
    assert.equal(soon.size, 1); many.destroy(); assert.equal(soon.size, 0);
}
assert.equal(sources.size, 0);
assert.equal(globalObj.display.handlers.size, 0); assert.equal(globalObj.window_manager.handlers.size, 0);
console.log('OK window lifecycle: 100 open/close cycles, cached monitor cleanup, finalized-object guards and no retained listeners or idle sources');
