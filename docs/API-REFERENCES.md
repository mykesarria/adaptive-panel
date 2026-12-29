# Adaptive Panel 3.6.1 - publication boundary

## Editor UX recovery (unreleased)

The installed JSONSettingsHandler remains the settings backend. Optional UI error
reporters preserve exception behavior for non-UI callers; validation rejection is
distinct from commit/refresh failure, and export errors do not lock editing.
Per-profile timed Range/Spin edits are snapshotted and committed to their origin
before selection changes. Normal 300 ms cadence and the canonical profile source
remain unchanged. ATK labels target the actual header controls. See
`archive/2026-10-28-interface.md` for the independently reproduced native XApp Tab limitation.

## Lifecycle and persistence stability (unreleased)

Cancelled/replaced idle and timer callbacks validate their source IDs before
mutating current queues/ownership; reentrant content refresh revalidates after
the call. Window callbacks require their registration's current group identity.
Canvas/icon callbacks require a live, current record. Global window/workspace
handlers cannot register resources while disabled. Diagnostic removal is terminal
and idempotent, with lanes checked against the shared registry; controller enable
creates the writer for that activation. See `archive/2026-10-27-ciclo-de-vida.md` for test
semantics, actual session evidence and the physical suspend/resume boundary.

The cached geometry argument guard remains active during a global panel pass:
native height writes can relayout sibling panels already synchronized in that
pass. It only amends setter arguments; actual repairs/observer callbacks keep
their synchronization and traversal guards. Transient eligibility follows native
parent minimization rather than Overview paint visibility. Native theme colour
probes use the current selector plus original CSS without restyling live actors.
The editor maps Xinerama/logical indices with `org.Cinnamon.GetMonitors` (250ms)
and watches physical `org.cinnamon.Muffin.DisplayConfig.MonitorsChanged` rather
than Cinnamon's workarea-wide notification. See `archive/2026-10-26-fase-3-paineis-e-monitores.md` for ownership,
native tests and the outstanding multi-monitor fullscreen/Overview paint policy.
The physical matrix used public Muffin `ApplyMonitorsConfig`: method 0 verifies,
method 1 applies temporarily, and method 2 (persistent) is never used by the tests.
Unsupported layout-mode override properties are omitted while retaining the
existing physical mode. Integer scale 2 and restoration were observed on both
actual displays. Workspace interruption can omit Cinnamon's completion signal
even with AP disabled; no global WM override or timer-based ownership release was
introduced to conceal it.

Panel and rounded edge-container CSS ownership uses weak actor records independent
of the profile's invalidated style cache. External append/replace/clear changes
update the restore baseline before own styling, theme refresh or applet handoff.
Literal replacement callbacks preserve CSS containing JavaScript replacement
tokens. Custom window indicators clear border-image as well as coloured borders
and shadows; radius/hover alone retain the theme's native indicator paint.
Background records retire and rebind when moving between panels. Disabled hover
animation writes only a previously owned icon displacement; an edge change
reorients a currently hovered effect. Desired geometry origins stay inside the
monitor even when horizontal panels exhaust vertical space. See `archive/2026-10-25-fase-4-estilo-e-geometria.md`.

Panel allocation/property/style notifications schedule one cached repair after
native allocation returns. The existing delayed policy settle cannot delay that
repair. Explicit right-click handling retains its synchronous cached repair.
Fit-to-content uses the same `-1` preferred-size constraint as Cinnamon's native
`Panel._calcBoxSizes`, keeping native size caches effective.

Native `actor.set_size` / `set_position` calls on a managed dock receive its
cached length and alignment before the write. Only the orthogonal dock axis is
amended; native hide/reveal coordinates, editing and drag ownership remain
available. Per-instance methods restore their original own/inherited state and
retired wrapper chains stop enforcing the old geometry. Overview replacements
that map a cold dock directly prepare its fresh mapped content at `showing`,
before paint, while concurrent topology/workspace ownership still takes priority.

Cinnamon's `queue-relayout` handler calls `Panel._setPanelHeight` synchronously.
That method reads the actor's size and can emit `size-changed`, causing the native
window list to replace its icons inside an ongoing St child-style traversal.
`PanelRuntimeObserver` coalesces this per-panel callback after that stack returns;
the original method still measures and publishes the native thickness. Pending
callbacks and instance overrides retire with the watched actor generation.

