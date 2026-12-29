// SPDX-License-Identifier: GPL-3.0-or-later
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const asModule = require('./as-module.cjs');
const root = process.env.AP_EXTENSION_ROOT || path.resolve(__dirname, '../.build');

class Actor {
    constructor() { this.handlers = new Map(); this.next = 0; this.height = 40; this.width = 600; this.x = 0; this.y = 0; this.finalized = false; }
    connect(signal, callback) { const id = ++this.next; this.handlers.set(id, {signal, callback}); return id; }
    disconnect(id) { this.handlers.delete(id); }
    emit(signal) { for (const h of [...this.handlers.values()]) if (h.signal === signal) h.callback(this); }
    is_finalized() { return this.finalized; }
}

function environment(own = false) {
    const sources = new Map(), calls = [];
    let next = 0, enabled = true, traversing = false, editing = false, owned = false;
    const mainloop = {
        timeout_add(delay, callback) { assert.equal(delay, 16); const id = ++next; sources.set(id, callback); return id; },
        source_remove(id) { sources.delete(id); }
    };
    const imports = {mainloop, ui:{panel:{PanelLoc:{top:0,bottom:1}}}};
    function load(name) {
        const module = {exports:{}};
        vm.runInNewContext(asModule(fs.readFileSync(path.join(root, name + '.js'), 'utf8')), {
            module, imports, require:()=>({
                restorePanelLayout(){}, getNativeAutohideMode:()=> 'false', isPointerBusy:()=>false,
                actorAllocationSignal:'allocation-changed', getActorRect:actor=>actor
            })
        }, {filename:name + '.js'});
        return module.exports;
    }
    // Cinnamon's callback was installed before the extension; it resolves the method dynamically.
    const actor = new Actor();
    const original = function() {
        assert.equal(traversing, false, 'native icon replacement reentered CSS child traversal');
        calls.push(this.actor.height);
        if (this.height === this.actor.height) return;
        this.height = this.actor.height;
        this.actor.emit('queue-relayout'); // Icon replacement requests another native size check.
    };
    const panel = Object.assign(Object.create(own ? Object.prototype : {_setPanelHeight:original}),
        {panelId:1, monitorIndex:0, panelPosition:1, actor, height:40});
    if (own) panel._setPanelHeight = original;
    actor.connect('queue-relayout', () => panel._setPanelHeight());
    const state = {panelId:'1', actor};
    const signals = new (load('signalRegistry').SignalRegistry)();
    const geometry = {reassertCached:()=>false};
    const observer = new (load('panelRuntimeObserver').PanelRuntimeObserver)({
        signals, metrics:{}, isEnabled:()=>enabled, isSyncing:()=>false,
        isPanelEditModeActive:()=>editing, isCinnamonOwned:()=>owned, panelKey:()=> '1',
        panelGeometryManager:geometry, queueUpdate(){}, refreshContentGeometry:()=>true
    });
    observer.watchPanelActor(panel, state);
    function tick() {
        const [id, callback] = sources.entries().next().value;
        sources.delete(id);
        assert.equal(callback(), false);
    }
    return {actor, panel, state, original, observer, sources, calls, tick, geometry,
        setOwned:value=>owned=value,
        setTraversing:value=>traversing=value, setEnabled:value=>enabled=value, setEditing:value=>editing=value};
}

for (const owned of [false,true]) {
    const e = environment();e.setOwned(owned);e.actor.height=56;e.panel.height=56;
    e.state.geometryApplied=true;e.state.lastDesiredGeometryRect={x:0,y:1024,width:1920,height:56};
    let repairs=0;
    e.geometry.reassertCached=()=>{repairs++;e.actor.height=56;return true;};
    e.actor.height=40;e.panel._setPanelHeight();e.actor.emit('notify::height');
    e.tick();
    assert.deepEqual(e.calls,[owned?40:56],'native icons must not consume a transient height before the pending geometry repair');
    assert.equal(repairs,owned?0:1,'native ownership keeps the transient native thickness authoritative');
    e.observer.cancelGeometrySettles();e.observer.clearTracking();assert.equal(e.sources.size,0);
}

for (const retire of ['replaced','destroyed','disabled']) {
    const e=environment();e.actor.height=56;e.panel.height=56;
    e.state.geometryApplied=true;e.state.lastDesiredGeometryRect={x:0,y:1024,width:1920,height:56};
    e.geometry.reassertCached=()=>{
        if(retire==='replaced')e.panel.actor=new Actor();
        else if(retire==='destroyed')e.panel._destroyed=true;
        else {e.setEnabled(false);e.observer.clearTracking();}
        return true;
    };
    e.actor.height=40;e.panel._setPanelHeight();e.actor.emit('notify::height');e.tick();
    assert.deepEqual(e.calls,[],'a geometry repair can retire the native target before icon sizing');
    e.observer.cancelGeometrySettles();e.observer.clearTracking();assert.equal(e.sources.size,0);
}

