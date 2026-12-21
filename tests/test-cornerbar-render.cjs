// SPDX-License-Identifier: GPL-3.0-or-later
// Exercise the production drawing callback with real CJS/Cairo, without a desktop.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const ts = require('typescript');
const source = ts.createSourceFile('styleEngine.js', fs.readFileSync(path.join(__dirname,'../dist/adaptive-panel@mykesarria/styleEngine.js'),'utf8'), ts.ScriptTarget.ES2020, true);
let draw, panelLocalFrame;
function visit(node) {
    if (ts.isCallExpression(node) && node.expression.getText(source)==='canvas.connect' && node.arguments[0]?.text==='draw' && node.arguments[1].getText(source).includes('record.panelActor')) draw=node.arguments[1].getText(source);
    if (ts.isMethodDeclaration(node) && node.name.getText(source)==='_panelLocalFrame') panelLocalFrame=node.getText(source);
    ts.forEachChild(node,visit);
}
visit(source);assert.ok(draw && panelLocalFrame,'production Canvas draw and panel allocation helpers are required');
const directory=fs.mkdtempSync(path.join(os.tmpdir(),'adaptive-panel-cairo-'));
try {
    const script=path.join(directory,'check.js');
    fs.writeFileSync(script,`const Cairo=imports.cairo;
const global={ui_scale:1};
const clamp=(v,d,min,max)=>Math.max(min,Math.min(max,Number.isFinite(Number(v))?Number(v):d));
const clampPercent=(v,d)=>clamp(v,d,0,100);
const parseColor=()=>({red:255,green:255,blue:255});
const focusColor=c=>c;
const CinnamonAdapter={getActorHeight:actor=>actor.height};
const panelActor={width:400,height:68};
const target={x:392,y:0,get_parent:()=>panelActor,get_transformed_position:()=>[NaN,NaN]};
const canvas={};
const record={actor:{},target,canvas:{canvas},panelActor,prefs:{roundedCornersEnabled:true,cornerRadius:20},hovered:false,color:{red:255,green:255,blue:255},opacity:75};
const engine={_windowItemAlive:()=>true,_actorAlive:()=>true,${panelLocalFrame}};
const draw=(function(){return ${draw};}).call(engine);
for(const scale of [1,2]) {
 global.ui_scale=scale;
 panelActor.width=400*scale;panelActor.height=68*scale;
 target.x=392*scale;
 const surface=new Cairo.ImageSurface(Cairo.Format.ARGB32,8*scale,68*scale);
 const cr=new Cairo.Context(surface);
 const fill=cr.fill.bind(cr);
 cr.fill=()=>{
   if(!cr.inFill(396*scale,10*scale))throw new Error('strip cut before the panel curve');
   if(cr.inFill(399*scale,10*scale))throw new Error('strip extends outside panel curve');
   if(!cr.inFill(399*scale,34*scale))throw new Error('straight edge missing');
   if(cr.inFill(399*scale,58*scale))throw new Error('bottom corner mismatch');
   fill();
 };
 if(draw(canvas,cr)!==true)throw new Error('active Corner Bar canvas skipped painting');
}
panelActor.width=0;
if(draw(canvas,{setOperator(){},paint(){},translate(){throw new Error('unallocated panel entered Cairo drawing');}})!==true)
 throw new Error('unallocated Corner Bar must clear its canvas safely');
record.canvas=null;
if(draw(canvas,{setOperator(){throw new Error('retired Corner Bar touched Cairo');}})!==false)throw new Error('retired Corner Bar still paints');
print('OK real CJS/Cairo: Corner Bar matches panel arc at scale 1 and 2');
`);
    const result=spawnSync('cjs',[script],{encoding:'utf8'});
    assert.equal(result.status,0,result.error?.message || result.stderr);process.stdout.write(result.stdout);
} finally {fs.rmSync(directory,{recursive:true,force:true});}
