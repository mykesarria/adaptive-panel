// SPDX-License-Identifier: GPL-3.0-or-later
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const asModule = require('./as-module.cjs');

function environment(edge = 'bottom', nativeMode = 'false', own = false) {
    let enabled = true, syncing = false, editing = false, dragging = false, buttons = 0, allocating = false;
    const writes = [], modules = {}, monitor = {x:0,y:0,width:1920,height:1080};
    const positions = ['top','bottom','left','right'];
    const nativeMethods = {
        set_size(width,height) { writes.push(['size',width,height]); this.width=width;this.height=height; },
        set_position(x,y) { writes.push(['position',x,y]);this.x=x;this.y=y; }
    };
    function actor() {
        const result = Object.assign(Object.create(own ? Object.prototype : nativeMethods),
            {x:0,y:1040,width:1920,height:40,visible:true,relayouts:0,
                queue_relayout() { assert.equal(allocating,false);this.relayouts++; },
                queue_redraw() { assert.equal(allocating,false); },
                remove_clip() { assert.equal(allocating,false); },get_transition:()=>null});
        if (own) Object.assign(result,nativeMethods);
        return result;
    }
    const panel = {panelId:1,monitorIndex:0,panelPosition:positions.indexOf(edge),actor:actor()};
    const prefs = {customWidthEnabled:true,widthMode:'fixed',widthPixels:720,alignment:'center',sideMargin:12,
        edgeOffsetEnabled:true,edgeMargin:12,contentPadding:12};
    const state = {panelId:'1',actor:panel.actor,geometryApplied:false,geometryRepairing:false,
        lastMonitorIndex:0,lastPanelPosition:edge,profile:{values:prefs}};
    const imports = {ui:{main:{getPanels:()=>[panel]},panel:{PanelLoc:{top:0,bottom:1,left:2,right:3}},
        dnd:{isDragging:()=>dragging},popupMenu:{},tooltips:{}},
        gi:{Cinnamon:{},Clutter:{ModifierType:{BUTTON1_MASK:256,BUTTON2_MASK:512}},St:{}}};
    const global = {ui_scale:1,get_pointer:()=>[panel.actor.x+1,panel.actor.y+1,buttons],
        settings:{get_boolean:()=>editing,get_strv:()=>[`1:${nativeMode}`]},display:{get_monitor_geometry:()=>monitor}};
    function load(name) {
        if (modules[name]) return modules[name];
        const source = fs.readFileSync(path.join(__dirname,'../src',name+'.ts'),'utf8');
        const script = ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.None}}).outputText;
        const context = {module:{exports:{}},imports,global,require:id=>load(id.slice(2))};
        vm.runInNewContext(asModule(script),context,{filename:name+'.js'});
        return modules[name]=context.module.exports;
    }
    const adapter = load('cinnamonAdapter');
    const manager = new (load('panelGeometryManager').PanelGeometryManager)({
        metrics:{geometryWrites:0,geometryWritesAvoided:0,selfHeals:0},
        isEnabled:()=>enabled,isSyncing:()=>syncing,isPanelEditModeActive:()=>editing,
        isHorizontalPanel:p=>p.panelPosition<2,panelPositionName:p=>positions[p.panelPosition],isSupportedPanel:()=>true,
        strutWorkareaManager:{getNativeAutohideMode:()=>nativeMode},panelHeightManager:{getNativeThickness:()=>40},
        getPanels:()=>[panel],getPanelState:()=>state,panelKey:()=> '1',cancelAutohideReconcile(){},
        scheduleAutohideReconcile(){},scheduleRebuild:reason=>assert.fail(reason),onError:message=>assert.fail(message)
    });
    // Cinnamon captures its style callback before the extension patches any methods.
    panel._moveResizePanel = function() {
        this.actor.set_size(1920,1080);
        this.actor.set_position(0,23);
    };
    const nativeStyle = panel._moveResizePanel.bind(panel);
    manager.sync(panel,state,prefs,false);
    return {panel,state,prefs,adapter,manager,writes,nativeMethods,actor,nativeStyle,
        setEnabled:value=>enabled=value,setSyncing:value=>syncing=value,setEditing:value=>editing=value,
        setDragging:value=>dragging=value,setButtons:value=>buttons=value,
        setMonitor:values=>Object.assign(monitor,values),setScale:value=>global.ui_scale=value,
        duringAllocation(fn) { allocating=true;try { fn(); } finally { allocating=false; } }};
}

