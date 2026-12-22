import { arrowCurveBounds, fromPoints, markerRadius } from './geometry.js';

// Facts about each annotation type. Unknown types get the base entry.
const BASE = {
    gradient: false,
    resizable: true, // has resize handles
    endpoints: false, // dragged at its two ends instead of handles
    ring: 0, // extra outline around the box, in logical pixels
    rect: (a) => fromPoints({ x: a.x1, y: a.y1 }, { x: a.x2, y: a.y2 }),
    box: (_a, rect) => rect,
    visible: (a) => {
        const { width, height } = typeFacts(a.type).rect(a);
        return width > 0 && height > 0;
    },
};

const TYPES = {
    arrow: {
        ...BASE,
        gradient: true,
        endpoints: true,
        box: (a) => arrowCurveBounds(a),
        visible: (a) => a.x1 !== a.x2 || a.y1 !== a.y2,
    },
    rectangle: { ...BASE, gradient: true },
    circle: { ...BASE, gradient: true },
    marker: {
        ...BASE,
        gradient: true,
        resizable: false,
        ring: 4,
        rect: (a) => {
            const r = markerRadius(a.width);
            return { x: a.x1 - r, y: a.y1 - r, width: 2 * r, height: 2 * r };
        },
    },
    highlighter: { ...BASE },
    pixelate: { ...BASE },
    text: { ...BASE, resizable: false },
};

export function typeFacts(type) {
    return Object.hasOwn(TYPES, type) ? TYPES[type] : BASE;
}

export const supportsGradient = (type) => typeFacts(type).gradient;
export const annotationRect = (annotation) => typeFacts(annotation.type).rect(annotation);
export const hasVisibleGeometry = (annotation) => typeFacts(annotation.type).visible(annotation);
