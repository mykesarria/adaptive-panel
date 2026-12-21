// SPDX-License-Identifier: GPL-3.0-or-later
const Meta = imports.gi.Meta;
const localModules = imports.ui?.extension?.getCurrentExtension?.()?.imports;
const WindowPolicy: AP.WindowPolicyModule = localModules?.windowPolicy ?? require("./windowPolicy");
const MAXIMIZED = 1;
const FULLSCREEN = 2;

class WindowTracker {
    private _options: AP.WindowTrackerOptions;
    private _watchedWindows = new Set<Gjs.Window>();
    private _closing = new WeakSet<Gjs.Window>();
    private _windowGroupIds = new Map<Gjs.Window, string>();
    private _windowMonitorByWindow = new Map<Gjs.Window, number>();
    private _nextWindowGroupId = 0;
    private _windowSnapshotByMonitor = new Map<number, Gjs.Window[]>();
    private _largeWindowSnapshot = new Map<number, AP.LargeWindowState>();
    private _windowStates = new Map<Gjs.Window, { policy: boolean; visible: boolean; flags: number }>();
    private _frameRects = new WeakMap<Gjs.Window, Gjs.Rect>();
    private _lastFrameRects = new WeakMap<Gjs.Window, Gjs.Rect>();
    private _resizedWindows = new Set<Gjs.Window>();
    private _snapshotReady = false;
    private _showingDesktopActive: boolean | null = null;

    constructor(options: AP.WindowTrackerOptions) {
        this._options = options;
    }

    get watchedCount(): number { return this._watchedWindows.size; }
    get snapshotReady(): boolean { return this._snapshotReady; }
    get showingDesktopActive(): boolean { return this._showingDesktopActive === true; }

    hasWindow(win: Gjs.Window): boolean {
        return this._watchedWindows.has(win);
    }

    watchWindow(win: Gjs.Window | null | undefined): void {
        if (!win || this._closing.has(win) || this._watchedWindows.has(win) || win.is_finalized?.() || typeof win.connect !== "function")
            return;
        this._watchedWindows.add(win);
        try {
            const monitor = Number(win.get_monitor());
            if (Number.isFinite(monitor))
                this._windowMonitorByWindow.set(win, monitor);
        } catch (e) { }

        const group = `window:${++this._nextWindowGroupId}`;
        this._windowGroupIds.set(win, group);
        const update = () => {
            if (this._windowGroupIds.get(win) === group)
                this._options.onWindowChanged(win);
        };
        this._options.connect(win, "position-changed", () => {
            if (this._windowGroupIds.get(win) === group)
                this._options.onWindowChanged(win, "position");
        }, group);
        this._options.connect(win, "size-changed", () => {
            if (this._windowGroupIds.get(win) === group)
                this._options.onWindowChanged(win, "size");
        }, group);
        for (const signal of [
            "workspace-changed",
            "notify::minimized", "notify::fullscreen",
            "notify::maximized-horizontally", "notify::maximized-vertically",
            "notify::wm-class", "notify::gtk-application-id"
        ])
            this._options.connect(win, signal, update, group);

        // Muffin exposes monitor-changed on current releases; retain the older
        // notify::monitor spelling only as a fallback, never both at once.
        if (!this._options.connect(win, "monitor-changed", update, group))
            this._options.connect(win, "notify::monitor", update, group);

        const unwatch = () => {
            if (this._windowGroupIds.get(win) !== group || this._closing.has(win))
                return;
            this._closing.add(win);
            this._watchedWindows.delete(win);
            this._windowGroupIds.delete(win);
            this.invalidateSnapshot();
            // Retain only the cached monitor while Muffin tears down the window.
            try { this._options.onWindowChanged(win); }
            finally {
                this._windowMonitorByWindow.delete(win);
                this._options.disconnectGroup(group);
            }
        };
        this._options.connect(win, "unmanaging", unwatch, group);
        this._options.connect(win, "unmanaged", unwatch, group);
    }