Closing windows leave the signal registry at `Meta.Window::unmanaging` (with
`unmanaged` compatibility fallback). CJS `is_finalized()` checks precede signal
cleanup or actor access. Native child destruction completes before neighboring
icon animations reset. `St.ThemeNode.new` resolves the original hover background
without recursively changing the live applet's style.
Application group callbacks also require the active record, a staged actor and
no native `groupState.willUnmount`; late hover/allocation cannot recreate children
after the destroy handler. Temporarily detached workspace groups retain their
normal restoration and reuse path.

The custom settings editor uses `Gio.File.replace_contents` on its own settings
handler instead of Cinnamon's unlink/write implementation. It applies explicitly
edited keys to the latest file, preserving the runtime height journal and unrelated
settings; both editor and per-instance runtime SDK use the read etag for atomic
replacement. Runtime refresh dispatches external callbacks before an internal
write. Both compare the source bytes immediately before commit because rapid
local replacements can reuse a Gio etag. The remaining interval before the Gio
commit still relies on a distinct etag; this is not a content-CAS guarantee against
arbitrary external writers. Failed commits roll back cache/widgets and require a fresh explicit retry.
Profile edits merge changed normalized leaves onto the validated raw current
document, preserving opaque fields and concurrent deletion. Full invalid files
are never replaced by default installation. Canonical schema checks include the
numeric endpoints that Cinnamon 6.6's strict native migration would otherwise lose.
Imports/resets commit before callbacks and suspend editor-to-profile feedback.
See `archive/2026-10-25-fase-2-persistencia.md` for the complete ownership and recovery contract.

Absent panels restore `panels-height` through `PanelHeightManager.restoreById`,
without accessing their old actors. Orphaned journals reconcile on enable and
disable; native entry deletion is respected and refused writes keep the journal.
New journal entries retain original/applied/pending native values to distinguish
owned writes from external changes across reload or interrupted commits. Legacy
string/null entries remain readable; older runtimes cannot read the new records.
Monitor changes enter the same topology ownership settle as panel replacement,
invalidating cached rectangles before an older repair can move a dock off-screen.

Cold enable samples show-desktop once outside Overview/Expo, using the same
Muffin compatibility inference as its semantic signal. With no relevant windows
that initial sample does not toggle state. Already visible shell views acquire
ownership before the extension's first panel synchronization.

## Native auto-hide compatibility boundary

`src/nativeAutohideBridge.ts` remains the single boundary allowed to adapt Cinnamon 6.6 private panel visibility methods for floating reveal/hover/intellihide geometry. It patches only the individual panel instance, never global `Panel.prototype`.

Bridged operations remain:

- `_mouseOnPanel()` — extends hover through the floating gap to the monitor edge;
- `_updatePanelVisibility()` — preserves Cinnamon policy while evaluating intellihide against `PanelState.lastDesiredGeometryRect`;
- `_processPanelAutoHide()` — refreshes Cinnamon's own focus/workspace bindings when bridge state or native mode changes;
- `_showPanel()` — the original Cinnamon method maps its zones; before its actor tween starts, Adaptive Panel prepares content length/alignment even when attached to the edge. Only floating panels redirect the destination and adapt hover/intellihide queries.

Cinnamon remains owner of `_queueShowHidePanel()`, native delays, animation duration/easing, clipping, hidden state and `_hidePanel()`.

Intellihide's native `SignalManager` captures `_updatePanelVisibility` by function
identity. Changing the instance method and calling `_processPanelAutoHide` is
insufficient while focus stays unchanged. The bridge now replaces only the exact
captured previous/native callbacks on focus-window position/size and workspace
completion, preserving unrelated listeners and their bookkeeping. This uses the
verified Cinnamon 6.6 `getSignals` tuple contract; `disconnect(signal, object,
callback)` cannot be used here because that implementation drops bookkeeping for
other callbacks on the same object/signal. Stock captures are also recognized
when another extension already wraps the instance method. While Overview/Expo
is visible, the original visibility policy runs; retired wrappers delegate.

The native `_calcBoxSizes` replacement also checks active layout ownership, so a
later extension's saved wrapper chain cannot retain released zone packing.

## Native auto-hide geometry ownership — 3.5.3

