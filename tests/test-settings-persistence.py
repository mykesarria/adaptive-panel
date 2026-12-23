# SPDX-License-Identifier: GPL-3.0-or-later
"""Exercise the editor's persistence boundary with real Gio atomic writes."""
import ast
import copy
import json
import re
import resource
import tempfile
from pathlib import Path
from types import SimpleNamespace

try:
    from gi.repository import Gio
except ImportError:
    # CI has no PyGObject; exercise the same replacement contract without adding a dependency.
    class File:
        def __init__(self, filepath):
            self.filepath = Path(filepath)

        def load_contents(self, cancellable):
            contents = self.filepath.read_bytes()
            return True, contents, str(hash(contents))

        def replace(self, etag, backup, flags, cancellable):
            assert not backup
            if etag is not None and etag != self.load_contents(None)[2]:
                raise OSError('File revision changed')
            return Stream(self.filepath)

    class Stream:
        def __init__(self, filepath):
            self.filepath, self.temporary = filepath, filepath.with_suffix('.tmp')

        def write_all(self, contents, cancellable):
            assert isinstance(contents, bytes)
            self.temporary.write_bytes(contents)
            return True, len(contents)

        def close(self, cancellable):
            if cancellable and cancellable.cancelled:
                self.temporary.unlink()
                raise OSError('Operation was cancelled')
            self.temporary.replace(self.filepath)
            return True

    class Cancellable:
        cancelled = False

        def cancel(self):
            self.cancelled = True

    Gio = SimpleNamespace(File=SimpleNamespace(new_for_path=File), FileCreateFlags=SimpleNamespace(NONE=0), Cancellable=Cancellable)

root = Path(__file__).resolve().parent.parent
tree = ast.parse((root / 'resources/settingsPage.py').read_text())
tree.body = [node for node in tree.body if
             isinstance(node, ast.ClassDef) and node.name == 'ProfileBridge' or
             isinstance(node, ast.FunctionDef) and node.name == '_protect_settings_writes' or
             isinstance(node, ast.Assign) and any(isinstance(t, ast.Name) and
                 t.id == '_PROFILE_FIELDS' for t in node.targets)]
namespace = {'copy': copy, 'json': json, 'Gio': Gio, 'math': __import__('math'), 're': re}
exec(compile(tree, 'settingsPage.py', 'exec'), namespace)
schema = json.loads((root / 'resources/settings-schema.json').read_text())


class Settings:
    def __init__(self, filepath):
        self.filepath = filepath
        self.file_obj = Gio.File.new_for_path(str(filepath))
        self.settings = self.get_settings()
        self.paused = False

    def get_settings(self):
        return json.loads(self.filepath.read_text())

    def pause_monitor(self):
        assert not self.paused
        self.paused = True

    def resume_monitor(self):
        assert self.paused
        self.paused = False

    def get_value(self, key):
        return self.settings[key]['value']

    def set_value(self, key, value):
        if self.get_value(key) != value:
            self.settings[key]['value'] = value
            self.save_settings()


with tempfile.TemporaryDirectory() as folder:
    filepath = Path(folder) / 'selected-panel.json'
    document = {'version': 2, 'profiles': {
        '1': {'enabled': True, 'values': {'normalOpacity': 75}},
        '2': {'enabled': True, 'values': {'normalOpacity': 90}},
    }}
    original = {'panel-profiles-json': {'value': json.dumps(document)}, 'selected-panel-id': {'value': '1'},
                'normal-opacity': {'value': 75}, 'label': {'value': 'before'}}
    current = copy.deepcopy(original)
    current['selected-panel-id']['value'] = '2'
    current['normal-opacity']['value'] = 90
    for commit_global_first in (False, True):
        filepath.write_text(json.dumps(original))
        settings = Settings(filepath)
        bridge = namespace['ProfileBridge'].__new__(namespace['ProfileBridge'])
        bridge.settings, bridge.schema = settings, schema
        bridge.doc = bridge._parse_document(settings.get_value('panel-profiles-json'))
        bridge._saved_doc = copy.deepcopy(bridge.doc)
        bridge.loading_editor = bridge.saving_profiles = bridge.invalid_profiles = False
        bridge.callbacks = []
        bridge._editor_panel_id = '1'
        settings._adaptive_panel_bridge = bridge
        skips = []
        settings._adaptive_panel_report_error = skips.append

        def native_set_value(key, value):
            # Cinnamon updates bindings and listeners after write-through.
            Settings.set_value(settings, key, value)
            if key == 'normal-opacity':
                bridge._on_editor_changed(key, value)

        settings.set_value = native_set_value
        namespace['_protect_settings_writes'](settings)
        filepath.write_text(json.dumps(current))
        if commit_global_first:
            settings.set_value('label', 'after')
            assert settings.get_value('selected-panel-id') == '2'
        before = filepath.read_bytes()
        settings.set_value('normal-opacity', 42)
        assert len(skips) == 1 and filepath.read_bytes() == before
        assert bridge.doc['profiles']['1']['values']['normalOpacity'] == 75
        assert bridge.doc['profiles']['2']['values']['normalOpacity'] == 90