    watchExistingWindows(): void {
        const workspace = this._options.getActiveWorkspace();
        if (workspace) {
            try {
                for (const win of workspace.list_windows())
                    this.watchWindow(win);
            } catch (e) { }
        }
        try {
            for (const actor of this._options.getWindowActors() || []) {
                if (!actor || actor.is_finalized?.() || actor.is_destroyed?.())
                    continue;
                const win = actor && actor.get_meta_window ? actor.get_meta_window() : actor && actor.meta_window;
                if (win)
                    this.watchWindow(win);
            }
        } catch (e) { }
    }

    affectedMonitors(win: Gjs.Window | null | undefined): Set<number> {
        let currentMonitor: number | null = null;
        try {
            const value = win && !this._closing.has(win) && !win.is_finalized?.() ? Number(win.get_monitor()) : NaN;
            currentMonitor = Number.isFinite(value) ? value : null;
        } catch (e) {
            currentMonitor = null;
        }
        const previousMonitor = win ? this._windowMonitorByWindow.get(win) : undefined;
        const affected = new Set<number>();
        if (previousMonitor !== undefined && Number.isFinite(previousMonitor))
            affected.add(previousMonitor);
        if (currentMonitor !== null)
            affected.add(currentMonitor);
        if (win && currentMonitor !== null && this._watchedWindows.has(win))
            this._windowMonitorByWindow.set(win, currentMonitor);
        return affected;
    }

    invalidateSnapshot(): void {
        this._snapshotReady = false;
        this._windowSnapshotByMonitor.clear();
        this._largeWindowSnapshot.clear();
        this._windowStates.clear();
        this._frameRects = new WeakMap();
        this._resizedWindows.clear();
    }

    noteGeometryChange(win: Gjs.Window, resize: boolean): void {
        this._frameRects.delete(win);
        if (resize)
            this._resizedWindows.add(win);
    }

    getFrameRect(win: Gjs.Window): Gjs.Rect {
        let rect = this._frameRects.get(win);
        if (!rect) {
            // Keep a plain copy: the last frame must not follow a live object.
            const live = win.get_frame_rect();
            rect = { x: live.x, y: live.y, width: live.width, height: live.height };
            this._frameRects.set(win, rect);
            this._lastFrameRects.set(win, rect);
        }
        return rect;
    }

    getLastFrameRect(win: Gjs.Window): Gjs.Rect | undefined { return this._lastFrameRects.get(win); }

    /**
     * Whether a window still has the policy, visibility and maximize/fullscreen
     * flags recorded by the current snapshot. Used to route plain moves and
     * resizes without a full window-layout pass.
     */
    /**
     * Whether the current snapshot counts this window for panel contact, or
     * undefined when the snapshot does not know it. Minimize, workspace,
     * maximize and fullscreen changes all have their own signals, which
     * invalidate this answer through a full window pass.
     */
    knownRelevance(win: Gjs.Window): boolean | undefined {
        if (!this._snapshotReady)
            return undefined;
        const state = this._windowStates.get(win);
        if (state)
            return state.visible;
        // The snapshot lists the active workspace only. A window located
        // elsewhere never counts; anything else is unknown here.
        try {
            const workspace = this._options.getActiveWorkspace();
            if (workspace && typeof win.located_on_workspace === "function" && !win.located_on_workspace(workspace))
                return false;
        } catch (e) { }
        return undefined;
    }

    windowStateUnchanged(win: Gjs.Window): boolean {
        if (!this._snapshotReady)
            return false;
        const state = this._windowStates.get(win);
        const workspace = this._options.getActiveWorkspace();
        if (!state || !workspace)
            return false;
        try {
            if (state.policy !== this._isPolicyRelevantWindow(win, workspace) || state.visible !== this.isRelevantWindow(win))
                return false;
            return !(state.policy || state.visible) || state.flags === this._windowFlags(win);
        } catch (e) {
            return false;
        }
    }

    windowLayoutChanged(checkFlags: boolean): boolean {
        if (!this._snapshotReady)
            return true;
        if (this._resizedWindows.size) {
            const workspace = this._options.getActiveWorkspace();
            for (const win of this._resizedWindows) {
                const state = this._windowStates.get(win);
                if (!state || !workspace || state.policy !== this._isPolicyRelevantWindow(win, workspace) ||
                    state.visible !== this.isRelevantWindow(win) ||
                    ((state.policy || state.visible) && state.flags !== this._windowFlags(win)))
                    return true;
            }
            this._resizedWindows.clear();
        }
        // Some backends publish maximize flags after the size signal.
        if (checkFlags) {
            for (const [win, state] of this._windowStates) {
                if ((state.policy || state.visible) && state.flags !== this._windowFlags(win))
                    return true;
            }
        }
        return false;
    }

