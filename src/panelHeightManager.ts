// SPDX-License-Identifier: GPL-3.0-or-later
const localModules = imports.ui?.extension?.getCurrentExtension?.()?.imports;
const CinnamonAdapter: AP.CinnamonAdapterModule = localModules?.cinnamonAdapter.api ?? require("./cinnamonAdapter");

interface NativeHeightOwnership {
    original: string | null;
    applied: string;
    pending?: string;
}

type NativeHeightEntry = string | null | NativeHeightOwnership;

function clamp(value: unknown, fallback: number, min: number, max: number): number {
    let number = Number(value);
    if (!Number.isFinite(number))
        number = fallback;
    return Math.max(min, Math.min(max, number));
}

/**
 * Owns Adaptive Panel's temporary ownership of Cinnamon's persistent
 * `panels-height` entries.
 *
 * The controller decides *when* height synchronization belongs in a geometry
 * pass. This manager owns the crash-safe baseline journal, guarded writes and
 * restoration of Cinnamon's native value.
 */
class PanelHeightManager implements AP.PanelHeightManagerInstance {
    private _options: AP.PanelHeightManagerOptions;
    private _writing = false;

    constructor(options: AP.PanelHeightManagerOptions) {
        this._options = options;
    }

    get writing(): boolean {
        return this._writing;
    }

    readBaselines(): Record<string, string | null> {
        const baselines: Record<string, string | null> = {};
        for (const [key, entry] of Object.entries(this._readEntries() || {}))
            baselines[key] = this._originalEntry(entry);
        return baselines;
    }

    private _originalEntry(entry: NativeHeightEntry): string | null {
        return entry !== null && typeof entry === "object" ? entry.original : entry;
    }

    private _validEntry(key: string, value: unknown): boolean {
        if (value && typeof value === "object" && !Array.isArray(value)) {
            const record = value as Partial<NativeHeightOwnership>;
            return Object.keys(value).every(field => ["original", "applied", "pending"].includes(field)) &&
                this._validBaseline(key, record.original) && typeof record.applied === "string" &&
                this._validBaseline(key, record.applied) && (record.pending === undefined ||
                    (typeof record.pending === "string" && this._validBaseline(key, record.pending)));
        }
        return this._validBaseline(key, value);
    }

    private _validBaseline(key: string, value: unknown): boolean {
        if (!/^[1-9]\d*$/.test(key))
            return false;
        if (value === null)
            return true;
        const parts = typeof value === "string" ? value.split(":") : [];
        return parts.length === 2 && parts[0] === key && Number.isFinite(Number(parts[1])) && Number(parts[1]) > 0;
    }

