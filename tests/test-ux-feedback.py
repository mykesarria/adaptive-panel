# SPDX-License-Identifier: GPL-3.0-or-later
"""Exercise visible recovery states with the native settings callback order."""
import ast
import copy
import inspect
import json
import math
import os
import re
import resource
import signal
import tempfile
from pathlib import Path
from types import SimpleNamespace

root = Path(__file__).resolve().parent.parent
source = Path(os.environ.get('AP_UX_EDITOR_SOURCE', root / 'resources/settingsPage.py'))
tree = ast.parse(source.read_text())
nodes = [node for node in tree.body if
         isinstance(node, ast.ClassDef) and node.name == 'ProfileBridge' or
         isinstance(node, ast.FunctionDef) and node.name == '_protect_local_settings' or
         isinstance(node, ast.Assign) and any(isinstance(t, ast.Name) and
             t.id in ('_PROFILE_FIELDS', '_VISUAL_PRESETS') for t in node.targets)]
page = next(node for node in tree.body if isinstance(node, ast.ClassDef) and node.name == 'ScrollableSettingsPage')
page.bases = []
nodes.append(page)
dialogs = []


class Dialog:
    def __init__(self, **kwargs):
        self.title, self.secondary = kwargs.get('text'), ''
        dialogs.append(self)
    def format_secondary_text(self, text): self.secondary = text
    def run(self): pass
    def destroy(self): pass


gtk = SimpleNamespace(MessageDialog=Dialog, Window=type('Window', (), {}), SpinButton=type('SpinButton', (), {}),
    DialogFlags=SimpleNamespace(MODAL=1, DESTROY_WITH_PARENT=2),
    MessageType=SimpleNamespace(ERROR=1), ButtonsType=SimpleNamespace(CLOSE=1))
namespace = {'copy': copy, 'json': json, 'math': math, 're': re, 'Path': Path, 'os': os, 'tempfile': tempfile,
             'Gtk': gtk, '_': lambda value: value}
exec(compile(ast.Module(body=nodes, type_ignores=[]), str(source), 'exec'), namespace)
schema = json.loads((root / 'resources/settings-schema.json').read_text())
Bridge = namespace['ProfileBridge']
Page = namespace['ScrollableSettingsPage']


class Settings:
    """Native JSONSettingsHandler order: commit, bindings, then listeners."""
    def __init__(self):
        self.settings = {key: dict(copy.deepcopy(spec), value=copy.deepcopy(spec['default']))
                         for key, spec in schema.items() if 'default' in spec}
        self.settings['selected-panel-id']['value'] = '1'
        self.settings['panel-profiles-json']['value'] = json.dumps({
            'version': 2, 'profiles': {'1': {'enabled': False, 'values': {'normalOpacity': 75}}}})
        self.disk = copy.deepcopy(self.settings)
        self.listeners, self.bindings, self.events = {}, {}, []
        self.notify_callback = None
        self.refuse_profiles, self.refuse_all, self.fail_refresh = False, False, False
    def get_value(self, key): return self.settings[key]['value']
    def get_settings(self): return copy.deepcopy(self.disk)
    def save_settings(self):
        self.events.append('save-attempt')
        if self.refuse_all or (self.refuse_profiles and self.settings['panel-profiles-json'] != self.disk['panel-profiles-json']):
            raise OSError('Simulated commit refusal')
        self.disk = copy.deepcopy(self.settings)
        self.events.append('committed')
    def set_value(self, key, value):
        if value == self.get_value(key): return
        self.settings[key]['value'] = value
        self.save_settings()
        if self.notify_callback: self.notify_callback(self, key, value)
        self.do_key_update(key)
    def listen(self, key, callback): self.listeners.setdefault(key, []).append(callback)
    def do_key_update(self, key):
        if self.fail_refresh: raise RuntimeError('Simulated refresh failure after commit')
        for callback in self.bindings.get(key, []): callback(self.get_value(key))
        for callback in self.listeners.get(key, []): callback(key, self.get_value(key))


