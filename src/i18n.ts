// SPDX-License-Identifier: GPL-3.0-or-later
const Gettext = imports.gettext;
const GLib = imports.gi.GLib;

const DOMAIN = "adaptive-panel@mykesarria";

try {
    Gettext.bindtextdomain(DOMAIN, `${GLib.get_user_data_dir()}/locale`);
} catch (e) { }

function _(text: string): string {
    try {
        const translated = Gettext.dgettext(DOMAIN, text);
        return translated || text;
    } catch (e) {
        return text;
    }
}

var api = { DOMAIN, _ };
if (typeof module !== "undefined")
    module.exports = api;