for (const change of [e=>e.setMonitor({x:100}),e=>e.setMonitor({width:800}),e=>e.setScale(2)]) {
    const e = environment();
    change(e);
    e.nativeStyle();
    assert.deepEqual(e.writes.slice(-2),[['size',1920,1080],['position',0,23]],'native requests bypass a stale cache');
    assert.equal(e.manager.reassertCached(e.panel,e.state),false);
    e.manager.sync(e.panel,e.state,e.prefs,false);
    const rect = e.state.lastDesiredGeometryRect;
    e.nativeStyle();
    assert.deepEqual(e.writes.slice(-2),[['size',rect.width,1080],['position',rect.x,rect.y]],'native requests use the refreshed cache');
    e.adapter.restorePanelLayout(e.panel);
}
{
    const e = environment();
    Object.defineProperty(e.panel,'actor',{get(){throw new Error('disposed');}});
    assert.equal(e.manager.reassertCached(e.panel,e.state),false,'a retired actor cannot use a cached rectangle');
    e.adapter.restorePanelLayout(e.panel);
}

for (const edge of ['top','bottom','left','right']) for (const mode of ['false','true','intel']) {
    const e=environment(edge,mode), actor=e.panel.actor, desired=e.state.lastDesiredGeometryRect;
    const horizontal=['top','bottom'].includes(edge), before=e.writes.length, relayouts=actor.relayouts;
    e.panel._moveResizePanel=()=>assert.fail('the real native signal holds the original function');
    e.duringAllocation(e.nativeStyle);
    assert.equal(e.writes.length,before+2,'only the two native writes run; no recursive geometry repair');
    assert.equal(actor.relayouts,relayouts,'the guard never queues relayout during allocation');
    assert.deepEqual(e.writes.slice(-2),horizontal
        ? [['size',desired.width,1080],['position',desired.x,desired.y]]
        : [['size',1920,desired.height],['position',desired.x,desired.y]],
        'visible idle panels preserve both coordinates before any timer or paint');
    // Modern Overview bypasses _showPanel and sets the fully onscreen position directly.
    actor.set_position(0,1040);
    assert.equal(horizontal ? actor.x : actor.y,horizontal ? desired.x : desired.y);
    assert.equal(horizontal ? actor.y : actor.x,horizontal ? desired.y : desired.x,'Overview must not snap a stationary panel to the stock edge');
    e.adapter.restorePanelLayout(e.panel);
}

for (const edge of ['top','bottom','left','right']) for (const mode of ['true','intel']) {
    for (const nativeState of ['hidden','disabled','unmapped','animating']) {
        const e=environment(edge,mode), actor=e.panel.actor, desired=e.state.lastDesiredGeometryRect;
        const horizontal=['top','bottom'].includes(edge), axis=horizontal?'y':'x';
        if(nativeState==='hidden')e.panel._hidden=true;
        if(nativeState==='disabled')e.panel._disabled=true;
        if(nativeState==='unmapped')actor.visible=false;
        if(nativeState==='animating')actor.get_transition=name=>name===axis?{}:null;
        e.duringAllocation(e.nativeStyle);
        assert.deepEqual(e.writes.slice(-2),horizontal
            ? [['size',desired.width,1080],['position',desired.x,23]]
            : [['size',1920,desired.height],['position',0,desired.y]],
            nativeState+': Cinnamon keeps its hide/reveal coordinate');
        e.adapter.restorePanelLayout(e.panel);
    }
}

const bypasses = [
    e=>{e.setEditing(true);e.setButtons(256);},e=>e.setDragging(true),
    e=>e.setEnabled(false),e=>{e.state.geometryRepairing=true;},
    e=>{e.state.geometryApplied=false;},e=>{e.state.fullPanelMode=true;},
    e=>{e.state.lastDesiredGeometryRect=null;},e=>{e.panel.monitorIndex=1;},
    e=>{e.panel.panelPosition=2;},e=>{e.state.actor={};}
];
for (const bypass of bypasses) {
    const e=environment();bypass(e);e.nativeStyle();
    assert.deepEqual(e.writes.slice(-2),[['size',1920,1080],['position',0,23]],'native edit/gesture/stale-state writes pass unchanged');
    e.adapter.restorePanelLayout(e.panel);
}
{
    const e=environment(), desired=e.state.lastDesiredGeometryRect;
    e.setEditing(true);e.nativeStyle();
    assert.deepEqual(e.writes.slice(-2),[['size',desired.width,1080],['position',desired.x,desired.y]],
        'Overview preserves the outer rectangle during passive relayout while editing');
    e.adapter.restorePanelLayout(e.panel);
}
{
    const e=environment('left','true'), actor=e.panel.actor, desired=e.state.lastDesiredGeometryRect;
    let actualHeight=1080;
    actor.get_height=()=>actualHeight;
    actor.set_height=height=>{actualHeight=height;};
    Object.defineProperty(actor,'height',{get:()=>assert.fail('deprecated Panel.height read')});
    assert.equal(e.manager.reassertCached(e.panel,e.state),true);
    assert.equal(actualHeight,desired.height,'vertical repair writes Clutter height independently of zone thickness');
    assert.equal(e.manager.getActorGeometry(e.panel,actor).height,desired.height);
    e.adapter.restorePanelLayout(e.panel);
}
for (const buttons of [256,512]) {
    const e=environment(), desired=e.state.lastDesiredGeometryRect;
    e.setButtons(buttons);e.nativeStyle();
    assert.deepEqual(e.writes.slice(-2),[['size',desired.width,1080],['position',desired.x,desired.y]],
        'held button clicks outside edit/DND keep stationary panel geometry against native resets');
    e.adapter.restorePanelLayout(e.panel);
}