def environment():
    settings = Settings()
    bridge = Bridge.__new__(Bridge)
    bridge.settings, bridge.schema = settings, schema
    bridge.doc = bridge._parse_document(settings.get_value('panel-profiles-json'))
    bridge._saved_doc = copy.deepcopy(bridge.doc)
    bridge.invalid_profiles = bridge.write_error = bridge.loading_editor = bridge.saving_profiles = False
    bridge.callbacks = []
    bridge.entries = lambda: [('1', 'Panel 1', True)]
    bridge._ensure_profiles = lambda **kwargs: bridge._notify()
    for key in namespace['_PROFILE_FIELDS']: settings.listen(key, bridge._on_editor_changed)
    return settings, bridge


def check_switch():
    settings, bridge = environment()
    settings.refuse_profiles = True
    editor = Page.__new__(Page)
    editor._bridge, editor._updating_header = bridge, False
    state, errors, refreshes = {'active': True}, [], []
    editor._enabled_switch = SimpleNamespace(get_active=lambda: state['active'])
    def refresh():
        state['active'] = bridge.selected_profile()['enabled']
        refreshes.append(True)
    editor._refresh_profile_context = refresh
    editor._report_settings_error = errors.append
    bridge.subscribe(refresh)
    state['active'] = True
    escaped = None
    try: editor._on_enabled_changed(editor._enabled_switch, None)
    except Exception as error: escaped = error
    assert not state['active'], 'Failed Customization changes must restore the switch from the saved profile'
    assert escaped is None and len(errors) == 1, 'The frontend must show one error instead of an uncaught signal traceback'
    assert refreshes and bridge.write_error, 'A failed commit must require reloading before another profile edit'
    assert 'Settings need to be reloaded' in bridge.selected_descriptor(), 'The header must not claim the failed value was applied'
    assert json.loads(settings.disk['panel-profiles-json']['value'])['profiles']['1']['enabled'] is False
    print('OK UX failed switch: saved state restored, error visible and profile editing requires reload')


def check_invalid():
    settings, bridge = environment()
    bridge.doc['profiles']['1']['enabled'] = True
    good = copy.deepcopy(bridge.doc)
    updates = []
    bridge.subscribe(lambda: updates.append(bridge.invalid_profiles))
    updates.clear()
    bridge._on_profiles_changed('panel-profiles-json', '{broken')
    assert updates == [True], 'Malformed profile data must notify every visible page'
    assert bridge.invalid_profiles and bridge.doc == good, 'Last-good values remain intact while invalid data is shown explicitly'
    assert 'Invalid panel profiles' in bridge.selected_descriptor(), 'The header must expose damaged data rather than Customization active'
    bridge._on_editor_changed('normal-opacity', 42)
    assert bridge.doc == good and not settings.events, 'Invalid data cannot accept profile edits'
    bridge._on_profiles_changed('panel-profiles-json', json.dumps(good))
    assert not bridge.invalid_profiles and updates[-1] is False, 'A valid imported document recovers the invalid-data state'
    print('OK UX invalid profiles: visible error state, preserved last-good data and valid-document recovery')


def check_scalar():
    settings, bridge = environment()
    settings.refuse_profiles = True
    errors, updates = [], []
    settings._adaptive_panel_report_error = errors.append
    bridge.subscribe(lambda: updates.append(bridge.write_error))
    updates.clear()
    settings.set_value('normal-opacity', 42)
    assert len(errors) == 1 and bridge.write_error and updates[-1] is True
    assert 'Settings need to be reloaded' in bridge.selected_descriptor(), 'A saved bridge scalar is not an applied profile value'
    assert bridge.selected_profile()['values']['normalOpacity'] == 75
    assert json.loads(settings.disk['panel-profiles-json']['value'])['profiles']['1']['values']['normalOpacity'] == 75
    assert settings.disk['normal-opacity']['value'] == 42, 'Exercise the real two-step native persistence order'
    assert settings.events.count('save-attempt') == 2, 'Failure recovery must not issue another write automatically'
    bridge._on_profiles_changed('panel-profiles-json', settings.disk['panel-profiles-json']['value'])
    assert bridge.write_error, 'A delayed file-monitor update must not silently clear the reload requirement'
    print('OK UX failed scalar: unchanged canonical effect, explicit reload state and no automatic write retry')


