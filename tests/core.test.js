import test from 'node:test';
import assert from 'node:assert/strict';
import {
    contains,
    inside,
    intersect,
    fromPoints,
    clampPoint,
    moveRect,
    resizeRect,
    handles,
    handleAt,
    arrowBend,
    arrowCurveBounds,
    arrowGeometry,
    arrowHit,
    arrowPoints,
    arrowShaftDistance,
    physicalRect,
    alignedPaintRect,
    markerRadius,
    snapToGrid,
} from '../src/core/geometry.js';
import { ARROW_BEND_SNAP, Editor, markerNumbers } from '../src/core/editor.js';
import { annotationRect, supportsGradient } from '../src/core/annotationTypes.js';
import { annotationHit } from '../src/core/hit.js';

test('selection handles remain available while an annotation tool is active', () => {
    const e = new Editor({ monitors: [{ x: 0, y: 0, width: 800, height: 600 }] });
    e.selectMonitor({ x: 100, y: 100 });
    e.setTool('arrow');
    e.pointerDown({ x: 800, y: 300 });
    assert.equal(e.interaction, 'selection-resize');
    e.pointerUp({ x: 700, y: 300 });
    assert.equal(e.selection.width, 700);
    assert.deepEqual(e.annotations, []);
    assert.equal(e.draft, null);
});
const monitors = [
    { x: 0, y: 0, width: 500, height: 400, scale: 2 },
    { x: 500, y: 0, width: 300, height: 400, scale: 1 },
];
const windows = [
    { x: 450, y: 30, width: 100, height: 100 },
    { x: 30, y: 30, width: 200, height: 180 },
];
const editor = () => new Editor({ monitors, windows });
function drag(e, a, b, opts = {}) {
    e.pointerDown(a, opts);
    e.pointerMove(b, opts);
    e.pointerUp(b, opts);
}
function selection(e) {
    drag(e, { x: 20, y: 20 }, { x: 400, y: 350 });
}
function draw(e, type, a = { x: 80, y: 80 }, b = { x: 200, y: 160 }, opts = {}) {
    e.setTool(type);
    drag(e, a, b, opts);
    e.setTool('select');
}
test('geometry normalizes, clips, moves, and exposes eight handles', () => {
    assert.deepEqual(fromPoints({ x: 8, y: 9 }, { x: 2, y: 3 }), { x: 2, y: 3, width: 6, height: 6 });
    assert.deepEqual(intersect({ x: 0, y: 0, width: 10, height: 10 }, { x: 8, y: -2, width: 6, height: 5 }), {
        x: 8,
        y: 0,
        width: 2,
        height: 3,
    });
    assert.equal(intersect({ x: 0, y: 0, width: 2, height: 2 }, { x: 2, y: 0, width: 2, height: 2 }), null);
    assert.equal(contains({ x: 0, y: 0, width: 10, height: 10 }, { x: 10, y: 10 }), true);
    assert.equal(inside({ x: 0, y: 0, width: 10, height: 10 }, { x: 5, y: 5 }), true);
    assert.equal(inside({ x: 0, y: 0, width: 10, height: 10 }, { x: 0, y: 5 }), false);
    assert.equal(inside({ x: 0, y: 0, width: 10, height: 10 }, { x: 20, y: 5 }), false);
    assert.deepEqual(clampPoint({ x: -1, y: 12 }, { x: 0, y: 0, width: 10, height: 10 }), { x: 0, y: 10 });
    assert.deepEqual(moveRect({ x: 2, y: 2, width: 4, height: 4 }, 20, -10, { x: 0, y: 0, width: 10, height: 10 }), {
        x: 6,
        y: 0,
        width: 4,
        height: 4,
    });
    assert.deepEqual(
        resizeRect({ x: 2, y: 2, width: 4, height: 4 }, 'nw', { x: 8, y: 9 }, { x: 0, y: 0, width: 10, height: 10 }),
        { x: 6, y: 6, width: 2, height: 3 },
    );
    assert.equal(handles({ x: 0, y: 0, width: 20, height: 20 }).length, 8);
    assert.equal(handleAt({ x: 0, y: 0, width: 20, height: 20 }, { x: 10, y: 0 }), 'n');
});
test('hover and click choose topmost window clipped to the starting monitor', () => {
    const e = editor();
    e.pointerMove({ x: 470, y: 50 });
    assert.deepEqual(e.hover, { x: 450, y: 30, width: 50, height: 100 });
    drag(e, { x: 470, y: 50 }, { x: 472, y: 52 });
    assert.deepEqual(e.selection, { x: 450, y: 30, width: 50, height: 100 });
});
test('click on empty space selects the monitor under the pointer and hover previews it', () => {
    const rect = ({ scale, ...r }) => r,
        m0 = rect(monitors[0]),
        m1 = rect(monitors[1]);
    const e = editor();
    e.pointerMove({ x: 400, y: 300 });
    assert.deepEqual(e.hover, m0);
    e.pointerMove({ x: 600, y: 300 });
    assert.deepEqual(e.hover, m1);
    e.pointerMove({ x: 470, y: 50 });
    assert.deepEqual(e.hover, { x: 450, y: 30, width: 50, height: 100 });
    e.pointerMove({ x: 900, y: 900 });
    assert.equal(e.hover, null);
    drag(e, { x: 400, y: 300 }, { x: 402, y: 301 });
    assert.deepEqual(e.selection, m0);
    assert.equal(e.monitor, monitors[0]);
    assert.equal(e.hover, null);
    e.pointerMove({ x: 600, y: 300 });
    assert.equal(e.hover, null);
    const top = editor();
    drag(top, { x: 700, y: 5 }, { x: 700, y: 5 });
    assert.deepEqual(top.selection, m1);
    const win = editor();
    drag(win, { x: 100, y: 100 }, { x: 100, y: 100 });
    assert.deepEqual(win.selection, windows[1]);
    const free = editor();
    drag(free, { x: 300, y: 300 }, { x: 600, y: 380 });
    assert.deepEqual(free.selection, { x: 300, y: 300, width: 200, height: 80 });
    const outside = editor();
    drag(outside, { x: 900, y: 900 }, { x: 900, y: 900 });
    assert.equal(outside.selection, null);
});
test('selection drag and movement stay on starting monitor without moving annotations', () => {
    const e = editor();
    drag(e, { x: 400, y: 300 }, { x: 800, y: -10 });
    assert.deepEqual(e.selection, { x: 400, y: 0, width: 100, height: 300 });
    e.selectMonitor({ x: 20, y: 20 });
    e.nudge(10, 10);
    assert.equal(e.selection.x, 0);
    e.selection = { x: 20, y: 20, width: 300, height: 250 };
    draw(e, 'rectangle');
    const before = structuredClone(e.annotations);
    drag(e, { x: 250, y: 200 }, { x: 300, y: 220 });
    assert.deepEqual(e.annotations, before);
    assert.equal(e.selection.x, 70);
    e.nudge(1, 1, true);
    assert.equal(e.selection.width, 301);
});
test('undo and redo also revert selection moves and resizes', () => {
    const e = editor();
    e.selectMonitor({ x: 20, y: 20 });
    e.selection = { x: 20, y: 20, width: 300, height: 250 };
    draw(e, 'rectangle');
    drag(e, { x: 250, y: 200 }, { x: 300, y: 220 });
    assert.equal(e.selection.x, 70);
    assert.equal(e.undo(), true);
    assert.deepEqual(e.selection, { x: 20, y: 20, width: 300, height: 250 });
    assert.equal(e.annotations.length, 1);
    assert.equal(e.redo(), true);
    assert.equal(e.selection.x, 70);
    assert.equal(e.undo(), true);
    assert.equal(e.undo(), true);
    assert.equal(e.annotations.length, 0);
});
test('shape hit testing distinguishes empty interiors and topmost objects', () => {
    const e = editor();
    selection(e);
    draw(e, 'rectangle');
    assert.equal(annotationHit(e.annotations[0], { x: 140, y: 120 }), false);
    draw(e, 'pixelate', { x: 100, y: 90 }, { x: 180, y: 150 });
    e.pointerDown({ x: 140, y: 120 });
    assert.equal(e.selectedId, e.annotations[1].id);
    e.pointerUp({ x: 140, y: 120 });
    assert.equal(annotationHit({ type: 'circle', width: 3, x1: 0, y1: 0, x2: 100, y2: 100 }, { x: 50, y: 50 }), false);
    assert.equal(annotationHit({ type: 'arrow', width: 3, x1: 0, y1: 0, x2: 100, y2: 100 }, { x: 50, y: 50 }), true);
});
test('drawing, moving, resizing, styling and deletion are undoable', () => {
    const e = editor();
    selection(e);
    draw(e, 'rectangle');
    const initial = structuredClone(e.annotations);
    drag(e, { x: 140, y: 80 }, { x: 160, y: 100 });
    assert.equal(e.annotations[0].x1, 100);
    assert.equal(e.undo(), true);
    assert.deepEqual(e.annotations, initial);
    assert.equal(e.redo(), true);
    const moved = structuredClone(e.annotations);
    drag(e, { x: 100, y: 100 }, { x: 50, y: 40 });
    assert.equal(e.annotations[0].x1, 50);
    e.undo();
    assert.deepEqual(e.annotations, moved);
    e.setStyle({ color: '#0000ff', width: 6 });
    assert.equal(e.annotations[0].color, '#0000ff');
    e.undo();
    assert.equal(e.annotations[0].color, '#ff0000');
    e.redo();
    e.deleteSelected();
    assert.equal(e.annotations.length, 0);
    e.undo();
    assert.equal(e.annotations.length, 1);
    e.undo();
    draw(e, 'arrow');
    assert.equal(e.redo(), false);
});
test('annotation move and resize keep independent originals without structuredClone', () => {
    const nativeClone = globalThis.structuredClone;
    try {
        globalThis.structuredClone = undefined;
        const e = editor();
        selection(e);
        draw(e, 'rectangle');
        const original = { ...e.annotations[0] };
        e.pointerDown({ x: 140, y: 80 });
        e.pointerMove({ x: 150, y: 90 });
        e.pointerUp({ x: 160, y: 100 });
        assert.equal(e.annotations[0].x1, 100);
        assert.equal(e.annotations[0].y1, 100);
        assert.equal(e.undo(), true);
        assert.deepEqual(e.annotations[0], original);
        e.pointerDown({ x: 80, y: 80 });
        e.pointerMove({ x: 60, y: 50 });
        e.pointerUp({ x: 50, y: 40 });
        assert.equal(e.annotations[0].x1, 50);
        assert.equal(e.annotations[0].y1, 40);
        assert.equal(e.annotations[0].x2, original.x2);
        assert.equal(e.annotations[0].y2, original.y2);
        assert.equal(e.undo(), true);
        assert.deepEqual(e.annotations[0], original);
    } finally {
        globalThis.structuredClone = nativeClone;
    }
});
test('arrow endpoints, circle shift, text, escape', () => {
    const e = editor();
    selection(e);
    draw(e, 'circle', { x: 80, y: 80 }, { x: 130, y: 100 }, { shift: true });
    assert.equal(e.annotations[0].x2, 130);
    assert.equal(e.annotations[0].y2, 130);
    draw(e, 'arrow', { x: 220, y: 100 }, { x: 320, y: 150 });
    e.pointerDown({ x: 270, y: 125 });
    e.pointerUp({ x: 270, y: 125 });
    drag(e, { x: 320, y: 150 }, { x: 350, y: 180 });
    assert.equal(e.annotations[1].x1, 220);
    assert.equal(e.annotations[1].x2, 350);
    e.setTool('text');
    assert.deepEqual(e.pointerDown({ x: 90, y: 200 }), { newText: { x: 90, y: 200 } });
    const id = e.addText({ x: 90, y: 200 }, 'hello');
    e.setTool('select');
    assert.deepEqual(e.pointerDown({ x: 105, y: 205 }, { clickCount: 2 }), { editText: id });
    e.updateText(id, 'hello\nworld');
    assert.equal(e.annotations.at(-1).text, 'hello\nworld');
    e.undo();
    assert.equal(e.annotations.at(-1).text, 'hello');
    assert.equal(e.escape(), 'handled');
    assert.equal(e.escape(), 'close');
});

