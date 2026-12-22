import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { WIDTH_RANGE } from '../src/core/editor.js';
import { clamp } from '../src/core/geometry.js';
import { GAP, MAX_DOT } from '../src/ui/tokens.js';
import {
    BAR_GAP,
    COLORS,
    DEFAULT_BUTTON_OPACITY,
    DEFAULT_TRANSLUCENCY,
    SWATCH_SIZE,
    TOOLS,
    buttonFill,
    tooltipText,
    STYLE_BAR,
    TOP_BAR,
} from '../src/ui/toolbarModel.js';
import { toolbarLayout } from '../src/ui/toolbarLayout.js';

class Actor {
    constructor(props = {}) {
        this.children = [];
        this.handlers = new Map();
        this.pseudo = new Set();
        this.eases = [];
        this.removedTransitions = [];
        this.reactive = true;
        this.visible = true;
        this.opacity = 255;
        this.scale_x = this.scale_y = 1;
        this._init(props);
        if (this.child) this.child.parent = this;
    }

    _init(props) {
        Object.assign(this, props);
    }
    add_child(child) {
        child.parent = this;
        this.children.push(child);
    }
    set_size(width, height) {
        Object.assign(this, { width, height });
    }
    get mapped() {
        return this.visible && (this.parent ? this.parent.mapped : Boolean(this._mapped));
    }
    get visible() {
        return this._visible;
    }
    set visible(value) {
        this._visible = value;
        this.emit('notify::visible');
    }
    get reactive() {
        return this._reactive;
    }
    set reactive(value) {
        this._reactive = value;
        this.emit('notify::reactive');
    }
    set_child_at_index(child, index) {
        this.children.splice(this.children.indexOf(child), 1);
        this.children.splice(index, 0, child);
    }
    connect(name, callback) {
        if (!this.handlers.has(name)) this.handlers.set(name, []);
        this.handlers.get(name).push(callback);
        return callback;
    }
    disconnect(callback) {
        for (const callbacks of this.handlers.values()) {
            const index = callbacks.indexOf(callback);
            if (index >= 0) callbacks.splice(index, 1);
        }
    }
    emit(name, ...args) {
        for (const callback of this.handlers.get(name) ?? []) callback(this, ...args);
    }
    add_style_pseudo_class(name) {
        this.pseudo.add(name);
    }
    remove_style_pseudo_class(name) {
        this.pseudo.delete(name);
    }
    get_preferred_width() {
        return [0, 760];
    }
    get_preferred_height() {
        return [0, 130];
    }
    show() {
        this.visible = true;
        this._mapped = true;
        this.emit('notify::mapped');
    }
    hide() {
        this.visible = false;
        this.emit('notify::mapped');
    }
    set_pivot_point(x, y) {
        this.pivot = [x, y];
    }
    set_scale(x, y) {
        this.scale = [x, y];
        this.scale_x = x;
        this.scale_y = y;
    }
    set_position(x, y) {
        this.position = [x, y];
    }
    ease(props) {
        this.eases.push({ ...props, fromScale: this.scale_x, fromOpacity: this.opacity });
        const { duration: _duration, delay: _delay, mode: _mode, ...target } = props;
        Object.assign(this, target);
    }
    remove_transition(property) {
        this.removedTransitions.push(property);
    }
}

// St.Button exposes `pressed` read-only; fake_release() is the only way to clear it.
class StButton extends Actor {
    get pressed() {
        return Boolean(this._pressed);
    }
    fake_release() {
        if (!this._pressed) return;
        this._pressed = false;
        this.emit('notify::pressed');
    }
}

class Surface extends Actor {
    _init(bar, capture) {
        Object.assign(this, { bar, capture });
        this.add_child(bar);
    }
    sync() {
        this.syncs = (this.syncs ?? 0) + 1;
    }
    setTranslucency(value) {
        this.translucency = value;
    }
    setRadius(factor) {
        this.radius = factor;
    }
    get_preferred_width() {
        return [0, (this.bar.orientation === 1 ? 60 : 760) * (this.radius ?? 1)];
    }
    get_preferred_height() {
        return [0, (this.bar.orientation === 1 ? 540 : 60) * (this.radius ?? 1)];
    }
}

