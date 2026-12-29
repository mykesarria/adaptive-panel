# SPDX-License-Identifier: GPL-3.0-or-later
"""Exercise radius editor bounds/persistence without a GTK display."""
import ast
import json
import math
import tempfile
from pathlib import Path
from types import SimpleNamespace

root = Path(__file__).resolve().parent.parent
tree = ast.parse((root / 'resources/settingsPage.py').read_text())
classes = [n for n in tree.body if isinstance(n, ast.ClassDef) and n.name == 'ApplicationRadiusRange']
page = next(n for n in tree.body if isinstance(n, ast.ClassDef) and n.name == 'ScrollableSettingsPage')
page.name = 'RadiusPage'
page.bases = []
page.body = [n for n in page.body if isinstance(n, ast.FunctionDef) and n.name in
             ('_refresh_radius_limit', '_on_radius_reply', '_read_legacy_radius_limit',
              '_refresh_profile_context', '_stop_radius_refresh')]

class Scale:
    def __init__(self, owner):
        self.owner, self.upper, self.value = owner, 64, 0
    def get_value(self): return self.value
    def get_adjustment(self): return self
    def get_upper(self): return self.upper
    def set_range(self, lower, upper):
        self.upper = upper
        self.set_value(self.value)
    def set_value(self, value):
        value = min(value, self.upper)
        if value != self.value:
            self.value = value
            self.owner.apply_later()

class NativeRange:
    def __init__(self, key, settings, item):
        self.settings, self.timer, self.writes = settings, None, []
        self.max_label = SimpleNamespace(set_text=lambda text: setattr(self, 'label', text))
        self.content_widget = Scale(self)
        self.content_widget.set_value(self.get_value())
    def get_value(self): return self.settings['radius']
    def apply_later(self, *args): self.timer = 1
    def round_value_to_step(self, widget, scroll, value, data=None):
        if value % 1:
            widget.set_value(round(value))
            return True
        return False
    def flush(self):
        if self.timer:
            self.settings['radius'] = self.content_widget.get_value()
            self.writes.append(self.settings['radius'])
            self.timer = None

removed = []
class Cancellable:
    cancelled = False
    def cancel(self): self.cancelled = True