test('monitor boundary is half open and drag threshold is five pixels', () => {
    const e = editor();
    assert.equal(e.selectMonitor({ x: 500, y: 100 }), true);
    assert.equal(e.selection.x, 500);
    const click = editor();
    drag(click, { x: 40, y: 40 }, { x: 44, y: 40 });
    assert.deepEqual(click.selection, windows[1]);
    const threshold = editor();
    drag(threshold, { x: 40, y: 40 }, { x: 43, y: 44 });
    assert.deepEqual(threshold.selection, { x: 40, y: 40, width: 3, height: 4 });
    const line = editor();
    drag(line, { x: 40, y: 40 }, { x: 80, y: 40 });
    assert.equal(line.selection, null);
});

test('each selection handle resizes and cannot collapse the selection', () => {
    const expected = {
        nw: { x: 90, y: 90, width: 110, height: 110 },
        n: { x: 100, y: 90, width: 100, height: 110 },
        ne: { x: 100, y: 90, width: 110, height: 110 },
        e: { x: 100, y: 100, width: 110, height: 100 },
        se: { x: 100, y: 100, width: 110, height: 110 },
        s: { x: 100, y: 100, width: 100, height: 110 },
        sw: { x: 90, y: 100, width: 110, height: 110 },
        w: { x: 90, y: 100, width: 110, height: 100 },
    };
    for (const h of handles({ x: 100, y: 100, width: 100, height: 100 })) {
        const e = editor();
        e.selectMonitor({ x: 1, y: 1 });
        e.selection = { x: 100, y: 100, width: 100, height: 100 };
        const dx = h.id.includes('w') ? -10 : h.id.includes('e') ? 10 : 0;
        const dy = h.id.includes('n') ? -10 : h.id.includes('s') ? 10 : 0;
        drag(e, h, { x: h.x + dx, y: h.y + dy });
        assert.deepEqual(e.selection, expected[h.id], h.id);
    }
    const e = editor();
    e.selectMonitor({ x: 1, y: 1 });
    e.selection = { x: 100, y: 100, width: 100, height: 100 };
    drag(e, { x: 200, y: 150 }, { x: 100, y: 150 });
    assert.equal(e.selection.width, 1);
    e.nudge(-1, 0, true);
    assert.equal(e.selection.width, 1);
});

test('text measurements follow styles, and no-op actions preserve redo', () => {
    const e = new Editor({
        monitors,
        measureText: ({ text, width }) => ({ width: text.length * width, height: width * 2 }),
    });
    e.selectMonitor({ x: 1, y: 1 });
    const id = e.addText({ x: 100, y: 100 }, 'abc');
    e.setTool('select');
    e.pointerDown({ x: 103, y: 103 });
    e.pointerUp({ x: 103, y: 103 });
    e.setStyle({ width: 6 });
    assert.equal(e.annotations[0].x2, 118);
    assert.equal(e.annotations[0].y2, 112);
    e.undo();
    assert.equal(e.annotations[0].x2, 109);
    e.setStyle({ color: e.annotations[0].color });
    assert.equal(e.redo(), true);
    assert.equal(e.annotations[0].x2, 118);
    // A selected text corner moves the text rather than resizing it.
    drag(e, { x: 100, y: 100 }, { x: 110, y: 110 });
    assert.equal(e.annotations[0].x1, 110);
    assert.equal(e.annotations[0].x2, 128);
    assert.equal(e.annotations[0].id, id);
});

test('a press strictly inside the selection near a corner draws, while a press just outside still resizes', () => {
    const e = editor();
    e.selectMonitor({ x: 1, y: 1 });
    e.selection = { x: 100, y: 100, width: 200, height: 150 };
    e.setTool('rectangle');
    e.pointerDown({ x: 103, y: 103 });
    assert.equal(e.interaction, 'draw');
    e.pointerMove({ x: 150, y: 140 });
    e.pointerUp({ x: 150, y: 140 });
    assert.deepEqual(e.selection, { x: 100, y: 100, width: 200, height: 150 });
    assert.equal(e.annotations.length, 1);
    assert.equal(e.annotations[0].type, 'rectangle');
    e.pointerDown({ x: 97, y: 97 });
    assert.equal(e.interaction, 'selection-resize');
    e.pointerMove({ x: 90, y: 90 });
    e.pointerUp({ x: 90, y: 90 });
    assert.deepEqual(e.selection, { x: 93, y: 93, width: 207, height: 157 });
});

test('snapToGrid snaps to the nearest physical pixel in logical units', () => {
    assert.equal(snapToGrid(31, 4 / 3), 30.75);
    assert.ok(Math.abs(snapToGrid(11, 1.5) - 34 / 3) < 1e-9);
    assert.equal(snapToGrid(7, 1), 7);
});

test('physicalRect rounds both edges so the size matches the pixel grid', () => {
    const s = 1.3333333730697632;
    // x 10*s = 13.33 -> 13, y 7*s = 9.33 -> 9; right 610*s = 813.33 -> 813, bottom 407*s = 542.67 -> 543.
    assert.deepEqual(physicalRect({ x: 10, y: 7, width: 600, height: 400 }, s), {
        x: 13,
        y: 9,
        width: 800,
        height: 534,
    });
    assert.deepEqual(physicalRect({ x: 3, y: 4, width: 5, height: 6 }, 2), { x: 6, y: 8, width: 10, height: 12 });
    assert.deepEqual(physicalRect({ x: 10, y: 7, width: 600, height: 400 }, 1), {
        x: 10,
        y: 7,
        width: 600,
        height: 400,
    });
});

test('alignedPaintRect covers the physical rect with a grid-aligned logical origin', () => {
    const s = 1.3333333730697632;
    // q = 3 (3*s = 4.0000001). x: 13/s/3 = 3.25 -> 3 -> 9; y: 9/s/3 = 2.25 -> 2 -> 6;
    // right: 813/s/3 = 203.25 -> 204 -> 612; bottom: 543/s/3 = 135.75 -> 136 -> 408.
    // offsets: 13 - round(9*s = 12) = 1, 9 - round(6*s = 8) = 1; texture 804x536 holds 1+800 and 1+534.
    assert.deepEqual(alignedPaintRect(physicalRect({ x: 10, y: 7, width: 600, height: 400 }, s), s), {
        rect: { x: 9, y: 6, width: 603, height: 402 },
        offsetX: 1,
        offsetY: 1,
    });
    // Integer scales: q = 1, the rect is the selection and offsets are 0.
    assert.deepEqual(alignedPaintRect(physicalRect({ x: 10, y: 7, width: 600, height: 400 }, 1), 1), {
        rect: { x: 10, y: 7, width: 600, height: 400 },
        offsetX: 0,
        offsetY: 0,
    });
    // Scale 2: physical {20, 14, 1200, 800} -> logical {10, 7, 600, 400}, offsets 0.
    assert.deepEqual(alignedPaintRect(physicalRect({ x: 10, y: 7, width: 600, height: 400 }, 2), 2), {
        rect: { x: 10, y: 7, width: 600, height: 400 },
        offsetX: 0,
        offsetY: 0,
    });
    // Scale 1.25: q = 4 (4*1.25 = 5). physical: x 12.5 -> 13, y 8.75 -> 9, right 762.5 -> 763, bottom 508.75 -> 509,
    // so {13, 9, 750, 500}. Aligned x: 13/1.25/4 = 2.6 -> 2 -> 8; y: 9/1.25/4 = 1.8 -> 1 -> 4;
    // right: 763/1.25/4 = 152.6 -> 153 -> 612; bottom: 509/1.25/4 = 101.8 -> 102 -> 408.
    // offsets: 13 - 8*1.25 = 3, 9 - 4*1.25 = 4.
    const p = physicalRect({ x: 10, y: 7, width: 600, height: 400 }, 1.25);
    assert.deepEqual(p, { x: 13, y: 9, width: 750, height: 500 });
    assert.deepEqual(alignedPaintRect(p, 1.25), {
        rect: { x: 8, y: 4, width: 604, height: 404 },
        offsetX: 3,
        offsetY: 4,
    });
    // 1.37 = 137/100: no q in 1..16, so the per-edge fallback finds l = 0 and l = 100 (both on the grid).
    assert.deepEqual(alignedPaintRect({ x: 14, y: 10, width: 822, height: 548 }, 1.37), {
        rect: { x: 0, y: 0, width: 700, height: 500 },
        offsetX: 14,
        offsetY: 10,
    });
    // An irrational scale has no grid point within the search limit.
    const sqrt2 = physicalRect({ x: 10, y: 7, width: 300, height: 200 }, Math.SQRT2);
    assert.equal(alignedPaintRect(sqrt2, Math.SQRT2), null);
});

