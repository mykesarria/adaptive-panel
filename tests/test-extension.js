// SPDX-License-Identifier: GPL-3.0-or-later
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const asModule = require('./as-module.cjs');
const root = process.env.AP_EXTENSION_ROOT || path.join(__dirname, '../dist/adaptive-panel@mykesarria');
const schema = JSON.parse(fs.readFileSync(path.join(root, 'settings-schema.json')));
let passed = 0;
function test(name, fn) { if(process.env.AP_TEST_FILTER&&!name.includes(process.env.AP_TEST_FILTER))return;fn(); passed++; console.log(`OK ${name}`); }

class SignalObject {
    constructor() { this._signals = new Map(); this._id = 0; this.disposed = false; }
    connect(name, cb) { assert.ok(!this.disposed); const id = ++this._id; this._signals.set(id, {name, cb}); return id; }
    disconnect(id) { assert.ok(!this.disposed, 'disconnect on disposed object'); this._signals.delete(id); }
    emit(name, ...args) { for (const {name: n, cb} of Array.from(this._signals.values())) if (n === name) cb(this, ...args); }
}
class PopupIconMenuItem extends SignalObject {
    constructor(label, icon, iconType) { super(); this.label=label; this.icon=icon; this.iconType=iconType; }
    activate() { this.emit('activate'); }
    destroy() {
        if (this.disposed) return;
        this.emit('destroy');
        if (this._ownerMenu) {
            const index=this._ownerMenu.items.indexOf(this);
            if (index>=0) this._ownerMenu.items.splice(index,1);
        }
        this.disposed=true; this._signals.clear();
    }
    is_destroyed() { return this.disposed; }
}
class PanelMenu {
    constructor() {
        this.isOpen=false;
        this.items=[{label:'Configurações do painel'},{label:'Applets'},{label:'Resolução de problemas'},{label:'Configurações do sistema'}];
        // Cinnamon's PopupSubMenuMenuItem contributes an extra actor to box,
        // but addMenuItem(position) indexes _getMenuItems(). Keep the mock
        // asymmetric so raw box-child counting reproduces the real 2.24 bug.
        this._submenuActor={kind:'submenu-content'};
        this.box={get_children:()=>[...this.items,this._submenuActor]};
    }
    toggle() { this.isOpen=!this.isOpen; }
    shiftToPosition(position) { this.slidePosition=position; }
    _getMenuItems() { return this.items; }
    get numMenuItems() { return this.items.length; }
    addMenuItem(item, position) {
        const index = position === undefined ? this.items.length : Math.max(0, Math.min(Number(position)||0, this.items.length));
        item._ownerMenu=this;
        this.items.splice(index, 0, item);
    }
}

class Actor extends SignalObject {
    constructor(props = {}) { super(); Object.assign(this, { x: 0, y: 1040, width: 1920, height: 40, opacity: 255, visible: true, scale_x: 1, scale_y: 1, translation_x: 0, translation_y: 0, themeColor: {red:30,green:30,blue:30,alpha:255}, styleClass: '' }, props); this.style = ''; this.effects = new Map(); this.children = []; this.pseudos = new Set(); this.styleWrites = 0; this.relayoutRequests = 0; this.redrawRequests = 0; }
    get allocation() { return this._allocationOverride?.(); }
    get_content() { return this.content || null; }
    set_content(content) { this.content=content; }
    get_transformed_position() { const parent=this._parent?.get_transformed_position() || [0,0];return [parent[0]+this.x+this.translation_x,parent[1]+this.y+this.translation_y]; }
    get_transformed_size() { return [this.width,this.height]; }
    get_parent() { return this._parent || null; }
    get_direction() { return this.direction || 0; }
    get_preferred_size() { return [this.width,this.height,this.width,this.height]; }
    get_style() { assert.ok(!this.disposed); return this.style; }
    set_style(s) { assert.ok(!this.disposed); this.style = s; this.styleWrites++; this.emit('notify::style'); }
    set_size(w, h) { assert.ok(!this.disposed); this.width=w; this.height=h; }
    set_position(x,y) { assert.ok(!this.disposed); this.x=x; this.y=y; }
    get_children() { assert.ok(!this.disposed); return this.children; }
    show() { this.visible=true; }
    hide() { this.visible=false; }
    get_style_class_name() { assert.ok(!this.disposed, "class read on disposed actor"); return this.styleClass; }
    set_style_class_name(name) { assert.ok(!this.disposed); this.styleClass=name||''; }
    has_style_pseudo_class(name) { return this.pseudos.has(name); }
    insert_child_at_index(actor,index) { assert.ok(!this.disposed); actor._parent=this; this.children.splice(index,0,actor); }
    add_child(actor) { assert.ok(!this.disposed); actor._parent=this; this.children.push(actor); }
    get_theme_node() { return {get_background_color: () => ({...this.themeColor})}; }
    get_preferred_width() { return [100,100]; }
    get_preferred_height() { return [100,100]; }
    set_clip(x,y,width,height) { this.clip=[x,y,width,height]; }
    remove_clip() { this.clip=null; }
    queue_relayout() { assert.ok(!this.disposed); this.relayoutRequests++; }
    queue_redraw() { assert.ok(!this.disposed); this.redrawRequests++; }
    get_transition() { return null; }
    ease(params={}) {
        assert.ok(!this.disposed);
        if (Object.prototype.hasOwnProperty.call(params,'x')) this.x=Number(params.x);
        if (Object.prototype.hasOwnProperty.call(params,'y')) this.y=Number(params.y);
        if (Object.prototype.hasOwnProperty.call(params,'opacity')) this.opacity=Number(params.opacity);
        if (Object.prototype.hasOwnProperty.call(params,'translation_x')) this.translation_x=Number(params.translation_x);
        if (Object.prototype.hasOwnProperty.call(params,'translation_y')) this.translation_y=Number(params.translation_y);
        if (typeof params.onUpdate==='function') params.onUpdate();
        if (typeof params.onComplete==='function') params.onComplete();
    }
    destroy() { assert.ok(!this.disposed, 'double destroy'); this.emit('destroy'); if(this._parent){const i=this._parent.children.indexOf(this);if(i>=0)this._parent.children.splice(i,1);this._parent=null;} this.disposed = true; this._signals.clear(); }
    get_effect(n) { return this.effects.get(n) || null; }
    add_effect_with_name(n,e) { assert.ok(!this.disposed); assert.ok(!this.effects.has(n)); this.effects.set(n,e); e.actor=this; }
    remove_effect(e) { assert.ok(!this.disposed); for (const [k,v] of this.effects) if (v===e) this.effects.delete(k); e.actor=null; }
    is_destroyed() { return this.disposed; }
    get_paint_volume() { return {get_origin:()=>({x:-10,y:-10}), get_width:()=>this.width+20,get_height:()=>this.height+20}; }
}

function installNativeAutohideSurface(panel, getPointer, display, getMode) {
    panel._highlighted=false;
    panel._peeking=false;
    panel._mouseEntered=false;
    panel._shouldShow=true;
    panel._queueCount=0;
    panel._panelHasOpenMenus=function(){return !!(this._context_menu&&this._context_menu.isOpen);};
    panel._mouseOnPanel=function(){
        const [x,y]=getPointer();
        return this.actor.x<=x&&x<=this.actor.x+this.actor.width&&this.actor.y<=y&&y<=this.actor.y+this.actor.height;
    };
    panel._queueShowHidePanel=function(){this._queueCount++;};
    panel._updatePanelVisibility=function(){
        this._mouseEntered=this._mouseOnPanel();
        const mode=getMode();
        if(this._panelEditMode||this._highlighted||this._peeking||this._panelHasOpenMenus())this._shouldShow=true;
        else if(mode==='false')this._shouldShow=true;
        else if(mode==='true')this._shouldShow=this._mouseEntered;
        else {
            const focus=display.focus_window;
            if(this._mouseEntered||!focus||focus.get_window_type()===4)this._shouldShow=true;
            else if(focus.get_monitor()!==Number(this.monitorIndex))this._shouldShow=false;
            else {
                const monitor=display.get_monitor_geometry(this.monitorIndex);
                const b=focus.get_frame_rect();
                let x=this.actor.x,y=this.actor.y;
                if(this.panelPosition===0)y=monitor.y;
                else if(this.panelPosition===1)y=monitor.y+monitor.height-this.actor.height;
                else if(this.panelPosition===2)x=monitor.x;
                else if(this.panelPosition===3)x=monitor.x+monitor.width-this.actor.width;
                this._shouldShow=!(Math.max(x,b.x)<Math.min(x+this.actor.width,b.x+b.width)&&Math.max(y,b.y)<Math.min(y+this.actor.height,b.y+b.height));
            }
        }
        this._queueShowHidePanel();
    };
}

class Window extends SignalObject {
    constructor(props={}) { super(); Object.assign(this,{minimized:false,fullscreen:false,maximized_horizontally:false,maximized_vertically:false,tile_type:0,monitor:0,showing:true,workspace:0,wmclass:'Nemo',type:0,frame:{x:100,y:100,width:800,height:600},buffer:{x:100,y:100,width:800,height:600}},props); }
    get_window_type() { return this.type; }
    get_monitor() { return this.monitor; }
    get_frame_rect() { assert.ok(!this.disposed); return this.frame; }
    get_buffer_rect() { assert.ok(!this.disposed); return this.buffer; }
    is_fullscreen() { return this.fullscreen; }
    showing_on_its_workspace() { return this.showing; }
    is_hidden() { return !this.showing; }
    located_on_workspace(ws) { return this.workspace === ws.index; }
    get_wm_class() { return this.wmclass; }
    get_wm_class_instance() { return this.wmclass; }
}
// New window effects are added two per frame: run the passes of the next frames.
function finishRounding(e,rounder=e.ext._rounder) {while(rounder._idle) {const next=e.sources.get(rounder._idle);e.sources.delete(rounder._idle);next.fn();}}
function environment({ modernAllocation = false } = {}) {
    let id=0;
    const sources = new Map();
    const loop={now:0,idle_add:fn=>{sources.set(++id,{fn,idle:true,due:loop.now});return id;},timeout_add:(delay,fn)=>{sources.set(++id,{fn,idle:false,due:loop.now+delay});return id;},source_remove:i=>sources.delete(i)};
    const flush = () => { let limit=300; while ([...sources.values()].some(s=>s.idle)) {assert.ok(limit-- > 0, 'idle loop'); for (const [i,s] of [...sources]) {if(s.idle){sources.delete(i); if(s.fn()) sources.set(i,s);}}} };
    const workspace = {index:0,windows:[],showingDesktop:false,list_windows(){return this.windows.filter(w=>w.workspace===this.index);},get_showing_desktop(){return this.showingDesktop;}};
    const display = new SignalObject();
    display.get_monitor_geometry = i=>i===0?{x:0,y:0,width:1920,height:1080}:{x:1920,y:0,width:1920,height:1080};
    display.focus_window=null;
    let pointer=[-100,-100];
    const settings = new SignalObject();
    settings.values={'panels-height':['1:40'],'panels-autohide':['1:false'],'panels-enabled':['1:0:bottom'],'panel-edit-mode':false};
    settings.get_strv = key=>[...settings.values[key]];
    settings.set_strv = (key,val)=>{settings.values[key]=[...val];settings.emit(`changed::${key}`);return true;};
    settings.get_boolean = key=>!!settings.values[key];
    settings.set_boolean = (key,val)=>{settings.values[key]=!!val;settings.emit(`changed::${key}`);};
    const panelHeightFor=(panelId,fallback=40)=>{const prefix=String(panelId)+':';const row=(settings.values['panels-height']||[]).find(x=>x.startsWith(prefix));const value=row?Number(row.slice(prefix.length)):fallback;return Number.isFinite(value)?value:fallback;};
    const chrome={_trackedActors:[],changes:0,_findActor(a){return this._trackedActors.findIndex(d=>d.actor===a);},modifyActorParams(a,p){const i=this._findActor(a);assert.ok(i>=0);Object.assign(this._trackedActors[i],p);this.changes++;}};
    const layout = new SignalObject();
    layout._chrome=chrome;
    layout.addChrome=(a,p)=>chrome._trackedActors.push({actor:a,...p});
    layout.removeChrome=a=>{const i=chrome._findActor(a);if(i>=0)chrome._trackedActors.splice(i,1);};
    layout.updateChrome=()=>{};
    const actor=new Actor();
    chrome._trackedActors.push({actor,affectsStruts:true});
    const panel={panelId:1,monitorIndex:0,panelPosition:1,actor,_hidden:false,_disabled:false,_panelEditMode:false,_context_menu:new PanelMenu(),
        getIsVisible(){return !this._hidden&&this.actor.visible!==false;},
        _getProperty(name){
            if(name==='panels-autohide')return settings.get_strv('panels-autohide').find(x=>x.startsWith('1:')).slice(2);
            if(name==='panels-height')return panelHeightFor(this.panelId,40);
            return null;
        },
        _getScaledPanelHeight(){return panelHeightFor(this.panelId,40);},
        _processPanelAutoHide(){this._nativeAutoHideRefreshCount=(this._nativeAutoHideRefreshCount||0)+1;this._autohideSettings=this._getProperty('panels-autohide');chrome.modifyActorParams(this.actor,{affectsStruts:this._autohideSettings==='false'});if(typeof this._updatePanelVisibility==='function')this._updatePanelVisibility();},
        _showPanel(){
            if(this._disabled||!this._hidden)return;
            const m=display.get_monitor_geometry(this.monitorIndex);
            for(const zone of [this._leftBox,this._centerBox,this._rightBox])zone?.show();
            if(this.panelPosition===0||this.panelPosition===1){
                const y=this.panelPosition===0?m.y:m.y+m.height-this.actor.height;
                this.actor.ease({y});
            }else{
                const x=this.panelPosition===2?m.x:m.x+m.width-this.actor.width;
                this.actor.ease({x});
            }
            this._hidden=false;
        },
        _hidePanel(){
            if(this._hidden)return;
            const m=display.get_monitor_geometry(this.monitorIndex);
            if(this.panelPosition===0||this.panelPosition===1){
                const y=this.panelPosition===0?m.y-this.actor.height+1:m.y+m.height-1;
                this.actor.ease({y});
            }else{
                const x=this.panelPosition===2?m.x-this.actor.width+1:m.x+m.width-1;
                this.actor.ease({x});
            }
            this._hidden=true;
        },
        _moveResizePanel(){const m=display.get_monitor_geometry(this.monitorIndex);const h=panelHeightFor(this.panelId,40);const changed=this.actor.width!==m.width||this.actor.height!==h||this.actor.x!==m.x||this.actor.y!==(this.panelPosition===0?m.y:m.y+m.height-h);if(changed){this.actor.set_size(m.width,h);this.actor.set_position(m.x,this.panelPosition===0?m.y:m.y+m.height-h);}}
    };
    installNativeAutohideSurface(panel,()=>pointer,display,()=>panel._getProperty('panels-autohide'));
    actor.connect('style-changed',()=>panel._moveResizePanel());
    actor.connect('button-press-event',(_actor,event)=>{
        if(event&&typeof event.get_button==='function'&&event.get_button()===3&&
            (!event.get_source||event.get_source()===actor||event.get_source()?.get_parent()===actor)){
            panel._context_menu.isOpen=!panel._context_menu.isOpen;
            actor.emit('style-changed');
        }
    });
    let panels=[panel], windowActors=[];
    settings.connect('changed::panels-autohide',()=>{for(const item of panels)if(item&&typeof item._processPanelAutoHide==='function')item._processPanelAutoHide();});
    settings.connect('changed::panels-height',()=>{for(const item of panels)if(item&&typeof item._moveResizePanel==='function')item._moveResizePanel();});
    settings.connect('changed::panel-edit-mode',()=>{for(const item of panels){if(!item||!item.actor)continue;item._panelEditMode=settings.get_boolean('panel-edit-mode');item.actor.queue_relayout();}});
    const main={layoutManager:layout,panel,getPanels:()=>panels,themeManager:new SignalObject(),overview:new SignalObject(),expo:new SignalObject()};
    const logs=[],errors=[];
    const globalObj={display,settings,ui_scale:1,window_manager:new SignalObject(),workspace_manager:Object.assign(new SignalObject(),{get_active_workspace:()=>workspace}),get_window_actors:()=>windowActors,get_pointer:()=>[pointer[0],pointer[1]],log:x=>logs.push(x),logError:x=>errors.push(x)};
    const written={};let writeCount=0;
    const availablePrograms=new Set(['gnome-system-monitor']);
    const desktopFiles={'org.x.superlight.desktop':'superlight','org.gnome.SystemMonitor.desktop':'gnome-system-monitor'};
    const appSystem={lookup_app:id=>availablePrograms.has(desktopFiles[id])?{get_id:()=>id}:null};
    let sessionType='x11';
    const GLib={get_home_dir:()=>'/home/test',get_user_runtime_dir:()=>'/tmp',build_filenamev:a=>a.join('/'),PRIORITY_DEFAULT:0,getenv:name=>name==='XDG_SESSION_TYPE'?sessionType:null,get_monotonic_time:()=>1234567+loop.now*1000};
    class FakeGioFile {
        constructor(pathname){this.pathname=pathname;}
        replace_contents_async(contents,_etag,_backup,_flags,_cancellable,callback){writeCount++;written[this.pathname]=String(contents);callback(this,{ok:true});}
        replace_contents_finish(result){if(!result.ok)throw new Error('write failed');return [true,null];}
        delete_async(_priority,_cancellable,callback){delete written[this.pathname];callback(this,{ok:true});}
        delete_finish(result){if(!result.ok)throw new Error('delete failed');return true;}
    }
    const Gio={File:{new_for_path:pathname=>new FakeGioFile(pathname)},FileCreateFlags:{REPLACE_DESTINATION:1}};
    const Gtk={IconTheme:{get_default:()=>({lookup_by_gicon:()=>({load_icon:()=>({
        get_pixels:()=>new Uint8Array([
            255,255,255,255, 255,0,0,255, 255,255,255,255,
            0,0,255,255, 255,0,0,255, 255,255,255,255
        ]),
        get_width:()=>3,get_height:()=>2,get_n_channels:()=>4,get_rowstride:()=>12
    })})})}};
    class BaseEffect {
        constructor(...args) {this._init(...args);}
        _init(){this.uniforms={};this.vfunc_build_pipeline();}
        add_glsl_snippet(){}
        get_uniform_location(n){return n;}
        set_uniform_float(n,c,v){assert.equal(c,v.length);this.uniforms[n]=v;}
        queue_repaint(){}
        get_actor(){return this.actor;}
        get_target_rect(){return [true,{origin:{x:this.actor.x,y:this.actor.y},size:{width:(this.actor.width+22)*(this.resourceScale||1),height:(this.actor.height+22)*(this.resourceScale||1)}}];}
        get_target_size(){return [true,(this.actor.width+22)*(this.resourceScale||1),(this.actor.height+22)*(this.resourceScale||1)];}
        vfunc_pre_paint(){return true;}
        vfunc_paint(ctx,flags){
            if(flags&1)this.vfunc_pre_paint(ctx);
            const saved=ctx.matrix;
            ctx.matrix=[...saved];
            const s=this.resourceScale||1, x=this.offsetX??-11, y=this.offsetY??-11;
            // Parent renders texture quad with the corrected FBO origin/scale.
            ctx.matrix[12]+=(saved[0]*x+saved[4]*y)/s;
            ctx.matrix[13]+=(saved[1]*x+saved[5]*y)/s;
            for(const i of [0,1,4,5])ctx.matrix[i]/=s;
            this.vfunc_paint_target(ctx);
            ctx.matrix=saved;
        }
        vfunc_paint_target(){}
    }
    const spawnedCommands=[];
    const spawnedArgv=[];
    class NativePopup {
        _calculatePosition() { this.sideFlipped=this._orientation===1 || this._orientation===3; return [400,912]; }
    }
    class NativeTooltip {
        show() { this._tooltip.visible=true;this._tooltip.set_position(400,1000); }
    }
    class Canvas extends SignalObject {
        set_size(width,height){this.width=width;this.height=height;return true;}
        invalidate(){this.invalidations=(this.invalidations||0)+1;}
    }
    // Cinnamon setters update bound values; callbacks belong to external changes.
    const imports={cairo:{Operator:{CLEAR:0,OVER:1}},gettext:{bindtextdomain:()=>{},dgettext:(_domain,text)=>text},mainloop:loop,byteArray:{fromString:text=>text},ui:{dnd:{isDragging:()=>false},main,panel:{PanelLoc:{top:0,bottom:1,left:2,right:3}},tooltips:{PanelItemTooltip:NativeTooltip},popupMenu:{PopupIconMenuItem,PopupMenu:NativePopup},settings:{ExtensionSettings:class{constructor(o){this.obj=o;this.finalized=false;this.bindings=new Map();this.values={};}bind(k,v,cb){assert.ok(schema[k],`Unknown settings key ${k}`);let value=Object.prototype.hasOwnProperty.call(this.values,k)?this.values[k]:schema[k].default;this.values[k]=value;Object.defineProperty(this.obj,v,{configurable:true,get:()=>this.values[k],set:value=>this.setValue(k,value)});this.bindings.set(k,{v,cb});}setValue(k,value){this.values[k]=value;}setExternalValue(k,value){const previous=this.values[k];this.values[k]=value;const b=this.bindings.get(k);if(value!==previous&&b?.cb)b.cb(value);}getValue(k){return this.values[k];}finalize(){this.finalized=true;}}}},misc:{util:{spawn:argv=>spawnedArgv.push([...argv]),spawnCommandLine:command=>spawnedCommands.push(command)}},gi:{Meta:{WindowType:{NORMAL:0,DIALOG:1,MODAL_DIALOG:2,UTILITY:3,DESKTOP:4,DOCK:5},is_wayland_compositor:()=>sessionType==='wayland'},St:{Side:{TOP:0,BOTTOM:1,LEFT:2,RIGHT:3},TextDirection:{RTL:1},Widget:Actor,IconType:{SYMBOLIC:1}},Clutter:{ModifierType:{BUTTON1_MASK:256,BUTTON2_MASK:512},Canvas,Color:{from_string:value=>{const match=String(value).match(/rgba?\s*\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);return match?[true,{red:Number(match[1]),green:Number(match[2]),blue:Number(match[3])}]:[false,null];}},FeatureFlags:{SHADERS_GLSL:1},feature_available:()=>true},GLib,Gio,Gtk,Cinnamon:{AppSystem:{get_default:()=>appSystem},GLSLEffect:BaseEffect,SnippetHook:{FRAGMENT:2048},util_set_hidden_from_pick:(actor,hidden)=>{actor._hiddenFromPick=!!hidden;}},GObject:{registerClass:(_p,cls)=>cls}}};
    if (modernAllocation) {
        imports.gi.Clutter.Actor = {$gtype: 'ClutterActor'};
        imports.gi.Clutter.ActorBox = class {};
        imports.gi.GObject.signal_lookup = (name, type) => {
            assert.equal(name, 'allocation-changed');
            assert.equal(type, 'ClutterActor');
            return 0;
        };
        imports.gi.St.Widget = class extends Actor {
            allocate(box) {
                assert.equal(arguments.length, 1, 'Muffin 6.8 accepts only an allocation box');
                this._allocationOverride = () => box;
                this.emit('notify::allocation', { name: 'allocation' });
            }
        };
    }
    const cache=new Map();
    const load=(name)=>{
        if(cache.has(name))return cache.get(name);
        const code=fs.readFileSync(path.join(root,name+'.js'),'utf8');
        const mod={exports:{}};
        const context=vm.createContext({imports,global:globalObj,require:n=>load(n.replace(/^\.\//,'')),module:mod,exports:mod.exports,console});
        const exportHack=name==='extension'?'\nmodule.exports={AdaptivePanel};':'';
        vm.runInContext(asModule(code)+exportHack,context,{filename:name+'.js'});
        cache.set(name,mod.exports);return mod.exports;
    };
    const ext = new (load('extension').AdaptivePanel)({uuid:'adaptive-panel@mykesarria',path:'/extension'});
    return {imports,ext,panel,actor,settings,chrome,layout,workspace,globalObj,main,load,logs,errors,sources,flush,written,
        setPanels:p=>{panels=p;for(const item of panels){if(item&&typeof item._moveResizePanel==='function')item._moveResizePanel();}},setActors:a=>windowActors=a,setPointer:(x,y)=>{pointer=[Number(x),Number(y)];},setFocusWindow:w=>{display.focus_window=w;},setSessionType:value=>{sessionType=String(value);},setProgramAvailable:(name,available)=>{if(available)availablePrograms.add(name);else availablePrograms.delete(name);},loop,spawnedCommands,spawnedArgv,getWriteCount:()=>writeCount};
}
function identity(x=0,y=0,scale=1){return [scale,0,0,0,0,scale,0,0,0,0,1,0,x,y,0,1];}
function paint(effect, context){
    const ctx=context||{matrix:identity(effect.actor.x,effect.actor.y)};
    // Cogl hands out an independent copy (checked on Cinnamon 6.6.9 and 6.8.7).
    ctx.get_framebuffer=()=>({get_modelview_matrix:()=>{const copy=[...ctx.matrix];return {get_array:()=>copy};}});
    effect.vfunc_paint(ctx,1); // Clutter.EffectPaintFlags.ACTOR_DIRTY
    return ctx;
}
function cornerTestEnvironment(){
    const e=environment(),win=new Window();
    const actor=new Actor({x:100,y:100,width:800,height:600,meta_window:win});
    e.setActors([actor]);
    const r=new (e.load('windowRounder').WindowRounder)(()=>{});
    r.configure({radius:12,skipMaximized:true,skipTiled:true,exclude:''});e.flush();
    return {e,win,actor,r,effect:[...actor.effects.values()][0]};
}

function helper(e){return e.chrome._trackedActors.filter(x=>String(x.actor.name||'').startsWith('adaptive-panel-strut-'));}
function panelProfile(e,id='1'){return e.ext._profilesDoc.profiles[String(id)];}
function setPanelPrefs(e,patch,id='1',sync=true){const p=panelProfile(e,id);assert.ok(p,`missing profile ${id}`);Object.assign(p.values,patch);if(String(id)==='1')Object.assign(e.ext,patch);e.ext._savePanelProfiles(e.ext._profilesDoc);if(sync)e.ext._syncAllPanels(true);return p;}
function setPanelEnabled(e,id,enabled=true,sync=true){const p=panelProfile(e,id);assert.ok(p,`missing profile ${id}`);p.enabled=!!enabled;e.ext._savePanelProfiles(e.ext._profilesDoc);if(sync)e.ext._syncAllPanels(true);return p;}
function settleGeometry(e,id='1'){
    const scheduled=e.ext._panelRuntimeObserver.geometrySettleIds.get(String(id));if(!scheduled)return;
    const source=e.sources.get(scheduled);assert.ok(source);e.sources.delete(scheduled);assert.equal(source.fn(),false);
}
function settleHiddenContent(e,id='1'){
    const scheduled=e.ext._panelRuntimeObserver._offscreenContentIds.get(String(id));if(!scheduled)return;
    const source=e.sources.get(scheduled);assert.ok(source);e.sources.delete(scheduled);assert.equal(source.fn(),false);
}
function addPanel(e,{id=2,monitor=1,position=0,height=40}={}){
    const m=e.globalObj.display.get_monitor_geometry(monitor);
    const horizontal=position===0||position===1;
    const x=horizontal?m.x:(position===2?m.x:m.x+m.width-height);
    const y=horizontal?(position===0?m.y:m.y+m.height-height):m.y;
    const actor=new Actor({x,y,width:horizontal?m.width:height,height:horizontal?height:m.height});
    const prefix=String(id)+':';
    const configuredHeight=()=>{const row=e.settings.get_strv('panels-height').find(x=>x.startsWith(prefix));const value=row?Number(row.slice(prefix.length)):height;return Number.isFinite(value)?value:height;};
    const panel={panelId:id,monitorIndex:monitor,panelPosition:position,actor,_hidden:false,_disabled:false,_panelEditMode:false,_context_menu:new PanelMenu(),
        getIsVisible(){return !this._hidden&&this.actor.visible!==false;},
        _getProperty(){const row=e.settings.get_strv('panels-autohide').find(x=>x.startsWith(prefix));return row?row.slice(prefix.length):'false';},
        _processPanelAutoHide(){this._nativeAutoHideRefreshCount=(this._nativeAutoHideRefreshCount||0)+1;e.chrome.modifyActorParams(this.actor,{affectsStruts:this._getProperty()==='false'});if(typeof this._updatePanelVisibility==='function')this._updatePanelVisibility();},
        _moveResizePanel(){const mm=e.globalObj.display.get_monitor_geometry(this.monitorIndex);const horizontal=this.panelPosition===0||this.panelPosition===1;const thickness=configuredHeight();let top=0,bottom=0;if(!horizontal){for(const other of e.main.getPanels()){if(!other||other===this||other.monitorIndex!==this.monitorIndex||!other.actor)continue;if(other.panelPosition===0)top=Math.max(top,other.actor.height);else if(other.panelPosition===1)bottom=Math.max(bottom,other.actor.height);}}const w=horizontal?mm.width:thickness;const hh=horizontal?thickness:Math.max(1,mm.height-top-bottom);const xx=horizontal?mm.x:(this.panelPosition===2?mm.x:mm.x+mm.width-thickness);const yy=horizontal?(this.panelPosition===0?mm.y:mm.y+mm.height-thickness):mm.y+top;const changed=this.actor.width!==w||this.actor.height!==hh||this.actor.x!==xx||this.actor.y!==yy;if(changed){this.actor.set_size(w,hh);this.actor.set_position(xx,yy);}}
    };
    installNativeAutohideSurface(panel,()=>e.globalObj.get_pointer(),e.globalObj.display,()=>panel._getProperty('panels-autohide'));
    actor.connect('style-changed',()=>panel._moveResizePanel());
    actor.connect('button-press-event',(_actor,event)=>{
        if(event&&typeof event.get_button==='function'&&event.get_button()===3){
            panel._context_menu.isOpen=!panel._context_menu.isOpen;
            actor.emit('style-changed');
        }
    });
    e.chrome._trackedActors.push({actor,affectsStruts:true});
    e.settings.values['panels-autohide']=[...e.settings.values['panels-autohide'].filter(x=>!x.startsWith(prefix)),`${id}:false`];
    e.settings.values['panels-height']=[...e.settings.values['panels-height'].filter(x=>!x.startsWith(prefix)),`${id}:${height}`];
    const posName=['top','bottom','left','right'][position]||'bottom';
    e.settings.values['panels-enabled']=[...e.settings.values['panels-enabled'].filter(x=>!x.startsWith(prefix)),`${id}:${monitor}:${posName}`];
    return panel;
}
function floating(e){e.ext.enable();setPanelPrefs(e,{customWidthEnabled:true,widthPercent:100,sideMargin:6,edgeOffsetEnabled:true,edgeMargin:6,adaptiveAttachEnabled:true});}
function state(e,id='1'){return e.ext._panelStates.get(String(id));}
function maxWindow(monitor=0){const x=monitor===0?0:1920;return new Window({monitor,maximized_horizontally:true,maximized_vertically:true,frame:{x,y:0,width:1920,height:1034}});}

test('panel CSS preserves external edits across profile changes, theme refresh and direct disable',()=>{
    for(const edit of ['append','replace','clear'])for(const finish of ['sync','profile','theme','disable']){
        const e=environment(),original="/* panel $& $$ $` $' */ padding: 3px;",external="/* foreign $& $$ $` $' */ font-size: 15px;";
        e.actor.style=original;e.ext.enable();
        const expected=edit==='clear'?null:edit==='replace'?external:original+'\n'+external;
        e.actor.set_style(edit==='clear'?null:edit==='replace'?external:e.actor.style+'\n'+external);
        if(finish==='sync')e.ext._syncAllPanels(true);
        if(finish==='profile')setPanelPrefs(e,{cornerRadius:21,roundedCornersEnabled:true});
        if(finish==='theme'){
            e.main.themeManager.emit('theme-set');
            const id=e.ext._nativeInteractionCoordinator.rebuildSourceId,job=e.sources.get(id);
            assert.ok(job);e.sources.delete(id);job.fn();e.flush();
        }
        if(finish!=='disable'){
            assert.equal(state(e).originalStyle,expected,`${edit}/${finish}: external CSS becomes the restore baseline`);
            assert.equal(e.actor.style.includes(external),!!expected?.includes(external));
            const styled=e.actor.style;e.ext._syncAllPanels(true);assert.equal(e.actor.style,styled,'own CSS must not accumulate');
        }
        e.ext.disable();assert.equal(e.actor.style,expected,`${edit}/${finish}: external CSS survives disable literally`);
        assert.equal(e.errors.length,0);assert.equal(e.sources.size,0);
    }
});

test('rounded edge containers preserve external CSS during sync, applet handoff and disable',()=>{
    for(const edit of ['append','replace','clear'])for(const finish of ['sync','handoff','disable']){
        const e=environment(),parts=addEdgeActors(e),actor=parts.leftChild;
        const original="/* edge $& $$ $` $' */ padding: 3px;",external="/* foreign $& $$ $` $' */ font-size: 15px;";
        actor.style=original;e.ext.enable();setPanelPrefs(e,{roundedCornersEnabled:true,cornerRadius:18});
        const expected=edit==='clear'?null:edit==='replace'?external:original+'\n'+external;
        actor.set_style(edit==='clear'?null:edit==='replace'?external:actor.style+'\n'+external);
        if(finish==='handoff'){
            actor.styleClass='applet-box';actor._applet={_uuid:'test@phase4'};
            setPanelPrefs(e,{panelItemBackgroundRadius:12});
        }else if(finish==='sync')e.ext._syncAllPanels(true);
        e.ext.disable();assert.equal(actor.style,expected,`${edit}/${finish}: external edge CSS survives literally`);
        assert.equal(e.errors.length,0);assert.equal(e.sources.size,0);
    }
});

test('native inline CSS with replacement tokens survives external edits, resync and disable',()=>{
    for(const kind of ['applet','indicators','radius'])for(const resync of [false,true]){
        const e=environment(),zone=new Actor({width:60,height:68});
        const actor=new Actor({width:60,height:68,styleClass:kind==='applet'?'applet-box':'grouped-window-list-item-box bottom'});
        const original="/* $& $$ $' $` */ padding-left: 2px;",external='\nmargin-right: 3px;';
        actor.style=original;
        if(kind==='applet')actor._applet={_uuid:'test-applet@adaptive-panel'};
        else actor._delegate={groupState:{metaWindows:[{}]}};
        zone.add_child(actor);e.actor.add_child(zone);e.panel._centerBox=zone;e.ext.enable();
        setPanelPrefs(e,kind==='applet'?{panelItemBackgroundRadius:12}:
            {windowIndicatorsEnabled:kind==='indicators',windowIndicatorBackgroundRadius:kind==='radius'?18:0});
        assert.notEqual(actor.style,original,'the scenario must actually apply extension CSS');
        actor.set_style(actor.style+external);
        if(resync)e.ext._syncAllPanels(true);
        e.ext.disable();
        assert.equal(actor.style,original+external,kind+': restore literal native CSS and preserve the external append');
        assert.equal(e.errors.length,0);assert.equal(e.sources.size,0);
    }
});
test('panel cleanup failure is isolated, keeps its state and retries without blocking other panels',()=>{
    const e=environment(),p2=addPanel(e,{id:2}),p3=addPanel(e,{id:3});e.setPanels([e.panel,p2,p3]);e.ext.enable();
    setPanelEnabled(e,'2',true);setPanelEnabled(e,'3',true);e.flush();
    const coordinator=e.ext._panelSyncCoordinator,cleanup=coordinator._options.disposePanelRuntime;
    const failedState=state(e,'2');let fail=true;
    coordinator._options.disposePanelRuntime=(id,...args)=>{
        if(id==='2'&&fail)throw new Error('injected cleanup failure');
        return cleanup(id,...args);
    };
    e.setPanels([e.panel]);const syncs=e.ext._metrics.panelSyncs;
    assert.doesNotThrow(()=>e.ext._syncAllPanels(false,e.load('updateScheduler').DIRTY_GEOMETRY));
    assert.equal(state(e,'2'),failedState,'failed cleanup must retain state for retry');
    assert.equal(state(e,'3'),undefined,'the next removed panel must still be cleaned');
    assert.equal(e.ext._metrics.panelSyncs,syncs+1,'the active panel must still synchronize');
    assert.ok(e.errors.some(message=>message.includes('panel 2 cleanup failed')&&message.includes('injected cleanup failure')));
    fail=false;e.ext._syncAllPanels(false,e.load('updateScheduler').DIRTY_DIAGNOSTICS);
    assert.equal(state(e,'2'),undefined,'a later pass must finish cleanup');
    assert.equal(e.ext._panelStates.size,1);e.ext.disable();assert.equal(e.sources.size,0);
});
test('autohide settle repairs only its panel without reapplying decorations on any edge',()=>{
    for(const edge of [0,1,2,3])for(const mode of ['true','intel']){
        const e=environment(),other=addPanel(e,{id:2,monitor:1});e.panel.panelPosition=edge;e.setPanels([e.panel,other]);
        e.settings.values['panels-autohide']=[`1:${mode}`,'2:false'];e.ext.enable();setPanelEnabled(e,'2',true);
        setPanelPrefs(e,{customWidthEnabled:true,widthMode:'fixed',widthPixels:900,edgeOffsetEnabled:true,edgeMargin:8});
        setPanelPrefs(e,{customWidthEnabled:true,widthMode:'fixed',widthPixels:700},'2');e.flush();
        const observer=e.ext._panelRuntimeObserver,scheduler=e.ext._updateScheduler;
        const syncs=e.ext._metrics.panelSyncs,otherWrites=other.actor.styleWrites;
        const horizontal=edge<2;const axis=horizontal?'width':'height',wanted=e.actor[axis];e.actor[axis]+=20;
        let styleCalls=0;const style=e.ext._styleEngine.sync;e.ext._styleEngine.sync=function(...args){styleCalls++;return style.apply(this,args);};
        observer.scheduleAutohideReconcile(e.panel);const id=observer.autohideSettleIds.get('1');
        observer.scheduleAutohideReconcile(e.panel);assert.equal(observer.autohideSettleIds.get('1'),id,'settle coalesces per panel');
        const source=e.sources.get(id);e.sources.delete(id);assert.equal(source.fn(),false);
        assert.equal(scheduler.pendingGlobalDirtyMask,0,'settle must not invalidate every panel');
        assert.equal(scheduler.pendingPanelDirtyCount,1);e.flush();
        assert.equal(e.actor[axis],wanted,'native animation completion restores the configured length');
        assert.equal(e.ext._metrics.panelSyncs,syncs+1);assert.equal(styleCalls,0,'geometry reconciliation must reuse existing styles');
        assert.equal(other.actor.styleWrites,otherWrites);assert.equal(observer.autohideSettleIds.size,0);
        e.ext.disable();assert.equal(e.sources.size,0);assert.equal(e.errors.length,0);
    }
});
test('rounding failures notify after deferred cleanup and leave no effects or queued repeats',()=>{
    for(const duringReconcile of [false,true]){
        const e=environment(),wins=[new Window(),new Window(),new Window()];
        const actors=wins.map(win=>new Actor({meta_window:win}));e.setActors(actors);e.workspace.windows=wins;
        e.ext.enable();e.ext.windowCornersEnabled=true;e.ext._syncWindowRounder();e.flush();const rounder=e.ext._rounder;
        finishRounding(e);
        assert.equal(rounder.getDiagnostics().attachedEffects,3);
        const notify=rounder._onChanged;let notifications=0;
        rounder._onChanged=()=>{notifications++;assert.equal(rounder._records.size,0,'failure notification follows cleanup');notify();};
        if(duringReconcile){rounder._updateFrame=()=>{throw new Error('injected reconcile failure');};rounder._reconcile();}
        else rounder._fail('injected paint failure');
        assert.equal(notifications,0,'native traversal must finish before cleanup notification');assert.ok(rounder._idle);
        e.flush();assert.equal(notifications,1);assert.equal(rounder._idle,0);assert.ok(actors.every(actor=>actor.effects.size===0));
        rounder._fail('repeat');e.flush();assert.equal(notifications,1,'failure is reported once');
        e.ext.disable();assert.equal(e.sources.size,0);
    }
});
test('historical hover animation migration preserves enablement and modern animation choices',()=>{
    const e=environment(),profiles=e.load('panelProfiles');
    for(const legacy of ['none','zoom','bounce']){
        const migrated=profiles.normalizeValues({windowIndicatorHoverAnimation:legacy});
        assert.equal(migrated.appIconHoverAnimationEnabled,legacy!=='none');assert.equal(migrated.appIconHoverAnimationType,'simple');
        for(const modern of ['simple','ripple','plank']){
            const values=profiles.normalizeValues({windowIndicatorHoverAnimation:legacy,appIconHoverAnimationEnabled:false,appIconHoverAnimationType:modern});
            assert.equal(values.appIconHoverAnimationEnabled,false);assert.equal(values.appIconHoverAnimationType,modern);
        }
    }
});
test('partial Cinnamon settings binding failure releases registered callbacks before retry',()=>{
    const e=environment(),Base=e.imports.ui.settings.ExtensionSettings,active=new Set();
    e.ext.settings.finalize();e.ext.settings=null;
    let fail=true,failed=null;
    e.imports.ui.settings.ExtensionSettings=class extends Base{
        constructor(object){super(object);active.add(this);}
        bind(key,...args){
            if(fail&&key==='window-corners-enabled'){fail=false;failed=this;throw new Error('injected binding failure');}
            return super.bind(key,...args);
        }
        finalize(){for(const {v} of this.bindings.values())delete this.obj[v];super.finalize();this.bindings.clear();active.delete(this);}
    };
    e.ext._initSettings();
    assert.equal(e.ext.settings,null);
    assert.ok(failed.finalized,'failed settings instance must unregister before its reference is lost');
    assert.equal(failed.bindings.size,0,'partial callbacks must not remain attached to the controller');
    assert.equal(active.size,0);
    assert.equal(Object.prototype.hasOwnProperty.call(e.ext,'normalOpacity'),false,'native finalize removes bound descriptors');
    e.ext.enable();
    assert.equal(typeof Object.getOwnPropertyDescriptor(e.ext,'normalOpacity').get,'function');
    assert.ok(e.ext.settings&&!e.ext.settings.finalized,'retry creates a usable settings instance');
    assert.equal(active.size,1);
    e.ext.disable();assert.equal(active.size,0);assert.equal(e.sources.size,0);
});
test('fresh install only opacity defaults enabled',()=>{const e=environment();e.ext.enable();assert.equal(e.ext.normalOpacity,75);assert.equal(e.ext.windowOpacity,95);for(const k of ['customHeightEnabled','customWidthEnabled','edgeOffsetEnabled','roundedCornersEnabled','styleShadowEnabled','overlapControlEnabled','adaptiveAttachEnabled','windowCornersEnabled'])assert.equal(e.ext[k],false,k);assert.equal(e.actor.y,1040);assert.equal(helper(e).length,0);e.ext.disable();assert.equal(e.sources.size,0);});
test('native item CSS resets recover during Overview without reentering native layout',()=>{
    const e=environment();
    const zone=new Actor({width:120,height:40});
    const item=new Actor({width:60,height:40,styleClass:'grouped-window-list-item-box bottom'});
    item._delegate={groupState:{metaWindows:[{}]}};
    zone.add_child(item);e.actor.add_child(zone);e.panel._leftBox=zone;
    e.ext.enable();setPanelPrefs(e,{windowIndicatorsEnabled:true,windowIndicatorBackgroundRadius:0});
    const engine=e.ext._styleEngine, record=engine._windowIndicators.get(item);
    const children=[...item.children];
    assert.ok(record.markers.length);
    e.main.overview.visible=true;e.main.overview.emit('showing');
    const sourcesBefore=new Set(e.sources.keys());
    // Cinnamon setActorAttributes clears CSS, then restores padding and margin in one native traversal.
    for(const css of [null,'padding-left: 0px;','padding-left: 0px; margin-right: 9px;']) {
        item.set_style(css);
        assert.equal(item.style,css,'notify must never restyle the button inside native traversal');
    }
    const repairs=[...e.sources].filter(([id])=>!sourcesBefore.has(id));
    assert.equal(repairs.length,1,'native CSS bursts must coalesce into one deferred repair');
    const [id,source]=repairs[0];e.sources.delete(id);source.fn();
    assert.equal(e.main.overview.visible,true);
    assert.ok(item.style.includes('border-color: transparent;'));
    assert.ok(item.style.includes('box-shadow: none;'),'custom indicators suppress theme shadows even with zero radius');
    assert.ok(item.style.includes('margin-right: 9px;'),'the native spacing update must survive repair');
    assert.deepEqual(item.children,children,'repair must reuse the existing decorations');
    assert.equal(record.styleSourceId,0,'own CSS notifications must not schedule another repair');
    item.set_style('margin-right: 12px;');
    const pending=record.styleSourceId;assert.ok(e.sources.has(pending));
    e.ext.disable();assert.equal(e.sources.size,0,'disable cancels queued button repairs');
    assert.equal(item.style,'margin-right: 12px;','disable preserves the latest native style');
});
test('hover background animation defaults off and is normalized independently per panel',()=>{
    const e=environment(),profiles=e.load('panelProfiles');
    assert.equal(profiles.defaultValues().appIconHoverAnimationBackgroundEnabled,false);
    for(const value of [undefined,null,'true',1])
        assert.equal(profiles.normalizeValues({appIconHoverAnimationBackgroundEnabled:value}).appIconHoverAnimationBackgroundEnabled,false);
    assert.equal(profiles.normalizeValues({appIconHoverAnimationBackgroundEnabled:true}).appIconHoverAnimationBackgroundEnabled,true);
    e.ext.enable();
    assert.equal(panelProfile(e).values.appIconHoverAnimationBackgroundEnabled,false);
    setPanelPrefs(e,{appIconHoverAnimationBackgroundEnabled:true});
    const saved=JSON.parse(e.ext.settings.getValue('panel-profiles-json'));
    assert.equal(saved.profiles['1'].values.appIconHoverAnimationBackgroundEnabled,true);
    e.ext.disable();
});
test('custom window indicators are opt-in, distinguish focus and restore the native applet style',()=>{
    const e=environment();
    const indicators=()=>e.ext._styleEngine._windowIndicators.get(item)?.markers || [];
    const background=()=>e.ext._styleEngine._itemBackgrounds.get(item);
    const color=(r,g,b)=>assert.deepEqual({...background().color},{red:r,green:g,blue:b});
    const alpha=p=>assert.ok(Math.abs(background().opacity-p)<1e-7);
    const zone=new Actor({width:120,height:40});
    const item=new Actor({width:60,height:40,styleClass:'grouped-window-list-item-box bottom'});
    const appIcon=new Actor({width:24,height:24});
    const appIconBox=new Actor({width:24,height:24});appIconBox.get_child=()=>appIcon;
    const otherItem=new Actor({width:60,height:40,styleClass:'grouped-window-list-item-box bottom'});
    const otherIcon=new Actor({width:24,height:24});
    const otherIconBox=new Actor({width:24,height:24});otherIconBox.get_child=()=>otherIcon;
    item.style='padding-left: 2px;';
    item._delegate={
        groupState:{metaWindows:[{},{}],app:{get_id:()=> 'example.desktop',get_app_info:()=>({get_icon:()=>({to_string:()=> 'example-icon'})})}},
        iconBox:appIconBox
    };
    otherItem._delegate={groupState:{metaWindows:[],app:{get_id:()=> 'other.desktop'}},iconBox:otherIconBox};
    item.pseudos.add('active');
    zone.add_child(item);zone.add_child(otherItem);e.actor.add_child(zone);e.panel._leftBox=zone;
    e.ext.enable();
    assert.equal(indicators().length,0,'native Cinnamon indicator must remain untouched by default');
    setPanelPrefs(e,{windowIndicatorsEnabled:true,windowIndicatorStyle:'solid',windowIndicatorOpenStyle:'dots',windowIndicatorOpenColorSource:'icon',windowIndicatorSize:6,windowIndicatorLength:80,windowIndicatorFocusedOpacity:100,windowIndicatorOpenOpacity:35,appIconHoverAnimationEnabled:true,appIconHoverAnimationType:'simple',appIconHoverAnimationTravel:30});
    assert.equal(indicators().length,2,'dots must reflect the grouped window count');
    assert.ok(item.style.includes('border-color: transparent'),'custom rendering must hide only the native indicator border');
    color(230,80,80);alpha(14);
    assert.ok(indicators().every(marker=>marker.style.includes('0.350')),'open-only windows must use their independent opacity');
    assert.ok(indicators().every(marker=>marker.style.includes('rgba(230, 80, 80')),'icon mode must derive the indicator color from the application icon');
    item.emit('enter-event');
    alpha(28);
    assert.equal(appIconBox.translation_y,-7,'positive travel must move the complete icon box upward');
    assert.equal(appIcon.translation_y,0,'the Slicer child must remain still so it is not clipped');
    assert.equal(appIcon.scale_x,1,'hover animation must preserve icon raster quality');
    item.emit('leave-event');
    alpha(14);
    assert.equal(appIconBox.translation_y,0,'leaving must restore the application icon position');
    setPanelPrefs(e,{appIconHoverAnimationType:'ripple'});item.emit('enter-event');
    assert.equal(otherIconBox.translation_y,-4,'ripple must move neighboring icons with distance attenuation');
    item.emit('leave-event');
    setPanelPrefs(e,{appIconHoverAnimationType:'plank'});item.emit('enter-event');
    assert.equal(otherIconBox.translation_x,2,'plank must spread neighboring icons away from the hovered icon');
    assert.equal(otherIconBox.translation_y,-6,'plank must lift neighboring icons with attenuation');
    item.emit('leave-event');
    setPanelPrefs(e,{windowIndicatorFocusedColorSource:'icon'});
    item.pseudos.add('focus');e.ext._syncAllPanels(true);
    assert.equal(indicators().length,1,'focused and open-only windows must support different styles');
    assert.ok(indicators().every(marker=>marker.style.includes('1.000')),'focused windows must use their independent opacity');
    color(230,80,80);alpha(34.0);
    setPanelPrefs(e,{windowIndicatorFocusedBackgroundOpacity:52});
    alpha(52);
    setPanelPrefs(e,{appIconHoverHighlightEnabled:true,appIconHoverColorSource:'indicator',appIconHoverOpacity:63});
    item.emit('enter-event');
    color(230,80,80);alpha(63.0);
    setPanelPrefs(e,{windowIndicatorFocusedColorSource:'custom',windowIndicatorFocusedColor:'rgb(11,22,33)'});
    color(11,22,33);alpha(63.0);
    item.pseudos.delete('focus');e.ext._syncAllPanels(true);
    color(230,80,80);alpha(63.0);
    item.pseudos.add('focus');item.emit('leave-event');
    setPanelPrefs(e,{appIconHoverHighlightEnabled:false,appIconHoverColorSource:'custom',windowIndicatorFocusedColorSource:'icon'});
    for (const position of ['top','bottom','left','right']) {
        setPanelPrefs(e,{windowIndicatorPosition:position,windowIndicatorOffset:3,windowIndicatorBackgroundRadius:8});
        const marker=indicators()[0];
        if(position==='top') assert.equal(marker.y,3);
        if(position==='bottom') assert.equal(marker.y,31);
        if(position==='left') assert.equal(marker.x,3);
        if(position==='right') assert.equal(marker.x,51);
        assert.ok(item.style.includes('border-radius: 8px'));
    }
    for(const style of ['squares','dashes','segmented','solid','ciliora','metro']){
        setPanelPrefs(e,{windowIndicatorStyle:style});
        assert.equal(indicators().length,(style==='solid'||style==='metro')?1:2,`${style} marker count`);
    }
    item._delegate.groupState.metaWindows=[];e.ext._syncAllPanels(true);
    assert.equal(indicators().length,0,'closing every window must remove custom markers');
    assert.ok(item.style.includes('border-radius-bottomright: 8px;'),'a pinned app keeps its independent background radius');
    assert.ok(item.style.includes('background-color: transparent;'),'pinned native background is painted on the canvas');
    item._delegate.groupState.metaWindows=[{}];e.ext._syncAllPanels(true);
    setPanelPrefs(e,{windowIndicatorsEnabled:false});
    assert.equal(indicators().length,0,'turning customization off must remove every owned marker');
    assert.ok(item.style.includes('border-radius-bottomright: 8px;'),'radius remains independent of indicators');
    setPanelPrefs(e,{windowIndicatorBackgroundRadius:0});
    assert.equal(background().radius,0,'native square background also follows animation');
    item.emit('enter-event');
    assert.equal(appIconBox.translation_y,-7,'hover animation must remain available without custom indicators');
    item.emit('leave-event');
    setPanelPrefs(e,{appIconHoverAnimationType:'simple',appIconHoverAnimationTravel:-30});item.emit('enter-event');
    assert.equal(appIconBox.translation_y,7,'negative travel must reverse the animation toward the panel edge');
    item.emit('leave-event');
    setPanelPrefs(e,{appIconHoverAnimationEnabled:false,appIconHoverHighlightEnabled:true,appIconHoverColor:'rgb(10,20,30)',appIconHoverOpacity:63});
    item.emit('enter-event');
    assert.ok(item.style.includes('rgba(10, 20, 30, 0.630)'),'hover color and opacity must work without indicators or animation');
    assert.ok(!item.style.includes('border-color: transparent'),'independent hover must preserve the native indicator border');
    assert.equal(indicators().length,0);
    item.emit('leave-event');
    assert.equal(item.style,'padding-left: 2px;','independent hover must restore native inline style on leave');
    setPanelPrefs(e,{appIconHoverColorSource:'indicator'});
    item.emit('enter-event');
    assert.ok(item.style.includes('rgba(230, 80, 80, 0.630)'),'without custom indicators hover follows the icon');
    item._delegate.groupState.metaWindows=[];e.ext._syncAllPanels(true);
    assert.ok(item.style.includes('rgba(230, 80, 80, 0.630)'),'pinned launchers must also follow their icon');
    item.emit('leave-event');
    setPanelPrefs(e,{appIconHoverColorSource:'custom'});
    e.ext.disable();
    e.ext.enable();
    item.emit('enter-event');
    assert.ok(item.style.includes('rgba(10, 20, 30, 0.630)'),'new hover settings must survive disable/enable');
    item.emit('leave-event');
    e.ext.disable();assert.equal(e.errors.length,0);
});
test('2.25 panel context menu keeps Adaptive Panel second and places process manager between Troubleshoot and System Settings',()=>{
    const e=environment();e.ext.enable();
    let item=e.panel._context_menu.items.find(x=>x&&x.label==='Customize panel');
    assert.ok(item,'context menu action missing');
    assert.equal(e.panel._context_menu.items.indexOf(item),1,'action should be the second menu entry, immediately after native panel settings');
    let processItem=e.panel._context_menu.items.find(x=>x&&x.label==='Open Process Manager');
    assert.ok(processItem,'process manager action missing');
    const troubleshootIndex=e.panel._context_menu.items.findIndex(x=>x&&x.label==='Resolução de problemas');
    const processIndex=e.panel._context_menu.items.indexOf(processItem);
    const systemIndex=e.panel._context_menu.items.findIndex(x=>x&&x.label==='Configurações do sistema');
    assert.equal(processIndex,troubleshootIndex+1,'process manager must sit immediately below Troubleshoot');
    assert.equal(systemIndex,processIndex+1,'process manager must sit immediately above System Settings');
    processItem.activate();
    assert.deepEqual(e.spawnedArgv.at(-1),['gnome-system-monitor']);
    item.activate();
    assert.equal(e.ext.settings.getValue('selected-panel-id'),'1','clicked panel must become the selected profile');
    assert.deepEqual(e.spawnedArgv.at(-1),['xlet-settings','extension','adaptive-panel@mykesarria']);

    const oldMenu=e.panel._context_menu,oldItem=item;
    e.panel._context_menu=new PanelMenu();
    e.ext._syncAllPanels(true);
    assert.equal(oldItem.disposed,true,'item from replaced Cinnamon context menu must be released');
    item=e.panel._context_menu.items.find(x=>x&&x.label==='Customize panel');
    processItem=e.panel._context_menu.items.find(x=>x&&x.label==='Open Process Manager');
    assert.ok(item,'action must be reinjected after Cinnamon recreates the menu');
    assert.ok(processItem,'process shortcut must be reinjected after Cinnamon recreates the menu');
    assert.equal(e.panel._context_menu.items.indexOf(processItem),e.panel._context_menu.items.findIndex(x=>x&&x.label==='Resolução de problemas')+1,'reinjected process shortcut must remain below Troubleshoot');
    assert.equal(e.panel._context_menu.items.findIndex(x=>x&&x.label==='Configurações do sistema'),e.panel._context_menu.items.indexOf(processItem)+1,'reinjected process shortcut must remain above System Settings');
    assert.equal(e.panel._context_menu.items.filter(x=>x&&x.label==='Customize panel').length,1,'new native menu must contain one Adaptive Panel action');

    const second=addPanel(e,{id:2,monitor:1,position:0});
    e.setPanels([e.panel,second]);
    e.ext._syncAllPanels(true);
    const secondItem=second._context_menu.items.find(x=>x&&x.label==='Customize panel');
    const secondProcessItem=second._context_menu.items.find(x=>x&&x.label==='Open Process Manager');
    assert.ok(secondItem,'shortcut should exist even before a secondary panel profile is enabled');
    assert.ok(secondProcessItem,'process shortcut should exist on secondary panels');
    assert.equal(second._context_menu.items.indexOf(secondProcessItem),second._context_menu.items.findIndex(x=>x&&x.label==='Resolução de problemas')+1,'secondary process shortcut must remain below Troubleshoot');
    assert.equal(second._context_menu.items.findIndex(x=>x&&x.label==='Configurações do sistema'),second._context_menu.items.indexOf(secondProcessItem)+1,'secondary process shortcut must remain above System Settings');
    secondItem.activate();
    assert.equal(e.ext.settings.getValue('selected-panel-id'),'2','secondary clicked panel must be selected directly');

    e.ext.disable();
    assert.equal(item.disposed,true,'current panel menu item must be removed on disable');
    assert.equal(secondItem.disposed,true,'secondary panel menu item must be removed on disable');
    assert.equal(processItem.disposed,true,'process manager item must be removed on disable');
    assert.equal(secondProcessItem.disposed,true,'secondary process manager item must be removed on disable');
});

test('2.25 process manager panel shortcut can be disabled and re-enabled globally',()=>{
    const e=environment();e.ext.enable();
    const second=addPanel(e,{id:2,monitor:1,position:0});
    e.setPanels([e.panel,second]);
    e.ext._syncAllPanels(true);
    assert.equal(e.ext.processManagerShortcutEnabled,true,'shortcut must default to enabled for 2.24 compatibility');
    assert.ok(e.panel._context_menu.items.some(x=>x&&x.label==='Open Process Manager'));
    assert.ok(second._context_menu.items.some(x=>x&&x.label==='Open Process Manager'));

    e.ext.settings.setExternalValue('process-manager-shortcut-enabled',false);
    assert.equal(e.panel._context_menu.items.some(x=>x&&x.label==='Open Process Manager'),false,'primary shortcut must disappear immediately');
    assert.equal(second._context_menu.items.some(x=>x&&x.label==='Open Process Manager'),false,'secondary shortcut must disappear immediately');
    assert.equal(e.panel._context_menu.items.at(-1).label,'Configurações do sistema','native System Settings must remain untouched');

    e.ext.settings.setExternalValue('process-manager-shortcut-enabled',true);
    for (const panel of [e.panel,second]) {
        const processItem=panel._context_menu.items.find(x=>x&&x.label==='Open Process Manager');
        assert.ok(processItem,'shortcut must return immediately when enabled');
        const troubleshootIndex=panel._context_menu.items.findIndex(x=>x&&x.label==='Resolução de problemas');
        const systemIndex=panel._context_menu.items.findIndex(x=>x&&x.label==='Configurações do sistema');
        assert.equal(panel._context_menu.items.indexOf(processItem),troubleshootIndex+1);
        assert.equal(systemIndex,panel._context_menu.items.indexOf(processItem)+1);
        assert.equal(panel._context_menu.items.filter(x=>x&&x.label==='Open Process Manager').length,1,'shortcut must not duplicate after re-enable');
    }
    e.ext.disable();
});
test('process manager shortcut opens Superlight, the Linux Mint 27 monitor, and falls back to GNOME System Monitor',()=>{
    const item=e=>e.panel._context_menu.items.find(x=>x&&x.label==='Open Process Manager');
    const e=environment();
    e.setProgramAvailable('gnome-system-monitor',false);
    e.setProgramAvailable('superlight',true);
    e.ext.enable();
    assert.ok(item(e),'Linux Mint 27 ships only Superlight: the shortcut must stay visible');
    item(e).activate();
    assert.deepEqual(e.spawnedArgv.at(-1),['superlight']);
    e.setProgramAvailable('gnome-system-monitor',true);
    item(e).activate();
    assert.deepEqual(e.spawnedArgv.at(-1),['superlight'],'the system monitor wins when both are installed');
    e.setProgramAvailable('superlight',false);
    item(e).activate();
    assert.deepEqual(e.spawnedArgv.at(-1),['gnome-system-monitor'],'the click uses what is installed now');
});

test('3.2 process manager shortcut is hidden cleanly when gnome-system-monitor is unavailable',()=>{
    const e=environment();
    e.setProgramAvailable('gnome-system-monitor',false);
    e.ext.enable();
    assert.equal(e.ext.processManagerShortcutEnabled,true,'user preference must stay enabled even when the application is absent');
    assert.equal(e.panel._context_menu.items.some(x=>x&&x.label==='Open Process Manager'),false,'unavailable application must not expose a dead shortcut');
    assert.equal(e.spawnedArgv.length,0,'absence detection must never attempt a spawn');

    e.setProgramAvailable('gnome-system-monitor',true);
    e.ext._syncAllPanels(true);
    let processItem=e.panel._context_menu.items.find(x=>x&&x.label==='Open Process Manager');
    assert.ok(processItem,'shortcut must appear on the next menu sync after the executable becomes available');
    processItem.activate();
    assert.deepEqual(e.spawnedArgv.at(-1),['gnome-system-monitor']);

    e.setProgramAvailable('gnome-system-monitor',false);
    e.ext._syncAllPanels(true);
    assert.equal(e.panel._context_menu.items.some(x=>x&&x.label==='Open Process Manager'),false,'shortcut must disappear on sync if the executable is removed');
    assert.equal(e.ext.processManagerShortcutEnabled,true,'availability must not rewrite the persisted preference');
    e.ext.disable();
});
test('panel context menu rolls back a partial insertion failure',()=>{
    const e=environment();
    const menu=e.panel._context_menu;
    const nativeAdd=menu.addMenuItem.bind(menu);
    menu.addMenuItem=(item,position)=>{
        if(item&&item.label==='Open Process Manager')throw new Error('simulated incompatible menu');
        nativeAdd(item,position);
    };
    e.ext.enable();
    assert.equal(menu.items.some(x=>x&&x.label==='Customize panel'),false,'partially inserted settings item must be destroyed');
    assert.equal(menu.items.some(x=>x&&x.label==='Open Process Manager'),false,'failed process item must be destroyed');
    assert.equal(e.ext._panelContextMenuIntegration.entries.size,0,'failed transaction must not be registered');
    assert.equal(e.ext._signalRegistry.groups.has('context-menu:1'),false,'failed transaction signals must be disconnected');
    menu.addMenuItem=nativeAdd;
    e.ext._syncAllPanels(true);
    assert.equal(menu.items.filter(x=>x&&x.label==='Customize panel').length,1);
    assert.equal(menu.items.filter(x=>x&&x.label==='Open Process Manager').length,1);
    e.ext.disable();
});
test('panel context menu cleanup continues when one owned item fails to destroy',()=>{
    const e=environment();e.ext.enable();
    const entry=e.ext._panelContextMenuIntegration.entries.get('1');assert.ok(entry);
    const originalSettingsDestroy=entry.settingsItem.destroy.bind(entry.settingsItem);
    const originalProcessDestroy=entry.processItem.destroy.bind(entry.processItem);
    let processDestroyed=false;
    entry.settingsItem.destroy=()=>{throw new Error('simulated stale settings item');};
    entry.processItem.destroy=()=>{processDestroyed=true;originalProcessDestroy();};
    e.ext._panelContextMenuIntegration.forget('1');
    assert.equal(processDestroyed,true,'failure of the first item must not skip the second item');
    assert.equal(e.ext._panelContextMenuIntegration.entries.has('1'),false);
    entry.settingsItem.destroy=originalSettingsDestroy;entry.settingsItem.destroy();
    e.ext.disable();
});

test('bottom 6px gap -> edge; helper 46 -> 40; saved margin unchanged',()=>{const e=environment();floating(e);assert.equal(e.actor.y,1034);assert.equal(state(e).reservationPixels,46);const w=maxWindow();e.workspace.windows=[w];e.ext._syncAllPanels(false);assert.equal(e.actor.y,1040);assert.equal(state(e).reservationPixels,40);assert.equal(e.ext.edgeMargin,6);assert.equal(helper(e).length,1);w.maximized_horizontally=false;w.maximized_vertically=false;e.ext._syncAllPanels(false);assert.equal(e.actor.y,1034);assert.equal(state(e).reservationPixels,46);e.ext.disable();});
test('2.13.10 reservation helper is excluded from Clutter picking',()=>{
    const e=environment();floating(e);
    const h=helper(e)[0].actor;
    assert.equal(h._hiddenFromPick,true,'structural strut helper must never participate in pointer/DND picking');
    const pickTop=()=>[...e.chrome._trackedActors].reverse().map(x=>x.actor).find(a=>a.visible!==false&&!a._hiddenFromPick);
    assert.equal(pickTop(),e.actor,'picker must pass through invisible reservation helper to the real panel');
    h._hiddenFromPick=false;
    assert.equal(pickTop(),h,'regression proof: without hidden-from-pick the helper masks the panel in this stacking model');
    h._hiddenFromPick=true;
    e.ext.disable();
});
test('maximize is not inferred from panel contact; no oscillation',()=>{const e=environment();floating(e);const w=maxWindow();e.workspace.windows=[w];for(let i=0;i<50;i++){w.frame.height=i%2?1034:1040;e.ext._syncAllPanels(false);assert.equal(e.actor.y,1040);assert.equal(helper(e).length,1);}const n=e.chrome.changes;for(let i=0;i<10;i++)e.ext._syncAllPanels(false);assert.equal(e.chrome.changes,n,'no repeated native chrome writes');e.ext.disable();});
test('monitor/workspace/minimize/show-desktop/fullscreen isolation',()=>{const e=environment();floating(e);const w=maxWindow();e.workspace.windows=[w];w.monitor=1;e.ext._syncAllPanels(false);assert.equal(state(e).attachedToEdge,false);w.monitor=0;w.workspace=1;e.ext._syncAllPanels(false);assert.equal(state(e).attachedToEdge,false);w.workspace=0;w.minimized=true;e.ext._syncAllPanels(false);assert.equal(state(e).attachedToEdge,false);w.minimized=false;e.workspace.showingDesktop=true;e.ext._syncAllPanels(false);assert.equal(state(e).attachedToEdge,false);e.workspace.showingDesktop=false;w.maximized_vertically=false;w.maximized_horizontally=false;w.fullscreen=true;e.ext._syncAllPanels(false);assert.equal(state(e).attachedToEdge,true);setPanelPrefs(e,{adaptiveAttachEnabled:false},'1',false);e.ext._syncAllPanels(false);assert.equal(e.actor.y,1034);e.ext.disable();});
test('top panel mirror geometry with one helper',()=>{const e=environment();e.panel.panelPosition=0;e.actor.y=0;floating(e);assert.equal(e.actor.y,6);assert.equal(state(e).reservationPixels,46);e.workspace.windows=[maxWindow()];e.ext._syncAllPanels(false);assert.equal(e.actor.y,0);assert.equal(state(e).reservationPixels,40);assert.equal(helper(e).length,1);e.ext.disable();assert.equal(e.actor.y,0);});
test('preserve native auto-hide and overlap override',()=>{const e=environment();floating(e);e.settings.values['panels-autohide']=['1:intel'];e.ext._syncAllPanels(true);assert.equal(helper(e).length,0);e.panel._hidden=true;e.actor.y=1079;e.ext._syncAllPanels(false);assert.equal(e.actor.y,1079);e.panel._hidden=false;setPanelPrefs(e,{overlapControlEnabled:true,allowWindowOverlap:true});assert.equal(helper(e).length,0);setPanelPrefs(e,{allowWindowOverlap:false});assert.equal(helper(e).length,1);e.ext.disable();assert.equal(helper(e).length,0);});
test('repeated geometry changes and disable leave no helpers',()=>{const e=environment();floating(e);for(let i=0;i<30;i++){setPanelPrefs(e,{edgeMargin:i},'1',false);e.ext._syncAllPanels(false);assert.equal(helper(e).length,1);}e.ext.disable();assert.equal(helper(e).length,0);assert.equal(e.actor.style,'');assert.equal(e.actor.y,1040);assert.equal(e.sources.size,0);});
test('coalescing and disabled sources are safe',()=>{const e=environment();e.ext.enable();for(let i=0;i<50;i++)e.ext._queueUpdate();assert.equal([...e.sources.values()].filter(s=>s.idle).length,1);e.flush();assert.equal(e.errors.length,0);e.ext.disable();assert.equal(e.sources.size,0);e.ext.enable();assert.ok(e.ext.settings);e.ext.disable();});
test('window effects opt-in, allocated once, not recreated on movement',()=>{const e=environment();const win=new Window();const a=new Actor({width:800,height:600,meta_window:win});e.setActors([a]);const R=e.load('windowRounder').WindowRounder;const r=new R(()=>{});r.configure({radius:12,skipMaximized:true,skipTiled:true,exclude:''});e.flush();assert.equal(a.effects.size,1);const effect=[...a.effects.values()][0];for(let i=0;i<10;i++){win.frame.x++;win.buffer.x++;win.emit('position-changed');e.flush();assert.equal([...a.effects.values()][0],effect);}paint(effect);assert.equal(effect.uniforms.ap_clip_enabled[0],1);assert.equal(effect.uniforms.ap_frame_rect[2],800);assert.equal(effect.uniforms.ap_radius[0],12);r.destroy();assert.equal(a.effects.size,0);assert.equal(win._signals.size,0);assert.equal(e.sources.size,0);});
test('window rounder compositor backend runs on Wayland and updates radius in place',()=>{const e=environment();e.setSessionType('wayland');const win=new Window();const a=new Actor({width:800,height:600,meta_window:win});e.setActors([a]);const R=e.load('windowRounder').WindowRounder;const r=new R(()=>{});r.configure({radius:12,skipMaximized:true,skipTiled:true,exclude:''});e.flush();assert.equal(a.effects.size,1);const effect=[...a.effects.values()][0];paint(effect);assert.equal(effect.uniforms.ap_radius[0],12);r.configure({radius:28,skipMaximized:true,skipTiled:true,exclude:''});e.flush();assert.equal([...a.effects.values()][0],effect,'Wayland radius changes must reuse the compositor effect');paint(effect);assert.equal(effect.uniforms.ap_radius[0],28);assert.match(r.getDiagnostics().backend,/wayland/i);assert.equal(r.getDiagnostics().status,'active');assert.equal(e.errors.length,0);r.destroy();assert.equal(a.effects.size,0);});
test('window rounder falls back to compositor detection when XDG_SESSION_TYPE is absent',()=>{const e=environment();e.setSessionType('');const R=e.load('windowRounder').WindowRounder;const r=new R(()=>{});assert.match(r.getDiagnostics().backend,/x11/i);r.destroy();});
test('window filtering: max/tile/fullscreen/popups/exclusions',()=>{const e=environment();const win=new Window();const a=new Actor({width:800,height:600,meta_window:win});e.setActors([a]);const R=e.load('windowRounder').WindowRounder;const r=new R(()=>{});const opts={radius:12,skipMaximized:true,skipTiled:true,exclude:''};r.configure(opts);e.flush();assert.equal(a.effects.size,1);for(const field of ['fullscreen','maximized_horizontally','maximized_vertically','minimized']){win[field]=true;r.configure(opts);e.flush();assert.equal(a.effects.size,0,field);win[field]=false;}win.tile_type=1;r.configure(opts);e.flush();assert.equal(a.effects.size,0);win.tile_type=0;win.type=4;r.configure(opts);e.flush();assert.equal(a.effects.size,0);win.type=0;r.configure({...opts,exclude:'nemo'});e.flush();assert.equal(a.effects.size,0);r.destroy();});
test('tiled and maximized exceptions are independent although Cinnamon reports a tiled window as half maximized',()=>{
    const {r,e,win,actor}=cornerTestEnvironment();
    const attached=(skipMaximized,skipTiled)=>{r.configure({radius:12,skipMaximized,skipTiled,exclude:''});e.flush();return actor.effects.size===1;};
    // Muffin: every tiled window has tile_mode set and is vertically maximized.
    win.tile_mode=1;win.maximized_vertically=true;win.maximized_horizontally=false;
    assert.equal(attached(true,true),false);assert.equal(attached(true,false),true,'rounding tiled windows was requested');
    assert.equal(attached(false,true),false);assert.equal(attached(false,false),true);
    // Fully maximized keeps following its own switch, even with a remembered tile mode.
    win.maximized_horizontally=true;assert.equal(attached(true,false),false);assert.equal(attached(false,true),true);
    // Vertically maximized without tiling still counts as maximized.
    win.tile_mode=0;win.maximized_horizontally=false;assert.equal(attached(true,false),false);assert.equal(attached(false,true),true);r.destroy();
});
test('destroyed window actor is never accessed by teardown',()=>{const e=environment();const win=new Window();const a=new Actor({meta_window:win,width:800,height:600});e.setActors([a]);const R=e.load('windowRounder').WindowRounder;const r=new R(()=>{});r.configure({radius:12,skipMaximized:true,skipTiled:true,exclude:''});e.flush();a.destroy();e.setActors([]);e.flush();r.destroy();assert.equal(win._signals.size,0);assert.equal(e.sources.size,0);});
test('unmanaging disconnects listeners and removes only our effect',()=>{const e=environment();const win=new Window();const a=new Actor({meta_window:win,width:800,height:600});const foreign={};a.effects.set('other-effect',foreign);e.setActors([a]);const R=e.load('windowRounder').WindowRounder;const r=new R(()=>{});r.configure({radius:12,skipMaximized:true,skipTiled:true,exclude:''});e.flush();assert.equal(a.effects.size,2);win.emit('unmanaging');e.flush();assert.equal(a.effects.size,1);assert.equal(a.effects.get('other-effect'),foreign);r.destroy();});
test('window module failure is isolated from panel',()=>{const e=environment();e.ext.enable();e.ext.windowCornersEnabled=true;e.ext._syncWindowRounder();e.flush();assert.ok(e.ext._rounder);e.ext._rounder._fail('test GPU failure');e.flush();assert.equal(e.ext._enabled,true);assert.equal(e.ext._rounder.getDiagnostics().status,'unavailable');e.ext.windowCornersEnabled=false;e.ext._syncWindowRounder();assert.equal(e.ext._rounder,null);e.ext.disable();assert.equal(e.sources.size,0);});
test('no setting is labelled experimental and window corners stay off by default',()=>{
    assert.doesNotMatch(JSON.stringify(schema),/experimental/i);assert.equal(schema['window-corners-enabled'].default,false);
});
test('new switches stay false and all layout keys exist',()=>{for(const key of ['window-corners-enabled','adaptive-attach-enabled'])assert.equal(schema[key].default,false);for(const value of Object.values(schema.layout)){if(value&&Array.isArray(value.keys))for(const key of value.keys)assert.ok(schema[key],key);}});
test('panel reconstruction and removal do not dereference stale actors',()=>{const e=environment();floating(e);const old=e.actor;old.destroy();e.layout.removeChrome(old);e.panel.actor=new Actor();e.chrome._trackedActors.push({actor:e.panel.actor,affectsStruts:true});e.ext._syncAllPanels(false);assert.equal(helper(e).length,1);assert.equal(e.errors.length,0);e.setPanels([]);e.ext._syncAllPanels(false);assert.equal(helper(e).length,0);assert.equal(e.ext._panelStates.size,0);e.ext.disable();});

test('global target origin never enters local shader coordinates',()=>{
    const {e,actor,r,effect}=cornerTestEnvironment();
    for(const [x,y] of [[100,200],[2020,100],[-1700,300],[0,0]]){
        actor.x=x;actor.y=y;paint(effect);
        assert.deepEqual(Array.from(effect.uniforms.ap_paint_rect),[-11,-11,822,622]);
        assert.equal(effect.uniforms.ap_clip_enabled[0],1);
        assert.equal(effect.getPaintDiagnostics().status,'mask-submitted');
    }
    assert.equal(e.errors.length,0);r.destroy();
});
test('texture-size fallback uses only dimensions, never target origin',()=>{
    const {r,effect}=cornerTestEnvironment();effect.get_target_size=undefined;paint(effect);
    assert.deepEqual(Array.from(effect.uniforms.ap_paint_rect),[-11,-11,822,622]);r.destroy();
});
test('resource scale and FBO padding are reflected in local mask',()=>{
    const {r,effect}=cornerTestEnvironment();effect.resourceScale=2;
    paint(effect,{matrix:identity(2100,500,1.5)});
    assert.deepEqual(Array.from(effect.uniforms.ap_paint_rect),[-11,-11,822,622]);
    assert.deepEqual(Array.from(effect.getPaintDiagnostics().textureSize),[1644,1244]);
    assert.deepEqual(Array.from(effect.uniforms.ap_texel),[0.5],'antialiasing must follow the physical pixel');
    effect.resourceScale=1;paint(effect);assert.deepEqual(Array.from(effect.uniforms.ap_texel),[1]);r.destroy();
});
test('a repaint with unchanged geometry reuses the paint area instead of reading both matrices again',()=>{
    const {win,actor,r,effect}=cornerTestEnvironment();
    let reads=0;const counted=source=>{const m={};['xx','yx','zx','wx','xy','yy','zy','wy','xz','yz','zz','wz','xw','yw','zw','ww'].forEach((k,i)=>Object.defineProperty(m,k,{get(){reads++;return source[i];}}));return m;};
    const ctx=(x=100,y=200)=>({matrix:identity(x,y),get_framebuffer(){return {get_modelview_matrix:()=>counted([...this.matrix])};}});
    effect.vfunc_paint(ctx(),1);assert.ok(reads>0);assert.deepEqual(Array.from(effect.uniforms.ap_paint_rect),[-11,-11,822,622]);
    reads=0;for(let n=0;n<5;n++)effect.vfunc_paint(ctx(),1);
    assert.equal(reads,0,'nothing moved: no matrix has to be read');assert.equal(effect.getPaintDiagnostics().status,'mask-submitted');
    // Moving by whole pixels keeps the local area; the window contents are the same texture.
    actor.x=300;win.frame={...win.frame,x:win.frame.x+200};win.buffer={...win.buffer,x:win.buffer.x+200};win.emit('position-changed');effect.vfunc_paint(ctx(300),1);
    assert.equal(reads,0,'moving by whole pixels keeps the local area');
    // Another texture size (resize, focus shadow, monitor scale) needs a fresh area.
    actor.width=900;effect.vfunc_paint(ctx(),1);assert.ok(reads>0);assert.deepEqual(Array.from(effect.uniforms.ap_paint_rect),[-11,-11,922,622]);
    // On a fractional scale the native rounding depends on the position: read again after moving.
    effect.resourceScale=1.5;effect.vfunc_paint(ctx(),1);reads=0;effect.vfunc_paint(ctx(),1);assert.equal(reads,0);
    win.frame={...win.frame,width:win.frame.width-1};win.emit('position-changed');effect.vfunc_paint(ctx(301),1);assert.ok(reads>0,'fractional scale must follow the position');r.destroy();
});
test('a still window drawn from its ready texture costs no matrix request and recovers if the texture was rebuilt',()=>{
    const {e,actor,r,effect}=cornerTestEnvironment();paint(effect);
    let requests=0,repaints=0;effect.queue_repaint=()=>repaints++;
    const ctx=()=>({matrix:identity(100,200),get_framebuffer(){requests++;return {get_modelview_matrix:()=>{const copy=[...this.matrix];return {get_array:()=>copy};}};}});
    effect.vfunc_paint(ctx(),0);assert.equal(requests,0,'texture ready: nothing to measure');
    assert.equal(effect.uniforms.ap_clip_enabled[0],1);assert.equal(effect.getPaintDiagnostics().status,'mask-submitted');
    // The compositor may rebuild a texture it had dropped without calling it dirty: ask for a full paint, never disable the feature.
    actor.width=900;effect.vfunc_paint(ctx(),0);e.flush();
    assert.equal(repaints,1);assert.equal(effect.uniforms.ap_clip_enabled[0],0);assert.equal(r.getDiagnostics().error,null);
    effect.vfunc_paint(ctx(),1);assert.deepEqual(Array.from(effect.uniforms.ap_paint_rect),[-11,-11,922,622]);assert.equal(effect.uniforms.ap_clip_enabled[0],1);
    // Older signatures without flags always measure.
    requests=0;effect.vfunc_paint(ctx());assert.ok(requests>0);r.destroy();
});
test('panel mask follows animated icons even when the texture keeps its size',()=>{
    const e=environment(),actor=new Actor({x:400,y:1000,width:300,height:60}),mask=e.load('windowRounder').createPanelMask(()=>{});
    mask.actor=actor;mask.updateFrame([0,0,300,60],18);
    // Hover moves from the first icon to the last: the overflow leaves one end while it grows on the other.
    for(const offset of [-16,-11,-6]){mask.offsetX=offset;paint(mask);assert.deepEqual(Array.from(mask.uniforms.ap_paint_rect),[offset,-11,322,82]);}
    mask.offsetX=-9;mask.vfunc_paint(Object.assign({matrix:identity(400,1000)},{get_framebuffer(){return {get_modelview_matrix:()=>{const copy=[...this.matrix];return {get_array:()=>copy};}};}}),0);
    assert.deepEqual(Array.from(mask.uniforms.ap_paint_rect),[-9,-11,322,82]);
});
test('animated actor scale suspends and then resumes the mask',()=>{
    const {actor,r,effect}=cornerTestEnvironment();actor.scale_x=0.9;paint(effect);
    assert.equal(effect.uniforms.ap_clip_enabled[0],0);
    actor.scale_x=1;paint(effect);assert.equal(effect.uniforms.ap_clip_enabled[0],1);r.destroy();
});
// Cinnamon 6.6 begins the texture of an effect at the actor, not where its drawing begins:
// the shadow above and on the left of a window falls outside.
function shadowEnvironment(origin=[-26,-23],offset=[-2,-2]){
    const t=cornerTestEnvironment(),seen={origins:0,redraws:0,texture:[],screen:[]};
    Object.assign(t.effect,{offsetX:offset[0],offsetY:offset[1]});
    t.actor.get_paint_volume=()=>({get_origin(){seen.origins++;return {x:origin[0],y:origin[1]};}});
    t.actor.queue_redraw=()=>{seen.redraws++;};
    const Base=Object.getPrototypeOf(Object.getPrototypeOf(t.effect));
    Base.vfunc_paint_target=function(ctx){seen.screen.push([ctx.matrix[12],ctx.matrix[13]]);};
    const draw=(flags=1)=>{
        const ctx={matrix:identity(100,200)},stack=[];
        let offscreen=false;const pre=t.effect.vfunc_pre_paint;
        const fb={get_modelview_matrix:()=>{const copy=[...ctx.matrix];return {get_array:()=>copy};},
            push_matrix(){stack.push([...ctx.matrix]);},pop_matrix(){ctx.matrix=stack.pop();},
            translate(x,y){if(offscreen){seen.texture.push([x,y]);return;}ctx.matrix=[...ctx.matrix];ctx.matrix[12]+=ctx.matrix[0]*x;ctx.matrix[13]+=ctx.matrix[5]*y;}};
        ctx.get_framebuffer=()=>fb;
        t.effect.vfunc_pre_paint=(...args)=>{offscreen=true;try{return pre.apply(t.effect,args);}finally{offscreen=false;}};
        try{t.effect.vfunc_paint(ctx,flags);}finally{delete t.effect.vfunc_pre_paint;}
        assert.equal(stack.length,0,'the matrix is given back');
    };
    return {...t,seen,origin,draw};
}
test('the whole shadow of a window stays in the texture when Cinnamon ignores where the drawing begins',()=>{
    const {actor,r,effect,seen,origin,draw}=shadowEnvironment(),rect=()=>Array.from(effect.uniforms.ap_paint_rect).slice(0,2);
    draw();assert.deepEqual(seen.texture,[]);assert.equal(seen.redraws,1,'the first window shows the error, and is drawn again');
    draw();assert.deepEqual(seen.texture,[[26,23]],'drawn from the first pixel of the shadow');
    assert.deepEqual(seen.screen,[[98,198],[72,175]],'and put back in its place on the screen');assert.deepEqual(rect(),[-28,-25]);
    assert.deepEqual(Array.from(effect.getPaintDiagnostics().paintRect).slice(0,2),[-28,-25]);
    draw(0);assert.equal(seen.texture.length,1);assert.deepEqual(seen.screen[2],[72,175],'the ready texture too');
    origin[0]=-17;origin[1]=-16;draw();assert.deepEqual(seen.texture[1],[17,16],'the shadow changes with the focus');assert.deepEqual(rect(),[-19,-18]);
    actor.scale_x=0.9;draw();assert.deepEqual(seen.screen.at(-1),[81,182],'also while the mask waits for an animation');actor.scale_x=1;
    origin[0]=10;origin[1]=0;draw();assert.equal(seen.texture.length,3,'nothing begins before the actor: nothing to move');assert.deepEqual(rect(),[-2,-2]);
    assert.equal(seen.redraws,1);r.destroy();
});
test('with a scale of 2 the texture is moved back by its own pixels',()=>{
    const {r,effect,seen,draw}=shadowEnvironment();effect.resourceScale=2;draw();draw();
    assert.deepEqual(seen.texture,[[26,23]]);assert.deepEqual(seen.screen[1],[99-26,199-23]);r.destroy();
});
test('a Cinnamon that begins the texture in the right place is left alone',()=>{
    const {r,seen,draw}=shadowEnvironment([-26,-23],[-28,-25]);draw();draw();draw();
    assert.deepEqual(seen.texture,[]);assert.equal(seen.redraws,0);assert.ok(seen.origins<=1,'asked once only');r.destroy();
});
test('unavailable matrix API fails closed, panel remains independent',()=>{
    const {e,actor,r,effect}=cornerTestEnvironment();
    effect.vfunc_paint_target({});e.flush();
    assert.equal(actor.effects.size,0);assert.equal(r.getDiagnostics().status,'unavailable');
    assert.match(r.getDiagnostics().error,/modelview/);r.destroy();
});
test('matrix representations and defensive transform validation',()=>{
    const e=environment();const {matrixValues,localPaintRect}=e.load('windowRounder');
    const m=identity(300,200), n=[...m];n[12]-=11;n[13]-=11;
    assert.deepEqual(Array.from(matrixValues({get_array:()=>new Float32Array(m)})),m);
    assert.deepEqual(Array.from(localPaintRect(m,n,[822,622])),[-11,-11,822,622]);
    const perspective=[...m];perspective[3]=0.1;
    assert.equal(localPaintRect(perspective,n,[822,622]),null);
    assert.equal(localPaintRect(identity(0,0,0),n,[822,622]),null);
    assert.equal(localPaintRect(m,n,[-1,5]),null);
    assert.equal(matrixValues({get_array:()=>[1,2]}),null);
});
test('panel diagnosis distinguishes attach option from adaptive opacity',()=>{
    const e=environment();floating(e);setPanelPrefs(e,{adaptiveAttachEnabled:false},'1',false);e.workspace.windows=[maxWindow()];
    e.ext._syncAllPanels(false);
    assert.equal(state(e).diagnostics.attachmentReason,'attachment-switch-disabled');
    assert.equal(state(e).diagnostics.attachedToEdge,false);assert.equal(e.actor.y,1034);
    setPanelPrefs(e,{adaptiveAttachEnabled:true},'1',false);e.ext._syncAllPanels(false);
    assert.equal(state(e).diagnostics.attachmentReason,'maximized-window');assert.equal(e.actor.y,1040);
    e.ext.disable();
});
test('per-window diagnosis explains excluded maximized windows',()=>{
    const {e,win,r,effect}=cornerTestEnvironment();paint(effect);
    assert.equal(r.getDiagnostics().windows[0].effect.status,'mask-submitted');
    win.maximized_horizontally=true;win.maximized_vertically=true;win.emit('size-changed');e.flush();
    const d=r.getDiagnostics();assert.equal(d.windows[0].reason,'maximized');assert.equal(d.windows[0].effect,null);
    assert.equal(d.attachedEffects,0);r.destroy();
});

test('client decorations use frame offsets, not outer shadow corners',()=>{
    const {e,win,r,effect}=cornerTestEnvironment();
    win.frame={x:110,y:128,width:780,height:562};
    win.buffer={x:100,y:100,width:800,height:600};win.emit('size-changed');e.flush();paint(effect);
    assert.deepEqual(Array.from(effect.uniforms.ap_frame_rect),[10,28,780,562]);
    assert.deepEqual(Array.from(effect.uniforms.ap_paint_rect),[-11,-11,822,622]);r.destroy();
});
test('matrix correction matches native scale-before-translation order',()=>{
    const e=environment();const {localPaintRect}=e.load('windowRounder');
    const before=identity(-1900,300,1), after=identity(-1905.5,294.5,0.5);
    assert.deepEqual(Array.from(localPaintRect(before,after,[1644,1244])),[-11,-11,822,622]);
});

test('Cogl public fields avoid the old get_array scalar annotation',()=>{
    const e=environment();const {matrixValues}=e.load('windowRounder');
    const names=['xx','yx','zx','wx','xy','yy','zy','wy','xz','yz','zz','wz','xw','yw','zw','ww'];
    const original=identity(100,200), cogl={get_array(){throw new Error('must not call pointer API');}};
    names.forEach((k,i)=>cogl[k]=original[i]);
    assert.deepEqual(Array.from(matrixValues(cogl)),original);
});

// 2.5.2: independent full-panel override. These run against the shipped code.
function customPanel(e) {
    floating(e);
    setPanelPrefs(e,{widthMode:'fixed',widthPixels:900,alignment:'right',sideMargin:18,roundedCornersEnabled:true,cornerRadius:14,styleShadowEnabled:true});
}
function assertFull(e) {
    const m=e.globalObj.display.get_monitor_geometry(e.panel.monitorIndex);
    assert.equal(state(e).fullPanelMode,true);
    assert.equal(state(e).adaptivePanelMode,'full');
    assert.equal(e.actor.x,m.x);assert.equal(e.actor.width,m.width);
    assert.equal(e.actor.y,e.panel.panelPosition===0?m.y:m.y+m.height-e.actor.height);
    assert.ok(e.actor.style.includes('border-radius: 0px;'));
    assert.ok(e.actor.style.includes('box-shadow: none;'));
    assert.equal(state(e).diagnostics.effectiveEdgeMargin,0);
    assert.equal(state(e).diagnostics.customWidthEffective,false);
    assert.equal(state(e).diagnostics.customShadowEffective,false);
}
function addEdgeActors(e) {
    const left=new Actor({width:100}),right=new Actor({width:100});
    const leftChild=new Actor({width:30}),rightChild=new Actor({width:30});
    left.style='padding: 2px;';right.style='padding: 3px;';
    leftChild.style='color: red;';rightChild.style='color: blue;';
    left.children=[leftChild];right.children=[rightChild];
    e.panel._leftBox=left;e.panel._rightBox=right;
    e.actor.children=[left,right];
    const corner=new Actor({opacity:197});e.panel._rightCorner={actor:corner};
    return {left,right,leftChild,rightChild,corner};
}
test('rounded edges skip zone boxes that paint nothing, so a radius change never restyles a whole zone',()=>{
    const e=environment(),edges=addEdgeActors(e);
    const node=paints=>({get_background_color:()=>({red:0,green:0,blue:0,alpha:paints?255:0}),get_border_width:()=>0,
        get_background_image:()=>null,get_box_shadow:()=>null,get_border_image:()=>null,get_background_gradient:()=>[0,null,null]});
    let leftPaints=false;
    edges.left.get_theme_node=()=>node(leftPaints);edges.right.get_theme_node=()=>node(false);
    e.ext.enable();setPanelPrefs(e,{roundedCornersEnabled:true,cornerRadius:18});
    assert.equal(edges.left.style,'padding: 2px;','a transparent zone box keeps its CSS');
    assert.equal(edges.right.style,'padding: 3px;');
    assert.ok(edges.leftChild.style.includes('border-radius-topleft: 18px;'),'the edge applet below it is still rounded');
    assert.ok(edges.rightChild.style.includes('border-radius-topright: 18px;'));
    const writes=[edges.left.styleWrites,edges.right.styleWrites];
    setPanelPrefs(e,{cornerRadius:6});
    assert.deepEqual([edges.left.styleWrites,edges.right.styleWrites],writes,'a radius change does not touch the zones');
    assert.ok(edges.leftChild.style.includes('border-radius-topleft: 6px;'));

    // A theme that paints the zone still gets the rounded contour, and loses it cleanly.
    leftPaints=true;e.ext._syncAllPanels(true);
    assert.ok(edges.left.style.includes('border-radius-topleft: 6px;'));
    leftPaints=false;e.ext._syncAllPanels(true);
    assert.equal(edges.left.style,'padding: 2px;','a zone that stops painting gets its native CSS back');
    e.ext.disable();
    assert.equal(edges.leftChild.style,'color: red;');assert.equal(e.errors.length,0);
});

test('desktop applets reveal adaptive panel background and restore their theme styles',()=>{
    const e=environment();const zone=new Actor(),showDesktop=new Actor(),cornerBar=new Actor({styleClass:'applet-cornerbar-box'}),line=new Actor({styleClass:'applet-cornerbar'}),otherApplet=new Actor();
    showDesktop.style='background-color: #777; border-color: #555;';
    showDesktop._applet={_uuid:'show-desktop@cinnamon.org'};
    cornerBar.style='padding: 4px;';cornerBar._applet={_uuid:'cornerbar@cinnamon.org'};
    line.style='background-color: #303036; border: 1px solid #303036;';cornerBar.children=[line];
    otherApplet.style='background-color: #123;';otherApplet._applet={_uuid:'calendar@cinnamon.org'};
    zone.children=[otherApplet,showDesktop,cornerBar];e.panel._rightBox=zone;e.actor.children=[zone];
    const initialState=e.ext._panelStateManager.capture(e.panel),engine=e.ext._styleEngine;
    // Only tracked edge CSS is ours; later untracked appends belong to other extensions.
    engine._styleEdgeActor(initialState,cornerBar,'right',14);
    assert.equal(initialState.edgeActorStyles.get(cornerBar),'padding: 4px;');
    assert.ok(cornerBar.style.includes('border-radius-topright: 14px;'),'exercise a real prior edge override');
    engine._styleEdgeActor(initialState,line,'right',14);
    assert.ok(!line.style.includes('border-radius-topright: 14px;'),'the native strip is excluded from edge styling');
    e.ext.enable();e.ext._syncAllPanels(false);
    assert.ok(!cornerBar.style.includes('border-radius-topright: 14px;'),'applet ownership removes tracked stale edge CSS');
    assert.ok(showDesktop.style.includes('background-color: rgba(255, 255, 255, 0.000);'));
    assert.ok(showDesktop.style.includes('background-image: none;'));
    assert.ok(cornerBar.style.includes('background-color: transparent;'));
    assert.ok(line.style.includes('background-color: rgba(255, 255, 255, 0.750);'));
    assert.ok(line.style.includes('border-color: transparent;'));
    assert.equal(otherApplet.style,'background-color: #123;');
    const writes=[showDesktop.styleWrites,cornerBar.styleWrites,line.styleWrites];e.ext._syncAllPanels(false);
    assert.deepEqual([showDesktop.styleWrites,cornerBar.styleWrites,line.styleWrites],writes,'unchanged applet styles must not be rewritten');
    e.ext.settings.setExternalValue('selected-panel-id','1');
    e.ext.settings.setExternalValue('desktop-applet-opacity',40);
    const edited=JSON.parse(e.ext.panelProfilesJson);
    edited.profiles['1'].values.desktopAppletOpacity=40;
    const opacityWrites=line.styleWrites;
    e.ext.settings.setExternalValue('panel-profiles-json',JSON.stringify(edited));
    e.flush();
    assert.ok(line.style.includes('background-color: rgba(255, 255, 255, 0.400);'),'authoritative profile must preview immediately on its selected panel');
    assert.equal(line.styleWrites,opacityWrites+1,'opacity changes must not flash through an intermediate edge style');
    const owned=[cornerBar.style,line.style];
    engine._styleEdgeActor(state(e),cornerBar,'right',14);engine._styleEdgeActor(state(e),line,'right',14);
    assert.deepEqual([cornerBar.style,line.style],owned,'the current edge writer cannot append overrides to owned applets');
    const foreignRadius='\nborder-radius-topright: 14px;';
    cornerBar.style+=foreignRadius;line.style+=foreignRadius;
    const hoverWrites=line.styleWrites;
    cornerBar.hover=true;cornerBar.emit('notify::hover');
    assert.ok(cornerBar.style.includes('background-color: transparent;'));
    assert.ok(cornerBar.style.includes('border-radius-topright: 14px;'),'external inline CSS must survive hover');
    assert.ok(line.style.includes('background-color: rgba(255, 255, 255, 1.000);'));
    assert.equal(line.styleWrites,hoverWrites+1,'hover must update the bar in one style write');
    setPanelPrefs(e,{desktopAppletColor:'rgb(36,31,49)'},'1',true);
    assert.ok(line.style.includes('background-color: rgba(94, 81, 128, 1.000);'),'dark custom colors keep their hue while gaining visible hover luminance');
    setPanelPrefs(e,{desktopAppletColor:'rgb(255,255,255)'},'1',true);
    assert.ok(line.style.includes('border-radius-topright: 14px;'),'external inline CSS must survive resync');
    e.ext._syncAllPanels(true);
    assert.ok(line.style.includes('background-color: rgba(255, 255, 255, 1.000);'),'a settled sync must preserve hover while the pointer remains inside');
    cornerBar.hover=false;e.ext._syncAllPanels(true);
    assert.ok(line.style.includes('background-color: rgba(255, 255, 255, 0.400);'),'sync must recover a missed hover notification');
    cornerBar.hover=true;e.ext._syncAllPanels(true);
    assert.ok(line.style.includes('background-color: rgba(255, 255, 255, 1.000);'),'sync must recover a missed hover entry');
    cornerBar.hover=false;cornerBar.emit('notify::hover');
    assert.ok(line.style.includes('background-color: rgba(255, 255, 255, 0.400);'));
    const direct=JSON.parse(e.ext.panelProfilesJson);
    setPanelPrefs(e,{desktopAppletHoverEnabled:true,desktopAppletHoverColor:'rgb(10,20,30)',desktopAppletHoverOpacity:63});
    cornerBar.hover=true;cornerBar.emit('notify::hover');
    assert.ok(line.style.includes('rgba(10, 20, 30, 0.630)'),'desktop hover settings must apply independently');
    e.ext._syncAllPanels(true);
    assert.ok(line.style.includes('rgba(10, 20, 30, 0.630)'),'desktop hover must survive settled updates');
    cornerBar.hover=false;cornerBar.emit('notify::hover');
    direct.profiles['1'].values.desktopAppletOpacity=41;
    e.ext._onProfilesChanged(JSON.stringify(direct));
    assert.ok(line.style.includes('background-color: rgba(255, 255, 255, 0.410);'),'profile callback payload must apply without waiting for a later settings read');
    e.ext.disable();
    assert.equal(showDesktop.style,'background-color: #777; border-color: #555;');
    assert.equal(cornerBar.style,'padding: 4px;'+foreignRadius);
    assert.equal(line.style,'background-color: #303036; border: 1px solid #303036;'+foreignRadius);
    assert.equal(otherApplet.style,'background-color: #123;');
});
test('partial editor loads cannot overwrite unrelated persisted panel values',()=>{
    const e=environment();e.ext.enable();
    e.ext.settings.setExternalValue('selected-panel-id','1');
    const profile=panelProfile(e);
    profile.values.widthPercent=100;profile.values.windowIndicatorLength=100;
    e.ext._savePanelProfiles(e.ext._profilesDoc);
    e.ext.widthPercent=72;e.ext.windowIndicatorLength=70;e.ext.desktopAppletOpacity=40;
    e.ext._onLegacyPanelSettingChanged();
    assert.equal(panelProfile(e).values.widthPercent,100);
    assert.equal(panelProfile(e).values.windowIndicatorLength,100);
    assert.equal(panelProfile(e).values.desktopAppletOpacity,75);
    e.ext.disable();
});
test('2.5.2 new full switch opt-in, independent and old schema keys retained',()=>{
    const e=environment();e.ext.enable();assert.equal(e.ext.adaptiveFullPanelEnabled,false);
    assert.equal(schema['adaptive-full-panel-enabled'].default,false);
    assert.equal(schema['adaptive-full-panel-enabled'].dependency,undefined);
    assert.equal(schema['adaptive-attach-enabled'].default,false);
    assert.equal(state(e).adaptivePanelMode,'custom');
    assert.equal(state(e).fullPanelMode,false);e.ext.disable();
});
test('panel gradient follows panel edge, direction, reversal and shared opacity',()=>{
    const e=environment();e.ext.enable();
    const line=(name)=>{const m=e.actor.style.match(new RegExp(name+': ([^;]+);'));return m&&m[1];};
    assert.equal(line('background-gradient-direction'),null,'gradients stay off by default');
    assert.equal(line('background-gradient-start'),line('background-gradient-end'),'default keeps the flat background');
    setPanelPrefs(e,{useCustomColor:true,customColor:'rgb(10,20,30)',normalOpacity:50,adaptiveEnabled:false,gradientEnabled:true,gradientColor:'rgb(200,100,0)'});
    const bg='rgba(10, 20, 30, 0.500)',other='rgba(200, 100, 0, 0.500)';
    const cases=[[1,'thickness','vertical',other,bg],[0,'thickness','vertical',bg,other],[2,'thickness','horizontal',bg,other],[3,'thickness','horizontal',other,bg],
        [1,'thickness-reversed','vertical',bg,other],[1,'length','horizontal',bg,other],[1,'length-reversed','horizontal',other,bg],[2,'length','vertical',bg,other],[3,'length-reversed','vertical',other,bg]];
    for(const [position,direction,axis,start,end] of cases){
        e.panel.panelPosition=position;setPanelPrefs(e,{gradientDirection:direction});
        assert.equal(line('background-gradient-direction'),axis,`${position}/${direction} axis`);
        assert.equal(line('background-gradient-start'),start,`${position}/${direction} start`);
        assert.equal(line('background-gradient-end'),end,`${position}/${direction} end`);
    }
    e.panel.panelPosition=1;setPanelPrefs(e,{gradientDirection:'thickness',gradientColor:'rgb(10,20,30)'});
    assert.equal(line('background-gradient-direction'),null,'identical colors keep a flat background');
    setPanelPrefs(e,{gradientColor:'not a color'});
    assert.equal(line('background-gradient-start'),'rgba(0, 0, 0, 0.500)','invalid colors fall back to black');
    setPanelPrefs(e,{gradientEnabled:false});
    assert.equal(line('background-gradient-direction'),null);assert.equal(line('background-gradient-start'),bg);
    e.ext.disable();assert.ok(!e.actor.style.includes('background-gradient-direction'),'disable restores native CSS');
});
test('panel border uses St CSS on all or inner sides with its own opacity',()=>{
    const e=environment();e.ext.enable();
    assert.ok(!/(^|\n)border(-top|-bottom|-left|-right)?:/.test(e.actor.style),'borders stay off by default');
    setPanelPrefs(e,{normalOpacity:40,adaptiveEnabled:false,borderEnabled:true,borderColor:'rgb(1,2,3)',borderOpacity:50,borderWidth:2});
    assert.ok(e.actor.style.includes('border: 2px solid rgba(1, 2, 3, 0.500);'),'all sides by default');
    for(const [position,side] of [[1,'top'],[0,'bottom'],[2,'right'],[3,'left']]){
        e.panel.panelPosition=position;setPanelPrefs(e,{borderSides:'inner'});
        assert.ok(e.actor.style.includes('border: 0px solid rgba(1, 2, 3, 0.500);'),`${position} clears other sides`);
        assert.ok(e.actor.style.includes(`border-${side}: 2px solid rgba(1, 2, 3, 0.500);`),`${position} inner side is ${side}`);
    }
    e.panel.panelPosition=1;setPanelPrefs(e,{borderSides:'all',borderWidth:9,borderOpacity:300,borderColor:'nope'});
    assert.ok(e.actor.style.includes('border: 4px solid rgba(255, 255, 255, 1.000);'),'values are clamped and colors fall back');
    setPanelPrefs(e,{borderEnabled:false});
    assert.ok(!/(^|\n)border(-top|-bottom|-left|-right)?:/.test(e.actor.style));
    setPanelPrefs(e,{borderEnabled:true});e.ext.disable();
    assert.ok(!e.actor.style.includes('solid rgba'),'disable restores native CSS');
});
test('edge-only preserves customized width, side gap, corners and shadow',()=>{
    const e=environment();customPanel(e);e.workspace.windows=[maxWindow()];e.ext._syncAllPanels(false);
    assert.equal(state(e).adaptivePanelMode,'edge-only');assert.equal(state(e).fullPanelMode,false);
    assert.equal(e.actor.width,900);assert.equal(e.actor.x,1002);assert.equal(e.actor.y,1040);
    assert.ok(e.actor.style.includes('border-radius: 14px;'));
    assert.ok(e.actor.style.includes('box-shadow: 0 3px 16px'));
    assert.equal(state(e).reservationPixels,40);e.ext.disable();
});
test('full mode works with edge-only OFF and removes all geometry gaps',()=>{
    const e=environment();customPanel(e);setPanelPrefs(e,{adaptiveAttachEnabled:false},'1',false);setPanelPrefs(e,{adaptiveFullPanelEnabled:true},'1',false);
    const w=maxWindow();w.frame.height=1040;e.workspace.windows=[w];e.ext._syncAllPanels(false);
    assertFull(e);assert.equal(state(e).reservationPixels,40);assert.equal(helper(e).length,1);
    assert.equal(state(e).diagnostics.opacity,95);assert.equal(e.ext.edgeMargin,6);
    assert.equal(e.ext.widthPixels,900);assert.equal(e.ext.cornerRadius,14);e.ext.disable();
});
test('full mode has priority; switching it off restores edge-only then floating',()=>{
    const e=environment();customPanel(e);setPanelPrefs(e,{adaptiveFullPanelEnabled:true},'1',false);e.workspace.windows=[maxWindow()];
    e.ext._syncAllPanels(false);assertFull(e);
    setPanelPrefs(e,{adaptiveFullPanelEnabled:false},'1',false);e.ext._syncAllPanels(true);
    assert.equal(state(e).adaptivePanelMode,'edge-only');assert.equal(e.actor.y,1040);assert.equal(e.actor.width,900);
    assert.ok(e.actor.style.includes('border-radius: 14px;'));
    setPanelPrefs(e,{adaptiveAttachEnabled:false},'1',false);e.ext._syncAllPanels(true);
    assert.equal(state(e).adaptivePanelMode,'custom');assert.equal(e.actor.y,1034);
    e.ext.disable();
});
test('both adaptive geometry switches OFF never override custom style',()=>{
    const e=environment();customPanel(e);setPanelPrefs(e,{adaptiveAttachEnabled:false},'1',false);e.workspace.windows=[maxWindow()];
    e.ext._syncAllPanels(false);assert.equal(e.actor.width,900);assert.equal(e.actor.y,1034);
    assert.equal(state(e).adaptivePanelMode,'custom');assert.ok(e.actor.style.includes('border-radius: 14px;'));
    e.workspace.windows[0].fullscreen=true;e.ext._syncAllPanels(false);assert.equal(e.actor.y,1034);e.ext.disable();
});
test('full mode needs neither floating nor width switch; restore native theme after',()=>{
    const e=environment();const original='border-radius: 9px; box-shadow: 0 1px 3px black;';e.actor.style=original;
    e.ext.enable();setPanelPrefs(e,{adaptiveFullPanelEnabled:true},'1',false);e.workspace.windows=[maxWindow()];e.ext._syncAllPanels(false);
    assertFull(e);assert.equal(state(e).reservationPixels,40);
    e.workspace.windows=[];e.ext._syncAllPanels(false);assert.equal(state(e).fullPanelMode,false);
    assert.equal(helper(e).length,0);assert.ok(!e.actor.style.includes('border-radius: 0px;'));
    assert.ok(e.actor.style.includes(original));e.ext.disable();assert.equal(e.actor.style,original);
});
test('preference edits made during full mode are restored on exit, not lost',()=>{
    const e=environment();customPanel(e);setPanelPrefs(e,{adaptiveFullPanelEnabled:true},'1',false);e.workspace.windows=[maxWindow()];
    e.ext._syncAllPanels(false);assertFull(e);
    setPanelPrefs(e,{widthPixels:640,alignment:'left',sideMargin:11,edgeMargin:9,cornerRadius:8,styleShadowEnabled:false},'1',false);
    e.ext._syncAllPanels(true);assertFull(e);
    e.workspace.windows[0].minimized=true;e.ext._syncAllPanels(false);
    assert.equal(e.actor.width,640);assert.equal(e.actor.x,11);assert.equal(e.actor.y,1031);
    assert.equal(state(e).reservationPixels,49);assert.ok(e.actor.style.includes('border-radius: 8px;'));
    e.ext.disable();
});
test('repeated full/floating transitions create no accumulated struts or CSS writes',()=>{
    const e=environment();customPanel(e);setPanelPrefs(e,{adaptiveFullPanelEnabled:true},'1',false);const w=maxWindow();e.workspace.windows=[w];
    for(let i=0;i<40;i++) {w.minimized=!!(i%2);e.ext._syncAllPanels(false);assert.equal(helper(e).length,1);
        assert.equal(state(e).reservationPixels,w.minimized?46:40);}
    const n=e.actor.styleWrites, changes=e.chrome.changes;
    for(let i=0;i<15;i++)e.ext._syncAllPanels(false);
    assert.equal(e.actor.styleWrites,n);assert.equal(e.chrome.changes,changes);
    e.ext.disable();assert.equal(helper(e).length,0);assert.equal(e.sources.size,0);
});
test('full mode ignores minimized/other-workspace/other-monitor windows but survives shell-hidden paint state',()=>{
    const e=environment();customPanel(e);setPanelPrefs(e,{adaptiveAttachEnabled:false},'1',false);setPanelPrefs(e,{adaptiveFullPanelEnabled:true},'1',false);
    const w=maxWindow();e.workspace.windows=[w];
    for(const [prop,val] of [['minimized',true],['monitor',1],['workspace',1]]) {
        const before=w[prop];w[prop]=val;e.ext._syncAllPanels(false);assert.equal(state(e).fullPanelMode,false,prop);w[prop]=before;
    }
    // Overview implementations may hide/unmap the real window without changing
    // its logical maximized state on the active workspace. Geometry policy must
    // not collapse from full -> custom merely because it is not being painted.
    w.showing=false;e.ext._syncAllPanels(false);assertFull(e);w.showing=true;
    e.workspace.showingDesktop=true;e.ext._syncAllPanels(false);assert.equal(state(e).fullPanelMode,false);
    e.workspace.showingDesktop=false;e.ext._syncAllPanels(false);assertFull(e);e.ext.disable();
});
test('full mode persists while any eligible maximized window remains',()=>{
    const e=environment();customPanel(e);setPanelPrefs(e,{adaptiveFullPanelEnabled:true},'1',false);const a=maxWindow(),b=maxWindow();
    e.workspace.windows=[a,b];e.ext._syncAllPanels(false);assertFull(e);
    a.minimized=true;e.ext._syncAllPanels(false);assertFull(e);
    b.maximized_vertically=false;b.maximized_horizontally=false;e.ext._syncAllPanels(false);
    assert.equal(state(e).fullPanelMode,false);assert.equal(e.actor.y,1034);e.ext.disable();
});
test('focused normal windows preserve maximized background adaptation on the same desktop',()=>{
    for(const edge of [0,1,2,3])for(const mode of ['false','true','intel'])for(const adaptation of ['full','edge-only','disabled']){
        const e=environment(),background=maxWindow();e.panel.panelPosition=edge;e.settings.values['panels-autohide']=[`1:${mode}`];
        e.workspace.windows=[background];e.setFocusWindow(background);e.ext.enable();
        setPanelPrefs(e,{customWidthEnabled:true,widthMode:'fixed',widthPixels:420,edgeOffsetEnabled:true,edgeMargin:12,
            adaptiveFullPanelEnabled:adaptation==='full',adaptiveAttachEnabled:adaptation==='edge-only'});
        const geometry=()=>({x:e.actor.x,y:e.actor.y,width:e.actor.width,height:e.actor.height});
        const reservations=()=>JSON.stringify(e.chrome._trackedActors.filter(d=>d.affectsStruts).map(d=>[d.actor.x,d.actor.y,d.actor.width,d.actor.height]));
        const adapted=geometry(),reserved=reservations(),saved=JSON.stringify(e.ext._profilesDoc);
        const assertAdapted=()=>{assert.equal(state(e).fullPanelMode,adaptation==='full');assert.equal(state(e).attachedToEdge,adaptation!=='disabled');assert.deepEqual(geometry(),adapted);assert.equal(reservations(),reserved);};
        for(const type of [0,1,2,3]){
            const normal=new Window({type});e.workspace.windows.push(normal);e.globalObj.display.emit('window-created',normal);
            e.setFocusWindow(normal);e.globalObj.display.emit('notify::focus-window');e.flush();
            assertAdapted();
            e.setFocusWindow(background);e.globalObj.display.emit('notify::focus-window');e.flush();assertAdapted();
            e.setFocusWindow(normal);e.globalObj.display.emit('notify::focus-window');e.flush();assertAdapted();
            e.workspace.windows=e.workspace.windows.filter(w=>w!==normal);normal.emit('unmanaging');e.setFocusWindow(background);e.flush();assertAdapted();
        }
        const normal=new Window();e.workspace.windows.push(normal);e.globalObj.display.emit('window-created',normal);
        e.setFocusWindow(normal);e.globalObj.display.emit('notify::focus-window');e.flush();assertAdapted();
        const assertFloating=()=>{assert.equal(state(e).fullPanelMode,false);assert.equal(state(e).attachedToEdge,false);};
        background.minimized=true;background.emit('notify::minimized');e.flush();assertFloating();
        background.minimized=false;background.emit('notify::minimized');e.flush();assertAdapted();
        background.workspace=1;background.emit('workspace-changed');e.flush();assertFloating();
        background.workspace=0;background.emit('workspace-changed');e.flush();assertAdapted();
        background.monitor=1;background.emit('monitor-changed');e.flush();assertFloating();
        background.monitor=0;background.emit('monitor-changed');e.flush();assertAdapted();
        e.workspace.showingDesktop=true;e.globalObj.workspace_manager.emit('showing-desktop-changed');e.flush();assertFloating();
        e.workspace.showingDesktop=false;e.globalObj.workspace_manager.emit('showing-desktop-changed');e.flush();assertAdapted();
        background.emit('unmanaging');e.flush();assertFloating();
        assert.equal(JSON.stringify(e.ext._profilesDoc),saved,'window focus and lifecycle never change saved adaptation choices');
        e.ext.disable();assert.equal(e.sources.size,0);assert.equal(e.errors.length,0);
    }
});
test('two foreground windows and installer dialogs preserve maximized background policy',()=>{
    for(const adaptation of ['full','edge-only'])for(const nativeWorkspace of [false,true]){
        const e=environment(),background=maxWindow(),front=[new Window(),new Window()];
        if(nativeWorkspace)delete e.workspace.get_showing_desktop;
        e.workspace.windows=[background];e.ext.enable();
        setPanelPrefs(e,{customWidthEnabled:true,widthMode:'fixed',widthPixels:420,edgeOffsetEnabled:true,edgeMargin:12,
            adaptiveFullPanelEnabled:adaptation==='full',adaptiveAttachEnabled:adaptation==='edge-only'});
        const geometry=()=>({x:e.actor.x,y:e.actor.y,width:e.actor.width,height:e.actor.height});
        const adapted=geometry(),saved=JSON.stringify(e.ext._profilesDoc);
        const assertAdapted=()=>{
            assert.equal(state(e).fullPanelMode,adaptation==='full');assert.equal(state(e).attachedToEdge,true);
            assert.deepEqual(geometry(),adapted);assert.equal(state(e).reservationPixels,40);
        };
        for(const win of front){
            e.workspace.windows.push(win);e.globalObj.display.emit('window-created',win);
            e.setFocusWindow(win);e.globalObj.display.emit('notify::focus-window');e.flush();assertAdapted();
        }
        for(const type of [1,2]){
            const dialog=new Window({type});e.workspace.windows.push(dialog);e.globalObj.display.emit('window-created',dialog);
            for(const win of [dialog,...front,dialog]){
                e.setFocusWindow(win);e.globalObj.display.emit('notify::focus-window');e.globalObj.display.emit('restacked');e.flush();assertAdapted();
            }
            e.workspace.windows=e.workspace.windows.filter(w=>w!==dialog);dialog.emit('unmanaging');
            e.globalObj.window_manager.emit('destroy');e.setFocusWindow(front[1]);e.flush();assertAdapted();
        }
        background.showing=false;e.globalObj.display.emit('notify::focus-window');e.flush();assertAdapted();
        background.showing=true;background.minimized=true;background.emit('notify::minimized');e.flush();
        assert.equal(state(e).attachedToEdge,false);assert.equal(state(e).fullPanelMode,false);
        background.minimized=false;background.emit('notify::minimized');e.flush();assertAdapted();
        for(const win of front){
            e.workspace.windows=e.workspace.windows.filter(w=>w!==win);win.emit('unmanaging');e.globalObj.window_manager.emit('destroy');e.flush();assertAdapted();
        }
        assert.equal(JSON.stringify(e.ext._profilesDoc),saved);
        e.ext.disable();assert.equal(e.sources.size,0);assert.equal(e.ext._signalRegistry.connectionCount,0);assert.equal(e.errors.length,0);
    }
});
test('normal touching or partially maximized window does not trigger full mode',()=>{
    const e=environment();customPanel(e);setPanelPrefs(e,{adaptiveFullPanelEnabled:true},'1',false);
    const w=new Window({frame:{x:0,y:0,width:1920,height:1080}});e.workspace.windows=[w];
    e.ext._syncAllPanels(false);assert.equal(state(e).fullPanelMode,false);
    assert.equal(state(e).diagnostics.touchingWindow,true);
    w.maximized_vertically=true;e.ext._syncAllPanels(false);assert.equal(state(e).fullPanelMode,false);e.ext.disable();
});
test('top panel uses full width and returns to its saved top gap',()=>{
    const e=environment();e.panel.panelPosition=0;e.actor.y=0;customPanel(e);
    setPanelPrefs(e,{adaptiveFullPanelEnabled:true},'1',false);e.workspace.windows=[maxWindow()];e.ext._syncAllPanels(false);
    assertFull(e);assert.equal(e.actor.y,0);assert.equal(state(e).reservationPixels,40);
    e.workspace.windows=[];e.ext._syncAllPanels(false);assert.equal(e.actor.y,6);assert.equal(e.actor.width,900);
    e.ext.disable();
});
test('full width uses its own monitor including negative origins and UI scale',()=>{
    const e=environment();e.panel.monitorIndex=1;e.globalObj.ui_scale=2;
    e.globalObj.display.get_monitor_geometry=i=>i===1?{x:-2560,y:-200,width:2560,height:1440}:{x:0,y:0,width:1920,height:1080};
    customPanel(e);const w=maxWindow();w.monitor=1;e.workspace.windows=[w];setPanelPrefs(e,{adaptiveFullPanelEnabled:true},'1',false);
    e.ext._syncAllPanels(false);assertFull(e);assert.equal(e.actor.x,-2560);assert.equal(e.actor.width,2560);
    assert.equal(e.actor.y,1160);e.workspace.windows=[];e.ext._syncAllPanels(false);
    assert.equal(e.actor.width,1800);assert.equal(e.actor.y,1148);assert.equal(e.ext.edgeMargin,6);e.ext.disable();
});
test('native auto-hide is not overridden by full mode or its exit',()=>{
    const e=environment();e.settings.values['panels-autohide']=['1:intel'];customPanel(e);
    setPanelPrefs(e,{adaptiveFullPanelEnabled:true},'1',false);e.workspace.windows=[maxWindow()];e.panel._hidden=true;e.actor.y=1079;
    e.ext._syncAllPanels(false);assert.equal(state(e).fullPanelMode,true);assert.equal(e.actor.y,1079);
    assert.equal(helper(e).length,0);assert.equal(e.actor.opacity,255);
    e.workspace.windows=[];e.ext._syncAllPanels(false);assert.equal(e.actor.y,1079);
    e.panel._hidden=false;e.ext._syncAllPanels(false);assert.equal(e.actor.y,1034);e.ext.disable();
});
test('fullscreen visibility stays Cinnamon-owned while adaptive geometry/opacity and overlap remain independent',()=>{
    const e=environment();customPanel(e);setPanelPrefs(e,{adaptiveFullPanelEnabled:true},'1',false);
    setPanelPrefs(e,{overlapControlEnabled:true},'1',false);setPanelPrefs(e,{allowWindowOverlap:true},'1',false);
    const w=new Window({fullscreen:true});e.workspace.windows=[w];e.ext._syncAllPanels(false);
    assertFull(e);assert.equal(helper(e).length,0);assert.equal(state(e).lastReservationMode,'overlap');
    assert.equal(state(e).diagnostics.opacity,95,'fullscreen may still drive adaptive background opacity');
    assert.equal(e.actor.opacity,255,'Adaptive Panel must not hide/show the panel actor; Cinnamon chrome owns fullscreen visibility');
    e.workspace.windows=[];e.ext._syncAllPanels(false);assert.equal(e.actor.opacity,255);e.ext.disable();
});
test('edge child radii and native corner actors restore without accumulating CSS',()=>{
    const e=environment();const parts=addEdgeActors(e);customPanel(e);setPanelPrefs(e,{adaptiveFullPanelEnabled:true},'1',false);
    const w=maxWindow();e.workspace.windows=[w];
    for(let i=0;i<10;i++) {
        w.minimized=false;e.ext._syncAllPanels(false);assert.equal(parts.corner.opacity,0);
        assert.ok(parts.rightChild.style.includes('border-radius-topright: 0px;'));
        assert.ok(!parts.rightChild.style.includes('14px'));
        w.minimized=true;e.ext._syncAllPanels(false);
        assert.ok(parts.leftChild.style.includes('border-radius-topleft: 14px;'));
    }
    e.ext.disable();assert.equal(parts.corner.opacity,197);
    assert.equal(parts.left.style,'padding: 2px;');assert.equal(parts.rightChild.style,'color: blue;');
});
test('disabling only full option restores native corners when custom rounding is off',()=>{
    const e=environment();const parts=addEdgeActors(e);e.ext.enable();setPanelPrefs(e,{adaptiveFullPanelEnabled:true},'1',false);
    e.workspace.windows=[maxWindow()];e.ext._syncAllPanels(false);assert.equal(parts.corner.opacity,0);
    setPanelPrefs(e,{adaptiveFullPanelEnabled:false},'1',false);e.ext._syncAllPanels(true);assert.equal(parts.corner.opacity,197);
    assert.equal(parts.rightChild.style,'color: blue;');assert.equal(state(e).edgeActorStyles.size,0);e.ext.disable();
});
test('full mode survives panel reconstruction and forgets destroyed child actors',()=>{
    const e=environment();const parts=addEdgeActors(e);customPanel(e);setPanelPrefs(e,{adaptiveFullPanelEnabled:true},'1',false);
    e.workspace.windows=[maxWindow()];e.ext._syncAllPanels(false);parts.rightChild.destroy();parts.right.children=[];
    e.ext._syncAllPanels(false);assert.equal(state(e).edgeActorStyles.has(parts.rightChild),false);
    const old=e.actor;old.destroy();e.layout.removeChrome(old);e.panel.actor=new Actor();
    e.actor=e.panel.actor;e.panel._leftBox=null;e.panel._rightBox=null;e.panel._rightCorner=null;
    e.chrome._trackedActors.push({actor:e.actor,affectsStruts:true});
    e.ext._syncAllPanels(false);assertFull(e);assert.equal(helper(e).length,1);assert.equal(e.errors.length,0);
    e.ext.disable();assert.equal(helper(e).length,0);
});
test('style callback resetting native geometry is reconciled before strut publication',()=>{
    const e=environment();const nativeSet=e.actor.set_style.bind(e.actor);
    e.actor.set_style=s=>{nativeSet(s);e.panel._moveResizePanel();};
    customPanel(e);setPanelPrefs(e,{adaptiveFullPanelEnabled:true},'1',false);e.workspace.windows=[maxWindow()];e.ext._syncAllPanels(false);
    assertFull(e);e.workspace.windows=[];e.ext._syncAllPanels(false);
    assert.equal(e.actor.width,900);assert.equal(e.actor.y,1034);assert.equal(state(e).reservationPixels,46);
    assert.equal(state(e).diagnostics.geometry.y,e.actor.y);e.ext.disable();
});
test('full mode leaves saved height, opacity switches and global settings untouched',()=>{
    const e=environment();customPanel(e);setPanelPrefs(e,{adaptiveEnabled:false},'1',false);setPanelPrefs(e,{adaptiveFullPanelEnabled:true},'1',false);
    const snapshot=JSON.stringify(e.settings.values);e.workspace.windows=[maxWindow()];e.ext._syncAllPanels(false);
    assertFull(e);assert.equal(state(e).diagnostics.opacity,75);assert.equal(e.actor.height,40);
    assert.equal(JSON.stringify(e.settings.values),snapshot);e.workspace.windows=[];e.ext._syncAllPanels(false);
    assert.equal(JSON.stringify(e.settings.values),snapshot);e.ext.disable();
});
test('independent panel profiles react only to maximized windows on their own monitor',()=>{
    const e=environment();const panel2=addPanel(e,{id:2,monitor:1,position:0});e.setPanels([e.panel,panel2]);
    e.ext.enable();e.ext._ensurePanelProfiles(false);
    setPanelEnabled(e,'1',true,false);setPanelEnabled(e,'2',true,false);
    setPanelPrefs(e,{customWidthEnabled:true,widthMode:'fixed',widthPixels:900,alignment:'right',sideMargin:18,edgeOffsetEnabled:true,edgeMargin:6,roundedCornersEnabled:true,cornerRadius:14,styleShadowEnabled:true,adaptiveFullPanelEnabled:true},'1',false);
    setPanelPrefs(e,{customWidthEnabled:true,widthMode:'percent',widthPercent:40,alignment:'center',sideMargin:4,edgeOffsetEnabled:true,edgeMargin:10,roundedCornersEnabled:true,cornerRadius:8,normalOpacity:55,windowOpacity:80,adaptiveFullPanelEnabled:true},'2',false);
    let w=maxWindow(0);e.workspace.windows=[w];e.ext._syncAllPanels(false);
    assert.equal(state(e,'1').fullPanelMode,true);assert.equal(e.panel.actor.width,1920);assert.equal(e.panel.actor.x,0);
    assert.equal(state(e,'2').fullPanelMode,false);assert.equal(panel2.actor.width,768);assert.equal(panel2.actor.x,2496);assert.equal(panel2.actor.y,10);
    assert.ok(panel2.actor.style.includes('border-radius: 8px;'));
    w.monitor=1;w.frame={x:1920,y:0,width:1920,height:1034};e.ext._syncAllPanels(false);
    assert.equal(state(e,'1').fullPanelMode,false);assert.equal(e.panel.actor.width,900);
    assert.equal(state(e,'2').fullPanelMode,true);assert.equal(panel2.actor.width,1920);assert.equal(panel2.actor.x,1920);assert.equal(panel2.actor.y,0);
    e.ext.disable();assert.equal(helper(e).length,0);
});

test('two panels on the same monitor keep independent geometry and maximize behavior',()=>{
    const e=environment();const top=addPanel(e,{id:2,monitor:0,position:0});e.setPanels([e.panel,top]);
    e.ext.enable();e.ext._ensurePanelProfiles(false);setPanelEnabled(e,'2',true,false);
    setPanelPrefs(e,{customWidthEnabled:true,widthMode:'fixed',widthPixels:820,alignment:'center',edgeOffsetEnabled:true,edgeMargin:6,roundedCornersEnabled:true,cornerRadius:12,adaptiveFullPanelEnabled:true},'1',false);
    setPanelPrefs(e,{normalOpacity:50,windowOpacity:75,customWidthEnabled:true,widthMode:'percent',widthPercent:32,alignment:'center',edgeOffsetEnabled:true,edgeMargin:9,roundedCornersEnabled:true,cornerRadius:9,adaptiveAttachEnabled:false,adaptiveFullPanelEnabled:false},'2',false);
    e.workspace.windows=[maxWindow(0)];e.ext._syncAllPanels(false);
    assert.equal(state(e,'1').fullPanelMode,true);assert.equal(e.panel.actor.width,1920);assert.equal(e.panel.actor.y,1040);
    assert.equal(state(e,'2').fullPanelMode,false);assert.equal(state(e,'2').attachedToEdge,false);assert.equal(top.actor.width,614);assert.equal(top.actor.x,653);assert.equal(top.actor.y,9);
    assert.ok(top.actor.style.includes('border-radius: 9px;'));
    e.workspace.windows=[];e.ext._syncAllPanels(false);assert.equal(e.panel.actor.width,820);assert.equal(e.panel.actor.y,1034);assert.equal(top.actor.y,9);
    e.ext.disable();
});

test('newly discovered panels start native and disabled after migration',()=>{
    const e=environment();e.ext.enable();assert.equal(panelProfile(e,'1').enabled,true);
    const p2=addPanel(e,{id:2,monitor:1,position:0});e.setPanels([e.panel,p2]);e.ext._ensurePanelProfiles(false);e.ext._syncAllPanels(true);
    assert.ok(panelProfile(e,'2'));assert.equal(panelProfile(e,'2').enabled,false);assert.equal(state(e,'2'),undefined);
    assert.equal(p2.actor.style,'');assert.equal(p2.actor.width,1920);e.ext.disable();
});

test('disabling one profile restores only that panel and leaves the other managed',()=>{
    const e=environment();const p2=addPanel(e,{id:2,monitor:1,position:0});e.setPanels([e.panel,p2]);e.ext.enable();e.ext._ensurePanelProfiles(false);
    setPanelEnabled(e,'2',true,false);setPanelPrefs(e,{customWidthEnabled:true,widthMode:'fixed',widthPixels:700,alignment:'center',edgeOffsetEnabled:true,edgeMargin:7,roundedCornersEnabled:true,cornerRadius:10},'2',false);
    setPanelPrefs(e,{customWidthEnabled:true,widthMode:'fixed',widthPixels:900,edgeOffsetEnabled:true,edgeMargin:6},'1',false);e.ext._syncAllPanels(true);
    assert.ok(state(e,'1'));assert.ok(state(e,'2'));assert.equal(p2.actor.width,700);
    setPanelEnabled(e,'2',false);
    assert.ok(state(e,'1'));assert.equal(state(e,'2'),undefined);assert.equal(p2.actor.style,'');assert.equal(p2.actor.width,1920);assert.equal(p2.actor.y,0);
    e.ext.disable();
});

test('removed panel keeps its saved profile and can return with the same settings',()=>{
    const e=environment();let p2=addPanel(e,{id:2,monitor:1,position:0});e.setPanels([e.panel,p2]);e.ext.enable();e.ext._ensurePanelProfiles(false);
    setPanelEnabled(e,'2',true,false);setPanelPrefs(e,{normalOpacity:52,customWidthEnabled:true,widthMode:'fixed',widthPixels:620,roundedCornersEnabled:true,cornerRadius:9},'2');
    assert.equal(p2.actor.width,620);e.setPanels([e.panel]);e.ext._syncAllPanels(true);
    assert.equal(state(e,'2'),undefined);assert.equal(panelProfile(e,'2').values.widthPixels,620);assert.equal(panelProfile(e,'2').enabled,true);
    p2=addPanel(e,{id:2,monitor:1,position:0});e.setPanels([e.panel,p2]);e.ext._ensurePanelProfiles(false);e.ext._syncAllPanels(true);
    assert.equal(p2.actor.width,620);assert.equal(panelProfile(e,'2').values.normalOpacity,52);e.ext.disable();
});

test('legacy target all migrates legacy values to every existing panel exactly once',()=>{
    const e=environment();const p2=addPanel(e,{id:2,monitor:1,position:0});e.setPanels([e.panel,p2]);
    e.ext.targetMode='all';e.ext.normalOpacity=61;e.ext.windowOpacity=91;e.ext.customWidthEnabled=true;e.ext.widthMode='fixed';e.ext.widthPixels=777;
    e.ext.panelProfilesJson='';e.ext._profilesDoc=e.load('panelProfiles').emptyDocument();e.ext.enable();
    for(const id of ['1','2']){assert.equal(panelProfile(e,id).enabled,true);assert.equal(panelProfile(e,id).values.normalOpacity,61);assert.equal(panelProfile(e,id).values.widthPixels,777);}
    const p3=addPanel(e,{id:3,monitor:1,position:1});e.setPanels([e.panel,p2,p3]);e.ext._ensurePanelProfiles(false);
    assert.equal(panelProfile(e,'3').enabled,false);assert.equal(panelProfile(e,'3').values.normalOpacity,75);e.ext.disable();
});


test('2.7.1 disabling floating reconciles stale top-panel position even when native size is unchanged',()=>{
    const e=environment();const top=addPanel(e,{id:2,monitor:0,position:0});e.setPanels([e.panel,top]);
    e.ext.enable();e.ext._ensurePanelProfiles(false);setPanelEnabled(e,'2',true,false);
    setPanelPrefs(e,{edgeOffsetEnabled:true,edgeMargin:8,customWidthEnabled:false},'2',false);e.ext._syncAllPanels(true);
    assert.equal(top.actor.y,8);assert.equal(top.actor.width,1920);
    // Cinnamon 6.6 _moveResizePanel() does not rewrite x/y when width/height
    // are already native. The extension must explicitly reconcile the edge.
    setPanelPrefs(e,{edgeOffsetEnabled:false},'2',false);e.ext._syncAllPanels(true);
    assert.equal(top.actor.y,0);assert.equal(top.actor.x,0);assert.equal(top.actor.width,1920);
    assert.equal(state(e,'2').geometryApplied,false);e.ext.disable();
});

test('2.7.1 native profile repairs stale geometry even after geometryApplied state was lost',()=>{
    const e=environment();const top=addPanel(e,{id:2,monitor:0,position:0});e.setPanels([e.panel,top]);
    e.ext.enable();e.ext._ensurePanelProfiles(false);setPanelEnabled(e,'2',true,false);
    setPanelPrefs(e,{edgeOffsetEnabled:false,customWidthEnabled:false},'2',false);e.ext._syncAllPanels(true);
    top.actor.set_position(37,8);top.actor.set_size(1600,40);state(e,'2').geometryApplied=false;
    e.ext._syncAllPanels(false);
    assert.equal(top.actor.x,0);assert.equal(top.actor.y,0);assert.equal(top.actor.width,1920);assert.equal(top.actor.height,40);
    e.ext.disable();
});

test('2.7.1 restoring one panel to native does not disturb another floating panel on the same monitor',()=>{
    const e=environment();const top=addPanel(e,{id:2,monitor:0,position:0});e.setPanels([e.panel,top]);
    e.ext.enable();e.ext._ensurePanelProfiles(false);setPanelEnabled(e,'2',true,false);
    setPanelPrefs(e,{edgeOffsetEnabled:true,edgeMargin:6,customWidthEnabled:false},'1',false);
    setPanelPrefs(e,{edgeOffsetEnabled:true,edgeMargin:8,customWidthEnabled:false},'2',false);e.ext._syncAllPanels(true);
    assert.equal(e.panel.actor.y,1034);assert.equal(top.actor.y,8);
    setPanelPrefs(e,{edgeOffsetEnabled:false},'2',false);e.ext._syncAllPanels(true);
    assert.equal(top.actor.y,0);assert.equal(e.panel.actor.y,1034);
    e.ext.disable();
});


test('2.7.3 profile changes explicitly request panel relayout instead of depending on shadow CSS',()=>{
    const e=environment();e.ext.enable();
    const beforeLayout=e.actor.relayoutRequests,beforeRedraw=e.actor.redrawRequests;
    setPanelPrefs(e,{customWidthEnabled:true,widthMode:'fixed',widthPixels:780,edgeOffsetEnabled:true,edgeMargin:11},'1',false);
    // Simulate the runtime profile callback used by the real settings bridge.
    e.ext.panelProfilesJson=e.load('panelProfiles').serializeDocument(e.ext._profilesDoc);
    e.ext._onProfilesChanged();
    assert.equal(e.actor.width,780);assert.equal(e.actor.y,1029);
    assert.ok(e.actor.relayoutRequests>beforeLayout,'geometry/profile change must queue relayout');
    assert.ok(e.actor.redrawRequests>beforeRedraw,'geometry/profile change must queue redraw');
    e.ext.disable();
});

test('2.8 has no recurring synchronization poll after enable',()=>{
    const e=environment();e.ext.enable();
    const timeoutIds=[...e.sources.entries()].filter(([,source])=>!source.idle).map(([id])=>id);
    assert.deepEqual(timeoutIds,[e.ext._diagnosticsWriter.pendingSourceId],'enable may only install the one-shot diagnostic flush timeout');
    assert.equal(e.ext._windowTracker.watchedCount,0);
    assert.ok(e.ext._panelRuntimeObserver.watchedPanelActors.size>=1);
    e.ext.disable();
});

test('2.8 window position signal updates adaptive opacity without polling',()=>{
    const e=environment();const w=new Window({frame:{x:100,y:100,width:800,height:600}});
    e.workspace.windows=[w];e.ext.enable();e.ext._syncAllPanels(true);
    assert.ok(e.ext._windowTracker.hasWindow(w));
    assert.ok(e.actor.style.includes('0.750'));
    w.frame={x:100,y:500,width:800,height:540};
    w.emit('position-changed');e.flush();
    assert.ok(e.actor.style.includes('0.950'),'moving a window to the panel must update opacity by signal');
    e.ext.disable();
});

test('2.8 settled profile pass is coalesced and reapplies after Cinnamon allocation settles',()=>{
    const e=environment();e.ext.enable();
    const doc=JSON.parse(e.ext.panelProfilesJson);doc.profiles['1'].values.normalOpacity=31;
    e.ext.settings.setExternalValue('panel-profiles-json',JSON.stringify(doc));const first=e.ext._nativeInteractionCoordinator.profileSettleSourceId;assert.ok(first>0);
    doc.profiles['1'].values.normalOpacity=32;e.ext.settings.setExternalValue('panel-profiles-json',JSON.stringify(doc));
    assert.ok(e.ext._nativeInteractionCoordinator.profileSettleSourceId>0);assert.notEqual(e.ext._nativeInteractionCoordinator.profileSettleSourceId,first);
    // Run the one-shot settled timeout once; there is no recurring poll source.
    const scheduled=e.ext._nativeInteractionCoordinator.profileSettleSourceId;const source=e.sources.get(scheduled);assert.ok(source);
    e.sources.delete(scheduled);assert.equal(source.fn(),false);assert.equal(e.ext._nativeInteractionCoordinator.profileSettleSourceId,0);
    e.ext.disable();
});

test('2.8.1 workspace switch coalesces transient events until animation completes',()=>{
    const e=environment();e.ext.enable();
    let syncs=0;const original=e.ext._syncAllPanels;
    e.ext._syncAllPanels=function(force){syncs++;return original.call(this,force);};

    e.globalObj.window_manager.emit('switch-workspace',0,1);
    assert.equal(e.ext._nativeInteractionCoordinator.snapshot().workspaceSwitching,true);
    assert.equal(JSON.parse(e.ext._buildDiagnosticsJson()).updateMode.pendingWorkspaceUpdate,true);

    // These are typical transient signals emitted while Cinnamon animates the
    // old and new workspaces. None may repaint/reposition the panel mid-flight.
    e.globalObj.display.emit('workareas-changed');
    e.globalObj.display.emit('restacked');
    e.actor.emit('allocation-changed');
    e.globalObj.display.emit('notify::focus-window');
    e.flush();
    assert.equal(syncs,0);
    assert.equal(e.ext._updateScheduler.pendingIdleUpdate,false);

    e.workspace.index=1;
    e.globalObj.workspace_manager.emit('active-workspace-changed');
    assert.equal(e.ext._nativeInteractionCoordinator.workspaceSettleSourceId,0,'active workspace must not schedule while animation is active');

    e.globalObj.window_manager.emit('switch-workspace-complete',0,1);
    assert.equal(e.ext._nativeInteractionCoordinator.snapshot().workspaceSwitching,false);
    assert.ok(e.ext._nativeInteractionCoordinator.workspaceSettleSourceId>0);

    // Even signals arriving in the compositor settle window are coalesced.
    e.globalObj.display.emit('workareas-changed');
    e.globalObj.display.emit('restacked');
    e.flush();
    assert.equal(syncs,0);

    const scheduled=e.ext._nativeInteractionCoordinator.workspaceSettleSourceId;
    const source=e.sources.get(scheduled);assert.ok(source);assert.equal(source.idle,false);
    e.sources.delete(scheduled);assert.equal(source.fn(),false);
    assert.equal(syncs,1,'exactly one panel evaluation after workspace transition');
    assert.equal(e.ext._nativeInteractionCoordinator.workspaceSettleSourceId,0);
    assert.equal(JSON.parse(e.ext._buildDiagnosticsJson()).updateMode.pendingWorkspaceUpdate,false);
    e.ext.disable();
});

test('2.8.1 direct active-workspace change still gets one deferred event-driven update',()=>{
    const e=environment();e.ext.enable();
    let syncs=0;const original=e.ext._syncAllPanels;
    e.ext._syncAllPanels=function(force){syncs++;return original.call(this,force);};
    e.workspace.index=1;
    e.globalObj.workspace_manager.emit('active-workspace-changed');
    assert.equal(syncs,0);
    assert.ok(e.ext._nativeInteractionCoordinator.workspaceSettleSourceId>0);
    const scheduled=e.ext._nativeInteractionCoordinator.workspaceSettleSourceId;
    const source=e.sources.get(scheduled);assert.ok(source);e.sources.delete(scheduled);
    assert.equal(source.fn(),false);assert.equal(syncs,1);
    e.ext.disable();
});


test('2.13.1 reentrant workspace completion cannot leave scheduler permanently blocked',()=>{
    const e=environment();
    // Cinnamon can complete synchronously while Overview/Expo owns a modal grab.
    // Register that compositor-like handler before enabling Adaptive Panel so
    // complete is observed before our outer switch-workspace handler.
    e.globalObj.window_manager.connect('switch-workspace',()=>e.globalObj.window_manager.emit('switch-workspace-complete'));
    e.ext.enable();
    e.globalObj.window_manager.emit('switch-workspace',0,1);
    assert.equal(e.ext._nativeInteractionCoordinator.snapshot().workspaceSwitching,false);
    assert.equal(e.ext._nativeInteractionCoordinator.snapshot().workspaceCompletionLatched,false);
    assert.equal(e.ext._nativeInteractionCoordinator.workspaceCompletionLatchSourceId,0);
    assert.ok(e.ext._nativeInteractionCoordinator.workspaceSettleSourceId>0,'reentrant completion must still schedule one settled pass');
    const scheduled=e.ext._nativeInteractionCoordinator.workspaceSettleSourceId;const source=e.sources.get(scheduled);assert.ok(source);e.sources.delete(scheduled);
    assert.equal(source.fn(),false);
    assert.equal(JSON.parse(e.ext._buildDiagnosticsJson()).updateMode.pendingWorkspaceUpdate,false);
    e.ext.disable();assert.equal(e.sources.size,0);
});

test('2.13.1 native Overview exit restores floating custom alignment after Cinnamon chrome settles',()=>{
    const e=environment();e.ext.enable();
    setPanelPrefs(e,{customWidthEnabled:true,widthMode:'percent',widthPercent:60,alignment:'right',sideMargin:12,edgeOffsetEnabled:true,edgeMargin:8,adaptiveFullPanelEnabled:false},'1',false);
    e.ext._syncAllPanels(true);
    assert.equal(e.actor.x,756);assert.equal(e.actor.y,1032);assert.equal(e.actor.width,1152);

    e.main.overview.emit('showing');
    assert.equal(e.ext._nativeInteractionCoordinator.snapshot().shellTransitionSources.includes('overview'),true);
    // Model Cinnamon restoring native allocation while Overview owns policy.
    // The cached OUTER rectangle is repaired after allocation; only policy
    // recomputation stays deferred until the shell transition ends.
    e.actor.set_size(1920,40);e.actor.set_position(0,1040);e.actor.emit('allocation-changed');
    e.globalObj.display.emit('workareas-changed');settleGeometry(e);e.flush();
    assert.equal(e.actor.x,756);assert.equal(e.actor.y,1032);assert.equal(e.actor.width,1152);
    assert.equal(e.ext._panelOwnership.authority,'cinnamon');

    e.main.overview.emit('hidden');
    assert.equal(e.ext._nativeInteractionCoordinator.snapshot().shellTransitionSources.length,0);
    assert.ok(e.ext._nativeInteractionCoordinator.shellSettleSourceId>0);
    const scheduled=e.ext._nativeInteractionCoordinator.shellSettleSourceId;const source=e.sources.get(scheduled);assert.ok(source);e.sources.delete(scheduled);
    assert.equal(source.fn(),false);
    assert.equal(e.actor.x,756);assert.equal(e.actor.y,1032);assert.equal(e.actor.width,1152);
    assert.equal(JSON.parse(e.ext._buildDiagnosticsJson()).updateMode.pendingShellUpdate,false);
    e.ext.disable();assert.equal(e.sources.size,0);
});

test('2.13.14 Overview repairs direct Clutter property mutations even without allocation-changed',()=>{
    const e=environment();e.ext.enable();
    setPanelPrefs(e,{customHeightEnabled:true,panelHeight:56,customWidthEnabled:true,widthMode:'fixed',widthPixels:900,alignment:'center',sideMargin:12,edgeOffsetEnabled:true,edgeMargin:8,adaptiveFullPanelEnabled:false},'1',false);
    e.ext._syncAllPanels(true);
    assert.deepEqual({x:e.actor.x,y:e.actor.y,width:e.actor.width,height:e.actor.height},{x:510,y:1016,width:900,height:56});

    e.main.overview.emit('showing');
    assert.equal(e.ext._panelOwnership.authority,'cinnamon');
    // Cinnamon/Clutter may update actor properties during Overview without a
    // matching allocation-changed emission. Each detailed notify must reach the
    // cached outer-geometry repair path while shell ownership is active.
    e.actor.set_size(1920,40);e.actor.set_position(0,1040);
    e.actor.emit('notify::x');e.actor.emit('notify::y');e.actor.emit('notify::width');e.actor.emit('notify::height');settleGeometry(e);
    assert.deepEqual({x:e.actor.x,y:e.actor.y,width:e.actor.width,height:e.actor.height},{x:510,y:1016,width:900,height:56});
    assert.ok(e.ext._metrics.ownershipBoundaryRepairs>=1);

    e.main.overview.emit('hidden');
    const scheduled=e.ext._nativeInteractionCoordinator.shellSettleSourceId;const source=e.sources.get(scheduled);assert.ok(source);e.sources.delete(scheduled);
    assert.equal(source.fn(),false);e.flush();
    assert.deepEqual({x:e.actor.x,y:e.actor.y,width:e.actor.width,height:e.actor.height},{x:510,y:1016,width:900,height:56});
    e.ext.disable();
});

test('2.13.15 custom Overview paint hiding does not collapse adaptive full mode',()=>{
    const e=environment();e.ext.enable();
    setPanelPrefs(e,{customHeightEnabled:true,panelHeight:56,customWidthEnabled:true,widthMode:'percent',widthPercent:72,alignment:'center',sideMargin:12,edgeOffsetEnabled:true,edgeMargin:8,adaptiveFullPanelEnabled:true},'1',false);
    const w=maxWindow();e.workspace.windows=[w];e.ext._syncAllPanels(true);
    assertFull(e);assert.equal(e.actor.height,56);assert.equal(e.actor.y,1024);

    // A third-party Overview can stop painting the source window without using
    // Main.overview's stock lifecycle. The MetaWindow is still maximized on the
    // active workspace, so the configured full-panel policy remains sovereign.
    w.showing=false;e.ext._syncAllPanels(false);
    assertFull(e);assert.equal(e.actor.height,56);assert.equal(e.actor.y,1024);
    w.showing=true;e.ext.disable();
});

test('2.13.15 external panel snap repairs after allocation without stock Overview ownership',()=>{
    const e=environment();e.ext.enable();
    setPanelPrefs(e,{customHeightEnabled:true,panelHeight:56,customWidthEnabled:true,widthMode:'fixed',widthPixels:900,alignment:'center',sideMargin:12,edgeOffsetEnabled:true,edgeMargin:8,adaptiveFullPanelEnabled:false},'1',false);
    e.ext._syncAllPanels(true);
    assert.deepEqual({x:e.actor.x,y:e.actor.y,width:e.actor.width,height:e.actor.height},{x:510,y:1016,width:900,height:56});
    assert.equal(e.ext._panelOwnership.authority,'adaptive');

    // Model an Overview/shell extension restoring the native panel rectangle
    // without emitting Main.overview.showing. The first actual actor mutation
    // notification must schedule the cached outer rectangle repair after allocation.
    e.actor.set_size(1920,40);e.actor.set_position(0,1040);
    e.actor.emit('notify::x');settleGeometry(e);
    assert.deepEqual({x:e.actor.x,y:e.actor.y,width:e.actor.width,height:e.actor.height},{x:510,y:1016,width:900,height:56});
    assert.equal(e.ext._panelOwnership.authority,'adaptive');
    e.ext.disable();
});

test('2.13.1 adaptive full-to-floating transition repairs a late native snap with one-shot settle',()=>{
    const e=environment();e.ext.enable();
    setPanelPrefs(e,{customWidthEnabled:true,widthMode:'percent',widthPercent:100,alignment:'center',sideMargin:12,edgeOffsetEnabled:true,edgeMargin:8,adaptiveFullPanelEnabled:true},'1',false);
    const w=maxWindow(0);e.workspace.windows=[w];e.ext._windowTracker.watchExistingWindows();e.ext._syncAllPanels(true);
    assert.equal(e.actor.x,0);assert.equal(e.actor.y,1040);assert.equal(e.actor.width,1920);
    e.ext._panelRuntimeObserver.cancelGeometrySettles();

    w.maximized_horizontally=false;w.maximized_vertically=false;w.emit('size-changed');e.flush();
    assert.equal(e.actor.x,12);assert.equal(e.actor.y,1032);assert.equal(e.actor.width,1896);
    assert.ok(e.ext._panelRuntimeObserver.geometrySettleIds.has('1'));

    // A later work-area/layout pass used to win this race until another event.
    e.actor.set_size(1920,40);e.actor.set_position(0,1040);
    const scheduled=e.ext._panelRuntimeObserver.geometrySettleIds.get('1');const source=e.sources.get(scheduled);assert.ok(source);e.sources.delete(scheduled);
    assert.equal(source.fn(),false);e.flush();
    assert.equal(e.actor.x,12);assert.equal(e.actor.y,1032);assert.equal(e.actor.width,1896);
    assert.equal(e.ext._panelRuntimeObserver.geometrySettleIds.size,0);
    e.ext.disable();assert.equal(e.sources.size,0);
});

test('2.13.2 full-to-custom restores configured thickness, floating offset and alignment from profile truth',()=>{
    const e=environment();e.ext.enable();
    setPanelPrefs(e,{customHeightEnabled:true,panelHeight:58,customWidthEnabled:true,widthMode:'percent',widthPercent:72,alignment:'center',sideMargin:12,edgeOffsetEnabled:true,edgeMargin:8,adaptiveFullPanelEnabled:true},'1',false);
    e.ext._syncAllPanels(true);
    assert.equal(e.actor.width,1382);assert.equal(e.actor.height,58);assert.equal(e.actor.x,269);assert.equal(e.actor.y,1014);
    if(e.ext._nativeInteractionCoordinator.rebuildSourceId){const scheduled=e.ext._nativeInteractionCoordinator.rebuildSourceId;const source=e.sources.get(scheduled);assert.ok(source);e.sources.delete(scheduled);assert.equal(source.fn(),false);}

    const w=maxWindow(0);e.workspace.windows=[w];e.ext._windowTracker.watchExistingWindows();e.ext._syncAllPanels(true);
    assert.equal(e.actor.width,1920);assert.equal(e.actor.height,58);assert.equal(e.actor.x,0);assert.equal(e.actor.y,1022);
    e.ext._panelRuntimeObserver.cancelGeometrySettles();

    w.maximized_horizontally=false;w.maximized_vertically=false;w.emit('size-changed');e.flush();
    assert.equal(e.actor.width,1382);assert.equal(e.actor.height,58);assert.equal(e.actor.x,269);assert.equal(e.actor.y,1014);

    // Reproduce a stale native cross-axis allocation without changing the
    // saved panels-height value. Geometry must recover all four coordinates.
    e.actor.set_size(1382,40);e.actor.set_position(0,1040);e.actor.emit('allocation-changed');settleGeometry(e);e.flush();
    assert.equal(e.actor.width,1382);assert.equal(e.actor.height,58);assert.equal(e.actor.x,269);assert.equal(e.actor.y,1014);
    e.ext.disable();
});

test('2.13.4 transient Cinnamon actor allocation never becomes desired geometry input',()=>{
    const e=environment();e.ext.enable();
    setPanelPrefs(e,{customHeightEnabled:false,customWidthEnabled:true,widthMode:'percent',widthPercent:72,alignment:'center',sideMargin:12,edgeOffsetEnabled:true,edgeMargin:8},'1',false);
    e.ext._syncAllPanels(true);
    assert.deepEqual({x:e.actor.x,y:e.actor.y,width:e.actor.width,height:e.actor.height},{x:269,y:1032,width:1382,height:40});

    // A transient shell allocation corrupts every actor coordinate, including
    // thickness. Recalculation must use panels-height/profile truth, never these
    // observed values.
    e.actor.set_size(1382,17);e.actor.set_position(0,1063);e.actor.emit('allocation-changed');settleGeometry(e);e.flush();
    assert.deepEqual({x:e.actor.x,y:e.actor.y,width:e.actor.width,height:e.actor.height},{x:269,y:1032,width:1382,height:40});
    e.ext._syncAllPanels(false);
    assert.deepEqual({x:e.actor.x,y:e.actor.y,width:e.actor.width,height:e.actor.height},{x:269,y:1032,width:1382,height:40});
    e.ext.disable();
});

test('2.13.2 native style relayout retains idle geometry before allocation outside edit mode',()=>{
    const e=environment();e.ext.enable();
    setPanelPrefs(e,{customHeightEnabled:true,panelHeight:52,customWidthEnabled:true,widthMode:'fixed',widthPixels:900,alignment:'right',sideMargin:18,edgeOffsetEnabled:true,edgeMargin:8},'1',false);
    e.ext._syncAllPanels(true);
    assert.equal(e.actor.x,1002);assert.equal(e.actor.y,1020);assert.equal(e.actor.width,900);assert.equal(e.actor.height,52);
    const before=e.ext._metrics.fastGeometryRepairs;

    // Cinnamon connects style-changed to _moveResizePanel before the extension.
    // Native setters must retain the rectangle before the later observer/timer runs.
    e.actor.emit('style-changed');
    assert.deepEqual({x:e.actor.x,y:e.actor.y,width:e.actor.width,height:e.actor.height},{x:1002,y:1020,width:900,height:52});
    settleGeometry(e);
    assert.equal(e.actor.x,1002);assert.equal(e.actor.y,1020);assert.equal(e.actor.width,900);assert.equal(e.actor.height,52);
    assert.equal(e.ext._metrics.fastGeometryRepairs,before,'no deferred correction is needed for already guarded native writes');
    e.ext.disable();
});

test('2.13.10 panel edit is non-reactive: DND owns actor churn until one exit reconciliation',()=>{
    const e=environment();e.ext.enable();
    const zones=addEdgeActors(e);const center=new Actor({width:120,height:40});
    e.panel._centerBox=center;e.actor.children=[zones.left,center,zones.right];
    for(const zone of [zones.left,center,zones.right])zone._delegate={handleDragOver(){},acceptDrop(){return true;}};
    const menu=new Actor({width:36,height:40}), network=new Actor({width:36,height:40});
    menu._applet={_draggable:{inhibit:false},instance_id:1,_uuid:'menu@cinnamon.org'};
    network._applet={_draggable:{inhibit:false},instance_id:2,_uuid:'network@cinnamon.org'};
    zones.left.children=[menu];zones.right.children=[network];

    setPanelPrefs(e,{customWidthEnabled:true,widthMode:'fixed',widthPixels:860,alignment:'center',edgeOffsetEnabled:true,edgeMargin:8,roundedCornersEnabled:true,cornerRadius:18,styleShadowEnabled:true},'1',false);
    e.ext._syncAllPanels(true);
    const expected={x:e.actor.x,y:e.actor.y,width:e.actor.width,height:e.actor.height};
    assert.deepEqual(expected,{x:530,y:1032,width:860,height:40});
    const styleBefore=e.actor.style;

    e.settings.set_boolean('panel-edit-mode',true);
    assert.equal(e.ext._nativeInteractionCoordinator.panelEditModeActive,true);assert.equal(e.ext._panelOwnership.authority,'cinnamon');
    assert.deepEqual({x:e.actor.x,y:e.actor.y,width:e.actor.width,height:e.actor.height},expected,'entering edit mode must not mutate outer geometry');
    assert.equal(e.actor.style,styleBefore,'entering edit mode must not mutate style');

    const writes=e.ext._metrics.geometryWrites;
    const relayouts=e.actor.relayoutRequests;
    for(let i=0;i<12;i++){
        zones.left.emit('allocation-changed');center.emit('allocation-changed');zones.right.emit('allocation-changed');
        e.actor.emit('allocation-changed');e.actor.emit('style-changed');
        e.actor.emit('button-press-event',{get_button:()=>1});
    }
    e.flush();
    assert.equal(e.ext._metrics.geometryWrites,writes,'left-button/DND churn must never write geometry');
    assert.equal(e.actor.relayoutRequests,relayouts,'left-button/DND churn must never queue another relayout');

    // Cinnamon is free to own a temporary rectangle while the gesture is alive.
    e.imports.ui.dnd.isDragging=()=>true;
    e.actor.set_size(1920,40);e.actor.set_position(0,1040);
    e.actor.emit('allocation-changed');e.actor.emit('style-changed');e.actor.emit('button-press-event',{get_button:()=>1});e.flush();
    assert.equal(e.ext._metrics.geometryWrites,writes,'temporary native edit geometry is not repaired mid-drag');
    assert.deepEqual({x:e.actor.x,y:e.actor.y,width:e.actor.width,height:e.actor.height},{x:0,y:1040,width:1920,height:40});

    const dnd=JSON.parse(e.ext._buildDiagnosticsJson());
    assert.equal(dnd.panelEditDnd[0].globalEditMode,true);assert.equal(dnd.panelEditDnd[0].nativePanelEditMode,true);
    assert.equal(dnd.panelEditDnd[0].zones.start.delegateSupportsDrop,true);
    assert.equal(dnd.panelEditDnd[0].zones.start.draggableEnabled,1);
    assert.equal(dnd.panelEditDnd[0].zones.end.draggableEnabled,1);

    e.imports.ui.dnd.isDragging=()=>false;
    e.settings.set_boolean('panel-edit-mode',false);e.flush();
    assert.equal(e.ext._panelOwnership.authority,'adaptive');
    assert.deepEqual({x:e.actor.x,y:e.actor.y,width:e.actor.width,height:e.actor.height},expected,'exit performs one authoritative reconciliation');
    e.ext.disable();assert.equal(e.sources.size,0);
});

test('2.13.10 panel edit does not invent a separate adaptive geometry policy',()=>{
    const e=environment();e.ext.enable();
    setPanelPrefs(e,{customWidthEnabled:true,widthMode:'percent',widthPercent:72,alignment:'center',edgeOffsetEnabled:true,edgeMargin:8,roundedCornersEnabled:true,cornerRadius:18,styleShadowEnabled:true,adaptiveFullPanelEnabled:true},'1',false);
    e.workspace.windows=[maxWindow()];e.ext._syncAllPanels(true);
    assert.equal(state(e).adaptivePanelMode,'full');assert.equal(e.actor.width,1920);assert.ok(e.actor.style.includes('border-radius: 0px'));

    const writes=e.ext._metrics.geometryWrites;
    e.settings.set_boolean('panel-edit-mode',true);
    assert.equal(state(e).adaptivePanelMode,'full');assert.equal(e.actor.width,1920);
    assert.equal(e.ext._metrics.geometryWrites,writes,'entering edit mode must not rewrite geometry just to create a preview policy');

    e.settings.set_boolean('panel-edit-mode',false);e.flush();
    assert.equal(state(e).adaptivePanelMode,'full');assert.equal(e.actor.width,1920);
    e.ext.disable();
});

test('2.13.10 explicit profile changes preview live during edit without self-triggered height rebuilds',()=>{
    const e=environment();e.ext.enable();
    setPanelPrefs(e,{customHeightEnabled:true,panelHeight:54,customWidthEnabled:true,widthMode:'fixed',widthPixels:860,alignment:'center',edgeOffsetEnabled:true,edgeMargin:8,normalOpacity:70},'1',false);
    e.ext._syncAllPanels(true);
    assert.equal(e.ext._nativeInteractionCoordinator.rebuildSourceId,0,'Adaptive Panel height writes must not schedule its own rebuild');
    assert.equal(e.actor.width,860);assert.equal(e.actor.height,54);assert.equal(e.actor.x,530);assert.equal(e.actor.y,1018);

    e.settings.set_boolean('panel-edit-mode',true);
    assert.equal(e.ext._panelOwnership.authority,'cinnamon');
    const writes=e.ext._metrics.geometryWrites;
    setPanelPrefs(e,{panelHeight:60,widthPixels:1000,normalOpacity:82},'1',false);e.ext._onProfilesChanged();
    assert.equal(e.actor.width,1000);assert.equal(e.actor.height,60);assert.equal(e.actor.x,460);assert.equal(e.actor.y,1012);
    assert.ok(e.ext._metrics.geometryWrites>writes);
    assert.ok(e.actor.style.includes('0.82'));
    assert.equal(e.ext._nativeInteractionCoordinator.rebuildSourceId,0,'explicit custom height preview must not create a delayed rebuild');
    assert.equal(e.ext._nativeInteractionCoordinator.deferredRebuildReason,null);

    // Live edit preview is the only pass: no generic settled timer is armed.
    assert.equal(e.ext._nativeInteractionCoordinator.profileSettleSourceId,0,'panel-edit preview must not arm a redundant settled profile pass');
    const writesAfterPreview=e.ext._metrics.geometryWrites;e.flush();
    assert.equal(e.ext._metrics.geometryWrites,writesAfterPreview,'no second settled preview may race an edit gesture');

    e.settings.set_boolean('panel-edit-mode',false);e.flush();
    assert.equal(e.ext._panelOwnership.authority,'adaptive');
    assert.equal(e.actor.width,1000);assert.equal(e.actor.height,60);assert.equal(e.actor.x,460);assert.equal(e.actor.y,1012);
    e.ext.disable();
});

test('2.13.10 nested native ownership releases only after the last Cinnamon interaction ends',()=>{
    const e=environment();e.ext.enable();floating(e);
    e.main.overview.emit('showing');
    e.settings.set_boolean('panel-edit-mode',true);
    assert.equal(e.ext._panelOwnership.authority,'cinnamon');
    assert.equal(Array.from(e.ext._panelOwnership.nativeReasons).join('|'),'panel-edit|shell:overview');

    e.settings.set_boolean('panel-edit-mode',false);
    assert.equal(e.ext._panelOwnership.authority,'cinnamon','Overview still owns the panel after edit mode ends');
    assert.ok(e.ext._panelOwnership.nativeReasons.includes('shell:overview'));

    e.main.overview.emit('hidden');
    const shellSettle=e.ext._nativeInteractionCoordinator.shellSettleSourceId;const shellSource=e.sources.get(shellSettle);assert.ok(shellSource);e.sources.delete(shellSettle);assert.equal(shellSource.fn(),false);e.flush();
    assert.equal(e.ext._panelOwnership.authority,'adaptive');
    assert.equal(Array.from(e.ext._panelOwnership.nativeReasons).length,0);
    e.ext.disable();
});

test('2.13.10 delayed native rebuild never mutates helpers while Cinnamon owns panel edit mode',()=>{
    const e=environment();e.ext.enable();floating(e);
    const existing=helper(e).length;
    e.settings.set_boolean('panel-edit-mode',true);
    e.ext._nativeInteractionCoordinator.scheduleRebuild('theme-set',50);
    assert.equal(e.ext._nativeInteractionCoordinator.rebuildSourceId,0,'rebuild timer must not run under native ownership');
    assert.equal(e.ext._nativeInteractionCoordinator.deferredRebuildReason,'theme-set');
    assert.equal(helper(e).length,existing,'strut/helper state must stay untouched during edit/DND');

    e.settings.set_boolean('panel-edit-mode',false);
    assert.ok(e.ext._nativeInteractionCoordinator.rebuildSourceId>0,'one rebuild is scheduled immediately after Adaptive Panel regains ownership');
    const rebuild=e.ext._nativeInteractionCoordinator.rebuildSourceId;const rebuildSource=e.sources.get(rebuild);assert.ok(rebuildSource);e.sources.delete(rebuild);assert.equal(rebuildSource.fn(),false);e.flush();
    assert.equal(e.ext._nativeInteractionCoordinator.deferredRebuildReason,null);
    assert.equal(e.ext._panelOwnership.authority,'adaptive');
    e.ext.disable();
});

test('2.13.10 height-only customization stays native-DND-safe during panel edit',()=>{
    const e=environment();e.ext.enable();
    setPanelPrefs(e,{customHeightEnabled:true,panelHeight:58,customWidthEnabled:false,edgeOffsetEnabled:false},'1');
    assert.equal(e.ext._nativeInteractionCoordinator.rebuildSourceId,0);
    assert.deepEqual({x:e.actor.x,y:e.actor.y,width:e.actor.width,height:e.actor.height},{x:0,y:1022,width:1920,height:58});
    assert.equal(state(e).geometryApplied,true,'custom height participates in authoritative geometry');

    e.settings.set_boolean('panel-edit-mode',true);
    const writes=e.ext._metrics.geometryWrites;
    for(let i=0;i<8;i++){
        e.actor.emit('allocation-changed');e.actor.emit('style-changed');e.actor.emit('button-press-event',{get_button:()=>1});
    }
    e.flush();
    assert.equal(e.ext._metrics.geometryWrites,writes,'height customization must not fight native DND events');
    assert.equal(e.actor.height,58);assert.equal(e.actor.y,1022);

    e.settings.set_boolean('panel-edit-mode',false);e.flush();
    assert.equal(e.actor.height,58);assert.equal(e.actor.y,1022);
    e.ext.disable();
});

test('2.13.11 right-click edit context repairs synchronously while left-button DND stays passive',()=>{
    const e=environment();
    // Native allocation/property writes can bypass the intercepted set_size/set_position methods.
    e.actor.connect('button-press-event', (_actor,event) => {
        if (event.get_button()===3)
            Object.assign(e.actor,{x:0,y:1040,width:1920,height:40});
    });
    e.ext.enable();e.flush();
    setPanelPrefs(e,{customWidthEnabled:true,widthMode:'fixed',widthPixels:900,alignment:'right',sideMargin:18,edgeOffsetEnabled:true,edgeMargin:8});
    const expected={x:1002,y:1032,width:900,height:40};
    assert.deepEqual({x:e.actor.x,y:e.actor.y,width:e.actor.width,height:e.actor.height},expected);
    e.settings.set_boolean('panel-edit-mode',true);
    const before=e.ext._metrics.geometryWrites;
    // The mock native handler is registered before the extension, exactly like
    // Cinnamon's panel actor: right click toggles the context menu and emits a
    // style change whose native handler restores full monitor geometry first.
    e.actor.emit('button-press-event',{get_button:()=>3});
    assert.equal(e.panel._context_menu.isOpen,true);
    assert.deepEqual({x:e.actor.x,y:e.actor.y,width:e.actor.width,height:e.actor.height},expected,
        'context-menu native relayout must be repaired before the button signal returns');
    assert.ok(e.ext._metrics.geometryWrites>before,'synchronous boundary repair should record one real geometry write');
    const afterRight=e.ext._metrics.geometryWrites;
    e.flush();
    assert.equal(e.ext._metrics.geometryWrites,afterRight,'right-click repair must not rely on a delayed timer');
    assert.equal(e.ext._panelEditContextSyncId,undefined,'removed delayed context workaround must stay removed');
    const dnd=e.ext._buildDiagnosticsJson();
    assert.equal(JSON.parse(dnd).panelEditDnd[0].contextMenuOpen,true);

    // Left-button DND remains completely passive even if Cinnamon transiently
    // owns a different rectangle during the gesture.
    e.imports.ui.dnd.isDragging=()=>true;
    e.panel._moveResizePanel();
    const native={x:e.actor.x,y:e.actor.y,width:e.actor.width,height:e.actor.height};
    const beforeLeft=e.ext._metrics.geometryWrites;
    e.actor.emit('button-press-event',{get_button:()=>1});e.flush();
    assert.deepEqual({x:e.actor.x,y:e.actor.y,width:e.actor.width,height:e.actor.height},native);
    assert.equal(e.ext._metrics.geometryWrites,beforeLeft,'left-button edit/DND must never trigger geometry repair');

    e.imports.ui.dnd.isDragging=()=>false;
    e.settings.set_boolean('panel-edit-mode',false);e.flush();
    assert.deepEqual({x:e.actor.x,y:e.actor.y,width:e.actor.width,height:e.actor.height},expected);
    e.ext.disable();
});

test('2.9 discovers vertical panels as independent profiles',()=>{
    const e=environment();const left=addPanel(e,{id:2,monitor:0,position:2});const right=addPanel(e,{id:3,monitor:1,position:3});e.setPanels([e.panel,left,right]);
    e.ext.enable();e.ext._ensurePanelProfiles(false);
    assert.equal(panelProfile(e,'2').lastPosition,'left');assert.equal(panelProfile(e,'3').lastPosition,'right');
    assert.equal(panelProfile(e,'2').enabled,false);assert.equal(panelProfile(e,'3').enabled,false);e.ext.disable();
});

test('2.9 left panel custom length, top alignment and floating gap use vertical axis',()=>{
    const e=environment();const left=addPanel(e,{id:2,monitor:0,position:2});e.setPanels([e.panel,left]);e.ext.enable();e.ext._ensurePanelProfiles(false);setPanelEnabled(e,'2',true,false);
    setPanelPrefs(e,{customWidthEnabled:true,widthMode:'percent',widthPercent:50,alignment:'left',sideMargin:20,edgeOffsetEnabled:true,edgeMargin:10},'2');
    assert.equal(left.actor.x,10);assert.equal(left.actor.y,20);assert.equal(left.actor.width,40);assert.equal(left.actor.height,520);
    assert.equal(state(e,'2').reservationPixels,50);const h=helper(e).find(x=>x.actor.name==='adaptive-panel-strut-2').actor;assert.equal(h.x,0);assert.equal(h.y,0);assert.equal(h.width,50);assert.equal(h.height,1080);e.ext.disable();
});

test('2.9 right panel bottom alignment mirrors vertical geometry and shadow direction',()=>{
    const e=environment();const right=addPanel(e,{id:2,monitor:0,position:3});e.setPanels([e.panel,right]);e.ext.enable();e.ext._ensurePanelProfiles(false);setPanelEnabled(e,'2',true,false);
    setPanelPrefs(e,{customWidthEnabled:true,widthMode:'fixed',widthPixels:400,alignment:'right',sideMargin:30,edgeOffsetEnabled:true,edgeMargin:7,styleShadowEnabled:true},'2');
    assert.equal(right.actor.x,1873);assert.equal(right.actor.y,610);assert.equal(right.actor.width,40);assert.equal(right.actor.height,400);assert.ok(right.actor.style.includes('box-shadow: -3px 0 16px'));assert.equal(state(e,'2').reservationPixels,47);e.ext.disable();
});

test('2.9 vertical full mode expands length and attaches to edge without changing thickness',()=>{
    const e=environment();const left=addPanel(e,{id:2,monitor:0,position:2});e.setPanels([e.panel,left]);e.ext.enable();e.ext._ensurePanelProfiles(false);setPanelEnabled(e,'2',true,false);
    setPanelPrefs(e,{customWidthEnabled:true,widthMode:'fixed',widthPixels:600,alignment:'center',edgeOffsetEnabled:true,edgeMargin:8,roundedCornersEnabled:true,styleShadowEnabled:true,adaptiveFullPanelEnabled:true},'2',false);
    e.workspace.windows=[maxWindow(0)];e.ext._syncAllPanels(true);
    assert.equal(left.actor.x,0);assert.equal(left.actor.y,0);assert.equal(left.actor.width,40);assert.equal(left.actor.height,1040);assert.equal(state(e,'2').fullPanelMode,true);assert.equal(state(e,'2').reservationPixels,40);assert.ok(left.actor.style.includes('border-radius: 0px;'));assert.ok(left.actor.style.includes('box-shadow: none;'));e.ext.disable();
});

test('2.9 vertical edge-only mode removes only side gap and preserves custom length',()=>{
    const e=environment();const right=addPanel(e,{id:2,monitor:0,position:3});e.setPanels([e.panel,right]);e.ext.enable();e.ext._ensurePanelProfiles(false);setPanelEnabled(e,'2',true,false);
    setPanelPrefs(e,{customWidthEnabled:true,widthMode:'fixed',widthPixels:500,alignment:'center',edgeOffsetEnabled:true,edgeMargin:9,adaptiveAttachEnabled:true,adaptiveFullPanelEnabled:false},'2',false);
    e.workspace.windows=[maxWindow(0)];e.ext._syncAllPanels(true);
    assert.equal(right.actor.x,1880);assert.equal(right.actor.height,500);assert.equal(right.actor.y,270);assert.equal(state(e,'2').attachedToEdge,true);assert.equal(state(e,'2').fullPanelMode,false);assert.equal(state(e,'2').reservationPixels,40);e.ext.disable();
});

test('2.9 disabling vertical custom geometry restores native left/right rectangles',()=>{
    const e=environment();const left=addPanel(e,{id:2,monitor:0,position:2});e.setPanels([e.panel,left]);e.ext.enable();e.ext._ensurePanelProfiles(false);setPanelEnabled(e,'2',true,false);
    setPanelPrefs(e,{customWidthEnabled:true,widthMode:'fixed',widthPixels:500,edgeOffsetEnabled:true,edgeMargin:12},'2');assert.equal(left.actor.x,12);assert.equal(left.actor.height,500);
    setPanelPrefs(e,{customWidthEnabled:false,edgeOffsetEnabled:false},'2');assert.equal(left.actor.x,0);assert.equal(left.actor.y,0);assert.equal(left.actor.width,40);assert.equal(left.actor.height,1040);assert.equal(state(e,'2').geometryApplied,false);e.ext.disable();
});

test('2.9 vertical content mode measures preferred height of Cinnamon zones',()=>{
    const e=environment();const left=addPanel(e,{id:2,monitor:0,position:2});e.setPanels([e.panel,left]);const a=new Actor(),b=new Actor(),c=new Actor();a.get_preferred_height=()=>[70,80];b.get_preferred_height=()=>[100,120];c.get_preferred_height=()=>[50,60];left._leftBox=a;left._centerBox=b;left._rightBox=c;
    e.ext.enable();e.ext._ensurePanelProfiles(false);setPanelEnabled(e,'2',true,false);setPanelPrefs(e,{customWidthEnabled:true,widthMode:'content',contentPadding:10,alignment:'center',sideMargin:0},'2');
    assert.equal(left.actor.height,280);assert.equal(left.actor.y,380);e.ext.disable();
});

test('2.9 vertical rounded child zones use top and bottom corner pairs',()=>{
    const e=environment();const left=addPanel(e,{id:2,monitor:0,position:2});e.setPanels([e.panel,left]);const top=new Actor({height:100}),bottom=new Actor({height:100});const topChild=new Actor({height:30}),bottomChild=new Actor({height:30});top.children=[topChild];bottom.children=[bottomChild];left._leftBox=top;left._rightBox=bottom;left.actor.children=[top,bottom];
    e.ext.enable();e.ext._ensurePanelProfiles(false);setPanelEnabled(e,'2',true,false);setPanelPrefs(e,{roundedCornersEnabled:true,cornerRadius:13},'2');
    assert.ok(top.style.includes('border-radius-topleft: 13px;'));assert.ok(top.style.includes('border-radius-topright: 13px;'));assert.ok(!top.style.includes('bottomleft: 13px'));
    assert.ok(bottom.style.includes('border-radius-bottomleft: 13px;'));assert.ok(bottom.style.includes('border-radius-bottomright: 13px;'));e.ext.disable();
});

test('2.9.1 vertical floating offset survives Cinnamon allocation snap with native length and maximize actions off',()=>{
    const e=environment();const left=addPanel(e,{id:2,monitor:0,position:2});e.setPanels([e.panel,left]);e.ext.enable();e.ext._ensurePanelProfiles(false);setPanelEnabled(e,'2',true,false);
    setPanelPrefs(e,{customWidthEnabled:false,edgeOffsetEnabled:true,edgeMargin:8,adaptiveAttachEnabled:false,adaptiveFullPanelEnabled:false},'2');
    assert.equal(left.actor.x,8);assert.equal(left.actor.y,0);assert.equal(left.actor.height,1040);
    const w=maxWindow(0);e.workspace.windows=[w];e.ext._syncAllPanels(false);
    assert.equal(state(e,'2').adaptivePanelMode,'custom');assert.equal(state(e,'2').attachedToEdge,false);assert.equal(left.actor.x,8);
    // Cinnamon may perform its own native allocation after our maximize pass.
    // The actor signal must cause a new event-driven reconciliation.
    left.actor.set_position(0,0);left.actor.emit('allocation-changed');settleGeometry(e,'2');e.flush();
    assert.equal(left.actor.x,8,'floating gap must be reasserted after native allocation');
    w.maximized_horizontally=false;w.maximized_vertically=false;e.ext._syncAllPanels(false);
    assert.equal(left.actor.x,8,'restoring the window must keep the floating gap');
    e.ext.disable();
});

test('2.9.1 strut/workarea update cannot override floating offset when custom length is disabled',()=>{
    const e=environment();const right=addPanel(e,{id:2,monitor:0,position:3});e.setPanels([e.panel,right]);e.ext.enable();e.ext._ensurePanelProfiles(false);setPanelEnabled(e,'2',true,false);
    const originalUpdateChrome=e.layout.updateChrome;
    e.layout.updateChrome=()=>{originalUpdateChrome();right.actor.set_position(1880,0);};
    setPanelPrefs(e,{customWidthEnabled:false,edgeOffsetEnabled:true,edgeMargin:9,adaptiveAttachEnabled:false,adaptiveFullPanelEnabled:false},'2');
    assert.equal(right.actor.x,1871,'post-strut geometry reconciliation must restore the 9px gap');
    assert.equal(right.actor.height,1040);assert.equal(state(e,'2').adaptivePanelMode,'custom');
    e.ext.disable();
});

test('2.13.10 custom thickness uses Cinnamon panels-height without scheduling a self-rebuild',()=>{
    const e=environment();const left=addPanel(e,{id:2,monitor:0,position:2,height:40});e.setPanels([e.panel,left]);e.ext.enable();e.ext._ensurePanelProfiles(false);setPanelEnabled(e,'2',true,false);
    setPanelPrefs(e,{customHeightEnabled:true,panelHeight:56},'2');
    assert.ok(e.settings.values['panels-height'].includes('2:56'));
    assert.equal(e.ext._nativeInteractionCoordinator.rebuildSourceId,0,'own panels-height writes are already inside an authoritative sync');
    assert.equal(left.actor.width,56,'custom thickness is also part of desired geometry');
    setPanelPrefs(e,{customHeightEnabled:false},'2');
    assert.ok(e.settings.values['panels-height'].includes('2:40'));
    assert.equal(e.ext._nativeInteractionCoordinator.rebuildSourceId,0);
    assert.equal(left.actor.width,40);
    e.ext.disable();
});

test('2.9 profile parser preserves left and right positions',()=>{
    const e=environment();const pp=e.load('panelProfiles');assert.equal(pp.PROFILE_VERSION,2);assert.equal(pp.normalizeProfile({lastPosition:'left'}).lastPosition,'left');assert.equal(pp.normalizeProfile({lastPosition:'right'}).lastPosition,'right');e.ext.disable();
});



test('2.9.2 custom thickness baseline survives runtime-state loss and restores native panels-height',()=>{
    const e=environment();e.ext.enable();setPanelPrefs(e,{customHeightEnabled:true,panelHeight:56},'1');
    assert.ok(e.settings.values['panels-height'].includes('1:56'));
    assert.equal(e.ext._panelHeightManager.readBaselines()['1'],'1:40');
    // Simulate Cinnamon dying before disable(): JS state is lost, but both
    // persistent GSettings values survive into the next runtime.
    e.ext._nativeInteractionCoordinator.cancelRebuild();
    e.ext._panelStates.clear();
    e.ext._syncAllPanels(true);
    assert.equal(e.ext._panelHeightManager.readBaselines()['1'],'1:40','restart must not recapture 56 as native');
    setPanelPrefs(e,{customHeightEnabled:false},'1');
    assert.ok(e.settings.values['panels-height'].includes('1:40'));
    assert.deepEqual(JSON.parse(e.ext.nativePanelHeightsJson),{});
    e.ext.disable();
});

test('2.9.2 normal disable restores custom thickness and clears persistent ownership baseline',()=>{
    const e=environment();e.ext.enable();setPanelPrefs(e,{customHeightEnabled:true,panelHeight:61},'1');
    assert.equal(e.ext._panelHeightManager.readBaselines()['1'],'1:40');
    e.ext.disable();
    assert.ok(e.settings.values['panels-height'].includes('1:40'));
    assert.deepEqual(JSON.parse(e.ext.nativePanelHeightsJson),{});
});

test('2.9.2 theme-set recaptures native panel color when custom color is disabled',()=>{
    const e=environment();e.ext.enable();setPanelPrefs(e,{useCustomColor:false},'1');
    assert.ok(e.actor.style.includes('rgba(30, 30, 30'));
    e.actor.themeColor={red:74,green:82,blue:91,alpha:255};
    e.main.themeManager.emit('theme-set');
    assert.ok(e.ext._nativeInteractionCoordinator.rebuildSourceId>0);
    const source=e.sources.get(e.ext._nativeInteractionCoordinator.rebuildSourceId);assert.ok(source);e.sources.delete(e.ext._nativeInteractionCoordinator.rebuildSourceId);
    assert.equal(source.fn(),false);
    assert.ok(e.actor.style.includes('rgba(74, 82, 91'),'new native theme color must be applied without toggling another option');
    e.ext.disable();
});

test('2.9.2 content-sized vertical panel reacts to dynamic Cinnamon zone allocation',()=>{
    const e=environment();const left=addPanel(e,{id:2,monitor:0,position:2});e.setPanels([e.panel,left]);
    const a=new Actor(),b=new Actor(),c=new Actor();let center=120;
    a.get_preferred_height=()=>[70,80];b.get_preferred_height=()=>[100,center];c.get_preferred_height=()=>[50,60];
    left._leftBox=a;left._centerBox=b;left._rightBox=c;
    e.ext.enable();e.ext._ensurePanelProfiles(false);setPanelEnabled(e,'2',true,false);
    setPanelPrefs(e,{customWidthEnabled:true,widthMode:'content',contentPadding:10,alignment:'center',sideMargin:0},'2');
    assert.equal(left.actor.height,280);
    center=220;b.emit('allocation-changed');e.flush();
    assert.equal(left.actor.height,380,'preferred-size change must update content length without another settings toggle');
    assert.ok(e.ext._panelRuntimeObserver.watchedPanelContentActors.has(b));
    e.ext.disable();
});


test('3.5.1 floating native autohide treats the edge gap as a hover corridor',()=>{
    const e=environment();
    e.settings.values['panels-autohide']=['1:true'];
    e.ext.enable();
    setPanelPrefs(e,{customWidthEnabled:false,edgeOffsetEnabled:true,edgeMargin:8,adaptiveAttachEnabled:false,adaptiveFullPanelEnabled:false});
    const s=state(e);
    assert.equal(e.actor.y,1032,'precondition: visible bottom panel is floated 8px from the edge');
    assert.equal(e.ext._nativeAutohideBridge.patchedPanelCount,1,'floating native autohide should install one per-panel bridge');

    e.setPointer(960,1079);
    assert.equal(e.panel._mouseOnPanel(),true,'screen-edge pointer below the floating panel must remain in its reveal/hover corridor');
    e.panel._updatePanelVisibility();
    assert.equal(e.panel._shouldShow,true,'pointer in the floating corridor must not trigger a native hide');

    e.setPointer(960,1000);
    assert.equal(e.panel._mouseOnPanel(),false,'pointer above the floating panel must leave the corridor');
    e.panel._updatePanelVisibility();
    assert.equal(e.panel._shouldShow,false,'leaving the corridor must still allow Cinnamon native auto-hide');
    assert.ok(s.lastDesiredGeometryRect,'bridge must use the cached visible floating rectangle');
    e.ext.disable();
});

test('3.5.1 floating intelligent hide uses the actual floated rectangle',()=>{
    const e=environment();
    e.settings.values['panels-autohide']=['1:intel'];
    e.ext.enable();
    setPanelPrefs(e,{customWidthEnabled:false,edgeOffsetEnabled:true,edgeMargin:8,adaptiveAttachEnabled:false,adaptiveFullPanelEnabled:false});
    assert.equal(e.actor.y,1032);
    e.setPointer(-100,-100);
    const focus=new Window({monitor:0,frame:{x:100,y:1033,width:800,height:5}});
    e.setFocusWindow(focus);
    e.panel._updatePanelVisibility();
    assert.equal(e.panel._shouldShow,false,'window intersecting only the floated rectangle must hide an intelligent-hide panel');

    focus.frame={x:100,y:1020,width:800,height:5};
    e.panel._updatePanelVisibility();
    assert.equal(e.panel._shouldShow,true,'window clear of the floated rectangle must allow the panel to show');
    e.ext.disable();
});

test('3.5.1 enabling floating mode while native panel is hidden caches the reveal target immediately',()=>{
    const e=environment();
    e.settings.values['panels-autohide']=['1:true'];
    e.ext.enable();
    e.panel._hidden=true;
    e.actor.set_position(0,1079);
    setPanelPrefs(e,{customWidthEnabled:false,edgeOffsetEnabled:true,edgeMargin:8,adaptiveAttachEnabled:false,adaptiveFullPanelEnabled:false});
    const rect=state(e).lastDesiredGeometryRect;
    assert.ok(rect,'hidden panel must still cache its desired visible geometry');
    assert.equal(rect.y,1032,'cached reveal target must include the new floating margin');
    assert.equal(e.actor.y,1079,'Adaptive Panel must not fight Cinnamon while the native panel is hidden');

    e.setPointer(960,1079);
    assert.equal(e.panel._mouseOnPanel(),true,'cached target must immediately make the hidden edge strip revealable without a Cinnamon restart');
    e.ext.disable();
});


test('3.5.3 native autohide Overview preserves custom geometry and releases the active animation axis',()=>{
    for(const mode of ['true','intel']){
        const e=environment();
        e.settings.values['panels-autohide']=[`1:${mode}`];
        e.ext.enable();
        setPanelPrefs(e,{customWidthEnabled:true,widthMode:'percent',widthPercent:75,alignment:'center',sideMargin:8,edgeOffsetEnabled:true,edgeMargin:6,adaptiveAttachEnabled:false,adaptiveFullPanelEnabled:false});
        const wanted={...state(e).lastDesiredGeometryRect};
        assert.ok(wanted.width<1920,'precondition: profile must use a shortened panel');
        assert.ok(wanted.x>0,'precondition: centered profile must not start at the monitor origin');

        let animating=true;e.actor.get_transition=axis=>animating&&axis==='y'?{}:null;
        e.main.overview.emit('showing');
        assert.equal(e.ext._panelOwnership.authority,'cinnamon');
        // Cinnamon/native Overview can restore the stock full-monitor rectangle
        // while it owns the shell transition. Auto-hide may own the edge axis,
        // but it must never own Adaptive Panel length/alignment.
        e.actor.set_size(1920,40);e.actor.set_position(0,1040);
        e.actor.emit('notify::x');e.actor.emit('notify::width');settleGeometry(e);
        assert.equal(e.actor.x,wanted.x,`${mode}: Overview must preserve configured alignment`);
        assert.equal(e.actor.width,wanted.width,`${mode}: Overview must preserve configured length`);
        assert.equal(e.actor.y,1040,`${mode}: native autohide keeps ownership of the animated y axis during shell transition`);
        animating=false;e.actor.set_position(0,1040);
        assert.equal(e.actor.y,wanted.y,`${mode}: an idle visible dock must retain its floating margin before paint`);

        e.main.overview.emit('hidden');
        const scheduled=e.ext._nativeInteractionCoordinator.shellSettleSourceId;const source=e.sources.get(scheduled);assert.ok(source);e.sources.delete(scheduled);
        assert.equal(source.fn(),false);e.flush();
        assert.deepEqual({x:e.actor.x,y:e.actor.y,width:e.actor.width,height:e.actor.height},wanted,
            `${mode}: closing the context menu must not snap to the monitor edge either`);
        e.ext.disable();
    }
});

test('3.5.3 native autohide Overview preserves vertical length alignment on the non-animated axis',()=>{
    const e=environment();
    const left=addPanel(e,{id:2,monitor:0,position:2});e.setPanels([e.panel,left]);
    e.settings.values['panels-autohide']=['1:false','2:intel'];
    e.ext.enable();e.ext._ensurePanelProfiles(false);setPanelEnabled(e,'2',true,false);
    setPanelPrefs(e,{customWidthEnabled:true,widthMode:'percent',widthPercent:60,alignment:'bottom',sideMargin:14,edgeOffsetEnabled:true,edgeMargin:6,adaptiveAttachEnabled:false,adaptiveFullPanelEnabled:false},'2');
    const wanted={...state(e,'2').lastDesiredGeometryRect};
    assert.ok(wanted.y>0);assert.ok(wanted.height<1080);

    left.actor.get_transition=axis=>axis==='x'?{}:null;
    e.main.overview.emit('showing');
    left.actor.set_size(40,1080);left.actor.set_position(0,0);
    left.actor.emit('notify::y');left.actor.emit('notify::height');settleGeometry(e,'2');
    assert.equal(left.actor.y,wanted.y,'vertical autohide must preserve top/bottom alignment during Overview');
    assert.equal(left.actor.height,wanted.height,'vertical autohide must preserve configured length during Overview');
    assert.equal(left.actor.x,0,'native autohide keeps ownership of the animated x axis');
    left.actor.get_transition=()=>null;left.actor.set_position(0,0);
    assert.equal(left.actor.x,wanted.x,'the idle visible panel retains its floating margin');
    e.main.overview.emit('hidden');
    const scheduled=e.ext._nativeInteractionCoordinator.shellSettleSourceId;const source=e.sources.get(scheduled);assert.ok(source);e.sources.delete(scheduled);assert.equal(source.fn(),false);e.flush();
    e.ext.disable();
});


test('3.5.3 native autohide length repair also works for Overview implementations without stock lifecycle signals',()=>{
    const e=environment();
    e.settings.values['panels-autohide']=['1:intel'];
    e.ext.enable();
    setPanelPrefs(e,{customWidthEnabled:true,widthMode:'fixed',widthPixels:980,alignment:'right',sideMargin:20,edgeOffsetEnabled:true,edgeMargin:6,adaptiveAttachEnabled:false,adaptiveFullPanelEnabled:false});
    const wanted={...state(e).lastDesiredGeometryRect};
    assert.equal(e.ext._panelOwnership.authority,'adaptive');

    // Some Overview replacements manipulate the actor without forwarding the
    // stock Main.overview lifecycle. Property notifications alone must defend
    // the length axis, just like the stock shell-owned path.
    e.actor.set_size(1920,40);e.actor.set_position(0,1040);
    e.actor.emit('notify::x');e.actor.emit('notify::width');settleGeometry(e);
    assert.equal(e.actor.x,wanted.x);
    assert.equal(e.actor.width,wanted.width);
    assert.equal(e.actor.y,wanted.y,'idle visible geometry is preserved even without Overview lifecycle signals');
    e.ext.disable();
});

test('3.5.3 right-click on native autohide panel repairs the full floating rectangle synchronously without a flash',()=>{
    for(const mode of ['true','intel']){
        const e=environment();
        e.settings.values['panels-autohide']=[`1:${mode}`];
        e.ext.enable();
        setPanelPrefs(e,{customWidthEnabled:true,widthMode:'fixed',widthPixels:900,alignment:'right',sideMargin:18,edgeOffsetEnabled:true,edgeMargin:8,adaptiveAttachEnabled:false,adaptiveFullPanelEnabled:false});
        const wanted={...state(e).lastDesiredGeometryRect};
        assert.deepEqual({x:e.actor.x,y:e.actor.y,width:e.actor.width,height:e.actor.height},wanted);
        const before=e.ext._metrics.geometryWrites;

        // The mock native handler is connected before Adaptive Panel, like the
        // real Cinnamon Panel. Opening the context menu causes a style relayout
        // to the native full-width/edge rectangle before our observer runs.
        e.actor.emit('button-press-event',{get_button:()=>3});
        assert.equal(e.panel._context_menu.isOpen,true);
        assert.deepEqual({x:e.actor.x,y:e.actor.y,width:e.actor.width,height:e.actor.height},wanted,
            `${mode}: right-click must finish in the cached floating rectangle before the signal returns`);
        assert.equal(e.ext._metrics.geometryWrites,before,`${mode}: guarded context relayout needs no second geometry write`);
        const repaired=e.ext._metrics.geometryWrites;
        e.flush();
        assert.equal(e.ext._metrics.geometryWrites,repaired,`${mode}: right-click repair must not depend on a later idle/settle`);

        // Closing the menu must also remain stable.
        e.actor.emit('button-press-event',{get_button:()=>3});
        assert.equal(e.panel._context_menu.isOpen,false);
        assert.equal(e.actor.x,wanted.x);assert.equal(e.actor.width,wanted.width);
        e.ext.disable();
    }
});

test('removed autohide panels release every bridge without reconnecting disposed native actors',()=>{
    for(const floating of [false,true])for(const foreign of [false,true]){
        const e=environment();e.settings.values['panels-autohide']=['1:intel'];
        const nativeShow=e.panel._showPanel,nativeMouse=e.panel._mouseOnPanel,nativeUpdate=e.panel._updatePanelVisibility;
        e.ext.enable();setPanelPrefs(e,{customWidthEnabled:true,widthMode:'content',edgeOffsetEnabled:floating,edgeMargin:12,adaptiveAttachEnabled:false,adaptiveFullPanelEnabled:false});
        assert.equal(e.ext._nativeAutohideBridge.patchedPanelCount,1);
        const foreignShow=()=>{};if(foreign)e.panel._showPanel=foreignShow;
        e.actor.destroy();e.panel._processPanelAutoHide=()=>assert.fail('removed panel must not reconnect native signals');
        e.setPanels([]);e.ext._syncAllPanels(false);
        assert.equal(e.ext._nativeAutohideBridge.patchedPanelCount,0);assert.equal(e.ext._panelStates.size,0);
        assert.equal(e.panel._showPanel,foreign?foreignShow:nativeShow);
        assert.equal(e.panel._mouseOnPanel,nativeMouse);assert.equal(e.panel._updatePanelVisibility,nativeUpdate);
        e.ext.disable();assert.equal(e.errors.length,0);assert.equal(e.sources.size,0);
    }
});

test('disable before panel-removal reconciliation does not reconnect the removed native panel',()=>{
    const e=environment();e.settings.values['panels-autohide']=['1:intel'];const show=e.panel._showPanel;
    e.ext.enable();setPanelPrefs(e,{edgeOffsetEnabled:true,edgeMargin:12,adaptiveAttachEnabled:false,adaptiveFullPanelEnabled:false});
    assert.equal(e.ext._nativeAutohideBridge.patchedPanelCount,1);
    e.actor.destroy();e.setPanels([]);e.panel._processPanelAutoHide=()=>assert.fail('removed panel must not reconnect during disable');
    e.ext.disable();assert.equal(e.panel._showPanel,show);assert.equal(e.ext._nativeAutohideBridge.patchedPanelCount,0);
    assert.equal(e.errors.length,0);assert.equal(e.sources.size,0);
});

test('explicit no-overlap reserves the visible band through native hide and reveal on every edge',()=>{
    for(const edge of [0,1,2,3])for(const mode of ['true','intel'])for(const custom of [false,true]){
        const e=environment(),native=e.panel,panel=addPanel(e,{id:1,monitor:0,position:edge});
        panel._showPanel=native._showPanel;panel._hidePanel=native._hidePanel;
        e.panel=panel;e.actor=panel.actor;e.setPanels([panel]);e.settings.values['panels-autohide']=[`1:${mode}`];e.ext.enable();
        setPanelPrefs(e,{customHeightEnabled:false,customWidthEnabled:custom,widthMode:'fixed',widthPixels:300,edgeOffsetEnabled:custom,edgeMargin:12,overlapControlEnabled:true,allowWindowOverlap:false,adaptiveAttachEnabled:false,adaptiveFullPanelEnabled:false});
        const expected=custom?52:40,actor=state(e).strutActor;
        assert.equal(state(e).reservationPixels,expected);
        const updates=e.ext._metrics.workareaUpdates;
        e.panel._hidePanel();e.actor.emit('transitions-completed');e.flush();
        const hidden=edge===0?-39:edge===1?1079:edge===2?-39:1919;
        assert.equal(e.actor[edge<2?'y':'x'],hidden,'native one-pixel reveal strip remains unchanged');
        assert.equal(state(e).reservationPixels,expected);assert.equal(state(e).strutActor,actor);
        e.panel._showPanel();e.actor.emit('transitions-completed');e.flush();
        assert.equal(state(e).reservationPixels,expected);assert.equal(state(e).strutActor,actor);
        assert.equal(e.ext._metrics.workareaUpdates,updates,'hide/reveal must not resize the explicit workarea band');
        setPanelPrefs(e,{overlapControlEnabled:false});
        assert.equal(state(e).strutActor,null,'without override Cinnamon retains its own autohide reservation policy');
        assert.equal(e.chrome._trackedActors.find(entry=>entry.actor===e.actor).affectsStruts,false);
        e.ext.disable();assert.equal(e.errors.length,0);
    }
});

test('replacement panels with the same id drop old bridge generations and preserve foreign method identities',()=>{
    for(const foreign of [false,true])for(const enabled of [false,true]){
        const e=environment();e.settings.values['panels-autohide']=['1:intel'];
        const nativeShow=e.panel._showPanel,nativeHide=e.panel._hidePanel;
        e.ext.enable();setPanelPrefs(e,{customWidthEnabled:true,widthMode:'content',edgeOffsetEnabled:true,edgeMargin:12,adaptiveAttachEnabled:false,adaptiveFullPanelEnabled:false});
        const old=e.panel,foreignShow=()=>{};if(foreign)old._showPanel=foreignShow;
        old.actor.destroy();old._processPanelAutoHide=()=>assert.fail('old panel generation must not reconnect signals');
        const replacement=addPanel(e,{id:1,monitor:0,position:1});replacement._showPanel=nativeShow;replacement._hidePanel=nativeHide;
        e.settings.values['panels-autohide']=['1:intel'];e.setPanels([replacement]);
        if(!enabled)setPanelEnabled(e,'1',false,false);
        e.ext._syncAllPanels(false);
        assert.equal(e.ext._nativeAutohideBridge.patchedPanelCount,enabled?1:0);
        if(enabled)assert.equal(state(e).actor,replacement.actor);else assert.equal(state(e),undefined);
        assert.equal(old._showPanel,foreign?foreignShow:nativeShow);
        if(enabled)assert.notEqual(replacement._showPanel,nativeShow);else assert.equal(replacement._showPanel,nativeShow);
        e.ext.disable();
        assert.equal(replacement._showPanel,nativeShow);assert.equal(e.errors.length,0);
    }
});

test('3.5.2 native show tween lands directly on the floating reveal target',()=>{
    const e=environment();
    e.settings.values['panels-autohide']=['1:true'];
    const nativeShow=e.panel._showPanel;
    e.ext.enable();
    setPanelPrefs(e,{customWidthEnabled:false,edgeOffsetEnabled:true,edgeMargin:8,adaptiveAttachEnabled:false,adaptiveFullPanelEnabled:false});
    assert.notEqual(e.panel._showPanel,nativeShow,'floating auto-hide should redirect only the native show destination');
    e.panel._hidden=true;
    e.actor.y=1079;
    e.panel._showPanel();
    assert.equal(e.panel._hidden,false);
    assert.equal(e.actor.y,1032,'native reveal must finish at the floated target instead of snapping from the monitor edge afterwards');
    e.ext.disable();
    assert.equal(e.panel._showPanel,nativeShow,'disable must restore Cinnamon native show method');
});

test('3.5.2 applying native autohide modes takes effect on the next idle without Cinnamon restart',()=>{
    const e=environment();
    e.ext.enable();
    setPanelPrefs(e,{customWidthEnabled:false,edgeOffsetEnabled:true,edgeMargin:8,adaptiveAttachEnabled:false,adaptiveFullPanelEnabled:false});
    const nativeMouse=e.panel._mouseOnPanel;
    const before=e.panel._nativeAutoHideRefreshCount||0;

    e.settings.set_strv('panels-autohide',['1:true']);
    e.flush();
    assert.equal(e.ext._nativeAutohideBridge.patchedPanelCount,1,'autohide setting change must install the floating bridge without a shell reload');
    assert.notEqual(e.panel._mouseOnPanel,nativeMouse);
    assert.ok((e.panel._nativeAutoHideRefreshCount||0)>before,'native policy must be refreshed after bridge installation');
    e.setPointer(960,1000);
    e.panel._updatePanelVisibility();
    assert.equal(e.panel._shouldShow,false,'new auto-hide mode must be effective immediately after the idle reconciliation');

    const afterAuto=e.panel._nativeAutoHideRefreshCount||0;
    e.settings.set_strv('panels-autohide',['1:intel']);
    e.flush();
    assert.ok((e.panel._nativeAutoHideRefreshCount||0)>afterAuto,'true -> intel must refresh native bindings even when the bridge is already installed');

    e.settings.set_strv('panels-autohide',['1:false']);
    e.flush();
    assert.equal(e.ext._nativeAutohideBridge.patchedPanelCount,0,'returning to always-show must remove the bridge immediately');
    assert.equal(e.panel._mouseOnPanel,nativeMouse);
    e.ext.disable();
});

test('3.5.1 native autohide bridge restores Cinnamon methods outside floating mode and on disable',()=>{
    const e=environment();
    const nativeMouse=e.panel._mouseOnPanel;
    const nativeUpdate=e.panel._updatePanelVisibility;
    e.settings.values['panels-autohide']=['1:true'];
    e.ext.enable();
    setPanelPrefs(e,{customWidthEnabled:false,edgeOffsetEnabled:true,edgeMargin:8,adaptiveAttachEnabled:false,adaptiveFullPanelEnabled:false});
    assert.notEqual(e.panel._mouseOnPanel,nativeMouse);
    assert.notEqual(e.panel._updatePanelVisibility,nativeUpdate);
    assert.ok(e.panel._nativeAutoHideRefreshCount>=1,'bridge install must ask Cinnamon to refresh intellihide callback bindings');
    const refreshes=e.panel._nativeAutoHideRefreshCount;

    setPanelPrefs(e,{edgeOffsetEnabled:false});
    assert.ok(e.panel._nativeAutoHideRefreshCount>refreshes,'bridge removal must reconnect Cinnamon callbacks to native methods');
    assert.equal(e.panel._mouseOnPanel,nativeMouse,'disabling floating mode must restore native hover logic');
    assert.equal(e.panel._updatePanelVisibility,nativeUpdate,'disabling floating mode must restore native visibility logic');

    setPanelPrefs(e,{edgeOffsetEnabled:true,edgeMargin:8});
    assert.notEqual(e.panel._mouseOnPanel,nativeMouse);
    e.ext.disable();
    assert.equal(e.panel._mouseOnPanel,nativeMouse,'extension disable must restore native hover logic');
    assert.equal(e.panel._updatePanelVisibility,nativeUpdate,'extension disable must restore native visibility logic');
});

test('native autohide bridge preserves later per-instance patches from another extension',()=>{
    const e=environment();
    e.settings.values['panels-autohide']=['1:true'];
    e.ext.enable();
    setPanelPrefs(e,{customWidthEnabled:false,edgeOffsetEnabled:true,edgeMargin:8,adaptiveAttachEnabled:false,adaptiveFullPanelEnabled:false});
    const foreignMouse=()=>true;
    const foreignUpdate=()=>{};
    const foreignShow=()=>{};
    e.panel._mouseOnPanel=foreignMouse;
    e.panel._updatePanelVisibility=foreignUpdate;
    e.panel._showPanel=foreignShow;
    e.ext.disable();
    assert.equal(e.panel._mouseOnPanel,foreignMouse,'disable must not erase a later hover patch');
    assert.equal(e.panel._updatePanelVisibility,foreignUpdate,'disable must not erase a later visibility patch');
    assert.equal(e.panel._showPanel,foreignShow,'disable must not erase a later reveal patch');
});

test('2.9.2 floating panel reconciles after native autohide transition completes',()=>{
    const e=environment();const left=addPanel(e,{id:2,monitor:0,position:2});e.setPanels([e.panel,left]);
    e.settings.values['panels-autohide']=['1:false','2:intel'];
    let transitioning=false;left.actor.get_transition=()=>transitioning?{}:null;
    e.ext.enable();e.ext._ensurePanelProfiles(false);setPanelEnabled(e,'2',true,false);
    setPanelPrefs(e,{customWidthEnabled:false,edgeOffsetEnabled:true,edgeMargin:8,adaptiveAttachEnabled:false,adaptiveFullPanelEnabled:false},'2');
    assert.equal(left.actor.x,8);
    transitioning=true;left.actor.set_position(0,0);left.actor.emit('allocation-changed');settleGeometry(e,'2');e.flush();
    assert.equal(left.actor.x,0,'extension must not fight native animation while it owns x');
    assert.equal(e.ext._panelRuntimeObserver.autohideSettleIds.has('2'),false,'native coordinate animation must not schedule redundant geometry work');
    transitioning=false;left.actor.emit('transitions-completed');e.flush();
    assert.equal(left.actor.x,8,'custom floating gap must return when native transition ends');
    assert.equal(e.ext._panelRuntimeObserver.autohideSettleIds.has('2'),false);
    e.ext.disable();
});

test('native hide/reveal coordinate ticks avoid scans while size and content changes still reconcile on all edges',()=>{
    for (const position of [0,1,2,3]) for (const mode of ['true','intel']) {
        const e=environment();e.panel.panelPosition=position;
        e.panel._leftBox=new Actor();e.actor.add_child(e.panel._leftBox);
        e.settings.values['panels-autohide']=[`1:${mode}`];
        e.ext.enable();e.flush();
        const observer=e.ext._panelRuntimeObserver, options=observer._options;
        observer.watchPanelContent(e.panel);
        const originalQueue=options.queueUpdate;let queued=0;
        options.queueUpdate=()=>{queued++;};
        let transitioning=true;e.actor.get_transition=()=>transitioning?{}:null;
        const horizontal=position===0||position===1,axis=horizontal?'y':'x';
        for(let frame=0;frame<30;frame++) {
            e.actor[axis]+=1;e.actor.emit(`notify::${axis}`);e.actor.emit('allocation-changed');
        }
        assert.equal(queued,0,'native position-only frames must not invalidate policy');
        e.actor[horizontal?'width':'height']+=10;e.actor.emit('allocation-changed');settleGeometry(e);
        assert.ok(queued>0,'changed length must still reconcile during animation');
        queued=0;
        const zone=[...observer.contentActorsByPanel.get('1')][0];zone.emit('actor-removed');
        assert.ok(queued>0,'content removal must still reconcile during animation');
        queued=0;transitioning=false;e.actor.emit('transitions-completed');
        assert.equal(queued,1,'completion reconciles final geometry once');
        options.queueUpdate=originalQueue;e.ext.disable();
    }
});

test('2.16.1 native panel topology move forgets disposed decoration actors and settles before reapply',()=>{
    const e=environment();
    const parts=addEdgeActors(e);
    let newTop=null,newBottom=null;
    // Cinnamon's PanelManager connects before extensions. Simulate its
    // changed::panels-enabled handler: it changes orientation and applets may
    // destroy/recreate their St actors before Adaptive Panel sees the setting.
    e.settings.connect('changed::panels-enabled',()=>{
        e.panel.panelPosition=2;
        parts.leftChild.destroy();parts.rightChild.destroy();parts.corner.destroy();
        newTop=new Actor({width:40,height:120});newBottom=new Actor({width:40,height:120});
        e.panel._leftBox=newTop;e.panel._centerBox=null;e.panel._rightBox=newBottom;e.panel._rightCorner=null;
        e.actor.children=[newTop,newBottom];
        e.actor.set_size(40,1080);e.actor.set_position(0,0);
    });
    e.ext.enable();
    setPanelPrefs(e,{roundedCornersEnabled:true,cornerRadius:12,customWidthEnabled:true,widthMode:'fixed',widthPixels:600},'1');
    assert.ok(state(e).edgeActorStyles.size>0,'precondition: horizontal decoration actors remembered');
    assert.ok(state(e).cornerActorOpacities.size>0,'precondition: native corner remembered');
    const syncs=e.ext._metrics.syncPasses;

    e.settings.set_strv('panels-enabled',['1:0:left']);
    assert.equal(e.ext._panelOwnership.authority,'cinnamon');
    assert.ok(e.ext._panelOwnership.nativeReasons.includes('panel-topology'));
    assert.ok(e.ext._nativeInteractionCoordinator.panelTopologySettleSourceId>0);
    assert.equal(state(e).edgeActorStyles.size,0,'disposed applet actors must be forgotten without dereference');
    assert.equal(state(e).cornerActorOpacities.size,0,'destroyed native corners must be forgotten without dereference');
    assert.equal(state(e).lastDesiredGeometryRect,null,'old-edge desired geometry must not survive topology change');
    e.ext._queueUpdate();e.flush();
    assert.equal(e.ext._metrics.syncPasses,syncs,'normal event sync stays frozen during native topology settle');

    const settle=e.ext._nativeInteractionCoordinator.panelTopologySettleSourceId;const settleSource=e.sources.get(settle);assert.ok(settleSource);e.sources.delete(settle);assert.equal(settleSource.fn(),false);
    assert.equal(e.ext._panelOwnership.nativeReasons.includes('panel-topology'),false);
    assert.ok(e.ext._nativeInteractionCoordinator.rebuildSourceId>0,'one consolidated rebuild follows topology settle');
    const rebuild=e.ext._nativeInteractionCoordinator.rebuildSourceId;const rebuildSource=e.sources.get(rebuild);assert.ok(rebuildSource);e.sources.delete(rebuild);assert.equal(rebuildSource.fn(),false);e.flush();
    assert.equal(state(e).lastPanelPosition,'left');
    assert.equal(e.actor.width,40);assert.equal(e.actor.height,600);
    assert.ok(newTop.style.includes('border-radius-topleft: 12px;'));
    assert.equal(e.errors.length,0);
    e.ext.disable();
});

test('a panel moved while editing settles at once instead of waiting for edit mode to end',()=>{
    for(const held of [false,true]){
        const e=environment(),timer=name=>{const id=e.ext._nativeInteractionCoordinator[name],source=e.sources.get(id);assert.ok(source,name);const again=source.fn();if(!again)e.sources.delete(id);return again;};
        e.settings.connect('changed::panels-enabled',()=>{e.panel.panelPosition=2;e.actor.set_size(40,1080);e.actor.set_position(0,0);});
        e.ext.enable();setPanelPrefs(e,{customWidthEnabled:true,widthMode:'fixed',widthPixels:600},'1');
        e.settings.set_boolean('panel-edit-mode',true);
        // The move target reacts to the press, so the button can still be down.
        if(held){e.globalObj.get_pointer=()=>[e.actor.x+5,e.actor.y+5,256];}
        e.settings.set_strv('panels-enabled',['1:0:left']);timer('panelTopologySettleSourceId');
        if(held){
            assert.equal(e.actor.height,1080,'nothing moves under a pressed button');assert.equal(timer('profileSettleSourceId'),true);
            e.globalObj.get_pointer=()=>[900,500,0];assert.equal(timer('profileSettleSourceId'),false);
        }
        assert.equal(e.ext._nativeInteractionCoordinator.panelEditModeActive,true);
        assert.equal(e.actor.width,40);assert.equal(e.actor.height,600,'the moved panel keeps its own length while editing');
        assert.deepEqual(Array.from(e.ext._panelOwnership.nativeReasons),['panel-edit']);
        assert.equal(e.ext._nativeInteractionCoordinator.deferredRebuildReason,'panels-enabled-settled','reservations still wait for the end of the edit');
        e.settings.set_boolean('panel-edit-mode',false);e.flush();assert.equal(e.errors.length,0);e.ext.disable();assert.equal(e.sources.size,0);
    }
});

test('styles of applets destroyed with their panel are dropped without touching the disposed actors',()=>{
    const e=environment(),parts=addEdgeActors(e);e.ext.enable();setPanelPrefs(e,{roundedCornersEnabled:true,cornerRadius:12},'1');
    const gone=[parts.leftChild,parts.rightChild].filter(actor=>state(e).edgeActorStyles.has(actor));assert.ok(gone.length>0);
    for(const actor of gone){actor.destroy();for(const zone of [parts.left,parts.right])zone.children=zone.children.filter(child=>child!==actor);}
    // St logs a critical for every read of a disposed actor.
    let reads=0;for(const actor of gone)actor.get_style=()=>{reads++;return null;};
    e.ext._syncAllPanels(true);assert.equal(reads,0);
    for(const actor of gone)assert.equal(state(e).edgeActorStyles.has(actor),false);
    assert.equal(e.errors.length,0);e.ext.disable();assert.equal(reads,0);
});

test('a native reveal that fires after its panel was removed never writes to the disposed zones',()=>{
    const e=environment();addEdgeActors(e);e.settings.values['panels-autohide']=['1:intel'];e.ext.enable();
    setPanelPrefs(e,{customWidthEnabled:true,widthMode:'fixed',widthPixels:300,edgeOffsetEnabled:true,edgeMargin:12});
    e.panel._destroyed=true;let writes=0;
    for(const zone of [e.panel._leftBox,e.panel._centerBox,e.panel._rightBox].filter(Boolean)){
        const ease=zone.ease||(()=>{});Object.defineProperty(zone,'ease',{configurable:true,get:()=>ease,set:()=>{writes++;}});
    }
    e.panel._hidden=true;e.panel._showPanel();e.panel._hidePanel();
    assert.equal(writes,0);assert.equal(e.errors.length,0);e.ext.disable();
});

// Every pending timer in order, as the main loop would run them.
function runAll(e,each=()=>{}){for(let turn=0;e.sources.size;turn++){assert.ok(turn<200);const [id,source]=[...e.sources].sort((a,b)=>(a[1].idle?0:1)-(b[1].idle?0:1)||a[1].due-b[1].due||a[0]-b[0])[0];e.sources.delete(id);e.loop.now=Math.max(e.loop.now,source.due);if(source.fn())e.sources.set(id,{...source,due:e.loop.now+120});each();}}

test('adding or removing another panel never drops the space reserved by the panels that stay',()=>{
    const e=environment(),top=addPanel(e,{id:2,monitor:0,position:0,height:28});e.setPanels([e.panel,top]);e.ext.enable();e.ext._ensurePanelProfiles();
    setPanelPrefs(e,{customWidthEnabled:true,widthMode:'fixed',widthPixels:600,edgeOffsetEnabled:true,edgeMargin:8});
    setPanelEnabled(e,'2');setPanelPrefs(e,{customWidthEnabled:true,widthPercent:80},'2');runAll(e);
    const before=helper(e).map(item=>item.actor),creates=e.ext._metrics.strutCreates,updates=e.ext._metrics.strutUpdates,rect={...state(e).lastDesiredGeometryRect};
    assert.equal(before.length,2);
    const kept=()=>{assert.deepEqual(helper(e).map(item=>item.actor),before,'maximized windows would jump behind the panels and back');assert.deepEqual({...state(e).lastDesiredGeometryRect},rect);};
    for(const list of [['1:0:bottom','2:0:top','3:0:right'],['1:0:bottom','2:0:top']]){e.settings.set_strv('panels-enabled',list);kept();runAll(e,kept);kept();}
    assert.equal(e.ext._metrics.strutCreates,creates);assert.equal(e.ext._metrics.strutUpdates,updates);
    // The theme path rebuilds everything as well.
    e.main.themeManager.emit('theme-set');runAll(e,kept);
    e.ext.disable();assert.equal(helper(e).length,0);assert.equal(e.errors.length,0);assert.equal(e.sources.size,0);
});

test('a thickness chosen in Cinnamon reaches a floating dock in one step',()=>{
    for(const custom of [true,false])for(const editing of [false,true]){
        const e=environment();e.ext.enable();
        setPanelPrefs(e,{customHeightEnabled:custom,panelHeight:40,customWidthEnabled:true,widthMode:'fixed',widthPixels:600,edgeOffsetEnabled:true,edgeMargin:8});runAll(e);e.settings.set_boolean('panel-edit-mode',editing);runAll(e);
        const bottom=e.actor.y+e.actor.height;
        for(const height of [58,44]){
            const right=()=>{assert.equal(e.actor.height,height,'the old thickness must not come back');assert.equal(e.actor.y+e.actor.height,bottom);assert.equal(e.actor.width,600);};
            const passes=e.ext._metrics.syncPasses,style=e.ext._metrics.styleWrites;
            e.settings.set_strv('panels-height',[`1:${height}`]);right();
            assert.deepEqual([e.ext._metrics.syncPasses,e.ext._metrics.styleWrites],[passes,style],'a slider moves many times per second: only the rectangle follows it');
            runAll(e,right);right();if(!editing)assert.ok(e.ext._metrics.syncPasses>passes,'the rest follows when it stops');
        }
        e.settings.set_boolean('panel-edit-mode',false);runAll(e);e.ext.disable();assert.equal(e.errors.length,0);
    }
});

test('a thickness slider of Cinnamon that returns to its first value keeps that value',()=>{
    // The record of the height in place still has the first value while the slider moves.
    for(const editing of [false,true])for(const steps of [[45,44],[60,52,44],[60,44,50,44]]){
        const e=environment();e.ext.enable();setPanelPrefs(e,{customHeightEnabled:true,panelHeight:44});runAll(e);
        e.settings.set_boolean('panel-edit-mode',editing);runAll(e);
        for(const height of steps)e.settings.set_strv('panels-height',[`1:${height}`]);
        const last=steps.at(-1);assert.equal(panelProfile(e).values.panelHeight,last);
        runAll(e);e.settings.set_boolean('panel-edit-mode',false);runAll(e);
        assert.deepEqual(e.settings.get_strv('panels-height'),[`1:${last}`]);assert.equal(panelProfile(e).values.panelHeight,last);assert.equal(e.actor.height,last);
        e.ext.disable();assert.equal(e.errors.length,0);
    }
});

test('a height of another panel never brings back the one that a profile just left',()=>{
    const e=environment();e.ext.enable();setPanelPrefs(e,{customHeightEnabled:true,panelHeight:44});runAll(e);
    setPanelPrefs(e,{panelHeight:60},'1',false);
    e.settings.set_strv('panels-height',['1:44','2:30']);assert.equal(panelProfile(e).values.panelHeight,60,'only the entry of the other panel changed');
    runAll(e);assert.ok(e.settings.get_strv('panels-height').includes('1:60'));e.ext.disable();assert.equal(e.errors.length,0);
});

test('the reserved band is in place when Cinnamon reads it, also when it is new or gets thinner',()=>{
    // Cinnamon reads struts before the next layout pass: a band still waiting for it has its new
    // size at its old position, so it touches no edge, or the wrong one, for one frame.
    for(const modernAllocation of [false,true])for(const position of [0,1,2,3]){
        const e=environment({modernAllocation});e.imports.gi.Clutter.ActorBox=class {};e.panel.panelPosition=position;const reads=[],update=e.main.layoutManager.updateChrome;
        const add=e.main.layoutManager.addChrome;
        e.main.layoutManager.addChrome=(actor,params)=>{const allocate=actor.allocate;actor.allocate=function(box,...flags){allocate?.call(this,box,...flags);this._allocationOverride=()=>({...box});};return add.call(e.main.layoutManager,actor,params);};
        e.main.layoutManager.updateChrome=()=>{for(const {actor} of helper(e)){const box=actor.allocation;reads.push([box?[box.x1,box.y1,box.x2-box.x1,box.y2-box.y1]:null,[actor.x,actor.y,actor.width,actor.height]]);}return update();};
        e.ext.enable();setPanelPrefs(e,{customWidthEnabled:true,widthMode:'fixed',widthPixels:600,edgeOffsetEnabled:true,edgeMargin:20});
        for(const edgeMargin of [4,30])setPanelPrefs(e,{edgeMargin});
        assert.ok(reads.length>=3);for(const [allocated,wanted] of reads)assert.deepEqual(allocated,wanted);
        e.ext.disable();assert.equal(e.errors.length,0);
    }
});

test('Cinnamon writing the thickness of a panel it is still creating never touches the other panels',()=>{
    const e=environment(),top=addPanel(e,{id:2,monitor:0,position:0,height:28});e.setPanels([e.panel,top]);e.ext.enable();e.ext._ensurePanelProfiles();
    for(const id of ['1','2']){setPanelEnabled(e,id);setPanelPrefs(e,{customHeightEnabled:true,panelHeight:56,customWidthEnabled:true,widthPercent:80,edgeOffsetEnabled:true,edgeMargin:8},id);}
    runAll(e);const before=helper(e).map(item=>item.actor),rows=[...e.settings.values['panels-height']],journal=e.ext.nativePanelHeightsJson;assert.equal(before.length,2);
    // PanelManager fills a new list while it loads panels, and each new panel stores its default thickness.
    for(const [partial,editing] of [[[],false],[[e.panel],false],[[],true]]){
        e.settings.set_boolean('panel-edit-mode',editing);e.setPanels(partial);e.settings.set_strv('panels-height',[...rows,'3:40']);
        assert.deepEqual(helper(e).map(item=>item.actor),before);assert.ok(rows.every(row=>e.settings.values['panels-height'].includes(row)),'a thickness was given back to Cinnamon');
        e.setPanels([e.panel,top]);e.settings.set_strv('panels-enabled',['1:0:bottom','2:0:top','3:0:right']);runAll(e);
        assert.deepEqual(helper(e).map(item=>item.actor),before);assert.equal(e.ext.nativePanelHeightsJson,journal);e.settings.set_boolean('panel-edit-mode',false);
        e.settings.set_strv('panels-height',rows);e.settings.set_strv('panels-enabled',['1:0:bottom','2:0:top']);runAll(e);
    }
    e.ext.disable();assert.equal(e.errors.length,0);assert.equal(e.sources.size,0);
});

test('2.16.1 disabling during panel topology settle releases ownership and timer',()=>{
    const e=environment();e.ext.enable();
    e.settings.set_strv('panels-enabled',['1:0:left']);
    assert.ok(e.ext._nativeInteractionCoordinator.panelTopologySettleSourceId>0);assert.ok(e.ext._panelOwnership.nativeReasons.includes('panel-topology'));
    e.ext.disable();
    assert.equal(e.ext._nativeInteractionCoordinator.panelTopologySettleSourceId,0);assert.equal(e.ext._panelOwnership.nativeReasons.length,0);assert.equal(e.sources.size,0);
});

test('2.9.2 orientation change restores old corner-chain styles before applying the new side',()=>{
    const e=environment();const left=addPanel(e,{id:2,monitor:0,position:2});e.setPanels([e.panel,left]);
    const first=new Actor({height:100,width:100}),last=new Actor({height:100,width:100});left._leftBox=first;left._rightBox=last;left.actor.children=[first,last];
    e.ext.enable();e.ext._ensurePanelProfiles(false);setPanelEnabled(e,'2',true,false);setPanelPrefs(e,{roundedCornersEnabled:true,cornerRadius:12},'2');
    assert.ok(first.style.includes('border-radius-topright: 12px;'));
    left.panelPosition=0;left.actor.set_size(1920,40);left.actor.set_position(0,0);
    e.ext._syncAllPanels(true);
    assert.ok(first.style.includes('border-radius-bottomleft: 12px;'),'horizontal left edge should receive left corner pair');
    assert.ok(!first.style.includes('border-radius-topright: 12px;'),'old vertical top-edge style must not leak into new orientation');
    assert.equal(state(e,'2').lastPanelPosition,'top');
    e.ext.disable();
});

test('2.9.2 right panel recomputes custom geometry after monitor resolution change',()=>{
    const e=environment();const right=addPanel(e,{id:2,monitor:1,position:3});e.setPanels([e.panel,right]);
    e.ext.enable();e.ext._ensurePanelProfiles(false);setPanelEnabled(e,'2',true,false);
    setPanelPrefs(e,{customWidthEnabled:true,widthMode:'fixed',widthPixels:600,alignment:'center',edgeOffsetEnabled:true,edgeMargin:10},'2');
    assert.equal(right.actor.x,3790);
    e.globalObj.display.get_monitor_geometry=i=>i===0?{x:0,y:0,width:1920,height:1080}:{x:1920,y:0,width:1600,height:900};
    e.main.layoutManager.emit('monitors-changed');
    assert.equal(state(e,'2').geometryApplied,false);
    assert.equal(helper(e).some(x=>x.actor.name==='adaptive-panel-strut-2'),false,'old monitor reservations are removed immediately');
    const settle=e.ext._nativeInteractionCoordinator.panelTopologySettleSourceId;const settleSource=e.sources.get(settle);assert.ok(settleSource);e.sources.delete(settle);assert.equal(settleSource.fn(),false);
    assert.ok(e.ext._nativeInteractionCoordinator.rebuildSourceId>0);
    const source=e.sources.get(e.ext._nativeInteractionCoordinator.rebuildSourceId);assert.ok(source);e.sources.delete(e.ext._nativeInteractionCoordinator.rebuildSourceId);assert.equal(source.fn(),false);
    assert.equal(right.actor.x,3470);assert.equal(right.actor.height,600);assert.equal(right.actor.y,150);
    const h=helper(e).find(x=>x.actor.name==='adaptive-panel-strut-2').actor;
    assert.equal(h.x,3470);assert.equal(h.width,50);assert.equal(h.height,900);
    e.ext.disable();
});

test('replacement panel actors retire geometry jobs without letting stale callbacks cancel the new repair',()=>{
    const e=environment();e.ext.enable();setPanelPrefs(e,{customWidthEnabled:true,widthMode:'fixed',widthPixels:420});
    const observer=e.ext._panelRuntimeObserver;
    e.actor.width=800;e.actor.emit('notify::width');
    const oldId=observer.geometrySettleIds.get('1'),oldSource=e.sources.get(oldId);assert.ok(oldSource);
    observer.scheduleContentSettle('1');
    const contentId=observer._contentSettleIds.get('1');assert.ok(e.sources.has(contentId));
    const replacement=new Actor({x:0,y:1040,width:1920,height:40});
    e.layout.removeChrome(e.actor);e.layout.addChrome(replacement,{affectsStruts:true});
    e.panel.actor=replacement;e.ext._syncAllPanels(true);
    assert.equal(replacement.width,420);assert.equal(e.sources.has(oldId),false,'actor rebind cancels the old geometry job');
    assert.equal(e.sources.has(contentId),false,'actor rebind cancels the old content job');
    replacement.width=850;replacement.emit('notify::width');
    const newId=observer.geometrySettleIds.get('1'),newSource=e.sources.get(newId);assert.ok(newSource);assert.notEqual(newId,oldId);
    assert.equal(oldSource.fn(),false,'a delivered retired callback is inert');
    assert.equal(observer.geometrySettleIds.get('1'),newId,'the old callback cannot erase the new generation job');
    assert.ok(observer._geometryRepairs.has('1'),'the new generation keeps its coalescing latch');
    e.sources.delete(newId);assert.equal(newSource.fn(),false);
    assert.equal(replacement.width,420,'the new generation repairs its own drift');
    assert.equal(observer.geometrySettleIds.has('1'),false);assert.equal(observer._geometryRepairs.has('1'),false);
    e.ext.disable();assert.equal(e.sources.size,0);assert.equal(e.errors.length,0);
});

test('monitor changes retire pending geometry repairs before they move the dock outside the new screen',()=>{
    for(const fallback of [false,true]){
        const e=environment();
        if(fallback){
            const connect=e.layout.connect.bind(e.layout);
            e.layout.connect=(signal,callback)=>{if(signal==='monitors-changed')throw new Error('optional layout signal unavailable');return connect(signal,callback);};
        }
        e.ext.enable();setPanelPrefs(e,{customWidthEnabled:true,widthMode:'fixed',widthPixels:600,alignment:'center'});
        assert.equal(e.actor.y,1040);
        e.globalObj.display.get_monitor_geometry=()=>({x:100,y:0,width:1600,height:900});
        // Native PanelManager runs first and emits position notifications before our monitor handler.
        e.panel._moveResizePanel();e.actor.emit('notify::y');
        assert.equal(e.actor.y,860);assert.ok(e.ext._panelRuntimeObserver.geometrySettleIds.has('1'));
        assert.deepEqual([e.actor.x,e.actor.y,e.actor.width,e.actor.height],[100,860,1600,40],'a changed monitor invalidates the guard before the topology handler runs');
        (fallback?e.globalObj.display:e.layout).emit('monitors-changed');
        assert.equal(state(e).geometryApplied,false);assert.equal(state(e).lastDesiredGeometryRect,null);
        assert.ok(e.ext._panelOwnership.nativeReasons.includes('panel-topology'));
        settleGeometry(e);e.flush();
        assert.equal(e.actor.y,860,'the queued 16ms repair must not restore the old off-screen Y=1040');
        e.actor.set_position(100,860);
        assert.equal(e.actor.x,100,'native placement remains authoritative during monitor reconstruction');
        const settle=e.ext._nativeInteractionCoordinator.panelTopologySettleSourceId,settleSource=e.sources.get(settle);assert.ok(settleSource);e.sources.delete(settle);assert.equal(settleSource.fn(),false);
        const rebuild=e.ext._nativeInteractionCoordinator.rebuildSourceId,rebuildSource=e.sources.get(rebuild);assert.ok(rebuildSource);e.sources.delete(rebuild);assert.equal(rebuildSource.fn(),false);
        assert.deepEqual([e.actor.x,e.actor.y,e.actor.width,e.actor.height],[600,860,600,40]);
        e.ext.disable();assert.equal(e.sources.size,0);assert.equal(e.errors.length,0);
    }
});

test('2.9.2 same panelId moving to another monitor invalidates old helper geometry',()=>{
    const e=environment();const right=addPanel(e,{id:2,monitor:1,position:3});e.setPanels([e.panel,right]);
    e.ext.enable();e.ext._ensurePanelProfiles(false);setPanelEnabled(e,'2',true,false);
    setPanelPrefs(e,{customWidthEnabled:true,widthMode:'fixed',widthPixels:500,edgeOffsetEnabled:true,edgeMargin:9},'2');
    const before=helper(e).find(x=>x.actor.name==='adaptive-panel-strut-2').actor;assert.equal(before.x,3791);
    right.monitorIndex=0;e.ext._syncAllPanels(true);
    assert.equal(right.actor.x,1871);const after=helper(e).find(x=>x.actor.name==='adaptive-panel-strut-2').actor;
    assert.notEqual(after,before);assert.equal(after.x,1871);assert.equal(state(e,'2').lastMonitorIndex,0);
    e.ext.disable();
});



test('2.9.3 event scheduler coalesces dirty requests and reports avoided work',()=>{
    const e=environment();e.ext.enable();const base=e.ext._metrics.syncPasses;
    for(let i=0;i<100;i++)e.ext._queueUpdate();
    assert.equal([...e.sources.values()].filter(s=>s.idle).length,1);
    e.flush();
    assert.equal(e.ext._metrics.syncPasses,base+1);
    assert.ok(e.ext._metrics.coalescedUpdates>=99);
    assert.ok(e.ext._metrics.geometryWritesAvoided>0);
    assert.ok(e.ext._metrics.styleWritesAvoided>0);
    e.ext.disable();
});

test('2.9.3 window snapshot scans active workspace once for multiple panels',()=>{
    const e=environment();const top=addPanel(e,{id:2,monitor:0,position:0});e.setPanels([e.panel,top]);
    e.ext.enable();e.ext._ensurePanelProfiles(false);setPanelEnabled(e,'2',true,false);
    e.workspace.windows=[new Window({monitor:0}),maxWindow(0)];
    let scans=0;const original=e.workspace.list_windows.bind(e.workspace);e.workspace.list_windows=()=>{scans++;return original();};
    e.ext._syncAllPanels(false);
    assert.equal(scans,1,'one workspace enumeration must feed all panels in a sync pass');
    assert.equal(state(e,'1').largeWindow.maximized,true);assert.equal(state(e,'2').largeWindow.maximized,true);
    e.ext.disable();
});

test('2.9.3 panel-local dirty event updates only the affected panel',()=>{
    const e=environment();const top=addPanel(e,{id:2,monitor:0,position:0});e.setPanels([e.panel,top]);
    e.ext.enable();e.ext._ensurePanelProfiles(false);setPanelEnabled(e,'2',true);const ids=[];
    const original=e.ext._panelSyncCoordinator.syncPanel;e.ext._panelSyncCoordinator.syncPanel=function(panel,force,mask){ids.push(String(panel.panelId));return original.call(this,panel,force,mask);};
    top.actor.x+=5;top.actor.emit('allocation-changed');settleGeometry(e,'2');e.flush();
    assert.deepEqual(ids,['2']);
    e.ext.disable();
});

test('2.13.14 signal hardening keeps minimal Clutter geometry coverage and content watches zone-root-only',()=>{
    const e=environment();const left=addPanel(e,{id:2,monitor:0,position:2});e.setPanels([e.panel,left]);
    const a=new Actor(),b=new Actor(),c=new Actor(),nested=new Actor();b.children=[nested];
    left._leftBox=a;left._centerBox=b;left._rightBox=c;
    e.ext.enable();e.ext._ensurePanelProfiles(false);setPanelEnabled(e,'2',true,false);
    setPanelPrefs(e,{customWidthEnabled:true,widthMode:'content'},'2');

    const panelPairs=e.ext._signalRegistry.groups.get('panel:2')||[];
    const panelSignals=panelPairs.filter(pair=>pair[0]===left.actor).map(pair=>left.actor._signals.get(pair[1])?.name).filter(Boolean);
    assert.equal(panelSignals.filter(name=>name==='allocation-changed').length,1,'panel actor must retain allocation coverage');
    assert.equal(panelSignals.includes('notify::allocation'),false,'notify::allocation remains redundant with allocation-changed');
    for(const name of ['notify::x','notify::y','notify::width','notify::height'])
        assert.equal(panelSignals.filter(signal=>signal===name).length,1,`${name} is required for direct Clutter geometry mutation coverage`);

    const roots=e.ext._panelRuntimeObserver.contentActorsByPanel.get('2');
    assert.deepEqual(new Set(roots),new Set([a,b,c]));
    assert.equal(e.ext._panelRuntimeObserver.watchedPanelContentActors.has(nested),false,'nested applet actors must not be recursively watched');
    const contentPairs=e.ext._signalRegistry.groups.get('content:2')||[];
    assert.equal(contentPairs.length,12,'three zone roots x insertion, removal, allocation and hidden-panel relayout');
    e.ext.disable();
});

test('switching content sizing off drops allocation watches and keeps applet insertion watches',()=>{
    const e=environment();const left=addPanel(e,{id:2,monitor:0,position:2});e.setPanels([e.panel,left]);
    const a=new Actor(),b=new Actor(),c=new Actor();left._leftBox=a;left._centerBox=b;left._rightBox=c;
    e.ext.enable();e.ext._ensurePanelProfiles(false);setPanelEnabled(e,'2',true,false);
    setPanelPrefs(e,{customWidthEnabled:true,widthMode:'content'},'2');
    assert.ok(e.ext._panelRuntimeObserver.contentActorsByPanel.get('2').size>=3);assert.ok(e.ext._signalRegistry.groups.has('content:2'));
    setPanelPrefs(e,{widthMode:'fixed',widthPixels:500},'2');
    const pairs=e.ext._signalRegistry.groups.get('content:2');
    assert.equal(pairs.length,6);
    for (const [actor, id] of pairs)
        assert.ok(['actor-added','actor-removed'].includes(actor._signals.get(id).name));
    setPanelEnabled(e,'2',false);
    assert.equal(e.ext._signalRegistry.groups.has('content:2'),false);
    e.ext.disable();
});

test('2.9.3 reservation helper is reused and resized instead of churned',()=>{
    const e=environment();floating(e);const before=helper(e)[0].actor;const creates=e.ext._metrics.strutCreates;
    setPanelPrefs(e,{edgeMargin:14});
    const after=helper(e)[0].actor;
    assert.equal(after,before,'same helper actor should survive geometry-only reservation updates');
    assert.equal(e.ext._metrics.strutCreates,creates);assert.ok(e.ext._metrics.strutUpdates>=1);
    e.ext.disable();
});

test('2.9.3 external Cinnamon geometry divergence self-heals without polling',()=>{
    const e=environment();e.ext.enable();setPanelPrefs(e,{customWidthEnabled:false,edgeOffsetEnabled:true,edgeMargin:8,adaptiveAttachEnabled:false,adaptiveFullPanelEnabled:false});
    assert.equal(e.actor.y,1032);const before=e.ext._metrics.selfHeals;
    e.actor.y=1040;e.actor.emit('allocation-changed');settleGeometry(e);e.flush();
    assert.equal(e.actor.y,1032);assert.ok(e.ext._metrics.selfHeals>before);
    assert.equal(state(e).diagnostics.integrityOk,true);
    e.ext.disable();
});

test('2.9.3 per-panel signal groups are cleaned when a profile is disabled',()=>{
    const e=environment();const p2=addPanel(e,{id:2,monitor:1,position:0});e.setPanels([e.panel,p2]);
    e.ext.enable();e.ext._ensurePanelProfiles(false);setPanelEnabled(e,'2',true);
    assert.ok(e.ext._signalRegistry.groups.has('panel:2'));
    setPanelEnabled(e,'2',false);
    assert.equal(e.ext._signalRegistry.groups.has('panel:2'),false);assert.equal(e.ext._panelRuntimeObserver.panelActorById.has('2'),false);
    e.ext.disable();
});

test('2.9.3 diagnostics publish performance counters and panel integrity',()=>{
    const e=environment();e.ext.enable();e.ext._syncAllPanels(false);
    const diagnosticSource=e.sources.get(e.ext._diagnosticsWriter.pendingSourceId);assert.ok(diagnosticSource);e.sources.delete(e.ext._diagnosticsWriter.pendingSourceId);assert.equal(diagnosticSource.fn(),false);
    const file=Object.keys(e.written).find(x=>x.endsWith('adaptive-panel@mykesarria-state.json'));assert.ok(file);
    const d=JSON.parse(e.written[file]);
    assert.equal(d.updateMode.periodicPolling,false);assert.ok(d.performance.syncPasses>=1);
    assert.equal(d.updateMode.nativeAutohideBridgedPanels,0);
    assert.equal(d.integrity.ok,true);assert.equal(d.panels[0].integrityOk,true);
    assert.ok(Object.prototype.hasOwnProperty.call(d.performance,'geometryWritesAvoided'));
    e.ext.disable();
});

test('D-Bus diagnostics skip the state file and the editor queries only the requested radius',()=>{
    const e=environment(), gio=e.imports.gi.Gio, bus={};
    let endpoint, unexports=0, radiusReads=[], dndScans=0, windowDetails=[];
    gio.DBus={session:bus};
    gio.DBusExportedObject={wrapJSObject:(xml,methods)=>{
        assert.match(xml,/GetApplicationRadiusLimit/);
        endpoint=methods;
        return {export:(connection,path)=>{
            assert.equal(connection,bus);
            assert.equal(path,'/org/Cinnamon/AdaptivePanel');
        },unexport:()=>{unexports++;}};
    }};
    const adapter=e.load('cinnamonAdapter');
    const inspect=adapter.getPanelDndDiagnostics;
    adapter.getPanelDndDiagnostics=panel=>{dndScans++;return inspect(panel);};
    let limit=19;
    e.ext._styleEngine.applicationRadiusLimit=panelId=>{radiusReads.push(panelId);return limit;};
    e.ext.enable();
    e.ext._rounder={getDiagnostics:detailed=>{windowDetails.push(detailed);return {windows:[]};},destroy:()=>{}};
    e.ext._syncAllPanels(false);
    assert.equal(e.ext._diagnosticsWriter.pendingSourceId,0);e.flush();
    assert.equal(e.getWriteCount(),0,'the state file is only a fallback for a missing D-Bus endpoint');
    assert.equal(radiusReads.length,0);
    assert.equal(dndScans,0);
    assert.equal(windowDetails.length,0);
    assert.equal(endpoint.GetApplicationRadiusLimit('1'),19);
    limit=23.5;
    assert.equal(endpoint.GetApplicationRadiusLimit('1'),23.5,'radius requests read the current allocation');
    assert.equal(endpoint.GetApplicationRadiusLimit('disabled'),0);
    assert.deepEqual(radiusReads,['1','1']);
    assert.equal(dndScans,0);
    const detailed=JSON.parse(endpoint.GetDiagnostics());
    assert.equal(detailed.diagnosticsMode,'detailed');
    assert.equal(detailed.panels[0].applicationRadiusLimit,23.5);
    assert.equal(detailed.panelEditDnd.length,1);
    assert.equal(dndScans,1);
    assert.equal(windowDetails.length,1);
    e.ext.disable();
    assert.equal(unexports,1);
    assert.equal(e.sources.size,0);
});

test('2.9.4 native vertical panel fits between horizontal panels on the same monitor',()=>{
    const e=environment();const top=addPanel(e,{id:2,monitor:0,position:0,height:32});const left=addPanel(e,{id:3,monitor:0,position:2});e.setPanels([e.panel,top,left]);
    e.ext.enable();e.ext._ensurePanelProfiles(false);setPanelEnabled(e,'3',true,false);setPanelPrefs(e,{customWidthEnabled:false,edgeOffsetEnabled:false},'3');
    assert.equal(left.actor.x,0);assert.equal(left.actor.y,32);assert.equal(left.actor.width,40);assert.equal(left.actor.height,1008);
    // Losing runtime geometry state must still self-heal to Cinnamon's mixed-panel rectangle.
    left.actor.set_position(0,0);left.actor.set_size(40,1080);state(e,'3').geometryApplied=false;e.ext._syncAllPanels(false);
    assert.equal(left.actor.y,32);assert.equal(left.actor.height,1008);e.ext.disable();
});

test('2.9.4 vertical floating and full modes stay inside Cinnamon native vertical span',()=>{
    const e=environment();const top=addPanel(e,{id:2,monitor:0,position:0,height:32});const left=addPanel(e,{id:3,monitor:0,position:2});e.setPanels([e.panel,top,left]);
    e.ext.enable();e.ext._ensurePanelProfiles(false);setPanelEnabled(e,'3',true,false);
    setPanelPrefs(e,{customWidthEnabled:false,edgeOffsetEnabled:true,edgeMargin:8,adaptiveAttachEnabled:false,adaptiveFullPanelEnabled:false},'3');
    assert.equal(left.actor.x,8);assert.equal(left.actor.y,32);assert.equal(left.actor.height,1008);
    setPanelPrefs(e,{customWidthEnabled:true,widthMode:'fixed',widthPixels:500,alignment:'center',adaptiveFullPanelEnabled:true},'3',false);
    const w=maxWindow(0);e.workspace.windows=[w];e.ext._windowTracker.watchWindow(w);e.ext._syncAllPanels(true);
    assert.equal(left.actor.x,0);assert.equal(left.actor.y,32);assert.equal(left.actor.height,1008);assert.equal(state(e,'3').fullPanelMode,true);e.ext.disable();
});

test('2.9.4 moving a maximized window refreshes source and destination monitors through the event scheduler',()=>{
    const e=environment();const p2=addPanel(e,{id:2,monitor:1,position:1});e.setPanels([e.panel,p2]);const w=maxWindow(0);e.workspace.windows=[w];
    e.ext.enable();e.ext._ensurePanelProfiles(false);setPanelEnabled(e,'2',true,false);
    const prefs={customWidthEnabled:true,widthMode:'fixed',widthPixels:800,adaptiveFullPanelEnabled:true,edgeOffsetEnabled:true,edgeMargin:8};
    setPanelPrefs(e,prefs,'1',false);setPanelPrefs(e,prefs,'2',false);e.ext._windowTracker.watchWindow(w);e.ext._syncAllPanels(true);
    assert.equal(state(e,'1').fullPanelMode,true);assert.equal(state(e,'2').fullPanelMode,false);
    w.monitor=1;w.frame={x:1920,y:0,width:1920,height:1040};w.buffer={...w.frame};w.emit('position-changed');e.flush();
    assert.equal(state(e,'1').fullPanelMode,false,'source monitor must leave full mode');
    assert.equal(state(e,'2').fullPanelMode,true,'destination monitor must enter full mode');e.ext.disable();
});

test('2.9.4 diagnostic snapshots are throttled instead of synchronously written per sync',()=>{
    const e=environment();e.ext.enable();
    for(let i=0;i<20;i++)e.ext._syncAllPanels(false);
    assert.equal(e.getWriteCount(),0,'pending diagnostic batch must not perform synchronous writes');
    const firstId=e.ext._diagnosticsWriter.pendingSourceId;const first=e.sources.get(firstId);assert.ok(first);e.sources.delete(firstId);assert.equal(first.fn(),false);assert.equal(e.getWriteCount(),1);
    for(let i=0;i<20;i++)e.ext._syncAllPanels(false);
    assert.equal(e.getWriteCount(),1);const secondId=e.ext._diagnosticsWriter.pendingSourceId;const second=e.sources.get(secondId);assert.ok(second);e.sources.delete(secondId);assert.equal(second.fn(),false);assert.equal(e.getWriteCount(),2);
    e.ext.disable();
});

test('2.9.4 window rounder changes dirty diagnostics only, without panel traversal',()=>{
    const e=environment();e.ext.enable();const panelSyncs=e.ext._metrics.panelSyncs,geometry=e.ext._metrics.geometryWrites,styles=e.ext._metrics.styleWrites,snapshots=e.ext._metrics.windowSnapshotBuilds;e.ext.windowCornersEnabled=true;e.ext._syncWindowRounder();assert.ok(e.ext._rounder);
    e.ext._rounder._onChanged();e.flush();
    assert.equal(e.ext._metrics.panelSyncs,panelSyncs);assert.equal(e.ext._metrics.geometryWrites,geometry);assert.equal(e.ext._metrics.styleWrites,styles);assert.equal(e.ext._metrics.windowSnapshotBuilds,snapshots);
    assert.equal(e.ext._updateScheduler.pendingGlobalDirtyMask,0);assert.equal(e.errors.length,0);e.ext.disable();
});

test('window corner settings reconfigure the rounder without a panel pass',()=>{
    const e=environment();e.ext.enable();e.flush();
    const passes=e.ext._metrics.syncPasses,panels=e.ext._metrics.panelSyncs;
    e.ext.settings.setExternalValue('window-corners-enabled',true);assert.ok(e.ext._rounder);
    const applied=[],configure=e.ext._rounder.configure.bind(e.ext._rounder);
    e.ext._rounder.configure=options=>{applied.push([options.radius,options.exclude]);configure(options);};
    e.ext.settings.setExternalValue('window-corner-radius',20);
    e.ext.settings.setExternalValue('window-corners-exclude','firefox');
    assert.deepEqual(applied,[[20,''],[20,'firefox']]);
    assert.ok(e.ext._diagnosticsWriter.pendingSourceId,'diagnostics still learn about the change');
    e.flush();
    assert.equal(e.ext._metrics.syncPasses,passes);assert.equal(e.ext._metrics.panelSyncs,panels);
    e.ext.settings.setExternalValue('window-corners-enabled',false);assert.equal(e.ext._rounder,null);
    assert.equal(e.errors.length,0);e.ext.disable();
});

test('2.9.3 stress: repeated maximize, restore and dirty bursts leave one helper and no pending work',()=>{
    const e=environment();floating(e);const w=maxWindow();e.workspace.windows=[w];e.ext._windowTracker.watchWindow(w);
    for(let i=0;i<100;i++){
        const max=i%2===0;w.maximized_horizontally=max;w.maximized_vertically=max;w.emit('size-changed');
        for(let n=0;n<5;n++)e.ext._queueUpdate();e.flush();
        assert.equal(helper(e).length,1);
    }
    assert.equal(e.ext._updateScheduler.pendingIdleUpdate,false);assert.equal(e.ext._updateScheduler.pendingGlobalDirtyMask,0);assert.equal(e.ext._updateScheduler.pendingPanelDirtyCount,0);
    assert.equal(e.errors.length,0);e.ext.disable();assert.equal(helper(e).length,0);assert.equal(e.sources.size,0);
});

test('enable reads an already shown desktop without confusing an open Overview or an empty workspace',()=>{
    for(const scenario of ['desktop','overview','empty']){
        const e=environment();delete e.workspace.get_showing_desktop;
        if(scenario!=='empty'){
            const w=maxWindow();w.showing=false;e.workspace.windows=[w];
        }
        e.main.overview.visible=scenario==='overview';
        e.ext.enable();
        setPanelPrefs(e,{customWidthEnabled:true,widthMode:'fixed',widthPixels:900,adaptiveFullPanelEnabled:true},'1',false);
        e.ext._syncAllPanels(true);
        assert.equal(e.ext._windowTracker.showingDesktopActive,scenario==='desktop');
        if(scenario!=='overview'){
            assert.equal(state(e).fullPanelMode,false);
            assert.equal(e.actor.width,900);
        }
        e.ext.disable();assert.equal(e.sources.size,0);assert.equal(e.errors.length,0);
    }
});

test('an empty Show Desktop transition recovers when the first window is shown',()=>{
    const e=environment();delete e.workspace.get_showing_desktop;e.ext.enable();
    setPanelPrefs(e,{customWidthEnabled:true,widthMode:'fixed',widthPixels:900,adaptiveFullPanelEnabled:true});
    e.globalObj.workspace_manager.emit('showing-desktop-changed');e.flush();
    const win=maxWindow();win.showing=false;e.workspace.windows=[win];
    e.globalObj.display.emit('window-created',win);e.flush();
    assert.equal(state(e).fullPanelMode,false,'a pending or hidden window must not change desktop policy');
    win.showing=true;e.globalObj.window_manager.emit('map');e.flush();
    assert.equal(e.ext._windowTracker.showingDesktopActive,false);
    assert.equal(state(e).fullPanelMode,true);
    e.ext.disable();assert.deepEqual(e.errors,[]);
});

test('the embedded bar follows contact across the Lenovo edge without moving either layout',()=>{
    const e=environment(),dock=addPanel(e,{id:2,monitor:1,position:1,height:72}),bar=addPanel(e,{id:3,monitor:1,position:0,height:30});
    e.setPanels([e.panel,dock,bar]);e.settings.values['panels-autohide']=['1:false','2:intel','3:false'];
    const zone=new Actor();zone.get_preferred_width=()=>[391,391];dock._centerBox=zone;dock.actor.add_child(zone);
    const win=new Window({monitor:0,frame:{x:1300,y:6,width:600,height:180}});e.workspace.windows=[win];
    e.ext.enable();setPanelEnabled(e,'2',true,false);setPanelEnabled(e,'3',true,false);
    setPanelPrefs(e,{customHeightEnabled:true,panelHeight:46,customWidthEnabled:true,widthMode:'percent',widthPercent:100,sideMargin:8,edgeOffsetEnabled:true,edgeMargin:4},'1',false);
    setPanelPrefs(e,{customWidthEnabled:true,widthMode:'content',contentPadding:0,sideMargin:16,edgeOffsetEnabled:true,edgeMargin:24},'2',false);
    setPanelPrefs(e,{customWidthEnabled:true,widthMode:'percent',widthPercent:100,sideMargin:6,edgeOffsetEnabled:true,edgeMargin:6,normalOpacity:85},'3');
    const geometry=()=>[e.actor,dock.actor,bar.actor].map(a=>[a.x,a.y,a.width,a.height]);
    const initial=geometry();assert.deepEqual(initial,[[8,1030,1904,46],[2685,984,391,72],[1926,6,1908,30]]);
    for(const [x,opacity] of [[1570,95],[1300,85]]){
        win.frame={...win.frame,x};win.emit('position-changed');e.flush();
        assert.equal(state(e,'3').diagnostics.opacity,opacity);
        assert.equal(state(e,'3').diagnostics.fullscreenWindow,false);
        assert.deepEqual(geometry(),initial);
    }
    e.ext.disable();assert.deepEqual(e.errors,[]);
});

test('disable during monitor changes restores retained applets, even when one panel cleanup fails',()=>{
    const e=environment(),second=addPanel(e,{id:2,monitor:1,position:1});e.setPanels([e.panel,second]);
    const zone=new Actor({x:800,y:0,width:200,height:40}),calendar=new Actor({width:90,height:40,styleClass:'applet-box'});
    calendar._applet={_uuid:'calendar@cinnamon.org'};calendar.set_style('padding: 3px;');
    second._centerBox=zone;zone.add_child(calendar);second.actor.add_child(zone);
    e.ext.enable();setPanelEnabled(e,'2',true);
    setPanelPrefs(e,{panelItemBackgroundRadius:12,customWidthEnabled:true,widthPercent:72},'2');
    assert.match(calendar.style,/border-radius: 12px/);
    e.layout.emit('monitors-changed');assert.ok(e.ext._nativeInteractionCoordinator.panelTopologySettleSourceId);
    const original=e.ext._styleEngine.restorePanel.bind(e.ext._styleEngine),settings=e.ext.settings;
    e.ext._styleEngine.restorePanel=(panel,s)=>{
        if(panel.panelId===1)throw Error('simulated actor failure');
        original(panel,s);
    };
    e.ext.disable();
    assert.equal(calendar.style,'padding: 3px;');assert.equal(second.actor.width,1920);
    assert.equal(settings.finalized,true);assert.equal(e.ext.settings,null);assert.equal(e.sources.size,0);
    assert.equal(e.errors.length,1);assert.match(e.errors[0],/panel 1 cleanup failed/);
});

test('a refused native overlap change reports failure and retries on geometry sync',()=>{
    const e=environment();e.ext.enable();
    const original=e.chrome.modifyActorParams;
    e.chrome.modifyActorParams=()=>{throw Error('native API unavailable');};
    setPanelPrefs(e,{overlapControlEnabled:true,allowWindowOverlap:true});
    const native=e.chrome._trackedActors.find(info=>info.actor===e.actor);
    assert.equal(native.affectsStruts,true);assert.notEqual(state(e).diagnostics.reservationMode,'overlap');
    assert.ok(state(e).diagnostics.integrityWarnings.includes('native-strut-update-failed'));
    e.chrome.modifyActorParams=original;e.ext._syncAllPanels(true);
    assert.equal(native.affectsStruts,false);assert.equal(state(e).diagnostics.reservationMode,'overlap');
    assert.equal(state(e).diagnostics.integrityOk,true);e.ext.disable();
});

test('a failed window effect removes its listeners after deferred cleanup',()=>{
    const {e,actor,r}=cornerTestEnvironment();let changes=0;r._onChanged=()=>changes++;
    const stale=[...e.globalObj.display._signals.values()].find(s=>s.name==='workareas-changed').cb;
    r._fail('simulated paint failure');assert.equal(actor.effects.size,1,'cleanup waits for the paint stack');
    e.flush();assert.equal(r.getDiagnostics().status,'unavailable');assert.equal(actor.effects.size,0);
    assert.equal(r._signals.length,0);assert.equal(changes,1);
    stale();e.globalObj.display.emit('workareas-changed');e.flush();assert.equal(changes,1);
    r.destroy();assert.equal(e.sources.size,0);
});

test('enable during an already open Overview or Expo preserves shell ownership until hidden',()=>{
    for(const view of ['overview','expo']){
        const e=environment();e.main[view].visible=true;e.ext.enable();
        assert.ok(e.ext._panelOwnership.nativeReasons.includes(`shell:${view}`));
        assert.equal(e.ext._panelStates.size,0,'cold enable defers native panel changes during the shell view');
        e.main[view].visible=false;e.main[view].emit('hidden');
        const id=e.ext._nativeInteractionCoordinator.shellSettleSourceId,s=e.sources.get(id);assert.ok(s);
        e.sources.delete(id);assert.equal(s.fn(),false);e.flush();
        assert.equal(e.ext._panelOwnership.authority,'adaptive');assert.equal(e.ext._panelStates.size,1);
        e.ext.disable();assert.equal(e.sources.size,0);assert.equal(e.errors.length,0);
    }
});

test('2.13.16 real MetaWorkspace show-desktop signal restores custom width and height',()=>{
    const e=environment();e.ext.enable();
    setPanelPrefs(e,{customHeightEnabled:true,panelHeight:56,customWidthEnabled:true,widthMode:'fixed',widthPixels:900,alignment:'center',sideMargin:12,edgeOffsetEnabled:true,edgeMargin:8,adaptiveFullPanelEnabled:true},'1',false);
    const w=maxWindow();e.workspace.windows=[w];
    // Real Meta.Workspace does not expose get_showing_desktop/showing_desktop.
    delete e.workspace.get_showing_desktop;
    delete e.workspace.showing_desktop;
    e.ext._syncAllPanels(true);
    assert.equal(state(e).fullPanelMode,true);
    assert.deepEqual({x:e.actor.x,y:e.actor.y,width:e.actor.width,height:e.actor.height},{x:0,y:1024,width:1920,height:56});

    // Muffin's showing-desktop state makes normal windows logically invisible
    // and emits only WorkspaceManager::showing-desktop-changed.
    w.showing=false;
    e.globalObj.workspace_manager.emit('showing-desktop-changed');
    e.flush();
    assert.equal(state(e).fullPanelMode,false);
    assert.deepEqual({x:e.actor.x,y:e.actor.y,width:e.actor.width,height:e.actor.height},{x:510,y:1016,width:900,height:56});

    w.showing=true;
    e.globalObj.workspace_manager.emit('showing-desktop-changed');
    e.flush();
    assert.equal(state(e).fullPanelMode,true);
    e.ext.disable();
});

test('restoration matrix: internal settings writes and external notifications follow Cinnamon semantics',()=>{
    const e=environment(),background=maxWindow();e.workspace.windows=[background];e.ext.enable();
    setPanelPrefs(e,{customWidthEnabled:true,widthMode:'fixed',widthPixels:420,edgeOffsetEnabled:true,edgeMargin:12,adaptiveFullPanelEnabled:false});
    const doc=JSON.parse(e.ext.panelProfilesJson);doc.profiles['1'].values.adaptiveFullPanelEnabled=true;
    e.ext.settings.setValue('panel-profiles-json',JSON.stringify(doc));
    assert.equal(e.ext._profilesDoc.profiles['1'].values.adaptiveFullPanelEnabled,false,'an internal cache/file write must not invent a settings callback');
    assert.equal(state(e).fullPanelMode,false);
    doc.profiles['1'].values.widthPixels=500;const raw=JSON.stringify(doc);
    e.ext.settings.setExternalValue('panel-profiles-json',raw);assert.equal(state(e).fullPanelMode,true);
    const passes=e.ext._metrics.syncPasses;e.ext.settings.setExternalValue('panel-profiles-json',raw);
    assert.equal(e.ext._metrics.syncPasses,passes,'an unchanged external value must not trigger another profile pass');
    e.ext.disable();assert.equal(e.sources.size,0);assert.equal(e.errors.length,0);
});

test('restoration matrix: native show-desktop and workspace signals restore the destination policy',()=>{
    for(const desktopFirst of [false,true]){
    const e=environment(),a=maxWindow(),b=maxWindow();b.workspace=1;
    delete e.workspace.get_showing_desktop;e.workspace.windows=[a,b];e.ext.enable();
    setPanelPrefs(e,{customWidthEnabled:true,widthMode:'fixed',widthPixels:420,edgeOffsetEnabled:true,edgeMargin:12,adaptiveFullPanelEnabled:true});
    a.showing=false;e.globalObj.workspace_manager.emit('showing-desktop-changed');e.flush();
    assert.equal(state(e).fullPanelMode,false);
    const change=index=>{
        e.globalObj.window_manager.emit('switch-workspace');e.workspace.index=index;
        // Muffin emits showing-desktop-changed as the active workspace changes.
        for(const name of desktopFirst?['showing-desktop-changed','active-workspace-changed']:['active-workspace-changed','showing-desktop-changed'])
            e.globalObj.workspace_manager.emit(name);
        e.globalObj.window_manager.emit('switch-workspace-complete');
        const id=e.ext._nativeInteractionCoordinator.workspaceSettleSourceId,source=e.sources.get(id);assert.ok(source);e.sources.delete(id);source.fn();e.flush();
    };
    change(1);assert.equal(state(e).fullPanelMode,true,'a maximized window on the destination workspace must restore the panel');
    change(0);assert.equal(state(e).fullPanelMode,false,'the source workspace is still showing its desktop');
    a.showing=true;e.globalObj.workspace_manager.emit('showing-desktop-changed');e.flush();assert.equal(state(e).fullPanelMode,true);
    e.ext.disable();assert.equal(e.sources.size,0);assert.equal(e.errors.length,0);
    }
});

test('restoration matrix: native flags and eligibility control adaptation without changing configured thickness',()=>{
    for(const getterOnly of [false,true]){
        const e=environment(),background=new Window(),front=[new Window(),new Window()];let flags=0;
        if(getterOnly){delete background.maximized_horizontally;delete background.maximized_vertically;background.get_maximized=()=>flags;}
        e.workspace.windows=[background,...front];e.ext.enable();
        setPanelPrefs(e,{customHeightEnabled:true,panelHeight:56,customWidthEnabled:true,widthMode:'fixed',widthPixels:420,edgeOffsetEnabled:true,edgeMargin:12,adaptiveFullPanelEnabled:true});
        const saved=JSON.stringify(e.ext._profilesDoc);
        for(const item of [
            {flags:0,expected:false},{flags:1,expected:false},{flags:2,expected:false},{flags:3,expected:true},
            {flags:0,fullscreen:true,expected:true},{flags:3,minimized:true,expected:false},
            {flags:3,monitor:1,expected:false},{flags:3,workspace:1,expected:false},{flags:3,type:4,expected:false}
        ]){
            flags=item.flags;Object.assign(background,{fullscreen:false,minimized:false,monitor:0,workspace:0,type:0,...item});
            if(!getterOnly){background.maximized_horizontally=!!(flags&1);background.maximized_vertically=!!(flags&2);}
            background.frame={x:0,y:0,width:1920,height:1080};
            e.setFocusWindow(front[1]);background.emit('size-changed');e.globalObj.display.emit('notify::focus-window');e.flush();
            assert.equal(state(e).fullPanelMode,item.expected,JSON.stringify(item));
            assert.equal(e.actor.height,56);assert.equal(e.actor.y,item.expected?1024:1012);assert.equal(e.actor.width,item.expected?1920:420);
            assert.equal(JSON.stringify(e.ext._profilesDoc),saved);
        }
        e.ext.disable();assert.deepEqual(e.settings.values['panels-height'],['1:40']);assert.equal(e.sources.size,0);assert.equal(e.errors.length,0);
    }
});

test('restoration matrix: late maximize flags survive foreground bursts and native deferral',()=>{
    for(const event of ['size','focus','restack'])for(const owner of ['none','edit','workspace']){
        const e=environment(),background=new Window(),front=[new Window(),new Window()];
        e.workspace.windows=[background,...front];e.ext.enable();
        setPanelPrefs(e,{customWidthEnabled:true,widthMode:'fixed',widthPixels:420,edgeOffsetEnabled:true,edgeMargin:12,adaptiveFullPanelEnabled:true});
        e.ext._windowTracker.buildSnapshot();assert.equal(state(e).fullPanelMode,false);
        if(owner==='edit')e.settings.set_boolean('panel-edit-mode',true);
        if(owner==='workspace')e.globalObj.window_manager.emit('switch-workspace');
        const dialog=new Window({type:2});e.workspace.windows.push(dialog);e.globalObj.display.emit('window-created',dialog);e.flush();
        e.workspace.windows=e.workspace.windows.filter(w=>w!==dialog);dialog.emit('unmanaging');e.flush();
        e.ext._windowTracker.buildSnapshot();
        background.maximized_horizontally=true;background.maximized_vertically=true;e.setFocusWindow(front[1]);
        if(event==='size')background.emit('size-changed');
        else e.globalObj.display.emit(event==='focus'?'notify::focus-window':'restacked');
        e.flush();
        if(owner==='edit')e.settings.set_boolean('panel-edit-mode',false);
        if(owner==='workspace'){
            e.globalObj.window_manager.emit('switch-workspace-complete');
            const id=e.ext._nativeInteractionCoordinator.workspaceSettleSourceId,source=e.sources.get(id);assert.ok(source);e.sources.delete(id);source.fn();
        }
        e.flush();assert.equal(state(e).fullPanelMode,true);assert.equal(e.actor.y,1040);assert.equal(e.actor.width,1920);
        assert.equal(e.ext._panelOwnership.isCinnamonOwned(),false);
        e.ext.disable();assert.equal(e.sources.size,0);assert.equal(e.errors.length,0);
    }
});

test('restoration matrix: full-panel mode repairs overwritten geometry without overwriting another profile',()=>{
    const e=environment(),p2=addPanel(e,{id:2,monitor:1,position:0}),background=maxWindow();
    e.setPanels([e.panel,p2]);e.workspace.windows=[background];e.ext.enable();setPanelEnabled(e,'2',true);
    const prefs={customHeightEnabled:true,panelHeight:56,customWidthEnabled:true,widthMode:'fixed',widthPixels:420,edgeOffsetEnabled:true,edgeMargin:12,adaptiveFullPanelEnabled:true};
    setPanelPrefs(e,prefs);setPanelPrefs(e,{...prefs,adaptiveFullPanelEnabled:false},'2');
    const other={x:p2.actor.x,y:p2.actor.y,width:p2.actor.width,height:p2.actor.height},saved=JSON.stringify(e.ext._profilesDoc);
    for(let i=0;i<8;i++){
        e.actor.set_size(420,40);e.actor.set_position(750,1028);e.actor.emit('notify::y');settleGeometry(e);e.flush();
        assert.equal(state(e).fullPanelMode,true);assert.deepEqual({x:e.actor.x,y:e.actor.y,width:e.actor.width,height:e.actor.height},{x:0,y:1024,width:1920,height:56});
        assert.deepEqual({x:p2.actor.x,y:p2.actor.y,width:p2.actor.width,height:p2.actor.height},other);
    }
    assert.equal(JSON.stringify(e.ext._profilesDoc),saved);
    e.ext.disable();assert.equal(e.sources.size,0);assert.equal(e.errors.length,0);
});

test('invalid profile updates preserve every panel and leave damaged data untouched',()=>{
    const e=environment();const p2=addPanel(e);e.setPanels([e.panel,p2]);e.ext.enable();
    setPanelEnabled(e,'2',true);setPanelPrefs(e,{widthPercent:83},'2');
    const saved=JSON.stringify(e.ext._profilesDoc);
    for(const raw of ['{invalid json','[]','null','{}','{"profiles":[]}','{"profiles":{"2":{"values":[]}}}']){
        e.ext.settings.setExternalValue('panel-profiles-json',raw);e.ext._ensurePanelProfiles();
        assert.equal(JSON.stringify(e.ext._profilesDoc),saved);
        assert.equal(e.ext.settings.getValue('panel-profiles-json'),raw);
    }
    e.ext.settings.setExternalValue('panel-profiles-json',saved);
    assert.equal(panelProfile(e,'2').values.widthPercent,83);e.ext.disable();
});

test('startup preserves proportional length and malformed documents never migrate over saved data',()=>{
    const e=environment();e.ext.enable();
    setPanelPrefs(e,{customWidthEnabled:true,widthMode:'percent',widthPercent:83,desktopAppletOpacity:42});
    const saved=e.ext.panelProfilesJson;e.ext.disable();
    const restarted=environment();restarted.ext.settings.setExternalValue('panel-profiles-json',saved);restarted.ext.enable();
    assert.equal(panelProfile(restarted).values.widthPercent,83);
    assert.equal(panelProfile(restarted).values.desktopAppletOpacity,42);
    assert.equal(restarted.ext.panelProfilesJson,saved);restarted.ext.disable();
    const damaged=environment();damaged.ext.settings.setExternalValue('panel-profiles-json','{broken');damaged.ext.enable();
    assert.equal(damaged.ext.settings.getValue('panel-profiles-json'),'{broken');
    assert.equal(damaged.ext._panelStates.size,0);damaged.ext.disable();
});

test('surviving desktop applets do not accumulate hover handlers across topology changes',()=>{
    const e=environment(),zone=new Actor(),bar=new Actor({styleClass:'applet-cornerbar'});
    bar._applet={_uuid:'cornerbar@cinnamon.org'};bar.style='padding: 3px;';
    zone.children=[bar];e.actor.children=[zone];e.panel._rightBox=zone;e.ext.enable();
    for(let i=0;i<5;i++){
        e.ext._panelStateManager.prepareTopologyChange();e.ext._syncAllPanels(true);
        assert.equal([...bar._signals.values()].filter(s=>s.name==='notify::hover').length,1);
    }
    e.ext.disable();assert.equal(bar.style,'padding: 3px;');
    const writes=bar.styleWrites;bar.hover=true;bar.emit('notify::hover');
    assert.equal(bar.styleWrites,writes);assert.equal(bar._signals.size,0);
});

test('content-only synchronization attaches standalone hover effects to new apps',()=>{
    const e=environment(),zone=new Actor();e.actor.children=[zone];e.panel._leftBox=zone;
    e.ext.enable();setPanelPrefs(e,{appIconHoverHighlightEnabled:true,windowIndicatorsEnabled:false,appIconHoverAnimationEnabled:false});
    assert.ok(e.ext._panelRuntimeObserver.contentActorsByPanel.has('1'),'hover-only settings must watch newly added apps');
    const item=new Actor({styleClass:'grouped-window-list-item-box bottom'});
    item._delegate={groupState:{metaWindows:[{}],app:{get_id:()=> 'example.desktop'}}};zone.children=[item];
    e.ext._syncAllPanels(false,0,new Map([['1',1|8|16|32]]));
    assert.ok(e.ext._styleEngine._windowIndicators.has(item));
    item.emit('enter-event');assert.ok(item.style.includes('background-color: rgba('));e.ext.disable();
});

test('adding a Corner Bar applies its standalone color and opacity without a resize',()=>{
    const e=environment(),zone=new Actor(),bar=new Actor({styleClass:'applet-cornerbar'});
    e.actor.add_child(zone);e.panel._rightBox=zone;
    bar._applet={_uuid:'cornerbar@cinnamon.org'};
    e.ext.enable();setPanelPrefs(e,{desktopAppletColor:'rgb(24,210,90)',desktopAppletOpacity:42});e.flush();
    const writes=e.ext._metrics.geometryWrites;
    zone.add_child(bar);zone.emit('actor-added',bar);e.flush();
    assert.match(bar.style,/rgba\(24, 210, 90, 0\.420\)/);
    assert.equal(e.ext._metrics.geometryWrites,writes);
    zone.children=[];zone.emit('actor-removed',bar);e.flush();
    assert.equal(e.ext._styleEngine._panelAppletHovers.has(bar),false);
    e.ext.disable();
});

test('disabling rounding removes desktop bar edge radii without losing hover',()=>{
    const e=environment(),zone=new Actor(),bar=new Actor({styleClass:'applet-cornerbar'});
    bar._applet={_uuid:'cornerbar@cinnamon.org'};zone.children=[bar];e.actor.children=[zone];e.panel._rightBox=zone;
    e.ext.enable();setPanelPrefs(e,{roundedCornersEnabled:true,cornerRadius:14});
    assert.ok(bar.get_content() instanceof e.imports.gi.Clutter.Canvas);
    bar.hover=true;bar.emit('notify::hover');setPanelPrefs(e,{roundedCornersEnabled:false});
    assert.ok(!bar.style.includes('border-radius-topright: 14px;'));
    assert.ok(bar.style.includes('1.000'));e.ext.disable();
});

test('content dock follows a centre applet that shrinks, although its zone keeps the same allocation',()=>{
    for(const vertical of [false,true]){
        const e=environment(),axis=vertical?'height':'width',sizes={start:42,center:128,end:38};
        const zone=name=>{const actor=new Actor({x:0,y:0,width:10,height:10});actor.get_preferred_width=actor.get_preferred_height=()=>[0,sizes[name]];return actor;};
        if(vertical){e.panel.panelPosition=2;e.actor.set_size(40,1080);}
        e.panel._leftBox=zone('start');e.panel._centerBox=zone('center');e.panel._rightBox=zone('end');
        e.panel._calcBoxSizes=()=>[0,0];e.ext.enable();
        setPanelPrefs(e,{customWidthEnabled:true,widthMode:'content',contentPadding:16},'1');e.flush();
        // Native allocation asks for the zone boundaries on every relayout of the panel.
        const allocate=()=>Array.from(e.panel._calcBoxSizes(e.actor[axis],40,vertical));
        assert.equal(e.actor[axis],240);const before=allocate();
        const passes=e.ext._metrics.syncPasses;allocate();e.flush();assert.equal(e.ext._metrics.syncPasses,passes,'an unchanged request costs nothing');
        sizes.center=60;assert.deepEqual(allocate(),before,'precondition: no allocation signal can announce the shrink');
        allocate();e.flush();assert.equal(e.actor[axis],172);assert.equal(e.ext._metrics.syncPasses,passes+1,'one pass per change');
        sizes.center=300;allocate();e.flush();assert.equal(e.actor[axis],412);
        sizes.center=9000;allocate();e.flush();const clamped=e.ext._metrics.syncPasses;allocate();allocate();e.flush();
        assert.equal(e.ext._metrics.syncPasses,clamped,'content larger than the monitor cannot loop');
        assert.equal(e.errors.length,0);e.ext.disable();assert.equal(e.sources.size,0);
    }
});

test('a dock that grows for a new window ignores the scroll arrow shown until it fits',()=>{
    // Cinnamon 6.8 window list: [start arrow] [buttons] [end arrow]; an arrow shows while the buttons do not fit.
    for(const vertical of [false,true])for(const scale of [1,2])for(const padding of [0,4,16,24]){
        const e=environment(),axis=vertical?'height':'width',arrow=16*scale;e.globalObj.ui_scale=scale;let content=300;
        const part=(name,visible)=>new Actor({visible,styleClass:`grouped-window-list-scrollbox-${name}`});
        const start=part('button grouped-window-list-scrollbox-button-start',false),end=part('button grouped-window-list-scrollbox-button-end',false);
        for(const button of [start,end])button.get_preferred_width=button.get_preferred_height=()=>[arrow,arrow];
        const list=new Actor(),applet=new Actor(),zone=new Actor(),empty=()=>{const actor=new Actor();actor.get_preferred_width=actor.get_preferred_height=()=>[0,0];return actor;};
        for(const child of [start,part('scrollview',true),end])list.add_child(child);
        applet._applet={_uuid:'grouped-window-list@cinnamon.org'};applet.add_child(list);zone.add_child(applet);
        zone.get_preferred_width=zone.get_preferred_height=()=>{const all=content+(end.visible?arrow:0);return [0,all];};
        if(vertical){e.panel.panelPosition=2;e.actor.set_size(40,1080);}
        e.panel._leftBox=empty();e.panel._centerBox=zone;e.panel._rightBox=empty();e.panel._calcBoxSizes=length=>[0,length];
        e.ext.enable();setPanelPrefs(e,{customWidthEnabled:true,widthMode:'content',contentPadding:padding},'1');e.flush();
        // One native frame places the zones and then decides about the arrow.
        const settle=()=>{
            const lengths=[];
            for(let frame=0;frame<6;frame++){
                const [from,to]=e.panel._calcBoxSizes(e.actor[axis],40,vertical);
                end.visible=content>to-from-(end.visible?arrow:0);e.flush();lengths.push(e.actor[axis]);
            }
            return [...new Set(lengths)];
        };
        const fits=()=>content+2*padding*scale,name=`${axis} x${scale} padding ${padding}`;
        assert.deepEqual(settle(),[fits()],name);
        content=360;const steps=settle();
        assert.equal(steps.at(-1),fits(),name);assert.equal(end.visible,false,`${name}: no arrow stays in a dock with room`);
        if(2*padding*scale>=arrow)assert.deepEqual(steps,[fits()],`${name}: one step`);
        const passes=e.ext._metrics.syncPasses;settle();assert.equal(e.ext._metrics.syncPasses,passes,`${name}: settled`);
        content=9000;assert.equal(settle().length,1,name);assert.ok(e.actor[axis]<=(vertical?1080:1920));assert.equal(end.visible,true,'a full dock keeps the arrow');
        assert.equal(e.errors.length,0);e.ext.disable();assert.equal(e.sources.size,0);
    }
});

test('dock packs asymmetric zones and restores native layout on mode change and disable',()=>{
    const e=environment(),start=new Actor(),center=new Actor(),end=new Actor();
    let first=68,last=14;
    start.get_preferred_width=()=>[first,first];center.get_preferred_width=()=>[240,240];end.get_preferred_width=()=>[last,last];
    e.panel._leftBox=start;e.panel._centerBox=center;e.panel._rightBox=end;
    const native=()=>[111,222];e.panel._calcBoxSizes=native;
    e.ext.enable();setPanelPrefs(e,{customWidthEnabled:true,widthMode:'content',contentPadding:10});
    assert.equal(e.actor.width,342);
    assert.deepEqual(Array.from(e.panel._calcBoxSizes(342,40,false)),[78,318]);
    e.actor.direction=1;
    assert.deepEqual(Array.from(e.panel._calcBoxSizes(342,40,false)),[264,24]);
    assert.deepEqual(Array.from(e.panel._calcBoxSizes(100,40,false)),[111,222],'overflow uses native compression');
    e.actor.direction=0;first=14;last=68;start.emit('allocation-changed');e.flush();
    assert.equal(e.actor.width,342);assert.deepEqual(Array.from(e.panel._calcBoxSizes(342,40,false)),[24,264]);
    setPanelPrefs(e,{widthMode:'fixed'});assert.equal(e.panel._calcBoxSizes,native);
    setPanelPrefs(e,{widthMode:'content'});e.ext.disable();assert.equal(e.panel._calcBoxSizes,native);
});

test('content dock restores its rectangle after edit allocation without touching drop delegates',()=>{
    const e=environment(),start=new Actor(),center=new Actor(),end=new Actor();
    e.panel._leftBox=start;e.panel._centerBox=center;e.panel._rightBox=end;
    const native=()=>[50,150];e.panel._calcBoxSizes=native;
    center._delegate={acceptDrop:()=>true};
    e.ext.enable();setPanelPrefs(e,{customWidthEnabled:true,widthMode:'content',edgeOffsetEnabled:true,edgeMargin:12});
    const expected={x:e.actor.x,y:e.actor.y,width:e.actor.width,height:e.actor.height};
    e.settings.set_boolean('panel-edit-mode',true);
    assert.deepEqual(Array.from(e.panel._calcBoxSizes(348,40,false)),[50,150],'native edit targets stay intact');
    // On Muffin Wayland a menu press can report BUTTON2_MASK in get_pointer().
    const pointer=e.globalObj.get_pointer;
    e.globalObj.get_pointer=()=>[expected.x+1,expected.y+1,512];
    e.panel._context_menu.isOpen=true;
    e.actor.set_size(1920,40);e.actor.set_position(0,1040);
    assert.equal(e.actor.width,expected.width,'passive edit relayout retains the custom width');
    assert.equal(e.actor.y,expected.y,'the panel stays inset during a menu grab');
    e.panel._context_menu.isOpen=false;
    e.globalObj.get_pointer=pointer;
    Object.assign(e.actor,{x:0,y:1040,width:1920,height:40});e.actor.emit('allocation-changed');
    assert.equal(e.actor.width,1920,'repair waits until allocation unwinds');
    const repair=e.ext._panelRuntimeObserver.geometrySettleIds.get('1');const timer=e.sources.get(repair);e.sources.delete(repair);timer.fn();e.flush();
    assert.deepEqual({x:e.actor.x,y:e.actor.y,width:e.actor.width,height:e.actor.height},expected);
    assert.equal(center._delegate.acceptDrop(),true);
    const writes=e.ext._metrics.geometryWrites;e.actor.emit('allocation-changed');settleGeometry(e);e.flush();assert.equal(e.ext._metrics.geometryWrites,writes);
    e.settings.set_boolean('panel-edit-mode',false);e.flush();e.ext.disable();assert.equal(e.sources.size,0);
});

test('floating popup and tooltip anchors follow the panel rectangle and restore prototypes',()=>{
    const e=environment(),source=new Actor();e.actor.add_child(source);
    const menuPrototype=e.imports.ui.popupMenu.PopupMenu.prototype,tooltipPrototype=e.imports.ui.tooltips.PanelItemTooltip.prototype;
    const calculate=menuPrototype._calculatePosition,show=tooltipPrototype.show;
    const setMaxHeight=function(){this.actor.set_style('max-height: 1012px; max-width: 1920px;');};
    const paint=function(){this.paint_count=0;};
    menuPrototype.setMaxHeight=setMaxHeight;
    menuPrototype.on_paint=paint;
    e.ext.enable();setPanelPrefs(e,{customWidthEnabled:true,widthMode:'content',customHeightEnabled:true,panelHeight:68,edgeOffsetEnabled:true,edgeMargin:12});
    const menu=new e.imports.ui.popupMenu.PopupMenu();menu.sourceActor=source;menu.actor=new Actor({width:120,height:100});menu._orientation=1;
    assert.equal(menu._calculatePosition()[1],894,'preview stays six pixels above y=1000 dock');
    menu.setMaxHeight();assert.equal(menu.actor.style,'max-height: 994px; max-width: 1920px;');
    menu.isOpen=true;menu.animating=true;menu.paint_count=2;
    menu.actor.set_position(400,894);menu.actor.height=147;
    menu.on_paint(menu.actor);e.flush();assert.equal(menu.actor.y,894);
    menu.animating=false;menu.paint_count=2;menu.on_paint(menu.actor);
    assert.equal(menu.actor.y,894,'paint must leave layout unchanged');
    e.flush();assert.equal(menu.actor.y,847,'menu growth during animation preserves the final gap');
    menu.actor.height=100;
    const tooltip=new e.imports.ui.tooltips.PanelItemTooltip();tooltip._panelItem={actor:source};tooltip._tooltip=new Actor({width:60,height:20});tooltip.orientation=1;
    tooltip.show();assert.equal(tooltip._tooltip.y,980);
    e.panel.panelPosition=0;
    Object.assign(e.actor,{x:772,y:12});menu._orientation=0;assert.equal(menu._calculatePosition()[1],86);
    Object.assign(e.actor,{x:12,y:100});menu._orientation=2;assert.equal(menu._calculatePosition()[0],18+e.actor.width);
    Object.assign(e.actor,{x:1800,y:100});menu._orientation=3;assert.equal(menu._calculatePosition()[0],1674);
    tooltip.orientation=3;tooltip.show();assert.equal(tooltip._tooltip.x,1740);
    menu.sourceActor=new Actor();assert.deepEqual(Array.from(menu._calculatePosition()),[400,912],'unmanaged source is untouched');
    menu.setMaxHeight();assert.equal(menu.actor.style,'max-height: 1012px; max-width: 1920px;');
    e.ext.disable();assert.equal(menuPrototype._calculatePosition,calculate);assert.equal(menuPrototype.setMaxHeight,setMaxHeight);assert.equal(menuPrototype.on_paint,paint);assert.equal(tooltipPrototype.show,show);
});

test('corner bar follows the panel curve without early insets and restores native content',()=>{
    const e=environment(),zone=new Actor(),outer=new Actor(),line=new Actor({styleClass:'applet-cornerbar'});
    outer._applet={_uuid:'cornerbar@cinnamon.org'};outer.add_child(line);zone.add_child(outer);e.actor.add_child(zone);e.panel._rightBox=zone;
    e.ext.enable();setPanelPrefs(e,{roundedCornersEnabled:true,cornerRadius:20});
    assert.ok(!line.style.includes('margin-top'));assert.ok(line.content instanceof e.imports.gi.Clutter.Canvas);
    const drawing=line.content;const invalidations=drawing.invalidations;
    outer.hover=true;outer.emit('notify::hover');assert.ok(drawing.invalidations>invalidations);
    setPanelPrefs(e,{roundedCornersEnabled:false});assert.equal(line.get_content(),null);
    e.ext.disable();assert.equal(line.style,'');assert.equal(line.get_content(),null);assert.equal(drawing._signals.size,0);
});

test('destroyed desktop applets drop hover records before later sync or disable',()=>{
    const e=environment(),zone=new Actor(),bar=new Actor({styleClass:'applet-cornerbar'});
    bar._applet={_uuid:'cornerbar@cinnamon.org'};zone.add_child(bar);e.actor.add_child(zone);e.panel._rightBox=zone;
    e.ext.enable();assert.ok(e.ext._styleEngine._panelAppletHovers.has(bar));bar.destroy();
    assert.equal(e.ext._styleEngine._panelAppletHovers.has(bar),false);
    assert.equal(e.ext._styleEngine._panelAppletStyles.has(bar),false);
    e.ext._syncAllPanels(true);e.ext.disable();assert.equal(e.sources.size,0);
});

test('native applet allocation only allocates existing markers without changing style or children',()=>{
    const e=environment(),zone=new Actor(),item=new Actor({styleClass:'grouped-window-list-item-box bottom',width:64,height:68});
    item._delegate={groupState:{metaWindows:[{},{}]}};zone.add_child(item);e.actor.add_child(zone);e.panel._centerBox=zone;
    e.ext.enable();setPanelPrefs(e,{windowIndicatorsEnabled:true,windowIndicatorStyle:'dots',windowIndicatorOpenStyle:'dots'});
    const markers=[...item.children],writes=item.styleWrites;
    assert.equal(markers.length,2);
    e.imports.gi.Clutter.ActorBox=class {};
    let allocations=0;for(const marker of markers){marker.allocate=(box,flags)=>{allocations++;assert.equal(flags,7);assert.equal(box.x2-box.x1,marker.width);};marker.set_style=()=>assert.fail('style write during native allocation');}
    item.set_style=()=>assert.fail('applet restyle during native allocation');item.add_child=()=>assert.fail('child insertion during native allocation');
    item._delegate.groupState.metaWindows=[];
    item.emit('allocate',{},7);
    assert.equal(allocations,2);assert.equal(item.styleWrites,writes);assert.deepEqual(item.children,markers);
    delete item.set_style;for(const marker of markers)delete marker.set_style;
    e.ext._syncAllPanels(true);assert.equal(item.children.length,0,'normal sync removes obsolete indicators');e.ext.disable();
});

test('indicator synchronization selects applets before styling destroys their descendants',()=>{
    const e=environment(),zone=new Actor(),item=new Actor({styleClass:'grouped-window-list-item-box bottom'});
    item._delegate={groupState:{metaWindows:[{}]}};zone.add_child(item);e.actor.add_child(zone);e.panel._centerBox=zone;
    e.ext.enable();setPanelPrefs(e,{windowIndicatorsEnabled:true});
    const marker=item.children[0];assert.ok(marker);
    item._delegate.groupState.metaWindows=[];
    const readClass=marker.get_style_class_name.bind(marker);marker.get_style_class_name=()=>{assert.ok(!marker.disposed,'stale actor snapshot read after marker removal');return readClass();};
    e.ext._syncAllPanels(true);assert.equal(marker.disposed,true);assert.equal(item.children.length,0);e.ext.disable();
});

test('window title remains centered on its icon when native tooltip mouse position changes',()=>{
    const e=environment(),item=new Actor({x:100,y:0,width:48,height:40});e.actor.add_child(item);
    e.ext.enable();setPanelPrefs(e,{customWidthEnabled:true,widthMode:'fixed',widthPixels:800,edgeOffsetEnabled:true});
    const tooltip=new e.imports.ui.tooltips.PanelItemTooltip();tooltip._panelItem={actor:item};tooltip._tooltip=new Actor({width:80,height:20});tooltip.orientation=1;
    tooltip.show();const expected=e.actor.x+100+24-40;assert.equal(tooltip._tooltip.x,expected);
    tooltip.mousePosition=[1800,1000];tooltip.show();assert.equal(tooltip._tooltip.x,expected);
    e.ext.disable();
});

test('profile maps preserve reserved object keys without prototype changes or false migration',()=>{
    for(const key of ['__proto__','constructor','toString']){
        const e=environment(),pp=e.load('panelProfiles');
        const raw=JSON.stringify({version:2,profiles:Object.fromEntries([[key,{enabled:false,values:{normalOpacity:17}}]])});
        const doc=pp.parseDocument(raw);
        assert.ok(Object.prototype.hasOwnProperty.call(doc.profiles,key),'reserved key must remain an own saved profile');
        assert.equal(Object.getPrototypeOf(doc.profiles),null,'profile IDs must not change the map prototype');
        const encoded=pp.serializeDocument(doc),round=JSON.parse(encoded);
        assert.ok(Object.prototype.hasOwnProperty.call(round.profiles,key));
        assert.equal(round.profiles[key].values.normalOpacity,17);
        e.ext.settings.setExternalValue('panel-profiles-json',encoded);e.ext.enable();
        assert.equal(panelProfile(e).enabled,false,'an existing reserved-key profile is not an empty legacy document');
        const saved=JSON.parse(e.ext.panelProfilesJson);
        assert.ok(Object.prototype.hasOwnProperty.call(saved.profiles,key));
        assert.equal(saved.profiles[key].values.normalOpacity,17);
        e.ext.disable();
        const reload=environment();reload.ext.settings.setExternalValue('panel-profiles-json',JSON.stringify(saved));reload.ext.enable();
        assert.equal(panelProfile(reload).enabled,false);
        assert.equal(reload.ext._profilesDoc.profiles[key].values.normalOpacity,17);
        reload.ext.disable();assert.equal(e.sources.size,0);assert.equal(reload.sources.size,0);
    }
});
test('profile scalar boundaries reject containers and match editor numeric and monitor types',()=>{
    const e=environment(),pp=e.load('panelProfiles'),defaults=pp.defaultValues();
    const bad=[null,undefined,true,false,[],[17],{},'', ' \t\n ','0x20','0b10','0o10'];
    for(const [field,fallback] of Object.entries(defaults)){
        if(typeof fallback!=='number')continue;
        for(const value of bad)assert.equal(pp.normalizeValues({[field]:value})[field],fallback,field+' rejects '+JSON.stringify(value));
    }
    for(const value of ['17',' 17 ','+17','1.7e1','17.0'])assert.equal(pp.normalizeValues({normalOpacity:value}).normalOpacity,17);
    for(const value of [[],['solid'],{},true,null])assert.equal(pp.normalizeValues({windowIndicatorStyle:value}).windowIndicatorStyle,'dots');
    assert.equal(pp.normalizeValues({windowIndicatorOpenStyle:['solid'],windowIndicatorStyle:'dashes'}).windowIndicatorOpenStyle,'dashes');
    for(const value of [[],['full'],{},true,null])assert.equal(pp.normalizeValues({widthMode:value}).widthMode,'percent');
    for(const value of ['bad',true,false,[],['zoom'],{},1,null])
        assert.equal(pp.normalizeValues({windowIndicatorHoverAnimation:value}).appIconHoverAnimationEnabled,false);
    for(const value of [...bad,-1,'-1',1.5,'1.5',Infinity,NaN,Number.MAX_SAFE_INTEGER+1])
        assert.equal(pp.normalizeProfile({lastMonitor:value}).lastMonitor,null,'monitor rejects '+JSON.stringify(value));
    for(const [value,wanted] of [[0,0],[2,2],[' 3 ',3],['3e0',3],[Number.MAX_SAFE_INTEGER,Number.MAX_SAFE_INTEGER]])
        assert.equal(pp.normalizeProfile({lastMonitor:value}).lastMonitor,wanted);
    e.ext.disable();
});
test('profile merges preserve concurrent leaves and opaque current fields without default overwrites',()=>{
    const e=environment(),pp=e.load('panelProfiles');
    const base=JSON.stringify({version:2,profiles:{'1':{enabled:true,lastMonitor:0,lastPosition:'bottom',values:{normalOpacity:75}}}});
    const updated=pp.parseDocument(base);updated.profiles['1'].lastMonitor=1;updated.profiles['1'].lastPosition='left';
    const current=JSON.stringify({version:2,opaqueTop:'keep',profiles:{'1':{enabled:true,lastMonitor:0,lastPosition:'bottom',opaqueProfile:'keep',values:{normalOpacity:17,appIconHoverAnimationBackgroundEnabled:true,opaqueValue:'keep'}},'2':{enabled:false,values:{widthPixels:555}}}});
    const merged=JSON.parse(pp.mergeProfileChanges(base,pp.serializeDocument(updated),current));
    assert.equal(merged.profiles['1'].lastMonitor,1);assert.equal(merged.profiles['1'].lastPosition,'left');
    assert.equal(merged.profiles['1'].values.normalOpacity,17);
    assert.equal(merged.profiles['1'].values.appIconHoverAnimationBackgroundEnabled,true,'normalized implicit defaults must not overwrite a concurrent edit');
    assert.equal(merged.opaqueTop,'keep');assert.equal(merged.profiles['1'].opaqueProfile,'keep');assert.equal(merged.profiles['1'].values.opaqueValue,'keep');
    assert.deepEqual(merged.profiles['2'],JSON.parse(current).profiles['2']);
    assert.equal(pp.mergeProfileChanges(base,pp.serializeDocument(pp.parseDocument(base)),current),current,'a normalized no-op preserves exact current JSON');
    const edit=pp.parseDocument(base);edit.profiles['1'].values.normalOpacity=12;
    const concurrent=JSON.parse(current);concurrent.profiles['1'].values.widthPixels=777;concurrent.profiles['1'].lastMonitor=3;
    const actual=JSON.parse(pp.mergeProfileChanges(base,pp.serializeDocument(edit),JSON.stringify(concurrent)));
    assert.equal(actual.profiles['1'].values.normalOpacity,12,'an explicit edit wins a same-leaf conflict');
    assert.equal(actual.profiles['1'].values.widthPixels,777);assert.equal(actual.profiles['1'].lastMonitor,3);
    const reset=pp.parseDocument(base);reset.profiles['1'].values.normalOpacity=12;
    const withoutOpacity=JSON.parse(pp.serializeDocument(reset));delete withoutOpacity.profiles['1'].values.normalOpacity;
    const resetResult=JSON.parse(pp.mergeProfileChanges(pp.serializeDocument(reset),JSON.stringify(withoutOpacity),JSON.stringify(concurrent)));
    assert.equal(resetResult.profiles['1'].values.normalOpacity,75,'removing a previous nondefault resets only that leaf');
    assert.equal(resetResult.profiles['1'].values.widthPixels,777);e.ext.disable();
});
test('profile merges respect explicit deletion, concurrent creation, reserved IDs and damaged current files',()=>{
    const e=environment(),pp=e.load('panelProfiles');
    const base=JSON.stringify({version:2,profiles:{'1':{enabled:true,values:{normalOpacity:17}},'2':{enabled:false,values:{}}}});
    const current=JSON.stringify({version:2,profiles:{'1':{enabled:true,values:{normalOpacity:25}},'2':{enabled:true,values:{}},'3':{enabled:true,values:{widthPixels:777}}}});
    const cleared=JSON.parse(pp.mergeProfileChanges(base,'{"version":2,"profiles":{}}',current));
    assert.deepEqual(Object.keys(cleared.profiles),['3'],'reset deletes baseline IDs and preserves concurrently added profiles');
    const changed=pp.parseDocument(base);changed.profiles['1'].lastMonitor=2;
    const deleted=JSON.stringify({version:2,profiles:{'2':{enabled:false,values:{}}}});
    assert.equal(Object.prototype.hasOwnProperty.call(JSON.parse(pp.mergeProfileChanges(base,pp.serializeDocument(changed),deleted)).profiles,'1'),false,'stale metadata must not resurrect a concurrently deleted profile');
    const added=pp.parseDocument(base);added.profiles['3']=pp.normalizeProfile({enabled:true,lastMonitor:0,values:{}});
    const collided=JSON.parse(pp.mergeProfileChanges(base,pp.serializeDocument(added),current));
    assert.equal(collided.profiles['3'].values.widthPixels,777,'a concurrently created profile retains values absent from the creation intent');
    const reservedBase=JSON.stringify({version:2,profiles:Object.fromEntries([['__proto__',{enabled:true,values:{normalOpacity:75}}]])});
    const reservedNext=pp.parseDocument(reservedBase);reservedNext.profiles['__proto__'].values.normalOpacity=17;
    const reserved=JSON.parse(pp.mergeProfileChanges(reservedBase,pp.serializeDocument(reservedNext),reservedBase));
    assert.ok(Object.prototype.hasOwnProperty.call(reserved.profiles,'__proto__'));assert.equal(reserved.profiles['__proto__'].values.normalOpacity,17);
    for(const id of ['__proto__','constructor','toString']){
        const next=JSON.stringify({version:2,profiles:Object.fromEntries([[id,{enabled:true,values:{normalOpacity:17}}]])});
        const first=JSON.parse(pp.mergeProfileChanges('',next,''));
        assert.equal(first.profiles[id].values.normalOpacity,17,'a reserved ID can be added to an empty document');
    }
    for(const broken of ['{broken','null','[]','{"version":99,"profiles":{}}','{"profiles":{"1":{"values":[]}}}'])
        assert.throws(()=>pp.mergeProfileChanges(base,pp.serializeDocument(changed),broken),'invalid/future current files must never be overwritten');
    e.ext.disable();
});
test('profile saves adopt the SDK committed merge without writing the stale request again',()=>{
    const e=environment();e.ext.enable();const pp=e.load('panelProfiles'),settings=e.ext.settings,save=settings.setValue.bind(settings);
    const base=e.ext.panelProfilesJson,current=JSON.parse(base);current.profiles['1'].values.widthPixels=777;
    const requested=pp.parseDocument(base);requested.profiles['1'].values.normalOpacity=12;let writes=0;
    settings.setValue=(key,value)=>{
        if(key!=='panel-profiles-json')return save(key,value);
        writes++;return save(key,writes===1?pp.mergeProfileChanges(base,value,JSON.stringify(current)):value);
    };
    e.ext._savePanelProfiles(requested);
    assert.equal(writes,1,'the bound setter must not rewrite the unmerged request');
    assert.equal(JSON.parse(e.ext.panelProfilesJson).profiles['1'].values.widthPixels,777);
    assert.equal(e.ext._profilesDoc.profiles['1'].values.widthPixels,777);
    assert.equal(e.ext._profilesDoc.profiles['1'].values.normalOpacity,12);e.ext.disable();
});
test('profile saves retain the last good document when the refreshed current file is damaged',()=>{
    for(const broken of ['{broken','{"version":99,"profiles":{}}']){
        const e=environment();e.ext.enable();const pp=e.load('panelProfiles'),settings=e.ext.settings,save=settings.setValue.bind(settings);
        const original=e.ext.panelProfilesJson,lastGood=JSON.stringify(e.ext._profilesDoc),requested=pp.parseDocument(original);
        requested.profiles['1'].values.normalOpacity=12;let attempts=0;
        settings.setValue=(key,value)=>{
            if(key!=='panel-profiles-json')return save(key,value);
            attempts++;settings.values[key]=broken;throw new Error('current file changed during refresh');
        };
        assert.doesNotThrow(()=>e.ext._savePanelProfiles(requested),'failed refresh handling must not throw while preserving damaged data');
        assert.equal(JSON.stringify(e.ext._profilesDoc),lastGood);assert.equal(e.ext.panelProfilesJson,broken);
        assert.equal(e.ext._invalidProfiles,true);assert.equal(e.ext._writingProfiles,false);
        const rejected=attempts;e.ext._savePanelProfiles(requested);assert.equal(attempts,rejected,'damaged current data prevents further save attempts');
        settings.setValue=save;settings.setExternalValue('panel-profiles-json',original);
        assert.equal(e.ext._invalidProfiles,false);e.ext._savePanelProfiles(requested);
        assert.equal(e.ext._profilesDoc.profiles['1'].values.normalOpacity,12);e.ext.disable();
    }
});
test('profiles reject invalid enums, ambiguous booleans, null monitor and future versions',()=>{
    const e=environment(),pp=e.load('panelProfiles');
    const values=pp.normalizeValues({windowIndicatorStyle:'bad',windowIndicatorOpenStyle:'bad'});
    assert.equal(values.windowIndicatorStyle,'dots');assert.equal(values.windowIndicatorOpenStyle,'dots');
    assert.equal(pp.normalizeProfile({enabled:'false',lastMonitor:null}).enabled,false);
    assert.equal(pp.normalizeProfile({lastMonitor:null}).lastMonitor,null);
    assert.equal(pp.normalizeProfile({lastMonitor:-1}).lastMonitor,null);
    assert.throws(()=>pp.parseDocument({version:99,profiles:{}}));e.ext.disable();
});

test('all profile options agree with schema defaults and numeric limits',()=>{
    const e=environment(),pp=e.load('panelProfiles');
    const settingsSource=fs.readFileSync(path.join(__dirname,'../resources/settingsPage.py'),'utf8').split('_PROFILE_FIELDS =')[1].split('}')[0];
    const fields=[...settingsSource.matchAll(/"([\w-]+)": "(\w+)"/g)];assert.equal(fields.length,66);
    const defaults=pp.defaultValues();
    for(const [,key,field] of fields){
        const entry=schema[key];assert.deepEqual(defaults[field],entry.default,key+' default');
        if(entry.min!==undefined){
            assert.equal(pp.normalizeValues({[field]:entry.min-100})[field],entry.min,key+' minimum');
            assert.equal(pp.normalizeValues({[field]:entry.max+100})[field],entry.max,key+' maximum');
            assert.equal(pp.normalizeValues({[field]:null})[field],entry.default,key+' null fallback');
        }
    }
    e.ext.enable();
    for(const [,key,field] of fields){
        if(schema[key].type==='switch'){
            setPanelPrefs(e,{[field]:true});setPanelPrefs(e,{[field]:false});
            assert.equal(e.ext._panelStates.get('1').diagnostics.integrityOk,true,key+' restores consistently');
        }
    }
    assert.equal(e.errors.length,0);e.ext.disable();assert.equal(e.sources.size,0);
});

test('large indicator settings stay inside a narrow window button',()=>{
    const e=environment(),zone=new Actor(),item=new Actor({styleClass:'grouped-window-list-item-box bottom',width:20,height:20});
    item._delegate={groupState:{metaWindows:[{},{},{},{}]}};zone.add_child(item);e.actor.add_child(zone);e.panel._centerBox=zone;e.ext.enable();
    for(const style of ['dots','dashes','segmented','ciliora','solid','metro']){
        setPanelPrefs(e,{windowIndicatorsEnabled:true,windowIndicatorStyle:style,windowIndicatorOpenStyle:style,windowIndicatorSize:12,windowIndicatorLength:100});
        for(const marker of item.children)assert.ok(marker.x>=0 && marker.x+marker.width<=20,style+' fits button');
    }
    e.ext.disable();
});

test('HiDPI scales indicator size, offset and window touching tolerance',()=>{
    const e=environment(),zone=new Actor(),item=new Actor({styleClass:'grouped-window-list-item-box bottom',width:96,height:68});
    e.globalObj.ui_scale=2;item._delegate={groupState:{metaWindows:[{}]}};zone.add_child(item);e.actor.add_child(zone);e.panel._centerBox=zone;
    e.ext.enable();setPanelPrefs(e,{windowIndicatorsEnabled:true,windowIndicatorSize:4,windowIndicatorOffset:2});
    assert.equal(item.children[0].height,8);assert.equal(item.children[0].y,56);
    const win=new Window();e.workspace.windows=[win];
    for(const scale of [2,1]){
        e.globalObj.ui_scale=scale;e.ext._syncAllPanels(true);
        win.frame={x:e.actor.x+10,y:e.actor.y-14,width:10,height:10};
        e.ext._syncAllPanels(true);
        assert.equal(state(e).diagnostics.touchingWindow,scale===2);
    }
    e.ext.disable();
});

test('moving the edge applet into a middle position removes its old corner override',()=>{
    const e=environment(),zone=new Actor(),first=new Actor(),second=new Actor();
    first.style='padding: 2px;';second.style='padding: 3px;';zone.children=[first,second];e.actor.children=[zone];e.panel._leftBox=zone;
    e.ext.enable();setPanelPrefs(e,{roundedCornersEnabled:true,cornerRadius:14});
    assert.ok(first.style.includes('border-radius-topleft: 14px;'));
    zone.children=[second,first];e.ext._syncAllPanels(true);
    assert.equal(first.style,'padding: 2px;');assert.ok(second.style.includes('border-radius-topleft: 14px;'));
    e.ext.disable();assert.equal(second.style,'padding: 3px;');
});

test('rounded edges and indicator backgrounds do not accumulate CSS or lose native style',()=>{
    const e=environment(),zone=new Actor(),item=new Actor({styleClass:'grouped-window-list-item-box bottom',width:64,height:40});
    item.style='padding-left: 2px;';item._delegate={groupState:{metaWindows:[{}]}};zone.add_child(item);e.actor.add_child(zone);e.panel._leftBox=zone;
    e.ext.enable();setPanelPrefs(e,{roundedCornersEnabled:true,cornerRadius:14,windowIndicatorsEnabled:true,windowIndicatorBackgroundRadius:8});
    e.ext._syncAllPanels(true);const length=item.style.length;
    for(let i=0;i<10;i++)e.ext._syncAllPanels(true);
    assert.equal(item.style.length,length,'reconciliation must not embed previous generated CSS');
    e.ext.disable();assert.equal(item.style,'padding-left: 2px;');
});

test('workspace detach restores live app styles before actors are reused',()=>{
    for(const indicators of [false,true]){
        const e=environment(),zone=new Actor({x:0,y:0,width:56,height:68});
        const item=new Actor({x:0,y:0,width:56,height:68,styleClass:'grouped-window-list-item-box'});
        const icon=new Actor({x:4,y:10,width:48,height:48});item.add_child(icon);
        item.style='padding: 4px; background-color: #345;';item._delegate={iconBox:icon,groupState:{metaWindows:[{}]}};
        zone.add_child(item);e.actor.add_child(zone);e.panel._centerBox=zone;e.ext.enable();
        setPanelPrefs(e,{windowIndicatorsEnabled:indicators,windowIndicatorBackgroundRadius:28});
        const original=e.ext._styleEngine._windowIndicators.get(item).originalStyle,styled=item.get_style();
        for(let cycle=0;cycle<20;cycle++){
            zone.children=[];item._parent=null;e.ext._syncAllPanels(true);
            assert.equal(item.get_style(),original,'a detached app remains alive and must regain its native CSS');
            assert.equal(e.ext._styleEngine._windowIndicators.has(item),false);
            zone.add_child(item);e.ext._syncAllPanels(true);
            assert.equal(item.get_style(),styled,'workspace returns must not append Adaptive Panel CSS');
        }
        item.style+=' font-size: 15px;';e.ext._syncAllPanels(true);
        const changed=item.get_style();e.ext._syncAllPanels(true);assert.equal(item.get_style(),changed,'external style updates do not accumulate CSS');
        e.ext.disable();assert.equal(item.get_style(),original+' font-size: 15px;');
        assert.equal(icon.width,48);assert.equal(icon.height,48);assert.equal(e.errors.length,0);
    }
});

test('application and applet background radii round all corners independently and restore native styles',()=>{
    const e=environment(),zone=new Actor({x:0,y:0,width:200,height:40});
    const item=new Actor({x:0,y:0,width:60,height:40,styleClass:'grouped-window-list-item-box bottom'});
    item._delegate={groupState:{metaWindows:[]}};item.style='padding: 2px; border-radius-topright: 3px;';
    const menu=new Actor({x:60,y:0,width:40,height:40,styleClass:'applet-box'});
    menu._applet={_uuid:'menu@cinnamon.org'};menu.style='padding: 1px;';
    const tray=new Actor({x:100,y:0,width:40,height:40,styleClass:'applet-box'});
    tray.style='background-color: #345;';zone.add_child(item);zone.add_child(menu);zone.add_child(tray);e.actor.add_child(zone);e.panel._centerBox=zone;
    const originals=[item.style,menu.style,tray.style];e.ext.enable();
    setPanelPrefs(e,{roundedCornersEnabled:true,cornerRadius:20,windowIndicatorBackgroundRadius:18,panelItemBackgroundRadius:12});
    assert.equal(e.ext._styleEngine._windowIndicators.get(item).markers.length,0,'rounding does not enable custom indicators');
    for(const corner of ['topleft','topright','bottomleft','bottomright']){
        assert.ok(item.style.includes('border-radius-bottomright: 18px;'));
        assert.ok(item.style.includes('border-radius-'+corner+': 18px;'));
        assert.ok(menu.style.includes('border-radius-'+corner+': 12px;'));
        assert.ok(tray.style.includes('border-radius-'+corner+': 12px;'));
    }
    assert.ok(tray.style.startsWith('background-color: #345;'),'tray retains theme/content');
    menu.style+=' font-size: 15px;';originals[1]+=' font-size: 15px;';e.ext._syncAllPanels(true);
    assert.ok(menu.style.includes('font-size: 15px;'),'native applet style changes survive sync');
    setPanelPrefs(e,{appIconHoverHighlightEnabled:true});item.emit('enter-event');
    assert.ok(item.style.includes('border-radius-topright: 18px;'),'hover keeps all-corner rounding');
    item.emit('leave-event');setPanelPrefs(e,{panelItemBackgroundRadius:0,windowIndicatorBackgroundRadius:0,appIconHoverHighlightEnabled:false});
    assert.deepEqual([item.style,menu.style,tray.style],originals);e.ext.disable();
});

test('content corner masks follow all zones, resize, scale and teardown without touching foreign effects',()=>{
    const e=environment(),zones=[0,200,400].map(x=>new Actor({x,y:0,width:200,height:40}));
    zones.forEach(z=>e.actor.add_child(z));[e.panel._leftBox,e.panel._centerBox,e.panel._rightBox]=zones;
    const foreign={};zones[1].effects.set('foreign',foreign);e.ext.enable();
    setPanelPrefs(e,{roundedCornersEnabled:true,cornerRadius:20});
    const masks=zones.map(z=>z.get_effect('adaptive-panel-content-corners'));
    assert.ok(masks.every(Boolean),'centre-only docks must also have a mask');
    for(let n=0;n<3;n++){
        paint(masks[n]);assert.equal(masks[n].uniforms.ap_panel_clip[0],1);
        assert.equal(masks[n].uniforms.ap_frame_rect[0],0-zones[n].x);
        assert.equal(masks[n].uniforms.ap_frame_rect[2],e.actor.width);
        assert.equal(masks[n].uniforms.ap_radius[0],20);
    }
    e.actor.width=700;zones[2].x=500;e.actor.emit('allocation-changed');paint(masks[2]);
    assert.equal(masks[2].uniforms.ap_frame_rect[0],-500);assert.equal(masks[2].uniforms.ap_frame_rect[2],700);
    e.globalObj.ui_scale=2;e.ext._syncAllPanels(true);paint(masks[0]);assert.equal(masks[0].uniforms.ap_radius[0],40);
    assert.equal(zones[0].get_effect('adaptive-panel-content-corners'),masks[0],'reuse effects while changing settings');
    zones[2].destroy();e.panel._rightBox=null;e.ext._syncAllPanels(true);assert.equal(e.errors.length,0);
    setPanelPrefs(e,{roundedCornersEnabled:false});assert.equal(zones[0].effects.size,0);assert.equal(zones[1].effects.get('foreign'),foreign);
    e.ext.disable();assert.equal(e.ext._styleEngine._panelMasks.size,0);assert.equal(e.sources.size,0);
});

test('Cinnamon 6.8 decorates Corner Bar and window items with modern Clutter allocation', () => {
    const e = environment({modernAllocation:true});
    const zone = new Actor({x:0, y:0, width:240, height:40});
    const button = new Actor({x:0, y:0, width:40, height:40, styleClass:'grouped-window-list-item-box bottom'});
    button._delegate = {groupState:{metaWindows:[{}]}};
    const outer = new Actor({x:230, y:0, width:10, height:40, styleClass:'applet-cornerbar-box'});
    const strip = new Actor({x:0, y:0, width:10, height:40, styleClass:'applet-cornerbar'});
    outer._applet = {_uuid:'cornerbar@cinnamon.org'};
    e.actor.add_child(zone); zone.add_child(button); zone.add_child(outer); outer.add_child(strip);
    e.panel._rightBox = zone;
    for (const actor of [e.actor, zone, button, outer, strip]) {
        const connect = actor.connect;
        actor.connect = function(name, callback) {
            if (name === 'allocation-changed') throw new Error('No signal allocation-changed');
            return connect.call(this, name, callback);
        };
    }
    const calculator = () => [0, 200];
    e.panel._calculateBoxes = calculator;
    e.ext.enable();
    setPanelPrefs(e, {
        customWidthEnabled:true, widthMode:'content', contentPadding:12, roundedCornersEnabled:true, cornerRadius:20,
        desktopAppletColor:'rgb(230,70,30)', windowIndicatorsEnabled:true, windowIndicatorBackgroundRadius:8
    });
    assert.deepEqual(e.errors, []);
    const engine = e.ext._styleEngine;
    assert.ok(engine._panelMasks.has(zone));
    const canvas = strip.get_content();
    assert.ok(canvas);
    const resize = canvas.set_size;
    let resizes = 0;
    canvas.set_size = function(width, height) { resizes++; return resize.call(this, width, height); };
    strip.emit('notify::allocation', {name:'allocation'});
    strip.height = 44; strip.emit('notify::allocation', {name:'allocation'});
    assert.equal(canvas.height, 44);
    assert.equal(resizes, 1, 'allocation without a size change reuses the Canvas surface');
    const indicator = engine._windowIndicators.get(button);
    assert.equal(indicator.markers.length, 1);
    button.emit('allocate', {x1:0,y1:0,x2:40,y2:40});
    assert.ok(indicator.markers[0].allocation.x2 > indicator.markers[0].allocation.x1);
    assert.ok(engine._itemBackgrounds.get(button).background.allocation);
    assert.deepEqual(Array.from(e.panel._calculateBoxes(260, 40, false)), [12, 148]);
    assert.ok(enabledPanelWatches(e.actor).includes('notify::allocation'));
    assert.ok(enabledPanelWatches(zone).includes('notify::allocation'));
    e.ext.disable();
    assert.equal(e.panel._calculateBoxes, calculator);
    assert.equal(strip.get_content(), null);
    assert.equal(e.sources.size, 0);

    function enabledPanelWatches(actor) {
        return [...actor._signals.values()].map(({name}) => name);
    }
});

test('large background radii become exact circles on rectangular buttons without moving icons',()=>{
    const e=environment(),geometry=e.load('styleEngine').itemBackgroundRect;
    for(const [w,h] of [[56,68],[68,56],[112,136],[136,112]]){
        const circle=geometry(w,h,128);
        assert.equal(circle.width,Math.min(w,h));assert.equal(circle.height,circle.width);
        assert.equal(circle.radius,circle.width/2);
        assert.equal(circle.x+circle.width/2,w/2);assert.equal(circle.y+circle.height/2,h/2);
        const partial=geometry(w,h,8);assert.ok(partial.width>=circle.width && partial.height>=circle.height);
        const zero=geometry(w,h,0);assert.equal(zero.width,w);assert.equal(zero.height,h);
    }
    const offset=geometry(160,68,64,30,34);assert.equal(offset.width,offset.height);assert.equal(offset.x+offset.width/2,30);assert.equal(offset.y+offset.height/2,34);
    const zone=new Actor({x:0,y:0,width:60,height:68}),item=new Actor({x:0,y:0,width:56,height:68,styleClass:'grouped-window-list-item-box bottom'});
    const icon=new Actor({x:4,y:10,width:48,height:48}),oldContent={native:true};
    item._delegate={iconBox:icon,groupState:{metaWindows:[{}]}};item.set_content(oldContent);item.add_child(icon);zone.add_child(item);e.actor.add_child(zone);e.panel._centerBox=zone;
    e.ext.enable();setPanelPrefs(e,{windowIndicatorsEnabled:true,windowIndicatorBackgroundRadius:64,appIconHoverHighlightEnabled:true});
    const drawing=e.ext._styleEngine._itemBackgrounds.get(item),canvas=drawing.background.get_content();
    assert.equal(drawing.radius,64);assert.ok(Math.abs(drawing.opacity-14)<1e-8);assert.notEqual(canvas,oldContent);
    item.emit('enter-event');assert.equal(drawing.opacity,50);assert.equal(drawing.background.get_content(),canvas,'reuse canvas on hover');
    assert.deepEqual([icon.x,icon.y,icon.width,icon.height],[4,10,48,48]);assert.equal(item.width,56);assert.equal(item.height,68);
    item.width=68;item.height=56;item.emit('allocation-changed');assert.equal(canvas.width,68);assert.equal(canvas.height,56);
    setPanelPrefs(e,{windowIndicatorBackgroundRadius:0});assert.equal(item.get_content(),oldContent);
    setPanelPrefs(e,{windowIndicatorBackgroundRadius:64});item.destroy();assert.equal(e.ext._styleEngine._itemBackgrounds.size,0);
    e.ext.disable();assert.equal(e.errors.length,0);
});

test('calendar and tray rounding preserve the entire native hover and native content',()=>{
    const e=environment(),zone=new Actor({x:0,y:0,width:300,height:32});
    const calendar=new Actor({x:0,y:0,width:240,height:32,styleClass:'applet-box'});
    calendar._applet={_uuid:'calendar@cinnamon.org'};calendar.style='background-image: url(calendar.svg);';
    const tray=new Actor({x:240,y:0,width:24,height:32,styleClass:'applet-box'});
    const content={native:true};calendar.set_content(content);zone.add_child(calendar);zone.add_child(tray);e.actor.add_child(zone);e.panel._centerBox=zone;
    e.ext.enable();setPanelPrefs(e,{panelItemBackgroundRadius:64});
    calendar.hover=true;calendar.emit('notify::hover');
    assert.equal(calendar.width,240);assert.equal(calendar.height,32);assert.equal(calendar.get_content(),content);
    assert.ok(calendar.style.includes('border-radius-topright: 64px;'));
    assert.ok(calendar.style.includes('background-image: url(calendar.svg);'),'retain themed hover and gradients');
    assert.equal(e.ext._styleEngine._itemBackgrounds.has(calendar),false,'calendar cannot collapse to a centre circle');
    assert.equal(e.ext._styleEngine._itemBackgrounds.has(tray),false);
    setPanelPrefs(e,{panelItemBackgroundRadius:0});assert.equal(calendar.style,'background-image: url(calendar.svg);');
    e.ext.disable();assert.equal(calendar.get_content(),content);
});

test('application backgrounds preserve native square and round icon size and pivot',()=>{
    for(const scale of [1,2]){
        const e=environment();e.globalObj.ui_scale=scale;
        const raw=new Uint8Array(64*64*4),circle=new Uint8Array(64*64*4);raw.fill(255);
        for(let y=0;y<64;y++)for(let x=0;x<64;x++)if(Math.hypot(x+0.5-32,y+0.5-32)<=31)circle[(y*64+x)*4+3]=255;
        let loads=0;
        e.imports.gi.Gtk.IconTheme.get_default=()=>({lookup_by_gicon:gicon=>({load_icon:()=>{loads++;return {
            get_pixels:()=>gicon.to_string()==='round'?circle:raw,get_width:()=>64,get_height:()=>64,get_n_channels:()=>4,get_rowstride:()=>256
        };}})});
        const zone=new Actor({x:0,y:0,width:112*scale,height:68*scale});e.actor.add_child(zone);e.panel._centerBox=zone;
        const icons=[];
        for(const [index,name] of ['square','round'].entries()){
            const item=new Actor({x:index*56*scale,y:0,width:56*scale,height:68*scale,styleClass:'grouped-window-list-item-box bottom'});
            const box=new Actor({x:4*scale,y:10*scale,width:48*scale,height:48*scale});
            const icon=new Actor({x:0,y:0,width:48*scale,height:48*scale});
            icon.get_gicon=()=>({to_string:()=>name});icon.get_pivot_point=()=>icon.pivot || [0.2,0.3];icon.set_pivot_point=(x,y)=>{icon.pivot=[x,y];};
            box.add_child(icon);box.get_child=()=>box.children[0] || null;
            item._delegate={iconBox:box,groupState:{metaWindows:[{}]}};item.add_child(box);zone.add_child(item);icons.push(icon);
        }
        e.ext.enable();setPanelPrefs(e,{windowIndicatorsEnabled:true,windowIndicatorBackgroundRadius:1});
        assert.equal(icons[0].scale_x,1,'small corner rounding does not shrink a square icon that already fits');
        setPanelPrefs(e,{windowIndicatorBackgroundRadius:64});
        assert.equal(icons[0].scale_x,1);assert.equal(icons[0].scale_y,1);
        assert.equal(icons[0].pivot,undefined,'background radius never changes native pivot');
        assert.equal(icons[1].scale_x,1,'already round icon keeps its size');assert.equal(icons[1].scale_y,1);
        e.ext._syncAllPanels(true);assert.equal(loads,0,'hover never resizes icons based on their image');
        setPanelPrefs(e,{windowIndicatorBackgroundRadius:0});
        assert.equal(icons[0].scale_x,1);assert.equal(icons[0].pivot,undefined);
        setPanelPrefs(e,{windowIndicatorBackgroundRadius:64});icons[0].destroy();e.ext._syncAllPanels(true);
        e.ext.disable();assert.equal(e.errors.length,0);assert.equal(icons[1].scale_x,1);assert.equal(icons[1].pivot,undefined);
    }
});

test('hover background follows icon animation only when enabled, on every frame and edge',()=>{
    for(const follow of [false,true])for(const type of ['simple','ripple','plank'])for(const position of [0,1,2,3])for(const radius of [0,64]){
        const e=environment();e.panel.panelPosition=position;e.globalObj.ui_scale=position%2+1;
        const zone=new Actor({x:0,y:0,width:112,height:68}),items=[],boxes=[],pending=[];
        for(let n=0;n<2;n++){
            const item=new Actor({x:56*n,y:0,width:56,height:68,styleClass:'grouped-window-list-item-box bottom'});
            const box=new Actor({x:8,y:14,width:40,height:40});
            box.ease=params=>pending.push({box,params,x:box.translation_x,y:box.translation_y});
            item._delegate={iconBox:box,groupState:{metaWindows:[{}]}};item.add_child(box);zone.add_child(item);items.push(item);boxes.push(box);
        }
        e.actor.add_child(zone);e.panel._centerBox=zone;e.ext.enable();
        setPanelPrefs(e,{windowIndicatorsEnabled:true,windowIndicatorBackgroundRadius:radius,appIconHoverAnimationEnabled:true,appIconHoverAnimationBackgroundEnabled:follow,appIconHoverAnimationType:type,appIconHoverAnimationTravel:50});
        pending.length=0;
        const drawings=items.map(item=>e.ext._styleEngine._itemBackgrounds.get(item));
        assert.ok(drawings.every(d=>d && d.background));
        assert.ok(drawings.every(d=>d.actor.children[0]===d.background),'paint hover behind icons');
        const advance=()=>{
            const updates=drawings.map(d=>d.canvas.invalidations);
            for(const step of [0.2,0.6,1]){
                for(const plan of pending){
                    plan.box.translation_x=plan.x+(plan.params.translation_x-plan.x)*step;plan.box.emit('notify::translation-x');
                    plan.box.translation_y=plan.y+(plan.params.translation_y-plan.y)*step;plan.box.emit('notify::translation-y');
                }
                for(let n=0;n<2;n++){
                    assert.ok(Math.abs(drawings[n].background.translation_x-(follow?boxes[n].translation_x:0))<1e-7,type+' follows spread');
                    assert.ok(Math.abs(drawings[n].background.translation_y-(follow?boxes[n].translation_y:0))<1e-7,type+' follows lift');
                    assert.ok(drawings[n].canvas.invalidations>=updates[n],'redraw clip when the panel moves relative to the background');
                    const bg=drawings[n].background,[px,py]=e.actor.get_transformed_position(),[bx,by]=bg.get_transformed_position();
                    assert.ok(bg.clip.every((value,index)=>Math.abs(value-[px-bx,py-by,e.actor.width,e.actor.height][index])<1e-7));
                    assert.deepEqual(Array.from(drawings[n].clip.frame),bg.clip);
                    assert.equal(bg.effects.size,0,'avoid a second colour conversion on Canvas content');
                    assert.equal(boxes[n].clip,undefined,'icon remains free to move beyond panel');
                    assert.equal(boxes[n].effects.size,0);

                }
            }
            pending.length=0;
        };
        items[0].emit('enter-event');advance();
        assert.ok(boxes[0].translation_x!==0 || boxes[0].translation_y!==0);
        if(type==='plank'&&follow)assert.ok(drawings[1].background.translation_x!==0 || drawings[1].background.translation_y!==0);
        if(follow){
            const iconPosition=[boxes[0].translation_x,boxes[0].translation_y];
            setPanelPrefs(e,{appIconHoverAnimationBackgroundEnabled:false});
            assert.deepEqual([drawings[0].background.translation_x,drawings[0].background.translation_y],[0,0],'live toggle leaves the hover stationary');
            assert.deepEqual([boxes[0].translation_x,boxes[0].translation_y],iconPosition,'the option does not stop or restart the icon animation');
            setPanelPrefs(e,{appIconHoverAnimationBackgroundEnabled:true});
            assert.deepEqual([drawings[0].background.translation_x,drawings[0].background.translation_y],iconPosition,'live enabling follows the already animated icon');
        }
        items[0].emit('leave-event');advance();
        for(const drawing of drawings)assert.deepEqual([drawing.background.translation_x,drawing.background.translation_y],[0,0]);
        setPanelPrefs(e,{appIconHoverAnimationTravel:-50});advance();items[0].emit('enter-event');advance();items[0].emit('leave-event');advance();
        e.ext.disable();assert.equal(e.ext._styleEngine._itemBackgrounds.size,0);
        for(const box of boxes)assert.equal(box._signals.size,0,'disconnect transform listeners');
        assert.ok(items.every(item=>!item.children.some(child=>child.name==='adaptive-panel-application-background')));
        assert.equal(e.errors.length,0);
    }
});

test('stationary round hover keeps its centre while native icons have no size',()=>{
    const e=environment(),zone=new Actor(),item=new Actor({width:56,height:68,styleClass:'grouped-window-list-item-box'});
    const box=new Actor({width:0,height:0});item.add_child(box);zone.add_child(item);e.actor.add_child(zone);e.panel._centerBox=zone;
    item._delegate={iconBox:box,groupState:{metaWindows:[{}]}};
    e.ext.enable();setPanelPrefs(e,{windowIndicatorsEnabled:true,windowIndicatorBackgroundRadius:64,appIconHoverAnimationEnabled:true});
    const engine=e.ext._styleEngine,drawing=engine._itemBackgrounds.get(item);
    box.translation_x=4;box.translation_y=-9;box.emit('notify::translation-x');box.emit('notify::translation-y');
    assert.deepEqual([drawing.background.translation_x,drawing.background.translation_y],[0,0],'missing icon allocation must not move the background opposite to the icon');
    setPanelPrefs(e,{appIconHoverAnimationBackgroundEnabled:true});
    assert.deepEqual([drawing.background.translation_x,drawing.background.translation_y],[4,-9]);
    box.width=48;box.height=48;box.x=4;box.y=10;box.emit('allocation-changed');
    assert.deepEqual([drawing.background.translation_x,drawing.background.translation_y],[4,-9],'first valid icon size preserves the centre');
    setPanelPrefs(e,{appIconHoverAnimationBackgroundEnabled:false});
    assert.deepEqual([drawing.background.translation_x,drawing.background.translation_y],[0,0]);
    e.ext.disable();assert.equal(e.errors.length,0);assert.equal(e.sources.size,0);
});
test('animated background allocation and icon replacement preserve native allocation ownership',()=>{
    const e=environment(),zone=new Actor({x:0,y:0,width:56,height:68});
    const item=new Actor({x:0,y:0,width:56,height:68,styleClass:'grouped-window-list-item-box bottom'}),box=new Actor({x:8,y:14,width:40,height:40});
    item._delegate={iconBox:box,groupState:{metaWindows:[{}]}};item.add_child(box);zone.add_child(item);e.actor.add_child(zone);e.panel._centerBox=zone;
    e.ext.enable();setPanelPrefs(e,{windowIndicatorsEnabled:true,windowIndicatorBackgroundRadius:64,appIconHoverAnimationEnabled:true,appIconHoverAnimationBackgroundEnabled:true});
    const drawing=e.ext._styleEngine._itemBackgrounds.get(item),background=drawing.background;
    e.imports.gi.Clutter.ActorBox=class{};
    let allocated=0;background.allocate=(allocation,flags)=>{allocated++;assert.equal(flags,9);assert.equal(allocation.x2,56);assert.equal(allocation.y2,68);};
    const write=item.set_style,insert=item.insert_child_at_index;
    item.set_style=()=>assert.fail('style change inside allocation');item.insert_child_at_index=()=>assert.fail('actor insertion inside allocation');
    item.emit('allocate',{x1:8,y1:3,x2:52,y2:65},9);assert.equal(allocated,1);
    item.set_style=write;item.insert_child_at_index=insert;
    box.translation_y=-12;box.emit('notify::translation-y');assert.equal(background.translation_y,-12);
    box.destroy();assert.equal(drawing.iconBox,null);assert.equal(background.translation_y,0);
    const replacement=new Actor({x:8,y:14,width:40,height:40});item._delegate.iconBox=replacement;item.add_child(replacement);e.ext._syncAllPanels(true);
    replacement.translation_y=-7;replacement.emit('notify::translation-y');assert.equal(background.translation_y,-7);
    background.destroy();e.ext._syncAllPanels(true);const fresh=e.ext._styleEngine._itemBackgrounds.get(item).background;
    assert.notEqual(fresh,background);assert.equal(fresh.translation_y,-7,'replacement background joins the current animation');
    e.ext.disable();assert.equal(replacement._signals.size,0);assert.equal(e.errors.length,0);
});

test('hover uses the actual nested icon centre without reducing its diameter',()=>{
    const e=environment(),item=new Actor({x:0,y:0,width:56,height:68,styleClass:'grouped-window-list-item-box bottom'});
    const wrapper=new Actor({x:3,y:4,width:50,height:60}),box=new Actor({x:1,y:6,width:48,height:48});
    const icon=new Actor({x:4,y:4,width:40,height:40,scale_x:1.1,scale_y:1.1});
    box.add_child(icon);box.get_child=()=>icon;wrapper.add_child(box);item.add_child(wrapper);
    item._delegate={iconBox:box,groupState:{metaWindows:[{}]}};
    e.actor.add_child(item);e.panel._centerBox=item;e.ext.enable();
    setPanelPrefs(e,{windowIndicatorsEnabled:true,windowIndicatorBackgroundRadius:64,appIconHoverAnimationEnabled:true,appIconHoverAnimationBackgroundEnabled:true});
    const engine=e.ext._styleEngine,drawing=engine._itemBackgrounds.get(item);
    assert.deepEqual(Array.from(engine._itemIconCenter(drawing)),[28,34]);
    const geometry=e.load('styleEngine').itemBackgroundRect;
    for(const cx of [22,28,34])assert.equal(geometry(56,68,64,cx,34).width,56,'offset never shrinks hover');
    assert.equal(icon.scale_x,1.1);assert.equal(icon.scale_y,1.1);
    wrapper.x+=6;box.emit('allocation-changed');assert.equal(drawing.background.translation_x,6,'move complete circle to nested icon centre without cropping its canvas');
    box.translation_y=-9;box.emit('notify::translation-y');assert.equal(drawing.background.translation_y,-9);
    box.translation_y=0;box.emit('notify::translation-y');assert.equal(drawing.background.translation_y,0);
    Object.assign(icon,{x:0,y:14,width:36,height:36});
    box.emit('allocation-changed');assert.deepEqual(Array.from(engine._itemIconCenter(drawing)),[28,42]);
    assert.equal(drawing.background.translation_y,8,'use rendered icon bounds instead of nominal child allocation');
    box.translation_y=-9;box.emit('notify::translation-y');assert.equal(drawing.background.translation_y,-1);
    box.translation_y=0;box.emit('notify::translation-y');assert.equal(drawing.background.translation_y,8,'return to rendered centre');
    e.actor.width=700;e.actor.emit('allocation-changed');assert.equal(drawing.background.clip[2],700);
    setPanelPrefs(e,{roundedCornersEnabled:false});assert.equal(drawing.clip.radius,0);
    e.ext.disable();assert.equal(e.errors.length,0);
});

test('unchanged hover allocations skip tree scans, canvas resizing and redraws',()=>{
    const e=environment(),zone=new Actor({x:0,y:0,width:392,height:68}),items=[];
    for(let n=0;n<7;n++){
        const item=new Actor({x:56*n,y:0,width:56,height:68,styleClass:'grouped-window-list-item-box'});
        const icon=new Actor({x:4,y:10,width:48,height:48});item.add_child(icon);
        item._delegate={iconBox:icon,groupState:{metaWindows:[{}]}};zone.add_child(item);items.push(item);
    }
    e.actor.add_child(zone);e.panel._centerBox=zone;e.ext.enable();
    setPanelPrefs(e,{windowIndicatorsEnabled:true,windowIndicatorBackgroundRadius:28,appIconHoverAnimationEnabled:true,appIconHoverAnimationBackgroundEnabled:true});
    const engine=e.ext._styleEngine,drawings=items.map(item=>engine._itemBackgrounds.get(item));
    const invalidations=drawings.map(drawing=>drawing.canvas.invalidations);
    let scans=0,resizes=0;
    const collect=engine._collectCurrentActorTree;engine._collectCurrentActorTree=function(...args){scans++;return collect.apply(this,args);};
    const search=engine._findWindowItems;engine._findWindowItems=function(...args){scans++;return search.apply(this,args);};
    for(const drawing of drawings){const resize=drawing.canvas.set_size;drawing.canvas.set_size=function(...args){resizes++;return resize.apply(this,args);};}
    for(let frame=0;frame<60;frame++)for(const item of items){
        item._delegate.iconBox.emit('allocation-changed');item.emit('allocation-changed');
        engine._itemBackgrounds.get(item).background.emit('allocation-changed');
    }
    assert.equal(scans,0);assert.equal(resizes,0);
    assert.deepEqual(drawings.map(drawing=>drawing.canvas.invalidations),invalidations);
    // Stage precision and translations change during hide, while relative clipping does not.
    for(let frame=0;frame<60;frame++){e.actor.y+=0.333; e.actor.get_transformed_size=()=>[392,69.999938];e.actor.emit('allocation-changed');}
    assert.deepEqual(drawings.map(drawing=>drawing.canvas.invalidations),invalidations);
    const first=items[0],drawing=drawings[0];first._delegate.iconBox.translation_y=-5;first._delegate.iconBox.emit('notify::translation-y');
    assert.ok(drawing.canvas.invalidations>invalidations[0],'relative icon motion still redraws the panel contour');
    first._delegate.iconBox.translation_y=0;first._delegate.iconBox.emit('notify::translation-y');
    first.width=40;first.emit('allocation-changed');assert.ok(drawings.every(d=>d.side===40),'real native button resizing still updates the common diameter');
    e.ext.disable();assert.equal(e.errors.length,0);
});

test('radius-only style sync keeps native colours without redundant CSS writes',()=>{
    const e=environment(),zone=new Actor({x:0,y:0,width:56,height:68});
    const item=new Actor({x:0,y:0,width:56,height:68,styleClass:'grouped-window-list-item-box'});
    const icon=new Actor({x:4,y:10,width:48,height:48});item.add_child(icon);
    item._delegate={iconBox:icon,groupState:{metaWindows:[{}]}};zone.add_child(item);e.actor.add_child(zone);e.panel._centerBox=zone;e.ext.enable();
    setPanelPrefs(e,{windowIndicatorsEnabled:false,windowIndicatorBackgroundRadius:28});
    const engine=e.ext._styleEngine,record=engine._windowIndicators.get(item),drawing=engine._itemBackgrounds.get(item);
    const writes=item.styleWrites,invalidations=drawing.canvas.invalidations;
    for(let n=0;n<10;n++)engine._layoutWindowIndicator(record);
    assert.equal(item.styleWrites,writes);assert.equal(drawing.canvas.invalidations,invalidations);
    item.themeColor={red:40,green:80,blue:120,alpha:128};item.hover=true;item.emit('notify::hover');
    assert.deepEqual({...drawing.color},{red:40,green:80,blue:120});assert.equal(drawing.opacity,128/255*100);
    item.themeColor={red:230,green:80,blue:100,alpha:255};item.pseudos.add('focus');engine._layoutWindowIndicator(record);
    assert.deepEqual({...drawing.color},{red:230,green:80,blue:100});
    item.themeColor={red:30,green:30,blue:30,alpha:255};item.hover=false;item.pseudos.delete('focus');item.emit('notify::hover');
    assert.deepEqual({...drawing.color},{red:30,green:30,blue:30});
    e.ext.disable();assert.equal(e.errors.length,0);
});

test('rounded hover retains focused/open indicator colours through clipping, theme and animation',()=>{
    const e=environment(),item=new Actor({x:0,y:0,width:56,height:68,styleClass:'grouped-window-list-item-box bottom'});
    const box=new Actor({x:8,y:14,width:40,height:40}),icon=new Actor({x:0,y:0,width:40,height:40});
    box.add_child(icon);box.get_child=()=>icon;item.add_child(box);
    item._delegate={iconBox:box,groupState:{metaWindows:[{}]}};
    e.actor.add_child(item);e.panel._centerBox=item;e.ext.enable();
    e.ext._styleEngine._iconColor=()=>({red:230,green:80,blue:80});
    setPanelPrefs(e,{windowIndicatorsEnabled:true,windowIndicatorBackgroundRadius:64,roundedCornersEnabled:true,cornerRadius:20,
        windowIndicatorOpenColorSource:'icon',windowIndicatorFocusedColorSource:'custom',windowIndicatorFocusedColor:'rgb(80,80,230)',
        appIconHoverHighlightEnabled:true,appIconHoverColorSource:'indicator',appIconHoverAnimationEnabled:true});
    const drawing=()=>e.ext._styleEngine._itemBackgrounds.get(item);
    const colour=(rgb)=>assert.deepEqual({...drawing().color},rgb);
    colour({red:230,green:80,blue:80});item.emit('enter-event');colour({red:230,green:80,blue:80});
    item.emit('notify::hover');colour({red:230,green:80,blue:80});
    assert.equal(drawing().background.effects.size,0,'no nested shader can wash out low-opacity colour');
    item.pseudos.add('focus');e.ext._syncAllPanels(true);colour({red:80,green:80,blue:230});
    setPanelPrefs(e,{appIconHoverColorSource:'custom',appIconHoverColor:'rgb(80,230,80)'});colour({red:80,green:230,blue:80});
    item.emit('leave-event');colour({red:80,green:80,blue:230});
    item.pseudos.delete('focus');e.ext._syncAllPanels(true);colour({red:230,green:80,blue:80});
    e.ext.disable();assert.equal(e.errors.length,0);
});

test('Cinnamon content-box allocations never stretch the full-size hover canvas',()=>{
    for(const scale of [1,2])for(const vertical of [false,true]){
        const e=environment();e.globalObj.ui_scale=scale;
        const width=(vertical?68:56)*scale,height=(vertical?56:68)*scale;
        const item=new Actor({x:0,y:0,width,height,styleClass:'grouped-window-list-item-box'});
        const icon=new Actor({x:(width-40*scale)/2,y:(height-40*scale)/2,width:40*scale,height:40*scale});
        item.add_child(icon);item._delegate={iconBox:icon,groupState:{metaWindows:[{}]}};
        e.actor.add_child(item);e.panel._centerBox=item;e.ext.enable();
        setPanelPrefs(e,{windowIndicatorsEnabled:true,windowIndicatorBackgroundRadius:64});
        const drawing=e.ext._styleEngine._itemBackgrounds.get(item),background=drawing.background;
        e.imports.gi.Clutter.ActorBox=class{};
        background.allocate=(box)=>{background.x=box.x1;background.y=box.y1;background.width=box.x2-box.x1;background.height=box.y2-box.y1;};
        for(const padding of [[0,0,0,2],[8,3,4,5],[2,8,6,1]]){
            const [left,top,right,bottom]=padding.map(v=>v*scale);
            item.emit('allocate',{x1:left,y1:top,x2:width-right,y2:height-bottom},0);
            assert.equal(background.width,drawing.canvas.width,'theme padding cannot resize cached Canvas');
            assert.equal(background.height,drawing.canvas.height,'theme border cannot squash circle');
            assert.deepEqual([background.x,background.y],[0,0]);
            const circle=e.load('styleEngine').itemBackgroundRect(drawing.canvas.width,drawing.canvas.height,64*scale);
            const renderedWidth=circle.width*background.width/drawing.canvas.width;
            const renderedHeight=circle.height*background.height/drawing.canvas.height;
            assert.equal(renderedWidth,renderedHeight,'circle remains round after native content allocation');
            assert.equal(background.x+background.translation_x+background.width/2,icon.x+icon.width/2);
            assert.equal(background.y+background.translation_y+background.height/2,icon.y+icon.height/2);
        }
        e.ext.disable();assert.equal(e.errors.length,0);
    }
});

test('hover follows final allocation when requested button size still includes margins',()=>{
    for(const scale of [1,2])for(const vertical of [false,true]){
        const e=environment();e.globalObj.ui_scale=scale;
        const width=(vertical?68:60)*scale,height=(vertical?60:68)*scale;
        const allocatedWidth=(vertical?68:54)*scale,allocatedHeight=(vertical?54:68)*scale;
        const item=new Actor({x:0,y:0,width,height,styleClass:'grouped-window-list-item-box'});
        item._allocationOverride=()=>({x1:0,y1:0,x2:allocatedWidth,y2:allocatedHeight});
        const icon=new Actor({x:(allocatedWidth-48*scale)/2,y:(allocatedHeight-48*scale)/2,width:48*scale,height:48*scale});
        item.add_child(icon);item._delegate={iconBox:icon,groupState:{metaWindows:[{}]}};
        e.actor.add_child(item);e.panel._centerBox=item;e.ext.enable();
        setPanelPrefs(e,{windowIndicatorsEnabled:true,windowIndicatorBackgroundRadius:64,appIconHoverAnimationEnabled:true,appIconHoverAnimationBackgroundEnabled:true});
        const drawing=e.ext._styleEngine._itemBackgrounds.get(item),background=drawing.background;
        e.imports.gi.Clutter.ActorBox=class{};
        let allocation;
        background._allocationOverride=()=>allocation || {x1:0,y1:0,x2:0,y2:0};
        background.allocate=box=>{allocation={...box};background.width=box.x2-box.x1;background.height=box.y2-box.y1;background.emit('allocation-changed',box,0);};
        item.emit('allocate',{x1:0,y1:0,x2:allocatedWidth,y2:allocatedHeight},0);
        assert.equal(drawing.canvas.width,allocatedWidth,'60 px request must become 54 px Canvas');
        assert.equal(drawing.canvas.height,allocatedHeight);
        assert.equal(background.translation_x,0,'no left shift from stale requested width');
        assert.equal(background.translation_y,0);
        item.emit('allocation-changed');assert.equal(drawing.canvas.width,allocatedWidth,'late parent notification cannot restore stale width');
        assert.equal(drawing.canvas.height,allocatedHeight);
        icon.translation_y=-5*scale;icon.emit('notify::translation-y');assert.equal(background.translation_y,-5*scale);
        icon.translation_y=0;icon.emit('notify::translation-y');assert.equal(background.translation_y,0);
        e.ext.disable();assert.equal(e.errors.length,0);
    }
});

test('left and middle press never reposition a drifted panel during native click handling',()=>{
    const e=environment();floating(e);
    const desired={...state(e).lastDesiredGeometryRect};e.actor.x=desired.x+10;
    const writes=e.ext._metrics.geometryWrites;let pressed=true;
    const move=e.actor.set_position.bind(e.actor);
    e.actor.set_position=(x,y)=>{pressed=false;move(x,y);};
    for(const button of [1,2])e.actor.emit('button-press-event',{get_button:()=>button});
    assert.equal(pressed,true,'moving panel after native press would clear pressed via native leave');
    assert.equal(e.ext._metrics.geometryWrites,writes);
    assert.equal(e.actor.x,desired.x+10);
    e.actor.emit('button-press-event',{get_button:()=>3});
    assert.equal(e.actor.x,desired.x,'right-click repair still happens synchronously');
    e.ext.disable();assert.equal(e.errors.length,0);
});

test('panel menu accepts empty list background on every edge while native app and edit clicks remain unchanged',()=>{
    for(const edge of [0,1,2,3]){
        const e=environment();e.panel.panelPosition=edge;
        const zone=new Actor(),list=new Actor({styleClass:'grouped-window-list-box'}),button=new Actor({styleClass:'grouped-window-list-item-box'});
        e.actor.add_child(zone);zone.add_child(list);list.add_child(button);e.panel._centerBox=zone;
        e.ext.enable();setPanelPrefs(e,{customWidthEnabled:true,widthMode:'content',contentPadding:0});
        const menu=e.panel._context_menu,rect={x:e.actor.x,y:e.actor.y,w:e.actor.width,h:e.actor.height};
        const click=(source,button=3,coords=[25,400])=>e.actor.emit('button-press-event',{get_button:()=>button,get_source:()=>source,get_coords:()=>coords});
        for(const b of [1,2]){click(list,b);assert.equal(menu.isOpen,false);}
        click(list);assert.equal(menu.isOpen,true,'empty list background opens the panel menu on every edge');
        assert.equal(menu.slidePosition,edge<2?25:400,'menu uses X for horizontal panels and Y for vertical panels');
        click(list);assert.equal(menu.isOpen,false,'second click closes the menu');
        click(button);assert.equal(menu.isOpen,false,'application buttons retain their own context menu');
        click(list,3,edge<2?[NaN,400]:[25,NaN]);assert.equal(menu.isOpen,false,'invalid coordinates do not open the menu');
        assert.deepEqual({x:e.actor.x,y:e.actor.y,w:e.actor.width,h:e.actor.height},rect,'zero padding does not add space or change geometry');
        e.settings.set_boolean('panel-edit-mode',true);click(list);assert.equal(menu.isOpen,false,'native applet menu owns edit-mode clicks');
        e.settings.set_boolean('panel-edit-mode',false);
        const applet=new Actor();zone.children=[];zone.add_child(applet);applet.add_child(list);
        click(list);assert.equal(menu.isOpen,true,'nested applet wrapper around list background still opens panel menu');
        click(list);assert.equal(menu.isOpen,false);
        e.ext.disable();assert.equal(e.errors.length,0);
    }
});

test('owned hover and indicator decorations are excluded from every Clutter pick mode',()=>{
    const e=environment(),zone=new Actor({x:0,y:0}),item=new Actor({x:0,y:0,width:56,height:68,styleClass:'grouped-window-list-item-box'});
    item._delegate={groupState:{metaWindows:[{}]}};zone.add_child(item);e.actor.add_child(zone);e.panel._centerBox=zone;
    e.ext.enable();setPanelPrefs(e,{windowIndicatorsEnabled:true,windowIndicatorBackgroundRadius:64});
    const drawing=e.ext._styleEngine._itemBackgrounds.get(item),markers=e.ext._styleEngine._windowIndicators.get(item).markers;
    assert.equal(drawing.background._hiddenFromPick,true);
    assert.ok(markers.length && markers.every(m=>m._hiddenFromPick===true));
    assert.equal(item._hiddenFromPick,undefined,'native buttons stay clickable and draggable');
    e.ext.disable();assert.equal(e.errors.length,0);
});

test('pin/unpin rebuilds restore indicators without a size or window change',()=>{
    const e=environment(),zone=new Actor({width:240,height:40}),applet=new Actor(),list=new Actor({width:120,height:40});
    e.actor.add_child(zone);zone.add_child(applet);applet.add_child(list);e.panel._centerBox=zone;
    const addItem=()=>{
        const item=new Actor({width:56,height:40,styleClass:'grouped-window-list-item-box'});
        item.style='padding-left: 3px;';item._delegate={groupState:{metaWindows:[{}]}};list.add_child(item);return item;
    };
    let items=[addItem(),addItem()];
    e.ext.enable();setPanelPrefs(e,{windowIndicatorsEnabled:true,windowIndicatorStyle:'dots',windowIndicatorOpenStyle:'dots',
        customWidthEnabled:false,appIconHoverAnimationEnabled:false,appIconHoverHighlightEnabled:false});
    for(const action of ['pin','unpin']){
        const syncs=e.ext._metrics.syncPasses,scans=e.ext._metrics.windowSnapshotBuilds;
        for(const item of items)item.destroy();
        items=[addItem(),addItem()];
        assert.equal(e.ext._styleEngine._windowIndicators.has(items[0]),false,'native list traversal finishes before styling');
        e.flush();
        for(const item of items){
            const record=e.ext._styleEngine._windowIndicators.get(item);
            assert.ok(record?.markers.length,action+' must restore custom indicators on replacement buttons');
            assert.ok(item.style.includes('border-color: transparent;'),'theme indicators remain suppressed');
            assert.ok(item.style.includes('padding-left: 3px;'),'native spacing survives');
        }
        assert.equal(e.ext._metrics.syncPasses,syncs+1,'multiple destroyed buttons coalesce into one pass');
        assert.equal(e.ext._metrics.windowSnapshotBuilds,scans,'rebuilding buttons does not rescan windows');
    }
    items[0].destroy();e.ext.disable();
    assert.equal(e.sources.size,0,'disable cancels a pending replacement update');
    assert.equal(e.ext._styleEngine._windowIndicators.size,0);assert.equal(e.errors.length,0);
});

test('radius-only customisation observes newly added apps and applets',()=>{
    for(const option of ['windowIndicatorBackgroundRadius','panelItemBackgroundRadius']){
        const e=environment(),zone=new Actor({x:0,y:0,width:120,height:68});e.actor.add_child(zone);e.panel._centerBox=zone;
        e.ext.enable();setPanelPrefs(e,{windowIndicatorsEnabled:false,appIconHoverAnimationEnabled:false,appIconHoverHighlightEnabled:false,
            customWidthEnabled:false,roundedCornersEnabled:false,[option]:16});
        const item=new Actor({x:0,y:0,width:56,height:68,styleClass:option==='panelItemBackgroundRadius'?'applet-box':'grouped-window-list-item-box'});
        item._delegate={groupState:{metaWindows:[]}};zone.add_child(item);zone.emit('actor-added',item);e.flush();
        if(option==='panelItemBackgroundRadius')assert.ok(item.style.includes('border-radius: 16px;'));
        else assert.ok(e.ext._styleEngine._itemBackgrounds.has(item),'new favourites receive radius without window/focus events');
        e.ext.disable();assert.equal(e.errors.length,0);
    }
});

test('failed height baseline persistence never overwrites native height and retries safely',()=>{
    const e=environment();e.ext.enable();
    const save=e.ext.settings.setValue.bind(e.ext.settings);
    e.ext.settings.setValue=(key,value)=>{if(key==='native-panel-heights-json')throw new Error('disk unavailable');save(key,value);};
    setPanelPrefs(e,{customHeightEnabled:true,panelHeight:64});
    assert.ok(e.settings.values['panels-height'].includes('1:40'),'no native write without restore journal');
    assert.equal(state(e).heightApplied,false);
    assert.deepEqual(JSON.parse(e.ext.nativePanelHeightsJson),{});
    assert.ok(e.errors.some(message=>message.includes('could not persist native panel thickness baseline')));
    e.ext.settings.setValue=save;e.ext._syncAllPanels(true);
    assert.ok(e.settings.values['panels-height'].includes('1:64'));
    assert.equal(e.ext._panelHeightManager.readBaselines()['1'],'1:40');
    e.ext.disable();assert.ok(e.settings.values['panels-height'].includes('1:40'));
});

test('Cinnamon thickness slider edits the custom height instead of being overwritten',()=>{
    const e=environment();e.settings.values['panels-height'].push('2:32');e.ext.enable();
    setPanelPrefs(e,{customHeightEnabled:true,panelHeight:64});
    assert.deepEqual(e.settings.values['panels-height'],['1:64','2:32']);
    // Native panel settings write a new value while Adaptive Panel owns the height.
    e.settings.set_strv('panels-height',['1:44','2:32']);
    assert.equal(panelProfile(e,'1').values.panelHeight,44,'the profile adopts the native thickness');
    const settle=()=>{for(let turn=0;e.sources.size;turn++){assert.ok(turn<100);const [id,source]=[...e.sources].sort((a,b)=>(a[1].idle?0:1)-(b[1].idle?0:1)||a[1].due-b[1].due||a[0]-b[0])[0];e.sources.delete(id);e.loop.now=Math.max(e.loop.now,source.due);source.fn();}};
    settle();
    assert.deepEqual(e.settings.values['panels-height'],['1:44','2:32'],'the native value is not rewritten');
    assert.deepEqual(JSON.parse(e.ext.nativePanelHeightsJson)['1'],{original:'1:44',applied:'1:44'});
    // The extension side still writes beyond Cinnamon's 60 px slider limit.
    setPanelPrefs(e,{panelHeight:80});settle();
    assert.deepEqual(e.settings.values['panels-height'],['1:80','2:32']);
    // Disabling keeps the thickness last chosen in Cinnamon, not the pre-edit baseline.
    e.ext.disable();assert.deepEqual([...e.settings.values['panels-height']].sort(),['1:44','2:32']);
});

test('dragging a thickness slider saves when it starts and when it rests, not at every step',()=>{
    for(const native of [false,true]){
        const e=environment();e.ext.enable();setPanelPrefs(e,{customHeightEnabled:true,panelHeight:50});
        const save=e.ext.settings.setValue.bind(e.ext.settings),saves=[];
        e.ext.settings.setValue=(key,value)=>{saves.push(key);save(key,value);};
        const run=until=>{for(let turn=0;turn<200;turn++){const next=[...e.sources].filter(([,s])=>s.idle||s.due<=until).sort((a,b)=>(a[1].idle?0:1)-(b[1].idle?0:1)||a[1].due-b[1].due||a[0]-b[0])[0];if(!next)break;e.sources.delete(next[0]);e.loop.now=Math.max(e.loop.now,next[1].due);next[1].fn();}e.loop.now=Math.max(e.loop.now,until);};
        run(2000);saves.length=0;
        for(let height=51;height<=58;height++){
            if(native)e.settings.set_strv('panels-height',[`1:${height}`]);
            else {const doc=JSON.parse(e.ext.panelProfilesJson);doc.profiles['1'].values.panelHeight=height;e.ext.settings.setExternalValue('panel-profiles-json',JSON.stringify(doc));}
            run(e.loop.now+150);
            assert.equal(e.actor.height,height);assert.equal(panelProfile(e,'1').values.panelHeight,height);
        }
        assert.deepEqual(saves,native?[]:['native-panel-heights-json']);
        run(e.loop.now+2000);
        assert.deepEqual(saves,native?['panel-profiles-json','native-panel-heights-json']:['native-panel-heights-json','native-panel-heights-json']);
        assert.equal(JSON.parse(e.ext.panelProfilesJson).profiles['1'].values.panelHeight,58);
        assert.deepEqual(JSON.parse(e.ext.nativePanelHeightsJson)['1'],{original:native?'1:58':'1:40',applied:'1:58'});
        // Turning the extension off before the rest loses nothing.
        if(native)e.settings.set_strv('panels-height',['1:59']);
        const settings=e.ext.settings;e.ext.disable();
        if(native)assert.equal(JSON.parse(settings.values['panel-profiles-json']).profiles['1'].values.panelHeight,59);
        assert.deepEqual(e.settings.values['panels-height'],[native?'1:59':'1:40']);assert.equal(settings.values['native-panel-heights-json'],'{}');
        assert.equal(e.sources.size,0);assert.equal(e.errors.length,0);
    }
});

test('native thickness edits leave profiles without custom height untouched',()=>{
    const e=environment();e.ext.enable();setPanelPrefs(e,{customHeightEnabled:false,panelHeight:64});
    e.settings.set_strv('panels-height',['1:52']);
    assert.equal(panelProfile(e,'1').values.panelHeight,64);
    assert.deepEqual(e.settings.values['panels-height'],['1:52']);
    e.ext.disable();assert.deepEqual(e.settings.values['panels-height'],['1:52']);
});

test('refused native height restoration retains its journal until a successful retry',()=>{
    const e=environment();e.ext.enable();setPanelPrefs(e,{customHeightEnabled:true,panelHeight:64});
    const write=e.settings.set_strv;
    e.settings.set_strv=()=>false;
    e.ext._panelHeightManager.restore(e.panel,state(e));
    assert.ok(e.settings.values['panels-height'].includes('1:64'));
    assert.equal(e.ext._panelHeightManager.readBaselines()['1'],'1:40','keep the native baseline when Gio refuses restoration');
    assert.equal(state(e).heightApplied,true);
    assert.equal(e.ext._panelHeightManager.writing,false,'release the write guard after rejection');
    e.settings.set_strv=write;e.ext._panelHeightManager.restore(e.panel,state(e));
    assert.ok(e.settings.values['panels-height'].includes('1:40'));
    assert.deepEqual(JSON.parse(e.ext.nativePanelHeightsJson),{});
    assert.equal(state(e).heightApplied,false);
    e.ext.disable();
});

test('refused custom height writes retry without replacing other panels or native baselines',()=>{
    const e=environment();e.settings.values['panels-height'].push('2:32');e.ext.enable();
    const write=e.settings.set_strv;e.settings.set_strv=()=>false;
    setPanelPrefs(e,{customHeightEnabled:true,panelHeight:64});
    assert.deepEqual(e.settings.values['panels-height'],['1:40','2:32']);
    assert.equal(e.ext._panelHeightManager.readBaselines()['1'],'1:40');
    assert.ok(e.errors.some(message=>message.includes('could not write native panel thickness')));
    assert.equal(e.ext._panelHeightManager.writing,false);
    e.settings.set_strv=write;e.ext._syncAllPanels(true);
    assert.deepEqual(e.settings.values['panels-height'],['1:64','2:32']);
    e.ext.disable();assert.deepEqual([...e.settings.values['panels-height']].sort(),['1:40','2:32']);
    assert.deepEqual(JSON.parse(e.ext.nativePanelHeightsJson),{});
});

test('popup anchors fall back to native placement when a monitor disappears',()=>{
    const e=environment(),source=new Actor({x:0,y:0,width:48,height:40});e.actor.add_child(source);e.ext.enable();
    const popup=new e.imports.ui.popupMenu.PopupMenu();popup.sourceActor=source;popup.actor=new Actor({width:100,height:60});popup._orientation=1;
    const original=e.globalObj.display.get_monitor_geometry;e.globalObj.display.get_monitor_geometry=()=>{throw new Error('monitor removed');};
    assert.doesNotThrow(()=>popup._calculatePosition());
    e.globalObj.display.get_monitor_geometry=original;e.ext.disable();assert.equal(e.errors.length,0);
});

test('radius editor limit uses final allocations, UI scale and one diameter that fits every app button',()=>{
    for(const scale of [1,2]){
        const e=environment();e.globalObj.ui_scale=scale;
        const zone=new Actor({x:0,y:0});e.actor.add_child(zone);e.panel._centerBox=zone;
        for(const width of [40,54]){
            const item=new Actor({x:0,y:0,width:60*scale,height:68*scale,styleClass:'grouped-window-list-item-box'});
            item._allocationOverride=()=>({x1:0,y1:0,x2:width*scale,y2:68*scale});
            item._delegate={groupState:{metaWindows:[]}};zone.add_child(item);
        }
        e.ext.enable();setPanelPrefs(e,{windowIndicatorBackgroundRadius:64});
        assert.equal(e.ext._styleEngine.applicationRadiusLimit('1'),20);
        assert.equal(e.ext._styleEngine.applicationRadiusLimit('missing'),null);
        const diagnostic=JSON.parse(e.ext._buildDiagnosticsJson());
        assert.equal(diagnostic.panels.find(p=>p.panelId==='1').applicationRadiusLimit,20);
        assert.equal(state(e).profile.values.windowIndicatorBackgroundRadius,64,'publishing a limit never rewrites profiles');
        setPanelPrefs(e,{windowIndicatorBackgroundRadius:0,windowIndicatorsEnabled:false,appIconHoverAnimationEnabled:false,appIconHoverHighlightEnabled:false});
        assert.equal(e.ext._styleEngine._windowIndicators.size,0);
        assert.equal(e.ext._styleEngine.applicationRadiusLimit('1'),20,'zero radius still measures native buttons without a decorative layer');
        e.ext.disable();assert.equal(e.errors.length,0);
    }
});

test('content dock remeasures closed apps in edit and overview without replacing native zone targets',()=>{
    for(const mode of ['edit','overview','expo'])for(const vertical of [false,true]){
        const e=environment();if(vertical)e.panel.panelPosition=2;
        const start=new Actor(),center=new Actor(),end=new Actor();let length=240;
        for(const zone of [start,end]){zone.get_preferred_width=()=>[20,20];zone.get_preferred_height=()=>[20,20];}
        center.get_preferred_width=()=>[length,length];center.get_preferred_height=()=>[length,length];
        e.panel._leftBox=start;e.panel._centerBox=center;e.panel._rightBox=end;
        const delegate={acceptDrop:()=>true};center._delegate=delegate;
        const native=()=>[45,195];e.panel._calcBoxSizes=native;
        e.ext.enable();setPanelPrefs(e,{customWidthEnabled:true,widthMode:'content',contentPadding:10});
        if(mode==='edit')e.settings.set_boolean('panel-edit-mode',true);else e.main[mode].emit('showing');
        const layout=e.panel._calcBoxSizes,axis=vertical?'height':'width';assert.equal(e.actor[axis],300);
        const writes=e.ext._metrics.geometryWrites,styleWrites=e.ext._metrics.styleWrites,struts=e.ext._metrics.workareaUpdates;
        length=180;center.emit('allocation-changed');e.flush();
        assert.equal(e.actor[axis],300,'content changes wait for the native allocation stack to unwind');
        const observer=e.ext._panelRuntimeObserver,id=observer._contentSettleIds.get('1');
        assert.ok(id);const timer=e.sources.get(id);e.sources.delete(id);assert.equal(timer.fn(),false);e.flush();
        assert.equal(e.actor[axis],240,'closed app no longer leaves an empty slot');
        assert.equal(state(e).lastDesiredGeometryRect[axis],240);
        assert.equal(e.panel._calcBoxSizes,layout);assert.equal(center._delegate,delegate);
        assert.equal(e.ext._metrics.styleWrites,styleWrites);assert.equal(e.ext._metrics.workareaUpdates,struts);
        assert.equal(e.ext._metrics.geometryWrites,writes+1,'one outer rectangle repair');
        if(mode==='edit')assert.deepEqual(Array.from(e.panel._calcBoxSizes(240,40,false)),[45,195]);
        e.ext.disable();assert.equal(e.sources.size,0);assert.equal(e.panel._calcBoxSizes,native);assert.equal(e.errors.length,0);
    }
});

test('content remeasure waits for DND drop or cancellation and coalesces repeated changes',()=>{
    const e=environment(),center=new Actor();let length=240,dragging=false;
    center.get_preferred_width=()=>[length,length];e.panel._centerBox=center;
    e.imports.ui.dnd.isDragging=()=>dragging;
    e.ext.enable();setPanelPrefs(e,{customWidthEnabled:true,widthMode:'content',contentPadding:10});
    e.settings.set_boolean('panel-edit-mode',true);dragging=true;
    const before=e.actor.width,wanted=state(e).lastDesiredGeometry;
    length=180;for(let n=0;n<30;n++)center.emit('allocation-changed');e.flush();
    const observer=e.ext._panelRuntimeObserver,id=observer._contentSettleIds.get('1'),timer=e.sources.get(id);
    assert.equal(observer._contentSettleIds.size,1);assert.equal(timer.fn(),true);
    assert.equal(e.actor.width,before);assert.equal(state(e).lastDesiredGeometry,wanted);
    dragging=false;e.globalObj.get_pointer=()=>[0,0,256];
    assert.equal(timer.fn(),true,'held press must not move its target before the native drag threshold');
    assert.equal(e.actor.width,before);e.globalObj.get_pointer=()=>[0,0,0];
    e.sources.delete(id);assert.equal(timer.fn(),false);e.flush();
    assert.equal(e.actor.width,200);assert.equal(observer._contentSettleIds.size,0);
    // Removing a window also schedules the pass when zone allocation stays unchanged.
    length=120;e.ext._queueWindowUpdate(new Window());assert.equal(observer._contentSettleIds.size,1);
    e.ext.disable();assert.equal(e.sources.size,0);
});

test('a panel that Cinnamon moves under a held button while editing returns after the release',()=>{
    for(const widthMode of ['fixed','content']){
        const e=environment(),center=new Actor();center.get_preferred_width=()=>[580,580];e.panel._centerBox=center;
        e.ext.enable();setPanelPrefs(e,{customWidthEnabled:true,widthMode,widthPixels:600,contentPadding:10,edgeOffsetEnabled:true,edgeMargin:8});runAll(e);
        e.settings.set_boolean('panel-edit-mode',true);runAll(e);
        const rect=()=>[e.actor.x,e.actor.y,e.actor.width,e.actor.height],before=rect();assert.equal(before[2],600);
        const wait=ms=>{const end=e.loop.now+ms;for(let turn=0;turn<200;turn++){const next=[...e.sources].filter(([,s])=>s.idle||s.due<=end).sort((a,b)=>a[1].due-b[1].due||a[0]-b[0])[0];if(!next)break;e.sources.delete(next[0]);e.loop.now=Math.max(e.loop.now,next[1].due);if(next[1].fn())e.sources.set(next[0],{...next[1],due:e.loop.now+16});}e.loop.now=end;};
        e.globalObj.get_pointer=()=>[before[0]+20,before[1]+20,256];
        e.actor._allocationOverride=()=>({x1:e.actor.x,y1:e.actor.y,x2:e.actor.x+e.actor.width,y2:e.actor.y+e.actor.height});
        e.actor.set_size(1920,40);e.actor.set_position(0,1040);e.actor.emit('allocation-changed');const native=rect();assert.notDeepEqual(native,before);
        wait(300);assert.deepEqual(rect(),native,'nothing moves under a pressed button');
        e.globalObj.get_pointer=()=>[900,500,0];wait(300);assert.deepEqual(rect(),before,widthMode);
        e.settings.set_boolean('panel-edit-mode',false);e.ext.disable();assert.equal(e.sources.size,0);assert.equal(e.errors.length,0);
    }
});

test('a dock keeps its length while Cinnamon builds the applets again after one is dropped',()=>{
    for(const vertical of [false,true]){
        const e=environment(),center=new Actor();if(vertical)e.panel.panelPosition=2;let length=240;const axis=vertical?'height':'width';
        center.get_preferred_width=center.get_preferred_height=()=>[length,length];e.panel._centerBox=center;
        e.ext.enable();setPanelPrefs(e,{customWidthEnabled:true,widthMode:'content',contentPadding:10});runAll(e);e.settings.set_boolean('panel-edit-mode',true);runAll(e);
        const seen=[],change=value=>{length=value;center.emit('allocation-changed');};
        const until=end=>{for(let turn=0;turn<200;turn++){const next=[...e.sources].filter(([,s])=>s.idle||s.due<=end).sort((a,b)=>(a[1].idle?0:1)-(b[1].idle?0:1)||a[1].due-b[1].due||a[0]-b[0])[0];if(!next)break;e.sources.delete(next[0]);e.loop.now=Math.max(e.loop.now,next[1].due);if(next[1].fn())e.sources.set(next[0],{...next[1],due:e.loop.now+120});seen.push(e.actor[axis]);}e.loop.now=Math.max(e.loop.now,end);};
        // Dropped: the window list goes away, comes back a little too long, and settles where it was.
        const t=e.loop.now;e.settings.emit('changed::enabled-applets');change(60);until(t+650);change(264);until(t+780);change(240);until(t+3000);
        assert.deepEqual([...new Set(seen)],[260],'the dock must not shrink and grow again');assert.equal(e.actor[axis],260);
        // An applet that is really gone, or really new, still counts.
        let now=e.loop.now;e.settings.emit('changed::enabled-applets');change(180);until(now+2000);assert.equal(e.actor[axis],200);
        now=e.loop.now;e.settings.emit('changed::enabled-applets');change(300);until(now+500);assert.equal(e.actor[axis],320,'a longer content does not wait for the whole time');
        // Nothing else waits: a closed window shortens the dock at once.
        until(e.loop.now+3000);now=e.loop.now;change(200);until(now+200);assert.equal(e.actor[axis],220);
        e.settings.set_boolean('panel-edit-mode',false);e.ext.disable();assert.equal(e.sources.size,0);assert.equal(e.errors.length,0);
    }
});

test('content remeasure does not cross topology ownership or touch a replacement panel actor',()=>{
    const e=environment(),center=new Actor();let length=240;center.get_preferred_width=()=>[length,length];e.panel._centerBox=center;
    e.ext.enable();setPanelPrefs(e,{customWidthEnabled:true,widthMode:'content',contentPadding:10});
    e.settings.set_boolean('panel-edit-mode',true);e.ext._panelOwnership.acquire('panel-topology');
    length=120;center.emit('allocation-changed');
    const observer=e.ext._panelRuntimeObserver;let id=observer._contentSettleIds.get('1'),timer=e.sources.get(id);
    const wanted=state(e).lastDesiredGeometry;e.sources.delete(id);assert.equal(timer.fn(),false);
    assert.equal(state(e).lastDesiredGeometry,wanted);
    e.ext._panelOwnership.release('panel-topology');center.emit('allocation-changed');
    e.panel.actor=new Actor();id=observer._contentSettleIds.get('1');timer=e.sources.get(id);e.sources.delete(id);timer.fn();
    assert.equal(e.panel.actor.width,1920);assert.equal(state(e).lastDesiredGeometry,wanted);
    e.ext.disable();assert.equal(e.sources.size,0);
});


test('a hidden button whose icon was just replaced keeps its background centred on the icon box',()=>{
    // A thickness that goes away and back on a hidden panel gives the button a new icon without a size yet.
    const e=environment(),item=new Actor({styleClass:'grouped-window-list-item-box bottom focus',width:54,height:56}),box=new Actor({x:3,y:3,width:48,height:48}),zone=new Actor();
    let icon=new Actor({x:0,y:0,width:48,height:48});box.get_child=()=>icon;box.add_child(icon);item.add_child(box);
    item._allocationOverride=()=>({x1:0,y1:0,x2:54,y2:56});box._allocationOverride=()=>({x1:3,y1:3,x2:51,y2:51});
    item._delegate={iconBox:box,groupState:{metaWindows:[{}]}};zone.add_child(item);e.actor.add_child(zone);e.panel._centerBox=zone;
    e.ext.enable();setPanelPrefs(e,{windowIndicatorsEnabled:true,windowIndicatorBackgroundRadius:12});e.flush();
    const engine=e.ext._styleEngine,record=engine._itemBackgrounds.get(item);
    assert.deepEqual([...engine._itemIconCenter(record)],[27,27]);const before=[record.offsetX,record.offsetY];
    icon=new Actor({x:0,y:0,width:0,height:0});box.add_child(icon);
    // Clutter answers the requested size of an actor that waits for its allocation.
    box.width=0;box.height=0;item.width=12;
    engine._followItemBackground(record);
    assert.deepEqual([...engine._itemIconCenter(record)],[27,27],'the box of the icon still has its place');
    assert.deepEqual([record.offsetX,record.offsetY],before);
    // Without any icon the middle of the button counts, as it is on the screen.
    item._delegate.iconBox=null;
    assert.deepEqual([...engine._localIconCenter(item)],[27,28]);
    e.ext.disable();assert.equal(e.errors.length,0);
});

test('a squeezed button centres its background again when its replaced icon gets a size',()=>{
    // A crowded panel leaves 19 px for a 48 px icon: the icon's box does not tell where the icon will be.
    const e=environment(),item=new Actor({styleClass:'grouped-window-list-item-box bottom focus',width:19,height:56}),box=new Actor({x:0,y:3,width:19,height:48}),zone=new Actor();
    const iconOf=size=>{const a=new Actor({x:0,y:0,width:size,height:size});a._allocationOverride=()=>({x1:0,y1:0,x2:a.width,y2:a.height});return a;};
    let icon=iconOf(48);box.get_child=()=>icon;box.add_child(icon);item.add_child(box);
    item._allocationOverride=()=>({x1:0,y1:0,x2:19,y2:56});box._allocationOverride=()=>({x1:0,y1:3,x2:19,y2:51});
    item._delegate={iconBox:box,groupState:{metaWindows:[{}]}};zone.add_child(item);e.actor.add_child(zone);e.panel._centerBox=zone;
    e.ext.enable();setPanelPrefs(e,{windowIndicatorsEnabled:true,windowIndicatorBackgroundRadius:12});e.flush();
    const engine=e.ext._styleEngine,record=engine._itemBackgrounds.get(item),before=[record.offsetX,record.offsetY],signals=record.signals.length;
    assert.equal(before[0],14.5);
    icon=iconOf(0);box.add_child(icon);
    engine._followItemBackground(record);engine._followItemBackground(record);
    const watched=record.signals.length;
    // Only the icon changes size when the panel comes back: its box and its button had theirs.
    icon.width=48;icon.height=48;icon.emit('allocation-changed');
    assert.deepEqual([record.offsetX,record.offsetY],before);
    assert.equal(watched,signals+1,'the icon is watched once');
    assert.equal(record.signals.length,signals,'and no longer than needed');
    // An icon that is replaced again before it had a size leaves no watch behind.
    const first=icon=iconOf(0);box.add_child(icon);engine._followItemBackground(record);
    icon=iconOf(0);box.add_child(icon);engine._followItemBackground(record);
    assert.equal(record.signals.length,signals+1);assert.ok(!record.signals.some(signal=>signal.obj===first));
    e.ext.disable();assert.equal(e.errors.length,0);
});

test('native app allocation only allocates existing decorations without recalculating layout',()=>{
    const e=environment(),item=new Actor({styleClass:'grouped-window-list-item-box bottom',width:60,height:70});
    const icon=new Actor({width:48,height:48});item.add_child(icon);item._delegate={iconBox:icon,groupState:{metaWindows:[{}]}};
    const zone=new Actor();zone.add_child(item);e.actor.add_child(zone);e.panel._centerBox=zone;
    e.ext.enable();setPanelPrefs(e,{windowIndicatorsEnabled:true,windowIndicatorFocusedBackgroundOpacity:0,windowIndicatorOpenBackgroundOpacity:0,windowIndicatorBackgroundRadius:0,appIconHoverHighlightEnabled:false});
    const engine=e.ext._styleEngine,record=engine._windowIndicators.get(item);assert.ok(record.markers.length);
    engine._layoutWindowIndicator=()=>{throw new Error('native allocation cannot recalculate decoration layout');};
    const children=item.get_children().length;let allocations=0;
    e.imports.gi.Clutter.ActorBox=class{};for(const marker of record.markers)marker.allocate=()=>allocations++;
    item.emit('allocate',{},0);assert.equal(allocations,record.markers.length);assert.equal(item.get_children().length,children);
    e.ext.disable();assert.equal(e.errors.length,0);assert.equal(e.sources.size,0);
});

test('indicators use native local icon allocations across edges, styles, hover and scale',()=>{
    for(const scale of [1,2])for(const position of ['top','bottom','left','right'])for(const style of ['dots','solid','dashes','squares','segmented','metro','ciliora'])for(const mirrored of [false,true])for(const caption of [0,120]){
        const e=environment();e.globalObj.ui_scale=scale;const vertical=position==='left'||position==='right';
        const width=(vertical?70:54+caption)*scale,height=(vertical?54:70)*scale;
        const item=new Actor({styleClass:'grouped-window-list-item-box bottom',width:(vertical?70:60+caption)*scale,height:(vertical?60:70)*scale});
        item._allocationOverride=()=>({x1:0,y1:0,x2:width,y2:height});
        const icon=new Actor({x:(mirrored?5:1)*scale,y:9*scale,width:48*scale,height:48*scale});item.add_child(icon);
        icon._allocationOverride=()=>({x1:icon.x,y1:icon.y,x2:icon.x+icon.width,y2:icon.y+icon.height});
        item._delegate={iconBox:icon,groupState:{metaWindows:[{},{}]}};
        const zone=new Actor();zone.add_child(item);e.actor.add_child(zone);e.panel._centerBox=zone;
        e.ext.enable();setPanelPrefs(e,{windowIndicatorsEnabled:true,windowIndicatorStyle:style,windowIndicatorOpenStyle:style,windowIndicatorPosition:position,windowIndicatorLength:40,windowIndicatorSize:4,windowIndicatorOffset:2});
        const engine=e.ext._styleEngine,record=engine._windowIndicators.get(item);e.imports.gi.Clutter.ActorBox=class{};
        for(const hover of [false,true,false]){
            item.emit(hover?'enter-event':'leave-event');
            const count=item.get_children().length,boxes=[];let styles=0;
            for(const marker of record.markers){marker.allocate=box=>boxes.push({...box});marker.set_style=()=>styles++;}
            const transform=item.get_transformed_position;item.get_transformed_position=()=>{throw new Error('allocation cannot query screen coordinates');};
            item.emit('allocate',{},0);item.get_transformed_position=transform;
            assert.equal(item.get_children().length,count);assert.equal(styles,0);
            assert.equal(icon.width,48*scale);assert.equal(icon.height,48*scale);
            const low=Math.min(...boxes.map(b=>vertical?b.y1:b.x1)),high=Math.max(...boxes.map(b=>vertical?b.y2:b.x2));
            const center=vertical?icon.y+icon.height/2:icon.x+icon.width/2;
            assert.ok(Math.abs((low+high)/2-center)<1e-6,'marker span centers on the locally allocated icon');
            for(const box of boxes)assert.ok(box.x1>=0&&box.y1>=0&&box.x2<=width&&box.y2<=height);
        }
        e.ext.disable();assert.equal(e.errors.length,0);assert.equal(e.sources.size,0);
    }
});


test('allocation and style repairs wait for left or middle release and resume pending geometry',()=>{
    for(const mask of [256,512]){
        const e=environment();floating(e);const desired={...state(e).lastDesiredGeometryRect};
        e.globalObj.get_pointer=()=>[desired.x+20,desired.y+20,mask];e.actor.x=desired.x+10;
        const writes=e.ext._metrics.geometryWrites;
        e.actor.emit('allocation-changed');settleGeometry(e);e.flush();
        assert.equal(e.actor.x,desired.x+10);assert.equal(e.ext._metrics.geometryWrites,writes);
        e.actor.emit('style-changed');e.flush();
        assert.equal(e.ext._metrics.geometryWrites,writes,'native style relayout must not trigger an extension write during the press');
        const id=e.ext._nativeInteractionCoordinator.profileSettleSourceId,timer=e.sources.get(id);
        assert.ok(timer);assert.equal(timer.fn(),true);
        e.globalObj.get_pointer=()=>[0,0,0];e.sources.delete(id);assert.equal(timer.fn(),false);
        assert.equal(e.actor.x,desired.x);e.ext.disable();assert.equal(e.sources.size,0);
    }
});

test('live edit preview waits for native DND and applies the latest profile after drop',()=>{
    for(const edge of [0,1,2,3]){
        const e=environment();e.panel.panelPosition=edge;e.ext.enable();e.settings.set_boolean('panel-edit-mode',true);
        let dragging=true;e.imports.ui.dnd.isDragging=()=>dragging;e.globalObj.get_pointer=()=>[0,0,256];
        e.globalObj.get_pointer=()=>[e.actor.x+5,e.actor.y+5,256];
        const before=[e.actor.x,e.actor.y,e.actor.width,e.actor.height];
        for(const width of [600,480]){setPanelPrefs(e,{customWidthEnabled:true,widthMode:'fixed',widthPixels:width},'1',false);e.ext._onProfilesChanged(e.ext.panelProfilesJson);}
        assert.deepEqual([e.actor.x,e.actor.y,e.actor.width,e.actor.height],before);
        const id=e.ext._nativeInteractionCoordinator.profileSettleSourceId,timer=e.sources.get(id);
        assert.ok(timer);assert.equal(timer.fn(),true);dragging=false;assert.equal(timer.fn(),true,'held press still owns the target');
        e.globalObj.get_pointer=()=>[0,0,0];e.sources.delete(id);assert.equal(timer.fn(),false);
        assert.equal(edge<2?e.actor.width:e.actor.height,480);assert.equal(e.panel._panelEditMode,true);
        e.ext.disable();assert.equal(e.sources.size,0);assert.equal(e.errors.length,0);
    }
});

test('native settings cache mutation on failed journal save never permits an unjournalled height',()=>{
    const e=environment();e.ext.enable();const settings=e.ext.settings,save=settings.setValue.bind(settings);
    let disk=settings.values['native-panel-heights-json'],reject=true;
    settings.setValue=(key,value)=>{
        if(key!=='native-panel-heights-json')return save(key,value);
        if(settings.values[key]===value)return;
        settings.values[key]=value;if(reject)throw new Error('disk full after cache mutation');disk=value;
    };
    Object.defineProperty(e.ext,'nativePanelHeightsJson',{configurable:true,get:()=>settings.values['native-panel-heights-json'],set:value=>settings.setValue('native-panel-heights-json',value)});
    setPanelPrefs(e,{customHeightEnabled:true,panelHeight:64});
    for(let n=0;n<3;n++){e.ext._syncAllPanels(true);assert.equal(e.settings.values['panels-height'][0],'1:40');assert.equal(e.actor.height,40);assert.equal(disk,'{}');}
    reject=false;e.ext._syncAllPanels(true);assert.deepEqual(JSON.parse(disk)['1'],{original:'1:40',applied:'1:64'});assert.equal(e.settings.values['panels-height'][0],'1:64');
    e.ext.disable();assert.equal(e.settings.values['panels-height'][0],'1:40');assert.equal(disk,'{}');
});

test('failed profile save rolls back Cinnamon cache and the same profile can be retried',()=>{
    const e=environment();e.ext.enable();const settings=e.ext.settings,save=settings.setValue.bind(settings);
    let disk=settings.values['panel-profiles-json'],reject=true;
    settings.setValue=(key,value)=>{
        if(key!=='panel-profiles-json')return save(key,value);
        if(settings.values[key]===value)return;
        settings.values[key]=value;if(reject)throw new Error('disk full after cache mutation');disk=value;
    };
    Object.defineProperty(e.ext,'panelProfilesJson',{configurable:true,get:()=>settings.values['panel-profiles-json'],set:value=>settings.setValue('panel-profiles-json',value)});
    const doc=JSON.parse(JSON.stringify(e.ext._profilesDoc));doc.profiles['1'].values.normalOpacity=12;
    const original=disk;e.ext._savePanelProfiles(doc);assert.equal(disk,original);assert.equal(e.ext.panelProfilesJson,original);
    assert.equal(JSON.stringify(e.ext._profilesDoc),original,'runtime must keep the last successfully saved profiles');
    reject=false;e.ext._savePanelProfiles(doc);assert.equal(JSON.parse(disk).profiles['1'].values.normalOpacity,12);e.ext.disable();
});

test('a failed first profile migration retries instead of accepting unsaved defaults',()=>{
    const e=environment();const settings=e.ext.settings,save=settings.setValue.bind(settings);let reject=true;
    settings.setValue=(key,value)=>{if(key==='panel-profiles-json'&&reject)throw new Error('disk full');return save(key,value);};
    e.ext.enable();assert.equal(Object.keys(e.ext._profilesDoc.profiles).length,0);assert.equal(e.ext.panelProfilesJson,'');
    reject=false;e.ext._syncAllPanels(true);
    assert.equal(Object.keys(e.ext._profilesDoc.profiles).length,1);
    assert.equal(JSON.parse(e.ext.panelProfilesJson).profiles['1'].enabled,true);e.ext.disable();
});

test('refused native height uses the real thickness before and after a successful custom height',()=>{
    const e=environment();e.ext.enable();const save=e.settings.set_strv;
    e.settings.set_strv=()=>false;setPanelPrefs(e,{customHeightEnabled:true,panelHeight:64});
    assert.equal(e.actor.height,40);assert.equal(state(e).heightApplied,false);
    e.settings.set_strv=save;e.ext._syncAllPanels(true);assert.equal(e.actor.height,64);assert.equal(state(e).heightApplied,true);
    e.settings.set_strv=()=>false;setPanelPrefs(e,{panelHeight:80});assert.equal(e.actor.height,64);
    e.settings.set_strv=save;e.ext.disable();assert.equal(e.settings.values['panels-height'][0],'1:40');
});

test('partially registered struts are removed and native reservation is restored',()=>{
    for(const stage of ['add','size','position','update']){
        const e=environment();e.ext.enable();const layout=e.main.layoutManager,add=layout.addChrome,update=layout.updateChrome;let failed=false;
        layout.addChrome=(actor,params)=>{
            add(actor,params);if(actor.name!=='adaptive-panel-strut-1'||failed)return;
            const fail=()=>{failed=true;throw new Error('partial '+stage);};
            if(stage==='add')fail();else if(stage==='size')actor.set_size=fail;else if(stage==='position')actor.set_position=fail;
        };
        layout.updateChrome=()=>{if(stage==='update'&&!failed&&helper(e).length){failed=true;throw new Error('partial update');}return update();};
        setPanelPrefs(e,{customWidthEnabled:true,widthMode:'fixed',widthPixels:600});
        assert.equal(helper(e).length,0);assert.equal(e.chrome._trackedActors.find(entry=>entry.actor===e.actor).affectsStruts,true);assert.equal(state(e).strutActor,null);
        layout.addChrome=add;layout.updateChrome=update;e.ext.disable();assert.equal(helper(e).length,0);
    }
});

test('animated indicators follow the same local centre as hover without native layout queries',()=>{
    for(const edge of [0,1,2,3])for(const scale of [1,2]){
        const e=environment();e.panel.panelPosition=edge;e.globalObj.ui_scale=scale;
        const zone=new Actor(),items=[],boxes=[];e.actor.add_child(zone);e.panel._centerBox=zone;
        for(let i=0;i<2;i++){
            const item=new Actor({x:i*56*scale,width:56*scale,height:68*scale,styleClass:'grouped-window-list-item-box'});
            const wrapper=new Actor({x:3*scale,y:4*scale}),box=new Actor({x:1*scale,y:6*scale,width:48*scale,height:48*scale});
            wrapper.add_child(box);item.add_child(wrapper);item._delegate={iconBox:box,groupState:{metaWindows:[{},{}]}};zone.add_child(item);items.push(item);boxes.push(box);
        }
        e.ext.enable();setPanelPrefs(e,{windowIndicatorsEnabled:true,windowIndicatorBackgroundRadius:64,appIconHoverAnimationEnabled:true,appIconHoverAnimationType:'plank',appIconHoverAnimationTravel:30});
        const engine=e.ext._styleEngine;e.imports.gi.Clutter.ActorBox=class{};
        for(const item of items)for(const marker of engine._windowIndicators.get(item).markers)marker.allocate=b=>{marker.x=b.x1;marker.y=b.y1;marker.width=b.x2-b.x1;marker.height=b.y2-b.y1;};
        items[0].emit('enter-event');
        for(let n=0;n<2;n++)for(const translate of [7,-3,0]){
            const vertical=edge>1,box=boxes[n],record=engine._windowIndicators.get(items[n]);
            box[vertical?'translation_y':'translation_x']=translate*scale;box.emit(vertical?'notify::translation-y':'notify::translation-x');
            const markers=record.markers,start=Math.min(...markers.map(m=>vertical?m.y:m.x)),end=Math.max(...markers.map(m=>vertical?m.y+m.height:m.x+m.width));
            const centre=engine._localIconCenter(items[n])[vertical?1:0];assert.ok(Math.abs((start+end)/2-centre)<1e-8);
            const drawing=engine._itemBackgrounds.get(items[n]),local=engine._itemIconCenter(drawing);
            assert.equal(local[vertical?1:0]+box[vertical?'translation_y':'translation_x'],centre);
        }
        e.ext.disable();assert.equal(e.errors.length,0);
    }
});

test('compressed animated indicators regain their configured length after icons return',()=>{
    for(const edge of [0,1,2,3])for(const scale of [1,2])for(const style of ['solid','dots','dashes','segmented']){
        const e=environment();e.panel.panelPosition=edge;e.globalObj.ui_scale=scale;const vertical=edge>1;
        const item=new Actor({x:0,y:0,width:(vertical?68:56)*scale,height:(vertical?56:68)*scale,styleClass:'grouped-window-list-item-box'});
        const icon=new Actor({x:(vertical?10:4)*scale,y:(vertical?4:10)*scale,width:48*scale,height:48*scale});item.add_child(icon);
        item._delegate={iconBox:icon,groupState:{metaWindows:[{},{}]}};const zone=new Actor({x:0,y:0});zone.add_child(item);e.actor.add_child(zone);e.panel._centerBox=zone;e.ext.enable();
        setPanelPrefs(e,{windowIndicatorsEnabled:true,windowIndicatorOpenStyle:style,windowIndicatorStyle:style,windowIndicatorLength:70,windowIndicatorBackgroundRadius:28,appIconHoverAnimationEnabled:true});
        const engine=e.ext._styleEngine,record=engine._windowIndicators.get(item);e.imports.gi.Clutter.ActorBox=class{};
        for(const marker of record.markers)marker.allocate=box=>Object.assign(marker,{x:box.x1,y:box.y1,width:box.x2-box.x1,height:box.y2-box.y1});
        engine._allocateWindowMarkers(record,0);const original=record.markers.map(marker=>vertical?marker.height:marker.width);
        const coordinate=vertical?'translation_y':'translation_x',signal=vertical?'notify::translation-y':'notify::translation-x';
        for(let cycle=0;cycle<10;cycle++){
            icon[coordinate]=26*scale;icon.emit(signal);
            assert.ok(record.markers.some((marker,index)=>(vertical?marker.height:marker.width)<original[index]));
            icon[coordinate]=0;icon.emit(signal);
            assert.deepEqual(record.markers.map(marker=>vertical?marker.height:marker.width),original,'allocation must start from the configured marker geometry');
            const low=Math.min(...record.markers.map(marker=>vertical?marker.y:marker.x)),high=Math.max(...record.markers.map(marker=>vertical?marker.y+marker.height:marker.x+marker.width));
            assert.equal((low+high)/2,28*scale);
        }
        e.ext.disable();assert.equal(e.errors.length,0);
    }
});

test('Plank and Ripple follow current native visual order after DND and RTL allocation',()=>{
    for(const edge of [0,1,2,3])for(const rtl of [false,true])for(const type of ['plank','ripple']){
        const e=environment();e.panel.panelPosition=edge;const vertical=edge>1,zone=new Actor({x:0,y:0}),items=[],icons=[];
        e.actor.add_child(zone);e.panel._centerBox=zone;
        for(let n=0;n<6;n++){
            const item=new Actor({x:vertical?0:n*56,y:vertical?n*56:0,width:56,height:56,styleClass:'grouped-window-list-item-box'});
            const icon=new Actor({x:4,y:4,width:48,height:48});item.add_child(icon);item._delegate={iconBox:icon,groupState:{metaWindows:[{}]}};
            zone.add_child(item);items.push(item);icons.push(icon);
        }
        e.ext.enable();setPanelPrefs(e,{windowIndicatorsEnabled:true,windowIndicatorBackgroundRadius:28,appIconHoverAnimationEnabled:true,appIconHoverAnimationType:type,appIconHoverAnimationTravel:90});
        const order=[0,2,3,4,5,1];zone.children=order.map(n=>items[n]);
        for(let n=0;n<6;n++){const item=zone.children[n],coordinate=(rtl?5-n:n)*56;item[vertical?'y':'x']=coordinate;}
        const target=items[1];target.emit('enter-event');
        const near=icons[5],far=icons[0],normal=vertical?'translation_x':'translation_y',parallel=vertical?'translation_y':'translation_x';
        assert.equal(far[normal],0,'the old neighbour is now outside the animation extent');
        assert.ok(Math.abs(near[normal])>0,'the current visual neighbour participates');
        if(type==='plank')assert.equal(Math.sign(near[parallel]),rtl?1:-1,'spread respects the actual physical side');
        target.emit('leave-event');for(const icon of icons)assert.deepEqual([icon.translation_x,icon.translation_y],[0,0]);
        assert.ok(icons.every(icon=>icon.width===48&&icon.height===48));
        e.ext.disable();assert.equal(e.errors.length,0);
    }
});

test('maximum radius makes equal circles even with square icons and wide application buttons',()=>{
    for(const scale of [1,2]){
        const e=environment();e.globalObj.ui_scale=scale;const zone=new Actor();e.actor.add_child(zone);e.panel._centerBox=zone;
        const items=[],icons=[];
        for(const size of [40,48,44]){
            const item=new Actor({width:(size===44?120:56)*scale,height:68*scale,styleClass:'grouped-window-list-item-box'});
            const icon=new Actor({x:(56-size)/2*scale,y:(68-size)/2*scale,width:size*scale,height:size*scale});
            item.add_child(icon);item._delegate={iconBox:icon,groupState:{metaWindows:[{}]}};zone.add_child(item);items.push(item);icons.push(icon);
        }
        e.ext.enable();setPanelPrefs(e,{windowIndicatorsEnabled:true,windowIndicatorBackgroundRadius:64});
        const engine=e.ext._styleEngine,geometry=e.load('styleEngine').itemBackgroundRect;
        const rectangles=items.map(item=>{const d=engine._itemBackgrounds.get(item);assert.equal(d.side,56*scale);return geometry(d.canvas.width,d.canvas.height,28*scale,undefined,undefined,d.side);});
        for(const rect of rectangles){assert.equal(rect.width,56*scale);assert.equal(rect.height,rect.width);assert.equal(rect.radius,28*scale);}
        for(let n=0;n<3;n++)assert.equal(icons[n].width,[40,48,44][n]*scale);
        for(let n=0;n<3;n++){
            const d=engine._itemBackgrounds.get(items[n]),rect=rectangles[n];
            assert.equal(rect.x+rect.width/2+d.background.translation_x,28*scale,'wide buttons keep the circle centred on the icon');
        }
        assert.equal(engine.applicationRadiusLimit('1'),28);
        e.ext.disable();assert.equal(e.errors.length,0);
    }
});


test('settings sliders outside the panel retain live preview while the button is held',()=>{
    for(const edit of [false,true]){
        const e=environment();e.ext.enable();if(edit)e.settings.set_boolean('panel-edit-mode',true);
        e.globalObj.get_pointer=()=>[400,400,256];
        setPanelPrefs(e,{customWidthEnabled:true,widthMode:'fixed',widthPixels:600},'1',false);
        e.ext._onProfilesChanged(e.ext.panelProfilesJson);
        assert.equal(e.actor.width,600,'a settings slider is not a press on a panel drop target');
        e.ext.disable();assert.equal(e.sources.size,0);assert.equal(e.errors.length,0);
    }
});

test('late icon sizes preserve the common hover diameter and native button allocations update it together',()=>{
    const e=environment(),zone=new Actor(),items=[],icons=[];e.actor.add_child(zone);e.panel._centerBox=zone;
    for(let n=0;n<2;n++){
        const item=new Actor({width:56,height:68,styleClass:'grouped-window-list-item-box'});
        const icon=new Actor({x:14,y:18,width:32,height:32});item.add_child(icon);
        item._delegate={iconBox:icon,groupState:{metaWindows:[{}]}};zone.add_child(item);items.push(item);icons.push(icon);
    }
    e.ext.enable();setPanelPrefs(e,{windowIndicatorsEnabled:true,windowIndicatorBackgroundRadius:10});
    const engine=e.ext._styleEngine,drawings=items.map(item=>engine._itemBackgrounds.get(item));
    assert.ok(Math.abs(drawings[1].background.translation_x-2*20/56)<1e-8);
    Object.assign(icons[0],{x:6,y:10,width:48,height:48});icons[0].emit('allocation-changed');
    for(const drawing of drawings){assert.equal(drawing.side,56);assert.ok(Math.abs(drawing.background.translation_x-2*20/56)<1e-8);}
    items[1].width=40;icons[1].x=6;items[1].emit('allocation-changed');
    for(const drawing of drawings){assert.equal(drawing.side,40);assert.equal(drawing.background.translation_x,1);}
    assert.equal(engine.applicationRadiusLimit('1'),20);
    assert.equal(icons[1].width,32,'common hover geometry must not resize the smaller native icon');
    e.ext.disable();assert.equal(e.errors.length,0);
});


test('unallocated icon boxes retain their native centre until a valid allocation arrives',()=>{
    const e=environment();const item=new Actor({width:56,height:68}),wrapper=new Actor({x:3,y:4,width:50,height:60});
    const box=new Actor({x:1,y:6,width:48,height:48});wrapper.add_child(box);item.add_child(wrapper);item._delegate={iconBox:box};
    box._allocationOverride=wrapper._allocationOverride=()=>({x1:0,y1:0,x2:0,y2:0});
    assert.deepEqual(Array.from(e.ext._styleEngine._localIconCenter(item)),[28,34]);
    box._allocationOverride=()=>({x1:1,y1:8,x2:49,y2:56});
    assert.deepEqual(Array.from(e.ext._styleEngine._localIconCenter(item)),[28,36]);
});


test('cold hidden docks prepare current length before native reveal without touching its edge axis',()=>{
    for(const edge of [0,1,2,3])for(const mode of ['true','intel'])for(const scale of [1,2]){
        const e=environment();e.panel.panelPosition=edge;e.globalObj.ui_scale=scale;
        e.settings.values['panels-autohide']=[`1:${mode}`];e.panel._hidden=true;
        const horizontal=edge<2;
        const thickness=40*scale;
        Object.assign(e.actor,{x:0,y:0,width:horizontal?1920:thickness,height:horizontal?thickness:1080});
        const edgeValue=edge===0?1-thickness:edge===1?1079:edge===2?1-thickness:1919;
        if(horizontal)e.actor.y=edgeValue;else e.actor.x=edgeValue;
        const nativeAxis=horizontal?'y':'x',nativeSize=horizontal?'height':'width';
        const originalSize=e.actor[nativeSize];
        e.ext.enable();
        setPanelPrefs(e,{customHeightEnabled:false,customWidthEnabled:true,widthMode:'fixed',widthPixels:300,edgeOffsetEnabled:true,edgeMargin:12,adaptiveFullPanelEnabled:false,adaptiveAttachEnabled:false});
        assert.equal(e.actor[nativeAxis],edgeValue);assert.equal(e.actor[nativeSize],originalSize);
        assert.equal(state(e).lastDesiredGeometryRect[horizontal?'width':'height'],300*scale);
        let showGeometry;const ease=e.actor.ease.bind(e.actor);
        e.actor.ease=params=>{showGeometry=[e.actor.x,e.actor.y,e.actor.width,e.actor.height];return ease(params);};
        e.panel._showPanel();assert.equal(horizontal?showGeometry[2]:showGeometry[3],300*scale,'native zones are revealed at the final length');
        e.ext.disable();assert.equal(e.errors.length,0);
    }
});

test('autohide length repair never calls setters for the native animated axis',()=>{
    for(const edge of [0,1,2,3]){
        const e=environment();e.panel.panelPosition=edge;e.settings.values['panels-autohide']=['1:intel'];
        e.ext.enable();setPanelPrefs(e,{customWidthEnabled:true,widthMode:'fixed',widthPixels:600,edgeOffsetEnabled:true,edgeMargin:12});
        const desired=state(e).lastDesiredGeometryRect,horizontal=edge<2;
        if(horizontal){e.actor.x=0;e.actor.width=1920;e.actor.y=1050;}else{e.actor.y=0;e.actor.height=1080;e.actor.x=15;}
        const animated=e.actor[horizontal?'y':'x'];
        e.actor.get_transition=axis=>axis===(horizontal?'y':'x')?{}:null;
        e.actor.set_position=()=>assert.fail('compound position setter would touch the native easing axis');
        e.actor.set_size=()=>assert.fail('compound size setter would touch native thickness');
        assert.equal(e.ext._panelGeometryManager.reassertCached(e.panel,state(e)),true);
        assert.equal(e.actor[horizontal?'y':'x'],animated);
        assert.equal(e.actor[horizontal?'x':'y'],desired[horizontal?'x':'y']);
        assert.equal(e.actor[horizontal?'width':'height'],600);
        delete e.actor.set_position;delete e.actor.set_size;e.ext.disable();assert.equal(e.errors.length,0);
    }
});


test('hidden content docks remeasure real content instead of freezing their old length',()=>{
    for(const edge of [0,1,2,3])for(const mode of ['true','intel']){
        const e=environment();e.panel.panelPosition=edge;e.settings.values['panels-autohide']=[`1:${mode}`];
        const zone=new Actor();let contentLength=240;zone.get_preferred_width=zone.get_preferred_height=()=>[contentLength,contentLength];
        e.panel._centerBox=zone;e.actor.add_child(zone);e.ext.enable();
        setPanelPrefs(e,{customWidthEnabled:true,widthMode:'content',contentPadding:0,sideMargin:0,edgeOffsetEnabled:true,edgeMargin:12});
        e.panel._hidden=true;const horizontal=edge<2,nativeAxis=horizontal?'y':'x';e.actor[nativeAxis]=edge===0?-39:edge===1?1079:edge===2?-39:1919;
        const hiddenCoordinate=e.actor[nativeAxis],nativeSize=e.actor[horizontal?'height':'width'];
        contentLength=60;zone.emit('allocation-changed');e.flush();
        assert.equal(e.actor[horizontal?'width':'height'],60,'below 200px must use the current content, including while hidden');
        assert.equal(e.actor[nativeAxis],hiddenCoordinate);assert.equal(e.actor[horizontal?'height':'width'],nativeSize);
        assert.equal(e.panel._centerBox,zone);e.ext.disable();assert.equal(e.errors.length,0);
    }
});


test('queued native reveals do not expose an empty floating background before boxes are shown',()=>{
    for(const edge of [0,1,2,3])for(const mode of ['true','intel']){
        const e=environment();e.panel.panelPosition=edge;e.settings.values['panels-autohide']=[`1:${mode}`];
        e.ext.enable();setPanelPrefs(e,{customWidthEnabled:true,widthMode:'fixed',widthPixels:300,edgeOffsetEnabled:true,edgeMargin:12});
        const horizontal=edge<2,axis=horizontal?'y':'x',hidden=edge===0?-39:edge===1?1079:edge===2?-39:1919;
        e.panel._hidden=true;e.panel._shouldShow=true;e.actor[axis]=hidden;
        e.panel.getIsVisible=()=>!e.panel._hidden||e.panel._shouldShow;
        assert.equal(e.panel.getIsVisible(),true,'Cinnamon public visibility includes the queued reveal');
        e.ext._syncAllPanels(true);assert.equal(e.actor[axis],hidden,'only native show may start the floating movement');
        assert.equal(e.actor[horizontal?'width':'height'],300);
        e.panel._showPanel();assert.equal(e.actor[axis],state(e).lastDesiredGeometryRect[axis]);
        e.ext.disable();assert.equal(e.errors.length,0);
    }
});

test('cold content reveal measures mapped native icons before the first animated frame',()=>{
    for(const edge of [0,1,2,3])for(const mode of ['true','intel'])for(const scale of [1,2]){
        const e=environment();e.panel.panelPosition=edge;e.globalObj.ui_scale=scale;
        e.settings.values['panels-autohide']=[`1:${mode}`];e.panel._hidden=true;
        const horizontal=edge<2,axis=horizontal?'y':'x',length=horizontal?'width':'height';
        const zone=new Actor({visible:false});
        zone.get_preferred_width=zone.get_preferred_height=()=>zone.visible?[420*scale,420*scale]:[84*scale,84*scale];
        e.panel._centerBox=zone;e.actor.add_child(zone);e.ext.enable();
        setPanelPrefs(e,{customHeightEnabled:false,customWidthEnabled:true,widthMode:'content',contentPadding:0,sideMargin:0,edgeOffsetEnabled:true,edgeMargin:12,adaptiveFullPanelEnabled:false,adaptiveAttachEnabled:false});
        assert.equal(zone.visible,false,'measurement must not map or allocate native zones');
        assert.equal(state(e).lastDesiredGeometryRect[length],84*scale,'hidden icons are incomplete, as on Cinnamon cold reload');
        const nativeCoordinate=e.actor[axis];let beforeEase;const ease=e.actor.ease.bind(e.actor);
        e.actor.ease=params=>{beforeEase={length:e.actor[length],coordinate:e.actor[axis]};return ease(params);};
        e.panel._showPanel();
        assert.equal(beforeEase.length,420*scale,'mapped preferred sizes are applied before native easing/paint');
        assert.equal(beforeEase.coordinate,nativeCoordinate,'preparation must not move the hidden edge coordinate');
        assert.equal(e.actor[length],420*scale);assert.equal(state(e).lastDesiredGeometryRect[length],420*scale);
        e.ext.disable();assert.equal(e.errors.length,0);assert.equal(e.sources.size,0);
    }
});

test('Overview prepares a cold mapped dock before paint and waits for a pressed target to release',()=>{
    for(const pressed of [false,true])for(const edge of [0,1,2,3])for(const mode of ['content','fixed']){
        const e=environment();e.panel.panelPosition=edge;e.settings.values['panels-autohide']=['1:intel'];e.panel._hidden=true;
        const zone=new Actor({visible:false});zone.get_preferred_width=zone.get_preferred_height=()=>zone.visible?[420,420]:[84,84];
        e.panel._centerBox=zone;e.actor.add_child(zone);e.ext.enable();
        setPanelPrefs(e,{customWidthEnabled:true,widthMode:mode,widthPixels:420,contentPadding:0,sideMargin:0,edgeOffsetEnabled:true,edgeMargin:12,adaptiveFullPanelEnabled:false});
        assert.equal(state(e).geometryApplied,false);
        zone.show();e.panel._hidden=false;e.actor.set_size(1920,1080);e.actor.set_position(0,1040);
        const horizontal=edge<2,axis=horizontal?'y':'x',length=horizontal?'width':'height';
        if(pressed)e.globalObj.get_pointer=()=>[e.actor.x+1,e.actor.y+1,256];
        e.main.overview.emit('showing');
        if(pressed){
            assert.equal(state(e).geometryApplied,false,'the press target must remain stationary');
            const id=e.ext._panelRuntimeObserver._contentSettleIds.get('1'),timer=e.sources.get(id);assert.ok(timer);
            assert.equal(timer.fn(),true,'retry only while the native gesture is active');e.globalObj.get_pointer=()=>[0,0,0];
            e.sources.delete(id);assert.equal(timer.fn(),false);
        }
        assert.equal(state(e).geometryApplied,true);assert.equal(e.actor[length],420,'no full-monitor frame after mapped preparation');
        assert.equal(e.actor[axis],state(e).lastDesiredGeometryRect[axis],'mapped idle dock is floated before the first paint');
        e.ext.disable();assert.equal(e.errors.length,0);assert.equal(e.sources.size,0);
    }
});

test('Overview restores warm hidden docks before paint and keeps idle entry and exit geometry',()=>{
    for(const edge of [0,1,2,3])for(const mode of ['false','true','intel'])for(const customWidth of [false,true]){
        const e=environment();e.panel.panelPosition=edge;e.settings.values['panels-autohide']=[`1:${mode}`];
        e.ext.enable();setPanelPrefs(e,{customWidthEnabled:customWidth,widthMode:'fixed',widthPixels:420,edgeOffsetEnabled:true,edgeMargin:12,adaptiveFullPanelEnabled:false});
        const wanted={...state(e).lastDesiredGeometryRect},horizontal=edge<2,axis=horizontal?'y':'x';
        assert.equal(state(e).geometryApplied,true);
        e.panel._hidden=true;e.actor[axis]=edge===0?-39:edge===1?1079:edge===2?-39:1919;
        // Overview maps a previously hidden dock before emitting showing; no native _showPanel call.
        e.actor.set_position(0,horizontal&&edge===1?1040:0);e.panel._hidden=false;
        e.main.overview.emit('showing');
        const geometry=()=>({x:e.actor.x,y:e.actor.y,width:e.actor.width,height:e.actor.height});
        assert.deepEqual(geometry(),wanted,'showing must restore the complete warm visible rectangle synchronously');
        e.actor.set_size(horizontal?1920:40,horizontal?40:1080);
        e.actor.set_position(edge===3?1880:0,edge===1?1040:0);
        assert.deepEqual(geometry(),wanted,'later native entry writes must not expose the stock edge');
        e.main.overview.emit('hidden');
        e.actor.set_position(edge===3?1880:0,edge===1?1040:0);
        assert.deepEqual(geometry(),wanted,'exit must not wait for the shell-settle timer to restore the margin');
        e.ext.disable();assert.equal(e.sources.size,0);assert.equal(e.errors.length,0);
    }
});

test('pending native rebuild preserves immediate Overview presentation and executes after exit',()=>{
    for(const reason of ['theme-set','panels-height']){
        const e=environment(),win=maxWindow();e.workspace.windows=[win];e.setFocusWindow(win);e.ext.enable();
        setPanelPrefs(e,{customWidthEnabled:true,widthMode:'fixed',widthPixels:420,edgeOffsetEnabled:true,edgeMargin:12,adaptiveFullPanelEnabled:true});
        assert.equal(state(e).fullPanelMode,true);
        const coordinator=e.ext._nativeInteractionCoordinator;
        const run=id=>{const source=e.sources.get(id);assert.ok(source);e.sources.delete(id);assert.equal(source.fn(),false);};
        let rebuilds=0;const rebuild=coordinator._options.performRebuild;
        coordinator._options.performRebuild=(...args)=>{rebuilds++;return rebuild(...args);};
        if(reason==='theme-set')e.main.themeManager.emit('theme-set');
        else e.settings.set_strv('panels-height',['1:48']);
        const pending=coordinator.rebuildSourceId;assert.ok(pending);
        const saved=e.ext.panelProfilesJson;
        e.main.overview.visible=true;e.main.overview.emit('showing');
        assert.equal(state(e).fullPanelMode,false,'a pending rebuild must not block the Overview dock');
        assert.equal(e.actor.width,420);assert.equal(coordinator.rebuildSourceId,pending,'the rebuild must remain pending');
        assert.ok(e.ext._panelOwnership.nativeReasons.includes('shell:overview'));
        assert.equal(coordinator.shellViewSync,false,'the scoped bypass must end after the preview');
        run(pending);assert.equal(rebuilds,0,'native rebuild work still waits for shell ownership release');
        assert.equal(coordinator.deferredRebuildReason,reason);
        assert.equal(e.actor.width,420);assert.equal(state(e).fullPanelMode,false);
        e.main.overview.emit('hiding');assert.equal(state(e).fullPanelMode,true,'exit restores the desktop policy immediately');
        e.main.overview.visible=false;e.main.overview.emit('hidden');
        run(coordinator.shellSettleSourceId);assert.ok(coordinator.rebuildSourceId);
        run(coordinator.rebuildSourceId);assert.equal(rebuilds,1,'the requested rebuild runs once after shell settle');
        assert.equal(coordinator.deferredRebuildReason,null);assert.equal(state(e).fullPanelMode,true);
        assert.equal(e.ext.panelProfilesJson,saved,'presentation and rebuild preserve the profile document');
        e.ext.disable();assert.equal(e.sources.size,0);assert.equal(e.errors.length,0);
    }
});

test('Overview rebuild bypass retains overlapping ownership and pointer guards',()=>{
    for(const owner of ['pointer','drag','panel-edit','workspace-switch','shell:expo','panel-topology']){
        const e=environment(),win=maxWindow();e.workspace.windows=[win];e.setFocusWindow(win);e.ext.enable();
        setPanelPrefs(e,{customWidthEnabled:true,widthMode:'fixed',widthPixels:420,edgeOffsetEnabled:true,edgeMargin:12,adaptiveFullPanelEnabled:true});
        e.main.themeManager.emit('theme-set');
        const coordinator=e.ext._nativeInteractionCoordinator,pending=coordinator.rebuildSourceId;assert.ok(pending);
        if(owner==='pointer')e.globalObj.get_pointer=()=>[e.actor.x+20,e.actor.y+20,256];
        else if(owner==='drag')e.imports.ui.dnd.isDragging=()=>true;
        else e.ext._panelOwnership.acquire(owner);
        e.main.overview.visible=true;e.main.overview.emit('showing');
        assert.equal(state(e).fullPanelMode,true,owner+': the scoped rebuild bypass must not bypass Cinnamon ownership');
        assert.equal(coordinator.rebuildSourceId,pending);
        if(owner==='pointer')e.globalObj.get_pointer=()=>[-100,-100,0];
        else if(owner==='drag')e.imports.ui.dnd.isDragging=()=>false;
        else e.ext._panelOwnership.release(owner);
        coordinator.syncShellView();
        assert.equal(state(e).fullPanelMode,false,owner+': Overview can resume after the additional guard releases');
        assert.equal(e.actor.width,420);assert.equal(coordinator.rebuildSourceId,pending);
        assert.equal(coordinator.shellViewSync,false);assert.ok(e.ext._panelOwnership.nativeReasons.includes('shell:overview'));
        e.ext.disable();assert.equal(e.sources.size,0);assert.equal(e.errors.length,0);
    }
});

test('Overview floats over maximized windows and restores the desktop window policy on exit',()=>{
    for(const edge of [0,1,2,3])for(const mode of ['false','true','intel'])for(const fullEnabled of [false,true])for(const destination of ['desktop','normal','normal-alone','maximized','fullscreen']){
        const e=environment();e.panel.panelPosition=edge;e.settings.values['panels-autohide']=[`1:${mode}`];
        const win=maxWindow();e.workspace.windows=[win];e.setFocusWindow(win);e.ext.enable();
        setPanelPrefs(e,{customWidthEnabled:true,widthMode:'fixed',widthPixels:420,edgeOffsetEnabled:true,edgeMargin:12,adaptiveFullPanelEnabled:fullEnabled,roundedCornersEnabled:true,cornerRadius:18});
        assert.equal(state(e).fullPanelMode,fullEnabled);
        const reservations=()=>JSON.stringify(e.chrome._trackedActors.filter(d=>d.affectsStruts).map(d=>[d.actor.x,d.actor.y,d.actor.width,d.actor.height]));
        const saved=JSON.stringify(e.ext._profilesDoc),workarea=reservations();
        e.panel._hidden=false;e.panel._disabled=false;
        // A late native reset can leave the mapped panel at the old hide coordinate.
        e.actor[edge<2?'y':'x']=edge===0?-39:edge===1?1079:edge===2?-39:1919;
        e.main.overview.emit('showing');
        const floating={...state(e).lastDesiredGeometryRect};
        assert.equal(state(e).fullPanelMode,false);assert.equal(state(e).attachedToEdge,false);
        assert.equal(e.actor[edge<2?'width':'height'],420);assert.ok(e.actor.style.includes('border-radius: 18px;'));
        assert.deepEqual({x:e.actor.x,y:e.actor.y,width:e.actor.width,height:e.actor.height},floating);
        assert.equal(reservations(),workarea,'Overview must not resize maximized windows through reservation changes');
        if(destination==='desktop')e.workspace.showingDesktop=true;
        if(destination==='normal'||destination==='normal-alone'){
            if(destination==='normal-alone')win.minimized=true;
            const normal=new Window();e.workspace.windows.push(normal);e.setFocusWindow(normal);
        }
        if(destination==='fullscreen'){win.maximized_horizontally=false;win.maximized_vertically=false;win.fullscreen=true;}
        e.ext._syncAllPanels(false);
        assert.deepEqual({x:e.actor.x,y:e.actor.y,width:e.actor.width,height:e.actor.height},floating,'the open Overview retains its floating dock');
        e.main.overview.emit('hiding');
        assert.equal(state(e).fullPanelMode,fullEnabled&&!['desktop','normal-alone'].includes(destination));
        if(!state(e).fullPanelMode)assert.deepEqual({x:e.actor.x,y:e.actor.y,width:e.actor.width,height:e.actor.height},floating);
        assert.equal(reservations(),workarea,'exit geometry must not resize windows during their animation');
        const restored={x:e.actor.x,y:e.actor.y,width:e.actor.width,height:e.actor.height};
        e.main.overview.emit('hidden');
        assert.deepEqual({x:e.actor.x,y:e.actor.y,width:e.actor.width,height:e.actor.height},restored,'hidden must not introduce another size change');
        const id=e.ext._nativeInteractionCoordinator.shellSettleSourceId,source=e.sources.get(id);assert.ok(source);
        e.sources.delete(id);assert.equal(source.fn(),false);e.flush();
        assert.deepEqual({x:e.actor.x,y:e.actor.y,width:e.actor.width,height:e.actor.height},restored,'settle must not cause a second mode change');
        assert.equal(JSON.stringify(e.ext._profilesDoc),saved,'Overview never rewrites saved profile choices');
        assert.equal(e.panel._hidden,false);assert.equal(e.panel._disabled,false);
        e.ext.disable();assert.equal(e.sources.size,0);assert.equal(e.errors.length,0);
    }
});

test('Modern Overview on X11 applies geometry before style, restores both together, and cancels stale style updates',()=>{
    const e=environment(),win=maxWindow();
    e.imports.gi.Meta.is_wayland_compositor=()=>false;
    e.main.overview.showAppGrid=()=>{};
    e.workspace.windows=[win];e.setFocusWindow(win);e.ext.enable();
    setPanelPrefs(e,{customWidthEnabled:true,widthMode:'fixed',widthPixels:420,
        adaptiveFullPanelEnabled:true,roundedCornersEnabled:true,cornerRadius:18});
    const coordinator=e.ext._nativeInteractionCoordinator;
    const style=e.ext._styleEngine,original=style.sync,calls=[];
    style.sync=function(...args){calls.push(args[1].fullPanelMode);return original.apply(this,args);};
    const geometry=()=>[e.actor.x,e.actor.y,e.actor.width,e.actor.height];
    const desktop=geometry();
    e.main.overview.visible=true;e.main.overview.emit('showing');
    assert.equal(e.actor.width,420);
    assert.deepEqual(calls,[]);
    const overview=geometry();
    e.main.overview.emit('shown');e.main.overview.emit('shown');
    const id=coordinator._overviewStyleSettleId,source=e.sources.get(id);
    assert.ok(source);
    e.sources.delete(id);assert.equal(source.fn(),false);
    assert.deepEqual(calls,[false]);
    assert.deepEqual(geometry(),overview);

    // The desktop style returns with the desktop geometry, so St never paints
    // the Overview node (and its box-shadow) at the desktop size.
    const overviewStyle=e.actor.style;
    e.main.overview.emit('hiding');
    assert.deepEqual(geometry(),desktop);
    assert.deepEqual(calls,[false,true]);
    assert.notEqual(e.actor.style,overviewStyle);
    assert.match(e.actor.style,/transition-duration: 0;/,'the hiding restyle must not start a CSS transition');
    assert.equal(coordinator.styleTransitionSuppressed,false);
    e.main.overview.emit('showing');e.main.overview.emit('shown');
    const stale=e.sources.get(coordinator._overviewStyleSettleId);
    assert.ok(stale);
    e.main.overview.emit('hiding');
    assert.equal(stale.fn(),false);
    assert.deepEqual(calls,[false,true,true]);
    e.main.overview.visible=false;e.main.overview.emit('hidden');
    assert.deepEqual(calls,[false,true,true],'hidden does not repeat the applied hiding pass in the handoff frame');
    assert.deepEqual(geometry(),desktop);
    const settle=e.sources.get(coordinator.shellSettleSourceId);
    assert.ok(settle,'the authoritative settled pass is scheduled');
    e.sources.delete(coordinator.shellSettleSourceId);settle.fn();
    assert.deepEqual(calls,[false,true,true,true]);
    assert.doesNotMatch(e.actor.style,/transition-duration: 0;/,'the settled pass restores the configured transition');
    assert.deepEqual(geometry(),desktop);

    e.main.overview.visible=true;e.main.overview.emit('showing');e.main.overview.emit('shown');
    const afterDisable=e.sources.get(coordinator._overviewStyleSettleId);
    assert.ok(afterDisable);
    e.ext.disable();
    assert.equal(afterDisable.fn(),false);
    assert.equal(e.sources.size,0);assert.equal(e.errors.length,0);
});

function layeredPanel(e,original=''){
    // Cinnamon 6.6 panel: a GenericContainer that lays out children from `allocate`.
    e.imports.gi.GObject.signal_lookup=(name,type)=>name==='allocate'&&type==='CinnamonGenericContainer'?1:0;
    e.imports.gi.Clutter.ActorBox={new:(x1,y1,x2,y2)=>({x1,y1,x2,y2})};
    e.actor.constructor={$gtype:'CinnamonGenericContainer'};
    e.actor.styleClass='panel-bottom';e.actor.style=original;
    e.actor._allocationOverride=()=>({x1:e.actor.x,y1:e.actor.y,x2:e.actor.x+e.actor.width,y2:e.actor.y+e.actor.height});
    e.panel._shouldClipPanel=()=>false; // single monitor
}
const panelLayer=e=>e.actor.children.find(child=>child.name==='adaptive-panel-background')||null;

test('Cinnamon 6.6 panel paint lives on a background layer, so presentation changes never restyle the panel actor',()=>{
    const e=environment(),win=maxWindow();layeredPanel(e);
    e.workspace.windows=[win];e.setFocusWindow(win);e.ext.enable();
    setPanelPrefs(e,{customWidthEnabled:true,widthMode:'fixed',widthPixels:420,adaptiveFullPanelEnabled:true,
        roundedCornersEnabled:true,cornerRadius:18,styleShadowEnabled:true});
    const layer=panelLayer(e);
    assert.ok(layer,'the layer is created');
    assert.equal(e.actor.children[0],layer,'it paints below the applet zones');
    assert.equal(layer.get_style_class_name(),'panel-bottom','theme rules for the panel position apply to the layer');
    assert.equal(layer._hiddenFromPick,true);
    assert.match(layer.style,/background-color: rgba\(30, 30, 30, /);
    assert.match(layer.style,/border-radius: 0px;/,'full mode on the desktop');
    for(const paint of ['background-color: transparent;','box-shadow: none;','border-color: transparent;','transition-duration: 0;'])
        assert.ok(e.actor.style.includes(paint),`panel actor keeps no paint: ${paint}`);
    assert.doesNotMatch(e.actor.style,/rgba\(30, 30, 30/);
    let box=null;layer.allocate=b=>{box=b;};
    e.actor.emit('allocate',{x1:0,y1:0,x2:1920,y2:40},0);
    const a=e.actor.allocation;
    assert.deepEqual(box,{x1:0,y1:0,x2:a.x2-a.x1,y2:a.y2-a.y1},'the layer covers the whole panel, borders included');

    const panelWrites=e.actor.styleWrites,layerWrites=layer.styleWrites;
    e.imports.gi.Meta.is_wayland_compositor=()=>false;e.main.overview.showAppGrid=()=>{};
    e.main.overview.visible=true;e.main.overview.emit('showing');e.main.overview.emit('shown');
    const settle=e.ext._nativeInteractionCoordinator._overviewStyleSettleId;e.sources.get(settle).fn();e.sources.delete(settle);
    assert.match(layer.style,/border-radius: 18px;/,'Overview presentation is floating');
    assert.match(layer.style,/box-shadow: 0 3px 16px rgba\(0, 0, 0, /);
    e.main.overview.emit('hiding');e.main.overview.visible=false;e.main.overview.emit('hidden');
    assert.match(layer.style,/border-radius: 0px;/);
    assert.match(layer.style,/transition-duration: 0;/,'the hiding restyle does not start a CSS transition');
    const shellSettle=e.ext._nativeInteractionCoordinator.shellSettleSourceId;e.sources.get(shellSettle).fn();e.sources.delete(shellSettle);
    assert.doesNotMatch(layer.style,/transition-duration: 0;/,'the settled pass restores the configured transition');
    assert.ok(layer.styleWrites>layerWrites);
    assert.equal(e.actor.styleWrites,panelWrites,'the panel actor (and every applet theme node below it) is never restyled');
    assert.equal(state(e).integrityWarnings.filter(w=>w==='style-diverged').length,0,'the panel style is not reported as diverged');

    e.ext.disable();
    assert.equal(panelLayer(e),null,'disable removes the layer');
    assert.equal(layer.disposed,true);
    assert.equal(e.actor.style,'','disable restores the native panel style');
    assert.equal(e.errors.length,0);
});

test('the background layer keeps external CSS, the native clip extent and recovers from destruction',()=>{
    const external='padding: 2px;';
    const e=environment();layeredPanel(e,external);
    e.panel._shouldClipPanel=()=>true;
    e.ext.enable();
    setPanelPrefs(e,{customWidthEnabled:true,widthMode:'fixed',widthPixels:420,roundedCornersEnabled:true,cornerRadius:12,
        styleShadowEnabled:true,borderEnabled:true,borderWidth:2,borderColor:'rgb(1,2,3)',borderOpacity:50});
    let layer=panelLayer(e);
    assert.ok(e.actor.style.startsWith(external),'external CSS stays on the panel actor');
    assert.ok(layer.style.startsWith(external));
    assert.ok(e.actor.style.includes('border-left: 2px solid transparent;'),'the panel keeps the border width at its ends');
    assert.ok(layer.style.includes('border: 2px solid rgba(1, 2, 3, 0.500);'),'the layer paints the border');
    assert.ok(e.actor.style.includes('box-shadow: 0 3px 16px rgba(0, 0, 0, 0);'),'a clipping panel keeps the shadow extent, unpainted');
    e.panel._shouldClipPanel=()=>false;e.ext._syncAllPanels(true);
    assert.ok(e.actor.style.includes('box-shadow: none;'));

    layer.destroy();
    assert.equal(panelLayer(e),null);
    e.ext._syncAllPanels(true);
    const recreated=panelLayer(e);
    assert.ok(recreated&&recreated!==layer,'an externally destroyed layer is recreated');
    assert.match(recreated.style,/background-color: rgba\(30, 30, 30, /);
    e.actor.styleClass='panel-top';e.actor.emit('notify::style-class');
    assert.equal(recreated.get_style_class_name(),'panel-top','the layer follows the panel position class');
    e.ext.disable();
    assert.equal(e.actor.style,external);assert.equal(panelLayer(e),null);assert.equal(e.errors.length,0);
});

test('a border on a Cinnamon 6.6 panel is painted around the icons without pushing them off centre',()=>{
    // The native window list asks for the whole panel thickness, so a border that
    // narrowed the zones moved every icon down by its width and out of the panel.
    for(const [position,ends] of [[0,['left','right']],[1,['left','right']],[2,['top','bottom']],[3,['top','bottom']]]){
        const e=environment(),{zones}=borderPanel68(e,position);layeredPanel(e);e.ext.enable();
        const reserved=()=>{
            const width={top:0,bottom:0,left:0,right:0};
            for(const [,side,value] of e.actor.style.matchAll(/border(?:-(top|bottom|left|right))?: (\d+)px solid transparent;/g))
                for(const name of side?[side]:Object.keys(width))width[name]=Number(value);
            return Object.keys(width).filter(name=>width[name]===4);
        };
        setPanelPrefs(e,{borderEnabled:true,borderWidth:4,borderColor:'rgb(1,2,3)',borderOpacity:50,borderSides:'all'});
        assert.deepEqual(reserved().sort(),[...ends].sort(),`position ${position}: only the ends`);
        assert.ok(panelLayer(e).style.includes('border: 4px solid rgba(1, 2, 3, 0.500);'),'the layer paints all four sides');
        assert.ok(zones.every(zone=>zone.changes===0),'the zones need no help here');
        setPanelPrefs(e,{borderSides:'inner'});
        assert.deepEqual(reserved(),[],`position ${position}: the inner side only paints`);
        assert.match(e.actor.style,/border: 0px solid transparent;/,'and a theme border cannot narrow the zones either');
        assert.match(panelLayer(e).style,/border-(top|bottom|left|right): 4px solid rgba\(1, 2, 3, 0\.500\);/);
        setPanelPrefs(e,{borderEnabled:false});
        assert.doesNotMatch(e.actor.style,/border(-\w+)?: \d+px/,'without a border the theme keeps its own');
        e.ext.disable();assert.equal(e.actor.style,'');assert.equal(e.errors.length,0);
    }
});

// Cinnamon 6.8 panel: a St.Widget whose allocate places the zones inside its CSS border and padding.
// As in Clutter, a constraint edits the box the parent hands to the actor.
function borderPanel68(e,position,padding=[0,0],kept=null){
    e.imports.gi.Clutter.Constraint=class{constructor(...args){this._init(...args);}_init(){}};
    const vertical=position>1;e.panel.panelPosition=position;
    e.actor.width=vertical?40:1920;e.actor.height=vertical?1080:40;
    const zones=kept||['_leftBox','_centerBox','_rightBox'].map(name=>{
        const zone=e.panel[name]=new Actor();zone.constraints=[];zone.changes=0;
        zone.add_constraint=c=>{zone.constraints.push(c);zone.changes++;};
        zone.remove_constraint=c=>{zone.constraints.splice(zone.constraints.indexOf(c),1);zone.changes++;};
        e.actor.add_child(zone);return zone;
    });
    const node=e.actor.get_theme_node.bind(e.actor);
    e.actor.get_theme_node=()=>Object.assign(node(),{get_border_width:side=>Object.values(border())[side]});
    const border=()=>{
        const width={top:0,bottom:0,left:0,right:0};
        for(const [,side,value] of e.actor.style.matchAll(/border(?:-(top|bottom|left|right))?: (\d+)px solid/g))
            for(const name of side?[side]:Object.keys(width))width[name]=Number(value);
        return width;
    };
    // [start, thickness] of each zone across the panel, then its start along the panel.
    const places=()=>zones.map(zone=>{
        const b=border(),box=vertical
            ?{x1:b.left+padding[0],x2:40-b.right-padding[1],y1:b.top,y2:1080-b.bottom}
            :{x1:b.left,x2:1920-b.right,y1:b.top+padding[0],y2:40-b.bottom-padding[1]};
        zone.constraints.forEach(c=>c.vfunc_update_allocation(zone,box));
        return vertical?[box.x1,box.x2-box.x1,box.y1]:[box.y1,box.y2-box.y1,box.x1];
    });
    return {zones,places};
}

test('a border on a Cinnamon 6.8 panel leaves the whole thickness to the icons',()=>{
    // The zones were narrowed by the border while the window list kept asking for
    // the whole thickness, so the icons moved off centre by up to its width.
    for(const position of [0,1,2,3])for(const padding of [[0,0],[3,1]]){
        const e=environment(),{zones,places}=borderPanel68(e,position,padding);e.ext.enable();
        const across=[padding[0],40-padding[0]-padding[1]],label=`position ${position} padding ${padding}`;
        assert.deepEqual(places(),zones.map(()=>[...across,0]),`${label}: native`);
        assert.ok(zones.every(zone=>zone.changes===0),`${label}: without a border the zones are not touched`);
        for(const sides of ['all','inner'])for(const width of [1,4]){
            setPanelPrefs(e,{borderEnabled:true,borderWidth:width,borderSides:sides});
            assert.equal(panelLayer(e),null);
            assert.match(e.actor.style,new RegExp(`: ${width}px solid rgba`),'the panel paints the border');
            assert.deepEqual(places(),zones.map(()=>[...across,sides==='all'?width:0]),`${label}: ${sides} ${width}`);
        }
        const changes=zones.map(zone=>zone.changes);
        e.ext._syncAllPanels(true);
        assert.deepEqual(zones.map(zone=>zone.changes),changes,`${label}: a pass without news does not relayout the zones`);
        setPanelPrefs(e,{borderEnabled:false});
        assert.ok(zones.every(zone=>zone.constraints.length===0),`${label}: switching the border off gives the zones back`);
        setPanelPrefs(e,{borderEnabled:true});
        assert.ok(zones.every(zone=>zone.constraints.length>0));
        e.ext.disable();
        assert.ok(zones.every(zone=>zone.constraints.length===0),`${label}: disable gives the zones back`);
        assert.equal(e.actor.style,'');assert.equal(e.errors.length,0);
    }
});

test('the zones of a bordered Cinnamon 6.8 panel follow a new position, new zones and a new theme',()=>{
    const e=environment(),first=borderPanel68(e,1);e.ext.enable();
    setPanelPrefs(e,{borderEnabled:true,borderWidth:4,borderSides:'all'});
    assert.deepEqual(first.places()[0],[0,40,4]);
    const moved=borderPanel68(e,3,[0,0],first.zones);e.ext._syncAllPanels(true);
    assert.deepEqual(moved.places(),first.zones.map(()=>[0,40,4]),'the same zones in a vertical panel');
    const second=borderPanel68(e,3,[2,2]);e.ext._syncAllPanels(true);
    assert.ok(first.zones.every(zone=>zone.constraints.length===0),'the replaced zones are released');
    assert.deepEqual(second.places(),second.zones.map(()=>[2,36,4]),'and the new ones are placed');
    e.ext._styleEngine.refreshNativeTheme(e.panel,state(e));
    assert.ok(second.zones.every(zone=>zone.constraints.length===0),'a new theme is read from a clean panel');
    e.ext._syncAllPanels(true);
    assert.deepEqual(second.places(),second.zones.map(()=>[2,36,4]),'and the zones are placed again');
    let touched=0;second.zones[1].disposed=true;second.zones[1].remove_constraint=()=>{touched++;};
    e.ext.disable();assert.equal(touched,0,'a destroyed zone is not touched');assert.equal(e.errors.length,0);
});

test('without the Cinnamon 6.6 allocate signal the panel actor is styled directly',()=>{
    const e=environment();e.ext.enable();
    setPanelPrefs(e,{customWidthEnabled:true,widthMode:'fixed',widthPixels:420});
    assert.equal(panelLayer(e),null);
    assert.match(e.actor.style,/background-color: rgba\(30, 30, 30, /);
    e.ext.disable();assert.equal(e.errors.length,0);
});

// Overview with the timers of its three passes run in order; counts the decoration passes of each phase.
function overviewCycle(e,during={}){
    const engine=e.ext._styleEngine,sync=engine.sync.bind(engine),styled={};let phase='';
    engine.sync=(...args)=>{if(args[5]!==false)styled[phase]=(styled[phase]||0)+1;return sync(...args);};
    const coordinator=e.ext._nativeInteractionCoordinator;
    const run=id=>{const source=e.sources.get(id);if(!source)return;e.sources.delete(id);assert.equal(source.fn(),false);};
    const step=(name,emit)=>{phase=name;emit();during[name]?.();};
    step('showing',()=>{e.main.overview.visible=true;e.main.overview.emit('showing');});
    step('shown',()=>{e.main.overview.emit('shown');run(coordinator._overviewStyleSettleId);});
    step('hiding',()=>e.main.overview.emit('hiding'));
    step('hidden',()=>{e.main.overview.visible=false;e.main.overview.emit('hidden');});
    step('settled',()=>run(coordinator.shellSettleSourceId));
    engine.sync=sync;
    return styled;
}
const modernOverview=e=>{e.imports.gi.Meta.is_wayland_compositor=()=>false;e.main.overview.showAppGrid=()=>{};};

test('an Overview cycle with nothing to change repairs the geometry and leaves the decorations alone',()=>{
    for(const deferred of [false,true]){
        const e=environment();if(deferred)modernOverview(e);
        e.ext.enable();
        setPanelPrefs(e,{customWidthEnabled:true,widthMode:'fixed',widthPixels:420,edgeOffsetEnabled:true,edgeMargin:12,roundedCornersEnabled:true,cornerRadius:18});
        settleGeometry(e);
        const geometry=()=>[e.actor.x,e.actor.y,e.actor.width,e.actor.height],wanted=geometry(),style=e.actor.style;
        const nudge=()=>e.actor.set_position(0,1040);
        nudge();
        const styled=overviewCycle(e,{
            showing(){assert.deepEqual(geometry(),wanted,'showing places the panel');nudge();},
            hiding(){assert.deepEqual(geometry(),wanted,'hiding places the panel');},
            hidden(){nudge();},
            settled(){assert.deepEqual(geometry(),wanted,'the settled pass places the panel');}
        });
        assert.deepEqual(styled,{},`no decoration pass (deferred ${deferred})`);
        assert.equal(e.actor.style,style);
        e.ext.disable();assert.equal(e.sources.size,0);assert.equal(e.errors.length,0);
    }
});

test('decoration work requested during Overview runs once, in the next pass',()=>{
    for(const deferred of [false,true])for(const phase of ['showing','shown','hidden']){
        const e=environment();if(deferred)modernOverview(e);
        e.ext.enable();
        setPanelPrefs(e,{customWidthEnabled:true,widthMode:'fixed',widthPixels:420,roundedCornersEnabled:true,cornerRadius:18});
        settleGeometry(e);
        const styled=overviewCycle(e,{[phase](){e.ext._queueUpdate(1<<1,'1');}});
        const next={showing:deferred?'shown':'hiding',shown:'hiding',hidden:'settled'}[phase];
        assert.deepEqual(styled,{[next]:1},`requested at ${phase} (deferred ${deferred})`);
        assert.equal(e.ext._updateScheduler.pendingPanelDirtyCount,0,'nothing is left waiting');
        assert.equal(e.ext._updateScheduler.pendingGlobalDirtyMask,0);
        e.ext.disable();assert.equal(e.sources.size,0);assert.equal(e.errors.length,0);
    }
});

test('a shell view pass that cannot run keeps the requested work',()=>{
    const e=environment();e.ext.enable();
    e.ext._updateScheduler.cancel();e.ext._updateScheduler.clearPending();e.ext._updateScheduler.markPanel('1',1<<1);
    e.ext._syncing=true;e.ext._syncPendingPanels(1);assert.equal(e.ext._updateScheduler.pendingPanelDirtyCount,1,'a running pass');
    e.ext._syncing=false;
    e.globalObj.get_pointer=()=>[e.actor.x+20,e.actor.y+20,256];
    e.ext._syncPendingPanels(1);
    assert.equal(e.ext._updateScheduler.pendingPanelDirtyCount,1,'a pressed panel');
    assert.equal(e.ext._updateScheduler.takePending().panelMasks.get('1')&(1<<1),1<<1);
    e.ext.disable();assert.equal(e.sources.size,0);assert.equal(e.errors.length,0);
});

test('a panel mode that changes in Overview is still decorated on the way in and out',()=>{
    for(const deferred of [false,true]){
        const e=environment(),win=maxWindow();if(deferred)modernOverview(e);
        e.workspace.windows=[win];e.setFocusWindow(win);e.ext.enable();
        setPanelPrefs(e,{customWidthEnabled:true,widthMode:'fixed',widthPixels:420,edgeOffsetEnabled:true,edgeMargin:12,adaptiveFullPanelEnabled:true,
            roundedCornersEnabled:true,cornerRadius:18,transitionDuration:180});
        settleGeometry(e);
        const full=e.actor.style;assert.match(full,/border-radius: 0px;/);assert.match(full,/transition-duration: 180;/);
        const styled=overviewCycle(e,{
            showing(){assert.match(e.actor.style,deferred?/border-radius: 0px;/:/border-radius: 18px;/);},
            shown(){assert.match(e.actor.style,/border-radius: 18px;/,'the floating presentation is complete');},
            hiding(){assert.match(e.actor.style,/border-radius: 0px;/);assert.match(e.actor.style,/transition-duration: 0;/);},
            settled(){assert.equal(e.actor.style,full,'the settled pass restores the configured transition');}
        });
        assert.deepEqual(styled,{[deferred?'shown':'showing']:1,hiding:1,settled:1});
        e.ext.disable();assert.equal(e.sources.size,0);assert.equal(e.errors.length,0);
    }
});

test('a window that opens, closes or is minimized updates the indicators without redoing the decorations',()=>{
    const e=environment(),win=new Window();e.workspace.windows=[win];
    const windows=[{}],zone=new Actor({width:120,height:40}),item=new Actor({width:60,height:40,styleClass:'grouped-window-list-item-box bottom'});
    item._delegate={groupState:{metaWindows:windows}};
    zone.add_child(item);e.actor.add_child(zone);e.panel._leftBox=zone;
    e.ext.enable();
    setPanelPrefs(e,{windowIndicatorsEnabled:true,windowIndicatorStyle:'dots',windowIndicatorOpenStyle:'dots',windowIndicatorSize:4,roundedCornersEnabled:true,cornerRadius:12});
    e.flush();settleGeometry(e);
    const engine=e.ext._styleEngine,markers=()=>engine._windowIndicators.get(item).markers.length;
    let decorated=0;const sync=engine.sync.bind(engine);engine.sync=(...args)=>{if(args[5]!==false)decorated++;return sync(...args);};
    assert.equal(markers(),1);
    const count=n=>{windows.length=0;for(let i=0;i<n;i++)windows.push({});};
    for(const [signal,n] of [['map',2],['minimize',3],['unminimize',2],['destroy',1]]){
        count(n);e.globalObj.window_manager.emit(signal);e.flush();
        assert.equal(markers(),n,`${signal}: the indicator follows the window count`);
    }
    count(2);const opened=new Window();e.workspace.windows=[win,opened];e.globalObj.display.emit('window-created',opened);e.flush();
    assert.equal(markers(),2,'window-created');
    count(1);win.minimized=true;win.emit('notify::minimized');e.flush();
    assert.equal(markers(),1,'notify::minimized');
    assert.equal(decorated,0,'nothing a window does redraws the whole panel');
    e.workspace.windows=[maxWindow()];setPanelPrefs(e,{adaptiveFullPanelEnabled:true});decorated=0;
    e.workspace.windows=[];e.globalObj.window_manager.emit('destroy');e.flush();
    assert.equal(state(e).fullPanelMode,false);assert.equal(decorated,1,'a new panel mode still does');
    e.ext.disable();assert.equal(e.sources.size,0);assert.equal(e.errors.length,0);
});

// The grouped window list keeps one list of buttons per workspace and shows one of them.
function workspaceLists(e,...counts){
    const applet=new Actor({x:0,y:0,width:400,height:68}),stage={};
    const onStage=actor=>{for(let a=actor;a;a=a.get_parent())if(a===e.actor)return stage;return null;};
    const lists=counts.map(count=>{
        const box=new Actor({x:0,y:0,width:60*count,height:68}),buttons=[];box.get_stage=()=>onStage(box);
        for(let n=0;n<count;n++){
            const button=new Actor({x:60*n,y:0,width:60,height:68,styleClass:'grouped-window-list-item-box bottom'}),icon=new Actor({x:6,y:10,width:48,height:48});
            button.style='padding: 2px;';button.add_child(icon);button._delegate={iconBox:icon,groupState:{metaWindows:[{}]}};
            button.get_stage=()=>onStage(button);box.add_child(button);buttons.push(button);
        }
        return {box,buttons};
    });
    const show=list=>{for(const child of applet.children)child._parent=null;applet.children=[];applet.add_child(list.box);};
    show(lists[0]);e.actor.add_child(applet);e.panel._centerBox=applet;
    const S=e.load('updateScheduler'),pass=()=>e.ext._syncAllPanels(false,S.DIRTY_GEOMETRY|S.DIRTY_WINDOWS|S.DIRTY_CONTENT_ALLOCATION,null);
    return {lists,pass,go:list=>{show(list);pass();}};
}

test('the window list of another workspace keeps its decoration while it is away',()=>{
    const e=environment(),{lists:[first,second,empty],pass,go}=workspaceLists(e,3,2,0);e.ext.enable();
    setPanelPrefs(e,{windowIndicatorsEnabled:true,windowIndicatorStyle:'dots',windowIndicatorOpenStyle:'dots',windowIndicatorBackgroundRadius:28,appIconHoverAnimationEnabled:true,appIconHoverAnimationType:'plank'});
    const engine=e.ext._styleEngine,St=e.imports.gi.St,Widget=St.Widget;let created=0;
    St.Widget=class extends Widget{constructor(...args){super(...args);created++;}};
    const decoration=button=>[engine._itemBackgrounds.get(button).background,...engine._windowIndicators.get(button).markers],before=first.buttons.map(decoration);
    first.buttons[0].emit('enter-event');assert.notEqual(first.buttons[0]._delegate.iconBox.translation_y,0);
    go(second);assert.equal(created,4,'a list seen for the first time is decorated');
    assert.deepEqual(first.buttons.map(button=>button._delegate.iconBox.translation_y),[0,0,0],'no icon waits displaced');
    created=0;go(first);go(second);go(first);
    assert.equal(created,0,'a list that comes back already has everything');
    assert.deepEqual(first.buttons.map(decoration),before);
    assert.ok(first.buttons.every(button=>button.children.length===3&&button.style.includes('border-radius')));
    first.buttons[1].emit('enter-event');assert.ok(first.buttons.every(button=>button._delegate.iconBox.translation_y));
    go(empty);assert.deepEqual(first.buttons.map(button=>button._delegate.iconBox.translation_y),[0,0,0],'also when the other workspace has no buttons');
    go(second);const [closed,neighbour]=second.buttons;closed.emit('enter-event');assert.notEqual(neighbour._delegate.iconBox.translation_y,0);
    closed.destroy();second.buttons.shift();pass();assert.equal(neighbour._delegate.iconBox.translation_y,0,'closing a hovered button puts its neighbours back');
    e.ext.disable();assert.equal(e.errors.length,0);assert.equal(e.sources.size,0);
});

test('a window list that comes back shows what changed while it was away',()=>{
    const e=environment(),{lists:[first,second],go}=workspaceLists(e,3,2);e.ext.enable();
    setPanelPrefs(e,{windowIndicatorsEnabled:true,windowIndicatorStyle:'dots',windowIndicatorOpenStyle:'dots',windowIndicatorBackgroundRadius:28,appIconHoverAnimationEnabled:true});
    const engine=e.ext._styleEngine,[a,b,c]=first.buttons;
    go(second);
    a._delegate.groupState.metaWindows=[{},{},{}];b.style='padding: 6px;';b.emit('notify::style');b.emit('style-changed');
    setPanelPrefs(e,{windowIndicatorBackgroundRadius:10,windowIndicatorOpenColor:'rgba(1,2,3,1)'});
    const picture=engine._itemBackgrounds.get(a).canvas,painted=picture.invalidations;
    for(const button of second.buttons)button.width=40;second.buttons[0].emit('allocation-changed');
    assert.equal(engine._backgroundPanels.get('1').side,40);assert.equal(picture.invalidations,painted,'an absent button keeps its picture');
    c.destroy();first.buttons.pop();assert.equal(engine._windowIndicators.has(c),false,'a button destroyed while away is forgotten');
    go(first);
    assert.equal(engine._windowIndicators.get(a).markers.length,3);assert.ok(engine._windowIndicators.get(a).markers[0].style.includes('rgba(1, 2, 3'));
    assert.ok(b.style.includes('padding: 6px;')&&b.style.includes('border-radius: 10px'));
    assert.deepEqual([a,b].map(button=>[engine._itemBackgrounds.get(button).radius,engine._itemBackgrounds.get(button).side]),[[10,60],[10,60]]);
    // Whatever is away when the extension leaves is restored too.
    go(second);e.ext.disable();
    assert.deepEqual([a,b,...second.buttons].map(button=>button.style),['padding: 2px;','padding: 6px;','padding: 2px;','padding: 2px;']);
    assert.ok([a,b,...second.buttons].every(button=>button.children.length===1&&button._signals.size===0));
    assert.equal(e.errors.length,0);assert.equal(e.sources.size,0);
});

test('a button taken out of its window list loses its decoration',()=>{
    const e=environment(),{lists:[first],pass}=workspaceLists(e,2);e.ext.enable();
    setPanelPrefs(e,{windowIndicatorsEnabled:true,windowIndicatorBackgroundRadius:28});
    const engine=e.ext._styleEngine,button=first.buttons[1];
    first.box.children.pop();button._parent=null;pass();
    assert.equal(engine._windowIndicators.has(button),false);assert.equal(engine._itemBackgrounds.has(button),false);
    assert.equal(button.style,'padding: 2px;');assert.equal(button.children.length,1);
    e.ext.disable();assert.equal(e.errors.length,0);
});

test('a pass measures and paints each button background once',()=>{
    const e=environment(),Clutter=e.imports.gi.Clutter,Canvas=Clutter.Canvas,paints=new Map();
    // Clutter draws inside set_size() and invalidate(), before they return.
    Clutter.Canvas=class extends Canvas{
        set_size(width,height){super.set_size(width,height);this.invalidate();return true;}
        invalidate(){super.invalidate();this.emit('draw',new Proxy({},{get:(_t,name)=>()=>{if(name==='fill')paints.set(this,(paints.get(this)||0)+1);}}),this.width,this.height);}
    };
    const {lists:[first],pass}=workspaceLists(e,2);e.ext.enable();
    setPanelPrefs(e,{windowIndicatorsEnabled:true,windowIndicatorBackgroundRadius:28,appIconHoverAnimationEnabled:true,roundedCornersEnabled:true,cornerRadius:18});
    const engine=e.ext._styleEngine,measures=new Map(),frame=engine._panelLocalFrame;
    engine._panelLocalFrame=function(panel,target){measures.set(target,(measures.get(target)||0)+1);return frame.call(this,panel,target);};
    const canvas=button=>engine._itemBackgrounds.get(button).canvas,background=button=>engine._itemBackgrounds.get(button).background;
    const count=run=>{paints.clear();measures.clear();run();};
    const added=new Actor({x:120,y:0,width:60,height:68,styleClass:'grouped-window-list-item-box bottom'}),icon=new Actor({x:6,y:10,width:48,height:48});
    added.add_child(icon);added._delegate={iconBox:icon,groupState:{metaWindows:[{}]}};first.box.add_child(added);
    count(pass);
    assert.equal(paints.get(canvas(added)),1,'a new button');assert.ok((measures.get(background(added))||0)<=1);
    assert.equal(paints.size,1,'the others are not painted again');
    for(const look of [{windowIndicatorOpenBackgroundOpacity:40},{windowIndicatorBackgroundRadius:12}]){
        count(()=>setPanelPrefs(e,look));
        for(const button of [...first.buttons,added]){assert.equal(paints.get(canvas(button)),1,Object.keys(look)[0]);assert.ok((measures.get(background(button))||0)<=1);}
    }
    count(()=>e.ext._syncAllPanels(true));assert.equal(paints.size,0,'nothing changed');
    // Outside a pass every change is still painted at once.
    count(()=>{added.width=50;added.emit('allocation-changed');});assert.ok(paints.get(canvas(added))>=1);
    // A pass that fails halfway leaves nothing unpainted.
    const edges=engine._syncRoundedEdgeActors;engine._syncRoundedEdgeActors=()=>{throw new Error('halfway');};
    count(()=>setPanelPrefs(e,{windowIndicatorBackgroundRadius:20}));assert.equal(paints.get(canvas(added)),1);
    engine._syncRoundedEdgeActors=edges;assert.equal(e.errors.length,1);e.errors.length=0;
    count(()=>{added.width=60;added.emit('allocation-changed');});assert.ok(paints.get(canvas(added))>=1);
    e.ext.disable();assert.equal(e.errors.length,0);
});

test('buttons that settle during a layout are painted once, right before the stage paints',()=>{
    const e=environment(),Clutter=e.imports.gi.Clutter,Canvas=Clutter.Canvas,paints=new Map(),draws=new Map();
    Clutter.Canvas=class extends Canvas{
        set_size(width,height){super.set_size(width,height);this.invalidate();return true;}
        invalidate(){super.invalidate();this.emit('draw',new Proxy({},{get:(_t,name)=>()=>{if(name==='fill')paints.set(this,(paints.get(this)||0)+1);}}),this.width,this.height);draws.set(this,(draws.get(this)||0)+1);}
    };
    const stage=e.globalObj.stage=new SignalObject(),listeners=()=>[...stage._signals.values()].length;
    const {lists:[first],pass}=workspaceLists(e,4);e.ext.enable();
    setPanelPrefs(e,{windowIndicatorsEnabled:true,windowIndicatorBackgroundRadius:28,appIconHoverAnimationEnabled:true,roundedCornersEnabled:true,cornerRadius:18});
    const engine=e.ext._styleEngine,canvas=button=>engine._itemBackgrounds.get(button).canvas;
    stage.emit('before-paint');assert.equal(listeners(),0,'nothing is watched between layouts');
    let work=0;for(const name of ['_followItemBackground','_applicationBackgroundSide','_panelLocalFrame']){const f=engine[name];engine[name]=function(...args){if(name!=='_panelLocalFrame'||[...engine._itemBackgrounds.values()].some(record=>record.background===args[1]))work++;return f.apply(this,args);};}
    // The list comes back while its buttons grow: every one changes its size and its place.
    for(const width of [24,40]){
        paints.clear();draws.clear();work=0;
        e.actor.width-=10;e.actor.emit('allocation-changed');
        first.buttons.forEach((button,n)=>{button.width=width;button.x=width*n;button.children.forEach(child=>child.emit('allocation-changed'));button.emit('allocation-changed');});
        assert.equal(paints.size,0,'nothing is painted for a layout that is not finished');assert.equal(work,0,'nor measured');assert.equal(listeners(),1);
        stage.emit('before-paint');
        assert.deepEqual(first.buttons.map(button=>paints.get(canvas(button))),[1,1,1,1]);assert.ok(work<=2*first.buttons.length+2,`${work} measures`);
        for(const button of first.buttons){const drawing=engine._itemBackgrounds.get(button),x=drawing.background.translation_x;engine._followItemBackground(drawing);assert.equal(drawing.background.translation_x,x,'centred on the icon');assert.notEqual(x,0);}
        assert.ok(first.buttons.every(button=>engine._itemBackgrounds.get(button).side===width),'all share the smallest side');
        assert.ok(first.buttons.every(button=>canvas(button).width===width&&draws.get(canvas(button))<=4));
        assert.ok(first.buttons.every(button=>Math.abs(engine._itemBackgrounds.get(button).clip.frame[0]+button.x+engine._itemBackgrounds.get(button).background.translation_x)<1e-6),'clipped where the button is now');
        stage.emit('before-paint');assert.equal([...paints.values()].reduce((a,b)=>a+b),4);assert.equal(listeners(),0);
    }
    // A pass in between paints what it changes, and the stage has nothing left to do.
    paints.clear();first.buttons[0].width=50;first.buttons[0].emit('allocation-changed');pass();
    assert.ok(first.buttons.every(button=>(paints.get(canvas(button))||0)<=1)&&paints.get(canvas(first.buttons[0]))===1);
    const done=[...paints.values()].join();stage.emit('before-paint');assert.equal([...paints.values()].join(),done);assert.equal(listeners(),0);
    // Hover answers at once; turning off in the middle of a layout leaves no listener.
    first.buttons[0].width=44;first.buttons[0].emit('allocation-changed');assert.equal(listeners(),1);
    e.ext.disable();assert.equal(listeners(),0);assert.equal(e.errors.length,0);
});

test('buttons in the same state share one reading of the native colour',()=>{
    const e=environment(),St=e.imports.gi.St,{lists:[first],pass}=workspaceLists(e,4);let probes=0;
    // St hands the same theme node to every actor with the same parent, classes and state.
    const nodes=new Map(),theme=name=>{const key=name.join();if(!nodes.has(key))nodes.set(key,{get_parent:()=>null,get_theme:()=>null,get_element_type:()=>'StWidget',get_element_id:()=>null,
        get_element_classes:()=>['grouped-window-list-item-box'],get_pseudo_classes:()=>name,get_background_color:()=>({red:0,green:0,blue:0,alpha:0})});return nodes.get(key);};
    for(const button of first.buttons){button._delegate.groupState.metaWindows=[];button.get_theme_node=()=>theme([...button.pseudos]);button.get_important=()=>false;}
    St.ThemeContext={get_for_stage:()=>({})};
    St.ThemeNode={new:(...args)=>{probes++;const hover=args[6].includes('hover');return {get_background_color:()=>({red:hover?90:40,green:80,blue:120,alpha:128})};}};
    e.ext.enable();setPanelPrefs(e,{windowIndicatorsEnabled:true,windowIndicatorBackgroundRadius:28,appIconHoverAnimationEnabled:true});
    const engine=e.ext._styleEngine,red=()=>first.buttons.map(button=>engine._itemBackgrounds.get(button).color.red);
    assert.deepEqual(red(),[40,40,40,40]);assert.equal(probes,1);
    first.buttons[2].pseudos.add('hover');first.buttons[2].emit('notify::hover');assert.deepEqual(red(),[40,40,90,40]);assert.equal(probes,2);
    first.buttons[2].pseudos.delete('hover');first.buttons[2].emit('notify::hover');assert.deepEqual(red(),[40,40,40,40]);assert.equal(probes,2,'a state seen before costs nothing');
    // Another inline style is another colour, and a new theme brings new nodes.
    first.buttons[0].style='background-color: red;';pass();assert.equal(probes,2);e.ext._syncAllPanels(true);assert.equal(probes,3);
    nodes.clear();first.buttons[1].emit('notify::hover');assert.equal(probes,4);
    e.ext.disable();assert.equal(e.errors.length,0);
});

test('a workspace switch places every panel and decorates only those that changed',()=>{
    const e=environment(),p2=addPanel(e,{id:2,monitor:1});e.setPanels([e.panel,p2]);e.ext.enable();
    setPanelEnabled(e,'2');
    for(const id of ['1','2'])setPanelPrefs(e,{customWidthEnabled:true,widthMode:'fixed',widthPixels:420,edgeOffsetEnabled:true,edgeMargin:12,roundedCornersEnabled:true,cornerRadius:12},id);
    e.flush();settleGeometry(e);settleGeometry(e,'2');
    const geometry=a=>[a.x,a.y,a.width,a.height],wanted=[geometry(e.actor),geometry(p2.actor)];
    const engine=e.ext._styleEngine,decorated=[],sync=engine.sync.bind(engine);
    engine.sync=(...args)=>{if(args[5]!==false)decorated.push(args[1].panelId);return sync(...args);};
    const change=during=>{
        decorated.length=0;e.globalObj.window_manager.emit('switch-workspace');during?.();
        e.globalObj.window_manager.emit('switch-workspace-complete');
        const id=e.ext._nativeInteractionCoordinator.workspaceSettleSourceId,source=e.sources.get(id);assert.ok(source);e.sources.delete(id);source.fn();
    };
    change(()=>{e.actor.set_position(0,1040);p2.actor.set_position(1920,1040);});
    assert.deepEqual([geometry(e.actor),geometry(p2.actor)],wanted,'both panels are placed');
    assert.deepEqual(decorated,[]);
    // A full window list keeps its size when the other workspace brings a new button.
    const zone=new Actor({width:120,height:40}),button=new Actor({width:60,height:40,styleClass:'grouped-window-list-item-box bottom'});
    button._delegate={groupState:{metaWindows:[{},{}]}};
    e.actor.add_child(zone);e.panel._leftBox=zone;setPanelPrefs(e,{windowIndicatorsEnabled:true,windowIndicatorStyle:'dots',windowIndicatorOpenStyle:'dots'});
    change(()=>zone.add_child(button));
    assert.equal(engine._windowIndicators.get(button)?.markers.length,2);assert.deepEqual(decorated,[]);
    change(()=>e.ext._queueUpdate(1<<1,'2'));
    assert.deepEqual(decorated,['2'],'the work requested during the animation');
    e.flush();assert.deepEqual(decorated,['2'],'once');
    e.ext.disable();assert.equal(e.sources.size,0);assert.equal(e.errors.length,0);
});

test('Overview exit timing preserves nested native owners and clears closing state on reopen or disable',()=>{
    for(const reason of [null,'panel-edit','workspace-switch','panel-topology','shell:expo']){
        const e=environment(),win=maxWindow();e.workspace.windows=[win];e.setFocusWindow(win);e.ext.enable();
        setPanelPrefs(e,{customWidthEnabled:true,widthMode:'fixed',widthPixels:420,edgeOffsetEnabled:true,edgeMargin:12,adaptiveFullPanelEnabled:true});
        e.main.overview.emit('showing');assert.equal(state(e).fullPanelMode,false);
        if(reason)e.ext._panelOwnership.acquire(reason);
        const writes=e.ext._metrics.geometryWrites;e.main.overview.emit('hiding');
        assert.equal(state(e).fullPanelMode,!reason);
        assert.ok(e.ext._panelOwnership.nativeReasons.includes('shell:overview:hiding'));
        assert.equal(e.ext._panelOwnership.authority,'cinnamon','closing retains native animation ownership');
        if(reason){assert.equal(e.ext._metrics.geometryWrites,writes);e.ext._panelOwnership.release(reason);}
        e.main.overview.emit('showing');
        assert.equal(state(e).fullPanelMode,false);assert.equal(e.actor.width,420);
        assert.equal(e.ext._panelOwnership.nativeReasons.includes('shell:overview:hiding'),false,'a reopened Overview must clear the previous exit phase');
        e.main.overview.emit('hiding');assert.equal(state(e).fullPanelMode,true);
        e.ext.disable();assert.equal(e.ext._panelOwnership.nativeReasons.length,0);assert.equal(e.sources.size,0);assert.equal(e.errors.length,0);
    }
});

test('Overview floating policy resumes after releasing a pressed warm full-panel target',()=>{
    const e=environment(),win=maxWindow();e.workspace.windows=[win];e.setFocusWindow(win);e.ext.enable();
    setPanelPrefs(e,{customWidthEnabled:true,widthMode:'fixed',widthPixels:420,edgeOffsetEnabled:true,edgeMargin:12,adaptiveFullPanelEnabled:true});
    const initial=[e.actor.x,e.actor.y,e.actor.width,e.actor.height];
    e.globalObj.get_pointer=()=>[e.actor.x+1,e.actor.y+1,256];e.main.overview.emit('showing');
    assert.equal(state(e).fullPanelMode,true);assert.deepEqual([e.actor.x,e.actor.y,e.actor.width,e.actor.height],initial);
    const id=e.ext._nativeInteractionCoordinator.profileSettleSourceId,source=e.sources.get(id);assert.ok(source);
    assert.equal(source.fn(),true,'the pressed target stays stationary');
    e.globalObj.get_pointer=()=>[-100,-100,0];e.sources.delete(id);assert.equal(source.fn(),false);
    assert.equal(state(e).fullPanelMode,false);assert.equal(e.actor.width,420);assert.equal(e.actor.y,1028);
    e.ext.disable();assert.equal(e.sources.size,0);assert.equal(e.errors.length,0);
});

test('cold Overview preparation waits for concurrent native topology or workspace ownership',()=>{
    for(const reason of ['panel-topology','workspace-switch','workspace-settle']){
        const e=environment();e.settings.values['panels-autohide']=['1:intel'];e.panel._hidden=true;
        const zone=new Actor({visible:false});zone.get_preferred_width=()=>zone.visible?[420,420]:[84,84];
        e.panel._centerBox=zone;e.actor.add_child(zone);e.ext.enable();
        setPanelPrefs(e,{customWidthEnabled:true,widthMode:'content',contentPadding:0,sideMargin:0,edgeOffsetEnabled:true,edgeMargin:12,adaptiveFullPanelEnabled:false});
        e.ext._panelStateManager.prepareTopologyChange();e.ext._panelOwnership.acquire(reason);
        zone.show();e.panel._hidden=false;e.actor.set_size(1920,40);e.actor.set_position(0,1040);
        const writes=e.ext._metrics.geometryWrites;e.main.overview.emit('showing');
        assert.equal(state(e).geometryApplied,false,`${reason}: native reconstruction keeps allocation ownership`);
        assert.equal(e.actor.width,1920);assert.equal(e.actor.x,0);
        assert.equal(e.ext._metrics.geometryWrites,writes,`${reason}: showing must not write panel geometry`);
        e.ext.disable();assert.equal(e.errors.length,0);assert.equal(e.sources.size,0);
    }
});

test('cold content reveal prepares edge-attached docks without changing native destinations or visibility callbacks',()=>{
    for(const edge of [0,1,2,3])for(const mode of ['true','intel'])for(const attached of [false,true])for(const scale of [1,2]){
        const e=environment();e.panel.panelPosition=edge;e.globalObj.ui_scale=scale;
        e.settings.values['panels-autohide']=[`1:${mode}`];e.panel._hidden=true;
        if(attached)e.workspace.windows=[maxWindow()];
        const nativeMouse=e.panel._mouseOnPanel,nativeUpdate=e.panel._updatePanelVisibility;
        const horizontal=edge<2,axis=horizontal?'y':'x',length=horizontal?'width':'height';
        const zone=new Actor({visible:false});zone.get_preferred_width=zone.get_preferred_height=()=>zone.visible?[420*scale,420*scale]:[84*scale,84*scale];
        e.panel._centerBox=zone;e.actor.add_child(zone);e.ext.enable();
        setPanelPrefs(e,{customHeightEnabled:false,customWidthEnabled:true,widthMode:'content',contentPadding:0,sideMargin:0,edgeOffsetEnabled:attached,edgeMargin:12,adaptiveAttachEnabled:attached,adaptiveFullPanelEnabled:false});
        assert.equal(e.panel._mouseOnPanel,nativeMouse);assert.equal(e.panel._updatePanelVisibility,nativeUpdate);
        assert.equal(state(e).lastDesiredGeometryRect[length],84*scale);
        const coordinate=e.actor[axis],size=e.actor[horizontal?'height':'width'];let beforeEase;
        const ease=e.actor.ease.bind(e.actor);e.actor.ease=params=>{beforeEase={length:e.actor[length],coordinate:e.actor[axis],target:params[axis]};return ease(params);};
        e.panel._showPanel();
        assert.equal(beforeEase.length,420*scale);assert.equal(beforeEase.coordinate,coordinate);
        const monitor=e.globalObj.display.get_monitor_geometry(0);
        const destination=edge===0?monitor.y:edge===1?monitor.y+monitor.height-size:edge===2?monitor.x:monitor.x+monitor.width-size;
        assert.equal(beforeEase.target,destination,'only floating profiles may redirect the native reveal destination');
        assert.equal(e.panel._mouseOnPanel,nativeMouse);assert.equal(e.panel._updatePanelVisibility,nativeUpdate);
        e.ext.disable();assert.equal(e.errors.length,0);assert.equal(e.sources.size,0);
    }
});

test('native reveal survives a geometry preparation failure and restores its temporary ease wrapper',()=>{
    const e=environment();e.settings.values['panels-autohide']=['1:intel'];e.ext.enable();
    setPanelPrefs(e,{customWidthEnabled:true,widthMode:'fixed',widthPixels:300,edgeOffsetEnabled:true,edgeMargin:12});
    e.panel._hidden=true;const ease=e.actor.ease;
    e.ext._panelGeometryManager.prepareReveal=()=>{throw new Error('preparation failed');};
    e.panel._showPanel();assert.equal(e.panel._hidden,false);assert.equal(e.actor.ease,ease);
    assert.equal(e.actor.y,state(e).lastDesiredGeometryRect.y);assert.equal(e.errors.length,1);
    assert.match(String(e.errors[0]),/could not prepare native reveal geometry/);
    e.ext.disable();assert.equal(e.sources.size,0);
});

test('reveal preparation does not move a native DND target or a replaced actor',()=>{
    const e=environment();e.settings.values['panels-autohide']=['1:intel'];e.ext.enable();
    setPanelPrefs(e,{customWidthEnabled:true,widthMode:'fixed',widthPixels:300,edgeOffsetEnabled:true,edgeMargin:12});
    e.actor.width=600;e.actor.x=500;const geometry=state(e).lastDesiredGeometryRect;
    e.imports.ui.dnd.isDragging=()=>true;e.ext._panelGeometryManager.prepareReveal(e.panel,state(e));
    assert.equal(e.actor.width,600);assert.equal(e.actor.x,500);assert.equal(state(e).lastDesiredGeometryRect,geometry);
    e.imports.ui.dnd.isDragging=()=>false;const oldActor=e.actor;e.panel.actor=new Actor();
    e.ext._panelGeometryManager.prepareReveal(e.panel,state(e));assert.equal(oldActor.width,600);assert.equal(e.panel.actor.width,1920);
    e.panel.actor=oldActor;e.ext.disable();assert.equal(e.errors.length,0);
});

test('moving one rounded window does not enumerate or repaint the other windows',()=>{
    const e=environment();
    const windows=Array.from({length:30},()=>new Window());
    const actors=windows.map(win=>new Actor({width:800,height:600,meta_window:win}));
    e.setActors(actors);
    let changes=0,enumerations=0;
    const r=new (e.load('windowRounder').WindowRounder)(()=>changes++);
    r.configure({radius:12,skipMaximized:true,skipTiled:true,exclude:''});e.flush();finishRounding(e,r);
    const original=r._actors.bind(r);r._actors=()=>{enumerations++;return original();};
    const effect=[...actors[0].effects.values()][0];let repaints=0;
    effect.queue_repaint=()=>repaints++;
    const before=changes;
    for(let frame=0;frame<120;frame++){
        windows[0].frame.x++;windows[0].buffer.x++;
        windows[0].emit('position-changed');actors[0].emit('notify::allocation');e.flush();
    }
    assert.equal(enumerations,0,'movement must use only the moved record');
    assert.equal(repaints,0,'unchanged local frame must retain the cached offscreen surface');
    assert.equal(changes,before,'movement does not publish a new whole-window diagnostic snapshot');
    assert.equal(actors[0].effects.values().next().value,effect);
    windows[0].frame.width=900;windows[0].buffer.width=900;
    windows[0].emit('size-changed');e.flush();paint(effect);
    assert.equal(enumerations,0,'resize must update only the resized window mask');
    assert.equal(effect.uniforms.ap_frame_rect[2],900);assert.equal(repaints,1);
    windows[0].maximized_horizontally=true;windows[0].emit('notify::maximized-horizontally');e.flush();
    assert.equal(actors[0].effects.size,0,'policy changes still remove the effect');
    r.destroy();assert.equal(e.sources.size,0);assert.equal(e.errors.length,0);
});

test('rounded window geometry keeps frame offsets and recovers after an invalid allocation',()=>{
    const {e,win,actor,r,effect}=cornerTestEnvironment();
    win.buffer.x-=5;win.emit('position-changed');paint(effect);
    assert.equal(effect.uniforms.ap_frame_rect[0],5,'buffer/frame offsets remain live without enumeration');
    win.frame.width=0;actor.emit('notify::allocation');assert.equal(actor.effects.size,0);
    win.frame.width=800;actor.emit('notify::allocation');e.flush();assert.equal(actor.effects.size,1);
    r.destroy();assert.equal(e.sources.size,0);assert.equal(e.errors.length,0);
});

test('adaptive opacity trigger: touching, maximized only and focused window only',()=>{
    const e=environment(),touching=new Window({frame:{x:100,y:500,width:800,height:600}}),other=new Window({frame:{x:1000,y:100,width:400,height:300}});
    other.buffer={...other.frame};touching.buffer={...touching.frame};
    e.workspace.windows=[touching,other];e.ext.enable();
    const focus=w=>{e.setFocusWindow(w);e.globalObj.display.emit('notify::focus-window');e.flush();};
    setPanelPrefs(e,{adaptiveEnabled:true,normalOpacity:75,windowOpacity:95});e.flush();
    assert.equal(state(e).lastOpacity,95,'default keeps any touching window');
    setPanelPrefs(e,{adaptiveTrigger:'maximized'});e.flush();
    assert.equal(state(e).lastOpacity,75,'a touching but not maximized window is ignored');
    const max=maxWindow();e.workspace.windows=[touching,other,max];e.globalObj.display.emit('restacked');e.ext._syncAllPanels(true);
    assert.equal(state(e).lastOpacity,95,'a maximized window on this screen adapts');
    e.workspace.windows=[touching,other];e.ext._syncAllPanels(true);
    setPanelPrefs(e,{adaptiveTrigger:'focused'});focus(other);
    assert.equal(state(e).lastOpacity,75,'an unfocused touching window is ignored');
    focus(touching);assert.equal(state(e).lastOpacity,95,'focusing the touching window adapts without a window move');
    focus(other);assert.equal(state(e).lastOpacity,75,'moving focus away restores normal opacity');
    touching.fullscreen=true;e.ext._syncAllPanels(true);
    assert.equal(state(e).lastOpacity,95,'fullscreen windows always use window opacity');
    touching.fullscreen=false;setPanelPrefs(e,{adaptiveEnabled:false,adaptiveTrigger:'touching'});e.flush();
    assert.equal(state(e).lastOpacity,75);e.ext.disable();
});
test('window drag checks live contact without rebuilding membership or panel decorations',()=>{
    const e=environment(),w=new Window();e.workspace.windows=[w];e.ext.enable();
    setPanelPrefs(e,{adaptiveEnabled:true,normalOpacity:75,windowOpacity:95,windowIndicatorsEnabled:true,
        roundedCornersEnabled:true,cornerRadius:20,adaptiveFullPanelEnabled:true});e.flush();
    const style=e.ext._styleEngine,original=style._syncWindowIndicators.bind(style);let decorations=0;
    style._syncWindowIndicators=(...args)=>{decorations++;return original(...args);};
    const snapshots=e.ext._metrics.windowSnapshotBuilds,geometry=e.ext._metrics.geometryWrites,helpers=e.ext._metrics.strutUpdates;
    for(let frame=0;frame<120;frame++){
        w.frame.x++;w.buffer.x++;w.emit('position-changed');e.flush();
    }
    assert.equal(e.ext._metrics.windowSnapshotBuilds,snapshots);
    assert.equal(decorations,0,'contact checks must leave indicators, applets and panel masks alone');
    assert.equal(e.ext._metrics.geometryWrites,geometry);assert.equal(e.ext._metrics.strutUpdates,helpers);
    w.frame.y=500;w.buffer.y=500;w.emit('position-changed');e.flush();
    assert.equal(state(e).lastOpacity,95,'contact must still update opacity during the drag');
    w.frame.y=100;w.buffer.y=100;w.emit('position-changed');e.flush();assert.equal(state(e).lastOpacity,75);
    assert.equal(decorations,0);
    w.frame.y=500;w.buffer.y=500;w.emit('position-changed');e.flush();
    w.minimized=true;w.emit('notify::minimized');e.flush();assert.equal(state(e).lastOpacity,75);
    assert.ok(e.ext._metrics.windowSnapshotBuilds>snapshots,'membership changes still invalidate the snapshot');
    const focus=e.ext._styleEngine.syncFocusedIndicators.bind(style);let focusPasses=0;
    style.syncFocusedIndicators=(...args)=>{focusPasses++;return focus(...args);};
    e.globalObj.display.emit('notify::focus-window');e.flush();
    assert.equal(focusPasses,1,'focus still refreshes existing indicators');
    e.ext.disable();assert.equal(e.sources.size,0);assert.equal(e.errors.length,0);
});

test('moving or resizing a window syncs panels only when contact changes',()=>{
    const e=environment(),w=new Window(),other=new Window({frame:{x:1000,y:100,width:400,height:300},buffer:{x:1000,y:100,width:400,height:300}});
    e.workspace.windows=[w,other];e.ext.enable();
    setPanelPrefs(e,{adaptiveEnabled:true,adaptiveTrigger:'touching',normalOpacity:75,windowOpacity:95});e.flush();
    const syncs=()=>e.ext._metrics.syncPasses;let base=syncs();
    for(let frame=0;frame<120;frame++){w.frame.x++;w.buffer.x++;w.emit('position-changed');e.flush();}
    assert.equal(syncs(),base,'a window that never touches the panel costs no sync pass');
    assert.ok(e.ext._metrics.windowContactSkips>=120);
    for(let frame=0;frame<60;frame++){w.frame.width++;w.buffer.width++;w.emit('size-changed');e.flush();}
    assert.equal(syncs(),base,'a plain resize away from the panel costs no sync pass');
    w.frame.y=500;w.buffer.y=500;w.emit('position-changed');e.flush();
    assert.equal(syncs(),base+1,'starting to touch the panel syncs once');assert.equal(state(e).lastOpacity,95);
    base=syncs();
    for(let frame=0;frame<60;frame++){w.frame.x++;w.buffer.x++;w.emit('position-changed');e.flush();}
    assert.equal(syncs(),base,'sliding along the panel while touching costs no sync pass');assert.equal(state(e).lastOpacity,95);
    other.frame.y=800;other.buffer.y=800;other.emit('position-changed');e.flush();
    assert.equal(syncs(),base+1,'a second window starting to touch is still evaluated');
    w.frame.y=100;w.buffer.y=100;w.emit('position-changed');e.flush();assert.equal(state(e).lastOpacity,95,'the other window still touches');
    other.frame.y=100;other.buffer.y=100;other.emit('position-changed');e.flush();assert.equal(state(e).lastOpacity,75,'leaving contact restores the opacity');
    base=syncs();
    w.maximized_horizontally=w.maximized_vertically=true;w.frame={x:0,y:0,width:1920,height:1040};w.buffer={...w.frame};w.emit('size-changed');e.flush();
    assert.ok(syncs()>base,'a resize that maximizes still takes the full path');assert.equal(state(e).lastOpacity,95);
    w.maximized_horizontally=w.maximized_vertically=false;w.frame={x:100,y:100,width:800,height:600};w.buffer={...w.frame};w.emit('size-changed');e.flush();
    assert.equal(state(e).lastOpacity,75);
    const away=new Window({workspace:1});e.workspace.windows.push(away);e.globalObj.display.emit('window-created',away);e.ext._queueUpdate(1<<2);e.flush();
    away.emit('position-changed');e.flush(); // first report: no earlier frame is known yet
    base=syncs();
    for(let frame=0;frame<30;frame++){away.frame.y=400+frame*10;away.buffer.y=away.frame.y;away.emit('position-changed');e.flush();}
    assert.equal(syncs(),base,'a window on another workspace never costs a pass');assert.equal(state(e).lastOpacity,75);
    away.workspace=0;away.emit('workspace-changed');e.flush();assert.equal(state(e).lastOpacity,95,'bringing it here still adapts');
    away.workspace=1;away.emit('workspace-changed');e.flush();assert.equal(state(e).lastOpacity,75);
    setPanelPrefs(e,{adaptiveTrigger:'focused'});e.flush();e.globalObj.display.focus_window=other;e.globalObj.display.emit('notify::focus-window');e.flush();
    base=syncs();
    w.frame.y=500;w.buffer.y=500;w.emit('position-changed');e.flush();
    assert.equal(syncs(),base,'with the focused trigger an unfocused window never needs a pass');assert.equal(state(e).lastOpacity,75);
    other.frame.y=800;other.buffer.y=800;other.emit('position-changed');e.flush();assert.equal(state(e).lastOpacity,95,'the focused window touching still adapts');
    e.ext.disable();assert.equal(e.sources.size,0);assert.equal(e.errors.length,0);
});
test('a hidden fit-to-content panel follows content that changes width without a new allocation',()=>{
    const e=environment();const zone=new Actor(),empty=new Actor(),end=new Actor();let natural=300;
    zone.get_preferred_width=()=>[natural,natural];empty.get_preferred_width=()=>[0,0];end.get_preferred_width=()=>[0,0];
    e.panel._leftBox=zone;e.panel._centerBox=empty;e.panel._rightBox=end;e.actor.children=[zone,empty,end];
    e.ext.enable();setPanelPrefs(e,{customWidthEnabled:true,widthMode:'content',contentPadding:8,alignment:'center'});e.flush();settleGeometry(e);
    assert.equal(e.actor.width,316);
    e.settings.set_strv('panels-autohide',['1:true']);e.panel._hidden=true;e.flush();settleGeometry(e);
    // Clutter does not allocate a hidden panel: only queue-relayout reports the change.
    const syncs=e.ext._metrics.syncPasses,writes=e.ext._metrics.geometryWrites;
    zone.emit('queue-relayout');settleHiddenContent(e);e.flush();
    assert.equal(e.ext._metrics.geometryWrites,writes,'an unchanged natural size writes nothing');assert.equal(e.ext._metrics.syncPasses,syncs);
    natural=360;zone.emit('queue-relayout');zone.emit('queue-relayout');settleHiddenContent(e);e.flush();
    assert.equal(e.actor.width,376,'the hidden panel grows with its content');
    natural=240;end.emit('queue-relayout');settleHiddenContent(e);e.flush();
    assert.equal(e.actor.width,256,'the hidden panel shrinks with its content');
    assert.equal(e.actor.x,(1920-256)/2,'and stays centered');
    zone.emit('queue-relayout');e.ext.disable();assert.equal(e.sources.size,0,'no timer survives disable');assert.equal(e.errors.length,0);
});
test('a fit-to-content dock shrinks when an applet loses a button while the panel is hidden',()=>{
    // Cinnamon 6.6: a removal below an unmapped zone does not invalidate the sizes Clutter remembers.
    const e=environment();const zone=new Actor(),applet=new Actor(),list=new Actor(),empty=new Actor(),end=new Actor();
    const buttons=[0,1,2,3,4].map(()=>new Actor());let remembered=null,relayouts=0;
    list.children=[...buttons];applet.children=[list];zone.children=[applet];
    list.queue_relayout=()=>{relayouts++;remembered=null;};
    zone.get_preferred_width=()=>{remembered??=list.children.length*60;return [remembered,remembered];};
    empty.get_preferred_width=()=>[0,0];end.get_preferred_width=()=>[0,0];
    e.panel._leftBox=empty;e.panel._centerBox=zone;e.panel._rightBox=end;e.actor.children=[empty,zone,end];
    e.ext.enable();setPanelPrefs(e,{customWidthEnabled:true,widthMode:'content',contentPadding:8,alignment:'center'});e.flush();settleGeometry(e);
    assert.equal(e.actor.width,316);
    e.settings.set_strv('panels-autohide',['1:true']);e.panel._hidden=true;e.flush();settleGeometry(e);
    assert.equal(relayouts,0,'nothing is asked while the content is the same');
    list.children=buttons.slice(1);
    zone.emit('queue-relayout');settleHiddenContent(e);e.flush();
    assert.equal(e.actor.width,256,'the space of the removed button is gone');
    assert.equal(relayouts,1);
    zone.emit('queue-relayout');settleHiddenContent(e);e.flush();
    assert.equal(relayouts,1,'one request for each change, never a loop');
    e.ext.disable();assert.equal(e.sources.size,0);assert.equal(e.errors.length,0);
});
test('unchanged window contact avoids CSS construction and another geometry pass',()=>{
    const e=environment(),w=new Window();e.workspace.windows=[w];e.ext.enable();e.flush();
    const styles=e.ext._styleEngine,geometry=e.ext._panelGeometryManager;
    const build=styles._buildStyle.bind(styles),sync=geometry.sync.bind(geometry);let builds=0,passes=0;
    styles._buildStyle=(...args)=>{builds++;return build(...args);};
    geometry.sync=(...args)=>{passes++;return sync(...args);};
    const expected=e.actor.style;
    for(let frame=0;frame<120;frame++){w.frame.x++;w.buffer.x++;w.emit('position-changed');e.flush();}
    assert.equal(builds,0);assert.equal(passes,0);
    // St emits style-changed when someone else rewrites the panel CSS; that
    // signal, not the next window move, restores the configured style.
    e.actor.set_style('background-color: rgba(255, 0, 0, 1);');e.actor.emit('style-changed');e.flush();
    assert.equal(e.actor.style,'background-color: rgba(255, 0, 0, 1);\n'+expected,'configured panel CSS still wins while preserving the external restore baseline');
    assert.equal(builds,1);
    w.frame.y=500;w.buffer.y=500;w.emit('position-changed');e.flush();
    assert.equal(state(e).lastOpacity,95,'new contact still applies the adapted opacity');
    e.actor.width=500;e.actor.emit('allocation-changed');settleGeometry(e);e.flush();
    assert.equal(e.actor.width,1920,'native allocation drift still restores the desired geometry');
    e.ext.disable();assert.equal(e.sources.size,0);assert.equal(e.errors.length,0);
});

test('window resize resource budget avoids panel decorations and geometry while keeping state transitions live',()=>{
    const e=environment(),win=new Window();e.workspace.windows=[win];e.ext.enable();
    setPanelPrefs(e,{customWidthEnabled:true,widthMode:'fixed',widthPixels:420,edgeOffsetEnabled:true,edgeMargin:12,
        adaptiveFullPanelEnabled:true,windowIndicatorsEnabled:true,roundedCornersEnabled:true});e.flush();
    const styles=e.ext._styleEngine,geometry=e.ext._panelGeometryManager,sync=styles.sync.bind(styles),apply=geometry.sync.bind(geometry);
    let decorations=0,geometryPasses=0;styles.sync=(...args)=>{if(args[5]!==false)decorations++;return sync(...args);};
    geometry.sync=(...args)=>{geometryPasses++;return apply(...args);};
    const writes=e.ext._metrics.geometryWrites;
    for(let frame=0;frame<120;frame++){
        win.frame.width=500+frame;win.emit('size-changed');e.globalObj.window_manager.emit('size-changed');e.flush();
    }
    assert.equal(decorations,0,'a normal resize must not rescan/redecorate panel content');
    assert.equal(geometryPasses,0,'a normal resize must not recalculate unchanged panel geometry');assert.equal(e.ext._metrics.geometryWrites,writes);
    win.frame={x:0,y:0,width:1920,height:1080};win.emit('size-changed');e.flush();
    assert.equal(state(e).lastOpacity,95,'resize must still detect new contact');assert.equal(decorations,0);
    win.maximized_horizontally=true;win.maximized_vertically=true;win.emit('size-changed');e.flush();
    assert.equal(state(e).fullPanelMode,true,'size-only backend notifications still detect maximization');
    win.maximized_horizontally=false;win.maximized_vertically=false;win.frame={x:100,y:100,width:600,height:400};win.emit('size-changed');e.flush();
    assert.equal(state(e).fullPanelMode,false);assert.equal(e.actor.width,420);
    win.fullscreen=true;e.globalObj.window_manager.emit('size-changed');e.flush();assert.equal(state(e).fullPanelMode,true);
    e.ext.disable();assert.equal(e.sources.size,0);assert.equal(e.errors.length,0);
});

test('explicit global invalidation masks keep diagnostics read-only without a targeted panel map',()=>{
    const e=environment();e.ext.enable();setPanelPrefs(e,{customWidthEnabled:true,widthMode:'fixed',widthPixels:420});e.flush();
    const masks=e.load('updateScheduler'),before={...e.ext._metrics};
    e.ext._syncAllPanels(false,masks.DIRTY_DIAGNOSTICS,null);
    assert.equal(e.ext._metrics.panelSyncs,before.panelSyncs,'global diagnostics must not expand to a full panel update');
    assert.equal(e.ext._metrics.geometryWrites,before.geometryWrites);assert.equal(e.ext._metrics.windowSnapshotBuilds,before.windowSnapshotBuilds);
    let decorations=0;const engine=e.ext._styleEngine,sync=engine.sync.bind(engine);engine.sync=(...args)=>{decorations++;return sync(...args);};
    e.ext._syncAllPanels(false,masks.DIRTY_WINDOW_CONTACT,null);assert.equal(decorations,0);
    assert.equal(e.ext._metrics.windowSnapshotBuilds,before.windowSnapshotBuilds,'contact-only must keep membership cached');
    e.ext._syncAllPanels(false,0,null);assert.equal(e.ext._metrics.panelSyncs,before.panelSyncs+1,'an explicit empty mask does no visual work');
    e.ext.disable();assert.equal(e.errors.length,0);assert.equal(e.sources.size,0);
});

test('Overview resumes its preview after the last overlapping native owner releases',()=>{
    for(const owner of ['panel-edit','workspace','expo','topology']){
        const e=environment(),p2=addPanel(e,{id:2,monitor:1}),win=maxWindow();e.setPanels([e.panel,p2]);e.workspace.windows=[win];e.ext.enable();
        setPanelPrefs(e,{customWidthEnabled:true,widthMode:'fixed',widthPixels:420,edgeOffsetEnabled:true,edgeMargin:12,adaptiveFullPanelEnabled:true});
        const finishTimers=()=>{for(let n=0;e.sources.size;n++){assert.ok(n<30);for(const [id,s]of [...e.sources]){if(!e.sources.has(id))continue;e.sources.delete(id);assert.equal(s.fn(),false);}}};
        finishTimers();assert.equal(state(e).fullPanelMode,true);
        if(owner==='panel-edit')e.settings.set_boolean('panel-edit-mode',true);
        if(owner==='workspace')e.globalObj.window_manager.emit('switch-workspace');
        if(owner==='expo')e.main.expo.emit('showing');
        if(owner==='topology')e.ext._nativeInteractionCoordinator.onPanelTopologyChanged();
        e.main.overview.visible=true;e.main.overview.emit('showing');
        const doc=JSON.parse(e.ext.panelProfilesJson);doc.profiles['2'].enabled=true;e.ext.settings.setExternalValue('panel-profiles-json',JSON.stringify(doc));
        // The profile retry can expire while the other native owner still blocks Overview.
        const retry=e.ext._nativeInteractionCoordinator.profileSettleSourceId;
        if(retry){const s=e.sources.get(retry);e.sources.delete(retry);assert.equal(s.fn(),false);}
        if(owner==='panel-edit')e.settings.set_boolean('panel-edit-mode',false);
        if(owner==='workspace')e.globalObj.window_manager.emit('switch-workspace-complete');
        if(owner==='expo')e.main.expo.emit('hidden');
        finishTimers();
        assert.ok(state(e,'2'),owner+': newly enabled panel must be captured when the barrier ends');
        assert.equal(state(e).fullPanelMode,false,owner+': the open Overview must regain its floating preview');
        assert.ok(e.ext._panelOwnership.nativeReasons.includes('shell:overview'),'Overview still owns the transition');
        e.main.overview.visible=false;e.main.overview.emit('hiding');e.main.overview.emit('hidden');finishTimers();
        assert.equal(state(e).fullPanelMode,true);e.ext.disable();assert.equal(e.sources.size,0);assert.equal(e.errors.length,0);
    }
});

test('panel contact stops reading frame rectangles after contact but still detects fullscreen',()=>{
    const e=environment(),windows=Array.from({length:30},()=>new Window());
    windows[0].frame.y=500;windows[0].buffer.y=500;e.workspace.windows=windows;e.ext.enable();e.flush();
    let reads=0;for(const win of windows){const read=win.get_frame_rect.bind(win);win.get_frame_rect=()=>{reads++;return read();};}
    windows[0].emit('position-changed');e.flush();assert.equal(reads,1);
    // A plain move that keeps contact no longer syncs; request the contact pass directly.
    windows[29].fullscreen=true;e.ext._queueUpdate(1<<6);e.flush();
    assert.equal(state(e).lastWindowState.fullscreen,true,'a later fullscreen window is still checked after contact');
    reads=0;windows[29].emit('notify::fullscreen');e.flush();
    assert.equal(state(e).lastWindowState.fullscreen,true);assert.equal(reads,0,'known fullscreen needs no contact rectangles');
    e.ext.disable();assert.equal(e.sources.size,0);assert.equal(e.errors.length,0);
});

test('panel selection uses validated enable flags without normalizing unrelated preferences',()=>{
    const e=environment(),p2=addPanel(e,{id:2,monitor:1});e.setPanels([e.panel,p2]);e.ext.enable();
    const profiles=e.load('panelProfiles'),original=profiles.normalizeProfile;let normalized=0;
    profiles.normalizeProfile=(...args)=>{normalized++;return original(...args);};
    for(let pass=0;pass<120;pass++)assert.deepEqual(Array.from(e.ext._getTargetPanels()),[e.panel]);
    assert.equal(normalized,0,'selecting panels only needs the validated boolean');
    e.ext._getPanelProfile(e.panel);assert.equal(normalized,1,'the application boundary retains normalization');
    e.ext.disable();assert.equal(e.errors.length,0);
});

test('mask value caches retain snapshots and avoid unchanged GPU uploads',()=>{
    const {e,r,effect}=cornerTestEnvironment();paint(effect);
    const upload=effect.set_uniform_float.bind(effect);let uploads=0,repaints=0;
    effect.set_uniform_float=(...args)=>{uploads++;return upload(...args);};effect.queue_repaint=()=>repaints++;
    const frame=[0,0,800,600];effect.updateFrame(frame,12);paint(effect);uploads=0;repaints=0;
    for(let pass=0;pass<120;pass++){effect.updateFrame(frame,12);paint(effect);}
    assert.equal(uploads,0);assert.equal(repaints,0);
    frame[0]=5;assert.equal(effect.getPaintDiagnostics().frameRect[0],0,'cached frame must not alias a reused input array');
    effect.updateFrame(frame,12);paint(effect);assert.equal(repaints,1);assert.equal(effect.uniforms.ap_frame_rect[0],5);
    const values=[12];uploads=0;effect._uniform('ap_radius',values);values[0]=20;effect._uniform('ap_radius',values);effect._uniform('ap_radius',values);
    assert.equal(uploads,1,'mutating a reused uniform array still uploads its new value exactly once');
    assert.equal(effect.uniforms.ap_radius[0],20);
    r.destroy();assert.equal(e.sources.size,0);assert.equal(e.errors.length,0);
});

test('shell views repair actual fixed-layout allocation even when requested properties already match',()=>{
    for(const view of ['overview','expo'])for(const edge of [0,1,2,3])for(const alignment of ['left','center','right']){
        const e=environment(),parent=new Actor();parent.add_child(e.actor);e.panel.panelPosition=edge;
        e.settings.values['panels-autohide']=['1:intel'];e.ext.enable();
        setPanelPrefs(e,{customWidthEnabled:true,widthMode:'fixed',widthPixels:400,alignment,sideMargin:12,edgeOffsetEnabled:true,edgeMargin:12});
        e.main[view].emit('showing');const desired=state(e).lastDesiredGeometryRect,horizontal=edge<2;
        let box={x1:e.actor.x,y1:e.actor.y,x2:e.actor.x+e.actor.width,y2:e.actor.y+e.actor.height};
        if(horizontal){box.x1=0;box.x2=400;}else{box.y1=0;box.y2=400;}
        e.actor._allocationOverride=()=>box;e.actor.get_transition=()=>({});
        const nativeAxis=horizontal?'y':'x',coordinate=e.actor[nativeAxis];
        const count=parent.relayoutRequests;
        e.imports.ui.dnd.isDragging=()=>true;
        assert.equal(e.ext._panelGeometryManager.reassertCached(e.panel,state(e),true,true),false);
        assert.equal(parent.relayoutRequests,count,'native DND must retain allocation ownership');
        e.imports.ui.dnd.isDragging=()=>false;
        const pointer=e.globalObj.get_pointer;e.globalObj.get_pointer=()=>[e.actor.x+10,e.actor.y+10,256];
        assert.equal(e.ext._panelGeometryManager.reassertCached(e.panel,state(e),true,true),false);
        assert.equal(parent.relayoutRequests,count,'do not move the target during a panel press');
        e.globalObj.get_pointer=pointer;e.actor.emit('allocation-changed');e.actor.emit('allocation-changed');
        assert.ok(e.ext._panelRuntimeObserver.geometrySettleIds.size<=1,'coalesce allocation repairs');
        settleGeometry(e);e.flush();assert.ok(parent.relayoutRequests>count,'ask the native parent to allocate its fixed position');
        assert.equal(e.actor[nativeAxis],coordinate,'preserve native hide/show coordinate');
        box={x1:e.actor.x,y1:e.actor.y,x2:e.actor.x+e.actor.width,y2:e.actor.y+e.actor.height};
        const settled=parent.relayoutRequests;e.actor.emit('allocation-changed');settleGeometry(e);e.flush();assert.equal(parent.relayoutRequests,settled);
        e.main[view].emit('hidden');e.ext.disable();assert.equal(e.sources.size,0);assert.equal(e.errors.length,0);
    }
});

test('edit and context-menu cache repair cannot expose a hiding background',()=>{
    for(const edge of [0,1,2,3])for(const hidden of [true,false]){
        const e=environment();e.panel.panelPosition=edge;e.settings.values['panels-autohide']=['1:intel'];e.ext.enable();
        setPanelPrefs(e,{customWidthEnabled:true,widthMode:'fixed',widthPixels:400,edgeOffsetEnabled:true,edgeMargin:12});
        const horizontal=edge<2,axis=horizontal?'y':'x';e.panel._hidden=hidden;e.panel._context_menu.isOpen=true;
        e.actor.get_transition=name=>name===axis?{}:null;e.actor[axis]=horizontal?1060:15;
        e.actor[horizontal?'x':'y']=0;e.actor[horizontal?'width':'height']=horizontal?1920:1080;
        const coordinate=e.actor[axis];e.ext._panelGeometryManager.reassertCached(e.panel,state(e),true,true);
        assert.equal(e.actor[axis],coordinate);assert.equal(e.actor[horizontal?'width':'height'],400);
        e.panel._hidden=false;e.actor.get_transition=()=>null;
        e.ext._panelGeometryManager.reassertCached(e.panel,state(e),true,true);
        assert.equal(e.actor[axis],state(e).lastDesiredGeometryRect[axis]);e.ext.disable();assert.equal(e.errors.length,0);
    }
});

test('panel masks use native local allocation without querying stage transforms inside allocation',()=>{
    const e=environment(),zone=new Actor({x:0,y:0,width:200,height:40});e.actor.add_child(zone);e.panel._centerBox=zone;e.ext.enable();
    setPanelPrefs(e,{roundedCornersEnabled:true,cornerRadius:20});
    zone._allocationOverride=()=>({x1:68,y1:0,x2:268,y2:40});
    zone.get_transformed_position=e.actor.get_transformed_position=()=>assert.fail('stage query inside allocation');
    e.actor.scale_x=e.actor.scale_y=0.8;zone.emit('allocation-changed');
    const mask=zone.get_effect('adaptive-panel-content-corners');paint(mask);
    assert.equal(mask.uniforms.ap_frame_rect[0],-68);assert.equal(mask.uniforms.ap_frame_rect[2],e.actor.width);
    e.ext.disable();assert.equal(e.errors.length,0);
});

test('simple hover does not restart zero translations on unaffected icons and returns the hovered icon',()=>{
    const e=environment(),zone=new Actor({x:0,y:0,width:180,height:68}),items=[],icons=[];e.actor.add_child(zone);e.panel._centerBox=zone;
    for(let n=0;n<3;n++){
        const item=new Actor({x:n*60,y:0,width:60,height:68,styleClass:'grouped-window-list-item-box'});
        const icon=new Actor({x:6,y:10,width:48,height:48});item.add_child(icon);item._delegate={iconBox:icon,groupState:{metaWindows:[{}]}};
        zone.add_child(item);items.push(item);icons.push(icon);
    }
    e.ext.enable();setPanelPrefs(e,{appIconHoverAnimationEnabled:true,appIconHoverAnimationType:'simple',appIconHoverAnimationTravel:30});
    const calls=[0,0,0];icons.forEach((icon,n)=>{const ease=icon.ease.bind(icon);icon.ease=p=>{calls[n]++;ease(p);};});
    items[1].emit('enter-event');items[1].emit('leave-event');assert.deepEqual(calls,[0,2,0]);assert.equal(icons[1].translation_y,0);
    items[1].emit('leave-event');assert.equal(calls[1],2,'a duplicate leave must not restart the return');
    e.ext.disable();assert.equal(e.errors.length,0);
});

test('forced identical panel styles do not interrupt native transitions',()=>{
    const e=environment();e.ext.enable();const writes=e.actor.styleWrites;
    for(let n=0;n<4;n++)e.ext._syncAllPanels(true);
    assert.equal(e.actor.styleWrites,writes);e.ext.disable();assert.equal(e.errors.length,0);
});

test('disposed and detached item actors are skipped before theme reads or tree traversal',()=>{
    const e=environment(),engine=e.ext._styleEngine,actor=new Actor();actor.disposed=true;
    assert.equal(engine._windowIconBox(actor),null);
    const tree=new Set();engine._collectCurrentActorTree(actor,tree);assert.equal(tree.size,0);
    const detached=new Actor();detached.get_stage=()=>null;detached.get_theme_node=()=>assert.fail('theme query on detached actor');
    assert.equal(engine._readItemNativeColor({actor:detached,nativeStyle:'',color:{red:0,green:0,blue:0},opacity:0},true),false);
});

test('dirty native allocation reads never force layout during icon changes, masks or geometry repairs',()=>{
    const e=environment(),zone=new Actor({x:0,y:0,width:120,height:68}),item=new Actor({x:0,y:0,width:60,height:68,styleClass:'grouped-window-list-item-box'});
    const box=new Actor({x:6,y:10,width:48,height:48});item._delegate={iconBox:box,groupState:{metaWindows:[{}]}};item.add_child(box);zone.add_child(item);e.actor.add_child(zone);e.panel._centerBox=zone;
    for(const actor of [e.actor,zone,item,box]){
        actor._allocationOverride=()=>({x1:actor.x,y1:actor.y,x2:actor.x+actor.width,y2:actor.y+actor.height});
        actor.get_allocation_box=()=>assert.fail('this API can force a reentrant native layout');
    }
    e.ext.enable();setPanelPrefs(e,{roundedCornersEnabled:true,cornerRadius:20,customWidthEnabled:true,widthMode:'fixed',widthPixels:300,windowIndicatorsEnabled:true,windowIndicatorBackgroundRadius:64,appIconHoverAnimationEnabled:true});
    const background=e.ext._styleEngine._itemBackgrounds.get(item).background;
    background.get_allocation_box=()=>assert.fail('background allocation must also be passive');
    e.imports.gi.Clutter.ActorBox=class{};background.allocate=()=>{};
    for(let n=0;n<10;n++){
        item.emit('enter-event');box.emit('allocation-changed');item.emit('allocate',{},0);zone.emit('allocation-changed');e.actor.emit('allocation-changed');item.emit('leave-event');e.flush();
    }
    assert.equal(box.translation_y,0);assert.equal(box.width,48);assert.equal(e.ext._styleEngine.applicationRadiusLimit('1'),30);
    e.ext._panelGeometryManager.reassertCached(e.panel,state(e));e.ext.disable();assert.equal(e.errors.length,0);assert.equal(e.sources.size,0);
});

test('parent and icon-box destruction clean records without traversing or manually destroying native children',()=>{
    const e=environment(),zone=new Actor({x:0,y:0,width:60,height:68}),item=new Actor({x:0,y:0,width:60,height:68,styleClass:'grouped-window-list-item-box'});
    const box=new Actor({x:6,y:10,width:48,height:48});item._delegate={iconBox:box,groupState:{metaWindows:[{}]}};item.add_child(box);zone.add_child(item);e.actor.add_child(zone);e.panel._centerBox=zone;e.ext.enable();
    setPanelPrefs(e,{windowIndicatorsEnabled:true,windowIndicatorBackgroundRadius:64,appIconHoverAnimationEnabled:true,appIconHoverAnimationBackgroundEnabled:true});
    const engine=e.ext._styleEngine,drawing=engine._itemBackgrounds.get(item),background=drawing.background;
    box.translation_y=-12;box.emit('notify::translation-y');assert.equal(background.translation_y,-12);
    const follow=engine._followItemBackground;engine._followItemBackground=()=>assert.fail('do not inspect native geometry from icon-box destroy');
    box.destroy();assert.equal(drawing.iconBox,null);assert.equal(background.translation_y,0);engine._followItemBackground=follow;
    const destroy=background.destroy.bind(background);background.destroy=()=>assert.fail('the native parent traversal owns this child');
    item.emit('destroy');assert.equal(engine._itemBackgrounds.has(item),false);assert.equal(engine._windowIndicators.has(item),false);
    background.destroy=destroy;destroy();item.disposed=true;item._signals.clear();zone.children=[];e.ext.disable();assert.equal(e.errors.length,0);
});

test('native hover colour probes preserve the live actor and inherit its CSS selector state',()=>{
    const e=environment(),engine=e.ext._styleEngine,actor=new Actor({styleClass:'grouped-window-list-item-box'});
    const stage={},context={},node={get_parent:()=>null,get_theme:()=>null,get_element_type:()=> 'StWidget',get_element_id:()=>null,
        get_element_classes:()=>['grouped-window-list-item-box'],get_pseudo_classes:()=>['hover','focus']};
    actor.get_stage=()=>stage;actor.get_theme_node=()=>node;actor.get_important=()=>false;
    actor.set_style=()=>assert.fail('colour probing must not traverse or restyle live children');
    e.imports.gi.St.ThemeContext={get_for_stage:value=>{assert.equal(value,stage);return context;}};
    let probes=0;e.imports.gi.St.ThemeNode={new:(...args)=>{
        probes++;assert.equal(args[0],context);assert.equal(args[5],'grouped-window-list-item-box');assert.equal(args[6],'hover focus');
        assert.equal(args[7],'padding: 2px;');return {get_background_color:()=>({red:40,green:80,blue:120,alpha:128})};
    }};
    const record={actor,nativeStyle:'padding: 2px;',nativeState:null,color:{red:0,green:0,blue:0},opacity:0};
    assert.equal(engine._readItemNativeColor(record),true);assert.deepEqual({...record.color},{red:40,green:80,blue:120});
    assert.equal(record.opacity,128/255*100);assert.equal(engine._readItemNativeColor(record),false);assert.equal(probes,1);
});

test('a panel without inline CSS reads its native theme colour instead of the fallback',()=>{
    const e=environment(),engine=e.ext._styleEngine,stage={},context={};
    const node={get_parent:()=>null,get_theme:()=>null,get_element_type:()=>'CinnamonGenericContainer',get_element_id:()=>'panel',
        get_element_classes:()=>['panel-bottom'],get_pseudo_classes:()=>[],get_background_color:()=>({red:0,green:0,blue:0,alpha:0})};
    const actor=new Actor();actor.get_stage=()=>stage;actor.get_theme_node=()=>node;actor.get_important=()=>false;
    const styles=[];
    e.imports.gi.St.ThemeContext={get_for_stage:value=>{assert.equal(value,stage);return context;}};
    e.imports.gi.St.ThemeNode={new:(...args)=>{
        // St rejects a null inline style and logs a critical for an empty one.
        assert.ok(args[7],'the inline style must be a non-empty string');styles.push(args[7]);
        return {get_background_color:()=>({red:26,green:26,blue:26,alpha:255})};
    }};
    assert.deepEqual({...engine.readThemeColor(actor,null)},{red:26,green:26,blue:26});
    assert.deepEqual({...engine.readThemeColor(actor,'padding: 2px;')},{red:26,green:26,blue:26});
    assert.deepEqual(styles,[' ','padding: 2px;']);
});

test('a window button without inline CSS reads its native colour (classic window-list)',()=>{
    const e=environment(),engine=e.ext._styleEngine,actor=new Actor({styleClass:'window-list-item-box bottom'}),stage={};
    actor.get_stage=()=>stage;actor.get_important=()=>false;
    actor.get_theme_node=()=>({get_parent:()=>null,get_theme:()=>null,get_element_type:()=>'StWidget',get_element_id:()=>null,
        get_element_classes:()=>['window-list-item-box','bottom'],get_pseudo_classes:()=>['focus']});
    e.imports.gi.St.ThemeContext={get_for_stage:()=>({})};
    e.imports.gi.St.ThemeNode={new:(...args)=>{
        if(args[7]===null)throw new Error('Argument inline_style may not be null');
        assert.ok(args[7],'St logs a critical for an empty inline style');
        return {get_background_color:()=>({red:225,green:225,blue:225,alpha:51})};
    }};
    for(const nativeStyle of [null,'',' ']){
        const record={actor,nativeStyle,nativeState:null,color:{red:82,green:148,blue:226},opacity:34};
        assert.equal(engine._readItemNativeColor(record),true);
        assert.deepEqual({...record.color},{red:225,green:225,blue:225});assert.equal(Math.round(record.opacity),20);
    }
});

test('unchanged rounded edge containers keep their CSS without triggering child theme traversals',()=>{
    const e=environment(),edges=addEdgeActors(e);e.ext.enable();setPanelPrefs(e,{roundedCornersEnabled:true,cornerRadius:18});
    const actors=[edges.left,edges.right,edges.leftChild,edges.rightChild],writes=actors.map(actor=>actor.styleWrites);
    for(let n=0;n<40;n++)e.ext._syncAllPanels(true);
    assert.deepEqual(actors.map(actor=>actor.styleWrites),writes);
    const replacement=new Actor({width:30});replacement.style='color: green;';edges.left.children=[replacement];e.ext._syncAllPanels(true);
    assert.equal(state(e).edgeActorStyles.has(edges.leftChild),false);assert.ok(replacement.style.includes('18px'));
    edges.left.children=[edges.leftChild,replacement];e.ext._syncAllPanels(true);
    assert.equal((edges.leftChild.style.match(/border-radius-topleft:/g)||[]).length,1,'a reinserted edge keeps its original baseline');
    e.ext.disable();assert.equal(edges.leftChild.style,'color: red;');assert.equal(replacement.style,'color: green;');assert.equal(edges.left.style,'padding: 2px;');assert.equal(e.errors.length,0);
});

function hoverRow(values={}) {
    const e=environment(),zone=new Actor({x:0,y:0,width:240,height:68}),items=[],icons=[],calls=[];e.actor.add_child(zone);e.panel._centerBox=zone;
    for(let n=0;n<4;n++){
        const item=new Actor({x:n*60,y:0,width:56,height:68,styleClass:'grouped-window-list-item-box'}),icon=new Actor({x:4,y:10,width:48,height:48});
        item.add_child(icon);item._delegate={iconBox:icon,groupState:{metaWindows:[{}]}};zone.add_child(item);items.push(item);icons.push(icon);
    }
    e.ext.enable();setPanelPrefs(e,{windowIndicatorsEnabled:true,windowIndicatorBackgroundRadius:28,appIconHoverAnimationEnabled:true,appIconHoverAnimationType:'plank',...values});e.flush();
    icons.forEach((icon,n)=>{const ease=icon.ease.bind(icon);icon.ease=p=>{calls.push([n,p.translation_x,p.translation_y]);ease(p);};});
    const shifts=()=>icons.map(icon=>[icon.translation_x,icon.translation_y]),later=ms=>{e.loop.now+=ms;for(const [i,s] of [...e.sources])if(!s.idle&&s.due<=e.loop.now){e.sources.delete(i);s.fn();}};
    return {e,zone,items,icons,calls,shifts,later,to:actor=>({get_related:()=>actor})};
}

test('crossing to the next app button moves each icon once, straight to its new place',()=>{
    const {e,items,icons,calls,shifts,to}=hoverRow();
    items[2].emit('enter-event');const wanted=shifts();items[2].emit('leave-event');assert.deepEqual(shifts(),icons.map(()=>[0,0]));
    items[1].emit('enter-event');calls.length=0;
    items[1].emit('leave-event',to(icons[2]));items[2].emit('enter-event',to(icons[1]));
    assert.deepEqual(shifts(),wanted);
    assert.equal(calls.length,new Set(calls.map(call=>call[0])).size,`an icon was moved twice: ${JSON.stringify(calls)}`);
    items[2].emit('leave-event');assert.deepEqual(shifts(),icons.map(()=>[0,0]));
    e.ext.disable();assert.equal(e.sources.size,0);assert.equal(e.errors.length,0);
});

test('icons wait in the gap between two app buttons and return when the pointer stays there',()=>{
    const {e,zone,items,icons,calls,shifts,later,to}=hoverRow();
    // Cinnamon 6.8 puts the list in a scroll view, and the gap belongs to that one.
    const scrollView=new Actor({x:0,y:0,width:240,height:68});e.actor.add_child(scrollView);
    items[1].emit('enter-event');const raised=shifts();calls.length=0;
    for(const gap of [zone,scrollView,e.actor]){items[1].emit('leave-event',to(gap));assert.deepEqual(shifts(),raised,'the gap must not pull the icons back');items[1].emit('enter-event',to(gap));}
    items[1].emit('leave-event',to(zone));
    later(20);items[2].emit('enter-event',to(zone));later(500);assert.notEqual(icons[2].translation_y,0,'the pending return must not undo the next button');
    items[2].emit('leave-event',to(zone));later(500);assert.deepEqual(shifts(),icons.map(()=>[0,0]));
    for(const outside of [new Actor(),null]){items[1].emit('enter-event');items[1].emit('leave-event',to(outside));assert.deepEqual(shifts(),icons.map(()=>[0,0]),'leaving the panel returns at once');}
    items[1].emit('enter-event');items[1].emit('leave-event',to(zone));
    e.ext.disable();assert.equal(e.sources.size,0,'the pending return must not outlive the extension');assert.deepEqual(shifts(),icons.map(()=>[0,0]));assert.equal(e.errors.length,0);
});

test('the pointer over a pinned app without windows never rewrites the style of its button',()=>{
    for(const radius of [0,28]){
        const {e,items,later}=hoverRow({windowIndicatorBackgroundRadius:radius,appIconHoverHighlightEnabled:true,appIconHoverOpacity:40});
        items[1]._delegate.groupState.metaWindows=[];e.ext._syncAllPanels(true);e.flush();
        const drawing=e.ext._styleEngine._itemBackgrounds.get(items[1]),native=drawing.opacity,rest=items[1].style,writes=items[1].styleWrites;
        items[1].emit('enter-event');assert.equal(Math.round(drawing.opacity),40,'the highlight is still painted');
        items[1].emit('leave-event');later(500);assert.equal(drawing.opacity,native,'and goes away');
        assert.equal(items[1].style,rest);assert.equal(items[1].styleWrites,writes,'St restyles the whole button for every write');
        e.ext.disable();assert.equal(e.errors.length,0);
    }
});

test('icons rise and return with native easing and are released when the return is over',()=>{
    const {e,items,icons,calls,later}=hoverRow();
    for(const icon of icons){
        icon.durations=[];icon.save_easing_state=()=>{icon.saved=(icon.saved||0)+1;};icon.restore_easing_state=()=>{icon.saved--;};
        icon.set_easing_duration=value=>icon.durations.push(value);icon.set_easing_mode=()=>{};icon.remove_transition=()=>{};
    }
    items[1].emit('enter-event');assert.equal(calls.length,0,'the wrapper of Cinnamon costs three times the native call');
    assert.notEqual(icons[1].translation_y,0);assert.ok(icons.every(icon=>icon.saved===0));assert.deepEqual(icons[1].durations,[100]);
    const moving=e.ext._styleEngine._animatedIcons;
    items[1].emit('leave-event');assert.equal(calls.length,0);assert.deepEqual(icons.map(icon=>[icon.translation_x,icon.translation_y]),icons.map(()=>[0,0]));
    assert.ok(icons.every(icon=>icon.saved===0));assert.ok(moving.size>0,'still on their way');later(400);assert.equal(moving.size,0);
    // A pointer that comes back during the return keeps the icons it raised again.
    items[1].emit('enter-event');items[1].emit('leave-event');later(50);items[2].emit('enter-event');later(400);assert.ok(moving.size>0);assert.notEqual(icons[2].translation_y,0);
    items[2].emit('leave-event');e.ext.disable();assert.deepEqual(icons.map(icon=>[icon.translation_x,icon.translation_y]),icons.map(()=>[0,0]));
    assert.equal(moving.size,0);assert.equal(e.sources.size,0);assert.equal(e.errors.length,0);
});

test('an icon in motion carries its dots without measuring the button again',()=>{
    const {e,items,icons}=hoverRow({windowIndicatorStyle:'dots',windowIndicatorOpenStyle:'dots'});
    const record=e.ext._styleEngine._windowIndicators.get(items[1]);let boxes=[];
    e.imports.gi.Clutter.ActorBox=class {};record.markers.forEach(marker=>{marker.allocate=box=>boxes.push(box.x1);});
    icons[1].emit('allocation-changed');const rest=boxes.at(-1);
    let reads=0;for(const actor of [icons[1],items[1]])actor._allocationOverride=()=>{reads++;return {x1:actor.x,y1:actor.y,x2:actor.x+actor.width,y2:actor.y+actor.height};};
    icons[1].emit('allocation-changed');assert.equal(boxes.at(-1),rest);reads=0;boxes=[];
    icons[1].translation_x=6;icons[1].emit('notify::translation-x');
    assert.equal(boxes.at(-1),rest+6);assert.ok(reads<=1,`${reads} geometry reads for one frame of movement`);
    e.ext.disable();assert.equal(e.errors.length,0);
});

test('destroying a hovered app waits for native child destruction before resetting surviving icons',()=>{
    const e=environment(),zone=new Actor({width:180,height:68}),items=[],icons=[];e.actor.add_child(zone);e.panel._centerBox=zone;
    for(let n=0;n<3;n++){
        const item=new Actor({x:n*60,y:0,width:60,height:68,styleClass:'grouped-window-list-item-box'}),icon=new Actor({x:6,y:10,width:48,height:48});
        item.add_child(icon);item._delegate={iconBox:icon,groupState:{metaWindows:[{}]}};zone.add_child(item);items.push(item);icons.push(icon);
    }
    e.ext.enable();setPanelPrefs(e,{appIconHoverAnimationEnabled:true,appIconHoverAnimationType:'plank'});items[1].emit('enter-event');
    assert.notEqual(icons[0].translation_y,0);const engine=e.ext._styleEngine,animate=engine._animateWindowIcons.bind(engine);let destroying=false;
    engine._animateWindowIcons=(...args)=>{assert.equal(destroying,false,'native destroy must own the child traversal');return animate(...args);};
    destroying=true;items[1].destroy();destroying=false;
    assert.equal(engine._windowIndicators.has(items[1]),false);zone.emit('actor-removed');e.flush();
    assert.equal(icons[0].translation_y,0);assert.equal(icons[2].translation_y,0);assert.equal(engine._animationResets.size,0);
    e.ext.disable();assert.equal(e.sources.size,0);assert.equal(e.errors.length,0);
});

test('missing panels restore native thickness without dereferencing their old actors',()=>{
    for(const reconcile of [false,true]){
        const e=environment();e.settings.values['panels-height'].push('2:32');
        e.ext.enable();setPanelPrefs(e,{customHeightEnabled:true,panelHeight:64});
        assert.equal(e.ext._panelHeightManager.readBaselines()['1'],'1:40');
        e.actor.destroy();e.setPanels([]);
        if(reconcile){
            e.ext._syncAllPanels(true);
            assert.equal(e.ext._panelStates.size,0);
            assert.deepEqual(e.settings.values['panels-height'],['2:32','1:40']);
            assert.deepEqual(JSON.parse(e.ext.nativePanelHeightsJson),{});
        }
        e.ext.disable();
        assert.deepEqual(e.settings.values['panels-height'],['2:32','1:40']);
        assert.deepEqual(JSON.parse(e.ext.nativePanelHeightsJson),{});
        assert.equal(e.sources.size,0);assert.equal(e.errors.length,0);
    }
});

test('enable restores orphan native-height journals and preserves managed custom thickness',()=>{
    for(const active of ['absent','disabled','native','custom']){
        const e=environment();e.ext._ensurePanelProfiles();
        const profile=panelProfile(e);
        profile.enabled=active!=='disabled';profile.values.customHeightEnabled=active==='custom';profile.values.panelHeight=64;
        e.ext._savePanelProfiles(e.ext._profilesDoc);
        e.settings.values['panels-height']=['1:64','2:72','3:32','4:88'];
        e.ext.settings.setExternalValue('native-panel-heights-json',JSON.stringify({'1':'1:40','2':'2:48','4':null}));
        if(active==='absent')e.setPanels([]);
        e.ext.enable();
        assert.ok(e.settings.values['panels-height'].includes(active==='custom'?'1:64':'1:40'));
        assert.ok(e.settings.values['panels-height'].includes('2:48'));
        assert.ok(e.settings.values['panels-height'].includes('3:32'));
        assert.equal(e.settings.values['panels-height'].some(row=>row.startsWith('4:')),false);
        assert.deepEqual({...e.ext._panelHeightManager.readBaselines()},active==='custom'?{'1':'1:40'}:{});
        e.ext.disable();assert.equal(e.settings.values['panels-height'].includes('1:40'),true);
        assert.deepEqual(JSON.parse(e.ext.nativePanelHeightsJson),{});assert.equal(e.errors.length,0);
    }
});

test('orphan height restoration respects native entry deletion and rejects invalid baselines',()=>{
    const e=environment();e.setPanels([]);e.settings.values['panels-height']=['2:32','3:64','4:72'];
    e.ext.settings.setExternalValue('native-panel-heights-json',JSON.stringify({'1':'1:40','3':'2:48','4':'4:NaN'}));
    e.ext.enable();
    assert.deepEqual(e.settings.values['panels-height'],['2:32','3:64','4:72'],'deleted native entries stay absent and invalid baselines cannot replace settings');
    assert.deepEqual(JSON.parse(e.ext.nativePanelHeightsJson),{'1':'1:40','3':'2:48','4':'4:NaN'},'malformed journals remain intact for repair');
    assert.ok(e.errors.some(message=>message.includes('invalid native panel thickness baseline')));
    e.ext.disable();assert.deepEqual(e.settings.values['panels-height'],['2:32','3:64','4:72']);
    assert.deepEqual(JSON.parse(e.ext.nativePanelHeightsJson),{'1':'1:40','3':'2:48','4':'4:NaN'},'malformed journals remain intact for repair');
});

test('failed missing-panel height restoration keeps its journal for a later actor-free retry',()=>{
    for(const failure of ['refused','throw','journal']){
        const e=environment();e.settings.values['panels-height'].push('2:32');
        e.ext.enable();setPanelPrefs(e,{customHeightEnabled:true,panelHeight:64});
        const write=e.settings.set_strv,save=e.ext.settings.setValue.bind(e.ext.settings);
        if(failure==='journal')e.ext.settings.setValue=(key,value)=>{if(key==='native-panel-heights-json')throw new Error('journal unavailable');return save(key,value);};
        else e.settings.set_strv=()=>{if(failure==='throw')throw new Error('native write unavailable');return false;};
        e.actor.destroy();e.setPanels([]);e.ext._syncAllPanels(true);
        assert.equal(e.ext._panelStates.size,0);
        assert.equal(e.ext._panelHeightManager.readBaselines()['1'],'1:40');
        assert.equal(e.ext._panelHeightManager.writing,false);
        assert.ok(e.settings.values['panels-height'].includes('2:32'));
        assert.ok(e.settings.values['panels-height'].includes(failure==='journal'?'1:40':'1:64'));
        e.settings.set_strv=write;e.ext.settings.setValue=save;e.ext.disable();
        assert.deepEqual(e.settings.values['panels-height'],['2:32','1:40']);
        assert.deepEqual(JSON.parse(e.ext.nativePanelHeightsJson),{});assert.equal(e.sources.size,0);
    }
});

test('seeded desktop scenarios preserve policy, preferences and bounded cleanup across mixed native events',()=>{
    const rounds=Number(process.env.AP_STRESS_ROUNDS||12),steps=Number(process.env.AP_STRESS_STEPS||96);
    const firstSeed=Number(process.env.AP_STRESS_SEED||0x51a7c0de);
    assert.ok(Number.isInteger(rounds)&&rounds>=1&&rounds<=256,'AP_STRESS_ROUNDS must be 1..256');
    assert.ok(Number.isInteger(steps)&&steps>=1&&steps<=2000,'AP_STRESS_STEPS must be 1..2000');
    assert.ok(Number.isInteger(firstSeed)&&firstSeed>=0&&firstSeed<=0xffffffff,'AP_STRESS_SEED must be a uint32');
    let actions=0,stableChecks=0;
    for(let round=0;round<rounds;round++){
        const seed=(firstSeed+round)>>>0;let random=seed;
        const next=n=>{random^=random<<13;random^=random>>>17;random^=random<<5;return (random>>>0)%n;};
        const variant=seed%12,e=environment(),p2=addPanel(e,{id:2,monitor:1,position:(variant+1)%4});e.panel.panelPosition=variant%4;
        e.setPanels([e.panel,p2]);e.settings.values['panels-autohide']=[`1:${['false','true','intel'][variant%3]}`,`2:${['false','true','intel'][(variant+1)%3]}`];
        e.ext.enable();setPanelEnabled(e,'2',true);
        for(const id of ['1','2'])setPanelPrefs(e,{customWidthEnabled:true,widthMode:'fixed',widthPixels:420,edgeOffsetEnabled:true,edgeMargin:12,adaptiveFullPanelEnabled:true},id);
        let overview=false,editing=false;const windows=[],actors=[],trace=[];
        let saved=JSON.stringify(Object.fromEntries(Object.entries(e.ext._profilesDoc.profiles).map(([id,p])=>[id,{enabled:p.enabled,values:p.values}])));
        const remember=()=>{saved=JSON.stringify(Object.fromEntries(Object.entries(e.ext._profilesDoc.profiles).map(([id,p])=>[id,{enabled:p.enabled,values:p.values}])));};
        const settle=()=>{
            for(let turn=0;e.sources.size;turn++){
                assert.ok(turn<100,'native events must settle without a recurring job');
                const [id,source]=[...e.sources].sort((a,b)=>(a[1].idle?0:1)-(b[1].idle?0:1)||a[1].due-b[1].due||a[0]-b[0])[0];
                e.sources.delete(id);e.loop.now=Math.max(e.loop.now,source.due);
                assert.equal(source.fn(),false,'no active pointer gesture should keep a timer alive');
            }
        };
        const create=()=>{
            const win=new Window({monitor:next(2),workspace:next(2),type:next(4)}),actor=new Actor({x:100,y:100,width:800,height:600,meta_window:win});
            windows.push(win);actors.push(actor);e.workspace.windows=[...windows];e.setActors([...actors]);e.globalObj.display.emit('window-created',win);
        };
        const verify=()=>{
            assert.equal(e.errors.length,0,e.errors.join('\n'));
            assert.equal(JSON.stringify(Object.fromEntries(Object.entries(e.ext._profilesDoc.profiles).map(([id,p])=>[id,{enabled:p.enabled,values:p.values}]))),saved,'native events must not rewrite preferences');
            assert.equal(e.ext._windowTracker.watchedCount,windows.length,'closed windows must not remain registered');
            if(editing||e.ext._nativeInteractionCoordinator.deferredRebuildReason)return;
            stableChecks++;
            for(const panel of [e.panel,p2]){
                const id=String(panel.panelId),prefs=panelProfile(e,id);
                if(!prefs.enabled){if(!overview)assert.equal(e.ext._panelStates.has(id),false);continue;}
                const s=state(e,id);assert.ok(s);
                const large=!e.workspace.showingDesktop&&windows.some(w=>!w.minimized&&w.workspace===e.workspace.index&&w.monitor===panel.monitorIndex&&(w.fullscreen||(w.maximized_horizontally&&w.maximized_vertically)));
                const full=!overview&&large&&prefs.values.adaptiveFullPanelEnabled;
                const attached=!overview&&large&&(prefs.values.adaptiveFullPanelEnabled||prefs.values.adaptiveAttachEnabled);
                assert.equal(s.fullPanelMode,full,`panel ${id}: full mode`);assert.equal(s.attachedToEdge,attached,`panel ${id}: attached mode`);
                assert.deepEqual({x:panel.actor.x,y:panel.actor.y,width:panel.actor.width,height:panel.actor.height},{...s.lastDesiredGeometryRect},`panel ${id}: settled geometry`);
            }
            assert.ok(helper(e).length<=2,'reservations must remain bounded by panel count');
        };
        settle();
        for(let step=0;step<steps;step++){
            const op=windows.length?next(22):0,win=windows[next(Math.max(1,windows.length))];trace.push(op);if(trace.length>16)trace.shift();
            try{
                if(op===0&&windows.length<24)create();
                else if(op===1){
                    const late=[...win._signals.values()].find(s=>s.name==='position-changed')?.cb;
                    windows.splice(windows.indexOf(win),1);const actor=actors.find(a=>a.meta_window===win);actors.splice(actors.indexOf(actor),1);
                    e.workspace.windows=[...windows];win.emit('unmanaging');late?.(win);actor.destroy();e.setActors([...actors]);
                }else if(op===2){win.frame.x+=next(9)-4;win.buffer.x=win.frame.x;win.emit('position-changed');}
                else if(op===3){win.frame.width=400+next(500);win.emit('size-changed');e.globalObj.window_manager.emit('size-changed');}
                else if(op===4){win.maximized_horizontally=!win.maximized_horizontally;win.maximized_vertically=win.maximized_horizontally;win.emit('notify::maximized-horizontally');win.emit('notify::maximized-vertically');e.globalObj.window_manager.emit('size-changed');}
                else if(op===5){win.minimized=!win.minimized;win.emit('notify::minimized');}
                else if(op===6){win.fullscreen=!win.fullscreen;win.emit('notify::fullscreen');e.globalObj.display.emit('in-fullscreen-changed');}
                else if(op===7){win.monitor=1-win.monitor;win.emit('monitor-changed');win.emit('position-changed');}
                else if(op===8){win.workspace=1-win.workspace;win.emit('workspace-changed');}
                else if(op===9){
                    const early=!!next(2);e.globalObj.window_manager.emit(early?'switch-workspace-complete':'switch-workspace');
                    e.workspace.index=1-e.workspace.index;e.globalObj.workspace_manager.emit('active-workspace-changed');
                    e.globalObj.window_manager.emit(early?'switch-workspace':'switch-workspace-complete');
                }else if(op===10&&!overview){overview=true;e.main.overview.visible=true;e.main.overview.emit('showing');}
                else if(op===11&&overview){overview=false;e.main.overview.emit('hiding');e.main.overview.visible=false;e.main.overview.emit('hidden');}
                else if(op===12){editing=!editing;e.settings.set_boolean('panel-edit-mode',editing);}
                else if(op===13){
                    const id=next(2)?'1':'2',doc=JSON.parse(e.ext.panelProfilesJson);
                    Object.assign(doc.profiles[id].values,{adaptiveFullPanelEnabled:!!next(2),adaptiveAttachEnabled:!!next(2),widthPixels:300+next(500)});
                    e.ext.settings.setExternalValue('panel-profiles-json',JSON.stringify(doc));remember();
                }
                else if(op===14)e.main.themeManager.emit('theme-set');
                else if(op===15){for(let i=0;i<25;i++)e.globalObj.display.emit('restacked');}
                else if(op===16){e.setFocusWindow(win);e.globalObj.display.emit('notify::focus-window');}
                else if(op===17){e.workspace.showingDesktop=!e.workspace.showingDesktop;e.globalObj.workspace_manager.emit('showing-desktop-changed');}
                else if(op===18&&!overview&&!editing){p2.panelPosition=next(4);e.settings.set_strv('panels-enabled',[`1:0:${['top','bottom','left','right'][e.panel.panelPosition]}`,`2:1:${['top','bottom','left','right'][p2.panelPosition]}`]);}
                else if(op===19&&!overview&&!editing){e.ext.disable();assert.equal(e.sources.size,0);e.ext.enable();}
                else if(op===20){const doc=JSON.parse(e.ext.panelProfilesJson);doc.profiles['2'].enabled=!doc.profiles['2'].enabled;e.ext.settings.setExternalValue('panel-profiles-json',JSON.stringify(doc));remember();}
                else if(op===21&&!overview&&!editing){
                    const panel=next(2)?e.panel:p2,old=panel.actor;
                    const actor=new Actor({x:old.x,y:old.y,width:old.width,height:old.height});old.destroy();e.layout.removeChrome(old);panel.actor=actor;
                    if(panel===e.panel)e.actor=actor;e.chrome._trackedActors.push({actor,affectsStruts:true});e.ext._queueUpdate();
                }
                settle();verify();actions++;
            }catch(error){throw new Error(`seed=${seed}, step=${step}, trace=${trace.join(',')}`,{cause:error});}
        }
        if(editing)e.settings.set_boolean('panel-edit-mode',false);
        if(overview){e.main.overview.visible=false;e.main.overview.emit('hiding');e.main.overview.emit('hidden');}
        editing=false;overview=false;settle();verify();e.ext.disable();assert.equal(e.sources.size,0);assert.equal(e.ext._signalRegistry.connectionCount,0);
        assert.equal(e.ext._styleEngine._windowIndicators.size,0);assert.equal(e.ext._styleEngine._panelMasks.size,0);assert.equal(e.ext._panelStates.size,0);
    }
    console.log(`OK seeded stress: ${rounds} reproducible sequences, ${actions} mixed desktop actions, ${stableChecks} stable policy checks`);
});

test('vertical panel reserves floating horizontal edgeMargin on the same monitor regardless of panel ID order',()=>{
    const e=environment();
    const left=e.panel,bottom=addPanel(e,{id:2,monitor:0,position:1,height:40});
    left.panelPosition=2;left.actor.set_size(40,1040);left.actor.set_position(0,0);
    e.setPanels([left,bottom]);
    e.ext.enable();e.ext._ensurePanelProfiles(false);
    setPanelEnabled(e,'2',true,false);
    setPanelPrefs(e,{edgeOffsetEnabled:true,edgeMargin:12},'2');
    setPanelPrefs(e,{customHeightEnabled:true,panelHeight:48},'1');
    assert.equal(bottom.actor.y,1028);
    assert.equal(left.actor.y,0);
    assert.equal(left.actor.height,1028,'vertical panel must stop at the top edge of the floating bottom panel');
    e.ext.disable();assert.equal(e.errors.length,0);
});

test('ciliora scales with configured length and dots/squares retain 1:1 aspect ratio under narrow allocations',()=>{
    const e=environment(),zone=new Actor({x:0,y:0});
    const item=new Actor({x:0,y:0,width:60,height:40,styleClass:'grouped-window-list-item-box bottom'});
    item._allocationOverride=()=>({x1:0,y1:0,x2:48,y2:40});
    const icon=new Actor({x:12,y:8,width:24,height:24});
    icon._allocationOverride=()=>({x1:icon.x,y1:icon.y,x2:icon.x+icon.width,y2:icon.y+icon.height});
    item.add_child(icon);
    const meta=[{}];
    item._delegate={iconBox:icon,groupState:{metaWindows:meta}};
    zone.add_child(item);e.actor.add_child(zone);e.panel._centerBox=zone;
    e.ext.enable();
    setPanelPrefs(e,{windowIndicatorsEnabled:true,windowIndicatorStyle:'ciliora',windowIndicatorOpenStyle:'ciliora',windowIndicatorSize:4,windowIndicatorLength:70});
    const engine=e.ext._styleEngine,record=engine._windowIndicators.get(item);
    assert.equal(record.markers.length,1);
    assert.equal(record.markers[0].width,34,'single-window ciliora bar matches full configured span (allocation=48)');
    for(const count of [2,3,4]){
        while(meta.length<count)meta.push({});
        e.ext._syncAllPanels(true);
        assert.equal(record.markers.length,count);
        const widths=record.markers.map(m=>m.width),heights=record.markers.map(m=>m.height);
        const span=record.markers[count-1].x+widths[count-1]-record.markers[0].x;
        assert.equal(span,34,`ciliora ${count} windows matches configured 70% span`);
        for(let i=1;i<count;i++){assert.equal(widths[i],4);assert.equal(heights[i],4);}
        assert.ok(widths[0]>widths[1],`ciliora ${count}-window bar stays wider than dots`);
    }
    meta.length=2;
    icon.x=0;
    setPanelPrefs(e,{windowIndicatorLength:80});
    e.imports.gi.Clutter.ActorBox=class{};
    const boxes=[];
    for(const marker of record.markers)marker.allocate=b=>boxes.push({...b});
    item.emit('allocate',{},0);
    assert.equal(boxes.length,2);
    assert.ok(boxes[1].x2-boxes[1].x1===4&&boxes[1].y2-boxes[1].y1===4,'ciliora dot stays circular when asymmetric center shrinks the bar');
    assert.ok(boxes[0].x2-boxes[0].x1<record.markers[0].width,'asymmetric room shrinks ciliora primary bar instead of squashing dots');

    for(const style of ['dots','squares']){
        icon.x=-6;
        setPanelPrefs(e,{windowIndicatorStyle:style,windowIndicatorOpenStyle:style,windowIndicatorLength:70});
        const compressed=[];
        for(const marker of record.markers)marker.allocate=b=>compressed.push({...b});
        item.emit('allocate',{},0);
        for(const b of compressed){
            assert.ok(Math.abs((b.x2-b.x1)-(b.y2-b.y1))<1e-6,`${style} keeps 1:1 aspect ratio when compressed`);
        }
    }
    e.ext.disable();assert.equal(e.errors.length,0);
});

test('delayed grouped-window-list updates and active buttons never leak curved native borders',()=>{
    const e=environment(),zone=new Actor({width:240,height:42});
    const pinned=new Actor({width:48,height:42,styleClass:'grouped-window-list-item-box bottom'});
    const meta=[];
    pinned._delegate={groupState:{metaWindows:meta}};
    zone.add_child(pinned);e.actor.add_child(zone);e.panel._centerBox=zone;
    e.ext.enable();
    setPanelPrefs(e,{windowIndicatorsEnabled:true,windowIndicatorStyle:'dots',windowIndicatorOpenStyle:'dots',windowIndicatorBackgroundRadius:64});
    const engine=e.ext._styleEngine,record=engine._windowIndicators.get(pinned);
    assert.equal(record.markers.length,0);
    assert.ok(pinned.style.includes('border-color: transparent;'),'rounded items with custom indicators enabled suppress native borders before windows arrive');

    // Hovering or unrelated style-changed without window/pseudo transitions must not queue extra work.
    pinned.emit('style-changed');
    assert.equal(record.styleSourceId,0);

    const flushStyleRepair=(rec)=>{
        const id=rec.styleSourceId;
        assert.ok(id>0,'style-changed on window/pseudo change schedules deferred layout update');
        const source=e.sources.get(id);assert.ok(source);
        e.sources.delete(id);source.fn();
    };
    // Late grouped-window-list windowAdded toggles :active and metaWindows after map without resizing the panel zone.
    meta.push({});
    pinned.pseudos.add('active');
    pinned.emit('style-changed');
    flushStyleRepair(record);
    assert.equal(record.markers.length,1,'late window attachment renders open-window dot instead of native crescent');
    assert.ok(pinned.style.includes('border-color: transparent;'));

    // Window class/app-id and skip-taskbar signals queue panel sync for asynchronously matched windows.
    const unpinnedWin=new Window();
    e.workspace.windows.push(unpinnedWin);
    e.globalObj.display.emit('window-created',unpinnedWin);
    e.flush();
    const unpinned=new Actor({width:48,height:42,styleClass:'grouped-window-list-item-box bottom'});
    unpinned._delegate={groupState:{metaWindows:[unpinnedWin]}};
    zone.add_child(unpinned);
    unpinnedWin.emit('notify::wm-class');
    e.flush();
    assert.equal(engine._windowIndicators.get(unpinned)?.markers.length,1,'notify::wm-class picks up newly attributed windows');
    unpinned.pseudos.add('focus');
    unpinned.emit('style-changed');
    flushStyleRepair(engine._windowIndicators.get(unpinned));
    assert.ok(engine._windowIndicators.get(unpinned).lastLayout.focused,'style-changed tracks focus transition on app button');

    const skipWin=new Window();
    e.workspace.windows.push(skipWin);
    const lateBtn=new Actor({width:48,height:42,styleClass:'grouped-window-list-item-box bottom'});
    lateBtn._delegate={groupState:{metaWindows:[skipWin]}};
    zone.add_child(lateBtn);
    e.globalObj.display.emit('window-skip-taskbar-changed',skipWin);
    e.flush();
    assert.equal(engine._windowIndicators.get(lateBtn)?.markers.length,1,'window-skip-taskbar-changed updates indicators');

    // Windows opened on an unpaneled secondary monitor still refresh indicator panels.
    const secondaryWin=new Window({monitor:1});
    e.workspace.windows.push(secondaryWin);
    const secondaryBtn=new Actor({width:48,height:42,styleClass:'grouped-window-list-item-box bottom'});
    secondaryBtn._delegate={groupState:{metaWindows:[secondaryWin]}};
    zone.add_child(secondaryBtn);
    e.globalObj.display.emit('window-created',secondaryWin);
    e.flush();
    assert.equal(engine._windowIndicators.get(secondaryBtn)?.markers.length,1,'unpaneled-monitor window-created refreshes primary window list indicators');

    // Active/focused item with 0 windows and radius 0 suppresses Mint-Y borders without trailing newlines.
    setPanelPrefs(e,{windowIndicatorBackgroundRadius:0,appIconHoverAnimationEnabled:false});
    meta.length=0;
    pinned.pseudos.add('active');
    pinned.emit('style-changed');
    flushStyleRepair(record);
    assert.ok(pinned.style.includes('border-color: transparent;'));
    assert.equal(pinned.style.endsWith('\n'),false);

    e.ext.disable();assert.equal(e.sources.size,0);assert.equal(e.errors.length,0);
});

test('held panel shortcut click keeps centered desktop panel from snapping to left edge',()=>{
    const e=environment();
    e.ext.enable();
    setPanelPrefs(e,{customWidthEnabled:true,widthMode:'fixed',widthPixels:420,edgeOffsetEnabled:true,edgeMargin:12});
    const desired={...state(e).lastDesiredGeometryRect};
    const geometry=()=>({x:e.actor.x,y:e.actor.y,width:e.actor.width,height:e.actor.height});
    assert.deepEqual(geometry(),desired);

    e.globalObj.get_pointer=()=>[e.actor.x+10,e.actor.y+10,256];
    e.main.overview.visible=true;
    e.main.overview.emit('showing');
    e.actor.set_size(1920,40);
    e.actor.set_position(0,1040);
    assert.deepEqual(geometry(),desired,'native layout reset while button is held on centered panel must not snap x to 0');

    const settleId=e.ext._nativeInteractionCoordinator.profileSettleSourceId;
    if(settleId){
        const source=e.sources.get(settleId);assert.ok(source);
        e.globalObj.get_pointer=()=>[-100,-100,0];
        e.sources.delete(settleId);
        assert.equal(source.fn(),false);
    }
    assert.deepEqual(geometry(),desired);
    e.ext.disable();assert.equal(e.sources.size,0);assert.equal(e.errors.length,0);
});

function refuseSettings(e){
    // Cinnamon leaves isReady false when the saved file is damaged or holds an invalid value.
    e.ext.settings?.finalize();e.ext.settings=null;
    e.imports.ui.settings.ExtensionSettings=class{constructor(){this.isReady=false;}finalize(){}};
}
test('refused settings leave every panel native and tell the user once per activation',()=>{
    const e=environment(),notices=[];refuseSettings(e);
    e.main.warningNotify=(title,body)=>notices.push([title,body]);
    e.ext.enable();e.flush();
    assert.equal(notices.length,1);assert.ok(notices[0].every(text=>typeof text==='string'&&text.length>0));
    assert.equal(e.actor.style,'');assert.equal(e.ext._panelStates.size,0);
    assert.deepEqual(e.settings.get_strv('panels-height'),['1:40']);
    assert.equal(e.errors.length,1,'one root cause is logged, without follow-up save errors');
    assert.ok(!/using defaults/.test(e.errors[0]),'no default is applied, so the log must not claim it');
    e.ext.disable();assert.equal(e.sources.size,0);
});
test('a failing notification does not stop the extension from loading',()=>{
    const e=environment();refuseSettings(e);
    e.main.warningNotify=()=>{throw new Error('no message tray');};
    e.ext.enable();e.flush();assert.equal(e.ext._enabled,true);
    e.ext.disable();assert.equal(e.sources.size,0);
});
test('unreadable panel profiles keep the panels native, stay untouched and tell the user once',()=>{
    for(const raw of ['{broken','[]','{"version":99,"profiles":{}}']){
        const e=environment(),notices=[];e.main.warningNotify=(title,body)=>notices.push([title,body]);
        e.ext.settings.setExternalValue('panel-profiles-json',raw);e.ext.enable();e.flush();
        assert.equal(notices.length,1,`${raw}: panels lost their look, so the user must be told why`);
        assert.ok(notices[0].every(text=>typeof text==='string'&&text.length>0));
        assert.equal(e.ext._panelStates.size,0);assert.equal(e.ext.settings.getValue('panel-profiles-json'),raw);
        e.ext.disable();assert.equal(e.sources.size,0);
    }
});
test('accepted settings never notify',()=>{
    const e=environment(),notices=[];e.main.warningNotify=(...args)=>notices.push(args);
    e.ext.enable();e.flush();assert.equal(notices.length,0);e.ext.disable();
});

assert.ok(passed>0,'AP_TEST_FILTER did not select any tests');
console.log(`Passed ${passed} tests (mock Cinnamon APIs; not a real compositor session).`);