{
    const e=environment(), actor=e.panel.actor, desired=e.state.lastDesiredGeometryRect;
    e.setSyncing(true);
    e.nativeStyle();
    assert.deepEqual(e.writes.slice(-2),[['size',desired.width,1080],['position',desired.x,desired.y]],
        'a global sync still protects this panel from a sibling native-height update');
    e.prefs.widthPixels=640;e.manager.sync(e.panel,e.state,e.prefs,true);
    assert.deepEqual([actor.x,actor.y,actor.width,actor.height],[640,1028,640,40],
        'own sync applies its newly cached rectangle without the previous guard overriding it');
    e.manager.restoreNative(e.panel,e.state);
    assert.deepEqual([actor.x,actor.y,actor.width,actor.height],[0,1040,1920,40],
        'native restoration releases the argument guard even during a global sync');
}

for (const own of [false,true]) {
    const e=environment('bottom','false',own), actor=e.panel.actor;
    const wrappedSize=actor.set_size, wrappedPosition=actor.set_position;
    e.adapter.restorePanelLayout('1');
    assert.equal(actor.set_size,e.nativeMethods.set_size);assert.equal(actor.set_position,e.nativeMethods.set_position);
    assert.equal(Object.hasOwn(actor,'set_size'),own);assert.equal(Object.hasOwn(actor,'set_position'),own);
    wrappedSize.call(actor,123,45);wrappedPosition.call(actor,67,89);
    assert.deepEqual(e.writes.slice(-2),[['size',123,45],['position',67,89]],'retired wrappers are inert');
}

{
    const e=environment(), actor=e.panel.actor, size=actor.set_size, position=actor.set_position;
    const laterSize=function(w,h) { return size.call(this,w,h); };
    const laterPosition=function(x,y) { return position.call(this,x,y); };
    actor.set_size=laterSize;actor.set_position=laterPosition;
    e.adapter.restorePanelLayout(e.panel);
    assert.equal(actor.set_size,laterSize);assert.equal(actor.set_position,laterPosition);
    actor.set_size(123,45);actor.set_position(67,89);
    assert.deepEqual(e.writes.slice(-2),[['size',123,45],['position',67,89]],'later extension overrides retain an inert wrapper chain');
}

