// SPDX-License-Identifier: GPL-3.0-or-later
const Clutter = imports.gi.Clutter;
const St = imports.gi.St;
const Gtk = imports.gi.Gtk;
const Panel = imports.ui.panel;
const GObject = imports.gi.GObject;
const Mainloop = imports.mainloop;
const GLib = imports.gi.GLib;

const localModules = imports.ui?.extension?.getCurrentExtension?.()?.imports ?? __meta.imports;
const CinnamonAdapter: AP.CinnamonAdapterModule = localModules.cinnamonAdapter.api;
const WindowRounder = localModules.windowRounder.api;

interface WindowIndicatorRecord {
    panelId: string;
    actor: Gjs.Actor;
    markers: Gjs.Actor[];
    markerLayouts: Gjs.Rect[];
    originalStyle: string | null;
    appliedStyle: string | null;
    allocationSignal: number;
    destroySignal: number;
    enterSignal: number;
    leaveSignal: number;
    hoverSignal: number;
    styleSignal: number;
    styleChangedSignal: number;
    styleSourceId: number;
    prefs: AP.PanelProfileValues;
    position: AP.PanelPosition;
    updating: boolean;
    hovered: boolean;
    sawNativeHover: boolean;
    markerStyle?: AP.PanelProfileValues["windowIndicatorStyle"];
    lastLayout?: { windows: number; focused: boolean; active: boolean; width: number; height: number };
    animatedIconBox?: Gjs.Actor | null;
    away?: boolean;
    animationTarget?: { x: number; y: number };
    iconCenter?: [number, number];
}

interface PanelAppletStyleRecord {
    panelId: string;
    originalStyle: string | null;
    appliedStyle: string;
    destroySignal: number;
}

interface PanelAppletHoverRecord {
    panelId: string;
    actor: Gjs.Actor;
    target: Gjs.Actor;
    bar: boolean;
    color: Gjs.Rgb;
    opacity: number;
    hovered: boolean;
    hoverSignal: number;
    destroySignal: number;
    prefs: AP.PanelProfileValues;
    panelActor: Gjs.Actor;
    canvas: { target: Gjs.Actor; content: unknown; canvas: Gjs.Canvas; draw: number; allocation: number; destroy: number } | null;
}

interface ItemBackgroundRecord {
    panelId: string;
    actor: Gjs.Actor;
    content: unknown;
    canvas: Gjs.Canvas;
    signals: AP.Connection[];
    background: Gjs.Actor | null;
    draw: number;
    radius: number;
    color: Gjs.Rgb;
    opacity: number;
    nativeStyle: string | null | undefined;
    nativeState: string | null;
    iconBox: Gjs.Actor | null;
    unsizedIcon?: AP.Connection | null;
    clip: { frame: AP.RectVector; radius: number; unrestricted: boolean } | null;
    side: number;
    buttonSide: number;
    offsetX: number;
    offsetY: number;
    unpainted?: boolean;
    /** Left, top, right and bottom space of the visible theme line, which this canvas would cover. */
    line: AP.RectVector | null;
}

function itemBackgroundRect(width: number, height: number, radius: number, cx = width / 2, cy = height / 2, commonSide = Math.min(width, height)): Gjs.Rect & { radius: number } {
    cx = Math.max(0, Math.min(width, cx));
    cy = Math.max(0, Math.min(height, cy));
    const side = Math.max(0, Math.min(width, height, commonSide));
    const r = Math.min(Math.max(0, radius), side / 2);
    const progress = side > 0 ? 2 * r / side : 0;
    const w = width + (side - width) * progress;
    const h = height + (side - height) * progress;
    return { x: (cx - side / 2) * progress, y: (cy - side / 2) * progress, width: w, height: h, radius: r };
}

interface PanelMaskRecord {
    panelId: string;
    actor: Gjs.Actor;
    effect: AP.MaskEffect;
    signals: AP.Connection[];
    update: () => void;
}

function backgroundRadius(radius: number): string {
    return ["border-radius", "border-radius-topleft", "border-radius-topright",
        "border-radius-bottomleft", "border-radius-bottomright"].map(property => `${property}: ${radius}px;`).join("\n");
}

function clamp(value: unknown, fallback: number, min: number, max: number): number {
    let number = Number(value);
    if (!Number.isFinite(number))
        number = fallback;
    return Math.max(min, Math.min(max, number));
}

function clampPercent(value: unknown, fallback: number): number {
    return clamp(value, fallback, 0, 100);
}

function cssAlpha(percent: number): string {
    return (clampPercent(percent, 100) / 100).toFixed(3);
}

function parseColor(value: unknown, fallback: Gjs.Rgb = { red: 82, green: 148, blue: 226 }): Gjs.Rgb {
    try {
        const result = Clutter.Color.from_string(String(value));
        if (result && result[0] && result[1])
            return { red: result[1].red, green: result[1].green, blue: result[1].blue };
    } catch (e) {
        // Fall back below.
    }
    return fallback;
}

function focusColor(color: Gjs.Rgb): Gjs.Rgb {
    const brightest = Math.max(color.red, color.green, color.blue);
    if (brightest >= 128)
        return color;
    if (brightest <= 0)
        return { red: 96, green: 96, blue: 96 };
    const scale = 128 / brightest;
    return {
        red: Math.round(color.red * scale),
        green: Math.round(color.green * scale),
        blue: Math.round(color.blue * scale)
    };
}

function connectSizeChanged(actor: Gjs.Actor, update: () => void): number {
    let width = actor.width, height = CinnamonAdapter.getActorHeight(actor);
    return actor.connect(CinnamonAdapter.actorAllocationSignal, (_actor, detail) => {
        if (actor.is_finalized?.()) return;
        const box = CinnamonAdapter.actorAllocationSignal === "notify::allocation"
            ? actor.allocation : detail as Gjs.ActorBox | undefined;
        const nextWidth = box ? box.x2 - box.x1 : actor.width;
        const nextHeight = box ? box.y2 - box.y1 : CinnamonAdapter.getActorHeight(actor);
        if (nextWidth === width && nextHeight === height) return;
        width = nextWidth;
        height = nextHeight;
        update();
    });
}

interface PanelLayerRecord {
    panelId: string;
    panelActor: Gjs.StActor;
    actor: Gjs.StActor;
    signals: { obj: Gjs.Actor; id: number }[];
}

interface ZoneSpanRecord {
    actor: Gjs.Actor;
    constraint: Gjs.Constraint;
}

// Gives a panel zone the thickness that the panel's border took from it. The
// width is read from the panel at the moment the panel uses it to place the zone.
let ZoneSpanClass: (new (panel: Gjs.Panel) => Gjs.Constraint) | null = null;
function getZoneSpanClass(): new (panel: Gjs.Panel) => Gjs.Constraint {
    // Same rule as the mask: a reloaded module cannot reuse a GType name.
    return ZoneSpanClass ??= GObject.registerClass({ GTypeName: `AdaptivePanelZoneSpan_${Math.floor(GLib.get_monotonic_time())}` },
        class ZoneSpan extends Clutter.Constraint! {
            declare _panel: Gjs.Panel;
            _init(panel: Gjs.Panel): void {
                super._init();
                this._panel = panel;
            }
            vfunc_update_allocation(_actor: Gjs.Actor, box: Gjs.ActorBox): void {
                const node = this._panel.actor!.get_theme_node();
                const position = this._panel.panelPosition;
                if (position === Panel.PanelLoc.left || position === Panel.PanelLoc.right) {
                    box.x1 -= node.get_border_width(St.Side.LEFT);
                    box.x2 += node.get_border_width(St.Side.RIGHT);
                } else {
                    box.y1 -= node.get_border_width(St.Side.TOP);
                    box.y2 += node.get_border_width(St.Side.BOTTOM);
                }
            }
        });
}

// St rejects a null inline style and logs a critical for an empty one.
const NO_INLINE_STYLE = " ";
const PANEL_LAYER_NAME = "adaptive-panel-background";

/**
 * Owns visual panel style state only.
 *
 * The controller decides when a panel style sync is required. This engine
 * owns *how* the panel actor, edge actors and native corner actors are styled
 * and restored.  No geometry, strut or window policy is decided here.
 */
class StyleEngine implements AP.StyleEngineInstance {
    private _options: AP.StyleEngineOptions;
    private _containerStyles = new WeakMap<Gjs.Actor, { original: string | null; observed: string | null }>();
    private _windowIndicators = new Map<Gjs.Actor, WindowIndicatorRecord>();
    private _panelAppletStyles = new Map<Gjs.Actor, PanelAppletStyleRecord>();
    private _appletOriginalStyles = new WeakMap<Gjs.Actor, string | null>();
    private _panelAppletHovers = new Map<Gjs.Actor, PanelAppletHoverRecord>();
    private _itemBackgrounds = new Map<Gjs.Actor, ItemBackgroundRecord>();
    private _panelMasks = new Map<Gjs.Actor, PanelMaskRecord>();
    private _maskUnavailable = false;
    private _backgroundPanels = new Map<string, { actor: Gjs.Actor; radius: number; side: number }>();
    // The panel's painted background, border and shadow live on a childless
    // actor behind the applet zones. A CSS write on the panel actor itself
    // makes St rebuild the theme node of every applet below it (~10-25 ms on a
    // full panel); the same write on this layer costs a fraction of a ms.
    private _panelLayers = new Map<string, PanelLayerRecord>();
    private _zoneSpans = new Map<string, ZoneSpanRecord[]>();
    private _iconColors = new Map<string, Gjs.Rgb | null>();
    private _animationResets = new Set<string>();
    private _iconReturns = new Map<string, number>();
    private _iconReleases: (() => void)[] = [];
    private _iconReleaseId = 0;
    private _nativeColors = new WeakMap<Gjs.ThemeNode, Map<string, { color: Gjs.Rgb; opacity: number }>>();
    private _unfinishedPanelId: string | null = null;
    private _layoutPanels = new Set<string>();
    private _beforePaintId = 0;
    private _animatedIcons = new Set<WindowIndicatorRecord>();

    constructor(options: AP.StyleEngineOptions) {
        this._options = options;
    }

    applicationRadiusLimit(panelId: string): number | null {
        const scale = Number(global.ui_scale) || 1;
        const panel = this._backgroundPanels.get(panelId);
        if (panel && panel.side > 0) {
            const limit = panel.side / (2 * scale);
            return limit > 0 ? Math.min(64, limit) : null;
        }
        const root = panel?.actor;
        const actors = new Set<Gjs.Actor>();
        if (root) this._collectCurrentActorTree(root, actors, 0);
        const limit = this._applicationBackgroundSide(actors) / (2 * scale);
        return limit > 0 ? Math.min(64, limit) : null;
    }

    readActorStyle(actor: Gjs.Actor | null | undefined): string | null {
        try {
            return actor && actor.get_style ? actor.get_style() : null;
        } catch (e) {
            return null;
        }
    }

    readThemeColor(actor: Gjs.StActor, nativeStyle?: string | null): Gjs.Rgb {
        let color = { red: 30, green: 30, blue: 30 };
        try {
            const node = actor.get_theme_node();
            const stage = nativeStyle !== undefined && actor.get_stage?.();
            const native = stage && St.ThemeNode ? St.ThemeNode.new(St.ThemeContext.get_for_stage(stage),
                node.get_parent(), node.get_theme(), node.get_element_type(), node.get_element_id(),
                node.get_element_classes().join(" "), node.get_pseudo_classes().join(" "),
                this._nativeContainerStyle(actor, nativeStyle ?? null) || NO_INLINE_STYLE, actor.get_important()) : node;
            const current = native.get_background_color();
            if (!(current.alpha === 0 && current.red === 0 && current.green === 0 && current.blue === 0)) {
                color = { red: current.red, green: current.green, blue: current.blue };
            } else if (typeof native.get_background_gradient === "function") {
                const gradient = native.get_background_gradient();
                const start = gradient && gradient[1];
                if (gradient && gradient[0] && start && start.alpha > 0)
                    color = { red: start.red, green: start.green, blue: start.blue };
            }
        } catch (e) {
            // Keep fallback.
        }
        return color;
    }

    private _nativeContainerStyle(actor: Gjs.Actor, original: string | null): string | null {
        const owned = this._containerStyles.get(actor);
        if (!owned) return original;
        const current = this.readActorStyle(actor);
        if (current !== owned.observed) {
            owned.original = current !== null && owned.observed !== null
                ? current.replace(owned.observed, () => owned.original || "") : current;
            owned.observed = current;
        }
        return owned.original;
    }

    refreshNativeTheme(panel: Gjs.Panel, state: AP.PanelState): boolean {
        this._iconColors.clear();
        let actor: Gjs.StActor | null = null;
        try { actor = panel.actor; } catch (e) { actor = null; }
        if (!actor || actor !== state.actor)
            return false;

        // Remove only Adaptive Panel's inline overrides, let the new Cinnamon
        // theme resolve, then recapture its native background color.
        state.originalStyle = this._nativeContainerStyle(actor, state.originalStyle);
        this._containerStyles.delete(actor);
        this.restoreDecorations(panel, state);
        this._restoreWindowIndicators(state.panelId);
        this._removePanelLayer(state.panelId);
        this._releaseZoneSpan(state.panelId);
        try { actor.set_style(state.originalStyle); } catch (e) { }
        state.themeColor = this.readThemeColor(actor);
        state.lastStyle = null;
        state.lastOpacity = null;
        return true;
    }

    sync(panel: Gjs.Panel, state: AP.PanelState, prefs: AP.PanelProfileValues, opacity: number, force: boolean, decorations = true): void {
        if (!decorations) {
            this._applyStyle(panel, state, prefs, opacity, force);
            return;
        }
        this._backgroundPanels.set(state.panelId, { actor: state.actor!, radius: prefs.roundedCornersEnabled && !state.fullPanelMode ? prefs.cornerRadius * (Number(global.ui_scale) || 1) : 0, side: 0 });
        this._paintButtonsOnce(state.panelId, () => {
            this._applyStyle(panel, state, prefs, opacity, force);
            this._syncPanelAppletStyles(panel, state, prefs);
            this._syncWindowIndicators(panel, state, prefs);
            this._syncRoundedEdgeActors(panel, state, prefs);
            this._syncPanelMasks(panel, state, prefs);
        });
    }

    syncFocusedIndicators(panelId: string): void {
        for (const record of this._windowIndicators.values()) {
            if (record.panelId === panelId)
                this._layoutWindowIndicator(record, "focus");
        }
    }

    syncAllocation(panel: Gjs.Panel, state: AP.PanelState, prefs: AP.PanelProfileValues): void {
        for (const hover of this._panelAppletHovers.values()) {
            if (hover.panelId !== state.panelId)
                continue;
            if (hover.target !== hover.actor && (!this._actorAlive(hover.target) || !hover.target.get_parent?.())) {
                this._syncPanelAppletStyles(panel, state, prefs);
                break;
            }
            hover.canvas?.canvas.invalidate();
        }
        this._paintButtonsOnce(state.panelId, () => {
            this._syncWindowIndicators(panel, state, prefs, true);
            this._syncRoundedEdgeActors(panel, state, prefs);
        });
    }

