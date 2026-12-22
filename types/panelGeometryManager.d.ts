// SPDX-License-Identifier: GPL-3.0-or-later
declare namespace AP {
    interface PanelGeometryManagerOptions {
        metrics: PerformanceMetrics;
        panelHeightManager: PanelHeightManagerInstance;
        strutWorkareaManager: StrutWorkareaManagerInstance;
        getPanels(): Gjs.Panel[];
        getPanelState(panelId: string): PanelState | undefined;
        panelKey(panel: Gjs.Panel): string;
        panelPositionName(panel: Gjs.Panel): PanelPosition;
        isHorizontalPanel(panel: Gjs.Panel): boolean;
        isSupportedPanel(panel: Gjs.Panel): boolean;
        isEnabled(): boolean;
        isSyncing(): boolean;
        isPanelEditModeActive(): boolean;
        cancelAutohideReconcile(panelId: string | number): void;
        scheduleAutohideReconcile(panel: Gjs.Panel): void;
        scheduleRebuild(reason: string, delay?: number): void;
        queueContentUpdate(panelId: string): void;
        onError(message: string): void;
    }

    interface PanelGeometryManagerInstance {
        requestRefresh(panel: Gjs.Panel, state: PanelState): void;
        prepareReveal(panel: Gjs.Panel, state: PanelState): void;
        reassertCached(panel: Gjs.Panel, state: PanelState, allowDuringPanelEdit?: boolean, forceNativeAutohideFull?: boolean): boolean;
        nativeGeometry(panel: Gjs.Panel, actor: Gjs.Actor | null): PanelGeometry | null;
        needsNativeReconcile(panel: Gjs.Panel, actor: Gjs.Actor | null): boolean;
        restoreNative(panel: Gjs.Panel, state: PanelState): void;
        sync(panel: Gjs.Panel, state: PanelState, prefs: PanelProfileValues, force: boolean, cacheOnly?: boolean): boolean;
        getActorGeometry(panel: Gjs.Panel, actor: Gjs.Actor | null): PanelGeometry;
    }

    interface PanelGeometryManagerModule {
        PanelGeometryManager: new (options: PanelGeometryManagerOptions) => PanelGeometryManagerInstance;
    }
}
