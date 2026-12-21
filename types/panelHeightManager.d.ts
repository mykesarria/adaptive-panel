// SPDX-License-Identifier: GPL-3.0-or-later
declare namespace AP {
    interface PanelHeightManagerOptions {
        panelKey(panel: Gjs.Panel): string;
        readJournal(): string;
        writeJournal(raw: string): void;
        onError(message: string): void;
    }

    interface PanelHeightManagerInstance {
        readonly writing: boolean;
        readBaselines(): Record<string, string | null>;
        getNativeThickness(panel: Gjs.Panel, fallback?: number): number;
        sync(panel: Gjs.Panel, state: PanelState, prefs: PanelProfileValues): void;
        externalThickness(panel: Gjs.Panel): number | null;
        restore(panel: Gjs.Panel, state: PanelState): void;
        restoreById(panelId: string, state?: PanelState): void;
    }

    interface PanelHeightManagerModule {
        PanelHeightManager: new (options: PanelHeightManagerOptions) => PanelHeightManagerInstance;
    }
}