for (const own of [false, true]) {
    const e = environment(own);
    e.setTraversing(true);
    for (let i = 0; i < 100; i++) e.actor.emit('queue-relayout');
    e.actor.height = 68; e.panel._setPanelHeight();
    e.actor.height = 70; e.actor.emit('queue-relayout');
    assert.equal(e.calls.length, 0);
    assert.equal(e.sources.size, 1, 'repeated native requests share one source');
    assert.equal(e.observer.snapshot().pendingGeometrySettles, 1);
    e.setTraversing(false); e.setEditing(true); e.tick();
    assert.deepEqual(e.calls, [70], 'edit mode receives the latest native thickness after traversal');
    assert.equal(e.sources.size, 1, 'a nested native request waits for the next turn');
    e.tick(); assert.deepEqual(e.calls, [70,70]);
    assert.equal(e.sources.size, 0); assert.equal(e.observer.snapshot().pendingGeometrySettles, 0);
    e.observer.clearTracking();
    assert.equal(e.panel._setPanelHeight, e.original);
    assert.equal(Object.hasOwn(e.panel, '_setPanelHeight'), own);
}

for (const cleanup of ['forget', 'clear', 'destroy', 'disable', 'finalized', 'stale', 'native-destroyed']) {
    const e = environment();
    e.actor.emit('queue-relayout');
    const [sourceId, callback] = [...e.sources.entries()][0];
    if (cleanup === 'forget') e.observer.forgetPanel('1');
    if (cleanup === 'clear') e.observer.clearTracking();
    if (cleanup === 'destroy') e.actor.emit('destroy');
    if (cleanup === 'disable') e.setEnabled(false);
    if (cleanup === 'finalized') e.actor.finalized = true;
    if (cleanup === 'stale') e.panel.actor = new Actor();
    if (cleanup === 'native-destroyed') e.panel._destroyed = true;
    e.sources.delete(sourceId);
    assert.equal(callback(), false);
    e.observer.clearTracking();
    assert.equal(e.calls.length, 0, 'retired/stale callbacks never replace native icons');
    assert.equal(e.sources.size, 0); assert.equal(e.observer.snapshot().pendingGeometrySettles, 0);
    assert.equal(e.panel._setPanelHeight, e.original);
}

{
    const e = environment(true);
    e.panel._setPanelHeight();
    const stale = [...e.sources.values()][0], retired = e.panel._setPanelHeight;
    const replacementActor = new Actor(); replacementActor.height = 72;
    e.panel.actor = replacementActor; e.state.actor = replacementActor;
    e.observer.watchPanelActor(e.panel, e.state);
    e.panel._setPanelHeight();
    assert.equal(stale(), false);
    assert.equal(e.sources.size, 1, 'old generation cannot remove a new generation source');
    assert.equal(e.observer.snapshot().pendingGeometrySettles, 1);
    e.panel._setPanelHeight(); assert.equal(e.sources.size, 1, 'new requests still coalesce after a retired callback');
    e.observer.clearTracking();
    assert.equal(e.sources.size, 0, 'cleanup cancels the new generation source after a retired callback');
    assert.equal(e.observer.snapshot().pendingGeometrySettles, 0);
    assert.equal(e.calls.length, 0);
    e.observer.watchPanelActor(e.panel, e.state); e.panel._setPanelHeight();
    e.tick(); assert.deepEqual(e.calls, [72]);
    e.observer.clearTracking();
    retired.call(e.panel); assert.deepEqual(e.calls, [72,72], 'retired wrappers preserve native calls');
}

{
    const e = environment();
    const inner = e.panel._setPanelHeight;
    let foreignCalls = 0;
    const foreign = function() { foreignCalls++; return inner.call(this); };
    e.panel._setPanelHeight = foreign; e.panel._setPanelHeight();
    e.observer.clearTracking();
    assert.equal(e.panel._setPanelHeight, foreign, 'restoration preserves a later extension wrapper');
    assert.equal(e.calls.length, 0);
    e.panel._setPanelHeight(); assert.equal(foreignCalls, 2); assert.deepEqual(e.calls, [40]);
    assert.equal(e.sources.size, 0, 'retired inner wrappers cannot schedule work');
    e.observer.watchPanelActor(e.panel, e.state);
    e.panel._setPanelHeight(); assert.equal(e.sources.size, 1);
    e.tick(); assert.equal(foreignCalls, 3); assert.deepEqual(e.calls, [40,40]);
    e.observer.clearTracking(); assert.equal(e.panel._setPanelHeight, foreign);
}