function make(scale = 1, { animations = true, ...options } = {}) {
    const settings = new Actor({ enable_animations: animations });
    const context = {
        GObject: { registerClass: (_metadata, klass) => klass },
        GlassSurface: Surface,
        TOOLS,
        COLORS,
        WIDTH_RANGE,
        clamp,
        BAR_GAP,
        GAP,
        MAX_DOT,
        SWATCH_SIZE,
        DEFAULT_BUTTON_OPACITY,
        DEFAULT_TOOLBAR_SCALE: 100,
        applyToolbarScale: (_iconDir, _factor, scope) => {
            if (context.loaded.includes(scope)) return;
            context.loaded.length = 0;
            context.loaded.push(scope);
            context.loads.push(scope);
        },
        loaded: [],
        loads: [],
        DEFAULT_TRANSLUCENCY,
        buttonFill,
        toolbarLayout,
        tooltipText,
        TOP_BAR,
        STYLE_BAR,
        global: { stage: {} },
        Clutter: {
            Orientation: { VERTICAL: 1, HORIZONTAL: 0 },
            ActorAlign: { CENTER: 1, END: 2 },
            AnimationMode: { EASE_OUT_CUBIC: 6, EASE_OUT_BACK: 27 },
        },
        Gio: { icon_new_for_string: (value) => value },
        St: {
            BoxLayout: Actor,
            Widget: Actor,
            Button: StButton,
            Label: Actor,
            Icon: Actor,
            Bin: Actor,
            ThemeContext: { get_for_stage: () => ({ scale_factor: scale }) },
            Settings: { get: () => settings },
        },
    };
    const buttonSource = readFileSync(new URL('../src/ui/glassButton.js', import.meta.url), 'utf8')
        .replace(/^import\b[^;]*;\n/gm, '')
        .replace('export function animateScale', 'function animateScale')
        .replace('export const GlassButton', 'const GlassButton');
    const { GlassButton, animateScale } = vm.runInNewContext(
        `${buttonSource}\n({ GlassButton, animateScale });`,
        context,
    );
    const source = readFileSync(new URL('../src/ui/glassToolbar.js', import.meta.url), 'utf8')
        .replace(/^import\b[^;]*;\n/gm, '')
        .replace('export const GlassToolbar', 'const GlassToolbar');
    const GlassToolbar = vm.runInNewContext(`${source}\nGlassToolbar;`, {
        ...context,
        GlassButton,
        animateScale,
    });
    const tips = new Map();
    const toolbar = new GlassToolbar({
        iconDir: '/icons',
        capture: {},
        tooltip: { attach: (button, text, side) => tips.set(button, { text, side }) },
        ...options,
    });
    toolbar.hide();
    const signals = [];
    for (const name of [
        'tool-changed',
        'ink-changed',
        'size-changed',
        'gradient-changed',
        'undo',
        'redo',
        'copy',
        'save',
        'close',
    ]) {
        toolbar.connect(name, (_actor, ...args) => signals.push([name, ...args]));
    }
    return { toolbar, signals, tips, settings, loaded: context.loaded, loads: context.loads };
}

const names = (bar) =>
    bar.children.filter((actor) => actor.visible).map((actor) => actor.accessible_name ?? actor.style_class);

test('two glass bars follow tool, history, action and style order with bundled icons and tooltips', () => {
    const { toolbar, tips } = make(2);
    const [top, bottom] = toolbar.children.map((surface) => surface.bar);
    assert.ok(top.reactive && bottom.reactive);
    assert.deepEqual(names(top), [
        ...TOOLS.map((tool) => tool.name),
        'mirx-separator',
        'Undo',
        'Redo',
        'mirx-separator',
        'Save',
        'Cancel',
        'Copy',
    ]);
    assert.deepEqual(names(bottom), [
        'Red',
        'Yellow',
        'Green',
        'Blue',
        'Violet',
        'White',
        'Black',
        'mirx-separator',
        'Decrease width',
        'mirx-size',
        'Increase width',
        'mirx-separator',
        'Gradient',
    ]);
    for (const swatch of toolbar._inks.values()) {
        assert.equal(swatch.width, 60);
        assert.equal(swatch.height, 60);
    }
    for (const tool of TOOLS) {
        const button = toolbar._tools.get(tool.id);
        assert.equal(button.child.gicon, `/icons/${tool.icon}`);
        assert.equal(tips.get(button).side, 'above');
    }
    assert.equal(tips.get(toolbar._gradient).side(), 'below');
    assert.ok([...tips.keys()].every((button) => button.accessible_name));
});

