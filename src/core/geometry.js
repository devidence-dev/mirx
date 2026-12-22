/** All geometry is expressed in desktop logical pixels. */
export const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function contains(rect, point) {
    return point.x >= rect.x && point.y >= rect.y && point.x <= rect.x + rect.width && point.y <= rect.y + rect.height;
}

// Half-open boundaries assign shared monitor edges to exactly one monitor.
export function rectAt(rectangles, point) {
    return rectangles.find(
        (m) => point.x >= m.x && point.y >= m.y && point.x < m.x + m.width && point.y < m.y + m.height,
    );
}

// Unlike contains, excludes the rectangle edges.
export function inside(rect, point) {
    return point.x > rect.x && point.y > rect.y && point.x < rect.x + rect.width && point.y < rect.y + rect.height;
}

export function intersect(a, b) {
    const x = Math.max(a.x, b.x);
    const y = Math.max(a.y, b.y);
    const right = Math.min(a.x + a.width, b.x + b.width);
    const bottom = Math.min(a.y + a.height, b.y + b.height);
    return right > x && bottom > y ? { x, y, width: right - x, height: bottom - y } : null;
}

export function fromPoints(a, b) {
    return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(b.x - a.x), height: Math.abs(b.y - a.y) };
}

export function clampPoint(point, bounds) {
    return {
        x: clamp(point.x, bounds.x, bounds.x + bounds.width),
        y: clamp(point.y, bounds.y, bounds.y + bounds.height),
    };
}

export function moveRect(rect, dx, dy, bounds) {
    return {
        ...rect,
        x: clamp(rect.x + dx, bounds.x, bounds.x + Math.max(0, bounds.width - rect.width)),
        y: clamp(rect.y + dy, bounds.y, bounds.y + Math.max(0, bounds.height - rect.height)),
    };
}

export function resizeRect(rect, handle, point, bounds) {
    const p = bounds ? clampPoint(point, bounds) : point;
    let left = rect.x,
        right = rect.x + rect.width;
    let top = rect.y,
        bottom = rect.y + rect.height;
    if (handle.includes('w')) left = p.x;
    if (handle.includes('e')) right = p.x;
    if (handle.includes('n')) top = p.y;
    if (handle.includes('s')) bottom = p.y;
    return fromPoints({ x: left, y: top }, { x: right, y: bottom });
}

export function handles({ x, y, width: w, height: h }) {
    return [
        { id: 'nw', x, y },
        { id: 'n', x: x + w / 2, y },
        { id: 'ne', x: x + w, y },
        { id: 'e', x: x + w, y: y + h / 2 },
        { id: 'se', x: x + w, y: y + h },
        { id: 's', x: x + w / 2, y: y + h },
        { id: 'sw', x, y: y + h },
        { id: 'w', x, y: y + h / 2 },
    ];
}

export const HANDLE_HIT = 8;

export function handleAt(rect, point, tolerance = HANDLE_HIT) {
    return (
        handles(rect)
            .filter((handle) => Math.abs(handle.x - point.x) <= tolerance && Math.abs(handle.y - point.y) <= tolerance)
            .sort((a, b) => Math.hypot(a.x - point.x, a.y - point.y) - Math.hypot(b.x - point.x, b.y - point.y))[0]
            ?.id ?? null
    );
}

const STRAIGHT_BEND_EPS = 1e-4;

export function arrowBend(a) {
    return Number.isFinite(a?.bend) ? a.bend : 0;
}

// Midpoint-constrained quadratic Bézier geometry in logical stage pixels.
// Control point C = M + 2 * bend * N places the curve midpoint (t = 0.5) at M + bend * N.
export function arrowGeometry(a) {
    const start = { x: a.x1, y: a.y1 };
    const end = { x: a.x2, y: a.y2 };
    const dx = a.x2 - a.x1;
    const dy = a.y2 - a.y1;
    const length = Math.hypot(dx, dy);
    const tangent = length ? { x: dx / length, y: dy / length } : { x: 1, y: 0 };
    const normal = { x: -tangent.y, y: tangent.x };
    const chordMid = { x: (a.x1 + a.x2) / 2, y: (a.y1 + a.y2) / 2 };
    const bend = length ? arrowBend(a) : 0;
    const control = { x: chordMid.x + 2 * bend * normal.x, y: chordMid.y + 2 * bend * normal.y };
    const midpoint = { x: chordMid.x + bend * normal.x, y: chordMid.y + bend * normal.y };
    const tipAngle = length ? Math.atan2(end.y - control.y, end.x - control.x) : 0;
    return { start, end, chordMid, length, tangent, normal, bend, control, midpoint, tipAngle };
}

