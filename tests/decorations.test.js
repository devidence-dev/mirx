import test from 'node:test';
import assert from 'node:assert/strict';
import { arrowGeometry } from '../src/core/geometry.js';
import { decorationRect, DecorationActors } from '../src/ui/decorations.js';

function makeActorFactory(onWrite = () => {}) {
    return (options) => ({
        ...options,
        children: [],
        add_child(child) {
            this.children.push(child);
        },
        set_position(x, y) {
            this.position = [x, y];
            onWrite();
        },
        set_size(width, height) {
            this.size = [width, height];
            onWrite();
        },
        set_style(style) {
            this.style = style;
            onWrite();
        },
        get_preferred_width() {
            return [0, 88];
        },
        get_preferred_height() {
            return [0, 22];
        },
        show() {
            this.visible = true;
            onWrite();
        },
        hide() {
            this.visible = false;
            onWrite();
        },
    });
}

test('decorationRect prefers the selection, then an untyped draft, then the hover', () => {
    const selection = { x: 1, y: 2, width: 3, height: 4 };
    const draft = { x: 5, y: 6, width: 7, height: 8 };
    const hover = { x: 9, y: 10, width: 11, height: 12 };
    assert.equal(decorationRect({ selection, draft: null, hover }), selection);
    assert.equal(decorationRect({ selection: null, draft, hover }), draft);
    assert.equal(decorationRect({ selection: null, draft: { ...draft, type: 'rect' }, hover }), hover);
    assert.equal(decorationRect({ selection: null, draft: null, hover: null }), null);
});

test('annotation decorations reuse actors and hide unused handles', () => {
    let writes = 0;
    const createActor = makeActorFactory(() => {
        writes++;
    });
    const decorations = new DecorationActors({ width: 500, height: 400, createActor });
    assert.equal(decorations.actor.reactive, false);
    assert.equal(decorations._box.reactive, false);
    assert.equal(decorations._bendHandle.reactive, false);
    assert.equal(decorations._bendHint.reactive, false);
    assert.ok(decorations._handles.every((handle) => handle.reactive === false));

    const arrow = { id: 1, type: 'arrow', x1: 10, y1: 20, x2: 40, y2: 50, width: 3 };
    decorations.update({ annotations: [arrow], selectedId: 1 });
    assert.deepEqual(
        decorations._handles.filter((handle) => handle.visible).map((handle) => handle.position),
        [
            [5, 15],
            [35, 45],
        ],
    );
    const { midpoint } = arrowGeometry(arrow);
    assert.equal(decorations._bendHandle.visible, true);
    assert.equal(decorations._bendHandle.style_class, 'mirx-handle mirx-handle-bend');
    assert.equal(decorations._bendHandle.width, 10);
    assert.equal(decorations._bendHandle.height, 10);
    assert.deepEqual(decorations._bendHandle.position, [midpoint.x - 5, midpoint.y - 5]);
    assert.equal(decorations._bendHint.visible, true);
    assert.equal(decorations._bendHint.text, 'Drag to bend');
    assert.equal(decorations._bendHint.style_class, 'mirx-bend-hint');
    assert.deepEqual(decorations._box.position, [10, 20]);
    assert.deepEqual(decorations._box.size, [30, 30]);
    assert.ok(decorations._handles.every((handle) => handle.width === 10 && handle.height === 10));

    const unchanged = writes;
    decorations.update({ annotations: [{ ...arrow }], selectedId: 1 });
    assert.equal(writes, unchanged);

    const box = decorations._box;
    const bendHandle = decorations._bendHandle;
    const bendHint = decorations._bendHint;
    decorations.update({ annotations: [{ ...arrow, x2: 60 }], selectedId: 1 });
    assert.equal(decorations._box, box);
    assert.equal(decorations._bendHandle, bendHandle);
    assert.equal(decorations._bendHint, bendHint);

    decorations.update({ annotations: [arrow], selectedId: null });
    assert.equal(box.visible, false);
    assert.equal(bendHandle.visible, false);
    assert.equal(bendHint.visible, false);
    assert.ok(decorations._handles.every((handle) => !handle.visible));
});