print('OK concurrent selection: stale edit cannot write to another panel, even after a global write')


with tempfile.TemporaryDirectory() as folder:
    filepath = Path(folder) / 'settings.json'
    document = {'version': 2, 'profiles': {'1': {'enabled': True, 'values': {'normalOpacity': 75}}}}
    values = {'panel-profiles-json': {'value': json.dumps(document)},
              'native-panel-heights-json': {'value': '{}'},
              'label': {'value': 'Configuração'}}
    filepath.write_text(json.dumps(values))
    settings = Settings(filepath)
    namespace['_protect_settings_writes'](settings)
    first = settings.save_settings
    namespace['_protect_settings_writes'](settings)
    assert settings.save_settings is first, 'All pages share a single persistence boundary'

    # A runtime baseline written before the delayed editor monitor must survive an edit.
    values['native-panel-heights-json']['value'] = '{"1":"1:47"}'
    filepath.write_text(json.dumps(values))
    with filepath.open() as previous:
        settings.set_value('label', 'Ícones')
        assert json.load(previous) == values, 'The previous complete file remains readable'
    persisted = settings.get_settings()
    assert persisted['label']['value'] == 'Ícones'
    assert persisted['native-panel-heights-json']['value'] == '{"1":"1:47"}'
    assert not settings.paused

    bridge = namespace['ProfileBridge'].__new__(namespace['ProfileBridge'])
    bridge.settings, bridge.schema = settings, schema
    bridge.doc, bridge.invalid_profiles, bridge.saving_profiles = bridge._parse_document(json.dumps(document)), False, False
    bridge.doc['profiles']['1']['values']['normalOpacity'] = 12
    file_obj = settings.file_obj

    class RefusedWrite:
        def load_contents(self, cancellable):
            return file_obj.load_contents(cancellable)
        def replace(self, *args):
            raise OSError('Simulated disk full')

    settings.file_obj = RefusedWrite()
    try:
        bridge._save()
    except OSError:
        pass
    else:
        raise AssertionError('A refused write must be reported')
    assert settings.get_settings() == persisted, 'Failure preserves the complete file'
    assert settings.settings == persisted, 'Failed writes roll back the editor cache'
    assert bridge.doc['profiles']['1']['values']['normalOpacity'] == 75
    assert not settings.paused and not bridge.saving_profiles

    settings.file_obj = file_obj
    bridge.doc['profiles']['1']['values']['normalOpacity'] = 12
    bridge._save()
    assert json.loads(settings.get_value('panel-profiles-json'))['profiles']['1']['values']['normalOpacity'] == 12
    assert settings.get_settings()['native-panel-heights-json']['value'] == '{"1":"1:47"}'

print('OK settings persistence: atomic Gio writes, fresh native journal, failed-write rollback and retry')

