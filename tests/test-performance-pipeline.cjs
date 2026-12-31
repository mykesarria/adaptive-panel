// SPDX-License-Identifier: GPL-3.0-or-later
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const sourceRoot = process.env.AP_PERFORMANCE_SOURCE_ROOT || path.join(__dirname, '../src');
const fixture = fs.readFileSync(path.join(__dirname, 'test-extension.js'), 'utf8').split(/^test\(/m)[0]
    .replace("const code=fs.readFileSync(path.join(root,name+'.js'),'utf8');", 'const code=readRuntime(name);');
const moduleFixture = {exports:{}};
vm.runInNewContext(fixture + '\nmodule.exports={environment,finishRounding,addPanel,Actor,Window,SignalObject,setPanelPrefs,setPanelEnabled};',
    {require,__dirname,process,console,module:moduleFixture,readRuntime:name=>ts.transpileModule(
        fs.readFileSync(path.join(sourceRoot, name+'.ts'),'utf8'),
        {compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.None}}).outputText},
    {filename:'performance-pipeline-fixture.js'});
const {environment,finishRounding,addPanel,Actor,Window,SignalObject,setPanelPrefs,setPanelEnabled} = moduleFixture.exports;
function test(name,fn) {if(process.env.AP_TEST_FILTER&&!name.includes(process.env.AP_TEST_FILTER))return;fn();console.log('OK '+name);}
function finishProfile(e) {
    const coordinator=e.ext._nativeInteractionCoordinator,id=coordinator.profileSettleSourceId;
    assert.ok(id);const job=e.sources.get(id);e.sources.delete(id);assert.equal(job.fn(),false);e.flush();
}
function updateProfile(e,id,patch) {
    const doc=JSON.parse(e.ext.panelProfilesJson);Object.assign(doc.profiles[id].values,patch);
    e.ext.settings.setExternalValue('panel-profiles-json',JSON.stringify(doc));
}
function trackedPanels(e) {
    const seen=[],sync=e.ext._panelSyncCoordinator.syncPanel.bind(e.ext._panelSyncCoordinator);
    e.ext._panelSyncCoordinator.syncPanel=(panel,...args)=>{seen.push(String(panel.panelId));return sync(panel,...args);};return seen;
}
function twoPanels() {
    const e=environment(),other=addPanel(e,{id:2,monitor:1});e.setPanels([e.panel,other]);e.ext.enable();
    setPanelEnabled(e,'2',true);e.flush();return e;
}

test('performance pipeline: contact, resize and diagnostics skip executable discovery; explicit menu sync stays fresh',()=>{
    const e=environment(),win=new Window();e.workspace.windows=[win];e.ext.enable();e.flush();
    const apps=e.imports.gi.Cinnamon.AppSystem.get_default(),original=apps.lookup_app;let lookups=0;
    apps.lookup_app=(...args)=>{lookups++;return original(...args);};
    for(let i=0;i<60;i++){win.frame.x++;win.emit('position-changed');e.flush();}
    for(let i=0;i<60;i++){win.frame.width++;win.emit('size-changed');e.globalObj.window_manager.emit('size-changed');e.flush();}
    e.globalObj.window_manager.emit('map');e.flush();
    e.globalObj.window_manager.emit('destroy');e.flush();
    const masks=e.load('updateScheduler');e.ext._syncAllPanels(false,masks.DIRTY_DIAGNOSTICS);
    assert.equal(lookups,0,'window geometry and layout updates must not probe menu executables');
    e.setProgramAvailable('gnome-system-monitor',false);e.ext._syncAllPanels(true);
    assert.ok(lookups>0);assert.equal(e.panel._context_menu.items.some(item=>item.label==='Open Process Manager'),false);
    e.setProgramAvailable('gnome-system-monitor',true);e.ext._onPanelMenuSettingsChanged();
    assert.equal(e.panel._context_menu.items.some(item=>item.label==='Open Process Manager'),true);
    e.ext.disable();assert.equal(e.errors.length,0);assert.equal(e.sources.size,0);
});

