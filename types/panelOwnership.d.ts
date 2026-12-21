// SPDX-License-Identifier: GPL-3.0-or-later
declare namespace AP {
    type PanelAuthority = 'adaptive' | 'cinnamon';
    interface PanelOwnershipSnapshot {
        authority: PanelAuthority;
        nativeReasons: string[];
    }
    interface PanelOwnershipCoordinator {
        readonly authority: PanelAuthority;
        readonly nativeReasons: string[];
        acquire(reason: string): boolean;
        release(reason: string): boolean;
        isCinnamonOwned(): boolean;
        clear(): void;
        snapshot(): PanelOwnershipSnapshot;
    }
    interface PanelOwnershipModule {
        AUTHORITY_ADAPTIVE: 'adaptive';
        AUTHORITY_CINNAMON: 'cinnamon';
        PanelOwnership: new () => PanelOwnershipCoordinator;
    }
}
