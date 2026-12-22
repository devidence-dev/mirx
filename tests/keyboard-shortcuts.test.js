import assert from 'node:assert/strict';
import test from 'node:test';
import { arrowDelta, isCtrlKey, KEYS, resolveKey } from '../src/ui/keyboardShortcuts.js';
import { TOOLS } from '../src/ui/toolbarModel.js';

const baseState = {
    busy: false,
    dragging: false,
    textEdit: false,
    hasSelection: true,
    enterAction: 'copy',
};

test('isCtrlKey recognizes only left and right Control keysyms', () => {
    assert.equal(isCtrlKey(KEYS.KEY_Control_L), true);
    assert.equal(isCtrlKey(KEYS.KEY_Control_R), true);
    assert.equal(isCtrlKey(KEYS.KEY_a), false);
    assert.equal(isCtrlKey(KEYS.KEY_Escape), false);
});

test('arrowDelta maps the four arrow keys to unit deltas', () => {
    const cases = [
        [KEYS.KEY_Left, [-1, 0]],
        [KEYS.KEY_Right, [1, 0]],
        [KEYS.KEY_Up, [0, -1]],
        [KEYS.KEY_Down, [0, 1]],
        [KEYS.KEY_Return, undefined],
    ];
    for (const [symbol, expected] of cases) {
        assert.deepEqual(arrowDelta(symbol), expected);
    }
});

test('resolveKey handles Ctrl shortcuts in both cases', () => {
    const cases = [
        ['KEY_c', false, { type: 'export', action: 'copy' }],
        ['KEY_C', false, { type: 'export', action: 'copy' }],
        ['KEY_s', false, { type: 'export', action: 'save' }],
        ['KEY_S', false, { type: 'export', action: 'save' }],
        ['KEY_a', false, { type: 'selectMonitor' }],
        ['KEY_A', false, { type: 'selectMonitor' }],
        ['KEY_z', false, { type: 'undo' }],
        ['KEY_Z', false, { type: 'undo' }],
        ['KEY_z', true, { type: 'redo' }],
        ['KEY_Z', true, { type: 'redo' }],
    ];
    for (const [key, shift, expected] of cases) {
        assert.deepEqual(resolveKey({ symbol: KEYS[key], ctrl: true, shift }, baseState), expected, `${key} ${shift}`);
    }
});

test('resolveKey handles Delete, Enter/KP_Enter, Escape, arrows, and Control press', () => {
    assert.deepEqual(resolveKey({ symbol: KEYS.KEY_Delete }, baseState), { type: 'delete' });
    assert.deepEqual(resolveKey({ symbol: KEYS.KEY_Return }, baseState), { type: 'export', action: 'copy' });
    assert.deepEqual(resolveKey({ symbol: KEYS.KEY_KP_Enter }, { ...baseState, enterAction: 'save' }), {
        type: 'export',
        action: 'save',
    });
    assert.deepEqual(resolveKey({ symbol: KEYS.KEY_Escape }, baseState), { type: 'escape' });
    assert.deepEqual(resolveKey({ symbol: KEYS.KEY_Control_L }, baseState), { type: 'ctrlSelect', on: true });
    assert.deepEqual(resolveKey({ symbol: KEYS.KEY_Control_R }, baseState), { type: 'ctrlSelect', on: true });

    const arrows = [
        [KEYS.KEY_Left, [-1, 0]],
        [KEYS.KEY_Right, [1, 0]],
        [KEYS.KEY_Up, [0, -1]],
        [KEYS.KEY_Down, [0, 1]],
    ];
    for (const [symbol, delta] of arrows) {
        assert.deepEqual(resolveKey({ symbol, shift: false }, baseState), { type: 'nudge', delta, resize: false });
        assert.deepEqual(resolveKey({ symbol, shift: true }, baseState), { type: 'nudge', delta, resize: true });
    }
});

test('resolveKey maps all 8 tool keys in lower and upper case, including Shift', () => {
    assert.equal(TOOLS.length, 8);
    for (const { key, id } of TOOLS) {
        for (const char of [key.toLowerCase(), key.toUpperCase()]) {
            const symbol = char.codePointAt(0);
            assert.deepEqual(resolveKey({ symbol }, baseState), { type: 'tool', tool: id }, char);
            assert.deepEqual(
                resolveKey({ symbol, shift: true }, baseState),
                { type: 'tool', tool: id },
                `Shift+${char}`,
            );
        }
    }
});

test('resolveKey prevents modifiers and missing selection from triggering tool shortcuts', () => {
    assert.equal(resolveKey({ symbol: 'v'.codePointAt(0), ctrl: true }, baseState), null);
    assert.equal(resolveKey({ symbol: 'x'.codePointAt(0), ctrl: true }, baseState), null);
    assert.equal(resolveKey({ symbol: 'v'.codePointAt(0), alt: true }, baseState), null);
    assert.equal(resolveKey({ symbol: 'v'.codePointAt(0) }, { ...baseState, hasSelection: false }), null);
    assert.equal(resolveKey({ symbol: 'q'.codePointAt(0) }, baseState), null);
});

test('resolveKey respects busy, dragging, and textEdit blocking states', () => {
    const busy = { ...baseState, busy: true };
    assert.deepEqual(resolveKey({ symbol: KEYS.KEY_Escape }, busy), { type: 'cancel' });
    assert.deepEqual(resolveKey({ symbol: KEYS.KEY_Return }, busy), { type: 'block' });
    assert.deepEqual(resolveKey({ symbol: 'v'.codePointAt(0) }, busy), { type: 'block' });

    const dragging = { ...baseState, dragging: true };
    assert.deepEqual(resolveKey({ symbol: KEYS.KEY_Escape }, dragging), { type: 'escape' });
    assert.deepEqual(resolveKey({ symbol: 'v'.codePointAt(0) }, dragging), { type: 'block' });

    const textEdit = { ...baseState, textEdit: true };
    assert.deepEqual(resolveKey({ symbol: KEYS.KEY_Return }, textEdit), { type: 'textKey' });
    assert.deepEqual(resolveKey({ symbol: 'v'.codePointAt(0) }, textEdit), { type: 'textKey' });
});
