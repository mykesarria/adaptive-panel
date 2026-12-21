// SPDX-License-Identifier: GPL-3.0-or-later
declare namespace AP {
    interface WindowTrackerOptions {
        getActiveWorkspace(): Gjs.Workspace | null;
        canInferShowingDesktop?(): boolean;
        getWindowActors(): Gjs.WindowActor[];
        connect(object: Gjs.SignalEmitter, signal: string, callback: Gjs.SignalCallback, group: string): boolean;
        disconnectGroup(group: string): void;
        onWindowChanged(win: Gjs.Window, change?: "position" | "size"): void;
        metrics: AP.PerformanceMetrics;
    }
    interface WindowTrackerInstance {
        readonly watchedCount: number;
        readonly snapshotReady: boolean;
        readonly showingDesktopActive: boolean;
        hasWindow(win: Gjs.Window): boolean;
        watchWindow(win: Gjs.Window | null | undefined): void;
        watchExistingWindows(): void;
        affectedMonitors(win: Gjs.Window | null | undefined): Set<number>;
        invalidateSnapshot(): void;
        handleShowingDesktopChanged(): boolean;
        buildSnapshot(): void;
        noteGeometryChange(win: Gjs.Window, resize: boolean): void;
        windowLayoutChanged(checkFlags: boolean): boolean;
        getFrameRect(win: Gjs.Window): Gjs.Rect;
        getLastFrameRect(win: Gjs.Window): Gjs.Rect | undefined;
        windowStateUnchanged(win: Gjs.Window): boolean;
        knownRelevance(win: Gjs.Window): boolean | undefined;
        getLargeWindowState(monitor: number): AP.LargeWindowState;
        getWindowsForMonitor(monitor: number): Gjs.Window[];
        getWindowsOnOtherMonitors(monitor: number): Iterable<Gjs.Window>;
        isRelevantWindow(win: Gjs.Window | null): boolean;
        isFullscreen(win: Gjs.WindowFlags): boolean;
        clear(): void;
    }
    interface WindowTrackerModule {
        WindowTracker: new (options: AP.WindowTrackerOptions) => AP.WindowTrackerInstance;
    }
}
