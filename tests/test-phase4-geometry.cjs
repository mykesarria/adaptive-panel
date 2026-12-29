// SPDX-License-Identifier: GPL-3.0-or-later
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const asModule = require('./as-module.cjs');

function load(name) {
    const source = fs.readFileSync(path.join(__dirname, '../src', name + '.ts'), 'utf8');
    const code = ts.transpileModule(source, {compilerOptions: {target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.None}}).outputText;
    const context = {module:{exports:{}}};
    vm.runInNewContext(asModule(code), context, {filename:name + '.js'});
    return context.module.exports;
}
const engine = load('geometryEngine');
const defaults = load('panelProfiles').defaultValues();
const rectangle = r => ({x:r.x,y:r.y,width:r.width,height:r.height});
const inside = (r, m) => r.x >= m.x && r.y >= m.y && r.x + r.width <= m.x + m.width && r.y + r.height <= m.y + m.height;

// Two horizontal panels can consume all available height on a small HiDPI screen.
for (const position of ['left','right']) for (const topObstacleHeight of [180,240]) {
    const monitor = {x:-320,y:50,width:320,height:180};
    const nativeGeometry = engine.nativePanelGeometry({position,monitor,thickness:80,topObstacleHeight,bottomObstacleHeight:240});
    for (const widthMode of ['percent','fixed','content','full']) for (const alignment of ['left','center','right']) {
        for (const customWidthEnabled of [false,true]) for (const fullPanelMode of [false,true]) {
            const prefs = {...defaults,customWidthEnabled,widthMode,alignment,edgeOffsetEnabled:true,edgeMargin:8};
            const actual = engine.desiredPanelGeometry({position,horizontal:false,monitor,nativeGeometry,thickness:80,
                prefs,scale:2,contentLength:68,fullPanelMode,attachedToEdge:false});
            assert.ok(inside(actual,monitor),position + ' remains inside a screen whose horizontal panels consume its height');
            assert.equal(actual.height,1,'an exhausted axis retains its minimal existing fallback');
        }
    }
}
console.log('OK exhausted vertical space: desired dock/full/offset geometry remains inside small HiDPI monitors');

for (const position of ['top','bottom','left','right']) for (const widthMode of ['percent','fixed','content','full']) {
    const monitor = {x:500,y:-90,width:160,height:90};
    const horizontal = position === 'top' || position === 'bottom';
    const nativeGeometry = engine.nativePanelGeometry({position,monitor,thickness:240,topObstacleHeight:240,bottomObstacleHeight:240});
    for (const fullPanelMode of [false,true]) {
        const prefs = {...defaults,customWidthEnabled:true,widthMode,widthPixels:10000,widthPercent:100,sideMargin:500,edgeOffsetEnabled:true,edgeMargin:200,alignment:'right'};
        const actual = engine.desiredPanelGeometry({position,horizontal,monitor,nativeGeometry,thickness:240,
            prefs,scale:2,contentLength:10000,fullPanelMode,attachedToEdge:false});
        assert.ok(actual.width > 0 && actual.height > 0 && inside(actual,monitor),'both dimensions and origin fit: ' + position + '/' + widthMode);
    }
}
console.log('OK extreme geometry: four edges, all length modes, full state and thickness larger than the screen');

// Ordinary geometry and state transitions retain the existing alignment and margins.
const monitor = {x:-1920,y:-200,width:1920,height:1080};
const expected = {
    top:{x:-1440,y:-184,width:960,height:80},
    bottom:{x:-1440,y:784,width:960,height:80},
    left:{x:-1904,y:84,width:80,height:504},
    right:{x:-96,y:84,width:80,height:504}
};
for (const position of ['top','bottom','left','right']) {
    const horizontal = position === 'top' || position === 'bottom';
    const nativeGeometry = engine.nativePanelGeometry({position,monitor,thickness:80,topObstacleHeight:32,bottomObstacleHeight:40});
    const prefs = {...defaults,customWidthEnabled:true,widthMode:'percent',widthPercent:50,sideMargin:12,alignment:'center',edgeOffsetEnabled:true,edgeMargin:8};
    const input = {position,horizontal,monitor,nativeGeometry,thickness:80,prefs,scale:2,fullPanelMode:false,attachedToEdge:false};
    assert.deepEqual(rectangle(engine.desiredPanelGeometry(input)),expected[position]);
    const full = engine.desiredPanelGeometry({...input,fullPanelMode:true});
    assert.deepEqual(rectangle(full),rectangle(nativeGeometry));
    const attached = engine.desiredPanelGeometry({...input,attachedToEdge:true});
    assert.equal(horizontal ? attached.y : attached.x,horizontal ? nativeGeometry.y : nativeGeometry.x);
    assert.deepEqual(rectangle(engine.desiredPanelGeometry(input)),expected[position],'floating geometry returns after full/attached transitions');
}
console.log('OK four-edge geometry: negative monitor origin, scale 2, normal/full/attached and floating return');
