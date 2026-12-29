// SPDX-License-Identifier: GPL-3.0-or-later
declare namespace AP {
    interface PanelSyncCoordinatorOptions {
        metrics: PerformanceMetrics;
        panelStateManager: PanelStateManagerInstance;
        panelHeightManager: PanelHeightManagerInstance;
        styleEngine: StyleEngineInstance;
        strutWorkareaManager: StrutWorkareaManagerInstance;
        nativeAutohideBridge: NativeAutohideBridgeInstance;
        windowTracker: WindowTrackerInstance;
        getTargetPanels(): Gjs.Panel[];
        panelKey(panel: Gjs.Panel): string;
        getCurrentPanelById(panelId: string | number): Gjs.Panel | null;
        disposePanelRuntime(panelId: string, state: PanelState | undefined, currentPanel: Gjs.Panel | null): void;
        getPanelProfile(panel: Gjs.Panel): PanelProfile | null;
        watchPanelContent(panel: Gjs.Panel, mode: PanelContentWatch): void;
        isPanelEditModeActive(): boolean;
        isPanelEditPreviewSync(): boolean;
        isOverviewActive(): boolean;
        isOverviewTransitionActive(): boolean;
        isOverviewStyleDeferred?(): boolean;
        onStyleDeferred?(panelId: string, mask: number): void;
        scheduleGeometrySettle(panelId: string | number): void;
        panelGeometryManager: PanelGeometryManagerInstance;
        panelPositionName(panel: Gjs.Panel): PanelPosition;
        isHorizontalPanel(panel: Gjs.Panel): boolean;
        scheduleRebuild(reason: string, delay?: number): void;
        writeDiagnostics(): void;
        onError(message: string): void;
    }

    interface PanelSyncCoordinatorInstance {
        syncAll(force: boolean, globalMask?: number, panelMasks?: Map<string, number> | null): void;
    }

    interface PanelSyncCoordinatorModule {
        PanelSyncCoordinator: new (options: PanelSyncCoordinatorOptions) => PanelSyncCoordinatorInstance;
    }
}
