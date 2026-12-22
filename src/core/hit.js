import { arrowHit, contains, markerRadius } from './geometry.js';
import { annotationRect } from './annotationTypes.js';

export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const startOf = (annotation) => ({ x: annotation.x1, y: annotation.y1 });
export const endOf = (annotation) => ({ x: annotation.x2, y: annotation.y2 });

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
