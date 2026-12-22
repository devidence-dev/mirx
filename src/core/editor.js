import {
    contains,
    rectAt,
    handles,
    arrowBend,
    arrowGeometry,
    arrowHit,
    inside,
    intersect,
    fromPoints,
    clampPoint,
    moveRect,
    resizeRect,
    handleAt,
    markerRadius,
    HANDLE_HIT,
} from './geometry.js';
import { CommandHistory } from './history.js';
import { COLORS } from './palette.js';

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const startOf = (annotation) => ({ x: annotation.x1, y: annotation.y1 });
const endOf = (annotation) => ({ x: annotation.x2, y: annotation.y2 });
const DRAG_THRESHOLD = 5;
export const ARROW_BEND_SNAP = 4;
export const DRAWING_TOOLS = ['arrow', 'rectangle', 'circle', 'marker', 'highlighter', 'pixelate', 'text'];
export const WIDTH_RANGE = Object.freeze({ min: 1, max: 30 });
const validWidth = (value) => Number.isInteger(value) && value >= WIDTH_RANGE.min && value <= WIDTH_RANGE.max;

export function normalizeAppearance({ color, width, gradient, toolWidths } = {}) {
    const widths = {};
    if (toolWidths && typeof toolWidths === 'object') {
        for (const tool of DRAWING_TOOLS) if (validWidth(toolWidths[tool])) widths[tool] = toolWidths[tool];
    }
    return {
        color: typeof color === 'string' && /^#[0-9a-fA-F]{6}$/.test(color) ? color : COLORS[0][0],
        width: validWidth(width) ? width : 3,
        gradient: typeof gradient === 'boolean' ? gradient : false,
        toolWidths: widths,
    };
}

export function supportsGradient(type) {
    return ['arrow', 'rectangle', 'circle', 'marker'].includes(type);
}

export function annotationRect(annotation) {
    if (annotation.type === 'marker') {
        const r = markerRadius(annotation.width);
        return { x: annotation.x1 - r, y: annotation.y1 - r, width: 2 * r, height: 2 * r };
    }
    return fromPoints(startOf(annotation), endOf(annotation));
}

// Labels are derived from array order, so delete, undo and redo need no renumbering.
export function markerNumbers(annotations) {
    const numbers = new Map();
    for (const annotation of annotations)
        if (annotation.type === 'marker') numbers.set(annotation.id, numbers.size + 1);
    return numbers;
}

// Closest point on an ellipse, using the same monotone root as the ellipse shader.
function ellipseDistance(x, y, rx, ry) {
    x = Math.abs(x);
    y = Math.abs(y);
    if (rx < ry) {
        [rx, ry] = [ry, rx];
        [x, y] = [y, x];
    }
    const rx2 = rx * rx;
    const ry2 = ry * ry;
    if (y === 0) {
        const gap = rx2 - ry2;
        if (rx * x >= gap) return Math.abs(x - rx);
        const closestX = (rx2 * x) / gap;
        return Math.hypot(x - closestX, ry * Math.sqrt(Math.max(0, 1 - (closestX * closestX) / rx2)));
    }
    let lo = ry * y - ry2;
    let hi = Math.hypot(rx * x, ry * y);
    for (let i = 0; i < 48; i++) {
        const t = (lo + hi) / 2;
        if (t === lo || t === hi) break;
        const qx = (rx * x) / (t + rx2);
        const qy = (ry * y) / (t + ry2);
        if (qx * qx + qy * qy > 1) lo = t;
        else hi = t;
    }
    const t = hi;
    return Math.hypot(x - (rx2 * x) / (t + rx2), y - (ry2 * y) / (t + ry2));
}

function hasVisibleGeometry(annotation) {
    if (annotation.type === 'arrow') return annotation.x1 !== annotation.x2 || annotation.y1 !== annotation.y2;
    const { width, height } = annotationRect(annotation);
    return width > 0 && height > 0;
}

function draggedHandle(rect, handle, start, point) {
    const origin = handles(rect).find((h) => h.id === handle);
    return { x: origin.x + point.x - start.x, y: origin.y + point.y - start.y };
}