with tempfile.TemporaryDirectory() as folder:
    filepath = Path(folder) / 'concurrent-settings.json'
    original = {'panel-profiles-json': {'value': json.dumps({'version': 2, 'profiles': {'1': {'enabled': True, 'values': {'normalOpacity': 75, 'edgeMargin': 8}}}})},
                'native-panel-heights-json': {'value': '{}'},
                'label': {'value': 'original'}, 'other-global': {'value': False}}
    filepath.write_text(json.dumps(original))
    settings = Settings(filepath)
    namespace['_protect_settings_writes'](settings)
    fresh = copy.deepcopy(original)
    fresh['other-global']['value'] = True
    doc = json.loads(fresh['panel-profiles-json']['value'])
    doc['profiles']['1']['values']['normalOpacity'] = 31
    fresh['panel-profiles-json']['value'] = json.dumps(doc)
    filepath.write_text(json.dumps(fresh))
    settings.set_value('label', 'edited locally')
    persisted = settings.get_settings()
    assert persisted['panel-profiles-json'] == fresh['panel-profiles-json'], 'unrelated stale editor write must preserve newer runtime profiles'
    assert persisted['other-global']['value'] is True, 'unrelated stale editor write must preserve another editor global change'
    assert persisted['label']['value'] == 'edited locally'
print('OK stale editor writes: only explicitly edited keys replace fresh disk values')

with tempfile.TemporaryDirectory() as folder:
    filepath = Path(folder) / 'profile-fields.json'
    bridge = namespace['ProfileBridge'].__new__(namespace['ProfileBridge'])
    bridge.schema = schema
    bridge.doc = bridge._parse_document(json.dumps({'profiles': {'1': {'enabled': True, 'values': {'normalOpacity': 75, 'edgeMargin': 8}}, '2': {'values': {}}}}))
    bridge._saved_doc = copy.deepcopy(bridge.doc)
    original = {'panel-profiles-json': {'value': json.dumps(bridge.doc)}, 'native-panel-heights-json': {'value': '{}'}, 'label': {'value': 'before'}}
    filepath.write_text(json.dumps(original))
    settings = Settings(filepath)
    namespace['_protect_settings_writes'](settings)
    bridge.settings, bridge.invalid_profiles, bridge.saving_profiles = settings, False, False
    fresh = copy.deepcopy(original)
    current = json.loads(fresh['panel-profiles-json']['value'])
    current['profiles']['1']['values']['normalOpacity'] = 31
    current['profiles']['1']['lastMonitor'] = 2
    current['profiles']['2']['enabled'] = True
    fresh['panel-profiles-json']['value'] = json.dumps(current)
    filepath.write_text(json.dumps(fresh))
    # An unrelated save already refreshed the scalar cache; the bridge still has its old document.
    settings.set_value('label', 'after')
    bridge.doc['profiles']['1']['values']['edgeMargin'] = 13
    bridge._save()
    persisted = json.loads(settings.get_settings()['panel-profiles-json']['value'])
    assert persisted['profiles']['1']['values']['normalOpacity'] == 31
    assert persisted['profiles']['1']['values']['edgeMargin'] == 13
    assert persisted['profiles']['1']['lastMonitor'] == 2
    assert persisted['profiles']['2']['enabled'] is True
    assert bridge.doc == persisted and bridge._saved_doc == persisted
    # A fresh malformed/future document must stop this stale editor from replacing it.
    for raw in ('{broken', '{"version":99,"profiles":{}}'):
        bridge.invalid_profiles = False  # Each case starts before the delayed monitor observes the damage.
        fresh = settings.get_settings()
        fresh['panel-profiles-json']['value'] = raw
        filepath.write_text(json.dumps(fresh))
        before = filepath.read_bytes()
        bridge.doc['profiles']['1']['values']['edgeMargin'] = 17
        try:
            bridge._save()
        except (ValueError, TypeError):
            pass
        else:
            raise AssertionError('A fresh damaged profile document must block a stale save')
        assert filepath.read_bytes() == before
        assert bridge.invalid_profiles and bridge.doc == bridge._saved_doc
print('OK concurrent profile fields: external values/metadata/other panels survive; malformed current documents block writes')

