// SPDX-License-Identifier: GPL-3.0-or-later
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const asModule = require('./as-module.cjs');
const root = process.env.AP_EXTENSION_ROOT || path.resolve(__dirname, '../.build');

class SignalObject {
    constructor() { this.handlers = new Map(); this.next = 0; }
    connect(signal, callback) { const id = ++this.next; this.handlers.set(id, {signal, callback}); return id; }
    disconnect(id) { this.handlers.delete(id); }
    emit(signal) { for (const h of [...this.handlers.values()]) if (h.signal === signal) h.callback(this); }
    is_finalized() { return false; }
}

// Cinnamon 6.6.9 capture/deduplication semantics, including disconnect's broad storage removal.
class SignalManager {
    constructor() { this._storage = []; }
    connect(object, signal, callback, owner) {
        if (!object || this.getSignals(signal, object, callback).length) return;
        const id = object.connect(signal, owner ? callback.bind(owner) : callback);
        this._storage.push([signal, object, callback, id]);
    }
    getSignals(signal, object, callback) {
        return this._storage.filter(e => (!signal || e[0] === signal) && (!object || e[1] === object) && (!callback || e[2] === callback));
    }
    disconnect(signal, object, callback) {
        const found = this.getSignals(signal, object, callback).filter(e => e[1].handlers.has(e[3]));
        for (const e of found) e[1].disconnect(e[3]);
        this._storage = this._storage.filter(e => !found.some(old => old[0] === e[0] && old[1] === e[1]));
    }
}

