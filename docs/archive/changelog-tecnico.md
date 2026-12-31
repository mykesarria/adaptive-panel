# Technical changelog up to 3.6.1

All notable changes to Adaptive Panel are documented here. The project follows Semantic Versioning 2.0.0.

## [3.6.1] - 2026-12-28

- Run every cleanup step of `disable()` on its own. One step that failed used to stop the rest, leaving a customized panel, connected signals and bound settings until the end of the session.
- Undo a failed `enable()`. Cinnamon only logs the error and never calls `disable()` for it, so signals and timers of a half-started extension stayed active.
- Adjust a saved number outside the schema range to the nearest limit, and an option that no longer exists to its default, instead of refusing the whole settings file. Values of the wrong type, damaged JSON and unreadable panel profiles are still refused and never overwritten.
- Reconfigure only the window rounder when a window corner option changes. Each step of the radius and each letter of the exclusion list used to run a full pass over every panel.
- Write the state file only when the D-Bus endpoint is not available.
- Ask before a preset or a copy from another panel replaces values edited by hand. Switching between presets does not ask.
- A new panel no longer starts with the look of a removed one. Cinnamon gives a new panel the lowest free ID, so it used to inherit the saved profile of the panel that had owned it (opacity, thickness, dock shape), even on another monitor or edge. Removing a panel now turns its profile off and keeps the values, so turning customization back on restores them. Moving a panel or unplugging its monitor changes nothing. This replaces the per-ID activation contract from phase 3.
- Warn when the saved settings cannot be read. The extension already kept the file untouched and left every panel native, but it said nothing and logged "using defaults", which was not true.
- Find window buttons in one walk that stops at each button, instead of listing every actor in the panel and testing each one. On an isolated Cinnamon 6.6.9 session the median cost fell 48% for content passes and 28% for style and window passes, with identical actor state in six profiles.
- Paint window buttons of the classic `window-list` applet with the theme's own colour when they have rounded backgrounds and no indicators. St rejects a null inline style, the error was swallowed, and the focused button kept the indicator's blue. The same change removes the `cr_parser_new_from_buf` warnings logged each time the extension was enabled.
- Shrink a fit-to-content dock when an applet in its centre zone gets smaller. The centre zone fills the space the ends leave, so its allocation did not change, no signal was emitted and the dock kept the old length until something else triggered an update. The panel's own layout calculation now reports a content length that no longer fits, once per change and without extra work while idle. On an isolated Cinnamon 6.6.9 session, 102 of 150 size steps were missed before and none of 75 after.
- Settle a panel moved during panel edit mode right away. The update waited for edit mode to end, so a moved dock stayed at full length and could cover part of a vertical neighbour.
- Hide a floating dock on Wayland after the pointer leaves through the gap between the dock and the screen edge. The gap is not an actor, so Clutter sends no leave event from it, and the pointer watch that covers this only ran on X11. The dock stayed visible until the pointer touched it again. Found and verified on Linux Mint 27 (Cinnamon 6.8.7).
- Keep the settings file when the disk is full. GLib puts the truncated copy in place when a write fails, so a change made on a full disk emptied the saved settings. The extension and the settings window now refuse the change and leave the previous file untouched.
- Warn also when only the panel profiles inside the settings file are unreadable. The panels stayed native and nothing told the user.
- Stop redoing every panel decoration when Overview opens and closes and nothing changed. The passes still place the panels, and decorate when the panel mode changes or something asked for it. On an i3-7100U with Linux Mint 27 (X11) each pass fell from 23-33 ms to 6-10 ms.
- Stop redrawing the whole panel when a window opens, closes or is minimized; only the window buttons are checked. While minimizing and restoring windows on the same laptop, pauses above 25 ms fell from 8 to 2, the same as with the extension off. A workspace switch now decorates only the panels that changed.
- Make workspace switches as smooth as with the extension off. Cinnamon hides the window buttons of the other workspaces; they now keep their decoration instead of losing it and getting it back, and each button background is painted once per pass. On the same laptop, pauses above 25 ms in the same switches fell from 8 to 4, the number measured without the extension.
- Stop a fit-to-content dock from growing too far and shrinking back when a window opens or the workspace changes on Cinnamon 6.8. Its window list shows a scroll arrow until the dock fits, and the dock counted the arrow in its length.
- Keep the icons centred when a panel has a border. The border pushed the window list off centre by up to its own width, on Cinnamon 6.6 and, at thicknesses that the icons fill, on 6.8. It is now painted around the icons.
- Do not import Python modules from the current folder in the installer and in `diagnose.sh`. A file named `json.py` in the folder they were started from, such as Downloads, would have been executed. Packages up to 3.6.0 have this flaw.
- Say that an import file is invalid when it is nested too deeply, instead of doing nothing.
- Bring back “Open Process Manager” in the panel menu on Linux Mint 27, which replaced GNOME System Monitor with Superlight. The shortcut opens Superlight on the page used last and still uses GNOME System Monitor where Superlight is not installed.
- Promote Window Corners from experimental to stable. It stays off by default. The evidence is in `docs/archive/2026-12-23-cantos-e-wayland.md`.
- Classify Wayland as stable on Cinnamon 6.8, where Linux Mint declares it fully supported and the session lost its “(Experimental)” label. On Cinnamon 6.6 it stays experimental, as upstream labels it there.
- Leave the straight edges of a rounded window untouched. The antialiasing was wider than one pixel and darkened the last row of pixels on all four sides by about 5%. It now follows the physical pixel, also on HiDPI.
- Round tiled windows when “Skip tiled windows” is off. Cinnamon reports a tiled window as vertically maximized, so “Skip maximized windows” won and the switch did nothing with the default settings.
- Make rounded windows cheaper for the processor. Every paint read two matrices through introspection to find an area that rarely changes; it is now kept until the texture changes. On a laptop with Linux Mint 27, the processor time the effect adds fell from 106 to 57 ms per second with eight windows open and one repainting.
- Do not round windows that nobody can see. Cinnamon skips windows hidden behind a maximized or full-screen one, but always draws a window that has an effect. On the same laptop, six rounded windows behind a full-screen video took it from 60 to 35 frames per second; it now stays at 60, with the same graphics load as without the option. The corners come back as soon as a window shows up again, and in the Overview and Expo miniatures.
- Round at most two more windows per frame. The first frame of each new effect is slow, and showing several windows at once stalled the animation.
- Stop freezing the panel while its thickness is dragged. Every step saved the settings file twice and waited for the disk: on a PC with a hard disk each step took 0.37 s, up to 1.2 s, and Cinnamon's own height slider was slow too. The file is now saved when the drag starts and when it rests, and the original height still comes back if Cinnamon crashes in between.
- Measure and paint the window buttons once when they return to the panel. Each button used to measure and paint all the others during the layout. On the same PC the layout of that frame fell from 31-33 ms to 6-12 ms.
- Keep the whole shadow of a rounded window on Cinnamon 6.6. The shadow above and on the left of the window disappeared, because Cinnamon begins the texture of an effect at the window instead of where its shadow begins.
- Move the icons once when the pointer goes from one dock button to the next. Leaving a button sent every icon home and entering the next one sent them out again in the same instant; in the gap between two buttons they visibly dropped. The return now waits 100 ms while the pointer stays in the panel, and the indicators of a moving icon follow its shift instead of measuring the button on every frame. On an AMD A10-9700 with Linux Mint 27 (X11), pauses above 25 ms in three passes over the dock fell from 11-12 to 4-6.
- Stop touching applets and zones of a panel that was just removed. St logged "already disposed" criticals from the extension when a native hide or show timer fired late.
- The installer now refuses a package without `nativeAutohideBridge.js`; before, it installed an extension that could not load.
- Fix 1,259 documentation links that did not open on GitHub and add a check for broken links and local paths. See `docs/archive/2026-12-22-codigo.md`.
- Load the extension's own files through Cinnamon's native importer and drop `module.exports`, which Cinnamon 6.8 deprecates. One `require()` remains, used only on Cinnamon 6.6, where the native importer would keep the old files in memory after an update.
- Measure a hidden fit-to-content dock again when an applet lost a child. On Cinnamon 6.6, Clutter keeps the remembered size of a box when a child is removed while the panel is hidden, so a dock came back with the space of the closed window's button. The boxes of the applets now remember how many children they had at the last measurement, and ask for a new size only when the number changed. On Mint 22.3 the wrong length appeared in 6 of 6 tries before and in none of 6 after.
- Keep the reserved space of a panel that stays on its edge while another panel is added, removed or moved. Every reservation used to be destroyed at the start of the rebuild, so maximized windows went behind the panels and came back.
- Allocate the reserved band as soon as it changes. Cinnamon reads the bands before the next layout pass, when a new or thinner band still reported its old position, and maximized windows jumped for one frame.
- Follow Cinnamon's thickness slider at once, with the rectangle only. The dock used to defend its remembered rectangle until the rebuild and moved back and forth with every step. Style and reserved space still wait until the slider rests, and nothing moves while Cinnamon is creating a panel, because its panel list is incomplete then.
- Keep the last value of Cinnamon's thickness slider when it returns to the height it started from. The record of the height in place still held that value, so the change passed for one of ours, the profile kept the previous step and the rebuild wrote it back.
- Repair a panel that Cinnamon moves under a held button in panel edit mode after the release, instead of dropping the repair.
- Keep the length of a fit-to-content dock while Cinnamon builds its applets again after one is dropped. For 1.2 s after the list of applets changes, a longer content counts after two equal readings and a shorter one not at all.
- Return the icons of the hover effect with Clutter's own easing and one timer for all of them, instead of Cinnamon's `ease()`, which connects signals to every icon.
- Keep the numbers of the box delivered by `allocation-changed`, not the box. Muffin 6.6 passes memory that lives only during the signal and is written over by the next one, so the observer compared each new box with itself. While a panel slid back it took every change of an applet zone for none and skipped the update: after a change of thickness or border made with the dock hidden, the indicator kept the old width (4 of 18 reveals) or the clip of the button backgrounds stayed up to 4 px off (7 of 18). Cinnamon 6.8 has another signal and was not affected.
- Measure a button background from the icon's box when the icon has no size yet. After a thickness change the window list replaces the icons, and Clutter does not lay them out on a hidden panel. The centre then came from the width that the button asks for (12 px) instead of the one it has (54 px). When the thickness was set back before the panel returned, nothing changed size during the reveal and the background stayed 1 to 21 px off. It took a full or percentage-width panel and a quick change; reproduced on Cinnamon 6.6.9.
- Follow a replaced icon until it has a size. On a crowded panel the buttons are narrower than the icon (19 px for 48 px), so the icon's box does not give its centre, and on the way back only the icon changes size. The background stayed 14.5 px off. Found on a real panel with many applets.