with tempfile.TemporaryDirectory() as folder:
    filepath = Path(folder) / 'revision-conflict.json'
    values = {'panel-profiles-json': {'value': '{"version":2,"profiles":{}}'},
              'native-panel-heights-json': {'value': '{}'},
              'label': {'value': 'original'}, 'other-global': {'value': False}}
    filepath.write_text(json.dumps(values))
    settings = Settings(filepath)
    namespace['_protect_settings_writes'](settings)
    file_obj = settings.file_obj
    external = copy.deepcopy(values)
    external['other-global']['value'] = True
    widget = {'value': 'requested'}
    settings.bindings = {'label': [widget]}
    settings.set_object_value = lambda info, value: info.update(value=value)

    class ConcurrentWrite:
        def load_contents(self, cancellable):
            return file_obj.load_contents(cancellable)
        def replace(self, etag, *args):
            filepath.write_text(json.dumps(external))
            return file_obj.replace(etag, *args)

    settings.file_obj = ConcurrentWrite()
    try:
        settings.set_value('label', 'requested')
    except Exception:
        pass
    else:
        raise AssertionError('A changed revision must reject the stale replacement')
    assert settings.get_settings() == external
    assert settings.settings == external and widget['value'] == 'original'
    assert not settings.paused and not settings._adaptive_panel_dirty_keys
    settings.file_obj = file_obj
    settings.set_value('label', 'requested')
    assert settings.get_settings()['label']['value'] == 'requested'
    assert settings.get_settings()['other-global']['value'] is True
print('OK revision conflicts: atomic replacement preserves the competing writer, restores cache/widget and supports explicit retry')

with tempfile.TemporaryDirectory() as folder:
    filepath = Path(folder) / 'same-etag.json'
    original = {'panel-profiles-json': {'value': '{"profiles":{}}'}, 'native-panel-heights-json': {'value': '{}'}, 'label': {'value': 'original'}, 'other-global': {'value': False}}
    filepath.write_text(json.dumps(original))
    settings = Settings(filepath)
    namespace['_protect_settings_writes'](settings)
    external = copy.deepcopy(original)
    external['other-global']['value'] = True
    file_obj = settings.file_obj
    class SameRevision:
        def load_contents(self, cancellable):
            return True, filepath.read_bytes(), 'same-etag'
        def replace(self, etag, *args):
            return file_obj.replace(None, *args)
    settings.file_obj = SameRevision()
    pause = settings.pause_monitor
    def concurrent_pause():
        pause()
        filepath.write_text(json.dumps(external))
    settings.pause_monitor = concurrent_pause
    try:
        settings.set_value('label', 'requested')
    except ValueError:
        pass
    else:
        raise AssertionError('Changed bytes must reject a stale write even if the etag collides')
    assert settings.get_settings() == external and settings.settings == external and not settings.paused
    settings.pause_monitor = pause
    settings.set_value('label', 'requested')
    assert settings.get_settings()['label']['value'] == 'requested'
    assert settings.get_settings()['other-global']['value'] is True
print('OK etag collision: changed bytes preserve the competing writer and allow explicit retry')

with tempfile.TemporaryDirectory() as folder:
    filepath = Path(folder) / 'profile-revision-conflict.json'
    bridge = namespace['ProfileBridge'].__new__(namespace['ProfileBridge'])
    bridge.schema = schema
    bridge.doc = bridge._parse_document('{"profiles":{"1":{"enabled":true,"values":{"edgeMargin":8,"normalOpacity":75}}}}')
    bridge._saved_doc = copy.deepcopy(bridge.doc)
    values = {'panel-profiles-json': {'value': json.dumps(bridge.doc)}, 'native-panel-heights-json': {'value': '{}'}}
    filepath.write_text(json.dumps(values))
    settings = Settings(filepath)
    namespace['_protect_settings_writes'](settings)
    bridge.settings, bridge.invalid_profiles, bridge.saving_profiles = settings, False, False
    file_obj = settings.file_obj
    external = copy.deepcopy(values)
    external_doc = json.loads(external['panel-profiles-json']['value'])
    external_doc['profiles']['1']['values']['normalOpacity'] = 22
    external['panel-profiles-json']['value'] = json.dumps(external_doc)

    class ProfileChangedBeforeCommit:
        def load_contents(self, cancellable):
            filepath.write_text(json.dumps(external))
            return file_obj.load_contents(cancellable)
        def replace(self, *args):
            raise AssertionError('A changed profile base must stop before replacement')

    settings.file_obj = ProfileChangedBeforeCommit()
    bridge.doc['profiles']['1']['values']['edgeMargin'] = 17
    try:
        bridge._save()
    except ValueError:
        pass
    else:
        raise AssertionError('A profile changed after the merge read must reject stale commit')
    assert settings.get_settings() == external
    assert bridge.doc == external_doc and not bridge.saving_profiles
    settings.file_obj = file_obj
    bridge.doc['profiles']['1']['values']['edgeMargin'] = 17
    bridge._save()
    persisted = json.loads(settings.get_settings()['panel-profiles-json']['value'])
    assert persisted['profiles']['1']['values']['normalOpacity'] == 22
    assert persisted['profiles']['1']['values']['edgeMargin'] == 17
