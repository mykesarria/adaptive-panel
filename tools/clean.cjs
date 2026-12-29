// SPDX-License-Identifier: GPL-3.0-or-later
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
for (const dir of ['.build', '.dist-stage', 'dist', 'release'])
    fs.rmSync(path.join(root, dir), { recursive: true, force: true });
