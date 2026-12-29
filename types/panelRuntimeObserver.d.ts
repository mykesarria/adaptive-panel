// SPDX-License-Identifier: GPL-3.0-or-later
declare namespace AP {
    type PanelContentWatch = "geometry" | "style" | "applets";
    interface PanelRuntimeObserverSnapshot {
        watchedPanelActors: number;
        watchedPanelContentActors: number;
        pendingAutohideReconciles: number;
        pendingGeometrySettles: number;
    }

    interface PanelRuntimeObserverOptions {
        signals: SignalRegistryInstance;
        metrics: PerformanceMetrics;
        panelGeometryManager: PanelGeometryManagerInstance;
        panelKey(panel: Gjs.Panel): string;
        isEnabled(): boolean;
        isSyncing(): boolean;
        isPanelEditModeActive(): boolean;
        isCinnamonOwned(): boolean;
        refreshContentGeometry(panelId: string): boolean;
        getPanelState(panelId: string): PanelState | undefined;
        queueUpdate(mask?: number, panelId?: string | number): void;
        windowLayoutMask: number;
        geometryReservationMask: number;
        windowStyleMask: number;
        styleGeometryDiagnosticsMask: number;
        contentStyleDiagnosticsMask?: number;
        contentAllocationMask: number;
        contentAllocationGeometryMask: number;
        contentGeometryStrutDiagnosticsMask: number;
    }

    interface PanelRuntimeObserverInstance {
        readonly panelActorById: Map<string, Gjs.Actor>;
        readonly contentActorsByPanel: Map<string, Set<Gjs.Actor>>;
        readonly watchedPanelActors: Set<Gjs.Actor>;
        readonly watchedPanelContentActors: Set<Gjs.Actor>;
        readonly autohideSettleIds: Map<string, number>;
        readonly geometrySettleIds: Map<string, number>;
        watchPanelActor(panel: Gjs.Panel, state: PanelState): void;
        watchPanelContent(panel: Gjs.Panel, mode?: PanelContentWatch): void;
        clearPanelContentWatch(panelId: string | number): void;
        forgetPanel(panelId: string | number): void;
        scheduleAutohideReconcile(panel: Gjs.Panel): void;
        cancelAutohideReconcile(panelId: string | number): void;
        cancelAutohideReconciles(): void;
        scheduleContentSettle(panelId: string | number): void;
        scheduleGeometrySettle(panelId: string | number, delay?: number): void;
        cancelGeometrySettle(panelId: string | number): void;
        cancelGeometrySettles(): void;
        clearTracking(): void;
        snapshot(): PanelRuntimeObserverSnapshot;
    }

    interface PanelRuntimeObserverModule {
        PanelRuntimeObserver: new (options: PanelRuntimeObserverOptions) => PanelRuntimeObserverInstance;
    }
}
