// SPDX-License-Identifier: GPL-3.0-or-later
'use strict';
// Adversarial retained callbacks; disconnected native sources do not normally dispatch them.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
const filename=process.env.AP_STYLE_SOURCE||path.resolve(__dirname,'../src/styleEngine.ts');
const code=ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2020}}).outputText;
const fixture=fs.readFileSync(path.join(__dirname,'test-extension.js'),'utf8').split(/^test\(/m)[0];
const filesystem={...fs,readFileSync(file,...args){return String(file).endsWith('/styleEngine.js')?code:fs.readFileSync(file,...args);}};
const moduleFixture={exports:{}};
vm.runInNewContext(fixture+'\nmodule.exports={environment,Actor};',{require:name=>name==='node:fs'?filesystem:require(name),__dirname,process,console,module:moduleFixture});
const {environment,Actor}=moduleFixture.exports;
const selected=process.env.AP_STYLE_CALLBACK_CASE;
function test(name,fn){if(selected&&name!==selected)return;fn();console.log('OK style callback retirement: '+name);}
function context(){let calls=0;return {value:new Proxy({},{get:()=>()=>{calls++;}}),calls:()=>calls};}

test('corner-canvas',()=>{
    for(const rebind of [false,true]){
        const e=environment(),engine=e.ext._styleEngine,outer=new Actor(),strip=new Actor({width:8,height:40});
        e.actor.add_child(outer);outer.add_child(strip);
        const prefs={...e.load('panelProfiles').defaultValues(),roundedCornersEnabled:true,cornerRadius:18};
        const record={actor:outer,target:strip,panelActor:e.actor,bar:true,prefs,canvas:null,color:{red:80,green:100,blue:120},opacity:75,hovered:false};
        engine._syncBarCanvas(record);
        const retired=record.canvas,draw=retired.canvas._signals.get(retired.draw).cb,update=strip._signals.get(retired.allocation).cb;
        if(rebind){const next=new Actor({width:8,height:40});outer.add_child(next);record.target=next;engine._syncBarCanvas(record);}
        else engine._restoreBarCanvas(record);
        let reads=0;strip.get_transformed_position=()=>{reads++;throw new Error('retired strip queried');};
        Object.defineProperty(strip,'width',{get(){reads++;throw new Error('retired strip width queried');}});
        const cr=context();assert.equal(draw(retired.canvas,cr.value),false,'a retired canvas must not draw');
        update();assert.equal(reads,0);assert.equal(cr.calls(),0,'retired draw does not touch Cairo');
        if(rebind){assert.notEqual(record.canvas,retired);engine._restoreBarCanvas(record);}
        assert.equal(retired.canvas._signals.size,0);
    }
});

test('corner-rebind',()=>{
    const e=environment(),engine=e.ext._styleEngine,outer=new Actor(),strip=new Actor({width:8,height:40}),next=new Actor({width:8,height:40});
    e.actor.add_child(outer);outer.add_child(strip);outer.add_child(next);
    const prefs={...e.load('panelProfiles').defaultValues(),roundedCornersEnabled:true,cornerRadius:18};
    const record={actor:outer,target:strip,panelActor:e.actor,bar:true,prefs,canvas:null,color:{red:80,green:100,blue:120},opacity:75,hovered:false};
    engine._syncBarCanvas(record);const old=record.canvas,destroyed=strip._signals.get(old.destroy).cb;
    record.target=next;engine._syncBarCanvas(record);const current=record.canvas;
    destroyed();assert.equal(record.canvas,current,'old target destruction cannot retire its replacement canvas');
    engine._restoreBarCanvas(record);assert.equal(next._signals.size,0);
});

test('application-canvas',()=>{
    const e=environment(),engine=e.ext._styleEngine,item=new Actor({width:56,height:68,styleClass:'grouped-window-list-item-box'}),icon=new Actor({width:32,height:32});
    e.actor.add_child(item);item.add_child(icon);item._delegate={iconBox:icon,groupState:{metaWindows:[{}]}};
    engine._paintItemBackground('1',item,18,{red:80,green:100,blue:120},40);
    const retired=engine._itemBackgrounds.get(item),background=retired.background;
    const draw=retired.canvas._signals.get(retired.draw).cb,update=[...background._signals.values()].find(s=>s.name==='allocation-changed').cb;
    engine._removeItemBackground(item);
    let reads=0;Object.defineProperty(background,'allocation',{get(){reads++;throw new Error('retired background allocation queried');}});
    const cr=context();assert.equal(draw(retired.canvas,cr.value),false);update();
    assert.equal(reads,0);assert.equal(cr.calls(),0);assert.equal(engine._itemBackgrounds.size,0);
});

test('application-signals',()=>{
    const e=environment(),engine=e.ext._styleEngine,item=new Actor({width:56,height:68,styleClass:'grouped-window-list-item-box'}),icon=new Actor({width:32,height:32});
    e.actor.add_child(item);item.add_child(icon);item._delegate={iconBox:icon,groupState:{metaWindows:[{}]}};
    engine._backgroundPanels.set('1',{actor:e.actor,radius:18,side:56});
    engine._paintItemBackground('1',item,18,{red:80,green:100,blue:120},40);
    const old=engine._itemBackgrounds.get(item),handler=(object,name)=>object._signals.get(old.signals.find(s=>s.obj===object&&object._signals.get(s.id)?.name===name).id).cb;
    const destroyed=handler(item,'destroy'),hover=handler(item,'notify::hover'),allocation=handler(e.actor,'allocation-changed');
    engine._removeItemBackground(item);engine._paintItemBackground('1',item,18,{red:100,green:120,blue:140},50);
    const current=engine._itemBackgrounds.get(item);let reads=0,clips=0;
    engine._readItemNativeColor=()=>{reads++;return true;};engine._clipItemBackground=()=>clips++;
    hover();allocation();assert.equal(reads,0);assert.equal(clips,0,'retired background cannot clip a current panel');
    destroyed();assert.equal(engine._itemBackgrounds.get(item),current,'old parent destroy callback cannot remove its replacement');
    engine._removeItemBackground(item);assert.equal(engine._itemBackgrounds.size,0);
});

test('icon-binding',()=>{
    const e=environment(),engine=e.ext._styleEngine,item=new Actor({width:56,height:68,styleClass:'grouped-window-list-item-box'}),first=new Actor({width:32,height:32}),second=new Actor({width:32,height:32});
    e.actor.add_child(item);item.add_child(first);item._delegate={iconBox:first,groupState:{metaWindows:[{}]}};
    engine._paintItemBackground('1',item,18,{red:80,green:100,blue:120},40);
    const record=engine._itemBackgrounds.get(item);
    const destroyed=[...first._signals.values()].find(s=>s.name==='destroy').cb;
    const follow=[...first._signals.values()].find(s=>s.name==='notify::translation-x').cb;
    item.add_child(second);item._delegate.iconBox=second;engine._bindItemBackgroundIcon(record,second);
    const count=second._signals.size;
    let allocations=0;engine._windowIndicators.set(item,{});engine._allocateWindowMarkers=()=>allocations++;
    follow();assert.equal(allocations,0,'a retired icon binding cannot allocate current markers');
    destroyed();assert.equal(record.iconBox,second,'old icon destruction cannot unbind a replacement');
    assert.equal(second._signals.size,count,'replacement listeners survive an old destroy callback');
    engine._windowIndicators.delete(item);engine._removeItemBackground(item);
    assert.equal(second._signals.size,0);
});

test('hover-reset-and-gradient-theme',()=>{
    const e=environment(),engine=e.ext._styleEngine,item=new Actor({width:56,height:68,styleClass:'grouped-window-list-item-box'}),box=new Actor({x:10,y:10,width:32,height:32});
    item.stage={};e.actor.add_child(item);item.add_child(box);item._delegate={iconBox:box,groupState:{metaWindows:[{}]}};
    const prefs={...e.load('panelProfiles').defaultValues(),windowIndicatorsEnabled:true,appIconHoverAnimationEnabled:true};
    const record=engine._createWindowIndicatorRecord(item,'1',prefs,'bottom');
    engine._layoutWindowIndicator(record);
    item.hover=true;item.emit('enter-event');
    assert.equal(record.hovered,true);assert.notEqual(box.translation_y,0);
    item.hover=false;item.emit('notify::hover');
    assert.equal(record.hovered,false,'notify::hover must clear hover when leave-event is missed');
    assert.equal(box.translation_y,0,'clearing stuck hover must restore icon translation');
    engine._restoreWindowIndicator(record);
    assert.equal(item._signals.size,0);

    const themed=new Actor();
    themed.get_theme_node=()=>({
        get_background_color:()=>({red:0,green:0,blue:0,alpha:0}),
        get_background_gradient:()=>[1,{red:42,green:84,blue:126,alpha:255},{red:10,green:20,blue:30,alpha:255}]
    });
    assert.deepEqual({...engine.readThemeColor(themed)},{red:42,green:84,blue:126});
});

test('panel-mask-failure-cleanup',()=>{
    const e=environment(),errors=[],updates=[];
    const engine=new (e.load('styleEngine').StyleEngine)({
        metrics:{},
        requestRefresh(){},
        onWindowItemsChanged:id=>updates.push(id),
        onError:msg=>errors.push(msg)
    });
    const zone=new Actor({x:0,y:0,width:120,height:40});
    e.actor.add_child(zone);
    e.panel._centerBox=zone;
    const state={panelId:'1',actor:e.actor,fullPanelMode:false,edgeActorStyles:new Map(),cornerActorOpacities:new Map()};
    const prefs={...e.load('panelProfiles').defaultValues(),roundedCornersEnabled:true,cornerRadius:14};
    engine._syncPanelMasks(e.panel,state,prefs);
    const mask=zone.effects.get('adaptive-panel-content-corners');
    assert.ok(mask,'mask attached when GLSL is enabled');
    mask._onFailure('uniform missing');
    assert.equal(engine._maskUnavailable,true);
    assert.deepEqual(updates,['1'],'paint failure schedules deferred mask cleanup');
    engine._syncPanelMasks(e.panel,state,prefs);
    assert.equal(zone.effects.has('adaptive-panel-content-corners'),false,'sync must detach failed corner mask');
    assert.equal(zone._signals.size,0);
    assert.ok(errors.length>=1);
});
