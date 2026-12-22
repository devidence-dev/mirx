import Clutter from 'gi://Clutter';
import Cogl from 'gi://Cogl';
import GObject from 'gi://GObject';
import Shell from 'gi://Shell';
import St from 'gi://St';

import { markerNumbers } from '../core/editor.js';
import { markerRadius, monitorScale, rectAt, snapToGrid } from '../core/geometry.js';
import { textFont } from '../rendering/annotations.js';
import {
    arrowBounds,
    arrowUniforms,
    contrastColor,
    ellipseUniforms,
    gradientShades,
    gradientUniforms,
    markerDisc,
    markerLabel,
    pixelateGeometry,
    pixelateUniforms,
    rectangleGeometry,
} from '../rendering/actorGeometry.js';
import {
    ARROW_CODE,
    ARROW_DECLARATIONS,
    ELLIPSE_CODE,
    ELLIPSE_DECLARATIONS,
    GRADIENT_RECOLOR_CODE,
    GRADIENT_RECOLOR_DECLARATIONS,
    PIXELATE_CODE,
    PIXELATE_DECLARATIONS,
} from './shaders.js';
import { AnnotationShadow } from './annotationShadow.js';
import { setUniforms, textureUniforms } from './effects.js';

const EllipseEffect = GObject.registerClass(
    { GTypeName: 'MirxEllipseEffect' },
    class MirxEllipseEffect extends Shell.GLSLEffect {
        vfunc_build_pipeline() {
            this.add_glsl_snippet(Cogl.SnippetHook.FRAGMENT, ELLIPSE_DECLARATIONS, ELLIPSE_CODE, true);
        }

        vfunc_paint_target(node, paintContext) {
            const scale = this.get_actor().get_resource_scale();
            const shape = this.marker
                ? markerDisc(this.marker, scale, this.physicalScale).uniforms
                : ellipseUniforms(this.annotation, scale, this.physicalScale);
            const size = this.marker
                ? markerDisc(this.marker, 1, this.physicalScale).rect
                : rectangleGeometry(this.annotation);
            const gradient = gradientUniforms(this.marker ?? this.annotation, size, this.shades, scale);
            setUniforms(this, { ...textureUniforms(this), ...shape, ...gradient, ringColor: this.color });
            super.vfunc_paint_target(node, paintContext);
        }
    },
);

// Round-capped shaft and head drawn as distance fields, so diagonal edges are antialiased.
const ArrowEffect = GObject.registerClass(
    { GTypeName: 'MirxArrowEffect' },
    class MirxArrowEffect extends Shell.GLSLEffect {
        vfunc_build_pipeline() {
            this.add_glsl_snippet(Cogl.SnippetHook.FRAGMENT, ARROW_DECLARATIONS, ARROW_CODE, true);
        }

        vfunc_paint_target(node, paintContext) {
            const scale = this.get_actor().get_resource_scale();
            const { textureSize, contentOffset } = textureUniforms(this);
            setUniforms(this, {
                textureSize,
                contentOffset,
                ...arrowUniforms(this.annotation, scale, this.physicalScale),
                ...gradientUniforms(this.annotation, arrowBounds(this.annotation), this.shades, scale),
                arrowColor: this.color,
            });
            super.vfunc_paint_target(node, paintContext);
        }
    },
);

// Recolours the St pixels already painted by a rectangle; exists only while it has a gradient.
const GradientEffect = GObject.registerClass(
    { GTypeName: 'MirxGradientEffect' },
    class MirxGradientEffect extends Shell.GLSLEffect {
        vfunc_build_pipeline() {
            // Samples its texture explicitly, the same way GNOME Shell's own effects do.
            this.add_glsl_snippet(
                Cogl.SnippetHook.FRAGMENT,
                GRADIENT_RECOLOR_DECLARATIONS,
                GRADIENT_RECOLOR_CODE,
                true,
            );
        }

        vfunc_paint_target(node, paintContext) {
            const scale = this.get_actor().get_resource_scale();
            const size = rectangleGeometry(this.annotation);
            const { textureSize, contentOffset } = textureUniforms(this);
            setUniforms(this, {
                textureSize,
                contentOffset,
                ...gradientUniforms(this.annotation, size, this.shades, scale),
            });
            super.vfunc_paint_target(node, paintContext);
        }
    },
);

