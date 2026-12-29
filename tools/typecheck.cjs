// SPDX-License-Identifier: GPL-3.0-or-later
'use strict';
const ts = require('typescript');
const path = require('node:path');
const {root, projectNames} = require('./projects.cjs');
const host = { ...ts.sys, onUnRecoverableConfigFileDiagnostic: d => { throw new Error(ts.flattenDiagnosticMessageText(d.messageText, '\n')); } };
let errors = 0;
for (const name of projectNames()) {
    const cfg = ts.getParsedCommandLineOfConfigFile(path.join(root, 'configs', name + '.json'), {}, host);
    if (!cfg) throw new Error('Missing compiler configuration: ' + name);
    const program = ts.createProgram(cfg.fileNames, { ...cfg.options, noEmit: true, incremental: false, composite: false });
    const diagnostics = [...cfg.errors, ...ts.getPreEmitDiagnostics(program)];
    if (diagnostics.length) {
        process.stderr.write(ts.formatDiagnosticsWithColorAndContext(diagnostics, {
            getCurrentDirectory: () => root, getCanonicalFileName: f => f, getNewLine: () => '\n'
        }));
        errors += diagnostics.length;
    } else console.log('OK strict typecheck: ' + name + '.ts');
}
process.exitCode = errors ? 1 : 0;
