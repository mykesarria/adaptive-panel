# Adaptive Panel 3.6.1 - development installation

Most people should install the extension from **System Settings → Extensions**. This page is for testing a build of this repository.

## Install

You need Node.js 20 or newer, and Python 3. Cinnamon must be 6.6 or 6.8.

```bash
npm ci
```

```bash
npm run build && npm run package:artifacts
```

```bash
bash release/install-adaptive-panel-v3.6.1.sh
```

Run the installer as the user of the Cinnamon session, without `sudo`. It keeps your settings and backs up the previous copy in `~/.local/state/adaptive-panel/backups`. If you used the old development version (`adaptive-panel-transparency@local`), its settings are copied and its folder goes to the backup.

Then turn the extension on in **System Settings → Extensions**. If an older copy was already running, turn it off and on; if the version does not change, log out and back in. On Wayland, restarting Cinnamon ends the session.

`bash release/install-adaptive-panel-v3.6.1.sh --extract-only FOLDER` only unpacks the files, so that you can read them first.

## Diagnostics

The installer also adds a script that gathers the session type, the settings, the live state of the panels and the related log messages. Its output is in Portuguese.

```bash
bash "${XDG_DATA_HOME:-$HOME/.local/share}/cinnamon/extensions/adaptive-panel@mykesarria/diagnose.sh"
```

The state comes from Cinnamon over D-Bus. Only when that is not available does the extension write a summary to `$XDG_RUNTIME_DIR/adaptive-panel@mykesarria-state.json`.
