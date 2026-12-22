import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GObject from 'gi://GObject';
import St from 'gi://St';
import { GlassSurface } from './glassSurface.js';
import {
    BAR_GAP,
    COLORS,
    DEFAULT_BUTTON_OPACITY,
    DEFAULT_TRANSLUCENCY,
    SWATCH_SIZE,
    TOOLS,
    buttonFill,
    toolbarLayout,
    tooltipText,
} from './toolbarModel.js';

const GAP = 12;
const MIN_SIZE = 1;
const MAX_SIZE = 30;
const MAX_DOT = 16;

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
        }) {
            super._init({ style_class: 'mirx-toolbar' });
            this._styleSideName = 'below';
            this._iconDir = iconDir;
            this._tooltip = tooltip;
            this._settings = St.Settings.get();
            this._animatedButtons = new Map();
            this._tools = new Map();
            this._inks = new Map();
            const top = this._bar();
            for (const tool of TOOLS) {
                const button = this._button(
                    tool.icon,
                    tool.name,
                    tooltipText(tool.name, tool.key, tool.hint),
                    'above',
                    'mirx-tool',
                    'control',
                );
                button.connect('clicked', () => this.emit('tool-changed', tool.id));
                this._tools.set(tool.id, button);
                top.add_child(button);
            }
            this._undo = this._action('undo', 'Undo', 'Ctrl+Z');
            this._redo = this._action('redo', 'Redo', 'Ctrl+Shift+Z');
            top.add_child(this._separator());
            top.add_child(this._undo);
            top.add_child(this._redo);
            top.add_child(this._separator());
            this._copyIcon = this._exportButton('copy', false);
            this._saveIcon = this._exportButton('save', false);
            this._copyPill = this._exportButton('copy', true);
            this._savePill = this._exportButton('save', true);
            top.add_child(this._copyIcon);
            top.add_child(this._saveIcon);
            top.add_child(this._action('close', 'Cancel', 'Esc'));
            top.add_child(this._copyPill);
            top.add_child(this._savePill);

            const bottom = this._bar();
            this._styleBar = bottom;
            this._styleSide = () => this._styleSideName;
            const scale = St.ThemeContext.get_for_stage(global.stage).scale_factor;
            for (const [hex, name] of COLORS) {
                const id = name.toLowerCase();
                const button = new St.Button({
                    style_class: `mirx-swatch mirx-swatch-${id}`,
                    child: new St.Widget({ style_class: `mirx-dot mirx-dot-${id}`, x_expand: true, y_expand: true }),
                    accessible_name: name,
                    can_focus: true,
                    track_hover: true,
                    width: SWATCH_SIZE * scale,
                    height: SWATCH_SIZE * scale,
                    x_align: Clutter.ActorAlign.CENTER,
                    y_align: Clutter.ActorAlign.CENTER,
                });
                this._attachFeedback(button, true);
                button.connect('clicked', () => this.emit('ink-changed', hex));
                this._tooltip?.attach(button, name, this._styleSide);
                this._inks.set(hex, button);
                bottom.add_child(button);
            }
            this._minus = this._button(
                'minus-symbolic.svg',
                'Decrease width',
                'Decrease width',
                this._styleSide,
                'mirx-step',
                'control',
            );
            this._plus = this._button(
                'plus-symbolic.svg',
                'Increase width',
                'Increase width',
                this._styleSide,
                'mirx-step',
                'control',
            );
            this._minus.connect('clicked', () => this._changeSize(-1));
            this._plus.connect('clicked', () => this._changeSize(1));
            this._gradient = this._button(
                'gradient-symbolic.svg',
                'Gradient',
                'Gradient',
                this._styleSide,
                'mirx-toggle',
                'control',
            );
            this._gradient.connect('clicked', () => this.emit('gradient-changed', !this._gradient.checked));
            this._styleSeparators = [this._separator(), this._separator()];
            bottom.add_child(this._styleSeparators[0]);
            bottom.add_child(this._minus);
            bottom.add_child(this._sizeIndicator());
            bottom.add_child(this._plus);
            bottom.add_child(this._styleSeparators[1]);
            bottom.add_child(this._gradient);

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
                this._syncButtonFill(previous, 'control');
                this._animateButton(previous, 120);
            }
            if (next) {
                next.checked = true;
                this._syncButtonFill(next, 'control');
                this._animateButton(next, 150, true);
            }
        }

        setInk(hex) {
            if (this._ink === hex) return;
            const previous = this._inks.get(this._ink);
            this._ink = hex;
            for (const [key, button] of this._inks) button.checked = key === hex;
            if (previous) this._animateButton(previous, 120);
            if (this._inks.has(hex)) this._animateButton(this._inks.get(hex), 150, true);
            this._dot.style = `width: ${MAX_DOT}px; height: ${MAX_DOT}px; border-radius: 999px; background-color: ${hex};`;
        }

        setSize(width) {
            const size = Math.max(MIN_SIZE, Math.min(MAX_SIZE, width));
            if (this._size === size) return;
            const oldDiameter = Math.min(this._size ?? 0, MAX_DOT);
            this._size = size;
            this._syncLabel();
            if (oldDiameter !== Math.min(size, MAX_DOT)) this._syncDot(120);
        }

        _syncLabel() {
            if (this._size === undefined) return;
            this._sizeLabel.text = this._perpendicular ? `${this._size}\npx` : `${this._size} px`;
        }

        _syncDot(duration) {
            this._animateScale(this._dot, Math.min(this._size, MAX_DOT) / MAX_DOT, duration);
        }

        _changeSize(delta) {
            const size = Math.max(MIN_SIZE, Math.min(MAX_SIZE, this._size + delta));
            if (this._sizeSensitive && size !== this._size) this.emit('size-changed', size);
        }

        setSizeSensitive(on) {
            this._sizeSensitive = on;
            this._setSensitive(this._minus, on);
            this._setSensitive(this._plus, on);
        }

        setGradient(on) {
            if (this._gradient.checked === on) return;
            this._gradient.checked = on;
            this._syncButtonFill(this._gradient, 'control');
        }

        setHistory(canUndo, canRedo) {
            this._setSensitive(this._undo, canUndo);
            this._setSensitive(this._redo, canRedo);
        }

        setPrimaryAction(action) {
            if (this._primaryAction === action) return;
            this._primaryAction = action;
            const copy = action === 'copy';
            this._copyPill.visible = this._saveIcon.visible = copy;
            this._savePill.visible = this._copyIcon.visible = !copy;
            this._syncButtonFill(this._copyPill, 'copy');
            this._syncButtonFill(this._savePill, 'copy');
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
            if (this._buttonFill && this._buttonFill.rest === fill.rest) return;
            this._buttonFill = fill;
            this._syncButtonFill(this._minus, 'control');
            this._syncButtonFill(this._plus, 'control');
            const activeTool = this._tools.get(this._tool);
            if (activeTool) this._syncButtonFill(activeTool, 'control');
            if (this._gradient.checked) this._syncButtonFill(this._gradient, 'control');
            this._syncButtonFill(this._primaryAction === 'save' ? this._savePill : this._copyPill, 'copy');
        }

        _isFilledButton(button, kind) {
            if (kind === 'copy') return Boolean(button.visible);
            if (button === this._minus || button === this._plus) return Boolean(button.reactive);
            return Boolean(button.checked);
        }

        _fillAlpha(button, kind) {
            const fill = this._buttonFill;
            if (button.pressed) return kind === 'copy' ? fill.copyPressed : fill.pressed;
            return button.hover ? fill.hover : fill.rest;
        }

        _syncButtonFill(button, kind) {
            if (!this._buttonFill) return;
            if (!this._isFilledButton(button, kind)) {
                button.style = '';
                return;
            }
            const alpha = Number(this._fillAlpha(button, kind).toFixed(4));
            button.style = `background-color: rgba(255, 255, 255, ${alpha});`;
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
            const [main, style] = this._surfaces;
            const layout = toolbarLayout(
                selection,
                monitor,
                size(main),
                size(style),
                this._perpendicular,
                GAP * displayScale,
                BAR_GAP * displayScale,
            );
            this._styleSideName = layout.styleSide;
            this._surfaces.forEach((surface, i) => {
                const { x, y } = i ? layout.style : layout.main;
                surface.set_scale(layout.scale, layout.scale);
                surface.set_position(x, y);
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

        _animateScale(actor, scale, duration, mode = Clutter.AnimationMode.EASE_OUT_CUBIC) {
            if (duration && this._settings.enable_animations && actor.mapped) {
                actor.ease({ scale_x: scale, scale_y: scale, duration, mode });
            } else {
                actor.remove_transition('scale-x');
                actor.remove_transition('scale-y');
                actor.set_scale(scale, scale);
            }
        }

        _buttonScale(button) {
            if (!this.visible || !this.mapped || !button.visible || !button.mapped || !button.reactive) return 1;
            if (button.pressed) return 0.92;
            return this._animatedButtons.get(button) && button.hover ? 1.08 : 1;
        }

        _animateButton(button, duration, pop = false) {
            if (!this._animatedButtons.has(button) || !button.child) return;
            const target = this._buttonScale(button);
            if (
                pop &&
                this.mapped &&
                button.mapped &&
                button.reactive &&
                !button.pressed &&
                this._settings.enable_animations
            ) {
                this._animateScale(button.child, target * 0.88, 0);
                this._animateScale(button.child, target, duration, Clutter.AnimationMode.EASE_OUT_BACK);
            } else {
                this._animateScale(button.child, target, duration);
            }
        }

        _attachFeedback(button, swatch = false, fillKind = null) {
            // Animate the visual content to keep the button's hit region stationary.
            button.child.set_pivot_point(0.5, 0.5);
            this._animatedButtons.set(button, swatch);
            button.connect('notify::pressed', () => {
                this._animateButton(button, button.pressed ? 0 : 100);
                if (fillKind) this._syncButtonFill(button, fillKind);
            });
            if (swatch || fillKind) {
                button.connect('notify::hover', () => {
                    if (swatch && !button.pressed) this._animateButton(button, 120);
                    if (fillKind) this._syncButtonFill(button, fillKind);
                });
            }
            button.connect('notify::reactive', () => this._animateButton(button, 0));
            button.connect('notify::visible', () => {
                if (!button.visible) this._animateButton(button, 0);
            });
            button.connect('destroy', () => this._animatedButtons.delete(button));
        }

        _settleAnimations() {
            for (const surface of this._surfaces) {
                surface.remove_transition('opacity');
                surface.opacity = 255;
            }
            for (const button of this._animatedButtons.keys()) this._animateButton(button, 0);
            this._syncDot(0);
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

        _button(file, name, tip, side, extraClass = '', fillKind = null) {
            const button = new St.Button({
                style_class: `mirx-btn ${extraClass}`.trim(),
                child: this._icon(file),
                accessible_name: name,
                track_hover: true,
                can_focus: true,
                y_align: Clutter.ActorAlign.CENTER,
            });
            this._attachFeedback(button, false, fillKind);
            this._tooltip?.attach(button, tip, side);
            return button;
        }

        _action(id, name, shortcut) {
            const button = this._button(`${id}-symbolic.svg`, name, tooltipText(name, shortcut), 'above');
            button.connect('clicked', () => {
                if (button.reactive) this.emit(id);
            });
            return button;
        }

        _setSensitive(button, on) {
            if (button.reactive !== on) button.reactive = on;
            button.can_focus = on;
            button[on ? 'remove_style_pseudo_class' : 'add_style_pseudo_class']('insensitive');
            if (button === this._minus || button === this._plus) this._syncButtonFill(button, 'control');
        }

        _exportButton(action, pill) {
            const name = action === 'copy' ? 'Copy' : 'Save';
            const shortcut = action === 'copy' ? 'Ctrl+C' : 'Ctrl+S';
            const tip = () => tooltipText(name, `${shortcut}${this._primaryAction === action ? ', Enter' : ''}`);
            const file = `${action}-symbolic.svg`;
            let button;
            if (pill) {
                const box = new St.BoxLayout({ style_class: 'mirx-pill-content' });
                box.add_child(this._icon(file, true));
                box.add_child(new St.Label({ text: name, y_align: Clutter.ActorAlign.CENTER }));
                button = new St.Button({
                    style_class: 'mirx-copy',
                    child: box,
                    accessible_name: name,
                    track_hover: true,
                    can_focus: true,
                    y_align: Clutter.ActorAlign.CENTER,
                });
                this._attachFeedback(button, false, 'copy');
                this._tooltip?.attach(button, tip, 'above');
            } else {
                button = this._button(file, name, tip, 'above');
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
            box.add_child(
                new St.Bin({
                    child: this._dot,
                    style: `width: ${MAX_DOT}px; height: ${MAX_DOT}px;`,
                    y_align: Clutter.ActorAlign.CENTER,
                }),
            );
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
