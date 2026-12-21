#!/usr/bin/python3
"""Scrollable settings page for Adaptive Panel.

Cinnamon's stock xlet settings builder places SettingsPage objects directly in a
Gtk.Stack.  The page itself is not scrollable, so short windows can hide rows and
the surrounding view can make tabs appear to share a scroll position.  This
custom page gives every tab its own Gtk.ScrolledWindow/adjustment while still
using Cinnamon's native JSON settings widgets.
"""

import json
from pathlib import Path

import gi
gi.require_version("Gtk", "3.0")
from gi.repository import Gtk

from xapp.GSettingsWidgets import SettingsPage, Text
from bin.JsonSettingsWidgets import *  # Cinnamon's native JSON-backed widgets


_WIDGET_TYPES = {
    "entry": "JSONSettingsEntry",
    "textview": "JSONSettingsTextView",
    "checkbox": "JSONSettingsSwitch",
    "switch": "JSONSettingsSwitch",
    "spinbutton": "JSONSettingsSpinButton",
    "filechooser": "JSONSettingsFileChooser",
    "scale": "JSONSettingsRange",
    "radiogroup": "JSONSettingsComboBox",
    "combobox": "JSONSettingsComboBox",
    "colorchooser": "JSONSettingsColorChooser",
    "fontchooser": "JSONSettingsFontButton",
    "soundfilechooser": "JSONSettingsSoundFileChooser",
    "iconfilechooser": "JSONSettingsIconChooser",
    "datechooser": "JSONSettingsDateChooser",
    "timechooser": "JSONSettingsTimeChooser",
    "keybinding": "JSONSettingsKeybinding",
    "list": "JSONSettingsList",
}


class ScrollableSettingsPage(SettingsPage):
    """A SettingsPage whose content scrolls independently from other tabs."""

    def __init__(self, page_info, settings):
        super().__init__()

        # The outer object must remain a SettingsPage for xlet-settings.py.
        # Remove its stock page margins; the inner SettingsPage keeps Cinnamon's
        # normal spacing and visual appearance.
        for setter in (
            self.set_margin_start,
            self.set_margin_end,
            self.set_margin_top,
            self.set_margin_bottom,
        ):
            setter(0)
        self.set_spacing(0)
        self.set_hexpand(True)
        self.set_vexpand(True)

        self._settings = settings
        self._page_info = page_info
        self._schema = self._load_schema()
        self._layout = self._schema["layout"]

        self._scroller = Gtk.ScrolledWindow()
        self._scroller.set_policy(Gtk.PolicyType.NEVER, Gtk.PolicyType.AUTOMATIC)
        self._scroller.set_hexpand(True)
        self._scroller.set_vexpand(True)
        self._scroller.set_overlay_scrolling(False)
        self._scroller.set_shadow_type(Gtk.ShadowType.NONE)

        self._content = SettingsPage()
        self._content.set_hexpand(True)
        self._content.set_vexpand(False)

        # SettingsPage is a Gtk.Box, so it needs a viewport inside a
        # Gtk.ScrolledWindow.  Each custom page owns a separate adjustment.
        viewport = Gtk.Viewport()
        viewport.set_shadow_type(Gtk.ShadowType.NONE)
        viewport.add(self._content)
        self._scroller.add(viewport)
        self.pack_start(self._scroller, True, True, 0)

        self._build_sections()

    def _load_schema(self):
        schema_path = Path(__file__).with_name("settings-schema.json")
        with schema_path.open("r", encoding="utf-8") as handle:
            return json.load(handle)

    def _build_sections(self):
        for section_key in self._page_info.get("sections", []):
            section_def = self._layout[section_key]

            if "dependency" in section_def:
                revealer = JSONSettingsRevealer(
                    self._settings, section_def["dependency"]
                )
                section = self._content.add_reveal_section(
                    section_def["title"], revealer=revealer
                )
            else:
                section = self._content.add_section(section_def["title"])

            for key in section_def.get("keys", []):
                item = self._schema[key]
                widget = self._create_widget(key, item)
                if widget is None:
                    continue

                if "dependency" in item:
                    revealer = JSONSettingsRevealer(
                        self._settings, item["dependency"]
                    )
                    section.add_reveal_row(widget, revealer=revealer)
                else:
                    section.add_row(widget)

    def _create_widget(self, key, item):
        settings_type = item.get("type")

        if settings_type == "label":
            return Text(item.get("description", ""))

        class_name = _WIDGET_TYPES.get(settings_type)
        if class_name is None:
            return None

        widget_class = globals().get(class_name)
        if widget_class is None:
            return None

        return widget_class(key, self._settings, item)
