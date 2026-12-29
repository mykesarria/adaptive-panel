// SPDX-License-Identifier: GPL-3.0-or-later
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const asModule = require('./as-module.cjs');
const sourceRoot = process.env.AP_LIFECYCLE_SOURCE_ROOT || path.join(__dirname, '../src');

function environment() {
    let next = 0, enabled = true, busy = false, syncs = 0, rebuilt = [], writes = 0, built = 0, deleteMode = 'throw', deleteHook;
    const callbacks = new Map(), active = new Map(), errors = [], main = {};
    const pendingWrites = [], pendingDeletes = [], files = {};
    const add = callback => { const id = ++next; callbacks.set(id, callback); active.set(id, callback); return id; };
    const imports = {mainloop:{idle_add:add, timeout_add:(_delay, callback)=>add(callback), source_remove:id=>active.delete(id)},
        byteArray:{fromString:value=>value}, ui:{main}, gi:{GLib:{PRIORITY_DEFAULT:0}, Gio:{FileCreateFlags:{REPLACE_DESTINATION:1},
            File:{new_for_path:filename=>({
                replace_contents_async(contents,_etag,_backup,_flags,_cancellable,callback){
                    writes++;pendingWrites.push(()=>{files[filename]=contents;callback(this,{});});
                },replace_contents_finish:()=>[true,null],delete_finish:()=>true,
                delete_async(_priority,_cancellable,callback){
                    if(deleteHook)deleteHook();
                    if(deleteMode==='throw')throw new Error('delete failed before dispatch');
                    pendingDeletes.push(()=>{delete files[filename];callback(this,{});});
                }
            })}}}};
    const modules = new Map();
    function load(name) {
        if (modules.has(name)) return modules.get(name);
        const code = ts.transpileModule(fs.readFileSync(path.join(sourceRoot,name+'.ts'),'utf8'),
            {compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.None}}).outputText;
        const module = {exports:{}};
        vm.runInNewContext(asModule(code),{imports,module,require:name=>name==='./cinnamonAdapter'?{isPointerBusy:()=>busy}:load(name.slice(2))},
            {filename:name+'.js'});
        modules.set(name,module.exports); return module.exports;
    }
    const S = load('updateScheduler');
    const ownership = {reasons:new Set(), get nativeReasons(){return [...this.reasons];},
        acquire(reason){this.reasons.add(reason);},release(reason){this.reasons.delete(reason);},
        clear(){this.reasons.clear();},isCinnamonOwned(){return this.reasons.size>0;}};
    const scheduler = new S.UpdateScheduler({isEnabled:()=>enabled,isBlocked:()=>false,invalidateWindows(){},
        onSync(){syncs++;},onError:message=>errors.push(message),metrics:{updateRequests:0,coalescedUpdates:0}});
    const coordinator = new (load('nativeInteractionCoordinator').NativeInteractionCoordinator)({ownership,updateScheduler:scheduler,
        metrics:{ownershipDeferrals:0,ownershipReconciliations:0},isEnabled:()=>enabled,readPanelEditMode:()=>false,
        syncAll(){syncs++;},syncPending(){syncs++;},invalidateWindowSnapshot(){},watchExistingWindows(){},prepareTopologyChange(){},
        performRebuild(reason){rebuilt.push(reason);},writeDiagnostics(){},onError:message=>errors.push(message)});
    return {load,main,S,scheduler,coordinator,ownership,callbacks,active,errors,
        setEnabled(value){enabled=value;},setBusy(value){busy=value;},get syncs(){return syncs;},get rebuilt(){return rebuilt;},
        get writes(){return writes;},build(){built++;return 'snapshot';},get built(){return built;},files,
        setDeleteMode(value){deleteMode=value;},onDelete(callback){deleteHook=callback;},pendingDeletes,
        completeWrite(){pendingWrites.shift()();},completeDelete(){pendingDeletes.shift()();},
        fire(id){active.delete(id);return callbacks.get(id)();}};
}

function test(name, fn) {
    if(process.env.AP_TEST_FILTER && !name.includes(process.env.AP_TEST_FILTER))return;
    fn(); console.log('OK '+name);
}

