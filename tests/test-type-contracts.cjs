// SPDX-License-Identifier: GPL-3.0-or-later
'use strict';
const ts = require('typescript');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const typeFiles = fs.readdirSync(path.join(root,'types')).filter(n=>n.endsWith('.d.ts')).map(n=>path.join(root,'types',n));
const source = `
declare const panel: Gjs.Panel;
declare const actor: Gjs.StActor;
declare const win: Gjs.Window;
declare const state: AP.PanelState;
declare const settings: Gjs.ExtensionSettings;
declare const policy: AP.WindowPolicyModule;
actor.set_style('background-color: black');
win.get_frame_rect();
settings.bind('normal-opacity', 'normalOpacity', () => {});
const okMode: AP.PanelMode = 'full';
const okRounder: AP.RounderSettings = {radius: 12, skipMaximized: true, skipTiled: true, exclude: ''};
const okProfileValues: AP.PanelProfileValues = {normalOpacity:75, adaptiveEnabled:true, windowOpacity:95, adaptiveTrigger:'touching', touchTolerance:2, transitionDuration:180, customHeightEnabled:false, panelHeight:48, customWidthEnabled:false, widthMode:'percent', widthPercent:72, widthPixels:900, contentPadding:24, alignment:'center', sideMargin:12, edgeOffsetEnabled:false, edgeMargin:8, adaptiveAttachEnabled:false, adaptiveFullPanelEnabled:false, useCustomColor:false, customColor:'rgb(30,30,30)', gradientEnabled:false, gradientColor:'rgb(0,0,0)', gradientDirection:'thickness', borderEnabled:false, borderColor:'rgb(255,255,255)', borderOpacity:20, borderWidth:1, borderSides:'all', roundedCornersEnabled:false, cornerRadius:14, styleShadowEnabled:false, shadowBlur:16, shadowOpacity:30, desktopAppletColor:'rgb(255,255,255)', desktopAppletOpacity:75, windowIndicatorsEnabled:false, windowIndicatorStyle:'dots', windowIndicatorOpenStyle:'dots', windowIndicatorFocusedColorSource:'custom', windowIndicatorOpenColorSource:'custom', windowIndicatorFocusedColor:'rgb(82,148,226)', windowIndicatorOpenColor:'rgb(160,160,160)', windowIndicatorSize:4, windowIndicatorLength:70,windowIndicatorPosition:"auto",windowIndicatorOffset:0,windowIndicatorBackgroundRadius:0,panelItemBackgroundRadius:0,appIconHoverHighlightEnabled:false,appIconHoverColor:"rgb(82,148,226)",appIconHoverColorSource:"custom",appIconHoverOpacity:50,desktopAppletHoverEnabled:false,desktopAppletHoverColor:"rgb(82,148,226)",desktopAppletHoverOpacity:100, windowIndicatorFocusedOpacity:100, windowIndicatorOpenOpacity:70, windowIndicatorFocusedBackgroundOpacity:34, windowIndicatorOpenBackgroundOpacity:14, appIconHoverAnimationEnabled:false, appIconHoverAnimationBackgroundEnabled:false, appIconHoverAnimationType:'simple', appIconHoverAnimationTravel:30, overlapControlEnabled:false, allowWindowOverlap:true};
const okProfile: AP.PanelProfile = {enabled:true,lastMonitor:0,lastPosition:'bottom',values:okProfileValues};
// Each case below MUST produce a compiler error, with no suppression comments.
panel.set_style('x'); // NEG: panel is not its actor
win.set_style('x'); // NEG: Meta.Window is not St.Widget
actor.get_frame_rect(); // NEG: St.Widget is not Meta.Window
state.actor.set_style('x'); // NEG: cached actor is nullable
settings.bind('normal-opacity', 'windowOpacity', () => {}); // NEG: wrong property for key
settings.bind('wrong-key', 'normalOpacity', () => {}); // NEG: unknown preference
const badMode: AP.PanelMode = 'dock'; // NEG: invalid mode
const badRounder: AP.RounderSettings = {radius: '12', skipMaximized: true, skipTiled: true, exclude: ''}; // NEG: invalid radius
policy.isFullyMaximized(actor); // NEG: wrong object category
state.lastOpacity = '75'; // NEG: percentage must be numeric
okProfile.values.widthMode = 'dock'; // NEG: invalid per-panel width mode
okProfile.enabled = 'yes'; // NEG: profile activation is boolean
`;
const filename = path.join(root, 'tests', '__virtual_contracts.ts');
const options = {strict:true,noEmit:true,target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.None,types:[],lib:['lib.es2020.d.ts']};
const host = ts.createCompilerHost(options);
const get = host.getSourceFile.bind(host);
host.getSourceFile = (file, languageVersion, ...args) => file === filename
    ? ts.createSourceFile(file, source, languageVersion, true) : get(file, languageVersion, ...args);
const program = ts.createProgram([...typeFiles, filename], options, host);
const diagnostics = ts.getPreEmitDiagnostics(program);
const expected = source.split('\n').flatMap((line,index)=>line.includes('// NEG:')?[index]:[]);
const actual = new Set(diagnostics.filter(d=>d.file?.fileName===filename).map(d=>d.file.getLineAndCharacterOfPosition(d.start).line));
assert.equal(diagnostics.filter(d=>d.file?.fileName!==filename).length,0,'Ambient types must be valid');
assert.deepEqual([...actual].sort((a,b)=>a-b),expected,'A type contract did not reject its negative case');
console.log('OK ' + expected.length + ' negative type contracts (plus positive examples)');