def check_import():
    protect = namespace['_protect_local_settings']
    for mode in ('invalid', 'commit', 'refresh'):
        settings, bridge = environment()
        invalid_errors, operation_errors = [], []
        keywords = {'on_settings_error': operation_errors.append} if 'on_settings_error' in inspect.signature(protect).parameters else {}
        protect(settings, bridge._parse_document, invalid_errors.append, **keywords)
        before = copy.deepcopy(settings.disk)
        settings.refuse_all, settings.fail_refresh = mode == 'commit', mode == 'refresh'
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / 'import.json'
            path.write_text('{broken' if mode == 'invalid' else json.dumps({'normal-opacity': {'value': 42}}))
            escaped = None
            try: settings.load_from_file(path)
            except Exception as error: escaped = error
        assert escaped is None, mode + ': configured UI reporting must handle operation failures'
        assert len(invalid_errors) == (mode == 'invalid') and len(operation_errors) == (mode != 'invalid'), 'Validation and operation errors must use distinct feedback'
        assert settings.disk == before if mode != 'refresh' else settings.disk['normal-opacity']['value'] == 42
        if mode == 'commit': assert settings.settings == before, 'A failed import commit restores its cache'
    print('OK UX import feedback: validation, refused commit and post-commit refresh failures are distinguished')


def check_messages():
    editor = Page.__new__(Page)
    editor._bridge = None
    editor._settings = None
    editor.get_toplevel = lambda: None
    editor._report_import_error(ValueError('Unsupported document'))
    assert 'No preferences were changed' in dialogs[-1].secondary
    editor._report_settings_error(OSError('Commit refused'))
    editor._report_settings_error(RuntimeError('Commit succeeded, refresh failed'))
    for dialog in dialogs[-2:]:
        assert dialog.title and dialog.secondary
        assert 'No preferences were changed' not in dialog.secondary, 'Operational feedback cannot promise rollback after a completed commit'
    print('OK UX messages: pre-validation rejection and operational failure make different promises')


def check_operations():
    protect = namespace['_protect_local_settings']
    for action in ('export', 'reset'):
        settings, bridge = environment()
        invalid_errors, operation_errors = [], []
        keywords = {'on_settings_error': operation_errors.append} if 'on_settings_error' in inspect.signature(protect).parameters else {}
        protect(settings, bridge._parse_document, invalid_errors.append, **keywords)
        before = copy.deepcopy(settings.disk)
        escaped = None
        try:
            if action == 'export':
                with tempfile.TemporaryDirectory() as folder: settings.save_to_file(folder)
            else:
                settings.refuse_all = True
                settings.reset_to_defaults()
        except Exception as error:
            escaped = error
        assert escaped is None and len(operation_errors) == 1, action + ': a failed operation must report its error visibly'
        assert not invalid_errors and settings.disk == before, action + ': failure cannot change saved preferences'
    print('OK UX export/reset feedback: filesystem and commit failures reach the operation reporter')


