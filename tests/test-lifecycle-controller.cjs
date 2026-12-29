// SPDX-License-Identifier: GPL-3.0-or-later
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
const source=process.env.AP_CONTROLLER_SOURCE||path.join(__dirname,'../src/extension.ts');
const code=ts.transpileModule(fs.readFileSync(source,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.None}}).outputText;
const fixture=fs.readFileSync(path.join(__dirname,'test-extension.js'),'utf8').split(/^test\(/m)[0];
const filesystem={...fs,readFileSync(file,...args){return String(file).endsWith('/extension.js')?code:fs.readFileSync(file,...args);}};
const moduleFixture={exports:{}};
vm.runInNewContext(fixture+'\nmodule.exports={environment,Window,setPanelPrefs};',{require:name=>name==='node:fs'?filesystem:require(name),__dirname,process,console,module:moduleFixture});
const e=moduleFixture.exports.environment();
e.ext._writeDiagnostics();
let previous=null;
for(let cycle=0;cycle<3;cycle++){
    e.ext.enable();
    const writer=e.ext._diagnosticsWriter,id=writer.pendingSourceId;
    assert.notEqual(writer,previous,'each activation needs a live writer rather than a terminal removed one');
    assert.ok(id,'each activation schedules diagnostics');
    e.ext.enable();assert.equal(e.ext._diagnosticsWriter,writer,'already enabled is idempotent');
    const pending=e.sources.get(id);assert.ok(pending);e.sources.delete(id);pending.fn();
    assert.equal(e.getWriteCount(),cycle+1,'diagnostics remain writable on every activation');
    e.ext.disable();assert.equal(e.sources.size,0);assert.equal(e.ext._signalRegistry.connectionCount,0);
    assert.equal(e.ext._panelStates.size,0);previous=writer;
}
assert.equal(e.errors.length,0);
console.log('OK controller lifecycle: diagnostics reopen on each activation; duplicate enable and complete disable remain clean');

for(const [name, target] of [
    ['window-created','display'],['active-workspace-changed','workspace_manager'],['switch-workspace','window_manager']
]){
    const f=moduleFixture.exports.environment();f.ext.enable();
    const object=f.globalObj[target];
    const old=[...object._signals.values()].find(s=>s.name===name).cb;
    f.ext.disable();
    const win=new moduleFixture.exports.Window();f.workspace.windows=[win];
    f.globalObj.get_window_actors=()=>assert.fail('a retained callback cannot scan actors while disabled');
    if(name==='window-created')old(object,win);else old(object);
    assert.equal(f.ext._windowTracker.watchedCount,0,'a retained global callback cannot register windows while disabled');
    assert.equal(f.ext._signalRegistry.connectionCount,0);assert.equal(f.sources.size,0);
}
console.log('OK controller lifecycle: retained global window/workspace callbacks cannot register disabled resources');

{
    const g=moduleFixture.exports.environment();
    const menuProto=g.imports.ui.popupMenu.PopupMenu.prototype,tooltipProto=g.imports.ui.tooltips.PanelItemTooltip.prototype;
    const origCalc=menuProto._calculatePosition,origShow=tooltipProto.show;
    g.ext.enable();
    assert.equal(menuProto._calculatePosition,origCalc,'default non-floating panel must not install global popup anchors');
    assert.equal(tooltipProto.show,origShow);
    moduleFixture.exports.setPanelPrefs(g,{edgeOffsetEnabled:true});
    assert.notEqual(menuProto._calculatePosition,origCalc);
    assert.notEqual(tooltipProto.show,origShow);
    g.setPanels([]);
    g.ext.disable();
    assert.equal(menuProto._calculatePosition,origCalc,'disable must restore popup anchors even when managed panels vanished beforehand');
    assert.equal(tooltipProto.show,origShow,'disable must restore tooltip anchors even when managed panels vanished beforehand');
    assert.equal(g.errors.length,0);
    assert.equal(g.sources.size,0);
}
console.log('OK controller lifecycle: vanished panels still release popup and tooltip anchors on disable');

const signalOwners=f=>[f.globalObj.display,f.globalObj.window_manager,f.globalObj.workspace_manager,f.settings,f.main.themeManager,f.main.overview,f.main.expo,f.layout,f.actor];
const signalCounts=f=>signalOwners(f).map(owner=>owner._signals.size);
const panelLook=f=>({x:f.actor.x,y:f.actor.y,width:f.actor.width,height:f.actor.height,style:f.actor.style});
const customized=()=>{
    const f=moduleFixture.exports.environment(),signals=signalCounts(f),look=panelLook(f);
    f.ext.enable();
    moduleFixture.exports.setPanelPrefs(f,{customWidthEnabled:true,widthPercent:60,edgeOffsetEnabled:true,edgeMargin:10,roundedCornersEnabled:true,normalOpacity:40});
    assert.notDeepEqual(panelLook(f),look,'the fixture must start from a customized panel');
    return {f,signals,look};
};
for(const [owner,step] of [
    ['_nativeInteractionCoordinator','cancelAll'],['_updateScheduler','cancel'],['_panelRuntimeObserver','cancelGeometrySettles'],
    ['_diagnosticsWriter','cancel'],['_windowTracker','clear'],['_panelContextMenuIntegration','clear'],['_nativeAutohideBridge','clear'],
    ['_panelRuntimeObserver','clearTracking'],['_signalRegistry','disconnectAll'],[null,'_saveAdoptedProfiles']
]){
    const {f,signals,look}=customized(),settings=f.ext.settings,target=owner?f.ext[owner]:f.ext;
    target[step]=()=>{throw new Error(`${step} failed`);};
    f.ext.disable();
    assert.deepEqual(panelLook(f),look,`${step}: a failed cleanup step must not keep the panel customized`);
    assert.equal(settings.finalized,true,`${step}: a failed cleanup step must not keep the settings bound`);
    assert.equal(f.ext.settings,null);
    assert.ok(f.errors.some(message=>String(message).includes(`${step} failed`)),`${step}: the failure is logged`);
    if(step!=='disconnectAll')assert.deepEqual(signalCounts(f),signals,`${step}: a failed cleanup step must not leave signals connected`);
}
console.log('OK controller lifecycle: one failing cleanup step never keeps a customized panel, bound settings or connected signals');

for(const [owner,step] of [[null,'_ensurePanelProfiles'],['_windowTracker','watchExistingWindows'],[null,'_syncAllPanels']]){
    const f=moduleFixture.exports.environment(),signals=signalCounts(f),look=panelLook(f),target=owner?f.ext[owner]:f.ext,original=target[step];
    target[step]=()=>{throw new Error(`${step} failed`);};
    assert.throws(()=>f.ext.enable(),/failed/,`${step}: Cinnamon must learn that the activation failed`);
    assert.equal(f.ext._enabled,false,`${step}: a failed activation is not left half enabled`);
    assert.deepEqual(signalCounts(f),signals,`${step}: a failed activation leaves no signals`);
    assert.equal(f.sources.size,0,`${step}: a failed activation leaves no timers`);
    assert.deepEqual(panelLook(f),look);assert.equal(f.ext.settings,null);
    target[step]=original;
    f.ext.enable();assert.equal(f.ext._enabled,true,`${step}: the next activation starts clean`);f.ext.disable();
}
console.log('OK controller lifecycle: a failed activation undoes itself and can be retried');
