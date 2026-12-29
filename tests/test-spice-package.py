#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
"""Preflight the generated tree against current cinnamon-spices-extensions rules."""
from pathlib import Path
import json
import os
import re
import subprocess
import sys
import struct
import zipfile

ROOT = Path(__file__).resolve().parent.parent
VERSION = json.loads((ROOT / 'package.json').read_text())['version']
UUID = 'adaptive-panel@mykesarria'
SPICE = ROOT / 'release' / 'spices' / UUID
FILES = SPICE / 'files'
RUNTIME = FILES / UUID


def fail(message):
    raise AssertionError(message)


for path in [
    SPICE / 'info.json',
    SPICE / 'screenshot.png',
    RUNTIME / 'metadata.json',
    RUNTIME / 'extension.js',
    RUNTIME / 'icon.png',
]:
    if not path.is_file():
        fail(f'missing mandatory Spice file: {path.relative_to(SPICE)}')

if (SPICE / 'icon.png').exists():
    fail('icon.png is forbidden at the extension Spice root')
if not FILES.is_dir() or [p.name for p in FILES.iterdir()] != [UUID]:
    fail('files/ must contain only the UUID directory')

info = json.loads((SPICE / 'info.json').read_text())
if info.get('author') != 'mykesarria' or any(ch.isspace() for ch in info['author']):
    fail('info.json author must be GitHub username mykesarria without whitespace')

metadata = json.loads((RUNTIME / 'metadata.json').read_text())
for field in ('uuid', 'name', 'description'):
    if field not in metadata:
        fail(f'metadata missing {field}')
if metadata['uuid'] != UUID:
    fail('metadata UUID mismatch')
if metadata.get('version') != VERSION:
    fail('metadata version mismatch')
for field in ('icon', 'dangerous', 'last-edited'):
    if field in metadata:
        fail(f'forbidden metadata field: {field}')
for field, value in metadata.items():
    text = str(value)
    if len(text.encode()) != len(text):
        fail(f'non-ASCII metadata field rejected by upstream validator: {field}')

def png_dimensions(path):
    raw = path.read_bytes()
    if len(raw) < 24 or raw[:8] != b'\x89PNG\r\n\x1a\n' or raw[12:16] != b'IHDR':
        fail(f'expected PNG image: {path.name}')
    return struct.unpack('>II', raw[16:24])

icon_width, icon_height = png_dimensions(RUNTIME / 'icon.png')
if icon_width != icon_height:
    fail('Spices icon must be square')

for name in ('README.md', 'CHANGELOG.md'):
    text = (SPICE / name).read_text(encoding='utf-8')
    for target in re.findall(r'\]\(([^)\s]+)\)', text):
        if not re.match(r'[a-z]+:|#', target) and not (SPICE / target).exists():
            fail(f'{name} links to a file that the Spice does not have: {target}')
    if 'repository-only' in text or re.search(r'\bdocs/', text):
        fail(f'{name} still carries content that only makes sense in the source repository')

po = RUNTIME / 'po'
if not po.is_dir():
    fail('po directory missing')
pots = list(po.glob('*.pot'))
if len(pots) != 1:
    fail('Spice must contain exactly one .pot')
for path in po.iterdir():
    if path.suffix not in {'.po', '.pot'}:
        fail(f'invalid translation file in Spice po/: {path.name}')
for path in RUNTIME.rglob('*.mo'):
    fail(f'compiled translation forbidden in Cinnamon Spice: {path}')

# Project-native gettext validation is stricter than syntax-only msgfmt for our maintained locales.
with zipfile.ZipFile(ROOT / 'release' / f'{UUID}-spice-v{VERSION}.zip') as archive:
    for entry in archive.infolist():
        source = SPICE.parent / entry.filename
        assert (entry.external_attr >> 16) & 0o777 == source.stat().st_mode & 0o777, entry.filename

subprocess.run([sys.executable, 'tools/i18n.py', 'check'], cwd=ROOT, check=True)

# If upstream gettext tools are present, perform the same syntax checks validate-spice runs.
for pofile in po.glob('*.po'):
    if shutil_which := __import__('shutil').which('msgfmt'):
        subprocess.run([shutil_which, '-c', str(pofile), '-o', os.devnull], check=True)
if (xgettext := __import__('shutil').which('xgettext')):
    subprocess.run([xgettext, str(pots[0]), '-o', os.devnull], check=True)

print('OK Cinnamon Spices preflight: current upstream structure/metadata/icon/translation rules satisfied')
print('NOTE official ./validate-spice should still be run in a cinnamon-spices-extensions checkout before PR')
