# Adaptive Panel 3.6.1 - validacao

## Linux Mint 27 beta

Cinnamon 6.8.4 / Muffin 6.8.6 on QEMU Wayland reproduced the missing Corner
Bar styling and grouped-window indicators with the previous runtime. The
runtime suite checks Muffin 6.8 allocation signals and method signatures,
Corner Bar Canvas sizing, decoration cleanup and vertical panel geometry.
The existing tests retain Cinnamon 6.6 allocation and rendering coverage.

The VM check exercises the native Style editor, Corner Bar color and clipping,
open and focused indicators, 20 window lifecycle cycles, 60 move requests,
60 resize requests, five Overview cycles and the edit/Overview overlap. CPU
and RSS samples cover the Cinnamon process. A temporary vertical panel covers
fixed and fit-to-content lengths, the classic Window List and Corner Bar.
A nested X11 smoke test checks extension loading and both decorations after
applying a profile. GPU use on physical hardware and the stable Mint 27 release
remain outside these checks.

## Performance and frame cadence audit (2026-10-30)

`npm run test:performance` runs 11 style and eight pipeline groups. They cover
negative/changed/unserializable icon identities, theme and lifecycle invalidation,
disabled hover, linear icon cleanup, contained Canvas translation, radius/size
changes, lightweight menus, lazy migration and isolated/coalesced profile edits.
Native edit/Overview ownership, removed/recreated profiles and retired callbacks
remain covered. Structural counts are not presented as native timing gains.

The optional local benchmark under `.build/performance-audit/native-benchmark.py`
uses five owned GTK windows and real loader on/off/off/on rounds. Separate phases
cover idle, movement, resizing, Overview, pointer hover and post-idle. Samples use
whole-process CPU, RSS/PSS, deduplicated DRM client busy/buffer counters, existing
extension metrics and before/after-paint timestamps. No per-actor timing wrappers
are installed in the native benchmark. Intervals are paint cadence, not display
presentation; idle gaps are not dropped frames. A 16ms synthetic driver does not
certify physical 60fps. A second native panel is exercised separately without
moving user applets. This machine currently has one connected 60Hz monitor.

Full CI passed with 274 main groups and the 19 new performance groups. The 72
final native samples cover before/after and two-panel A/B blocks; paint tails
remain measurable and no global FPS gain is claimed. The two-panel wrapper
needed an independent final enable after a harness GSettings delay/apply error;
all native settings and preference bytes were subsequently verified restored.

See `2026-10-30-desempenho.md` for the final table, evidence, restoration and
remaining limits. Private preferences and raw audit evidence stay excluded from
all release packages. No publication or prolonged soak test is part of this phase.


## User experience and interface audit (2026-10-27–28)

See `2026-10-28-interface.md`. Three header groups and nine feedback groups now run in
`test:settings-ui`, alongside the fullscreen wording/runtime-policy check. They
cover copy-source preservation, safe reset defaults, invalid/read-only states,
failure feedback, import recognition, export retry and simultaneous pending edits
committed to their original panel before selection. Defaults and native timer
cadence are unchanged. Catalogs contain 183 current messages.

The final installed-GTK matrix passed five pages in three languages, ATK label
relations and directed focus, temporary profile changes, two real pending sliders,
failed commit/reopen, invalid-profile import recovery and initial-write failure.
Its final log is free of GTK criticals and tracebacks. Earlier raw teardown warnings
remain preserved and qualified separately in the phase report.

AT-SPI sequential Tab/Shift+Tab reproduced a native XApp SettingsSection limitation
with both editor versions and without Adaptive Panel. Plain GTK controls pass the
same injection and Space updates the temporary canonical profile. Directed focus
is not claimed as full sequential keyboard validation; no keyboard override was
introduced. Evidence under `.build/ux-audit/` is private and excluded from packages.

Full CI passed with 274 main runtime groups, the 12 new header/feedback groups and
all existing gates. Installed editor/schema/compatibility/catalog files and 22 JS
modules match the validated files; defaults and runtime TypeScript are unchanged.
Final preference files match the resume snapshot, preserving intervening user
changes. The native checkpoint has 10 real/10 watched windows, no stale/QA windows
or globals, no pending update/ownership jobs and no new session criticals. The
installation has a backup; local artifacts were refreshed and nothing published.

## Pin/unpin indicator refresh (2026-10-27)

Pinning and unpinning both rebuild the native grouped-window-list buttons, even
when their container size stays unchanged. Both actions reproduced the missing
custom indicators in the installed previous build. Button destruction now queues
a panel-local style/diagnostic update through the existing scheduler, after native
child traversal finishes. No polling, new actor signals or window rescan is added.

The new regression fails the frozen previous runtime and passes after the fix.
It covers pin/unpin replacements under nested containers without size/window
events, coalescing multiple buttons into one pass, native spacing, suppression of
theme indicators and cancellation on disable. `npm test` passed all 274 main
runtime groups and the existing focused/render/settings/type/release checks.
Real pin/unpin operations passed after installation with every running app group
decorated, no new Looking Glass warnings and both Adaptive Panel and grouped-list
preferences byte-identical. The original favorites list was restored and the QA
global removed. Local evidence is in `.build/pinned-indicators-audit/`, excluded
from release archives. No prolonged stress or publication was performed.

The raw interval also retains one pre-installation critical at 09:15:57, with
its stack in Cinnamon's `messageTray.js:1044` (`_notificationTimeout`), before
the extension reload at 09:18:28. Its cause was not reproduced separately.
No critical was logged after that reload and the corrected native pin/unpin
checks; `native-final.json` records both intervals explicitly.

## Additional stability and lifecycle audit (2026-10-26–27)

See `2026-10-27-ciclo-de-vida.md`. Five new suites cover 25 focused groups: retained
callbacks after cancellation/rearm, reentrant content refresh, reused Meta.Window
registrations, retired Canvas/icon handlers, diagnostic writer generations and
controller disable/enable. Retained-callback tests are adversarial and do not
assert normal GLib dispatch after removal. Existing native-height/dock/window/
item/Corner Bar and real Cairo rendering checks remain active. Local evidence
lives in `.build/lifecycle-audit/` and is excluded from distributed archives.

Final CI passed with 273 main runtime groups, the 25 new focused groups and the
existing render/shader/settings/type/translation/package/installer checks. Native
checks passed eight Blueman open/close cycles with identical resource samples,
three GTK window cycles and seven controller reactivation/loader/reload cycles.
The automated official screensaver Lock/SetActive(false) cycle observed both
ActiveChanged events, released its transient windows and retained panel geometry;
authentication was not tested. Final resources: six real/six watched windows,
110 signals, no stale/test windows, temporary QA globals or pending jobs/ownership.
The 22 installed modules and editor match the validated build; both preference
files and native panel settings are unchanged. The new session on October 27 and
the preserved previous-session log were examined separately. One shutdown critical
from csd-print-notifications remains explicit in raw evidence; none was found for
Cinnamon/the extension in the examined intervals. Physical suspend/resume and
prolonged use remain pending. No release was published.

## Phase 3 multi-panel, monitor and workspace audit (2026-10-26)

See `2026-10-26-fase-3-paineis-e-monitores.md`. New suites cover profile isolation, absent/returning and
reused IDs, editor physical presence and monitor conversion, native theme sampling
through placement/reuse, transient ancestors across monitors, sticky/workspace
semantics and secondary reservation cleanup. The geometry guard now tests sibling
native relayout during a global pass while retaining native restore/edit/DND gates.
Local before/after and native evidence lives in `.build/phase3-audit/`, excluded
from packages. The fullscreen/Overview skip-paint case is also reproduced with
Adaptive Panel disabled; it remains a separately documented integration limitation.

Final gate passed: 273 runtime groups, eight new focused JS groups and four Python
groups plus rendering/shader/settings/type/package/installer checks. Native runs
passed 13 panel/topology stages, four temporary display configurations (primary,
resolution, global scale 2 and logical disconnect) and seven sequenced workspace/
sticky/reservation stages. Real GTK transient minimization confirms the policy
fix. Preferences stayed byte-identical; original topology/settings were restored.
Resource checks found 11 real/11 watched windows, no stale/test windows and no
pending ownership/jobs. Four unrelated Control Center Wi-Fi warnings remain in
the raw evidence and are explicitly separated in final verification. A controlled
workspace-animation interruption also misses native completion with AP disabled;
this limitation remains open rather than being hidden by an arbitrary timeout.

