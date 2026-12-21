#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
"""Package compiled JavaScript and a self-contained installer. No downloads."""
from pathlib import Path
import base64
import gzip
import hashlib
import io
import json
import shutil
import tarfile
import zipfile

from release_meta import ROOT, UUID, source_files, version as release_version

VERSION = release_version()
NAME = f'adaptive-panel-v{VERSION}'
DIST = ROOT / 'dist'
RELEASE = ROOT / 'release'
BUNDLE = RELEASE / NAME


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def write_zip(destination, items):
    with zipfile.ZipFile(destination, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
        for path, name in sorted(items, key=lambda item: item[1]):
            info = zipfile.ZipInfo(name, (2026, 9, 15, 0, 0, 0))
            mode = 0o755 if path.suffix == '.sh' else 0o644
            info.external_attr = (0o100000 | mode) << 16
            info.compress_type = zipfile.ZIP_DEFLATED
            archive.writestr(info, path.read_bytes())


def main():
    if not (DIST / UUID / 'extension.js').is_file():
        raise SystemExit('Run npm run build before packaging.')
    RELEASE.mkdir(exist_ok=True)
    if BUNDLE.exists():
        shutil.rmtree(BUNDLE)
    shutil.copytree(DIST, BUNDLE)
    for file in ('docs/README-INSTALACAO.md', 'docs/TESTES.md', 'docs/API-REFERENCES.md', 'docs/audits/PHASE-1-AUDIT.md', 'docs/audits/PHASE-2-AUDIT.md', 'docs/audits/PHASE-3-AUDIT.md', 'docs/audits/PHASE-4-AUDIT.md', 'docs/audits/PHASE-LIFECYCLE-AUDIT.md', 'docs/audits/PHASE-UX-AUDIT.md', 'docs/audits/PHASE-PERFORMANCE-AUDIT.md'):
        name = Path(file).name
        shutil.copyfile(ROOT / file, BUNDLE / ('README.md' if name == 'README-INSTALACAO.md' else name))
    checks = '\n'.join(f'{sha(f)}  {f.relative_to(BUNDLE).as_posix()}'
                       for f in sorted(BUNDLE.rglob('*')) if f.is_file()) + '\n'
    (BUNDLE / 'SHA256SUMS').write_text(checks)
    runtime_files = [(f, f'{NAME}/{f.relative_to(BUNDLE).as_posix()}')
                     for f in BUNDLE.rglob('*') if f.is_file()]
    runtime_zip = RELEASE / f'{NAME}.zip'
    write_zip(runtime_zip, runtime_files)

    # Stable tarball metadata makes rebuilds byte reproducible.
    stream = io.BytesIO()
    with tarfile.open(fileobj=stream, mode='w') as tar:
        for path, name in sorted(runtime_files, key=lambda item: item[1]):
            raw = path.read_bytes()
            info = tarfile.TarInfo(name)
            info.size = len(raw)
            info.mode = 0o755 if path.suffix == '.sh' else 0o644
            info.uid = info.gid = info.mtime = 0
            tar.addfile(info, io.BytesIO(raw))
    payload = gzip.compress(stream.getvalue(), compresslevel=9, mtime=0)
    digest = hashlib.sha256(payload).hexdigest()
    wrapper = r'''#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-3.0-or-later
# Adaptive Panel @VERSION@ - offline, self-contained installer.
set -euo pipefail
if [[ "${1:-}" == "--help" ]]; then
    echo "Instalar: bash $0 (sem sudo)"
    echo "Inspecionar: bash $0 --extract-only DIRETORIO"
    exit 0
fi
if [[ $# -gt 0 && ( $# -ne 2 || "$1" != "--extract-only" ) ]]; then
    echo "Argumentos invalidos. Use --help." >&2; exit 1
fi
if [[ $# == 0 && "$EUID" == 0 ]]; then
    echo "Execute como usuario da sessao Cinnamon, SEM sudo." >&2; exit 1
fi
for cmd in tar base64 sha256sum mktemp; do
    command -v "$cmd" >/dev/null || { echo "Comando necessario: $cmd" >&2; exit 1; }
done
TMP="$(mktemp -d)"
trap 'rm -rf -- "$TMP"' EXIT
LINE="$(awk '/^__ADAPTIVE_PANEL_PAYLOAD__$/ {print NR + 1; exit}' "$0")"
[[ -n "$LINE" ]] || { echo "Payload ausente." >&2; exit 1; }
tail -n +"$LINE" "$0" | base64 --decode > "$TMP/payload.tar.gz"
printf '%s  %s\n' '@DIGEST@' "$TMP/payload.tar.gz" | sha256sum -c --status || {
    echo "Falha de integridade do instalador." >&2; exit 1;
}
tar -xzf "$TMP/payload.tar.gz" -C "$TMP"
if [[ "${1:-}" == "--extract-only" ]]; then
    DEST="$2"
    mkdir -p -- "$DEST"
    if [[ -e "$DEST/@NAME@" ]]; then
        echo "Destino ja contem @NAME@; nada sobrescrito." >&2; exit 1
    fi
    cp -a -- "$TMP/@NAME@" "$DEST/"
    printf 'Pacote extraido sem instalar: %s/@NAME@\n' "$DEST"
else
    bash "$TMP/@NAME@/install.sh"
fi
exit 0
__ADAPTIVE_PANEL_PAYLOAD__
'''.replace('@VERSION@', VERSION).replace('@DIGEST@', digest).replace('@NAME@', NAME)
    installer = RELEASE / f'install-{NAME}.sh'
    installer.write_bytes(wrapper.encode('utf-8') + base64.encodebytes(payload))
    installer.chmod(0o755)
    source_name = NAME + '-source'
    source_zip = RELEASE / f'{source_name}.zip'
    write_zip(source_zip, [(path, f'{source_name}/{path.relative_to(ROOT).as_posix()}') for path in source_files()])
    (RELEASE / 'SHA256SUMS').write_text('\n'.join(f'{sha(f)}  {f.name}' for f in (runtime_zip, installer, source_zip)) + '\n')
    print(f'Runtime: {runtime_zip}')
    print(f'Installer: {installer}')
    print(f'Source: {source_zip}')


if __name__ == '__main__':
    main()