print('OK profile revision conflict: a writer between merge and commit is preserved and explicit retry merges both edits')

with tempfile.TemporaryDirectory() as folder:
    filepath = Path(folder) / 'opaque-profile-merge.json'
    base = '{"version":2,"profiles":{"1":{"enabled":true,"lastMonitor":0,"lastPosition":"bottom","values":{"normalOpacity":75}}}}'
    opaque = {'version': 2, 'opaqueTop': {'keep': True}, 'profiles': {'1': {'enabled': True, 'lastMonitor': 0, 'lastPosition': 'bottom', 'opaqueProfile': 'keep', 'values': {'normalOpacity': 17, 'appIconHoverAnimationBackgroundEnabled': True, 'widthPixels': 'invalid-but-untouched', 'opaqueValue': 'keep'}}, '2': {'enabled': False, 'values': {'widthPixels': 555}}}}
    bridge = namespace['ProfileBridge'].__new__(namespace['ProfileBridge'])
    bridge.schema = schema
    bridge.doc = bridge._parse_document(base)
    bridge._saved_doc = copy.deepcopy(bridge.doc)
    values = {'panel-profiles-json': {'value': base}, 'native-panel-heights-json': {'value': '{}'}}
    filepath.write_text(json.dumps(values))
    settings = Settings(filepath)
    namespace['_protect_settings_writes'](settings)
    bridge.settings, bridge.invalid_profiles, bridge.saving_profiles = settings, False, False
    fresh = copy.deepcopy(values)
    fresh['panel-profiles-json']['value'] = json.dumps(opaque, indent=2)
    filepath.write_text(json.dumps(fresh))
    bridge.doc['profiles']['1']['lastMonitor'] = 1
    bridge.doc['profiles']['1']['lastPosition'] = 'left'
    bridge._save()
    actual = json.loads(settings.get_settings()['panel-profiles-json']['value'])
    expected = copy.deepcopy(opaque)
    expected['profiles']['1'].update(lastMonitor=1, lastPosition='left')
    assert actual == expected, 'only explicit normalized leaves may change; opaque and untouched invalid leaves remain literal'
    # A normalized no-op must not rewrite opaque/raw formatting or implicit defaults.
    before = filepath.read_bytes()
    bridge._save()
    assert filepath.read_bytes() == before
    # A stale local metadata edit must not recreate a concurrently deleted profile.
    bridge.doc['profiles']['1']['lastMonitor'] = 3
    fresh = settings.get_settings()
    fresh['panel-profiles-json']['value'] = '{ "version": 2, "opaqueTop": "keep", "profiles": {} }'
    filepath.write_text(json.dumps(fresh))
    deleted_bytes = filepath.read_bytes()
    bridge._save()
    assert filepath.read_bytes() == deleted_bytes and not bridge.doc['profiles']
    # If both sides add an ID, locally changed leaves win; defaulted leaves keep the fresh values.
    bridge.doc = bridge._parse_document('{"profiles":{"1":{"enabled":true,"values":{"edgeMargin":17}}}}')
    bridge._saved_doc = bridge._parse_document('{"profiles":{}}')
    fresh['panel-profiles-json']['value'] = json.dumps(opaque)
    filepath.write_text(json.dumps(fresh))
    bridge._save()
    actual = json.loads(settings.get_settings()['panel-profiles-json']['value'])
    expected = copy.deepcopy(opaque)
    expected['profiles']['1']['values']['edgeMargin'] = 17
    assert actual == expected

    # Python decodes a valid JSON exponent outside float range as infinity.
    fresh['panel-profiles-json']['value'] = '{"future":1e999,"profiles":{"1":{"values":{"edgeMargin":17}}}}'
    filepath.write_text(json.dumps(fresh))
    before = filepath.read_bytes()
    bridge.doc['profiles']['1']['values']['edgeMargin'] = 18
    try:
        bridge._save()
    except ValueError:
        pass
    else:
        raise AssertionError('A merge that cannot preserve an opaque number must fail before committing')
    assert filepath.read_bytes() == before
    assert settings.settings == fresh and bridge.doc['profiles']['1']['values']['edgeMargin'] == 17
