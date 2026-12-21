#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
"""Shared release metadata helpers."""
from pathlib import Path
import json
import re

ROOT = Path(__file__).resolve().parent.parent
UUID = 'adaptive-panel@mykesarria'
AUTHOR = 'mykesarria'
SEMVER_RE = re.compile(
    r'^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)'
    r'(?:-((?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*)'
    r'(?:\.(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*))*))?'
    r'(?:\+([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$'
)


def version() -> str:
    value = str(json.loads((ROOT / 'package.json').read_text(encoding='utf-8'))['version'])
    if not SEMVER_RE.fullmatch(value):
        raise SystemExit(f'Invalid SemVer 2.0.0 release version: {value!r}')
    return value


def source_files() -> list[Path]:
    files = []
    for line in (ROOT / 'tools' / 'source-files.txt').read_text(encoding='utf-8').splitlines():
        name = line.strip()
        if not name or name.startswith('#'):
            continue
        path = ROOT / name
        if Path(name).is_absolute() or path.resolve() != path or not path.is_file() or path in files:
            raise SystemExit(f'Invalid source release path: {name!r}')
        files.append(path)
    return files
