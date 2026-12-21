// SPDX-License-Identifier: GPL-3.0-or-later
const PROFILE_VERSION = 2;

function scalarNumber(value: unknown): number {
    if (typeof value !== "number" && (typeof value !== "string" ||
        !/^[+-]?(?:[0-9]+\.?[0-9]*|\.[0-9]+)(?:[eE][+-]?[0-9]+)?$/.test(value.trim())))
        return NaN;
    return Number(value);
}

function numberValue(value: unknown, fallback: number, min: number, max: number): number {
    let n = scalarNumber(value);
    if (!Number.isFinite(n))
        n = fallback;
    return Math.max(min, Math.min(max, n));
}

function boolValue(value: unknown, fallback: boolean): boolean {
    return typeof value === "boolean" ? value : fallback;
}

function stringValue<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
    return typeof value === "string" && (allowed as readonly string[]).includes(value) ? value as T : fallback;
}

function defaultValues(): AP.PanelProfileValues {
    return {
        normalOpacity: 75,
        adaptiveEnabled: true,
        windowOpacity: 95,
        adaptiveTrigger: "touching",
        touchTolerance: 2,
        transitionDuration: 180,
        customHeightEnabled: false,
        panelHeight: 48,
        customWidthEnabled: false,
        widthMode: "percent",
        widthPercent: 72,
        widthPixels: 900,
        contentPadding: 24,
        alignment: "center",
        sideMargin: 12,
        edgeOffsetEnabled: false,
        edgeMargin: 8,
        adaptiveAttachEnabled: false,
        adaptiveFullPanelEnabled: false,
        useCustomColor: false,
        customColor: "rgb(30,30,30)",
        gradientEnabled: false,
        gradientColor: "rgb(0,0,0)",
        gradientDirection: "thickness",
        borderEnabled: false,
        borderColor: "rgb(255,255,255)",
        borderOpacity: 20,
        borderWidth: 1,
        borderSides: "all",
        roundedCornersEnabled: false,
        cornerRadius: 14,
        styleShadowEnabled: false,
        shadowBlur: 16,
        shadowOpacity: 30,
        desktopAppletColor: "rgb(255,255,255)",
        desktopAppletOpacity: 75,
        windowIndicatorsEnabled: false,
        windowIndicatorStyle: "dots",
        windowIndicatorOpenStyle: "dots",
        windowIndicatorFocusedColorSource: "custom",
        windowIndicatorOpenColorSource: "custom",
        windowIndicatorFocusedColor: "rgb(82,148,226)",
        windowIndicatorOpenColor: "rgb(160,160,160)",
        windowIndicatorSize: 4,
        windowIndicatorLength: 70,
        windowIndicatorPosition: "auto",
        windowIndicatorOffset: 0,
        windowIndicatorBackgroundRadius: 0,
        panelItemBackgroundRadius: 0,
        appIconHoverHighlightEnabled: false,
        appIconHoverColor: "rgb(82,148,226)",
        appIconHoverColorSource: "custom",
        appIconHoverOpacity: 50,
        desktopAppletHoverEnabled: false,
        desktopAppletHoverColor: "rgb(82,148,226)",
        desktopAppletHoverOpacity: 100,
        windowIndicatorFocusedOpacity: 100,
        windowIndicatorOpenOpacity: 70,
        windowIndicatorFocusedBackgroundOpacity: 34,
        windowIndicatorOpenBackgroundOpacity: 14,
        appIconHoverAnimationEnabled: false,
        appIconHoverAnimationBackgroundEnabled: false,
        appIconHoverAnimationType: "simple",
        appIconHoverAnimationTravel: 30,
        overlapControlEnabled: false,
        allowWindowOverlap: true
    };
}