## Phase 4 style, geometry and alignment audit (2026-10-25)

See `2026-10-25-fase-4-estilo-e-geometria.md`. Normal tests now include the focused geometry, indicator
ownership and background/animation suites. New runtime regressions preserve
external panel/edge CSS through profile/theme changes, applet handoff and disable.
Real isolated St theme nodes verify Cinnamon/Mint-X border/image behavior;
840 indicator combinations exercise 2,640 allocations without restyling in the
allocation callback. Local before/after evidence is in `.build/phase4-audit/`.
Physical multi-monitor validation remains in the deferred stage; this phase
does not perform prolonged stress or publication.

Final gate passed with 273 runtime groups plus the focused/rendering/shader/
settings/translation/package/installer checks. Eight isolated staged St/Clutter/
Cairo cases verified the final painting and cleaned up all owned actors. The
installed 22 modules match the validated build. Seven bounded native-session
scenarios passed with zero paint-geometry mismatches, retained test windows,
native criticals or new Looking Glass warnings/errors. Real button theme nodes
had no native border/image beneath custom indicators while Overview was open,
closed and after edit release. Preferences stayed byte-identical; no physical
multi-monitor validation or prolonged FPS/stress run was performed.

## Phase 2 persistence audit (2026-10-25)

See `2026-10-25-fase-2-persistencia.md` for the ownership table and corrections. Focused production
checks cover both SDK and editor stale writes, etag conflicts, callback delivery,
cache/widget rollback, retry, full-file corruption, inclusive migration bounds,
per-profile merge/deletion/opaque fields, Python/JavaScript normalization parity,
import/reset transactions, export freshness, native height journal ownership and
normalized installer identity. Gio checks use isolated files, including the real
system Python bindings. Local before/after evidence is in `.build/phase2-audit/`
and excluded from packages. No extended stress or publication is part of this phase.

Final gate: `npm run ci` passed, including 271 runtime groups. Eight additional
isolated cases used Cinnamon's real SDK/Gio, reproducing and then rejecting
same-etag changed content. The installed 22 modules and Python editor match the
validated build. A native extension reload left both preference files byte-identical,
preserved the native settings and added no Looking Glass warning/error. Cold file
initialization and reload were tested; logout/reboot and prolonged use were not.

The accumulated suite includes explicit regressions for Cinnamon native auto-hide with floating/custom geometry, live native-mode changes and transient shell relayouts.

Hide/reveal performance regression: 30 position-only frames on each of the four edges, with both native hide modes, queue no policy updates. Length changes and content removal still queue updates during the animation; completion queues the final reconciliation.

Live Cinnamon 6.6.9/X11 check (2026-10-09): in a 600ms reveal sample, update requests decreased from 41 to 4, window snapshots from 7 to 1, and accumulated extension sync time from approximately 112ms to 18ms. The 502px dock kept its width, revealed at Y=998 and hid at Y=1079 with all native zones hidden. Preferences were byte-identical after installation. These samples measure extension work, not compositor frame-time guarantees. Full CI passed with 200 mocked runtime tests and the real rendering, settings, shader and installer checks.

## 3.5.3 regressions

- horizontal `Auto hide panel` and `Intelligently hide panel` preserve custom length/alignment through Overview while Cinnamon keeps the animated Y axis;
- vertical intellihide preserves custom length/alignment on Y while Cinnamon keeps the animated X axis;
- length/alignment repair also works when a compatible third-party Overview mutates panel geometry without the stock Overview lifecycle signal;
- right-click opening the native panel menu repairs the complete cached rectangle synchronously, before the button event returns;
- closing the context menu also leaves the complete floating/custom rectangle stable;
- no later idle write is required to hide a one-frame geometry flash;
- the 3.5.1/3.5.2 hover corridor, live native-mode reconciliation and redirected reveal target remain covered;
- native hide/show policy, timing/easing and global `Panel.prototype` remain untouched.

The existing regression suite remains active for DND/edit mode, Overview/Expo, Show Desktop, multi-panel, vertical/horizontal topology, struts/workarea, settings/XApp, gettext, Window Corners, Cinnamon Spices packaging and release engineering.

Commands:

```bash
npm test
npm run test:shader
npm run package
python3 tests/test-install.py
npm run ci
python3 tools/release_check.py tag v3.5.3
```

## Dock / Fit to context (unreleased)

2026-10-13 crash investigation: the saved Cinnamon core shows a grouped-window-list `appButton` destroying `appMenuIcon` with an untracked StIcon still parented to its Slicer. The installed `get_allocation_box()` implementation can synchronously relayout a dirty stage, while the allocation property only copies the stored box. A minimal isolated Cinnamon test reproduced the same parent-null assertion by querying a dirty Slicer during child replacement; the passive-property variant retained exactly one tracked child and exited normally. The extension now uses the passive property in its icon/mask/geometry paths and avoids manual child destruction during a closing parent's native traversal. Two regression tests cover forbidden layout getters and closing-parent cleanup; full CI passes with 225 mocked runtime tests. Isolated X11 tests also completed 20 GTK window cycles without the extension, 20 before the fix and 20 after it; no crash was reproduced in those ordinary cycles. The full Blueman UI did not open in the private session, so its reported repeated-open/close crash still needs direct confirmation after the fix.

2026-10-13: full CI passes with 223 runtime tests. New regressions separate requested fixed positions from actual allocations across Scale/Expo, all four edges and three alignments; they also cover native hide transitions during edit/context repairs, local mask frames, disposed/detached actors, unchanged CSS and simple-hover return.

Live Cinnamon/X11 validation captured the reported failure: requested X=739, actual allocation X=0. A parent relayout restored X=739 and the missing Firefox/ChatGPT icons. After installing the fix, six Scale/Expo cycles with native panel relayout retained the intended X/length, and all icons returned visible at full opacity; six native hover samples also retained alignment. No new session-log criticals appeared during these checks, and preferences stayed byte-identical. This does not replace manual DND, multi-monitor or compositor frame-time testing.

Automated coverage includes asymmetric start/end zones, vertical natural lengths,
RTL, native overflow compression, edit allocation repair, preserved drop delegates,
floating popup/tooltip anchors on all four sides, Corner Bar contours and destroyed
applet cleanup. Indicator regressions verify that native allocation does not
restyle applets or mutate children, and that normal sync never reads descendants
after destroying their markers. The tests use mock Cinnamon APIs.

Manual validation on Cinnamon 6.6 is still required: with the reported bottom
panel (68px height, 12px floating gap, 20px radius), add/remove applets in each
zone, drag between zones in edit mode, then leave edit mode. Check native
autohide/intellihide, title tooltips and window previews above the dock. Repeat
with a vertical panel, UI scale 2, RTL and the second monitor. Compare new session
logs with the supplied logs; Modern Overview disposal and native applet teardown
errors are separate from the dock geometry fixes.

## RC review of all customization options

The review follows every one of the 56 profile fields from schema/editor to
runtime normalization, application and restoration. Global window-corner settings,
process-manager shortcuts, presets and reset actions are covered by their existing
regression suites. The completed suite passes 199 runtime tests. Numeric limits/defaults and all profile switches now have a
shared schema consistency and enable/disable check.

| Area | Findings and validation |
| --- | --- |
| Opacity and window detection | Adaptive opacity, fullscreen/workspace exclusion and restoration remain covered; touch tolerance now scales with UI scale. |
| Length, thickness, alignment and floating | Clamp extreme dimensions/margins to the monitor; test all four edges on a small secondary monitor at scale 2. |
| Rounded corners and desktop strip | Remove premature insets; draw the native strip against the panel contour; real CJS/Cairo checks the arc at scale 1 and 2. |
| Window titles and previews | Keep native menu positioning; center panel titles on the source actor, independently of pointer position. |
| Indicators, colors and hover | Reject invalid inherited styles; constrain markers to button bounds; scale size/offset; retain theme/content restoration. Reordering clears old corner overrides; repeated combined rounding/indicator sync cannot accumulate CSS, and disable restores the native style. |
| Autohide, attachment, full panel and overlap | Existing native-policy, strut, workspace, Overview, edit-mode and context-menu regressions remain active. |
| Profiles, presets and editor | Match all numeric schema limits in TypeScript and Python; strict enable flag; preserve unknown monitor; reject future versions before a write. Presets/reset preserve panel identity and unrelated settings. |
| Window rounding and exclusions | Existing tests cover disable/cleanup, maximize/tile exclusions, X11/Wayland policy; offscreen Mesa verifies the production GLSL. |
| Menu shortcut and packaging | Existing tests cover availability, toggling, insertion and cleanup; refreshed package/installer validation uses an isolated temporary home. |

