// SPDX-License-Identifier: GPL-3.0-or-later
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const ownership = require('./as-module.cjs').load(path.resolve(__dirname, '../.build/panelOwnership.js'));

const state = new ownership.PanelOwnership();
assert.equal(state.authority, 'adaptive');
assert.equal(state.isCinnamonOwned(), false);
assert.deepEqual(state.nativeReasons, []);

assert.equal(state.acquire('panel-edit'), true);
assert.equal(state.acquire('panel-edit'), false, 'duplicate acquisition must be idempotent');
assert.equal(state.authority, 'cinnamon');
assert.equal(state.isCinnamonOwned(), true);
assert.deepEqual(state.nativeReasons, ['panel-edit']);

state.acquire('shell:overview');
assert.deepEqual(state.snapshot(), {authority:'cinnamon', nativeReasons:['panel-edit','shell:overview']});
assert.equal(state.release('panel-edit'), true);
assert.equal(state.authority, 'cinnamon', 'another native reason must keep Cinnamon ownership');
assert.equal(state.release('panel-edit'), false);
assert.equal(state.release('shell:overview'), true);
assert.equal(state.authority, 'adaptive');

state.acquire('workspace-settle');
state.acquire('shell-settle');
state.clear();
assert.equal(state.authority, 'adaptive');
assert.deepEqual(state.nativeReasons, []);
console.log('OK panelOwnership: authoritative/adaptive state yields to nested Cinnamon-native interactions without losing reason tracking');
