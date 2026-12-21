// SPDX-License-Identifier: GPL-3.0-or-later
declare namespace AP {
    interface NativePanelGeometryInput {
        position: PanelPosition;
        monitor: Gjs.Rect;
        thickness: number;
        topObstacleHeight?: number;
        bottomObstacleHeight?: number;
    }
    interface DesiredPanelGeometryInput {
        position: PanelPosition;
        horizontal: boolean;
        monitor: Gjs.Rect;
        nativeGeometry: PanelGeometry | null;
        thickness: number;
        prefs: PanelProfileValues;
        fullPanelMode: boolean;
        attachedToEdge: boolean;
        scale: number;
        contentLength?: number;
        /** Cinnamon panel edit mode: fit-to-content docks grow to a drop target. */
        editMode?: boolean;
    }
    interface GeometryEngineModule {
        nativePanelGeometry(input: NativePanelGeometryInput): PanelGeometry;
        desiredPanelGeometry(input: DesiredPanelGeometryInput): PanelGeometry;
        rectsTouchOrOverlap(a: Gjs.Rect, b: Gjs.Rect, tolerance: number): boolean;
        geometryKey(geometry: Pick<Gjs.Rect, 'x' | 'y' | 'width' | 'height'>): string;
        geometryEquals(
            first: Pick<Gjs.Rect, 'x' | 'y' | 'width' | 'height'>,
            second: Pick<Gjs.Rect, 'x' | 'y' | 'width' | 'height'>
        ): boolean;
    }
}
