#!/usr/bin/python3
"""Adaptive Panel settings pages.

Since 2.7 panel options are stored per Cinnamon panel.  The regular JSON keys
remain as an editor bridge so Cinnamon's native settings widgets can still be
used, while ``panel-profiles-json`` is the runtime source of truth.

Each tab owns its own Gtk.ScrolledWindow and all panel-aware tabs share one
ProfileBridge.  Changing the selected panel therefore updates every tab without
making the panel profiles global again.  The 2.8 header also makes the current
panel explicit and provides safe reset actions.  The Janelas page remains global.
"""

import copy
import html
import json
from pathlib import Path

import gi
gi.require_version("Gtk", "3.0")
from gi.repository import Gtk, Gio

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

_PROFILE_FIELDS = {
    "normal-opacity": "normalOpacity",
    "adaptive-enabled": "adaptiveEnabled",
    "window-opacity": "windowOpacity",
    "touch-tolerance": "touchTolerance",
    "transition-duration": "transitionDuration",
    "custom-height-enabled": "customHeightEnabled",
    "panel-height": "panelHeight",
    "custom-width-enabled": "customWidthEnabled",
    "width-mode": "widthMode",
    "width-percent": "widthPercent",
    "width-pixels": "widthPixels",
    "content-padding": "contentPadding",
    "alignment": "alignment",
    "side-margin": "sideMargin",
    "edge-offset-enabled": "edgeOffsetEnabled",
    "edge-margin": "edgeMargin",
    "adaptive-attach-enabled": "adaptiveAttachEnabled",
    "adaptive-full-panel-enabled": "adaptiveFullPanelEnabled",
    "use-custom-color": "useCustomColor",
    "custom-color": "customColor",
    "rounded-corners-enabled": "roundedCornersEnabled",
    "corner-radius": "cornerRadius",
    "style-shadow-enabled": "styleShadowEnabled",
    "shadow-blur": "shadowBlur",
    "shadow-opacity": "shadowOpacity",
    "overlap-control-enabled": "overlapControlEnabled",
    "allow-window-overlap": "allowWindowOverlap",
    "custom-fullscreen-enabled": "customFullscreenEnabled",
    "fullscreen-behavior": "fullscreenBehavior",
}

_BRIDGES = {}


def _panel_sort_key(panel_id):
    try:
        return (0, int(panel_id))
    except (TypeError, ValueError):
        return (1, str(panel_id))


