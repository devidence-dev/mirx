import Clutter from 'gi://Clutter';
import Cogl from 'gi://Cogl';
import GObject from 'gi://GObject';
import Shell from 'gi://Shell';
import St from 'gi://St';
import { glassBrightness } from './toolbarModel.js';
import { ROUNDED_MASK_DECLARATIONS, ROUNDED_MASK_CODE } from './shaders.js';
import { BLUR_RADIUS, CORNER_RADIUS } from './tokens.js';

export function backdropTransform(surfaceX, surfaceY, captureX, captureY, scale, pad) {
    return {
        scale: 1 / scale,
        x: (captureX - surfaceX) / scale + pad,
        y: (captureY - surfaceY) / scale + pad,
    };
}

const RoundedMask = GObject.registerClass(
    { GTypeName: 'MirxRoundedMask' },
    class MirxRoundedMask extends Shell.GLSLEffect {
        vfunc_build_pipeline() {
            this.add_glsl_snippet(Cogl.SnippetHook.FRAGMENT, ROUNDED_MASK_DECLARATIONS, ROUNDED_MASK_CODE, false);
        }

        setGeometry(width, height, radius, pixels) {
            this.set_uniform_float(this.get_uniform_location('size'), 2, [width, height]);
            this.set_uniform_float(this.get_uniform_location('radius'), 1, [radius]);
            this.set_uniform_float(this.get_uniform_location('pixels'), 1, [pixels]);
            this.queue_repaint();
        }
    },
);

const RoundedClip = GObject.registerClass(
    { GTypeName: 'MirxRoundedClip' },
    class MirxRoundedClip extends Clutter.Actor {
        _init(child, pad, radius) {
            super._init({ clip_to_allocation: true });
            this._child = child;
            this._pad = pad;
            this._radius = radius;
            this._mask = new RoundedMask();
            this.add_child(child);
            this.add_effect(this._mask);
        }

        setRadius(radius) {
            this._radius = radius;
            this.queue_relayout();
        }

        vfunc_allocate(box) {
            this.set_allocation(box);
            const w = box.get_width(),
                h = box.get_height();
            this._child.allocate(
                new Clutter.ActorBox({ x1: -this._pad, y1: -this._pad, x2: w + this._pad, y2: h + this._pad }),
            );
            this._mask.setGeometry(w, h, Math.min(this._radius, w / 2, h / 2), this.get_resource_scale());
        }
    },
);

export const GlassSurface = GObject.registerClass(
    { GTypeName: 'MirxGlassSurface' },
    class MirxGlassSurface extends St.Widget {
        _init(child, capture) {
            super._init();
            const displayScale = St.ThemeContext.get_for_stage(global.stage).scale_factor;
            this._capture = capture;
            this._child = child;
            this._pad = BLUR_RADIUS * displayScale * 2;
            this._shadow = new St.Widget({ style_class: 'mirx-glass-shadow' });
            this._backdrop = new Clutter.Actor({ content: capture.content });
            this._backdrop.set_size(capture.width, capture.height);
            this._backdrop.set_pivot_point(0, 0);
            const blurBox = new Clutter.Actor({ clip_to_allocation: true });
            blurBox.add_child(this._backdrop);
            this._blur = new Shell.BlurEffect({
                mode: Shell.BlurMode.ACTOR,
                radius: BLUR_RADIUS * displayScale,
                brightness: glassBrightness(),
            });
            blurBox.add_effect(this._blur);
            this._clip = new RoundedClip(blurBox, this._pad, CORNER_RADIUS * displayScale);
            this.add_child(this._shadow);
            this.add_child(this._clip);
            this.add_child(child);
        }

        vfunc_get_preferred_width(forHeight) {
            return this._child.get_preferred_width(forHeight);
        }
        vfunc_get_preferred_height(forWidth) {
            return this._child.get_preferred_height(forWidth);
        }

        vfunc_allocate(box) {
            this.set_allocation(box);
            const inner = new Clutter.ActorBox({ x1: 0, y1: 0, x2: box.get_width(), y2: box.get_height() });
            this._shadow.allocate(inner);
            this._clip.allocate(inner);
            this._child.allocate(inner);
            this.sync();
        }

        setRadius(factor) {
            const displayScale = St.ThemeContext.get_for_stage(global.stage).scale_factor;
            this._clip.setRadius(CORNER_RADIUS * displayScale * factor);
        }

        setTranslucency(value) {
            this._blur.brightness = glassBrightness(value);
        }

        sync() {
            const [x, y] = this.get_transformed_position();
            const [cx, cy] = this._capture.get_transformed_position();
            const rect = this.get_transformed_extents();
            const width = this.width;
            const scale = width > 0 ? rect.size.width / width : 1;
            if (![x, y, cx, cy, scale].every(Number.isFinite) || scale <= 0) return;
            const transform = backdropTransform(x, y, cx, cy, scale, this._pad);
            this._backdrop.scale_x = transform.scale;
            this._backdrop.scale_y = transform.scale;
            this._backdrop.translation_x = transform.x;
            this._backdrop.translation_y = transform.y;
        }
    },
);