    // A pass changes the same button several times. Its place in the panel is
    // measured, and its background painted, only after the last change.
    private _paintButtonsOnce(panelId: string, change?: () => void): void {
        this._unfinishedPanelId = panelId;
        try { change?.(); }
        finally {
            if (this._layoutPanels.delete(panelId)) this._settleButtons(panelId);
            this._unfinishedPanelId = null;
            const panel = this._backgroundPanels.get(panelId);
            const frames = new Map<Gjs.Actor, AP.RectVector | null>();
            for (const record of this._itemBackgrounds.values()) {
                if (record.panelId !== panelId) continue;
                const list = record.actor.get_parent?.();
                let frame = list && frames.get(list);
                if (list && panel && frame === undefined)
                    frames.set(list, frame = this._panelLocalFrame(panel.actor, list));
                if (!frame) continue;
                // Buttons of one list share the way up to the panel.
                let [x, y] = frame;
                for (const actor of [record.actor, record.background]) {
                    if (!actor) continue;
                    const box = actor.allocation;
                    const valid = box && box.x2 > box.x1 && box.y2 > box.y1;
                    x -= (valid ? box.x1 : actor.x) + (actor.translation_x || 0);
                    y -= (valid ? box.y1 : actor.y) + (actor.translation_y || 0);
                }
                this._clipItemBackground(record, [x, y, frame[2], frame[3]]);
                if (record.unpainted) record.canvas.invalidate();
            }
        }
    }

    // During a layout the buttons settle one by one, and each new size changes the
    // others too. They are measured and painted once, right before the stage paints.
    private _waitForLayout(panelId: string): boolean {
        if (this._layoutPanels.has(panelId)) return true;
        if (panelId === this._unfinishedPanelId || !this._backgroundPanels.has(panelId)) return false;
        if (!this._beforePaintId) {
            if (!global.stage?.connect) return false;
            this._beforePaintId = global.stage.connect("before-paint", () => {
                this._stopWatchingPaint();
                for (const id of [...this._layoutPanels]) this._paintButtonsOnce(id);
            });
        }
        this._layoutPanels.add(panelId);
        return true;
    }

    private _settleButtons(panelId: string): void {
        const drawings = [...this._itemBackgrounds.values()].filter(drawing =>
            drawing.panelId === panelId && !!drawing.background && this._windowItemAlive(drawing.actor));
        for (const drawing of drawings) this._sizeItemBackground(drawing);
        this._refreshApplicationBackgroundSide(panelId, false);
        for (const drawing of drawings) this._followItemBackground(drawing);
    }

    private _sizeItemBackground(drawing: ItemBackgroundRecord): void {
        const { actor, background, canvas } = drawing;
        const box = background!.allocation;
        const width = box && box.x2 > box.x1 ? box.x2 - box.x1 : actor.width;
        const height = box && box.y2 > box.y1 ? box.y2 - box.y1 : actor.height;
        const canvasWidth = Math.max(1, Math.ceil(width)), canvasHeight = Math.max(1, Math.ceil(height));
        if (canvas.width === canvasWidth && canvas.height === canvasHeight) return;
        canvas.set_size(canvasWidth, canvasHeight);
        drawing.clip = null;
        canvas.invalidate();
    }

    private _stopWatchingPaint(): void {
        if (this._beforePaintId) global.stage.disconnect(this._beforePaintId);
        this._beforePaintId = 0;
    }

    restoreDecorations(panel: Gjs.Panel, state: AP.PanelState): void {
        this._restoreItemBackgrounds(state.panelId);
        this._backgroundPanels.delete(state.panelId);
        this._layoutPanels.delete(state.panelId);
        if (!this._backgroundPanels.size) {
            this._iconColors.clear();
            this._stopWatchingPaint();
        }
        this._restorePanelMasks(state.panelId);
        this._restoreEdgeActorStyles(panel, state);
        this._restoreNativePanelCorners(panel, state);
        this._restorePanelAppletStyles(state.panelId);
    }

    restorePanel(panel: Gjs.Panel, state: AP.PanelState): void {
        let actor: Gjs.StActor | null = null;
        try { actor = panel.actor; } catch (e) { actor = null; }
        if (!actor || actor !== state.actor)
            return;
        state.originalStyle = this._nativeContainerStyle(actor, state.originalStyle);
        this._containerStyles.delete(actor);
        this.restoreDecorations(panel, state);
        this._restoreWindowIndicators(state.panelId);
        this._removePanelLayer(state.panelId);
        this._releaseZoneSpan(state.panelId);
        try { actor.set_style(state.originalStyle); } catch (e) { }
        state.lastStyle = null;
        state.lastOpacity = null;
    }

    forgetState(state: AP.PanelState | null | undefined): void {
        if (!state)
            return;
        this._restoreItemBackgrounds(state.panelId);
        this._backgroundPanels.delete(state.panelId);
        this._layoutPanels.delete(state.panelId);
        if (!this._backgroundPanels.size) {
            this._iconColors.clear();
            this._stopWatchingPaint();
        }
        this._restorePanelMasks(state.panelId);
        this._restoreWindowIndicators(state.panelId);
        this._forgetPanelAppletStyles(state.panelId);
        this._removePanelLayer(state.panelId);
        this._releaseZoneSpan(state.panelId);
        state.edgeActorStyles.clear();
        state.cornerActorOpacities.clear();
    }

    forgetStaleDecorations(panel: Gjs.Panel, state: AP.PanelState): void {
        const reachable = this._getReachableCurrentActors(panel);
        for (const actor of state.edgeActorStyles.keys())
            if (!reachable.has(actor)) state.edgeActorStyles.delete(actor);
        const corners = new Set(CinnamonAdapter.getPanelCornerActors(panel));
        for (const actor of state.cornerActorOpacities.keys())
            if (!corners.has(actor) || !this._actorAlive(actor)) state.cornerActorOpacities.delete(actor);
    }

    private _getBackgroundRgb(state: AP.PanelState, prefs: AP.PanelProfileValues): Gjs.Rgb {
        if (prefs.useCustomColor)
            return parseColor(prefs.customColor, state.themeColor);
        return state.themeColor;
    }

    /**
     * St linear gradient for the panel background. Directions are relative to
     * the panel: "thickness" keeps the background color at the screen edge and
     * blends into the gradient color toward the screen; "length" runs from the
     * panel's start (left/top) to its end. Both colors share the current opacity.
     */
    private _gradient(panel: Gjs.Panel, prefs: AP.PanelProfileValues, alpha: string, rgba: string):
        { direction: "vertical" | "horizontal"; start: string; end: string } | null {
        if (!prefs.gradientEnabled)
            return null;
        const color = parseColor(prefs.gradientColor, { red: 0, green: 0, blue: 0 });
        const other = `rgba(${color.red}, ${color.green}, ${color.blue}, ${alpha})`;
        if (other === rgba)
            return null;
        const position = panel.panelPosition;
        const vertical = position === Panel.PanelLoc.left || position === Panel.PanelLoc.right;
        const along = prefs.gradientDirection === "length" || prefs.gradientDirection === "length-reversed";
        const reversed = prefs.gradientDirection === "thickness-reversed" || prefs.gradientDirection === "length-reversed";
        // St draws vertical gradients top-to-bottom and horizontal ones left-to-right.
        const direction = vertical !== along ? "horizontal" : "vertical";
        const edgeAtStart = position === Panel.PanelLoc.top || position === Panel.PanelLoc.left;
        let backgroundFirst = along ? true : edgeAtStart;
        if (reversed)
            backgroundFirst = !backgroundFirst;
        return backgroundFirst
            ? { direction, start: rgba, end: other }
            : { direction, start: other, end: rgba };
    }

    /**
     * Panel border drawn by St itself. Cinnamon 6.6 and 6.8.5+ allocate the
     * panel zones inside the border, so it takes its width from the applets
     * (fit-to-content adds it back to the length; see _shellBorder and
     * _syncZoneSpan for the thickness). The "inner" side is the one facing the rest of the screen.
     */
    private _border(panel: Gjs.Panel, prefs: AP.PanelProfileValues): string[] {
        if (!prefs.borderEnabled)
            return [];
        const color = parseColor(prefs.borderColor, { red: 255, green: 255, blue: 255 });
        const rgba = `rgba(${color.red}, ${color.green}, ${color.blue}, ${cssAlpha(clampPercent(prefs.borderOpacity, 20))})`;
        const width = Math.round(clamp(prefs.borderWidth, 1, 1, 4));
        if (prefs.borderSides !== "inner")
            return [`border: ${width}px solid ${rgba};`];
        const position = panel.panelPosition;
        const side = position === Panel.PanelLoc.top ? "bottom" : position === Panel.PanelLoc.left ? "right" :
            position === Panel.PanelLoc.right ? "left" : "top";
        return [`border: 0px solid ${rgba};`, `border-${side}: ${width}px solid ${rgba};`];
    }

    private _shadowGeometry(panel: Gjs.Panel, prefs: AP.PanelProfileValues): string {
        const blur = Math.round(clamp(prefs.shadowBlur, 16, 0, 64));
        const vertical = panel.panelPosition === Panel.PanelLoc.left || panel.panelPosition === Panel.PanelLoc.right;
        if (!vertical)
            return `0 3px ${blur}px`;
        return `${panel.panelPosition === Panel.PanelLoc.left ? 3 : -3}px 0 ${blur}px`;
    }

    private _buildStyle(panel: Gjs.Panel, state: AP.PanelState, prefs: AP.PanelProfileValues, opacity: number, suppressTransition = false): string {
        const rgb = this._getBackgroundRgb(state, prefs);
        const alpha = cssAlpha(opacity);
        const rgba = `rgba(${rgb.red}, ${rgb.green}, ${rgb.blue}, ${alpha})`;
        const duration = suppressTransition ? 0 : Math.round(clamp(prefs.transitionDuration, 180, 0, 2000));
        let base = state.originalStyle ? String(state.originalStyle).trim() : "";
        if (base && !base.endsWith(";"))
            base += ";";

        const gradient = this._gradient(panel, prefs, alpha, rgba);
        const lines = [
            base,
            `background-color: ${rgba};`,
            "background-image: none;",
            ...(gradient ? [`background-gradient-direction: ${gradient.direction};`] : []),
            `background-gradient-start: ${gradient ? gradient.start : rgba};`,
            `background-gradient-end: ${gradient ? gradient.end : rgba};`,
            `transition-duration: ${duration};`,
            ...this._border(panel, prefs)
        ];

        if (prefs.roundedCornersEnabled || state.fullPanelMode) {
            const radius = state.fullPanelMode ? 0 : Math.round(clamp(prefs.cornerRadius, 14, 0, 64));
            lines.push(`border-radius: ${radius}px;`);
            lines.push(`border-radius-topleft: ${radius}px;`);
            lines.push(`border-radius-topright: ${radius}px;`);
            lines.push(`border-radius-bottomright: ${radius}px;`);
            lines.push(`border-radius-bottomleft: ${radius}px;`);
            if (!prefs.styleShadowEnabled || state.fullPanelMode)
                lines.push("box-shadow: none;");
        }

        if (prefs.styleShadowEnabled && !state.fullPanelMode)
            lines.push(`box-shadow: ${this._shadowGeometry(panel, prefs)} rgba(0, 0, 0, ${cssAlpha(clampPercent(prefs.shadowOpacity, 30))});`);

        return lines.filter(line => !!line).join("\n");
    }

    private _buildStyleWithoutTransition(panel: Gjs.Panel, state: AP.PanelState, prefs: AP.PanelProfileValues, opacity: number, regular: string): string {
        const style = this._buildStyle(panel, state, prefs, opacity, true);
        if (style !== regular)
            this._options.onTransitionSuppressed?.(state.panelId);
        return style;
    }

    private _applyStyle(panel: Gjs.Panel, state: AP.PanelState, prefs: AP.PanelProfileValues, opacity: number, force: boolean): void {
        let actor: Gjs.StActor | null = null;
        try { actor = panel.actor; } catch (e) { actor = null; }
        if (!actor || actor !== state.actor || typeof actor.set_style !== "function")
            return;

        state.originalStyle = this._nativeContainerStyle(actor, state.originalStyle);
        let style = this._buildStyle(panel, state, prefs, opacity);
        let current: string | null = null;
        try { current = actor.get_style ? actor.get_style() : null; } catch (e) { current = null; }

        const layer = this._panelLayer(state);
        this._syncZoneSpan(panel, state, prefs.borderEnabled && !layer);
        if (layer) {
            this._applyLayeredStyle(panel, state, prefs, opacity, force, actor, layer, style, current);
            return;
        }

        if (state.lastStyle === style && current === style) {
            this._options.metrics.styleWritesAvoided++;
            return;
        }
        // Only a write that really changes the panel skips the transition.
        // The suppressed variant differs from the regular one in its duration
        // alone, so the regular pass that follows restores it without a repaint.
        if (this._options.isTransitionSuppressed?.() === true) {
            const suppressed = this._buildStyleWithoutTransition(panel, state, prefs, opacity, style);
            if (state.lastStyle === suppressed && current === suppressed) {
                this._options.metrics.styleWritesAvoided++;
                return;
            }
            style = suppressed;
        }

        try {
            if (!force && state.lastStyle === style && current !== style)
                this._options.metrics.selfHeals++;
            this._options.metrics.styleWrites++;
            actor.set_style(style);
            this._containerStyles.set(actor, { original: state.originalStyle, observed: style });
            state.lastStyle = style;
            state.lastOpacity = opacity;
            this._options.requestRefresh(panel, state);
        } catch (e) {
            this._options.onError(`could not apply panel style: ${String(e)}`);
        }
    }

    private _applyLayeredStyle(panel: Gjs.Panel, state: AP.PanelState, prefs: AP.PanelProfileValues, opacity: number, force: boolean,
        actor: Gjs.StActor, layer: PanelLayerRecord, style: string, current: string | null): void {
        const shell = this._buildShellStyle(panel, state, prefs);
        let layerCurrent: string | null = null;
        try { layerCurrent = layer.actor.get_style(); } catch (e) { layerCurrent = null; }
        if (this._options.isTransitionSuppressed?.() === true && layerCurrent !== style)
            style = this._buildStyleWithoutTransition(panel, state, prefs, opacity, style);
        const panelChanged = current !== shell || state.lastStyle !== shell;
        if (!panelChanged && layerCurrent === style) {
            this._options.metrics.styleWritesAvoided++;
            return;
        }
        try {
            if (!force && state.lastStyle === shell && current !== shell)
                this._options.metrics.selfHeals++;
            this._options.metrics.styleWrites++;
            this._mirrorPanelLayerClass(layer);
            if (layerCurrent !== style)
                layer.actor.set_style(style);
            if (current !== shell)
                actor.set_style(shell);
            this._containerStyles.set(actor, { original: state.originalStyle, observed: shell });
            state.lastStyle = shell;
            state.lastOpacity = opacity;
            this._options.requestRefresh(panel, state);
        } catch (e) {
            this._options.onError(`could not apply panel style: ${String(e)}`);
        }
    }

    // What stays on the panel actor while the layer paints: the native inline
    // style, a transparent paint and the border width at both ends of the panel.
    // It changes only with the border profile.
    private _buildShellStyle(panel: Gjs.Panel, state: AP.PanelState, prefs: AP.PanelProfileValues): string {
        let base = state.originalStyle ? String(state.originalStyle).trim() : "";
        if (base && !base.endsWith(";"))
            base += ";";
        return [
            base,
            "background-color: transparent;",
            "background-image: none;",
            "background-gradient-direction: none;",
            // Cinnamon clips an auto-hiding panel next to another monitor to
            // its own theme shadow; keep that extent (unpainted) for the layer's.
            `box-shadow: ${prefs.styleShadowEnabled && this._nativePanelClips(panel) ? `${this._shadowGeometry(panel, prefs)} rgba(0, 0, 0, 0)` : "none"};`,
            "border-image: none;",
            "border-color: transparent;",
            "transition-duration: 0;",
            ...this._shellBorder(panel, prefs)
        ].filter(line => !!line).join("\n");
    }

