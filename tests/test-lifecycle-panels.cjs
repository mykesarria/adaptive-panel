// SPDX-License-Identifier: GPL-3.0-or-later
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const asModule = require('./as-module.cjs');

function environment() {
    const source = process.env.AP_OBSERVER_SOURCE || path.join(__dirname, '../src/panelRuntimeObserver.ts');
    const code = ts.transpileModule(fs.readFileSync(source, 'utf8'), {compilerOptions:{target:ts.ScriptTarget.ES2020}}).outputText;
    const sources = new Map(), updates = [], refreshes = [];
    let serial = 0, enabled = true, contentReady = true, refreshHook = null;
    const imports = {mainloop:{
        timeout_add(_delay, callback) { const id = ++serial; sources.set(id, callback); return id; },
        source_remove(id) { sources.delete(id); }
    }};
    const module = {exports:{}};
    vm.runInNewContext(asModule(code), {imports,module,require:()=>({restorePanelLayout(){}})});
    const observer = new module.exports.PanelRuntimeObserver({
        signals:{disconnectGroup(){}},isEnabled:()=>enabled,panelKey:p=>String(p.panelId),
        queueUpdate:(mask,id)=>updates.push({mask,id}),
        refreshContentGeometry:id=>{refreshes.push(id);return refreshHook ? refreshHook(id) : contentReady;},
        geometryReservationMask:1,windowLayoutMask:2
    });
    function tick(id) {
        const callback = sources.get(id);assert.equal(typeof callback,'function');
        if (!callback()) sources.delete(id);
    }
    return {observer,sources,updates,refreshes,tick,setEnabled:value=>enabled=value,setReady:value=>contentReady=value,
        setRefreshHook:value=>refreshHook=value};
}

for (const kind of ['geometry','autohide','content']) {
    if (process.env.AP_PANEL_CALLBACK_CASE && process.env.AP_PANEL_CALLBACK_CASE !== kind) continue;
    const e=environment(), o=e.observer;
    const schedule=()=>kind==='geometry'?o.scheduleGeometrySettle('1'):kind==='autohide'?o.scheduleAutohideReconcile({panelId:1}):o.scheduleContentSettle('1');
    const cancel=()=>kind==='autohide'?o.cancelAutohideReconcile('1'):o.cancelGeometrySettle('1');
    const map=kind==='geometry'?o.geometrySettleIds:kind==='autohide'?o.autohideSettleIds:o._contentSettleIds;
    schedule();const oldId=map.get('1'),stale=e.sources.get(oldId);
    e.setEnabled(false);cancel();e.setEnabled(true);schedule();
    const currentId=map.get('1');assert.notEqual(currentId,oldId);
    assert.equal(stale(),false,kind+': cancelled callback cannot repeat');
    assert.equal(map.get('1'),currentId,kind+': retired callback cannot erase the new source');
    assert.equal(e.updates.length,0);assert.equal(e.refreshes.length,0,'retired content cannot inspect a replacement actor');
    e.tick(currentId);assert.equal(map.size,0);assert.equal(e.sources.size,0);
    assert.equal(kind==='content'?e.refreshes.length:e.updates.length,1,'current callback still executes exactly once');
    console.log('OK panel callback retirement: '+kind+' preserves the new generation and leaves no source');
}

if (!process.env.AP_PANEL_CALLBACK_CASE || process.env.AP_PANEL_CALLBACK_CASE === 'content-retry') {
    const e=environment(),o=e.observer;e.setReady(false);
    o.scheduleContentSettle('1');const oldId=o._contentSettleIds.get('1'),stale=e.sources.get(oldId);
    o.cancelGeometrySettle('1');o.scheduleContentSettle('1');const currentId=o._contentSettleIds.get('1');
    assert.equal(stale(),false,'retired content retries must stop even when new content is unmapped');
    e.tick(currentId);assert.equal(o._contentSettleIds.get('1'),currentId,'active unmapped content still retries');
    e.setReady(true);e.tick(currentId);assert.equal(o._contentSettleIds.size,0);assert.equal(e.sources.size,0);
    assert.equal(e.refreshes.length,2);
    console.log('OK content settle retries only its active source until mapping succeeds');
}

if (!process.env.AP_PANEL_CALLBACK_CASE || process.env.AP_PANEL_CALLBACK_CASE === 'content-reentrant') {
    for (const ready of [false,true]) {
        const e=environment(),o=e.observer;
        o.scheduleContentSettle('1');const oldId=o._contentSettleIds.get('1');
        e.setRefreshHook(()=>{o.cancelGeometrySettle('1');o.scheduleContentSettle('1');return ready;});
        e.tick(oldId);
        const currentId=o._contentSettleIds.get('1');
        assert.ok(currentId&&currentId!==oldId,'a refresh that retires itself preserves its replacement');
        e.setRefreshHook(null);e.tick(currentId);
        assert.equal(o._contentSettleIds.size,0);assert.equal(e.sources.size,0);
    }
    console.log('OK content geometry refresh may retire itself without erasing or repeating its replacement');
}
