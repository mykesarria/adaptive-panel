# SPDX-License-Identifier: GPL-3.0-or-later
"""Exercise profile-only presets without requiring a GTK display."""
import ast
import copy
import json
import re
import math
from pathlib import Path

root = Path(__file__).resolve().parent.parent
tree = ast.parse((root / 'resources/settingsPage.py').read_text())
tree.body = [node for node in tree.body if
             isinstance(node, ast.ClassDef) and node.name == 'ProfileBridge' or
             isinstance(node, ast.FunctionDef) and node.name in ('_panel_sort_key', '_protect_local_settings', '_protect_settings_writes') or
             isinstance(node, ast.Assign) and any(isinstance(t, ast.Name) and
                 t.id in ('_PROFILE_FIELDS', '_VISUAL_PRESETS') for t in node.targets)]
namespace = {'copy': copy, 'json': json, 'Path': Path, 'math': math, 're': re,
             'os': __import__('os'), 'tempfile': __import__('tempfile')}
exec(compile(tree, 'settingsPage.py', 'exec'), namespace)
schema = json.loads((root / 'resources/settings-schema.json').read_text())
defaults = {field: schema[key]['default'] for key, field in namespace['_PROFILE_FIELDS'].items()}
profile = {'enabled': True, 'lastMonitor': 2, 'lastPosition': 'left', 'values': copy.deepcopy(defaults)}
profile['values']['panelHeight'] = 57
bridge = namespace['ProfileBridge'].__new__(namespace['ProfileBridge'])
bridge.schema = schema
bridge.selected_profile = lambda: profile
bridge._defaults = lambda: copy.deepcopy(defaults)
writes = []
bridge._save = lambda: writes.append(copy.deepcopy(profile))
bridge._load_selected_into_editor = lambda: None
bridge._notify = lambda: None
plain = copy.deepcopy(profile)
profile['values'] = copy.deepcopy(defaults)
assert not bridge.preset_discards_edits('dock'), 'Default values can be replaced without asking'
bridge.apply_preset('dock')
assert not bridge.preset_discards_edits('discreet'), 'Browsing presets must not ask each time'
profile['values']['panelHeight'] = 57
assert not bridge.preset_discards_edits('discreet'), 'Presets keep the thickness, so it is not lost'
profile['values']['cornerRadius'] = 21
assert bridge.preset_discards_edits('discreet') and bridge.preset_discards_edits('dock')
assert not bridge.preset_discards_edits('system'), 'System keeps every value'
bridge.doc = {'profiles': {'1': profile, '2': {'values': copy.deepcopy(profile['values'])}, '3': {'values': copy.deepcopy(defaults)}}}
assert not bridge.copy_discards_edits('2'), 'Copying identical values loses nothing'
assert bridge.copy_discards_edits('3')
profile['values'] = copy.deepcopy(defaults)
assert not bridge.copy_discards_edits('2')
profile.clear()
profile.update(plain)
writes.clear()
assert not bridge.apply_preset('unknown') and not writes
assert bridge.apply_preset('dock') and profile['values']['edgeOffsetEnabled']
assert bridge.apply_preset('discreet') and not profile['values']['edgeOffsetEnabled']
assert profile['values']['panelHeight'] == 57 and profile['lastMonitor'] == 2
assert bridge.apply_preset('colorful')
assert profile['values']['windowIndicatorFocusedColorSource'] == 'icon'
saved = copy.deepcopy(profile['values'])
assert bridge.apply_preset('system') and not profile['enabled']
assert profile['values'] == saved, 'System must preserve the customization for later'
assert len(writes) == 4
print('OK presets: selected profile only, native restoration and preserved identity/height')
bridge.doc = {'version': 2, 'profiles': {'1': copy.deepcopy(profile)}}
bridge.saving_profiles = False
bridge._ensure_profiles = lambda **kwargs: None
saved = copy.deepcopy(bridge.doc)
for raw in (None, {}, [], True, 42, '{invalid json', 'null', '[]', '{}', '{"profiles":[]}', '{"profiles":{"1":{"values":[]}}}',
            '{"version":null,"profiles":{}}', '{"profiles":{"1":{"lastMonitor":Infinity}}}'):
    bridge._on_profiles_changed('panel-profiles-json', raw)
    assert bridge.doc == saved, 'Invalid data must preserve the last good profiles'
    assert bridge.invalid_profiles, 'Invalid values cannot enable profile migration or saving'