    // Cinnamon 6.6 places the zones inside the border, but its window list always
    // asks for the whole panel thickness: a border across the panel moved every
    // icon off centre and out of the panel. Only the ends make room for it.
    private _shellBorder(panel: Gjs.Panel, prefs: AP.PanelProfileValues): string[] {
        if (!prefs.borderEnabled)
            return [];
        const ends = prefs.borderSides === "inner" ? [] :
            panel.panelPosition === Panel.PanelLoc.left || panel.panelPosition === Panel.PanelLoc.right ? ["top", "bottom"] : ["left", "right"];
        const width = Math.round(clamp(prefs.borderWidth, 1, 1, 4));
        return ["border: 0px solid transparent;", ...ends.map(side => `border-${side}: ${width}px solid transparent;`)];
    }

    // Without the layer (Cinnamon 6.8) the panel paints its own border and places
    // the zones inside it, with the same effect on the icons: let the zones
    // reach under the border across the panel.
    private _syncZoneSpan(panel: Gjs.Panel, state: AP.PanelState, wanted: boolean): void {
        const { start, center, end } = CinnamonAdapter.getPanelZones(panel);
        const actors = !wanted || !Clutter.Constraint ? [] : [start, center, end].filter((zone): zone is Gjs.Actor =>
            !!zone && this._actorAlive(zone) && typeof zone.add_constraint === "function");
        const current = this._zoneSpans.get(state.panelId) ?? [];
        if (current.length === actors.length && current.every((zone, index) => zone.actor === actors[index]))
            return;
        this._releaseZoneSpan(state.panelId);
        const spans: ZoneSpanRecord[] = [];
        this._zoneSpans.set(state.panelId, spans);
        try {
            const ZoneSpan = getZoneSpanClass();
            for (const actor of actors) {
                const constraint = new ZoneSpan(panel);
                spans.push({ actor, constraint });
                actor.add_constraint!(constraint);
            }
        } catch (e) {
            this._releaseZoneSpan(state.panelId);
            this._options.onError(`panel border: ${String(e)}`);
        }
    }

    private _releaseZoneSpan(panelId: string): void {
        const spans = this._zoneSpans.get(panelId) ?? [];
        this._zoneSpans.delete(panelId);
        for (const { actor, constraint } of spans)
            try { if (this._actorAlive(actor)) actor.remove_constraint?.(constraint); } catch (e) { }
    }

    private _nativePanelClips(panel: Gjs.Panel): boolean {
        try {
            const clips = (panel as unknown as { _shouldClipPanel?: () => boolean })._shouldClipPanel;
            return typeof clips !== "function" || clips.call(panel) === true;
        } catch (e) { return true; }
    }

    private _panelLayerSupported(actor: Gjs.StActor): boolean {
        // Cinnamon 6.6 panels are GenericContainers that lay out their children
        // from an `allocate` signal; elsewhere keep styling the panel actor.
        try {
            const type = (actor.constructor as { $gtype?: unknown }).$gtype;
            return !!type && typeof Clutter.ActorBox?.new === "function" &&
                typeof actor.insert_child_at_index === "function" &&
                (GObject?.signal_lookup?.("allocate", type) ?? 0) > 0;
        } catch (e) { return false; }
    }

    private _panelLayer(state: AP.PanelState): PanelLayerRecord | null {
        const panelActor = state.actor as Gjs.StActor | null;
        let record = this._panelLayers.get(state.panelId);
        if (record && (record.panelActor !== panelActor || !this._actorAlive(record.actor) ||
            record.actor.get_parent?.() !== panelActor)) {
            this._removePanelLayer(state.panelId);
            record = undefined;
        }
        if (record)
            return record;
        if (!panelActor || !this._actorAlive(panelActor) || !this._panelLayerSupported(panelActor))
            return null;
        let actor: Gjs.StActor | null = null;
        try {
            actor = new St.Widget({ name: PANEL_LAYER_NAME, reactive: false }) as unknown as Gjs.StActor;
            CinnamonAdapter.setActorHiddenFromPick(actor, true);
            const layer: PanelLayerRecord = { panelId: state.panelId, panelActor, actor, signals: [] };
            const allocate = (_actor: unknown, _box: unknown, flags: unknown) => {
                if (this._panelLayers.get(layer.panelId) !== layer) return;
                const box = panelActor.allocation;
                if (!box) return;
                layer.actor.allocate?.(Clutter.ActorBox.new!(0, 0, box.x2 - box.x1, box.y2 - box.y1), typeof flags === "number" ? flags : 0);
            };
            layer.signals.push({ obj: panelActor, id: panelActor.connect("allocate", allocate) });
            layer.signals.push({ obj: panelActor, id: panelActor.connect("notify::style-class", () => {
                if (this._panelLayers.get(layer.panelId) === layer) this._mirrorPanelLayerClass(layer);
            }) });
            layer.signals.push({ obj: actor, id: actor.connect("destroy", () => {
                if (this._panelLayers.get(layer.panelId) === layer) this._removePanelLayer(layer.panelId, true);
            }) });
            this._mirrorPanelLayerClass(layer);
            panelActor.insert_child_at_index!(actor, 0);
            this._panelLayers.set(state.panelId, layer);
            panelActor.queue_relayout?.();
            return layer;
        } catch (e) {
            this._options.onError(`panel background layer: ${String(e)}`);
            try { if (actor && this._actorAlive(actor)) actor.destroy(); } catch (error) { }
            return null;
        }
    }

    // Theme rules for the panel's position class (border, shadow, radius)
    // paint on the layer exactly as they painted on the panel.
    private _mirrorPanelLayerClass(layer: PanelLayerRecord): void {
        try {
            const name = layer.panelActor.get_style_class_name?.() ?? null;
            if (layer.actor.get_style_class_name?.() !== name)
                layer.actor.set_style_class_name?.(name);
        } catch (e) { }
    }

    private _removePanelLayer(panelId: string, destroyed = false): void {
        const layer = this._panelLayers.get(panelId);
        if (!layer)
            return;
        this._panelLayers.delete(panelId);
        for (const signal of layer.signals) {
            if (signal.obj === layer.actor && destroyed) continue;
            try { if (this._actorAlive(signal.obj)) signal.obj.disconnect(signal.id); } catch (e) { }
        }
        layer.signals = [];
        if (!destroyed)
            try { if (this._actorAlive(layer.actor)) layer.actor.destroy(); } catch (e) { }
    }

    private _getVisibleEdgeChild(box: Gjs.Actor | null | undefined, fromEnd: boolean, vertical: boolean): Gjs.Actor | null {
        if (!box || !this._actorAlive(box) || typeof box.get_children !== "function")
            return null;
        let children: Gjs.Actor[] = [];
        try {
            children = box.get_children().filter(actor => {
                if (!actor)
                    return false;
                try {
                    if (actor.visible === false)
                        return false;
                } catch (e) { }
                try {
                    if (Number(vertical ? actor.height : actor.width) <= 0)
                        return false;
                } catch (e) { }
                return true;
            });
        } catch (e) {
            return null;
        }
        if (children.length === 0)
            return null;
        return fromEnd ? children[children.length - 1] : children[0];
    }

    private _rememberActorStyle(state: AP.PanelState, actor: Gjs.Actor | null | undefined): void {
        if (!actor || state.edgeActorStyles.has(actor))
            return;
        state.edgeActorStyles.set(actor, this._nativeContainerStyle(actor, this._appletOriginalStyles.has(actor)
            ? this._appletOriginalStyles.get(actor)! : this.readActorStyle(actor)));
    }

    private _appendInlineStyle(original: string | null | undefined, extra: string): string {
        let base = original ? String(original).trim() : "";
        if (base && !base.endsWith(";"))
            base += ";";
        return base ? `${base}\n${extra}` : extra;
    }

    private _styleEdgeActor(state: AP.PanelState, actor: Gjs.Actor | null | undefined, side: AP.PanelEdge, radius: number): void {
        if (!actor || !this._actorAlive(actor)) return;
        if (typeof actor.set_style !== "function" || this._actorClass(actor).split(/\s+/).includes("applet-cornerbar"))
            return;
        // Background shape is independent of the panel contour, clipped by the zone mask.
        if (this._panelAppletStyles.has(actor) || this._windowIndicators.has(actor))
            return;
        let extra: string;
        if (side === "left") {
            extra = `border-radius-topleft: ${radius}px;\nborder-radius-bottomleft: ${radius}px;`;
        } else if (side === "right") {
            extra = `border-radius-topright: ${radius}px;\nborder-radius-bottomright: ${radius}px;`;
        } else if (side === "top") {
            extra = `border-radius-topleft: ${radius}px;\nborder-radius-topright: ${radius}px;`;
        } else {
            extra = `border-radius-bottomleft: ${radius}px;\nborder-radius-bottomright: ${radius}px;`;
        }
        try {
            this._rememberActorStyle(state, actor);
            const original = this._nativeContainerStyle(actor, state.edgeActorStyles.get(actor)!);
            state.edgeActorStyles.set(actor, original);
            const wanted = this._appendInlineStyle(original, extra);
            if (this.readActorStyle(actor) !== wanted)
                actor.set_style(wanted);
            this._containerStyles.set(actor, { original, observed: wanted });
        } catch (e) {
            this._options.onError(`could not round ${side} edge actor: ${String(e)}`);
        }
    }

    private _collectCurrentActorTree(root: Gjs.Actor | null, set: Set<Gjs.Actor>, depth: number): void {
        if (!root || depth > 12 || set.has(root) || !this._actorAlive(root))
            return;
        set.add(root);
        if (typeof root.get_children !== "function")
            return;
        let children: Gjs.Actor[] = [];
        try { children = root.get_children(); } catch (e) { children = []; }
        for (const child of children)
            this._collectCurrentActorTree(child, set, depth + 1);
    }

    private _actorAlive(actor: Gjs.Actor): boolean {
        try { return !actor.is_finalized?.() && !actor.is_destroyed?.(); }
        catch (e) { return false; }
    }

    private _windowItemClosing(actor: Gjs.Actor): boolean {
        if (!this._actorAlive(actor)) return true;
        try {
            const delegate = actor._delegate as { groupState?: { willUnmount?: boolean } } | undefined;
            // Native app groups unmap before destroying their children; the wrapper is still valid.
            return !!delegate?.groupState?.willUnmount;
        } catch (e) { return true; }
    }

    private _windowItemAlive(actor: Gjs.Actor): boolean {
        if (this._windowItemClosing(actor)) return false;
        try { return !actor.get_stage || !!actor.get_stage(); }
        catch (e) { return false; }
    }

    private _getReachableCurrentActors(panel: Gjs.Panel): Set<Gjs.Actor> {
        const reachable = new Set<Gjs.Actor>();
        try { this._collectCurrentActorTree(panel.actor, reachable, 0); } catch (e) { }
        return reachable;
    }

    private _isDesktopApplet(actor: Gjs.Actor): boolean {
        try {
            const uuid = actor._applet && actor._applet._uuid;
            return uuid === "show-desktop@cinnamon.org" || uuid === "cornerbar@cinnamon.org";
        }
        catch (e) { return false; }
    }

    private _transparentAppletStyle(): string {
        return [
            "background-color: transparent;",
            "background-image: none;",
            "border-color: transparent;",
            "box-shadow: none;"
        ].join("\n");
    }

    private _interactiveAppletStyle(record: PanelAppletHoverRecord): string {
        const customHover = record.hovered && record.prefs.desktopAppletHoverEnabled;
        const color = customHover ? parseColor(record.prefs.desktopAppletHoverColor) :
            record.hovered ? focusColor(record.color) : record.color;
        const rgb = `${color.red}, ${color.green}, ${color.blue}`;
        const alpha = record.bar || customHover ? cssAlpha(customHover ? record.prefs.desktopAppletHoverOpacity : record.hovered ? 100 : record.opacity) : "0.000";
        return [
            `background-color: ${record.canvas ? "transparent" : `rgba(${rgb}, ${alpha})`};`,
            "background-image: none;",
            "border-color: transparent;",
            "box-shadow: none;",
            `transition-duration: ${record.prefs.transitionDuration};`,
            ...(!record.canvas && record.prefs.panelItemBackgroundRadius > 0 ? [backgroundRadius(record.prefs.panelItemBackgroundRadius)] : []),
            ...(record.canvas ? ["border-radius: 0px;", "border-radius-topleft: 0px;", "border-radius-topright: 0px;", "border-radius-bottomleft: 0px;", "border-radius-bottomright: 0px;"] : [])
        ].join("\n");
    }

    private _restoreBarCanvas(record: PanelAppletHoverRecord, destroyed = false): void {
        const drawing = record.canvas;
        if (!drawing)
            return;
        record.canvas = null;
        drawing.canvas.disconnect(drawing.draw);
        if (!destroyed && this._actorAlive(drawing.target)) {
            drawing.target.disconnect(drawing.allocation);
            drawing.target.disconnect(drawing.destroy);
            if (drawing.target.get_content?.() === drawing.canvas)
                drawing.target.set_content?.(drawing.content);
        }
    }

    private _syncBarCanvas(record: PanelAppletHoverRecord): void {
        const target = record.target;
        if (record.canvas && record.canvas.target !== target)
            this._restoreBarCanvas(record);
        if (!record.bar || !record.prefs.roundedCornersEnabled || record.prefs.cornerRadius <= 0 || !target.set_content || !Clutter.Canvas) {
            this._restoreBarCanvas(record);
            return;
        }
        if (!record.canvas) {
            const canvas = new Clutter.Canvas();
            const draw = canvas.connect("draw", (_canvas: unknown, context: unknown) => {
                if (record.canvas?.canvas !== canvas || record.target !== target || !this._windowItemAlive(record.actor) ||
                    !this._windowItemAlive(target) || !this._windowItemAlive(record.panelActor)) return false;
                const cr = context as Gjs.CairoContext;
                cr.setOperator(imports.cairo.Operator.CLEAR);
                cr.paint();
                cr.setOperator(imports.cairo.Operator.OVER);
                const frame = this._panelLocalFrame(record.panelActor, target);
                if (!frame || !frame.every(Number.isFinite) || frame[2] <= 0 || frame[3] <= 0)
                    return true;
                const [x, y, width, height] = frame;
                const radius = record.prefs.roundedCornersEnabled
                    ? Math.min(clamp(record.prefs.cornerRadius, 14, 0, 64) * (Number(global.ui_scale) || 1), width / 2, height / 2) : 0;
                // Paint the intersection of the native strip and the panel's rounded rectangle.
                cr.translate(x, y);
                cr.newPath();
                cr.arc(width - radius, radius, radius, -Math.PI / 2, 0);
                cr.arc(width - radius, height - radius, radius, 0, Math.PI / 2);
                cr.arc(radius, height - radius, radius, Math.PI / 2, Math.PI);
                cr.arc(radius, radius, radius, Math.PI, Math.PI * 1.5);
                cr.closePath();
                const custom = record.hovered && record.prefs.desktopAppletHoverEnabled;
                const color = custom ? parseColor(record.prefs.desktopAppletHoverColor) : record.hovered ? focusColor(record.color) : record.color;
                cr.setSourceRGBA(color.red / 255, color.green / 255, color.blue / 255,
                    clampPercent(custom ? record.prefs.desktopAppletHoverOpacity : record.hovered ? 100 : record.opacity, 75) / 100);
                cr.fill();
                return true;
            });
            const update = () => {
                if (record.canvas?.canvas !== canvas || record.target !== target || !this._windowItemAlive(target)) return;
                const width = Math.max(1, Math.ceil(target.width)), height = Math.max(1, Math.ceil(target.height));
                if (canvas.width !== width || canvas.height !== height)
                    canvas.set_size(width, height);
                canvas.invalidate();
            };
            record.canvas = { target, content: target.get_content?.(), canvas, draw,
                allocation: target.connect(CinnamonAdapter.actorAllocationSignal, update),
                destroy: target.connect("destroy", () => {
                    if (record.canvas?.canvas === canvas) this._restoreBarCanvas(record, true);
                }) };
            target.set_content(canvas);
            update();
        } else {
            record.canvas.canvas.invalidate();
        }
    }

