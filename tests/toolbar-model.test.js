import test from 'node:test';
import assert from 'node:assert/strict';
import { Editor } from '../src/core/editor.js';
import {
    DEFAULT_BUTTON_OPACITY,
    DEFAULT_TRANSLUCENCY,
    TOOLS,
    buttonFill,
    glassBrightness,
    toolbarState,
    toolForKey,
    tooltipText,
} from '../src/ui/toolbarModel.js';
import { toolbarLayout } from '../src/ui/toolbarLayout.js';

test('tool keys are unique, case insensitive, and coexist with modified shortcuts', () => {
    assert.equal(TOOLS.map((tool) => tool.key).join(''), 'VARENHPT');
    assert.equal(new Set(TOOLS.map((tool) => tool.key)).size, 8);
    for (const tool of TOOLS) {
        assert.equal(toolForKey(tool.key.toLowerCase()), tool);
        assert.equal(toolForKey(tool.key), tool);
    }
    assert.equal(toolForKey('Ctrl+A'), undefined);
    assert.equal(toolForKey('A').id, 'arrow');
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

test('toolbarState reflects selected annotation, fallback defaults, sizeTarget, and appearance', () => {
    const baseEditor = {
        tool: 'arrow',
        style: { color: '#ff0000', width: 4, gradient: false },
        fallbackWidth: 2,
        sizeTarget: 'arrow',
        selectedId: null,
        annotations: [],
        history: { canUndo: true, canRedo: false },
    };

    // No selection, no appearance
    assert.deepEqual(toolbarState(baseEditor), {
        tool: 'arrow',
        ink: '#ff0000',
        size: 4,
        sizeSensitive: true,
        gradient: false,
        primaryAction: 'copy',
        canUndo: true,
        canRedo: false,
        perpendicular: undefined,
        translucency: undefined,
        buttonOpacity: undefined,
        scale: undefined,
    });

    // No sizeTarget falls back to fallbackWidth and sizeSensitive: false
    const noTarget = { ...baseEditor, sizeTarget: null, history: { canUndo: false, canRedo: true } };
    const noTargetState = toolbarState(noTarget, {
        perpendicular: true,
        translucency: 70,
        buttonOpacity: 35,
        scale: undefined,
        primaryAction: 'save',
    });
    assert.deepEqual(noTargetState, {
        tool: 'arrow',
        ink: '#ff0000',
        size: 2,
        sizeSensitive: false,
        gradient: false,
        primaryAction: 'save',
        canUndo: false,
        canRedo: true,
        perpendicular: true,
        translucency: 70,
        buttonOpacity: 35,
        scale: undefined,
    });

    // Selected annotation supporting gradient overrides ink, size, and gradient
    const selectedEditor = {
        ...baseEditor,
        selectedId: 7,
        annotations: [{ id: 7, type: 'rectangle', color: '#0088ff', width: 9, gradient: true }],
    };
    const selectedState = toolbarState(
        selectedEditor,
        { perpendicular: false, translucency: 80, buttonOpacity: 28 },
        'save',
    );
    assert.deepEqual(selectedState, {
        tool: 'arrow',
        ink: '#0088ff',
        size: 9,
        sizeSensitive: true,
        gradient: true,
        primaryAction: 'save',
        canUndo: true,
        canRedo: false,
        perpendicular: false,
        translucency: 80,
        buttonOpacity: 28,
        scale: undefined,
    });

    // Selected annotation without gradient support falls back to editor.style.gradient
    const textSelected = {
        ...baseEditor,
        style: { color: '#ff0000', width: 4, gradient: true },
        selectedId: 8,
        annotations: [{ id: 8, type: 'text', color: '#ffffff', width: 16, gradient: false }],
    };
    assert.equal(toolbarState(textSelected).gradient, true);
});

test('toolbarState reflects the selected annotation width after scrollWidth', () => {
    const editor = new Editor({ monitors: [{ x: 0, y: 0, width: 800, height: 600 }], width: 5 });
    editor.selectMonitor({ x: 100, y: 100 });
    editor.setTool('marker');
    editor.pointerDown({ x: 200, y: 200 });
    editor.pointerUp({ x: 200, y: 200 });
    editor.setTool('select');
    editor.pointerDown({ x: 200, y: 200 });
    editor.pointerUp({ x: 200, y: 200 });
    assert.equal(toolbarState(editor).size, 5);

    assert.equal(editor.scrollWidth(1), true);
    assert.equal(toolbarState(editor).size, 6);
    assert.equal(toolbarState(editor).canUndo, true);

    assert.equal(editor.scrollWidth(-2), true);
    assert.equal(toolbarState(editor).size, 4);
    assert.equal(toolbarState(editor).canUndo, true);
});