export function annotationHit(annotation, point) {
    const rect = annotationRect(annotation);
    const tolerance = Math.max(5, annotation.width / 2 + 2);
    switch (annotation.type) {
        case 'arrow':
            return arrowHit(annotation, point, tolerance);
        case 'pixelate':
        case 'highlighter':
        case 'text':
            return contains(rect, point);
        case 'rectangle': {
            const outer = {
                x: rect.x - tolerance,
                y: rect.y - tolerance,
                width: rect.width + 2 * tolerance,
                height: rect.height + 2 * tolerance,
            };
            const inner = {
                x: rect.x + tolerance,
                y: rect.y + tolerance,
                width: Math.max(0, rect.width - 2 * tolerance),
                height: Math.max(0, rect.height - 2 * tolerance),
            };
            return (
                contains(outer, point) &&
                (rect.width <= 2 * tolerance || rect.height <= 2 * tolerance || !contains(inner, point))
            );
        }
        case 'circle': {
            const rx = rect.width / 2,
                ry = rect.height / 2;
            if (!rx || !ry) return false;
            const x = point.x - rect.x - rx;
            const y = point.y - rect.y - ry;
            if (Math.abs(x) > rx + tolerance || Math.abs(y) > ry + tolerance) return false;
            return ellipseDistance(x, y, rx, ry) <= tolerance;
        }
        case 'marker':
            return distance(point, startOf(annotation)) <= markerRadius(annotation.width);
        default:
            return false;
    }
}

function estimateText({ text, width }) {
    const lines = text.split('\n');
    const fontSize = Math.max(14, width * 5);
    return {
        width: Math.max(1, ...lines.map((line) => line.length)) * fontSize * 0.6,
        height: lines.length * fontSize * 1.2,
    };
}

function squareEnd(start, point) {
    const size = Math.max(Math.abs(point.x - start.x), Math.abs(point.y - start.y));
    return { x: start.x + (point.x < start.x ? -size : size), y: start.y + (point.y < start.y ? -size : size) };
}

/** Session model. It has no knowledge of GNOME, the clipboard, files or rendering. */
export class Editor {
    ctrlSelect = false;

    constructor({
        monitors,
        windows = [],
        color = '#ff0000',
        width = 3,
        gradient = false,
        toolWidths = {},
        onPreferenceChange = () => {},
        measureText = estimateText,
    }) {
        this.monitors = monitors;
        this.windows = windows;
        this.selection = null;
        this.monitor = null;
        this.annotations = [];
        this.selectedId = null;
        this.tool = null;
        const appearance = normalizeAppearance({ color, width, gradient, toolWidths });
        this.fallbackWidth = appearance.width;
        this.toolWidths = appearance.toolWidths;
        this.style = { color: appearance.color, width: appearance.width, gradient: appearance.gradient };
        this.onPreferenceChange = onPreferenceChange;
        this.hover = null;
        this.draft = null;
        this.history = new CommandHistory();
        this.measureText = measureText;
        this._gesture = null;
        this._nextId = 1;
    }

    _snapshot() {
        return this.history.snapshot(this.annotations);
    }

    _commit(before) {
        this.history.commit(before, this.annotations);
    }

    _measure(annotation) {
        const size = this.measureText({ text: annotation.text, width: annotation.width });
        annotation.x2 = annotation.x1 + size.width;
        annotation.y2 = annotation.y1 + size.height;
    }

    _selected() {
        return this.annotations.find((annotation) => annotation.id === this.selectedId);
    }

    _gradientFor(type) {
        return Boolean(this.style.gradient) && supportsGradient(type);
    }

    get selecting() {
        return this.tool === 'select' || this.ctrlSelect;
    }

    get interaction() {
        return this._gesture?.kind ?? null;
    }

    get interactionHandle() {
        return this._gesture?.handle ?? null;
    }

    hitTarget(point) {
        if (!this.selection) return { kind: 'none' };
        const selectionHandle = handleAt(this.selection, point);
        if (!this.selecting && this.tool === null) return this._hitIdle(point, selectionHandle);
        if (!this.selecting) return this._hitDrawing(point, selectionHandle);
        const selected = this._selected();
        if (selected && !['text', 'marker'].includes(selected.type)) {
            const handle = this._selectedHandleAt(selected, point);
            if (handle) return { kind: 'annotation-handle', handle };
        }
        if (selectionHandle) return { kind: 'selection-handle', handle: selectionHandle };
        if (!contains(this.selection, point)) return { kind: 'outside' };
        const hit = this.annotations.findLast((annotation) => annotationHit(annotation, point));
        return hit ? { kind: 'annotation', id: hit.id } : { kind: 'selection' };
    }