assert bridge._parse_document('')['profiles'] == {}
for raw in ('{"profiles":{}}', '{"version":1,"profiles":{}}', '{"version":2,"profiles":{}}'):
    assert bridge._parse_document(raw) == {"version": 2, "profiles": {}}
for legacy in ('none', 'zoom', 'bounce'):
    raw = {'version': 2, 'profiles': {'1': {'values': {'windowIndicatorHoverAnimation': legacy}}}}
    values = bridge._parse_document(json.dumps(raw))['profiles']['1']['values']
    assert values['appIconHoverAnimationEnabled'] is (legacy != 'none')
    assert values['appIconHoverAnimationType'] == 'simple'
    for modern in ('simple', 'ripple', 'plank'):
        raw['profiles']['1']['values'].update(appIconHoverAnimationEnabled=False, appIconHoverAnimationType=modern)
        values = bridge._parse_document(json.dumps(raw))['profiles']['1']['values']
        assert values['appIconHoverAnimationEnabled'] is False
        assert values['appIconHoverAnimationType'] == modern
print('OK historical animation migration: none/zoom/bounce retain enablement; modern choices win')
print('OK profile validation: damaged documents do not reset saved profiles')
for monitor in ('1e999', '-1e999', 'Infinity', 'invalid'):
    parsed = bridge._parse_document(json.dumps({'profiles': {'1': {'lastMonitor': monitor, 'values': {}}}}))
    assert parsed['profiles']['1']['lastMonitor'] is None
print('OK monitor normalization: extreme/nonfinite values do not crash the editor')

# Cinnamon constructs custom pages before its asynchronous D-Bus proxy exists.
class StartupSettings:
    def __init__(self):
        self.values = {key: copy.deepcopy(value['default']) for key, value in schema.items() if 'default' in value}
        self.values['panel-profiles-json'] = json.dumps({'version': 2, 'profiles': {'1': copy.deepcopy(profile)}})
        self.values['selected-panel-id'] = '1'
        self.listeners = {}
        self.notify_callback = self.notify
        self.ready = False
        self.notifications = []
        self.writes = []

    def notify(self, handler, key, value):
        assert self.ready, 'Cannot notify Cinnamon before its D-Bus proxy exists'
        self.notifications.append(key)

    def listen(self, key, callback):
        self.listeners.setdefault(key, []).append(callback)

    def get_value(self, key):
        return self.values[key]

    @property
    def settings(self):
        return {key: {"value": copy.deepcopy(value)} for key, value in self.values.items()}

    def get_settings(self):
        return self.settings

    def set_value(self, key, value):
        self.values[key] = value
        self.writes.append(key)
        if self.notify_callback:
            self.notify_callback(self, key, value)
        for callback in self.listeners.get(key, []):
            callback(key, value)

class StartupCinnamon:
    def connect(self, *args):
        return 1

    def get_strv(self, key):
        return ['1:2:left']

from types import SimpleNamespace
namespace['Gio'] = SimpleNamespace(Settings=SimpleNamespace(new=lambda name: StartupCinnamon()))
settings = StartupSettings()
started = namespace['ProfileBridge'](settings, schema)
assert settings.writes, 'Regression requires stale editor values that need synchronization'
assert not settings.notifications
assert settings.notify_callback == settings.notify, 'Notifier must be restored after construction'
assert settings.get_value('panel-height') == 57
settings.ready = True
settings.set_value('panel-height', 58)
assert started.doc['profiles']['1']['values']['panelHeight'] == 58
assert 'panel-profiles-json' in settings.notifications, 'Edits must still notify the runtime'
print('OK settings startup: no premature D-Bus notifications; subsequent edits synchronize normally')

parsed = bridge._parse_document(json.dumps({'version': 2, 'profiles': {'1': {'enabled': 'false', 'lastMonitor': -1, 'values': {}}}}))
assert parsed['profiles']['1']['enabled'] is False
assert parsed['profiles']['1']['lastMonitor'] is None
try:
    bridge._parse_document(json.dumps({'version': 99, 'profiles': {}}))