test('lifecycle callbacks: an old idle cannot consume or untrack a newer update batch',()=>{
    const e=environment();e.scheduler.queue(e.S.DIRTY_GEOMETRY,'old');const old=[...e.active.keys()][0];
    e.scheduler.cancel();e.scheduler.clearPending();e.setEnabled(false);e.setEnabled(true);
    e.scheduler.queue(e.S.DIRTY_STYLE,'new');const next=[...e.active.keys()][0];
    assert.equal(e.fire(old),false);assert.equal(e.syncs,0,'retired idle must not run a new-generation sync');
    assert.equal(e.scheduler.pendingIdleUpdate,true);assert.equal(e.scheduler.pendingPanelDirtyCount,1);
    assert.equal(e.active.has(next),true);assert.equal(e.fire(next),false);
    assert.equal(e.syncs,1);assert.equal(e.scheduler.pendingIdleUpdate,false);assert.equal(e.scheduler.pendingPanelDirtyCount,0);
});

test('lifecycle callbacks: pending work is handed over once',()=>{
    const e=environment();e.scheduler.markGlobal(e.S.DIRTY_STRUT);e.scheduler.markPanel('2',e.S.DIRTY_STYLE);
    const pending=e.scheduler.takePending();
    assert.equal(pending.globalMask,e.S.DIRTY_STRUT);assert.equal(pending.panelMasks.size,1);assert.equal(pending.panelMasks.get('2'),e.S.DIRTY_STYLE);
    const empty=e.scheduler.takePending();assert.equal(empty.globalMask,0);assert.equal(empty.panelMasks.size,0);
    assert.equal(pending.panelMasks.size,1,'the caller keeps its own copy');
});

test('lifecycle callbacks: a replaced profile timer cannot repeat or clear the active timer',()=>{
    const e=environment(),c=e.coordinator;c.scheduleProfileSettledSync();const old=c.profileSettleSourceId;
    c.cancelAll();c.scheduleProfileSettledSync();const next=c.profileSettleSourceId;e.setBusy(true);
    assert.equal(e.fire(old),false,'stale pointer retry must not re-arm itself');
    assert.equal(c.profileSettleSourceId,next);assert.equal(e.syncs,0);
    e.setBusy(false);assert.equal(e.fire(next),false);assert.equal(e.syncs,1);
});

for(const [kind,schedule,key,reason] of [
    ['workspace','scheduleWorkspaceSync','workspaceSettleSourceId','workspace-settle'],
    ['shell','scheduleShellSettledSync','shellSettleSourceId','shell-settle']
])test('lifecycle callbacks: a retired '+kind+' settle cannot release its successor ownership',()=>{
    const e=environment(),c=e.coordinator;c[schedule]();const old=c[key];c.cancelAll();c[schedule]();const next=c[key];
    assert.equal(e.fire(old),false);assert.equal(c[key],next);assert.equal(e.ownership.nativeReasons.includes(reason),true);
    assert.equal(e.syncs,0);assert.equal(e.fire(next),false);assert.equal(e.syncs,1);assert.equal(e.ownership.isCinnamonOwned(),false);
});

test('lifecycle callbacks: an old completion latch cannot erase the new reentrant completion',()=>{
    const e=environment(),c=e.coordinator;c.completeWorkspaceSwitch();const old=c.workspaceCompletionLatchSourceId;
    c.cancelAll();c.completeWorkspaceSwitch();const next=c.workspaceCompletionLatchSourceId;
    assert.equal(e.fire(old),false);assert.equal(c.workspaceCompletionLatchSourceId,next);
    assert.equal(c.snapshot().workspaceCompletionLatched,true);
    c.beginWorkspaceSwitch();assert.equal(c.snapshot().workspaceSwitching,false,'the matching begin must consume the current completion');
    assert.equal(e.ownership.nativeReasons.includes('workspace-switch'),false);c.cancelAll();assert.equal(e.active.size,0);
});

