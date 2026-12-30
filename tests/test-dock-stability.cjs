// SPDX-License-Identifier: GPL-3.0-or-later
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const asModule = require('./as-module.cjs');

function environment(edge = 'bottom', nativeMode = 'false') {
    let allocating = false, editing = false, enabled = true, busy = false, owned = false;
    let monitor = {x:0,y:0,width:1920,height:1080};
    const timers = new Map(), updates = [], modules = {};
    const metrics = {fastGeometryRepairs:0,selfHeals:0,geometryWrites:0,ownershipBoundaryRepairs:0};
    const parent = {relayouts:0,queue_relayout() { assert.equal(allocating,false); this.relayouts++; }};
    const horizontal = ['top','bottom'].includes(edge);
    const desired = horizontal ? {x:600,y:1028,width:720,height:40} : {x:12,y:180,width:40,height:720};
    const signals = new Map();
    const actor = {...desired,connect(){return 1;},
        get allocation() { return this.box || {x1:this.x,y1:this.y,x2:this.x+this.width,y2:this.y+this.height}; },
        get_parent:()=>parent, get_transition:()=>null,
        set_size(w,h) { assert.equal(allocating,false);this.width=w;this.height=h;emit('notify::width');emit('notify::height'); },
        set_position(x,y) { assert.equal(allocating,false);this.x=x;this.y=y;emit('notify::x');emit('notify::y'); },
        remove_clip() { assert.equal(allocating,false); }, visible:true
    };
    const panel = {panelId:1,monitorIndex:0,panelPosition:{top:0,bottom:1,left:2,right:3}[edge],actor};
    const state = {panelId:'1',actor,geometryApplied:true,geometryRepairing:false,lastDesiredGeometryRect:desired,
        lastDesiredGeometryContext:{x:0,y:0,width:1920,height:1080,scale:1,monitorIndex:0,panelPosition:panel.panelPosition},
        lastMonitorIndex:0,lastPanelPosition:edge,profile:{values:{customWidthEnabled:true,widthMode:'content'}}};
    function emit(signal, ...args) { for(const cb of signals.get(signal) || []) cb(actor,...args); }
    let serial = 0;
    const imports = {
        mainloop:{timeout_add(_delay,fn) { const id=++serial;timers.set(id,fn);return id; },source_remove:id=>timers.delete(id)},
        ui:{main:{getPanels:()=>[panel]},panel:{PanelLoc:{top:0,bottom:1,left:2,right:3}},
            dnd:{isDragging:()=>busy},popupMenu:{},tooltips:{}},
        gi:{Cinnamon:{},Clutter:{ModifierType:{BUTTON1_MASK:256,BUTTON2_MASK:512}},St:{TextDirection:{RTL:1}}}
    };
    const global = {ui_scale:1,get_pointer:()=>[0,0,0],settings:{get_strv:()=>[`1:${nativeMode}`],get_boolean:()=>editing},
        display:{get_monitor_geometry:()=>monitor}};
    function load(name) {
        if (modules[name]) return modules[name];
        const source = fs.readFileSync(path.join(__dirname,'../src',name+'.ts'),'utf8');
        const script = ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.None}}).outputText;
        const context={module:{exports:{}},imports,global,require:id=>load(id.slice(2))};
        vm.runInNewContext(asModule(script),context,{filename:name+'.js'});
        return modules[name]=context.module.exports;
    }
    const geometry = new (load('panelGeometryManager').PanelGeometryManager)({
        metrics,isEnabled:()=>enabled,isSyncing:()=>false,isPanelEditModeActive:()=>editing,
        isHorizontalPanel:()=>horizontal,panelPositionName:()=>edge,isSupportedPanel:()=>true,
        strutWorkareaManager:{getNativeAutohideMode:()=>nativeMode},panelHeightManager:{getNativeThickness:()=>40},
        getPanels:()=>[panel],getPanelState:()=>state,panelKey:()=> '1',cancelAutohideReconcile(){},
        scheduleAutohideReconcile(){},scheduleRebuild(){},onError:message=>assert.fail(message)
    });
    const observer = new (load('panelRuntimeObserver').PanelRuntimeObserver)({
        metrics,panelGeometryManager:geometry,isEnabled:()=>enabled,isSyncing:()=>false,
        isPanelEditModeActive:()=>editing,isCinnamonOwned:()=>owned,panelKey:()=> '1',
        signals:{disconnectGroup(){},connect(_actor,name,cb) { if(!signals.has(name))signals.set(name,[]);signals.get(name).push(cb); }},
        queueUpdate:(...args)=>updates.push(args),geometryReservationMask:3,styleGeometryDiagnosticsMask:7
    });
    observer.watchPanelActor(panel,state);
    return {actor,panel,state,parent,geometry,observer,metrics,timers,updates,load,
        setMonitor:value=>monitor=value,
        setBusy:value=>busy=value,setEditing:value=>{editing=value;owned=value;},setOwned:value=>owned=value,
        stop:()=>enabled=false,emit,
        allocate() { allocating=true;try {emit('allocation-changed');} finally {allocating=false;} },
        flush() { const pending=[...timers];timers.clear();for(const [,fn]of pending)assert.equal(fn(),false); }
    };
}

