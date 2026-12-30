# Contributing

Problem reports, translations and code are welcome, in English or Portuguese. For a problem report, follow [Report a problem](README.md#report-a-problem).

## Build

You need Node.js 20 or newer, and Python 3.

```bash
npm ci
```

```bash
npm run build
```

The extension is written in TypeScript in `src/`. The build puts the JavaScript that Cinnamon loads in `dist/`. Never edit `dist/` or `release/`: they are generated. To try the result, see [docs/INSTALL.md](docs/INSTALL.md).

| Folder | Contents |
| --- | --- |
| `src/` | The extension. `extension.ts` is the entry point and connects the other modules |
| `resources/` | Metadata, settings schema, settings window (Python), installer and diagnostics |
| `types/` | Types for Cinnamon and for the modules |
| `configs/` | One strict TypeScript configuration per module |
| `po/` | Translations |
| `tests/` | Automated tests |
| `tools/` | Build, packaging and release checks |
| `spices-assets/` | Icon (`icon.png`, drawn from `icon.svg`) and screenshot for Cinnamon Spices |
| `docs/` | Technical documentation |

## Change the code

1. Write a test that fails because of the problem, then fix it.
2. Run `npm test`. See [docs/TESTING.md](docs/TESTING.md) for smaller runs and for the checks in a real session.
3. Add a line to `CHANGELOG.md` when users can notice the change.
4. List new files in `tools/source-files.txt`.

What the project expects:

- With an option off, Cinnamon and the theme decide. Turning the extension off returns every panel to its native state.
- No periodic polling. React to signals, and do nothing when nothing changed.
- Do not replace Cinnamon methods globally when one panel is enough, and restore whatever was replaced.
- Keep 6.6 and 6.8 working. If a change depends on the version, detect the feature instead of comparing version numbers.
- Never discard a user's settings. A damaged file is left untouched.
- Text that users see is written in English and goes through gettext. See [docs/TRANSLATING.md](docs/TRANSLATING.md).

By contributing you agree that your work is distributed under GPL-3.0-or-later.
