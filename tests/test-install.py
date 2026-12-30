#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
"""Offline installer tests in temporary HOME directories. Never touches real HOME."""
from pathlib import Path
import ast
import json
import os
import pwd
import shutil
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parent.parent
VERSION = json.loads((ROOT / 'package.json').read_text())['version']
NAME = f'adaptive-panel-v{VERSION}'
INSTALLER = ROOT / 'release' / f'install-{NAME}.sh'
UUID = 'adaptive-panel@mykesarria'
LEGACY_UUID = 'adaptive-panel-transparency@local'
I18N_LANGS = tuple(line.strip() for line in (ROOT / 'po/LINGUAS').read_text().splitlines() if line.strip() and not line.lstrip().startswith('#'))


def run(command, expected=0, cwd=None):
    result = subprocess.run(command, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, timeout=30, cwd=cwd)
    if result.returncode != expected:
        raise AssertionError(f'{command}: exit {result.returncode}\n{result.stdout}')
    return result.stdout


def chown_tree(root, account):
    if not root.exists():
        return
    os.chown(root, account.pw_uid, account.pw_gid)
    for f in root.rglob('*'):
        os.chown(f, account.pw_uid, account.pw_gid)


def install(home, account, extra_env=None, expected=0, script=INSTALLER, cwd=None):
    env_args = [f'HOME={home}']
    for key, value in (extra_env or {}).items():
        env_args.append(f'{key}={value}')
    # The caller's XDG folders (GitHub runners set XDG_CONFIG_HOME) must not reach the installer: it would leave the temporary HOME.
    clean = [arg for key in ('XDG_DATA_HOME', 'XDG_CONFIG_HOME', 'XDG_STATE_HOME') for arg in ('-u', key)]
    command = ['env', *clean, *env_args, 'bash', str(script)]
    if os.geteuid() == 0:
        command = ['runuser', '-u', account.pw_name, '--'] + command
    return run(command, expected=expected, cwd=cwd)


def assert_runtime_matches_dist(target):
    assert json.loads((target / 'metadata.json').read_text())['version'] == VERSION
    assert json.loads((target / 'metadata.json').read_text())['uuid'] == UUID
    source_root = ROOT / 'dist' / UUID
    for f in source_root.rglob('*'):
        if f.is_file():
            rel = f.relative_to(source_root)
            assert (target / rel).read_bytes() == f.read_bytes(), rel.as_posix()
    assert (target / 'diagnose.sh').is_file()
    assert not list(target.rglob('*.ts')) and not (target / 'node_modules').exists()


