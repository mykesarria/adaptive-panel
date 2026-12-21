#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
"""Adaptive Panel gettext catalog tooling using only the Python standard library."""

from __future__ import annotations

import argparse
import ast
import json
from pathlib import Path
import re
import struct

ROOT = Path(__file__).resolve().parent.parent
DOMAIN = "adaptive-panel@mykesarria"
PO_DIR = ROOT / "po"


def maintained_locales() -> list[str]:
    linguas = PO_DIR / "LINGUAS"
    locales: list[str] = []
    for raw in linguas.read_text(encoding="utf-8").splitlines():
        locale = raw.strip()
        if locale and not locale.startswith("#"):
            locales.append(locale)
    if not locales:
        raise SystemExit("po/LINGUAS does not declare any maintained locale")
    return locales


def _json_string(value: str) -> str:
    return json.dumps(value, ensure_ascii=False)


def _extract_schema_strings(path: Path) -> list[str]:
    data = json.loads(path.read_text(encoding="utf-8"))
    out: list[str] = []

    def walk(value):
        if isinstance(value, dict):
            for key in ("title", "description", "tooltip"):
                text = value.get(key)
                if isinstance(text, str) and text.strip():
                    out.append(text)
            options = value.get("options")
            if isinstance(options, dict):
                out.extend(label for label in options if isinstance(label, str) and label.strip())
            for child in value.values():
                walk(child)
        elif isinstance(value, list):
            for child in value:
                walk(child)

    walk(data)
    return out


def _extract_metadata_strings(path: Path) -> list[str]:
    data = json.loads(path.read_text(encoding="utf-8"))
    return [str(data[key]) for key in ("name", "description") if data.get(key)]


def _extract_python_strings(path: Path) -> list[str]:
    tree = ast.parse(path.read_text(encoding="utf-8"), filename=str(path))
    out: list[str] = []
    for node in ast.walk(tree):
        if not isinstance(node, ast.Call) or not node.args:
            continue
        if isinstance(node.func, ast.Name) and node.func.id == "_":
            arg = node.args[0]
            if isinstance(arg, ast.Constant) and isinstance(arg.value, str):
                out.append(arg.value)
    return out


def _extract_typescript_strings(path: Path) -> list[str]:
    source = path.read_text(encoding="utf-8")
    pattern = re.compile(r'(?<![\w.])_\(\s*("(?:\\.|[^"\\])*")\s*\)')
    return [json.loads(match.group(1)) for match in pattern.finditer(source)]


def messages() -> list[str]:
    collected: list[str] = []
    collected += _extract_metadata_strings(ROOT / "resources" / "metadata.json")
    collected += _extract_schema_strings(ROOT / "resources" / "settings-schema.json")
    collected += _extract_python_strings(ROOT / "resources" / "settingsPage.py")
    for path in sorted((ROOT / "src").glob("*.ts")):
        collected += _extract_typescript_strings(path)
    return list(dict.fromkeys(text for text in collected if text.strip()))


def write_pot(path: Path) -> None:
    header = [
        "Project-Id-Version: Adaptive Panel\n",
        "Report-Msgid-Bugs-To: https://github.com/mykesarria/adaptive-panel/issues\n",
        "POT-Creation-Date: 2026-09-18 00:00+0000\n",
        "MIME-Version: 1.0\n",
        "Content-Type: text/plain; charset=UTF-8\n",
        "Content-Transfer-Encoding: 8bit\n",
    ]
    lines = [
        "# Adaptive Panel translation template.",
        "# SPDX-License-Identifier: GPL-3.0-or-later",
        "msgid \"\"",
        "msgstr \"\"",
    ]
    lines += [_json_string(item) for item in header]
    for text in messages():
        lines += ["", f"msgid {_json_string(text)}", 'msgstr ""']
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("\n".join(lines) + "\n", encoding="utf-8")


