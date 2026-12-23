// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Deliberately small structural contracts for Cinnamon/CJS 6.6 and 6.8.
 * Optional methods are version-dependent and are checked by the existing runtime
 * guards. Types cannot establish whether a C-owned actor has been disposed.
 * Sources and limitations are documented in docs/API-REFERENCES.md.
 */
declare namespace Gjs {
    type SignalCallback = (...args: unknown[]) => unknown;
    interface SignalEmitter {
        connect(signal: string, callback: SignalCallback): number;
        disconnect(id: number): void;
        is_finalized?(): boolean;
    }
    interface Rect { x: number; y: number; width: number; height: number; }
    interface ActorBox { x1: number; y1: number; x2: number; y2: number; }
    interface Rgb { red: number; green: number; blue: number; }
    interface Color extends Rgb { alpha: number; }
    interface Pixbuf {
        get_pixels(): Uint8Array;
        get_width(): number;
        get_height(): number;
        get_n_channels(): number;
        get_rowstride(): number;
    }
    interface Metadata { uuid: string; name?: string; version?: string; path?: string; }
    interface DndDelegateLike {
        handleDragOver?: (...args: unknown[]) => unknown;
        acceptDrop?: (...args: unknown[]) => unknown;
    }
    interface DraggableLike { inhibit?: boolean; }
    interface AppletBackrefLike {
        _draggable?: DraggableLike | null;
        instance_id?: number | string;
        _uuid?: string | null;
    }
    interface Actor extends SignalEmitter {
        x: number; y: number; width: number; height: number;
        get_height?(): number;
        set_height?(height: number): void;
        translation_x: number; translation_y: number;
        _delegate?: DndDelegateLike | unknown;
        _applet?: AppletBackrefLike | null;
        opacity: number; visible: boolean; hover?: boolean; scale_x: number; scale_y: number;
        get_style?(): string | null;
        set_style?(style: string | null): void;
        get_style_class_name?(): string | null;
        set_style_class_name?(name: string | null): void;
        has_style_pseudo_class?(name: string): boolean;
        get_child?(): Actor | null;
        get_gicon?(): { to_string?(): string } | null;
        add_child?(actor: Actor): void;
        insert_child_at_index?(actor: Actor, index: number): void;
        allocate?(box: ActorBox, flags?: number): void;
        get_children(): Actor[];
        get_parent?(): Actor | null;
        get_stage?(): Actor | null;
        readonly allocation?: ActorBox;
        get_allocation_box?(): ActorBox;
        get_transformed_position?(): [number, number];
        get_transformed_size?(): [number, number];
        get_pivot_point?(): [number, number];
        set_pivot_point?(x: number, y: number): void;
        get_content?(): unknown;
        set_content?(content: unknown): void;
        get_direction?(): number;
        get_preferred_size?(): [number, number, number, number];
        get_preferred_width?(height: number): [number, number];
        get_preferred_height?(width: number): [number, number];
        get_transition?(property: string): unknown;
        remove_transition?(property: string): void;
        ease?(params: Record<string, unknown>): void;
        set_size(width: number, height: number): void;
        set_position(x: number, y: number): void;
        set_clip?(x: number, y: number, width: number, height: number): void;
        remove_clip(): void;
        queue_relayout?(): void;
        queue_redraw?(): void;
        get_paint_volume?(): { get_origin?(): { x: number; y: number } | null } | null;
        destroy(): void;
        is_destroyed?(): boolean;
        get_effect(name: string): Effect | null;
        add_effect_with_name(name: string, effect: Effect): void;
        remove_effect(effect: Effect): void;
        add_constraint?(constraint: Constraint): void;
        remove_constraint?(constraint: Constraint): void;
    }
    interface StActor extends Actor {
        get_style(): string | null;
        set_style(style: string | null): void;
        get_important(): boolean;
        get_theme_node(): ThemeNode;
    }
    interface ThemeNode {
        get_background_color(): Color;
        get_background_gradient?(): [number, Color, Color];
        get_border_width(side: number): number;
        get_parent(): ThemeNode | null;
        get_theme(): unknown;
        get_element_type(): unknown;
        get_element_id(): string | null;
        get_element_classes(): string[];
        get_pseudo_classes(): string[];
    }
    interface PopupMenuItemLike extends SignalEmitter {
        destroy(): void;
        is_destroyed?(): boolean;
    }
    interface PanelContextMenuLike extends SignalEmitter {
        toggle?(): void;
        shiftToPosition?(position: number): void;
        isOpen?: boolean;
        box?: Actor;
        numMenuItems?: number;
        _getMenuItems?(): PopupMenuItemLike[];
        addMenuItem?(item: PopupMenuItemLike, position?: number): void;
    }
    interface Canvas extends SignalEmitter { width: number; height: number; set_size(width: number, height: number): boolean; invalidate(): void; }
    interface CairoContext {
        clip(): void;
        setOperator(operator: number): void; paint(): void; translate(x: number, y: number): void;
        newPath(): void; rectangle(x: number, y: number, width: number, height: number): void; arc(x: number, y: number, radius: number, start: number, end: number): void;
        closePath(): void; setSourceRGBA(r: number, g: number, b: number, a: number): void; fill(): void;
    }
    interface PanelPopup {
        sourceActor?: Gjs.Actor;
        _panelItem?: { actor: Gjs.Actor };
        actor?: Gjs.Actor;
        _tooltip?: Gjs.Actor;
        _orientation?: number;
        orientation?: number;
        sideFlipped?: boolean;
        isOpen?: boolean;
        animating?: boolean;
        paint_count?: number;
        _calculatePosition?(): [number, number];
        setMaxHeight?(): void;
        on_paint?(actor: Actor): void;
        show?(): void;
    }