test('alignedPaintRect handles scales whose grid period exceeds 16 (1.15 = 23/20)', () => {
    const s = 1.15;
    const physical = physicalRect({ x: 10, y: 7, width: 300, height: 200 }, s);
    const aligned = alignedPaintRect(physical, s);
    assert.notEqual(aligned, null);
    const { rect, offsetX, offsetY } = aligned;
    const onGrid = (v) => Math.abs(v * s - Math.round(v * s)) < 1e-4;
    assert.ok(onGrid(rect.x) && onGrid(rect.x + rect.width));
    assert.ok(onGrid(rect.y) && onGrid(rect.y + rect.height));
    assert.ok(offsetX >= 0 && offsetY >= 0);
    assert.ok(offsetX + physical.width <= Math.round(rect.width * s));
    assert.ok(offsetY + physical.height <= Math.round(rect.height * s));
    assert.equal(Math.round(rect.x * s) + offsetX, physical.x);
    assert.equal(Math.round(rect.y * s) + offsetY, physical.y);
});

const place = (e, point) => {
    e.pointerDown(point);
    e.pointerUp(point);
};
const labels = (e) => [...markerNumbers(e.annotations).values()];

test('marker radius, hit boundary and numbering ignore other annotation types', () => {
    assert.equal(markerRadius(1), 10);
    assert.equal(markerRadius(3), 12);
    assert.equal(markerRadius(30), 120);
    const marker = { id: 1, type: 'marker', color: '#ff0000', width: 3, x1: 100, y1: 100, x2: 100, y2: 100 };
    assert.deepEqual(annotationRect(marker), { x: 88, y: 88, width: 24, height: 24 });
    assert.equal(annotationHit(marker, { x: 112, y: 100 }), true);
    assert.equal(annotationHit(marker, { x: 113, y: 100 }), false);
    assert.equal(annotationHit(marker, { x: 108, y: 108 }), true);
    assert.equal(annotationHit(marker, { x: 110, y: 110 }), false);
    const annotations = [
        marker,
        { id: 2, type: 'arrow', width: 3, x1: 0, y1: 0, x2: 10, y2: 10 },
        { id: 3, type: 'marker', width: 3, x1: 50, y1: 50, x2: 50, y2: 50 },
        { id: 4, type: 'text', width: 3, x1: 0, y1: 0, x2: 10, y2: 10, text: 'a' },
        { id: 5, type: 'rectangle', width: 3, x1: 0, y1: 0, x2: 10, y2: 10 },
        { id: 6, type: 'marker', width: 3, x1: 70, y1: 70, x2: 70, y2: 70 },
    ];
    assert.deepEqual(
        [...markerNumbers(annotations)],
        [
            [1, 1],
            [3, 2],
            [6, 3],
        ],
    );
    assert.deepEqual([...markerNumbers([])], []);
});

test('numbered markers place inside the selection and each click is one undo step', () => {
    const e = editor();
    selection(e);
    e.setTool('marker');
    for (const p of [
        { x: 100, y: 100 },
        { x: 200, y: 150 },
        { x: 300, y: 200 },
    ])
        place(e, p);
    assert.deepEqual(labels(e), [1, 2, 3]);
    assert.deepEqual(
        e.annotations.map((a) => [a.type, a.x1, a.y1, a.x2, a.y2]),
        [
            ['marker', 100, 100, 100, 100],
            ['marker', 200, 150, 200, 150],
            ['marker', 300, 200, 300, 200],
        ],
    );
    assert.equal(e.tool, 'marker');
    assert.equal(e.draft, null);
    // Outside the selection places nothing; an outer handle press resizes and places nothing.
    place(e, { x: 450, y: 380 });
    e.pointerDown({ x: 400, y: 350 });
    assert.equal(e.interaction, 'selection-resize');
    e.pointerUp({ x: 400, y: 350 });
    assert.equal(e.annotations.length, 3);
    assert.equal(e.selection.width, 380);
    e.undo();
    assert.deepEqual(labels(e), [1, 2]);
    e.redo();
    assert.deepEqual(labels(e), [1, 2, 3]);
});

test('deleting a marker renumbers the rest, and undo and redo of the deletion restore the numbers', () => {
    const e = editor();
    selection(e);
    e.setTool('marker');
    for (const p of [
        { x: 100, y: 100 },
        { x: 200, y: 150 },
        { x: 300, y: 200 },
    ])
        place(e, p);
    e.setTool('select');
    place(e, { x: 200, y: 150 });
    assert.equal(e.deleteSelected(), true);
    assert.deepEqual(labels(e), [1, 2]);
    assert.deepEqual(
        e.annotations.map((a) => a.x1),
        [100, 300],
    );
    e.undo();
    assert.deepEqual(labels(e), [1, 2, 3]);
    e.redo();
    assert.deepEqual(labels(e), [1, 2]);
    e.setTool('marker');
    place(e, { x: 250, y: 250 });
    assert.deepEqual(labels(e), [1, 2, 3]);
    assert.equal(e.annotations.at(-1).x1, 250);
});

test('a selected marker moves and restyles keeping its number, and starts no resize gesture', () => {
    const e = editor();
    selection(e);
    e.setTool('marker');
    for (const p of [
        { x: 100, y: 100 },
        { x: 200, y: 150 },
        { x: 300, y: 200 },
    ])
        place(e, p);
    e.setTool('select');
    place(e, { x: 200, y: 150 });
    // (212, 150) is the east handle of marker 2's box; a resize gesture would start here.
    e.pointerDown({ x: 212, y: 150 });
    assert.equal(e.interaction, 'annotation-move');
    e.pointerUp({ x: 212, y: 150 });
    drag(e, { x: 200, y: 150 }, { x: 230, y: 170 });
    assert.deepEqual(
        [e.annotations[1].x1, e.annotations[1].y1, e.annotations[1].x2, e.annotations[1].y2],
        [230, 170, 230, 170],
    );
    assert.deepEqual(labels(e), [1, 2, 3]);
    e.setStyle({ color: '#0000ff' });
    assert.equal(e.annotations[1].color, '#0000ff');
    assert.deepEqual(labels(e), [1, 2, 3]);
    e.setStyle({ width: 10 });
    assert.deepEqual(annotationRect(e.annotations[1]), { x: 190, y: 130, width: 80, height: 80 });
    assert.deepEqual(labels(e), [1, 2, 3]);
});

test('gradient is supported only by arrow, rectangle, circle and marker', () => {
    assert.deepEqual(
        ['arrow', 'rectangle', 'circle', 'marker', 'highlighter', 'text', 'pixelate'].map(supportsGradient),
        [true, true, true, true, false, false, false],
    );
    assert.deepEqual(new Editor({ monitors }).style, { color: '#ff0000', width: 3, gradient: false });
});

test('new arrow, rectangle, ellipse and marker store gradient only while the toggle is on', () => {
    const on = new Editor({ monitors, windows, gradient: true });
    selection(on);
    draw(on, 'arrow', { x: 80, y: 80 }, { x: 160, y: 120 });
    draw(on, 'rectangle');
    draw(on, 'circle');
    on.setTool('marker');
    place(on, { x: 300, y: 300 });
    on.setTool('select');
    assert.deepEqual(
        on.annotations.map((a) => [a.type, a.gradient]),
        [
            ['arrow', true],
            ['rectangle', true],
            ['circle', true],
            ['marker', true],
        ],
    );
    const off = editor();
    selection(off);
    draw(off, 'rectangle');
    off.setTool('marker');
    place(off, { x: 300, y: 300 });
    assert.deepEqual(
        off.annotations.map((a) => a.gradient),
        [false, false],
    );
});

test('highlighter, text and pixelate store gradient false even while the toggle is on', () => {
    const e = new Editor({ monitors, windows, gradient: true });
    selection(e);
    draw(e, 'highlighter', { x: 80, y: 80 }, { x: 160, y: 120 });
    draw(e, 'pixelate', { x: 200, y: 80 }, { x: 260, y: 120 });
    e.addText({ x: 90, y: 200 }, 'hello');
    assert.deepEqual(
        e.annotations.map((a) => [a.type, a.gradient]),
        [
            ['highlighter', false],
            ['pixelate', false],
            ['text', false],
        ],
    );
});

test('toggling a selected rectangle is one undo step and leaves other annotations unchanged', () => {
    const e = editor();
    selection(e);
    draw(e, 'arrow', { x: 220, y: 80 }, { x: 300, y: 120 });
    draw(e, 'rectangle');
    e.pointerDown({ x: 140, y: 80 });
    e.pointerUp({ x: 140, y: 80 });
    assert.equal(e.selectedId, e.annotations[1].id);
    const arrow = structuredClone(e.annotations[0]);
    e.setStyle({ gradient: true });
    assert.equal(e.annotations[1].gradient, true);
    assert.deepEqual(e.annotations[0], arrow);
    assert.equal(e.undo(), true);
    assert.equal(e.annotations[1].gradient, false);
    assert.equal(e.undo(), true);
    assert.deepEqual(
        e.annotations.map((a) => a.type),
        ['arrow'],
    );
    assert.equal(e.undo(), true);
    assert.equal(e.undo(), false);
});

