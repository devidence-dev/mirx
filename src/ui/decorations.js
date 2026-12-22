import { arrowCurveBounds, arrowGeometry, handles } from '../core/geometry.js';
import { annotationRect } from '../core/editor.js';

export function decorationRect(editor) {
    return editor.selection ?? (editor.draft?.type ? null : editor.draft) ?? editor.hover;
}

function hintOutwardDirection(normal, bend) {
    if (bend !== 0) {
        const sign = Math.sign(bend);
        return { dx: normal.x * sign, dy: normal.y * sign };
    }
    const flip = normal.y > 0 || (normal.y === 0 && normal.x < 0) ? -1 : 1;
    return { dx: normal.x * flip, dy: normal.y * flip };
}

function axisPlacement(center, size, dir, offset, min, max) {
    const before = center - offset - size;
    const after = center + offset;
    let primary = after;
    if (dir <= 0) primary = before < min ? after : before;
    else if (after + size > max) primary = before;
    return Math.round(Math.max(min, Math.min(primary, max - size)));
}

function placeBendHint(hint, midpoint, normal, bend, bounds) {
    const [, w] = hint.get_preferred_width(-1);
    const [, h] = hint.get_preferred_height(w);
    const offset = 14;
    const { dx, dy } = hintOutwardDirection(normal, bend);
    const maxX = bounds.x + Math.max(0, bounds.width - w);
    const maxY = bounds.y + Math.max(0, bounds.height - h);
    let x, y;
    if (Math.abs(dy) >= Math.abs(dx)) {
        x = Math.round(Math.max(bounds.x, Math.min(midpoint.x - w / 2, maxX)));
        y = axisPlacement(midpoint.y, h, dy, offset, bounds.y, bounds.y + Math.max(h, bounds.height));
    } else {
        x = axisPlacement(midpoint.x, w, dx, offset, bounds.x, bounds.x + Math.max(w, bounds.width));
        y = Math.round(Math.max(bounds.y, Math.min(midpoint.y - h / 2, maxY)));
    }
    hint.set_position(x, y);
}

/** Presentation only: this module is never called by the image output adapter. */
export class DecorationActors {
    constructor({ width, height, createActor, createLabel = createActor }) {
        this._width = width;
        this._height = height;
        this.actor = createActor({ width, height, reactive: false });
        this._box = createActor({ style_class: 'mirx-annotation-box', reactive: false, visible: false });
        this.actor.add_child(this._box);
        this._ring = 0;
        this._handles = Array.from({ length: 8 }, () =>
            createActor({ style_class: 'mirx-handle', width: 10, height: 10, reactive: false, visible: false }),
        );
        this._handles.forEach((handle) => {
            this.actor.add_child(handle);
        });
        this._bendHandle = createActor({
            style_class: 'mirx-handle mirx-handle-bend',
            width: 10,
            height: 10,
            reactive: false,
            visible: false,
        });
        this.actor.add_child(this._bendHandle);
        this._bendHint = createLabel({
            text: 'Drag to bend',
            style_class: 'mirx-bend-hint',
            reactive: false,
            visible: false,
        });
        this.actor.add_child(this._bendHint);
    }

    _updateBox(annotation, rect) {
        const ring = annotation.type === 'marker' ? 4 : 0;
        const base = annotation.type === 'arrow' ? arrowCurveBounds(annotation) : rect;
        const bounds = {
            x: base.x - ring,
            y: base.y - ring,
            width: base.width + 2 * ring,
            height: base.height + 2 * ring,
        };
        if (ring !== this._ring || (ring && bounds.width !== this._ringSize)) {
            this._ring = ring;
            this._ringSize = bounds.width;
            this._box.set_style(
                ring
                    ? `border: 2px solid rgb(26, 115, 255); border-radius: ${bounds.width / 2}px; box-shadow: 0 0 3px rgba(255, 255, 255, 0.9);`
                    : null,
            );
        }
        this._box.set_position(bounds.x, bounds.y);
        this._box.set_size(bounds.width, bounds.height);
        this._box.show();
    }

    _updateArrowBend(annotation, dragging, monitor) {
        const { midpoint, normal, bend } = arrowGeometry(annotation);
        this._bendHandle.set_position(midpoint.x - 5, midpoint.y - 5);
        this._bendHandle.show();
        if (dragging) {
            this._bendHint.hide();
            return;
        }
        const limit = monitor ?? { x: 0, y: 0, width: this._width, height: this._height };
        this._bendHint.show();
        placeBendHint(this._bendHint, midpoint, normal, bend, limit);
    }

    _hideAll() {
        this._box.hide();
        this._handles.forEach((handle) => {
            handle.hide();
        });
        this._bendHandle.hide();
        this._bendHint.hide();
    }

    update(editor) {
        const annotation = editor.annotations.find((a) => a.id === editor.selectedId);
        const dragging = Boolean(editor.interaction);
        const monitor = editor.monitor ?? null;
        const key = JSON.stringify([annotation ?? null, dragging, monitor]);
        if (key === this._key) return;
        this._key = key;
        if (!annotation) {
            this._hideAll();
            return;
        }
        const rect = annotationRect(annotation);
        this._updateBox(annotation, rect);
        let points = [];
        if (annotation.type === 'arrow') {
            points = [
                { x: annotation.x1, y: annotation.y1 },
                { x: annotation.x2, y: annotation.y2 },
            ];
            this._updateArrowBend(annotation, dragging, monitor);
        } else {
            this._bendHandle.hide();
            this._bendHint.hide();
            if (!['text', 'marker'].includes(annotation.type)) points = handles(rect);
        }
        this._handles.forEach((handle, i) => {
            if (points[i]) {
                handle.set_position(points[i].x - 5, points[i].y - 5);
                handle.show();
            } else {
                handle.hide();
            }
        });
    }
}
