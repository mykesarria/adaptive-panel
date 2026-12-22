// SPDX-License-Identifier: GPL-3.0-or-later
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
const source=process.env.AP_STYLE_SOURCE||path.resolve(__dirname,'../src/styleEngine.ts');
const code=ts.transpileModule(fs.readFileSync(source,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2020}}).outputText;
const fixture=fs.readFileSync(path.join(__dirname,'test-extension.js'),'utf8').split(/^test\(/m)[0];
const filesystem={...fs,readFileSync(file,...args){return String(file).endsWith('/styleEngine.js')?code:fs.readFileSync(file,...args);}};
const moduleFixture={exports:{}};
vm.runInNewContext(fixture+'\nmodule.exports={environment,Actor,state};',{require:name=>name==='node:fs'?filesystem:require(name),__dirname,process,console,module:moduleFixture});
const {environment,Actor,state}=moduleFixture.exports;
let failures=0;
function test(name,fn){try{fn();console.log('OK performance style: '+name);}catch(error){failures++;console.error('FAIL performance style: '+name+'\n'+error.stack);}}
function button(e,index=0){
    const item=new Actor({x:index*60,y:0,width:60,height:60,styleClass:'grouped-window-list-item-box'}),box=new Actor({x:10,y:10,width:40,height:40});
    item.add_child(box);item._delegate={iconBox:box,groupState:{metaWindows:[{}]}};e.actor.add_child(item);
    return {item,box};
}
for(const failure of ['missing','transparent','load-error'])test('failed icon colour is cached: '+failure,()=>{
    const e=environment(),engine=e.ext._styleEngine,{item,box}=button(e),icon=new Actor();box.add_child(icon);box.get_child=()=>icon;
    let lookups=0;icon.get_gicon=()=>({to_string:()=>failure});
    e.imports.gi.Gtk.IconTheme.get_default=()=>({lookup_by_gicon(){lookups++;if(failure==='missing')return null;return {load_icon(){
        if(failure==='load-error')throw new Error('invalid icon file');
        return {get_pixels:()=>new Uint8Array(4),get_width:()=>1,get_height:()=>1,get_n_channels:()=>4,get_rowstride:()=>4};
    }};}});
    for(let n=0;n<60;n++)assert.equal(engine._iconColor(item),null);
    console.log(JSON.stringify({case:failure,updates:60,lookups}));
    assert.equal(lookups,1,'a stable missing/invalid icon must not repeat synchronous GTK lookups');
});
test('icon identity and native theme invalidate colour misses',()=>{
    const e=environment(),engine=e.ext._styleEngine,{item,box}=button(e),icon=new Actor();box.add_child(icon);box.get_child=()=>icon;
    let name='missing',lookups=0;icon.get_gicon=()=>({to_string:()=>name});item._delegate.groupState.app={get_id:()=> 'same.desktop'};
    e.imports.gi.Gtk.IconTheme.get_default=()=>({lookup_by_gicon(){lookups++;return null;}});
    engine._iconColor(item);engine._iconColor(item);assert.equal(lookups,1);
    name='replacement';engine._iconColor(item);engine._iconColor(item);assert.equal(lookups,2,'an icon replacement under the same app ID must be retried');
    e.ext.enable();engine.refreshNativeTheme(e.panel,state(e));engine._iconColor(item);assert.equal(lookups,3,'native theme refresh invalidates positive and negative entries');
    e.ext.disable();assert.equal(e.errors.length,0);
});
test('a replacement gicon under one app ID gets its own colour',()=>{
    const e=environment(),engine=e.ext._styleEngine,{item,box}=button(e),icon=new Actor();box.add_child(icon);box.get_child=()=>icon;
    let name='red',lookups=0;icon.get_gicon=()=>({to_string:()=>name});item._delegate.groupState.app={get_id:()=> 'same.desktop'};
    e.imports.gi.Gtk.IconTheme.get_default=()=>({lookup_by_gicon(gicon){lookups++;return {load_icon(){
        return {get_pixels:()=>new Uint8Array(gicon.to_string()==='red'?[255,0,0,255]:[0,0,255,255]),get_width:()=>1,get_height:()=>1,get_n_channels:()=>4,get_rowstride:()=>4};
    }};}});
    assert.deepEqual({...engine._iconColor(item)},{red:230,green:80,blue:80});
    name='blue';assert.deepEqual({...engine._iconColor(item)},{red:80,green:80,blue:230});assert.equal(lookups,2);
});
test('unserializable icons bypass the cache instead of sharing one app key',()=>{
    const e=environment(),engine=e.ext._styleEngine,{item,box}=button(e),icon=new Actor();box.add_child(icon);box.get_child=()=>icon;
    icon.get_gicon=()=>({to_string:()=>null});item._delegate.groupState.app={get_id:()=> 'same.desktop'};
    let lookups=0;e.imports.gi.Gtk.IconTheme.get_default=()=>({lookup_by_gicon(){lookups++;return null;}});
    engine._iconColor(item);engine._iconColor(item);assert.equal(lookups,2);assert.equal(engine._iconColors.size,0);
});
test('last panel restoration or disposal releases cached colours before reenable',()=>{
    for(const disposal of ['restore','forget']){
        const e=environment(),engine=e.ext._styleEngine;e.ext.enable();const {item,box}=button(e),icon=new Actor();box.add_child(icon);box.get_child=()=>icon;
        icon.get_gicon=()=>({to_string:()=> 'missing'});let lookups=0;e.imports.gi.Gtk.IconTheme.get_default=()=>({lookup_by_gicon(){lookups++;return null;}});
        engine._iconColor(item);assert.equal(engine._iconColors.size,1);
        if(disposal==='forget')engine.forgetState(state(e));
        e.ext.disable();assert.equal(engine._iconColors.size,0);
        e.ext.enable();engine._iconColor(item);assert.equal(lookups,2);e.ext.disable();assert.equal(e.errors.length,0);
    }
});
function countedPanel(e){
    // Two zones of plain applets around three window buttons, each with inner actors.
    const reads={children:new Map(),classes:new Map(),stage:new Map()},inner=[],plain=[],items=[];
    const count=(actor,group)=>{
        for(const [name,map] of [['get_children',reads.children],['get_style_class_name',reads.classes]]){
            const native=actor[name].bind(actor);actor[name]=()=>{map.set(actor,(map.get(actor)||0)+1);return native();};
        }
        actor.get_stage=()=>{reads.stage.set(actor,(reads.stage.get(actor)||0)+1);return {};};
        group.push(actor);return actor;
    };
    const applet=()=>{const box=count(new Actor({width:60,height:40,styleClass:'applet-box'}),plain);
        for(let n=0;n<4;n++)box.add_child(count(new Actor({width:10,height:10}),plain));e.actor.add_child(box);};
    for(let n=0;n<5;n++)applet();
    for(let n=0;n<3;n++){const {item,box}=button(e,n);count(item,items);count(box,inner);
        for(let i=0;i<8;i++)box.add_child(count(new Actor({width:4,height:4}),inner));}
    const reset=()=>Object.values(reads).forEach(map=>map.clear());
    const most=(map,group)=>Math.max(0,...group.map(actor=>map.get(actor)||0));
    return {reads,inner,plain,items,reset,most};
}
test('an allocation pass finds window buttons without entering them or testing other applets',()=>{
    const e=environment(),engine=e.ext._styleEngine,p=countedPanel(e);e.ext.enable();
    const prefs={...e.load('panelProfiles').defaultValues(),windowIndicatorsEnabled:true};
    engine.sync(e.panel,state(e),prefs,75,false);assert.equal(engine._windowIndicators.size,3);
    p.reset();engine.syncAllocation(e.panel,state(e),prefs);
    assert.equal(engine._windowIndicators.size,3);
    assert.equal(p.most(p.reads.children,p.inner),0,'the inside of a window button never holds another one');
    assert.equal(p.most(p.reads.stage,p.plain),0,'only window buttons need the unmount check');
    assert.equal(p.most(p.reads.children,p.plain),1);assert.equal(p.most(p.reads.classes,p.plain),1);
    e.ext.disable();assert.equal(e.errors.length,0);
});
test('a style pass reads each applet class once per walk',()=>{
    const e=environment(),engine=e.ext._styleEngine,p=countedPanel(e);e.ext.enable();
    const prefs={...e.load('panelProfiles').defaultValues(),windowIndicatorsEnabled:true};
    engine.sync(e.panel,state(e),prefs,75,false);p.reset();engine.sync(e.panel,state(e),prefs,75,false);
    // One walk styles applets; the second one runs after those writes, which may replace actors.
    assert.ok(p.most(p.reads.classes,p.plain)<=2,`class reads: ${p.most(p.reads.classes,p.plain)}`);
    assert.ok(p.most(p.reads.children,p.plain)<=2);
    e.ext.disable();assert.equal(e.errors.length,0);
});
test('window buttons are still found at any depth, and a closing or destroyed one is released',()=>{
    const e=environment(),engine=e.ext._styleEngine;e.ext.enable();
    const prefs={...e.load('panelProfiles').defaultValues(),windowIndicatorsEnabled:true},items=[];
    let parent=e.actor;for(let depth=0;depth<6;depth++){const box=new Actor({width:200,height:40});parent.add_child(box);parent=box;}
    for(let n=0;n<3;n++){const {item}=button(e,n);e.actor.children.splice(e.actor.children.indexOf(item),1);item.get_stage=()=>({});parent.add_child(item);items.push(item);}
    engine.syncAllocation(e.panel,state(e),prefs);
    assert.deepEqual([...engine._windowIndicators.keys()],items);
    items[0]._delegate.groupState.willUnmount=true;items[1].get_stage=()=>null;
    engine.syncAllocation(e.panel,state(e),prefs);
    assert.deepEqual([...engine._windowIndicators.keys()],[items[2]]);
    items[2].destroy();engine.syncAllocation(e.panel,state(e),prefs);
    assert.equal(engine._windowIndicators.size,0);
    e.ext.disable();assert.equal(e.errors.length,0);
});
test('disabled hover does not inspect unrelated icon actors',()=>{
    const e=environment(),engine=e.ext._styleEngine,prefs={...e.load('panelProfiles').defaultValues(),appIconHoverAnimationEnabled:false},items=[];
    for(let n=0;n<20;n++){const {item,box}=button(e,n);box.translation_x=7;items.push({box,record:engine._createWindowIndicatorRecord(item,'1',prefs,'bottom')});}
    let visits=0;const original=engine._windowIconBox.bind(engine);engine._windowIconBox=(...args)=>{visits++;return original(...args);};
    engine._animateWindowIcons(items[10].record,true);engine._animateWindowIcons(items[10].record,false);
    console.log(JSON.stringify({case:'disabled-hover',items:20,iconVisits:visits}));
    assert.equal(visits,0);assert.ok(items.every(({box})=>box.translation_x===7),'foreign translations remain untouched');
    engine._restoreWindowIndicators('1');
});
test('simple hover inspects one icon and ignores duplicate and superseded transitions',()=>{
    const e=environment(),engine=e.ext._styleEngine;
    const prefs={...e.load('panelProfiles').defaultValues(),appIconHoverAnimationEnabled:true,appIconHoverAnimationType:'simple'};
    const items=Array.from({length:40},(_,i)=>{
        const actors=button(e,i);
        return {...actors,record:engine._createWindowIndicatorRecord(actors.item,'1',prefs,'bottom')};
    });
    const {box,record}=items[20],motions=[];
    box.ease=params=>motions.push(params);
    let visits=0;
    const iconBox=engine._windowIconBox.bind(engine);
    engine._windowIconBox=(...args)=>{visits++;return iconBox(...args);};
    engine._animateWindowIcons(record,true);
    assert.equal(visits,1);
    assert.equal(motions[0].translation_y,-12);
    engine._animateWindowIcons(record,true);
    assert.equal(motions.length,1,'unchanged targets never restart in-flight animation');
    engine._animateWindowIcons(record,false);
    assert.equal(motions[1].translation_y,0,'leave before the first frame still cancels the jump');
    engine._animateWindowIcons(record,true);
    motions[1].onComplete();
    assert.equal(record.animatedIconBox,box,'late return callbacks cannot release a newer jump');
    engine._animateWindowIcons(record,false);
    motions[3].onComplete();
    assert.equal(engine._animatedIcons.size,0);
    engine._restoreWindowIndicators('1');
});
test('bulk decoration cleanup restores owned icons once',()=>{
    const e=environment(),engine=e.ext._styleEngine,prefs={...e.load('panelProfiles').defaultValues(),appIconHoverAnimationEnabled:true,appIconHoverAnimationType:'plank'},items=[];
    for(let n=0;n<20;n++){const {item,box}=button(e,n);items.push({box,record:engine._createWindowIndicatorRecord(item,'1',prefs,'bottom')});}
    engine._animateWindowIcons(items[10].record,true);assert.ok(items.some(({box})=>box.translation_y!==0));
    let visits=0;const original=engine._windowIconBox.bind(engine);engine._windowIconBox=(...args)=>{visits++;return original(...args);};
    engine._restoreWindowIndicators('1');
    console.log(JSON.stringify({case:'bulk-cleanup',items:20,iconVisits:visits}));
    assert.ok(visits<=20,'cleanup must not reanimate all surviving icons after every removal');
    assert.ok(items.every(({box})=>box.translation_x===0&&box.translation_y===0));assert.equal(engine._animationResets.size,0);
});
test('fully contained background moves reuse raster pixels while clipping stays current',()=>{
    const e=environment(),engine=e.ext._styleEngine,{item}=button(e);e.actor.width=400;e.actor.height=100;item.x=160;item.y=20;
    engine._backgroundPanels.set('1',{actor:e.actor,radius:18,side:60});
    engine._paintItemBackground('1',item,18,{red:80,green:100,blue:120},40);
    const drawing=engine._itemBackgrounds.get(item),background=drawing.background,before=drawing.canvas.invalidations;
    for(let n=1;n<=20;n++){background.translation_x=n;engine._clipItemBackground(drawing);}
    const redraws=drawing.canvas.invalidations-before;
    console.log(JSON.stringify({case:'contained-background',moves:20,canvasInvalidations:redraws}));
    assert.equal(redraws,0,'fully contained translation changes no painted pixels');
    assert.deepEqual(Array.from(drawing.clip.frame),[-180,-20,400,100]);assert.deepEqual(Array.from(background.clip),Array.from(drawing.clip.frame));
    background.translation_x=-180;engine._clipItemBackground(drawing);assert.equal(drawing.canvas.invalidations,before+1,'crossing a panel edge still redraws');
    background.translation_x=0;engine._clipItemBackground(drawing);assert.equal(drawing.canvas.invalidations,before+2,'return restores pixels erased by clipping');
    item.x=0;item.y=0;engine._clipItemBackground(drawing);const corner=drawing.canvas.invalidations;
    background.translation_x=1;engine._clipItemBackground(drawing);assert.equal(drawing.canvas.invalidations,corner+1,'rounded corner intersections still redraw');
    engine._removeItemBackground(item);assert.equal(engine._itemBackgrounds.size,0);assert.equal(e.errors.length,0);
});
test('hover uses the cached clip origin while preserving corner intersections',()=>{
    const e=environment(),engine=e.ext._styleEngine,{item,box}=button(e);
    e.actor.width=140;e.actor.height=70;
    const prefs={...e.load('panelProfiles').defaultValues(),appIconHoverAnimationEnabled:true,appIconHoverAnimationBackgroundEnabled:true};
    engine._createWindowIndicatorRecord(item,'1',prefs,'bottom');
    engine._backgroundPanels.set('1',{actor:e.actor,radius:18,side:60});
    engine._paintItemBackground('1',item,18,{red:80,green:100,blue:120},40);
    const drawing=engine._itemBackgrounds.get(item),frame=drawing.clip.frame,draws=drawing.canvas.invalidations;
    const local=engine._panelLocalFrame.bind(engine);
    let walks=0;
    engine._panelLocalFrame=(...args)=>{walks++;return local(...args);};
    box.translation_y=-10;
    box.emit('notify::translation-y');
    assert.equal(walks,0);
    assert.deepEqual(Array.from(drawing.clip.frame),[frame[0],frame[1]+10,frame[2],frame[3]]);
    assert.ok(drawing.canvas.invalidations>draws,'crossing a rounded edge must refresh Cairo pixels');
    box.emit('notify::translation-x');box.emit('notify::translation-y');
    assert.equal(walks,0,'duplicate transform notifications keep the same clip');
    engine._restoreWindowIndicators('1');
});
test('radius and canvas size changes invalidate the old containment result',()=>{
    for(const change of ['radius','size']){
        const e=environment(),engine=e.ext._styleEngine,{item,box}=button(e);e.actor.width=400;e.actor.height=change==='radius'?90:100;
        item.x=160;item.y=change==='radius'?-10:20;item.height=change==='radius'?100:80;box.y=item.height/2-20;
        engine._backgroundPanels.set('1',{actor:e.actor,radius:18,side:60});
        engine._paintItemBackground('1',item,30,{red:80,green:100,blue:120},40);
        const drawing=engine._itemBackgrounds.get(item);assert.equal(drawing.clip.unrestricted,true);
        if(change==='radius')engine._paintItemBackground('1',item,12,{red:80,green:100,blue:120},40);
        else {item.height=120;box.y=40;item.emit('allocation-changed');}
        assert.equal(drawing.clip.unrestricted,false,'shape changes must update containment even if the panel frame is unchanged');
        const before=drawing.canvas.invalidations;drawing.background.translation_y=change==='radius'?3:-20;engine._clipItemBackground(drawing);
        assert.equal(drawing.clip.unrestricted,true);assert.equal(drawing.canvas.invalidations,before+1,'return to a fully contained frame must restore erased pixels');
        engine._removeItemBackground(item);assert.equal(e.errors.length,0);
    }
});
test('applicationRadiusLimit reuses cached panel side without scanning the actor tree',()=>{
    const e=environment(),engine=e.ext._styleEngine;
    engine._backgroundPanels.set('1',{actor:e.actor,radius:14,side:44});
    let scans=0;const collect=engine._collectCurrentActorTree.bind(engine);
    engine._collectCurrentActorTree=(...args)=>{scans++;return collect(...args);};
    assert.equal(engine.applicationRadiusLimit('1'),22);
    assert.equal(scans,0,'cached background side must avoid full panel actor-tree traversal');
});
test('Overview hiding restyle skips the CSS transition once and restores it without a paint change',()=>{
    // Cinnamon's St keeps a node's rendered box-shadow for one size only; a
    // transition redraws the old Overview node at the restored desktop size.
    const e=environment();e.ext.enable();const engine=e.ext._styleEngine,st=state(e);
    const prefs={...e.load('panelProfiles').defaultValues(),transitionDuration:180};
    let suppressed=false;engine._options.isTransitionSuppressed=()=>suppressed;
    const durationFree=css=>css.replace(/transition-duration: \d+;/,'');
    engine.sync(e.panel,st,prefs,40,false,false);
    assert.ok(e.actor.style.includes('transition-duration: 180;'));
    let writes=e.actor.styleWrites;
    suppressed=true;engine.sync(e.panel,st,prefs,40,false,false);
    assert.equal(e.actor.styleWrites,writes,'an unchanged panel is not rewritten only to drop its transition');
    engine.sync(e.panel,st,prefs,90,false,false);
    assert.equal(e.actor.styleWrites,writes+1);assert.ok(e.actor.style.includes('transition-duration: 0;'));
    const hiding=e.actor.style;writes=e.actor.styleWrites;
    engine.sync(e.panel,st,prefs,90,false,false);
    assert.equal(e.actor.styleWrites,writes,'a repeated suppressed pass is idempotent');
    suppressed=false;engine.sync(e.panel,st,prefs,90,false,false);
    assert.equal(e.actor.styleWrites,writes+1,'the next regular pass restores the configured duration');
    assert.ok(e.actor.style.includes('transition-duration: 180;'));
    assert.equal(durationFree(e.actor.style),durationFree(hiding),'restoring the duration must not change what St paints');
    writes=e.actor.styleWrites;engine.sync(e.panel,st,prefs,90,false,false);assert.equal(e.actor.styleWrites,writes);
    e.ext.disable();assert.equal(e.errors.length,0);
});
if(failures)process.exitCode=1;