Rendering checks run in `npm test` and `npm run ci` (requires CJS/Cairo and GdkPixbuf):

```bash
node tests/test-cornerbar-render.cjs
node tests/test-item-background-render.cjs
```

This is a code and automated-test review, not a certification of every combination
on real hardware. Before Stable, validate the actual Cinnamon session: all four
panel edges, scales 1/2, themes, autohide modes, drag/drop, changed Corner Bar
contour, profile switching, presets/reset and fresh session logs. Values outside
the published numeric UI limits now normalize to those same limits in both editor
and runtime. The item background radius is now an independent per-panel setting; no dependency was added.

## Independent hover/background rounding

The Style page exposes application and panel-item background radii (0–64 logical
pixels). The application control also works with native indicators and pinned
launchers; the panel-item control targets Cinnamon applet buttons, including menu,
calendar and tray buttons. Both override all four corners, and zero restores the
theme radius when custom indicators are disabled. The panel corner radius remains
a separate outer contour.

Content-zone masks reuse the calibrated Cinnamon offscreen effect and clip the
exact panel corner, including docks containing only centre-zone content. Tests
cover independent controls, native styles/font changes, allocation, UI scale 2,
effect reuse, actor disposal and cleanup without removing third-party effects.
The Mesa check renders the actual clipping shader, including neutral/radius modes
and preserving icon movement at the straight middle edge. Window-shadow mode
keeps its existing checks.

Manual checks still required: hover each edge applet/application with different
radii, themes, scales and panel orientations; check icon animation, native menu
opening and GPU performance in the real Cinnamon session before Stable.

Application background shapes progressively shorten their longer
axis, reaching equal circles at half the smallest native button side in that panel. The native button/icon
allocation is unchanged, and application backgrounds use the original icon centre
when the native applet displays a title beside it. Regression coverage includes tall/wide buttons, scale 2,
canvas reuse on hover, background opacity, resize, existing content restoration
and actor disposal. A real CJS/Cairo drawing test checks circular extents.

Applet/tray controls only round native background corners, preserving complete
calendar/text hover widths, native content and theme gradients. Application backgrounds preserve native icon size, scale and pivot for square and
round images at scales 1/2. Nested containers contribute to the real icon centre;
offset centres do not reduce the hover diameter.

Application backgrounds are now a non-reactive layer behind the native icon.
Translation notifications make that layer follow every intermediate animation
frame, including return, negative travel, neighbouring Ripple/Plank icons and all
four panel edges. Zero-radius backgrounds also follow enabled animations.
The layer is allocated alongside existing markers, without styling or adding
children from native allocation. Tests verify cached Canvas reuse, listener
cleanup, destroyed/replaced icon boxes and background replacement mid-animation.

Cairo clips hover backgrounds at every panel edge, including radius zero and
translated backgrounds; foreground icons retain free animation. Runtime tests
check the transformed icon centre, clip coordinates, intermediate frames, return,
resize and rounded-corner changes. Real pixel tests preserve red/green/blue and
opacity after clipping at scales 1/2, avoiding stacked GLSL colour conversions.

Native GenericContainer allocation signals carry the theme content box. Hover
layers use the full actor allocation so Canvas and actor dimensions stay equal,
including asymmetric theme padding/borders, horizontal/vertical panels and
scales 1/2; regression tests check the final circle aspect ratio and centre.

Live Cinnamon inspection found a 60 px Canvas on a 54 px allocated background.
The Canvas now resizes on its own layer allocation, the draw path and centre use
those final dimensions, and late parent notifications cannot restore the requested
size. Tests reproduce 60/54 px on both axes and scales 1/2, including icon return.

## RC interaction review

Read-only inspection of the active Cinnamon 6.6.9/X11 session found that sampled
left-click targets were the native app buttons, but PickMode.ALL could select
Adaptive Panel hover layers. Decorations and markers are now hidden from all
pick modes. This prevents them from becoming native DND targets.

Normal left/middle press handlers no longer write panel geometry: a repair after
native press can move the button and trigger native leave/pressed cancellation.
Right-click keeps synchronous context-menu repair. Regression tests reproduce a
panel drift before press and verify left/middle remain passive.

Content observers now also cover radius-only and panel-corner customisation, so
newly added apps/applets get styled without requiring focus/window events.
Height writes require successful persistence of the native restore baseline;
write errors leave the native height and in-memory journal unchanged and can be
retried. Popup positioning falls back to native placement during monitor loss.
All five cases have runtime regression tests.

This is not a Stable sign-off: the reported intermittent click was not reproduced.
Before publishing, exercise left/right/middle clicks and menus, DND between all
three zones and cancellation with Esc, edit entry/exit, monitor move/disconnect,
auto-hide/intellihide, theme/scale changes, presets/reset/copy and disable/re-enable
in a real session. Repeat on vertical panels and the supported session backends.
Content length intentionally stays fixed during edit DND and is recomputed on exit.
An icon animated outside its native button remains outside the native click area;
its visual movement does not enlarge the panel input region.

The application radius editor uses allocated button dimensions from the existing
runtime diagnostic snapshot. Its upper bound tracks the selected panel and UI
scale without changing saved radii just by displaying them. Tests cover the 54 px
button / 27 px maximum, old 64 px values, user edits, profile switches, inactive
runtime fallback and polling cleanup. Applet corner-radius semantics are unchanged.

The native Cinnamon GTK/XApp range was also exercised with an in-memory settings
backend: 64 px remained saved while the displayed maximum changed between 27 and
40 px; a user edit to 26 px was persisted correctly. No real settings were written.

Content-sized docks now remeasure the outer rectangle after window/content changes
in panel edit, Overview and Expo. Regression coverage checks horizontal/vertical
panels, unchanged native zone delegates and `_calcBoxSizes`, no style/height/strut
writes, active DND and held-press deferral, coalescing and teardown/topology/actor replacement.
Manual RC gate: close an unpinned application while editing and in Overview/Expo;
confirm the vacant slot disappears after layout settles. Repeat during a drag,
then drop or cancel with Escape: targets must remain stationary during the drag,
and the final dock must fit all three zones afterwards.

Withdrawn auto-hide implementation checks covered cached contact rectangles and
deferred style/chrome writes. Those mechanisms and their tests were removed by
the rollback below; they are not evidence of current native auto-hide behavior.
Manual RC gate: repeatedly reveal/hide a floating dock in both auto-hide modes,
move the focused window across the visible dock rectangle during the animation,
and interrupt a hide with pointer re-entry. Check for flashing, snapping or a
missing reveal strip, including nonzero hide/show delays and all panel edges.

Dock regression rollback: runtime modules are restored to the byte-identical
pre-round backup `20261008-135502-g0Q0Qe`, including indicator allocation,
geometry repair, panel observation, synchronization and visibility queries.
The hidden-width cache, forced allocations, scalar repair/relayout additions
and changed indicator allocation callback are all reverted together. Preferences,
profiles and native DND delegates are not replaced. Five tests for the reverted
implementations were removed; they are not counted as successful validation.
A replacement regression checks that native icon allocation only allocates
existing decorations and cannot recalculate their layout or change child lists.
The pre-existing geometry, hover, profile, edit and native auto-hide tests remain.

Live diagnostic: disabling the extension temporarily restored allocation tracking
during native movement; recreating its decorations also improved both variants
of the indicator callback. That evidence does not isolate one cause. The prior
claim that the flicker was fixed is withdrawn. After installing the exact rollback and using native ReloadXlet, two bounded
hide/reveal cycles tracked property, allocation and transformed Y together from
998 to 1079 and back. The second cycle retained 48px icons and 54px button
allocations, including a content change from five to six application buttons.
These cycles used native methods; all temporary sampling timers ended and native
visibility policy was restored. Extended pointer-driven QA, app closure,
Overview/Expo and native applet drag/drop remain required before stable release.
The screen-coordinate centering implementation remains reverted; the follow-up below uses local allocations.