const PixelateEffect = GObject.registerClass(
    { GTypeName: 'MirxPixelateEffect' },
    class MirxPixelateEffect extends Shell.GLSLEffect {
        vfunc_build_pipeline() {
            this.add_glsl_snippet(Cogl.SnippetHook.TEXTURE_LOOKUP, PIXELATE_DECLARATIONS, PIXELATE_CODE, true);
        }

        vfunc_paint_target(node, paintContext) {
            setUniforms(this, {
                ...textureUniforms(this),
                ...pixelateUniforms(this.geometry, this.get_actor().get_resource_scale()),
            });
            super.vfunc_paint_target(node, paintContext);
        }
    },
);

function colorOf(value) {
    let color = (value ?? '#ff0000').replace('#', '');
    if (color.length === 3) color = [...color].map((c) => c + c).join('');
    return /^[0-9a-f]{6}$/i.test(color) ? `#${color}` : '#ff0000';
}

// '#rrggbb' -> [r, g, b] as 0-255 integers.
function rgbOf(color) {
    return [1, 3, 5].map((i) => Number.parseInt(color.slice(i, i + 2), 16));
}

function place(actor, rect) {
    actor.set_position(rect.x, rect.y);
    actor.set_size(rect.width, rect.height);
}

// Adds the effect once while the gradient is on, reuses it, and removes it when the gradient goes off.
function syncGradient(entry, annotation, color) {
    const { actor } = entry;
    if (annotation.gradient && !entry.effect) {
        entry.effect = new GradientEffect();
        actor.add_effect(entry.effect);
    } else if (!annotation.gradient && entry.effect) {
        actor.remove_effect(entry.effect);
        entry.effect = null;
    }
    if (!entry.effect) return;
    entry.effect.annotation = { ...annotation };
    entry.effect.shades = gradientShades(color);
    actor.queue_redraw();
}

function updateRectangle(entry, annotation, color, width) {
    place(entry.actor, rectangleGeometry(annotation));
    if (entry.style !== `${width}:${color}`) {
        entry.actor.set_style(`border: ${width}px solid ${color}; border-radius: ${width / 2}px;`);
        entry.style = `${width}:${color}`;
    }
    syncGradient(entry, annotation, color);
}

function updateHighlighter(entry, annotation, color) {
    place(entry.actor, rectangleGeometry(annotation));
    if (entry.style !== color) {
        entry.actor.set_style(`background-color: rgba(${rgbOf(color).join(', ')}, 0.35);`);
        entry.style = color;
    }
}

function updateText(entry, annotation, color, width, scale) {
    const { actor } = entry;
    actor.set_position(snapToGrid(annotation.x1, scale), snapToGrid(annotation.y1, scale));
    const text = annotation.text ?? '';
    if (entry.text !== text) {
        actor.set_text(text);
        entry.text = text;
    }
    if (entry.fontWidth !== width) {
        actor.set_font_description(textFont(width));
        entry.fontWidth = width;
    }
    if (entry.color !== color) {
        const [, coglColor] = Cogl.Color.from_string(color);
        actor.set_color(coglColor);
        entry.color = color;
    }
}

function updateMarkerLabel(entry, annotation, color, width, text, scale) {
    const { label, shadow } = entry;
    label.set_text(text);
    label.set_font_description(textFont(width, markerLabel(markerRadius(annotation.width), text.length).fontSize));
    const ink = contrastColor(color);
    const [, coglColor] = Cogl.Color.from_string(ink);
    label.set_color(coglColor);
    shadow.set_text(text);
    shadow.set_font_description(textFont(width, markerLabel(markerRadius(annotation.width), text.length).fontSize));
    const [, shadowColor] = Cogl.Color.from_string('#00000059'); // 35% black
    shadow.set_color(shadowColor);
    shadow.visible = ink === '#ffffff'; // a shadow under a black number would only smudge it
    const [, w] = label.get_preferred_width(-1);
    const [, h] = label.get_preferred_height(-1);
    place(label, {
        x: snapToGrid(annotation.x1 - w / 2, scale),
        y: snapToGrid(annotation.y1 - h / 2, scale),
        width: w,
        height: h,
    });
    place(shadow, {
        x: snapToGrid(annotation.x1 - w / 2, scale),
        y: snapToGrid(annotation.y1 - h / 2 + 1 / scale, scale),
        width: w,
        height: h,
    });
}

function syncHidden(entry, annotation, editingId) {
    const hidden = Boolean(entry.empty || (annotation.type === 'text' && annotation.id === editingId));
    if (hidden === entry.hidden) return;
    entry.hidden = hidden;
    entry.dropShadow.setVisible(!hidden);
    if (hidden) entry.actor.hide();
    else entry.actor.show();
}

