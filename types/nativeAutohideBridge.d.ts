// SPDX-License-Identifier: GPL-3.0-or-later
declare namespace AP {
    interface NativeAutohideBridgeOptions {
        getNativeAutohideMode(panel: Gjs.Panel): string;
        panelPositionName(panel: Gjs.Panel): PanelPosition;
        prepareReveal(panel: Gjs.Panel, state: PanelState): void;
        onError(message: string): void;
    }

    interface NativeAutohideBridgeInstance {
        readonly patchedPanelCount: number;
        sync(panel: Gjs.Panel, state: PanelState, prefs: PanelProfileValues): void;
        restore(panel: Gjs.Panel | null | undefined, reconnect?: boolean): void;
        forget(panelId: string): void;
        clear(): void;
    }

    interface NativeAutohideBridgeModule {
        NativeAutohideBridge: new (options: NativeAutohideBridgeOptions) => NativeAutohideBridgeInstance;
    }
}
