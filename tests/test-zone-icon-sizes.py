# SPDX-License-Identifier: GPL-3.0-or-later
"""Native per-zone icon size editor: JSON round-trips and two-way GTK sync without a display."""
import ast
import json
import math
from pathlib import Path
from types import SimpleNamespace

root = Path(__file__).resolve().parent.parent
tree = ast.parse((root / 'resources/settingsPage.py').read_text())
wanted_functions = {'_zone_icon_value', '_zone_icon_document', '_zone_icon_matches', 'zone_icon_sizes',
                    'with_zone_icon_size', 'native_panel_thickness', 'standard_icon_size'}
wanted_constants = {'ZONE_ICON_SIZES_KEY', 'ZONE_ICON_ZONES', 'ZONE_ICON_AUTO', 'ZONE_ICON_PANEL',
                    'ZONE_ICON_MIN', 'ZONE_ICON_MAX'}
body = []
for node in tree.body:
    if isinstance(node, ast.FunctionDef) and node.name in wanted_functions:
        body.append(node)
    elif isinstance(node, ast.ClassDef) and node.name == 'NativeZoneIconSizeEditor':
        body.append(node)
    elif isinstance(node, ast.Assign) and any(isinstance(t, ast.Name) and t.id in wanted_constants for t in node.targets):
        body.append(node)
assert len([n for n in body if isinstance(n, ast.FunctionDef)]) == len(wanted_functions)


# ---- minimal GTK/GLib doubles -------------------------------------------------
class Widget:
    def __init__(self, *args, **kwargs):
        self.sensitive, self.text, self.children = True, '', []
    def __getattr__(self, name):
        if name.startswith('set_') or name.startswith('pack_') or name == 'add_class':
            return lambda *a, **k: None
        raise AttributeError(name)
    def get_style_context(self): return self
    def set_sensitive(self, value): self.sensitive = value
    def set_text(self, text): self.text = text


class Combo(Widget):
    def __init__(self):
        super().__init__()
        self.ids, self.active, self.handlers = [], None, []
    def append(self, ident, label): self.ids.append(ident)
    def connect(self, signal, handler, *data): self.handlers.append((handler, data))
    def get_active_id(self): return self.active
    def set_active_id(self, ident):
        assert ident in self.ids
        if ident != self.active:
            self.active = ident
            for handler, data in self.handlers:
                handler(self, *data)
    def choose(self, ident): self.set_active_id(ident)


class Spin(Widget):
    def __init__(self, lower, upper):
        super().__init__()
        self.lower, self.upper, self.value, self.handlers = lower, upper, lower, []
    @classmethod
    def new_with_range(cls, lower, upper, step): return cls(lower, upper)
    def connect(self, signal, handler, *data): self.handlers.append((handler, data))
    def set_range(self, lower, upper):
        self.lower, self.upper = lower, upper
        self.set_value(self.value)
    def get_value(self): return self.value
    def set_value(self, value):
        value = max(self.lower, min(self.upper, value))
        if value != self.value:
            self.value = value
            for handler, data in self.handlers:
                handler(self, *data)


gtk = SimpleNamespace(Label=Widget, Box=Widget, ComboBoxText=Combo, SpinButton=Spin,
                      Orientation=SimpleNamespace(HORIZONTAL=0), Align=SimpleNamespace(CENTER=0))
timers = {}
glib = SimpleNamespace(timeout_add=lambda delay, callback: timers.setdefault(len(timers) + 1, callback) and len(timers),
                       source_remove=lambda ident: timers.pop(ident, None))


class Cinnamon:
    def __init__(self, sizes, heights, enabled):
        self.values = {'panel-zone-icon-sizes': sizes, 'panels-height': heights, 'panels-enabled': enabled}
        self.handlers, self.writes, self.fail = {}, [], False
    def get_string(self, key): return self.values[key]
    def get_strv(self, key): return list(self.values[key])
    def set_string(self, key, value):
        if self.fail:
            return False
        self.writes.append(value)
        self.external(key, value)
        return True
    def external(self, key, value):
        self.values[key] = value
        for ident, (signal, handler) in list(self.handlers.items()):
            if signal == 'changed::' + key:
                handler(self, key)
    def connect(self, signal, handler):
        ident = len(self.handlers) + 1
        self.handlers[ident] = (signal, handler)
        return ident
    def disconnect(self, ident): self.handlers.pop(ident)


class Bridge:
    def __init__(self, selected):
        self.selected, self.callbacks = selected, []
    def selected_id(self): return self.selected
    def subscribe(self, callback):
        self.callbacks.append(callback)
        callback()
    def unsubscribe(self, callback): self.callbacks.remove(callback)
    def select(self, panel_id):
        self.selected = panel_id
        for callback in list(self.callbacks):
            callback()


namespace = {'json': json, 'math': math, 'Gtk': gtk, 'GLib': glib, '_': lambda text: text}
exec(compile(ast.Module(body=body, type_ignores=[]), 'zone-icon-sizes', 'exec'), namespace)
sizes = namespace['zone_icon_sizes']
with_size = namespace['with_zone_icon_size']
thickness = namespace['native_panel_thickness']
standard = namespace['standard_icon_size']
Editor = namespace['NativeZoneIconSizeEditor']

# ---- pure helpers -------------------------------------------------------------
native = '[{"panelId":1,"left":0,"center":-1,"right":24,"extra":"kept"},{"panelId":2,"left":32,"center":0,"right":0}]'
assert sizes(native, '1') == {'left': 0, 'center': -1, 'right': 24}
assert sizes(native, 2) == {'left': 32, 'center': 0, 'right': 0}
assert sizes(native, '3') == {'left': None, 'center': None, 'right': None}, 'missing panels use Cinnamon defaults'
assert sizes('', '1') == {'left': None, 'center': None, 'right': None}
assert sizes('[{"panelId":1,"left":true,"center":"x","right":-7}]', '1') == {'left': None, 'center': None, 'right': None}
for invalid in ('{"panelId":1}', 'not json'):
    try:
        sizes(invalid, '1')
    except ValueError:
        pass
    else:
        raise AssertionError(f'{invalid!r} must not be edited')

