// SPDX-License-Identifier: GPL-3.0-or-later
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const engine = require('./as-module.cjs').load(path.resolve(__dirname, '../.build/geometryEngine.js'));

const monitor = {x:0,y:0,width:1920,height:1080};
const bottom = engine.nativePanelGeometry({position:'bottom', monitor, thickness:40});
assert.deepEqual({x:bottom.x,y:bottom.y,width:bottom.width,height:bottom.height}, {x:0,y:1040,width:1920,height:40});

const left = engine.nativePanelGeometry({position:'left', monitor, thickness:40, topObstacleHeight:32, bottomObstacleHeight:40});
assert.deepEqual({x:left.x,y:left.y,width:left.width,height:left.height}, {x:0,y:32,width:40,height:1008});

const prefs = {
    normalOpacity:75,adaptiveEnabled:true,windowOpacity:95,adaptiveTrigger:'touching',touchTolerance:2,transitionDuration:180,
    customHeightEnabled:false,panelHeight:48,customWidthEnabled:true,widthMode:'percent',widthPercent:72,widthPixels:900,
    contentPadding:24,alignment:'center',sideMargin:12,edgeOffsetEnabled:false,edgeMargin:8,
    adaptiveAttachEnabled:false,adaptiveFullPanelEnabled:false,useCustomColor:false,customColor:'rgb(30,30,30)',gradientEnabled:false,gradientColor:'rgb(0,0,0)',gradientDirection:'thickness',borderEnabled:false,borderColor:'rgb(255,255,255)',borderOpacity:20,borderWidth:1,borderSides:'all',
    roundedCornersEnabled:false,cornerRadius:14,styleShadowEnabled:false,shadowBlur:16,shadowOpacity:30,
    overlapControlEnabled:false,allowWindowOverlap:true
};

const centered = engine.desiredPanelGeometry({
    position:'bottom', horizontal:true, monitor, nativeGeometry:bottom,
    thickness:40, prefs,
    fullPanelMode:false, attachedToEdge:false, scale:1
});
assert.equal(centered.width, 1382);
assert.equal(centered.x, 269);
assert.equal(centered.y, 1040);

const floatingPrefs = {...prefs, edgeOffsetEnabled:true, edgeMargin:8};
const vertical = engine.desiredPanelGeometry({
    position:'left', horizontal:false, monitor, nativeGeometry:left,
    thickness:40, prefs:{...floatingPrefs,widthPercent:50},
    fullPanelMode:false, attachedToEdge:false, scale:1
});
assert.equal(vertical.x, 8);
assert.equal(vertical.y, 284);
assert.equal(vertical.height, 504);

const content = engine.desiredPanelGeometry({
    position:'bottom', horizontal:true, monitor, nativeGeometry:bottom,
    thickness:40, prefs:{...prefs,widthMode:'content'},
    fullPanelMode:false, attachedToEdge:false, scale:1, contentLength:777
});
assert.equal(content.width, 777);
assert.equal(content.x, 572);

const fixedMinimum = engine.desiredPanelGeometry({
    position:'bottom', horizontal:true, monitor, nativeGeometry:bottom,
    thickness:40, prefs:{...prefs,widthMode:'fixed',widthPixels:200},
    fullPanelMode:false, attachedToEdge:false, scale:1
});
assert.equal(fixedMinimum.width, 200, 'the 200 px schema minimum must be applied exactly');

const full = engine.desiredPanelGeometry({
    position:'left', horizontal:false, monitor, nativeGeometry:left,
    thickness:40, prefs:floatingPrefs,
    fullPanelMode:true, attachedToEdge:false, scale:1
});
assert.deepEqual({x:full.x,y:full.y,width:full.width,height:full.height}, {x:0,y:32,width:40,height:1008});

// The desired rectangle is configuration-derived. There is deliberately no
// current actor geometry input that a Cinnamon transition could contaminate.
const thick = engine.desiredPanelGeometry({
    position:'bottom', horizontal:true, monitor, nativeGeometry:bottom,
    thickness:58, prefs:floatingPrefs, fullPanelMode:false, attachedToEdge:false, scale:1
});
assert.equal(thick.height,58);
assert.equal(thick.y,1014);