def check_export_ui():
    settings, bridge = environment()
    editor = Page.__new__(Page)
    editor._bridge, editor._settings = bridge, settings
    editor.get_toplevel = lambda: None
    protect = namespace['_protect_local_settings']
    keywords = {}
    if 'on_export_error' in inspect.signature(protect).parameters:
        keywords['on_export_error'] = lambda error: editor._report_settings_error(error, reload_settings=False)
    protect(settings, bridge._parse_document, on_settings_error=editor._report_settings_error, **keywords)
    before = copy.deepcopy(settings.disk)
    with tempfile.TemporaryDirectory() as folder:
        settings.save_to_file(folder)
        assert settings.disk == before and not settings.events, 'Failed export cannot write live settings'
        assert not bridge.write_error, 'An export destination error must not disable otherwise valid profile editing'
        assert 'writable destination' in dialogs[-1].secondary
        assert 'Close and reopen' not in dialogs[-1].secondary
        output = Path(folder) / 'retry.json'
        settings.save_to_file(output)
        assert output.is_file() and 'native-panel-heights-json' not in json.loads(output.read_text())
        active = Path(folder) / 'active.json'
        active.write_text(json.dumps(settings.disk))
        settings.filepath = active
        settings.save_to_file(active)
        assert json.loads(active.read_text()) == settings.disk, 'A portable export cannot replace active preferences'
    settings.set_value('normal-opacity', 42)
    assert bridge.selected_profile()['values']['normalOpacity'] == 42 and not bridge.write_error
    print('OK UX export recovery: choose another destination and keep profile editing available')


def deferred_widgets(settings, bridge, *keys):
    sources, serial, removed = {}, [0], []
    def cancel(source):
        sources.pop(source, None)
        removed.append(source)
    namespace['GLib'] = SimpleNamespace(source_remove=cancel)
    class DeferredWidget:
        bind_prop = 'value'
        def __init__(self, key):
            self.key, self.timer = key, None
            self.bind_object = self
            self.value = settings.get_value(key)
            settings.bindings.setdefault(key, []).append(self.set_display)
        def get_property(self, name):
            assert name == self.bind_prop
            return self.value
        def set_value(self, value): settings.set_value(self.key, value)
        def set_display(self, value):
            if self.value == value: return
            self.value = value
            if self.timer: cancel(self.timer)
            serial[0] += 1
            self.timer = serial[0]
            def apply():
                self.set_value(self.value)
                self.timer = None
            sources[self.timer] = apply
    widgets = [DeferredWidget(key) for key in keys]
    bridge._timed_widgets = set(widgets)
    return widgets, sources, removed


def run_deferred(sources):
    while sources:
        _, callback = sources.popitem()
        callback()


def check_pending_edits():
    settings, bridge = environment()
    bridge.doc['profiles']['2'] = copy.deepcopy(bridge.doc['profiles']['1'])
    bridge._saved_doc = copy.deepcopy(bridge.doc)
    settings.settings['panel-profiles-json']['value'] = settings.disk['panel-profiles-json']['value'] = json.dumps(bridge.doc)
    (opacity, radius), sources, removed = deferred_widgets(settings, bridge, 'normal-opacity', 'window-indicator-background-radius')
    # Header refresh can replace another pending control's displayed value.
    bridge.subscribe(lambda: setattr(radius, 'value', settings.get_value(radius.key)))
    opacity.set_display(42)
    radius.set_display(17)
    original_timers = set(sources)
    selected_snapshots = []
    settings.listen('selected-panel-id', lambda key, value: selected_snapshots.append(copy.deepcopy(bridge.doc)))
    settings.listen('selected-panel-id', bridge._on_selected_changed)
    bridge.select('2')
    run_deferred(sources)
    original = bridge.doc['profiles']['1']['values']
    destination = bridge.doc['profiles']['2']['values']
    assert original['normalOpacity'] == 42 and original['windowIndicatorBackgroundRadius'] == 17, 'Pending edits must commit to their original panel before switching'
    assert destination['normalOpacity'] == 75 and destination['windowIndicatorBackgroundRadius'] == 0, 'Timers cannot leak an old-panel draft into the new panel with identical saved values'
    assert bridge.selected_id() == '2'
    assert selected_snapshots[0]['profiles']['1']['values']['normalOpacity'] == 42
    assert selected_snapshots[0]['profiles']['1']['values']['windowIndicatorBackgroundRadius'] == 17, 'Snapshot every pending value before a commit refresh can overwrite another control'
    assert original_timers.issubset(set(removed)), 'Retire the original scheduled writers before switching context'
    print('OK UX pending edits: commit both drafts to the original panel before selection, without leaking into the new panel')


