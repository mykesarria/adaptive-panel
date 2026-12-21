#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later

from pathlib import Path
from contextlib import contextmanager
import gettext
import os
import importlib.util
import json
import shutil
import tempfile

ROOT = Path(__file__).resolve().parent.parent
DOMAIN = "adaptive-panel@mykesarria"




@contextmanager
def locale_environment(**values):
    keys = ("LANGUAGE", "LC_ALL", "LC_MESSAGES", "LANG")
    previous = {key: os.environ.get(key) for key in keys}
    try:
        for key in keys:
            os.environ.pop(key, None)
        for key, value in values.items():
            if value is not None:
                os.environ[key] = value
        yield
    finally:
        for key in keys:
            os.environ.pop(key, None)
        for key, value in previous.items():
            if value is not None:
                os.environ[key] = value


def translated_from_environment(localedir, text, **environment):
    with locale_environment(**environment):
        return gettext.translation(
            DOMAIN, localedir=str(localedir), fallback=True
        ).gettext(text)


def load_tool():
    spec = importlib.util.spec_from_file_location("adaptive_panel_i18n_tool", ROOT / "tools/i18n.py")
    module = importlib.util.module_from_spec(spec)
    assert spec and spec.loader
    spec.loader.exec_module(module)
    return module


def main():
    tool = load_tool()
    source_messages = tool.messages()
    assert len(source_messages) >= 100
    assert len(source_messages) == len(set(source_messages))

    schema_text = (ROOT / "resources/settings-schema.json").read_text(encoding="utf-8")
    for old in ("Opacidade normal", "Geometria", "Comportamento", "Mostrar atalho"):
        assert old not in schema_text, f"non-English source UI string remained in schema: {old}"

    settings_page = (ROOT / "resources/settingsPage.py").read_text(encoding="utf-8")
    assert 'I18N_DOMAIN = "adaptive-panel@mykesarria"' in settings_page
    assert 'gettext.translation(' in settings_page
    assert '_translate_schema_display_strings' in settings_page

    runtime_i18n = (ROOT / "src/i18n.ts").read_text(encoding="utf-8")
    assert 'Gettext.bindtextdomain' in runtime_i18n
    assert 'Gettext.dgettext' in runtime_i18n

    assert tool.maintained_locales() == ["pt_BR", "es"]
    for locale in tool.maintained_locales():
        tool.check_catalog(ROOT / "po" / f"{locale}.po")
    pot_ids = set(tool.parse_po(ROOT / "po" / f"{DOMAIN}.pot")) - {""}
    assert pot_ids == set(source_messages), "POT must exactly match extracted source messages"

    with tempfile.TemporaryDirectory(prefix="adaptive-panel-i18n-") as temp:
        out = Path(temp)
        tool.compile_all(out)
        expected = {
            "pt_BR": ("Personalizar painel", "Opacidade"),
            "es": ("Personalizar panel", "Opacidad"),
        }
        for locale, (menu, opacity) in expected.items():
            mo = out / locale / "LC_MESSAGES" / f"{DOMAIN}.mo"
            assert mo.is_file()
            with mo.open("rb") as handle:
                tr = gettext.GNUTranslations(handle)
            assert tr.gettext("Customize panel") == menu
            assert tr.gettext("Opacity") == opacity
            assert tr.gettext("Adaptive Panel") == "Adaptive Panel"

        # Runtime language selection is delegated to gettext/system locale.
        assert translated_from_environment(out, "Customize panel", LANGUAGE="pt_BR.UTF-8") == "Personalizar painel"
        assert translated_from_environment(out, "Customize panel", LANGUAGE="es_ES.UTF-8") == "Personalizar panel"
        assert translated_from_environment(out, "Customize panel", LANGUAGE="fr_FR.UTF-8") == "Customize panel"
        assert translated_from_environment(out, "Customize panel", LANGUAGE="pt_BR", LC_ALL="es_ES.UTF-8") == "Personalizar painel"
        assert translated_from_environment(out, "Customize panel", LC_ALL="es_ES.UTF-8") == "Personalizar panel"

    metadata = json.loads((ROOT / "resources/metadata.json").read_text())
    assert metadata["uuid"] == DOMAIN
    assert metadata["description"] in source_messages
    print(f"OK gettext: {len(source_messages)} English source strings; pt_BR/es complete; system-locale selection and English fallback verified")


if __name__ == "__main__":
    main()