test('lifecycle callbacks: retired topology work cannot release a new topology or create a rebuild',()=>{
    const e=environment(),c=e.coordinator;c.onPanelTopologyChanged();const old=c.panelTopologySettleSourceId;
    c.cancelAll();c.onPanelTopologyChanged();const next=c.panelTopologySettleSourceId;
    assert.equal(e.fire(old),false);assert.equal(c.panelTopologySettleSourceId,next);
    assert.equal(e.ownership.nativeReasons.includes('panel-topology'),true);assert.equal(c.rebuildPending,false);
    assert.equal(e.fire(next),false);assert.equal(c.rebuildPending,true);assert.equal(e.ownership.isCinnamonOwned(),false);
    e.fire(c.rebuildSourceId);assert.deepEqual(e.rebuilt,['panels-enabled-settled']);
});

test('lifecycle callbacks: retired rebuild cannot execute or clear a successor rebuild',()=>{
    const e=environment(),c=e.coordinator;c.scheduleRebuild('old');const old=c.rebuildSourceId;
    c.cancelAll();c.scheduleRebuild('new');const next=c.rebuildSourceId;
    assert.equal(e.fire(old),false);assert.equal(c.rebuildSourceId,next);assert.deepEqual(e.rebuilt,[]);
    assert.equal(e.fire(next),false);assert.deepEqual(e.rebuilt,['new']);
});

test('lifecycle callbacks: a canceled diagnostic timer cannot build or write stale state',()=>{
    const e=environment(),writer=new (e.load('diagnosticsWriter').DiagnosticsWriter)('/tmp/ap-lifecycle-diagnostic.json',10,assert.fail);
    writer.schedule(()=>e.build());const old=writer.pendingSourceId;
    writer.cancel();writer.schedule(()=>e.build());const next=writer.pendingSourceId;
    assert.equal(e.fire(old),false);assert.equal(writer.pendingSourceId,next);assert.equal(e.built,0);assert.equal(e.writes,0);
    assert.equal(e.fire(next),false);assert.equal(e.built,1);assert.equal(e.writes,1);
});

test('lifecycle callbacks: synchronous diagnostic deletion failure releases the shared lane',()=>{
    const e=environment(),writer=new (e.load('diagnosticsWriter').DiagnosticsWriter)('/tmp/ap-lifecycle-delete.json',10,assert.fail);
    writer.remove();assert.equal(e.main._adaptivePanelDiagnosticLanes.size,0,'failed best-effort delete must not retain an old controller');
});

test('lifecycle callbacks: repeated removal of an old diagnostic writer cannot delete its successor',()=>{
    const e=environment(),Writer=e.load('diagnosticsWriter').DiagnosticsWriter,filename='/tmp/ap-lifecycle-repeat.json';
    e.setDeleteMode('defer');const old=new Writer(filename,10,assert.fail);old.remove();e.completeDelete();
    const latest=new Writer(filename,10,assert.fail);latest.flush(()=>'latest');
    old.remove();assert.equal(e.pendingDeletes.length,0,'a removed writer cannot start another delete');
    e.completeWrite();assert.equal(e.files[filename],'latest');
    assert.equal(e.main._adaptivePanelDiagnosticLanes.get(filename).current,latest);
});

test('lifecycle callbacks: synchronous delete failure preserves and unblocks a successor lane',()=>{
    for(const replaceLane of [false,true]){
        const e=environment(),Writer=e.load('diagnosticsWriter').DiagnosticsWriter,filename='/tmp/ap-lifecycle-delete-successor.json';
        const old=new Writer(filename,10,assert.fail);let latest;
        e.onDelete(()=>{
            e.onDelete(null);
            if(replaceLane)e.main._adaptivePanelDiagnosticLanes.delete(filename);
            latest=new Writer(filename,10,assert.fail);latest.flush(()=>'latest');
        });
        old.remove();assert.equal(e.main._adaptivePanelDiagnosticLanes.get(filename).current,latest,'old delete must not remove a new owner');
        assert.equal(e.writes,1,'a queued successor is unblocked by the failed delete');
        e.completeWrite();assert.equal(e.files[filename],'latest');
    }
});