def check_pending_operations():
    protect = namespace['_protect_local_settings']
    for action in ('export', 'partial import', 'invalid import', 'nested import', 'menu reset', 'panel reset', 'all panels reset'):
        settings, bridge = environment()
        settings._adaptive_panel_bridge = bridge
        settings.listen('panel-profiles-json', bridge._on_profiles_changed)
        profile_key, global_key = 'normal-opacity', 'window-corner-radius'
        if action == 'all panels reset':
            # Even an already-default profile can have a pending adjustment.
            bridge.selected_profile()['values'] = bridge._defaults()
            bridge._save()
            bridge._load_selected_into_editor()
        (opacity, corner), sources, _ = deferred_widgets(settings, bridge, profile_key, global_key)
        local_key = 'native-panel-heights-json'
        settings.disk[local_key]['value'] = settings.settings[local_key]['value'] = '{"1":"1:80"}'
        errors = []
        protect(settings, bridge._parse_document, errors.append)
        opacity.set_display(42)
        corner.set_display(19)
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / 'settings.json'
            if action == 'export':
                settings.save_to_file(path)
                exported = json.loads(path.read_text())
                assert exported[global_key]['value'] == 19, 'Export must include the pending global adjustment'
                assert json.loads(exported['panel-profiles-json']['value'])['profiles']['1']['values']['normalOpacity'] == 42
                assert local_key not in exported
            elif action.endswith('import'):
                # Python gives up on absurd nesting with a RecursionError, which is not a ValueError.
                path.write_text('[' * 200000 if action == 'nested import' else
                                json.dumps({profile_key: {'value': 50 if action == 'partial import' else 'invalid'}}))
                before = settings.get_settings()
                timers = set(sources)
                settings.load_from_file(path)
                if action in ('invalid import', 'nested import'):
                    assert len(errors) == 1 and settings.disk == before and set(sources) == timers
                else:
                    assert not errors and not sources, 'A valid import must retire the old timers and the refresh timers'
            elif action == 'menu reset':
                settings.reset_to_defaults()
                assert not sources, 'Reset must retire the old timers and the refresh timers'
            else:
                (bridge.reset_selected if action == 'panel reset' else bridge.reset_all)()
                assert set(sources) == {corner.timer}, 'A panel reset must only retire panel timers'
        run_deferred(sources)
        assert settings.disk[local_key]['value'] == '{"1":"1:80"}'
        assert settings.disk[global_key]['value'] == (schema[global_key]['default'] if action == 'menu reset' else 19)
        expected = 50 if action == 'partial import' else schema[profile_key]['default'] if action.endswith('reset') else 42
        assert settings.disk[profile_key]['value'] == expected, action
        assert opacity.value == expected, action
        if action != 'menu reset':
            assert json.loads(settings.disk['panel-profiles-json']['value'])['profiles']['1']['values']['normalOpacity'] == expected
    print('OK UX pending operations: export, valid and invalid imports, full and panel resets keep their intended scope')


def check_pending_close():
    for signal in ('delete-event', 'destroy'):
        settings, bridge = environment()
        (opacity, corner), sources, _ = deferred_widgets(settings, bridge, 'normal-opacity', 'window-corner-radius')
        class Spin(gtk.SpinButton):
            text = '19'
            def get_text(self): return self.text
            def set_text(self, text): self.text = text
            def get_value(self): return corner.value
            def set_value(self, value): self.set_text(str(value))
            def update(self): corner.set_display(int(self.text))
        handlers = {}
        window = SimpleNamespace(connect=handlers.__setitem__, get_focus=Spin)
        bridge.attach_editor_window(window)
        bridge.attach_editor_window(window)
        opacity.set_display(42)
        if signal == 'destroy':
            handlers['set-focus'](window, None)
            handlers[signal](window)
        else:
            assert handlers[signal](window, object()) is False, 'The delete handler must leave normal window closing enabled'
        assert not sources, 'Window teardown must retire the queued writers'
        assert settings.disk['window-corner-radius']['value'] == 19
        assert json.loads(settings.disk['panel-profiles-json']['value'])['profiles']['1']['values']['normalOpacity'] == 42
    print('OK UX close: persist a timed profile adjustment and a typed global value before GTK destroys the controls')


