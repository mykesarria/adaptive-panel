#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
"""Adaptive Panel release-contract validation.

Modes:
  source                 Validate SemVer and all source-of-truth version markers.
  artifacts              Validate generated BUILD metadata, artifact names and hashes.
  tag <vX.Y.Z[-pre][+b]> Validate a Git tag against package.json.
"""
from __future__ import annotations

from pathlib import Path
import hashlib
import json
import re
import sys
import zipfile

from release_meta import ROOT, UUID, SEMVER_RE, source_files


def fail(message: str) -> None:
    raise SystemExit(f'RELEASE CHECK FAILED: {message}')


def read_json(path: Path):
    try:
        return json.loads(path.read_text(encoding='utf-8'))
    except Exception as exc:
        fail(f'cannot parse {path.relative_to(ROOT)}: {exc}')


def require_semver(value: str, label: str) -> re.Match[str]:
    match = SEMVER_RE.fullmatch(value)
    if not match:
        fail(f'{label} is not valid SemVer 2.0.0: {value!r}')
    return match


def semver_key(value: str):
    m = require_semver(value, 'version')
    core = tuple(int(m.group(i)) for i in (1, 2, 3))
    prerelease = m.group(4)
    if prerelease is None:
        pre_key = (1,)
    else:
        ids = []
        for token in prerelease.split('.'):
            ids.append((0, int(token)) if token.isdigit() else (1, token))
        pre_key = (0, tuple(ids))
    return core, pre_key


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def package_version() -> str:
    return str(read_json(ROOT / 'package.json').get('version', ''))


def extract_one(pattern: str, text: str, label: str) -> str:
    match = re.search(pattern, text, re.MULTILINE)
    if not match:
        fail(f'cannot find {label}')
    return match.group(1)


def source_check() -> None:
    pkg = read_json(ROOT / 'package.json')
    version = str(pkg.get('version', ''))
    require_semver(version, 'package.json version')

    if pkg.get('license') != 'GPL-3.0-or-later':
        fail('package.json license must be GPL-3.0-or-later')
    if UUID not in (ROOT / 'resources' / 'metadata.json').read_text(encoding='utf-8'):
        fail('public UUID missing from metadata')

    lock = read_json(ROOT / 'package-lock.json')
    lock_versions = [str(lock.get('version', '')), str(lock.get('packages', {}).get('', {}).get('version', ''))]
    metadata = read_json(ROOT / 'resources' / 'metadata.json')
    installer = (ROOT / 'resources' / 'install.sh').read_text(encoding='utf-8')
    installer_version = extract_one(r'^VERSION="([^"]+)"$', installer, 'resources/install.sh VERSION')
    changelog = (ROOT / 'CHANGELOG.md').read_text(encoding='utf-8')
    changelog_version = extract_one(r'^## \[([^]]+)\]', changelog, 'latest CHANGELOG version')
    build = (ROOT / 'tools' / 'build.cjs').read_text(encoding='utf-8')
    base_version = extract_one(r"baseVersion:\s*'([^']+)'", build, 'tools/build.cjs baseVersion')
    roadmap = (ROOT / 'docs' / 'PUBLICATION-ROADMAP.md').read_text(encoding='utf-8')
    roadmap_version = extract_one(r'^Baseline atual:\s*\*\*([^*]+)\*\*$', roadmap, 'roadmap baseline')

    markers = {
        'package-lock.json version': lock_versions[0],
        'package-lock.json root package version': lock_versions[1],
        'resources/metadata.json version': str(metadata.get('version', '')),
        'resources/install.sh VERSION': installer_version,
        'CHANGELOG latest version': changelog_version,
        'PUBLICATION-ROADMAP baseline': roadmap_version,
    }
    for doc_name in ('README.md', 'README.pt-BR.md', 'docs/README-INSTALACAO.md', 'docs/API-REFERENCES.md', 'docs/TESTES.md'):
        doc = (ROOT / doc_name).read_text(encoding='utf-8')
        markers[f'{doc_name} heading'] = extract_one(
            r'^# Adaptive Panel ([^\s]+)', doc, f'{doc_name} version heading'
        )
    for label, actual in markers.items():
        if actual != version:
            fail(f'{label}={actual!r}, expected {version!r}')

    require_semver(base_version, 'BUILD baseVersion')
    if semver_key(base_version) >= semver_key(version):
        fail(f'baseVersion {base_version} must precede current version {version}')

    description = str(pkg.get('description', ''))
    if version not in description:
        fail('package.json description must identify the current version')

    required_scripts = {'check:release', 'check:artifacts', 'package:artifacts', 'ci'}
    scripts = pkg.get('scripts', {})
    missing = sorted(required_scripts.difference(scripts))
    if missing:
        fail(f'package.json missing release scripts: {missing}')

    required_files = [
        ROOT / 'docs' / 'VERSIONING.md',
        ROOT / '.github' / 'workflows' / 'ci.yml',
        ROOT / '.github' / 'workflows' / 'release-gate.yml',
    ]
    for path in required_files:
        if not path.is_file():
            fail(f'missing release-engineering file: {path.relative_to(ROOT)}')

    for workflow in required_files[1:]:
        text = workflow.read_text(encoding='utf-8')
        if 'pull_request_target:' in text:
            fail(f'{workflow.name} must not use pull_request_target')
        if 'contents: write' in text:
            fail(f'{workflow.name} must not request contents: write')
        for token in ('actions/checkout@v7', 'actions/setup-node@v7', 'actions/setup-python@v7'):
            if token not in text:
                fail(f'{workflow.name} missing current CI action contract: {token}')

    print(f'OK release source contract: {version} (base {base_version}) is SemVer-consistent across source markers')