test('performance pipeline: resize reuses stationary windows and focus only refreshes indicators',()=>{
    const e=environment();
    const windows=Array.from({length:40},()=>new Window());
    e.workspace.windows=windows;
    e.ext.enable();
    setPanelPrefs(e,{windowIndicatorsEnabled:true,adaptiveFullPanelEnabled:true});
    e.flush();
    const metrics=e.ext._metrics, started=metrics.windowSnapshotBuilds;
    let rectReads=0, otherReads=0, indicatorPasses=0, fullStylePasses=0;
    for(const win of windows) {
        const getRect=win.get_frame_rect.bind(win);
        win.get_frame_rect=()=>{rectReads++;if(win!==windows[0])otherReads++;return {...getRect()};};
    }
    const engine=e.ext._styleEngine;
    const indicators=engine.syncFocusedIndicators.bind(engine);
    engine.syncFocusedIndicators=(...args)=>{indicatorPasses++;return indicators(...args);};
    const style=engine.sync.bind(engine);
    engine.sync=(...args)=>{fullStylePasses++;return style(...args);};
    const resized=windows[0];
    for(let i=0;i<12;i++) {
        resized.frame={...resized.frame,width:700+i};
        resized.emit('size-changed');
        e.globalObj.window_manager.emit('size-changed',{meta_window:resized});
        e.flush();
    }
    assert.equal(metrics.windowSnapshotBuilds,started,'ordinary resize must reuse the current window inventory');
    assert.equal(otherReads,0,'only the resized window requires another native frame read');
    // The window and the window manager both report each resize; each report
    // reads the one frame instead of running a sync pass.
    assert.ok(rectReads<=24,`at most one frame read per resize report (${rectReads})`);
    const readsAfterResize=rectReads;
    for(let i=0;i<12;i++) {
        e.setFocusWindow(windows[i]);
        e.globalObj.display.emit('notify::focus-window');
        e.globalObj.display.emit('restacked');
        e.flush();
    }
    assert.equal(metrics.windowSnapshotBuilds,started);
    assert.equal(rectReads,readsAfterResize,'focus must not query window frames');
    assert.equal(indicatorPasses,12);
    assert.equal(fullStylePasses,0);
    resized.maximized_horizontally=resized.maximized_vertically=true;
    e.globalObj.window_manager.emit('size-changed',{get_meta_window:()=>resized});
    e.flush();
    assert.equal(e.ext._panelStates.get('1').fullPanelMode,true,'global actor resize still sees maximize flags');
    e.ext.disable();
    assert.equal(e.errors.length,0);
});

test('performance pipeline: indicator focus updates only buttons whose layout state changed',()=>{
    const e=environment();
    const zone=new Actor();
    e.actor.add_child(zone);
    e.panel._leftBox=zone;
    const buttons=Array.from({length:12},()=>{
        const actor=new Actor({styleClass:'grouped-window-list-item-box',width:48,height:40});
        actor._delegate={groupState:{metaWindows:[new Window()]}};
        zone.add_child(actor);
        return actor;
    });
    e.ext.enable();
    setPanelPrefs(e,{windowIndicatorsEnabled:true,windowIndicatorFocusedOpacity:100,windowIndicatorOpenOpacity:35});
    buttons[0].pseudos.add('focus');
    e.ext._syncAllPanels(true);
    e.flush();
    const style=e.ext._styleEngine, changed=[];
    const paint=style._styleWindowItem.bind(style);
    style._styleWindowItem=(record,...args)=>{changed.push(record.actor);return paint(record,...args);};
    const inventory=style._getReachableCurrentActors.bind(style);
    let inventories=0;
    style._getReachableCurrentActors=(...args)=>{inventories++;return inventory(...args);};
    const search=style._findWindowItems.bind(style);
    style._findWindowItems=(...args)=>{inventories++;return search(...args);};
    buttons[0].pseudos.delete('focus');
    buttons[1].pseudos.add('focus');
    e.globalObj.display.emit('notify::focus-window');
    e.globalObj.display.emit('restacked');
    e.flush();
    assert.equal(inventories,0);
    assert.deepEqual(changed,buttons.slice(0,2));
    assert.match(style._windowIndicators.get(buttons[1]).markers[0].style,/1\.000/);
    e.globalObj.display.emit('restacked');
    e.flush();
    assert.equal(changed.length,2);
    e.ext.disable();
});

