import Adw from 'gi://Adw';
import Gdk from 'gi://Gdk';
import Gtk from 'gi://Gtk';
import { WIDTH_RANGE, normalizeAppearance } from './src/core/editor.js';
import { readAppearance, readToolbarAppearance } from './src/platform/appearanceSettings.js';
import {
    DEFAULT_BUTTON_OPACITY,
    DEFAULT_TOOLBAR_SCALE,
    DEFAULT_TRANSLUCENCY,
    MAX_TOOLBAR_SCALE,
    MIN_TOOLBAR_SCALE,
} from './src/ui/toolbarModel.js';
import { createToolbarPreview } from './src/ui/toolbarPreview.js';
import { ExtensionPreferences } from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

export default class MirxPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();
        window.set_default_size(760, 700);
        const signalIds = [];
        const watch = (signal, callback) => signalIds.push(settings.connect(signal, callback));
        window.connect('close-request', () => {
            for (const id of signalIds.splice(0)) settings.disconnect(id);
            return false;
        });
        const page = new Adw.PreferencesPage({ title: 'General', icon_name: 'preferences-system-symbolic' });
        const general = new Adw.PreferencesGroup({ title: 'Capture' });
        page.add(general);
        window.add(page);

        const shortcut = new Adw.ActionRow({ title: 'Keyboard shortcut' });
        const shortcutButton = new Gtk.Button({ valign: Gtk.Align.CENTER });
        const updateShortcut = () => {
            const value = settings.get_strv('capture-shortcut')[0];
            const [valid, key, mods] = Gtk.accelerator_parse(value ?? '');
            shortcutButton.label = valid ? Gtk.accelerator_get_label(key, mods) : 'Not set';
        };
        updateShortcut();
        watch('changed::capture-shortcut', updateShortcut);
        shortcutButton.connect('clicked', () => {
            const dialog = new Gtk.Dialog({ title: 'Change shortcut', transient_for: window, modal: true });
            dialog.add_button('Cancel', Gtk.ResponseType.CANCEL);
            const label = new Gtk.Label({
                label: 'Press a combination with Ctrl, Alt or Super.',
                margin_top: 24,
                margin_bottom: 24,
                margin_start: 24,
                margin_end: 24,
            });
            dialog.get_content_area().append(label);
            const controller = new Gtk.EventControllerKey({ propagation_phase: Gtk.PropagationPhase.CAPTURE });
            controller.connect('key-pressed', (_controller, keyval, _keycode, state) => {
                if (keyval === Gdk.KEY_Escape) {
                    dialog.close();
                    return true;
                }
                const modifiers = state & Gtk.accelerator_get_default_mod_mask();
                const required =
                    Gdk.ModifierType.CONTROL_MASK |
                    Gdk.ModifierType.ALT_MASK |
                    Gdk.ModifierType.SUPER_MASK |
                    Gdk.ModifierType.META_MASK;
                if (modifiers & required && Gtk.accelerator_valid(keyval, modifiers)) {
                    settings.set_strv('capture-shortcut', [Gtk.accelerator_name(keyval, modifiers)]);
                    dialog.close();
                } else {
                    label.label = 'Invalid combination. Use Ctrl, Alt or Super with another key.';
                }
                return true;
            });
            dialog.add_controller(controller);
            dialog.connect('response', () => dialog.close());
            dialog.present();
        });
        shortcut.add_suffix(shortcutButton);
        shortcut.activatable_widget = shortcutButton;
        general.add(shortcut);

        const addChoice = (title, key, values, labels) => {
            const row = new Adw.ComboRow({ title, model: Gtk.StringList.new(labels) });
            const update = () => {
                row.selected = Math.max(0, values.indexOf(settings.get_string(key)));
            };
            update();
            watch(`changed::${key}`, update);
            row.connect('notify::selected', () => settings.set_string(key, values[row.selected]));
            general.add(row);
        };
        addChoice('Enter action', 'enter-action', ['copy', 'save'], ['Copy', 'Save']);
        addChoice('Image format', 'format', ['PNG', 'JPG'], ['PNG', 'JPG']);

        const validFolder = (text) => text === '~' || text.startsWith('/') || text.startsWith('~/');
        const folder = new Adw.EntryRow({ title: 'Capture folder', show_apply_button: true });
        folder.text = settings.get_string('folder');
        folder.connect('changed', () => {
            if (validFolder(folder.text)) {
                folder.remove_css_class('error');
            } else {
                folder.add_css_class('error');
            }
        });
        folder.connect('apply', () => {
            if (validFolder(folder.text)) {
                settings.set_string('folder', folder.text);
            } else {
                window.add_toast(new Adw.Toast({ title: 'The folder must be ~ or start with / or ~/' }));
            }
        });
        watch('changed::folder', () => {
            if (folder.text !== settings.get_string('folder')) folder.text = settings.get_string('folder');
        });
        general.add(folder);

        const panelIcon = new Adw.SwitchRow({ title: 'Show icon in top bar' });
        panelIcon.active = settings.get_boolean('show-panel-icon');
        panelIcon.connect('notify::active', () => settings.set_boolean('show-panel-icon', panelIcon.active));
        watch('changed::show-panel-icon', () => {
            const visible = settings.get_boolean('show-panel-icon');
            if (panelIcon.active !== visible) panelIcon.active = visible;
        });
        general.add(panelIcon);

        const appearance = new Adw.PreferencesGroup({ title: 'Annotations' });
        page.add(appearance);
        const color = new Adw.EntryRow({ title: 'Color (hex, remembered from toolbar)' });
        color.text = settings.get_string('default-color');
        color.connect('changed', () => {
            if (/^#[0-9a-fA-F]{6}$/.test(color.text)) {
                settings.set_string('default-color', color.text);
                color.remove_css_class('error');
            } else {
                color.add_css_class('error');
            }
        });
        watch('changed::default-color', () => {
            if (color.text !== settings.get_string('default-color')) color.text = settings.get_string('default-color');
        });
        appearance.add(color);
        const width = new Adw.SpinRow({
            title: 'Default width for tools without a remembered size (px)',
            adjustment: new Gtk.Adjustment({
                lower: WIDTH_RANGE.min,
                upper: WIDTH_RANGE.max,
                step_increment: 1,
                page_increment: 5,
            }),
        });
        width.value = settings.get_int('default-width');
        width.connect('notify::value', () => settings.set_int('default-width', Math.round(width.value)));
        watch('changed::default-width', () => {
            width.value = settings.get_int('default-width');
        });
        appearance.add(width);

        this._addToolbarPage(window, settings, watch);
    }

    _addToolbarPage(window, settings, watch) {
        const page = new Adw.PreferencesPage({ title: 'Toolbar', icon_name: 'view-grid-symbolic' });
        const group = new Adw.PreferencesGroup({ title: 'Appearance' });
        page.add(group);
        window.add(page);

        const perpendicular = new Adw.SwitchRow({
            title: 'Perpendicular color bar',
            subtitle: 'Arrange the color and style controls at a right angle to the tools.',
        });
        const addPercentSlider = (title, key, defaultValue, min = 0, max = 100) => {
            const row = new Adw.ActionRow({ title });
            const scale = Gtk.Scale.new_with_range(Gtk.Orientation.HORIZONTAL, min, max, 1);
            scale.set_size_request(180, -1);
            scale.tooltip_text = title;
            scale.set_draw_value(true);
            scale.set_value_pos(Gtk.PositionType.RIGHT);
            scale.set_format_value_func((_scale, value) => `${Math.round(value)}%`);
            scale.add_mark(defaultValue, Gtk.PositionType.BOTTOM, 'Default');
            scale.valign = Gtk.Align.CENTER;
            scale.hexpand = true;
            scale.connect('value-changed', () => {
                let value = Math.round(scale.get_value());
                // Magnetic stop: values next to the default land exactly on it.
                if (Math.abs(value - defaultValue) <= 2) value = defaultValue;
                if (scale.get_value() !== value) scale.set_value(value);
                if (settings.get_int(key) !== value) settings.set_int(key, value);
            });
            row.add_suffix(scale);
            group.add(row);
            return scale;
        };
        group.add(perpendicular);
        const slider = addPercentSlider('Glass translucency', 'toolbar-translucency', DEFAULT_TRANSLUCENCY);
        const buttonOpacitySlider = addPercentSlider(
            'Button highlight',
            'toolbar-button-opacity',
            DEFAULT_BUTTON_OPACITY,
        );
        const sizeSlider = addPercentSlider(
            'Toolbar size',
            'toolbar-scale',
            DEFAULT_TOOLBAR_SCALE,
            MIN_TOOLBAR_SCALE,
            MAX_TOOLBAR_SCALE,
        );

        const sample = () => ({
            ...readToolbarAppearance(settings),
            primaryAction: settings.get_string('enter-action'),
            ...normalizeAppearance(readAppearance(settings)),
        });
        const preview = createToolbarPreview(`${this.path}/icons/tools`, sample());
        const previewGroup = new Adw.PreferencesGroup({ title: 'Preview' });
        previewGroup.add(preview.actor);
        page.add(previewGroup);
        const update = () => {
            const value = sample();
            perpendicular.active = value.perpendicular;
            slider.set_value(value.translucency);
            buttonOpacitySlider.set_value(value.buttonOpacity);
            sizeSlider.set_value(value.scale);
            preview.update(value);
        };
        update();
        perpendicular.connect('notify::active', () => {
            if (settings.get_boolean('toolbar-perpendicular') !== perpendicular.active)
                settings.set_boolean('toolbar-perpendicular', perpendicular.active);
        });
        for (const key of [
            'toolbar-perpendicular',
            'toolbar-translucency',
            'toolbar-button-opacity',
            'toolbar-scale',
            'enter-action',
            'default-color',
            'default-width',
            'annotation-gradient',
        ])
            watch(`changed::${key}`, update);
    }
}