def parse_checksum_file(path: Path) -> dict[str, str]:
    result: dict[str, str] = {}
    for line in path.read_text(encoding='utf-8').splitlines():
        if not line.strip():
            continue
        try:
            digest, name = line.split(None, 1)
        except ValueError:
            fail(f'malformed checksum line in {path.name}: {line!r}')
        name = name.strip()
        if name.startswith('*'):
            name = name[1:]
        if not re.fullmatch(r'[0-9a-f]{64}', digest):
            fail(f'invalid SHA-256 in {path.name}: {digest!r}')
        if name in result:
            fail(f'duplicate checksum entry in {path.name}: {name}')
        result[name] = digest
    return result


def verify_checksum_manifest(path: Path, expected_names: set[str]) -> None:
    entries = parse_checksum_file(path)
    if set(entries) != expected_names:
        fail(f'{path.name} entries {sorted(entries)} != expected {sorted(expected_names)}')
    for name, digest in entries.items():
        artifact = path.parent / name
        if not artifact.is_file():
            fail(f'{path.name} references missing artifact {name}')
        actual = sha256(artifact)
        if actual != digest:
            fail(f'{name} checksum mismatch: {actual} != {digest}')


def artifacts_check() -> None:
    version = package_version()
    require_semver(version, 'package.json version')
    release = ROOT / 'release'
    dist = ROOT / 'dist'
    build_json = read_json(dist / 'BUILD.json')
    metadata = read_json(dist / UUID / 'metadata.json')
    if build_json.get('version') != version:
        fail('dist/BUILD.json version mismatch')
    if metadata.get('version') != version or metadata.get('uuid') != UUID:
        fail('dist runtime metadata version/UUID mismatch')

    source_name = f'adaptive-panel-v{version}-source.zip'
    runtime_name = f'adaptive-panel-v{version}.zip'
    installer_name = f'install-adaptive-panel-v{version}.sh'
    spice_name = f'{UUID}-spice-v{version}.zip'
    verify_checksum_manifest(release / 'SHA256SUMS', {runtime_name, installer_name, source_name})
    verify_checksum_manifest(release / 'SPICE-SHA256SUMS', {spice_name})

    with zipfile.ZipFile(release / runtime_name) as zf:
        names = set(zf.namelist())
        root = f'adaptive-panel-v{version}/'
        for wanted in (root + 'BUILD.json', root + UUID + '/metadata.json', root + UUID + '/extension.js'):
            if wanted not in names:
                fail(f'runtime zip missing {wanted}')
        build_inside = json.loads(zf.read(root + 'BUILD.json'))
        if build_inside.get('version') != version:
            fail('runtime zip BUILD.json version mismatch')

    with zipfile.ZipFile(release / source_name) as zf:
        names = set(zf.namelist())
        root = f'adaptive-panel-v{version}-source/'
        expected = {root + path.relative_to(ROOT).as_posix() for path in source_files()}
        if names != expected or len(names) != len(zf.namelist()):
            fail('source zip entries do not match tools/source-files.txt')
        for wanted in (root + 'package.json', root + 'docs/VERSIONING.md', root + '.github/workflows/ci.yml', root + '.github/workflows/release-gate.yml'):
            if wanted not in names:
                fail(f'source zip missing {wanted}')
        pkg_inside = json.loads(zf.read(root + 'package.json'))
        if pkg_inside.get('version') != version:
            fail('source zip package version mismatch')

    with zipfile.ZipFile(release / spice_name) as zf:
        root = f'{UUID}/'
        names = set(zf.namelist())
        for wanted in (root + 'info.json', root + 'screenshot.png', root + f'files/{UUID}/metadata.json'):
            if wanted not in names:
                fail(f'Spice zip missing {wanted}')
        spice_meta = json.loads(zf.read(root + f'files/{UUID}/metadata.json'))
        if spice_meta.get('version') != version:
            fail('Spice metadata version mismatch')

    print(f'OK release artifact contract: names, embedded versions and SHA-256 manifests agree on {version}')


def tag_check(tag: str) -> None:
    version = package_version()
    expected = 'v' + version
    if tag != expected:
        fail(f'Git tag {tag!r} does not match package version; expected {expected!r}')
    require_semver(tag[1:], 'Git tag version')
    print(f'OK release tag contract: {tag}')


def main() -> None:
    mode = sys.argv[1] if len(sys.argv) > 1 else 'source'
    if mode == 'source' and len(sys.argv) == 2:
        source_check()
    elif mode == 'artifacts' and len(sys.argv) == 2:
        artifacts_check()
    elif mode == 'tag' and len(sys.argv) == 3:
        tag_check(sys.argv[2])
    else:
        fail('usage: release_check.py source | artifacts | tag v<version>')


if __name__ == '__main__':
    main()