test('toggling a selected highlighter, text or pixelate changes nothing and records no undo', () => {
    const cases = [
        ['highlighter', (e) => draw(e, 'highlighter', { x: 80, y: 80 }, { x: 160, y: 120 }), { x: 120, y: 100 }],
        ['pixelate', (e) => draw(e, 'pixelate', { x: 80, y: 80 }, { x: 160, y: 120 }), { x: 120, y: 100 }],
        ['text', (e) => e.addText({ x: 90, y: 200 }, 'hello'), { x: 95, y: 205 }],
    ];
    for (const [type, create, point] of cases) {
        const e = editor();
        selection(e);
        create(e);
        e.setTool('select');
        e.pointerDown(point);
        e.pointerUp(point);
        assert.equal(e.selectedId, e.annotations[0].id, type);
        const before = structuredClone(e.annotations);
        e.setStyle({ gradient: true });
        assert.deepEqual(e.annotations, before, type);
        assert.equal(e.style.gradient, true, type);
        assert.equal(e.undo(), true, type);
        assert.deepEqual(e.annotations, [], type);
        assert.equal(e.undo(), false, type);
    }
});

test('toggling with nothing selected changes only the style and records no undo', () => {
    const e = editor();
    selection(e);
    e.setStyle({ gradient: true });
    assert.equal(e.style.gradient, true);
    assert.equal(e.undo(), false);
});

test('toggling off a selected annotation without the field records no undo', () => {
    const e = editor();
    selection(e);
    draw(e, 'rectangle');
    e.pointerDown({ x: 140, y: 80 });
    e.pointerUp({ x: 140, y: 80 });
    delete e.annotations[0].gradient;
    const before = structuredClone(e.annotations);
    e.setStyle({ gradient: false });
    assert.deepEqual(e.annotations, before);
    assert.equal(e.undo(), true);
    assert.deepEqual(e.annotations, []);
});

test('recolouring a selected gradient annotation keeps its gradient', () => {
    const e = new Editor({ monitors, windows, gradient: true });
    selection(e);
    draw(e, 'arrow', { x: 80, y: 80 }, { x: 160, y: 120 });
    e.pointerDown({ x: 120, y: 100 });
    e.pointerUp({ x: 120, y: 100 });
    e.setStyle({ color: '#0000ff' });
    assert.deepEqual([e.annotations[0].color, e.annotations[0].gradient], ['#0000ff', true]);
});

test('undo and redo of a delete restore each annotation its own gradient flag', () => {
    const e = new Editor({ monitors, windows, gradient: true });
    selection(e);
    draw(e, 'rectangle', { x: 80, y: 80 }, { x: 200, y: 160 });
    e.setStyle({ gradient: false });
    draw(e, 'arrow', { x: 220, y: 80 }, { x: 300, y: 120 });
    e.pointerDown({ x: 140, y: 80 });
    e.pointerUp({ x: 140, y: 80 });
    e.deleteSelected();
    e.pointerDown({ x: 260, y: 100 });
    e.pointerUp({ x: 260, y: 100 });
    e.deleteSelected();
    assert.deepEqual(e.annotations, []);
    e.undo();
    e.undo();
    assert.deepEqual(
        e.annotations.map((a) => [a.type, a.gradient]),
        [
            ['rectangle', true],
            ['arrow', false],
        ],
    );
    e.redo();
    assert.deepEqual(
        e.annotations.map((a) => [a.type, a.gradient]),
        [['arrow', false]],
    );
});

test('an annotation without the gradient field reads as flat and survives colour edits', () => {
    const flat = { id: 9, type: 'rectangle', color: '#ff0000', width: 3, x1: 80, y1: 80, x2: 200, y2: 160 };
    const before = structuredClone(flat);
    const e = editor();
    selection(e);
    e.annotations.push(flat);
    e.setTool('select');
    e.pointerDown({ x: 140, y: 80 });
    e.pointerUp({ x: 140, y: 80 });
    assert.equal(e.selectedId, 9);
    e.setStyle({ color: '#0000ff' });
    assert.equal(e.annotations[0].color, '#0000ff');
    assert.equal(e.annotations[0].gradient, undefined);
    assert.equal(e.undo(), true);
    assert.deepEqual(e.annotations, [before]);
});

test('handle hit tolerance includes eight pixels and chooses the nearest overlapping handle', () => {
    const rect = { x: 20, y: 20, width: 100, height: 100 };
    assert.equal(handleAt(rect, { x: 12, y: 20 }), 'nw');
    assert.equal(handleAt(rect, { x: 11, y: 20 }), null);
    assert.equal(handleAt({ x: 0, y: 0, width: 10, height: 100 }, { x: 9, y: 0 }), 'ne');
    const e = editor();
    selection(e);
    draw(e, 'arrow');
    e.selectedId = e.annotations[0].id;
    assert.equal(e.hitTarget({ x: 72, y: 80 }).handle, 'start');
    assert.notEqual(e.hitTarget({ x: 71, y: 80 }).kind, 'annotation-handle');
});

test('hit targets mirror pointer-down priorities without changing editor state', () => {
    const e = editor();
    assert.deepEqual(e.hitTarget({ x: 20, y: 20 }), { kind: 'none' });
    selection(e);
    draw(e, 'rectangle');
    const annotation = e.annotations[0];
    const cases = [
        [{ x: 20, y: 20 }, 'selection-handle', 'selection-resize'],
        [{ x: 140, y: 80 }, 'annotation', 'annotation-move'],
        [{ x: 300, y: 200 }, 'selection', 'selection-move'],
        [{ x: 490, y: 390 }, 'outside', null],
    ];
    for (const [point, kind, gesture] of cases) {
        e.selectedId = null;
        const before = JSON.stringify(e);
        assert.equal(e.hitTarget(point).kind, kind);
        assert.equal(JSON.stringify(e), before);
        e.pointerDown(point);
        assert.equal(e.interaction, gesture);
        e.pointerUp(point);
    }
    e.selectedId = annotation.id;
    assert.deepEqual(e.hitTarget({ x: 80, y: 80 }), { kind: 'annotation-handle', handle: 'nw' });
    e.pointerDown({ x: 80, y: 80 });
    assert.equal(e.interaction, 'annotation-resize');
    assert.equal(e.interactionHandle, 'nw');
    e.pointerUp({ x: 80, y: 80 });
    assert.equal(e.interactionHandle, null);
    e.setTool('arrow');
    for (const [point, kind, gesture] of [
        [{ x: 20, y: 20 }, 'selection-handle', 'selection-resize'],
        [{ x: 80, y: 80 }, 'canvas', 'draw'],
        [{ x: 490, y: 390 }, 'outside', null],
    ]) {
        assert.equal(e.hitTarget(point).kind, kind);
        e.pointerDown(point);
        assert.equal(e.interaction, gesture);
        e.pointerUp(point);
    }
});

test('idle (no tool): only the selection handles act; inside and annotations are inert', () => {
    const e = editor();
    selection(e);
    draw(e, 'rectangle');
    draw(e, 'text', { x: 90, y: 200 }, { x: 90, y: 200 });
    e.setTool(null);
    const ann = JSON.stringify(e.annotations);
    const rect = { ...e.selection };
    const inert = [
        { x: 300, y: 200 },
        { x: 140, y: 80 },
        { x: 80, y: 80 },
    ];
    for (const point of inert) {
        assert.equal(e.hitTarget(point).kind, 'inert');
        assert.equal(e.pointerDown(point, { clickCount: 2 }), null);
        assert.equal(e.interaction, null);
        e.pointerMove({ x: point.x + 40, y: point.y + 30 });
        e.pointerUp({ x: point.x + 40, y: point.y + 30 });
        assert.equal(e.selectedId, null);
        assert.deepEqual(e.selection, rect);
        assert.equal(JSON.stringify(e.annotations), ann);
    }
    assert.equal(e.hitTarget({ x: 490, y: 390 }).kind, 'outside');
    assert.equal(e.hitTarget({ x: 20, y: 20 }).kind, 'selection-handle');
    drag(e, { x: 400, y: 350 }, { x: 380, y: 340 });
    assert.deepEqual(e.selection, { x: 20, y: 20, width: 360, height: 320 });
    assert.equal(e.selectedId, null);
    // Keyboard nudge, delete and escape keep working without a selected annotation.
    e.nudge(5, 0);
    assert.equal(e.selection.x, 25);
    assert.equal(e.deleteSelected(), false);
    assert.equal(e.escape(), 'close');
});

test('idle: selecting a window or monitor still works before a selection exists', () => {
    const e = editor();
    assert.equal(e.tool, null);
    drag(e, { x: 40, y: 40 }, { x: 44, y: 40 });
    assert.deepEqual(e.selection, windows[1]);
});

test('select tool: choosing it enables select, move and resize; leaving it clears the selection', () => {
    const e = editor();
    selection(e);
    draw(e, 'rectangle');
    e.setTool('select');
    assert.equal(e.hitTarget({ x: 140, y: 80 }).kind, 'annotation');
    assert.equal(e.hitTarget({ x: 300, y: 200 }).kind, 'selection');
    drag(e, { x: 300, y: 200 }, { x: 310, y: 210 });
    assert.equal(e.selection.x, 30);
    e.pointerDown({ x: 140, y: 80 });
    e.pointerUp({ x: 140, y: 80 });
    assert.equal(e.selectedId, e.annotations[0].id);
    assert.equal(e.hitTarget({ x: 80, y: 80 }).kind, 'annotation-handle');
    e.setTool(null);
    assert.equal(e.selectedId, null);
    assert.equal(e.hitTarget({ x: 140, y: 80 }).kind, 'inert');
});

test('cursor model matches the press for idle and select', async () => {
    const { cursorFor } = await import('../src/ui/cursorModel.js');
    const e = editor();
    assert.equal(cursorFor({ target: e.hitTarget({ x: 5, y: 5 }), tool: e.tool }), 'crosshair');
    selection(e);
    draw(e, 'rectangle');
    const at = (point) => cursorFor({ target: e.hitTarget(point), tool: e.tool });
    const probes = { inside: { x: 300, y: 200 }, annotation: { x: 140, y: 80 }, handle: { x: 400, y: 350 } };
    e.setTool(null);
    assert.deepEqual(
        [at(probes.inside), at(probes.annotation), at(probes.handle)],
        ['default', 'default', 'nwse-resize'],
    );
    e.setTool('select');
    assert.deepEqual([at(probes.inside), at(probes.annotation), at(probes.handle)], ['move', 'move', 'nwse-resize']);
});

