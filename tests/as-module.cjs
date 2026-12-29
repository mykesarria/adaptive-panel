// SPDX-License-Identifier: GPL-3.0-or-later
'use strict';
// Runtime modules export `var api` and import through Cinnamon's importer. Tests
// load them one by one in a vm context that supplies `module` and `require`, so
// connect both. Kept on one line to preserve line numbers in stack traces.
const prefix = 'var __load = typeof require === "undefined" ? null : require;' +
    ' require = path => ({api: __load(path)});' +
    ' var __meta = {imports: new Proxy({}, {get: (_target, name) => require("./" + String(name))})};';
module.exports = code => `${prefix} ${code}\nif (typeof api !== "undefined") module.exports = api;`;
// Same-realm load for pure modules, so strict deepEqual sees ordinary prototypes.
module.exports.load = filename => {
    const container = {exports: {}};
    new Function('module', module.exports(require('node:fs').readFileSync(filename, 'utf8')))(container);
    return container.exports;
};