    type PanelBoxCalculator = (length: number, crossSize: number, vertical: boolean) => [number, number];
    interface Panel {
        panelId: number | string;
        monitorIndex: number;
        panelPosition: number;
        actor: StActor | null;
        _calcBoxSizes?: PanelBoxCalculator;
        _calculateBoxes?: PanelBoxCalculator;
        _context_menu?: PanelContextMenuLike;
        _leftBox?: Actor | null;
        _centerBox?: Actor | null;
        _rightBox?: Actor | null;
        _leftCorner?: { actor: Actor | null } | null;
        _rightCorner?: { actor: Actor | null } | null;
        getIsVisible?(): boolean;
        _mouseOnPanel?(): boolean;
        _updatePanelVisibility?(): void;
        _showPanel?(): void;
        _hidePanel?(): void;
        _shouldClipPanel?(): boolean;
        _queueShowHidePanel?(): void;
        _processPanelAutoHide?(): void;
        _focusWindow?: Window | null;
        _signalManager?: {
            getSignals(signal: string, object: SignalEmitter, callback: SignalCallback): [string, SignalEmitter, SignalCallback, number][];
        };
        _setPanelHeight?(): void;
        _destroyed?: boolean;
        _panelHasOpenMenus?(): boolean;
        _panelEditMode?: boolean;
        _hidden?: boolean;
        _disabled?: boolean;
        _highlighted?: boolean;
        _peeking?: boolean;
        _mouseEntered?: boolean;
        _shouldShow?: boolean;
    }
    interface WindowFlags {
        is_fullscreen?(): boolean;
        fullscreen?: boolean;
        maximized_horizontally?: boolean;
        maximized_vertically?: boolean;
        get_maximized?(): number;
        get_tile_type?(): number;
        get_tile_mode?(): number;
        tile_type?: number;
        tile_mode?: number;
    }
    interface Window extends SignalEmitter, WindowFlags {
        minimized: boolean;
        get_window_type(): number;
        get_monitor(): number;
        get_transient_for?(): Window | null;
        get_frame_rect(): Rect;
        get_buffer_rect(): Rect;
        showing_on_its_workspace?(): boolean;
        is_hidden?(): boolean;
        located_on_workspace?(workspace: Workspace): boolean;
        get_wm_class?(): string | null;
        get_wm_class_instance?(): string | null;
        get_opacity?(): number;
    }
    interface WindowActor extends Actor {
        meta_window?: Window | null;
        get_meta_window(): Window | null;
    }
    interface Workspace {
        list_windows(): Window[];
        get_showing_desktop?(): boolean;
        showing_desktop?: boolean;
    }
    interface WorkspaceManager extends SignalEmitter {
        get_active_workspace(): Workspace | null;
    }
    interface NativeSettings extends SignalEmitter {
        get_strv(key: string): string[];
        set_strv(key: string, value: string[]): boolean;
        get_boolean?(key: string): boolean;
        set_boolean?(key: string, value: boolean): void;
    }
    interface Display extends SignalEmitter { get_monitor_geometry(index: number): Rect; focus_window?: Window | null; }
    interface ChromeParameters {
        affectsStruts?: boolean;
        visibleInFullscreen?: boolean;
        affectsInputRegion?: boolean;
        addToWindowgroup?: boolean;
    }
    interface Chrome {
        modifyActorParams(actor: Actor | null, params: ChromeParameters): void;
    }
    interface LayoutManager extends SignalEmitter {
        _chrome: Chrome;
        addChrome(actor: Actor, params: ChromeParameters): void;
        removeChrome(actor: Actor): void;
        updateChrome(): void;
    }
    interface Main {
        getPanels(): Panel[];
        warningNotify?(title: string, details: string): void;
        layoutManager: LayoutManager;
        themeManager: SignalEmitter;
        chromeRaiseManager?: { isPanelRaised?(panel: Panel): boolean };
        overview?: SignalEmitter & { visible?: boolean };
        expo?: SignalEmitter & { visible?: boolean };
    }
    interface Mainloop {
        idle_add(callback: () => boolean): number;
        timeout_add(ms: number, callback: () => boolean): number;
        source_remove(id: number): void;
    }
    interface GioAsyncResult { }
    interface GioDBusExportedObject {
        export(connection: unknown, path: string): void;
        unexport(): void;
    }
    interface GioCancellable { cancel(): void; }
    interface GioFileOutputStream {
        write_all(contents: Uint8Array, cancellable: null): [boolean, number];
        close(cancellable: GioCancellable | null): boolean;
        get_etag(): string | null;
    }
    interface GioFile {
        query_exists(cancellable: null): boolean;
        load_contents(cancellable: null): [boolean, Uint8Array, string | null];
        create(flags: number, cancellable: null): GioFileOutputStream;
        replace(etag: string | null, makeBackup: boolean, flags: number, cancellable: null): GioFileOutputStream;
        delete(cancellable: null): boolean;
        replace_contents_async(
            contents: Uint8Array,
            etag: string | null,
            makeBackup: boolean,
            flags: number,
            cancellable: null,
            callback: (file: GioFile, result: GioAsyncResult) => void
        ): void;
        replace_contents_finish(result: GioAsyncResult): [boolean, string | null];
        delete_async(priority: number, cancellable: null, callback: (file: GioFile, result: GioAsyncResult) => void): void;
        delete_finish(result: GioAsyncResult): boolean;
    }
    interface SettingSpec { type: string; min?: number; max?: number; options?: Record<string, unknown>; }
    type SavedSettings = Record<string, SettingSpec & { value: unknown }>;
    interface ExtensionSettings {
        isReady?: boolean;
        file: GioFile;
        settingsData: SavedSettings;
        _loadFromFile(): SavedSettings;
        _loadTemplate(checksum?: string): [boolean, SavedSettings];
        _doInstall(template: SavedSettings): void;
        _checkSanity(value: unknown, spec: SettingSpec): boolean;
        _checkSettings(): void;
        _setValue(value: unknown, key: string): void;
        _saveToFile(): void;
        bind<K extends keyof AP.SettingsBindings>(key: K, property: AP.SettingsBindings[K], callback: () => void): void;
        setValue(key: string, value: unknown): void;
        getValue?(key: string): unknown;
        finalize(): void;
    }
    interface GLib {
        get_home_dir(): string;
        get_user_data_dir(): string;
        get_user_runtime_dir(): string | null;
        get_tmp_dir(): string;
        build_filenamev(parts: string[]): string;
        file_set_contents(path: string, data: string): boolean;
        file_test(path: string, flags: number): boolean;
        unlink(path: string): number;
        FileTest: { EXISTS: number };
        getenv(name: string): string | null;
        find_program_in_path(program: string): string | null;
        get_monotonic_time(): number;
        PRIORITY_DEFAULT: number;
    }
    interface PaintContext { get_framebuffer?(): Framebuffer | null; }
    interface Framebuffer {
        get_modelview_matrix?(): unknown;
        push_matrix?(): void;
        translate?(x: number, y: number, z: number): void;
        pop_matrix?(): void;
    }
    interface Effect { get_actor(): Actor | null; queue_repaint(): void; }
    /** GI virtual methods accept the context plus version-specific flags. */
    class GLSLEffect implements Effect {
        _init(...args: unknown[]): void;
        add_glsl_snippet(hook: number, declarations: string, body: string, replace: boolean): void;
        get_uniform_location(name: string): number;
        set_uniform_float(location: number, count: number, values: number[]): void;
        queue_repaint(): void;
        get_actor(): Actor | null;
        get_target_size?(): [boolean, number, number];
        get_target_rect?(): unknown;
        vfunc_pre_paint(...args: unknown[]): boolean;
        vfunc_paint(...args: unknown[]): unknown;
        vfunc_paint_target(...args: unknown[]): void;
    }
    class Constraint {
        _init(...args: unknown[]): void;
        vfunc_update_allocation?(actor: Actor, box: ActorBox): void;
    }
    interface GObject {
        signal_lookup?(name: string, type: unknown): number;
        // CJS calls _init when constructing a registered GObject subclass.
        // Reflect that dynamic constructor boundary without weakening its instance type.
        registerClass<C extends { prototype: GLSLEffect & { _init(onFailure: (message: string) => void): void } }>(
            metadata: { GTypeName: string }, klass: C
        ): new (onFailure: (message: string) => void) => C['prototype'];
        registerClass<C extends { prototype: Constraint & { _init(panel: Panel): void } }>(
            metadata: { GTypeName: string }, klass: C
        ): new (panel: Panel) => C['prototype'];
    }
    interface Global {
        display: Display;
        settings: NativeSettings;
        ui_scale: number;
        stage: Actor;
        window_manager: SignalEmitter;
        workspace_manager?: WorkspaceManager;
        get_window_actors?(): WindowActor[];
        get_pointer?(): [number, number];
        log(message: string): void;
        logError(message: string): void;
    }
    interface Imports {
        cairo: { Operator: { CLEAR: number; OVER: number } };
        gettext: {
            bindtextdomain(domain: string, directory: string): void;
            dgettext(domain: string, text: string): string;
        };
        mainloop: Mainloop;
        byteArray: { fromString(value: string): Uint8Array; toString(value: Uint8Array): string };
        ui: {
            main: Main;
            extension?: { getCurrentExtension?(): { imports: {
                windowPolicy: AP.WindowPolicyModule;
                windowRounder: { api: AP.WindowRounderModule };
                panelProfiles: { api: AP.PanelProfilesModule };
                cinnamonAdapter: { api: AP.CinnamonAdapterModule };
                diagnosticsWriter: { api: AP.DiagnosticsWriterModule };
                windowTracker: { api: AP.WindowTrackerModule };
                updateScheduler: { api: AP.UpdateSchedulerModule };
                geometryEngine: { api: AP.GeometryEngineModule };
                panelOwnership: { api: AP.PanelOwnershipModule };
                strutWorkareaManager: { api: AP.StrutWorkareaManagerModule };
                styleEngine: { api: AP.StyleEngineModule };
                panelHeightManager: { api: AP.PanelHeightManagerModule };
                panelStateManager: { api: AP.PanelStateManagerModule };
                panelGeometryManager: { api: AP.PanelGeometryManagerModule };
                panelSyncCoordinator: { api: AP.PanelSyncCoordinatorModule };
                nativeInteractionCoordinator: { api: AP.NativeInteractionCoordinatorModule };
                signalRegistry: { api: AP.SignalRegistryModule };
                panelRuntimeObserver: { api: AP.PanelRuntimeObserverModule };
                panelContextMenuIntegration: { api: AP.PanelContextMenuIntegrationModule };
                nativeAutohideBridge: { api: AP.NativeAutohideBridgeModule };
                i18n: { api: AP.I18nModule };
            } } | null };
            panel: { PanelLoc: { top: number; bottom: number; left: number; right: number } };
            dnd: { isDragging(): boolean };
            tooltips?: { PanelItemTooltip?: { prototype: PanelPopup } };
            popupMenu: { PopupMenu?: { prototype: PanelPopup }; PopupIconMenuItem: new (label: string, icon: string, iconType: number) => PopupMenuItemLike };
            settings: { ExtensionSettings: new (target: AP.Preferences, uuid: string) => ExtensionSettings };
        };
        misc: {
            util: { spawn(argv: string[]): void; spawnCommandLine(command: string): void };
        };
        gi: {
            GLib: GLib;
            Gio: {
                DBus?: { session: unknown };
                DBusExportedObject?: {
                    wrapJSObject(xml: string, methods: Record<string, (...args: never[]) => string | number>): GioDBusExportedObject;
                };
                File: { new_for_path(path: string): GioFile };
                Cancellable: new () => GioCancellable;
                FileCreateFlags: { REPLACE_DESTINATION: number; NONE: number };
            };
            GObject: GObject;
            Gtk: {
                IconTheme: { get_default(): SignalEmitter & { lookup_by_gicon(icon: unknown, size: number, flags: number): { load_icon(): Pixbuf } | null } };
            };
            St: {
                Widget: new (params: { name?: string; reactive?: boolean; opacity?: number; visible?: boolean }) => StActor;
                ThemeContext: { get_for_stage(stage: Actor): unknown };
                ThemeNode?: { new: (context: unknown, parent: ThemeNode | null, theme: unknown, elementType: unknown, id: string | null, classes: string, pseudos: string, style: string | null, important: boolean) => ThemeNode };
                IconType: { SYMBOLIC: number };
                Side: { TOP: number; BOTTOM: number; LEFT: number; RIGHT: number };
                TextDirection?: { RTL: number };
            };
            Meta: {
                WindowType: { NORMAL: number; DIALOG: number; MODAL_DIALOG: number; UTILITY: number; DESKTOP: number };
                get_window_actors?(display: Display): WindowActor[];
                is_wayland_compositor?(): boolean;
            };
            Clutter: {
                Actor?: { $gtype: unknown };
                ModifierType: { BUTTON1_MASK: number; BUTTON2_MASK: number };
                EventType?: { BUTTON_PRESS: number; BUTTON_RELEASE: number };
                get_current_event?(): { type(): number; get_button(): number } | null;
                AnimationMode?: { EASE_OUT_QUAD: number };
                Canvas?: new () => Canvas;
                Color: { from_string(value: string): [boolean, Color | null] };
                ActorBox: (new () => ActorBox) & { new?(x1: number, y1: number, x2: number, y2: number): ActorBox };
                Constraint?: typeof Constraint;
                EffectPaintFlags?: { ACTOR_DIRTY: number };
                FeatureFlags?: { SHADERS_GLSL: number };
                feature_available?(feature: number): boolean;
            };
            Cinnamon: { GLSLEffect: typeof GLSLEffect; SnippetHook: { FRAGMENT: number }; util_set_hidden_from_pick?(actor: Actor, hidden: boolean): void };
        };
    }
}
declare const imports: Gjs.Imports;
declare const global: Gjs.Global;
/** These are provided by Cinnamon's local-module loader, not by Node.js. */
declare const module: { exports: unknown };
declare function require(path: './windowPolicy'): AP.WindowPolicyModule;
declare function require(path: './windowRounder'): AP.WindowRounderModule;
declare function require(path: './panelProfiles'): AP.PanelProfilesModule;
declare function require(path: './cinnamonAdapter'): AP.CinnamonAdapterModule;
declare function require(path: './diagnosticsWriter'): AP.DiagnosticsWriterModule;

