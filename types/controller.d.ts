// SPDX-License-Identifier: GPL-3.0-or-later
/** Controller shape for the legacy prototype-based Cinnamon entry point. */
declare namespace AP {
    interface PerformanceMetrics {
        updateRequests: number; coalescedUpdates: number; syncPasses: number; panelSyncs: number;
        windowSnapshotBuilds: number; windowsScanned: number; geometryWrites: number; geometryWritesAvoided: number;
        styleWrites: number; styleWritesAvoided: number; strutCreates: number; strutUpdates: number; strutReuses: number;
        workareaUpdates: number; selfHeals: number; fastGeometryRepairs: number; windowContactSkips: number; ownershipDeferrals: number; ownershipReconciliations: number; ownershipBoundaryRepairs: number; invariantFailures: number; totalSyncMs: number; lastSyncMs: number; worstSyncMs: number;
    }
    interface ControllerMethods {
        _init(metadata: Gjs.Metadata): void;
        _initSettings(): void;
        enable(): void;
        _activate(): void;
        disable(): void;
        _onSettingsChanged(): void;
        _onPanelMenuSettingsChanged(): void;
        _onLegacyPanelSettingChanged(key?: keyof PanelProfileValues): void;
        _onProfilesChanged(raw?: unknown): void;
        _invalidateProfileApplicationState(panelIds: Set<string>): void;
        _legacyPanelValues(): AP.PanelProfileValues;
        _savePanelProfiles(doc: AP.PanelProfilesDocument): void;
        _mainPanelId(panels: Gjs.Panel[]): string | null;
        _ensurePanelProfiles(): void;
        _notifySettingsRefused(): void;
        _readConfiguredPanelIds(): Set<string>;
        _retireRemovedPanelProfiles(): void;
        _getPanelProfile(panel: Gjs.Panel): AP.PanelProfile | null;
        _syncWindowRounder(): void;
        _adoptNativePanelHeights(): void;
        _deferSaves(): void;
        _cancelDeferredSaves(): void;
        _saveAdoptedProfiles(): void;
        _onNativeStrutSettingsChanged(): void;
        _queueUpdate(mask?: number, panelId?: string | number): void;
        _queueWindowUpdate(win: Gjs.Window | null | undefined, change?: "position" | "size"): void;
        _windowContactUnchanged(win: Gjs.Window, previousFrame: Gjs.Rect | null | undefined, change: "position" | "size"): boolean;
        _getPanels(): Gjs.Panel[];
        _isHorizontalPanel(panel: Gjs.Panel): boolean;
        _isVerticalPanel(panel: Gjs.Panel): boolean;
        _isSupportedPanel(panel: Gjs.Panel): boolean;
        _panelPositionName(panel: Gjs.Panel): AP.PanelPosition;
        _getTargetPanels(reconcile?: boolean): Gjs.Panel[];
        _panelKey(panel: Gjs.Panel): string;
        _getCurrentPanelById(panelId: string | number): Gjs.Panel | null;
        _refreshNativeThemeState(): void;
        _syncAllPanels(force: boolean, globalMask?: number, panelMasks?: Map<string, number> | null): void;
        _syncPendingPanels(mask: number): void;
        _followNativeThickness(): void;
        _appletsStillLoading(panelId: string, previous: Gjs.Rect | null, next: Gjs.Rect | null): boolean;
        _restorePanel(panel: Gjs.Panel | null, state: AP.PanelState | null | undefined): void;
        _restoreAllPanels(): void;
        _writeDiagnostics(): void;
        _exportDiagnostics(): void;
        _buildDiagnosticsJson(): string | null;
    }
    interface Controller extends Preferences, ControllerMethods {

        metadata: Gjs.Metadata;
        _enabled: boolean;
        _syncing: boolean;
        _signalRegistry: AP.SignalRegistryInstance;
        _panelRuntimeObserver: AP.PanelRuntimeObserverInstance;
        _panelContextMenuIntegration: AP.PanelContextMenuIntegrationInstance;
        _nativeAutohideBridge: AP.NativeAutohideBridgeInstance;
        _panelOwnership: AP.PanelOwnershipCoordinator;
        _nativeInteractionCoordinator: AP.NativeInteractionCoordinatorInstance;
        _windowTracker: AP.WindowTrackerInstance;
        _updateScheduler: AP.UpdateSchedulerInstance;
        _strutWorkareaManager: AP.StrutWorkareaManagerInstance;
        _styleEngine: AP.StyleEngineInstance;
        _panelHeightManager: AP.PanelHeightManagerInstance;
        _panelStateManager: AP.PanelStateManagerInstance;
        _panelGeometryManager: AP.PanelGeometryManagerInstance;
        _panelSyncCoordinator: AP.PanelSyncCoordinatorInstance;
        _metrics: AP.PerformanceMetrics;
        _themeDirty: boolean;
        _rounder: AP.Rounder | null;
        _rounderError: string | null;
        _profilesDoc: AP.PanelProfilesDocument;
        _normalizedProfiles: WeakMap<AP.PanelProfile, AP.PanelProfile>;
        _writingProfiles: boolean;
        _profilesUnsaved: boolean;
        _deferredSaveId: number;
        _appletsSettledAt: number;
        _contentReadings: Map<string, string>;
        _invalidProfiles: boolean;
        _configuredPanelIds: Set<string>;
        _panelStates: Map<string, AP.PanelState>;
        _diagnosticsPath: string;
        _diagnosticsBus: Gjs.GioDBusExportedObject | null;
        _diagnosticsWriter: AP.DiagnosticsWriter;
        settings: Gjs.ExtensionSettings | null;
    }
    interface ControllerConstructor { new (metadata: Gjs.Metadata): Controller; }
}