## [3.6.0] - 2026-12-17

- Fix a fit-to-content panel keeping a stale length while hidden by auto-hide. Clutter does not allocate a hidden panel, so an applet that changed width there (grow or shrink) only emitted `queue-relayout`, which was not observed: the wrong length lasted until something else triggered a sync. The panel zones now report relayout requests while hidden, debounced, writing only when the length really changed. Reproduced and verified live on Cinnamon 6.8.7 Wayland; regression in `tests/test-extension.js`.
- Make the extension lighter while windows move, which matters on low-end PCs. Adaptive mode is on by default and used to run a full panel sync on every frame of a window drag or resize (about 60 passes per second, ~1 ms each on an i3-7100U, with nothing to change). A plain move or resize now only checks whether the window starts or stops touching a panel, and syncs only then; maximize/fullscreen changes, unknown frames, cross-monitor contact, native ownership and pending updates keep the full path. Window corner changes refresh only the debounced diagnostics instead of a sync pass per frame, window events no longer reconcile profiles, and the window tracker keeps plain copies of frame rectangles. Measured on Mint 27 / Cinnamon 6.8.7: the extension's cost while dragging a window fell from +10.1 to +1.8 CPU points of one core with the default-like profile and from +15.5 to +7.4 with every effect on; resizing fell to noise. See `docs/archive/2026-12-17-desempenho-mint-27.md`.
- Promote Fit to content from experimental to stable. An empty fit-to-content dock now keeps a visible, clickable square as long as the panel is thick, and grows to four times the thickness while the panel is edited so applets can be dropped on it; content longer than these floors is never padded. Verified live on Cinnamon 6.8.7 Wayland frame by frame (`dock68.py`, 30/30): applets added and removed, window-list width changes, live padding and height changes, auto-hide and intellihide with content changing while hidden, and an empty dock with both hide modes and in edit mode. Add regressions to `tests/test-geometry-engine.cjs`.
- Stop telling users to restart Cinnamon: on Wayland that ends the session. The installer now asks to log out and back in when the legacy instance is still loaded, and the diagnostic suggests disabling and enabling the extension first. See `docs/archive/2026-12-16-mint-27-wayland.md` (W687-05).
- Count the panel border in the fit-to-content length. Cinnamon 6.6 and 6.8.5+ (linuxmint/cinnamon d12a43f) allocate the applet zones inside the panel's border, so with a content padding smaller than the border Cinnamon compressed the zones by up to `2 × width` px. Verified on Linux Mint 27 Beta (Cinnamon 6.8.7, Muffin 6.8.9, Wayland): with a 4 px border and no padding the left zone received 337 of its 345 px before the fix and its full natural width after it. See `docs/archive/2026-12-16-mint-27-wayland.md`.
- Paint the panel background, border and shadow on a childless layer behind the applet zones on Cinnamon 6.6 panels (GenericContainer with an `allocate` signal); other panels keep the previous direct styling. A CSS write on the panel actor made St rebuild the theme node of every applet below it and Cinnamon re-run its panel resize; the same write on the layer costs about 0.2 ms instead of 9-25 ms. The panel actor keeps only a transparent shell (native inline CSS, border widths and, when Cinnamon clips an auto-hiding panel next to another monitor, the shadow extent), which no longer changes between desktop and Overview. Measured live A/B with Modern Overview on Cinnamon 6.6.9/X11 (alternating builds, 16 openings and 20 closings each): the deferred Overview style pass dropped from 70 to 43 ms median and the `hiding` pass from about 50 to 26-35 ms, with identical screenshots of the panel on the desktop and in Overview.
- Skip the rounded-edge radius on applet zone boxes that paint nothing (transparent, no border, image or shadow). St does not clip children to a radius, so the write was invisible, yet changing it rebuilt the theme node of every applet in the zone (4-5 ms per zone on each Overview transition). The edge applet below still gets its radius, and a theme that paints the zones still gets the rounded contour. Live A/B: the deferred Overview style pass dropped from 32.5 to 19.2 ms median and the `hiding` pass from 23-29 to 15-22 ms, with identical screenshots.
- Read the native theme colour of a panel without inline CSS. `St.ThemeNode.new` rejects a null inline style, so the probe fell back to `rgb(30, 30, 30)` instead of the theme's colour.
- Stop repeating the full panel pass when Overview finishes closing. The `hiding` pass already restores the desktop geometry and style together, and the settled pass 96 ms after `hidden` is the authoritative reconciliation (Cinnamon still updates panel regions after `hidden`); it also restores the configured CSS transition and applies anything deferred meanwhile. `hidden` now syncs only when the `hiding` pass was deferred (pointer busy, another native owner) or another shell transition is still running. Measured live with Modern Overview on Cinnamon 6.6.9/X11, 10 cycles: the `hidden` listener dropped from 21.0 ms to 0.28 ms median in the frame that hands the desktop back, with the same final panel geometry and style.