    // Idle: only the selection handles react; everything else inside the selection is inert.
    _hitIdle(point, selectionHandle) {
        if (selectionHandle) return { kind: 'selection-handle', handle: selectionHandle };
        return { kind: contains(this.selection, point) ? 'inert' : 'outside' };
    }

    _hitDrawing(point, selectionHandle) {
        if (selectionHandle && !inside(this.selection, point))
            return { kind: 'selection-handle', handle: selectionHandle };
        return { kind: contains(this.selection, point) ? 'canvas' : 'outside' };
    }

    _windowAt(point, monitor) {
        const window = rectAt(this.windows, point);
        return window && monitor ? intersect(window, monitor) : null;
    }

    _monitorRect(monitor) {
        return monitor ? { x: monitor.x, y: monitor.y, width: monitor.width, height: monitor.height } : null;
    }

    get sizeTarget() {
        return this._selected()?.type ?? (DRAWING_TOOLS.includes(this.tool) ? this.tool : null);
    }

    setCtrlSelect(on) {
        this.ctrlSelect = Boolean(on);
        // A selection only exists while selecting; releasing Ctrl returns to drawing with the active tool.
        // A drag in progress finishes first: pointerUp deselects then.
        if (!this.selecting && !this._gesture) this.selectedId = null;
    }

    setTool(tool) {
        this.tool = tool;
        this.selectedId = null;
        this.style.width = this.toolWidths[tool] ?? this.fallbackWidth;
    }

    _editColor(color, selected, patch) {
        if (typeof color !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(color)) return;
        if (color === this.style.color && (!selected || color === selected.color)) return;
        this.style.color = color;
        if (selected) selected.color = color;
        patch.color = color;
    }

    _editGradient(gradient, selected, patch) {
        if (typeof gradient !== 'boolean') return;
        const changesSelected = selected && supportsGradient(selected.type) && Boolean(selected.gradient) !== gradient;
        if (gradient === this.style.gradient && !changesSelected) return;
        this.style.gradient = gradient;
        if (changesSelected) selected.gradient = gradient;
        patch.gradient = gradient;
    }

    _editWidth(width, selected, patch) {
        const target = this.sizeTarget;
        if (!target || !validWidth(width) || width === (selected ? selected.width : this.style.width)) return;
        this.toolWidths[target] = width;
        if (selected) {
            selected.width = width;
            if (selected.type === 'text') this._measure(selected);
        } else this.style.width = width;
        patch.toolWidth = { tool: target, width };
    }

    setStyle(style) {
        const before = this._snapshot();
        const selected = this._selected();
        const patch = {};
        this._editColor(style.color, selected, patch);
        this._editGradient(style.gradient, selected, patch);
        this._editWidth(style.width, selected, patch);
        this._commit(before);
        if (Object.keys(patch).length) this.onPreferenceChange(patch);
    }

    selectMonitor(point) {
        const monitor = rectAt(this.monitors, point);
        if (!monitor) return false;
        this.monitor = monitor;
        this.selection = this._monitorRect(monitor);
        this.selectedId = null;
        return true;
    }

    pointerDown(point, { clickCount = 1 } = {}) {
        if (!this.selection) return this._beginSelect(point);
        const target = this.hitTarget(point);
        if (target.kind === 'selection-handle') {
            if (this.selecting) this.selectedId = null;
            this._gesture = {
                kind: 'selection-resize',
                handle: target.handle,
                start: point,
                original: { ...this.selection },
            };
            return null;
        }
        if (this.selecting) return this._pointerDownSelect(point, clickCount, target);
        if (target.kind === 'canvas') return this._pointerDownWithTool(point);
        return null;
    }

    _beginSelect(point) {
        const monitor = rectAt(this.monitors, point);
        if (monitor) {
            this.monitor = monitor;
            this._gesture = { kind: 'select', start: point, monitor, window: this._windowAt(point, monitor) };
        }
        return null;
    }

    _newAnnotationAt(type, point) {
        return {
            id: this._nextId++,
            type,
            ...this.style,
            gradient: this._gradientFor(type),
            x1: point.x,
            y1: point.y,
            x2: point.x,
            y2: point.y,
        };
    }

    _pointerDownWithTool(point) {
        if (this.tool === 'text') return { newText: { ...point } };
        if (this.tool === 'marker') {
            const before = this._snapshot();
            this.annotations.push(this._newAnnotationAt('marker', point));
            this._commit(before);
            return null;
        }
        this.draft = this._newAnnotationAt(this.tool, point);
        this._gesture = { kind: 'draw', start: point, before: this._snapshot() };
        return null;
    }