    private _stylePanelAppletActor(panelId: string, actor: Gjs.Actor, extra: string): void {
        if (typeof actor.set_style !== "function")
            return;
        let record = this._panelAppletStyles.get(actor);
        if (!record) {
            const originalStyle = this._appletOriginalStyles.has(actor)
                ? this._appletOriginalStyles.get(actor)! : this.readActorStyle(actor);
            this._appletOriginalStyles.set(actor, originalStyle);
            record = { panelId, originalStyle, appliedStyle: "", destroySignal: 0 };
            this._panelAppletStyles.set(actor, record);
            const owned = record;
            try {
                record.destroySignal = actor.connect("destroy", () => {
                    if (this._panelAppletStyles.get(actor) !== owned) return;
                    this._panelAppletStyles.delete(actor);
                    this._appletOriginalStyles.delete(actor);
                    owned.destroySignal = 0;
                });
            } catch (e) { }
        } else {
            const current = this.readActorStyle(actor);
            if (current !== record.appliedStyle) {
                const originalStyle = record.originalStyle;
                record.originalStyle = current === null ? null : current.replace(record.appliedStyle, () => originalStyle || "");
                this._appletOriginalStyles.set(actor, record.originalStyle);
            }
        }
        record.panelId = panelId;
        record.appliedStyle = this._appendInlineStyle(record.originalStyle, extra);
        try {
            if (this.readActorStyle(actor) !== record.appliedStyle)
                actor.set_style(record.appliedStyle);
        } catch (e) {
            this._options.onError(`could not style panel item: ${String(e)}`);
        }
    }

    private _applyPanelAppletHover(record: PanelAppletHoverRecord): void {
        if (this._panelAppletHovers.get(record.actor) !== record ||
            !this._windowItemAlive(record.actor) || !this._windowItemAlive(record.target)) return;
        this._syncBarCanvas(record);
        if (record.target !== record.actor)
            this._stylePanelAppletActor(record.panelId, record.actor, this._transparentAppletStyle());
        this._stylePanelAppletActor(record.panelId, record.target, this._interactiveAppletStyle(record));
    }

    private _disconnectPanelAppletHover(record: PanelAppletHoverRecord): void {
        this._restoreBarCanvas(record);
        try { record.actor.disconnect(record.hoverSignal); } catch (e) { }
        try { record.actor.disconnect(record.destroySignal); } catch (e) { }
    }

    private _retirePanelAppletStyle(actor: Gjs.Actor, record: PanelAppletStyleRecord, restore = true): void {
        if (this._panelAppletStyles.get(actor) !== record) return;
        try { if (record.destroySignal && this._actorAlive(actor)) actor.disconnect(record.destroySignal); } catch (e) { }
        record.destroySignal = 0;
        if (restore && !this._windowItemClosing(actor)) {
            try {
                const current = this.readActorStyle(actor);
                actor.set_style?.(current === record.appliedStyle ? record.originalStyle :
                    current === null ? null : current.replace(record.appliedStyle, () => record.originalStyle || ""));
            } catch (e) { }
        }
        if (this._panelAppletStyles.get(actor) === record) {
            this._panelAppletStyles.delete(actor);
            if (restore) this._appletOriginalStyles.delete(actor);
        }
    }

    private _syncPanelAppletStyles(panel: Gjs.Panel, state: AP.PanelState, prefs: AP.PanelProfileValues): void {
        const reachable = this._getReachableCurrentActors(panel);
        for (const [actor, original] of state.edgeActorStyles) {
            if (!reachable.has(actor)) {
                state.edgeActorStyles.delete(actor);
            } else if (!this._panelAppletStyles.has(actor)) {
                const native = this._nativeContainerStyle(actor, original);
                state.edgeActorStyles.set(actor, native);
                this._appletOriginalStyles.set(actor, native);
            }
        }
        for (const [actor, record] of this._itemBackgrounds) {
            // A window button may only be away; _syncWindowIndicators() decides.
            if (record.panelId === state.panelId && !reachable.has(actor) && !this._windowIndicators.has(actor))
                this._removeItemBackground(actor);
        }
        for (const [actor, record] of this._panelAppletStyles.entries()) {
            if (record.panelId === state.panelId && !reachable.has(actor))
                this._retirePanelAppletStyle(actor, record);
        }

        for (const [actor, record] of this._panelAppletHovers.entries()) {
            if (record.panelId === state.panelId && !reachable.has(actor)) {
                this._disconnectPanelAppletHover(record);
                this._panelAppletHovers.delete(actor);
            }
        }

        const color = parseColor(prefs.desktopAppletColor, { red: 255, green: 255, blue: 255 });
        const opacity = clampPercent(prefs.desktopAppletOpacity, 75);

        for (const actor of reachable) {
            if (!this._actorAlive(actor)) continue;
            const classes = this._actorClass(actor);
            if (this._hasWindowItemClass(classes)) {
                const hover = this._panelAppletHovers.get(actor);
                if (hover) {
                    this._disconnectPanelAppletHover(hover);
                    this._panelAppletHovers.delete(actor);
                    const target = this._panelAppletStyles.get(hover.target);
                    if (target) this._retirePanelAppletStyle(hover.target, target);
                }
                const applet = this._panelAppletStyles.get(actor);
                if (applet) this._retirePanelAppletStyle(actor, applet);
                this._appletOriginalStyles.delete(actor);
                continue;
            }
            const indicator = this._windowIndicators.get(actor);
            if (indicator) {
                this._restoreWindowIndicator(indicator);
                this._appletOriginalStyles.delete(actor);
            }
            if (!this._isDesktopApplet(actor)) {
                const uuid = actor._applet && actor._applet._uuid;
                const item = classes.split(/\s+/).includes("applet-box") &&
                    uuid !== "grouped-window-list@cinnamon.org" && uuid !== "window-list@cinnamon.org";
                const previous = item ? this._panelAppletStyles.get(actor) : undefined;
                if (item && prefs.panelItemBackgroundRadius > 0) {
                    this._removeItemBackground(actor);
                    this._stylePanelAppletActor(state.panelId, actor, backgroundRadius(prefs.panelItemBackgroundRadius));
                } else if (item) {
                    this._removeItemBackground(actor);
                    if (previous && previous.panelId === state.panelId)
                        this._retirePanelAppletStyle(actor, previous);
                }
                continue;
            }
            // Corner Bar's visible strip is a child of the clickable applet actor.
            const descendants = new Set<Gjs.Actor>();
            this._collectCurrentActorTree(actor, descendants, 0);
            let target = actor;
            let bar = false;
            for (const child of descendants) {
                if (this._actorClass(child).split(/\s+/).includes("applet-cornerbar")) {
                    target = child;
                    bar = true;
                    break;
                }
            }

            let hover = this._panelAppletHovers.get(actor);
            if (!hover) {
                hover = {
                    panelId: state.panelId, actor, target, bar, color, opacity, hovered: !!actor.hover,
                    hoverSignal: 0, destroySignal: 0, prefs, panelActor: state.actor!, canvas: null
                };
                hover.hoverSignal = actor.connect("notify::hover", () => {
                    if (hover && this._panelAppletHovers.get(actor) === hover) {
                        hover.hovered = !!hover.actor.hover;
                        this._applyPanelAppletHover(hover);
                    }
                });
                hover.destroySignal = actor.connect("destroy", () => {
                    if (!hover)
                        return;
                    this._disconnectPanelAppletHover(hover);
                    for (const target of new Set([hover.target, actor])) {
                        const style = this._panelAppletStyles.get(target);
                        if (style) this._retirePanelAppletStyle(target, style, false);
                    }
                    this._panelAppletHovers.delete(actor);
                });
                this._panelAppletHovers.set(actor, hover);
            }
            hover.panelId = state.panelId;
            hover.target = target;
            hover.bar = bar;
            hover.color = color;
            hover.opacity = opacity;
            hover.prefs = state.fullPanelMode ? { ...prefs, roundedCornersEnabled: false } : prefs;
            hover.panelActor = state.actor!;
            hover.hovered = !!actor.hover;
            this._applyPanelAppletHover(hover);
        }
    }

    private _restorePanelAppletStyles(panelId: string): void {
        for (const [actor, record] of this._panelAppletHovers.entries()) {
            if (record.panelId !== panelId)
                continue;
            this._disconnectPanelAppletHover(record);
            this._panelAppletHovers.delete(actor);
        }
        for (const [actor, record] of this._panelAppletStyles.entries()) {
            if (record.panelId !== panelId)
                continue;
            this._retirePanelAppletStyle(actor, record);
        }
    }

    private _forgetPanelAppletStyles(panelId: string): void {
        for (const [actor, record] of this._panelAppletHovers.entries()) {
            if (record.panelId === panelId) {
                this._disconnectPanelAppletHover(record);
                this._panelAppletHovers.delete(actor);
            }
        }
        for (const [actor, record] of this._panelAppletStyles.entries()) {
            if (record.panelId === panelId)
                this._retirePanelAppletStyle(actor, record, false);
        }
    }

    private _restoreEdgeActorStyles(panel: Gjs.Panel, state: AP.PanelState, keep = new Set<Gjs.Actor>()): void {
        if (!state || !state.edgeActorStyles || state.edgeActorStyles.size === 0)
            return;
        let reachable: Set<Gjs.Actor> | undefined;
        for (const [actor, original] of state.edgeActorStyles.entries()) {
            if (keep.has(actor))
                continue;
            state.edgeActorStyles.delete(actor);
            reachable ??= this._getReachableCurrentActors(panel);
            if (!reachable.has(actor))
                continue;
            try {
                if (typeof actor.set_style === "function") {
                    const applet = this._panelAppletStyles.get(actor) || this._windowIndicators.get(actor);
                    if (!applet) {
                        const native = this._nativeContainerStyle(actor, original);
                        if (this.readActorStyle(actor) !== native) actor.set_style(native);
                        this._appletOriginalStyles.delete(actor);
                    }
                    this._containerStyles.delete(actor);
                }
            } catch (e) { }
        }
    }

    private _hideNativePanelCorners(panel: Gjs.Panel, state: AP.PanelState): void {
        for (const actor of CinnamonAdapter.getPanelCornerActors(panel)) {
            if (!state.cornerActorOpacities.has(actor)) {
                let opacity = 255;
                try { opacity = actor.opacity; } catch (e) { }
                state.cornerActorOpacities.set(actor, opacity);
            }
            try { actor.opacity = 0; } catch (e) { }
        }
    }

    private _restoreNativePanelCorners(panel: Gjs.Panel, state: AP.PanelState): void {
        if (!state || !state.cornerActorOpacities || state.cornerActorOpacities.size === 0)
            return;
        const currentActors = new Set<Gjs.Actor>(CinnamonAdapter.getPanelCornerActors(panel));
        for (const [actor, opacity] of state.cornerActorOpacities.entries()) {
            if (!currentActors.has(actor))
                continue;
            try { actor.opacity = opacity; } catch (e) { }
        }
        state.cornerActorOpacities.clear();
    }

    private _removePanelMask(actor: Gjs.Actor, destroyed = false): void {
        const record = this._panelMasks.get(actor);
        if (!record)
            return;
        this._panelMasks.delete(actor);
        for (const signal of record.signals) {
            try { if (this._actorAlive(signal.obj as Gjs.Actor)) signal.obj.disconnect(signal.id); } catch (e) { }
        }
        if (!destroyed && this._actorAlive(actor)) {
            try { actor.remove_effect(record.effect); } catch (e) { }
        }
    }

    private _restorePanelMasks(panelId: string): void {
        for (const [actor, record] of this._panelMasks) {
            if (record.panelId === panelId)
                this._removePanelMask(actor);
        }
    }

    private _syncPanelMasks(panel: Gjs.Panel, state: AP.PanelState, prefs: AP.PanelProfileValues): void {
        const zones = CinnamonAdapter.getPanelZones(panel);
        const current = new Set([zones.start, zones.center, zones.end].filter((actor): actor is Gjs.Actor => !!actor && this._actorAlive(actor)));
        const enabled = prefs.roundedCornersEnabled && prefs.cornerRadius > 0 && !state.fullPanelMode;
        for (const [actor, record] of this._panelMasks) {
            if (this._maskUnavailable || (record.panelId === state.panelId && (!enabled || !current.has(actor))))
                this._removePanelMask(actor);
        }
        if (!enabled || this._maskUnavailable)
            return;
        if (typeof Clutter.feature_available === "function" && Clutter.FeatureFlags &&
            !Clutter.feature_available(Clutter.FeatureFlags.SHADERS_GLSL)) {
            this._maskUnavailable = true;
            this._restorePanelMasks(state.panelId);
            return;
        }
        for (const actor of current) {
            let record = this._panelMasks.get(actor);
            if (!record) {
                try {
                    const effect = WindowRounder.createPanelMask(message => {
                        this._maskUnavailable = true;
                        this._options.onError(`panel corner mask: ${message}`);
                        this._options.onWindowItemsChanged(state.panelId);
                    });
                    record = { panelId: state.panelId, actor, effect, signals: [], update: () => {} };
                    actor.add_effect_with_name("adaptive-panel-content-corners", effect);
                    this._panelMasks.set(actor, record);
                    record.signals.push({ obj: actor, id: actor.connect("destroy", () => this._removePanelMask(actor, true)) });
                    const refresh = () => this._panelMasks.get(actor)?.update();
                    record.signals.push({ obj: actor, id: actor.connect(CinnamonAdapter.actorAllocationSignal, refresh) });
                    record.signals.push({ obj: state.actor!, id: connectSizeChanged(state.actor!, refresh) });
                } catch (e) {
                    this._maskUnavailable = true;
                    this._restorePanelMasks(state.panelId);
                    this._options.onError(`panel corner mask unavailable: ${String(e)}`);
                    return;
                }
            }
            const panelActor = state.actor!;
            record.panelId = state.panelId;
            record.update = () => {
                const frame = this._panelLocalFrame(panelActor, actor);
                if (frame) record!.effect.updateFrame(frame, prefs.cornerRadius * (Number(global.ui_scale) || 1));
            };
            record.update();
        }
    }

    private _syncRoundedEdgeActors(panel: Gjs.Panel, state: AP.PanelState, prefs: AP.PanelProfileValues): void {
        if (!prefs.roundedCornersEnabled && !state.fullPanelMode) {
            this._restoreEdgeActorStyles(panel, state);
            this._restoreNativePanelCorners(panel, state);
            return;
        }

        const radius = state.fullPanelMode ? 0 : Math.round(clamp(prefs.cornerRadius, 14, 0, 64));
        const vertical = panel.panelPosition === Panel.PanelLoc.left || panel.panelPosition === Panel.PanelLoc.right;
        const currentEdges = new Set<Gjs.Actor>();
        const styleChain = (box: Gjs.Actor | null | undefined, fromEnd: boolean, side: AP.PanelEdge): void => {
            let current = box;
            for (let depth = 0; depth < 10 && current; depth++) {
                if (this._isWindowListItem(current) || this._panelAppletStyles.has(current))
                    break;
                // A zone box that paints nothing gains nothing from a radius (St does
                // not clip children to it), yet restyling it rebuilds the theme node
                // of every applet in the zone (4-5 ms each on a full panel).
                if (depth > 0 || this._actorPaints(current)) {
                    this._styleEdgeActor(state, current, side, radius);
                    currentEdges.add(current);
                }
                current = this._getVisibleEdgeChild(current, fromEnd, vertical);
            }
        };
        const zones = CinnamonAdapter.getPanelZones(panel);
        if (vertical) {
            styleChain(zones.start, false, "top");
            styleChain(zones.end, true, "bottom");
        } else {
            styleChain(zones.start, false, "left");
            styleChain(zones.end, true, "right");
        }
        // Rewriting unchanged container styles recursively rebuilds native icons.
        this._restoreEdgeActorStyles(panel, state, currentEdges);
        this._hideNativePanelCorners(panel, state);
    }