- Add per-zone panel icon sizes to the geometry page, stored in Cinnamon's own `panel-zone-icon-sizes` key so the native panel settings and Adaptive Panel stay in step.
- Add an optional background gradient, a panel border (all sides or the inner edge only, with its own colour and opacity) and an adaptive-opacity trigger: any touching window, maximized windows only, or the focused window only.
- Adopt thickness changes made in Cinnamon's panel settings into the custom height instead of overwriting them, and keep that thickness after disabling. See `docs/archive/2026-12-12-geral.md`.
- Move project documentation to `docs/` and audits to `docs/audits/`; drop unused test baselines.

- Add Linux Mint 27 beta support for Cinnamon 6.8. Restore Corner Bar color and clipping, app button backgrounds and window indicators using the current Clutter allocation API. Paint Corner Bar in panel-local coordinates to avoid invalid transforms during allocation. Preserve fit-to-content layout and use the actor's actual length on vertical panels.
- Keep the customized panel rectangle when Overview opens during panel editing without an active drag or pointer gesture.

- Recover adaptive panel policy after an ambiguous Show Desktop transition on an empty workspace. Detect physical window contact across screens while keeping fullscreen and maximization local to the window's monitor.
- Keep restoration data for retained applets during monitor changes and isolate each panel's cleanup. Report failed native reservation changes and release window-corner listeners after an effect fails.
- Refresh size-dependent decoration on zone allocation, preserve a capped radius when a pending edit is cancelled, and write the selected panel and its editor fields in one transaction.
- Respect XDG directories for installs, migrations, translations and diagnostics. Restrict source release archives to the explicit project manifest.

