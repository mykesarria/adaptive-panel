// SPDX-License-Identifier: GPL-3.0-or-later
const Mainloop = imports.mainloop;

const DIRTY_GEOMETRY = 1 << 0;
const DIRTY_STYLE = 1 << 1;
const DIRTY_WINDOWS = 1 << 2;
const DIRTY_STRUT = 1 << 3;
const DIRTY_CONTENT = 1 << 4;
const DIRTY_DIAGNOSTICS = 1 << 5;
const DIRTY_WINDOW_CONTACT = 1 << 6;
const DIRTY_WINDOW_FOCUS = 1 << 7;
const DIRTY_CONTENT_ALLOCATION = 1 << 8;
const DIRTY_ALL = DIRTY_GEOMETRY | DIRTY_STYLE | DIRTY_WINDOWS | DIRTY_STRUT | DIRTY_CONTENT | DIRTY_DIAGNOSTICS | DIRTY_WINDOW_CONTACT;


function normalizeMask(mask: number | null | undefined): number {
    return Number(mask) || DIRTY_ALL;
}

class UpdateScheduler implements AP.UpdateSchedulerInstance {
    private _options: AP.UpdateSchedulerOptions;
    private _pendingGlobalDirtyMask = 0;
    private _pendingPanelDirtyMasks = new Map<string, number>();
    private _idleSourceId = 0;

    constructor(options: AP.UpdateSchedulerOptions) {
        this._options = options;
    }

    get pendingGlobalDirtyMask(): number { return this._pendingGlobalDirtyMask; }
    get pendingPanelDirtyCount(): number { return this._pendingPanelDirtyMasks.size; }
    get pendingIdleUpdate(): boolean { return this._idleSourceId !== 0; }

    markGlobal(mask: number): void {
        this._pendingGlobalDirtyMask |= normalizeMask(mask);
    }

    markPanel(panelId: string | number, mask: number): void {
        const key = String(panelId);
        const current = this._pendingPanelDirtyMasks.get(key) || 0;
        this._pendingPanelDirtyMasks.set(key, current | normalizeMask(mask));
    }

    queue(mask?: number, panelId?: string | number): void {
        if (!this._options.isEnabled())
            return;
        const dirty = normalizeMask(mask);
        if (dirty & DIRTY_WINDOWS)
            this._options.invalidateWindows();
        if (panelId === undefined || panelId === null)
            this.markGlobal(dirty);
        else
            this.markPanel(panelId, dirty);
        this._requestIdle("update");
    }

    queuePanels(mask: number, panelIds: Array<string | number>, fallbackGlobalMask?: number): void {
        if (!this._options.isEnabled())
            return;
        const dirty = normalizeMask(mask);
        if (dirty & DIRTY_WINDOWS)
            this._options.invalidateWindows();
        if (panelIds.length > 0) {
            for (const panelId of panelIds)
                this.markPanel(panelId, dirty);
        } else if (fallbackGlobalMask !== undefined) {
            this.markGlobal(fallbackGlobalMask);
        } else {
            this.markGlobal(dirty);
        }
        this._requestIdle("window");
    }

    clearPending(): void {
        this._pendingGlobalDirtyMask = 0;
        this._pendingPanelDirtyMasks.clear();
    }

    takePending(): AP.PendingUpdates {
        const pending = { globalMask: this._pendingGlobalDirtyMask, panelMasks: new Map(this._pendingPanelDirtyMasks) };
        this.clearPending();
        return pending;
    }

    cancel(): void {
        if (!this._idleSourceId)
            return;
        try { Mainloop.source_remove(this._idleSourceId); } catch (e) { }
        this._idleSourceId = 0;
    }

    private _requestIdle(context: string): void {
        this._options.metrics.updateRequests++;
        if (this._options.isBlocked()) {
            this._options.metrics.coalescedUpdates++;
            return;
        }
        if (this._idleSourceId) {
            this._options.metrics.coalescedUpdates++;
            return;
        }
        const id = Mainloop.idle_add(() => {
            if (this._idleSourceId !== id) return false;
            this._idleSourceId = 0;
            if (this._options.isEnabled()) {
                const { globalMask, panelMasks } = this.takePending();
                try {
                    this._options.onSync(globalMask, panelMasks);
                } catch (e) {
                    this._options.onError(`${context} update failed: ${String(e)}`);
                }
            }
            return false;
        });
        this._idleSourceId = id;
    }
}

var api = {
    DIRTY_GEOMETRY,
    DIRTY_STYLE,
    DIRTY_WINDOWS,
    DIRTY_STRUT,
    DIRTY_CONTENT,
    DIRTY_DIAGNOSTICS,
    DIRTY_WINDOW_CONTACT,
    DIRTY_WINDOW_FOCUS,
    DIRTY_CONTENT_ALLOCATION,
    DIRTY_ALL,
    UpdateScheduler
};
if (typeof module !== "undefined")
    module.exports = api;
