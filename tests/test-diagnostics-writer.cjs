// SPDX-License-Identifier: GPL-3.0-or-later
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const asModule = require('./as-module.cjs');

const root = process.env.AP_EXTENSION_ROOT || path.join(__dirname, '../dist/adaptive-panel@mykesarria');
const source = fs.readFileSync(path.join(root, 'diagnosticsWriter.js'), 'utf8');
const pending = [];
const written = {};
let writesStarted = 0;

class FakeGioFile {
    constructor(pathname) { this.pathname = pathname; }
    replace_contents_async(contents, _etag, _backup, _flags, _cancellable, callback) {
        writesStarted++;
        pending.push(() => {
            written[this.pathname] = String(contents);
            callback(this, {ok: true});
        });
    }
    replace_contents_finish(result) {
        if (!result.ok) throw new Error('write failed');
        return [true, null];
    }
    delete_async(_priority, _cancellable, callback) {
        pending.push(() => {
            delete written[this.pathname];
            callback(this, {ok: true});
        });
    }
    delete_finish(result) {
        if (!result.ok) throw new Error('delete failed');
        return true;
    }
}

const sources = new Map();
let nextSource = 0;
const imports = {
    ui: {main: {}},
    byteArray: {fromString: value => value},
    mainloop: {
        timeout_add: (_delay, callback) => { const id = ++nextSource; sources.set(id, callback); return id; },
        source_remove: id => { sources.delete(id); }
    },
    gi: {
        GLib: {PRIORITY_DEFAULT: 0},
        Gio: {
            File: {new_for_path: pathname => new FakeGioFile(pathname)},
            FileCreateFlags: {REPLACE_DESTINATION: 1}
        }
    }
};
const mod = {exports: {}};
vm.runInNewContext(asModule(source), {imports, module: mod, exports: mod.exports}, {filename: 'diagnosticsWriter.js'});
const errors = [];
const writer = new mod.exports.DiagnosticsWriter('/tmp/adaptive-panel-test-state.json', 400, message => errors.push(message));

writer.flush(() => 'first');
writer.flush(() => 'second');
writer.flush(() => 'first');
assert.equal(writesStarted, 1, 'only one Gio write may be active');
pending.shift()();
assert.equal(writesStarted, 1, 'returning to the active snapshot must discard stale queued state');
assert.equal(written['/tmp/adaptive-panel-test-state.json'], 'first');

writer.flush(() => 'second');
writer.flush(() => 'latest');
assert.equal(writesStarted, 2);
pending.shift()();
assert.equal(writesStarted, 3, 'completion must start the latest queued snapshot');
pending.shift()();
assert.equal(written['/tmp/adaptive-panel-test-state.json'], 'latest');
assert.equal(errors.length, 0);

writer.flush(() => 'latest');
assert.equal(writesStarted, 3, 'an unchanged snapshot must not be rewritten');
writer.flush(() => 'in-flight');
writer.flush(() => 'latest');
assert.equal(writesStarted, 4);
pending.shift()();
assert.equal(writesStarted, 5, 'returning to the last confirmed state while another write is active must be queued');
pending.shift()();
assert.equal(written['/tmp/adaptive-panel-test-state.json'], 'latest');
writer.flush(() => 'before-remove');
assert.equal(writesStarted, 6);
writer.remove();
pending.shift()();
assert.equal(pending.length, 1, 'removal must wait until the active atomic replace completes');
pending.shift()();
assert.equal(Object.hasOwn(written, '/tmp/adaptive-panel-test-state.json'), false);
writer.schedule(() => 'after-remove');
assert.equal(sources.size, 0, 'a removed writer must reject new schedules');
assert.equal(errors.length, 0);

console.log('OK diagnostics writer serializes async snapshots, coalesces to latest and removes after in-flight completion');

// Simulate reloading the module while the previous generation still has Gio work.
const reloaded={exports:{}};
vm.runInNewContext(asModule(source),{imports,module:reloaded,exports:reloaded.exports},{filename:'reloaded-diagnosticsWriter.js'});
for(const stage of ['write','delete','removed-successor']){
    const filename='/tmp/adaptive-panel-reload-'+stage+'.json';
    const old=new mod.exports.DiagnosticsWriter(filename,400,m=>errors.push(m));
    old.flush(()=> 'old');
    if(stage==='delete')pending.shift()();
    old.remove();
    if(stage==='removed-successor'){
        const middle=new reloaded.exports.DiagnosticsWriter(filename,400,m=>errors.push(m));
        middle.flush(()=> 'middle');middle.remove();
    }
    const latest=new reloaded.exports.DiagnosticsWriter(filename,400,m=>errors.push(m));
    latest.flush(()=> 'new');assert.equal(pending.length,1,'new generation must wait for the old write or delete');
    pending.shift()();assert.equal(pending.length,1,'old completion hands the path directly to the new generation');
    pending.shift()();assert.equal(written[filename],'new');assert.equal(pending.length,0,'old generation cannot delete the new snapshot');
    const count=writesStarted;latest.flush(()=> 'new');assert.equal(writesStarted,count);
    latest.remove();pending.shift()();assert.equal(Object.hasOwn(written,filename),false);
}
assert.equal(errors.length,0);
assert.equal(imports.ui.main._adaptivePanelDiagnosticLanes.size,0,'completed teardown releases all shared lanes');
console.log('OK diagnostics writer: reloads serialize generations across pending writes and deletes');
