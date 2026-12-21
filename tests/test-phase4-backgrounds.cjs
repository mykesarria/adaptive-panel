// SPDX-License-Identifier: GPL-3.0-or-later
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

// Reuse the desktop actor fixtures while executing the current production source.
const source = process.env.AP_STYLE_SOURCE || path.resolve(__dirname, '../src/styleEngine.ts');
const style = ts.transpileModule(fs.readFileSync(source, 'utf8'), {compilerOptions:{target:ts.ScriptTarget.ES2020, module:ts.ModuleKind.None}}).outputText;
const fixture = fs.readFileSync(path.join(__dirname, 'test-extension.js'), 'utf8').split(/^test\(/m)[0];
const filesystem = {...fs, readFileSync(file, ...args) {
    return String(file).endsWith('/styleEngine.js') ? style : fs.readFileSync(file, ...args);
}};
const moduleFixture = {exports:{}};
vm.runInNewContext(fixture + '\nmodule.exports={environment,Actor,setPanelPrefs,state};', {
    require:name=>name === 'node:fs' ? filesystem : require(name),
    __dirname, process, console, module:moduleFixture
}, {filename:'background-fixture.js'});
const {environment, Actor, setPanelPrefs, state} = moduleFixture.exports;
function test(name, fn) { if(process.env.AP_TEST_FILTER && !name.includes(process.env.AP_TEST_FILTER)) return; fn(); console.log('OK '+name); }

test('background transfer retires old panel listeners and follows destination clipping',()=>{
    const e=environment(),engine=e.ext._styleEngine;
    const first=e.actor,second=new Actor({x:0,y:0,width:400,height:68});
    const item=new Actor({x:0,y:0,width:56,height:68,styleClass:'grouped-window-list-item-box'});
    const nativeContent={native:true};item.set_content(nativeContent);
    const icon=new Actor({x:4,y:10,width:48,height:48});
    item.add_child(icon);item._delegate={iconBox:icon,groupState:{metaWindows:[{}]}};
    first.add_child(item);
    engine._backgroundPanels.set('1',{actor:first,radius:20,side:56});
    engine._backgroundPanels.set('2',{actor:second,radius:8,side:56});
    engine._paintItemBackground('1',item,20,{red:80,green:100,blue:120},40);
    const old=engine._itemBackgrounds.get(item);
    const oldBackground=old.background;
    first.children=first.children.filter(child=>child!==item);second.add_child(item);
    engine._paintItemBackground('2',item,20,{red:80,green:100,blue:120},40);
    const current=engine._itemBackgrounds.get(item);
    second.width=600;second.emit('allocation-changed');
    assert.equal(current.clip.frame[2],600,'a moved application background must follow the destination panel allocation');
    assert.ok(current.signals.some(signal=>signal.obj===second),'destination panel owns the new clipping subscription');
    assert.ok(!current.signals.some(signal=>signal.obj===first),'source panel does not retain a moved background');
    assert.notEqual(current,old,'background transfer retires the old canvas and its panel subscription');
    assert.equal(oldBackground.disposed,true);
    engine._restoreItemBackgrounds('2');
    assert.equal(engine._itemBackgrounds.size,0);
    assert.equal(second._signals.size,0);
    assert.equal(item.children.length,1);assert.equal(item.children[0],icon);
    assert.equal(item.get_content(),nativeContent);
    assert.equal(e.errors.length,0);
});

test('disabled hover animation preserves icon translations it never owned',()=>{
    const e=environment(),engine=e.ext._styleEngine;
    const item=new Actor({x:0,y:0,width:56,height:68,styleClass:'grouped-window-list-item-box'});
    const icon=new Actor({x:4,y:10,width:48,height:48,translation_x:7,translation_y:-9});
    item.add_child(icon);item._delegate={iconBox:icon,groupState:{metaWindows:[{}]}};e.actor.add_child(item);
    const prefs={...e.load('panelProfiles').defaultValues(),appIconHoverAnimationEnabled:false};
    const record=engine._createWindowIndicatorRecord(item,'1',prefs,'bottom');
    item.emit('enter-event');item.emit('leave-event');
    assert.equal(icon.translation_x,7,'enabling only decorations must preserve foreign icon translation');
    assert.equal(icon.translation_y,-9);
    record.prefs={...prefs,appIconHoverAnimationEnabled:true};
    engine._animateWindowIcons(record,true);
    assert.equal(icon.translation_y,-14);
    record.prefs=prefs;engine._animateWindowIcons(record,false);
    assert.equal(icon.translation_x,0);assert.equal(icon.translation_y,0,'disabling an owned animation still resets its displacement');
    assert.equal(record.animatedIconBox,null);
    icon.translation_x=7;icon.translation_y=-9;item.emit('enter-event');item.emit('leave-event');
    assert.equal(icon.translation_x,7);assert.equal(icon.translation_y,-9,'ownership ends after the disabled effect has reset');
    engine._restoreWindowIndicators('1');
    assert.equal(e.errors.length,0);
});

test('hovered icons change the animation axis when the panel changes edge',()=>{
  for(const radius of [0,64])for(const follow of [false,true]){
    const e=environment(),engine=e.ext._styleEngine;
    const item=new Actor({x:0,y:0,width:56,height:68,styleClass:'grouped-window-list-item-box'});
    const icon=new Actor({x:4,y:10,width:48,height:48});
    item.add_child(icon);item._delegate={iconBox:icon,groupState:{metaWindows:[{}]}};e.actor.add_child(item);e.panel._centerBox=item;
    e.ext.enable();setPanelPrefs(e,{windowIndicatorBackgroundRadius:radius,appIconHoverAnimationEnabled:true,appIconHoverAnimationType:'simple',appIconHoverAnimationTravel:30,appIconHoverAnimationBackgroundEnabled:follow});
    item.emit('enter-event');assert.equal(icon.translation_y,-14);
    for(const [edge,x,y] of [[2,14,0],[0,0,14],[3,-14,0],[1,0,-14]]){
        e.panel.panelPosition=edge;engine._syncWindowIndicators(e.panel,state(e),state(e).profile.values);
        assert.equal(icon.translation_x,x,'changing edge updates the horizontal inward animation axis');
        assert.equal(icon.translation_y,y,'the old edge cannot leave a stale normal displacement');
        const background=engine._itemBackgrounds.get(item).background;
        assert.equal(background.translation_x,follow?x:0);assert.equal(background.translation_y,follow?y:0);
    }
    e.ext.disable();assert.equal(e.errors.length,0);
  }
});

test('reused actors hand off applet and window styling without losing foreign CSS',()=>{
  for(const start of ['edge','applet','desktop']){
    const e=environment(),engine=e.ext._styleEngine;
    const item=new Actor({x:0,y:0,width:56,height:68,styleClass:start==='edge'?'':'applet-box'});
    const icon=new Actor({x:4,y:10,width:48,height:48});item.add_child(icon);
    const original="/* native $& $$ */ padding: 3px;",external="/* foreign $& $$ */ font-size: 15px;",later='margin-left: 2px;';
    item.style=original;
    if(start!=='edge')item._applet={_uuid:start==='desktop'?'show-desktop@cinnamon.org':'test@phase4'};
    e.actor.add_child(item);e.panel._centerBox=item;e.ext.enable();
    setPanelPrefs(e,{panelItemBackgroundRadius:12,windowIndicatorsEnabled:true,windowIndicatorBackgroundRadius:18});
    if(start==='edge')engine._styleEdgeActor(state(e),item,'left',20);
    item.styleClass='grouped-window-list-item-box';
    item._applet={_uuid:'grouped-window-list@cinnamon.org'};
    item._delegate={iconBox:icon,groupState:{metaWindows:[{}]}};
    e.ext._syncAllPanels(true);
    assert.equal(engine._panelAppletStyles.has(item),false,'window styling retires the former applet style');
    assert.equal(engine._panelAppletHovers.has(item),false,'window styling disconnects the former applet hover');
    assert.ok(engine._windowIndicators.has(item));
    item.set_style(item.style+'\n'+external);e.ext._syncAllPanels(true);
    const expected=original+'\n'+external;
    assert.equal(engine._windowIndicators.get(item).originalStyle,expected);
    let retiredClassReads=0;
    const decorations=[...engine._windowIndicators.get(item).markers,engine._itemBackgrounds.get(item)?.background].filter(Boolean);
    for(const decoration of decorations){
        const read=decoration.get_style_class_name.bind(decoration);
        decoration.get_style_class_name=()=>{if(decoration.disposed)retiredClassReads++;return read();};
    }
    item.styleClass='applet-box';item._applet={_uuid:'test@phase4'};delete item._delegate;
    e.ext._syncAllPanels(true);
    assert.equal(engine._windowIndicators.has(item),false,'applet styling retires the former window decorations');
    assert.equal(engine._panelAppletStyles.get(item).originalStyle,expected,'the new applet captures the current native baseline');
    assert.equal(retiredClassReads,0,'the handoff cannot query decorations it just destroyed');
    assert.equal(item.children.length,1);assert.equal(item.children[0],icon);
    item.set_style(item.style+'\n'+later);e.ext._syncAllPanels(true);
    item.styleClass='grouped-window-list-item-box';item._applet={_uuid:'grouped-window-list@cinnamon.org'};
    item._delegate={iconBox:icon,groupState:{metaWindows:[{}]}};e.ext._syncAllPanels(true);
    assert.equal(engine._panelAppletStyles.has(item),false);assert.equal(engine._panelAppletHovers.has(item),false);
    assert.equal(engine._windowIndicators.get(item).originalStyle,expected+'\n'+later);
    const styled=item.style;e.ext._syncAllPanels(true);assert.equal(item.style,styled,'resync cannot duplicate owned CSS');
    e.ext.disable();assert.equal(item.style,expected+'\n'+later);
    assert.equal(engine._panelAppletStyles.size,0);assert.equal(engine._panelAppletHovers.size,0);assert.equal(engine._windowIndicators.size,0);
    assert.equal(item.children.length,1);assert.equal(item.children[0],icon);
    assert.equal(e.errors.length,0);assert.equal(e.sources.size,0);
  }
});