test('performance pipeline: window rounding skips focus and only reconciles a known resized actor',()=>{
    const e=environment();
    const windows=Array.from({length:12},()=>new Window());
    const actors=windows.map(meta_window=>new Actor({meta_window}));
    e.workspace.windows=windows;
    e.setActors(actors);
    e.ext.enable();
    e.ext.windowCornersEnabled=true;
    e.ext._syncWindowRounder();
    e.flush();
    const rounder=e.ext._rounder;
    finishRounding(e);
    assert.ok(actors.every(actor=>actor.effects.size===1));
    const enumerate=rounder._actors.bind(rounder), update=rounder._updateFrame.bind(rounder);
    let enumerations=0, frames=[];
    rounder._actors=()=>{enumerations++;return enumerate();};
    rounder._updateFrame=record=>{frames.push(record.win);return update(record);};
    e.globalObj.display.emit('notify::focus-window');
    e.globalObj.display.emit('restacked');
    e.flush();
    assert.equal(enumerations,0);
    assert.equal(frames.length,0);
    windows[0].emit('size-changed');
    e.globalObj.window_manager.emit('size-changed',actors[0]);
    windows[1].emit('size-changed');
    e.flush();
    assert.equal(enumerations,0);
    assert.deepEqual(frames,windows.slice(0,2));
    windows[0].maximized_horizontally=true;
    e.globalObj.window_manager.emit('size-changed',actors[0]);
    e.flush();
    assert.equal(rounder._records.get(actors[0]).effect,null);
    assert.equal(enumerations,0);
    e.globalObj.window_manager.emit('size-changed');
    e.flush();
    assert.equal(enumerations,1,'an unknown actor still requires a full reconciliation');
    e.ext.disable();
    assert.equal(e.sources.size,0);
});

test('performance pipeline: selecting migrated panels never reconstructs legacy editor values',()=>{
    const e=twoPanels(),original=e.ext._legacyPanelValues.bind(e.ext);let reads=0;
    e.ext._legacyPanelValues=()=>{reads++;return original();};
    for(let i=0;i<120;i++)e.ext._getTargetPanels();assert.equal(reads,0);
    const doc=JSON.parse(e.ext.panelProfilesJson);doc.profiles['1'].values.normalOpacity=24;
    e.ext._onProfilesChanged(JSON.stringify(doc));assert.equal(e.ext._getPanelProfile(e.panel).values.normalOpacity,24);
    assert.equal(reads,0,'a portable profile remains sovereign over legacy scalar values');
    e.ext.disable();assert.equal(e.errors.length,0);assert.equal(e.sources.size,0);
});

test('performance pipeline: local profile applies and settles only its panel; independent edits coalesce without loss',()=>{
    const e=twoPanels(),seen=trackedPanels(e),other=e.ext._panelStates.get('2');
    const before={style:other.lastStyle,signature:other.lastProfileSignature,writes:other.actor.styleWrites};
    updateProfile(e,'1',{normalOpacity:28});assert.deepEqual(seen,['1']);
    finishProfile(e);assert.deepEqual(seen,['1','1']);
    assert.equal(other.lastStyle,before.style);assert.equal(other.lastProfileSignature,before.signature);assert.equal(other.actor.styleWrites,before.writes);
    seen.length=0;updateProfile(e,'1',{normalOpacity:34});
    const retired=e.sources.get(e.ext._nativeInteractionCoordinator.profileSettleSourceId);
    updateProfile(e,'2',{normalOpacity:61});assert.equal(retired.fn(),false,'a retired timer cannot consume newer targets');
    assert.deepEqual(seen,['1','2']);finishProfile(e);assert.deepEqual(seen,['1','2','1','2']);
    assert.equal(e.ext._panelStates.get('1').lastOpacity,34);assert.equal(other.lastOpacity,61);
    seen.length=0;e.ext._onProfilesChanged(e.ext.panelProfilesJson);assert.deepEqual(seen,[]);
    assert.equal(e.ext._nativeInteractionCoordinator.profileSettleSourceId,0,'identical profile data adds no settled work');
    e.ext.disable();assert.equal(e.errors.length,0);assert.equal(e.sources.size,0);
});