    private _windowFlags(win: Gjs.Window): number {
        return (WindowPolicy.isFullyMaximized(win) ? MAXIMIZED : 0) | (this.isFullscreen(win) ? FULLSCREEN : 0);
    }

    private _readShowingDesktopCompat(workspace: Gjs.Workspace | null): boolean | null {
        try {
            if (workspace && typeof workspace.get_showing_desktop === "function")
                return !!workspace.get_showing_desktop();
            if (workspace && typeof workspace.showing_desktop === "boolean")
                return workspace.showing_desktop;
        } catch (e) { }
        return null;
    }

    handleShowingDesktopChanged(): boolean {
        const workspace = this._options.getActiveWorkspace();
        if (!workspace) {
            this._showingDesktopActive = null;
            this.invalidateSnapshot();
            return false;
        }

        // Meta.WorkspaceManager exposes the semantic showing-desktop-changed
        // signal, but current Muffin does not expose the private workspace
        // showing_desktop bit as a public Workspace property/getter.  Prefer a
        // legacy/public compatibility getter when one exists; otherwise infer
        // the new state at this semantic edge (or a cold enable outside shell views) from
        // showing_on_its_workspace(), which synchronously includes Muffin's
        // show-desktop policy.  We intentionally do NOT use this paint-facing
        // predicate during ordinary snapshots because Overview implementations
        // can temporarily hide windows without entering show-desktop mode.
        const direct = this._readShowingDesktopCompat(workspace);
        if (direct !== null) {
            this._showingDesktopActive = direct;
            this.invalidateSnapshot();
            return direct;
        }

        let windows: Gjs.Window[] = [];
        try { windows = workspace.list_windows(); } catch (e) { windows = []; }
        let candidates = 0;
        let visible = 0;
        for (const win of windows) {
            if (!this._isPolicyRelevantWindow(win, workspace))
                continue;
            candidates++;
            try {
                if (typeof win.showing_on_its_workspace === "function" && win.showing_on_its_workspace())
                    visible++;
                else if (typeof win.showing_on_its_workspace !== "function" &&
                         !(typeof win.is_hidden === "function" && win.is_hidden()))
                    visible++;
            } catch (e) { }
        }

        // With no ordinary windows the native state can be either value.
        this._showingDesktopActive = candidates > 0 ? visible === 0 : null;

        this.invalidateSnapshot();
        return this.showingDesktopActive;
    }

    buildSnapshot(): void {
        if (this._snapshotReady)
            return;
        this._snapshotReady = true;
        this._windowSnapshotByMonitor.clear();
        this._largeWindowSnapshot.clear();
        this._options.metrics.windowSnapshotBuilds++;

        const workspace = this._options.getActiveWorkspace();
        if (!workspace)
            return;
        const directShowingDesktop = this._readShowingDesktopCompat(workspace);
        if (directShowingDesktop !== null)
            this._showingDesktopActive = directShowingDesktop;
        if (this._showingDesktopActive)
            return;
        const inferDesktop = this._showingDesktopActive === null && this._options.canInferShowingDesktop?.() !== false;

        let windows: Gjs.Window[] = [];
        try { windows = workspace.list_windows(); } catch (e) { windows = []; }
        for (const win of windows) {
            this._options.metrics.windowsScanned++;

            // Adaptive panel mode is a logical desktop policy, not a paint-state
            // policy. Overview implementations can temporarily hide/unmap normal
            // windows while keeping them maximized/fullscreen on the active
            // workspace. Preserve that state independently from the stricter
            // visible-window snapshot used for panel contact calculations.
            const policy = this._isPolicyRelevantWindow(win, workspace);
            const visible = this.isRelevantWindow(win);
            if (inferDesktop && visible)
                this._showingDesktopActive = false;
            const flags = policy || visible ? this._windowFlags(win) : 0;
            this._windowStates.set(win, { policy, visible, flags });
            if (!policy && !visible)
                continue;
            let monitor: number;
            try { monitor = Number(win.get_monitor()); } catch (e) { continue; }
            if (!Number.isFinite(monitor))
                continue;
            if (policy && flags) {
                const large = this._largeWindowSnapshot.get(monitor) || { maximized: false, fullscreen: false };
                if (flags & MAXIMIZED) large.maximized = true;
                if (flags & FULLSCREEN) large.fullscreen = true;
                this._largeWindowSnapshot.set(monitor, large);
            }
            if (!visible)
                continue;
            let list = this._windowSnapshotByMonitor.get(monitor);
            if (!list) {
                list = [];
                this._windowSnapshotByMonitor.set(monitor, list);
            }
            list.push(win);
        }
        if (inferDesktop && this._showingDesktopActive === null)
            this._largeWindowSnapshot.clear();
    }

