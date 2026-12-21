#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
"""Regression tests for the SemVer/release gate itself."""
from pathlib import Path
import json
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parent.parent
TOOLS = ROOT / 'tools'
sys.path.insert(0, str(TOOLS))
from release_meta import SEMVER_RE, version  # noqa: E402
import release_meta  # noqa: E402

valid = [
    '0.0.0',
    '3.5.0',
    '3.6.0-beta.1',
    '3.6.0-rc.1',
    '10.2.3-alpha.1+build.7',
]
invalid = [
    '3.5',
    'v3.5.0',
    '03.5.0',
    '3.05.0',
    '3.5.00',
    '3.6.0-beta.01',
    '3.6.0-rc_1',
]
for value in valid:
    assert SEMVER_RE.fullmatch(value), f'valid SemVer rejected: {value}'
for value in invalid:
    assert not SEMVER_RE.fullmatch(value), f'invalid SemVer accepted: {value}'

current = version()
ok = subprocess.run(
    [sys.executable, 'tools/release_check.py', 'tag', 'v' + current],
    cwd=ROOT,
    text=True,
    capture_output=True,
)
assert ok.returncode == 0, ok.stderr + ok.stdout
bad = subprocess.run(
    [sys.executable, 'tools/release_check.py', 'tag', 'v0.0.0'],
    cwd=ROOT,
    text=True,
    capture_output=True,
)
assert bad.returncode != 0, 'mismatched release tag must fail'

metadata = json.loads((ROOT / 'dist' / 'adaptive-panel@mykesarria' / 'metadata.json').read_text())
assert 'external-configuration-app' not in metadata, 'Cinnamon must open the settings schema natively'
assert not (ROOT / 'dist' / 'adaptive-panel@mykesarria' / 'open-settings.sh').exists()

with tempfile.TemporaryDirectory() as folder:
    checkout = Path(folder)
    (checkout / 'tools').mkdir()
    manifest = checkout / 'tools/source-files.txt'
    manifest.write_text('tools/source-files.txt\nREADME.md\n')
    (checkout / 'README.md').write_text('public content')
    (checkout / '.env.local').write_text('synthetic private marker')
    release_meta.ROOT = checkout
    assert release_meta.source_files() == [manifest, checkout / 'README.md']
    (checkout / 'link.md').symlink_to('.env.local')
    manifest.write_text('README.md\nlink.md\n')
    try:
        release_meta.source_files()
    except SystemExit:
        pass
    else:
        raise AssertionError('source manifest must reject links to unlisted local files')

print(f'OK release engineering: SemVer/tag gate and native settings entrypoint verified for v{current}')
