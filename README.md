# Adaptive Panel 3.6.1

Adaptive Panel is an event-driven Cinnamon extension for per-panel opacity, geometry, floating offsets, rounded styling and adaptive behavior, while preserving native-interaction ownership.

## 3.6.1 — Fixes and lighter panel updates

- A new panel no longer starts with the look of a removed one. The saved values are kept and come back when you turn customization on again.
- A notification appears when the saved settings cannot be read. The file is left untouched.
- Window buttons of the classic Window List use the theme's own colour when they have rounded backgrounds and no indicators.
- A fit-to-content dock now shrinks when an applet in its centre gets smaller.
- A panel moved during panel edit mode takes its right size at once, without covering its neighbour.
- On Wayland, a floating dock hides again after the pointer leaves through the gap at the screen edge.
- “Open Process Manager” works on Linux Mint 27, with its new Superlight system monitor.
- **Lighter:** on a real panel, the most common update takes about 40% less time.

See `CHANGELOG.md` and `docs/audits/AUDITORIA-CODIGO-3.6.0.md`.

## 3.6.0 — Linux Mint 27 and stable docks

- **Linux Mint 27 / Cinnamon 6.8:** validated on Wayland on real hardware running Cinnamon 6.8.7. Coverage includes profiles, panel editing, new applets, Overview and Expo, touchpad gestures, auto-hide and intellihide, maximized and fullscreen windows, position and height changes, persistence and installation. Fit to content now counts the panel border, which Cinnamon 6.8.5+ takes out of the applet area.
- **Fit to content is now stable.** It is the mode for a centered, content-sized dock-style panel. It was checked frame by frame: the length follows applets that are added, removed or change width within 3 frames, without the panel moving, including with auto-hide and intellihide. An empty dock stays visible as a clickable square and grows into a drop target in panel edit mode.
- **Lighter on low-end PCs:** dragging or resizing a window no longer runs a panel sync on every frame; the panel is only re-evaluated when the window starts or stops touching it. On an i3-7100U the extension's extra CPU while dragging fell from about 10 to under 2 points of one core.
- The installer and diagnostic no longer tell users to restart Cinnamon, which ends the session on Wayland.

See `CHANGELOG.md` and `docs/audits/AUDITORIA-MINT-27-WAYLAND-6.8.7.md`.

## Window indicators

Each panel profile can opt into custom indicators for Cinnamon's Window List and Grouped Window List from the **Style** tab. The option is disabled by default, leaving the Cinnamon theme untouched. When enabled, focused and open-only windows have independent styles, colors and opacity; either color can be custom or derived from the application icon. Thickness, length and seven styles are available: Dots, Squares, Dashes, Segmented, Solid, Ciliora and Metro. Vertical panels are supported, and grouped applications display up to four window markers.

## Platform status

- Cinnamon 6.6.x / X11: validated.
- Linux Mint 27 / Cinnamon 6.8.7 / Wayland: stable, validated on real hardware. Suspend and resume has not been tested yet.
- Cinnamon 6.6.9 / Wayland: works, but stays experimental, as Cinnamon itself labels that session.
- Linux Mint 27 / Cinnamon 6.8.7 / X11: validated on real hardware. Suspend and resume has not been tested yet.
- Window Corners: stable on X11 and Wayland, off by default. A rounded window that keeps changing, such as a video, can double the work of the graphics card. Still windows, and windows hidden behind a maximized or full-screen one, cost almost nothing.

The public UUID is `adaptive-panel@mykesarria`. Source repository: `https://github.com/mykesarria/adaptive-panel`.

License: GPL-3.0-or-later. English is the source language; gettext catalogs currently include Brazilian Portuguese and Spanish.

### Background rounding

In **Style → Item backgrounds**, **Application background radius** rounds the
whole application button/hover, independently of custom indicators. **Panel item
background radius** controls menu, calendar, applet and tray button backgrounds.
The application slider follows the selected panel’s effective maximum radius
(half the common diameter that fits every application button); saved values above this limit
are preserved until edited. The item slider ranges from 0 to 64 px. Zero keeps the theme radius when custom indicators are
disabled. Application backgrounds progressively shorten their longer dimension,
reaching an exact circle around the original icon. Native icon size, scale, pivot, allocation and click areas are preserved. Background
centres include nested icon containers, and their diameter does not shrink when
the icon centre is offset. Canvas follows the final background allocation, independently of the button
size requested before theme margins are applied, so the circle and its centre
remain correct after layout and animation. The background follows the
icon throughout hover animations and the return, including neighbouring icons in
Ripple/Plank and zero-radius backgrounds. Only the background is clipped in Cairo to the
complete panel contour during animation, preserving the indicator/app colour; the icon remains free to move outside.
Applet/tray backgrounds retain their full native width and height, rounding only
the corners, including wide calendar/text applets.
**Corners → Corner radius** controls the panel's outer contour separately; content
near its corners is clipped to that contour without changing the item radius.

RC interaction fixes keep left/middle clicks free from synchronous panel geometry
repair, exclude hover/indicator decorations from native picking and DND, and apply
radius-only customisation to newly added items. Native-height overrides require a
saved restore baseline, and popup anchoring tolerates monitor removal. See docs/TESTES.md
for the remaining real-session release checks; automated tests are not Stable sign-off.

Imported preferences keep the destination's native-height restoration references.
Those local references are omitted from exported preferences. With explicit overlap
control enabled and windows behind the panel disallowed, the visible panel band
remains reserved while the panel hides; native auto-hide without that override
keeps Cinnamon's own workarea policy.