Indicator follow-up after rollback: only StyleEngine's owned-marker allocation
changes. It reads the native icon box's local allocation after Cinnamon's icon
allocator runs, then centers the existing marker span within the allocated item.
It does not query transformed coordinates, rerun decoration styling, resize
native icons, create children, force root allocations or alter hide/edit/DND.
The matrix covers seven marker styles, all edges, UI scales 1/2, asymmetric icon
positions, wide caption buttons and repeated hover entry/exit. The existing no-restyle/no-child-change
allocation test remains active. A bounded live cycle measured icon centers at
27px and marker centers at 27px through installed hover entry/exit, with root property,
allocation and transformed Y tracking the native reveal together. Native
panel.js leaves the 1px reveal strip; panel dimensions while hidden are retained
by native behavior, not by a new width-freezing policy.
The indicator span is limited symmetrically around the native icon center,
including wide caption buttons whose icons remain near one edge. Native icon
sizes and button allocations are unchanged. The real installed hover test
measured zero center error; no Adaptive Panel exception was logged during it.

RC preservation review: all five prior fixes retain executable coverage: native
left/middle click ownership, decoration picking, newly added items with radius
only, journal failure before height overwrite, and popup monitor removal. The
remaining hover, theme colour, scale, native icon size, all profile options,
content changes in edit/overview and native drag target tests remain active.
Fault injection exposed a separate restoration bug: Gio.Settings.set_strv can
return false without throwing. The height manager now retains its native baseline
and ownership until restoration succeeds. Rejection tests cover restoration,
initial custom writes, retry, released write guards and other panel heights.
The complete CI includes runtime mocks, types, shader checks, settings UI,
translations, loader, package integrity and offline install/upgrade preservation.
These checks do not replace prolonged real compositor testing before Stable.

Panel menu on all four edges: when Fit to content has zero padding, the reactive native
window-list container can cover the entire panel background. Cinnamon rejects
that grandchild as a panel-menu target. The observer allows right-click on the
empty container itself on every edge; app buttons and their icons remain
excluded, as do edit mode and left/middle clicks. The native
menu toggles and uses click X on top/bottom and Y on left/right. No minimum gap is inserted for a saved zero value.
The regression checks all edges, toggling, invalid coordinates, native app/edit
ownership and unchanged geometry.


## RC audit fixes

Regression cases cover Cinnamon's cache-before-file-save failure ordering and
successful retries of the same profile/journal; rejected native height writes
before and after a successful customization; panel presses versus external
settings sliders; profile updates during native DND on all four edges; partial
strut registration/allocation/update failures; module reloads with pending
asynchronous diagnostic writes or deletes; and indicator translations inside
nested icon containers at scales 1/2. Fit to content is checked below 200px on
all edges. Shared circular hover frames retain each icon's native dimensions,
and real Cairo verifies equal width/height at the editor maximum on 54x70px and
wide buttons, at scales 1/2. Square image dimensions do not change the shape or
diameter. A circle smaller than an opaque square's diagonal cannot contain every
corner; native icons remain intact instead of being resized or clipped. These are isolated regression tests,
not a substitute for live compositor validation of autohide/Overview/DND.

Cold-enable native autohide tests cover all four edges, both hide modes and scales
1/2: the configured length is ready before the first reveal frame; the native animated
coordinate and thickness remain untouched. Cached length repairs use scalar
setters only on the extension's axis, so native easing is not interrupted by a
compound set_position/set_size call.

Cold content measurements intentionally start with zero-width native icons.
Cinnamon maps its zones before its actor ease call; the bridge remeasures then,
before paint, and leaves zone visibility/allocation entirely to native show.
Failure and DND/replaced-actor cases preserve native reveal and restore the
temporary ease wrapper.

Hidden content docks also remeasure closed applications below 200px without
freezing their previous length, touching the native edge axis or replacing zones.

Live Cinnamon 6.6/X11 verification (2026-10-09): after a hidden extension reload,
the seven application icons initially reported zero preferred width. At native
show's actor ease call, mapped zones measured 68 + 420 + 14 px and the dock was
already 502px wide; it stayed 502px after the animation. A subsequent hide kept
that width at Y=1079 (the native 1px strip), and the next show began at the same
width. All six visible marker groups, including the focused bar, matched their
icon centre at X=27 with zero measured offset. Native icons remained 48px and
application backgrounds shared a 54x70px allocated frame. Profile settings were
byte-identical before/after install and reload; bounded measurement timers and
temporary ease wrappers were removed. This does not replace the manual matrix
across themes, edges, DND, Overview and Wayland.

Circular-maximum follow-up (2026-10-09): removed the square-icon fallback that
capped the editor at 22.124px and retained a 54x70px rounded rectangle. The
installed panel now reports a 27px maximum; at that value every application
background draws a 54x54px circle on its native 54x70px allocated frame, retaining
48px native icons. A cropped native screenshot confirmed uniform circles. Only
the selected panel's radius was adjusted from the previous erroneous maximum to
27px; all other profile/global settings were compared and remained unchanged.
The final runtime draw records also reported radius=27, side=54 and canvas=54x70.
A bounded live hover/return cycle retained the app colour and 48px icon size,
changed opacity 15→25→15, moved the icon Y 0→-5→0 and the background Y -1→-6→-1,
and retained panel-contour clipping. The temporary sample was removed.

Queued reveals are checked against Cinnamon's physical hidden flag: its public
getIsVisible() returns true even before the delayed native show starts. The
extension preserves that hidden coordinate until native reveal, preventing a
background-only floating panel while the native zones are still hidden.

RC review follow-up (2026-10-13): regression cases cover atomic rejection of
invalid imports, preservation of the local native-height journal, exact fractional
slider maxima, cached workspace actors, canonical marker dimensions, native DND
visual order, content reveal at attached edges, removed panel bridge cleanup and
fixed explicit no-overlap reservation through hide/reveal. Controlled unchanged
allocation sequences now avoid the repeated panel-tree scans and canvas redraws
identified in the audit. These checks do not measure compositor FPS or substitute
for Wayland, monitor hotplug and prolonged interactive validation.

Follow-up validation: strict type checking and the complete `npm run ci` release
gate passed, including 210 mock-runtime cases, real CJS/Cairo rendering, settings
validation, translations, artifact hashes and transactional installer tests.
Installed/reloaded on Cinnamon 6.6/X11 on 2026-10-13. The current dock retained
382px length through native show/hide at Y=998/1079; visible markers matched the
local icon centre at X=27. A bounded hover/return sample retained 48x48px icons,
54px common background diameter and radius 27, with icon Y translation -5→0
and background translation -6→-1 under the panel contour clip. Temporary samples
were deleted, no persistent observers were added, and user preferences remained
byte-identical across installation, reload and both native cycles. No FPS claim
is inferred from these checks.

Low-resource drag follow-up (2026-10-13): in a controlled 120-motion sequence
with 30 rounded window records, rounder enumerations and whole-window diagnostic
callbacks fell from 120 to zero; same-monitor panel membership scans and full
decoration synchronizations also fell from 120 to zero. Existing masks are kept
in place, contact opacity still changes while moving, and minimize/focus/monitor
changes retain their full invalidation paths. Regression cases cover resize,
frame/buffer offsets and recovery after invalid allocations.

The GLSL branch bypasses shadow remapping only outside the corner/antialiasing
bands. Before/after offscreen Mesa renderings were identical across 184,320 RGBA
channels (window, panel, small radius, disabled mask and zero radius). The
straight-edge antialiasing band has an additional regression assertion. These
counts and pixels demonstrate removed work and preserved rendering on the test
renderer; they are not FPS measurements on the user's low-end GPU. Window
rounding still requires a full-window offscreen texture and remains experimental.

The full release gate passed with 213 runtime tests and strict type checking. A
bounded GTK window was also moved through 64 positions in the installed Cinnamon
6.6/X11 session: the mask stayed submitted without errors, and window snapshot
builds/windows scanned/style writes/geometry writes stayed at 5/22/2/1 before
and after movement. The temporary window closed automatically; user preferences
were byte-identical before and after installation, reload and the native check.
This verifies the live fast path, not low-end-hardware FPS or Wayland performance.

Extension-only optimization follow-up (2026-10-13): controlled before/after
checks found four additional reductions beyond the previous drag changes:

- 120 unchanged contact events: CSS constructions 120→0 and repeat geometry
  synchronization passes 120→0. Changed opacity and external style divergence
  still apply/repair the style, and native allocation drift still repairs geometry.
- 30 visible windows with the first already touching: frame-rectangle reads
  30→1. Later fullscreen detection remains active; a known fullscreen state
  requires zero contact rectangles.
- 120 selections across two panels: redundant profile normalizations 240→0.
  Import validation and per-panel application normalization remain active.
