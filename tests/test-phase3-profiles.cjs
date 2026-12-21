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

test('reused panel IDs: the existing persistence contract keeps activation/style and updates placement only',()=>{
    const e=environment(),p2=addPanel(e,{id:2,monitor:1,position:0});e.setPanels([e.panel,p2]);e.ext.enable();
    setPanelEnabled(e,'2',true,false);setPanelPrefs(e,{normalOpacity:31,widthPixels:617},'2');
    const saved=savedValues(e);
    e.settings.values['panels-enabled']=e.settings.values['panels-enabled'].filter(entry=>!entry.startsWith('2:'));
    e.setPanels([e.panel]);e.ext._syncAllPanels(true);p2.actor.destroy();
    const reused=addPanel(e,{id:2,monitor:0,position:2});e.setPanels([e.panel,reused]);e.ext._syncAllPanels(true);
    assert.deepEqual(savedValues(e),saved,'a reused native ID deliberately retains its saved per-ID activation and values');
    assert.equal(panelProfile(e,'2').lastMonitor,0);assert.equal(panelProfile(e,'2').lastPosition,'left');
    e.ext.disable();assert.equal(e.sources.size,0);assert.equal(e.errors.length,0);
});
