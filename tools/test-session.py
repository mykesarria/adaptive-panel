#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
"""Optional real Cinnamon session checks. Creates only owned test windows."""
import argparse
import hashlib
import json
import math
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import time

import gi
gi.require_version('Gtk', '3.0')
from gi.repository import Gio, GLib, Gtk

UUID = 'adaptive-panel@mykesarria'


def bounded(lower, upper):
    def parse(value):
        number = int(value)
        if not lower <= number <= upper:
            raise argparse.ArgumentTypeError(f'expected {lower}..{upper}')
        return number
    return parse


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--cycles', type=bounded(1, 200), default=20)
    parser.add_argument('--steps', type=bounded(1, 2000), default=120)
    parser.add_argument('--overview-cycles', type=bounded(0, 50), default=5)
    parser.add_argument('--blueman-cycles', type=bounded(0, 100), default=0)
    parser.add_argument('--frame-seconds', type=bounded(0, 30), default=4)
    parser.add_argument('--output', type=Path, default=Path(tempfile.gettempdir()) / f'adaptive-panel-session-{os.getpid()}.json')
    args = parser.parse_args()
    bus = Gio.bus_get_sync(Gio.BusType.SESSION, None)
    qa_title = f'Adaptive Panel session QA {os.getpid()}'
    windows, processes = [], []
    report = {'startedAtUTC': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()),
              'parameters': {key: value for key, value in vars(args).items() if key != 'output'},
              'scenarios': [], 'errors': [], 'limits': 'CPU/RSS are whole-process values. Frame cadence is not GPU time or VRAM.'}
    config_dir = Path(GLib.get_user_config_dir()) / 'cinnamon/spices'
    extension_dir = Path(GLib.get_user_data_dir()) / 'cinnamon/extensions' / UUID
    prefs = {u: (config_dir / u / (u + '.json')).read_bytes()
             for u in (UUID, 'modern-overview@lhosty')
             if (config_dir / u / (u + '.json')).exists()}
    ready = False
    original_edit_mode = None
    report['preferenceHashes'] = {u: hashlib.sha256(content).hexdigest() for u, content in prefs.items()}
    report['moduleHashes'] = {p.name: hashlib.sha256(p.read_bytes()).hexdigest() for p in extension_dir.glob('*.js')}
    session_log = Path.home() / '.xsession-errors'
    session_offset = session_log.stat().st_size if session_log.exists() else None

    def evaluate(body):
        code = '(() => {try {return {ok:true,value:(() => {' + body + '})()};}catch(e){return {ok:false,error:String(e),stack:e.stack};}})()'
        ok, text = bus.call_sync('org.Cinnamon', '/org/Cinnamon', 'org.Cinnamon', 'Eval',
                                GLib.Variant('(s)', (code,)), None, Gio.DBusCallFlags.NONE, 10000, None).unpack()
        if not ok:
            raise RuntimeError(f'Cinnamon Eval failed: {text}')
        result = json.loads(text)
        if not result['ok']:
            raise RuntimeError(result['error'])
        return result.get('value')

    def save():
        args.output.parent.mkdir(parents=True, exist_ok=True)
        temporary = args.output.with_name(args.output.name + '.tmp')
        temporary.write_text(json.dumps(report, indent=2) + '\n')
        temporary.replace(args.output)

    def pump(seconds):
        until = time.monotonic() + seconds
        while time.monotonic() < until:
            while Gtk.events_pending():
                Gtk.main_iteration_do(False)
            time.sleep(.005)

    def window():
        item = Gtk.Window(title=qa_title)
        item.set_default_size(640, 400)
        item.show_all()
        windows.append(item)
        return item

    def process_stats():
        row = Path(f'/proc/{pid}/stat').read_text().rsplit(')', 1)[1].split()
        status = Path(f'/proc/{pid}/status').read_text().splitlines()
        return {'cpu': (int(row[11]) + int(row[12])) / os.sysconf('SC_CLK_TCK'),
                'rssKiB': int(next(s for s in status if s.startswith('VmRSS:')).split()[1])}

    def phase(name, work):
        evaluate('global._adaptivePanelSessionQA.frames=[];return true;')
        start = evaluate('return global._adaptivePanelSessionQA.read();')
        before, begun = process_stats(), time.monotonic()
        work()
        elapsed, after = time.monotonic() - begun, process_stats()
        end = evaluate('return global._adaptivePanelSessionQA.read();')
        frames = evaluate('return global._adaptivePanelSessionQA.frames;')
        intervals = sorted(b - a for a, b in zip(frames, frames[1:]))
        percentile = lambda p: intervals[min(len(intervals) - 1, math.ceil(len(intervals) * p) - 1)] if intervals else None
        delta = {k: end['metrics'][k] - v for k, v in start['metrics'].items()
                 if isinstance(v, (int, float)) and k not in ('lastSyncMs', 'worstSyncMs')}
        entry = {'name': name, 'seconds': round(elapsed, 3),
                 'cpuSessionOneCorePercent': round(100 * (after['cpu'] - before['cpu']) / elapsed, 2),
                 'rssKiB': [before['rssKiB'], after['rssKiB']], 'metrics': delta,
                 'paintCount': len(frames), 'frameIntervalMs': {'p50': percentile(.5), 'p95': percentile(.95), 'p99': percentile(.99)},
                 'resources': end['resources'], 'paintErrors': end['paintErrors']}
        report['scenarios'].append(entry)
        save()
        print(f"{name}: sync={delta['syncPasses']}, syncMs={delta['totalSyncMs']:.2f}, paints={len(frames)}, errors={len(end['paintErrors'])}", flush=True)
        if end['paintErrors']:
            raise AssertionError(end['paintErrors'])

    try:
        initial = evaluate('''
        const M=imports.ui.main,u='adaptive-panel@mykesarria',c=M.settingsManager.uuids[u]?.[u]?.bindObject;
        if(!c?._enabled || M.overview.visible || M.expo.visible || global.settings.get_boolean('panel-edit-mode') || c._panelOwnership.isCinnamonOwned() || global._adaptivePanelSessionQA)
            throw new Error('Enable Adaptive Panel and finish native interactions before this check');
        const q={started:Date.now(),frames:[],paintErrors:[]};
        q.panels=()=>M.getPanels().filter(p=>p&&c._panelStates.has(String(p.panelId)));
        if(!q.panels().length)throw new Error('No managed panel');
        q.read=()=>({metrics:{...c._metrics},resources:{windows:c._windowTracker.watchedCount,signals:c._signalRegistry.connectionCount,
            groups:c._signalRegistry.groupCount,indicators:c._styleEngine._windowIndicators.size,backgrounds:c._styleEngine._itemBackgrounds.size,
            masks:c._styleEngine._panelMasks.size,observer:c._panelRuntimeObserver.snapshot()},paintErrors:[...q.paintErrors]});
        q.frame=global.stage.connect('after-paint',()=>{
            if(q.frames.length<20000)q.frames.push(imports.gi.GLib.get_monotonic_time()/1000);
            for(const p of q.panels()){
                const s=c._panelStates.get(String(p.panelId)),a=p.actor,d=s?.lastDesiredGeometryRect;
                if(!d||s.actor!==a||!s.geometryApplied||p._hidden||p._disabled||!a.visible||a.get_transition?.(p.panelPosition<2?'y':'x'))continue;
                const actual=[a.x,a.y,a.width,a.get_height()],wanted=[d.x,d.y,d.width,d.height];
                if(actual.some((v,i)=>Math.round(v)!==wanted[i])&&q.paintErrors.length<30)q.paintErrors.push({panel:p.panelId,actual,wanted});
            }
        });
        q.restore=()=>{if(M.overview.visible)M.overview.hide();global.stage.disconnect(q.frame);delete global._adaptivePanelSessionQA;};
        global._adaptivePanelSessionQA=q;
        return {version:c.metadata.version,cinnamonVersion:imports.misc.config.PACKAGE_VERSION,sessionType:imports.gi.GLib.getenv('XDG_SESSION_TYPE'),baseline:q.read(),cornersEnabled:!!c.windowCornersEnabled};
        ''')
        ready = True
        native_settings = Gio.Settings.new('org.cinnamon')
        original_edit_mode = native_settings.get_boolean('panel-edit-mode')
        pid = int(subprocess.check_output(['pgrep', '-x', 'cinnamon'], text=True).split()[0])
        report['environment'] = initial
        phase('idle', lambda: pump(3))
        control = window()
        pump(.6)
        evaluate('''
        const M=imports.ui.main,q=global._adaptivePanelSessionQA,p=q.panels()[0],m=global.display.get_monitor_geometry(p.monitorIndex);
        q.window=global.get_window_actors().map(a=>a.meta_window).find(w=>w?.get_title()===QA_TITLE);
        if(!q.window)throw new Error('Owned QA window missing');
        q.window.move_to_monitor(p.monitorIndex);q.window.move_frame(false,m.x+100,m.y+100);q.window.activate(global.get_current_time());return true;
        '''.replace('QA_TITLE', json.dumps(qa_title)))
        pump(.5)

        def move_resize(resize):
            for i in range(args.steps):
                if resize:
                    action = f'q.window.move_resize_frame(false,m.x+120,m.y+120,{500 + i % 80},{350 + i % 50});'
                else:
                    action = f'q.window.move_frame(false,m.x+100+{i % 70 * 4},m.y+100+{i % 25 * 3});'
                evaluate('const q=global._adaptivePanelSessionQA,m=global.display.get_monitor_geometry(q.window.get_monitor());' + action + 'return true;')
                pump(.025)
            pump(.5)

        phase('move', lambda: move_resize(False))
        phase('resize', lambda: move_resize(True))

        def views():
            for _ in range(args.overview_cycles):
                open_view();pump(.35)
                close_view()

        def open_view():
            evaluate('imports.ui.main.overview.show();return true;')
            deadline = time.monotonic() + 3
            while not evaluate('return !!imports.ui.main.overview.visible;') and time.monotonic() < deadline:pump(.03)
            if not evaluate('return !!imports.ui.main.overview.visible;'):
                raise AssertionError('Overview did not open; the requested cycle was not exercised')
            owned = evaluate("const M=imports.ui.main,c=M.settingsManager.uuids['adaptive-panel@mykesarria']['adaptive-panel@mykesarria'].bindObject;return c._panelOwnership.nativeReasons.includes('shell:overview');")
            if not owned:raise AssertionError('Overview is visible without Adaptive Panel ownership')

        def close_view():
            evaluate('imports.ui.main.overview.hide();return true;')
            deadline = time.monotonic() + 3
            while evaluate('return !!imports.ui.main.overview.visible;') and time.monotonic() < deadline:pump(.03)
            if evaluate('return !!imports.ui.main.overview.visible;'):raise AssertionError('Overview did not close')
            pump(.15)
        if args.overview_cycles:
            phase('overview', views)

            def overlapping_edit():
                evaluate('global._adaptivePanelSessionQA.window.maximize(imports.gi.Meta.MaximizeFlags.BOTH);return true;');pump(.4)
                try:
                    evaluate("global.settings.set_boolean('panel-edit-mode',true);return true;")
                    open_view();pump(.35)
                    evaluate("global.settings.set_boolean('panel-edit-mode',false);return true;");pump(.25)
                    full = evaluate("const M=imports.ui.main,q=global._adaptivePanelSessionQA,p=q.panels()[0],c=M.settingsManager.uuids['adaptive-panel@mykesarria']['adaptive-panel@mykesarria'].bindObject;return c._panelStates.get(String(p.panelId)).fullPanelMode;")
                    if full:raise AssertionError('Overview kept the full panel after panel edit released')
                finally:
                    evaluate("global.settings.set_boolean('panel-edit-mode',false);imports.ui.main.overview.hide();global._adaptivePanelSessionQA.window.unmaximize(imports.gi.Meta.MaximizeFlags.BOTH);return true;")
                    pump(.6)
            phase('overview-edit-overlap', overlapping_edit)

        def lifecycle():
            for _ in range(args.cycles):
                item = window();pump(.12);item.destroy();windows.remove(item);pump(.15)
            pump(.6)
        phase('window-lifecycle', lifecycle)

        if args.blueman_cycles:
            command = shutil.which('blueman-manager')
            count = lambda: evaluate("return global.get_window_actors().filter(a=>a.meta_window?.get_wm_class()?.toLowerCase()==='blueman-manager').length;")
            if not command or count():
                report['blueman'] = {'skipped': 'not installed or already open; existing windows are left alone'}
            else:
                def bluetooth():
                    report['blueman'] = {'requested': args.blueman_cycles, 'completed': 0}
                    for cycle in range(args.blueman_cycles):
                        process = subprocess.Popen([command], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
                        processes.append(process)
                        deadline = time.monotonic() + 8
                        while not count() and time.monotonic() < deadline:pump(.05)
                        if not count():raise AssertionError(f'Blueman did not map on cycle {cycle}')
                        pump(.15)
                        evaluate("const q=global._adaptivePanelSessionQA;q.blueman=global.get_window_actors().map(a=>a.meta_window).find(w=>w?.get_wm_class()?.toLowerCase()==='blueman-manager');q.blueman?.delete(global.get_current_time());return true;")
                        deadline = time.monotonic() + 5
                        while count() and time.monotonic() < deadline:pump(.05)
                        if count():raise AssertionError(f'Blueman did not close on cycle {cycle}')
                        if process.poll() is None:process.wait(timeout=5)
                        processes.remove(process)
                        report['blueman']['completed'] = cycle + 1
                        save()
                phase('blueman-lifecycle', bluetooth)

        if args.frame_seconds:
            progress = Gtk.ProgressBar();control.add(progress);control.show_all()
            animation = {'pulseRequests': 0, 'clientDraws': 0, 'intervalMs': 16}
            def draw(*_):
                animation['clientDraws'] += 1
                return False
            def pulse():
                animation['pulseRequests'] += 1
                progress.pulse()
                return True
            try:
                gi.require_foreign('cairo')
                progress.connect('draw', draw)
            except ImportError:
                animation['clientDraws'] = None
            source = GLib.timeout_add(16, pulse)
            try:
                phase('continuous-gtk-animation', lambda: pump(args.frame_seconds))
            finally:
                GLib.source_remove(source)
                report['gtkAnimation'] = animation

        control.destroy();windows.remove(control);pump(.8)
        phase('idle-after', lambda: pump(3))
        report['final'] = evaluate('''
        const M=imports.ui.main,c=M.settingsManager.uuids['adaptive-panel@mykesarria']['adaptive-panel@mykesarria'].bindObject,q=global._adaptivePanelSessionQA;
        const live=new Set(global.get_window_actors().map(a=>a.meta_window));
        return {resources:q.read().resources,retainedWindows:[...c._windowTracker._watchedWindows].filter(w=>!live.has(w)).length,
            errors:M._errorLogStack.filter(e=>Number(e.timestamp)>=q.started&&['warning','error'].includes(e.category))};
        ''')
        if report['final']['retainedWindows'] or report['final']['errors']:
            raise AssertionError(report['final'])
    except Exception as error:
        report['errors'].append(str(error))
        raise
    finally:
        for item in windows:item.destroy()
        for process in processes:
            if process.poll() is None:
                process.terminate()
                try:process.wait(timeout=3)
                except subprocess.TimeoutExpired:process.kill();process.wait(timeout=3)
        if ready:
            try:
                evaluate('global._adaptivePanelSessionQA?.restore();return true;')
                pump(.4)
                report['cleanup'] = evaluate('return {observerAbsent:!global._adaptivePanelSessionQA,qaWindows:global.get_window_actors().filter(a=>a.meta_window?.get_title()===QA_TITLE).length};'.replace('QA_TITLE', json.dumps(qa_title)))
            except Exception as error:
                report['errors'].append(f'cleanup: {error}')
        if original_edit_mode is not None:
            if native_settings.get_boolean('panel-edit-mode') != original_edit_mode:
                native_settings.set_boolean('panel-edit-mode', original_edit_mode)
                Gio.Settings.sync()
            report['nativeEditModeRestored'] = native_settings.get_boolean('panel-edit-mode') == original_edit_mode
        report['preferencesUnchanged'] = {u: content == (config_dir / u / (u + '.json')).read_bytes() for u, content in prefs.items()}
        if session_offset is not None:
            tail = session_log.read_bytes()[session_offset:].decode(errors='replace')
            report['nativeCriticals'] = [s for s in tail.splitlines() if re.search(r'CRITICAL|segfault|assertion .*failed|JS ERROR', s, re.I)]
            if report['nativeCriticals']:report['errors'].append('New native criticals; see nativeCriticals')
        save()
        print(f'Report: {args.output}', flush=True)
    if report['errors'] or not report.get('nativeEditModeRestored', False) or not all(report['preferencesUnchanged'].values()) or report.get('cleanup') != {'observerAbsent': True, 'qaWindows': 0}:
        raise SystemExit('Session check failed; see report')


if __name__ == '__main__':
    main()