assert.equal(engine.geometryKey({x:1.2,y:2.6,width:100.4,height:40.4}), '1:3:100:40');
assert.equal(engine.geometryEquals({x:1.2,y:2.6,width:100.4,height:40.4},{x:1,y:3,width:100,height:40}), true);
console.log('OK geometryEngine: deterministic native/config thickness, mixed-panel area, length/alignment, floating, content and full mode');

for (const position of ['top','bottom','left','right']) {
    const horizontal=position==='top'||position==='bottom';
    const monitor={x:1920,y:50,width:320,height:180};
    const nativeGeometry=engine.nativePanelGeometry({position,monitor,thickness:40});
    const rect=engine.desiredPanelGeometry({position,horizontal,monitor,nativeGeometry,thickness:240,
        prefs:{...prefs,customWidthEnabled:true,widthMode:'fixed',widthPixels:4000,sideMargin:300,edgeOffsetEnabled:true,edgeMargin:120,alignment:'right'},scale:2,fullPanelMode:false,attachedToEdge:false});
    assert.ok(rect.x>=monitor.x && rect.y>=monitor.y);
    assert.ok(rect.x+rect.width<=monitor.x+monitor.width && rect.y+rect.height<=monitor.y+monitor.height,position+' stays inside the monitor');
}
console.log('OK geometry bounds: extreme margins/thickness, small secondary monitor, scale 2 and all four sides');

for(const position of ['top','bottom','left','right'])for(const scale of [1,2]){
    const horizontal=position==='top'||position==='bottom';
    const nativeGeometry=engine.nativePanelGeometry({position,monitor,thickness:40*scale});
    const rect=engine.desiredPanelGeometry({position,horizontal,monitor,nativeGeometry,thickness:40*scale,
        prefs:{...prefs,widthMode:'content',contentPadding:0,sideMargin:0},scale,contentLength:60*scale,fullPanelMode:false,attachedToEdge:false});
    assert.equal(horizontal?rect.width:rect.height,60*scale,'content mode must not inherit fixed-mode minimum');
}
console.log('OK Fit to content: no hidden 200 px floor on any edge or scale');

// An empty fit-to-content dock must stay visible and reachable: at least as
// long as it is thick at rest, and long enough to drop applets on while the
// panel is being edited. Content longer than the floor is never padded.
for(const position of ['top','bottom','left','right'])for(const scale of [1,2]){
    const horizontal=position==='top'||position==='bottom';
    const thickness=40*scale;
    const nativeGeometry=engine.nativePanelGeometry({position,monitor,thickness});
    const dock=(contentLength,editMode)=>engine.desiredPanelGeometry({position,horizontal,monitor,nativeGeometry,thickness,
        prefs:{...prefs,widthMode:'content',contentPadding:8,sideMargin:0,alignment:'center'},scale,contentLength,fullPanelMode:false,attachedToEdge:false,editMode});
    const length=rect=>horizontal?rect.width:rect.height;
    assert.equal(length(dock(18*scale,false)),thickness,position+' empty dock keeps a square at rest');
    assert.equal(length(dock(0,false)),thickness,position+' unmeasured dock keeps a square at rest');
    assert.equal(length(dock(68*scale,true)),4*thickness,position+' empty dock is a drop target while editing');
    assert.equal(length(dock(300*scale,true)),300*scale,position+' content longer than the edit floor is not padded');
    assert.equal(length(dock(300*scale,false)),300*scale,position+' content longer than the rest floor is not padded');
    const rest=dock(18*scale,false);
    if(horizontal) assert.equal(rest.x+rest.width/2,monitor.x+monitor.width/2,position+' empty dock stays centered');
    else assert.equal(rest.y+rest.height/2,monitor.y+monitor.height/2,position+' empty dock stays centered');
}
console.log('OK Fit to content: empty docks keep a visible square at rest and a drop target while editing');