{
    const e=environment(), old=e.panel.actor, oldSize=old.set_size;
    e.panel.actor=e.actor();e.state.actor=e.panel.actor;
    e.manager.sync(e.panel,e.state,e.prefs,false);
    assert.equal(old.set_size,e.nativeMethods.set_size,'actor replacement restores the previous generation');
    oldSize.call(old,123,45);
    assert.deepEqual(e.writes.at(-1),['size',123,45]);
    e.panel.actor.set_size(1920,40);
    assert.equal(e.panel.actor.width,720,'the new actor gets its own guard');
    e.adapter.restorePanelLayout(e.panel);
}
{
    const e=environment(), actor=e.panel.actor;
    e.panel.panelPosition=2;e.state.lastPanelPosition='left';e.state.geometryApplied=false;
    e.manager.sync(e.panel,e.state,e.prefs,false);actor.set_size(40,1080);actor.set_position(0,0);
    assert.equal(actor.height,720);assert.equal(actor.y,180,'moving the same actor to a vertical edge changes the owned axis');
    e.adapter.restorePanelLayout(e.panel);
}
{
    const e=environment(), actor=e.panel.actor;
    e.prefs.customWidthEnabled=false;e.manager.sync(e.panel,e.state,e.prefs,false);
    actor.set_position(0,1040);
    assert.equal(actor.y,e.state.lastDesiredGeometryRect.y,'floating-only panels also retain their margin');
    e.prefs.edgeOffsetEnabled=false;e.manager.sync(e.panel,e.state,e.prefs,false);
    assert.equal(actor.set_size,e.nativeMethods.set_size,'turning off custom length removes the guard');
    assert.equal(actor.set_position,e.nativeMethods.set_position);
    e.adapter.restorePanelLayout(e.panel);
}
{
    const e=environment('bottom','intel'), actor=e.panel.actor;
    let mapped=false;
    e.prefs.widthMode='content';
    e.panel._centerBox={get_preferred_width:()=>[0,mapped ? 120 : 0]};
    e.state.geometryApplied=false;e.panel._hidden=true;
    e.nativeMethods.set_size.call(actor,1920,40);e.nativeMethods.set_position.call(actor,0,1079);
    e.manager.sync(e.panel,e.state,e.prefs,false);
    assert.equal(e.state.geometryApplied,false,'cold hidden content does not acquire allocation ownership');
    // Modern Overview maps zones and moves the actor directly, then emits showing.
    mapped=true;e.panel._hidden=false;actor.set_position(0,1040);
    assert.equal(actor.width,1920);assert.equal(e.manager.reassertCached(e.panel,e.state),false);
    // The high-level showing boundary can reuse native reveal preparation after mapping.
    e.manager.prepareReveal(e.panel,e.state);
    assert.equal(e.state.geometryApplied,true);
    assert.equal(actor.width,144);assert.equal(actor.x,888);
    assert.equal(actor.y,1040,'prepareReveal preserves the native visible/animation axis');
    actor.set_size(1920,40);actor.set_position(0,1040);
    assert.equal(actor.width,144);assert.equal(actor.x,888,'later native requests use the newly measured cache');
    e.adapter.restorePanelLayout(e.panel);
}
for (const own of [false,true]) for (const disable of ['restore','native-width']) {
    const e=environment();
    const native=()=>[11,89], later=()=>[23,177];
    const prototype={_calcBoxSizes:native};
    Object.setPrototypeOf(e.panel,prototype);
    if(own)e.panel._calcBoxSizes=native;
    e.adapter.syncPanelLayout(e.panel,true,12);
    prototype._calcBoxSizes=later;
    if(disable==='restore')e.adapter.restorePanelLayout(e.panel);
    else e.adapter.syncPanelLayout(e.panel,false,12);
    assert.equal(Object.hasOwn(e.panel,'_calcBoxSizes'),own,'content cleanup preserves inherited versus own native layout methods');
    assert.equal(e.panel._calcBoxSizes,own?native:later,'restoring inherited layout must not mask another extension prototype override');
    e.adapter.restorePanelLayout(e.panel);
}
for (const disable of ['restore','native-width']) {
    const e=environment();
    const original=()=>[11,89];
    e.panel._calcBoxSizes=original;
    e.panel._leftBox={get_preferred_width:()=>[0,10]};
    e.panel._centerBox={get_preferred_width:()=>[0,20]};
    e.panel._rightBox={get_preferred_width:()=>[0,30]};
    e.adapter.syncPanelLayout(e.panel,true,12);
    const packed=e.panel._calcBoxSizes;
    assert.deepEqual([...packed(200,40,false)],[22,158]);
    const foreign=(...args)=>packed(...args);
    e.panel._calcBoxSizes=foreign;
    if(disable==='restore')e.adapter.restorePanelLayout(e.panel);
    else e.adapter.syncPanelLayout(e.panel,false,12);
    assert.equal(e.panel._calcBoxSizes,foreign,'later layout overrides remain installed');
    assert.deepEqual([...foreign(200,40,false)],[11,89],'retired content layout follows native allocation in a foreign wrapper chain');
    e.adapter.restorePanelLayout(e.panel);
}
// Cinnamon 6.6 and 6.8.5+ allocate the zones inside the panel border, so the
// fit-to-content length carries the border on both ends of the length axis.
for (const [edge,sides,width,expected] of [
    ['bottom','all',4,152],['bottom','inner',4,144],['top','all',1,146],['left','all',3,150],['right','inner',4,144]]) {
    const e=environment(edge);
    const horizontal=edge==='top'||edge==='bottom';
    e.prefs.widthMode='content';e.prefs.contentPadding=12;
    Object.assign(e.prefs,{borderEnabled:true,borderSides:sides,borderWidth:width});
    e.panel._centerBox=horizontal?{get_preferred_width:()=>[0,120]}:{get_preferred_height:()=>[0,120]};
    e.manager.sync(e.panel,e.state,e.prefs,false);
    const rect=e.state.lastDesiredGeometryRect;
    assert.equal(horizontal?rect.width:rect.height,expected,`${edge}/${sides} border ${width}px keeps the content and its padding`);
    e.prefs.borderEnabled=false;
    e.manager.sync(e.panel,e.state,e.prefs,false);
    const plain=e.state.lastDesiredGeometryRect;
    assert.equal(horizontal?plain.width:plain.height,144,'a disabled border adds no length');
    e.adapter.restorePanelLayout(e.panel);
}
console.log('OK panel geometry guard: pre-paint native requests, four edges, animation/DND ownership, actor and override restoration');
