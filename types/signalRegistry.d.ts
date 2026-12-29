// SPDX-License-Identifier: GPL-3.0-or-later
declare namespace AP {
    type SignalConnection = [Gjs.SignalEmitter, number];

    interface SignalRegistryInstance {
        readonly connections: SignalConnection[];
        readonly groups: Map<string, SignalConnection[]>;
        readonly connectionCount: number;
        readonly groupCount: number;
        connect(object: Gjs.SignalEmitter | null | undefined, signal: string, callback: Gjs.SignalCallback, group?: string): boolean;
        connectPreferred(object: Gjs.SignalEmitter | null | undefined, signals: string[], callback: Gjs.SignalCallback, group?: string): string | null;
        disconnectGroup(group: string): void;
        disconnectAll(): void;
    }

    interface SignalRegistryModule {
        SignalRegistry: new () => SignalRegistryInstance;
    }
}