print('OK raw profile merges: opaque leaves, untouched invalid/defaulted values, concurrent deletion and colliding addition')

for failed_call in ('load', 'replace'):
    with tempfile.TemporaryDirectory() as folder:
        filepath = Path(folder) / 'false-io-result.json'
        original = {'panel-profiles-json': {'value': '{"profiles":{}}'}, 'native-panel-heights-json': {'value': '{}'}, 'label': {'value': 'original'}}
        filepath.write_text(json.dumps(original))
        class NotifiedSettings(Settings):
            def set_value(self, key, value):
                super().set_value(key, value)
                self.notifications.append(key)
        settings = NotifiedSettings(filepath)
        settings.notifications = []
        namespace['_protect_settings_writes'](settings)
        file_obj = settings.file_obj
        class FalseIO:
            def load_contents(self, cancellable):
                return (False, b'', None) if failed_call == 'load' else file_obj.load_contents(cancellable)
            def replace(self, *args):
                return SimpleNamespace(write_all=lambda *_args: (False, 0), close=lambda cancellable: True)
        settings.file_obj = FalseIO()
        try:
            settings.set_value('label', 'requested')
        except OSError:
            pass
        else:
            raise AssertionError(f'A false {failed_call} result cannot be treated as successful persistence')
        assert settings.get_settings() == original and settings.settings == original
        assert not settings.notifications and not settings.paused and not settings._adaptive_panel_dirty_keys
print('OK Gio result validation: failed read/write booleans preserve disk/cache and do not emit success callbacks')

for broken in ('{broken', '{"version":99,"profiles":{}}'):
    with tempfile.TemporaryDirectory() as folder:
        filepath = Path(folder) / 'damaged-after-refresh.json'
        bridge = namespace['ProfileBridge'].__new__(namespace['ProfileBridge'])
        bridge.schema = schema
        bridge.doc = bridge._parse_document('{"profiles":{"1":{"enabled":true,"values":{"normalOpacity":75}}}}')
        bridge._saved_doc = copy.deepcopy(bridge.doc)
        last_good = copy.deepcopy(bridge.doc)
        original = {'panel-profiles-json': {'value': json.dumps(bridge.doc)}, 'native-panel-heights-json': {'value': '{}'}}
        filepath.write_text(json.dumps(original))
        settings = Settings(filepath)
        namespace['_protect_settings_writes'](settings)
        bridge.settings, bridge.invalid_profiles, bridge.saving_profiles = settings, False, False
        file_obj = settings.file_obj
        damaged = copy.deepcopy(original)
        damaged['panel-profiles-json']['value'] = broken
        class DamagedAtCommit:
            def load_contents(self, cancellable):
                return file_obj.load_contents(cancellable)
            def replace(self, *args):
                filepath.write_text(json.dumps(damaged))
                raise OSError('original simulated commit failure')
        settings.file_obj = DamagedAtCommit()
        bridge.doc['profiles']['1']['values']['normalOpacity'] = 12
        try:
            bridge._save()
        except OSError as error:
            assert str(error) == 'original simulated commit failure', 'rollback parse must not replace the original failure'
        else:
            raise AssertionError('The refused commit must be reported')
        assert bridge.doc == last_good and bridge._saved_doc == last_good
        assert bridge.invalid_profiles and not bridge.saving_profiles
        assert settings.get_settings() == damaged
        bridge._save()
        assert settings.get_settings() == damaged, 'blocked editor cannot overwrite the newly damaged current document'