except ValueError:
    pass
else:
    raise AssertionError('Future profile version must be preserved instead of rewritten')
print('OK profile bridge: strict enable flag, monitor sentinel and unsupported version')

bridge.schema = schema
for key, field in namespace['_PROFILE_FIELDS'].items():
    spec = schema[key]
    if 'min' in spec:
        for value, expected in ((spec['min'] - 100, spec['min']), (spec['max'] + 100, spec['max']), (None, spec['default'])):
            raw = json.dumps({'profiles': {'1': {'values': {field: value}}}})
            assert bridge._parse_document(raw)['profiles']['1']['values'][field] == expected, key
print('OK all profile numeric limits and null fallbacks match the settings schema')
field = 'appIconHoverAnimationBackgroundEnabled'
key = 'app-icon-hover-animation-background-enabled'
assert defaults[field] is False and schema[key]['default'] is False
for value, expected in ((True, True), (False, False), ('true', False), (1, False), (None, False)):
    doc = {'version': 2, 'profiles': {'1': {'values': {field: value}}, '2': {'values': {}}}}
    parsed = bridge._parse_document(json.dumps(doc))
    assert parsed['profiles']['1']['values'][field] is expected
    assert parsed['profiles']['2']['values'][field] is False
    assert bridge._parse_document(json.dumps(parsed)) == parsed
print('OK hover background animation: off by default, boolean only and independent profile round-trip')


# Native settings menu operations must not make another machine own our journal.
import tempfile
class MenuSettings:
    def __init__(self):
        self.settings = {key: dict(copy.deepcopy(item), value=copy.deepcopy(item['default']))
                         for key, item in schema.items() if 'default' in item}
        self.settings['native-panel-heights-json']['value'] = '{"1":"1:50"}'
        self.settings['panel-profiles-json']['value'] = json.dumps(saved)
        self.events = []
        self.notify_callback = lambda *args: self.events.append('notify')
    def get_settings(self):
        return copy.deepcopy(self.settings)
    def get_value(self, key):
        return self.settings[key]["value"]
    def do_key_update(self, key):
        self.events.append(key)
        assert self.settings['native-panel-heights-json']['value'] == '{"1":"1:50"}'
    def save_settings(self):
        self.events.append('save')
        assert self.settings['native-panel-heights-json']['value'] == '{"1":"1:50"}'

with tempfile.TemporaryDirectory() as folder:
    path = Path(folder) / 'portable.json'
    menu = MenuSettings()
    namespace['_protect_local_settings'](menu, bridge._parse_document)
    original_export = menu.save_to_file
    namespace['_protect_local_settings'](menu, bridge._parse_document)
    assert menu.save_to_file is original_export, 'Five custom pages must install only one boundary'
    before = copy.deepcopy(menu.settings)
    menu.save_to_file(path)
    portable = json.loads(path.read_text())
    assert 'native-panel-heights-json' not in portable and menu.settings == before
    portable['native-panel-heights-json'] = {'value': '{"1":"1:30"}'}
    portable['normal-opacity']['value'] = 77
    path.write_text(json.dumps(portable))
    menu.load_from_file(path)
    assert menu.settings['normal-opacity']['value'] == 77
    assert menu.settings['native-panel-heights-json']['value'] == '{"1":"1:50"}'
    assert menu.events[-1] == 'notify' and menu.events[0] == 'save'
    assert 'native-panel-heights-json' not in menu.events
    for bad in (None, {}, [], '{broken', '{"version":null,"profiles":{"1":{"enabled":true}}}',
                '{"profiles":{"1":{"values":{"normalOpacity":NaN}}}}',
                '{"profiles":{"1":{"values":{"normalOpacity":Infinity}}}}',
                '{"profiles":{"1":{"values":{"normalOpacity":-Infinity}}}}'):
        before = copy.deepcopy(menu.settings)
        events = menu.events[:]
        portable['panel-profiles-json']['value'] = bad
        path.write_text(json.dumps(portable))
        try:
            menu.load_from_file(path)
        except ValueError:
            pass
        else:
            raise AssertionError('Malformed import must fail before any preferences change')
        assert menu.settings == before and menu.events == events
    portable['panel-profiles-json']['value'] = json.dumps(saved)
    for key, bad in (('normal-opacity', None), ('normal-opacity', float('inf')),
                     ('adaptive-enabled', 'false'), ('width-mode', 'unknown')):
        value = portable[key]['value']
        portable[key]['value'] = bad
        before, events = copy.deepcopy(menu.settings), menu.events[:]
        path.write_text(json.dumps(portable))
        try:
            menu.load_from_file(path)
        except ValueError:
            pass
        else:
            raise AssertionError('Invalid widget values must fail before any callbacks or writes')
        assert menu.settings == before and menu.events == events
        portable[key]['value'] = value
    reset_start = len(menu.events)
    menu.reset_to_defaults()
    assert menu.settings['normal-opacity']['value'] == schema['normal-opacity']['default']
    assert menu.settings['native-panel-heights-json']['value'] == '{"1":"1:50"}'
    assert menu.events[reset_start] == 'save' and menu.events[-1] == 'notify'
    visible_menu = MenuSettings()
    errors = []
    namespace['_protect_local_settings'](visible_menu, bridge._parse_document, errors.append)
    before = copy.deepcopy(visible_menu.settings)
    portable['panel-profiles-json']['value'] = None
    path.write_text(json.dumps(portable))
    visible_menu.load_from_file(path)
    assert len(errors) == 1 and isinstance(errors[0], ValueError)
    assert visible_menu.settings == before and not visible_menu.events, 'Frontend reports rejection without changing preferences'