    // True unless the actor's current theme node provably paints no
    // background, border, image or shadow.
    private _actorPaints(actor: Gjs.Actor): boolean {
        try {
            const node = (actor as Gjs.StActor).get_theme_node?.() as (Gjs.ThemeNode & {
                get_border_width?(side: number): number;
                get_background_image?(): unknown;
                get_box_shadow?(): unknown;
                get_border_image?(): unknown;
            }) | undefined;
            if (!node || typeof node.get_border_width !== "function" || typeof node.get_background_image !== "function" ||
                typeof node.get_box_shadow !== "function" || typeof node.get_background_gradient !== "function")
                return true;
            if (node.get_background_color().alpha > 0) return true;
            for (let side = 0; side < 4; side++)
                if (node.get_border_width(side) > 0) return true;
            if (node.get_background_image() || node.get_box_shadow() || node.get_border_image?.()) return true;
            const gradient = node.get_background_gradient();
            return !!(gradient && gradient[0]);
        } catch (e) {
            return true;
        }
    }

    private _actorClass(actor: Gjs.Actor): string {
        try { return actor.get_style_class_name ? String(actor.get_style_class_name() || "") : ""; }
        catch (e) { return ""; }
    }

    private _isWindowListItem(actor: Gjs.Actor): boolean {
        return this._hasWindowItemClass(this._actorClass(actor));
    }

    private _hasWindowItemClass(classes: string): boolean {
        // Most actors have neither class; skip the split for them.
        return classes.includes("window-list-item-box") && classes.split(/\s+/).some(name =>
            name === "grouped-window-list-item-box" || name === "window-list-item-box");
    }

    // Window buttons at or below `root`; a button never contains another one.
    // Nothing runs between these reads, so the children of a live actor are live
    // too: only the buttons need the unmount and stage checks.
    private _findWindowItems(root: Gjs.Actor, found: Set<Gjs.Actor>, depth = 0): void {
        if (this._isWindowListItem(root)) {
            if (this._windowItemAlive(root)) found.add(root);
            return;
        }
        if (depth >= 12) return;
        let children: Gjs.Actor[] = [];
        try { children = root.get_children?.() ?? []; } catch (e) { return; }
        for (const child of children)
            this._findWindowItems(child, found, depth + 1);
    }

    private _isGroupedWindowListItem(actor: Gjs.Actor): boolean {
        return this._actorClass(actor).split(/\s+/).includes("grouped-window-list-item-box");
    }

    private _windowCount(actor: Gjs.Actor): number {
        if (!this._isGroupedWindowListItem(actor))
            return 1;
        try {
            const delegate = actor._delegate as { groupState?: { metaWindows?: unknown[]; windowCount?: unknown } } | undefined;
            const state = delegate && delegate.groupState;
            const windows = state && state.metaWindows;
            if (Array.isArray(windows))
                return windows.length;
            const count = Number(state && state.windowCount);
            return Number.isFinite(count) && count > 0 ? Math.trunc(count) : 0;
        } catch (e) {
            return 0;
        }
    }

    private _hasPseudo(actor: Gjs.Actor, name: string): boolean {
        try { return !!(actor.has_style_pseudo_class && actor.has_style_pseudo_class(name)); }
        catch (e) { return false; }
    }

    private _dominantIconColor(pixbuf: Gjs.Pixbuf): Gjs.Rgb | null {
        const pixels = pixbuf.get_pixels();
        const width = pixbuf.get_width();
        const height = pixbuf.get_height();
        const channels = pixbuf.get_n_channels();
        const stride = pixbuf.get_rowstride();
        const step = Math.max(1, Math.ceil(Math.max(width, height) / 32));
        const bins: Array<{ weight: number; red: number; green: number; blue: number }> =
            Array.from({ length: 12 }, () => ({ weight: 0, red: 0, green: 0, blue: 0 }));
        let neutralWeight = 0, neutralRed = 0, neutralGreen = 0, neutralBlue = 0;
        for (let y = 0; y < height; y += step) {
            for (let x = 0; x < width; x += step) {
                const offset = y * stride + x * channels;
                const r = pixels[offset], g = pixels[offset + 1], b = pixels[offset + 2];
                const alpha = channels >= 4 ? pixels[offset + 3] : 255;
                if (alpha < 32)
                    continue;
                const max = Math.max(r, g, b), min = Math.min(r, g, b), chroma = max - min;
                if (chroma >= 24 && max >= 48) {
                    let hue = max === r ? (g - b) / chroma : max === g ? 2 + (b - r) / chroma : 4 + (r - g) / chroma;
                    hue = (hue * 60 + 360) % 360;
                    const bin = bins[Math.floor(((hue + 15) % 360) / 30)];
                    const weight = alpha * chroma;
                    bin.red += r * weight; bin.green += g * weight; bin.blue += b * weight; bin.weight += weight;
                } else {
                    const luminance = (r + g + b) / 3;
                    const weight = alpha * (288 - luminance);
                    neutralRed += r * weight; neutralGreen += g * weight; neutralBlue += b * weight; neutralWeight += weight;
                }
            }
        }
        const dominant = bins.reduce((best, bin) => bin.weight > best.weight ? bin : best, bins[0]);
        if (!dominant.weight) {
            if (!neutralWeight)
                return null;
            const level = clamp((neutralRed + neutralGreen + neutralBlue) / neutralWeight / 3, 160, 120, 220);
            return { red: Math.round(level), green: Math.round(level), blue: Math.round(level) };
        }
        let r = dominant.red / dominant.weight, g = dominant.green / dominant.weight, b = dominant.blue / dominant.weight;
        const max = Math.max(r, g, b), min = Math.min(r, g, b), delta = max - min;
        if (max > 0 && delta / max > 0.15) {
            const scale = (230 - 80) / delta;
            r = 80 + (r - min) * scale;
            g = 80 + (g - min) * scale;
            b = 80 + (b - min) * scale;
        }
        return { red: Math.round(r), green: Math.round(g), blue: Math.round(b) };
    }

    private _iconColor(actor: Gjs.Actor): Gjs.Rgb | null {
        try {
            type AppIconSource = {
                get_id?(): string;
                get_app_info?(): { get_icon?(): { to_string?(): string } | null } | null;
            };
            const delegate = actor._delegate as {
                iconBox?: Gjs.Actor; _iconBox?: Gjs.Actor;
                groupState?: { app?: AppIconSource };
                app?: AppIconSource;
            } | undefined;
            const icon = this._windowIcon(actor);
            const app = delegate && ((delegate.groupState && delegate.groupState.app) || delegate.app);
            const appInfo = app && app.get_app_info ? app.get_app_info() : null;
            const gicon = (icon && icon.get_gicon ? icon.get_gicon() : null) ||
                (appInfo && appInfo.get_icon ? appInfo.get_icon() : null);
            if (!gicon)
                return null;
            const serialized = gicon.to_string?.();
            const key = serialized ? JSON.stringify([app?.get_id?.() || "", serialized]) : null;
            if (key && this._iconColors.has(key))
                return this._iconColors.get(key) || null;
            let color: Gjs.Rgb | null = null;
            try {
                const info = Gtk.IconTheme.get_default().lookup_by_gicon(gicon, 64, 0);
                color = info ? this._dominantIconColor(info.load_icon()) : null;
            } catch (e) { }
            if (key) this._iconColors.set(key, color);
            return color;
        } catch (e) {
            return null;
        }
    }

    private _windowIconBox(actor: Gjs.Actor): Gjs.Actor | null {
        try {
            if (!this._actorAlive(actor)) return null;
            const delegate = actor._delegate as { iconBox?: Gjs.Actor; _iconBox?: Gjs.Actor } | undefined;
            const box = delegate && (delegate.iconBox || delegate._iconBox);
            return box && this._actorAlive(box) ? box : null;
        } catch (e) {
            return null;
        }
    }

    private _windowIcon(actor: Gjs.Actor): Gjs.Actor | null {
        const box = this._windowIconBox(actor);
        try {
            const icon = box?.get_child?.();
            return icon && this._actorAlive(icon) ? icon : null;
        }
        catch (e) { return null; }
    }

    private _applicationBackgroundSide(actors: Iterable<Gjs.Actor>): number {
        let side = Infinity;
        for (const actor of actors) {
            if (!this._windowItemAlive(actor) || !this._isWindowListItem(actor)) continue;
            const box = actor.allocation;
            const width = box && box.x2 > box.x1 ? box.x2 - box.x1 : actor.width;
            const height = box && box.y2 > box.y1 ? box.y2 - box.y1 : actor.height;
            if (width > 0 && height > 0) side = Math.min(side, width, height);
        }
        return Number.isFinite(side) ? side : 0;
    }

    private _refreshApplicationBackgroundSide(panelId: string, follow = true): void {
        const panel = this._backgroundPanels.get(panelId);
        if (!panel) return;
        const actors = Array.from(this._windowIndicators.values())
            .filter(record => record.panelId === panelId).map(record => record.actor);
        const side = this._applicationBackgroundSide(actors);
        if (panel.side === side) return;
        panel.side = side;
        for (const drawing of this._itemBackgrounds.values()) {
            if (drawing.panelId !== panelId || !this._windowItemAlive(drawing.actor)) continue;
            drawing.side = side;
            drawing.clip = null;
            if (follow) this._followItemBackground(drawing);
            drawing.canvas.invalidate();
        }
    }

    private _animateWindowIcons(record: WindowIndicatorRecord, entered: boolean): void {
        if (this._windowIndicators.get(record.actor) !== record || !this._windowItemAlive(record.actor)) return;
        const prefs = record.prefs;
        this._cancelIconReturn(record.panelId);
        const type = prefs.appIconHoverAnimationType;
        const vertical = record.position === "left" || record.position === "right";
        const duration = type === "simple" ? 160 : type === "ripple" ? 130 : 100;
        const active = entered && prefs.appIconHoverAnimationEnabled;
        let neighbours = active ? [record] : [];
        let center = 0;
        if (active && type !== "simple") {
            const root = this._backgroundPanels.get(record.panelId)?.actor;
            const positions: { item: WindowIndicatorRecord; offset: number }[] = [];
            // Native allocations describe the current order, including DND and RTL.
            for (const item of this._windowIndicators.values()) {
                if (item.panelId !== record.panelId || !this._windowItemAlive(item.actor)) continue;
                let offset = 0;
                for (let actor: Gjs.Actor | null = item.actor; actor && actor !== root; actor = actor.get_parent?.() || null) {
                    const box = actor.allocation;
                    const valid = box && box.x2 > box.x1 && box.y2 > box.y1;
                    offset += valid ? (vertical ? box.y1 : box.x1) : (vertical ? actor.y : actor.x);
                }
                positions.push({ item, offset });
            }
            positions.sort((a, b) => a.offset - b.offset);
            const index = positions.findIndex(entry => entry.item === record);
            const start = Math.max(0, index - 4);
            center = index - start;
            neighbours = positions.slice(start, index + 5).map(entry => entry.item);
        }
        for (const item of this._animatedIcons) {
            if (item.panelId === record.panelId && !neighbours.includes(item))
                this._setIconTranslation(item, 0, 0, prefs.appIconHoverAnimationEnabled ? duration : 0);
        }
        const normalX = record.position === "left" ? 1 : record.position === "right" ? -1 : 0;
        const normalY = record.position === "top" ? 1 : record.position === "bottom" ? -1 : 0;
        const travel = clamp(prefs.appIconHoverAnimationTravel, 30, -100, 100);
        for (const [index, item] of neighbours.entries()) {
            const box = this._windowIconBox(item.actor);
            if (!box) continue;
            const distance = Math.abs(index - center);
            const attenuation = type === "ripple" ? 1 / (distance + 1) : 1 - distance / 5;
            const size = Math.max(1, Number(vertical ? box.width : box.height) || 1);
            const normal = Math.round(size * travel / 100 * attenuation);
            const parallel = type === "plank" && distance
                ? Math.round(size * Math.abs(travel) / 300 * attenuation) * Math.sign(index - center) : 0;
            this._setIconTranslation(item, normalX * normal + (vertical ? 0 : parallel),
                normalY * normal + (vertical ? parallel : 0), duration, box);
        }
    }

    // Between two buttons the pointer leaves one and enters the other, at times over
    // a gap of some pixels. Sending the icons home for that instant
    // doubles the work and makes them shake.
    private _returnWindowIcons(record: WindowIndicatorRecord, event?: { get_related?(): Gjs.Actor | null }): void {
        let staysInPanel = false;
        try {
            const panel = this._backgroundPanels.get(record.panelId)?.actor;
            for (let actor = event?.get_related?.() || null; panel && actor && !staysInPanel; actor = actor.get_parent?.() || null)
                staysInPanel = actor === panel;
        } catch (e) { }
        if (!staysInPanel || !record.prefs.appIconHoverAnimationEnabled) {
            this._animateWindowIcons(record, false);
            return;
        }
        this._cancelIconReturn(record.panelId);
        this._iconReturns.set(record.panelId, Mainloop.timeout_add(100, () => {
            this._iconReturns.delete(record.panelId);
            this._animateWindowIcons(record, false);
            return false;
        }));
    }

    private _cancelIconReturn(panelId: string): void {
        const source = this._iconReturns.get(panelId);
        if (source) Mainloop.source_remove(source);
        this._iconReturns.delete(panelId);
    }

    private _setIconTranslation(record: WindowIndicatorRecord, x: number, y: number, duration: number,
        box = record.animatedIconBox): void {
        const target = record.animationTarget;
        if (!box || !this._actorAlive(box) || (!x && !y && record.animatedIconBox !== box)) return;
        if (duration && record.animatedIconBox === box && target?.x === x && target.y === y) return;
        const next = { x, y };
        const previousX = box.translation_x, previousY = box.translation_y;
        record.animatedIconBox = box;
        record.animationTarget = next;
        this._animatedIcons.add(record);
        const complete = () => {
            if (x || y || record.animationTarget !== next) return;
            record.animatedIconBox = null;
            record.animationTarget = undefined;
            this._animatedIcons.delete(record);
        };
        if (duration && box.save_easing_state && box.set_easing_duration && box.set_easing_mode && box.restore_easing_state) {
            // Cinnamon's ease() adds signals to every icon, at three times the cost.
            box.remove_transition?.("translation-x");
            box.remove_transition?.("translation-y");
            box.save_easing_state();
            box.set_easing_duration(duration);
            box.set_easing_mode(Clutter.AnimationMode?.EASE_OUT_QUAD);
            box.translation_x = x;
            box.translation_y = y;
            box.restore_easing_state();
            if (!x && !y) this._releaseIconsAfterReturn(complete);
        } else if (box.ease)
            box.ease({ translation_x: x, translation_y: y, duration,
                mode: Clutter.AnimationMode?.EASE_OUT_QUAD, onComplete: complete });
        else {
            box.translation_x = x;
            box.translation_y = y;
            complete();
        }
        if (box.translation_x !== previousX) this._updateIconDecorations(record.actor, "x");
        if (box.translation_y !== previousY) this._updateIconDecorations(record.actor, "y");
    }

