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
    physicalRect,
    alignedPaintRect,
    markerRadius,
    snapToGrid,
} from '../src/core/geometry.js';
import { Editor, annotationHit, annotationRect, markerNumbers, supportsGradient } from '../src/core/editor.js';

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
