// SPDX-License-Identifier: GPL-3.0-or-later
const PopupMenu = imports.ui.popupMenu;
const St = imports.gi.St;
const Gtk = (imports.gi as { Gtk?: typeof imports.gi.Gtk }).Gtk;
const GLib = imports.gi.GLib;
const Util = imports.misc.util;
const localModules = imports.ui?.extension?.getCurrentExtension?.()?.imports;
const CinnamonAdapter: AP.CinnamonAdapterModule = localModules?.cinnamonAdapter.api ?? require("./cinnamonAdapter");
const I18n: AP.I18nModule = localModules?.i18n.api ?? require("./i18n");
const _ = I18n._;

const MENU_POSITION_AFTER_NATIVE_SETTINGS = 1;
const SETTINGS_LABEL = _("Customize panel");
const SETTINGS_ICON = "xsi-cog";
const SETTINGS_FALLBACK_ICON = "preferences-system-symbolic";
const PROCESS_LABEL = _("Open Process Manager");
const PROCESS_ICON = "utilities-system-monitor";
// Linux Mint 27 replaced GNOME System Monitor with Superlight; earlier releases and LMDE ship the GNOME one.
const PROCESS_COMMANDS = [["superlight", "--page=processes"], ["gnome-system-monitor"]];

function resolveSettingsIcon(): string {
    try {
        const theme = Gtk?.IconTheme?.get_default?.() as ({ has_icon?(name: string): boolean } | null | undefined);
        if (theme && typeof theme.has_icon === "function")
            return theme.has_icon(SETTINGS_ICON) ? SETTINGS_ICON : SETTINGS_FALLBACK_ICON;
    } catch (e) { }
    return SETTINGS_ICON;
}

/**
 * Adds Adaptive Panel actions to Cinnamon's native panel context menu.
 *
 * Cinnamon recreates PanelContextMenu when a panel changes side, while the
 * Panel object itself is retained.  This integration therefore keys ownership
 * by panel id *and* current menu identity.  It never patches PanelContextMenu
 * prototypes or intercepts native button handling; it only adds/destroys the
 * menu item owned by this extension.
 */
class PanelContextMenuIntegration implements AP.PanelContextMenuIntegrationInstance {
    readonly entries = new Map<string, AP.PanelContextMenuEntry>();

    private _options: AP.PanelContextMenuIntegrationOptions;
    private _destroyedItems = new WeakSet<Gjs.PopupMenuItemLike>();

    constructor(options: AP.PanelContextMenuIntegrationOptions) {
        this._options = options;
    }

    sync(panels: Gjs.Panel[], refreshAvailability = true): void {
        const active = new Set(panels.map(panel => String(panel.panelId)));
        for (const key of Array.from(this.entries.keys())) {
            if (!active.has(key))
                this.forget(key);
        }
        for (const panel of panels)
            this.ensure(panel, refreshAvailability);
    }

    ensure(panel: Gjs.Panel, refreshAvailability = true): boolean {
        const panelId = String(panel.panelId);
        const menu = CinnamonAdapter.getPanelContextMenu(panel);
        if (!menu || typeof menu.addMenuItem !== "function")
            return false;

        const existing = this.entries.get(panelId);
        // Window-only passes still retire stale menus without querying the filesystem.
        if (!refreshAvailability && existing && existing.menu === menu &&
            !this._isItemDestroyed(existing.settingsItem) &&
            (!existing.processItem || !this._isItemDestroyed(existing.processItem)))
            return true;
        const showProcessManager = this._options.showProcessManager() && !!this._processManagerCommand();
        const processItemAlive = !!(existing && existing.processItem && !this._isItemDestroyed(existing.processItem));
        if (existing && existing.menu === menu &&
            !this._isItemDestroyed(existing.settingsItem) &&
            processItemAlive === showProcessManager)
            return true;

        this.forget(panelId);

        const group = `context-menu:${panelId}`;
        let settingsItem: Gjs.PopupMenuItemLike | null = null;
        let processItem: Gjs.PopupMenuItemLike | null = null;
        try {
            settingsItem = new PopupMenu.PopupIconMenuItem(SETTINGS_LABEL, resolveSettingsIcon(), St.IconType.SYMBOLIC);
            this._options.signals.connect(settingsItem, "destroy", () => { this._destroyedItems.add(settingsItem!); }, group);
            this._options.signals.connect(settingsItem, "activate", () => {
                try { this._options.selectPanel(panelId); } catch (e) { }
                try {
                    Util.spawn(["xlet-settings", "extension", this._options.uuid]);
                }
                catch (e) { this._options.onError(`could not open settings from panel menu: ${String(e)}`); }
            }, group);
            menu.addMenuItem(settingsItem, MENU_POSITION_AFTER_NATIVE_SETTINGS);
            if (showProcessManager) {
                processItem = new PopupMenu.PopupIconMenuItem(PROCESS_LABEL, PROCESS_ICON, St.IconType.SYMBOLIC);
                this._options.signals.connect(processItem, "destroy", () => { this._destroyedItems.add(processItem!); }, group);
                this._options.signals.connect(processItem, "activate", () => {
                    const command = this._processManagerCommand();
                    try { if (command) Util.spawn(command); }
                    catch (e) { this._options.onError(`could not open the process manager from panel menu: ${String(e)}`); }
                }, group);
                const beforeLast = CinnamonAdapter.getPanelContextMenuInsertPositionBeforeLast(menu);
                menu.addMenuItem(processItem, beforeLast === null ? undefined : beforeLast);
            }
            const entry = { menu, settingsItem, processItem };
            this.entries.set(panelId, entry);
            this._options.signals.connect(menu, "open-state-changed", (_menu, open) => {
                if (open && this.entries.get(panelId) === entry)
                    this.ensure(panel);
            }, group);
            return true;
        } catch (e) {
            // Addition is transactional: a failure after the first insertion must
            // not leave an untracked item that will be duplicated on the next sync.
            this._options.signals.disconnectGroup(group);
            for (const item of [processItem, settingsItem]) {
                try {
                    if (item && !this._isItemDestroyed(item))
                        item.destroy();
                } catch (ignored) { }
            }
            this._options.onError(`could not add panel context-menu action: ${String(e)}`);
            return false;
        }
    }

    forget(panelId: string | number): void {
        const key = String(panelId);
        const entry = this.entries.get(key);
        if (!entry)
            return;
        this.entries.delete(key);
        this._options.signals.disconnectGroup(`context-menu:${key}`);
        for (const item of [entry.settingsItem, entry.processItem]) {
            try {
                if (item && !this._isItemDestroyed(item))
                    item.destroy();
            } catch (e) { }
        }
    }

    clear(): void {
        for (const key of Array.from(this.entries.keys()))
            this.forget(key);
    }

    private _processManagerCommand(): string[] | null {
        try {
            return PROCESS_COMMANDS.find(command => !!GLib.find_program_in_path(command[0]!)) ?? null;
        } catch (e) {
            return null;
        }
    }

    private _isItemDestroyed(item: Gjs.PopupMenuItemLike): boolean {
        return this._destroyedItems.has(item);
    }
}

var api = { PanelContextMenuIntegration };
if (typeof module !== "undefined")
    module.exports = api;
