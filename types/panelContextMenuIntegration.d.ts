// SPDX-License-Identifier: GPL-3.0-or-later
declare namespace AP {
    interface PanelContextMenuEntry {
        menu: Gjs.PanelContextMenuLike;
        settingsItem: Gjs.PopupMenuItemLike;
        processItem: Gjs.PopupMenuItemLike | null;
    }

    interface PanelContextMenuIntegrationOptions {
        uuid: string;
        signals: SignalRegistryInstance;
        selectPanel(panelId: string): void;
        showProcessManager(): boolean;
        onError(message: string): void;
    }

    interface PanelContextMenuIntegrationInstance {
        readonly entries: Map<string, PanelContextMenuEntry>;
        sync(panels: Gjs.Panel[], refreshAvailability?: boolean): void;
        ensure(panel: Gjs.Panel, refreshAvailability?: boolean): boolean;
        forget(panelId: string | number): void;
        clear(): void;
    }

    interface PanelContextMenuIntegrationModule {
        PanelContextMenuIntegration: new (options: PanelContextMenuIntegrationOptions) => PanelContextMenuIntegrationInstance;
    }
}
