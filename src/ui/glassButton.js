import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import St from 'gi://St';

const FILL_RULES = {
    never: () => false,
    checked: (button) => Boolean(button.checked),
    enabled: (button) => Boolean(button.reactive),
    visible: (button) => Boolean(button.visible),
};

const VARIANTS = {
    icon: {
        styleClass: 'mirx-btn',
        fillRule: 'never',
        hoverScale: false,
        pressedKey: 'pressed',
        syncUnfilledOnSetFill: false,
    },
    tool: {
        styleClass: 'mirx-btn mirx-tool',
        fillRule: 'checked',
        hoverScale: false,
        pressedKey: 'pressed',
        syncUnfilledOnSetFill: false,
    },
    step: {
        styleClass: 'mirx-btn mirx-step',
        fillRule: 'enabled',
        hoverScale: false,
        pressedKey: 'pressed',
        syncUnfilledOnSetFill: true,
    },
    toggle: {
        styleClass: 'mirx-btn mirx-toggle',
        fillRule: 'checked',
        hoverScale: false,
        pressedKey: 'pressed',
        syncUnfilledOnSetFill: false,
    },
    pill: {
        styleClass: 'mirx-copy',
        fillRule: 'visible',
        hoverScale: false,
        pressedKey: 'copyPressed',
        syncUnfilledOnSetFill: false,
    },
    swatch: {
        styleClass: 'mirx-swatch',
        fillRule: 'never',
        hoverScale: true,
        pressedKey: 'pressed',
        syncUnfilledOnSetFill: false,
    },
};

export function animateScale(actor, scale, duration, animationsEnabled, mode = Clutter.AnimationMode.EASE_OUT_CUBIC) {
    if (duration && animationsEnabled && actor.mapped) {
        actor.ease({ scale_x: scale, scale_y: scale, duration, mode });
    } else {
        actor.remove_transition('scale-x');
        actor.remove_transition('scale-y');
        actor.set_scale(scale, scale);
    }
}

export const GlassButton = GObject.registerClass(
    { GTypeName: 'MirxGlassButton' },
    class GlassButton extends St.Button {
        _init({
            variant = 'icon',
            child,
            name,
            styleClass,
            tip,
            side,
            tooltip,
            animationsEnabled,
            fill = null,
            ...stProps
        }) {
            const spec = VARIANTS[variant];
            super._init({
                style_class: styleClass ?? spec.styleClass,
                child,
                accessible_name: name,
                track_hover: true,
                can_focus: true,
                y_align: Clutter.ActorAlign.CENTER,
                ...stProps,
            });
            this._isFilled = FILL_RULES[spec.fillRule];
            this._hasFill = spec.fillRule !== 'never';
            this._hoverScale = spec.hoverScale;
            this._pressedKey = spec.pressedKey;
            this._syncUnfilledOnSetFill = spec.syncUnfilledOnSetFill;
            this._fill = fill;
            this._animationsEnabled = animationsEnabled;
            this._tip = tip;
            this._attachFeedback();
            if (tooltip && tip !== undefined) tooltip.attach(this, tip, side);
        }

        setTooltip(text) {
            this._tip = text;
        }

        setFill(fill) {
            this._fill = fill;
            if (this._hasFill && (this._syncUnfilledOnSetFill || this._isFilled(this))) this.syncFill();
        }

        syncFill() {
            if (!this._fill) return;
            if (!this._isFilled(this)) {
                this.style = '';
                return;
            }
            let alpha = this._fill.rest;
            if (this.pressed) alpha = this._fill[this._pressedKey];
            else if (this.hover) alpha = this._fill.hover;
            this.style = `background-color: rgba(255, 255, 255, ${Number(alpha.toFixed(4))});`;
        }

        setSensitive(on) {
            if (this.reactive !== on) this.reactive = on;
            this.can_focus = on;
            this[on ? 'remove_style_pseudo_class' : 'add_style_pseudo_class']('insensitive');
            // St.Button.pressed is read-only; fake_release() clears it.
            if (!on) this.fake_release();
            if (this._hasFill) this.syncFill();
        }

        _buttonScale() {
            if (!this.visible || !this.mapped || !this.reactive) return 1;
            if (this.pressed) return 0.92;
            return this._hoverScale && this.hover ? 1.08 : 1;
        }

        animateScale(duration, pop = false) {
            if (!this.child) return;
            const target = this._buttonScale();
            const animationsEnabled = this._animationsEnabled();
            if (pop && this.mapped && this.reactive && !this.pressed && animationsEnabled) {
                animateScale(this.child, target * 0.88, 0, animationsEnabled);
                animateScale(this.child, target, duration, animationsEnabled, Clutter.AnimationMode.EASE_OUT_BACK);
            } else {
                animateScale(this.child, target, duration, animationsEnabled);
            }
        }

        settleAnimation() {
            this.animateScale(0);
        }

        _attachFeedback() {
            // Animate the visual content to keep the button's hit region stationary.
            this.child.set_pivot_point(0.5, 0.5);
            this.connect('notify::pressed', () => {
                this.animateScale(this.pressed ? 0 : 100);
                if (this._hasFill) this.syncFill();
            });
            if (this._hoverScale || this._hasFill) {
                this.connect('notify::hover', () => {
                    if (this._hoverScale && !this.pressed) this.animateScale(120);
                    if (this._hasFill) this.syncFill();
                });
            }
            this.connect('notify::reactive', () => this.animateScale(0));
            this.connect('notify::visible', () => {
                if (!this.visible) this.animateScale(0);
            });
        }
    },
);
