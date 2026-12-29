// SPDX-License-Identifier: GPL-3.0-or-later
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const asModule = require('./as-module.cjs');

class NativeItem {
    constructor(label, iconName) { this.label=label;this.iconName=iconName;this.handlers=new Map();this.next=0;this.destroyCalls=0; }
    connect(name, callback) { const id=++this.next;this.handlers.set(id,{name,callback});return id; }
    disconnect(id) { this.handlers.delete(id); }
    // Cinnamon PopupBaseMenuItem has a JS destroy signal, but no is_destroyed().
    destroy() {
        assert.equal(this.destroyCalls++,0,'owned native items must not be destroyed twice');
        if(this.menu)this.menu.items=this.menu.items.filter(item=>item!==this);
        for(const {name,callback} of [...this.handlers.values()])if(name==='destroy')callback(this);
    }
}
class NativeMenu {
    constructor() { this.items=[]; }
    addMenuItem(item, index=this.items.length) { item.menu=this;this.items.splice(index,0,item); }
    removeAll() { for(const item of [...this.items])item.destroy(); }
}
const moduleCache={};
const imports={ui:{popupMenu:{PopupIconMenuItem:NativeItem}},gi:{St:{IconType:{SYMBOLIC:1}},GLib:{find_program_in_path:()=>'/usr/bin/gnome-system-monitor'}},misc:{util:{spawn(){}}}};
function load(name) {
    if(moduleCache[name])return moduleCache[name];
    if(name==='i18n')return {_:(text)=>text};
    if(name==='cinnamonAdapter')return {getPanelContextMenu:panel=>panel._context_menu,getPanelContextMenuInsertPositionBeforeLast:menu=>Math.max(0,menu.items.length-1)};
    const source=fs.readFileSync(path.join(__dirname,'../src',name+'.ts'),'utf8');
    const compiled=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.None}}).outputText;
    const module={exports:{}};
    vm.runInNewContext(asModule(compiled),{module,imports,require:id=>load(id.slice(2))},{filename:name+'.js'});
    return moduleCache[name]=module.exports;
}
const signals=new (load('signalRegistry').SignalRegistry)();
const integration=new (load('panelContextMenuIntegration').PanelContextMenuIntegration)({uuid:'adaptive-panel@mykesarria',signals,
    showProcessManager:()=>true,selectPanel(){},onError:message=>assert.fail(message)});
const panel={panelId:1,_context_menu:new NativeMenu()};
const allItems=[];
const ensure=()=>{
    assert.equal(integration.ensure(panel),true);
    assert.deepEqual(panel._context_menu.items.map(item=>item.label).sort(),['Customize panel','Open Process Manager']);
    for(const item of panel._context_menu.items)if(!allItems.includes(item))allItems.push(item);
};
ensure();
for(const label of ['Customize panel','Open Process Manager']) {
    const old=[...panel._context_menu.items];
    old.find(item=>item.label===label).destroy();
    assert.equal(panel._context_menu.items.length,1,'destroy notification must not mutate a surviving sibling');
    ensure();
    assert.ok(old.every(item=>item.destroyCalls===1),'deferred reinsertion retires only the still-live sibling');
}
const oldItems=[...panel._context_menu.items];
panel._context_menu.removeAll();
assert.equal(panel._context_menu.items.length,0,'native removeAll completes before reinsertion');
assert.equal(integration.entries.size,1,'destroy notification only marks items; it does not rebuild during native traversal');
ensure();assert.ok(oldItems.every(item=>item.destroyCalls===1));
const oldMenu=panel._context_menu;
oldMenu.removeAll();panel._context_menu=new NativeMenu();ensure();
assert.equal(oldMenu.items.length,0);
integration.clear();
assert.equal(panel._context_menu.items.length,0);assert.equal(signals.connectionCount,0);assert.equal(signals.groupCount,0);
assert.ok(allItems.every(item=>item.destroyCalls===1));
assert.equal(integration.entries.size,0);

// Non-Mint icon themes without xsi-cog fall back to preferences-system-symbolic.
moduleCache['panelContextMenuIntegration'] = undefined;
imports.gi.Gtk = {IconTheme:{get_default:()=>({has_icon:name=>name!=='xsi-cog'})}};
delete moduleCache['panelContextMenuIntegration'];
const fallbackIntegration = new (load('panelContextMenuIntegration').PanelContextMenuIntegration)({uuid:'adaptive-panel@mykesarria',signals,
    showProcessManager:()=>false,selectPanel(){},onError:message=>assert.fail(message)});
const fallbackPanel = {panelId:2,_context_menu:new NativeMenu()};
assert.equal(fallbackIntegration.ensure(fallbackPanel),true);
assert.equal(fallbackPanel._context_menu.items[0].iconName,'preferences-system-symbolic');
fallbackIntegration.clear();
console.log('OK panel context lifecycle: native destroy signals, deferred same-menu recovery, replacement and no duplicate destruction');
