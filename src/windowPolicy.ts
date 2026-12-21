// SPDX-License-Identifier: GPL-3.0-or-later
/* Shared window-state predicates. No actors, timers or external side effects. */
function isFullscreen(win: Gjs.WindowFlags): boolean {
    try {
        if (typeof win.is_fullscreen === "function")
            return !!win.is_fullscreen();
        return win.fullscreen === true;
    } catch (e) { return false; }
}

function maximizedAxes(win: Gjs.WindowFlags): [boolean, boolean] {
    try {
        if (typeof win.maximized_horizontally === "boolean" &&
            typeof win.maximized_vertically === "boolean")
            return [win.maximized_horizontally, win.maximized_vertically];
        if (typeof win.get_maximized === "function") {
            // Meta.MaximizeFlags: HORIZONTAL = 1, VERTICAL = 2.
            let flags = win.get_maximized();
            return [!!(flags & 1), !!(flags & 2)];
        }
    } catch (e) { /* A window can disappear during an update. */ }
    return [false, false];
}

function isFullyMaximized(win: Gjs.WindowFlags): boolean {
    let axes = maximizedAxes(win);
    return axes[0] && axes[1];
}

function isTiled(win: Gjs.WindowFlags): boolean {
    try {
        for (let method of ["get_tile_type", "get_tile_mode"] as const) {
            if (typeof win[method] === "function" && Number(win[method]()) > 0)
                return true;
        }
        return Number(win.tile_type) > 0 || Number(win.tile_mode) > 0;
    } catch (e) { return false; }
}

function showingDesktop(workspace: Pick<Gjs.Workspace, 'get_showing_desktop' | 'showing_desktop'> | null): boolean {
    try {
        if (workspace && typeof workspace.get_showing_desktop === "function")
            return !!workspace.get_showing_desktop();
        if (workspace && typeof workspace.showing_desktop === "boolean")
            return workspace.showing_desktop;
    } catch (e) { /* showing_on_its_workspace() is also checked by callers. */ }
    return false;
}

function parseExclusions(text: unknown): Set<string> {
    return new Set(String(text || "").split(/[,;\n]/).map(s => s.trim().toLowerCase()).filter(Boolean));
}

// CommonJS is supplied by Cinnamon's local-module loader and by the tests.
if (typeof module !== "undefined")
    module.exports = { isFullscreen, maximizedAxes, isFullyMaximized, isTiled, showingDesktop, parseExclusions } satisfies AP.WindowPolicyModule;
