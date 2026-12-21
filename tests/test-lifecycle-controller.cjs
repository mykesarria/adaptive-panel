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