function environment(stock = false, own = false, shellViews = false, wayland = false) {
    let frameReads = 0;
    const focus = Object.assign(new SignalObject(), {get_monitor:()=>0, get_window_type:()=>0,
        get_frame_rect:()=>{frameReads++;return {x:10,y:1005,width:100,height:10};}});
    const display = Object.assign(new SignalObject(), {focus_window:focus,
        get_monitor_geometry:()=>({x:0,y:0,width:1920,height:1080})});
    const window_manager = new SignalObject();
    let pointer=[-100,-100], timerId=0;
    const timers=new Map();
    const global = {display,window_manager,get_pointer:()=>pointer,dump_gjs_stack(){},log(){}};
    const context = vm.createContext({global,Main:{layoutManager:{_chrome:{modifyActorParams(){}}}},
        PANEL_AUTOHIDE_KEY:'panels-autohide',imports:{gi:{GObject:{Object:SignalObject,
            signal_handler_is_connected:(object,id)=>object.handlers.has(id)}},lang:{bind:(owner,callback)=>callback.bind(owner)}}});
    let Manager = SignalManager;
    // Extract the installed stock methods too, when running on a Cinnamon host.
    const panelFile = '/usr/share/cinnamon/js/ui/panel.js';
    const signalsFile = '/usr/share/cinnamon/js/misc/signalManager.js';
    let methods = {
        _onFocusChanged() {
            if (global.display.focus_window && this._focusWindow !== undefined && this._focusWindow === global.display.focus_window) return;
            this._signalManager.disconnect('position-changed');
            this._signalManager.disconnect('size-changed');
            if (!global.display.focus_window) return;
            this._focusWindow = global.display.focus_window;
            this._signalManager.connect(this._focusWindow,'position-changed',this._updatePanelVisibility,this);
            this._signalManager.connect(this._focusWindow,'size-changed',this._updatePanelVisibility,this);
            this._updatePanelVisibility();
        },
        _processPanelAutoHide() {
            this._autohideSettings = this._getProperty(PANEL_AUTOHIDE_KEY,'s');
            if (this._autohideSettings === 'intel') {
                this._signalManager.connect(global.display,'notify::focus-window',this._onFocusChanged,this);
                this._signalManager.connect(global.window_manager,'switch-workspace-complete',this._updatePanelVisibility,this);
                this._onFocusChanged();
            } else {
                for (const signal of ['notify::focus-window','switch-workspace-complete','position-changed','size-changed']) this._signalManager.disconnect(signal);
            }
            this._updatePanelVisibility();
        }
    };
    // The fixture methods have the same globals as the stock module.
    vm.runInContext('this.fixture = ({'+Object.entries(methods).map(([name,fn])=>name+': '+fn.toString().replace(/^\w+\(/,'function(')).join(',')+'});',context);
    methods = context.fixture;
    if (stock) {
        const source = fs.readFileSync(panelFile,'utf8');
        const extract = name => {
            const start = source.indexOf('    '+name+': function('), end = source.indexOf('\n    },',start);
            assert.ok(start >= 0 && end > start, 'stock native method missing: '+name);
            return source.slice(start,end+6);
        };
        vm.runInContext('this.native = ({'+['_onFocusChanged','_processPanelAutoHide'].map(extract).join(',')+'});',context);
        vm.runInContext(fs.readFileSync(signalsFile,'utf8')+'\nthis.SM = SignalManager;',context);
        methods = context.native; Manager = context.SM;
    }
    const originalUpdate = function() { this.nativeCalls = (this.nativeCalls || 0) + 1; this._shouldShow = true; };
    const originalMouse = () => false;
    const originalShow = function() { this.actor.ease({y:1040}); };
    Object.assign(methods,{_updatePanelVisibility:originalUpdate,_mouseOnPanel:originalMouse,_showPanel:originalShow});
    const panel = Object.assign(Object.create(own ? Object.prototype : methods), {panelId:1,monitorIndex:0,
        actor:{ease(params){this.lastTarget=params.y;}},_signalManager:new Manager(),_getProperty:()=> 'intel',_queueShowHidePanel(){}});
    if (own) Object.assign(panel,methods);
    panel._processPanelAutoHide();
    let foreignCalls = 0;
    const foreign = [];
    for (const [object,signal] of [[focus,'position-changed'],[focus,'size-changed'],[window_manager,'switch-workspace-complete']]) {
        const callback = () => foreignCalls++;
        panel._signalManager.connect(object,signal,callback);
        foreign.push(panel._signalManager.getSignals(signal,object,callback)[0]);
    }
    const module = {exports:{}}, adapter = {exports:{}};
    const shell = {overview:{visible:false},expo:{visible:false},getPanels:()=>[panel]};
    vm.runInNewContext(asModule(fs.readFileSync(path.join(root,'cinnamonAdapter.js'),'utf8')), {
        module:adapter,global,imports:{gi:{Cinnamon:{},Clutter:{ModifierType:{BUTTON1_MASK:256,BUTTON2_MASK:512}}},
            ui:{main:shell,dnd:{isDragging:()=>false}}}
    });
    vm.runInNewContext(asModule(fs.readFileSync(path.join(root,'nativeAutohideBridge.js'),'utf8')), {
        module,global,imports:{gi:{Meta:{WindowType:{DESKTOP:4},is_wayland_compositor:()=>wayland}},
            mainloop:{timeout_add(_interval,callback){timers.set(++timerId,callback);return timerId;},
                source_remove(id){timers.delete(id);}},...(shellViews ? {ui:{main:shell}} : {})},require:()=>adapter.exports
    });
    let prepares = 0;
    const bridge = new module.exports.NativeAutohideBridge({getNativeAutohideMode:()=> 'intel',panelPositionName:()=> 'bottom',
        prepareReveal:()=>prepares++,onError:message=>assert.fail(message)});
    panel.panelPosition = 1;
    const state = {actor:panel.actor,attachedToEdge:false,fullPanelMode:false,lastDesiredGeometryRect:{x:0,y:1000,width:1920,height:40},
        lastDesiredGeometryContext:{x:0,y:0,width:1920,height:1080,scale:1,monitorIndex:0,panelPosition:1}};
    const prefs = {edgeOffsetEnabled:true,customWidthEnabled:false};
    return {panel,focus,window_manager,bridge,state,prefs,foreign,originalUpdate,originalMouse,originalShow,shell,adapter:adapter.exports,
        setMonitor:monitor=>display.get_monitor_geometry=()=>monitor,setPointer:coords=>pointer=coords,timers,
        getForeignCalls:()=>foreignCalls,getPrepares:()=>prepares,getFrameReads:()=>frameReads};
}

const stockAvailable = ['/usr/share/cinnamon/js/ui/panel.js','/usr/share/cinnamon/js/misc/signalManager.js'].every(file=>fs.existsSync(file));
for (const stock of stockAvailable ? [false,true] : [false]) for (const own of [false,true]) {
    const e = environment(stock,own), manager = e.panel._signalManager;
    const foreignSnapshot = e.foreign.map(entry=>[...entry]);
    const assertBindings = () => {
        for (const [object,signal] of [[e.focus,'position-changed'],[e.focus,'size-changed'],[e.window_manager,'switch-workspace-complete']]) {
            assert.equal(manager.getSignals(signal,object).length,2,'one native handler and one foreign handler');
            assert.equal(manager.getSignals(signal,object,e.panel._updatePanelVisibility).length,1,'native capture follows the current method');
            assert.equal([...object.handlers.values()].filter(h=>h.signal === signal).length,2,'no untracked or duplicate native handlers');
        }
        e.foreign.forEach((entry,index)=>assert.deepEqual([...entry],foreignSnapshot[index],'foreign registration and bookkeeping preserved'));
    };
    for (let cycle = 0; cycle < 100; cycle++) {
        e.bridge.sync(e.panel,e.state,e.prefs); assertBindings();
        e.panel._shouldShow = true; e.focus.emit('size-changed');
        assert.equal(e.panel._shouldShow,false,'same-focus resize must use the floating rectangle immediately');
        e.bridge.restore(e.panel); assertBindings();
        e.panel._shouldShow = false; e.window_manager.emit('switch-workspace-complete');
        assert.equal(e.panel._shouldShow,true,'restored workspace callback uses only native policy');
    }
    assert.equal(e.getForeignCalls(),200);
    for (const method of ['_mouseOnPanel','_updatePanelVisibility','_showPanel'])
        assert.equal(Object.hasOwn(e.panel,method),own,'inherited versus own native method restored');

    e.bridge.sync(e.panel,e.state,e.prefs);
    const retired = {mouse:e.panel._mouseOnPanel,update:e.panel._updatePanelVisibility,show:e.panel._showPanel};
    const foreignUpdate = function() { retired.update.call(this); };
    e.panel._updatePanelVisibility = foreignUpdate;
    e.bridge.clear(); assertBindings();
    assert.equal(e.panel._updatePanelVisibility,foreignUpdate);
    e.panel._shouldShow = false; retired.update(); assert.equal(e.panel._shouldShow,true);
    assert.equal(retired.mouse(),false);
    retired.show(); assert.equal(e.panel.actor.lastTarget,1040,'retired show wrapper leaves native target unchanged');
    assert.equal(e.getPrepares(),0,'retired show does not call extension geometry');
    e.window_manager.emit('switch-workspace-complete'); assertBindings();
    assert.equal(e.bridge.patchedPanelCount,0);
}
for (const stock of stockAvailable ? [false,true] : [false]) {
    const e = environment(stock,false,true), manager = e.panel._signalManager;
    const foreignSnapshot = e.foreign.map(entry=>[...entry]);
    // A shell extension wrapped the instance method before AP; workspace still captured stock.
    const shellUpdate = function() { e.originalUpdate.call(this); };
    e.panel._updatePanelVisibility = shellUpdate;
    for (const signal of ['position-changed','size-changed']) {
        const entry = manager.getSignals(signal,e.focus,e.originalUpdate)[0];
        e.focus.disconnect(entry[3]);
        entry[2] = shellUpdate; entry[3] = e.focus.connect(signal,shellUpdate.bind(e.panel));
    }
    for (let cycle=0;cycle<100;cycle++) {
        e.bridge.sync(e.panel,e.state,e.prefs);
        for (const [object,signal] of [[e.focus,'size-changed'],[e.window_manager,'switch-workspace-complete']]) {
            assert.equal(manager.getSignals(signal,object,e.panel._updatePanelVisibility).length,1,'stock and preexisting instance captures follow AP');
            assert.equal(manager.getSignals(signal,object).length,2,'one managed capture plus foreign listener');
        }
        e.panel._shouldShow=true; e.window_manager.emit('switch-workspace-complete');
        assert.equal(e.panel._shouldShow,false,'preexisting shell wrapper does not leave stock workspace policy behind');
        for (const view of ['overview','expo']) {
            e.shell[view].visible=true;
            const before=e.getFrameReads();
            e.panel._shouldShow=false; e.focus.emit('size-changed');
            assert.equal(e.panel._shouldShow,true,'visible '+view+' delegates to the preexisting shell policy');
            assert.equal(e.getFrameReads(),before,'active shell view skips floating overlap calculations');
            e.shell[view].visible=false;
        }
        e.shell.chromeRaiseManager = {isPanelRaised: panel => panel === e.panel};
        const frameReads = e.getFrameReads();
        e.focus.emit('size-changed');
        assert.equal(e.panel._shouldShow,true,'native fullscreen panel raise survives a floating visibility refresh');
        assert.equal(e.getFrameReads(),frameReads);
        delete e.shell.chromeRaiseManager;
        e.panel._shouldShow=true; e.focus.emit('size-changed');
        assert.equal(e.panel._shouldShow,false,'after views close, floating intellihide resumes');
        e.bridge.restore(e.panel);
        assert.equal(e.panel._updatePanelVisibility,shellUpdate);
        assert.equal(manager.getSignals('switch-workspace-complete',e.window_manager,shellUpdate).length,1,'restore follows the current shell wrapper');
        e.foreign.forEach((entry,index)=>assert.deepEqual([...entry],foreignSnapshot[index]));
    }
}
{
    const e = environment();
    e.bridge.sync(e.panel,e.state,e.prefs);
    e.panel._showPanel();
    assert.equal(e.panel.actor.lastTarget,1000,'the native reveal uses current floating geometry');
    e.setMonitor({x:0,y:0,width:1000,height:700});
    e.panel._showPanel();
    assert.equal(e.panel.actor.lastTarget,1040,'a stale cache leaves the native reveal destination untouched');
    e.panel._shouldShow=false;e.focus.emit('size-changed');
    assert.equal(e.panel._shouldShow,true,'stale geometry also delegates visibility to Cinnamon');
    e.bridge.restore(e.panel);
}
{
    const e = environment();
    const durations = [];
    const zone = {ease(params) { durations.push(params.duration); }};
    const ease = zone.ease;
    e.panel._centerBox = zone;
    e.panel.actor.ease = params => { durations.push(params.duration); };
    e.panel._showPanel = function() {
        this.actor.ease({ y:1040, duration:200 });
        zone.ease({ opacity:255, duration:400 });
        zone.ease({ opacity:0, duration:100 });
    };
    e.bridge.sync(e.panel,e.state,e.prefs);
    e.panel._showPanel();
    assert.deepEqual(durations,[200,200,100],'only the long native reveal fade shares the slide duration');
    assert.equal(zone.ease,ease,'zone method is restored after the synchronous native show');
    e.bridge.restore(e.panel);
}
{
    const e = environment();
    const {panel,bridge,state,adapter} = e;
    const actor=panel.actor;
    let tween,hidden=0,clipping=false;
    Object.assign(actor,{y:1079,translation_y:0,ease:params=>{tween=params;},
        get_transition:axis=>axis==='translation-y'&&tween?.translation_y===0?tween:null,
        remove_transition(){const pending=tween;tween=null;pending?.onStopped?.(false);}});
    panel._shouldClipPanel=()=>clipping;
    panel._showPanel=()=>actor.ease({y:1040,duration:200,mode:7});
    const hide=()=>actor.ease({y:1079,duration:200,mode:7,onComplete:()=>hidden++});
    panel._hidePanel=hide;
    bridge.sync(panel,state,e.prefs);
    panel._showPanel();
    assert.equal(actor.y,1000);assert.equal(actor.translation_y,79);
    assert.equal(actor.y+actor.translation_y,1079,'attaching the transform preserves the painted position');
    assert.equal(tween.mode,7);assert.equal(tween.duration,200);
    assert.ok(adapter.panelSlideActive(actor,'y'));
    actor.translation_y=30;
    panel._hidePanel();
    assert.equal(actor.y,1079);assert.equal(actor.y+actor.translation_y,1030,'reversal starts at the current painted position');
    assert.equal(hidden,0);
    bridge.restore(panel);
    assert.equal(actor.translation_y,0);assert.equal(actor.y,1079);assert.equal(hidden,1);
    assert.equal(adapter.panelSlideActive(actor,'y'),false);
    assert.equal(panel._hidePanel,hide);

    clipping=true;
    bridge.sync(panel,state,e.prefs);
    panel._showPanel();
    assert.equal(tween.y,1000,'stacked monitors keep Cinnamon\'s position tween and clipping');
    assert.equal(actor.translation_y,0);
    bridge.restore(panel);
}
// The gap is not an actor on either backend, so neither one emits a leave from it.
for (const wayland of [false,true]) {
    const e=environment(false,false,false,wayland), {panel,bridge,timers}=e;
    Object.assign(panel.actor,{x:0,y:1000,width:1920,height:40,translation_x:0,translation_y:0});
    bridge.sync(panel,e.state,e.prefs);
    e.setPointer([400,1079]);
    panel._updatePanelVisibility();
    assert.equal(panel._shouldShow,true);assert.equal(timers.size,1,`only the click-through gap schedules a pointer watch (wayland=${wayland})`);
    panel._updatePanelVisibility();assert.equal(timers.size,1);
    const [id,tick]=[...timers][0];
    assert.equal(tick(),true);
    e.setPointer([400,850]);
    assert.equal(tick(),false);timers.delete(id);
    assert.equal(panel._shouldShow,false,'exiting the gap rechecks native intellihide without a Clutter leave signal');
    e.setPointer([400,1079]);panel._updatePanelVisibility();
    bridge.restore(panel);
    assert.equal(timers.size,0,'disabling removes a pending gap watch');
}
console.log('OK native auto-hide bindings: native policy, continuous reversal, clipped-monitor fallback and teardown'+(stockAvailable ? ', installed Cinnamon methods' : ''));