- Apply Adaptive Panel geometry immediately in Modern Overview transitions on X11 and defer visual style until the view has settled. See `docs/archive/2026-10-30-desempenho.md` for the native comparison.

- Performance audit: apply and settle profile edits only on their affected panels; keep native ownership and generic reconciliation intact. Window-only passes preserve menu cleanup without repeated executable discovery, and migrated profiles avoid rebuilding legacy values.
- Cache failed icon-colour lookups by serialized icon identity with theme/lifecycle invalidation. Skip unnecessary disabled-hover work, restore displaced icons once during cleanup, and reuse contained background rasters while preserving clipping and shape changes. Add 19 focused performance groups; see `docs/archive/2026-10-30-desempenho.md` for native measurements and their limits.

- UX audit: preserve copy-source selection, associate header labels with controls and default reset confirmations to Cancel. Show invalid-profile/operation errors, retain safe recovery states and let export failures retry at another destination. Flush pending numeric edits into their original profile before switching panels and retire widget timers on destruction.
- Clarify fullscreen behavior and profile enablement in English, pt_BR and Spanish. See `docs/archive/2026-10-28-interface.md` for native GTK checks and the independently reproduced XApp sequential-keyboard limitation.

- Preserve custom window indicators after pinning or unpinning an app: native button destruction queues one deferred style update for that panel, even when list geometry does not change. Reuse the existing scheduler without polling, extra signals or a window rescan.