    _selectedHandleAt(selected, point) {
        if (selected.type !== 'arrow') return handleAt(annotationRect(selected), point);
        const { midpoint } = arrowGeometry(selected);
        // Endpoint precedence for exact distance ties.
        const candidates = [
            { id: 'start', center: startOf(selected) },
            { id: 'end', center: endOf(selected) },
            { id: 'bend', center: midpoint },
        ];
        let best = null;
        let bestDistance = Infinity;
        for (const { id, center } of candidates) {
            const d = distance(point, center);
            if (d <= HANDLE_HIT && d < bestDistance) {
                best = id;
                bestDistance = d;
            }
        }
        return best;
    }

    // The Select and move tool consumes the same target as cursor feedback.
    _pointerDownSelect(point, clickCount, target) {
        if (target.kind === 'annotation-handle') {
            this._gesture = {
                kind: 'annotation-resize',
                handle: target.handle,
                start: point,
                original: { ...this._selected() },
                before: this._snapshot(),
            };
            return null;
        }
        if (target.kind === 'annotation') {
            this.selectedId = target.id;
            const hit = this._selected();
            if (hit.type === 'text' && clickCount >= 2) return { editText: hit.id };
            this._gesture = {
                kind: 'annotation-move',
                start: point,
                original: { ...hit },
                before: this._snapshot(),
            };
            return null;
        }
        this.selectedId = null;
        if (target.kind === 'selection')
            this._gesture = { kind: 'selection-move', start: point, original: { ...this.selection } };
        return null;
    }

    pointerMove(point, { shift = false } = {}) {
        const gesture = this._gesture;
        if (!gesture) {
            if (!this.selection) {
                const monitor = rectAt(this.monitors, point);
                // With no window under the pointer, a click selects the monitor, so the hover shows it.
                this.hover = this._windowAt(point, monitor) ?? this._monitorRect(monitor);
            }
            return;
        }
        switch (gesture.kind) {
            case 'select':
                this.draft =
                    distance(point, gesture.start) >= DRAG_THRESHOLD
                        ? fromPoints(gesture.start, clampPoint(point, gesture.monitor))
                        : null;
                break;
            case 'draw': {
                const end = shift && this.draft.type === 'circle' ? squareEnd(gesture.start, point) : point;
                this.draft.x2 = end.x;
                this.draft.y2 = end.y;
                break;
            }
            case 'selection-move':
                this.selection = moveRect(
                    gesture.original,
                    point.x - gesture.start.x,
                    point.y - gesture.start.y,
                    this.monitor,
                );
                break;
            case 'selection-resize':
                this.selection = this._resizeSelection(
                    gesture.original,
                    gesture.handle,
                    draggedHandle(gesture.original, gesture.handle, gesture.start, point),
                );
                break;
            default:
                this._transformAnnotation(gesture, point);
        }
    }

    _transformAnnotation(gesture, point) {
        const annotation = this._selected();
        if (!annotation) return;
        if (gesture.kind === 'annotation-move') {
            const dx = point.x - gesture.start.x,
                dy = point.y - gesture.start.y;
            annotation.x1 = gesture.original.x1 + dx;
            annotation.x2 = gesture.original.x2 + dx;
            annotation.y1 = gesture.original.y1 + dy;
            annotation.y2 = gesture.original.y2 + dy;
        } else if (gesture.handle === 'bend') {
            this._bendAnnotation(annotation, gesture, point);
        } else if (['start', 'end'].includes(gesture.handle)) {
            const end = gesture.handle === 'start' ? 1 : 2;
            const other = end === 1 ? 2 : 1;
            const x = gesture.original[`x${end}`] + point.x - gesture.start.x;
            const y = gesture.original[`y${end}`] + point.y - gesture.start.y;
            if (x === annotation[`x${other}`] && y === annotation[`y${other}`]) return;
            annotation[`x${end}`] = x;
            annotation[`y${end}`] = y;
        } else {
            this._resizeAnnotation(annotation, gesture, point);
        }
    }

    _bendAnnotation(annotation, gesture, point) {
        const dx = point.x - gesture.start.x;
        const dy = point.y - gesture.start.y;
        const { normal } = arrowGeometry(gesture.original);
        const rawBend = arrowBend(gesture.original) + dx * normal.x + dy * normal.y;
        if (Math.abs(rawBend) <= ARROW_BEND_SNAP) delete annotation.bend;
        else annotation.bend = rawBend;
    }

