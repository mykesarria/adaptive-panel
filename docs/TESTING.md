# Adaptive Panel 3.6.1 - testing

## Automated tests

```bash
npm test
```

Runs the source audit, the build and every test that needs no display server. It is the check to run before proposing a change.

| Command | What it covers |
| --- | --- |
| `npm run typecheck` | Strict TypeScript, module by module |
| `node tests/test-extension.js` | The whole extension against a simulated Cinnamon. `AP_TEST_FILTER="text"` runs only the tests whose name contains the text |
| `npm run test:settings-ui` | Settings window: profiles, presets, saving, import and error messages |
| `npm run test:performance` | Work that must not happen: repeated styles, redraws and full passes |
| `npm run test:render` | Real drawing with CJS and Cairo |
| `npm run test:shader` | The window corner shader on Mesa |
| `npm run test:stress` | Long random sequences of desktop events |
| `npm run test:i18n` | Translation catalogs |
| `npm run ci` | Everything above except the stress test, plus packaging, installation and the release checks |

The simulated Cinnamon follows the 6.6 and 6.8 contracts, but it does not draw a panel. A change in geometry, style or animation also needs a real session.

## In a real session

```bash
npm run test:session
```

Opens and closes its own test windows, enters and leaves Overview, and reports pauses, memory and leftovers. Run it with the extension on and off and compare.

Check by hand, on X11 and Wayland, what your change touches:

- turning the extension off and on returns every panel to its native look;
- adding, moving and removing panels and applets, in and out of panel edit mode;
- auto-hide and intelligent hide with a floating panel;
- Overview, Expo, workspace switches and Show Desktop;
- maximized and fullscreen windows;
- connecting and disconnecting a monitor;
- **Looking Glass** (`Alt+F2`, `lg`) shows no new errors from the extension.

## What was tested

| System | Session | Machine |
| --- | --- | --- |
| Linux Mint 27, Cinnamon 6.8.7 | X11 and Wayland | All-in-one with an i3-7100U and Intel graphics, two monitors |
| Linux Mint 22.3, Cinnamon 6.6.9 | X11 | Desktop with an AMD A10-9700 and a hard disk |
| LMDE 7, Cinnamon 6.6.9 | X11 | Laptop with Intel graphics, two monitors, daily use |

Planned testing ended with 3.6.1. Suspend and resume was tested by the maintainer on Linux Mint 27, with no problems found. Not covered: NVIDIA graphics with the current version, and distributions other than Linux Mint and LMDE. The results are in the [archive](archive), mainly [the final package on the three machines](archive/2026-12-30-tres-maquinas.md), [3.6.1 on Linux Mint 27](archive/2026-12-28-mint-27-versao-final.md), [window corners and Wayland](archive/2026-12-23-cantos-e-wayland.md) and the [test log](archive/registro-de-testes.md).
