// SPDX-License-Identifier: GPL-3.0-or-later
declare namespace AP {
    interface PanelZones {
        start: Gjs.Actor | null;
        center: Gjs.Actor | null;
        end: Gjs.Actor | null;
    }
    interface CinnamonAdapterModule {
        actorAllocationSignal: "allocation-changed" | "notify::allocation";
        allocateActor(actor: Gjs.Actor, box: Gjs.ActorBox, flags: number): void;
        getActorHeight(actor: Gjs.Actor): number;
        getActorRect(actor: Gjs.Actor): Gjs.Rect;
        setActorHeight(actor: Gjs.Actor, height: number): void;
        panelSlideActive(actor: Gjs.Actor, axis: "x" | "y"): boolean;
        setPanelSlideActive(actor: Gjs.Actor, active: boolean): void;
        isDragging(): boolean;
        isPointerBusy(panelOnly?: boolean, ignorePanelMenu?: Gjs.Panel): boolean;
        getScrollArrowsLength(panel: Gjs.Panel, vertical: boolean, padding: number): number;
        refreshContentSizes(panel: Gjs.Panel): void;
        syncPanelLayout(panel: Gjs.Panel, content: boolean, padding: number, desired?: () => Gjs.Rect | null, onContentLength?: () => void): void;
        restorePanelLayout(panel: Gjs.Panel | string): void;
        restoreAllPanelLayouts(): void;
        setActorHiddenFromPick(actor: Gjs.Actor, hidden: boolean): boolean;
        getPanels(): Gjs.Panel[];
        getPanelZones(panel: Gjs.Panel): AP.PanelZones;
        getPanelCornerActors(panel: Gjs.Panel): Gjs.Actor[];
        isPanelHiddenOrDisabled(panel: Gjs.Panel): boolean;
        getNativeAutohideMode(panel: Gjs.Panel): string;
        getNativePanelThickness(panel: Gjs.Panel, fallback?: number): number;
        getCachedPanelGeometry(panel: Gjs.Panel, state: PanelState, monitor?: Gjs.Rect): Gjs.Rect | null;
        invalidatePanelAffectsStrutsCache(panel?: Gjs.Panel | null): void;
        setPanelAffectsStruts(panel: Gjs.Panel, affects: boolean, force?: boolean): boolean;
        restoreNativeStrutPolicy(panel: Gjs.Panel): boolean;
        isPanelEditMode(): boolean;
        getPanelContextMenu(panel: Gjs.Panel): Gjs.PanelContextMenuLike | null;
        getPanelContextMenuInsertPositionBeforeLast(menu: Gjs.PanelContextMenuLike): number | null;
        isPanelContextMenuOpen(panel: Gjs.Panel): boolean;
        getPanelDndDiagnostics(panel: Gjs.Panel): AP.PanelDndDiagnostics;
    }
}