test('resize gestures preserve the grab offset for selection, rectangles and arrow endpoints', () => {
    const e = editor();
    selection(e);
    const crop = { ...e.selection };
    drag(e, { x: 15, y: 185 }, { x: 15, y: 185 });
    assert.deepEqual(e.selection, crop);
    drag(e, { x: 15, y: 185 }, { x: 25, y: 185 });
    assert.deepEqual(e.selection, { ...crop, x: 30, width: crop.width - 10 });

    draw(e, 'rectangle');
    drag(e, { x: 140, y: 80 }, { x: 140, y: 80 });
    const rectangle = { ...e.annotations[0] };
    const historyLength = e.history.undoStack.length;
    drag(e, { x: 84, y: 85 }, { x: 84, y: 85 });
    assert.deepEqual(e.annotations[0], rectangle);
    assert.equal(e.history.undoStack.length, historyLength);
    drag(e, { x: 84, y: 85 }, { x: 94, y: 95 });
    assert.deepEqual(annotationRect(e.annotations[0]), { x: 90, y: 90, width: 110, height: 70 });

    draw(e, 'arrow', { x: 100, y: 240 }, { x: 200, y: 240 });
    drag(e, { x: 150, y: 240 }, { x: 150, y: 240 });
    drag(e, { x: 204, y: 243 }, { x: 214, y: 263 });
    assert.equal(e.annotations[1].x2, 210);
    assert.equal(e.annotations[1].y2, 260);
});

test('annotation body hit testing agrees with arrow wings, eccentric ellipses and selection clipping', () => {
    const arrow = { type: 'arrow', width: 30, x1: 100, y1: 100, x2: 300, y2: 100 };
    assert.equal(annotationHit(arrow, { x: 248, y: 130 }), true);
    const ellipse = { type: 'circle', width: 3, x1: 100, y1: 100, x2: 500, y2: 120 };
    assert.equal(annotationHit(ellipse, { x: 20, y: 110 }), false);
    assert.equal(annotationHit(ellipse, { x: 100, y: 110 }), true);
    assert.equal(annotationHit(ellipse, { x: 300, y: 100 }), true);
    assert.equal(annotationHit(ellipse, { x: 300, y: 110 }), false);
    const vertical = { ...ellipse, x2: 120, y2: 500 };
    assert.equal(annotationHit(vertical, { x: 110, y: 20 }), false);
    assert.equal(annotationHit(vertical, { x: 110, y: 100 }), true);

    const e = editor();
    e.selectMonitor({ x: 10, y: 10 });
    draw(e, 'pixelate', { x: 50, y: 50 }, { x: 160, y: 160 });
    e.selection = { x: 120, y: 100, width: 200, height: 200 };
    assert.equal(e.hitTarget({ x: 80, y: 80 }).kind, 'outside');
    e.pointerDown({ x: 80, y: 80 });
    assert.equal(e.interaction, null);
    assert.equal(e.selectedId, null);
    assert.equal(e.hitTarget({ x: 140, y: 140 }).kind, 'annotation');
    e.pointerDown({ x: 140, y: 140 });
    assert.equal(e.interaction, 'annotation-move');
    e.pointerUp({ x: 140, y: 140 });
    assert.equal(e.selectedId, e.annotations[0].id);
});

test('adjacent window edges use the same half-open rule as monitor edges', () => {
    const e = new Editor({
        monitors,
        windows: [
            { x: 400, y: 50, width: 100, height: 150 },
            { x: 500, y: 50, width: 100, height: 150 },
        ],
    });
    e.pointerMove({ x: 500, y: 100 });
    assert.deepEqual(e.hover, { x: 500, y: 50, width: 100, height: 150 });
    drag(e, { x: 500, y: 100 }, { x: 500, y: 100 });
    assert.equal(e.monitor, monitors[1]);
    assert.deepEqual(e.selection, e.windows[1]);
});

test('zero-area drawing gestures do not consume history, while one-dimensional arrows and Shift circles still work', () => {
    const e = editor();
    selection(e);
    for (const tool of ['rectangle', 'circle', 'highlighter', 'pixelate']) {
        draw(e, tool, { x: 80, y: 80 }, { x: 200, y: 80 });
        draw(e, tool, { x: 80, y: 80 }, { x: 80, y: 200 });
    }
    assert.equal(e.annotations.length, 0);
    assert.equal(e.history.undoStack.length, 0);
    draw(e, 'arrow', { x: 80, y: 100 }, { x: 200, y: 100 });
    draw(e, 'circle', { x: 80, y: 200 }, { x: 200, y: 200 }, { shift: true });
    assert.equal(e.annotations.length, 2);
    // Drag an ellipse handle onto its opposite edge. Preserve a visible shape.
    drag(e, { x: 140, y: 200 }, { x: 140, y: 200 });
    drag(e, { x: 80, y: 260 }, { x: 200, y: 260 });
    assert.ok(annotationRect(e.annotations[1]).width > 0);
});

test('history retains only changed annotation records and restores order with isolated undo/redo', () => {
    const e = editor();
    selection(e);
    e.setTool('marker');
    for (let i = 0; i < 500; i++) e.pointerDown({ x: 100 + (i % 200), y: 100 + Math.floor(i / 200) * 30 });
    const history = e.history.undoStack;
    assert.equal(
        history.reduce((count, command) => count + command.before.length + command.after.length, 0),
        500,
    );
    const ids = e.annotations.map((a) => a.id);
    e.setTool('select');
    e.selectedId = ids[42];
    e.deleteSelected();
    assert.equal(e.annotations.length, 499);
    assert.equal(e.undo(), true);
    assert.deepEqual(
        e.annotations.map((a) => a.id),
        ids,
    );
    assert.equal(e.redo(), true);
    assert.equal(e.undo(), true);
    e.selectedId = ids[42];
    e.setStyle({ color: '#0000ff' });
    assert.equal(e.redo(), false);
    assert.equal(e.undo(), true);
    assert.equal(e.annotations[42].color, '#ff0000');
    assert.equal(e.redo(), true);
    assert.equal(e.annotations[42].color, '#0000ff');
});

function sampleQuadratic(start, control, end, t) {
    const u = 1 - t;
    return {
        x: u * u * start.x + 2 * u * t * control.x + t * t * end.x,
        y: u * u * start.y + 2 * u * t * control.y + t * t * end.y,
    };
}

function numericShaftDistance(arrow, point, steps = 4000) {
    const { start, control, end } = arrowGeometry(arrow);
    let best = Infinity;
    for (let i = 0; i <= steps; i++) {
        const p = sampleQuadratic(start, control, end, i / steps);
        const d = Math.hypot(point.x - p.x, point.y - p.y);
        if (d < best) best = d;
    }
    return best;
}

test('arrow geometry handles straight compatibility, both bend directions, reversed and vertical arrows', () => {
    const straight = { type: 'arrow', x1: 10, y1: 20, x2: 110, y2: 20, width: 3 };
    assert.equal(arrowBend(straight), 0);
    assert.equal(arrowBend({ ...straight, bend: 0 }), 0);
    assert.equal(arrowBend({ ...straight, bend: undefined }), 0);
    assert.equal(arrowBend({ ...straight, bend: Number.NaN }), 0);

    const g0 = arrowGeometry(straight);
    assert.deepEqual(g0.midpoint, { x: 60, y: 20 });
    assert.deepEqual(g0.control, { x: 60, y: 20 });
    assert.equal(g0.tipAngle, 0);

    const cases = [
        { x1: 0, y1: 0, x2: 100, y2: 0, bend: 40, mid: [50, 40], ctrl: [50, 80] },
        { x1: 0, y1: 0, x2: 100, y2: 0, bend: -40, mid: [50, -40], ctrl: [50, -80] },
        { x1: 100, y1: 0, x2: 0, y2: 0, bend: 40, mid: [50, -40], ctrl: [50, -80] },
        { x1: 0, y1: 0, x2: 0, y2: 100, bend: 30, mid: [-30, 50], ctrl: [-60, 50] },
        { x1: 0, y1: 100, x2: 0, y2: 0, bend: 30, mid: [30, 50], ctrl: [60, 50] },
    ];
    for (const c of cases) {
        const arrow = { type: 'arrow', width: 4, ...c };
        const g = arrowGeometry(arrow);
        assert.ok(Math.abs(g.midpoint.x - c.mid[0]) < 1e-9);
        assert.ok(Math.abs(g.midpoint.y - c.mid[1]) < 1e-9);
        assert.ok(Math.abs(g.control.x - c.ctrl[0]) < 1e-9);
        assert.ok(Math.abs(g.control.y - c.ctrl[1]) < 1e-9);
        const expectedAngle = Math.atan2(c.y2 - c.ctrl[1], c.x2 - c.ctrl[0]);
        assert.ok(Math.abs(g.tipAngle - expectedAngle) < 1e-9);
        const [tail, tip, wingA, wingB] = arrowPoints(arrow);
        assert.deepEqual(tail, [c.x1, c.y1]);
        assert.deepEqual(tip, [c.x2, c.y2]);
        const head = Math.max(12, arrow.width * 4);
        for (const [wing, sign] of [
            [wingA, -1],
            [wingB, 1],
        ]) {
            assert.ok(Math.abs(wing[0] - (c.x2 - head * Math.cos(expectedAngle + (sign * Math.PI) / 6))) < 1e-9);
            assert.ok(Math.abs(wing[1] - (c.y2 - head * Math.sin(expectedAngle + (sign * Math.PI) / 6))) < 1e-9);
        }
    }

    const zero = arrowGeometry({ type: 'arrow', x1: 25, y1: 35, x2: 25, y2: 35, bend: 50, width: 3 });
    assert.equal(zero.length, 0);
    assert.equal(zero.bend, 0);
    assert.deepEqual(zero.midpoint, { x: 25, y: 35 });
    assert.equal(arrowShaftDistance({ x1: 25, y1: 35, x2: 25, y2: 35, bend: 50 }, { x: 28, y: 39 }), 5);
});