def main():
    if not INSTALLER.is_file():
        raise SystemExit('Run npm run package first.')
    account = pwd.getpwnam('nobody') if os.geteuid() == 0 else pwd.getpwuid(os.geteuid())
    with tempfile.TemporaryDirectory(prefix='adaptive-panel-install-test-') as temp:
        temp = Path(temp)
        temp.chmod(0o755)
        extracted = temp / 'extracted'
        run(['bash', str(INSTALLER), '--extract-only', str(extracted)])
        bundle = extracted / NAME
        source_root = ROOT / 'dist' / UUID
        for file in source_root.rglob('*'):
            if file.is_file():
                rel = file.relative_to(source_root)
                assert (bundle / UUID / rel).read_bytes() == file.read_bytes(), rel.as_posix()
        for lang in I18N_LANGS:
            source_mo = ROOT / 'dist' / 'locale' / lang / 'LC_MESSAGES' / (UUID + '.mo')
            bundled_mo = bundle / 'locale' / lang / 'LC_MESSAGES' / (UUID + '.mo')
            assert bundled_mo.read_bytes() == source_mo.read_bytes()
        print('OK extract-only payload matches public-UUID compiled dist')
        run(['bash', '-c', 'cd "$1" && sha256sum -c SHA256SUMS', '_', str(bundle)])
        print('OK all runtime manifest hashes verified')
        if os.geteuid() == 0:
            run(['bash', str(INSTALLER)], expected=1)
            print('OK installer refuses root/sudo')

        # An incomplete download must stop before it replaces a working install.
        runtime_files = sorted(file.name for file in source_root.iterdir() if file.is_file())
        assert 'extension.js' in runtime_files
        for name in runtime_files:
            home = temp / 'incomplete' / name
            home.mkdir(parents=True, mode=0o755)
            broken = home / 'bundle'
            shutil.copytree(bundle, broken)
            (broken / UUID / name).unlink()
            chown_tree(home, account)
            command = ['env', f'HOME={home}', 'GSETTINGS_BACKEND=memory', 'bash', str(broken / 'install.sh')]
            if os.geteuid() == 0:
                command = ['runuser', '-u', account.pw_name, '--'] + command
            assert name in run(command, expected=1), name
            assert not (home / '.local/share/cinnamon/extensions' / UUID).exists(), name
        print(f'OK incomplete package: each of the {len(runtime_files)} runtime files is required before installing')

        # Fresh install: no settings are invented; Cinnamon creates defaults on first use.
        home = temp / 'clean'
        home.mkdir(mode=0o755)
        chown_tree(home, account)
        install(home, account)
        target = home / '.local/share/cinnamon/extensions' / UUID
        cfg = home / '.config/cinnamon/spices' / UUID / (UUID + '.json')
        assert_runtime_matches_dist(target)
        assert not cfg.exists()
        for lang in I18N_LANGS:
            installed_mo = home / '.local/share/locale' / lang / 'LC_MESSAGES' / (UUID + '.mo')
            source_mo = ROOT / 'dist' / 'locale' / lang / 'LC_MESSAGES' / (UUID + '.mo')
            assert installed_mo.read_bytes() == source_mo.read_bytes()
        print('OK fresh public-UUID install: runtime + pt_BR/es gettext catalogs installed; defaults left to Cinnamon')

        home = temp / 'xdg-install'
        data, config, state = (home / name for name in ('custom-data', 'custom-config', 'custom-state'))
        legacy_cfg = config / 'cinnamon/spices' / LEGACY_UUID / (LEGACY_UUID + '.json')
        legacy_cfg.parent.mkdir(parents=True)
        legacy_cfg.write_text('{"sentinel":"xdg-legacy"}')
        chown_tree(home, account)
        install(home, account, {'XDG_DATA_HOME': str(data), 'XDG_CONFIG_HOME': str(config),
                                'XDG_STATE_HOME': str(state), 'GSETTINGS_BACKEND': 'memory'})
        assert_runtime_matches_dist(data / 'cinnamon/extensions' / UUID)
        assert (config / 'cinnamon/spices' / UUID / (UUID + '.json')).read_bytes() == legacy_cfg.read_bytes()
        assert (data / 'locale/pt_BR/LC_MESSAGES' / (UUID + '.mo')).is_file()
        assert len(list((state / 'adaptive-panel/backups').iterdir())) == 1
        assert not (home / '.local').exists()
        print('OK custom XDG data/config/state directories: runtime, locale and legacy settings use the session paths')

        # Legacy development UUID -> public UUID. The old config remains untouched,
        # the new config is byte-identical, and the old extension tree is archived.
        home = temp / 'legacy-migration'
        home.mkdir(mode=0o755)
        legacy_target = home / '.local/share/cinnamon/extensions' / LEGACY_UUID
        legacy_cfg = home / '.config/cinnamon/spices' / LEGACY_UUID / (LEGACY_UUID + '.json')
        public_target = home / '.local/share/cinnamon/extensions' / UUID
        public_cfg = home / '.config/cinnamon/spices' / UUID / (UUID + '.json')
        shutil.copytree(ROOT / 'tests/fixtures/baseline-v2.8.1', legacy_target)
        legacy_cfg.parent.mkdir(parents=True)
        saved_legacy = b'{"normal-opacity":{"value":52},"window-opacity":{"value":94},"panel-profiles-json":{"value":"{\\"version\\":1,\\"profiles\\":{\\"1\\":{\\"enabled\\":true}}}"},"sentinel":"legacy-byte-preserve"}\n'
        legacy_cfg.write_bytes(saved_legacy)
        # Fake gsettings so the test also exercises enabled-extensions migration,
        # including Cinnamon's optional ! version-check override.
        fake_bin = home / 'test-bin'
        fake_bin.mkdir()
        fake_log = home / 'gsettings-set.log'
        fake_gsettings = fake_bin / 'gsettings'
        fake_gsettings.write_text('''#!/bin/sh
if [ "$1" = get ]; then
  printf "['other@example', '!adaptive-panel-transparency@local']\n"
  exit 0
fi
if [ "$1" = set ]; then
  printf '%s\n' "$4" > "$AP_GSETTINGS_LOG"
  exit 0
fi
exit 1
''')
        fake_gsettings.chmod(0o755)
        chown_tree(home, account)
        out = install(home, account, {
            'PATH': f'{fake_bin}:/usr/bin:/bin',
            'AP_GSETTINGS_LOG': str(fake_log),
        })
        assert_runtime_matches_dist(public_target)
        assert not legacy_target.exists(), 'legacy extension tree must be archived to prevent duplicate loading'
        assert legacy_cfg.read_bytes() == saved_legacy, 'legacy config must remain untouched for rollback'
        assert public_cfg.read_bytes() == saved_legacy, 'public config must be byte-identical to legacy config'
        assert 'Preferencias migradas' in out
        assert 'Estado habilitado do Cinnamon migrado' in out
        assert fake_log.read_text().strip() == "['other@example', '!adaptive-panel@mykesarria']"
        backups = list((home / '.local/state/adaptive-panel/backups').iterdir())
        assert len(backups) == 1
        backup = backups[0]
        assert json.loads((backup / LEGACY_UUID / 'metadata.json').read_text())['version'] == '2.8.1'
        assert (backup / f'settings-{LEGACY_UUID}' / legacy_cfg.name).read_bytes() == saved_legacy
        assert (backup / LEGACY_UUID / 'extension.js').read_bytes() == (ROOT / 'tests/fixtures/baseline-v2.8.1/extension.js').read_bytes()
        print('OK legacy UUID -> public UUID: extension archived; settings copied byte-identically; legacy config retained')

        home = temp / 'partial-settings-copy'
        spices = home / '.config/cinnamon/spices'
        legacy_cfg = spices / LEGACY_UUID / (LEGACY_UUID + '.json')
        public_cfg = spices / UUID / (UUID + '.json')
        legacy_cfg.parent.mkdir(parents=True)
        legacy_cfg.write_bytes(saved_legacy)
        fake_bin = home / 'test-bin'
        fake_bin.mkdir()
        partial_cp = fake_bin / 'cp'
        partial_cp.write_text('''#!/bin/bash
case "${*: -2:1}" in
    */adaptive-panel-transparency@local.json)
        printf '%s' '{"partial":' > "${@: -1}"
        exit 1 ;;
esac
exec /usr/bin/cp "$@"
''')
        partial_cp.chmod(0o755)
        chown_tree(home, account)
        install(home, account, {'PATH': f'{fake_bin}:/usr/bin:/bin'}, expected=1)
        assert not public_cfg.exists()
        assert not list(public_cfg.parent.glob('.adaptive-panel-settings.*'))
        assert legacy_cfg.read_bytes() == saved_legacy
        install(home, account)
        assert public_cfg.read_bytes() == saved_legacy
        print('OK partial legacy copy leaves no public settings and retry migrates the complete file')


        # Public enablement already owns its override spelling. Migration must not
        # create two entries that Cinnamon normalizes to the same extension UUID.
        for index, (enabled, expected) in enumerate((
                ([UUID, '!' + LEGACY_UUID], [UUID]),
                (['!' + UUID, LEGACY_UUID], ['!' + UUID]),
                ([LEGACY_UUID, '!' + LEGACY_UUID], ['!' + UUID]),
                (['!' + UUID, UUID, LEGACY_UUID], ['!' + UUID]))):
            home = temp / f'enabled-identity-{index}'
            home.mkdir(mode=0o755)
            fake_bin = home / 'test-bin'
            fake_bin.mkdir()
            fake_log = home / 'gsettings-set.log'
            fake_gsettings = fake_bin / 'gsettings'
            fake_gsettings.write_text("""#!/bin/sh
if [ "$1" = get ]; then
  printf '%s\\n' "$AP_ENABLED_LIST"
  exit 0
fi
if [ "$1" = set ]; then
  printf '%s\\n' "$4" > "$AP_GSETTINGS_LOG"
  exit 0
fi
exit 1
""")
            fake_gsettings.chmod(0o755)
            chown_tree(home, account)
            untouched = ['other@example', '!unrelated@example']
            install(home, account, {
                'PATH': f'{fake_bin}:/usr/bin:/bin',
                'AP_GSETTINGS_LOG': str(fake_log),
                'AP_ENABLED_LIST': repr(untouched + enabled),
            })
            migrated = ast.literal_eval(fake_log.read_text())
            assert migrated == untouched + expected, (enabled, migrated)
            assert len([item for item in migrated if item.lstrip('!') == UUID]) == 1
        print('OK enabled UUID migration: public override wins, legacy overrides merge and unrelated identities survive')

        # Existing public UUID always wins over a legacy config. This covers normal
        # upgrades after the identity migration and accidental coexistence.
        home = temp / 'public-upgrade'
        home.mkdir(mode=0o755)
        public_target = home / '.local/share/cinnamon/extensions' / UUID
        public_target.mkdir(parents=True)
        (public_target / 'metadata.json').write_text(json.dumps({'uuid': UUID, 'version': '2.99.0'}))
        (public_target / 'extension.js').write_text('// prior public build\n')
        public_cfg = home / '.config/cinnamon/spices' / UUID / (UUID + '.json')
        legacy_cfg = home / '.config/cinnamon/spices' / LEGACY_UUID / (LEGACY_UUID + '.json')
        public_cfg.parent.mkdir(parents=True)
        legacy_cfg.parent.mkdir(parents=True)
        existing_locale = home / '.local/share/locale/pt_BR/LC_MESSAGES' / (UUID + '.mo')
        existing_locale.parent.mkdir(parents=True)
        existing_locale.write_bytes(b'old-pt-br-catalog')
        saved_public = b'{"sentinel":"public-settings-win","normal-opacity":{"value":61}}\n'
        saved_legacy = b'{"sentinel":"must-not-overwrite-public","normal-opacity":{"value":12}}\n'
        public_cfg.write_bytes(saved_public)
        legacy_cfg.write_bytes(saved_legacy)
        chown_tree(home, account)
        out = install(home, account)
        assert_runtime_matches_dist(public_target)
        assert public_cfg.read_bytes() == saved_public
        assert legacy_cfg.read_bytes() == saved_legacy
        assert 'nenhuma configuracao existente foi sobrescrita' in out
        backups = list((home / '.local/state/adaptive-panel/backups').iterdir())
        assert len(backups) == 1
        backup = backups[0]
        assert json.loads((backup / UUID / 'metadata.json').read_text())['version'] == '2.99.0'
        assert (backup / f'settings-{UUID}' / public_cfg.name).read_bytes() == saved_public
        assert (backup / f'settings-{LEGACY_UUID}' / legacy_cfg.name).read_bytes() == saved_legacy
        assert (backup / 'locale/pt_BR/LC_MESSAGES' / (UUID + '.mo')).read_bytes() == b'old-pt-br-catalog'
        for lang in I18N_LANGS:
            installed_mo = home / '.local/share/locale' / lang / 'LC_MESSAGES' / (UUID + '.mo')
            source_mo = ROOT / 'dist' / 'locale' / lang / 'LC_MESSAGES' / (UUID + '.mo')
            assert installed_mo.read_bytes() == source_mo.read_bytes()
        print('OK public UUID upgrade: preferences preserved; previous locale catalog backed up; new catalogs installed')

        # The installer is usually run from the downloads folder. `python3 -` looks for
        # modules there first, so a file another site saved as json.py must never run.
        home = temp / 'planted'
        downloads = home / 'Downloads'
        downloads.mkdir(parents=True, mode=0o755)
        fake_bin = home / 'test-bin'
        fake_bin.mkdir()
        fake_gsettings = fake_bin / 'gsettings'
        fake_gsettings.write_text(f'#!/bin/sh\n[ "$1" = get ] && echo "[\'{LEGACY_UUID}\']"\nexit 0\n')
        fake_gsettings.chmod(0o755)
        planted_ran = home / 'planted-ran'
        for module in ('json', 'ast', 'pathlib', 'gi'):
            (downloads / f'{module}.py').write_text(f'open({str(planted_ran)!r}, "a").write("{module} ")\nraise ImportError\n')
        saved = home / '.config/cinnamon/spices' / UUID / (UUID + '.json')
        saved.parent.mkdir(parents=True)
        saved.write_text('{"selected-panel-id":{"value":"7"}}\n')
        chown_tree(home, account)
        path = {'PATH': f'{fake_bin}:/usr/bin:/bin'}
        out = install(home, account, path, cwd=downloads)
        assert not planted_ran.exists(), planted_ran.read_text()
        assert 'Estado habilitado do Cinnamon migrado' in out, 'both checks still run'
        out = install(home, account, {**path, 'XDG_RUNTIME_DIR': str(home), 'DBUS_SESSION_BUS_ADDRESS': 'unix:path=/nonexistent'},
                      script=home / '.local/share/cinnamon/extensions' / UUID / 'diagnose.sh', cwd=downloads)
        assert not planted_ran.exists(), planted_ran.read_text()
        assert 'painel selecionado no editor: 7' in out, 'the diagnosis still reads the settings'
        print('OK installer and diagnose.sh never import modules from the folder they are run from')

        # A deliberately corrupted payload must fail integrity checks.
        corrupt = temp / 'corrupt.sh'
        script = INSTALLER.read_text()
        split = script.index('\n__ADAPTIVE_PANEL_PAYLOAD__\n') + len('\n__ADAPTIVE_PANEL_PAYLOAD__\n')
        script = script[:split] + ('A' if script[split] != 'A' else 'B') + script[split+1:]
        corrupt.write_text(script)
        out = run(['bash', str(corrupt), '--extract-only', str(temp / 'bad')], expected=1)
        assert 'integridade' in out
        assert not (temp / 'bad' / NAME).exists()
        print('OK corrupted payload rejected before extraction/install')
    print('PASS installer tests; only temporary HOME directories were modified')


if __name__ == '__main__':
    main()
