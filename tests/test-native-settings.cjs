// SPDX-License-Identifier: GPL-3.0-or-later
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
const asModule = require('./as-module.cjs');
const schema=JSON.parse(fs.readFileSync(path.join(__dirname,'../resources/settings-schema.json')));
const source=fs.readFileSync(path.join(__dirname,'../src/extension.ts'),'utf8');
const ast=ts.createSourceFile('extension.ts',source,ts.ScriptTarget.Latest,true);
let initialize;
function find(node){if(ts.isPropertyAssignment(node)&&node.name.getText(ast)==='_initSettings')initialize=node.initializer;ts.forEachChild(node,find);}find(ast);assert.ok(initialize);
const script=ts.transpileModule('module.exports='+initialize.getText(ast),{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.None}}).outputText;
const clone=v=>JSON.parse(JSON.stringify(v));
const data=()=>Object.fromEntries(Object.entries(schema).filter(([,v])=>'default'in v).map(([k,v])=>[k,{...clone(v),value:clone(v.default)}]));
function environment(raw,upgrade=false,full=false,appears=undefined){
 const file={raw,etag:1,writes:0,hook:null,full,query_exists(){assert.fail('reading and creating already tell whether the file exists');},
  load_contents(){if(this.raw===undefined)throw new Error('missing');return [true,Buffer.from(this.raw),String(this.etag)];},
  // Gio semantics measured on GLib 2.84 and 2.88: closing commits whatever was written, even after a failed write, unless the close is cancelled.
  open(expected){if(this.hook){const h=this.hook;this.hook=null;h();}if(expected!==null&&expected!==String(this.etag))throw new Error('etag conflict');
   const target=this;let written='';return {
    write_all(bytes){if(target.full)throw new Error('No space left on device');written=String(bytes);return [true,bytes.length];},
    close(cancellable){if(cancellable?.cancelled)throw new Error('cancelled');target.raw=written;target.etag++;target.writes++;return true;},
    get_etag(){return String(target.etag);}};},
  replace(expected){return this.open(expected);},
  create(){if(appears!==undefined)this.raw=appears;if(this.raw!==undefined)throw new Error('exists');const stream=this.open(null);this.raw='';return stream;},
  delete(){this.raw=undefined;return true;},
  external(value){this.raw=typeof value==='string'?value:JSON.stringify(value);this.etag++;}};
 const errors=[];
 // Minimal Cinnamon 6.6.9 contracts: strict native range check, whole-cache save,
 // corrupt-file fallback and callback dispatch from _checkSettings.
 class NativeSettings{
  constructor(object){this.obj=object;this.file=file;this.bindings=new Map();this.isReady=false;
   if(file.raw!==undefined)try{this.settingsData=this._loadFromFile();}catch{}
   if(this.settingsData){if(upgrade){this._doUpgrade(data());this._saveToFile();}}
   else {try{this._doInstall(data());}catch{return;}this._saveToFile();}
   this.isReady=true;
  }
  _loadFromFile(){return JSON.parse(file.raw);}
  _loadTemplate(){return [true,data()];}
  _doInstall(template){this.settingsData=template;}
  _checkSanity(v,s){return ['spinbutton','scale'].includes(s.type)?v>s.min&&v<s.max:true;}
  _doUpgrade(template){for(const[k,s]of Object.entries(template)){const old=this.settingsData[k]?.value;if(old!==undefined&&this._checkSanity(old,s))s.value=old;}this.settingsData=template;}
  _saveToFile(){file.raw=JSON.stringify(this.settingsData);file.etag++;file.writes++;}
  bind(k,v,callback){Object.defineProperty(this.obj,v,{configurable:true,get:()=>this.settingsData[k]?.value,set:value=>this._setValue(value,k)});this.bindings.set(k,{v,callback});}
  getValue(k){return this.settingsData[k]?.value;}
  setValue(k,v){this._setValue(v,k);}
  _setValue(v,k){if(this.settingsData[k].value!==v){this.settingsData[k].value=v;this._saveToFile();}}
  _checkSettings(){const old=this.settingsData;try{this.settingsData=this._loadFromFile();}catch(error){errors.push(String(error));return;}
   for(const[k,b]of this.bindings)if(old[k]?.value!==this.settingsData[k]?.value)b.callback?.(this.settingsData[k].value);
  }
  finalize(){for(const {v}of this.bindings.values())delete this.obj[v];this.bindings.clear();}
 }
 const profileModule={exports:{}};
 vm.runInNewContext(asModule(ts.transpileModule(fs.readFileSync(path.join(__dirname,'../src/panelProfiles.ts'),'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.None}}).outputText),{module:profileModule});
 const context={UUID:'adaptive-panel@mykesarria',Settings:{ExtensionSettings:NativeSettings},PanelProfiles:profileModule.exports,Gio:{FileCreateFlags:{NONE:0},Cancellable:class{cancel(){this.cancelled=true;}}},ByteArray:{fromString:s=>Buffer.from(s),toString:b=>String(b)},global:{logError:m=>errors.push(String(m))},module:{exports:{}}};
 vm.runInNewContext(script,context);
 const changes=[];const c={settings:null,metadata:{uuid:'adaptive-panel@mykesarria'},_onLegacyPanelSettingChanged(){},_onSettingsChanged(){changes.push('global');},_onProfilesChanged(){changes.push('profiles');},_onPanelMenuSettingsChanged(){}};
 context.module.exports.call(c);
 return {c,file,errors,changes,read:()=>JSON.parse(file.raw)};
}
for(const endpoint of ['min','max']){
 const d=data();for(const[k,s]of Object.entries(schema))if(s.min!==undefined)d[k].value=s[endpoint];
 const e=environment(JSON.stringify(d),true);assert.ok(e.c.settings);
 for(const[k,s]of Object.entries(schema))if(s.min!==undefined)assert.equal(e.read()[k].value,s[endpoint],k+' preserves '+endpoint);
}
for(const raw of ['{broken','[]','null','42','{}','{"junk":{"value":42}}']){const e=environment(raw);assert.equal(e.file.raw,raw,'invalid full configuration must never be replaced with defaults');assert.equal(e.c.settings,null);assert.equal(e.file.writes,0);}
for(const [key,value] of [['window-corners-enabled','false'],['window-corner-radius','12'],['panel-profiles-json',null],['width-mode',['fixed']]]){
 const d=data();d[key].value=value;const raw=JSON.stringify(d),e=environment(raw);
 assert.equal(e.file.raw,raw,key+' invalid value remains recoverable');assert.equal(e.file.writes,0);assert.equal(e.c.settings,null);
}
// An update can narrow a range or drop an option: only that value moves, never the other choices.
for(const [key,value,expected] of [['window-corner-radius',999,schema['window-corner-radius'].max],['window-corner-radius',-5,schema['window-corner-radius'].min],['width-mode','retired-option',schema['width-mode'].default]]){
 const d=data();d[key].value=value;d['normal-opacity'].value=31;d['panel-profiles-json'].value='{"version":2,"profiles":{}}';
 const raw=JSON.stringify(d),e=environment(raw);
 assert.ok(e.c.settings,key+' outside the current schema must not disable every setting');
 assert.equal(e.c.settings.getValue(key),expected);assert.equal(e.c.settings.getValue('normal-opacity'),31);
 assert.equal(e.file.raw,raw,'reading never rewrites the saved file');
 assert.ok(e.errors.some(m=>m.includes(key)),'the adjusted value is logged');
 e.c.settings.setValue('normal-opacity',32);
 assert.equal(e.read()[key].value,expected);assert.equal(e.read()['normal-opacity'].value,32);
 assert.equal(e.read()['panel-profiles-json'].value,'{"version":2,"profiles":{}}');
 const upgraded=environment(raw,true);assert.equal(upgraded.read()[key].value,expected);assert.equal(upgraded.read()['normal-opacity'].value,31);
}
{
 const e=environment(JSON.stringify(data())),original=e.file.raw;
 for(const [key,value] of [['window-corners-enabled','false'],['window-corner-radius',999],['width-mode',['fixed']]])
  assert.throws(()=>e.c.settings.setValue(key,value),/Invalid setting/);
 assert.equal(e.file.raw,original,'invalid requested values cannot poison the next cold start');
}
{
 const d=data();d.constructor={value:'opaque'};const e=environment(JSON.stringify(d)),original=e.file.raw;
 assert.throws(()=>e.c.settings.setValue('constructor',{unexpected:true}),/Invalid setting/);
 assert.equal(e.file.raw,original,'inherited schema keys cannot authorize opaque settings writes');
}
{
 const d=data();d['window-corners-enabled'].type='entry';d['window-corners-enabled'].value='false';
 const raw=JSON.stringify(d),e=environment(raw);assert.equal(e.c.settings,null);assert.equal(e.file.raw,raw,'saved metadata cannot weaken canonical validation');
}
const fresh=environment(undefined);assert.ok(fresh.c.settings&&fresh.c.settings.isReady);assert.equal(fresh.read()['normal-opacity'].value,75);
{
 const appeared=JSON.stringify(data()).replace('75','31'),e=environment(undefined,false,false,appeared);
 assert.equal(e.file.raw,appeared,'a file that appears during the first installation is never replaced');
 assert.equal(e.file.writes,0);assert.equal(e.c.settings,null);
}
{
 const e=environment(JSON.stringify(data())),original=e.file.raw,load=e.file.load_contents;
 e.file.load_contents=()=>[false,Buffer.from(''),null];
 assert.throws(()=>e.c.settings._saveToFile(),/read settings/);assert.equal(e.file.raw,original,'an unreadable file is not overwritten');
 e.file.load_contents=load;e.c.settings.setValue('normal-opacity',31);assert.equal(e.read()['normal-opacity'].value,31);
}
{
 const d=data(),e=environment(JSON.stringify(d)),save=e.c.settings._saveToFile.bind(e.c.settings);
 const concurrent=clone(d);concurrent['window-corner-radius'].value=29;
 e.c.settings._saveToFile=()=>{e.file.raw=JSON.stringify(concurrent);save();};
 assert.throws(()=>e.c.settings.setValue('normal-opacity',31),/changed|conflict/i);
 assert.deepEqual(e.read(),concurrent,'a changed file with the same filesystem etag survives');
 e.c.settings._saveToFile=save;e.c.settings.setValue('normal-opacity',31);
 assert.equal(e.read()['window-corner-radius'].value,29);assert.equal(e.read()['normal-opacity'].value,31);
}
{
 const d=data(),e=environment(JSON.stringify(d));const external=clone(d);external['window-corner-radius'].value=27;external['panel-profiles-json'].value=JSON.stringify({version:2,profiles:{1:{enabled:true,values:{normalOpacity:19}}}});e.file.external(external);
 e.c.settings.setValue('native-panel-heights-json','{"1":"1:40"}');
 assert.equal(e.read()['window-corner-radius'].value,27,'runtime write preserves external globals');
 assert.equal(e.read()['panel-profiles-json'].value,external['panel-profiles-json'].value,'runtime journal write preserves editor profiles');
 assert.ok(e.changes.includes('global')&&e.changes.includes('profiles'),'refresh must dispatch external callbacks before own write');
}
{
 const d=data(),base={version:2,profiles:{1:{enabled:true,lastMonitor:0,values:{normalOpacity:75}}}};d['panel-profiles-json'].value=JSON.stringify(base);
 const e=environment(JSON.stringify(d)),updated=clone(base);updated.profiles[1].lastMonitor=1;
 const external=clone(d),current=clone(base);current.profiles[1].values.normalOpacity=17;external['panel-profiles-json'].value=JSON.stringify(current);e.file.external(external);
 e.c.settings.setValue('panel-profiles-json',JSON.stringify(updated));const merged=JSON.parse(e.read()['panel-profiles-json'].value);
 assert.equal(merged.profiles[1].values.normalOpacity,17);assert.equal(merged.profiles[1].lastMonitor,1);
}
{
 const d=data(),e=environment(JSON.stringify(d));e.file.hook=()=>{const concurrent=clone(d);concurrent['window-corner-radius'].value=29;e.file.external(concurrent);};
 assert.throws(()=>e.c.settings.setValue('normal-opacity',31),/etag/);
 assert.equal(e.read()['normal-opacity'].value,75);assert.equal(e.read()['window-corner-radius'].value,29);assert.equal(e.c.settings.getValue('normal-opacity'),75,'failed write rolls back cache');
 e.c.settings.setValue('normal-opacity',31);assert.equal(e.read()['normal-opacity'].value,31);assert.equal(e.read()['window-corner-radius'].value,29);
 e.file.external('{damaged');const writes=e.file.writes;assert.throws(()=>e.c.settings.setValue('normal-opacity',47));assert.equal(e.file.raw,'{damaged');assert.equal(e.file.writes,writes);
 e.file.external({...d,'normal-opacity':{...d['normal-opacity'],value:31}});e.c.settings.setValue('normal-opacity',47);assert.equal(e.read()['normal-opacity'].value,47);
}
{
 const e=environment(JSON.stringify(data())),original=e.file.raw;e.file.full=true;
 assert.throws(()=>e.c.settings.setValue('normal-opacity',31),/No space left/);
 assert.equal(e.file.raw,original,'a full disk must not replace the saved settings with a partial copy');
 assert.equal(e.c.settings.getValue('normal-opacity'),75,'a failed write rolls back the cache');
 e.file.full=false;e.c.settings.setValue('normal-opacity',31);assert.equal(e.read()['normal-opacity'].value,31,'saving works again once there is space');
 const first=environment(undefined,false,true);assert.equal(first.file.raw,undefined,'a failed first installation leaves no empty file for the next start to refuse');
}
console.log('OK native settings: inclusive schema bounds, corrupt-file preservation, concurrent writers/callbacks, profile merge, etag conflict and retry');