updated = json.loads(with_size(native, '1', 'center', 64))
assert updated[0] == {'panelId': 1, 'left': 0, 'center': 64, 'right': 24, 'extra': 'kept'}, 'only the edited zone changes'
assert updated[1] == {'panelId': 2, 'left': 32, 'center': 0, 'right': 0}, 'other panels are untouched'
assert json.loads(with_size(native, '1', 'left', 500))[0]['left'] == 128
assert json.loads(with_size(native, '1', 'left', 3))[0]['left'] == 16
assert json.loads(with_size(native, '1', 'left', -1))[0]['left'] == -1
assert json.loads(with_size(native, '3', 'right', 72))[-1] == {'panelId': 3, 'left': 0, 'center': 0, 'right': 72}
try:
    with_size(native, '1', 'middle', 32)
except ValueError:
    pass
else:
    raise AssertionError('unknown zones must be rejected')

assert thickness(['1:47', '2:96'], '2') == 96 and thickness(['1:47'], '9') is None and thickness(['1:bad'], '1') is None
assert [standard(v) for v in (20, 22, 30, 40, 47, 48, 96)] == [16, 22, 24, 32, 32, 48, 48]

# ---- editor two-way sync ------------------------------------------------------
cinnamon = Cinnamon(native, ['1:96', '2:40'], ['1:0:bottom', '2:0:left'])
bridge = Bridge('1')
errors = []
editor = Editor(bridge, errors.append, cinnamon)
labels = {zone: editor._zones[zone][0].text for zone in ('left', 'center', 'right')}
assert labels == {'left': 'Left zone', 'center': 'Center zone', 'right': 'Right zone'}
left_mode, left_spin = editor._zones['left'][1], editor._zones['left'][2]
center_mode, center_spin = editor._zones['center'][1], editor._zones['center'][2]
right_mode, right_spin = editor._zones['right'][1], editor._zones['right'][2]
assert (left_mode.active, left_spin.value, left_spin.sensitive) == ('auto', 48, False), 'automatic shows the native fallback size'
assert (center_mode.active, center_spin.value) == ('panel', 96), 'panel mode shows the native thickness'
assert (right_mode.active, right_spin.value, right_spin.sensitive) == ('custom', 24, True)
assert right_spin.upper == 96, 'custom sizes can reach the thickness Adaptive Panel applied natively'
assert not cinnamon.writes and not timers, 'loading the editor never writes the native key'

right_spin.set_value(64)
assert not cinnamon.writes and len(timers) == 1, 'spin edits are debounced'
right_spin.set_value(72)
assert len(timers) == 1, 'a newer edit replaces the pending timer'
next(iter(timers.values()))()
timers.clear()
assert len(cinnamon.writes) == 1 and json.loads(cinnamon.writes[0])[0]['right'] == 72
assert json.loads(cinnamon.writes[0])[0]['extra'] == 'kept'

left_mode.choose('custom')
assert left_spin.sensitive and json.loads(cinnamon.writes[-1])[0]['left'] == 48, 'switching to custom keeps the visible size'
center_mode.choose('auto')
assert json.loads(cinnamon.writes[-1])[0]['center'] == 0 and not center_spin.sensitive

writes = len(cinnamon.writes)
cinnamon.external('panel-zone-icon-sizes', '[{"panelId":1,"left":22,"center":-1,"right":0},{"panelId":2,"left":32,"center":0,"right":0}]')
assert (left_mode.active, left_spin.value) == ('custom', 22), 'Cinnamon Panel settings changes appear in the editor'
assert center_mode.active == 'panel' and right_mode.active == 'auto'
assert len(cinnamon.writes) == writes, 'reflecting an external change must not write it back'

cinnamon.external('panels-height', ['1:40', '2:40'])
assert center_spin.value == 40 and right_spin.value == 32 and left_spin.upper == 40, 'thickness changes update limits'

bridge.select('2')
assert editor._zones['left'][0].text == 'Top zone' and editor._zones['right'][0].text == 'Bottom zone'
assert (left_mode.active, left_spin.value) == ('custom', 32)

# A pending edit is written to the panel it belongs to, even if the selection changes.
left_spin.set_value(36)
bridge.select('1')
assert any(json.loads(w)[1]['left'] == 36 for w in cinnamon.writes) or timers
for callback in list(timers.values()):
    callback()
timers.clear()
document = json.loads(cinnamon.values['panel-zone-icon-sizes'])
assert document[1]['left'] == 36 and document[0]['left'] == 22, 'pending edit belongs to panel 2 only'

# Invalid native data is shown as unavailable and never overwritten.
writes = len(cinnamon.writes)
cinnamon.external('panel-zone-icon-sizes', '{"broken":true}')
assert not left_mode.sensitive and 'could not be read' in editor.hint.text
assert len(cinnamon.writes) == writes

# Failed writes are reported and the editor reloads the native value.
cinnamon.external('panel-zone-icon-sizes', native)
cinnamon.fail = True
right_mode.choose('auto')
assert errors and right_mode.active == 'custom', 'a failed write restores the native state'
cinnamon.fail = False

editor.destroy()
assert not cinnamon.handlers and not bridge.callbacks, 'destroy releases native signals and the bridge'
editor.destroy()

print('OK zone icon sizes: native JSON preserved, debounced writes, two-way sync, thickness limits, failure recovery')