function updateCircle(entry, annotation, color, scale) {
    place(entry.actor, rectangleGeometry(annotation));
    entry.empty = annotation.x1 === annotation.x2 || annotation.y1 === annotation.y2;
    entry.effect.annotation = { ...annotation };
    entry.effect.physicalScale = scale;
    entry.effect.color = rgbOf(color).map((c) => c / 255);
    entry.effect.shades = annotation.gradient ? gradientShades(color) : null;
    entry.actor.queue_redraw();
}

function updateArrow(entry, annotation, color, scale) {
    place(entry.actor, arrowBounds(annotation));
    entry.effect.annotation = { ...annotation };
    entry.effect.physicalScale = scale;
    entry.effect.color = rgbOf(color).map((c) => c / 255);
    entry.effect.shades = annotation.gradient ? gradientShades(color) : null;
    entry.actor.queue_redraw();
}

function updateMarker(entry, annotation, color, width, number, scale) {
    place(entry.disc, markerDisc(annotation, 1, scale).rect);
    entry.effect.marker = annotation;
    entry.effect.physicalScale = scale;
    entry.effect.color = rgbOf(color).map((c) => c / 255);
    entry.effect.shades = annotation.gradient ? gradientShades(color) : null;
    entry.disc.queue_redraw();
    updateMarkerLabel(entry, annotation, color, width, String(number), scale);
}

function updatePixelate(entry, annotation, selection, stage) {
    const geometry = pixelateGeometry(annotation, selection, stage);
    place(entry.actor, geometry.rect);
    entry.empty = geometry.rect.width === 0 || geometry.rect.height === 0;
    entry.image.set_position(-geometry.rect.x, -geometry.rect.y);
    entry.effect.geometry = geometry;
    entry.actor.queue_redraw();
}

const white = () => {
    const [, background] = Cogl.Color.from_string('#ffffff');
    return background;
};

// Everything that differs per annotation type: how its actors are built, how they take a model
// update, and the box its drop shadow follows. Unknown types fall back to PLAIN.
const boxRect = (_entry, annotation) => rectangleGeometry(annotation);
const PLAIN = {
    create: () => ({ actor: new St.Widget() }),
    update: () => {},
    shadowRect: boxRect,
};
const KINDS = {
    rectangle: {
        ...PLAIN,
        update: (entry, annotation, { color, width }) => updateRectangle(entry, annotation, color, width),
    },
    highlighter: {
        ...PLAIN,
        update: (entry, annotation, { color }) => updateHighlighter(entry, annotation, color),
    },
    arrow: {
        create: () => ({ actor: new Clutter.Actor({ background_color: white() }), effect: new ArrowEffect() }),
        update: (entry, annotation, { color, scale }) => updateArrow(entry, annotation, color, scale),
        shadowRect: (_entry, annotation) => arrowBounds(annotation),
    },
    text: {
        create: () => ({ actor: new Clutter.Text({ single_line_mode: false }) }),
        update: (entry, annotation, { color, width, scale }) => updateText(entry, annotation, color, width, scale),
        shadowRect: (entry, annotation, { scale }) => {
            const [, width] = entry.actor.get_preferred_width(-1);
            const [, height] = entry.actor.get_preferred_height(width);
            return {
                x: snapToGrid(annotation.x1, scale),
                y: snapToGrid(annotation.y1, scale),
                width,
                height,
            };
        },
    },
    circle: {
        create: () => ({ actor: new Clutter.Actor({ background_color: white() }), effect: new EllipseEffect() }),
        update: (entry, annotation, { color, scale }) => updateCircle(entry, annotation, color, scale),
        shadowRect: boxRect,
    },
    marker: {
        // Only the disc carries the effect, so the number is drawn unfiltered.
        create: () => {
            const actor = new Clutter.Actor();
            const disc = new Clutter.Actor({ background_color: white() });
            const shadow = new Clutter.Text();
            const label = new Clutter.Text();
            actor.add_child(disc);
            actor.add_child(shadow);
            actor.add_child(label);
            return { actor, disc, shadow, label, effect: new EllipseEffect() };
        },
        update: (entry, annotation, { color, width, number, scale }) =>
            updateMarker(entry, annotation, color, width, number, scale),
        shadowRect: (_entry, annotation, { scale }) => markerDisc(annotation, 1, scale).rect,
    },
    pixelate: {
        create: (owner) => {
            const actor = new Clutter.Actor({ clip_to_allocation: true });
            const image = new Clutter.Actor({ content: owner.snapshot.content, ...owner._stage });
            image.set_content_scaling_filters(Clutter.ScalingFilter.NEAREST, Clutter.ScalingFilter.NEAREST);
            actor.add_child(image);
            return { actor, image, effect: new PixelateEffect() };
        },
        update: (entry, annotation, { selection, stage }) => updatePixelate(entry, annotation, selection, stage),
        shadowRect: (_entry, annotation, { selection, stage }) => pixelateGeometry(annotation, selection, stage).rect,
    },
};

