# SPDX-License-Identifier: GPL-3.0-or-later
"""Exercise header selection and reset defaults without opening GTK windows."""
import ast
import html
import os
from pathlib import Path
from types import SimpleNamespace

root = Path(__file__).resolve().parent.parent
source = Path(os.environ.get('AP_UX_EDITOR_SOURCE', root / 'resources/settingsPage.py'))
tree = ast.parse(source.read_text())
page = next(node for node in tree.body if isinstance(node, ast.ClassDef) and node.name == 'ScrollableSettingsPage')
page.bases = []
page.body = [node for node in page.body if isinstance(node, ast.FunctionDef) and node.name in ('_refresh_panel_header', '_confirm_replacement', '_on_preset_clicked', '_on_copy_clicked', '_build_sections')]


class Widget:
    def __init__(self):
        self.active, self.sensitive, self.entries = None, True, []
    def remove_all(self):
        self.entries, self.active = [], None
    def append(self, key, label):
        self.entries.append((key, label))
    def get_active_id(self):
        return self.active
    def set_active_id(self, key):
        if key in [entry[0] for entry in self.entries]:
            self.active = key
            return True
        return False
    def set_active(self, value):
        self.active = value if isinstance(value, bool) else self.entries[value][0]
    def set_sensitive(self, value):
        self.sensitive = value
    def set_markup(self, value):
        self.markup = value
    def set_text(self, value):
        self.text = value


dialogs = []
class Dialog:
    response = -6
    def __init__(self, **kwargs):
        self.default_response, self.destroyed = None, False
        dialogs.append(self)
    def format_secondary_text(self, text): pass
    def add_button(self, text, response): pass
    def get_widget_for_response(self, response): return None
    def set_default_response(self, response): self.default_response = response
    def run(self):
        assert self.default_response == -6, 'Enter must default to Cancel rather than resetting preferences'
        return self.response
    def destroy(self): self.destroyed = True


gtk = SimpleNamespace(MessageDialog=Dialog, Window=type('Window', (), {}),
                      MessageType=SimpleNamespace(WARNING=1), ButtonsType=SimpleNamespace(CANCEL=1),
                      ResponseType=SimpleNamespace(OK=-5, CANCEL=-6))
namespace = {'html': html, 'Gtk': gtk, '_': lambda value: value}
exec(compile(ast.Module(body=[page], type_ignores=[]), str(source), 'exec'), namespace)
editor = namespace['ScrollableSettingsPage']()
selected, entries = ['1'], [('1', 'Panel one', True), ('2', 'Panel two', True), ('3', 'Saved panel', False)]
editor._bridge = SimpleNamespace(invalid_profiles=False, write_error=False, selected_id=lambda: selected[0], entries=lambda: entries,
    selected_profile=lambda: {'enabled': True}, selected_descriptor=lambda: ('Panel <one>', 'Active', True))
for key in ('_panel_combo', '_enabled_switch', '_selected_title', '_selected_subtitle',
            '_reset_panel_button', '_reset_all_button', '_copy_combo', '_copy_button'):
    setattr(editor, key, Widget())
editor._refresh_vertical_notice = lambda profile: None
editor.get_toplevel = lambda: None
editor._profile_sections, editor._preset_box = [], None

if os.environ.get('AP_UX_HEADER_CASE') != 'reset':
    editor._refresh_panel_header()
    editor._copy_combo.set_active_id('3')
    editor._refresh_panel_header()
    assert editor._copy_combo.get_active_id() == '3', 'An unrelated profile edit must preserve the chosen copy source'
    selected[0] = '3'
    editor._refresh_panel_header()
    assert editor._copy_combo.get_active_id() == '1', 'The destination cannot also be its copy source'
    entries[:] = [('3', 'Only panel', True)]
    editor._refresh_panel_header()
    assert editor._copy_combo.get_active_id() is None
    assert not editor._copy_combo.sensitive and not editor._copy_button.sensitive
    assert not editor._updating_header
    print('OK UX header: copy source survives refresh; ineligible choices fall back safely')

if not os.environ.get('AP_UX_HEADER_CASE') or os.environ.get('AP_UX_HEADER_CASE') == 'readonly':
    sections = {}
    def add_section(title):
        sections[title] = Widget()
        return sections[title]
    editor._content = SimpleNamespace(add_section=add_section)
    editor._profile_aware = True
    editor._page_info = {'sections': ['profile-section', 'panel-menu-section']}
    editor._layout = {'profile-section': {'title': 'Profile'}, 'panel-menu-section': {'title': 'Global'}}
    editor._build_sections()
    assert editor._profile_sections == [sections['Profile']], 'The actual section builder must exclude global controls'
    entries[:] = [('1', 'Panel one', True), ('2', 'Panel two', True)]
    selected[0] = '1'
    editor._preset_box = Widget()
    controls = [editor._panel_combo, editor._enabled_switch, editor._copy_combo, editor._copy_button,
                editor._reset_panel_button, editor._reset_all_button, editor._preset_box, sections['Profile']]
    for error_flag in ('invalid_profiles', 'write_error'):
        setattr(editor._bridge, error_flag, True)
        editor._refresh_panel_header()
        assert all(not control.sensitive for control in controls), error_flag + ' must block profile editing'
        assert sections['Global'].sensitive, 'An invalid panel profile must leave global controls available'
        setattr(editor._bridge, error_flag, False)
        editor._refresh_panel_header()
        assert all(control.sensitive for control in controls), 'A healthy profile must remain editable'
    print('OK UX readonly: invalid/write-error profiles block controls and sections while global settings stay available')

if os.environ.get('AP_UX_HEADER_CASE') != 'copy':
    assert not editor._confirm_replacement('Reset?', 'Keep current values unless confirmed', 'Reset')
    Dialog.response = -5
    assert editor._confirm_replacement('Reset?', 'Explicit confirmation still works', 'Reset')
    assert all(dialog.destroyed for dialog in dialogs)
    actions = []
    editor._run_profile_action = lambda action, *args: actions.append((action, *args))
    editor._preset_combo = SimpleNamespace(get_active_id=lambda: 'dock')
    editor._copy_combo = SimpleNamespace(get_active_id=lambda: '2')
    custom = [True]
    editor._bridge.apply_preset, editor._bridge.copy_from = 'preset', 'copy'
    editor._bridge.preset_discards_edits = lambda name: custom[0] and name == 'dock'
    editor._bridge.copy_discards_edits = lambda source: custom[0] and source == '2'
    Dialog.response = -6
    editor._on_preset_clicked(None)
    editor._on_copy_clicked(None)
    assert not actions, 'Cancel must keep the values the user edited'
    Dialog.response = -5
    editor._on_preset_clicked(None)
    editor._on_copy_clicked(None)
    assert actions == [('preset', 'dock'), ('copy', '2')]
    custom[0], shown = False, len(dialogs)
    editor._on_preset_clicked(None)
    editor._on_copy_clicked(None)
    assert len(actions) == 4 and len(dialogs) == shown, 'Nothing to lose means no question'
    print('OK UX preset/copy: edited values are replaced only after confirmation')
    print('OK UX reset: Cancel is the default response and explicit Reset remains available')
