// SPDX-License-Identifier: GPL-3.0-or-later
declare namespace AP {
    type ReservationReason = 'native' | 'explicit';

    interface StrutWorkareaManagerOptions {
        metrics: PerformanceMetrics;
        onError(message: string): void;
    }

    interface StrutWorkareaManagerInstance {
        getNativeAutohideMode(panel: Gjs.Panel): string;
        invalidateNativePolicyCache(): void;
        sync(panel: Gjs.Panel, state: PanelState, geometry: PanelGeometry, prefs: PanelProfileValues, force: boolean): void;
        restoreNative(panel: Gjs.Panel, state: PanelState): void;
        destroyReservation(state: PanelState | null | undefined): void;
        refreshWorkarea(): void;
    }

    interface StrutWorkareaManagerModule {
        StrutWorkareaManager: new (options: StrutWorkareaManagerOptions) => StrutWorkareaManagerInstance;
    }
}