test('performance pipeline: lightweight menu checks retire replaced/removed menus; opening refreshes executable availability',()=>{
    const e=environment();
    function menuSignals(menu) {
        const emitter=new SignalObject();menu.connect=emitter.connect.bind(emitter);menu.disconnect=emitter.disconnect.bind(emitter);
        menu.emit=emitter.emit.bind(emitter);return emitter;
    }
    const oldMenu=e.panel._context_menu,oldSignals=menuSignals(oldMenu);e.ext.enable();e.flush();
    const apps=e.imports.gi.Cinnamon.AppSystem.get_default(),original=apps.lookup_app;let lookups=0;
    apps.lookup_app=(...args)=>{lookups++;return original(...args);};
    const retired=[...oldSignals._signals.values()].find(signal=>signal.name==='open-state-changed').cb;
    e.setProgramAvailable('gnome-system-monitor',false);oldMenu.emit('open-state-changed',true);
    assert.equal(oldMenu.items.some(item=>item.label==='Open Process Manager'),false);assert.equal(lookups,2,'one lookup per known process manager');
    retired(oldMenu,true);assert.equal(lookups,2,'a disconnected callback cannot revalidate the successor record');
    e.setProgramAvailable('gnome-system-monitor',true);oldMenu.emit('open-state-changed',true);
    assert.equal(oldMenu.items.some(item=>item.label==='Open Process Manager'),true);
    const nextMenu=new oldMenu.constructor(),nextSignals=menuSignals(nextMenu);e.panel._context_menu=nextMenu;
    e.ext._syncAllPanels(false,e.load('updateScheduler').DIRTY_WINDOW_CONTACT);
    assert.ok(nextMenu.items.some(item=>item.label==='Customize panel'));assert.equal(oldSignals._signals.size,0);
    e.setPanels([]);e.ext._syncAllPanels(false,e.load('updateScheduler').DIRTY_DIAGNOSTICS);
    assert.equal(e.ext._panelContextMenuIntegration.entries.size,0);assert.equal(nextSignals._signals.size,0);
    e.ext.disable();assert.equal(e.errors.length,0);assert.equal(e.sources.size,0);
});

test('performance pipeline: icon-theme changes reuse theme refresh and release their signal on disable',()=>{
    const e=environment(),theme=new SignalObject();e.imports.gi.Gtk.IconTheme.get_default=()=>theme;e.ext.enable();e.flush();
    const retired=[...theme._signals.values()].find(signal=>signal.name==='changed')?.cb;assert.ok(retired);
    theme.emit('changed');assert.equal(e.ext._themeDirty,true);
    const coordinator=e.ext._nativeInteractionCoordinator,id=coordinator.rebuildSourceId,job=e.sources.get(id);assert.ok(job);
    e.sources.delete(id);assert.equal(job.fn(),false);e.flush();assert.equal(e.ext._themeDirty,false);
    e.ext.disable();assert.equal(theme._signals.size,0);retired(theme);
    assert.equal(coordinator.rebuildSourceId,0);assert.equal(e.sources.size,0);assert.equal(e.errors.length,0);
});

test('performance pipeline: profile enable/disable cleanup remains isolated and generic settle keeps all pending work',()=>{
    const e=twoPanels(),seen=trackedPanels(e),doc=JSON.parse(e.ext.panelProfilesJson);
    doc.profiles['2'].enabled=false;e.ext.settings.setExternalValue('panel-profiles-json',JSON.stringify(doc));
    assert.equal(e.ext._panelStates.has('2'),false);assert.deepEqual(seen,[]);finishProfile(e);assert.deepEqual(seen,[]);
    doc.profiles['2'].enabled=true;e.ext.settings.setExternalValue('panel-profiles-json',JSON.stringify(doc));
    assert.deepEqual(seen,['2']);finishProfile(e);assert.deepEqual(seen,['2','2']);
    seen.length=0;updateProfile(e,'1',{normalOpacity:41});e.ext._nativeInteractionCoordinator.scheduleProfileSettledSync();
    finishProfile(e);assert.deepEqual(seen,['1','1','2'],'a generic native settle may not drop untargeted work');
    e.ext.disable();assert.equal(e.errors.length,0);assert.equal(e.sources.size,0);
});

