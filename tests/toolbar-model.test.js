import test from 'node:test';
import assert from 'node:assert/strict';
import {
    DEFAULT_BUTTON_OPACITY,
    DEFAULT_TRANSLUCENCY,
    RESERVED_SHORTCUTS,
    TOOLS,
    buttonFill,
    glassBrightness,
    toolbarLayout,
    toolForKey,
    tooltipText,
} from '../src/ui/toolbarModel.js';

test('tool keys are unique, case insensitive, and coexist with modified shortcuts', () => {
    assert.equal(TOOLS.map((tool) => tool.key).join(''), 'VARENHPT');
    assert.equal(new Set(TOOLS.map((tool) => tool.key)).size, 8);
    for (const tool of TOOLS) {
        assert.equal(toolForKey(tool.key.toLowerCase()), tool);
        assert.equal(toolForKey(tool.key), tool);
    }
    assert.deepEqual(RESERVED_SHORTCUTS.slice(0, 5), ['Ctrl+A', 'Ctrl+C', 'Ctrl+S', 'Ctrl+Z', 'Ctrl+Shift+Z']);
    for (const shortcut of RESERVED_SHORTCUTS) assert.equal(toolForKey(shortcut), undefined);
    assert.equal(toolForKey('A').id, 'arrow');
    assert.ok(RESERVED_SHORTCUTS.includes('Ctrl+A'));
    assert.equal(toolForKey(' '), undefined);
    assert.equal(toolForKey(''), undefined);
});

test('tooltip text includes optional shortcut and hint', () => {
    assert.equal(tooltipText('Rectangle', 'R'), 'Rectangle (R)');
    assert.equal(tooltipText('Undo', 'Ctrl+Z'), 'Undo (Ctrl+Z)');
    assert.equal(tooltipText('Red'), 'Red');
    assert.equal(tooltipText('Ellipse', 'E', 'Shift for a circle'), 'Ellipse (E) · Shift for a circle');
    assert.equal(tooltipText('Copy', 'Ctrl+C, Enter'), 'Copy (Ctrl+C, Enter)');
});

test('translucency preserves the original glass brightness and clamps the adjustable range', () => {
    assert.equal(DEFAULT_TRANSLUCENCY, 80);
    assert.equal(glassBrightness(), 0.42);
    assert.equal(glassBrightness(0), 0);
    assert.equal(glassBrightness(-1), 0);
    assert.equal(glassBrightness(100), 0.525);
    assert.equal(glassBrightness(200), 0.525);
});

test('buttonFill computes clamped glass fill alphas from the opacity percentage', () => {
    assert.equal(DEFAULT_BUTTON_OPACITY, 28);
    assert.deepEqual(buttonFill(), {
        rest: 0.28,
        hover: 0.28 + 0.08,
        pressed: 0.28 + 0.16,
        copyPressed: 0.28 - 0.08,
    });
    assert.deepEqual(buttonFill(0), { rest: 0, hover: 0.08, pressed: 0.16, copyPressed: 0 });
    assert.deepEqual(buttonFill(100), { rest: 1, hover: 1, pressed: 1, copyPressed: 0.92 });
    assert.deepEqual(buttonFill(-20), buttonFill(0));
    assert.deepEqual(buttonFill(150), buttonFill(100));
    assert.deepEqual(buttonFill(Number.NaN), buttonFill(DEFAULT_BUTTON_OPACITY));
    assert.deepEqual(buttonFill('invalid'), buttonFill(DEFAULT_BUTTON_OPACITY));
});

test('right-angle layout keeps the main bar on the horizontal edge and the style bar on a vertical edge', () => {
    const monitor = { x: 0, y: 0, width: 1000, height: 800 };
    const main = { width: 400, height: 60 };
    const style = { width: 60, height: 500 };
    const place = (selection, selectedMonitor = monitor) =>
        toolbarLayout(selection, selectedMonitor, main, style, true, 12, 10);
    const side = place({ x: 200, y: 100, width: 400, height: 300 });
    assert.deepEqual(side, {
        scale: 1,
        styleSide: 'right',
        main: { x: 200, y: 412 },
        style: { x: 612, y: 12 },
    });
    // No room on the right: left edge. Style bar stays above the main bar below.
    const left = place({ x: 400, y: 100, width: 590, height: 300 });
    assert.equal(left.styleSide, 'left');
    assert.equal(left.style.x, 400 - 12 - 60);
    assert.ok(left.style.y + 500 <= left.main.y - 12 || left.style.x + 60 <= left.main.x - 12);
    // Selection too wide for either side: inside, right-aligned.
    const whole = place(monitor);
    assert.equal(whole.styleSide, 'right');
    assert.equal(whole.style.x, 1000 - 12 - 60);
    assert.equal(whole.main.y, 800 - 12 - 60);
    assert.ok(whole.style.y + 500 <= whole.main.y - 12);
    const small = { x: 1000, y: 400, width: 404, height: 300 };
    const shrunk = place(small, small);
    assert.ok(shrunk.scale < 1);
    assert.ok(shrunk.main.x >= small.x + 12 && shrunk.main.x + 400 * shrunk.scale <= small.x + small.width - 12 + 1e-9);
    assert.ok(
        shrunk.style.y >= small.y + 12 && shrunk.style.y + 500 * shrunk.scale <= small.y + small.height - 12 + 1e-9,
    );
});