    /** One timer tells when all the icons of a return are back; no return takes longer. */
    private _releaseIconsAfterReturn(release: () => void): void {
        this._iconReleases.push(release);
        if (this._iconReleaseId) Mainloop.source_remove(this._iconReleaseId);
        this._iconReleaseId = Mainloop.timeout_add(250, () => {
            this._iconReleaseId = 0;
            for (const done of this._iconReleases.splice(0)) done();
            return false;
        });
    }

    private _updateIconDecorations(actor: Gjs.Actor, axis: "x" | "y"): void {
        const record = this._windowIndicators.get(actor);
        if (!record) return;
        const prefs = record.prefs;
        const background = this._itemBackgrounds.get(actor);
        if (background && prefs.appIconHoverAnimationEnabled && prefs.appIconHoverAnimationBackgroundEnabled)
            this._translateItemBackground(background, true, true);
        if (!record.markers.length) return;
        const edge = prefs.windowIndicatorPosition === "auto" ? record.position : prefs.windowIndicatorPosition;
        if (axis === (edge === "left" || edge === "right" ? "y" : "x"))
            this._allocateWindowMarkers(record, 0, true);
    }

    private _indicatorColor(actor: Gjs.Actor, source: "custom" | "icon", value: unknown): Gjs.Rgb {
        const fallback = parseColor(value, { red: 255, green: 255, blue: 255 });
        return source === "icon" ? this._iconColor(actor) || fallback : fallback;
    }

    private _indicatorRgba(rgb: Gjs.Rgb, opacity: unknown): string {
        return `rgba(${rgb.red}, ${rgb.green}, ${rgb.blue}, ${cssAlpha(Number(opacity))})`;
    }

    private _markerCount(style: AP.PanelProfileValues["windowIndicatorStyle"], windows: number): number {
        if (style === "solid" || style === "metro")
            return 1;
        return Math.max(1, Math.min(4, windows));
    }

    private _ensureMarkers(record: WindowIndicatorRecord, count: number): void {
        while (record.markers.length < count) {
            try {
                const marker = new St.Widget({ reactive: false });
                CinnamonAdapter.setActorHiddenFromPick(marker, true);
                if (!record.actor.add_child)
                    break;
                record.actor.add_child(marker);
                record.markers.push(marker);
            } catch (e) {
                this._options.onError(`could not create window indicator: ${String(e)}`);
                break;
            }
        }
        while (record.markers.length > count) {
            const marker = record.markers.pop();
            try { if (marker) marker.destroy(); } catch (e) { }
        }
        if (record.markerLayouts.length > record.markers.length)
            record.markerLayouts.length = record.markers.length;
    }

    private _itemIconCenter(record: Pick<ItemBackgroundRecord, "actor" | "iconBox">): [number, number] {
        return this._localIconCenter(record.actor, record.iconBox);
    }

    private _localIconCenter(actor: Gjs.Actor, stationaryIconBox?: Gjs.Actor | null): [number, number] {
        const half = (item: Gjs.Actor): [number, number] => {
            const box = item.allocation;
            return box && box.x2 > box.x1 && box.y2 > box.y1 ? [(box.x2 - box.x1) / 2, (box.y2 - box.y1) / 2] : [item.width / 2, item.height / 2];
        };
        // On a hidden panel a replaced icon has no size yet, and its button answers only the
        // size it asks for. The icon's box keeps its last place, and nothing corrects a wrong one later.
        let icon = this._windowIcon(actor) || this._windowIconBox(actor);
        let [x, y] = icon ? half(icon) : [0, 0];
        if (icon && (x <= 0 || y <= 0) && (icon = this._windowIconBox(actor)))
            [x, y] = half(icon);
        if (!icon || x <= 0 || y <= 0)
            return half(actor);
        let current: Gjs.Actor | null = icon;
        while (current && current !== actor) {
            const box = current.allocation;
            const valid = box && box.x2 > box.x1 && box.y2 > box.y1;
            x += (valid ? box.x1 : current.x) + (current !== stationaryIconBox ? current.translation_x || 0 : 0);
            y += (valid ? box.y1 : current.y) + (current !== stationaryIconBox ? current.translation_y || 0 : 0);
            current = current.get_parent?.() || null;
        }
        return current ? [x, y] : [actor.width / 2, actor.height / 2];
    }

    private _panelLocalFrame(panelActor: Gjs.Actor, target: Gjs.Actor): AP.RectVector | null {
        if (!this._actorAlive(panelActor) || !this._actorAlive(target)) return null;
        let x = 0, y = 0;
        let current: Gjs.Actor | null = target;
        // Relative native coordinates do not jitter when the whole panel animates.
        while (current && current !== panelActor) {
            const box = current.allocation;
            const valid = box && box.x2 > box.x1 && box.y2 > box.y1;
            x += (valid ? box.x1 : current.x) + (current.translation_x || 0);
            y += (valid ? box.y1 : current.y) + (current.translation_y || 0);
            current = current.get_parent?.() || null;
        }
        if (!current) return null;
        const box = panelActor.allocation;
        const width = box && box.x2 > box.x1 ? box.x2 - box.x1 : panelActor.width;
        const height = box && box.y2 > box.y1 ? box.y2 - box.y1 : CinnamonAdapter.getActorHeight(panelActor);
        return [x ? -x : 0, y ? -y : 0, width, height];
    }

    private _clipItemBackground(record: ItemBackgroundRecord, translatedFrame?: AP.RectVector): void {
        const panel = this._backgroundPanels.get(record.panelId);
        const background = record.background;
        if (!panel || !background || record.panelId === this._unfinishedPanelId) return;
        const frame = translatedFrame ?? this._panelLocalFrame(panel.actor, background);
        if (!frame) return;
        if (!record.clip || record.clip.radius !== panel.radius || frame.some((v, i) => Math.abs(v - record.clip!.frame[i]) > 1e-6)) {
            const rect = itemBackgroundRect(record.canvas.width, record.canvas.height, record.radius * (Number(global.ui_scale) || 1), undefined, undefined, record.side || undefined);
            const [x, y, width, height] = frame;
            const radius = Math.max(0, Math.min(panel.radius, width / 2, height / 2));
            const unrestricted = [rect.x, rect.x + rect.width].every(px => [rect.y, rect.y + rect.height].every(py =>
                px >= x + 1 && px <= x + width - 1 && py >= y + 1 && py <= y + height - 1 &&
                Math.hypot(px - Math.max(x + radius, Math.min(px, x + width - radius)),
                    py - Math.max(y + radius, Math.min(py, y + height - radius))) <= Math.max(0, radius - 1)));
            // A contained shape keeps the same pixels while only the compositor translation changes.
            const repaint = !record.clip?.unrestricted || !unrestricted;
            background.set_clip?.(...frame);
            record.clip = { frame, radius: panel.radius, unrestricted };
            if (repaint) record.canvas.invalidate();
        }
    }

    private _followItemBackground(record: ItemBackgroundRecord): void {
        if (this._itemBackgrounds.get(record.actor) !== record || !this._windowItemAlive(record.actor)) return;
        if (record.background) {
            this._followIconSize(record);
            const [cx, cy] = this._itemIconCenter(record);
            const width = record.canvas.width, height = record.canvas.height;
            const side = Math.min(width, height, record.side || Math.min(width, height));
            const progress = side > 0 ? Math.min(1, 2 * record.radius * (Number(global.ui_scale) || 1) / side) : 0;
            const prefs = this._windowIndicators.get(record.actor)?.prefs;
            const offsetX = (cx - width / 2) * progress, offsetY = (cy - height / 2) * progress;
            if (record.line && (record.offsetX !== offsetX || record.offsetY !== offsetY)) record.canvas.invalidate();
            record.offsetX = offsetX;
            record.offsetY = offsetY;
            this._translateItemBackground(record, !!(prefs?.appIconHoverAnimationEnabled && prefs.appIconHoverAnimationBackgroundEnabled));
        }
    }

    /** An icon replaced on a hidden panel gets its size on the way back, when nothing around it changes. */
    private _followIconSize(record: ItemBackgroundRecord): void {
        const icon = this._windowIcon(record.actor), box = icon?.allocation;
        const unsized = icon && !(box && box.x2 > box.x1 && box.y2 > box.y1) ? icon : null;
        const previous = record.unsizedIcon;
        if ((previous?.obj ?? null) === unsized) return;
        if (previous) {
            record.signals = record.signals.filter(signal => signal !== previous);
            try { if (this._actorAlive(previous.obj as Gjs.Actor)) previous.obj.disconnect(previous.id); } catch (e) { }
        }
        record.unsizedIcon = unsized && {
            obj: unsized, id: unsized.connect(CinnamonAdapter.actorAllocationSignal, () => this._followItemBackground(record))
        };
        if (record.unsizedIcon) record.signals.push(record.unsizedIcon);
    }

    private _translateItemBackground(record: ItemBackgroundRecord, followIcon: boolean, translationOnly = false): void {
        const background = record.background;
        if (!background) return;
        const x = record.offsetX + (followIcon ? record.iconBox?.translation_x || 0 : 0);
        const y = record.offsetY + (followIcon ? record.iconBox?.translation_y || 0 : 0);
        const dx = x - background.translation_x, dy = y - background.translation_y;
        if (translationOnly && !dx && !dy) return;
        const frame = translationOnly ? record.clip?.frame : undefined;
        if (dx) background.translation_x = x;
        if (dy) background.translation_y = y;
        // Icon translations change the clip origin without walking the actor tree.
        this._clipItemBackground(record, frame && [frame[0] - dx, frame[1] - dy, frame[2], frame[3]]);
    }

    private _bindItemBackgroundIcon(record: ItemBackgroundRecord, box: Gjs.Actor | null): void {
        if (record.iconBox === box)
            return;
        if (record.iconBox && this._actorAlive(record.iconBox))
            for (const signal of record.signals.filter(signal => signal.obj === record.iconBox))
                signal.obj.disconnect(signal.id);
        record.signals = record.signals.filter(signal => signal.obj !== record.iconBox);
        record.iconBox = box;
        if (box) {
            const follow = () => {
                if (this._itemBackgrounds.get(record.actor) !== record || record.iconBox !== box) return;
                if (!this._waitForLayout(record.panelId)) this._followItemBackground(record);
                const indicators = this._windowIndicators.get(record.actor);
                if (indicators) this._allocateWindowMarkers(indicators, 0);
            };
            record.signals.push({ obj: box, id: box.connect(CinnamonAdapter.actorAllocationSignal, follow) });
            for (const axis of ["x", "y"] as const)
                record.signals.push({ obj: box, id: box.connect(`notify::translation-${axis}`, () => {
                    if (this._itemBackgrounds.get(record.actor) === record && record.iconBox === box)
                        this._updateIconDecorations(record.actor, axis);
                }) });
            record.signals.push({ obj: box, id: box.connect("destroy", () => {
                if (this._itemBackgrounds.get(record.actor) === record && record.iconBox === box && this._windowItemAlive(record.actor))
                    this._bindItemBackgroundIcon(record, null);
            }) });
        }
        if (box) this._followItemBackground(record);
        else if (record.background) {
            record.background.translation_x = 0;
            record.background.translation_y = 0;
        }
    }

    private _removeItemBackground(actor: Gjs.Actor, destroyed = false): void {
        const record = this._itemBackgrounds.get(actor);
        if (!record)
            return;
        destroyed ||= this._windowItemClosing(actor);
        this._itemBackgrounds.delete(actor);
        record.canvas.disconnect(record.draw);
        for (const signal of record.signals) {
            try { if (this._actorAlive(signal.obj as Gjs.Actor)) signal.obj.disconnect(signal.id); } catch (e) { }
        }
        // The native destroy traversal owns children when their parent is closing.
        if (!destroyed && record.background && this._actorAlive(record.background))
            record.background.destroy();
        if (!destroyed && this._actorAlive(actor) && actor.get_content?.() === null)
            actor.set_content?.(record.content ?? null);
    }

    private _restoreItemBackgrounds(panelId: string): void {
        for (const [actor, record] of this._itemBackgrounds) {
            if (record.panelId === panelId)
                this._removeItemBackground(actor);
        }
    }

    private _readItemNativeColor(record: ItemBackgroundRecord, force = false): boolean {
        if (record.nativeStyle === undefined || !this._windowItemAlive(record.actor))
            return false;
        const nativeState = JSON.stringify([record.nativeStyle, this._actorClass(record.actor), !!record.actor.hover,
            this._hasPseudo(record.actor, "hover"), this._hasPseudo(record.actor, "focus"), this._hasPseudo(record.actor, "active")]);
        if (!force && record.nativeState === nativeState)
            return false;
        const nativeStyle = record.nativeStyle?.trim() ? record.nativeStyle : NO_INLINE_STYLE;
        const previousColor = record.color, previousOpacity = record.opacity;
        try {
            const node = (record.actor as Gjs.StActor).get_theme_node();
            const stage = record.actor.get_stage?.();
            const important = !!(record.actor as Gjs.StActor).get_important?.();
            // St gives one node to all buttons with the same classes and state, and a new one after a theme change.
            let readings = this._nativeColors.get(node);
            if (!readings) this._nativeColors.set(node, readings = new Map());
            const key = `${important}:${nativeStyle}`;
            let reading = readings.get(key);
            if (!reading) {
                // Probe the native CSS without restyling the live applet's child tree.
                const native = stage && St.ThemeNode ? St.ThemeNode.new(St.ThemeContext.get_for_stage(stage),
                    node.get_parent(), node.get_theme(), node.get_element_type(), node.get_element_id(),
                    node.get_element_classes().join(" "), node.get_pseudo_classes().join(" "), nativeStyle,
                    important) : node;
                const color = native.get_background_color();
                readings.set(key, reading = { color: { red: color.red, green: color.green, blue: color.blue }, opacity: color.alpha / 255 * 100 });
            }
            record.color = reading.color;
            record.opacity = reading.opacity;
            record.nativeState = nativeState;
        } catch (e) { return false; }
        return previousColor.red !== record.color.red || previousColor.green !== record.color.green ||
            previousColor.blue !== record.color.blue || previousOpacity !== record.opacity;
    }