- Lifecycle audit: retire stale idle/timer, panel, window-registration and Canvas callbacks by identity; disabled global callbacks cannot register new window resources. Reopening the same controller now creates a live diagnostic writer, repeated removal cannot delete the successor's state, and synchronous delete failures release the correct lane.
- Add focused lifecycle regressions and retain real rendering/cleanup checks. See `docs/archive/2026-10-27-ciclo-de-vida.md` for observed Blueman/session results and the explicit physical suspend/resume limit.

- Phase 3 multi-panel/monitor/workspace audit: preserve earlier panel geometry when a sibling's native height relayout runs in the same global pass. Release per-monitor adaptation for logically hidden transients with minimized ancestors; recapture native theme colour on placement/actor changes without resetting hover.
- Settings editor resolves Xinerama/logical monitor indices through the public API, distinguishes disconnected panels and migrates/selects present panels first. Existing absent/reused-ID profiles remain intact. See `docs/archive/2026-10-26-fase-3-paineis-e-monitores.md` for physical tests and the separately reproduced Cinnamon/Modern Overview fullscreen visibility limitation.

- Phase 4 style/geometry audit: suppress native border-image with custom indicators while preserving native border/image/shadow indicators when only radius/hover is customized. Transferred backgrounds release old panel listeners, disabled animation leaves unowned translations alone, and hovered icons change their animation axis with the panel edge.
- Keep desired vertical panels inside exhausted small/HiDPI monitors. Preserve external panel/edge-container CSS through profile/theme changes, handoff and disable without accumulating styles. See `docs/archive/2026-10-25-fase-4-estilo-e-geometria.md` for regressions, coverage and pending physical multi-monitor validation.
- Reused actors release the previous applet/window visual owner before reclassification, preserve the latest external CSS and skip children destroyed by that handoff.

- Phase 2 persistence audit: protect runtime/editor writes with fresh reads and atomic revision checks; merge explicit profile leaves without losing concurrent edits, unknown fields or deletions. Preserve corrupt files and validate against the canonical schema, including inclusive numeric endpoints.
- Commit imports/resets before callbacks, preserve local recovery data and partial legacy profile fields, and align profile validation across Python/JavaScript. Native height journals now retain applied/pending ownership so external height edits and interrupted transitions restore safely; malformed journals remain intact.
- Deduplicate public/legacy installer enablement by normalized UUID while preserving the existing public state. See `docs/archive/2026-10-25-fase-2-persistencia.md` for ownership, evidence and downgrade limits.

- Phase 1 compatibility audit: restore inherited fit-to-content methods without masking later prototype changes from other extensions; track native popup item destruction and recover owned actions after the same menu is cleared.
- Preserve external Show Desktop/Corner Bar CSS and restore surviving applet styles when they move to an unmanaged panel. Retired applet generations release listeners while retaining weak native-style baselines for reused actors.
- Keep immediate Overview presentation during a pending theme/native-height rebuild, retaining other native ownership guards and the deferred rebuild. Replacement panel actors retire old geometry/content jobs without letting stale callbacks cancel their new repair.
- Finalize partially initialized Cinnamon settings bindings before retrying initialization.

- Repair pending panel geometry before deferred native icon sizing reads a transient thickness, preserving Cinnamon ownership and avoiding an unnecessary icon-size round trip during desktop repairs.
- Expand restoration regression coverage and make the Cinnamon settings mock distinguish internal writes from external change notifications.

- Add repeatable seeded desktop stress scenarios and an opt-in real Cinnamon session runner for window/Overview/Blueman cycles, frame cadence, resource counters and cleanup checks.
- Avoid panel redecoration and geometry recalculation during ordinary window resizing while retaining size-only maximization/fullscreen notifications.
- Respect explicit global dirty masks without a targeted panel map, keeping diagnostics-only requests read-only and empty masks free of visual work.
- Resume Overview presentation when overlapping edit/workspace/Expo/topology ownership ends, including panels enabled during a blocked profile preview, without releasing Overview ownership or desktop reservations.

- Keep desktop panel adaptation while an eligible maximized/fullscreen window remains behind a focused normal window or dialog on the same monitor and workspace. Overview still floats, then restores that desktop policy at exit start.

- Restore desktop panel geometry at Overview exit start instead of waiting for its closing animation. Opening/reopening Overview still selects the floating profile immediately; native ownership and desktop reservations persist until the transition finishes.