test('performance pipeline: removing and recreating a profile during settle uses its current panel state',()=>{
    const e=twoPanels(),seen=trackedPanels(e);updateProfile(e,'2',{normalOpacity:39});
    const retired=e.sources.get(e.ext._nativeInteractionCoordinator.profileSettleSourceId),oldState=e.ext._panelStates.get('2');
    const doc=JSON.parse(e.ext.panelProfilesJson);delete doc.profiles['2'];
    e.ext.settings.setExternalValue('panel-profiles-json',JSON.stringify(doc));
    assert.equal(e.ext._panelStates.has('2'),false,'deleting the profile retires its applied state');
    const recreated=JSON.parse(e.ext.panelProfilesJson);recreated.profiles['2'].enabled=true;recreated.profiles['2'].values.normalOpacity=58;
    e.ext.settings.setExternalValue('panel-profiles-json',JSON.stringify(recreated));
    assert.notEqual(e.ext._panelStates.get('2'),oldState);assert.equal(retired.fn(),false);
    finishProfile(e);assert.deepEqual(seen,['2','2','2']);assert.equal(e.ext._panelStates.get('2').lastOpacity,58);
    assert.equal(e.ext._panelStates.get('1').lastOpacity,75);e.ext.disable();assert.equal(e.errors.length,0);assert.equal(e.sources.size,0);
});

test('performance pipeline: profile updates retain native ownership during panel editing and Overview',()=>{
    for(const mode of ['panel-edit','shell:overview']) {
        const e=twoPanels();
        if(mode==='panel-edit')e.settings.set_boolean('panel-edit-mode',true);
        else e.main.overview.emit('showing');
        assert.ok(e.ext._panelOwnership.nativeReasons.includes(mode));
        updateProfile(e,'1',{normalOpacity:42,customWidthEnabled:true,widthMode:'fixed',widthPixels:540});
        if(e.ext._nativeInteractionCoordinator.profileSettleSourceId)finishProfile(e);
        assert.ok(e.ext._panelOwnership.nativeReasons.includes(mode),'profile application cannot release Cinnamon ownership');
        assert.equal(e.ext._panelStates.get('1').lastOpacity,42);assert.equal(e.actor.width,540);
        e.ext.disable();assert.equal(e.errors.length,0);assert.equal(e.sources.size,0);
    }
});

