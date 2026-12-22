// SPDX-License-Identifier: GPL-3.0-or-later
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const fixture=fs.readFileSync(path.join(__dirname,'test-extension.js'),'utf8').split(/^test\(/m)[0];
const moduleFixture={exports:{}};
vm.runInNewContext(fixture+'\nmodule.exports={environment,addPanel,panelProfile,setPanelPrefs,setPanelEnabled};',
    {require,__dirname,process,console,module:moduleFixture},{filename:'phase3-profile-fixture.js'});
const {environment,addPanel,panelProfile,setPanelPrefs,setPanelEnabled}=moduleFixture.exports;
const plain=value=>JSON.parse(JSON.stringify(value));
const savedValues=e=>Object.fromEntries(Object.entries(e.ext._profilesDoc.profiles).map(([id,p])=>[id,{enabled:p.enabled,values:plain(p.values)}]));
function test(name,fn){if(process.env.AP_TEST_FILTER&&!name.includes(process.env.AP_TEST_FILTER))return;fn();console.log('OK '+name);}

test('runtime profile formats agree with editor imports',()=>{
    const {parseDocument}=environment().load('panelProfiles');
    for (const raw of ['', '{"profiles":{}}', '{"version":1,"profiles":{}}', '{"version":2,"profiles":{}}'])
        assert.deepEqual(plain(parseDocument(raw)), {version:2,profiles:{}});
    assert.throws(()=>parseDocument('{"version":null,"profiles":{"1":{"enabled":true}}}'), /Unsupported panel profiles version/);
    for (const token of ['NaN','Infinity','-Infinity'])
        assert.throws(()=>parseDocument(`{"profiles":{"1":{"values":{"normalOpacity":${token}}}}}`), {name:'SyntaxError'});
});

test('runtime profiles: per-ID styles/heights stay isolated across panel order and logical monitor remapping',()=>{
    const e=environment(),p2=addPanel(e,{id:2,monitor:1,position:0}),p3=addPanel(e,{id:3,monitor:1,position:3});
    e.setPanels([e.panel,p2,p3]);e.ext.enable();
    setPanelEnabled(e,'2',true,false);setPanelEnabled(e,'3',true,false);
    for(const [id,width,opacity,height] of [['1',420,21,43],['2',610,62,55],['3',330,83,37]])
        setPanelPrefs(e,{customWidthEnabled:true,widthMode:'fixed',widthPixels:width,normalOpacity:opacity,customHeightEnabled:true,panelHeight:height},id,false);
    e.ext._syncAllPanels(true);
    const saved=savedValues(e);
    assert.equal(e.actor.width,420);assert.equal(p2.actor.width,610);assert.equal(p3.actor.height,330);
    assert.deepEqual([e.actor.height,p2.actor.height,p3.actor.width],[43,55,37]);
    const copy=e.ext._getPanelProfile(p2);copy.values.normalOpacity=99;
    assert.equal(panelProfile(e,'2').values.normalOpacity,62,'normalized profile reads do not share writable values');
    e.main.panel=p2;e.setPanels([p3,p2,e.panel]);
    e.panel.monitorIndex=1;p2.monitorIndex=0;p3.monitorIndex=0;
    e.ext._syncAllPanels(true);
    assert.deepEqual(savedValues(e),saved,'panel order and logical-monitor remapping do not migrate styles/activation again');
    assert.deepEqual([panelProfile(e).lastMonitor,panelProfile(e,'2').lastMonitor,panelProfile(e,'3').lastMonitor],[1,0,0]);
    e.ext.disable();assert.equal(e.sources.size,0);assert.equal(e.errors.length,0);
});

test('missing/returning panels: saved profiles survive while runtime state and height ownership retire/recreate',()=>{
    const e=environment(),p2=addPanel(e,{id:2,monitor:1,position:0});e.setPanels([e.panel,p2]);e.ext.enable();
    setPanelEnabled(e,'2',true,false);setPanelPrefs(e,{normalOpacity:29,customHeightEnabled:true,panelHeight:55,customWidthEnabled:true,widthMode:'fixed',widthPixels:610},'2');
    const saved=savedValues(e),old=e.ext._panelStates.get('2');
    e.setPanels([e.panel]);e.ext._syncAllPanels(true);
    assert.equal(e.ext._panelStates.has('2'),false,'a missing actor does not retain active panel state');
    assert.deepEqual(savedValues(e),saved,'disconnecting a panel does not disable or reset its saved profile');
    assert.equal(e.ext._panelHeightManager.readBaselines()['2'],undefined,'native height ownership retires while the panel is absent');
    e.setPanels([e.panel,p2]);e.ext._syncAllPanels(true);
    assert.notEqual(e.ext._panelStates.get('2'),old,'the returning panel gets fresh runtime state');
    assert.deepEqual(savedValues(e),saved);assert.equal(p2.actor.width,610);assert.equal(p2.actor.height,55);
    e.ext.disable();assert.equal(e.sources.size,0);assert.equal(e.errors.length,0);
});

const setPanels=(e,panels,entries)=>{e.setPanels(panels);e.settings.set_strv('panels-enabled',entries);};
const settle=e=>{for(let left=40;left>0&&e.sources.size;left--){
    const [id,source]=[...e.sources].sort((a,b)=>a[1].due-b[1].due)[0];
    e.sources.delete(id);e.loop.now=Math.max(e.loop.now,source.due);if(source.fn())e.sources.set(id,source);
}};

test('a removed panel retires its activation: the next panel with that ID starts native and the values stay saved',()=>{
    const e=environment(),p2=addPanel(e,{id:2,monitor:1,position:0});e.setPanels([e.panel,p2]);e.ext.enable();
    setPanelPrefs(e,{normalOpacity:22},'1');
    setPanelEnabled(e,'2',true,false);
    setPanelPrefs(e,{normalOpacity:31,customWidthEnabled:true,widthMode:'fixed',widthPixels:617,customHeightEnabled:true,panelHeight:90},'2');
    assert.equal(p2.actor.height,90,'precondition: panel 2 is customized');
    const saved=savedValues(e);
    setPanels(e,[e.panel],['1:0:bottom']);settle(e);p2.actor.destroy();
    const reused=addPanel(e,{id:2,monitor:0,position:2});
    setPanels(e,[e.panel,reused],['1:0:bottom','2:0:left']);settle(e);
    assert.equal(panelProfile(e,'2').enabled,false,'a new panel does not inherit the activation of a removed one');
    assert.equal(reused.actor.style,'','a new panel keeps the native style');
    assert.equal(reused.actor.width,40,'a new panel keeps the native thickness');
    assert.deepEqual(savedValues(e)['2'].values,saved['2'].values,'the saved values remain available to re-enable');
    assert.deepEqual(savedValues(e)['1'],saved['1'],'the other panel is untouched');
    assert.equal(JSON.parse(e.ext.panelProfilesJson).profiles['2'].enabled,false,'the change is persisted');
    e.ext.disable();assert.equal(e.sources.size,0);assert.equal(e.errors.length,0);
});

test('a panel replaced before the topology settles does not inherit the removed activation',()=>{
    const e=environment(),p2=addPanel(e,{id:2,monitor:1,position:0});e.setPanels([e.panel,p2]);e.ext.enable();
    setPanelEnabled(e,'2',true,false);setPanelPrefs(e,{normalOpacity:31},'2');
    setPanels(e,[e.panel],['1:0:bottom']);p2.actor.destroy();
    const reused=addPanel(e,{id:2,monitor:0,position:2});
    setPanels(e,[e.panel,reused],['1:0:bottom','2:0:left']);settle(e);
    assert.equal(panelProfile(e,'2').enabled,false);assert.equal(reused.actor.style,'');
    e.ext.disable();assert.equal(e.sources.size,0);assert.equal(e.errors.length,0);
});

test('moving a panel or losing its monitor keeps the activation',()=>{
    const e=environment(),p2=addPanel(e,{id:2,monitor:1,position:0});e.setPanels([e.panel,p2]);e.ext.enable();
    setPanelEnabled(e,'2',true,false);setPanelPrefs(e,{normalOpacity:31},'2');
    const saved=savedValues(e);
    p2.panelPosition=1;setPanels(e,[e.panel,p2],['1:0:bottom','2:1:bottom']);settle(e);
    assert.deepEqual(savedValues(e),saved,'a moved panel keeps its ID');
    // Cinnamon keeps the entry of a panel whose monitor is unplugged.
    e.setPanels([e.panel]);e.settings.emit('changed::panels-enabled');e.layout.emit('monitors-changed');settle(e);
    assert.deepEqual(savedValues(e),saved,'an unplugged monitor is not a removed panel');
    e.setPanels([e.panel,p2]);e.layout.emit('monitors-changed');settle(e);
    assert.deepEqual(savedValues(e),saved);assert.ok(p2.actor.style.includes('0.310'));
    e.ext.disable();assert.equal(e.sources.size,0);assert.equal(e.errors.length,0);
});

test('a profile saved for a panel that never existed here waits for that panel',()=>{
    const e=environment();e.ext.enable();
    const doc=JSON.parse(e.ext.panelProfilesJson);
    doc.profiles['3']={enabled:true,lastMonitor:0,lastPosition:'top',values:{...doc.profiles['1'].values,normalOpacity:37}};
    e.ext.settings.setExternalValue('panel-profiles-json',JSON.stringify(doc));settle(e);
    const p2=addPanel(e,{id:2,monitor:1,position:0});
    setPanels(e,[e.panel,p2],['1:0:bottom','2:1:top']);settle(e);
    assert.equal(panelProfile(e,'3').enabled,true,'adding another panel does not retire an imported profile');
    const p3=addPanel(e,{id:3,monitor:0,position:0});
    setPanels(e,[e.panel,p2,p3],['1:0:bottom','2:1:top','3:0:top']);settle(e);
    assert.ok(p3.actor.style.includes('0.370'));
    e.ext.disable();assert.equal(e.sources.size,0);assert.equal(e.errors.length,0);
});

test('a removed panel never rewrites a damaged profiles document',()=>{
    const e=environment(),p2=addPanel(e,{id:2,monitor:1,position:0});e.setPanels([e.panel,p2]);e.ext.enable();
    setPanelEnabled(e,'2');
    e.ext.settings.setExternalValue('panel-profiles-json','{broken');
    setPanels(e,[e.panel],['1:0:bottom']);settle(e);
    assert.equal(e.ext.panelProfilesJson,'{broken');
    e.ext.disable();assert.equal(e.sources.size,0);
});