- Preserve both coordinates of stationary visible floating panels before Overview/native position requests paint, including floating-only profiles. Hidden, disabled and animating panels retain native hide/reveal coordinates; changed monitor geometry invalidates the cached guard before topology notification completes.
- Restore mapped warm docks at the Overview showing boundary, including those previously hidden or in adaptive full-panel mode, instead of waiting for a delayed geometry repair.
- Present the configured floating/dock mode throughout Overview, preserving desktop reservations. Restore desktop adaptation at exit without waiting for the shell-settle timer; the saved full-panel option controls maximized/fullscreen destinations.

- Restore native applet/application CSS literally when it contains replacement tokens such as `$&`, preserving external CSS edits across resync and disable.
- Isolate removed-panel cleanup failures per panel, log the failed panel and retain its state for retry while other panels continue synchronizing.
- Target native auto-hide settle updates to the affected panel with the existing geometry/window/reservation mask, avoiding global decoration passes.
- Report window-rounding failures after the deferred effect cleanup, coalescing diagnostics without removing the required cleanup idle.

- Add an independent, per-panel switch to animate the hover background with application icons. It defaults off for existing and new profiles, updates live without restarting icon animation, and retains window-indicator tracking.

- Native application-button CSS resets now coalesce into a deferred indicator repair, including while Overview/Expo owns the panel. Custom markers no longer coexist with the restored theme border; native spacing survives, theme shadows are suppressed even at zero radius, and teardown cancels pending repairs.

- Native intellihide captures follow the current panel visibility wrapper, including stock callbacks captured before another extension's override. Rebinding preserves unrelated listeners; visible Overview/Expo retain the existing shell policy and retired wrappers stop enforcing old state.
- Missing panels restore their persistent native thickness by ID. Enable/disable recover orphaned journals without dereferencing stale actors or recreating deleted native entries; failed writes retain the journal for retry.
- Monitor changes invalidate pending geometry through native topology reconciliation, preventing old coordinates from moving a resized dock off-screen.
- Cold enable recognizes an already shown desktop and existing Overview/Expo ownership. Empty workspaces are not mistaken for a new show-desktop toggle.
- Corner Bar hover ignores a destroyed/detached native strip until its replacement is synchronized. Cached workspace app buttons reset extension-owned hover translations before reuse.
- Fit-to-content wrappers retained in another extension's callback chain stop packing zones after that layout is released.

- Native panel size/position requests preserve the cached custom length and alignment before paint, preventing the full-monitor flash in Overview/Expo; native animation coordinates and drag/edit ownership remain unchanged.
- Closing native application groups ignore hover/allocation callbacks, including events delivered after the destroy handler. Decorations cannot be recreated during Cinnamon's child destruction; temporarily detached workspace actors still restore their native style without accumulating decorations.
- Native panel-height notifications coalesce after relayout/style traversal, preventing application icon replacement inside St's child iterator. The original Cinnamon callback still measures and publishes panel thickness; actor replacement, removal and disable cancel pending work and restore the instance method.

- Panel allocation/property/style repairs now coalesce after native layout finishes, with priority over older policy-settle timers. Unchanged allocations do not trigger another window scan, and native auto-hide/DND retain their animation and drag coordinates.
- Fit-to-content measurements use Cinnamon's unconstrained preferred-size cache, avoiding redundant child measurements during panel allocation.
- Window listeners release at `unmanaging`; finalized actors and closing windows are excluded from reconnection, snapshots and effect cleanup.
- Native hover colors are resolved through an isolated `St.ThemeNode`, without restyling live icons. Rounded edge containers keep unchanged CSS; destroyed application buttons defer neighboring hover resets until native child destruction finishes.
- Settings editor writes replace the configuration atomically, preserve the runtime's latest height journal and roll back failed writes. Failed runtime profile migrations retain the last saved document and can retry.

- Icon, mask and geometry reads now use Clutter's passive allocation property instead of a getter that can force nested layout during child replacement/removal. Closing buttons leave child destruction to Cinnamon; destroyed icon boxes reset owned translations without inspecting their closing parent.

- Dock alignment repairs now compare native allocation with fixed properties and ask Cinnamon's parent layout to reallocate after allocation finishes. Scale/Expo no longer leave a correctly requested dock allocated at the monitor origin.
- Cached edit/context-menu repairs preserve active native hide/reveal coordinates. Panel corner masks use local allocations without stage-transform queries during allocation; detached/finalized items skip theme reads and cleanup accesses.
- Forced unchanged panel CSS and unaffected icon translations no longer restart native work; unchanged indicator colors skip CSS writes.

