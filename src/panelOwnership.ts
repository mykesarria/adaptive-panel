// SPDX-License-Identifier: GPL-3.0-or-later
const AUTHORITY_ADAPTIVE = "adaptive";
const AUTHORITY_CINNAMON = "cinnamon";

class PanelOwnership implements AP.PanelOwnershipCoordinator {
    private _nativeReasons = new Set<string>();

    get authority(): AP.PanelAuthority {
        return this._nativeReasons.size > 0 ? AUTHORITY_CINNAMON : AUTHORITY_ADAPTIVE;
    }

    get nativeReasons(): string[] {
        return Array.from(this._nativeReasons).sort();
    }

    acquire(reason: string): boolean {
        const key = String(reason || "").trim();
        if (!key || this._nativeReasons.has(key))
            return false;
        this._nativeReasons.add(key);
        return true;
    }

    release(reason: string): boolean {
        const key = String(reason || "").trim();
        if (!key)
            return false;
        return this._nativeReasons.delete(key);
    }

    isCinnamonOwned(): boolean {
        return this._nativeReasons.size > 0;
    }

    clear(): void {
        this._nativeReasons.clear();
    }

    snapshot(): AP.PanelOwnershipSnapshot {
        return {
            authority: this.authority,
            nativeReasons: this.nativeReasons
        };
    }
}

var api = {
    AUTHORITY_ADAPTIVE,
    AUTHORITY_CINNAMON,
    PanelOwnership
};
if (typeof module !== "undefined")
    module.exports = api;