    private _paintItemBackground(panelId: string, actor: Gjs.Actor, radius: number, color: Gjs.Rgb, opacity: number, nativeStyle?: string | null, animate = false): boolean {
        if ((radius <= 0 && !animate) || !actor.set_content || !actor.insert_child_at_index || !Clutter.Canvas) {
            this._removeItemBackground(actor);
            return false;
        }
        let record = this._itemBackgrounds.get(actor);
        if (record && (!record.background || record.panelId !== panelId)) {
            this._removeItemBackground(actor);
            record = undefined;
        }
        const side = this._backgroundPanels.get(panelId)?.side || 0;
        let created = false;
        if (!record) {
            created = true;
            const canvas = new Clutter.Canvas();
            const background = new St.Widget({ name: "adaptive-panel-application-background", reactive: false });
            CinnamonAdapter.setActorHiddenFromPick(background, true);
            background.set_position(0, 0);
            record = { panelId, actor, content: actor.get_content?.(), canvas, background, signals: [], draw: 0,
                radius, color, opacity, nativeStyle, nativeState: null, iconBox: null, clip: null, side,
                buttonSide: this._applicationBackgroundSide([actor]), offsetX: 0, offsetY: 0, line: null };
            const drawing = record;
            record.draw = canvas.connect("draw", (_canvas: unknown, context: unknown) => {
                if (this._itemBackgrounds.get(actor) !== drawing || drawing.background !== background) return false;
                drawing.unpainted = drawing.panelId === this._unfinishedPanelId || !this._windowItemAlive(actor);
                if (drawing.unpainted) return false;
                const cr = context as Gjs.CairoContext;
                cr.setOperator(imports.cairo.Operator.CLEAR);
                cr.paint();
                cr.setOperator(imports.cairo.Operator.OVER);
                const path = (x: number, y: number, width: number, height: number, radius: number) => {
                    const r = Math.max(0, Math.min(radius, width / 2, height / 2));
                    cr.newPath();
                    if (r <= 0) cr.rectangle(x, y, width, height);
                    else {
                        cr.arc(x + width - r, y + r, r, -Math.PI / 2, 0);
                        cr.arc(x + width - r, y + height - r, r, 0, Math.PI / 2);
                        cr.arc(x + r, y + height - r, r, Math.PI / 2, Math.PI);
                        cr.arc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
                    }
                    cr.closePath();
                };
                // Clip in Cairo so nested offscreen effects cannot alter hover colours.
                if (drawing.clip) {
                    path(...drawing.clip.frame, drawing.clip.radius);
                    cr.clip();
                }
                if (drawing.line) {
                    const [left, top, right, bottom] = drawing.line, far = 2 * (canvas.width + canvas.height);
                    const x1 = left ? left - drawing.offsetX : -far, y1 = top ? top - drawing.offsetY : -far;
                    const x2 = right ? canvas.width - right - drawing.offsetX : far;
                    const y2 = bottom ? canvas.height - bottom - drawing.offsetY : far;
                    path(x1, y1, x2 - x1, y2 - y1, 0);
                    cr.clip();
                }
                const rect = itemBackgroundRect(canvas.width, canvas.height, drawing.radius * (Number(global.ui_scale) || 1), undefined, undefined, drawing.side || undefined);
                path(rect.x, rect.y, rect.width, rect.height, rect.radius);
                cr.setSourceRGBA(drawing.color.red / 255, drawing.color.green / 255, drawing.color.blue / 255, clampPercent(drawing.opacity, 0) / 100);
                cr.fill();
                return true;
            });
            const update = () => {
                if (this._itemBackgrounds.get(actor) !== drawing || drawing.background !== background || !this._windowItemAlive(actor)) return;
                if (this._waitForLayout(drawing.panelId)) return;
                const buttonSide = this._applicationBackgroundSide([actor]);
                if (drawing.buttonSide !== buttonSide) {
                    drawing.buttonSide = buttonSide;
                    this._refreshApplicationBackgroundSide(drawing.panelId);
                }
                this._sizeItemBackground(drawing);
                this._followItemBackground(drawing);
            };
            record.signals.push({ obj: background, id: background.connect(CinnamonAdapter.actorAllocationSignal, update) });
            record.signals.push({ obj: actor, id: actor.connect(CinnamonAdapter.actorAllocationSignal, update) });
            record.signals.push({ obj: actor, id: actor.connect("notify::hover", () => {
                if (this._itemBackgrounds.get(actor) !== drawing) return;
                if (this._readItemNativeColor(drawing, true)) canvas.invalidate();
            }) });
            record.signals.push({ obj: actor, id: actor.connect("destroy", () => {
                if (this._itemBackgrounds.get(actor) === drawing) this._removeItemBackground(actor, true);
            }) });
            record.signals.push({ obj: background, id: background.connect("destroy", () => {
                drawing.background = null;
                drawing.clip = null;
                drawing.signals = drawing.signals.filter(signal => signal.obj !== background);
            }) });
            const panel = this._backgroundPanels.get(panelId);
            if (panel) {
                record.signals.push({ obj: panel.actor, id: connectSizeChanged(panel.actor, () => {
                    if (this._itemBackgrounds.get(actor) === drawing && !this._waitForLayout(panelId)) this._clipItemBackground(drawing);
                }) });
            }
            background.set_content!(canvas);
            actor.set_content(null);
            this._itemBackgrounds.set(actor, record);
            actor.insert_child_at_index(background, 0);
            update();
        }
        let changed = !created && (record.side !== side || record.radius !== radius);
        if (changed) record.clip = null;
        record.panelId = panelId;
        record.side = side;
        record.radius = radius;
        if (nativeStyle === undefined) {
            changed ||= !created && (record.color.red !== color.red || record.color.green !== color.green || record.color.blue !== color.blue || record.opacity !== opacity);
            record.color = color;
            record.opacity = opacity;
        }
        if (record.nativeStyle !== nativeStyle) record.nativeState = null;
        record.nativeStyle = nativeStyle;
        this._bindItemBackgroundIcon(record, this._windowIconBox(actor));
        if (!created) this._followItemBackground(record);
        const nativeColorChanged = this._readItemNativeColor(record);
        if (changed || nativeColorChanged) record.canvas.invalidate();
        return true;
    }

    /**
     * Themes mark an open application with a border on one side of its button.
     * Reserves its place in the painted background and tells whether there is one:
     * such a button must stay square, or the line bends with its corners.
     */
    private _reserveThemeLine(record: WindowIndicatorRecord): boolean {
        const drawing = this._itemBackgrounds.get(record.actor);
        if (!drawing) return false;
        let found = false, line: AP.RectVector | null = null;
        if (!record.prefs.windowIndicatorsEnabled && record.actor.get_stage?.() !== null) {
            try {
                const node = (record.actor as Gjs.StActor).get_theme_node();
                const sides = [St.Side.LEFT, St.Side.TOP, St.Side.RIGHT, St.Side.BOTTOM];
                const [left, top, right, bottom] = sides.map(side => node.get_border_width(side));
                const bordered = sides.filter(side => node.get_border_width(side) > 0);
                found = bordered.length === 1;
                if (found && node.get_border_color(bordered[0]).alpha > 0) line = [left, top, right, bottom];
            } catch (e) { }
        }
        if (String(drawing.line) !== String(line)) {
            drawing.line = line;
            drawing.canvas.invalidate();
        }
        return found;
    }

    // St restyles a button and everything in it for any change of this text, so the
    // same look must always give the same text, with or without the pointer.
    private _windowItemStyle(record: WindowIndicatorRecord, background: string | null, square: boolean): string {
        const { windowIndicatorsEnabled: indicators, windowIndicatorBackgroundRadius: radius } = record.prefs;
        const extras: string[] = [];
        if (indicators) extras.push("border-color: transparent; border-image: none; box-shadow: none; background-image: none;");
        if ((radius > 0 && !square) || (indicators && background)) extras.push(backgroundRadius(radius));
        if (background) extras.push(`background-color: ${background};`);
        return this._appendInlineStyle(record.originalStyle, extras.join("\n"));
    }

    private _styleWindowItem(record: WindowIndicatorRecord, rgb: Gjs.Rgb, backgroundOpacity: unknown): void {
        if (!record.actor.set_style)
            return;
        let current: string | null = null;
        try { current = record.actor.get_style ? record.actor.get_style() : null; } catch (e) { }
        if (record.appliedStyle !== null && current !== record.appliedStyle)
            record.originalStyle = current === null ? null : current.replace(record.appliedStyle, () => record.originalStyle || "");
        const customHover = record.hovered && record.prefs.appIconHoverHighlightEnabled;
        const color = customHover && record.prefs.appIconHoverColorSource === "custom" ? parseColor(record.prefs.appIconHoverColor) : rgb;
        const highlight = cssAlpha(customHover ? record.prefs.appIconHoverOpacity : clampPercent(backgroundOpacity, 0) + (record.hovered ? 14 : 0));
        const painted = this._paintItemBackground(record.panelId, record.actor, record.prefs.windowIndicatorBackgroundRadius, color, Number(highlight) * 100, undefined, record.prefs.appIconHoverAnimationEnabled);
        const background = painted ? "transparent" : `rgba(${color.red}, ${color.green}, ${color.blue}, ${highlight})`;
        const wanted = this._windowItemStyle(record, background, painted && this._reserveThemeLine(record));
        if (current !== wanted) {
            try { record.actor.set_style(wanted); } catch (e) { }
        }
        record.appliedStyle = wanted;
    }

    private _restoreWindowItemStyle(record: WindowIndicatorRecord): void {
        if (!this._actorAlive(record.actor) || !record.actor.set_style || record.appliedStyle === null)
            return;
        try {
            const current = record.actor.get_style ? record.actor.get_style() : null;
            if (current === record.appliedStyle)
                record.actor.set_style(record.originalStyle);
            else {
                record.originalStyle = current === null ? null : current.replace(record.appliedStyle, () => record.originalStyle || "");
                record.actor.set_style(record.originalStyle);
            }
        } catch (e) { }
        record.appliedStyle = null;
    }

    private _styleNativeWindowRadius(record: WindowIndicatorRecord): void {
        const suppressNativeBorder = record.prefs.windowIndicatorsEnabled;
        const activeOrFocused = suppressNativeBorder && (this._hasPseudo(record.actor, "active") || this._hasPseudo(record.actor, "focus"));
        if (record.prefs.windowIndicatorBackgroundRadius <= 0 && !record.prefs.appIconHoverAnimationEnabled && !activeOrFocused) {
            this._restoreWindowItemStyle(record);
            this._removeItemBackground(record.actor);
            return;
        }
        const current = this.readActorStyle(record.actor);
        if (record.appliedStyle !== null && current !== record.appliedStyle)
            record.originalStyle = current === null ? null : current.replace(record.appliedStyle, () => record.originalStyle || "");
        const painted = this._paintItemBackground(record.panelId, record.actor, record.prefs.windowIndicatorBackgroundRadius,
            { red: 0, green: 0, blue: 0 }, 0, record.originalStyle, record.prefs.appIconHoverAnimationEnabled);
        const wanted = this._windowItemStyle(record, painted ? "transparent" : null, painted && this._reserveThemeLine(record));
        if (current !== wanted) record.actor.set_style?.(wanted);
        record.appliedStyle = wanted;
    }

    private _layoutWindowIndicator(record: WindowIndicatorRecord, change?: "focus" | "hover"): void {
        if (record.updating || this._windowIndicators.get(record.actor) !== record || !this._windowItemAlive(record.actor))
            return;
        record.updating = true;
        try {
            const prefs = record.prefs;
            const allocated = record.actor.allocation;
            const width = allocated && allocated.x2 > allocated.x1 ? allocated.x2 - allocated.x1 : Number(record.actor.width) || 1;
            const height = allocated && allocated.y2 > allocated.y1 ? allocated.y2 - allocated.y1 : Number(record.actor.height) || 1;
            const windows = prefs.windowIndicatorsEnabled ? this._windowCount(record.actor) : 0;
            const focused = this._hasPseudo(record.actor, "focus");
            const active = this._hasPseudo(record.actor, "active");
            const previous = record.lastLayout;
            const sameGeometry = previous && previous.windows === windows && previous.focused === focused &&
                previous.active === active && previous.width === width && previous.height === height;
            if (change === "focus" && sameGeometry)
                return;
            if (!sameGeometry) record.lastLayout = { windows, focused, active, width, height };
            if (windows <= 0) {
                this._ensureMarkers(record, 0);
                if (record.hovered && prefs.appIconHoverHighlightEnabled)
                    this._styleWindowItem(record, this._indicatorColor(record.actor, prefs.appIconHoverColorSource === "indicator" ? "icon" : "custom", prefs.appIconHoverColor), 0);
                else
                    this._styleNativeWindowRadius(record);
                return;
            }
            const style = focused ? prefs.windowIndicatorStyle : prefs.windowIndicatorOpenStyle;
            const source = focused ? prefs.windowIndicatorFocusedColorSource : prefs.windowIndicatorOpenColorSource;
            const color = focused ? prefs.windowIndicatorFocusedColor : prefs.windowIndicatorOpenColor;
            const opacity = focused ? prefs.windowIndicatorFocusedOpacity : prefs.windowIndicatorOpenOpacity;
            const backgroundOpacity = focused ? prefs.windowIndicatorFocusedBackgroundOpacity : prefs.windowIndicatorOpenBackgroundOpacity;
            const rgb = this._indicatorColor(record.actor, source, color);
            this._styleWindowItem(record, rgb, backgroundOpacity);
            if (change === "hover" && sameGeometry)
                return;
            const position = prefs.windowIndicatorPosition === "auto" ? record.position : prefs.windowIndicatorPosition;
            const vertical = position === "left" || position === "right";
            const available = Math.max(1, Math.floor(vertical ? height : width));
            const count = Math.min(this._markerCount(style, windows), available);
            this._ensureMarkers(record, count);
            if (!record.markers.length)
                return;
            const scale = Number(global.ui_scale) || 1;
            const cross = Math.max(1, Math.min(Math.round(clamp(prefs.windowIndicatorSize, 4, 1, 12) * scale), Math.floor(available / count), Math.floor(vertical ? width : height) || 1));
            const maxSpan = Math.max(cross, Math.round(available * clampPercent(prefs.windowIndicatorLength, 70) / 100));
            let span = maxSpan;
            if (style === "metro" && !focused)
                span = Math.max(cross * 2, Math.round(maxSpan * 0.55));
            let gap = Math.max(0, Math.min(Math.max(1, Math.round(cross / 2)), Math.floor((available - count * cross) / Math.max(1, count - 1))));
            let lengths;
            if (style === "solid" || style === "metro") {
                lengths = [span];
                gap = 0;
            }
            else if (style === "dots" || style === "squares") {
                lengths = Array(count).fill(cross);
            }
            else if (style === "dashes") {
                lengths = Array(count).fill(Math.max(cross * 2, Math.min(Math.floor((span - gap * (count - 1)) / count), cross * 3)));
            }
            else if (style === "ciliora") {
                if (count === 1) {
                    lengths = [span];
                    gap = 0;
                } else {
                    const dotsTotal = (count - 1) * (cross + gap);
                    lengths = Array(count).fill(cross);
                    lengths[0] = Math.max(cross * 2, span - dotsTotal);
                }
            }
            else {
                const length = Math.max(cross, Math.floor((span - gap * (count - 1)) / count));
                lengths = Array(count).fill(length);
            }
            let total = lengths.reduce((sum, value) => sum + value, 0) + gap * Math.max(0, lengths.length - 1);
            if (total > available) {
                if (style === "ciliora" && lengths.length > 1) {
                    const dotsTotal = (lengths.length - 1) * (cross + gap);
                    lengths[0] = Math.max(cross, available - dotsTotal);
                } else {
                    const perMarker = Math.max(1, Math.floor((available - gap * (lengths.length - 1)) / lengths.length));
                    lengths = lengths.map(length => Math.min(length, perMarker));
                }
                total = lengths.reduce((sum, value) => sum + value, 0) + gap * Math.max(0, lengths.length - 1);
            }
            record.markerStyle = style;
            const center = this._localIconCenter(record.actor)[vertical ? 1 : 0];
            let cursor = Math.max(0, Math.min(available - total, Math.round(center - total / 2)));
            const rgba = this._indicatorRgba(rgb, opacity);
            const round = style === "squares" || style === "segmented" || style === "metro" ? 0 : Math.ceil(cross / 2);
            for (let index = 0; index < record.markers.length; index++) {
                const marker = record.markers[index];
                const length = lengths[index];
                const markerWidth = Math.max(1, vertical ? cross : length);
                const markerHeight = Math.max(1, vertical ? length : cross);
                const offset = Math.min(prefs.windowIndicatorOffset * scale, Math.max(0, (vertical ? width : height) - cross));
                const x = vertical ? (position === "left" ? offset : Math.max(0, width - cross - offset)) : cursor;
                const y = vertical ? cursor : (position === "top" ? offset : Math.max(0, height - cross - offset));
                record.markerLayouts[index] = { x: Math.round(x), y: Math.round(y), width: markerWidth, height: markerHeight };
                marker.set_size(markerWidth, markerHeight);
                marker.set_position(Math.round(x), Math.round(y));
                const css = `background-color: ${rgba}; border-radius: ${round}px;`;
                if (marker.set_style && this.readActorStyle(marker) !== css)
                    marker.set_style(css);
                cursor += length + gap;
            }
        }
        finally {
            record.updating = false;
        }
    }