function normalizeValues(input: unknown): AP.PanelProfileValues {
    let source = input && typeof input === "object" ? input as Partial<AP.PanelProfileValues> & { windowIndicatorHoverAnimation?: string } : {};
    let d = defaultValues();
    return {
        normalOpacity: numberValue(source.normalOpacity, d.normalOpacity, 0, 100),
        adaptiveEnabled: boolValue(source.adaptiveEnabled, d.adaptiveEnabled),
        windowOpacity: numberValue(source.windowOpacity, d.windowOpacity, 0, 100),
        adaptiveTrigger: stringValue(source.adaptiveTrigger, ["touching", "maximized", "focused"] as const, d.adaptiveTrigger),
        touchTolerance: numberValue(source.touchTolerance, d.touchTolerance, 0, 20),
        transitionDuration: numberValue(source.transitionDuration, d.transitionDuration, 0, 2000),
        customHeightEnabled: boolValue(source.customHeightEnabled, d.customHeightEnabled),
        panelHeight: numberValue(source.panelHeight, d.panelHeight, 20, 120),
        customWidthEnabled: boolValue(source.customWidthEnabled, d.customWidthEnabled),
        widthMode: stringValue(source.widthMode, ["percent", "fixed", "content", "full"] as const, d.widthMode),
        widthPercent: numberValue(source.widthPercent, d.widthPercent, 20, 100),
        widthPixels: numberValue(source.widthPixels, d.widthPixels, 200, 4000),
        contentPadding: numberValue(source.contentPadding, d.contentPadding, 0, 200),
        alignment: stringValue(source.alignment, ["left", "center", "right"] as const, d.alignment),
        sideMargin: numberValue(source.sideMargin, d.sideMargin, 0, 300),
        edgeOffsetEnabled: boolValue(source.edgeOffsetEnabled, d.edgeOffsetEnabled),
        edgeMargin: numberValue(source.edgeMargin, d.edgeMargin, 0, 120),
        adaptiveAttachEnabled: boolValue(source.adaptiveAttachEnabled, d.adaptiveAttachEnabled),
        adaptiveFullPanelEnabled: boolValue(source.adaptiveFullPanelEnabled, d.adaptiveFullPanelEnabled),
        useCustomColor: boolValue(source.useCustomColor, d.useCustomColor),
        customColor: typeof source.customColor === "string" ? source.customColor : d.customColor,
        gradientEnabled: boolValue(source.gradientEnabled, d.gradientEnabled),
        gradientColor: typeof source.gradientColor === "string" ? source.gradientColor : d.gradientColor,
        gradientDirection: stringValue(source.gradientDirection, ["thickness", "thickness-reversed", "length", "length-reversed"] as const, d.gradientDirection),
        borderEnabled: boolValue(source.borderEnabled, d.borderEnabled),
        borderColor: typeof source.borderColor === "string" ? source.borderColor : d.borderColor,
        borderOpacity: numberValue(source.borderOpacity, d.borderOpacity, 0, 100),
        borderWidth: numberValue(source.borderWidth, d.borderWidth, 1, 4),
        borderSides: stringValue(source.borderSides, ["all", "inner"] as const, d.borderSides),
        roundedCornersEnabled: boolValue(source.roundedCornersEnabled, d.roundedCornersEnabled),
        cornerRadius: numberValue(source.cornerRadius, d.cornerRadius, 0, 64),
        styleShadowEnabled: boolValue(source.styleShadowEnabled, d.styleShadowEnabled),
        shadowBlur: numberValue(source.shadowBlur, d.shadowBlur, 0, 64),
        shadowOpacity: numberValue(source.shadowOpacity, d.shadowOpacity, 0, 100),
        desktopAppletColor: typeof source.desktopAppletColor === "string" ? source.desktopAppletColor : d.desktopAppletColor,
        desktopAppletOpacity: numberValue(source.desktopAppletOpacity, d.desktopAppletOpacity, 10, 100),
        windowIndicatorsEnabled: boolValue(source.windowIndicatorsEnabled, d.windowIndicatorsEnabled),
        windowIndicatorStyle: stringValue(source.windowIndicatorStyle,
            ["dots", "squares", "dashes", "segmented", "solid", "ciliora", "metro"] as const,
            d.windowIndicatorStyle),
        windowIndicatorOpenStyle: stringValue(source.windowIndicatorOpenStyle,
            ["dots", "squares", "dashes", "segmented", "solid", "ciliora", "metro"] as const,
            stringValue(source.windowIndicatorStyle, ["dots", "squares", "dashes", "segmented", "solid", "ciliora", "metro"] as const, d.windowIndicatorOpenStyle)),
        windowIndicatorFocusedColorSource: stringValue(source.windowIndicatorFocusedColorSource,
            ["custom", "icon"] as const, d.windowIndicatorFocusedColorSource),
        windowIndicatorOpenColorSource: stringValue(source.windowIndicatorOpenColorSource,
            ["custom", "icon"] as const, d.windowIndicatorOpenColorSource),
        windowIndicatorFocusedColor: typeof source.windowIndicatorFocusedColor === "string" ? source.windowIndicatorFocusedColor : d.windowIndicatorFocusedColor,
        windowIndicatorOpenColor: typeof source.windowIndicatorOpenColor === "string" ? source.windowIndicatorOpenColor : d.windowIndicatorOpenColor,
        windowIndicatorSize: numberValue(source.windowIndicatorSize, d.windowIndicatorSize, 1, 12),
        windowIndicatorLength: numberValue(source.windowIndicatorLength, d.windowIndicatorLength, 10, 100),
        windowIndicatorPosition: stringValue(source.windowIndicatorPosition, ["auto", "top", "bottom", "left", "right"] as const, d.windowIndicatorPosition),
        windowIndicatorOffset: numberValue(source.windowIndicatorOffset, d.windowIndicatorOffset, 0, 24),
        windowIndicatorBackgroundRadius: numberValue(source.windowIndicatorBackgroundRadius, d.windowIndicatorBackgroundRadius, 0, 64),
        panelItemBackgroundRadius: numberValue(source.panelItemBackgroundRadius, d.panelItemBackgroundRadius, 0, 64),
        appIconHoverHighlightEnabled: boolValue(source.appIconHoverHighlightEnabled, d.appIconHoverHighlightEnabled),
        appIconHoverColor: typeof source.appIconHoverColor === "string" ? source.appIconHoverColor : d.appIconHoverColor,
        appIconHoverColorSource: stringValue(source.appIconHoverColorSource, ["custom", "indicator"] as const, d.appIconHoverColorSource),
        appIconHoverOpacity: numberValue(source.appIconHoverOpacity, d.appIconHoverOpacity, 0, 100),
        desktopAppletHoverEnabled: boolValue(source.desktopAppletHoverEnabled, d.desktopAppletHoverEnabled),
        desktopAppletHoverColor: typeof source.desktopAppletHoverColor === "string" ? source.desktopAppletHoverColor : d.desktopAppletHoverColor,
        desktopAppletHoverOpacity: numberValue(source.desktopAppletHoverOpacity, d.desktopAppletHoverOpacity, 0, 100),
        windowIndicatorFocusedOpacity: numberValue(source.windowIndicatorFocusedOpacity, d.windowIndicatorFocusedOpacity, 0, 100),
        windowIndicatorOpenOpacity: numberValue(source.windowIndicatorOpenOpacity, d.windowIndicatorOpenOpacity, 0, 100),
        windowIndicatorFocusedBackgroundOpacity: numberValue(source.windowIndicatorFocusedBackgroundOpacity, d.windowIndicatorFocusedBackgroundOpacity, 0, 100),
        windowIndicatorOpenBackgroundOpacity: numberValue(source.windowIndicatorOpenBackgroundOpacity, d.windowIndicatorOpenBackgroundOpacity, 0, 100),
        appIconHoverAnimationEnabled: boolValue(source.appIconHoverAnimationEnabled,
            source.windowIndicatorHoverAnimation === "zoom" || source.windowIndicatorHoverAnimation === "bounce"),
        appIconHoverAnimationBackgroundEnabled: boolValue(source.appIconHoverAnimationBackgroundEnabled, d.appIconHoverAnimationBackgroundEnabled),
        appIconHoverAnimationType: stringValue(source.appIconHoverAnimationType,
            ["simple", "ripple", "plank"] as const, d.appIconHoverAnimationType),
        appIconHoverAnimationTravel: numberValue(source.appIconHoverAnimationTravel, d.appIconHoverAnimationTravel, -100, 100),
        overlapControlEnabled: boolValue(source.overlapControlEnabled, d.overlapControlEnabled),
        allowWindowOverlap: boolValue(source.allowWindowOverlap, d.allowWindowOverlap)
    };
}

