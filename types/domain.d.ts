// SPDX-License-Identifier: GPL-3.0-or-later
/** Application state and contracts shared at type-check time only. */
declare namespace AP {
    type RectVector = [number, number, number, number];
    type PanelMode = 'custom' | 'edge-only' | 'full';
    type PanelPosition = 'top' | 'bottom' | 'left' | 'right';
    type PanelEdge = 'left' | 'right' | 'top' | 'bottom';
    interface LargeWindowState { maximized: boolean; fullscreen: boolean; }
    interface WindowState { touching: boolean; fullscreen: boolean; }
    interface PanelDecision { mode: PanelMode; reason: string; }
    interface PanelGeometry extends Gjs.Rect { monitor: Gjs.Rect; }
    interface PanelDndZoneDiagnostics {
        present: boolean;
        width: number;
        height: number;
        children: number;
        delegatePresent: boolean;
        delegateSupportsDrop: boolean;
        applets: number;
        draggableEnabled: number;
        draggableInhibited: number;
        draggableUnknown: number;
    }
    interface PanelDndDiagnostics {
        panelId: string;
        globalEditMode: boolean;
        nativePanelEditMode: boolean;
        contextMenuOpen: boolean;
        zones: {
            start: PanelDndZoneDiagnostics;
            center: PanelDndZoneDiagnostics;
            end: PanelDndZoneDiagnostics;
        };
    }
    interface PanelDiagnostics {
        panelId: string; monitor: number; position: AP.PanelPosition; orientation: 'horizontal' | 'vertical'; geometry: Gjs.Rect;
        nativeAutohide: string; helperReservationPixels: number; reservationMode: string;
        opacity: number; desktopAppletOpacity: number; touchingWindow: boolean; fullscreenWindow: boolean;
        customWidth: boolean; customLength: boolean; edgeOffset: boolean; overlapOverride: boolean;
        adaptiveAttach: boolean; attachedToEdge: boolean; attachmentReason: string;
        adaptiveFullPanel: boolean; fullPanelMode: boolean; adaptivePanelMode: PanelMode;
        customWidthEffective: boolean; roundedCornersEffective: boolean;
        effectiveCornerRadius: number | null; customShadowEffective: boolean;
        maximizedWindow: boolean; requestedEdgeMargin: number; effectiveEdgeMargin: number;
        integrityOk: boolean; integrityWarnings: string[];
    }
    interface PanelState {
        panelId: string;
        actor: Gjs.StActor | null;
        originalStyle: string | null;
        themeColor: Gjs.Rgb;
        strutActor: Gjs.StActor | null;
        lastStyle: string | null;
        lastOpacity: number | null;
        geometryApplied: boolean;
        geometryRepairing: boolean;
        fullPanelMode: boolean;
        attachedToEdge: boolean;
        adaptivePanelMode: PanelMode;
        largeWindow?: LargeWindowState;
        overlapApplied: boolean;
        nativeStrutDirty: boolean;
        nativeStrutError?: boolean;
        nativePolicySynced: boolean;
        edgeActorStyles: Map<Gjs.Actor, string | null>;
        cornerActorOpacities: Map<Gjs.Actor, number>;
        heightApplied: boolean;
        originalHeightEntry: string | null | undefined;
        lastStrutGeometry: string | null;
        lastReservationMode: string | null;
        reservationPixels: number;
        diagnostics: PanelDiagnostics | null;
        profile: PanelProfile | null;
        lastProfileSignature: string | null;
        lastDesiredGeometry: string | null;
        lastDesiredGeometryRect: Gjs.Rect | null;
        lastDesiredGeometryContext: (Gjs.Rect & { monitorIndex: number; panelPosition: number; scale: number }) | null;
        lastAppliedGeometry: string | null;
        lastWindowState: WindowState | null;
        integrityWarnings: string[];
        lastPanelPosition: AP.PanelPosition;
        lastMonitorIndex: number;
    }
    interface RounderSettings {
        radius: number; skipMaximized: boolean; skipTiled: boolean; exclude: string;
    }
    type PaintStatus = 'not-painted' | 'waiting-for-texture' | 'suspended-transform' | 'unavailable' | 'mask-submitted';
    interface PaintDiagnostics {
        status: PaintStatus;
        coordinateMethod: string;
        textureSize: number[] | null;
        paintRect: RectVector | null;
        frameRect: RectVector | null;
        error: string | null;
    }
    interface MaskEffect extends Gjs.Effect {
        updateFrame(frame: RectVector, radius: number): void;
        setPanelClip(): void;
        getPaintDiagnostics(): PaintDiagnostics;
    }
    type MaskConstructor = new (onFailure: (message: string) => void) => MaskEffect;
    interface Connection { obj: Gjs.SignalEmitter; id: number; }
    interface WindowInfo {
        wmClass: string | null;
        monitor: number | null;
        maximized: boolean;
        fullscreen: boolean;
    }
    interface WindowRecord {
        actor: Gjs.WindowActor | null;
        win: Gjs.Window | null;
        alive: boolean;
        signals: Connection[];
        effect: MaskEffect | null;
        reason: string;
        covers?: boolean;
        windowInfo?: WindowInfo;
    }
    interface RounderDiagnostics {
        enabled: boolean;
        status: 'unavailable' | 'active';
        backend: string;
        trackedWindows: number;
        attachedEffects: number;
        radius: number;
        skipMaximized: boolean;
        skipTiled: boolean;
        reasons: Record<string, number>;
        error: string | null;
        windows: Array<Partial<WindowInfo> & { reason: string; effect: PaintDiagnostics | null }>;
        windowDetailsLimit: number;
        note: string;
    }
    interface Rounder {
        configure(settings: RounderSettings): void;
        getDiagnostics(includeWindows?: boolean): RounderDiagnostics;
        destroy(): void;
    }
    interface WindowPolicyModule {
        isFullscreen(win: Gjs.WindowFlags): boolean;
        maximizedAxes(win: Gjs.WindowFlags): [boolean, boolean];
        isFullyMaximized(win: Gjs.WindowFlags): boolean;
        isTiled(win: Gjs.WindowFlags): boolean;
        showingDesktop(workspace: Pick<Gjs.Workspace, 'get_showing_desktop' | 'showing_desktop'> | null): boolean;
        parseExclusions(text: unknown): Set<string>;
    }
    interface WindowRounderModule {
        WindowRounder: new (onChanged: () => void) => Rounder;
        createPanelMask(onFailure: (message: string) => void): MaskEffect;
        DECLARATIONS: string;
        FRAGMENT: string;
        rectValues(rect: unknown): RectVector | null;
        validRect(rect: Gjs.Rect | null): boolean;
        matrixValues(value: unknown): number[] | null;
        localPaintRect(before: number[] | null, after: number[] | null, textureSize: number[] | null): RectVector | null;
    }
    /** Foreign GI shapes: checked by rectValues/matrixValues before use. */
    interface ForeignRect {
        origin?: { x: number; y: number };
        size?: { width: number; height: number };
        x1?: number; y1?: number; x2?: number; y2?: number;
        x?: number; y?: number; width?: number; height?: number;
    }
    interface ForeignMatrix {
        xx?: number; yx?: number; zx?: number; wx?: number;
        xy?: number; yy?: number; zy?: number; wy?: number;
        xz?: number; yz?: number; zz?: number; wz?: number;
        xw?: number; yw?: number; zw?: number; ww?: number;
        length?: number;
        to_float?(): unknown;
        get_array?(): unknown;
    }
}