declare function require(path: './windowTracker'): AP.WindowTrackerModule;

declare function require(path: './updateScheduler'): AP.UpdateSchedulerModule;
declare function require(path: './geometryEngine'): AP.GeometryEngineModule;
declare function require(path: './panelOwnership'): AP.PanelOwnershipModule;
declare function require(path: './strutWorkareaManager'): AP.StrutWorkareaManagerModule;
declare function require(path: './styleEngine'): AP.StyleEngineModule;
declare function require(path: './panelHeightManager'): AP.PanelHeightManagerModule;
declare function require(path: './panelStateManager'): AP.PanelStateManagerModule;
declare function require(path: './panelGeometryManager'): AP.PanelGeometryManagerModule;
declare function require(path: './panelSyncCoordinator'): AP.PanelSyncCoordinatorModule;

declare function require(path: './nativeInteractionCoordinator'): AP.NativeInteractionCoordinatorModule;
declare function require(path: './signalRegistry'): AP.SignalRegistryModule;
declare function require(path: './panelRuntimeObserver'): AP.PanelRuntimeObserverModule;
declare function require(path: './panelContextMenuIntegration'): AP.PanelContextMenuIntegrationModule;
declare function require(path: './nativeAutohideBridge'): AP.NativeAutohideBridgeModule;
declare function require(path: './i18n'): AP.I18nModule;