def check_radius_refresh():
    settings, bridge = environment()
    bridge._load_selected_into_editor()
    (radius,), sources, _ = deferred_widgets(settings, bridge, 'window-indicator-background-radius')
    radius.refresh_limit = lambda *_: radius.set_display(settings.get_value(radius.key))
    page = Page.__new__(Page)
    page._radius_widget = radius
    page._refresh_panel_header = page._refresh_contextual_controls = page._refresh_radius_limit = lambda: None
    bridge.subscribe(page._refresh_profile_context)
    radius.set_display(17)
    timer = radius.timer
    settings.set_value('normal-opacity', 42)
    bridge._load_selected_into_editor(preserve_pending=True)
    assert radius.timer == timer and radius.value == 17 and set(sources) == {timer}
    bridge._flush_pending_edits()
    assert bridge.selected_profile()['values']['windowIndicatorBackgroundRadius'] == 17
    print('OK UX pending radius survives same-panel refresh and saves on close')


def check_atomic_export():
    settings, bridge = environment()
    errors = []
    namespace['_protect_local_settings'](settings, bridge._parse_document, on_export_error=errors.append)
    with tempfile.TemporaryDirectory() as folder:
        destination = Path(folder) / 'backup.json'
        previous = b'{"previous": "complete"}'
        destination.write_bytes(previous)
        handler = signal.signal(signal.SIGXFSZ, signal.SIG_IGN)
        limit = resource.getrlimit(resource.RLIMIT_FSIZE)
        try:
            resource.setrlimit(resource.RLIMIT_FSIZE, (64, limit[1]))
            settings.save_to_file(destination)
        finally:
            resource.setrlimit(resource.RLIMIT_FSIZE, limit)
            signal.signal(signal.SIGXFSZ, handler)
        assert len(errors) == 1 and destination.read_bytes() == previous
        assert list(Path(folder).iterdir()) == [destination], 'The partial export must be removed'
        settings.save_to_file(destination)
        assert json.loads(destination.read_text())['normal-opacity']['value'] == settings.get_value('normal-opacity')
    print('OK interrupted export preserves the previous backup and can be retried')


def check_unrecognized():
    protect = namespace['_protect_local_settings']
    for payload in ({}, {'unknown-setting': {'value': 42}}, {'native-panel-heights-json': {'value': '{"1":"1:80"}'}}):
        settings, bridge = environment()
        errors = []
        protect(settings, bridge._parse_document, errors.append)
        before = copy.deepcopy(settings.disk)
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / 'empty-import.json'
            path.write_text(json.dumps(payload))
            settings.load_from_file(path)
        assert len(errors) == 1, 'An import without a recognized portable value must be rejected visibly'
        assert settings.disk == before and not settings.events, 'An unrecognized import cannot write or notify'
    settings, bridge = environment()
    protect(settings, bridge._parse_document)
    with tempfile.TemporaryDirectory() as folder:
        path = Path(folder) / 'partial-import.json'
        path.write_text(json.dumps({'normal-opacity': {'value': 42}, 'unknown-setting': {'value': 1}}))
        settings.load_from_file(path)
    assert settings.disk['normal-opacity']['value'] == 42
    assert json.loads(settings.disk['panel-profiles-json']['value'])['profiles']['1']['values']['normalOpacity'] == 42
    assert 'unknown-setting' not in settings.disk, 'Partial recognized imports keep forward-compatible ignored keys'
    print('OK UX import recognition: empty/unknown/local-only documents rejected; partial portable values still import')