    _resizeAnnotation(annotation, gesture, point) {
        const original = annotationRect(gesture.original);
        const rect = resizeRect(
            original,
            gesture.handle,
            draggedHandle(original, gesture.handle, gesture.start, point),
        );
        if (!rect.width || !rect.height) return;
        if (
            rect.x === original.x &&
            rect.y === original.y &&
            rect.width === original.width &&
            rect.height === original.height
        ) {
            Object.assign(annotation, gesture.original);
            return;
        }
        annotation.x1 = rect.x;
        annotation.y1 = rect.y;
        annotation.x2 = rect.x + rect.width;
        annotation.y2 = rect.y + rect.height;
    }

    pointerUp(point, options = {}) {
        const gesture = this._gesture;
        if (!gesture) return null;
        this.pointerMove(point, options);
        if (gesture.kind === 'select') {
            this._finishSelect(point, gesture);
        } else if (gesture.kind === 'draw') {
            if (hasVisibleGeometry(this.draft)) {
                this.annotations.push(this.draft);
                this._commit(gesture.before);
            }
            this.draft = null;
        } else if (gesture.kind === 'selection-move' || gesture.kind === 'selection-resize') {
            this.history.commitSelection(gesture.original, this.selection);
        } else if (gesture.before) {
            this._commit(gesture.before);
        }
        this._gesture = null;
        if (!this.selecting) this.selectedId = null;
        return null;
    }

    _finishSelect(point, gesture) {
        this.selection =
            distance(point, gesture.start) < DRAG_THRESHOLD
                ? (gesture.window ?? this._monitorRect(gesture.monitor))
                : fromPoints(gesture.start, clampPoint(point, gesture.monitor));
        if (this.selection && (!this.selection.width || !this.selection.height)) this.selection = null;
        this.draft = null;
        this.hover = null;
    }

    _resizeSelection(rect, handle, point) {
        const p = clampPoint(point, this.monitor);
        if (handle.includes('w') && p.x === rect.x + rect.width) p.x -= 1;
        if (handle.includes('e') && p.x === rect.x) p.x += 1;
        if (handle.includes('n') && p.y === rect.y + rect.height) p.y -= 1;
        if (handle.includes('s') && p.y === rect.y) p.y += 1;
        return resizeRect(rect, handle, p, this.monitor);
    }

    addText(point, text) {
        if (!text || !this.selection || !contains(this.selection, point)) return null;
        const before = this._snapshot();
        const annotation = {
            id: this._nextId++,
            type: 'text',
            ...this.style,
            gradient: this._gradientFor('text'),
            x1: point.x,
            y1: point.y,
            x2: point.x,
            y2: point.y,
            text,
        };
        this._measure(annotation);
        this.annotations.push(annotation);
        this._commit(before);
        return annotation.id;
    }

    updateText(id, text) {
        const annotation = this.annotations.find((a) => a.id === id && a.type === 'text');
        if (!annotation) return false;
        const before = this._snapshot();
        annotation.text = text;
        this._measure(annotation);
        this._commit(before);
        return true;
    }

    nudge(dx, dy, resize = false) {
        if (!this.selection || !this.monitor || this.selectedId !== null) return;
        this.selection = resize
            ? this._resizeSelection(this.selection, 'se', {
                  x: this.selection.x + this.selection.width + dx,
                  y: this.selection.y + this.selection.height + dy,
              })
            : moveRect(this.selection, dx, dy, this.monitor);
    }

    undo() {
        const result = this.history.undo(this.annotations);
        if (!result) return false;
        this.annotations = result.annotations;
        if (result.selection) this.selection = { ...result.selection };
        if (!this._selected()) this.selectedId = null;
        return true;
    }

    redo() {
        const result = this.history.redo(this.annotations);
        if (!result) return false;
        this.annotations = result.annotations;
        if (result.selection) this.selection = { ...result.selection };
        if (!this._selected()) this.selectedId = null;
        return true;
    }

    deleteSelected() {
        if (!this._selected()) return false;
        const before = this._snapshot();
        this.annotations = this.annotations.filter((annotation) => annotation.id !== this.selectedId);
        this.selectedId = null;
        this._commit(before);
        return true;
    }

    escape() {
        if (this.selectedId !== null) {
            this.selectedId = null;
            return 'handled';
        }
        return 'close';
    }
}