test('performance pipeline: style-changed during sync does not re-queue, and non-content zone updates skip geometry/strut',()=>{
    const e=environment(),zone=new Actor({width:120,height:40});
    e.actor.add_child(zone);e.panel._leftBox=zone;
    e.ext.enable();
    setPanelPrefs(e,{windowIndicatorsEnabled:true,normalOpacity:75,adaptiveEnabled:true,windowOpacity:90});
    e.flush();
    const beforeSyncs=e.ext._metrics.syncPasses;
    const origSetStyle=e.actor.set_style.bind(e.actor);
    e.actor.set_style=style=>{origSetStyle(style);e.actor.emit('style-changed');};
    updateProfile(e,'1',{normalOpacity:62});
    assert.equal(e.ext._metrics.syncPasses,beforeSyncs+1,'synchronous style-changed during sync must not schedule a duplicate pass');
    e.flush();
    assert.equal(e.ext._metrics.syncPasses,beforeSyncs+1);
    let heightSyncs=0,strutSyncs=0,styleSyncs=0,allocationSyncs=0,treeWalks=0;
    const hSync=e.ext._panelHeightManager.sync.bind(e.ext._panelHeightManager);
    e.ext._panelHeightManager.sync=(...args)=>{heightSyncs++;return hSync(...args);};
    const sSync=e.ext._strutWorkareaManager.sync.bind(e.ext._strutWorkareaManager);
    e.ext._strutWorkareaManager.sync=(...args)=>{strutSyncs++;return sSync(...args);};
    const stSync=e.ext._styleEngine.sync.bind(e.ext._styleEngine);
    e.ext._styleEngine.sync=(...args)=>{styleSyncs++;return stSync(...args);};
    const aSync=e.ext._styleEngine.syncAllocation.bind(e.ext._styleEngine);
    e.ext._styleEngine.syncAllocation=(...args)=>{allocationSyncs++;return aSync(...args);};
    const getActors=e.ext._styleEngine._getReachableCurrentActors.bind(e.ext._styleEngine);
    e.ext._styleEngine._getReachableCurrentActors=(...args)=>{treeWalks++;return getActors(...args);};
    const findItems=e.ext._styleEngine._findWindowItems.bind(e.ext._styleEngine);
    e.ext._styleEngine._findWindowItems=(root,found,depth=0)=>{if(depth===0)treeWalks++;return findItems(root,found,depth);};
    const beforeWrites=e.ext._metrics.geometryWrites;
    zone.emit('allocation-changed');e.flush();
    assert.equal(styleSyncs,0,'allocation must skip full decoration');
    assert.equal(allocationSyncs,1,'allocation still refreshes size-dependent decoration');
    assert.equal(treeWalks,1,'an unchanged window list needs only one tree traversal');
    assert.equal(heightSyncs,0,'non-content zone allocation must not recompute height policy');
    assert.equal(strutSyncs,0,'non-content zone allocation must not recompute struts');
    assert.equal(e.ext._metrics.geometryWrites,beforeWrites,'non-content zone allocation must not write geometry');
    setPanelPrefs(e,{customWidthEnabled:true,widthMode:'content'});
    heightSyncs=0;strutSyncs=0;
    zone.emit('allocation-changed');e.flush();
    assert.ok(heightSyncs>=1&&strutSyncs>=1,'content-mode zone allocation must recompute geometry and struts');
    e.ext.disable();assert.equal(e.errors.length,0);assert.equal(e.sources.size,0);
});

test('performance pipeline: a dock slide only observes changes to local zone geometry',()=>{
    const e=environment(),zone=new Actor({width:120,height:40});
    const local={x1:0,y1:0,x2:120,y2:40};
    zone._allocationOverride=()=>local;
    e.actor.add_child(zone);e.panel._leftBox=zone;
    e.settings.values['panels-autohide']=['1:intel'];
    e.ext.enable();
    setPanelPrefs(e,{customWidthEnabled:true,widthMode:'content'});
    e.flush();
    e.actor.get_transition=axis=>axis==='y'?{}:null;
    const before=e.ext._metrics.updateRequests;
    for(let i=0;i<12;i++)zone.emit('allocation-changed',{...local});
    assert.equal(e.ext._metrics.updateRequests,before,'absolute movement must not remeasure unchanged applets');
    zone.emit('allocation-changed',{...local,x2:160});
    assert.equal(e.ext._metrics.updateRequests,before+1,'a real zone size change must still queue remeasurement');
    e.ext.disable();assert.equal(e.errors.length,0);assert.equal(e.sources.size,0);
});

test('performance pipeline: a zone that moves during the slide is noticed when Cinnamon reuses the box of its signal',()=>{
    const e=environment(),zone=new Actor({width:120,height:40});
    zone._allocationOverride=()=>({x1:72,y1:0,x2:192,y2:40});
    e.actor.add_child(zone);e.panel._leftBox=zone;
    e.settings.values['panels-autohide']=['1:intel'];
    e.ext.enable();
    setPanelPrefs(e,{customWidthEnabled:true,widthMode:'content'});
    e.flush();
    e.actor.get_transition=axis=>axis==='y'?{}:null;
    // Muffin 6.6 passes a box that lives only during the signal; the next one is written over it.
    const box={x1:72,y1:0,x2:192,y2:40};
    zone.emit('allocation-changed',box);
    const before=e.ext._metrics.updateRequests;
    Object.assign(box,{x1:76,x2:196});
    zone.emit('allocation-changed',box);
    assert.equal(e.ext._metrics.updateRequests,before+1,'the new place of the zone must be measured');
    zone.emit('allocation-changed',box);
    assert.equal(e.ext._metrics.updateRequests,before+1,'the same place asks for nothing');
    e.ext.disable();assert.equal(e.errors.length,0);assert.equal(e.sources.size,0);
});
