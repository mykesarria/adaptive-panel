# SPDX-License-Identifier: GPL-3.0-or-later
"""Panel editor discovery follows Cinnamon's public monitor mapping."""
import ast
import copy
import json
import math
import os
import re
from pathlib import Path
from types import SimpleNamespace

root = Path(__file__).resolve().parent.parent
source = Path(os.environ.get('AP_SETTINGS_SOURCE', root / 'resources/settingsPage.py'))
tree = ast.parse(source.read_text())
tree.body = [node for node in tree.body if
             isinstance(node, ast.ClassDef) and node.name == 'ProfileBridge' or
             isinstance(node, ast.FunctionDef) and node.name in ('_panel_sort_key', '_protect_settings_writes', '_bridge_for') or
             isinstance(node, ast.Assign) and any(isinstance(target, ast.Name) and target.id in ('_PROFILE_FIELDS', '_BRIDGES') for target in node.targets)]
schema = json.loads((root / 'resources/settings-schema.json').read_text())


class Cinnamon:
    def __init__(self, entries):
        self.entries = entries
        self.callback = None
        self.connections = 0

    def get_strv(self, key):
        assert key == 'panels-enabled'
        return self.entries

    def connect(self, name, callback):
        self.connections += 1
        self.callback = callback
        return 1


class Bus:
    def __init__(self, monitors):
        self.monitors = monitors
        self.callback = None
        self.requests = []
        self.subscriptions = 0

    def call_sync(self, *args):
        self.requests.append(args)
        assert args[0:4] == ('org.Cinnamon', '/org/Cinnamon', 'org.Cinnamon', 'GetMonitors')
        assert 0 < args[-2] <= 500, 'The editor must not block indefinitely on Cinnamon'
        if self.monitors is None:
            raise OSError('Cinnamon unavailable')
        return SimpleNamespace(unpack=lambda: (self.monitors,))

    def signal_subscribe(self, *args):
        assert args[0:4] == ('org.cinnamon.Muffin.DisplayConfig', 'org.cinnamon.Muffin.DisplayConfig', 'MonitorsChanged', '/org/cinnamon/Muffin/DisplayConfig')
        self.subscriptions += 1
        self.callback = args[-1]
        return 1


class Settings:
    def __init__(self, document='', selected=''):
        self.values = {key: copy.deepcopy(spec['default']) for key, spec in schema.items() if 'default' in spec}
        self.values.update({'panel-profiles-json': document, 'selected-panel-id': selected, 'normal-opacity': 37})
        self.listeners = {}
        self.notify_callback = None

    def get_value(self, key):
        return self.values[key]

    def set_value(self, key, value):
        if self.values[key] != value:
            self.values[key] = value
            for callback in self.listeners.get(key, []):
                callback(key, value)

    def get_settings(self):
        return {key: {'value': value} for key, value in self.values.items()}

    @property
    def settings(self):
        return self.get_settings()

    def listen(self, key, callback):
        self.listeners.setdefault(key, []).append(callback)


def environment(entries, monitors, document='', selected=''):
    cinnamon, bus = Cinnamon(entries), Bus(monitors)
    gio = SimpleNamespace(Settings=SimpleNamespace(new=lambda name: cinnamon),
                          BusType=SimpleNamespace(SESSION=0),
                          DBusCallFlags=SimpleNamespace(NONE=0), DBusSignalFlags=SimpleNamespace(NONE=0),
                          bus_get_sync=lambda *args: bus)
    ns = {'copy': copy, 'json': json, 'math': math, 're': re, 'Gio': gio, '_': lambda text: text}
    exec(compile(tree, str(source), 'exec'), ns)
    settings = Settings(document, selected)
    bridge = ns['_bridge_for'](settings, schema)
    for _ in range(5):
        assert ns['_bridge_for'](settings, schema) is bridge
    assert cinnamon.connections == 1 and bus.subscriptions == 1, 'Custom pages share one monitor/settings subscription'
    return bridge, settings, cinnamon, bus


# Xinerama order can differ from Cinnamon's logical order after primary changes.
bridge, settings, cinnamon, bus = environment(['1:0:bottom', '2:1:left'], [1, 0])
assert bridge.doc['profiles']['1']['lastMonitor'] == 1
assert bridge.doc['profiles']['2']['lastMonitor'] == 0
labels = {key: label for key, label, present in bridge.entries()}
assert 'Monitor 2' in labels['1'] and 'Monitor 1' in labels['2']
assert bus.requests
requests_before = len(bus.requests)
for _ in range(4):
    bridge.entries()
assert len(bus.requests) == requests_before, 'Monitor indices must stay cached until topology or monitor config changes'
print('OK editor monitor mapping: public Xinerama-to-logical order drives new metadata and labels')

# A configured panel whose monitor is absent is not the legacy migration target.
bridge, settings, cinnamon, bus = environment(['1:7:bottom', '2:0:left'], [0])
assert bridge.doc['profiles']['1']['enabled'] is False
assert bridge.doc['profiles']['1']['lastMonitor'] is None
assert bridge.doc['profiles']['2']['enabled'] is True
assert bridge.doc['profiles']['2']['values']['normalOpacity'] == 37
assert settings.get_value('selected-panel-id') == '2'
entries = {key: (label, present) for key, label, present in bridge.entries()}
assert entries['1'][1] is False and 'not found' in entries['1'][0]
assert entries['2'][1] is True
print('OK missing monitors: saved configuration stays listed but first live panel receives legacy migration/selection')

# Hotplug/primary changes update presence and labels, never activation/style.
original = {'version': 2, 'profiles': {'1': {'enabled': True, 'lastMonitor': 0, 'lastPosition': 'bottom', 'values': {'normalOpacity': 19}}}}
bridge, settings, cinnamon, bus = environment(['1:1:bottom'], [0, 1], json.dumps(original), '1')
before = copy.deepcopy(bridge.doc['profiles']['1'])
assert 'Monitor 2' in bridge.entries()[0][1], 'Use current canonical placement, not stale saved metadata'
bus.monitors = [0]
assert bus.callback is not None, 'Monitor changes can occur without a panels-enabled edit'
bus.callback()
assert bridge.entries()[0][2] is False
assert bridge.doc['profiles']['1'] == before, 'An unavailable panel keeps its activation, values and runtime-owned monitor metadata'
bus.monitors = [1, 0]
bus.callback()
assert bridge.entries()[0][2] is True and 'Monitor 1' in bridge.entries()[0][1]
assert bridge.doc['profiles']['1'] == before
print('OK hotplug/primary changes: public signal refreshes labels/presence while preserving saved profile identity and values')

# No native service means the editor remains usable with configured panel labels.
bridge, settings, cinnamon, bus = environment(['1:2:left'], None)
assert bridge.entries()[0][0] == '1' and bridge.entries()[0][2] is True
assert bridge.doc['profiles']['1']['lastMonitor'] is None, 'Unknown conversion cannot become persistent logical metadata'
assert bridge.doc['profiles']['1']['enabled'] is True
print('OK unavailable Cinnamon: bounded calls fall back without inventing persistent logical metadata')