`PanelGeometryManager.reassertCached()` no longer treats native auto-hide as ownership of the complete actor rectangle.

During native hide/reveal:

- horizontal panels: Cinnamon owns the animated **Y/thickness** state; Adaptive Panel may repair cached **X/width**;
- vertical panels: Cinnamon owns the animated **X/thickness** state; Adaptive Panel may repair cached **Y/height**.

This lets Overview/Expo and other shell relayouts preserve custom length/alignment without fighting the native edge animation. Repairs use scalar writes only on that orthogonal axis; compound position/size setters can interrupt easing even when their native-axis value is unchanged.

A cold enable while already hidden defers its first length application until native show maps its zones: newly created St.Icon actors can report zero preferred width while unmapped. It remeasures at the original actor ease call, before the first reveal frame, rather than freezing an old width or allocating children itself. `cinnamonAdapter.ts` reads the capability-checked `_hidden`/`_disabled` flags without writing them: Cinnamon 6.6 `getIsVisible()` includes `_shouldShow`, so it reports a queued reveal as visible before `_showPanel()` actually starts. That semantic difference must not expose a floating background while native zones are still hidden. Public visibility remains the fallback when physical flags are unavailable.

Panel context-menu interaction is an explicit exception. While right-clicking, Cinnamon keeps the panel visible; `PanelRuntimeObserver` therefore requests a synchronous full cached-rectangle repair (`forceNativeAutohideFull`) after the native button handler has run. This is event-local and does not replace native hide/show animation ownership.

`changed::panels-autohide` continues to use a single event-driven post-signal-stack reconciliation rather than a structural rebuild.

## Other publication boundaries

- XApp private GTK row hierarchy stays isolated in `xappSettingsCompat.py`.
- Per-instance settings import/export preserves the local native-height journal and rejects invalid profile documents before applying imported values; runtime height writes still require a saved restore baseline.
- Cinnamon panel context-menu private access stays isolated through the existing compatibility integration.
- Public UUID: `adaptive-panel@mykesarria`.
- License: GPL-3.0-or-later.

## Release engineering contract (3.5.3)

`package.json` is the canonical version source. `tools/release_check.py` validates source markers, generated artifacts, checksums and release tags. See `VERSIONING.md`.

### Fit-to-content and floating popup compatibility (unreleased)

Verified against the local Cinnamon 6.6 and 6.8 sources in `ui/panel.js`
(`_calcBoxSizes` in 6.6, `_calculateBoxes` in 6.8), `ui/popupMenu.js`
(`PopupMenu._calculatePosition`) and `ui/tooltips.js`
(`PanelItemTooltip.show`). Compatibility lives in `cinnamonAdapter.ts`.
The panel-local zone calculator packs natural sizes and delegates overflow and
edit-mode allocation to Cinnamon. Menu/tooltip prototype overrides call the
native implementation first, change only the edge coordinate for sources under
managed panel actors, preserve native menu flipping and clamp to the monitor.
Overrides are removed when panels are forgotten/restored; restoration checks
function identity so a later extension's replacement is not overwritten.
Cinnamon source/API changes and visual behavior still require session testing.

Muffin 6.8 emits `notify::allocation` in place of `allocation-changed`.
`cinnamonAdapter.ts` selects one signal and adapts decoration allocation to
the flags-free `Clutter.Actor.allocate(box)` signature. Cinnamon 6.8's
`Panel` is a Clutter actor whose legacy `height` getter returns zone thickness.
Panel geometry uses Clutter's `get_height()` and `set_height()`.

### Corner Bar contour rendering

`StyleEngine` uses the existing platform `Clutter.Canvas`/CJS Cairo API for the
rounded Corner Bar strip. It clears the native rectangular background while
rounding is active, paints the intersection with the panel's full rounded
rectangle in panel-local allocation coordinates, and restores the previous actor content
when rounding is disabled or the extension is removed. It neither changes the
applet's allocation/hit area nor introduces a compositor shader. A real CJS/Cairo
self-check exercises the production draw callback at scale 1 and 2. Desktop/theme
integration still needs visual session validation.

### Native application-button style resets