class ProfileBridge:
    VERSION = 1

    def __init__(self, settings, schema):
        self.settings = settings
        self.schema = schema
        self.loading_editor = False
        self.saving_profiles = False
        self.callbacks = []
        self.cinnamon = Gio.Settings.new("org.cinnamon")
        self._cinnamon_signal = self.cinnamon.connect(
            "changed::panels-enabled", self._on_panels_enabled_changed
        )

        self.settings.listen("panel-profiles-json", self._on_profiles_changed)
        self.settings.listen("selected-panel-id", self._on_selected_changed)
        for key in _PROFILE_FIELDS:
            self.settings.listen(key, self._on_editor_changed)

        self.doc = self._parse_document(self.settings.get_value("panel-profiles-json"))
        self._ensure_profiles(migrate=True)

    def subscribe(self, callback):
        self.callbacks.append(callback)
        callback()

    def _notify(self):
        for callback in list(self.callbacks):
            try:
                callback()
            except Exception:
                pass

    def _defaults(self):
        return {
            profile_key: copy.deepcopy(self.schema[setting_key].get("default"))
            for setting_key, profile_key in _PROFILE_FIELDS.items()
        }

    def _editor_values(self):
        return {
            profile_key: copy.deepcopy(self.settings.get_value(setting_key))
            for setting_key, profile_key in _PROFILE_FIELDS.items()
        }

    def _parse_document(self, raw):
        try:
            data = json.loads(raw) if isinstance(raw, str) and raw.strip() else {}
        except Exception:
            data = {}
        profiles = data.get("profiles") if isinstance(data, dict) else None
        if not isinstance(profiles, dict):
            profiles = {}
        normalized = {}
        defaults = self._defaults()
        for panel_id, source in profiles.items():
            if not isinstance(source, dict):
                source = {}
            values = source.get("values") if isinstance(source.get("values"), dict) else {}
            merged = copy.deepcopy(defaults)
            for key in merged:
                if key in values:
                    merged[key] = copy.deepcopy(values[key])
            position = source.get("lastPosition")
            if position not in ("top", "bottom"):
                position = None
            monitor = source.get("lastMonitor")
            try:
                monitor = int(monitor) if monitor is not None else None
            except (TypeError, ValueError):
                monitor = None
            normalized[str(panel_id)] = {
                "enabled": bool(source.get("enabled", False)),
                "lastMonitor": monitor,
                "lastPosition": position,
                "values": merged,
            }
        return {"version": self.VERSION, "profiles": normalized}

    def _serialize(self):
        return json.dumps(self.doc, ensure_ascii=False, separators=(",", ":"))

    def _save(self):
        raw = self._serialize()
        if raw == self.settings.get_value("panel-profiles-json"):
            return
        self.saving_profiles = True
        try:
            self.settings.set_value("panel-profiles-json", raw)
        finally:
            self.saving_profiles = False

    def _discover_panels(self):
        panels = []
        try:
            entries = self.cinnamon.get_strv("panels-enabled")
        except Exception:
            entries = []
        for entry in entries:
            parts = str(entry).split(":", 2)
            if len(parts) != 3:
                continue
            panel_id, monitor_text, position = parts
            if position not in ("top", "bottom"):
                # Adaptive Panel currently customizes horizontal panels only.
                continue
            try:
                monitor = int(monitor_text)
            except ValueError:
                continue
            panels.append({
                "id": str(panel_id),
                "monitor": monitor,
                "position": position,
                "present": True,
            })
        panels.sort(key=lambda panel: _panel_sort_key(panel["id"]))
        return panels

    def _ensure_profiles(self, migrate=False):
        discovered = self._discover_panels()
        profiles = self.doc["profiles"]
        changed = False
        migrate_legacy = not profiles
        legacy_values = self._editor_values()
        defaults = self._defaults()
        try:
            target_mode = self.settings.get_value("target-mode")
        except Exception:
            target_mode = "main"
        main_id = discovered[0]["id"] if discovered else None

        for panel in discovered:
            panel_id = panel["id"]
            if panel_id not in profiles:
                enabled = bool(migrate_legacy and (target_mode == "all" or panel_id == main_id))
                profiles[panel_id] = {
                    "enabled": enabled,
                    "lastMonitor": panel["monitor"],
                    "lastPosition": panel["position"],
                    "values": copy.deepcopy(legacy_values if enabled else defaults),
                }
                changed = True
            else:
                profile = profiles[panel_id]
                if profile.get("lastMonitor") != panel["monitor"]:
                    profile["lastMonitor"] = panel["monitor"]
                    changed = True
                if profile.get("lastPosition") != panel["position"]:
                    profile["lastPosition"] = panel["position"]
                    changed = True

        selected = str(self.settings.get_value("selected-panel-id") or "")
        if selected not in profiles:
            preferred = next((p["id"] for p in discovered if profiles.get(p["id"], {}).get("enabled")), None)
            selected = preferred or (discovered[0]["id"] if discovered else None)
            if selected is None and profiles:
                selected = sorted(profiles, key=_panel_sort_key)[0]
            if selected is not None:
                self.settings.set_value("selected-panel-id", str(selected))

        if changed or migrate_legacy:
            self._save()

        self._load_selected_into_editor()
        self._notify()

    def entries(self):
        discovered = {panel["id"]: panel for panel in self._discover_panels()}
        entries = []
        for panel_id in sorted(set(discovered) | set(self.doc["profiles"]), key=_panel_sort_key):
            panel = discovered.get(panel_id)
            profile = self.doc["profiles"].get(panel_id, {})
            if panel:
                position = "Superior" if panel["position"] == "top" else "Inferior"
                label = f"Painel {panel_id} · {position} · Monitor {panel['monitor'] + 1}"
                entries.append((panel_id, label, True))
            else:
                position = profile.get("lastPosition")
                monitor = profile.get("lastMonitor")
                details = []
                if position in ("top", "bottom"):
                    details.append("Superior" if position == "top" else "Inferior")
                if isinstance(monitor, int):
                    details.append(f"Monitor {monitor + 1}")
                suffix = (" · " + " · ".join(details)) if details else ""
                entries.append((panel_id, f"Painel {panel_id}{suffix} · não encontrado", False))
        return entries

    def selected_id(self):
        selected = str(self.settings.get_value("selected-panel-id") or "")
        return selected if selected in self.doc["profiles"] else None

    def selected_profile(self):
        selected = self.selected_id()
        return self.doc["profiles"].get(selected) if selected else None

    def select(self, panel_id):
        panel_id = str(panel_id)
        if panel_id not in self.doc["profiles"]:
            return
        if self.settings.get_value("selected-panel-id") != panel_id:
            self.settings.set_value("selected-panel-id", panel_id)
        else:
            self._load_selected_into_editor()
            self._notify()

    def set_enabled(self, enabled):
        profile = self.selected_profile()
        if profile is None or profile.get("enabled") == bool(enabled):
            return
        profile["enabled"] = bool(enabled)
        self._save()
        self._notify()

    def copy_from(self, source_id):
        selected = self.selected_id()
        source_id = str(source_id)
        if not selected or source_id not in self.doc["profiles"] or selected == source_id:
            return False
        destination = self.doc["profiles"][selected]
        source = self.doc["profiles"][source_id]
        destination["values"] = copy.deepcopy(source["values"])
        # Activation and panel identity deliberately remain independent.
        self._save()
        self._load_selected_into_editor()
        self._notify()
        return True

    def reset_selected(self):
        profile = self.selected_profile()
        if profile is None:
            return False
        profile["enabled"] = False
        profile["values"] = self._defaults()
        self._save()
        self._load_selected_into_editor()
        self._notify()
        return True

    def reset_all(self):
        if not self.doc.get("profiles"):
            return False
        defaults = self._defaults()
        changed = False
        for profile in self.doc["profiles"].values():
            if profile.get("enabled") or profile.get("values") != defaults:
                changed = True
            profile["enabled"] = False
            profile["values"] = copy.deepcopy(defaults)
        if not changed:
            return False
        self._save()
        self._load_selected_into_editor()
        self._notify()
        return True

    def selected_descriptor(self):
        selected = self.selected_id()
        if selected is None:
            return ("Nenhum painel selecionado", "Selecione ou crie um painel no Cinnamon.", False)
        profile = self.selected_profile() or {}
        for panel_id, label, present in self.entries():
            if panel_id == selected:
                status = "Personalização ativa" if profile.get("enabled") else "Controle nativo do Cinnamon"
                if not present:
                    status = f"{status} · painel não encontrado"
                return (f"Editando {label}", status, present)
        return (f"Editando Painel {selected}", "Perfil salvo", False)

    def _load_selected_into_editor(self):
        profile = self.selected_profile()
        if profile is None:
            return
        values = profile.get("values", {})
        self.loading_editor = True
        try:
            for setting_key, profile_key in _PROFILE_FIELDS.items():
                if profile_key not in values:
                    continue
                wanted = copy.deepcopy(values[profile_key])
                if self.settings.get_value(setting_key) != wanted:
                    self.settings.set_value(setting_key, wanted)
        finally:
            self.loading_editor = False

    def _on_editor_changed(self, key, value):
        if self.loading_editor:
            return
        profile = self.selected_profile()
        if profile is None or key not in _PROFILE_FIELDS:
            return
        profile_key = _PROFILE_FIELDS[key]
        if profile["values"].get(profile_key) == value:
            return
        profile["values"][profile_key] = copy.deepcopy(value)
        self._save()
        self._notify()

    def _on_profiles_changed(self, key, value):
        if self.saving_profiles:
            return
        self.doc = self._parse_document(value)
        self._ensure_profiles(migrate=False)

    def _on_selected_changed(self, key, value):
        self._load_selected_into_editor()
        self._notify()

    def _on_panels_enabled_changed(self, *args):
        # New panels start native/disabled; removed panel profiles remain saved.
        self._ensure_profiles(migrate=False)


