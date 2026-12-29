// SPDX-License-Identifier: GPL-3.0-or-later
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
const asModule = require('./as-module.cjs');
const project=path.join(__dirname,'..');
const source=process.env.AP_LIFECYCLE_WINDOW_TRACKER_SOURCE || path.join(project,'src/windowTracker.ts');
function load(name){
    const filename=name==='windowTracker'?source:path.join(project,'src',name+'.ts');
    const module={exports:{}};
    const code=ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.None}}).outputText;
    vm.runInNewContext(asModule(code),{module,require:name=>load(name.replace(/^\.\//,'')),imports:{gi:{Meta:{WindowType:{NORMAL:0,DIALOG:1,MODAL_DIALOG:2,UTILITY:3}}}}},{filename});
    return module.exports;
}
class Window{
    constructor(){this.handlers=new Map();this.next=0;this.monitor=1;this.closing=false;this.nativeReads=0;}
    connect(signal,callback){const id=++this.next;this.handlers.set(id,{signal,callback});return id;}
    disconnect(id){this.handlers.delete(id);}
    is_finalized(){return false;}
    get_monitor(){this.nativeReads++;assert.equal(this.closing,false,'a closing window must use its cached monitor');return this.monitor;}
    get_window_type(){return 0;}
    located_on_workspace(){return true;}
    showing_on_its_workspace(){return true;}
    emit(signal){for(const h of [...this.handlers.values()])if(h.signal===signal)h.callback(this);}
    callback(signal){return [...this.handlers.values()].find(h=>h.signal===signal).callback;}
}
function environment(){
    const registry=new (load('signalRegistry').SignalRegistry)(),windows=[],changes=[];
    const workspace={list_windows:()=>windows,get_showing_desktop:()=>false};
    const tracker=new (load('windowTracker').WindowTracker)({getActiveWorkspace:()=>workspace,getWindowActors:()=>[],
        connect:(...args)=>registry.connect(...args),disconnectGroup:group=>registry.disconnectGroup(group),
        onWindowChanged:(win,kind)=>changes.push({win,kind,monitors:[...tracker.affectedMonitors(win)]}),metrics:{windowSnapshotBuilds:0,windowsScanned:0}});
    return {registry,windows,changes,tracker};
}
for(const delayed of ['position-changed','size-changed','notify::minimized','unmanaging','unmanaged']){
    const e=environment(),win=new Window();e.windows.push(win);e.tracker.watchWindow(win);
    const old=win.callback(delayed);e.tracker.clear();
    // The same live Meta.Window survives extension disable/enable.
    e.tracker.watchExistingWindows();e.tracker.buildSnapshot();
    const signals=e.registry.connectionCount,reads=win.nativeReads;
    old(win);
    assert.equal(e.changes.length,0,delayed+': a retired callback cannot affect the new watch');
    assert.equal(win.nativeReads,reads,delayed+': retired callbacks must not query native state');
    assert.equal(e.tracker.snapshotReady,true);assert.equal(e.tracker.watchedCount,1);
    assert.equal(e.registry.connectionCount,signals,'new listeners remain connected');
    win.emit('position-changed');assert.equal(e.changes.length,1,'the active generation still receives changes');
    win.closing=true;win.emit('unmanaging');
    assert.equal(e.tracker.watchedCount,0);assert.equal(e.registry.connectionCount,0);
    assert.deepEqual(e.changes.at(-1).monitors,[1]);
    e.tracker.clear();
}
console.log('OK window watch generations: delayed callbacks cannot affect a live window after clear/rewatch; current close retains cached monitor cleanup');

{
    const e=environment(),first=new Window(),second=new Window();e.windows.push(first);e.tracker.watchExistingWindows();
    const late=first.callback('unmanaging');e.tracker.clear();e.windows.splice(0,1,second);e.tracker.watchExistingWindows();
    late(first);
    const count=e.registry.connectionCount;assert.ok(count>0,'another window in the new enable keeps its listeners');
    second.emit('position-changed');assert.equal(e.changes.length,1);
    e.tracker.clear();assert.equal(e.registry.connectionCount,0);
}
console.log('OK window group lifetime: a retired close cannot disconnect another window after re-enable');
