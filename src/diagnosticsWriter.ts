// SPDX-License-Identifier: GPL-3.0-or-later
const Mainloop = imports.mainloop;
const GLib = imports.gi.GLib;
const Gio = imports.gi.Gio;
const ByteArray = imports.byteArray;
const Main = imports.ui.main as typeof imports.ui.main & { _adaptivePanelDiagnosticLanes?: Map<string, DiagnosticLane> };
interface DiagnosticLane { current: DiagnosticsWriter; busy: boolean }

class DiagnosticsWriter implements AP.DiagnosticsWriter {
    pendingSourceId: number;
    private _path: string;
    private _delayMs: number;
    private _lastText: string | null;
    private _onError: (message: string) => void;
    private _file: Gjs.GioFile;
    private _activeText: string | null;
    private _queuedText: string | null;
    private _writeInFlight: boolean;
    private _removeRequested: boolean;
    private _lane: DiagnosticLane;

    constructor(path: string, delayMs: number, onError: (message: string) => void) {
        this.pendingSourceId = 0;
        this._path = path;
        this._delayMs = Math.max(0, Math.round(delayMs));
        this._lastText = null;
        this._onError = onError;
        this._file = Gio.File.new_for_path(path);
        this._activeText = null;
        this._queuedText = null;
        this._writeInFlight = false;
        this._removeRequested = false;
        // Main survives extension reloads; serialize old and new writers on the same path.
        const lanes = Main._adaptivePanelDiagnosticLanes ??= new Map();
        this._lane = lanes.get(path) || { current: this, busy: false };
        this._lane.current = this;
        lanes.set(path, this._lane);
    }

    schedule(builder: () => string | null): void {
        if (!this._path || this.pendingSourceId || this._removeRequested)
            return;
        const id = Mainloop.timeout_add(this._delayMs, () => {
            if (this.pendingSourceId !== id) return false;
            this.pendingSourceId = 0;
            this.flush(builder);
            return false;
        });
        this.pendingSourceId = id;
    }

    flush(builder: () => string | null): void {
        if (!this._path || this._removeRequested)
            return;
        let text: string | null = null;
        try {
            text = builder();
        } catch (e) {
            this._onError(`could not build diagnostic state: ${String(e)}`);
            return;
        }
        if (text === null)
            return;
        if (this._writeInFlight) {
            if (text === this._activeText) {
                this._queuedText = null;
                return;
            }
            if (text === this._queuedText)
                return;
            this._queuedText = text;
            return;
        }
        if (text === this._lastText || text === this._queuedText)
            return;
        this._queuedText = text;
        this._writeNext();
    }

    private _writeNext(): void {
        if (this._removeRequested) {
            this._deleteFile();
            return;
        }
        if (this._lane.busy || this._lane.current !== this || this._queuedText === null)
            return;
        const text = this._queuedText;
        this._queuedText = null;
        this._activeText = text;
        this._writeInFlight = true;
        this._lane.busy = true;
        try {
            this._file.replace_contents_async(
                ByteArray.fromString(text),
                null,
                false,
                Gio.FileCreateFlags.REPLACE_DESTINATION,
                null,
                (file, result) => {
                    let succeeded = false;
                    try {
                        file.replace_contents_finish(result);
                        succeeded = true;
                    } catch (e) {
                        if (!this._removeRequested)
                            this._onError(`could not write diagnostic state: ${String(e)}`);
                    }
                    this._writeInFlight = false;
                    this._lane.busy = false;
                    this._activeText = null;
                    if (succeeded)
                        this._lastText = text;
                    if (this._lane.current !== this)
                        this._lane.current._writeNext();
                    else if (this._removeRequested)
                        this._deleteFile();
                    else
                        this._writeNext();
                }
            );
        } catch (e) {
            this._writeInFlight = false;
            this._lane.busy = false;
            this._activeText = null;
            this._onError(`could not write diagnostic state: ${String(e)}`);
            this._writeNext();
        }
    }

    cancel(): void {
        if (!this.pendingSourceId)
            return;
        try { Mainloop.source_remove(this.pendingSourceId); } catch (e) { }
        this.pendingSourceId = 0;
    }

    remove(): void {
        if (this._removeRequested)
            return;
        this.cancel();
        this._lastText = null;
        this._queuedText = null;
        this._removeRequested = true;
        if (!this._path)
            return;
        if (!this._lane.busy)
            this._deleteFile();
    }

    private _deleteFile(): void {
        if (this._lane.current !== this || this._lane.busy || Main._adaptivePanelDiagnosticLanes?.get(this._path) !== this._lane)
            return;
        this._lane.busy = true;
        try {
            this._file.delete_async(GLib.PRIORITY_DEFAULT, null, (file, result) => {
                try { file.delete_finish(result); } catch (e) { }
                this._lane.busy = false;
                if (this._lane.current !== this)
                    this._lane.current._writeNext();
                else if (Main._adaptivePanelDiagnosticLanes?.get(this._path) === this._lane)
                    Main._adaptivePanelDiagnosticLanes.delete(this._path);
            });
        } catch (e) {
            this._lane.busy = false;
            if (this._lane.current !== this)
                this._lane.current._writeNext();
            else if (Main._adaptivePanelDiagnosticLanes?.get(this._path) === this._lane)
                Main._adaptivePanelDiagnosticLanes.delete(this._path);
            // Best effort only; a stale diagnostic file must never block disable.
        }
    }
}

var api = { DiagnosticsWriter };
if (typeof module !== "undefined")
    module.exports = api;
