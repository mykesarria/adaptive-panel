// SPDX-License-Identifier: GPL-3.0-or-later
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
const root=path.join(__dirname,'..');
const sources=Object.fromEntries(['panelStateManager','styleEngine'].map(name=>[name,ts.transpileModule(
    fs.readFileSync(path.join(process.env.AP_PHASE3_SOURCE_ROOT || path.join(root,'src'),name+'.ts'),'utf8'),
    {compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.None}}).outputText]));
const fixture=fs.readFileSync(path.join(__dirname,'test-extension.js'),'utf8').split(/^test\(/m)[0];
const filesystem={...fs,readFileSync(file,...args){
    const name=path.basename(String(file),'.js');
    return Object.prototype.hasOwnProperty.call(sources,name)&&String(file).endsWith('.js') ? sources[name] : fs.readFileSync(file,...args);
}};
const fixtureModule={exports:{}};
vm.runInNewContext(fixture+'\nmodule.exports={environment,Actor,setPanelPrefs,state};',{
    require:name=>name==='node:fs'?filesystem:require(name),__dirname,process,console,module:fixtureModule
});
const {environment,Actor,setPanelPrefs,state}=fixtureModule.exports;

function nativeTheme(e){
    const stage={},context={},theme={};
    const rgb=()=>e.panel.monitorIndex===1?[60,110,170]:[[12,90,160],[30,30,30],[80,40,90],[140,80,30]][e.panel.panelPosition];
    const color=css=>{
        const matches=[...String(css||'').matchAll(/background-color:\s*rgba?\((\d+),\s*(\d+),\s*(\d+)/g)];
        const values=matches.length?matches.at(-1).slice(1).map(Number):rgb();
        return {red:values[0],green:values[1],blue:values[2],alpha:255};
    };
    e.actor.get_stage=()=>stage;e.actor.get_important=()=>false;
    e.actor.get_theme_node=()=>({get_background_color:()=>color(e.actor.style),get_parent:()=>null,get_theme:()=>theme,
        get_element_type:()=>123,get_element_id:()=> 'panel',get_element_classes:()=>['panel-'+['top','bottom','left','right'][e.panel.panelPosition]],get_pseudo_classes:()=>[]});
    e.imports.gi.St.ThemeContext={get_for_stage:value=>{assert.equal(value,stage);return context;}};
    e.imports.gi.St.ThemeNode={new:(...args)=>{
        assert.equal(args[0],context);assert.equal(args[2],theme);
        assert.equal(args[5],'panel-'+['top','bottom','left','right'][e.panel.panelPosition]);
        return {get_background_color:()=>color(args[7])};
    }};
    return rgb;
}

for(const custom of [false,true]){
    const e=environment(),rgb=nativeTheme(e),item=new Actor({x:10,y:0,width:56,height:40,styleClass:'grouped-window-list-item-box'});
    const icon=new Actor({x:12,y:4,width:32,height:32});item.add_child(icon);e.actor.add_child(item);
    item._delegate={iconBox:icon,groupState:{metaWindows:[{}]}};
    e.ext.enable();setPanelPrefs(e,{useCustomColor:custom,customColor:'rgb(18,52,86)',windowIndicatorsEnabled:true,appIconHoverAnimationEnabled:true,appIconHoverAnimationType:'simple'});
    item.emit('enter-event');const engine=e.ext._styleEngine,record=engine._windowIndicators.get(item),customStyle=e.actor.style;
    assert.ok(record.hovered);
    for(const [position,monitor] of [[0,0],[2,0],[3,0],[1,1],[1,0]]){
        e.panel.panelPosition=position;e.panel.monitorIndex=monitor;e.ext._syncAllPanels(true);
        assert.deepEqual({...state(e).themeColor},{red:rgb()[0],green:rgb()[1],blue:rgb()[2]},'placement recaptures the native selector, ignoring its own inline paint');
        assert.equal(engine._windowIndicators.get(item),record,'recapturing a panel colour must not recreate application records');
        assert.ok(record.hovered,'a hovered application stays hovered through placement reconciliation');
        if(custom)assert.equal(e.actor.style,customStyle,'an explicit custom panel colour remains authoritative');
        else assert.ok(e.actor.style.includes(`rgba(${rgb().join(', ')}, 0.750)`));
    }
    e.ext.disable();assert.equal(e.errors.length,0);assert.equal(e.sources.size,0);
}
console.log('OK topology theme: edge/monitor selectors refresh independently of custom colour and preserve hover records');

{
    const e=environment();nativeTheme(e);e.ext.enable();
    const engine=e.ext._styleEngine,external='background-color: rgb(9, 80, 120);';
    e.actor.set_style(e.actor.style+'\n'+external);
    const writes=e.actor.styleWrites;
    assert.deepEqual({...engine.readThemeColor(e.actor,state(e).originalStyle)},{red:9,green:80,blue:120});
    assert.equal(e.actor.styleWrites,writes,'a native colour probe must never clear/rewrite the live panel');
    e.panel.panelPosition=0;e.ext._syncAllPanels(true);
    assert.ok(state(e).originalStyle.includes(external),'an external native baseline survives recapture');
    e.ext.disable();assert.equal(e.actor.style,'\n'+external);assert.equal(e.errors.length,0);
}
console.log('OK topology theme: colour probing preserves recent external CSS without restyling the live actor');