for (const edge of ['bottom','left']) for (const nativeMode of ['false','intel']) {
    const e = environment(edge,nativeMode);
    const {actor, panel, state} = e;
    const changed = {x:0,y:0,width:800,height:700};
    const horizontal = edge === 'bottom';
    const nativeRect = horizontal ? {x:0,y:660,width:800,height:40} : {x:0,y:0,width:40,height:700};
    const rightClick = () => e.emit('button-press-event', {get_button:()=>3});
    const rectangle = () => ({x:actor.x,y:actor.y,width:actor.width,height:actor.height});

    e.setMonitor(changed);
    Object.assign(actor,nativeRect);
    rightClick();
    assert.deepEqual(rectangle(),nativeRect,'right-click before the topology signal preserves native geometry on the new monitor');
    e.allocate();e.flush();
    assert.deepEqual(rectangle(),nativeRect,'deferred repair also rejects the stale monitor rectangle');

    const prefs = {customWidthEnabled:true,widthMode:'fixed',widthPixels:420,alignment:'right',sideMargin:12,
        edgeOffsetEnabled:true,edgeMargin:12};
    e.geometry.sync(panel,state,prefs,true);
    Object.assign(actor,nativeRect);
    rightClick();
    assert.deepEqual(rectangle(),{...state.lastDesiredGeometryRect},'right-click repairs the fresh rectangle after resync');
    e.load('cinnamonAdapter').restorePanelLayout(panel);
}

for(const edge of ['top','bottom','left','right']) {
    const e=environment(edge);const desired={...e.state.lastDesiredGeometryRect};
    e.actor.width=1920;e.actor.height=1080;e.actor.x=0;e.actor.y=0;
    for(let n=0;n<40;n++)e.allocate();
    assert.equal(e.actor.x,0,'native allocation finishes before position is repaired');
    assert.equal(e.metrics.geometryWrites,0);assert.equal(e.updates.length,0);assert.equal(e.timers.size,1);
    e.flush();assert.deepEqual({x:e.actor.x,y:e.actor.y,width:e.actor.width,height:e.actor.height},desired);
    assert.equal(e.metrics.geometryWrites,1);
    const updates=e.updates.length;
    for(let n=0;n<40;n++)e.allocate();
    assert.equal(e.timers.size,0);assert.equal(e.updates.length,updates,'matching allocations do not start another sync');
}

for(const edge of ['bottom','left']) {
    const e=environment(edge,'intel');e.setOwned(true);
    const horizontal=edge==='bottom',axis=horizontal?'y':'x',length=horizontal?'width':'height',start=horizontal?'x':'y';
    e.actor[axis]=17;e.actor[length]=1920;e.actor[start]=0;e.allocate();
    assert.equal(e.actor[length],1920);e.flush();
    assert.equal(e.actor[axis],17,'the native animation coordinate survives a deferred repair');
    assert.equal(e.actor[length],720);assert.equal(e.metrics.ownershipBoundaryRepairs,1);assert.equal(e.updates.length,0);
}

{
    const e=environment();e.actor.box={x1:0,y1:1028,x2:720,y2:1068};e.allocate();
    assert.equal(e.parent.relayouts,0);e.flush();assert.equal(e.parent.relayouts,1,'FixedLayout repair runs outside allocation');
    e.actor.box=null;e.allocate();assert.equal(e.timers.size,0);
}
{
    const e=environment();e.observer.scheduleGeometrySettle('1',120);
    const previous=[...e.timers.keys()][0];e.actor.width=1920;e.allocate();
    assert.equal(e.timers.has(previous),false,'allocation repair replaces a slower pending policy settle');
    assert.equal(e.timers.size,1);e.flush();assert.equal(e.actor.width,720);
}
{
    const e=environment();e.actor.width=1920;e.allocate();e.panel.actor={};e.flush();
    assert.equal(e.actor.width,1920,'a stale timer cannot mutate the replaced actor');
}
{
    const e=environment();e.setEditing(true);e.setBusy(true);e.actor.width=1920;e.allocate();
    const [[id,repair]]=[...e.timers];
    for(let tick=0;tick<3;tick++)assert.equal(repair(),true,'the repair waits while the button is held');
    assert.equal(e.actor.width,1920,'DND retains allocation ownership');assert.deepEqual([...e.timers.keys()],[id],'one timer waits');
    e.setBusy(false);e.flush();assert.equal(e.actor.width,720,'and runs after the release');assert.equal(e.timers.size,0);
    // Turning the extension off, or a new actor, ends the wait even under a held button.
    for(const end of [e=>e.stop(),e=>{e.panel.actor={};e.observer.panelActorById.clear();}]){
        const e=environment();e.setEditing(true);e.setBusy(true);e.actor.width=1920;e.allocate();end(e);e.flush();
        assert.equal(e.actor.width,1920);assert.equal(e.timers.size,0);
    }
}
{
    const e=environment();e.actor.width=1920;e.emit('style-changed');
    assert.equal(e.actor.width,1920);e.flush();assert.equal(e.actor.width,720,'native style relayout settles before repair');
}
{
    const e=environment(),constraints=[];
    const zone={get_preferred_width(size){constraints.push(size);return [80,120];},get_preferred_height(size){constraints.push(size);return [80,120];}};
    e.panel._centerBox=zone;e.panel._calcBoxSizes=()=>[0,0];
    const adapter=e.load('cinnamonAdapter');adapter.syncPanelLayout(e.panel,true,12);
    assert.deepEqual(Array.from(e.panel._calcBoxSizes(300,40,false)),[12,288]);
    e.geometry.sync(e.panel,e.state,{customWidthEnabled:true,widthMode:'content',contentPadding:12,alignment:'center',sideMargin:0},false,true);
    assert.ok(constraints.length>=2);assert.ok(constraints.every(value=>value===-1),'measurement shares the native unconstrained size cache');
    adapter.restorePanelLayout(e.panel);
}
console.log('OK dock stability: deferred allocation/style repair, idle coalescing, native animation and DND ownership, native size cache');