- 120 unchanged mask paints/updates: string signatures 600→0, retaining zero
  uniform uploads/repaints. Numeric caches copy changed inputs so caller array
  reuse does not hide new frame/radius values.

These are operation counts in controlled reproductions of the previous and new
runtimes, not compositor FPS estimates. New regression checks also cover focus,
fullscreen, contact opacity, input reuse, native style/allocation recovery and
normal disable cleanup. No customization controls or performance modes were added.

Validation: strict type checking and the complete release gate passed with 217
runtime cases plus real CJS/Cairo and GLSL checks. Reinstalled/reloaded in the
Cinnamon 6.6/X11 session; a temporary GTK window completed 64 movement positions
with an active submitted mask, no effect error and unchanged snapshot/scan/style/
geometry counters. The window closed automatically, panel integrity stayed valid
and preferences remained byte-identical. This is a functional native check, not
a compositor FPS benchmark.

Lifecycle stability follow-up (2026-10-13): session logs show StIcon theme reads
outside the stage and Clutter iterator invalidation. Stored Cinnamon SIGABRT
stacks include `clutter_actor_dispose` / native child destruction. These records
confirm native failures, but do not identify every crash's JavaScript caller.

Regression coverage now checks deferred/coalesced panel repair on all four
edges, replacement of slower policy timers, unchanged allocations, native
hide/reveal coordinates, stale panel generations and DND ownership. A separate
100-cycle window lifecycle check simulates repeated application opening/closing,
including actors retained during close animation and finalized signal targets;
listeners and idle sources return to zero. Hover tests prohibit changing live
styles while sampling native colors, defer neighbor resets during destruction,
and ensure unchanged edge CSS is not rewritten or accumulated after reinsertion.

Persistence tests exercise complete atomic replacement with Gio when available
(and a replacement-contract fixture on CI without PyGObject), a delayed editor
cache versus the runtime height journal, failed writes and successful retries.
Runtime profile migration also retries after a refused initial write. A native
CJS `St.ThemeNode` probe resolved RGBA 40/80/120/128 with inherited selector state
without creating a stage or changing the running desktop.

These checks do not validate prolonged use in the Cinnamon session, Bluetooth
hardware, compositor CPU/GPU usage or Wayland. A mock lifecycle cycle is not proof
that every observed native crash is fixed.

Validation completed: the full `npm run ci` gate passed with 229 mock runtime
cases, the independent dock/window lifecycle suites, CJS/Cairo and GLSL rendering,
settings persistence, translations, artifact manifests and installer transactions.
Installed with the standard backup installer and reloaded only Adaptive Panel via
Cinnamon's native `ReloadXlet` method; preferences remained byte-identical.

A bounded native Cinnamon 6.6.9/X11 check created and closed 12 temporary GTK
windows without taking focus, then completed one native dock show/hide cycle.
The dock showed six nonzero-size native application icons at X=739, Y=998,
width=442, height=70. After hiding it retained X=739 and width=442 at Y=1079.
Signal connections / watched windows returned to 140 / 7; all pending extension
sources returned to zero. The post-reload session log contained no new St/Clutter
critical errors, and panel integrity remained valid. Preferences were still
byte-identical to their state before installation. All temporary windows closed;
no persistent validation observers were added. This tests window lifecycle and
native dock geometry, not Bluetooth hardware or prolonged compositor stability.

Real Blueman and Overview follow-up (2026-10-14, Cinnamon 6.6.9/X11):
the initial 24 real `blueman-manager` open/quit cycles did not crash Cinnamon,
but produced 44 St/Clutter critical lines. Eight isolation cycles with Adaptive
Panel disabled produced none; eight with it enabled produced eight. Native
icon addresses and JavaScript stacks confirmed that synchronous
`Panel._setPanelHeight` / `size-changed` replaced icons during a group CSS or
focus-pseudoclass traversal. This failure precedes `willUnmount`, so guarding
only application teardown was insufficient.

After deferring that native height callback, a 12-cycle proof produced no
criticals. The final installed implementation completed another 24 real
Blueman open/quit cycles with zero St/Clutter critical lines and no Cinnamon
restart. Cycle 12 also reloaded Adaptive Panel with the manager still open.
The manager quit normally after each cycle; the original application-open
state and focus were restored, and no Bluetooth devices or radio settings
were changed. Extension preferences remained byte-identical.

Ten Overview open/hide cycles on the final installation recorded 605 mapped
dock frames through a temporary `Clutter.Stage::after-paint` listener. Requested
and allocated widths stayed between 508 and 562 px as native content changed;
none reached the 1920 px monitor width and none deviated from centering by more
than 2 px. The listener was removed. An earlier 10-cycle run of the geometry
fix recorded 589 frames at 502 px, also without a full-width or off-center frame.
One intervening attempt could not obtain Cinnamon's modal grab and was cleaned
up before the successful final run.

The final release gate passed: 231 mock runtime cases, dedicated native-height
coalescing/retirement and late item-event suites, geometry/lifecycle regressions,
CJS/Cairo and GLSL checks, settings/translations, manifests and installer tests.
Native-height regression covers calls during child traversal, latest thickness,
edit mode, stale callbacks, actor replacement, cancellation and foreign wrapper
restoration. Cold Overview preparation also covers fixed/content modes, all four
edges, held pointer buttons and concurrent workspace/topology ownership.
Final native diagnostics reported valid panel integrity, 140 signal connections
for seven watched windows, and zero pending update/rebuild/geometry/height sources.
No new St/Clutter critical or JavaScript error appeared after the final install;
all temporary native validation observers were removed.

These bounded checks do not establish stability for every Cinnamon crash path,
Wayland, Bluetooth hardware operations or sustained CPU/GPU use.

Additional Cinnamon panel integration review (2026-10-14):

- Native `SignalManager`/`Panel._processPanelAutoHide` reproduction exposed stale
  focus callbacks and workspace listener accumulation when the method changed
  without a focus change. The regression runs 100 cycles for each own/inherited
  method combination, using both a portable fixture and installed Cinnamon 6.6.9
  methods when available. It also covers a wrapper installed before Adaptive
  Panel while native signals still capture the stock function, preserves foreign
  listeners and delegates to existing policy during visible Overview/Expo.
- Monitor resize with the same monitor index could make a pending 16 ms repair
  move the dock from native Y=860 back to obsolete Y=1040 on a 900 px monitor.
  Tests now require immediate topology ownership/invalidation, preserved native
  coordinates during that settle, and correct geometry after reconciliation.
- Missing panels and orphaned height journals restore native settings by ID.
  Tests cover unplug/removal before disable, cold recovery of unmanaged profiles,
  entry deletion, invalid baselines, unrelated entries and refused/thrown writes.
- Corner Bar strip recreation followed immediately by hover reproduced access
  to a destroyed retained CJS wrapper. Its lifecycle regression requires no such
  access, then successful replacement styling and original content restoration.
- A detached cached workspace button kept hover translation Y=-20 through reuse.
  Tests now require zero owned translation, including an unfinished return
  animation, while preserving translations that this extension never animated.
- Cold startup tests cover already active show-desktop without a public getter,
  empty workspaces and already open Overview/Expo. Layout wrapper tests also
  cover a later extension retaining `_calcBoxSizes` after ownership is released.

The full release gate passed with 238 runtime cases plus the focused suites,
rendering/shader checks, settings/translations, packaging and installer tests.
Native Cinnamon 6.6.9/X11 validation then removed one stale Adaptive Panel
workspace callback retained by the previous installed version. Six extension
reloads kept exactly one current callback for workspace completion and each
focus-window position/size signal on the intellihide dock, with no accumulation.
Three native Corner Bar strip rebuilds followed immediately by hover notification
completed without St/Clutter criticals or JavaScript errors. Adaptive Panel and
Modern Overview settings values remained identical; the final repeat also kept
both files byte-identical. Both extensions were restored and no validation
observers remained installed.

Physical monitor hotplug, real resolution changes, Wayland and other Cinnamon
versions were not exercised in this additional review.


## Duplicate Overview indicators (2026-10-15)

The regression reproduces Cinnamon's sequential CSS reset/padding/margin writes
while Overview owns the panel. It checks one deferred repair, no synchronous
mutation during native traversal, preserved spacing and marker actors, theme
border/shadow suppression at zero radius, no self-scheduling loop, and cancellation
on disable. Lifecycle checks deliver late style notifications and queued repairs
to closing, detached, destroyed and retired app groups without native writes.