print('OK failed refresh recovery: damaged current data stays intact and the bridge retains its last-good document')

with tempfile.TemporaryDirectory() as folder:
    filepath = Path(folder) / 'switch-profile.json'
    profiles = {'profiles': {'1': {'values': {'normalOpacity': 75, 'panelHeight': 46}},
                             '2': {'values': {'normalOpacity': 85, 'panelHeight': 72}}}}
    original = {'panel-profiles-json': {'value': json.dumps(profiles)}, 'selected-panel-id': {'value': '1'},
                'normal-opacity': {'value': 75}, 'panel-height': {'value': 46},
                'native-panel-heights-json': {'value': '{"1":"1:40"}'}}
    filepath.write_text(json.dumps(original))
    settings = Settings(filepath)
    bridge = namespace['ProfileBridge'].__new__(namespace['ProfileBridge'])
    bridge.settings, bridge.doc, bridge._editor_panel_id, bridge.invalid_profiles = settings, profiles, '1', False
    bridge._notify = lambda: None
    settings._adaptive_panel_bridge = bridge
    updates = []
    settings.do_key_update = updates.append
    namespace['_protect_settings_writes'](settings)
    save = settings.save_settings
    writes = []
    def count_save():
        writes.append(settings.settings['selected-panel-id']['value'])
        return save()
    settings.save_settings = count_save
    bridge.select('2')
    assert writes == ['2'] and set(updates) == {'selected-panel-id', 'normal-opacity', 'panel-height'}
    result = settings.get_settings()
    assert result['selected-panel-id']['value'] == bridge.selected_id() == '2'
    assert result['normal-opacity']['value'] == 85 and result['panel-height']['value'] == 72
    for key in ('panel-profiles-json', 'native-panel-heights-json'):
        assert result[key] == original[key]
    def fail_save():
        raise OSError('simulated write failure')
    file_obj = settings.file_obj
    settings.file_obj = SimpleNamespace(load_contents=file_obj.load_contents,
                                        replace=lambda *args: fail_save())
    try:
        bridge.select('1')
    except OSError:
        pass
    else:
        raise AssertionError('an unrecoverable profile selection must be reported')
    assert bridge.selected_id() == '2' and settings.settings == settings.get_settings() == result
print('OK profile selection: one full-file write, canonical profiles and journal preserved, selection rollback on failure')

with tempfile.TemporaryDirectory() as folder:
    filepath = Path(folder) / 'disk-full.json'
    original = {'panel-profiles-json': {'value': '{"profiles":{}}'}, 'native-panel-heights-json': {'value': '{}'},
                'label': {'value': 'original'}, 'padding': {'value': 'x' * 9000}}
    filepath.write_text(json.dumps(original))
    raw = filepath.read_bytes()
    settings = Settings(filepath)
    namespace['_protect_settings_writes'](settings)
    limits = resource.getrlimit(resource.RLIMIT_FSIZE)
    resource.setrlimit(resource.RLIMIT_FSIZE, (4096, limits[1]))  # the write stops halfway, as on a full disk
    try:
        settings.set_value('label', 'requested')
    except Exception:
        failed = True
    else:
        failed = False
    finally:
        resource.setrlimit(resource.RLIMIT_FSIZE, limits)
    assert failed, 'a write that stops halfway must be reported'
    assert filepath.read_bytes() == raw, 'a write that stops halfway must keep the previous settings file'
    assert settings.settings == original and not settings.paused
    assert [entry.name for entry in Path(folder).iterdir()] == [filepath.name], 'no partial copy stays behind'
    settings.set_value('label', 'requested')
    assert settings.get_settings()['label']['value'] == 'requested'
print('OK full disk: a write that stops halfway keeps the previous settings file, leaves no partial copy and can be retried')
