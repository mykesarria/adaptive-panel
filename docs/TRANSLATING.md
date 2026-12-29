# Translating Adaptive Panel

Adaptive Panel uses GNU gettext with the domain `adaptive-panel@mykesarria`.

English (US) is the source language. Current maintained catalogs are Brazilian Portuguese (`pt_BR`) and Spanish (`es`).

## Refresh the template

```bash
python3 tools/i18n.py pot
```

The canonical template is:

```text
po/adaptive-panel@mykesarria.pot
```

## Validate maintained translations

```bash
python3 tools/i18n.py check
```

All source messages must have non-empty translations in the maintained `pt_BR.po` and `es.po` catalogs.

## Build catalogs locally

```bash
python3 tools/i18n.py compile --output /tmp/adaptive-panel-locale
```

The tool uses only Python's standard library; external `msgfmt` is not required by the project build.

## Translation rules

- Add new user-visible UI text in English.
- Translate complete sentences rather than concatenating sentence fragments.
- Never translate persistent setting keys, enum/storage values, UUIDs or profile JSON fields.
- Keep `%s` / `%d` placeholders intact and preserve their meaning.
- Update `po/LINGUAS` when a new maintained locale is added.

## Runtime language selection

Adaptive Panel does not provide a manual language selector. GNU gettext selects the translation automatically from the Cinnamon session/system locale (`LANGUAGE`, `LC_ALL`, `LC_MESSAGES`, `LANG`). If no maintained catalog matches, the original English source string is used as the fallback.