def check_preset_and_copy_discard_timers():
    settings, bridge = environment()
    bridge.doc['profiles']['2'] = copy.deepcopy(bridge.doc['profiles']['1'])
    bridge.doc['profiles']['2']['values']['normalOpacity'] = 65
    bridge._saved_doc = copy.deepcopy(bridge.doc)
    settings.settings['panel-profiles-json']['value'] = settings.disk['panel-profiles-json']['value'] = json.dumps(bridge.doc)
    (opacity,), sources, _ = deferred_widgets(settings, bridge, 'normal-opacity')
    opacity.set_display(11)
    assert opacity.timer is not None and len(sources) == 1
    assert bridge.apply_preset('dock') is True
    assert opacity.timer is None and len(sources) == 0
    assert bridge.doc['profiles']['1']['values']['normalOpacity'] == 80
    opacity.set_display(19)
    assert opacity.timer is not None and len(sources) == 1
    assert bridge.copy_from('2') is True
    assert opacity.timer is None and len(sources) == 0
    assert bridge.doc['profiles']['1']['values']['normalOpacity'] == 65
    print('OK UX preset/copy discard pending timed edits before they can overwrite the target profile')


def check_page_teardown():
    settings, bridge = environment()
    page = Page.__new__(Page)
    page._bridge = bridge
    page._radius_widget = None
    page._radius_refresh_id = 0
    page._radius_request = None
    page._contextual_widgets = {'alignment': object()}
    page._vertical_notice = None
    page._contextual_refresh_id = 0
    page._refresh_contextual_controls = lambda: None
    page._refresh_vertical_notice = lambda: None
    page._refresh_panel_header = lambda: None
    bridge.subscribe(page._refresh_profile_context)
    assert page._refresh_profile_context in bridge.callbacks
    sources = namespace['GLib'].sources = {}
    next_id = [0]
    def idle_add(fn):
        next_id[0] += 1
        sources[next_id[0]] = fn
        return next_id[0]
    def source_remove(sid):
        sources.pop(sid, None)
    sentinel = object()
    orig_idle = getattr(namespace['GLib'], 'idle_add', sentinel)
    orig_remove = getattr(namespace['GLib'], 'source_remove', sentinel)
    namespace['GLib'].idle_add = idle_add
    namespace['GLib'].source_remove = source_remove
    try:
        page._schedule_post_show_visibility_refresh()
        assert page._contextual_refresh_id in sources
        page._on_destroy()
        assert page._contextual_refresh_id == 0 and not sources
        assert page._refresh_profile_context not in bridge.callbacks
        page._on_destroy()
    finally:
        if orig_idle is sentinel:
            delattr(namespace['GLib'], 'idle_add')
        else:
            namespace['GLib'].idle_add = orig_idle
        if orig_remove is sentinel:
            delattr(namespace['GLib'], 'source_remove')
        else:
            namespace['GLib'].source_remove = orig_remove
    print('OK UX page teardown cancels pending contextual idle refresh and unsubscribes bridge')


checks = {'switch': check_switch, 'invalid': check_invalid, 'scalar': check_scalar,
          'import': check_import, 'messages': check_messages, 'operations': check_operations,
          'unrecognized': check_unrecognized, 'export-ui': check_export_ui,
          'pending-edits': check_pending_edits, 'pending-operations': check_pending_operations,
          'pending-close': check_pending_close, 'radius-refresh': check_radius_refresh,
          'atomic-export': check_atomic_export, 'preset-copy-timers': check_preset_and_copy_discard_timers,
          'page-teardown': check_page_teardown}
selected = os.environ.get('AP_UX_FEEDBACK_CASE')
assert selected is None or selected in checks
for name, check in checks.items():
    if selected is None or selected == name: check()