console.log('OK native panel height: coalesced updates run after child traversal; edit/latest-height, retirement, replacement and foreign wrappers remain safe');

function journalEnvironment(initialJournal = '{}', initialHeights = ['1:40','2:32']) {
    let deferred = 0, journal = initialJournal, heights = [...initialHeights], failNative=false, failJournal=()=>false;
    const writes = [], journalWrites=[], errors = [];
    const module = {exports:{}};
    vm.runInNewContext(asModule(fs.readFileSync(path.join(root, 'panelHeightManager.js'), 'utf8')), {
        module, imports:{ui:{}}, require:()=>({}), global:{settings:{
            get_strv:()=>[...heights],
            set_strv:(_key, value)=>{
                writes.push([...value]);
                if(failNative===true)return false;
                heights=[...value];
                if(failNative==='after')throw new Error('interrupted after native commit');
                return true;
            }
        }}
    }, {filename:'panelHeightManager.js'});
    const create=()=>new module.exports.PanelHeightManager({panelKey:panel=>String(panel.panelId),
        readJournal:()=>journal,writeJournal:value=>{
            journalWrites.push(value);
            if(failJournal(JSON.parse(value)))throw new Error('journal write unavailable');
            journal=value;
        },deferJournal:()=>{deferred++;},onError:message=>errors.push(message)});
    return {deferred:()=>deferred,manager:create(),reload:create,panel:{panelId:1},state:{heightApplied:false},prefs:{customHeightEnabled:true,panelHeight:70},writes,journalWrites,errors,
        read:()=>({journal,heights:[...heights]}),setJournal:value=>{journal=value;},
        setNative:value=>{heights=heights.filter(entry=>!entry.startsWith('1:'));if(value!==null)heights.unshift(value);},
        failNative:value=>{failNative=value;},failJournal:predicate=>{failJournal=predicate;}};
}

for (const damaged of ['{broken','[]','null','42','{"1":7}','{"1":"2:40"}',
    '{"1":"1:NaN"}','{"1":"1:0"}','{"1":"1:40","2":false}','{"__proto__":null}']) {
    const e=journalEnvironment(damaged);
    e.manager.sync(e.panel,e.state,e.prefs);
    e.manager.restoreById('1',{heightApplied:true,originalHeightEntry:'1:40'});
    assert.equal(e.writes.length,0,'invalid native-height journal must block apply and restore writes');
    assert.equal(e.read().journal,damaged,'invalid journal bytes must remain available for recovery');
    assert.equal(e.state.heightApplied,false);
    assert.ok(e.errors.length,'invalid ownership must be reported');
    e.setJournal('{}');e.manager.sync(e.panel,e.state,e.prefs);
    assert.deepEqual(e.read().heights,['1:70','2:32'],'repairing the journal permits a fresh guarded apply');
    e.manager.restore(e.panel,e.state);
    assert.deepEqual(e.read().heights,['2:32','1:40']);assert.equal(e.read().journal,'{}');
}
{
    const e=journalEnvironment('{"2":"2:32"}',['2:32']);
    e.manager.sync(e.panel,e.state,e.prefs);
    assert.deepEqual(JSON.parse(e.read().journal),{'1':{original:null,applied:'1:70'},'2':'2:32'},'new ownership records preserve absent native entries and legacy siblings');
    e.manager.restore(e.panel,e.state);
    assert.deepEqual(e.read().heights,['2:32']);assert.deepEqual(JSON.parse(e.read().journal),{'2':'2:32'});
}
console.log('OK native panel journal: malformed data blocks all ownership writes; repaired journals retry and legacy string/null baselines round-trip');
for (const entry of ['1:0','1:NaN','1:40:unexpected']) {
    const e=journalEnvironment('{}',[entry,'2:32']);
    e.manager.sync(e.panel,e.state,e.prefs);
    assert.deepEqual(e.read().heights,[entry,'2:32'],'unrestorable native entries cannot be replaced with custom values');
    assert.equal(e.read().journal,'{}','do not invent an unusable baseline from damaged native settings');
    assert.equal(e.state.heightApplied,false);assert.equal(e.writes.length,0);assert.ok(e.errors.length);
}

