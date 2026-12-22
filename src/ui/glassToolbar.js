import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GObject from 'gi://GObject';
import St from 'gi://St';
import { WIDTH_RANGE } from '../core/editor.js';
import { clamp } from '../core/geometry.js';
import { GlassButton, animateScale } from './glassButton.js';
import { GlassSurface } from './glassSurface.js';
import {
    BAR_GAP,
    DEFAULT_BUTTON_OPACITY,
    DEFAULT_TOOLBAR_SCALE,
    DEFAULT_TRANSLUCENCY,
    GAP,
    MAX_DOT,
    SWATCH_SIZE,
} from './tokens.js';
import { toolbarLayout } from './toolbarLayout.js';
import { COLORS, STYLE_BAR, TOP_BAR, buttonFill, tooltipText } from './toolbarModel.js';
import { applyToolbarScale } from './toolbarTheme.js';

export const GlassToolbar = GObject.registerClass(
    {
        GTypeName: 'MirxGlassToolbar',
        Signals: {
            'tool-changed': { param_types: [GObject.TYPE_STRING] },
            'ink-changed': { param_types: [GObject.TYPE_STRING] },
            'size-changed': { param_types: [GObject.TYPE_INT] },
            'gradient-changed': { param_types: [GObject.TYPE_BOOLEAN] },
            undo: {},
            redo: {},
            copy: {},
            save: {},
            close: {},
        },
    },
    class GlassToolbar extends St.Widget {
        _init({
            iconDir,
            capture,
            tooltip,
            perpendicular = false,
            translucency = DEFAULT_TRANSLUCENCY,
            buttonOpacity = DEFAULT_BUTTON_OPACITY,
            scale: toolbarScale = DEFAULT_TOOLBAR_SCALE,
        }) {
            super._init({ style_class: 'mirx-toolbar' });
            this._styleSideName = 'below';
            this._iconDir = iconDir;
            this._tooltip = tooltip;
            this._settings = St.Settings.get();
            this._buttons = new Set();
            this._tools = new Map();
            this._inks = new Map();
            this._animationsEnabled = () => this._settings.enable_animations;
            const top = this._bar();
            for (const item of TOP_BAR) top.add_child(this._topItem(item));
            const bottom = this._bar();
            this._styleBar = bottom;
            this._styleSide = () => this._styleSideName;
            this._styleSeparators = [];
            for (const item of STYLE_BAR) bottom.add_child(this._styleItem(item));

            this._surfaces = [top, bottom].map((bar) => {
                const surface = new GlassSurface(bar, capture);
                surface.set_pivot_point(0, 0);
                this.add_child(surface);
                return surface;
            });
            this.setTool(null);
            this.setInk(COLORS[0][0]);
            this.setSize(3);
            this.setSizeSensitive(false);
            this.setGradient(false);
            this.setHistory(false, false);
            this.setPrimaryAction('copy');
            this.setLayout(perpendicular);
            this.setTranslucency(translucency);
            this.setButtonOpacity(buttonOpacity);
            this.setScale(toolbarScale);
            const settingsId = this._settings.connect('notify::enable-animations', () => {
                if (!this._settings.enable_animations) this._settleAnimations();
            });
            const visibilityId = this.connect('notify::visible', () => {
                if (!this.visible) this._settleAnimations();
            });
            this.connect('destroy', () => {
                this._settings.disconnect(settingsId);
                this.disconnect(visibilityId);
            });
        }

        vfunc_allocate(box) {
            super.vfunc_allocate(box);
            for (const surface of this._surfaces) surface.sync();
        }

        setTool(id) {
            if (this._tool === id) return;
            const previous = this._tools.get(this._tool);
            const next = this._tools.get(id);
            this._tool = id;
            if (previous) {
                previous.checked = false;
                previous.syncFill();
                previous.animateScale(120);
            }
            if (next) {
                next.checked = true;
                next.syncFill();
                next.animateScale(150, true);
            }
        }

        setInk(hex) {
            if (this._ink === hex) return;
            const previous = this._inks.get(this._ink);
            this._ink = hex;
            for (const [key, button] of this._inks) button.checked = key === hex;
            if (previous) previous.animateScale(120);
            if (this._inks.has(hex)) this._inks.get(hex).animateScale(150, true);
            this._styleDot();
        }

        _styleDot() {
            const slot = Math.round(MAX_DOT * (this._factor ?? 1));
            const side = Math.max(1, Math.round((slot * Math.min(this._size ?? MAX_DOT, MAX_DOT)) / MAX_DOT));
            this._dot.style = `width: ${side}px; height: ${side}px; border-radius: 999px; background-color: ${this._ink};`;
            this._dotSlot.style = `width: ${slot}px; height: ${slot}px;`;
        }

        setScale(percent) {
            if (this._requestedSize === percent) return;
            this._requestedSize = percent;
            this._applySize(percent);
        }

        _applySize(percent) {
            const factor = percent / 100;
            if (this._factor === factor) return;
            this._factor = factor;
            const scope = `mirx-scale-${percent}`;
            if (factor !== 1) applyToolbarScale(this._iconDir, factor, scope);
            this.style_class = factor === 1 ? 'mirx-toolbar' : `mirx-toolbar ${scope}`;
            const side = SWATCH_SIZE * factor * St.ThemeContext.get_for_stage(global.stage).scale_factor;
            for (const button of this._inks.values()) button.set_size(side, side);
            this._styleDot();
            for (const surface of this._surfaces) surface.setRadius(factor);
        }

        setSize(width) {
            const size = clamp(width, WIDTH_RANGE.min, WIDTH_RANGE.max);
            if (this._size === size) return;
            const oldDiameter = Math.min(this._size ?? 0, MAX_DOT);
            this._size = size;
            this._syncLabel();
            const diameter = Math.min(size, MAX_DOT);
            if (oldDiameter === diameter) return;
            this._styleDot();
            this._syncDot(120, oldDiameter / diameter);
        }

        _syncLabel() {
            if (this._size === undefined) return;
            this._sizeLabel.text = this._perpendicular ? `${this._size}\npx` : `${this._size} px`;
        }

        // The dot rests untransformed, so it is always drawn at its final size.
        _syncDot(duration, from = 1) {
            if (duration) this._dot.set_scale(from, from);
            animateScale(this._dot, 1, duration, this._settings.enable_animations);
        }

        _changeSize(delta) {
            const size = clamp(this._size + delta, WIDTH_RANGE.min, WIDTH_RANGE.max);
            if (this._sizeSensitive && size !== this._size) this.emit('size-changed', size);
        }

        setSizeSensitive(on) {
            this._sizeSensitive = on;
            this._minus.setSensitive(on);
            this._plus.setSensitive(on);
        }

        setGradient(on) {
            if (this._gradient.checked === on) return;
            this._gradient.checked = on;
            this._gradient.syncFill();
        }

        setHistory(canUndo, canRedo) {
            this._undo.setSensitive(canUndo);
            this._redo.setSensitive(canRedo);
        }

        setPrimaryAction(action) {
            if (this._primaryAction === action) return;
            this._primaryAction = action;
            const copy = action === 'copy';
            this._copyPill.visible = this._saveIcon.visible = copy;
            this._savePill.visible = this._copyIcon.visible = !copy;
            this._copyPill.syncFill();
            this._savePill.syncFill();
        }

        setLayout(perpendicular) {
            if (this._perpendicular === perpendicular) return;
            this._perpendicular = perpendicular;
            const orientation = perpendicular ? Clutter.Orientation.VERTICAL : Clutter.Orientation.HORIZONTAL;
            this._styleBar.orientation = orientation;
            this._styleBar.style_class = perpendicular ? 'mirx-glass mirx-glass-vertical' : 'mirx-glass';
            this._sizeContent.orientation = orientation;
            this._sizeIndicatorActor.style_class = perpendicular ? 'mirx-size mirx-size-vertical' : 'mirx-size';
            this._sizeLabel.style_class = perpendicular
                ? 'mirx-size-label mirx-size-label-vertical'
                : 'mirx-size-label';
            this._syncLabel();
            for (const separator of this._styleSeparators) {
                separator.style_class = perpendicular ? 'mirx-separator-vertical' : 'mirx-separator';
                separator.x_align = Clutter.ActorAlign.CENTER;
            }
            for (const button of [this._minus, this._plus, this._gradient]) button.x_align = Clutter.ActorAlign.CENTER;
            this._styleSideName = perpendicular ? 'right' : 'below';
            // A vertical bar reads upwards: + above the value, - below it.
            const first = COLORS.length + 1;
            const order = perpendicular
                ? [this._plus, this._sizeIndicatorActor, this._minus]
                : [this._minus, this._sizeIndicatorActor, this._plus];
            order.forEach((actor, i) => {
                this._styleBar.set_child_at_index(actor, first + i);
            });
        }

        setTranslucency(value) {
            if (this._translucency === value) return;
            this._translucency = value;
            for (const surface of this._surfaces) surface.setTranslucency(value);
        }

        setButtonOpacity(value) {
            const fill = buttonFill(value);
            if (this._buttonFill?.rest === fill.rest) return;
            this._buttonFill = fill;
            for (const button of this._buttons) button.setFill(fill);
        }

        sync(state) {
            this.setTool(state.tool);
            this.setInk(state.ink);
            this.setSize(state.size);
            this.setSizeSensitive(state.sizeSensitive);
            this.setGradient(state.gradient);
            this.setPrimaryAction(state.primaryAction);
            this.setHistory(state.canUndo, state.canRedo);
            if (state.perpendicular !== undefined) this.setLayout(state.perpendicular);
            if (state.translucency !== undefined) this.setTranslucency(state.translucency);
            if (state.buttonOpacity !== undefined) this.setButtonOpacity(state.buttonOpacity);
            if (state.scale !== undefined) this.setScale(state.scale);
        }

        placeFor(selection, monitor) {
            const entering = !this.visible && this._settings.enable_animations;
            if (entering) {
                for (const surface of this._surfaces) surface.opacity = 0;
            }
            this.show();
            const displayScale = St.ThemeContext.get_for_stage(global.stage).scale_factor;
            const size = (surface) => {
                const [, width] = surface.get_preferred_width(-1);
                const [, height] = surface.get_preferred_height(width);
                return { width, height };
            };
            const measure = () => this._surfaces.map(size);
            const arrange = ([main, style]) =>
                toolbarLayout(
                    selection,
                    monitor,
                    main,
                    style,
                    this._perpendicular,
                    GAP * displayScale,
                    BAR_GAP * displayScale * this._factor,
                );
            // Bars that do not fit get smaller CSS lengths, never an image-like shrink. Steps of 5% keep
            // the value stable between placements, so the stylesheet is not swapped for pixel rounding.
            const ratio = this._requestedSize / 100 / this._factor;
            const wanted = arrange(measure().map((s) => ({ width: s.width * ratio, height: s.height * ratio }))).scale;
            this._applySize(
                wanted < 1 ? Math.max(5, Math.floor((this._requestedSize * wanted) / 5) * 5) : this._requestedSize,
            );
            let layout = arrange(measure());
            // Rounded CSS pixels can still be a hair too big: step down rather than transform.
            while (layout.scale < 1 && this._factor > 0.3) {
                this._applySize(Math.round(this._factor * 100) - 5);
                layout = arrange(measure());
            }
            this._styleSideName = layout.styleSide;
            this._surfaces.forEach((surface, i) => {
                const { x, y } = i ? layout.style : layout.main;
                // 1 unless even the size above could not fit: a last resort that keeps the bars on screen.
                surface.set_scale(layout.scale, layout.scale);
                // Text on a fractional pixel renders smeared.
                surface.set_position(Math.round(x), Math.round(y));
                surface.sync();
                if (entering) {
                    surface.ease({
                        opacity: 255,
                        duration: 150,
                        delay: i * 30,
                        mode: Clutter.AnimationMode.EASE_OUT_CUBIC,
                    });
                }
            });
        }

        _settleAnimations() {
            for (const surface of this._surfaces) {
                surface.remove_transition('opacity');
                surface.opacity = 255;
            }
            for (const button of this._buttons) button.settleAnimation();
            this._syncDot(0);
        }

        _registerButton(button) {
            this._buttons.add(button);
            button.connect('destroy', () => this._buttons.delete(button));
            return button;
        }

        _bar() {
            return new St.BoxLayout({ style_class: 'mirx-glass', reactive: true });
        }

        _separator() {
            return new St.Widget({ style_class: 'mirx-separator', y_align: Clutter.ActorAlign.CENTER });
        }

        _icon(file, pill = false) {
            return new St.Icon({
                gicon: Gio.icon_new_for_string(`${this._iconDir}/${file}`),
                style_class: pill ? 'mirx-pill-icon' : 'mirx-btn-icon',
            });
        }

        _topItem(item) {
            switch (item.type) {
                case 'tool': {
                    const { tool } = item;
                    const button = this._button(
                        'tool',
                        tool.icon,
                        tool.name,
                        tooltipText(tool.name, tool.key, tool.hint),
                        'above',
                    );
                    button.connect('clicked', () => this.emit('tool-changed', tool.id));
                    this._tools.set(tool.id, button);
                    return button;
                }
                case 'separator':
                    return this._separator();
                case 'action': {
                    const button = this._action(item.id, item.name, item.shortcut);
                    this[`_${item.id}`] = button;
                    return button;
                }
                case 'export': {
                    const button = this._exportButton(item);
                    this[`_${item.action}${item.pill ? 'Pill' : 'Icon'}`] = button;
                    return button;
                }
                default:
                    throw new Error(`Unknown top bar item: ${item.type}`);
            }
        }

        _styleItem(item) {
            switch (item.type) {
                case 'swatch': {
                    const id = item.name.toLowerCase();
                    const button = this._registerButton(
                        new GlassButton({
                            variant: 'swatch',
                            styleClass: `mirx-swatch mirx-swatch-${id}`,
                            child: new St.Widget({
                                style_class: `mirx-dot mirx-dot-${id}`,
                                x_expand: true,
                                y_expand: true,
                            }),
                            name: item.name,
                            tip: item.name,
                            side: this._styleSide,
                            tooltip: this._tooltip,
                            animationsEnabled: this._animationsEnabled,
                            x_align: Clutter.ActorAlign.CENTER,
                            y_align: Clutter.ActorAlign.CENTER,
                        }),
                    );
                    button.connect('clicked', () => this.emit('ink-changed', item.hex));
                    this._inks.set(item.hex, button);
                    return button;
                }
                case 'separator': {
                    const separator = this._separator();
                    this._styleSeparators.push(separator);
                    return separator;
                }
                case 'step': {
                    const button = this._button(
                        'step',
                        `${item.icon}-symbolic.svg`,
                        item.name,
                        item.name,
                        this._styleSide,
                    );
                    button.connect('clicked', () => this._changeSize(item.direction));
                    this[`_${item.icon}`] = button;
                    return button;
                }
                case 'size':
                    return this._sizeIndicator();
                case 'gradient': {
                    const button = this._button(
                        'toggle',
                        'gradient-symbolic.svg',
                        item.name,
                        item.name,
                        this._styleSide,
                    );
                    button.connect('clicked', () => this.emit('gradient-changed', !this._gradient.checked));
                    this._gradient = button;
                    return button;
                }
                default:
                    throw new Error(`Unknown style bar item: ${item.type}`);
            }
        }

        _button(variant, file, name, tip, side) {
            return this._registerButton(
                new GlassButton({
                    variant,
                    child: this._icon(file),
                    name,
                    tip,
                    side,
                    tooltip: this._tooltip,
                    animationsEnabled: this._animationsEnabled,
                    fill: this._buttonFill,
                }),
            );
        }

        _action(id, name, shortcut) {
            const button = this._button('icon', `${id}-symbolic.svg`, name, tooltipText(name, shortcut), 'above');
            button.connect('clicked', () => {
                if (button.reactive) this.emit(id);
            });
            return button;
        }

        _exportButton({ action, name, shortcut, pill }) {
            const tip = () => tooltipText(name, `${shortcut}${this._primaryAction === action ? ', Enter' : ''}`);
            const file = `${action}-symbolic.svg`;
            let button;
            if (pill) {
                const box = new St.BoxLayout({ style_class: 'mirx-pill-content' });
                box.add_child(this._icon(file, true));
                box.add_child(new St.Label({ text: name, y_align: Clutter.ActorAlign.CENTER }));
                button = this._registerButton(
                    new GlassButton({
                        variant: 'pill',
                        child: box,
                        name,
                        tip,
                        side: 'above',
                        tooltip: this._tooltip,
                        animationsEnabled: this._animationsEnabled,
                        fill: this._buttonFill,
                    }),
                );
            } else {
                button = this._button('icon', file, name, tip, 'above');
            }
            button.connect('clicked', () => this.emit(action));
            return button;
        }

        _sizeIndicator() {
            this._dot = new St.Widget({ x_align: Clutter.ActorAlign.CENTER, y_align: Clutter.ActorAlign.CENTER });
            this._dot.set_pivot_point(0.5, 0.5);
            this._sizeLabel = new St.Label({ style_class: 'mirx-size-label', y_align: Clutter.ActorAlign.CENTER });
            const box = new St.BoxLayout({
                style_class: 'mirx-size-content',
                x_align: Clutter.ActorAlign.CENTER,
                y_align: Clutter.ActorAlign.CENTER,
            });
            this._dotSlot = new St.Bin({ child: this._dot, y_align: Clutter.ActorAlign.CENTER });
            box.add_child(this._dotSlot);
            box.add_child(this._sizeLabel);
            this._sizeContent = box;
            this._sizeIndicatorActor = new St.Bin({
                style_class: 'mirx-size',
                child: box,
                x_align: Clutter.ActorAlign.CENTER,
                y_align: Clutter.ActorAlign.CENTER,
            });
            return this._sizeIndicatorActor;
        }
    },
);
