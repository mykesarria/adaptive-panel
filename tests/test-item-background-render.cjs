// SPDX-License-Identifier: GPL-3.0-or-later
// Exercise the production background path with real Cairo, without a desktop.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {spawnSync} = require('node:child_process');
const ts = require('typescript');
const source = ts.createSourceFile('styleEngine.js', fs.readFileSync(path.join(__dirname,'../dist/adaptive-panel@mykesarria/styleEngine.js'),'utf8'), ts.ScriptTarget.ES2020, true);
let draw, geometry;
function visit(node) {
    if (ts.isFunctionDeclaration(node) && node.name?.text==='itemBackgroundRect') geometry=node.getText(source);
    if (ts.isCallExpression(node) && node.expression.getText(source)==='canvas.connect' && node.arguments[0]?.text==='draw' && node.arguments[1].getText(source).includes('drawing.radius')) draw=node.arguments[1].getText(source);
    ts.forEachChild(node,visit);
}
visit(source);assert.ok(draw && geometry,'production background geometry/draw callback missing');
const directory=fs.mkdtempSync(path.join(os.tmpdir(),'adaptive-panel-item-cairo-'));
try {
    const script=path.join(directory,'check.js');
    fs.writeFileSync(script,`const Cairo=imports.cairo;
const global={ui_scale:1};
const clampPercent=(v,d)=>Math.max(0,Math.min(100,Number.isFinite(Number(v))?Number(v):d));
${geometry}
const actor={width:56,height:68};
const canvas={width:56,height:68};
const background={};
const drawing={panelId:'1',background,radius:64,color:{red:100,green:120,blue:140},opacity:25};
const engine={_unfinishedPanelId:null,_itemBackgrounds:new Map([[actor,drawing]]),_windowItemAlive:()=>true};
const draw=(function(){return ${draw};}).call(engine);
for(const scale of [1,2])for(const vertical of [false,true]){
 global.ui_scale=scale;
 actor.width=(vertical?68:56)*scale;actor.height=(vertical?56:68)*scale;
 canvas.width=actor.width;canvas.height=actor.height;
 const cr=new Cairo.Context(new Cairo.ImageSurface(Cairo.Format.ARGB32,actor.width,actor.height));
 const fill=cr.fill.bind(cr);
 cr.fill=()=>{
   const inside=(x,y)=>cr.inFill((vertical?y:x)*scale,(vertical?x:y)*scale);
   if(inside(28,2))throw new Error('background is still oval');
   if(!inside(28,7) || !inside(1,34))throw new Error('circle does not reach expected radius');
   if(inside(1,7))throw new Error('circle has square corners');
   if(!inside(28,34))throw new Error('circle lost its centre');
   fill();
 };
 draw(null,cr);
}
for(const scale of [1,2])for(const radius of [0,18])for(const colour of [{red:230,green:80,blue:80},{red:80,green:230,blue:80},{red:80,green:80,blue:230}]){
 global.ui_scale=scale;actor.width=56*scale;actor.height=68*scale;canvas.width=actor.width;canvas.height=actor.height;
 drawing.color=colour;drawing.radius=64;drawing.opacity=25;
 drawing.clip={frame:[0,12*scale,56*scale,56*scale],radius:radius*scale};
 const surface=new Cairo.ImageSurface(Cairo.Format.ARGB32,actor.width,actor.height);
 draw(null,new Cairo.Context(surface));
 const filename=${JSON.stringify(path.join(directory,'hover.png'))};surface.writeToPNG(filename);
 const pixbuf=imports.gi.GdkPixbuf.Pixbuf.new_from_file(filename),pixels=pixbuf.get_pixels();
 const pixel=(x,y)=>Array.from(pixels.slice(Math.floor(y*scale)*pixbuf.get_rowstride()+Math.floor(x*scale)*4,Math.floor(y*scale)*pixbuf.get_rowstride()+Math.floor(x*scale)*4+4));
 const centre=pixel(28,34);
 if(Math.abs(centre[3]-64)>1)throw new Error('hover opacity changed: '+centre);
 for(const [index,key] of ['red','green','blue'].entries())if(Math.abs(centre[index]-colour[key])>3)throw new Error('clipping changed app colour: '+centre);
 if(pixel(28,8)[3]!==0)throw new Error('animated hover escaped panel');
 drawing.clip=null;
 const returned=new Cairo.ImageSurface(Cairo.Format.ARGB32,actor.width,actor.height);draw(null,new Cairo.Context(returned));
 returned.writeToPNG(filename);const restored=imports.gi.GdkPixbuf.Pixbuf.new_from_file(filename).get_pixels();
 if(restored[Math.floor(8*scale)*pixbuf.get_rowstride()+Math.floor(28*scale)*4+3]===0)throw new Error('return retained the animated clip');
}
global.ui_scale=1;actor.width=56;actor.height=68;canvas.width=56;canvas.height=68;drawing.radius=0;
drawing.clip={frame:[0,0,56,68],radius:18};
const corners=new Cairo.ImageSurface(Cairo.Format.ARGB32,56,68);draw(null,new Cairo.Context(corners));
const contourFile=${JSON.stringify(path.join(directory,'contour.png'))};corners.writeToPNG(contourFile);
const contour=imports.gi.GdkPixbuf.Pixbuf.new_from_file(contourFile),data=contour.get_pixels(),stride=contour.get_rowstride();
if(data[stride+4+3]!==0 || Math.abs(data[stride+28*4+3]-64)>1)throw new Error('hover does not follow panel corner contour');
// Reproduce the live Cinnamon mismatch: requested 60, final allocation 54.
for(const scale of [1,2]){
 global.ui_scale=scale;actor.width=60*scale;actor.height=68*scale;
 canvas.width=54*scale;canvas.height=68*scale;drawing.radius=64;drawing.clip=null;
 const surface=new Cairo.ImageSurface(Cairo.Format.ARGB32,canvas.width,canvas.height),cr=new Cairo.Context(surface);
 cr.fill=()=>{
   const bounds=cr.pathExtents();
   if(Math.abs(bounds[2]-bounds[0]-54*scale)>0.01 || Math.abs(bounds[3]-bounds[1]-54*scale)>0.01)throw new Error('requested width stretched final circle: '+bounds);
   if(Math.abs((bounds[0]+bounds[2])/2-27*scale)>0.01)throw new Error('hover shifted to left after margin allocation');
 };
 draw(null,cr);
}

// Reproduce the user's 54x70px frame at the exact maximum shown by the editor.
for(const scale of [1,2])for(const wide of [false,true]){
 global.ui_scale=scale;canvas.width=(wide?120:54)*scale;canvas.height=70*scale;
 drawing.side=54*scale;drawing.radius=27;drawing.clip=null;
 const surface=new Cairo.ImageSurface(Cairo.Format.ARGB32,canvas.width,canvas.height),cr=new Cairo.Context(surface);
 cr.fill=()=>{
   const bounds=cr.pathExtents();
   if(Math.abs(bounds[2]-bounds[0]-54*scale)>0.01 || Math.abs(bounds[3]-bounds[1]-54*scale)>0.01)throw new Error('editor maximum is still oval or differs between apps: '+bounds);
   if(Math.abs((bounds[0]+bounds[2])/2-canvas.width/2)>0.01 || Math.abs((bounds[1]+bounds[3])/2-35*scale)>0.01)throw new Error('circle lost its centre');
 };
 draw(null,cr);
}
// The line of the theme is the border of the button, below this canvas.
for(const scale of [1,2])for(const radius of [0,64])for(const offset of [0,-3])for(const [insets,line,beside] of [
  [[0,0,0,2],[27,55],[27,48]],[[0,2,0,0],[27,0.5],[27,4]],[[2,0,0,0],[0.5,28],[4,28]],[[0,0,2,0],[53,28],[50,28]]]){
 global.ui_scale=scale;canvas.width=54*scale;canvas.height=56*scale;drawing.side=54*scale;drawing.radius=radius;drawing.opacity=50;drawing.clip=null;
 drawing.offsetX=0;drawing.offsetY=offset*scale;drawing.line=insets.map(v=>v*scale);
 const surface=new Cairo.ImageSurface(Cairo.Format.ARGB32,canvas.width,canvas.height);draw(null,new Cairo.Context(surface));
 const file=${JSON.stringify(path.join(directory,'line.png'))};surface.writeToPNG(file);
 const image=imports.gi.GdkPixbuf.Pixbuf.new_from_file(file),bytes=image.get_pixels();
 const alpha=([x,y])=>{const row=Math.floor((y-offset)*scale);return row<0||row>=canvas.height?0:bytes[row*image.get_rowstride()+Math.floor(x*scale)*4+3];};
 if(alpha(line)!==0)throw new Error('background covers the theme line: '+[insets,radius,offset,scale]);
 if(Math.abs(alpha(beside)-128)>1 && !(offset && insets[1]))throw new Error('background lost more than the line: '+[insets,radius,offset,scale]);
}
drawing.line=null;drawing.offsetY=0;
engine._itemBackgrounds.delete(actor);
if(draw(canvas,{setOperator(){throw new Error('retired item background touched Cairo');}})!==false)throw new Error('retired item background still paints');
print('OK real CJS/Cairo: the theme line stays uncovered on the four edges at scales 1/2');
print('OK real CJS/Cairo: exact editor maximum draws equal circles on 54x70px/wide frames at scales 1/2');
print('OK real CJS/Cairo: 60 px request / 54 px allocation stays circular and centred');
print('OK real CJS/Cairo: clipped animation preserves red/green/blue hover and opacity at scales 1/2');
print('OK real CJS/Cairo: circular backgrounds on tall/wide buttons at scales 1 and 2');
`);
    const result=spawnSync('cjs',[script],{encoding:'utf8'});
    assert.equal(result.status,0,result.error?.message || result.stderr);process.stdout.write(result.stdout);
} finally {fs.rmSync(directory,{recursive:true,force:true});}