    private _allocateWindowIndicator(record: WindowIndicatorRecord, flags: number): void {
        if (this._windowIndicators.get(record.actor) !== record || !this._windowItemAlive(record.actor)) return;
        const allocated = record.actor.allocation;
        const background = this._itemBackgrounds.get(record.actor)?.background;
        if (background?.allocate && Clutter.ActorBox) {
            const box = new Clutter.ActorBox();
            box.x1 = 0;
            box.y1 = 0;
            // Requested actor size can still include theme margins during allocation.
            box.x2 = allocated ? allocated.x2 - allocated.x1 : record.actor.width;
            box.y2 = allocated ? allocated.y2 - allocated.y1 : record.actor.height;
            CinnamonAdapter.allocateActor(background, box, flags);
        }
        this._allocateWindowMarkers(record, flags);
    }

    private _allocateWindowMarkers(record: WindowIndicatorRecord, flags: number, translationOnly = false): void {
        if (!this._windowItemAlive(record.actor) || !record.markers.length || record.markerLayouts.length !== record.markers.length) return;
        // Use native local allocations; transformed positions can re-enter stage layout.
        const allocated = record.actor.allocation;
        const width = allocated ? allocated.x2 - allocated.x1 : record.actor.width;
        const height = allocated ? allocated.y2 - allocated.y1 : record.actor.height;
        const position = record.prefs.windowIndicatorPosition === "auto" ? record.position : record.prefs.windowIndicatorPosition;
        const vertical = position === "left" || position === "right";
        const iconBox = this._windowIconBox(record.actor);
        // Every frame of an icon in motion only shifts the centre measured at rest.
        if (!translationOnly || !record.iconCenter) record.iconCenter = this._localIconCenter(record.actor, iconBox);
        const center = record.iconCenter[vertical ? 1 : 0] + ((vertical ? iconBox?.translation_y : iconBox?.translation_x) || 0);
        const layouts = record.markerLayouts;
        let start = Infinity, end = -Infinity;
        for (const marker of layouts) {
            const pos = vertical ? marker.y : marker.x;
            const extent = pos + (vertical ? marker.height : marker.width);
            if (pos < start) start = pos;
            if (extent > end) end = extent;
        }
        const available = vertical ? height : width;
        const span = end - start;
        const room = Math.max(0, 2 * Math.min(center, available - center));
        const style = record.markerStyle;
        const barLen = vertical ? layouts[0].height : layouts[0].width;
        const dotCross = vertical ? layouts[layouts.length - 1].width : layouts[layouts.length - 1].height;
        const dotsAndGaps = span - barLen;
        const cilioraBarShrink = style === "ciliora" && layouts.length > 1 && span > room && room >= dotCross + dotsAndGaps;
        const scale = cilioraBarShrink || span <= room || span <= 0 ? 1 : room / span;
        const targetSpan = cilioraBarShrink ? room : span * scale;
        const origin = Math.max(0, Math.min(available - targetSpan, center - targetSpan / 2));
        const barDelta = cilioraBarShrink ? room - dotsAndGaps - barLen : 0;
        const offset = record.prefs.windowIndicatorOffset * (Number(global.ui_scale) || 1);
        const keepSquare = style === "dots" || style === "squares";
        // Native allocation must not restyle applets or mutate their child list.
        for (let index = 0; index < record.markers.length; index++) {
            const marker = record.markers[index];
            const layout = layouts[index];
            if (!marker.allocate || !Clutter.ActorBox)
                continue;
            const box = new Clutter.ActorBox();
            const layoutLen = vertical ? layout.height : layout.width;
            const layoutCross = vertical ? layout.width : layout.height;
            const posOffset = ((vertical ? layout.y : layout.x) - start) * scale + (index > 0 ? barDelta : 0);
            const cursor = origin + posOffset;
            const markerLen = index === 0 && cilioraBarShrink ? layoutLen + barDelta : layoutLen * scale;
            const square = keepSquare || (style === "ciliora" && index > 0);
            const markerCross = square && !cilioraBarShrink && scale < 1 ? Math.min(layoutCross, markerLen) : layoutCross;
            const crossShift = (layoutCross - markerCross) / 2;
            const crossBase = vertical
                ? Math.max(0, position === "left" ? Math.min(offset, width - layout.width) : width - layout.width - offset) + crossShift
                : Math.max(0, position === "top" ? Math.min(offset, height - layout.height) : height - layout.height - offset) + crossShift;
            box.x1 = vertical ? crossBase : cursor;
            box.y1 = vertical ? cursor : crossBase;
            box.x2 = Math.min(width, box.x1 + (vertical ? markerCross : markerLen));
            box.y2 = Math.min(height, box.y1 + (vertical ? markerLen : markerCross));
            CinnamonAdapter.allocateActor(marker, box, flags);
        }
    }

    private _createWindowIndicatorRecord(actor: Gjs.Actor, panelId: string, prefs: AP.PanelProfileValues, position: AP.PanelPosition, edgeBaseline?: string | null): WindowIndicatorRecord {
        let originalStyle: string | null = edgeBaseline ?? null;
        if (edgeBaseline === undefined) {
            try { originalStyle = actor.get_style ? actor.get_style() : null; } catch (e) { }
        }
        const record: WindowIndicatorRecord = {
            panelId, actor, markers: [], markerLayouts: [], originalStyle, appliedStyle: null,
            allocationSignal: 0, destroySignal: 0, enterSignal: 0, leaveSignal: 0, hoverSignal: 0, styleSignal: 0, styleChangedSignal: 0, styleSourceId: 0,
            prefs, position, updating: false, hovered: false, sawNativeHover: false
        };
        try {
            record.allocationSignal = actor.connect("allocate", (_actor: unknown, _box: unknown, flags: unknown) =>
                this._allocateWindowIndicator(record, Number(flags) || 0));
        } catch (e) {
            try {
                record.allocationSignal = actor.connect(CinnamonAdapter.actorAllocationSignal, () =>
                    this._allocateWindowIndicator(record, 0));
            } catch (ignored) { }
        }
        try {
            record.enterSignal = actor.connect("enter-event", () => {
                if (this._windowIndicators.get(actor) !== record || !this._windowItemAlive(actor)) return false;
                if (actor.hover === true)
                    record.sawNativeHover = true;
                if (record.hovered) return false;
                record.hovered = true;
                this._layoutWindowIndicator(record, "hover");
                this._animateWindowIcons(record, true);
                return false;
            });
            record.leaveSignal = actor.connect("leave-event", (_actor: unknown, event: unknown) => {
                if (this._windowIndicators.get(actor) !== record || !this._windowItemAlive(actor)) return false;
                record.sawNativeHover = false;
                if (!record.hovered) return false;
                record.hovered = false;
                this._layoutWindowIndicator(record, "hover");
                this._returnWindowIcons(record, event as { get_related?(): Gjs.Actor | null } | undefined);
                return false;
            });
            record.hoverSignal = actor.connect("notify::hover", () => {
                if (this._windowIndicators.get(actor) !== record || !this._windowItemAlive(actor)) return;
                if (actor.hover === true) {
                    record.sawNativeHover = true;
                    if (record.hovered) return;
                    record.hovered = true;
                } else if (record.sawNativeHover && actor.hover === false) {
                    record.sawNativeHover = false;
                    if (!record.hovered) return;
                    record.hovered = false;
                } else {
                    return;
                }
                this._layoutWindowIndicator(record, "hover");
                this._animateWindowIcons(record, record.hovered);
            });
        } catch (e) { }
        const scheduleLayoutRepair = () => {
            if (record.styleSourceId) return;
            // Native icon/spacing or pseudo-class updates must finish their traversal first.
            record.styleSourceId = Mainloop.timeout_add(16, () => {
                record.styleSourceId = 0;
                try { this._layoutWindowIndicator(record); }
                catch (e) { this._options.onError(`window indicator style repair failed: ${String(e)}`); }
                return false;
            });
        };
        try {
            record.styleSignal = actor.connect("notify::style", () => {
                if (record.updating || record.styleSourceId || this._windowIndicators.get(actor) !== record ||
                    !this._windowItemAlive(actor) || record.appliedStyle === null || this.readActorStyle(actor) === record.appliedStyle) return;
                scheduleLayoutRepair();
            });
        } catch (e) { }
        try {
            record.styleChangedSignal = actor.connect("style-changed", () => {
                if (record.updating || record.styleSourceId || this._windowIndicators.get(actor) !== record ||
                    !this._windowItemAlive(actor)) return;
                const windows = record.prefs.windowIndicatorsEnabled ? this._windowCount(actor) : 0;
                const focused = this._hasPseudo(actor, "focus");
                const active = this._hasPseudo(actor, "active");
                const previous = record.lastLayout;
                if (previous && previous.windows === windows && previous.focused === focused && previous.active === active)
                    return;
                scheduleLayoutRepair();
            });
        } catch (e) { }
        try {
            record.destroySignal = actor.connect("destroy", () => {
                if (this._windowIndicators.get(actor) !== record) return;
                if (record.styleSourceId) Mainloop.source_remove(record.styleSourceId);
                record.styleSourceId = 0;
                record.hovered = false;
                record.sawNativeHover = false;
                this._windowIndicators.delete(actor);
                this._animatedIcons.delete(record);
                record.markers = [];
                // Native child destruction must finish before touching surviving icons.
                this._animationResets.add(record.panelId);
                // Pin/unpin rebuilds buttons without necessarily resizing the list.
                this._options.onWindowItemsChanged(record.panelId);
            });
        } catch (e) { }
        this._windowIndicators.set(actor, record);
        return record;
    }

    // The grouped window list keeps the buttons of every workspace and only takes their list off the stage.
    private _windowItemAway(actor: Gjs.Actor): boolean {
        try {
            const list = this._windowItemClosing(actor) ? null : actor.get_parent?.();
            return !!list && this._actorAlive(list) && !!list.get_stage && !list.get_stage();
        } catch (e) { return false; }
    }

    private _setWindowIndicatorAside(record: WindowIndicatorRecord): void {
        if (record.away) return;
        record.away = true;
        if (record.styleSourceId) Mainloop.source_remove(record.styleSourceId);
        record.styleSourceId = 0;
        record.hovered = false;
        record.sawNativeHover = false;
        this._resetWindowIcon(record);
        this._animationResets.add(record.panelId);
    }

    private _resetWindowIcon(record: WindowIndicatorRecord): void {
        if (!record.animatedIconBox) return;
        const box = this._windowIconBox(record.actor);
        try {
            if (box === record.animatedIconBox)
                this._setIconTranslation(record, 0, 0, 0, box);
        } catch (e) { }
    }

    private _restoreWindowIndicator(record: WindowIndicatorRecord): void {
        if (this._windowIndicators.get(record.actor) !== record) return;
        if (record.styleSourceId) Mainloop.source_remove(record.styleSourceId);
        record.styleSourceId = 0;
        const alive = !this._windowItemClosing(record.actor);
        this._removeItemBackground(record.actor, !alive);
        if (this._actorAlive(record.actor)) {
            try { if (record.allocationSignal) record.actor.disconnect(record.allocationSignal); } catch (e) { }
            try { if (record.destroySignal) record.actor.disconnect(record.destroySignal); } catch (e) { }
            try { if (record.enterSignal) record.actor.disconnect(record.enterSignal); } catch (e) { }
            try { if (record.leaveSignal) record.actor.disconnect(record.leaveSignal); } catch (e) { }
            try { if (record.hoverSignal) record.actor.disconnect(record.hoverSignal); } catch (e) { }
            try { if (record.styleSignal) record.actor.disconnect(record.styleSignal); } catch (e) { }
            try { if (record.styleChangedSignal) record.actor.disconnect(record.styleChangedSignal); } catch (e) { }
        }
        record.hovered = false;
        record.sawNativeHover = false;
        if (alive) {
            // Restore this icon once; surviving hover neighbours reconcile after the batch.
            this._resetWindowIcon(record);
            this._animationResets.add(record.panelId);
            for (const marker of record.markers) {
                try { marker.destroy(); } catch (e) { }
            }
            this._restoreWindowItemStyle(record);
        } else {
            this._animationResets.add(record.panelId);
        }
        record.markers = [];
        this._animatedIcons.delete(record);
        record.animatedIconBox = null;
        record.animationTarget = undefined;
        this._windowIndicators.delete(record.actor);
    }

    private _restoreWindowIndicators(panelId: string): void {
        this._cancelIconReturn(panelId);
        for (const record of Array.from(this._windowIndicators.values())) {
            if (record.panelId === panelId)
                this._restoreWindowIndicator(record);
        }
        this._animationResets.delete(panelId);
        if (this._iconReleaseId && !this._windowIndicators.size) {
            Mainloop.source_remove(this._iconReleaseId);
            this._iconReleaseId = 0;
            this._iconReleases = [];
        }
    }

    private _syncWindowIndicators(panel: Gjs.Panel, state: AP.PanelState, prefs: AP.PanelProfileValues, allocationOnly = false): void {
        if (!prefs.windowIndicatorsEnabled && !prefs.appIconHoverAnimationEnabled && !prefs.appIconHoverHighlightEnabled && prefs.windowIndicatorBackgroundRadius <= 0) {
            this._restoreWindowIndicators(state.panelId);
            return;
        }
        const current = new Set<Gjs.Actor>();
        const position = panel.panelPosition === Panel.PanelLoc.top ? "top" :
            panel.panelPosition === Panel.PanelLoc.left ? "left" :
            panel.panelPosition === Panel.PanelLoc.right ? "right" : "bottom";
        // Collect applets before styling: a style/count change can destroy icons or markers.
        if (state.actor && this._actorAlive(state.actor)) this._findWindowItems(state.actor, current);
        const backgroundPanel = this._backgroundPanels.get(state.panelId);
        if (backgroundPanel && !allocationOnly) backgroundPanel.side = this._applicationBackgroundSide(current);
        for (const actor of current) {
            let record = this._windowIndicators.get(actor);
            if (!record)
                record = this._createWindowIndicatorRecord(actor, state.panelId, prefs, position, state.edgeActorStyles.get(actor));
            record.panelId = state.panelId;
            const hoverEffectChanged = record.position !== position || record.prefs.appIconHoverAnimationEnabled !== prefs.appIconHoverAnimationEnabled ||
                record.prefs.appIconHoverAnimationType !== prefs.appIconHoverAnimationType ||
                record.prefs.appIconHoverAnimationTravel !== prefs.appIconHoverAnimationTravel;
            record.prefs = prefs;
            record.position = position;
            // A button that comes back may have missed any change.
            const returned = record.away;
            record.away = false;
            this._layoutWindowIndicator(record, allocationOnly && !returned ? "focus" : undefined);
            if (hoverEffectChanged)
                this._animationResets.add(state.panelId);
        }
        for (const record of Array.from(this._windowIndicators.values())) {
            if (record.panelId !== state.panelId || current.has(record.actor)) continue;
            if (this._windowItemAway(record.actor)) this._setWindowIndicatorAside(record);
            else this._restoreWindowIndicator(record);
        }
        if (allocationOnly) this._refreshApplicationBackgroundSide(state.panelId);
        if (this._animationResets.delete(state.panelId)) {
            const records = Array.from(this._windowIndicators.values()).filter(record => record.panelId === state.panelId && !record.away);
            const hovered = records.find(record => record.hovered);
            const target = hovered || records[0];
            if (target) this._animateWindowIcons(target, !!hovered);
        }
    }
}

var api = { StyleEngine, itemBackgroundRect } satisfies AP.StyleEngineModule;
