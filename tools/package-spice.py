#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
"""Build a Cinnamon Spices submission tree from the compiled Adaptive Panel runtime."""
from pathlib import Path
import hashlib
import json
import re
import shutil
import zipfile

from release_meta import ROOT, UUID, AUTHOR, version as release_version

VERSION = release_version()
DIST_UUID = ROOT / 'dist' / UUID
ASSETS = ROOT / 'spices-assets'
RELEASE = ROOT / 'release'
SPICES_ROOT = RELEASE / 'spices'
OUT = SPICES_ROOT / UUID
ZIP = RELEASE / f'{UUID}-spice-v{VERSION}.zip'


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def copy_runtime():
    target = OUT / 'files' / UUID
    shutil.copytree(DIST_UUID, target)

    # Cinnamon Spices owns compilation/installation of gettext catalogs.
    # validate-spice rejects .mo files and any non .po/.pot file inside po/.
    po_dir = target / 'po'
    for path in list(po_dir.iterdir()):
        if path.suffix not in {'.po', '.pot'}:
            path.unlink() if path.is_file() else shutil.rmtree(path)

    # icon.png is mandatory inside files/<UUID>/ and forbidden at Spice root.
    shutil.copyfile(ASSETS / 'icon.png', target / 'icon.png')


def spice_readme(text: str) -> str:
    """The Spice has no docs/ folder and must not offer another place to install from."""
    text = re.sub(r'<!-- repository-only -->\n.*?<!-- /repository-only -->\n\n?', '', text, flags=re.DOTALL)
    return text.replace('](spices-assets/screenshot.png)', '](screenshot.png)')


def write_metadata():
    (OUT / 'info.json').write_text(
        json.dumps({'author': AUTHOR}, indent=2) + '\n', encoding='utf-8'
    )
    shutil.copyfile(ASSETS / 'screenshot.png', OUT / 'screenshot.png')
    (OUT / 'README.md').write_text(spice_readme((ROOT / 'README.md').read_text(encoding='utf-8')), encoding='utf-8')
    shutil.copyfile(ROOT / 'CHANGELOG.md', OUT / 'CHANGELOG.md')
    shutil.copyfile(ROOT / 'LICENSE', OUT / 'LICENSE')


def write_zip():
    if ZIP.exists():
        ZIP.unlink()
    with zipfile.ZipFile(ZIP, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
        for path in sorted(OUT.rglob('*')):
            if not path.is_file():
                continue
            arcname = f'{UUID}/{path.relative_to(OUT).as_posix()}'
            info = zipfile.ZipInfo(arcname, (2026, 9, 18, 0, 0, 0))
            info.external_attr = (0o100000 | (path.stat().st_mode & 0o777)) << 16
            info.compress_type = zipfile.ZIP_DEFLATED
            archive.writestr(info, path.read_bytes())


def main():
    if not (DIST_UUID / 'extension.js').is_file():
        raise SystemExit('Run npm run build before packaging the Spice.')
    for asset in ('icon.png', 'screenshot.png'):
        if not (ASSETS / asset).is_file():
            raise SystemExit(f'Missing Spices asset: spices-assets/{asset}')
    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    copy_runtime()
    write_metadata()
    write_zip()
    (RELEASE / 'SPICE-SHA256SUMS').write_text(f'{sha256(ZIP)}  {ZIP.name}\n', encoding='utf-8')
    print(f'Spices tree: {OUT}')
    print(f'Spices zip:  {ZIP}')


if __name__ == '__main__':
    main()
