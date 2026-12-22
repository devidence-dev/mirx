import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import { WIDTH_RANGE, normalizeAppearance } from '../src/core/editor.js';
import { COLORS } from '../src/core/palette.js';
import { readAppearance, readToolbarAppearance } from '../src/platform/appearanceSettings.js';
import {
    DEFAULT_BUTTON_OPACITY,
    DEFAULT_TOOLBAR_SCALE,
    DEFAULT_TRANSLUCENCY,
    MAX_TOOLBAR_SCALE,
    MIN_TOOLBAR_SCALE,
} from '../src/ui/toolbarModel.js';

const schema = readFileSync('schemas/org.gnome.shell.extensions.mirx.gschema.xml', 'utf8');

test('toolbar settings default to parallel bars and the original glass appearance', () => {
    assert.match(schema, /<key name="toolbar-translucency" type="i"><range min="0" max="100"\/><default>80<\/default>/);
    assert.match(
        schema,
        /<key name="toolbar-button-opacity" type="i"><range min="0" max="100"\/><default>28<\/default><summary>Toolbar button highlight opacity \(percent\)<\/summary><\/key>/,
    );
    assert.match(schema, /<key name="toolbar-perpendicular" type="b"><default>false<\/default>/);
});

test('default-width schema range matches WIDTH_RANGE', () => {
    const match = schema.match(/<key name="default-width" type="i"><range min="(\d+)" max="(\d+)"\/>/);
    assert.ok(match, 'default-width range missing from gschema');
    assert.equal(Number(match[1]), WIDTH_RANGE.min);
    assert.equal(Number(match[2]), WIDTH_RANGE.max);
});

test('toolbar-scale schema range and default match the toolbar scale constants', () => {
    const match = schema.match(
        /<key name="toolbar-scale" type="i"><range min="(\d+)" max="(\d+)"\/><default>(\d+)<\/default>/,
    );
    assert.ok(match, 'toolbar-scale range or default missing from gschema');
    assert.equal(Number(match[1]), MIN_TOOLBAR_SCALE);
    assert.equal(Number(match[2]), MAX_TOOLBAR_SCALE);
    assert.equal(Number(match[3]), DEFAULT_TOOLBAR_SCALE);
});

test('default-color schema default matches COLORS[0][0]', () => {
    const match = schema.match(/<key name="default-color" type="s"><default>'([^']+)'<\/default>/);
    assert.ok(match, 'default-color default missing from gschema');
    assert.equal(match[1], COLORS[0][0]);
});

class Widget {
    constructor(props = {}) {
        Object.assign(this, props);
        this.children = [];
        this.callbacks = {};
    }
    add(child) {
        this.children.push(child);
    }
    add_suffix(child) {
        this.add(child);
    }
    connect(signal, callback) {
        this.callbacks[signal] = callback;
    }
    emit(signal) {
        this.callbacks[signal]?.();
    }
    set_size_request() {}
    add_mark() {}
    set_draw_value() {}
    set_value_pos() {}
    set_format_value_func() {}
    set_value(value) {
        this.value = value;
        this.emit('value-changed');
    }
    get_value() {
        return this.value;
    }
}

test('toolbar settings controls and preview synchronize through GSettings', () => {
    const values = {
        'toolbar-perpendicular': false,
        'toolbar-scale': DEFAULT_TOOLBAR_SCALE,
        'toolbar-translucency': DEFAULT_TRANSLUCENCY,
        'toolbar-button-opacity': DEFAULT_BUTTON_OPACITY,
        'enter-action': 'copy',
        'default-color': '#ff0000',
        'default-width': 3,
        'annotation-gradient': false,
        'tool-widths': {},
    };
    const listeners = new Map();
    const set = (key, value) => {
        values[key] = value;
        listeners.get(`changed::${key}`)?.();
        return true;
    };
    const settings = {
        get_boolean: (key) => values[key],
        get_int: (key) => values[key],
        get_string: (key) => values[key],
        get_value: (key) => ({ deep_unpack: () => values[key] }),
        set_boolean: set,
        set_int: set,
    };
    const previews = [];
    const source = readFileSync('prefs.js', 'utf8')
        .replace(/^import [\s\S]*?;\n/gm, '')
        .replace('export default class MirxPreferences', 'class MirxPreferences');
    const Preferences = vm.runInNewContext(`${source}\nMirxPreferences;`, {
        ExtensionPreferences: class {},
        Adw: { PreferencesPage: Widget, PreferencesGroup: Widget, SwitchRow: Widget, ActionRow: Widget },
        Gtk: {
            Scale: { new_with_range: () => new Widget() },
            Orientation: { HORIZONTAL: 0 },
            PositionType: { RIGHT: 0 },
            Align: { CENTER: 0 },
        },
        WIDTH_RANGE,
        normalizeAppearance,
        DEFAULT_BUTTON_OPACITY,
        DEFAULT_TOOLBAR_SCALE,
        MIN_TOOLBAR_SCALE,
        MAX_TOOLBAR_SCALE,
        DEFAULT_TRANSLUCENCY,
        readAppearance,
        readToolbarAppearance,
        createToolbarPreview: (_iconDir, initial) => {
            previews.push(initial);
            return { actor: new Widget(), update: (value) => previews.push(value) };
        },
    });
    const prefs = new Preferences();
    prefs.path = '/extension';
    const window = new Widget();
    prefs._addToolbarPage(window, settings, (signal, callback) => listeners.set(signal, callback));
    const [toggle, sliderRow, buttonOpacityRow] = window.children[0].children[0].children;
    const [slider] = sliderRow.children;
    const [buttonOpacitySlider] = buttonOpacityRow.children;
    assert.equal(toggle.active, false);
    assert.equal(slider.get_value(), 80);
    assert.equal(buttonOpacitySlider.get_value(), 28);
    assert.equal(previews.at(-1).perpendicular, false);
    assert.equal(previews.at(-1).buttonOpacity, 28);
    toggle.active = true;
    toggle.emit('notify::active');
    assert.equal(values['toolbar-perpendicular'], true);
    assert.equal(previews.at(-1).perpendicular, true);
    slider.set_value(24);
    assert.equal(values['toolbar-translucency'], 24);
    assert.equal(previews.at(-1).translucency, 24);
    settings.set_int('toolbar-translucency', 100);
    assert.equal(slider.get_value(), 100);
    assert.equal(previews.at(-1).translucency, 100);
    buttonOpacitySlider.set_value(50);
    assert.equal(values['toolbar-button-opacity'], 50);
    assert.equal(previews.at(-1).buttonOpacity, 50);
    buttonOpacitySlider.set_value(26);
    assert.equal(buttonOpacitySlider.get_value(), 28);
    assert.equal(values['toolbar-button-opacity'], 28);
    assert.equal(previews.at(-1).buttonOpacity, 28);
    settings.set_int('toolbar-button-opacity', 10);
    assert.equal(buttonOpacitySlider.get_value(), 10);
    assert.equal(previews.at(-1).buttonOpacity, 10);
    settings.set_int('toolbar-scale', 130);
    assert.equal(previews.at(-1).scale, 130);
    set('enter-action', 'save');
    assert.equal(previews.at(-1).primaryAction, 'save');
    set('default-color', '#0088ff');
    assert.equal(previews.at(-1).color, '#0088ff');
});
