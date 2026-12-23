// SPDX-License-Identifier: GPL-3.0-or-later
declare namespace AP {
    interface StyleEngineOptions {
        metrics: PerformanceMetrics;
        requestRefresh(panel: Gjs.Panel, state: PanelState): void;
        onWindowItemsChanged(panelId: string): void;
        onError(message: string): void;
        /** True while a panel style write must not start an St CSS transition. */
        isTransitionSuppressed?(): boolean;
        onTransitionSuppressed?(panelId: string): void;
    }

    interface StyleEngineInstance {
        syncFocusedIndicators(panelId: string): void;
        applicationRadiusLimit(panelId: string): number | null;
        readActorStyle(actor: Gjs.Actor | null | undefined): string | null;
        readThemeColor(actor: Gjs.StActor, nativeStyle?: string | null): Gjs.Rgb;
        refreshNativeTheme(panel: Gjs.Panel, state: PanelState): boolean;
        sync(panel: Gjs.Panel, state: PanelState, prefs: PanelProfileValues, opacity: number, force: boolean, decorations?: boolean): void;
        syncAllocation(panel: Gjs.Panel, state: PanelState, prefs: PanelProfileValues): void;
        restoreDecorations(panel: Gjs.Panel, state: PanelState): void;
        restorePanel(panel: Gjs.Panel, state: PanelState): void;
        forgetState(state: PanelState | null | undefined): void;
        forgetStaleDecorations(panel: Gjs.Panel, state: PanelState): void;
    }

    interface StyleEngineModule {
        itemBackgroundRect(width: number, height: number, radius: number, cx?: number, cy?: number, commonSide?: number): Gjs.Rect & { radius: number };
        StyleEngine: new (options: StyleEngineOptions) => StyleEngineInstance;
    }
}