def parse_po(path: Path) -> dict[str, str]:
    entries: dict[str, str] = {}
    current: dict[str, str] = {}
    field: str | None = None

    def flush():
        nonlocal current, field
        if "msgid" in current and "msgstr" in current:
            entries[current["msgid"]] = current["msgstr"]
        current = {}
        field = None

    for raw in path.read_text(encoding="utf-8").splitlines() + [""]:
        line = raw.strip()
        if not line:
            flush()
            continue
        if line.startswith("#"):
            continue
        if line.startswith("msgid "):
            field = "msgid"
            current[field] = ast.literal_eval(line[6:].strip())
            continue
        if line.startswith("msgstr "):
            field = "msgstr"
            current[field] = ast.literal_eval(line[7:].strip())
            continue
        if line.startswith('"') and field:
            current[field] += ast.literal_eval(line)
    return entries


def check_catalog(path: Path) -> None:
    catalog = parse_po(path)
    expected = set(messages())
    missing = sorted(expected - set(catalog))
    empty = sorted(text for text in expected if not catalog.get(text, "").strip())
    if missing or empty:
        detail = []
        if missing:
            detail.append("missing: " + ", ".join(repr(x) for x in missing[:8]))
        if empty:
            detail.append("untranslated: " + ", ".join(repr(x) for x in empty[:8]))
        raise SystemExit(f"{path.name}: " + "; ".join(detail))


def write_mo(po_path: Path, mo_path: Path) -> None:
    catalog = parse_po(po_path)
    # GNU gettext catalogs are byte-sorted by msgid.
    pairs = sorted((msgid.encode("utf-8"), msgstr.encode("utf-8")) for msgid, msgstr in catalog.items())
    count = len(pairs)
    header_size = 7 * 4
    originals_table = header_size
    translations_table = originals_table + count * 8
    data_offset = translations_table + count * 8

    original_blob = bytearray()
    original_table: list[tuple[int, int]] = []
    for msgid, _ in pairs:
        original_table.append((len(msgid), data_offset + len(original_blob)))
        original_blob += msgid + b"\0"

    translation_offset = data_offset + len(original_blob)
    translation_blob = bytearray()
    translation_table: list[tuple[int, int]] = []
    for _, msgstr in pairs:
        translation_table.append((len(msgstr), translation_offset + len(translation_blob)))
        translation_blob += msgstr + b"\0"

    payload = bytearray(struct.pack("<7I", 0x950412DE, 0, count, originals_table, translations_table, 0, 0))
    for length, offset in original_table:
        payload += struct.pack("<2I", length, offset)
    for length, offset in translation_table:
        payload += struct.pack("<2I", length, offset)
    payload += original_blob + translation_blob
    mo_path.parent.mkdir(parents=True, exist_ok=True)
    mo_path.write_bytes(payload)


def compile_all(output: Path) -> None:
    for locale in maintained_locales():
        po = PO_DIR / f"{locale}.po"
        check_catalog(po)
        write_mo(po, output / locale / "LC_MESSAGES" / f"{DOMAIN}.mo")


def main() -> None:
    parser = argparse.ArgumentParser()
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("pot")
    sub.add_parser("check")
    compile_parser = sub.add_parser("compile")
    compile_parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()

    if args.command == "pot":
        write_pot(PO_DIR / f"{DOMAIN}.pot")
    elif args.command == "check":
        expected = set(messages())
        pot_entries = set(parse_po(PO_DIR / f"{DOMAIN}.pot")) - {""}
        missing_pot = sorted(expected - pot_entries)
        stale_pot = sorted(pot_entries - expected)
        if missing_pot or stale_pot:
            detail = []
            if missing_pot:
                detail.append("POT missing: " + ", ".join(repr(x) for x in missing_pot[:8]))
            if stale_pot:
                detail.append("POT stale: " + ", ".join(repr(x) for x in stale_pot[:8]))
            raise SystemExit("; ".join(detail))
        locales = maintained_locales()
        for locale in locales:
            check_catalog(PO_DIR / f"{locale}.po")
        print(f"OK gettext catalogs: {len(expected)} source messages; {'/'.join(locales)} complete; POT synchronized")
    elif args.command == "compile":
        compile_all(args.output)
        print(f"OK gettext MO catalogs: {args.output}")


if __name__ == "__main__":
    main()
