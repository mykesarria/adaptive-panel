// SPDX-License-Identifier: GPL-3.0-or-later
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');

function projectNames() {
    const config = JSON.parse(fs.readFileSync(path.join(root, 'tsconfig.json'), 'utf8'));
    const references = Array.isArray(config.references) ? config.references : [];
    const names = references.map(reference => {
        const value = reference && typeof reference.path === 'string' ? reference.path : '';
        const base = path.basename(value, path.extname(value));
        if (!base)
            throw new Error(`Invalid tsconfig project reference: ${JSON.stringify(reference)}`);
        return base;
    });
    if (names.length === 0)
        throw new Error('tsconfig.json has no project references.');
    if (new Set(names).size !== names.length)
        throw new Error('tsconfig.json contains duplicate project references.');
    return names;
}

module.exports = { root, projectNames };