test('lifecycle callbacks: Overview hiding restores the style with the geometry, without a CSS transition',()=>{
    const e=environment(),seen=[];
    const c=new (e.load('nativeInteractionCoordinator').NativeInteractionCoordinator)({ownership:e.ownership,updateScheduler:e.scheduler,
        metrics:{ownershipDeferrals:0,ownershipReconciliations:0},isEnabled:()=>true,readPanelEditMode:()=>false,
        syncAll(){seen.push({suppressed:c.styleTransitionSuppressed,deferred:c.overviewStyleDeferred,shell:c.shellViewSync});},syncPending(){this.syncAll();},
        invalidateWindowSnapshot(){},watchExistingWindows(){},prepareTopologyChange(){},performRebuild(){},writeDiagnostics(){},
        onError:message=>e.errors.push(message)});
    c.beginShellTransition('overview',true);assert.equal(c.overviewStyleDeferred,true);
    c.markShellTransitionHiding('overview');
    assert.deepEqual(seen,[{suppressed:true,deferred:false,shell:true}],'one hiding pass applies style and geometry together');
    assert.equal(c.styleTransitionSuppressed,false,'suppression is scoped to the hiding pass');
    c.completeShellTransition('overview');
    assert.deepEqual(seen[1],{suppressed:false,deferred:false,shell:true},'without pass accounting the hidden pass restores the configured transition');
    c.cancelAll();assert.equal(e.errors.length,0);
});

function overviewExitCoordinator(e,seen,applies){
    const metrics={ownershipDeferrals:0,ownershipReconciliations:0,syncPasses:0};
    const c=new (e.load('nativeInteractionCoordinator').NativeInteractionCoordinator)({ownership:e.ownership,updateScheduler:e.scheduler,
        metrics,isEnabled:()=>true,readPanelEditMode:()=>false,
        syncAll(){seen.push({suppressed:c.styleTransitionSuppressed,shell:c.shellViewSync,reasons:e.ownership.nativeReasons.slice()});if(applies())metrics.syncPasses++;},syncPending(){this.syncAll();},
        invalidateWindowSnapshot(){},watchExistingWindows(){},prepareTopologyChange(){},performRebuild(){},writeDiagnostics(){},
        onError:message=>e.errors.push(message)});
    return c;
}

test('lifecycle callbacks: an applied Overview hiding pass is not repeated on hidden; the settled pass reconciles',()=>{
    const e=environment(),seen=[];
    const c=overviewExitCoordinator(e,seen,()=>true);
    c.beginShellTransition('overview',true);
    c.markShellTransitionHiding('overview');
    assert.equal(seen.length,1,'hiding applies the desktop style and geometry once');
    c.completeShellTransition('overview');
    assert.equal(seen.length,1,'hidden does not repeat the full pass in the desktop handoff frame');
    assert.ok(c.shellSettleSourceId,'the authoritative settled pass is still scheduled');
    e.fire(c.shellSettleSourceId);
    assert.equal(seen.length,2,'the settled pass reconciles (and restores the CSS transition)');
    assert.equal(seen[1].suppressed,false);
    assert.equal(e.ownership.nativeReasons.length,0,'no ownership survives the close');
    c.cancelAll();assert.equal(e.errors.length,0);
});

test('lifecycle callbacks: a deferred Overview hiding pass still restores the desktop on hidden',()=>{
    const e=environment(),seen=[];
    let applied=false;
    const c=overviewExitCoordinator(e,seen,()=>applied);
    c.beginShellTransition('overview',true);
    c.markShellTransitionHiding('overview');
    assert.equal(seen.length,1);
    applied=true;
    c.completeShellTransition('overview');
    assert.equal(seen.length,2,'hidden runs the pass the deferred hiding could not apply');
    assert.equal(seen[1].suppressed,false);
    c.cancelAll();assert.equal(e.errors.length,0);
});

test('lifecycle callbacks: a reopened Overview forgets the previous exit pass',()=>{
    const e=environment(),seen=[];
    const c=overviewExitCoordinator(e,seen,()=>true);
    c.beginShellTransition('overview',true);
    c.markShellTransitionHiding('overview');
    c.beginShellTransition('overview',true);
    c.completeShellTransition('overview');
    assert.equal(seen.length,2,'a hidden after a reversed close (no new hiding pass) must sync');
    c.cancelAll();assert.equal(e.errors.length,0);
});
