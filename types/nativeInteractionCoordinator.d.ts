// SPDX-License-Identifier: GPL-3.0-or-later
declare namespace AP {
    interface NativeInteractionSnapshot {
        pendingProfileSettle: boolean;
        pendingRebuild: boolean;
        deferredRebuildReason: string | null;
        workspaceSwitching: boolean;
        pendingWorkspaceSettle: boolean;
        pendingWorkspaceUpdate: boolean;
        workspaceCompletionLatched: boolean;
        shellTransitionActive: boolean;
        shellTransitionSources: string[];
        pendingShellSettle: boolean;
        pendingShellUpdate: boolean;
        pendingPanelTopologyUpdate: boolean;
        panelEditModeActive: boolean;
        panelEditPreviewSync: boolean;
    }
    interface NativeInteractionCoordinatorOptions {
        ownership: PanelOwnershipCoordinator;
        updateScheduler: UpdateSchedulerInstance;
        signals: SignalRegistryInstance;
        metrics: PerformanceMetrics;
        isEnabled(): boolean;
        readPanelEditMode(): boolean;
        syncAll(force: boolean, globalMask?: number, panelMasks?: Map<string, number> | null): void;
        syncPending(mask: number): void;
        invalidateWindowSnapshot(): void;
        watchExistingWindows(): void;
        prepareTopologyChange(): void;
        performRebuild(reason: string): void;
        writeDiagnostics(): void;
        onError(message: string): void;
    }
    interface NativeInteractionCoordinatorInstance {
        readonly panelEditModeActive: boolean;
        readonly panelEditPreviewSync: boolean;
        readonly shellViewSync: boolean;
        readonly overviewStyleDeferred: boolean;
        readonly styleTransitionSuppressed: boolean;
        readonly rebuildPending: boolean;
        readonly rebuildSourceId: number;
        readonly profileSettleSourceId: number;
        readonly workspaceSettleSourceId: number;
        readonly workspaceCompletionLatchSourceId: number;
        readonly shellSettleSourceId: number;
        readonly panelTopologySettleSourceId: number;
        readonly deferredRebuildReason: string | null;
        initialize(): void;
        cancelAll(): void;
        scheduleProfileSettledSync(panelIds?: Set<string>): void;
        cancelProfileSettledSync(): void;
        onPanelEditModeChanged(): void;
        syncPanelEditPreview(force?: boolean): void;
        syncShellView(pendingOnly?: boolean): void;
        deferSync(force: boolean, globalMask?: number, panelMasks?: Map<string, number> | null): boolean;
        reconcileAfterOwnership(context: string): void;
        beginWorkspaceSwitch(windowActors?: Gjs.WindowActor[]): void;
        completeWorkspaceSwitch(): void;
        scheduleWorkspaceSync(delay?: number): void;
        cancelWorkspaceSync(): void;
        cancelWorkspaceCompletionLatch(): void;
        beginShellTransition(source: string, deferOverviewStyle?: boolean): void;
        markShellTransitionHiding(source: string): void;
        settleOverviewStyle(): void;
        completeShellTransition(source: string): void;
        scheduleShellSettledSync(delay?: number): void;
        cancelShellSettledSync(): void;
        onPanelTopologyChanged(): void;
        cancelPanelTopologySettle(): void;
        scheduleRebuild(reason: string, delay?: number): void;
        cancelRebuild(): void;
        snapshot(): NativeInteractionSnapshot;
    }
    interface NativeInteractionCoordinatorModule {
        NativeInteractionCoordinator: new (options: NativeInteractionCoordinatorOptions) => NativeInteractionCoordinatorInstance;
    }
}
