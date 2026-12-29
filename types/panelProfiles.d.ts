// SPDX-License-Identifier: GPL-3.0-or-later
declare namespace AP {
    interface PanelProfileValues {
        normalOpacity: number;
        adaptiveEnabled: boolean;
        windowOpacity: number;
        adaptiveTrigger: "touching" | "maximized" | "focused";
        touchTolerance: number;
        transitionDuration: number;
        customHeightEnabled: boolean;
        panelHeight: number;
        customWidthEnabled: boolean;
        widthMode: "percent" | "fixed" | "content" | "full";
        widthPercent: number;
        widthPixels: number;
        contentPadding: number;
        alignment: "left" | "center" | "right";
        sideMargin: number;
        edgeOffsetEnabled: boolean;
        edgeMargin: number;
        adaptiveAttachEnabled: boolean;
        adaptiveFullPanelEnabled: boolean;
        useCustomColor: boolean;
        customColor: string;
        gradientEnabled: boolean;
        gradientColor: string;
        gradientDirection: "thickness" | "thickness-reversed" | "length" | "length-reversed";
        borderEnabled: boolean;
        borderColor: string;
        borderOpacity: number;
        borderWidth: number;
        borderSides: "all" | "inner";
        roundedCornersEnabled: boolean;
        cornerRadius: number;
        styleShadowEnabled: boolean;
        shadowBlur: number;
        shadowOpacity: number;
        desktopAppletColor: string;
        desktopAppletOpacity: number;
        windowIndicatorsEnabled: boolean;
        windowIndicatorStyle: "dots" | "squares" | "dashes" | "segmented" | "solid" | "ciliora" | "metro";
        windowIndicatorOpenStyle: "dots" | "squares" | "dashes" | "segmented" | "solid" | "ciliora" | "metro";
        windowIndicatorFocusedColorSource: "custom" | "icon";
        windowIndicatorOpenColorSource: "custom" | "icon";
        windowIndicatorFocusedColor: string;
        windowIndicatorOpenColor: string;
        windowIndicatorSize: number;
        windowIndicatorLength: number;
        windowIndicatorPosition: "auto" | "top" | "bottom" | "left" | "right";
        windowIndicatorOffset: number;
        windowIndicatorBackgroundRadius: number;
        panelItemBackgroundRadius: number;
        appIconHoverHighlightEnabled: boolean;
        appIconHoverColor: string;
        appIconHoverColorSource: "custom" | "indicator";
        appIconHoverOpacity: number;
        desktopAppletHoverEnabled: boolean;
        desktopAppletHoverColor: string;
        desktopAppletHoverOpacity: number;
        windowIndicatorFocusedOpacity: number;
        windowIndicatorOpenOpacity: number;
        windowIndicatorFocusedBackgroundOpacity: number;
        windowIndicatorOpenBackgroundOpacity: number;
        appIconHoverAnimationEnabled: boolean;
        appIconHoverAnimationBackgroundEnabled: boolean;
        appIconHoverAnimationType: "simple" | "ripple" | "plank";
        appIconHoverAnimationTravel: number;
        overlapControlEnabled: boolean;
        allowWindowOverlap: boolean;
    }
    interface PanelProfile {
        enabled: boolean;
        lastMonitor: number | null;
        lastPosition: AP.PanelPosition | null;
        values: PanelProfileValues;
    }
    interface PanelProfilesDocument {
        version: number;
        profiles: Record<string, PanelProfile>;
    }
    interface PanelProfilesModule {
        PROFILE_VERSION: number;
        defaultValues(): PanelProfileValues;
        normalizeValues(input: unknown): PanelProfileValues;
        normalizeProfile(input: unknown): PanelProfile;
        emptyDocument(): PanelProfilesDocument;
        parseDocument(raw: unknown): PanelProfilesDocument;
        serializeDocument(doc: PanelProfilesDocument): string;
        mergeProfileChanges(baseRaw: unknown, updatedRaw: unknown, currentRaw: unknown): string;
        cloneValues(values: PanelProfileValues): PanelProfileValues;
    }
}
