# Publication roadmap

Current version: **3.6.1**

Planned development and testing for the first public release are finished. From here on, changes are fixes for problems reported by users.

## Done

- Public identity `adaptive-panel@mykesarria`, GPL-3.0-or-later license, English, Brazilian Portuguese and Spanish.
- Linux Mint 27 (Cinnamon 6.8) on X11 and Wayland, and Cinnamon 6.6 on X11. Details in [TESTING](TESTING.md).
- **Fit to content** and **Window corners** are stable. Window corners stays off by default.
- Package for Cinnamon Spices, checked with the official `validate-spice`.
- User and contributor documentation.

## To publish

1. Publish the source repository, so that the address in the package opens.
2. Copy `release/spices/adaptive-panel@mykesarria` to a branch of a fork of `linuxmint/cinnamon-spices-extensions` and run `./validate-spice adaptive-panel@mykesarria` there.
3. Open the pull request. Say that the JavaScript is generated from TypeScript and link the source code as a reference for the reviewers.

## Known limits

- Wayland on Cinnamon 6.6 is experimental, as in Cinnamon itself.
- Other distributions with Cinnamon were not tested.

## Rules that stay

- `cinnamon-version` only lists versions that were tested.
- A published version never changes; every correction gets a new number. See [VERSIONING](VERSIONING.md).

The decisions made on the way to 3.6.1 are in the [old roadmap](archive/roadmap-ate-a-3.6.1.md).