test('curved arrow bend handle follows the shaft midpoint and hint hides while dragging and clamps to monitor', () => {
    const createActor = makeActorFactory();
    const decorations = new DecorationActors({
        width: 500,
        height: 400,
        createActor,
        createLabel: createActor,
    });
    const curved = { id: 1, type: 'arrow', x1: 100, y1: 120, x2: 300, y2: 120, bend: -50, width: 4 };
    const monitor = { x: 0, y: 0, width: 500, height: 400 };
    decorations.update({ annotations: [curved], selectedId: 1, monitor, interaction: null });

    const geo = arrowGeometry(curved);
    assert.equal(decorations._bendHandle.visible, true);
    assert.deepEqual(decorations._bendHandle.position, [geo.midpoint.x - 5, geo.midpoint.y - 5]);
    assert.equal(decorations._bendHint.visible, true);
    // Outward bend goes up (y = 70), so hint sits above the handle.
    assert.ok(decorations._bendHint.position[1] < geo.midpoint.y);
    // The selection box must enclose the sampled bent curve, not just its endpoints.
    const [bx, by] = decorations._box.position;
    const [bw, bh] = decorations._box.size;
    const curvePoints = Array.from({ length: 101 }, (_, i) => {
        const t = i / 100;
        const { start, control, end } = geo;
        const x = (1 - t) ** 2 * start.x + 2 * (1 - t) * t * control.x + t * t * end.x;
        const y = (1 - t) ** 2 * start.y + 2 * (1 - t) * t * control.y + t * t * end.y;
        return { x, y };
    });
    assert.ok(
        curvePoints.every(
            (p) => p.x >= bx - 1e-9 && p.x <= bx + bw + 1e-9 && p.y >= by - 1e-9 && p.y <= by + bh + 1e-9,
        ),
    );

    // Opposite bend goes down (y = 170), so hint sits below the handle.
    const downward = { ...curved, bend: 50 };
    const downGeo = arrowGeometry(downward);
    decorations.update({ annotations: [downward], selectedId: 1, monitor, interaction: null });
    assert.deepEqual(decorations._bendHandle.position, [downGeo.midpoint.x - 5, downGeo.midpoint.y - 5]);
    assert.ok(decorations._bendHint.position[1] > downGeo.midpoint.y);

    // Dragging hides the hint while keeping the bend handle visible and tracking the shaft.
    decorations.update({ annotations: [downward], selectedId: 1, monitor, interaction: 'annotation-resize' });
    assert.equal(decorations._bendHandle.visible, true);
    assert.equal(decorations._bendHint.visible, false);

    // Hint flips/clamps cleanly when near a monitor edge.
    const nearTop = { id: 2, type: 'arrow', x1: 10, y1: 8, x2: 150, y2: 8, width: 3 };
    decorations.update({ annotations: [nearTop], selectedId: 2, monitor, interaction: null });
    assert.equal(decorations._bendHint.visible, true);
    assert.ok(decorations._bendHint.position[0] >= monitor.x);
    assert.ok(decorations._bendHint.position[1] >= monitor.y);
    assert.ok(decorations._bendHint.position[0] + 88 <= monitor.x + monitor.width);
    assert.ok(decorations._bendHint.position[1] + 22 <= monitor.y + monitor.height);
});

test('vertical arrow places bend hint to the side and hides bend UI for non-arrows', () => {
    const createActor = makeActorFactory();
    const decorations = new DecorationActors({ width: 500, height: 400, createActor });
    const vertical = { id: 1, type: 'arrow', x1: 200, y1: 80, x2: 200, y2: 280, width: 3 };
    decorations.update({ annotations: [vertical], selectedId: 1, interaction: null });
    assert.equal(decorations._bendHint.visible, true);
    assert.ok(decorations._bendHint.position[0] > 200);

    const rect = { id: 2, type: 'rectangle', x1: 20, y1: 30, x2: 120, y2: 90, width: 3 };
    decorations.update({ annotations: [vertical, rect], selectedId: 2, interaction: null });
    assert.equal(decorations._bendHandle.visible, false);
    assert.equal(decorations._bendHint.visible, false);
    assert.equal(decorations._handles.filter((handle) => handle.visible).length, 8);
});

test('a selected marker shows a blue ring 4 px outside its bounds, with no handles or bend hint', () => {
    const createActor = makeActorFactory();
    const decorations = new DecorationActors({ width: 500, height: 400, createActor });
    const marker = { id: 1, type: 'marker', x1: 50, y1: 60, x2: 50, y2: 60, width: 3, color: '#ff0000' };
    decorations.update({ annotations: [marker], selectedId: 1 });
    assert.equal(decorations._box.visible, true);
    assert.deepEqual(decorations._box.position, [34, 44]);
    assert.deepEqual(decorations._box.size, [32, 32]);
    assert.match(decorations._box.style, /border-radius: 16px/);
    assert.match(decorations._box.style, /rgb\(26, 115, 255\)/);
    assert.ok(decorations._handles.every((handle) => !handle.visible));
    assert.equal(decorations._bendHandle.visible, false);
    assert.equal(decorations._bendHint.visible, false);
    const arrow = { id: 2, type: 'arrow', x1: 10, y1: 20, x2: 40, y2: 50, width: 3 };
    decorations.update({ annotations: [marker, arrow], selectedId: 2 });
    assert.equal(decorations._box.style, null);
    assert.equal(decorations._bendHandle.visible, true);
    assert.equal(decorations._bendHint.visible, true);
});