Cinnamon's grouped window list clears button inline CSS in `setActorAttributes`
while rebuilding icons, padding and margins. `StyleEngine` observes only
`notify::style` on buttons it already owns and coalesces external changes into a
16ms repair. It never restyles or changes children inside that notification.
The repair uses the current native spacing and existing indicator layout, even
while Overview/Expo blocks full panel synchronization. Own CSS writes do not
schedule work; closing, detached and retired records are ignored, and restore or
destroy cancels pending sources. Native indicators remain enabled when custom
indicators are disabled.


### Independent hover-background movement

`appIconHoverAnimationBackgroundEnabled` (`app-icon-hover-animation-background-enabled`)
is a per-panel boolean, defaulting to false for new and existing profiles. It is
shown under application icon hover effects when icon animation is enabled. Only
background translation follows this switch; icon movement, native icon-centre
alignment, clipping and running-window marker tracking retain their existing
behavior. The profile bridge and portable import/export include the new value.


### Audit corrections (2026-10-22)

Native CSS restoration uses function replacements so JavaScript substitution
patterns inside the original CSS remain literal. External style appends survive
both resynchronization and disable, for applets and application buttons.
Removed-panel cleanup has the same per-panel error isolation as active panel
synchronization: failed state remains available for a later cleanup attempt.
Auto-hide settle queues the existing geometry/window/reservation mask for one
panel; window/contact state stays fresh without a global decoration pass.
Window-rounding failures keep their deferred cleanup and notify diagnostics only
after the failed effects have been removed.

Historical animation schema verification found `none`, `zoom` and `bounce` in the
2026-09-29 installed backup; `simple`, `ripple` and `plank` belong to the newer
independent animation setting. Migration retains the existing enablement fallback
and preserves explicit modern choices. No speculative mapping from legacy
Ripple/Plank values was added.

### Stationary panel position through Overview (2026-10-22)

The per-actor native position guard retains both cached coordinates while the
panel is physically visible and has no transition on its hide/reveal axis.
Hidden/disabled panels and active axis transitions keep Cinnamon's requested edge
coordinate. The guard also applies to edge-offset profiles without custom length.
Its cached monitor rectangle must still match the current monitor, since native
relayout may run before Adaptive Panel receives the topology signal.

Overview showing now restores the complete cached visible rectangle of already
initialized docks after the shell maps them, including previously full panels;
cold docks still measure mapped content first. Deferred content preparation after a held gesture uses the same
visible-rectangle repair. Native hidden flags, show/hide policy, clipping and
animation destinations remain under the existing Cinnamon integration.

Overview temporarily selects the configured custom panel mode through the existing
shell ownership reason. Explicit entry/exit synchronization crosses only the
Overview/shell-settle barrier; panel edit, workspace and topology ownership still
block it. Desktop reservations remain unchanged while Overview is active. Exit
recomputes the actual window policy immediately, retaining the later shell settle
as a consistency pass. Any eligible maximized/fullscreen window on a panel's
monitor and active workspace preserves the desktop adaptation, including behind
a focused normal window or dialog. Minimized, closing, other-workspace and
other-monitor windows do not participate; semantic show-desktop clears the
policy. The existing per-monitor snapshot supplies this decision without extra
focus queries or scans. Profiles and the full-panel switch remain unchanged.

### Overview restoration timing (2026-10-22)

`hiding` marks the exit phase and synchronizes the destination geometry through
the existing shell-view boundary. `shell:overview` still owns the native
transition; `shell:overview:hiding` selects desktop presentation without releasing
that ownership. Desktop strut reservations stay unchanged until `hidden`.
Opening or reopening clears the exit phase and immediately selects the custom
profile. Edit, workspace, topology and concurrent Expo ownership still block the
preview; disable clears both phases through the existing ownership cleanup.

Native visibility limitation observed with Cinnamon 6.6.9/X11 and Modern
Overview: in `ui/layout.js`, Chrome `_updateVisibility` handles fullscreen stage
input before `_inOverview`. On multiple monitors it permits a panel over a
fullscreen monitor only when the top modal actor maps to that same monitor.
`getMonitorInfoForActor`/`_findMonitorForRect` use the actor rectangle's center.
A modal covering two side-by-side monitors can therefore map to the second
monitor and suppress a first-monitor panel throughout Overview despite correct
Adaptive Panel geometry. The timing fix does not override this native rule;
this remains an open fullscreen integration issue.