test('setters update state without emitting and the primary action changes visibility and tips', () => {
    const { toolbar, signals, tips } = make();
    assert.ok([...toolbar._tools.values()].every((button) => !button.checked));
    toolbar.setTool('rectangle');
    assert.ok(toolbar._tools.get('rectangle').checked);
    toolbar.setTool(null);
    assert.ok([...toolbar._tools.values()].every((button) => !button.checked));
    toolbar.setInk('#0088ff');
    assert.ok(toolbar._inks.get('#0088ff').checked);
    toolbar.setSize(30);
    assert.equal(toolbar._sizeLabel.text, '30 px');
    assert.match(toolbar._dot.style, /width: 16px; height: 16px;.*#0088ff/);
    toolbar.setSize(5);
    assert.match(toolbar._dot.style, /width: 5px; height: 5px/);
    assert.equal(toolbar._dot.scale_x, 1);
    toolbar.setGradient(true);
    assert.equal(toolbar._gradient.checked, true);
    toolbar.setSizeSensitive(false);
    toolbar.setHistory(false, true);
    for (const button of [toolbar._minus, toolbar._plus, toolbar._undo]) {
        assert.equal(button.reactive, false);
        assert.equal(button.can_focus, false);
        assert.ok(button.pseudo.has('insensitive'));
    }
    assert.equal(toolbar._redo.reactive, true);
    assert.ok(toolbar._copyPill.visible && toolbar._saveIcon.visible);
    assert.equal(tips.get(toolbar._copyPill).text(), 'Copy (Ctrl+C, Enter)');
    assert.equal(tips.get(toolbar._saveIcon).text(), 'Save (Ctrl+S)');
    toolbar.setPrimaryAction('save');
    assert.ok(toolbar._savePill.visible && toolbar._copyIcon.visible);
    assert.ok(!toolbar._copyPill.visible && !toolbar._saveIcon.visible);
    assert.equal(tips.get(toolbar._savePill).text(), 'Save (Ctrl+S, Enter)');
    assert.equal(tips.get(toolbar._copyIcon).text(), 'Copy (Ctrl+C)');
    assert.deepEqual(signals, []);
});

test('click signals carry editor payloads and insensitive or boundary controls do nothing', () => {
    const { toolbar, signals } = make();
    toolbar._undo.emit('clicked');
    toolbar._redo.emit('clicked');
    toolbar._plus.emit('clicked');
    assert.deepEqual(signals, []);
    toolbar._tools.get('arrow').emit('clicked');
    toolbar._inks.get('#00cc66').emit('clicked');
    toolbar.setSizeSensitive(true);
    toolbar.setSize(30);
    toolbar._plus.emit('clicked');
    toolbar._minus.emit('clicked');
    toolbar.setSize(1);
    toolbar._minus.emit('clicked');
    toolbar._plus.emit('clicked');
    toolbar._gradient.emit('clicked');
    toolbar.setGradient(true);
    toolbar._gradient.emit('clicked');
    toolbar.setHistory(true, true);
    toolbar._undo.emit('clicked');
    toolbar._redo.emit('clicked');
    toolbar._copyPill.emit('clicked');
    toolbar._saveIcon.emit('clicked');
    toolbar.children[0].bar.children.find((actor) => actor.accessible_name === 'Cancel').emit('clicked');
    assert.deepEqual(signals, [
        ['tool-changed', 'arrow'],
        ['ink-changed', '#00cc66'],
        ['size-changed', 29],
        ['size-changed', 2],
        ['gradient-changed', true],
        ['gradient-changed', false],
        ['undo'],
        ['redo'],
        ['copy'],
        ['save'],
        ['close'],
    ]);
});

test('placement centres below or above, falls inside, clamps left and shrinks uniformly', () => {
    const { toolbar } = make();
    const [main, style] = toolbar._surfaces;
    const monitor = { x: 0, y: 0, width: 1000, height: 800 };
    const selection = { x: 400, y: 200, width: 200, height: 100 };
    toolbar.placeFor(selection, monitor);
    assert.deepEqual(main.position, [120, 312]);
    assert.deepEqual(style.position, [120, 382]);
    toolbar.placeFor({ ...selection, y: 650 }, monitor);
    assert.deepEqual(main.position, [120, 508]);
    toolbar.placeFor(monitor, monitor);
    assert.deepEqual(main.position, [120, 658]);
    toolbar.placeFor({ ...selection, x: 0 }, monitor);
    assert.deepEqual(main.position, [12, 312]);
    // A monitor too narrow for the bars gets smaller CSS lengths, not an image-like shrink.
    const small = { x: 1000, y: 100, width: 404, height: 400 };
    toolbar.placeFor(small, small);
    assert.equal(main.radius, 0.5);
    assert.deepEqual(main.scale, [1, 1]);
    assert.deepEqual(main.pivot, [0, 0]);
    toolbar.placeFor(selection, monitor);
    assert.equal(main.radius, 1, 'a monitor with room restores the requested size');
    assert.deepEqual(main.position, [120, 312]);
});

test('perpendicular layout puts the style bar on a vertical edge of the selection', () => {
    const { toolbar, signals, tips } = make();
    const [main, style] = toolbar._surfaces;
    const controls = [...style.bar.children];
    toolbar.setLayout(true);
    assert.equal(toolbar._sizeLabel.text, '3\npx');
    assert.equal(style.bar.orientation, 1);
    assert.equal(toolbar._sizeContent.orientation, 1);
    assert.equal(toolbar._styleSeparators[0].style_class, 'mirx-separator-vertical');
    assert.equal(main.bar.orientation, undefined);
    toolbar.setTranslucency(25);
    assert.equal(main.translucency, 25);
    assert.equal(style.translucency, 25);
    assert.equal(style.bar.children.length, controls.length);
    assert.ok(controls.every((control) => style.bar.children.includes(control)));
    const at = COLORS.length + 1;
    assert.deepEqual(style.bar.children.slice(at, at + 3), [
        toolbar._plus,
        toolbar._sizeIndicatorActor,
        toolbar._minus,
    ]);
    const monitor = { x: 0, y: 0, width: 1000, height: 800 };
    toolbar.placeFor({ x: 100, y: 100, width: 300, height: 300 }, monitor);
    // The bars cannot sit side by side here, so both get smaller until neither covers the other.
    assert.ok(main.radius < 1);
    assert.ok(style.position[1] + 540 * style.radius <= main.position[1]);
    assert.equal(tips.get(toolbar._gradient).side(), 'right');
    toolbar.placeFor({ x: 600, y: 100, width: 390, height: 300 }, monitor);
    assert.equal(tips.get(toolbar._gradient).side(), 'left');
    assert.equal(style.position[0], 600 - 12 - 60 * style.radius);
    toolbar.setLayout(false);
    assert.equal(toolbar._sizeLabel.text, '3 px');
    assert.deepEqual(style.bar.children, controls);
    assert.equal(style.bar.orientation, 0);
    assert.equal(tips.get(toolbar._gradient).side(), 'below');
    assert.deepEqual(signals, []);
});

const animationMonitor = { x: 0, y: 0, width: 1000, height: 800 };
const animationSelection = { x: 400, y: 200, width: 200, height: 100 };

test('entrance uses staggered opacity only and restarts only for a new placement after hiding', () => {
    const { toolbar } = make();
    const [main, style] = toolbar._surfaces;
    toolbar.placeFor(animationSelection, animationMonitor);
    for (const [index, surface] of toolbar._surfaces.entries()) {
        assert.equal(surface.eases.length, 1);
        assert.equal(surface.eases[0].fromOpacity, 0);
        assert.equal(surface.eases[0].opacity, 255);
        assert.equal(surface.eases[0].duration, 150);
        assert.equal(surface.eases[0].delay, index * 30);
        assert.equal(surface.eases[0].scale_x, undefined);
        assert.deepEqual(surface.scale, [1, 1]);
    }
    toolbar.placeFor({ ...animationSelection, y: 300 }, animationMonitor);
    assert.equal(main.eases.length, 1);
    assert.equal(style.eases.length, 1);

    main.opacity = 100;
    style.opacity = 50;
    toolbar.hide();
    toolbar.show(); // Export restores visibility directly.
    assert.equal(main.opacity, 255);
    assert.equal(style.opacity, 255);
    assert.equal(main.eases.length, 1);
    assert.ok(style.removedTransitions.includes('opacity'));

    toolbar.hide();
    toolbar.placeFor(animationSelection, animationMonitor);
    assert.equal(main.eases.length, 2);
    assert.equal(style.eases.length, 2);
});

test('control feedback preserves click regions and stable refreshes do not restart transitions', () => {
    const { toolbar, signals } = make();
    toolbar.placeFor(animationSelection, animationMonitor);
    const blue = toolbar._inks.get('#0088ff');
    const arrow = toolbar._tools.get('arrow');
    blue.hover = true;
    blue.emit('notify::hover');
    assert.equal(blue.child.eases.at(-1).scale_x, 1.08);
    assert.equal(blue.child.eases.at(-1).duration, 120);
    assert.equal(blue.scale_x, 1);
    blue._pressed = true;
    blue.emit('notify::pressed');
    assert.equal(blue.child.scale_x, 0.92);
    blue._pressed = false;
    blue.emit('notify::pressed');
    assert.equal(blue.child.eases.at(-1).duration, 100);
    assert.equal(blue.child.eases.at(-1).scale_x, 1.08);
    toolbar.setInk('#0088ff');
    assert.equal(blue.child.eases.at(-1).duration, 150);
    assert.equal(blue.child.eases.at(-1).fromScale, 1.08 * 0.88);
    blue.hover = false;
    blue.emit('notify::hover');
    assert.equal(blue.child.eases.at(-1).scale_x, 1);

    toolbar.setTool('arrow');
    assert.equal(arrow.child.eases.at(-1).fromScale, 0.88);
    assert.equal(arrow.child.eases.at(-1).duration, 150);
    const toolEases = arrow.child.eases.length;
    const colorEases = blue.child.eases.length;
    toolbar.setTool('arrow');
    toolbar.setInk('#0088ff');
    assert.equal(arrow.child.eases.length, toolEases);
    assert.equal(blue.child.eases.length, colorEases);
    toolbar.setTool('rectangle');
    assert.equal(arrow.child.eases.at(-1).scale_x, 1);
    assert.deepEqual(signals, []);

    toolbar.setHistory(true, false);
    toolbar._undo._pressed = true;
    toolbar._undo.emit('notify::pressed');
    toolbar._undo._pressed = false;
    toolbar._undo.emit('notify::pressed');
    const undoTransitions = toolbar._undo.child.removedTransitions.length;
    toolbar.setHistory(true, false);
    assert.equal(toolbar._undo.child.removedTransitions.length, undoTransitions);
    toolbar.setHistory(false, false);
    assert.equal(toolbar._undo.child.scale_x, 1);
    toolbar._undo._pressed = true;
    toolbar._undo.emit('notify::pressed');
    assert.equal(toolbar._undo.child.scale_x, 1);

    toolbar.setSizeSensitive(true);
    toolbar._plus._pressed = true;
    toolbar._plus.emit('notify::pressed');
    toolbar._plus._pressed = false;
    toolbar._plus.emit('notify::pressed');
    const sizeTransitions = toolbar._plus.child.removedTransitions.length;
    toolbar.setSizeSensitive(true);
    assert.equal(toolbar._plus.child.removedTransitions.length, sizeTransitions);

    toolbar._copyPill._pressed = true;
    toolbar._copyPill.emit('notify::pressed');
    assert.equal(toolbar._copyPill.child.scale_x, 0.92);
    toolbar._copyPill.emit('clicked');
    assert.deepEqual(signals, [['copy']]);
});

test('width dot maintains a fixed slot and only changes scale when the capped diameter changes', () => {
    const { toolbar } = make();
    toolbar.placeFor(animationSelection, animationMonitor);
    toolbar.setSize(7);
    // Drawn at the new size; the ease starts at the old/new ratio and always rests at 1.
    assert.match(toolbar._dot.style, /width: 7px; height: 7px;/);
    assert.equal(toolbar._dot.eases.at(-1).fromScale, 3 / 7);
    assert.equal(toolbar._dot.eases.at(-1).scale_x, 1);
    assert.equal(toolbar._dot.eases.at(-1).duration, 120);
    assert.equal(toolbar._sizeLabel.text, '7 px');
    assert.match(toolbar._sizeContent.children[0].style, /width: 16px; height: 16px;/);
    toolbar.setSize(17);
    assert.equal(toolbar._dot.eases.at(-1).scale_x, 1);
    const count = toolbar._dot.eases.length;
    toolbar.setSize(24);
    toolbar.setInk('#00cc66');
    assert.equal(toolbar._dot.eases.length, count);
    assert.match(toolbar._dot.style, /#00cc66/);
    assert.equal(toolbar._sizeLabel.text, '24 px');
});

test('reduced motion settles running transitions and subsequent feedback immediately', () => {
    const { toolbar, settings } = make();
    toolbar.placeFor(animationSelection, animationMonitor);
    const main = toolbar._surfaces[0];
    const green = toolbar._inks.get('#00cc66');
    green.hover = true;
    green.emit('notify::hover');
    toolbar.setSize(8);
    main.opacity = 120;
    toolbar._dot.scale_x = 0.4;
    green.child.scale_x = 1.04;
    settings.enable_animations = false;
    settings.emit('notify::enable-animations');
    assert.equal(main.opacity, 255);
    assert.equal(toolbar._dot.scale_x, 1);
    assert.equal(green.child.scale_x, 1.08);
    assert.ok(green.child.removedTransitions.includes('scale-x'));

    const count = green.child.eases.length;
    green._pressed = true;
    green.emit('notify::pressed');
    assert.equal(green.child.scale_x, 0.92);
    green._pressed = false;
    green.emit('notify::pressed');
    toolbar.setInk('#00cc66');
    assert.equal(green.child.scale_x, 1.08);
    assert.equal(green.child.eases.length, count);
    toolbar.setSize(4);
    assert.match(toolbar._dot.style, /width: 4px; height: 4px;/);
    assert.equal(toolbar._dot.scale_x, 1);
    toolbar.hide();
    toolbar.placeFor(animationSelection, animationMonitor);
    assert.equal(main.eases.length, 1);
    assert.equal(main.opacity, 255);
    toolbar.emit('destroy');
    assert.equal(settings.handlers.get('notify::enable-animations').length, 0);
    assert.equal(toolbar.handlers.get('notify::visible').length, 0);

    const reduced = make(1, { animations: false }).toolbar;
    reduced.placeFor(animationSelection, animationMonitor);
    assert.ok(reduced._surfaces.every((surface) => surface.opacity === 255 && surface.eases.length === 0));
});

test('setButtonOpacity applies inline glass fill to active controls and reacts to hover and pressed', () => {
    const { toolbar } = make();
    const arrow = toolbar._tools.get('arrow');
    const rectangle = toolbar._tools.get('rectangle');
    // Default state: copy pill filled, insensitive step buttons, unchecked tool and gradient cleared.
    assert.equal(toolbar._copyPill.style, 'background-color: rgba(255, 255, 255, 0.28);');
    assert.equal(toolbar._savePill.style, undefined);
    assert.equal(toolbar._minus.style, '');
    assert.equal(toolbar._plus.style, '');
    assert.equal(arrow.style, undefined);
    assert.equal(toolbar._gradient.style, undefined);

    // Enable step buttons, check a tool and gradient.
    toolbar.setSizeSensitive(true);
    toolbar.setTool('arrow');
    toolbar.setGradient(true);
    assert.equal(toolbar._minus.style, 'background-color: rgba(255, 255, 255, 0.28);');
    assert.equal(toolbar._plus.style, 'background-color: rgba(255, 255, 255, 0.28);');
    assert.equal(arrow.style, 'background-color: rgba(255, 255, 255, 0.28);');
    assert.equal(rectangle.style, undefined);
    assert.equal(toolbar._gradient.style, 'background-color: rgba(255, 255, 255, 0.28);');

    // Update opacity and check hover/pressed alphas including copyPressed.
    toolbar.setButtonOpacity(40);
    assert.equal(toolbar._minus.style, 'background-color: rgba(255, 255, 255, 0.4);');
    assert.equal(toolbar._plus.style, 'background-color: rgba(255, 255, 255, 0.4);');
    assert.equal(arrow.style, 'background-color: rgba(255, 255, 255, 0.4);');
    assert.equal(toolbar._gradient.style, 'background-color: rgba(255, 255, 255, 0.4);');
    assert.equal(toolbar._copyPill.style, 'background-color: rgba(255, 255, 255, 0.4);');

    arrow.hover = true;
    arrow.emit('notify::hover');
    assert.equal(arrow.style, 'background-color: rgba(255, 255, 255, 0.48);');
    arrow._pressed = true;
    arrow.emit('notify::pressed');
    assert.equal(arrow.style, 'background-color: rgba(255, 255, 255, 0.56);');
    arrow._pressed = false;
    arrow.hover = false;
    arrow.emit('notify::pressed');
    assert.equal(arrow.style, 'background-color: rgba(255, 255, 255, 0.4);');

    toolbar._copyPill.hover = true;
    toolbar._copyPill.emit('notify::hover');
    assert.equal(toolbar._copyPill.style, 'background-color: rgba(255, 255, 255, 0.48);');
    toolbar._copyPill._pressed = true;
    toolbar._copyPill.emit('notify::pressed');
    assert.equal(toolbar._copyPill.style, 'background-color: rgba(255, 255, 255, 0.32);');
    toolbar._copyPill._pressed = false;
    toolbar._copyPill.hover = false;
    toolbar._copyPill.emit('notify::pressed');

    // Disabling step buttons or unchecking clears inline style.
    toolbar.setSizeSensitive(false);
    assert.equal(toolbar._minus.style, '');
    assert.equal(toolbar._plus.style, '');
    toolbar._minus.hover = true;
    toolbar._minus.emit('notify::hover');
    assert.equal(toolbar._minus.style, '');
    toolbar.setTool('rectangle');
    assert.equal(arrow.style, '');
    assert.equal(rectangle.style, 'background-color: rgba(255, 255, 255, 0.4);');
    toolbar.setGradient(false);
    assert.equal(toolbar._gradient.style, '');
    toolbar.setPrimaryAction('save');
    assert.equal(toolbar._copyPill.style, '');
    assert.equal(toolbar._savePill.style, 'background-color: rgba(255, 255, 255, 0.4);');

    // Calling setButtonOpacity with the same effective value is a no-op.
    let styleWrites = 0;
    const descriptor = Object.getOwnPropertyDescriptor(toolbar._savePill, 'style');
    let savedStyle = toolbar._savePill.style;
    Object.defineProperty(toolbar._savePill, 'style', {
        configurable: true,
        get: () => savedStyle,
        set: (value) => {
            styleWrites += 1;
            savedStyle = value;
        },
    });
    toolbar.setButtonOpacity(40);
    assert.equal(styleWrites, 0);
    if (descriptor) Object.defineProperty(toolbar._savePill, 'style', descriptor);
    else {
        delete toolbar._savePill.style;
        toolbar._savePill.style = savedStyle;
    }
});

const base = { tool: null, ink: '#ff0000', size: 3, primaryAction: 'copy' };

test('the toolbar size is applied to real lengths, loaded once per size, and kept across destroy', () => {
    const { toolbar, loaded, loads } = make(2, { scale: 150 });
    assert.deepEqual(loads, ['mirx-scale-150']);
    for (const swatch of toolbar._inks.values()) assert.equal(swatch.width, 90);
    toolbar.sync({ ...base, scale: 100 });
    for (const swatch of toolbar._inks.values()) assert.equal(swatch.width, 60);
    toolbar.sync({ ...base, scale: 150 });
    assert.deepEqual(loads, ['mirx-scale-150']);
    toolbar.sync({ ...base, scale: 70 });
    assert.deepEqual(loads, ['mirx-scale-150', 'mirx-scale-70']);
    toolbar.emit('destroy');
    assert.deepEqual([...loaded], ['mirx-scale-70']);
});

test('a vertical style bar never covers the main bar, even when the monitor is short', () => {
    const monitor = { x: 0, y: 0, width: 1720, height: 720 };
    const main = { width: 1000, height: 82 };
    const style = { width: 82, height: 690 };
    for (const x of [0, 200, 700, 1300]) {
        const selection = { x, y: 50, width: 400, height: 400 };
        const layout = toolbarLayout(selection, monitor, main, style, true, 12, 10);
        const k = layout.scale;
        const apart =
            layout.style.x >= layout.main.x + main.width * k ||
            layout.style.x + style.width * k <= layout.main.x ||
            layout.style.y >= layout.main.y + main.height * k ||
            layout.style.y + style.height * k <= layout.main.y;
        assert.ok(apart, `bars overlap for a selection at x=${x}: ${JSON.stringify(layout)}`);
    }
});