    private _readEntries(): Record<string, NativeHeightEntry> | null {
        try {
            const raw = this._options.readJournal();
            if (typeof raw !== "string")
                throw new Error("invalid native panel thickness journal");
            const parsed = JSON.parse(raw || "{}");
            if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
                throw new Error("invalid native panel thickness journal");
            const result: Record<string, NativeHeightEntry> = {};
            for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
                if (!this._validEntry(key, value))
                    throw new Error(`invalid native panel thickness baseline for panel ${key}`);
                result[key] = value as NativeHeightEntry;
            }
            return result;
        } catch (e) {
            this._options.onError(`could not read native panel thickness journal: ${String(e)}`);
            return null;
        }
    }

    getNativeThickness(panel: Gjs.Panel, fallback = 40): number {
        return CinnamonAdapter.getNativePanelThickness(panel, fallback);
    }

    sync(panel: Gjs.Panel, state: AP.PanelState, prefs: AP.PanelProfileValues): void {
        if (!prefs.customHeightEnabled) {
            this.restore(panel, state);
            return;
        }

        const entries = this._readEntries();
        if (!entries)
            return;
        const value = Math.round(clamp(prefs.panelHeight, 48, 20, 120));
        const current = this._getPanelHeightEntry(panel);
        const panelId = this._options.panelKey(panel);
        if (!this._validBaseline(panelId, current)) {
            this._options.onError(`invalid native panel thickness baseline for panel ${panelId}`);
            return;
        }
        const wanted = `${panel.panelId}:${value}`;
        const persisted = Object.prototype.hasOwnProperty.call(entries, panelId) ? entries[panelId] : undefined;
        const owned = persisted !== null && typeof persisted === "object" ? persisted : null;
        let original = persisted === undefined ? current : this._originalEntry(persisted);
        if (owned && current !== owned.applied && current !== owned.pending)
            original = current;
        const ours = !!owned && (current === owned.applied || current === owned.pending);
        // Legacy recovery stays intact until a successful native write establishes ownership.
        const next: NativeHeightEntry = persisted !== undefined && !owned ? persisted :
            ours && current !== wanted ? { original, applied: current!, pending: wanted } : { original, applied: wanted };
        // Record both sides of an owned height transition before changing native settings.
        if (!this._setPersistedNativeHeightEntry(panelId, next))
            return;
        state.originalHeightEntry = original;
        if (current !== wanted && !this._setPanelHeightEntry(panel, value))
            return;
        state.heightApplied = true;
        this._setPersistedNativeHeightEntry(panelId, { original, applied: wanted });
    }

    /**
     * Logical thickness chosen outside Adaptive Panel (Cinnamon's own panel
     * settings) for a height this runtime owns, or null when the native entry
     * is still ours, absent, damaged or never owned.
     */
    externalThickness(panel: Gjs.Panel): number | null {
        const panelId = this._options.panelKey(panel);
        const persisted = this._readEntries()?.[panelId];
        if (!persisted || typeof persisted !== "object")
            return null;
        const current = this._getPanelHeightEntry(panel);
        if (current === null || current === persisted.applied || current === persisted.pending ||
            !this._validBaseline(panelId, current))
            return null;
        return Math.round(clamp(Number(current.split(":")[1]), 48, 20, 120));
    }

    restore(panel: Gjs.Panel, state: AP.PanelState): void {
        this.restoreById(this._options.panelKey(panel), state);
    }

    restoreById(panelId: string, state?: AP.PanelState): void {
        const entries = this._readEntries();
        if (!entries)
            return;
        const persisted = Object.prototype.hasOwnProperty.call(entries, panelId) ? entries[panelId] : undefined;
        const owned = persisted !== null && typeof persisted === "object" ? persisted : null;
        const original = persisted !== undefined ? this._originalEntry(persisted) : state?.originalHeightEntry;
        if (!state?.heightApplied && persisted === undefined)
            return;
        if (original !== undefined && !this._validBaseline(panelId, original)) {
            this._options.onError(`invalid native panel thickness baseline for panel ${panelId}`);
            return;
        }
        const current = global.settings.get_strv("panels-height");
        const currentEntry = current.find(entry => entry.split(":")[0] === panelId) ?? null;
        // A divergent native value belongs to its external writer, not this journal.
        if (!owned || currentEntry === owned.applied || currentEntry === owned.pending) {
            const values = current.filter(entry => entry.split(":")[0] !== panelId);
            if (currentEntry !== null && original !== null && original !== undefined)
                values.push(original);
            const sortedCurrent = [...current].sort().join("|");
            const sortedWanted = [...values].sort().join("|");
            if (sortedCurrent !== sortedWanted && !this._writePanelHeightEntries(values))
                return;
        }
        if (!this._setPersistedNativeHeightEntry(panelId, undefined))
            return;
        if (state) {
            state.heightApplied = false;
            state.originalHeightEntry = undefined;
        }
    }

    private _writeBaselines(values: Record<string, NativeHeightEntry>): boolean {
        const raw = JSON.stringify(values);
        if (raw === this._options.readJournal())
            return true;
        try {
            this._options.writeJournal(raw);
            return true;
        } catch (e) {
            this._options.onError(`could not persist native panel thickness baseline: ${String(e)}`);
            return false;
        }
    }

    private _setPersistedNativeHeightEntry(key: string, value: NativeHeightEntry | undefined): boolean {
        const values = this._readEntries();
        if (!values)
            return false;
        if (value !== undefined && !this._validEntry(key, value)) {
            this._options.onError(`invalid native panel thickness baseline for panel ${key}`);
            return false;
        }
        if (value === undefined)
            delete values[key];
        else
            values[key] = value;
        return this._writeBaselines(values);
    }

    private _getPanelHeightEntry(panel: Gjs.Panel): string | null {
        const id = String(panel.panelId);
        const values = global.settings.get_strv("panels-height");
        for (const entry of values) {
            const parts = entry.split(":");
            if (parts[0] === id)
                return entry;
        }
        return null;
    }

    private _writePanelHeightEntries(values: string[]): boolean {
        this._writing = true;
        try {
            if (!global.settings.set_strv("panels-height", values)) {
                this._options.onError("could not write native panel thickness entries");
                return false;
            }
            return true;
        } catch (e) {
            this._options.onError(`could not write native panel thickness entries: ${String(e)}`);
            return false;
        } finally {
            this._writing = false;
        }
    }

    private _setPanelHeightEntry(panel: Gjs.Panel, value: number): boolean {
        const id = String(panel.panelId);
        const values = global.settings.get_strv("panels-height");
        let found = false;
        const wanted = `${id}:${value}`;

        for (let i = 0; i < values.length; i++) {
            const parts = values[i].split(":");
            if (parts[0] === id) {
                values[i] = wanted;
                found = true;
                break;
            }
        }

        if (!found)
            values.push(wanted);
        return this._writePanelHeightEntries(values);
    }
}

var api = { PanelHeightManager };
if (typeof module !== "undefined")
    module.exports = api;