test('arrowCurveBounds tightly encloses quadratic axis extrema and tangent-aligned wings', () => {
    const arrows = [
        { type: 'arrow', x1: 0, y1: 0, x2: 100, y2: 0, bend: 0, width: 3 },
        { type: 'arrow', x1: 0, y1: 0, x2: 100, y2: 0, bend: 50, width: 3 },
        { type: 'arrow', x1: 0, y1: 0, x2: 100, y2: 0, bend: -50, width: 3 },
        { type: 'arrow', x1: 100, y1: 0, x2: 0, y2: 0, bend: 80, width: 10 },
        { type: 'arrow', x1: 0, y1: 0, x2: 100, y2: 100, bend: 120, width: 6 },
        { type: 'arrow', x1: 100, y1: 100, x2: 0, y2: 0, bend: -120, width: 6 },
        { type: 'arrow', x1: 50, y1: 20, x2: 50, y2: 50, bend: 90, width: 20 },
    ];
    for (const arrow of arrows) {
        const bounds = arrowCurveBounds(arrow);
        const { start, control, end } = arrowGeometry(arrow);
        const [, , wingA, wingB] = arrowPoints(arrow);
        let minX = Math.min(wingA[0], wingB[0]);
        let maxX = Math.max(wingA[0], wingB[0]);
        let minY = Math.min(wingA[1], wingB[1]);
        let maxY = Math.max(wingA[1], wingB[1]);
        for (let i = 0; i <= 2000; i++) {
            const p = sampleQuadratic(start, control, end, i / 2000);
            assert.ok(p.x >= bounds.x - 1e-9 && p.x <= bounds.x + bounds.width + 1e-9);
            assert.ok(p.y >= bounds.y - 1e-9 && p.y <= bounds.y + bounds.height + 1e-9);
            minX = Math.min(minX, p.x);
            maxX = Math.max(maxX, p.x);
            minY = Math.min(minY, p.y);
            maxY = Math.max(maxY, p.y);
        }
        for (const w of [wingA, wingB]) {
            assert.ok(w[0] >= bounds.x - 1e-9 && w[0] <= bounds.x + bounds.width + 1e-9);
            assert.ok(w[1] >= bounds.y - 1e-9 && w[1] <= bounds.y + bounds.height + 1e-9);
        }
        // Tightness check against dense sampling.
        assert.ok(Math.abs(bounds.x - minX) < 1e-2);
        assert.ok(Math.abs(bounds.y - minY) < 1e-2);
        assert.ok(Math.abs(bounds.x + bounds.width - maxX) < 1e-2);
        assert.ok(Math.abs(bounds.y + bounds.height - maxY) < 1e-2);
    }
    // Slanted steep curve bulges outside the endpoint rectangle on both axes.
    const slanted = arrowCurveBounds({ type: 'arrow', x1: 0, y1: 0, x2: 100, y2: 100, bend: 100, width: 3 });
    assert.ok(slanted.x < 0);
    assert.ok(slanted.y + slanted.height > 100);
});

test('arrowShaftDistance matches numerical distance across flat, slight, steep and reversed curves', () => {
    const arrows = [
        { x1: 0, y1: 0, x2: 100, y2: 0, bend: 0 },
        { x1: 0, y1: 0, x2: 100, y2: 0, bend: 1e-5 },
        { x1: 0, y1: 0, x2: 100, y2: 0, bend: 0.01 },
        { x1: 0, y1: 0, x2: 100, y2: 0, bend: 8 },
        { x1: 0, y1: 0, x2: 100, y2: 0, bend: -45 },
        { x1: 100, y1: 0, x2: 0, y2: 0, bend: 120 },
        { x1: 0, y1: 0, x2: 0, y2: 60, bend: 180 },
        { x1: 10, y1: 20, x2: 40, y2: 30, bend: -200 },
    ];
    const queries = [
        { x: -30, y: 0 },
        { x: 0, y: 0 },
        { x: 25, y: 15 },
        { x: 50, y: 0 },
        { x: 50, y: 50 },
        { x: 50, y: -50 },
        { x: 50, y: 160 },
        { x: 50, y: -160 },
        { x: 75, y: 20 },
        { x: 130, y: 10 },
        { x: 20, y: -120 },
    ];
    for (const arrow of arrows) {
        for (const point of queries) {
            const analytic = arrowShaftDistance(arrow, point);
            const numeric = numericShaftDistance(arrow, point);
            assert.ok(
                Math.abs(analytic - numeric) < 0.08,
                `bend=${arrow.bend} p=(${point.x},${point.y}): analytic=${analytic} numeric=${numeric}`,
            );
            if (Math.abs(arrow.bend) > 1e-4) assert.ok(analytic <= numeric + 1e-9);
            else assert.ok(analytic <= numeric + 1e-4);
        }
    }
});

test('curved arrow hit testing follows the visible shaft, tangent-aligned wings and stroke tolerance', () => {
    const arrow = { type: 'arrow', x1: 100, y1: 200, x2: 300, y2: 200, bend: 80, width: 6 };
    // Midpoint on the curved shaft at (200, 280) hits; empty chord midpoint (200, 200) misses.
    assert.equal(arrowHit(arrow, { x: 200, y: 280 }), true);
    assert.equal(arrowHit(arrow, { x: 200, y: 285 }), true); // tolerance = max(5, 6/2 + 2) = 5
    assert.equal(arrowHit(arrow, { x: 200, y: 286 }), false);
    assert.equal(arrowHit(arrow, { x: 200, y: 200 }), false);
    assert.equal(annotationHit(arrow, { x: 200, y: 280 }), true);
    assert.equal(annotationHit(arrow, { x: 200, y: 200 }), false);

    // Check tangent-aligned wing tips hit while the opposite straight-line wing tip misses.
    const [, , wingA, wingB] = arrowPoints(arrow);
    assert.equal(arrowHit(arrow, { x: wingA[0], y: wingA[1] }), true);
    assert.equal(arrowHit(arrow, { x: wingB[0], y: wingB[1] }), true);
    const [, , , straightWingB] = arrowPoints({ ...arrow, bend: 0 });
    assert.equal(arrowHit(arrow, { x: straightWingB[0], y: straightWingB[1] }), false);
});

test('arrow tool draws straight arrows; bend handle bends both ways, projects onto normal and snaps straight', () => {
    const e = editor();
    selection(e);
    draw(e, 'arrow', { x: 100, y: 200 }, { x: 300, y: 200 });
    assert.equal(e.annotations[0].bend, undefined);
    e.pointerDown({ x: 200, y: 200 });
    e.pointerUp({ x: 200, y: 200 });
    assert.equal(e.selectedId, e.annotations[0].id);
    assert.deepEqual(e.hitTarget({ x: 100, y: 200 }), { kind: 'annotation-handle', handle: 'start' });
    assert.deepEqual(e.hitTarget({ x: 300, y: 200 }), { kind: 'annotation-handle', handle: 'end' });
    assert.deepEqual(e.hitTarget({ x: 200, y: 200 }), { kind: 'annotation-handle', handle: 'bend' });

    // Bend in positive direction with diagonal drag (only normal component counts) and fixed endpoints.
    e.pointerDown({ x: 200, y: 200 });
    assert.equal(e.interaction, 'annotation-resize');
    assert.equal(e.interactionHandle, 'bend');
    e.pointerMove({ x: 240, y: 260 });
    assert.equal(e.annotations[0].bend, 60);
    assert.deepEqual(
        [e.annotations[0].x1, e.annotations[0].y1, e.annotations[0].x2, e.annotations[0].y2],
        [100, 200, 300, 200],
    );
    e.pointerMove({ x: 210, y: 280 });
    e.pointerUp({ x: 210, y: 280 });
    assert.equal(e.annotations[0].bend, 80);
    assert.deepEqual(e.hitTarget({ x: 200, y: 280 }), { kind: 'annotation-handle', handle: 'bend' });
    assert.equal(e.hitTarget({ x: 200, y: 200 }).kind, 'selection');

    // Undo restores the straight arrow in a single step; redo restores the final curve.
    assert.equal(e.undo(), true);
    assert.equal(e.annotations[0].bend, undefined);
    assert.equal(e.redo(), true);
    assert.equal(e.annotations[0].bend, 80);

    // Bend to the opposite side.
    drag(e, { x: 200, y: 280 }, { x: 200, y: 150 });
    assert.equal(e.annotations[0].bend, -50);

    // Straighten by dragging within ARROW_BEND_SNAP of the chord.
    drag(e, { x: 200, y: 150 }, { x: 200, y: 200 + ARROW_BEND_SNAP - 1 });
    assert.equal(e.annotations[0].bend, undefined);
});

test('bend handle preserves grab offset, ignores off-centre clicks and breaks ties toward endpoints', () => {
    const e = editor();
    selection(e);
    draw(e, 'arrow', { x: 100, y: 200 }, { x: 300, y: 200 });
    e.pointerDown({ x: 200, y: 200 });
    e.pointerUp({ x: 200, y: 200 });
    // Reachable stored bend (> ARROW_BEND_SNAP) moves the handle to (200, 220); clicks stay offset from it.
    e.annotations[0].bend = 20;
    const historyLength = e.history.undoStack.length;
    drag(e, { x: 204, y: 226 }, { x: 204, y: 226 });
    assert.equal(e.annotations[0].bend, 20);
    assert.equal(e.history.undoStack.length, historyLength);

    // Dragging away and returning to the exact grab point restores original bend with no undo entry.
    e.pointerDown({ x: 204, y: 226 });
    e.pointerMove({ x: 204, y: 276 });
    assert.equal(e.annotations[0].bend, 70);
    e.pointerMove({ x: 204, y: 226 });
    e.pointerUp({ x: 204, y: 226 });
    assert.equal(e.annotations[0].bend, 20);
    assert.equal(e.history.undoStack.length, historyLength);

    // Grab offset is preserved during a real bend drag.
    drag(e, { x: 204, y: 226 }, { x: 204, y: 266 });
    assert.equal(e.annotations[0].bend, 60);

    // Short arrow with overlapping handle hit areas: nearest wins, exact tie prefers endpoints.
    draw(e, 'arrow', { x: 100, y: 100 }, { x: 110, y: 100 });
    e.selectedId = e.annotations[1].id;
    assert.equal(e.hitTarget({ x: 100, y: 100 }).handle, 'start');
    assert.equal(e.hitTarget({ x: 105, y: 100 }).handle, 'bend');
    assert.equal(e.hitTarget({ x: 110, y: 100 }).handle, 'end');
    assert.equal(e.hitTarget({ x: 102.5, y: 100 }).handle, 'start');
    assert.equal(e.hitTarget({ x: 107.5, y: 100 }).handle, 'end');
});