Before the fix, three live Cinnamon 6.6.9/X11 Overview cycles reproduced the
reported defect: running buttons retained custom markers while their inline CSS
lost the override and the theme's bottom border alpha returned to 255. The
captured native stack led to grouped-window-list `setActorAttributes` from a
panel-height notification.

After installing and reloading the fix, three live Overview cycles again triggered
native CSS resets. All four running application buttons kept theme bottom-border
alpha at 0 while Overview remained visible. No new Cinnamon warnings/errors were
reported in the checked interval. Adaptive Panel and Modern Overview preferences
remained byte-identical, and all 22 installed JavaScript modules matched `dist`.
The full release gate passed with 239 mocked runtime cases plus the focused,
rendering, settings, shader, package and installer suites. Other Cinnamon versions,
Wayland and other themes were not exercised for this fix.


## Optional hover-background animation (2026-10-15)

The frame-by-frame regression covers the background switch off and on, all four
panel edges, square/round hover shapes, Simple/Ripple/Plank and positive/negative
travel. It checks a stationary background while icons move, optional following,
live toggling during hover without restarting icon movement, clipping and cleanup.
Runtime/editor checks cover the false default for existing profiles, strict boolean
normalization, profile persistence and round-trip through the profile bridge.
Existing marker alignment, icon replacement and native teardown checks remain active.

The native check also exposed icons without a usable size while the dock is
hidden. The stationary centre now excludes the icon translation during local
coordinate accumulation instead of subtracting it from the fallback centre.
A focused regression covers the missing-size state and the first valid icon size,
with background following off and on. Full CI passed with 241 runtime cases and
the remaining rendering, settings, translation, packaging and installer gates.

Live Cinnamon 6.6.9/X11 verification exercised 16 native icon-transform updates
across square/round hover backgrounds with following disabled/enabled. Background
movement matched the switch in every case, including hidden-dock icons without a
usable size. The installed switch and pt_BR translation were checked; existing
panel profiles and Modern Overview values were preserved. The legacy
`content-padding` editor mirror was reset from 0 to 24 by Cinnamon's schema-upgrade
validation (`val > min` rejects a valid minimum endpoint). It was restored through
the native settings API to the original 0; no profile padding changed. Temporary QA state was removed and no new
Adaptive Panel warnings/errors were recorded. An unrelated Control Center audio
initialization warning was present in Looking Glass. Other Cinnamon versions and Wayland
were not exercised for this option.


## Audit corrections and validation (2026-10-22)

- Native inline CSS containing `$&`, `$$`, `$'` and a dollar/backtick sequence
  survives external appends, resync and disable for applets, custom indicators and
  native-radius backgrounds. The regression failed against the previous code.
- Injected cleanup failure on one removed panel is logged, retains that state for
  retry, and does not prevent cleaning another removed panel or syncing the active
  panel. A later diagnostics-only pass can finish the cleanup.
- Auto-hide settle is coalesced and targets only its panel on all four edges with
  both native hide modes; it repairs custom length without reapplying decorations
  or synchronizing the other enabled panel.
- Window-rounding failure during paint or reconciliation reports diagnostics once,
  after deferred cleanup removes all three mock window effects. Repeated failure
  does not leave more work or notifications.
- Runtime and Python profile tests cover the historical `none`/`zoom`/`bounce`
  migration and ensure explicit modern animation choices remain authoritative.

The historical schema was read from the local installed backup
`20260929-163435-Wn55oR`; its legacy options are None/Zoom/Bounce. Subsequent
backups use the independent Simple/Ripple/Plank setting. This resolves the
unsupported historical premise in PP-1 without changing saved preferences.

The full `npm run ci` gate passed with 246 runtime cases plus the focused,
rendering, shader, settings, translation, package and installer checks. The shader
check used Mesa llvmpipe; it does not establish behavior on every physical GPU.
In an isolated before/after operation-count check with two enabled panels, one
auto-hide settle changed from two panel synchronizations and two decoration
passes to one synchronization and no decoration passes. Both versions built one
window snapshot. These are simulated work counts, not CPU or FPS measurements.

After installation and reload on Cinnamon 6.6.9/X11, a native St widget preserved
the literal CSS tokens and an external append through the production restoration
method. An isolated instance of the production observer coalesced two settle
requests into one real Mainloop timer, emitted mask 45 for panel 2 and left no
pending timer. The widget and temporary QA state were removed. All 22 installed
JavaScript modules matched `dist`; Adaptive Panel and Modern Overview preferences
remained byte-identical. No new Looking Glass warnings/errors or St/Clutter
criticals appeared in the checked interval; the session log contained only the
expected extension reload messages.

The unresolved audit hypotheses (PSC-3 and PGM-1) have no demonstrated failing
production path and received no speculative change. Prolonged desktop use,
physical-GPU failure recovery, CPU/FPS measurements, other Cinnamon versions and
Wayland remain outside this validation. No release was published.

## Floating Overview position jump (2026-10-22)

Before this fix, a live Cinnamon 6.6.9/X11 trace with Modern Overview captured the
floating panel moving from Y=1030 to the stock Y=1036 and back. The exit trace
included an actual painted frame at Y=1036 before deferred repair. Separate
maximized/fullscreen test windows on the panel's monitor did not reproduce the
reported repeated hiding while Overview remained open in those runs.

The updated guard regression fails against the previous implementation. It covers
all four edges and all three native hide modes, preserving both idle coordinates
while passing hidden, disabled, unmapped and actively animated edge coordinates
through to Cinnamon. Runtime cases cover a warm dock revealed without `_showPanel`,
entry/exit stability without waiting for timers, floating-only profiles, a late
native hide coordinate on a mapped adaptive full panel, cold
mapped measurement, held-button deferral, native animation ownership and a monitor
resolution/origin change before the topology callback. No settings schema or
profile format changed.

The clarified Overview policy is also covered on all four edges and all native
hide modes, with adaptive full-panel mode both enabled and disabled. Overview
keeps the custom rectangle and corner radius over maximized windows without
changing strut reservations. Exit chooses desktop, normal, maximized or fullscreen
behavior immediately, and the later settle cannot introduce a second mode change.
The destination matrix now distinguishes a normal window with a maximized window
behind it from a normal window alone. Only the latter keeps custom desktop
geometry when full-panel adaptation is enabled. Saved profiles remain unchanged.

A focused regression also fails before the gesture retry fix: opening Overview
from a pressed warm full panel waits for release, then applies the floating mode
through the existing coalesced profile-settle timer rather than remaining full
until Overview closes.

Full `npm run ci` passed with 249 runtime cases and the focused, rendering, shader,
settings, translation, packaging and installer checks. After install/reload,
native Cinnamon 6.6.9/X11 traces covered a focused normal window with a maximized
window behind it, a maximized window, fullscreen, and selecting a maximized window
from a normal-window Overview. Every Overview paint retained the configured
floating rectangle (8,1030,1904,44). Normal-window exit retained that rectangle;
maximized/fullscreen exits made one change to (0,1036,1920,44), as configured.
No incorrect intermediate paint geometry was captured. A final build check also
verified native panel/zone visibility and opacity during the normal-to-maximized
handoff. Temporary observers and test windows were removed.

The final handoff also passed with native intelligent hide temporarily enabled,
including panel/zone visibility and opacity. The exact original native hide
setting was restored. All 22 installed JavaScript modules matched `dist`;
Adaptive Panel and Modern Overview preference files remained byte-identical.
No new Looking Glass warnings/errors or native criticals appeared in the checked
interval, and all temporary QA state was removed.

Wayland, other Cinnamon versions, monitor hotplug and prolonged interactive use
were not exercised in these native checks. No release was published.

## Overview restoration timing (2026-10-22)

Prior native traces restored the full panel at `hidden`, 366–387 ms after
`hiding`. The updated four-edge/three-hide-mode destination matrix requires the
destination geometry at `hiding`, unchanged at `hidden` and the later settle.
It covers both values of the full-panel option and desktop, normal, maximized and
fullscreen destinations. The normal-window paths cover both an eligible
maximized background and no eligible maximized background. Entry from a maximized window still selects custom geometry during
`showing`, before the opening animation completes.

The matrix fails against the previous implementation. An additional regression
covers nested edit/workspace/topology/Expo ownership, a rapid reopen during exit,
and disable while closing, without dropping native ownership or changing strut
reservations during animation.