### Incremental resize and overlapping Overview owners (2026-10-22)

WindowTracker distinguishes position and size notifications internally.
Position-only contact keeps the membership snapshot; size notifications refresh
window state without requesting panel decorations, geometry or strut work unless
the adaptive mode actually changes. This includes the global native size signal
and backends that expose maximization/fullscreen changes through size alone.
Explicit global invalidation masks also retain their meaning when no per-panel
map is provided; only an omitted mask implies all domains.

When edit/workspace/Expo/topology ownership ends while Overview remains active,
the existing shell-view preview boundary resumes. Remaining non-Overview owners
still block it. Deferred topology/theme rebuilds remain deferred until native
ownership finishes, and strut reservations remain unchanged during Overview.

### Stable native thickness and settings notifications (2026-10-23)

Cinnamon 6.6.9 `Panel._setPanelHeight()` reads the actor's current thickness and
can replace native icons through `_onPanelZoneSizesChanged()`. Its deferred call
must consume the repaired rectangle when a desktop geometry repair is pending.
The observer now reasserts the cached geometry before invoking that native call;
the existing pointer/actor/geometry guards remain in `PanelGeometryManager`.
Cinnamon-owned interactions retain native thickness authority. Child traversal
still completes before native icon replacement, and no extra timer is added.

The installed `ui/settings.js` updates the backing cache/file in `setValue()`
without calling the binding callback. External file changes reach callbacks
through `_checkSettings()`/`remoteUpdate()`. The runtime test fixture now models
these separately, including bound property getters/setters and unchanged-value
suppression. Session profile checks use atomic external writes plus the native
`org.Cinnamon.updateSetting` notification, matching the settings UI path.


## Phase 1 native integration audit (2026-10-25)

Cinnamon 6.6.9's `PopupBaseMenuItem` exposes a JavaScript `destroy` signal, not
`is_destroyed()`. The panel menu integration now marks only owned destroyed items,
then rebuilds them during normal synchronization. Native child destruction never
triggers synchronous sibling removal/reinsertion.

Fit-to-content method restoration preserves own/inherited identity. Retired
wrappers delegate, and a later replacement is never overwritten. Overview's
explicit presentation pass may cross a pending rebuild wait; other native owners
and pointer/DND guards still win, and the rebuild is retained for safe execution.
A replacement panel generation cancels old geometry/content sources; stale repair
callbacks cannot consume the replacement generation's job.

Applet CSS baselines adopt external edits literally. Safe surviving actors restore
before style retirement; detached topology caches keep weak native baselines until
reuse, with no style writes during forget. Styled actors mark destruction through
a bookkeeping-only signal. Partial SDK binding initialization calls `finalize()`
before discarding its instance, releasing native registration and bound properties.

See `archive/2026-10-25-fase-1-integracao.md` for the findings, test coverage and remaining compatibility
limits. The fullscreen/two-monitor/Modern Overview visibility interaction remains
unresolved and has not been classified as independent of Adaptive Panel.


## Performance audit: native timing and invalidation (2026-10-30)

The installed Cinnamon 6.6.9 uses Muffin's Clutter/Cogl/Meta version 0 typelibs
under `/usr/lib/x86_64-linux-gnu/muffin`. Stage before-paint/after-paint provide
wall-clock paint spans and cadence, not GPU completion or display presentation.
No introspectable presentation callback was found; native PerfLog is left alone
because its original enabled state is not exposed by a getter.

`Gtk.IconTheme.get_default()` emits `changed`; this shares the existing guarded
Cinnamon theme rebuild callback through SignalRegistry. Its teardown and stale
callback behavior remain covered. Native PopupMenu `open-state-changed` refreshes
executable availability on demand; entry identity guards callbacks after removal.
Panel-local profile settles retain the existing 120ms delay and merge pending
panel IDs; a generic settle still supersedes the set with global work.

Linux [DRM client usage statistics](https://docs.kernel.org/gpu/drm-usage-stats.html)
identify shared descriptors by device/client ID. The local collector deduplicates
these before reading render-engine nanoseconds and resident shared-system buffers;
unit-less memory values are bytes. These are Cinnamon-client statistics, not
Adaptive Panel's isolated GPU time or dedicated VRAM. See `archive/2026-10-30-desempenho.md`.
