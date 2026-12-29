// SPDX-License-Identifier: GPL-3.0-or-later
declare namespace AP {
    interface DiagnosticsWriter {
        pendingSourceId: number;
        schedule(builder: () => string | null): void;
        flush(builder: () => string | null): void;
        cancel(): void;
        remove(): void;
    }
    interface DiagnosticsWriterModule {
        DiagnosticsWriter: new (path: string, delayMs: number, onError: (message: string) => void) => AP.DiagnosticsWriter;
    }
}