Full `npm run ci` passed with 250 runtime cases and all focused, rendering,
shader, settings, translation, packaging and installer checks. The build was
installed and reloaded in Cinnamon 6.6.9/X11 with Modern Overview. In an actual
`Main.activateWindow` handoff from a normal window to an existing maximized
window, the old build first painted the full panel 324 ms after `hiding`; the
updated build already selected the destination geometry at `hiding` and first
painted it 66 ms later. The inverse maximized-to-Overview-to-normal path kept the
custom rectangle from `showing` through exit, with the first destination paint
26 ms after `hiding`. Normal-window exit also passed. No incorrect intermediate
geometry or skipped panel paint was captured in these cases.

Activating an existing maximized background window directly from the desktop
first painted the full panel 146 ms after the request. These are individual
wall-clock samples, not an FPS benchmark or a guaranteed latency comparison;
the request boundaries differ. The fix removes the explicit wait for Overview's
closing animation rather than imposing a new duration on either path.

A separate visibility assertion failed with a real fullscreen window on monitor
0 of two side-by-side monitors. Geometry changed correctly at entry and exit,
but Cinnamon Chrome skipped painting the panel throughout Overview. The trace
had fullscreen stage input, Chrome's Overview flag set, and a modal actor
covering both monitors. Cinnamon's native visibility code checks fullscreen
stage input before its Overview flag and assigns the modal to a monitor by its
rectangle's center; that center falls on monitor 1 while the panel is on
fullscreen monitor 0. This explains the captured suppression; no workaround to
native Chrome visibility was added in this timing change. Fullscreen visibility
with this two-monitor/Modern Overview combination remains an open integration
issue, distinct from the passing maximized-window checks.

After all native probes, the 22 installed JavaScript modules matched `dist`;
Adaptive Panel and Modern Overview preferences remained byte-identical to their
pre-install copies. No new Looking Glass warnings/errors or session criticals
were found. Temporary windows, signal observers and ownership reasons were
absent. Wayland, other Cinnamon versions and prolonged interactive use were not
checked. No release was published.

## Maximized background behind a normal window (2026-10-22)

The focused-window precedence introduced during the earlier Overview work was a
regression: focusing a normal window discarded an eligible maximized background
window from desktop adaptation. The earlier native traces of a floating exit to
a normal window with a maximized background describe that superseded behavior.

The policy now reads the existing aggregated per-monitor workspace snapshot.
A maximized/fullscreen background keeps the configured full-panel or edge-only
mode when a normal window, dialog, modal dialog or utility gains focus.
Overview itself still selects the custom floating presentation, and its `hiding`
boundary restores the aggregate desktop decision without waiting for `hidden`.
No new timer, scan, setting or configuration migration is needed.

A regression fails against the previous build and covers all four edges, three
native hide modes and full, edge-only and disabled adaptation. It verifies focus
cycles, stable panel geometry/reservations, minimization/restoration, workspace
and monitor changes, show-desktop, closing and unchanged saved preferences.
The Overview matrix also distinguishes normal-over-maximized from normal-alone
destinations, preserving reservations during the transition and preventing a
second geometry change at `hidden` or the later settle.

Full `npm run ci` passed with 251 runtime cases and the focused lifecycle,
rendering, shader, settings, translation, packaging and installer checks. The
build was installed and reloaded in Cinnamon 6.6.9/X11 with Modern Overview.

Before the fix, the native reproduction changed the panel from
(0,1036,1920,44) to (8,1030,1904,44) when the normal window gained focus. Its
reservation increased from 44 to 50 pixels; after Overview, the maximized
background and workarea had shrunk from 1036 to 1030 pixels in height.

After the fix, normal-window focus and three alternating focus cycles retained
(0,1036,1920,44), a 44-pixel reservation and a 1036-pixel background/workarea
height. Overview alone used (8,1030,1904,44), preserving the reservation and
background size; selecting the normal window restored the full panel at exit.
All 13 distinct native paint states matched the intended geometry and the panel
was not skipped by native painting. Temporary windows and observers were removed.

The final check found all 22 installed JavaScript modules matching `dist`, the
actual loaded policy without the focus override, byte-identical Adaptive Panel
and Modern Overview preferences, and no new Looking Glass warnings/errors or
native session criticals. No release was published. Wayland, sustained FPS/GPU
measurements and prolonged interactive use were not rerun for this correction.

## Advanced reproducible scenarios and session checks (2026-10-22)

The runtime suite now includes seeded sequences mixing 22 actions over two
panels/monitors and two workspaces: window lifecycle and late close callbacks,
position/size/state/focus, native hide variants, overlapping Overview/edit,
workspace completion order, profile changes through the real settings callback,
theme changes, panel enablement, actor replacement and extension re-enable.
Timer due times are simulated in these sequences. Each stable point checks an
independent window-policy model, geometry, saved preference sovereignty, tracked
windows and bounded reservations. Every sequence ends with complete cleanup.

Run the extended deterministic matrix:

```sh
npm run test:stress
```

It runs 48 seeds × 240 actions (11,520 mixed actions). CI also runs a smaller
12 × 96 matrix. A failure prints its seed, step and recent action trace. Replay
one seed without rerunning the entire runtime suite:

```sh
AP_TEST_FILTER=seeded AP_STRESS_ROUNDS=1 AP_STRESS_STEPS=240 AP_STRESS_SEED=1369948388 node tests/test-extension.js
```

`AP_STRESS_ROUNDS` accepts 1..256, `AP_STRESS_STEPS` 1..2000 and
`AP_STRESS_SEED` an unsigned 32-bit integer. `AP_TEST_FILTER` selects tests by
name; an unmatched filter fails rather than reporting an empty successful run.

The opt-in native runner requires an active Cinnamon session, system Python GI
and GTK3; it is not run by headless CI. It creates its own test windows and
restores the temporary panel-edit flag. It opens/closes Overview, moves/resizes
windows, checks overlap with panel edit, cycles windows, records a controlled
GTK animation and checks cleanup, logs and unchanged extension preferences.
It never changes the Bluetooth radio. Blueman cycles are optional and skip an
already open manager. Avoid concurrent desktop/configuration changes during
the run so observations remain attributable to the scripted sequence.

```sh
npm run test:session -- --cycles 30 --steps 120 --overview-cycles 8 --blueman-cycles 30 --frame-seconds 6 --output /tmp/adaptive-panel-session.json
```

The JSON report contains installed module/configuration hashes, session type,
per-phase CPU/RSS, extension counters, frame interval percentiles and paint
geometry errors. Blueman progress is checkpointed per cycle; the report is
written atomically. Frame intervals describe observed compositor paint cadence;
GTK pulse/draw counts help distinguish workload generation from missed frames.
These are not direct GPU-time or VRAM measurements. CPU/RSS belong to the entire
Cinnamon process. Python syntax is checked in CI without requiring a session.

Three regressions fail against the earlier implementation: 120 ordinary window
resizes reapply panel decorations; an explicit global diagnostics mask without
a panel map expands to full work; and an expired profile preview blocked by a
second native owner is not resumed while Overview remains open. The last case
also failed in a real session after panel edit was released.

### Verification completed on 2026-10-23

`npm run ci` passed, including 255 runtime cases, rendering, shaders, settings,
translations, artifact integrity and installer tests. The larger seeded run
passed 128 × 400 = 51,200 mixed actions and 19,401 stable policy checks:

```sh
AP_TEST_FILTER=seeded AP_STRESS_ROUNDS=128 AP_STRESS_STEPS=400 node tests/test-extension.js
```

The corrected build was installed and reloaded on Cinnamon 6.6.9/X11 with
Modern Overview, two monitors and one managed panel. The native command above
completed 30 owned-window cycles, 30 Blueman cycles, 120 move requests, 120
resize requests, eight verified Overview cycles and the edit/Overview overlap.
There were no observed crashes, native criticals, new Looking Glass warnings or
errors, retained closed-window references, paint-geometry mismatches or failed
invariants. This finite run does not establish that every reported crash is fixed.

During the 120 resize requests, 119 panel passes accumulated 237.65 ms with no
geometry, CSS or reservation writes. The regression test separately asserts
zero decoration and geometry passes for 120 ordinary resizes; maximization and
fullscreen reported through size alone still update panel policy. The earlier
implementation failed this resource budget by performing 120 decoration passes.
These are local observations, not a universal speedup or isolated CPU measurement.

The six-second GTK animation recorded 350 pulse requests, 181 client draws and
180 stage paints. Observed stage intervals had median 33.30 ms and p95 35.92 ms.
The client itself did not draw at the requested 16 ms cadence, so these numbers
cannot attribute missed frames to Adaptive Panel or establish sustained FPS.