- Unchanged window contact skips CSS construction and repeat geometry synchronization; contact checks stop frame-rectangle reads after an overlap while retaining fullscreen detection. Panel selection reuses validated enable flags, and mask caches compare numeric snapshots without per-paint string signatures.

- Same-monitor window movement reuses cached membership and updates panel contact without rebuilding applet/indicator decorations. Rounded windows update only their own local frame on movement/allocation; the shader limits shadow work to corners and the antialiasing band.

- Settings import rejects invalid profile documents before applying values, preserves local native-height references and omits those references from exports. Fractional application-radius slider maxima remain selectable exactly.
- Cached workspace app actors retain their native style across detach/reinsert and disable, without accumulating generated CSS. Animated indicators derive each allocation from canonical dimensions, and Plank/Ripple follows the current visual order after native DND.
- Application backgrounds avoid unchanged allocation redraws and repeated panel-tree scans; unchanged radius-only styles no longer toggle CSS during ordinary layout updates.
- Fit-to-content reveal preparation also runs at the monitor edge; removed panels release their autohide bridge without reconnecting destroyed native callbacks. Explicit no-overlap reservations stay based on the visible desired rectangle through hide/reveal.
- Native hide/reveal coordinate ticks no longer trigger window scans and geometry reconciliation every frame; size/content changes remain active and transition completion reconciles the final rectangle.
- Failed settings writes roll back Cinnamon's in-memory cache so profile/journal retries write again; native thickness is applied only after a successful native write, and panel geometry follows the actual native thickness.
- Geometry repairs defer panel presses and live profile updates defer native drag operations, while settings sliders outside the panel retain live preview. Pending work is coalesced and cancelled on disable.
- Hover and indicators share local icon coordinates, including nested containers and animated translations, without stage geometry queries in allocation.
- Application backgrounds reach equal circles at the editor maximum, using one diameter that fits the panel's native button allocations. Native icon dimensions, spacing and indicator alignment remain unchanged; square icons no longer force an oval fallback.
- Fit to content no longer inherits the fixed-length 200px minimum.
- Partial reservation-helper creation restores native workarea policy and removes registered actors.
- Diagnostic writes and deletes serialize across extension reloads, preventing an old generation from deleting new state.
- Queued reveals use Cinnamon's physical hidden flag, preventing background-only floating panels before native zones are shown.
- Cold-enable hidden docks remeasure after native zones map and prepare content length before the first reveal frame, avoiding zero-width icon measurements; ordinary length repairs write only the orthogonal properties, preserving native easing and the 1px reveal strip.
- Both real CJS/Cairo rendering checks now run in the release gate.

- Moving edge applets clears old corner overrides; rounded edges and indicators no longer accumulate generated CSS or leave it behind on disable. Applet/indicator records follow their current panel.
- RC review covers all per-panel settings, global window rounding, menu actions, profile editing, presets and restoration.
- Corner Bar now draws the intersection of its native strip and the panel's rounded rectangle using Clutter Canvas/Cairo; the premature half-radius insets are removed.
- Managed panel tooltips center on their source actor instead of following the pointer.
- Extreme margins/thickness remain inside small monitors; indicator size/offset and window-touch tolerance respect UI scale, and indicators stay within narrow buttons.
- Runtime and editor validate profile values against the UI limits, reject unsupported profile versions, preserve null/unknown monitors and require boolean enable flags.

- Indicator sync selects applets before styling removes descendant actors, preventing stale actor reads; destroyed items leave the animation registry before neighbors are reset.
- Window indicator allocation no longer reads icon/theme data, restyles applets or creates/destroys children while Cinnamon is allocating the panel.

- Fit to context packs the natural sizes of all three zones instead of reserving mirrored side space; native compression, RTL and edit drop targets remain available.
- Content docks restore their cached outer rectangle after edit allocations unwind, without styling or traversing applets during DND. Content is remeasured when editing ends.
- Managed panel menus, window previews and panel tooltips anchor to the actual panel edge, including floating gaps; guarded Cinnamon compatibility overrides are restored on disable.
- Destroyed desktop applets discard hover/style records immediately.

## [3.5.3] - 2026-09-18

### Unreleased customization additions

- Per-panel indicator placement (automatic/top/bottom/left/right), inset and application-background radius.
- Opt-in application hover color/opacity independent of indicators and animations; separate show-desktop hover color/opacity.
- Application hover now has one color-source choice: follow the focused/open indicator (or the icon without custom indicators), or use a custom color. Opacity stays independent; existing custom-hover profiles retain their appearance.
- System, Discreet, Floating dock and Colorful presets on the Style page. System preserves saved customization while returning the selected panel to Cinnamon.
- Reuses Cinnamon's settings-menu import/export and existing panel opacity-transition duration; native icon sizes, grouping, thumbnails, click actions and auto-hide timing remain Cinnamon-owned.
- Button spacing/padding and geometry-transition animation are intentionally not overridden in this increment; applets retain their internal layout and native animation ownership.