function normalizeProfile(input: unknown): AP.PanelProfile {
    let source = input && typeof input === "object" ? input as Partial<AP.PanelProfile> : {};
    let position = source.lastPosition === "top" || source.lastPosition === "bottom" ||
        source.lastPosition === "left" || source.lastPosition === "right" ? source.lastPosition : null;
    let monitor = scalarNumber(source.lastMonitor);
    return {
        enabled: boolValue(source.enabled, false),
        lastMonitor: Number.isSafeInteger(monitor) && monitor >= 0 ? monitor : null,
        lastPosition: position,
        values: normalizeValues(source.values)
    };
}

function emptyDocument(): AP.PanelProfilesDocument {
    return { version: PROFILE_VERSION, profiles: Object.create(null) };
}

function parseDocument(raw: unknown): AP.PanelProfilesDocument {
    let parsed: unknown = raw;
    if (typeof raw === "string") {
        if (!raw.trim())
            return emptyDocument();
        parsed = JSON.parse(raw);
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
        throw new Error("Invalid panel profiles document");
    let source = parsed as Partial<AP.PanelProfilesDocument>;
    if (source.version !== undefined && source.version !== 1 && source.version !== PROFILE_VERSION)
        throw new Error("Unsupported panel profiles version");
    let profiles: Record<string, AP.PanelProfile> = Object.create(null);
    if (!source.profiles || typeof source.profiles !== "object" || Array.isArray(source.profiles))
        throw new Error("Invalid panel profiles map");
    for (let [key, value] of Object.entries(source.profiles)) {
        if (!value || typeof value !== "object" || Array.isArray(value) ||
            (value.values !== undefined && (!value.values || typeof value.values !== "object" || Array.isArray(value.values))))
            throw new Error("Invalid panel profile");
        profiles[String(key)] = normalizeProfile(value);
    }
    return { version: PROFILE_VERSION, profiles };
}

function serializeDocument(doc: AP.PanelProfilesDocument): string {
    return JSON.stringify({ version: PROFILE_VERSION, profiles: doc.profiles });
}

function mergeProfileChanges(baseRaw: unknown, updatedRaw: unknown, currentRaw: unknown): string {
    const base = parseDocument(baseRaw), updated = parseDocument(updatedRaw), current = parseDocument(currentRaw);
    const merged: AP.PanelProfilesDocument = typeof currentRaw === "string" && currentRaw.trim()
        ? JSON.parse(currentRaw) : JSON.parse(JSON.stringify(currentRaw || current));
    merged.profiles = Object.assign(Object.create(null), merged.profiles);
    const values = Object.keys(defaultValues()) as Array<keyof AP.PanelProfileValues>;
    let changed = false;
    for (const id of new Set([...Object.keys(base.profiles), ...Object.keys(updated.profiles)])) {
        const before = base.profiles[id], after = updated.profiles[id];
        if (!after) {
            if (before && Object.prototype.hasOwnProperty.call(merged.profiles, id)) {
                delete merged.profiles[id];
                changed = true;
            }
            continue;
        }
        const target = merged.profiles[id];
        if (!target) {
            // A concurrent deletion wins over stale edits to the old profile.
            if (!before) { merged.profiles[id] = after; changed = true; }
            continue;
        }
        const previous = before || normalizeProfile({});
        for (const field of ["enabled", "lastMonitor", "lastPosition"] as const) {
            if (after[field] !== previous[field]) {
                Object.assign(target, { [field]: after[field] });
                changed = true;
            }
        }
        for (const field of values) {
            if (after.values[field] !== previous.values[field]) {
                target.values ||= {} as AP.PanelProfileValues;
                Object.assign(target.values, { [field]: after.values[field] });
                changed = true;
            }
        }
    }
    if (!changed && typeof currentRaw === "string") return currentRaw;
    merged.version = PROFILE_VERSION;
    return JSON.stringify(merged);
}

function cloneValues(values: AP.PanelProfileValues): AP.PanelProfileValues {
    return normalizeValues(JSON.parse(JSON.stringify(values)));
}

var api = {
    PROFILE_VERSION,
    defaultValues,
    normalizeValues,
    normalizeProfile,
    emptyDocument,
    parseDocument,
    serializeDocument,
    mergeProfileChanges,
    cloneValues
};
if (typeof module !== "undefined")
    module.exports = api;