test('curved arrow translation, endpoint resize, styling, deletion, stacking and selection clipping', () => {
    const e = editor();
    selection(e);
    draw(e, 'rectangle', { x: 150, y: 160 }, { x: 250, y: 240 });
    draw(e, 'arrow', { x: 100, y: 200 }, { x: 300, y: 200 });
    const rectId = e.annotations[0].id;
    const arrowId = e.annotations[1].id;

    // Bend arrow away from chord so empty chord midpoint hits underlying rectangle edge instead.
    e.selectedId = arrowId;
    drag(e, { x: 200, y: 200 }, { x: 200, y: 280 });
    assert.equal(e.annotations[1].bend, 80);
    e.selectedId = null;
    assert.deepEqual(e.hitTarget({ x: 200, y: 280 }), { kind: 'annotation', id: arrowId });
    assert.deepEqual(e.hitTarget({ x: 200, y: 240 }), { kind: 'annotation', id: rectId });

    // Translate curved arrow by dragging its curved shaft.
    drag(e, { x: 200, y: 280 }, { x: 220, y: 260 });
    assert.deepEqual(
        [e.annotations[1].x1, e.annotations[1].y1, e.annotations[1].x2, e.annotations[1].y2, e.annotations[1].bend],
        [120, 180, 320, 180, 80],
    );
    assert.equal(e.undo(), true);
    assert.deepEqual([e.annotations[1].x1, e.annotations[1].y1, e.annotations[1].bend], [100, 200, 80]);
    assert.equal(e.redo(), true);

    // Drag endpoint keeping other fixed, preserving signed bend relative to new chord.
    drag(e, { x: 320, y: 180 }, { x: 320, y: 280 });
    assert.deepEqual(
        [e.annotations[1].x1, e.annotations[1].y1, e.annotations[1].x2, e.annotations[1].y2, e.annotations[1].bend],
        [120, 180, 320, 280, 80],
    );
    // Attempt to collapse end onto start is rejected.
    drag(e, { x: 320, y: 280 }, { x: 120, y: 180 });
    assert.deepEqual([e.annotations[1].x2, e.annotations[1].y2], [320, 280]);

    // Style edits preserve bend.
    e.setStyle({ width: 8, color: '#0000ff', gradient: true });
    assert.deepEqual(
        [e.annotations[1].width, e.annotations[1].color, e.annotations[1].gradient, e.annotations[1].bend],
        [8, '#0000ff', true, 80],
    );
    assert.equal(e.undo(), true);
    assert.equal(e.annotations[1].bend, 80);
    assert.equal(e.annotations[1].color, '#ff0000');
    assert.equal(e.redo(), true);

    // Delete and undo restore exact curve, style and stacking order.
    assert.equal(e.deleteSelected(), true);
    assert.deepEqual(
        e.annotations.map((a) => a.id),
        [rectId],
    );
    assert.equal(e.undo(), true);
    assert.deepEqual(
        e.annotations.map((a) => a.id),
        [rectId, arrowId],
    );
    assert.deepEqual(
        [e.annotations[1].bend, e.annotations[1].width, e.annotations[1].color, e.annotations[1].gradient],
        [80, 8, '#0000ff', true],
    );

    // Selection clipping excludes curved shaft portion outside selection.
    const g = arrowGeometry(e.annotations[1]);
    e.selectedId = null;
    e.selection = { x: 100, y: 150, width: 250, height: 120 }; // bottom at y = 270
    assert.ok(g.midpoint.y > 270);
    assert.deepEqual(e.hitTarget(g.midpoint), { kind: 'outside' });
    assert.deepEqual(e.hitTarget({ x: 120, y: 180 }), { kind: 'annotation', id: arrowId });
});

test('history availability follows commits, undo and redo', () => {
    const editor = new Editor({ monitors: [{ x: 0, y: 0, width: 800, height: 600, scale: 1 }] });
    const history = editor.history;
    const after = [{ id: 1, type: 'rectangle' }];
    assert.equal(history.canUndo, false);
    assert.equal(history.canRedo, false);
    history.commit([], after);
    assert.equal(history.canUndo, true);
    assert.equal(history.canRedo, false);
    assert.deepEqual(history.undo(after).annotations, []);
    assert.equal(history.canUndo, false);
    assert.equal(history.canRedo, true);
    assert.deepEqual(history.redo([]).annotations, after);
    assert.equal(history.canUndo, true);
    assert.equal(history.canRedo, false);
});

test('holding Ctrl temporarily selects, moves and resizes without changing the active tool', () => {
    const e = editor();
    selection(e);
    draw(e, 'rectangle', { x: 80, y: 80 }, { x: 200, y: 160 });
    const rectId = e.annotations[0].id;
    e.setTool('arrow');
    assert.equal(e.ctrlSelect, false);
    assert.equal(e.selecting, false);

    e.setCtrlSelect(1);
    assert.equal(e.ctrlSelect, true);
    assert.equal(e.selecting, true);
    assert.equal(e.tool, 'arrow');

    // Ctrl+click selects the annotation instead of drawing an arrow.
    assert.deepEqual(e.hitTarget({ x: 140, y: 80 }), { kind: 'annotation', id: rectId });
    e.pointerDown({ x: 140, y: 80 });
    assert.equal(e.interaction, 'annotation-move');
    e.pointerUp({ x: 140, y: 80 });
    assert.equal(e.selectedId, rectId);
    assert.equal(e.annotations.length, 1);
    assert.equal(e.tool, 'arrow');

    // Releasing Ctrl deselects, so the active tool draws again, and leaves the tool unchanged.
    e.setCtrlSelect(0);
    assert.equal(e.ctrlSelect, false);
    assert.equal(e.selecting, false);
    assert.equal(e.selectedId, null);
    assert.equal(e.tool, 'arrow');

    // Releasing Ctrl mid-move lets the drag finish normally, then deselects (100,80 is on the top edge away from the n handle).
    e.setCtrlSelect(true);
    e.pointerDown({ x: 100, y: 80 });
    assert.equal(e.interaction, 'annotation-move');
    e.setCtrlSelect(false);
    assert.equal(e.selectedId, rectId);
    e.pointerMove({ x: 120, y: 100 });
    e.pointerUp({ x: 120, y: 100 });
    assert.deepEqual(annotationRect(e.annotations[0]), { x: 100, y: 100, width: 120, height: 80 });
    assert.equal(e.selectedId, null);
    assert.equal(e.tool, 'arrow');

    // Resizing via handle works while Ctrl is held, and releasing Ctrl mid-resize finishes normally.
    e.setCtrlSelect(true);
    e.pointerDown({ x: 160, y: 100 });
    e.pointerUp({ x: 160, y: 100 });
    assert.equal(e.selectedId, rectId);
    assert.deepEqual(e.hitTarget({ x: 220, y: 180 }), { kind: 'annotation-handle', handle: 'se' });
    e.pointerDown({ x: 220, y: 180 });
    assert.equal(e.interaction, 'annotation-resize');
    e.setCtrlSelect(false);
    e.pointerMove({ x: 240, y: 200 });
    e.pointerUp({ x: 240, y: 200 });
    assert.deepEqual(annotationRect(e.annotations[0]), { x: 100, y: 100, width: 140, height: 100 });
    assert.equal(e.selectedId, null);

    // With the select tool active, releasing Ctrl keeps the selection.
    e.setTool('select');
    e.setCtrlSelect(true);
    e.pointerDown({ x: 160, y: 100 });
    e.pointerUp({ x: 160, y: 100 });
    e.setCtrlSelect(false);
    assert.equal(e.selectedId, rectId);
    e.setTool('arrow');

    // Ctrl+click in empty space inside the selection deselects and does not draw.
    e.setCtrlSelect(true);
    assert.deepEqual(e.hitTarget({ x: 300, y: 250 }), { kind: 'selection' });
    e.pointerDown({ x: 300, y: 250 });
    e.pointerUp({ x: 300, y: 250 });
    assert.equal(e.selectedId, null);
    assert.equal(e.annotations.length, 1);
    assert.equal(e.tool, 'arrow');
});