### Fixed

- Initial custom settings-page synchronization no longer notifies Cinnamon before xlet-settings initializes its D-Bus proxy; subsequent user edits retain normal live notifications.
- Settings now open directly through Cinnamon's native xlet-settings tool, without an external launcher or retry loop. Spices ZIP entries retain their source file permissions.
- Invalid profile documents no longer reset or overwrite saved per-panel settings; the runtime and settings editor preserve the last valid profiles until valid data returns.
- Disconnect show-desktop hover handlers across panel topology changes and retain native style baselines without keeping disposed actors alive.
- Apply application hover/indicator styles to newly added apps during content-only synchronization, including hover-only configurations.
- Remove extension-owned show-desktop edge radii when panel rounding is disabled without resetting its hover appearance.
- Native **Auto hide panel** and **Intelligently hide panel** now preserve Adaptive Panel custom length/alignment through Overview/Expo and other transient shell relayouts.
- Geometry ownership is split by axis during native auto-hide: Cinnamon keeps the animated monitor-edge axis while Adaptive Panel repairs the orthogonal length/alignment axis.
- Right-click opening/closing the native panel context menu now performs one synchronous full cached-rectangle repair, removing the recurring one-frame flash/jump.
- Added horizontal, vertical, stock-Overview, third-party-Overview and context-menu regression coverage without introducing polling or global prototype patches.

## [3.5.2] - 2026-09-18

### Fixed

- Native **Auto hide panel** and **Intelligently hide panel** changes now reconcile on the next event-loop idle instead of requiring a Cinnamon/session restart in floating mode.
- Live native-mode transitions refresh the per-panel bridge even when it is already installed.
- Native reveal now finishes directly at the configured floating rectangle, removing the remaining single snap at the end of `_showPanel()`.
- Cinnamon still owns the original show implementation, timers, delays, easing, clipping, hidden state and the full hide animation.

## [3.5.1] - 2026-09-18

### Fixed

- Fixed Cinnamon native **Auto hide panel** with floating panels by treating the floating gap as a hover/reveal corridor.
- Fixed **Intelligently hide panel** overlap checks to use the actual floating visible rectangle.
- Floating geometry is cached while the native panel is hidden or animating so the reveal target remains available to the compatibility bridge.
- Native intellihide callback bindings are refreshed through Cinnamon when the per-panel bridge is installed or restored.
- Added complete teardown/restoration and diagnostics for the per-panel native auto-hide compatibility bridge.

## [3.5.0] - 2026-09-18

### Added
- GitHub Actions CI for pull requests, branch pushes and manual verification.
- Tag-oriented release gate that validates `v<package-version>` and uploads only verified artifacts.
- `docs/VERSIONING.md` with the formal SemVer/public compatibility contract.
- Automated source and artifact consistency checks for versions, names, embedded metadata and SHA-256 manifests.

### Changed
- Packaging now accepts full SemVer 2.0.0 versions, including future `beta` and `rc` prereleases.
- Cinnamon Spices icon validation no longer depends on Pillow, keeping CI dependencies explicit and minimal.

## [3.4.0] - 2026-09-18

### Added
- Dedicated Cinnamon Spices packaging target with the official `UUID/files/UUID` layout.
- Cinnamon Spices publication preflight for metadata, icon, translations and forbidden compiled catalogs.
- PR-ready `info.json`, screenshot, icon and release tree generated separately from GitHub artifacts.

### Changed
- Wayland policy is now documented as experimentally supported, following the upstream experimental Cinnamon/Muffin status.
- Window Corners remains opt-in and experimental on both X11 and Wayland.

## [3.3.0] - 2026-09-18

### Added
- Experimental Wayland validation for Window Corners using the existing `Meta.WindowActor + Cinnamon.GLSLEffect` backend.

## [3.2.0] - 2026-09-18

### Added
- Runtime detection of `gnome-system-monitor` before exposing the panel-menu shortcut.
- Locale selection contract tests for automatic gettext behavior.

## [3.1.0] - 2026-09-18

### Added
- GPL-3.0-or-later licensing and SPDX identifiers.
- Gettext infrastructure with English source/fallback and complete `pt_BR` and `es` catalogs.

## [3.0.0] - 2026-09-18

### Changed
- Public UUID changed to `adaptive-panel@mykesarria`, with transactional migration from the legacy development UUID.