with tempfile.TemporaryDirectory() as directory:
    glib = SimpleNamespace(SOURCE_CONTINUE=True, get_user_runtime_dir=lambda: directory,
                           get_tmp_dir=lambda: directory, source_remove=removed.append,
                           Variant=lambda spec, value: value, Error=type('BusError', (Exception,), {}))
    gio = SimpleNamespace(Cancellable=Cancellable, DBusCallFlags=SimpleNamespace(NO_AUTO_START=1))
    namespace = {'JSONSettingsRange': NativeRange, 'GLib': glib, 'Path': Path,
                 'Gio': gio, 'math': math, 'json': json, 'I18N_DOMAIN': 'adaptive-panel@mykesarria'}
    exec(compile(ast.Module(body=classes + [page], type_ignores=[]), 'radius-editor', 'exec'), namespace)
    settings = {'radius': 64}
    widget = namespace['ApplicationRadiusRange']('radius', settings, {})
    widget.refresh_limit(27)
    assert widget.content_widget.get_value() == 27 and widget.label == '27px'
    widget.flush()
    assert settings['radius'] == 64 and not widget.writes, 'showing a capped value must preserve legacy radius'
    widget.content_widget.set_value(64); widget.flush()
    assert settings['radius'] == 64, 'backend clamp must not overwrite saved values'
    widget.content_widget.set_value(26)
    widget.content_widget.set_value(27)
    widget.flush()
    assert settings['radius'] == 64 and not widget.writes, 'returning to the displayed limit cancels the pending edit'
    widget.content_widget.set_value(26); widget.flush()
    assert settings['radius'] == 26
    widget.content_widget.set_value(27); widget.flush()
    assert settings['radius'] == 27, 'user can select the effective maximum'
    for upper in (22.124, 22.5, 27.2, 27):
        widget.refresh_limit(upper)
        widget.content_widget.set_value(0)
        widget.flush()
        assert widget.round_value_to_step(widget.content_widget, None, upper)
        assert widget.content_widget.get_value() == upper, 'GTK interaction must reach a fractional maximum exactly'
        widget.flush()
        assert settings['radius'] == upper
    widget.content_widget.set_value(0)
    assert widget.round_value_to_step(widget.content_widget, None, 20.3)
    assert widget.content_widget.get_value() == 20, 'Intermediate values keep native one-pixel steps'
    widget.content_widget.set_value(27); widget.flush()
    widget.refresh_limit(40); widget.flush()
    assert settings['radius'] == 27 and widget.content_widget.upper == 40

    path = Path(directory) / 'adaptive-panel@mykesarria-state.json'
    path.write_text(json.dumps({'panels': [{'panelId': 1, 'applicationRadiusLimit': 27},
                                         {'panelId': 2, 'applicationRadiusLimit': 40}]}))
    probe = namespace['RadiusPage']()
    selected = ['1']
    probe._bridge = SimpleNamespace(selected_id=lambda: selected[0])
    probe._radius_widget, probe._radius_refresh_id = widget, 99
    probe._radius_request = probe._radius_panel = None
    probe._refresh_panel_header = lambda: None
    probe._refresh_contextual_controls = lambda: None
    probe._refresh_profile_context(); assert widget.content_widget.upper == 27
    widget.timer = 1
    selected[0] = '2'; probe._refresh_radius_limit()
    assert widget.content_widget.upper == 27, 'polling must not interrupt a pending drag'
    widget.timer = None
    probe._refresh_profile_context(); assert widget.content_widget.upper == 40
    selected[0] = 'missing'; probe._refresh_profile_context()
    assert widget.content_widget.upper == 64, 'a different unavailable panel must not inherit old bounds'
    for bad in (None, -1, 0, 100, 'bad', float('nan')):
        selected[0] = '1'
        path.write_text(json.dumps({'panels': [{'panelId': 1, 'applicationRadiusLimit': bad}]}))
        probe._refresh_radius_limit(); assert widget.content_widget.upper == 64
    path.unlink(); probe._refresh_radius_limit()

    pending = []
    def finish(result):
        if isinstance(result, Exception):
            raise result
        return SimpleNamespace(unpack=lambda: (result,))
    bus = SimpleNamespace(call=lambda *args: pending.append(args), call_finish=finish)
    probe._bridge._monitor_bus = bus
    probe._refresh_radius_limit()
    probe._refresh_radius_limit()
    assert len(pending) == 1 and pending[-1][4] == ('1',)
    selected[0] = '2'
    probe._refresh_profile_context()
    callback, context = pending.pop()[-2:]
    callback(bus, 21.5, context)
    assert widget.content_widget.upper == 64 and pending[-1][4] == ('2',)
    callback, context = pending.pop()[-2:]
    callback(bus, 38.5, context)
    assert widget.content_widget.upper == 38.5
    probe._refresh_radius_limit()
    callback, context = pending.pop()[-2:]
    widget.timer = 1
    callback(bus, 29.5, context)
    assert widget.content_widget.upper == 38.5
    widget.timer = None
    probe._refresh_radius_limit()
    callback, context = pending.pop()[-2:]
    path.write_text(json.dumps({'panels': [{'panelId': 2, 'applicationRadiusLimit': 40}]}))
    callback(bus, glib.Error(), context)
    assert widget.content_widget.upper == 40, 'Older runtime still supplies the radius through its state file'
    probe._refresh_radius_limit()
    callback, context = pending.pop()[-2:]
    widget.timer = 1; probe._stop_radius_refresh()
    assert context[1].cancelled
    callback(bus, 17.5, context)
    assert widget.content_widget.upper == 40, 'A retired request cannot update a destroyed editor'
    assert probe._radius_refresh_id == 0 and widget.timer is None and removed[-2:] == [99, 1]
    probe2 = namespace['RadiusPage']()
    probe2._bridge = SimpleNamespace(selected_id=lambda: '1', _monitor_bus=bus)
    probe2._radius_widget, probe2._radius_refresh_id = widget, 100
    probe2._radius_request = probe2._radius_panel = None
    probe2.get_mapped = lambda: False
    before_calls = len(pending)
    probe2._refresh_radius_limit()
    assert len(pending) == before_calls, 'Unmapped Style tab must skip periodic D-Bus polling'
    probe2.get_mapped = lambda: True
    probe2._refresh_radius_limit()
    assert len(pending) == before_calls + 1
print('OK radius editor: live per-panel maximum, preserved saved values, user edits, fallback and timer cleanup')