for(const bad of [
    {original:'2:40',applied:'1:70'}, {original:'1:40',applied:null},
    {original:'1:40',applied:'2:70'}, {original:'1:40',applied:'1:70',pending:'1:NaN'},
    {original:'1:40',applied:'1:70',pending:null}, {original:'1:40',applied:'1:70',future:true}
]){
    const raw=JSON.stringify({'1':bad}),e=journalEnvironment(raw);
    e.manager.sync(e.panel,e.state,e.prefs);e.manager.restoreById('1');
    assert.equal(e.writes.length,0);assert.equal(e.read().journal,raw);
}
for(const native of ['1:55',null]){
    const e=journalEnvironment();e.manager.sync(e.panel,e.state,e.prefs);e.setNative(native);
    e.manager.sync(e.panel,e.state,e.prefs);
    assert.deepEqual(JSON.parse(e.read().journal)['1'],{original:native,applied:'1:70'});
    e.manager.restore(e.panel,e.state);
    assert.deepEqual(e.read().heights,native===null?['2:32']:['2:32',native]);
}
{
    const e=journalEnvironment();
    assert.equal(e.manager.externalThickness(e.panel),null,'never-owned heights are not external edits');
    e.manager.sync(e.panel,e.state,e.prefs);
    assert.equal(e.manager.externalThickness(e.panel),null,'our own applied value is not an external edit');
    e.setNative('1:44');assert.equal(e.manager.externalThickness(e.panel),44);
    e.setNative('1:NaN');assert.equal(e.manager.externalThickness(e.panel),null,'damaged native entries are ignored');
    e.setNative(null);assert.equal(e.manager.externalThickness(e.panel),null,'removed panels are ignored');
    e.setJournal('{broken');e.setNative('1:44');assert.equal(e.manager.externalThickness(e.panel),null);
}
for(const restoredFirst of [false,true]){
    const e=journalEnvironment();e.manager.sync(e.panel,e.state,e.prefs);
    e.failJournal(entries=>!Object.hasOwn(entries,'1'));
    if(restoredFirst)e.manager.restore(e.panel,e.state);
    e.setNative('1:55');
    e.manager.restore(e.panel,e.state);
    assert.deepEqual(e.read().heights,['1:55','2:32'],'failed clear must preserve a divergent native edit');
    // A changed profile cannot manufacture ownership after reload.
    e.prefs.panelHeight=80;e.prefs.customHeightEnabled=false;
    const reloaded=e.reload();reloaded.sync(e.panel,{heightApplied:false},e.prefs);
    assert.deepEqual(e.read().heights,['1:55','2:32'],'reload still compares the persisted applied entry, not the current profile');
    e.failJournal(()=>false);reloaded.restoreById('1');
    assert.deepEqual(e.read().heights,['1:55','2:32']);assert.equal(e.read().journal,'{}');
}
for(const interruption of ['native-before','native-after','moving','settle','prepare']){
    const e=journalEnvironment();e.manager.sync(e.panel,e.state,e.prefs);
    assert.deepEqual(JSON.parse(e.read().journal)['1'],{original:'1:40',applied:'1:70'});
    e.prefs.panelHeight=80;
    if(interruption==='native-before')e.failNative(true);
    if(interruption==='native-after')e.failNative('after');
    if(interruption==='settle')e.failJournal(entries=>entries['1']?.applied==='1:80');
    if(interruption==='prepare')e.failJournal(entries=>entries['1']?.pending!==undefined);
    e.manager.sync(e.panel,e.state,e.prefs);
    if(interruption==='moving'){e.prefs.panelHeight=90;e.manager.sync(e.panel,e.state,e.prefs);}
    if(interruption==='settle')e.manager.flush();
    const persisted=JSON.parse(e.read().journal)['1'];
    if(interruption==='prepare'){
        assert.deepEqual(persisted,{original:'1:40',applied:'1:70'});
        assert.deepEqual(e.read().heights,['1:70','2:32'],'no native change without its journal');
    } else assert.deepEqual(persisted,{original:'1:40',applied:'1:70',pending:'1:70'});
    e.failNative(false);e.failJournal(()=>false);
    e.reload().restoreById('1');
    assert.deepEqual(e.read().heights,['2:32','1:40'],'an owned height interrupted at any step restores the native one');
    assert.equal(e.read().journal,'{}');
}
{
    // Dragging the thickness slider: each save waits for the disk, so a drag may save only when it starts and when it rests.
    const e=journalEnvironment();e.manager.sync(e.panel,e.state,e.prefs);e.journalWrites.length=0;
    for(let height=71;height<=82;height++){
        e.prefs.panelHeight=height;e.manager.sync(e.panel,e.state,e.prefs);e.manager.sync(e.panel,e.state,e.prefs);
        assert.equal(e.read().heights[0],`1:${height}`,'the panel follows every step');
        assert.equal(e.manager.externalThickness(e.panel),null,'our own steps are not external edits');
        assert.equal(e.manager.readBaselines()['1'],'1:40');
    }
    assert.equal(e.journalWrites.length,1);assert.equal(e.deferred(),12);
    e.manager.flush();e.manager.flush();e.manager.sync(e.panel,e.state,e.prefs);
    assert.equal(e.journalWrites.length,2);
    assert.deepEqual(JSON.parse(e.read().journal)['1'],{original:'1:40',applied:'1:82'});
    e.manager.restore(e.panel,e.state);assert.deepEqual(e.read().heights,['2:32','1:40']);assert.equal(e.read().journal,'{}');
}
{
    // An edit made in Cinnamon during the drag still belongs to Cinnamon.
    const e=journalEnvironment();e.manager.sync(e.panel,e.state,e.prefs);
    e.prefs.panelHeight=80;e.manager.sync(e.panel,e.state,e.prefs);e.setNative('1:44');
    assert.equal(e.manager.externalThickness(e.panel),44);
    e.manager.restore(e.panel,e.state);assert.deepEqual(e.read().heights,['1:44','2:32']);assert.equal(e.read().journal,'{}');
}
{
    // Cinnamon's own slider: the profile follows, so nothing native changes and the record can wait.
    const e=journalEnvironment();e.manager.sync(e.panel,e.state,e.prefs);e.journalWrites.length=0;
    for(let height=44;height<56;height++){e.setNative(`1:${height}`);e.prefs.panelHeight=height;e.manager.sync(e.panel,e.state,e.prefs);}
    assert.equal(e.journalWrites.length,0);e.manager.flush();
    assert.deepEqual(JSON.parse(e.read().journal)['1'],{original:'1:55',applied:'1:55'});assert.equal(e.journalWrites.length,1);
}
{
    // A refused save keeps the truth in memory and the next sync tries again.
    const e=journalEnvironment();e.manager.sync(e.panel,e.state,e.prefs);e.prefs.panelHeight=80;e.manager.sync(e.panel,e.state,e.prefs);
    e.failJournal(()=>true);e.manager.flush();assert.ok(e.errors.length);assert.equal(e.manager.externalThickness(e.panel),null);
    const asked=e.deferred();e.failJournal(()=>false);e.manager.sync(e.panel,e.state,e.prefs);
    assert.equal(e.deferred(),asked+1);e.manager.flush();
    assert.deepEqual(JSON.parse(e.read().journal)['1'],{original:'1:40',applied:'1:80'});
}
{
    // Two panels moved together keep separate records.
    const e=journalEnvironment(),other={panelId:2},otherState={heightApplied:false};
    e.manager.sync(e.panel,e.state,e.prefs);e.manager.sync(other,otherState,e.prefs);
    for(const height of [80,81]){e.prefs.panelHeight=height;e.manager.sync(e.panel,e.state,e.prefs);e.manager.sync(other,otherState,e.prefs);}
    const crashed=e.read();e.manager.flush();
    assert.deepEqual(JSON.parse(e.read().journal),{'1':{original:'1:40',applied:'1:81'},'2':{original:'2:32',applied:'2:81'}});
    const again=journalEnvironment(crashed.journal,crashed.heights);again.manager.restoreById('1');again.manager.restoreById('2');
    assert.deepEqual(again.read().heights.sort(),['1:40','2:32'],'both come back after a crash in the middle');
}
{
    const e=journalEnvironment();e.failNative(true);e.manager.sync(e.panel,e.state,e.prefs);
    assert.equal(e.state.heightApplied,false);assert.deepEqual(e.read().heights,['1:40','2:32']);
    e.failNative(false);e.reload().restoreById('1');
    assert.deepEqual(e.read().heights,['1:40','2:32']);assert.equal(e.read().journal,'{}');
}
for(const original of ['1:40',null]){
    const e=journalEnvironment(JSON.stringify({'1':original,'2':'2:32'}),['1:70','2:32']);
    assert.equal(e.manager.readBaselines()['1'],original,'public baseline API still flattens legacy and new records');
    e.manager.restoreById('1');
    assert.deepEqual(e.read().heights,original===null?['2:32']:['2:32',original]);
    assert.deepEqual(JSON.parse(e.read().journal),{'2':'2:32'});
}
console.log('OK native height ownership: external edits survive retry/reload, transitions recover on either commit boundary and legacy journals remain readable');
