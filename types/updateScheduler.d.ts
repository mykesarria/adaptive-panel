// SPDX-License-Identifier: GPL-3.0-or-later
declare namespace AP {
    interface UpdateSchedulerOptions {
        isEnabled(): boolean;
        isBlocked(): boolean;
        invalidateWindows(): void;
        onSync(globalMask: number, panelMasks: Map<string, number>): void;
        onError(message: string): void;
        metrics: AP.PerformanceMetrics;
    }
    interface PendingUpdates {
        globalMask: number;
        panelMasks: Map<string, number>;
    }
    interface UpdateSchedulerInstance {
        readonly pendingGlobalDirtyMask: number;
        readonly pendingPanelDirtyCount: number;
        readonly pendingIdleUpdate: boolean;
        markGlobal(mask: number): void;
        markPanel(panelId: string | number, mask: number): void;
        queue(mask?: number, panelId?: string | number): void;
        queuePanels(mask: number, panelIds: Array<string | number>, fallbackGlobalMask?: number): void;
        clearPending(): void;
        takePending(): PendingUpdates;
        cancel(): void;
    }
    interface UpdateSchedulerModule {
        DIRTY_GEOMETRY: number;
        DIRTY_STYLE: number;
        DIRTY_WINDOWS: number;
        DIRTY_STRUT: number;
        DIRTY_CONTENT: number;
        DIRTY_DIAGNOSTICS: number;
        DIRTY_WINDOW_CONTACT: number;
        DIRTY_WINDOW_FOCUS: number;
        DIRTY_CONTENT_ALLOCATION: number;
        DIRTY_ALL: number;
        UpdateScheduler: new (options: AP.UpdateSchedulerOptions) => AP.UpdateSchedulerInstance;
    }
}