print('OK portable settings: export excludes journal; legacy import/reset preserve local baseline; invalid imports are atomic')

# Portable imports validate all scalar ranges before mutating any setting.
for key, spec in schema.items():
    if 'min' not in spec:
        continue
    for bad in (spec['min'] - 1, spec['max'] + 1):
        menu = MenuSettings()
        namespace['_protect_local_settings'](menu, bridge._parse_document)
        before = copy.deepcopy(menu.settings)
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / 'invalid-range.json'
            path.write_text(json.dumps({key: {'value': bad}}))
            try:
                menu.load_from_file(path)
            except ValueError:
                pass
            else:
                raise AssertionError(f'{key} imported an out-of-range value')
        assert menu.settings == before and not menu.events

class RefusedMenu(MenuSettings):
    def save_settings(self):
        self.events.append('save-attempt')
        raise OSError('Simulated disk full')

for action in ('import', 'reset'):
    menu = RefusedMenu()
    namespace['_protect_local_settings'](menu, bridge._parse_document)
    before = copy.deepcopy(menu.settings)
    try:
        if action == 'reset':
            menu.reset_to_defaults()
        else:
            with tempfile.TemporaryDirectory() as folder:
                path = Path(folder) / 'valid-import.json'
                path.write_text(json.dumps({'normal-opacity': {'value': 42}}))
                menu.load_from_file(path)
    except OSError:
        pass
    else:
        raise AssertionError('A failed bulk commit must be reported')
    assert menu.settings == before
    assert menu.events == ['save-attempt'], 'failed bulk writes cannot fire widget listeners or runtime notifications'

menu = MenuSettings()
menu.settings['selected-panel-id']['value'] = '1'
namespace['_protect_local_settings'](menu, bridge._parse_document)
with tempfile.TemporaryDirectory() as folder:
    path = Path(folder) / 'legacy-import.json'
    path.write_text(json.dumps({'normal-opacity': {'value': 44}}))
    menu.load_from_file(path)
assert json.loads(menu.settings['panel-profiles-json']['value'])['profiles']['1']['values']['normalOpacity'] == 44
assert menu.events[0] == 'save' and menu.events[-1] == 'notify'
print('OK bulk persistence: inclusive limits, atomic failure, callbacks after commit and legacy import into the selected profile')

menu = MenuSettings()
menu.settings['selected-panel-id']['value'] = '1'
opaque = {'version': 2, 'opaqueTop': 'keep', 'profiles': {'1': {'enabled': True,
          'opaqueProfile': 'keep', 'values': {'normalOpacity': 75,
          'widthPixels': 'invalid-but-untouched', 'opaqueValue': 'keep'}}, '2': {}}}