    getLargeWindowState(monitor: number): AP.LargeWindowState {
        this.buildSnapshot();
        const cached = this._largeWindowSnapshot.get(Number(monitor));
        return cached ? { maximized: !!cached.maximized, fullscreen: !!cached.fullscreen } : { maximized: false, fullscreen: false };
    }

    getWindowsForMonitor(monitor: number): Gjs.Window[] {
        this.buildSnapshot();
        return this._windowSnapshotByMonitor.get(Number(monitor)) || [];
    }

    *getWindowsOnOtherMonitors(monitor: number): Iterable<Gjs.Window> {
        for (const [index, windows] of this._windowSnapshotByMonitor)
            if (index !== monitor) yield* windows;
    }

    private _isPolicyRelevantWindow(win: Gjs.Window | null, workspace: Gjs.Workspace): boolean {
        if (!win || this._closing.has(win) || win.is_finalized?.())
            return false;
        try { if (win.minimized) return false; } catch (e) { }
        try {
            if (typeof win.located_on_workspace === "function" && !win.located_on_workspace(workspace))
                return false;
        } catch (e) { }
        try {
            const type = win.get_window_type();
            if (type !== Meta.WindowType.NORMAL && type !== Meta.WindowType.DIALOG &&
                type !== Meta.WindowType.MODAL_DIALOG && type !== Meta.WindowType.UTILITY)
                return false;
            let parent = win.get_transient_for?.();
            if (!parent) return true;
            // Minimized ancestors hide transients logically, independently of Overview paint.
            const ancestors = new Set<Gjs.Window>([win]);
            while (parent) {
                if (ancestors.has(parent) || parent.is_finalized?.() || parent.minimized)
                    return false;
                ancestors.add(parent);
                parent = parent.get_transient_for?.();
            }
            return true;
        } catch (e) {
            return false;
        }
    }

    isRelevantWindow(win: Gjs.Window | null): boolean {
        if (!win || this._closing.has(win) || win.is_finalized?.())
            return false;
        try { if (win.minimized) return false; } catch (e) { }
        try {
            if (typeof win.showing_on_its_workspace === "function" && !win.showing_on_its_workspace())
                return false;
        } catch (e) { }
        try {
            if (typeof win.is_hidden === "function" && win.is_hidden())
                return false;
        } catch (e) { }
        try {
            const type = win.get_window_type();
            return type === Meta.WindowType.NORMAL ||
                   type === Meta.WindowType.DIALOG ||
                   type === Meta.WindowType.MODAL_DIALOG ||
                   type === Meta.WindowType.UTILITY;
        } catch (e) {
            return false;
        }
    }

    isFullscreen(win: Gjs.WindowFlags): boolean {
        try {
            if (typeof win.is_fullscreen === "function")
                return !!win.is_fullscreen();
        } catch (e) { }
        try { return win.fullscreen === true; } catch (e) { return false; }
    }

    clear(): void {
        for (const group of this._windowGroupIds.values())
            this._options.disconnectGroup(group);
        this._watchedWindows.clear();
        this._windowGroupIds.clear();
        this._windowMonitorByWindow.clear();
        this._showingDesktopActive = null;
        this._lastFrameRects = new WeakMap();
        this.invalidateSnapshot();
    }
}

var api = { WindowTracker };
if (typeof module !== "undefined")
    module.exports = api;