test('history coalesces consecutive commits with the same key and clears keys on undo/redo', async () => {
    const { CommandHistory } = await import('../src/core/history.js');
    const history = new CommandHistory();

    // Multiple commits with the same coalesceKey merge into one undo/redo step.
    let state = [{ id: 1, type: 'arrow', width: 3 }];
    assert.equal(history.commit(state, [{ id: 1, type: 'arrow', width: 4 }], { coalesceKey: 'width:1' }), true);
    assert.equal(
        history.commit([{ id: 1, type: 'arrow', width: 4 }], [{ id: 1, type: 'arrow', width: 5 }], {
            coalesceKey: 'width:1',
        }),
        true,
    );
    state = [{ id: 1, type: 'arrow', width: 5 }];
    assert.equal(history.undoStack.length, 1);
    const undone = history.undo(state);
    assert.deepEqual(undone.annotations, [{ id: 1, type: 'arrow', width: 3 }]);
    assert.equal(history.canUndo, false);
    const redone = history.redo(undone.annotations);
    assert.deepEqual(redone.annotations, [{ id: 1, type: 'arrow', width: 5 }]);

    // Redoing a coalesced entry clears its key so a follow-up commit starts a new entry.
    assert.equal(
        history.commit([{ id: 1, type: 'arrow', width: 5 }], [{ id: 1, type: 'arrow', width: 6 }], {
            coalesceKey: 'width:1',
        }),
        true,
    );
    assert.equal(history.undoStack.length, 2);

    // An intervening commit without coalesceKey breaks coalescing.
    const moved = [{ id: 1, type: 'arrow', width: 6, x1: 10 }];
    history.commit([{ id: 1, type: 'arrow', width: 6 }], moved);
    assert.equal(history.undoStack.length, 3);
    history.commit(moved, [{ id: 1, type: 'arrow', width: 7, x1: 10 }], { coalesceKey: 'width:1' });
    assert.equal(history.undoStack.length, 4);

    // Different coalesceKey starts a new entry.
    history.commit([{ id: 1, type: 'arrow', width: 7, x1: 10 }], [{ id: 1, type: 'arrow', width: 8, x1: 10 }], {
        coalesceKey: 'width:2',
    });
    assert.equal(history.undoStack.length, 5);

    // Net-zero run pops the top entry and leaves prior history intact.
    history.commit([{ id: 1, type: 'arrow', width: 8, x1: 10 }], [{ id: 1, type: 'arrow', width: 7, x1: 10 }], {
        coalesceKey: 'width:2',
    });
    assert.equal(history.undoStack.length, 4);

    // Undoing an intervening commit clears the key on the newly exposed top entry.
    const afterUndo = history.undo([{ id: 1, type: 'arrow', width: 7, x1: 10 }]);
    assert.equal(history.undoStack.length, 3);
    assert.equal(history.undoStack.at(-1).coalesceKey, undefined);
    history.commit(afterUndo.annotations, [{ id: 1, type: 'arrow', width: 8, x1: 10 }], { coalesceKey: 'width:1' });
    assert.equal(history.undoStack.length, 4);
});

test('a net-zero coalesced run clears the key of the entry it exposes', async () => {
    const { CommandHistory } = await import('../src/core/history.js');
    const history = new CommandHistory();
    const state = (bWidth, cWidth) => [
        { id: 'b', type: 'arrow', width: bWidth },
        { id: 'c', type: 'arrow', width: cWidth },
    ];
    history.commit(state(1, 1), state(2, 1), { coalesceKey: 'width:b' });
    history.commit(state(2, 1), state(2, 2), { coalesceKey: 'width:c' });
    // Net-zero run on c pops its entry and exposes the width:b entry.
    assert.equal(history.commit(state(2, 2), state(2, 1), { coalesceKey: 'width:c' }), true);
    assert.equal(history.undoStack.length, 1);
    // A new width:b step must start its own entry, not merge into the exposed one.
    history.commit(state(2, 1), state(3, 1), { coalesceKey: 'width:b' });
    assert.equal(history.undoStack.length, 2);
});

test('scrollWidth steps, clamps to 1..30, ignores no selection and handles legacy missing width', () => {
    const patches = [];
    const e = new Editor({
        monitors,
        windows,
        width: 3,
        onPreferenceChange: (patch) => patches.push(patch),
    });
    selection(e);

    // No selection: idle, drawing tool active, and Ctrl held are all no-ops.
    assert.equal(e.scrollWidth(1), false);
    e.setTool('arrow');
    assert.equal(e.scrollWidth(1), false);
    e.setCtrlSelect(true);
    assert.equal(e.scrollWidth(1), false);
    e.setCtrlSelect(false);
    assert.equal(e.style.width, 3);
    assert.deepEqual(e.toolWidths, {});
    assert.equal(e.history.undoStack.length, 0);
    assert.deepEqual(patches, []);

    draw(e, 'arrow', { x: 80, y: 80 }, { x: 200, y: 120 });
    e.selectedId = e.annotations[0].id;
    const baseHistory = e.history.undoStack.length;

    // Invalid steps are rejected.
    assert.equal(e.scrollWidth(0), false);
    assert.equal(e.scrollWidth(0.5), false);
    assert.equal(e.scrollWidth(Number.NaN), false);
    assert.equal(e.history.undoStack.length, baseHistory);
    assert.deepEqual(patches, []);

    // Upward and downward steps adjust the selected annotation.
    assert.equal(e.scrollWidth(1), true);
    assert.equal(e.annotations[0].width, 4);
    assert.equal(e.scrollWidth(-1), true);
    assert.equal(e.annotations[0].width, 3);
    // Net-zero run (+1 then -1) leaves no undo entry.
    assert.equal(e.history.undoStack.length, baseHistory);

    // Clamp at lower limit 1 and upper limit 30 with no extra undo entry or patch.
    e.annotations[0].width = 1;
    patches.length = 0;
    assert.equal(e.scrollWidth(-1), false);
    assert.equal(e.annotations[0].width, 1);
    assert.equal(e.history.undoStack.length, baseHistory);
    assert.deepEqual(patches, []);

    e.annotations[0].width = 30;
    assert.equal(e.scrollWidth(1), false);
    assert.equal(e.annotations[0].width, 30);
    assert.equal(e.history.undoStack.length, baseHistory);
    assert.deepEqual(patches, []);

    // Legacy annotation with missing width uses style.width as base and writes explicit valid width.
    delete e.annotations[0].width;
    assert.equal(e.scrollWidth(1), true);
    assert.equal(e.annotations[0].width, 4);
    assert.equal(e.toolWidths.arrow, 4);
    assert.deepEqual(patches, [{ toolWidth: { tool: 'arrow', width: 4 } }]);
});

test('scrollWidth coalesces consecutive steps, updates remembered size and separates edits/annotations/undo', () => {
    const patches = [];
    const e = new Editor({
        monitors,
        windows,
        width: 3,
        onPreferenceChange: (patch) => patches.push(patch),
    });
    selection(e);
    draw(e, 'arrow', { x: 80, y: 80 }, { x: 200, y: 120 });
    const arrowId = e.annotations[0].id;
    e.selectedId = arrowId;
    const baseHistory = e.history.undoStack.length;

    // Ten consecutive steps produce one undo entry and remember final width.
    for (let i = 0; i < 10; i++) assert.equal(e.scrollWidth(1), true);
    assert.equal(e.annotations[0].width, 13);
    assert.equal(e.history.undoStack.length, baseHistory + 1);
    assert.equal(e.toolWidths.arrow, 13);
    assert.deepEqual(patches.at(-1), { toolWidth: { tool: 'arrow', width: 13 } });

    // One undo restores original width without reverting remembered preference; redo restores final width.
    assert.equal(e.undo(), true);
    assert.equal(e.annotations[0].width, 3);
    assert.equal(e.toolWidths.arrow, 13);
    assert.equal(e.redo(), true);
    assert.equal(e.annotations[0].width, 13);

    // Intervening move breaks coalescing.
    drag(e, { x: 110, y: 90 }, { x: 130, y: 110 });
    assert.equal(e.scrollWidth(1), true);
    assert.equal(e.annotations[0].width, 14);
    assert.equal(e.undo(), true);
    assert.equal(e.annotations[0].width, 13);
    assert.equal(e.annotations[0].x1, 100);
    assert.equal(e.undo(), true);
    assert.equal(e.annotations[0].width, 13);
    assert.equal(e.annotations[0].x1, 80);

    // Scroll after undo starts a new entry instead of merging into the exposed older run.
    e.annotations[0].width = 3;
    const freshBase = e.history.undoStack.length;
    e.scrollWidth(1);
    e.scrollWidth(1);
    assert.equal(e.annotations[0].width, 5);
    drag(e, { x: 110, y: 90 }, { x: 120, y: 90 });
    assert.equal(e.undo(), true);
    assert.equal(e.scrollWidth(1), true);
    assert.equal(e.annotations[0].width, 6);
    assert.equal(e.history.undoStack.length, freshBase + 2);
    assert.equal(e.undo(), true);
    assert.equal(e.annotations[0].width, 5);

    // Different annotation starts a new undo entry.
    draw(e, 'rectangle', { x: 220, y: 120 }, { x: 320, y: 200 });
    const rectId = e.annotations[1].id;
    e.selectedId = arrowId;
    assert.equal(e.scrollWidth(1), true);
    e.selectedId = rectId;
    assert.equal(e.scrollWidth(2), true);
    const arrowWidth = e.annotations[0].width;
    const rectWidth = e.annotations[1].width;
    assert.equal(e.undo(), true);
    assert.equal(e.annotations[0].width, arrowWidth);
    assert.equal(e.annotations[1].width, rectWidth - 2);
});

test('scrollWidth adjusts text, marker, highlighter and pixelate widths and re-measures text', () => {
    const e = new Editor({
        monitors,
        windows,
        width: 3,
        measureText: ({ text, width }) => ({ width: text.length * width * 2, height: width * 3 }),
    });
    selection(e);

    const textId = e.addText({ x: 90, y: 200 }, 'hello');
    e.setTool('marker');
    place(e, { x: 120, y: 120 });
    const markerId = e.annotations.at(-1).id;
    draw(e, 'highlighter', { x: 80, y: 80 }, { x: 160, y: 100 });
    const highlighterId = e.annotations.at(-1).id;
    draw(e, 'pixelate', { x: 200, y: 80 }, { x: 280, y: 140 });
    const pixelateId = e.annotations.at(-1).id;

    // Text grows and re-measures its bounds.
    e.selectedId = textId;
    const text = e.annotations.find((a) => a.id === textId);
    const initialW = text.x2 - text.x1;
    const initialH = text.y2 - text.y1;
    assert.equal(e.scrollWidth(2), true);
    assert.equal(text.width, 5);
    assert.equal(text.x2 - text.x1, 50);
    assert.equal(text.y2 - text.y1, 15);
    assert.ok(text.x2 - text.x1 > initialW);
    assert.ok(text.y2 - text.y1 > initialH);

    // Marker, highlighter and pixelate widths update via scrollWidth.
    for (const id of [markerId, highlighterId, pixelateId]) {
        const ann = e.annotations.find((a) => a.id === id);
        e.selectedId = id;
        assert.equal(e.scrollWidth(1), true);
        assert.equal(ann.width, 4);
    }
});