// Tail, tip and the two tangent-aligned head-stroke ends, in logical stage pixels.
export function arrowPoints(a) {
    const width = Math.max(1, a.width || 3);
    const { tipAngle } = arrowGeometry(a);
    const head = Math.max(12, width * 4);
    return [
        [a.x1, a.y1],
        [a.x2, a.y2],
        ...[-1, 1].map((sign) => [
            a.x2 - head * Math.cos(tipAngle + (sign * Math.PI) / 6),
            a.y2 - head * Math.sin(tipAngle + (sign * Math.PI) / 6),
        ]),
    ];
}

function quadraticCoord(p0, p1, p2, t) {
    const u = 1 - t;
    return u * u * p0 + 2 * u * t * p1 + t * t * p2;
}

function axisExtrema(p0, p1, p2) {
    const denom = p0 - 2 * p1 + p2;
    if (Math.abs(denom) <= 1e-12) return [p0, p2];
    const t = (p0 - p1) / denom;
    return t > 0 && t < 1 ? [p0, p2, quadraticCoord(p0, p1, p2, t)] : [p0, p2];
}

// Tight unpadded bounding box covering the quadratic shaft (including axis extrema) and both head wings.
export function arrowCurveBounds(a) {
    const { start, end, control } = arrowGeometry(a);
    const [, , wingA, wingB] = arrowPoints(a);
    const xs = [...axisExtrema(start.x, control.x, end.x), wingA[0], wingB[0]];
    const ys = [...axisExtrema(start.y, control.y, end.y), wingA[1], wingB[1]];
    const x = Math.min(...xs);
    const y = Math.min(...ys);
    return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

function segmentDistance(point, a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    const t = len2 ? clamp(((point.x - a.x) * dx + (point.y - a.y) * dy) / len2, 0, 1) : 0;
    return Math.hypot(point.x - a.x - t * dx, point.y - a.y - t * dy);
}

// Real roots of the depressed cubic s^3 + p*s + q = 0.
function solveDepressedCubic(p, q) {
    if (p >= 0) {
        if (p === 0) return [q === 0 ? 0 : -Math.sign(q) * Math.cbrt(Math.abs(q))];
        const p3 = p / 3;
        const scale = Math.sqrt(p3);
        const c = Math.abs(q) / (2 * scale * p3);
        const w = Math.cbrt(c + Math.hypot(c, 1));
        if (c >= 1) return [-Math.sign(q) * scale * (w - 1 / w)];
        return [-q / (p3 * (w * w + 1 + 1 / (w * w)))];
    }
    const m = Math.sqrt(-p / 3);
    const cosArg = -q / (2 * m * m * m);
    if (Math.abs(cosArg) <= 1) {
        const theta = Math.acos(clamp(cosArg, -1, 1)) / 3;
        const step = (2 * Math.PI) / 3;
        return [2 * m * Math.cos(theta), 2 * m * Math.cos(theta + step), 2 * m * Math.cos(theta + 2 * step)];
    }
    const c = Math.abs(cosArg);
    const w = Math.cbrt(c + c * Math.sqrt(1 - 1 / (c * c)));
    return [-Math.sign(q) * m * (w + 1 / w)];
}

// Analytic distance from point to the arrow shaft in chord-local normalized coordinates.
// Curve is Q(s) = (s, k * (1 - s^2)) for s in [-1, 1], k = bend / (length / 2).
export function arrowShaftDistance(a, point) {
    const { start, end, chordMid, length, tangent, normal, bend } = arrowGeometry(a);
    if (!length || Math.abs(bend) <= STRAIGHT_BEND_EPS) return segmentDistance(point, start, end);
    const h = length / 2;
    const rx = point.x - chordMid.x;
    const ry = point.y - chordMid.y;
    const u = (rx * tangent.x + ry * tangent.y) / h;
    const v = (rx * normal.x + ry * normal.y) / h;
    const k = bend / h;
    const inv2k2 = 0.5 / (k * k);
    const p = inv2k2 + v / k - 1;
    const q = -u * inv2k2;
    let best2 = Infinity;
    for (const root of [-1, 1, ...solveDepressedCubic(p, q)]) {
        const s = clamp(root, -1, 1);
        const du = s - u;
        const dv = k * (1 - s * s) - v;
        const d2 = du * du + dv * dv;
        if (d2 < best2) best2 = d2;
    }
    return Math.sqrt(best2) * h;
}

export function arrowHit(a, point, tolerance = Math.max(5, (a.width || 3) / 2 + 2)) {
    const [, tip, wingA, wingB] = arrowPoints(a);
    const tipPoint = { x: tip[0], y: tip[1] };
    if (
        segmentDistance(point, { x: wingA[0], y: wingA[1] }, tipPoint) <= tolerance ||
        segmentDistance(point, { x: wingB[0], y: wingB[1] }, tipPoint) <= tolerance
    )
        return true;
    return arrowShaftDistance(a, point) <= tolerance;
}

// Numbered marker radius in logical pixels; the minimum keeps one-digit numbers readable.
export function markerRadius(width) {
    return Math.max(10, 4 * width);
}

// Monitor scale from capture; the fallback applies when no monitor is known.
export function monitorScale(monitor, fallback) {
    return monitor?.scale ?? fallback;
}

// Nearest physical-pixel boundary, in logical units.
export function snapToGrid(value, scale) {
    return Math.round(value * scale) / scale;
}

// Integer physical-pixel rectangle of a logical selection. The single source of truth
// for export size and position in every engine and for the dimensions label.
export function physicalRect(selection, scale) {
    const x = Math.round(selection.x * scale),
        y = Math.round(selection.y * scale);
    return {
        x,
        y,
        width: Math.round((selection.x + selection.width) * scale) - x,
        height: Math.round((selection.y + selection.height) * scale) - y,
    };
}

// Nearest integer logical coordinate from `from` in direction `step` (±1) that lands on the physical grid.
function gridLogical(from, scale, step, limit = 240) {
    for (let i = 0, l = from; i <= limit; i++, l += step)
        if (Math.abs(l * scale - Math.round(l * scale)) < 1e-4) return l;
    return null;
}

// Integer logical rectangle covering `physical` whose origin lies exactly on the physical grid,
// so the stage can be painted 1:1 without resampling. offsetX/offsetY locate `physical` inside
// the painted texture. Null when the scale has no small grid-aligned logical period (q > 16 uses a per-edge search).
export function alignedPaintRect(physical, scale) {
    let q = 1;
    while (q <= 16 && Math.abs(q * scale - Math.round(q * scale)) >= 1e-4) q++;
    let lx0, ly0, lx1, ly1;
    if (q <= 16) {
        lx0 = Math.floor(physical.x / scale / q) * q;
        ly0 = Math.floor(physical.y / scale / q) * q;
        lx1 = Math.ceil((physical.x + physical.width) / scale / q) * q;
        ly1 = Math.ceil((physical.y + physical.height) / scale / q) * q;
    } else {
        lx0 = gridLogical(Math.floor(physical.x / scale), scale, -1);
        ly0 = gridLogical(Math.floor(physical.y / scale), scale, -1);
        lx1 = gridLogical(Math.ceil((physical.x + physical.width) / scale), scale, 1);
        ly1 = gridLogical(Math.ceil((physical.y + physical.height) / scale), scale, 1);
        if (lx0 === null || ly0 === null || lx1 === null || ly1 === null) return null;
    }
    const rect = { x: lx0, y: ly0, width: lx1 - lx0, height: ly1 - ly0 };
    const offsetX = physical.x - Math.round(lx0 * scale),
        offsetY = physical.y - Math.round(ly0 * scale);
    if (
        offsetX < 0 ||
        offsetY < 0 ||
        offsetX + physical.width > Math.round(rect.width * scale) ||
        offsetY + physical.height > Math.round(rect.height * scale)
    )
        return null;
    return { rect, offsetX, offsetY };
}