def _bridge_for(settings, schema):
    key = id(settings)
    bridge = _BRIDGES.get(key)
    if bridge is None:
        bridge = ProfileBridge(settings, schema)
        _BRIDGES[key] = bridge
    return bridge


class ScrollableSettingsPage(SettingsPage):
    """Settings page with independent scrolling and optional per-panel editor."""

    def __init__(self, page_info, settings):
        super().__init__()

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
        self._profile_aware = bool(page_info.get("profile-aware", False))
        self._updating_header = False
        self._bridge = _bridge_for(settings, self._schema) if self._profile_aware else None

        self._scroller = Gtk.ScrolledWindow()
        self._scroller.set_policy(Gtk.PolicyType.NEVER, Gtk.PolicyType.AUTOMATIC)
        self._scroller.set_hexpand(True)
        self._scroller.set_vexpand(True)
        self._scroller.set_overlay_scrolling(False)
        self._scroller.set_shadow_type(Gtk.ShadowType.NONE)

        self._content = SettingsPage()
        self._content.set_hexpand(True)
        self._content.set_vexpand(False)

        viewport = Gtk.Viewport()
        viewport.set_shadow_type(Gtk.ShadowType.NONE)
        viewport.add(self._content)
        self._scroller.add(viewport)
        self.pack_start(self._scroller, True, True, 0)

        if self._profile_aware:
            self._build_panel_header()
        self._build_sections()
        if self._bridge:
            self._bridge.subscribe(self._refresh_panel_header)

    def _load_schema(self):
        schema_path = Path(__file__).with_name("settings-schema.json")
        with schema_path.open("r", encoding="utf-8") as handle:
            return json.load(handle)

    def _row(self, label_text, control, tooltip=None):
        row = Gtk.Box(orientation=Gtk.Orientation.HORIZONTAL, spacing=16)
        row.set_hexpand(True)
        label = Gtk.Label(label=label_text)
        label.set_xalign(0)
        label.set_hexpand(True)
        if tooltip:
            label.set_tooltip_text(tooltip)
            control.set_tooltip_text(tooltip)
        row.pack_start(label, True, True, 0)
        row.pack_end(control, False, False, 0)
        return row

    def _build_panel_header(self):
        section = self._content.add_section("Painel selecionado")

        summary = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=3)
        summary.set_hexpand(True)
        summary.set_margin_top(4)
        summary.set_margin_bottom(4)
        self._selected_title = Gtk.Label()
        self._selected_title.set_xalign(0)
        self._selected_title.set_use_markup(True)
        self._selected_subtitle = Gtk.Label()
        self._selected_subtitle.set_xalign(0)
        self._selected_subtitle.get_style_context().add_class("dim-label")
        summary.pack_start(self._selected_title, False, False, 0)
        summary.pack_start(self._selected_subtitle, False, False, 0)
        section.add_row(summary)

        self._panel_combo = Gtk.ComboBoxText()
        self._panel_combo.set_hexpand(False)
        self._panel_combo.connect("changed", self._on_panel_combo_changed)
        section.add_row(self._row("Painel", self._panel_combo,
                                  "Escolha qual painel será editado nesta aba."))

        self._enabled_switch = Gtk.Switch()
        self._enabled_switch.set_valign(Gtk.Align.CENTER)
        self._enabled_switch.connect("notify::active", self._on_enabled_changed)
        section.add_row(self._row("Personalização", self._enabled_switch,
                                  "Desativada: este painel volta ao comportamento e à aparência nativos do Cinnamon."))

        copy_box = Gtk.Box(orientation=Gtk.Orientation.HORIZONTAL, spacing=8)
        self._copy_combo = Gtk.ComboBoxText()
        self._copy_button = Gtk.Button(label="Copiar")
        self._copy_button.connect("clicked", self._on_copy_clicked)
        copy_box.pack_start(self._copy_combo, False, False, 0)
        copy_box.pack_start(self._copy_button, False, False, 0)
        section.add_row(self._row("Copiar de", copy_box,
                                  "Copia aparência e comportamento; a ativação deste painel não é alterada."))

        reset_box = Gtk.Box(orientation=Gtk.Orientation.HORIZONTAL, spacing=8)
        self._reset_panel_button = Gtk.Button(label="Restaurar este painel")
        self._reset_panel_button.connect("clicked", self._on_reset_panel_clicked)
        self._reset_all_button = Gtk.Button(label="Restaurar todos")
        self._reset_all_button.connect("clicked", self._on_reset_all_clicked)
        reset_box.pack_start(self._reset_panel_button, False, False, 0)
        reset_box.pack_start(self._reset_all_button, False, False, 0)
        section.add_row(self._row("Restaurar", reset_box,
                                  "Restaura os valores padrão e desativa a personalização. A configuração global de janelas não é alterada."))

        section.add_row(Text("Somente este painel é editado nas abas Opacidade, Geometria, Estilo e Comportamento. Janelas é uma configuração global."))

    def _refresh_panel_header(self):
        if not self._bridge:
            return
        self._updating_header = True
        try:
            selected = self._bridge.selected_id()
            entries = self._bridge.entries()

            self._panel_combo.remove_all()
            active_index = -1
            for index, (panel_id, label, present) in enumerate(entries):
                self._panel_combo.append(panel_id, label)
                if panel_id == selected:
                    active_index = index
            if selected is not None:
                self._panel_combo.set_active_id(selected)
            elif active_index >= 0:
                self._panel_combo.set_active(active_index)

            profile = self._bridge.selected_profile()
            self._enabled_switch.set_active(bool(profile and profile.get("enabled")))
            self._enabled_switch.set_sensitive(profile is not None)
            title, subtitle, present = self._bridge.selected_descriptor()
            self._selected_title.set_markup(f"<b>{html.escape(title)}</b>")
            self._selected_subtitle.set_text(subtitle)
            self._reset_panel_button.set_sensitive(profile is not None)
            self._reset_all_button.set_sensitive(bool(entries))

            self._copy_combo.remove_all()
            first_source = None
            for panel_id, label, present in entries:
                if panel_id == selected:
                    continue
                self._copy_combo.append(panel_id, label)
                if first_source is None:
                    first_source = panel_id
            if first_source is not None:
                self._copy_combo.set_active_id(first_source)
            self._copy_combo.set_sensitive(first_source is not None)
            self._copy_button.set_sensitive(first_source is not None and profile is not None)
        finally:
            self._updating_header = False

    def _on_panel_combo_changed(self, combo):
        if self._updating_header or not self._bridge:
            return
        panel_id = combo.get_active_id()
        if panel_id:
            self._bridge.select(panel_id)

    def _on_enabled_changed(self, switch, pspec):
        if self._updating_header or not self._bridge:
            return
        self._bridge.set_enabled(switch.get_active())

    def _on_copy_clicked(self, button):
        if not self._bridge:
            return
        source = self._copy_combo.get_active_id()
        if source:
            self._bridge.copy_from(source)

    def _confirm_reset(self, title, message):
        parent = self.get_toplevel()
        dialog = Gtk.MessageDialog(
            transient_for=parent if isinstance(parent, Gtk.Window) else None,
            modal=True,
            message_type=Gtk.MessageType.WARNING,
            buttons=Gtk.ButtonsType.CANCEL,
            text=title,
        )
        dialog.format_secondary_text(message)
        dialog.add_button("Restaurar", Gtk.ResponseType.OK)
        destructive = dialog.get_widget_for_response(Gtk.ResponseType.OK)
        if destructive is not None:
            destructive.get_style_context().add_class("destructive-action")
        response = dialog.run()
        dialog.destroy()
        return response == Gtk.ResponseType.OK

    def _on_reset_panel_clicked(self, button):
        if not self._bridge:
            return
        title, _subtitle, _present = self._bridge.selected_descriptor()
        if self._confirm_reset(
            "Restaurar este painel?",
            f"{title} voltará aos valores padrão e a personalização será desativada. A configuração global de janelas será mantida.",
        ):
            self._bridge.reset_selected()

    def _on_reset_all_clicked(self, button):
        if not self._bridge:
            return
        if self._confirm_reset(
            "Restaurar todos os painéis?",
            "Todos os perfis de painel voltarão aos valores padrão e serão desativados. A configuração global de janelas será mantida.",
        ):
            self._bridge.reset_all()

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
