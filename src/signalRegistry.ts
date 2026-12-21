// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Owns every GObject/Clutter signal connection created by Adaptive Panel.
 *
 * Connections can be grouped by runtime scope (panel/content/global) so actor
 * generations can be detached without leaving signal bookkeeping in the main
 * controller. Optional Cinnamon-version signals deliberately fail closed.
 */
class SignalRegistry implements AP.SignalRegistryInstance {
    readonly connections: AP.SignalConnection[] = [];
    readonly groups = new Map<string, AP.SignalConnection[]>();

    get connectionCount(): number {
        return this.connections.length;
    }

    get groupCount(): number {
        return this.groups.size;
    }

    connect(object: Gjs.SignalEmitter | null | undefined, signal: string, callback: Gjs.SignalCallback, group?: string): boolean {
        if (!object || typeof object.connect !== "function")
            return false;
        try {
            if (object.is_finalized?.())
                return false;
            const id = object.connect(signal, callback);
            const pair: AP.SignalConnection = [object, id];
            this.connections.push(pair);
            const key = group || "global";
            let list = this.groups.get(key);
            if (!list) {
                list = [];
                this.groups.set(key, list);
            }
            list.push(pair);
            return true;
        } catch (e) {
            // Optional signal on this Cinnamon/Muffin version.
            return false;
        }
    }

    connectPreferred(object: Gjs.SignalEmitter | null | undefined, signals: string[], callback: Gjs.SignalCallback, group?: string): string | null {
        for (const signal of signals) {
            if (this.connect(object, signal, callback, group))
                return signal;
        }
        return null;
    }

    disconnectGroup(group: string): void {
        const pairs = this.groups.get(group);
        if (!pairs)
            return;
        this.groups.delete(group);
        const doomed = new Set(pairs);
        for (const pair of pairs) {
            try { if (!pair[0].is_finalized?.()) pair[0].disconnect(pair[1]); } catch (e) { }
        }
        const survivors = this.connections.filter(pair => !doomed.has(pair));
        this.connections.length = 0;
        for (const pair of survivors)
            this.connections.push(pair);
    }

    disconnectAll(): void {
        for (const pair of this.connections) {
            try { if (!pair[0].is_finalized?.()) pair[0].disconnect(pair[1]); } catch (e) {
                // Objects can disappear during monitor reconfiguration.
            }
        }
        this.connections.length = 0;
        this.groups.clear();
    }
}

var api = { SignalRegistry };
if (typeof module !== "undefined")
    module.exports = api;