const kindOf = (type) => (Object.hasOwn(KINDS, type) ? KINDS[type] : PLAIN);

export class AnnotationActors {
    constructor({ snapshot, width, height }) {
        this.snapshot = snapshot;
        this._stage = { width, height };
        this.actor = new Clutter.Actor({ width, height });
        this._entries = new Map();
        this._order = '';
        this._clip = undefined;
    }

    _create(annotation) {
        const {
            actor,
            image = null,
            disc = null,
            shadow = null,
            label = null,
            effect = null,
        } = kindOf(annotation.type).create(this);
        const entry = {
            actor,
            image,
            disc,
            shadow,
            label,
            effect,
            type: annotation.type,
            key: null,
            hidden: false,
        };
        if (effect) (disc ?? actor).add_effect(effect);
        entry.dropShadow = new AnnotationShadow(disc ?? actor);
        this.actor.add_child(entry.dropShadow.actor);
        this.actor.add_child(actor);
        return entry;
    }

    _updateEntry(entry, annotation, selection, number) {
        const color = colorOf(annotation.color);
        const width = Math.max(1, annotation.width || 3);
        kindOf(annotation.type).update(entry, annotation, {
            color,
            width,
            number,
            selection,
            scale: this._physicalScale,
            stage: this._stage,
        });
    }

    _shadowRect(entry, annotation, selection) {
        return kindOf(annotation.type).shadowRect(entry, annotation, {
            selection,
            scale: this._physicalScale,
            stage: this._stage,
        });
    }

    _monitorScale(selection) {
        const monitor = selection && rectAt(this.snapshot.monitors ?? [], selection);
        return monitorScale(monitor, this.snapshot.scale ?? 1);
    }

    _syncClip(selection) {
        const clip = JSON.stringify(selection);
        if (clip === this._clip) return;
        this._clip = clip;
        if (selection) this.actor.set_clip(selection.x, selection.y, selection.width, selection.height);
        else this.actor.set_clip(0, 0, 0, 0);
    }

    _removeStale(annotations) {
        const ids = new Set(annotations.map((annotation) => annotation.id));
        for (const [id, entry] of this._entries) {
            if (!ids.has(id)) {
                entry.dropShadow.destroy();
                entry.actor.destroy();
                this._entries.delete(id);
            }
        }
    }

    _entryFor(annotation) {
        let entry = this._entries.get(annotation.id);
        if (!entry) {
            entry = this._create(annotation);
            this._entries.set(annotation.id, entry);
        }
        return entry;
    }

    _entryKey(annotation, selection, numbers) {
        return JSON.stringify([
            annotation,
            annotation.type === 'pixelate' ? selection : null,
            this._physicalScale,
            annotation.type === 'marker' ? numbers.get(annotation.id) : null,
        ]);
    }

    _syncOrder(annotations) {
        const order = JSON.stringify(annotations.map((annotation) => annotation.id));
        if (order === this._order) return;
        let previous = null;
        for (const annotation of annotations) {
            const { actor, dropShadow } = this._entries.get(annotation.id);
            this.actor.set_child_above_sibling(dropShadow.actor, previous);
            this.actor.set_child_above_sibling(actor, dropShadow.actor);
            previous = actor;
        }
        this._order = order;
    }

    update(annotations, selection, editingId = null) {
        this._physicalScale = this._monitorScale(selection);
        this._syncClip(selection);
        this._removeStale(annotations);
        const numbers = markerNumbers(annotations);
        for (const annotation of annotations) {
            const entry = this._entryFor(annotation);
            const key = this._entryKey(annotation, selection, numbers);
            if (entry.key !== key) {
                this._updateEntry(entry, annotation, selection, numbers.get(annotation.id));
                entry.dropShadow.update(this._shadowRect(entry, annotation, selection), this._physicalScale);
                entry.key = key;
            }
            syncHidden(entry, annotation, editingId);
        }
        this._syncOrder(annotations);
    }

    prepareExport() {
        for (const entry of this._entries.values()) entry.dropShadow.prepareExport();
    }
}
