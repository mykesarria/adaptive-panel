// SPDX-License-Identifier: GPL-3.0-or-later
declare namespace AP {
    interface PanelStateManagerOptions {
        panelKey(panel: Gjs.Panel): string;
        panelPositionName(panel: Gjs.Panel): PanelPosition;
        getCurrentPanelById(panelId: string): Gjs.Panel | null;
        watchPanelActor(panel: Gjs.Panel, state: PanelState): void;
        cancelAutohideReconcile(panelId: string | number): void;
        styleEngine: StyleEngineInstance;
        strutWorkareaManager: StrutWorkareaManagerInstance;
    }

    interface PanelStateManagerInstance {
        readonly states: Map<string, PanelState>;
        capture(panel: Gjs.Panel): PanelState | null;
        handlePlacementChange(panel: Gjs.Panel, state: PanelState): boolean;
        prepareTopologyChange(): void;
        invalidateDerived(state: PanelState): void;
        disposeWithoutPanel(state: PanelState | null | undefined): void;
    }

    interface PanelStateManagerModule {
        PanelStateManager: new (options: PanelStateManagerOptions) => PanelStateManagerInstance;
    }
}
