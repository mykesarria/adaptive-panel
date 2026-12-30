// SPDX-License-Identifier: GPL-3.0-or-later
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const project = path.resolve(__dirname, '..');
const sourceRoot = process.env.AP_PHASE3_SOURCE_ROOT || project;
const modules = new Set(['windowTracker', 'panelSyncCoordinator', 'nativeInteractionCoordinator', 'strutWorkareaManager']);
const filesystem = {...fs, readFileSync(file, ...args) {
    const name = path.basename(String(file), '.js');
    return modules.has(name) ? ts.transpileModule(fs.readFileSync(path.join(sourceRoot, 'src', name + '.ts'), 'utf8'),
        {compilerOptions:{target:ts.ScriptTarget.ES2020}}).outputText : fs.readFileSync(file, ...args);
}};
const fixture = fs.readFileSync(path.join(__dirname, 'test-extension.js'), 'utf8').split(/^test\(/m)[0];
const container = {exports:{}};
vm.runInNewContext(fixture + '\nmodule.exports={environment,Actor,Window,addPanel,setPanelPrefs,setPanelEnabled,state};', {
    require:name=>name === 'node:fs' ? filesystem : require(name), __dirname, process, console, module:container
}, {filename:'workspace-fixture.js'});
const {environment, Actor, Window, addPanel, setPanelPrefs, setPanelEnabled, state} = container.exports;
function test(name, run) { if(process.env.AP_TEST_FILTER && !name.includes(process.env.AP_TEST_FILTER)) return; run(); console.log('OK '+name); }

function twoPanels(windows) {
    const e = environment(), secondary = addPanel(e, {id:2,monitor:1,position:1});
    e.setPanels([e.panel,secondary]);
    e.workspace.windows = windows;
    e.ext.enable();setPanelEnabled(e, '2', true, false);
    for (const id of ['1','2']) setPanelPrefs(e, {adaptiveFullPanelEnabled:true}, id, false);
    e.ext._syncAllPanels(true);
    return e;
}
function largeWindow(monitor, extra={}) {
    return new Window({monitor,maximized_horizontally:true,maximized_vertically:true,
        frame:{x:monitor*1920,y:0,width:1920,height:1040}, ...extra});
}
function policy(e) { return [state(e,'1').fullPanelMode,state(e,'2').fullPanelMode]; }
function close(e) { e.ext.disable();assert.equal(e.sources.size,0);assert.equal(e.errors.length,0);assert.equal(e.ext._signalRegistry.connectionCount,0); }

function workspaceActor(window, ...axes) {
    const actor = new Actor({meta_window:window,origX:0,origY:0});
    const transitions = new Map(axes.map(axis=>[axis,{}]));
    actor.get_transition = axis=>transitions.get(axis) || null;
    return {actor, start(axis){transitions.set(axis,{});}, stop(axis){
        transitions.delete(axis);actor.emit('transition-stopped::'+axis,axis,false);
    }};
}
function runTimeout(e, id) {
    const job = e.sources.get(id);
    assert.ok(id && job);e.sources.delete(id);assert.equal(job.fn(),false);e.flush();
}

test('minimizing a transient ancestor releases only its descendant monitor through native events',()=>{
    for (const fullscreen of [false,true]) for (const depth of [1,2]) {
        const parent = new Window({monitor:0}), unrelated = largeWindow(0);
        const middle = new Window({monitor:0,type:2});middle.get_transient_for=()=>parent;
        const child = largeWindow(1, {type:1,fullscreen});child.get_transient_for=()=>depth===2?middle:parent;
        // Muffin includes minimized transient ancestors in showing_on_its_workspace().
        child.showing_on_its_workspace=()=>!parent.minimized && !middle.minimized;
        child.is_hidden=()=>!child.showing_on_its_workspace();
        const e = twoPanels([parent,middle,unrelated,child]);
        assert.deepEqual(policy(e),[true,true]);
        const snapshotCount = e.ext._metrics.windowSnapshotBuilds;
        parent.minimized=true;parent.emit('notify::minimized');e.globalObj.window_manager.emit('minimize');e.flush();
        assert.deepEqual(policy(e),[true,false],'a hidden child must not retain full-panel mode on the second monitor');
        assert.ok(e.ext._metrics.windowSnapshotBuilds>snapshotCount,'the native minimize event invalidates the shared snapshot');
        parent.minimized=false;parent.emit('notify::minimized');e.globalObj.window_manager.emit('unminimize');e.flush();
        assert.deepEqual(policy(e),[true,true],'unminimize restores the descendant monitor without changing the unrelated panel');
        middle.minimized=true;middle.emit('notify::minimized');e.globalObj.window_manager.emit('minimize');e.flush();
        assert.deepEqual(policy(e),depth===2?[true,false]:[true,true]);
        close(e);
    }
});

test('transient eligibility stays independent of Overview paint and tolerates retired parents',()=>{
    const parent = new Window(), child = largeWindow(1,{type:1});child.get_transient_for=()=>parent;
    const e = twoPanels([parent,child]);
    child.showing=false;child.emit('size-changed');e.flush();
    assert.deepEqual(policy(e),[false,true],'paint visibility must not erase the logical desktop mode');
    parent.is_finalized=()=>true;
    Object.defineProperty(parent,'minimized',{configurable:true,get(){assert.fail('a finalized ancestor cannot be read');}});
    child.emit('size-changed');e.flush();assert.deepEqual(policy(e),[false,false]);
    parent.is_finalized=()=>false;
    Object.defineProperty(parent,'minimized',{value:false,configurable:true});
    parent.get_transient_for=()=>child;
    child.emit('size-changed');e.flush();assert.deepEqual(policy(e),[false,false],'a malformed transient cycle must not hang the shell');
    parent.get_transient_for=()=>null;
    child.emit('size-changed');e.flush();assert.deepEqual(policy(e),[false,true]);
    close(e);
});

test('sticky windows and workspace switches keep monitor policies and reservations isolated',()=>{
    const primary = largeWindow(0), secondary = largeWindow(1,{workspace:1});secondary.sticky=true;
    secondary.located_on_workspace=ws=>secondary.sticky || secondary.workspace===ws.index;
    const e = twoPanels([primary,secondary]);
    // Meta.Workspace.list_windows() includes sticky windows, including secondary
    // monitor windows under workspaces-only-on-primary.
    e.workspace.list_windows=function(){return this.windows.filter(w=>w===secondary?secondary.located_on_workspace(this):w.workspace===this.index);};
    e.ext._syncAllPanels(true);assert.deepEqual(policy(e),[true,true]);
    function change(index, early=false) {
        e.globalObj.window_manager.emit(early?'switch-workspace-complete':'switch-workspace');
        e.workspace.index=index;e.globalObj.workspace_manager.emit('active-workspace-changed');
        e.globalObj.window_manager.emit(early?'switch-workspace':'switch-workspace-complete');
        const id=e.ext._nativeInteractionCoordinator.workspaceSettleSourceId,job=e.sources.get(id);assert.ok(job);
        e.sources.delete(id);assert.equal(job.fn(),false);e.flush();
        assert.equal(e.ext._panelOwnership.isCinnamonOwned(),false);
    }
    change(1,true);assert.deepEqual(policy(e),[false,true]);
    const secondaryHelper=state(e,'2').strutActor;
    change(0);assert.deepEqual(policy(e),[true,true]);
    assert.equal(state(e,'2').strutActor,secondaryHelper,'an unaffected secondary reservation is reused across workspace changes');
    secondary.sticky=false;secondary.emit('workspace-changed');e.flush();assert.deepEqual(policy(e),[true,false]);
    secondary.monitor=0;secondary.frame={x:0,y:0,width:1920,height:1040};secondary.emit('monitor-changed');e.flush();
    assert.deepEqual(policy(e),[true,false]);
    change(1);assert.deepEqual(policy(e),[true,false]);
    primary.minimized=true;primary.emit('notify::minimized');e.globalObj.window_manager.emit('minimize');e.flush();
    assert.deepEqual(policy(e),[true,false],'a different workspace window cannot change the destination monitor policy');
    close(e);
});

test('workspace animation interruption restores queued profile geometry and the topology reservation',()=>{
    const e=twoPanels([largeWindow(0)]);
    const first=workspaceActor(new Window({workspace:0}),'x','y');
    const second=workspaceActor(new Window({workspace:1}),'x');
    const unrelated=workspaceActor(new Window({workspace:1}),'x');
    delete unrelated.actor.origX;delete unrelated.actor.origY;
    e.setActors([first.actor,second.actor,unrelated.actor]);
    setPanelPrefs(e,{adaptiveFullPanelEnabled:false,edgeOffsetEnabled:true,edgeMargin:12,
        overlapControlEnabled:true,allowWindowOverlap:false});
    const reservation=state(e).strutActor,reserved=()=>[state(e).strutActor===reservation,state(e).reservationPixels,reservation.is_destroyed()];
    assert.ok(reservation);assert.equal(e.actor.y,1028);assert.deepEqual(reserved(),[true,52,false]);
    const wm=e.globalObj.window_manager,c=e.ext._nativeInteractionCoordinator;
    wm.emit('kill-switch-workspace');
    wm.emit('switch-workspace',0,1);
    e.workspace.index=1;e.globalObj.workspace_manager.emit('active-workspace-changed');
    e.layout.emit('monitors-changed');
    setPanelPrefs(e,{edgeMargin:27});
    runTimeout(e,c.panelTopologySettleSourceId);
    assert.deepEqual(reserved(),[true,52,false],'topology defers replacing its old reservation, and windows keep it until then');
    first.stop('x');e.flush();
    assert.equal(c.snapshot().workspaceSwitching,true,'the other axis still owns the panel');
    first.stop('y');e.flush();
    assert.equal(c.snapshot().workspaceSwitching,true,'the other workspace actor still owns the panel');
    second.actor.destroy();e.flush();
    assert.equal(c.snapshot().workspaceSwitching,false,'destroyed and canceled transitions finish without native completion');
    assert.equal(e.actor.y,1028,'the normal settle still protects the shell');
    runTimeout(e,c.workspaceSettleSourceId);
    runTimeout(e,c.rebuildSourceId);
    assert.equal(e.actor.y,1013);
    assert.ok(state(e).strutActor);assert.equal(state(e).reservationPixels,67);
    assert.equal(e.ext._panelOwnership.isCinnamonOwned(),false);
    assert.equal(e.ext._signalRegistry.groups.has('workspace-animation'),false);
    close(e);
});

test('an idle workspace animation can recover once without promoting stale markers to a later switch',()=>{
    const e=twoPanels([]), wm=e.globalObj.window_manager,c=e.ext._nativeInteractionCoordinator;
    const moving=workspaceActor(new Window());
    e.setActors([moving.actor]);
    wm.emit('switch-workspace',0,1);e.flush();
    assert.equal(c.snapshot().workspaceSwitching,false,'Cinnamon left markers after canceling both axes');
    runTimeout(e,c.workspaceSettleSourceId);
    wm.emit('switch-workspace',1,2);e.flush();
    assert.equal(c.snapshot().workspaceSwitching,true,'the stale marker alone is no evidence about the second switch');
    wm.emit('switch-workspace-complete');runTimeout(e,c.workspaceSettleSourceId);
    wm.emit('switch-workspace-complete');
    moving.start('x');wm.emit('switch-workspace',2,3);e.flush();
    assert.equal(c.snapshot().workspaceSwitching,true,'an old reentrant latch cannot release a running animation');
    wm.emit('switch-workspace-complete');e.flush();
    assert.equal(c.snapshot().workspaceSwitching,true,'a late completion cannot release the running animation');
    moving.stop('x');moving.start('x');e.flush();
    assert.equal(c.snapshot().workspaceSwitching,true,'a replacement transition is observed after native signal dispatch');
    moving.stop('x');e.flush();
    assert.equal(c.snapshot().workspaceSwitching,false);
    close(e);
});