Baseline and final tracked resources agreed: five live windows, 98 signal
connections, nine signal groups, four indicators and four backgrounds, with no
pending geometry/autohide jobs. Both preference files remained byte-identical;
panel edit mode was restored and test windows/observers were removed. The final
check matched all 22 installed JavaScript modules to `dist` and confirmed the
three corrected methods were loaded, with no remaining native ownership reasons.

Current raw reports and logs are retained locally in `.build/advanced-tests/`
(ignored by version control): `session-after.json`, `final-verification.json`,
`ci.log` and `stress-51200.log`. Future native reports also record their exact
parameters, UTC start time and Cinnamon version. Earlier `/tmp` evidence is
temporary and may no longer be present after a session restart.

Not covered: Wayland, other Cinnamon/driver versions, physical monitor hotplug,
scale changes, sustained FPS, GPU time/VRAM, energy/temperature and prolonged
interactive use. Multiple managed panels and topology changes were simulated;
the real run retained the user's one-panel configuration. The known real
fullscreen/two-monitor visibility interaction with Modern Overview was not
retested or resolved by these changes. No release was published.

### Two foreground windows and installer dialogs (2026-10-23)

A report of the panel floating after opening/focusing a second normal window
led to a dedicated regression group. It retains two foreground windows while
opening, focusing and closing dialog/modal-dialog windows, tests both full and
edge-only adaptation, and uses both public and native-style show-desktop APIs.
It also checks background paint hiding, minimization/restoration, geometry,
reservations, unchanged preferences and teardown. All 256 runtime groups passed:

```sh
AP_TEST_FILTER='two foreground' node tests/test-extension.js
node tests/test-extension.js
```

In the real session, two owned normal windows over a maximized background,
12 focus alternations, a transient dialog and a modal dialog retained the full
panel rectangle (0,1036,1920,44) at all 20 checkpoints. Owned windows were removed
and preferences remained byte-identical. Local evidence is in
`.build/two-normal-windows/native-dialogs.json` and `runtime.log`.

The supplied screenshot from the previous day shows the custom panel margin
beside an apparently maximized Nemo window. It does not contain the native
window flags or the extension's decision state. The intermittent installer
occurrence has not been reproduced or assigned a confirmed cause; no production
code was changed for this report. The GTK dialog check does not exercise a real
package installation or its authentication dialog.

### Restoration prevention matrix (2026-10-23)

Five dedicated runtime groups exercise the restoration decision and its event
boundaries. The complete runtime suite now has 261 groups. Run the focused set:

```sh
AP_TEST_FILTER='restoration matrix' node tests/test-extension.js
node tests/test-native-panel-height.cjs
```

| Point | Checks |
|---|---|
| Native window state | Horizontal-only, vertical-only, both axes, fullscreen, minimized and unsupported window types; Boolean properties and `get_maximized()` fallback. A normal window filling the monitor does not imply maximization. |
| Scope and options | Other monitor/workspace, independent panel profiles, adaptation disabled/enabled while a maximized background remains. |
| Cached state and event order | Late flags followed by size/focus/restack events; foreground creation/close bursts; edit/workspace deferral and release. |
| Show desktop | Native-style workspace without a public getter; both signal orders; actual empty-workspace entry and maximized-window creation, then show-desktop/workspace round trip. |
| Cinnamon ownership | Edit release toward normal and maximized destinations; Overview custom presentation and restored desktop presentation at exit. |
| Geometry application | Repeated external rectangle overwrites, cached repair, reservations and another profile remaining unchanged. |
| Thickness | Custom 56 px, native thickness restoration, custom thickness reapplication, journal/write-failure coverage and final restoration of saved native entries. |

The settings fixture now distinguishes internal writes from external updates.
Its bound properties read the backing cache, internal setters leave callbacks
alone, and external notifications invoke callbacks only when the value changes.
This matches the installed Cinnamon settings implementation. A dedicated case
prevents future tests from treating an internal write as an editor notification.

Native profile checks use atomic external file writes and
`org.Cinnamon.updateSetting`, then restore the original profile through the same
path. The isolated scene uses an existing empty workspace and owned windows so
another application's maximized window cannot mask partial-maximize, minimize
or restore results. The original workspace and preferences are restored.

The matrix exposed an ordering issue: a deferred native thickness update could
run before a pending geometry repair and resize icons for a transient 40 px
height before returning to 56 px. A focused regression fails the old code with
`[40]` instead of `[56]`. The observer now repairs cached geometry first when
Adaptive Panel owns it; native ownership, pointer guards, actor generation and
the child-traversal boundary remain intact. No polling or additional timer is
introduced.

Two isolated native runs before this fix logged an outdated-image callback in
`xapp-status@cinnamon.org` during the injected geometry overwrite. A stock-panel
control with Adaptive Panel unloaded did not reproduce that message. Two
corrected runs passed all 29 checkpoints each (58 total) without a Looking Glass
warning/error or native critical. The native geometry assertions cover both
normal → full and full → normal with two foreground windows and a modal dialog.

The corrected source passed full `npm run ci` with 261 runtime groups, the
focused native-height lifecycle checks and the existing render/shader/settings/
translation/artifact/installer checks. The final larger stress run passed
128 × 400 = 51,200 actions and 19,401 stable policy checks using the corrected
settings fixture and a frozen copy of the compiled runtime. At the successful
native checkpoint, all 22 installed modules matched the build tested at that
time, the height-repair method was loaded, and there were no pending
geometry/autohide/native-height jobs or retained closed-window references.
Adaptive Panel and Modern Overview preferences remained byte-identical; the
original native height and workspace were restored. No release was published.

Final review added a further guard for a panel replaced, destroyed or disabled
inside geometry repair. Its focused regression fails the preceding candidate
and passes in the final local source, which also passed CI. Installation of
this additional guard was not executed: automatic approval review could not
complete because workspace credits were exhausted. The installed
`panelRuntimeObserver.js` therefore contains the native-tested height-order fix
and lacks this last retirement guard. The final local artifacts include both.
Native validation of that last guard remains pending; this is an approval-review
failure, not a determination that installation is unsafe.

Raw local evidence is retained in `.build/restore-matrix/`: the failing
`height-order-before.log`, passing `height-order-after.log`,
`before-fix-native-restoration.json`, `native-after-pass1.json`,
`native-restoration.json`, `workspace-empty.json`, `xapp-control.json`,
`ci-final.log`, `stress-final.log`, `final-verification.json` and
`installation-status.json`.
The earlier missing-signal simulation was adjusted to include the extra
show-desktop event observed in the real workspace transition; that initial
failure did not establish a production workspace bug.

The historical Nemo/installer screenshot still has no reproduced cause. Real
package installation/authentication, Wayland and physical hotplug remain outside
this matrix. The previously recorded fullscreen/multi-monitor Modern Overview
visibility limitation remains open.


## Phase 1 compatibility audit (2026-10-25)

See `2026-10-25-fase-1-integracao.md`. Regressions reproduce native menu items without
`is_destroyed()`, same-menu action removal, own/inherited method restoration,
external applet CSS, applet transfers, topology reuse, pending Overview rebuilds,
replacement actor jobs and partial settings bindings. Each finding has a failing
before-fix reproduction under `.build/phase1-audit/`.

An older desktop-applet test injected an inline radius after ownership transfer
and treated it as stale owned CSS. It now uses the real edge-style writer and
tracked native baseline to test the actual handoff, then separately verifies that
foreign CSS added later survives. This preserves both restoration and coexistence
contracts rather than removing legitimate third-party CSS.

The shared build also type-checks closure narrowing and unused parameters that
isolated TypeScript transpilation does not check. Consolidated results and short
native-session evidence are recorded in the phase report. No extended stress or
long-duration test is required by this phase.

The final phase-1 gate passed with 265 runtime groups plus focused/rendering/
settings/shader/translation/package/installer checks. A bounded native run used
`--cycles 2 --steps 2 --overview-cycles 1 --blueman-cycles 0 --frame-seconds 0`.
It passed all seven scenarios with no paint-geometry mismatch, retained closed
windows, native criticals or new Looking Glass errors. A separate Expo/menu probe
verified native item recovery, preserved native menu siblings and zone delegates,
released shell ownership and stable signal counts. Both preference files were
byte-identical at the end. The 22 installed modules match the validated build;
no publication or prolonged stress was performed. Evidence is local to
`.build/phase1-audit/` and excluded from distributed archives.