menu.settings['panel-profiles-json']['value'] = json.dumps(opaque, indent=2)
namespace['_protect_local_settings'](menu, bridge._parse_document)
with tempfile.TemporaryDirectory() as folder:
    path = Path(folder) / 'partial-import.json'
    path.write_text(json.dumps({'normal-opacity': {'value': 44}}))
    menu.load_from_file(path)
    expected = copy.deepcopy(opaque)
    expected['profiles']['1']['values']['normalOpacity'] = 44
    assert json.loads(menu.settings['panel-profiles-json']['value']) == expected
    before = menu.settings['panel-profiles-json']['value']
    path.write_text(json.dumps({'window-corners-enabled': {'value': True}}))
    menu.load_from_file(path)
    assert menu.settings['panel-profiles-json']['value'] == before, 'An unrelated global import cannot rewrite profiles'
    path.write_text(json.dumps({'selected-panel-id': {'value': '2'}, 'normal-opacity': {'value': 31}}))
    menu.load_from_file(path)
    expected['profiles']['2']['values'] = {'normalOpacity': 31}
    assert json.loads(menu.settings['panel-profiles-json']['value']) == expected, 'An empty selected profile accepts the imported leaf without unrelated defaults'
    # A modern portable document is already authoritative and must remain literal.
    raw = json.dumps(opaque, indent=3)
    path.write_text(json.dumps({'panel-profiles-json': {'value': raw}}))
    menu.load_from_file(path)
    assert menu.settings['panel-profiles-json']['value'] == raw
    raw = '{"future":1e999,"profiles":{"2":{}}}'
    path.write_text(json.dumps({'panel-profiles-json': {'value': raw}}))
    menu.load_from_file(path)
    assert menu.settings['panel-profiles-json']['value'] == raw, 'Valid portable profile bytes still import verbatim'
    before, events = copy.deepcopy(menu.settings), menu.events[:]
    path.write_text(json.dumps({'normal-opacity': {'value': 47}}))
    try:
        menu.load_from_file(path)
    except ValueError:
        pass
    else:
        raise AssertionError('A legacy merge that cannot preserve an opaque number must be refused')
    assert menu.settings == before and menu.events == events
print('OK partial imports: opaque and untouched leaves survive, globals do not rewrite profiles and explicit modern documents remain literal')

for value in (True, False, 1.1, -1, '', ' ', [], {}, '0x10', '1_0', '1e999'):
    result = bridge._parse_document(json.dumps({'profiles': {'1': {'lastMonitor': value, 'values': {'normalOpacity': value}}}}))
    assert result['profiles']['1']['lastMonitor'] is None, repr(value)
    expected = 1.1 if value == 1.1 else 0 if type(value) is int and value == -1 else defaults['normalOpacity']
    assert result['profiles']['1']['values']['normalOpacity'] == expected, repr(value)
for value in (2, 2.0, '2', ' +2e0 '):
    result = bridge._parse_document(json.dumps({'profiles': {'1': {'lastMonitor': value, 'values': {'normalOpacity': value}}}}))
    assert result['profiles']['1']['lastMonitor'] == 2
    assert result['profiles']['1']['values']['normalOpacity'] == 2
for value in (True, [], {}, 'invalid'):
    values = {'windowIndicatorHoverAnimation': value, 'windowIndicatorStyle': 'dashes', 'windowIndicatorOpenStyle': value}
    parsed = bridge._parse_document(json.dumps({'profiles': {'1': {'values': values}}}))
    assert parsed['profiles']['1']['values']['appIconHoverAnimationEnabled'] is False
    assert parsed['profiles']['1']['values']['windowIndicatorOpenStyle'] == 'dashes'
print('OK Python/runtime parity: strict scalar grammar, integer monitor identity and recognized legacy animation enums')

for modern in ('invalid', None, 1, [], {}):
    parsed = bridge._parse_document(json.dumps({'profiles': {'1': {'values': {'appIconHoverAnimationEnabled': modern, 'windowIndicatorHoverAnimation': 'zoom'}}}}))
    assert parsed['profiles']['1']['values']['appIconHoverAnimationEnabled'] is True
print('OK animation migration parity: invalid modern flags retain the recognized historical fallback')
