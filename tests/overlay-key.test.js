import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import { snapToGrid } from '../src/core/geometry.js';
import { ExportController } from '../src/ui/exportController.js';
import { isCtrlKey, resolveKey } from '../src/ui/keyboardShortcuts.js';
import { TextEditSession } from '../src/ui/textEditSession.js';
import { toolbarState, TOOLS } from '../src/ui/toolbarModel.js';
import { SelectionFrame } from '../src/ui/selectionFrame.js';

const source = `${readFileSync(new URL('../src/ui/overlay.js', import.meta.url), 'utf8')
    .replace(/^import [^;]*;\n/gm, '')
    .replace('export class Overlay', 'class Overlay')}\nthis.Overlay = Overlay;`;

function fixture({ action = 'copy', timed = true, selection = true } = {}) {
    let now = 1000,
        complete;
    const calls = [];
    const Clutter = {
        EVENT_STOP: 'stop',
        EVENT_PROPAGATE: 'propagate',
        KEY_Return: 13,
        KEY_KP_Enter: 14,
        KEY_Escape: 27,
        KEY_c: 99,
        KEY_C: 67,
        KEY_s: 115,
        KEY_S: 83,
        KEY_a: 97,
        KEY_A: 65,
        KEY_z: 122,
        KEY_Z: 90,
        KEY_Delete: 1000,
        KEY_Left: 1001,
        KEY_Right: 1002,
        KEY_Up: 1003,
        KEY_Down: 1004,
        KEY_Control_L: 65507,
        KEY_Control_R: 65508,
        keysym_to_unicode: (symbol) => (symbol < 256 ? symbol : 0),
        ModifierType: { CONTROL_MASK: 1, MOD1_MASK: 2, SUPER_MASK: 4, META_MASK: 8, SHIFT_MASK: 16 },
    };
    const stageHandlers = new Map();
    const stage = {
        key_focus: null,
        connect(name, cb) {
            stageHandlers.set(name, cb);
            return stageHandlers.size;
        },
    };
    const Overlay = vm.runInNewContext(source, {
        SelectionFrame,
        Clutter,
        ExportController,
        TextEditSession,
        isCtrlKey,
        resolveKey,
        toolbarState,
        snapToGrid,
        global: { stage, focus_manager: { navigate_from_event: () => false } },
        GLib: {
            get_monotonic_time() {
                calls.push('clock');
                return now;
            },
        },
        console: { debug: (line) => calls.push(line) },
    });
    const view = Object.create(Overlay.prototype);
    Object.assign(view, {
        _busy: false,
        _dragging: false,
        perfLog: () => timed,
        enterAction: () => action,
        _tooltip: { hideNow() {} },
        actor: { grab_key_focus() {} },
        editor: {
            selection: selection ? {} : null,
            setTool(tool) {
                calls.push(['tool', tool]);
            },
            setCtrlSelect(on) {
                calls.push(['ctrlSelect', on]);
            },
            selectMonitor() {
                calls.push('selectMonitor');
            },
            undo() {
                calls.push('undo');
            },
            redo() {
                calls.push('redo');
            },
            deleteSelected() {
                calls.push('delete');
            },
            nudge(...args) {
                calls.push(['nudge', ...args]);
            },
            escape() {
                calls.push('escape');
                return 'handled';
            },
        },
        _options: (event) => ({ shift: Boolean(event.get_state() & Clutter.ModifierType.SHIFT_MASK) }),
        _finishText() {
            calls.push('text');
            now += 200;
        },
        _refresh() {
            calls.push('refresh');
            now += 300;
        },
        onExport(chosen, callback) {
            if (!view.editor.selection) return;
            calls.push(chosen);
            complete = callback;
        },
    });
    view._textSession = new TextEditSession({
        editor: view.editor,
        parent: view.actor,
        scale: () => 1,
        onRefresh: () => view._refresh(),
        clearCtrlSelect() {},
        createText() {},
        createContainer() {},
        side() {},
        escapeKey: Clutter.KEY_Escape,
        onFinish: (commit) => view._finishText(commit),
    });
    const event = (symbol = Clutter.KEY_Return, state = 0) => ({
        get_key_symbol() {
            now += 100;
            return symbol;
        },
        get_state: () => state,
    });
    return {
        view,
        calls,
        event,
        Clutter,
        stage,
        stageHandlers,
        deliver() {
            now += 2000;
            complete?.();
        },
    };
}

for (const action of ['copy', 'save']) {
    test(`Enter dispatches configured ${action} and times through delivery`, () => {
        const { view, calls, event, deliver } = fixture({ action });
        assert.equal(view._key(event()), 'stop');
        assert.deepEqual(calls, ['clock', 'text', 'refresh', action, 'refresh']);
        deliver();
        assert.deepEqual(calls.slice(-2), ['clock', 'mirx-perf export ms=2.9']);
    });
}

test('copy and save shortcuts use the same timed output path', () => {
    for (const [key, action] of [
        ['KEY_c', 'copy'],
        ['KEY_s', 'save'],
    ]) {
        const { view, calls, event, Clutter, deliver } = fixture();
        view._key(event(Clutter[key], Clutter.ModifierType.CONTROL_MASK));
        assert.ok(calls.includes(action));
        deliver();
        assert.ok(calls.some((call) => call.startsWith('mirx-perf export ms=')));
    }
});

test('disabled timing never reads the clock or logs export', () => {
    const { view, calls, event, deliver } = fixture({ timed: false });
    view._key(event());
    deliver();
    assert.deepEqual(calls, ['text', 'refresh', 'copy', 'refresh']);
});

test('Enter without selection or when committing text does not report an export', () => {
    const noSelection = fixture({ selection: false });
    noSelection.view._key(noSelection.event());
    noSelection.deliver();
    assert.equal(noSelection.calls.includes('copy'), false);
    assert.equal(
        noSelection.calls.some((call) => call.startsWith('mirx-perf')),
        false,
    );
    const editing = fixture();
    editing.view._textSession.current = {};
    editing.view._key(editing.event());
    editing.deliver();
    assert.deepEqual(editing.calls, ['clock', 'text', 'refresh']);
});

test('busy key and toolbar export do no work; toolbar timing includes text commit', () => {
    const busy = fixture();
    busy.view._busy = true;
    busy.view._key(busy.event());
    busy.view._export('copy');
    assert.deepEqual(busy.calls, []);
    const toolbar = fixture();
    toolbar.view._export('save');
    toolbar.deliver();
    assert.deepEqual(toolbar.calls, ['clock', 'text', 'refresh', 'save', 'clock', 'mirx-perf export ms=2.5']);
});

test('tool keys work in both cases and are gated by state and modifiers', () => {
    for (const { key, id } of TOOLS) {
        for (const char of [key, key.toLowerCase()]) {
            const f = fixture();
            assert.equal(f.view._key(f.event(char.charCodeAt(0))), 'stop');
            assert.deepEqual(
                f.calls.filter((call) => Array.isArray(call)),
                [['tool', id]],
            );
        }
    }
    assert.equal(TOOLS[0].id, 'select', 'V chooses the explicit select tool');
    for (const gate of ['selection', 'text', 'drag', 'busy', 'ctrl', 'alt', 'super', 'meta']) {
        const f = fixture({ selection: gate !== 'selection' });
        f.view._textSession.current = gate === 'text' ? {} : null;
        f.view._dragging = gate === 'drag';
        f.view._busy = gate === 'busy';
        const masks = { ctrl: 1, alt: 2, super: 4, meta: 8 };
        f.view._key(f.event('r'.charCodeAt(0), masks[gate] ?? 0));
        assert.equal(
            f.calls.some((call) => Array.isArray(call) && call[0] === 'tool'),
            false,
            gate,
        );
    }
});

test('legacy selection, undo, delete, escape and arrow shortcuts still work', () => {
    for (const [symbol, state, expected] of [
        ['KEY_a', 1, 'selectMonitor'],
        ['KEY_z', 1, 'undo'],
        ['KEY_z', 17, 'redo'],
        ['KEY_Delete', 0, 'delete'],
        ['KEY_Escape', 0, 'escape'],
    ]) {
        const f = fixture();
        f.view._key(f.event(f.Clutter[symbol], state));
        assert.ok(f.calls.includes(expected));
    }
    const f = fixture();
    f.view._key(f.event(f.Clutter.KEY_Left, 16));
    assert.deepEqual(f.calls.find(Array.isArray), ['nudge', -1, 0, true]);
});

test('an export that closes the overlay synchronously is not refreshed afterwards', () => {
    const { view, calls, event } = fixture();
    view.onExport = (chosen) => {
        calls.push(chosen);
        view._destroyed = true;
    };
    assert.equal(view._key(event()), 'stop');
    assert.equal(calls.at(-1), 'copy');
});

test('Escape can dismiss a busy overlay while asynchronous file preparation waits', () => {
    const f = fixture();
    f.view._busy = true;
    f.view.onCancel = () => f.calls.push('cancel');
    const result = f.view._key(f.event(f.Clutter.KEY_Escape));
    assert.equal(result, f.Clutter.EVENT_STOP);
    assert.deepEqual(f.calls, ['cancel']);
});

test('holding and releasing Control_L or Control_R toggles ctrlSelect without breaking Ctrl shortcuts', () => {
    for (const key of ['KEY_Control_L', 'KEY_Control_R']) {
        const f = fixture({ timed: false });
        assert.equal(f.view._key(f.event(f.Clutter[key], 0)), f.Clutter.EVENT_STOP);
        assert.deepEqual(f.calls, [['ctrlSelect', true], 'refresh']);
        f.calls.length = 0;
        assert.equal(
            f.view._keyRelease(f.event(f.Clutter[key], f.Clutter.ModifierType.CONTROL_MASK)),
            f.Clutter.EVENT_PROPAGATE,
        );
        assert.deepEqual(f.calls, [['ctrlSelect', false], 'refresh']);
    }
    const f = fixture({ timed: false });
    assert.equal(f.view._keyRelease(f.event(f.Clutter.KEY_a, 0)), f.Clutter.EVENT_PROPAGATE);
    assert.deepEqual(f.calls, []);
    // Ctrl shortcuts continue to dispatch as before.
    f.view._key(f.event(f.Clutter.KEY_z, f.Clutter.ModifierType.CONTROL_MASK));
    assert.deepEqual(f.calls, ['undo', 'refresh']);
    f.calls.length = 0;
    f.view._key(f.event(f.Clutter.KEY_z, f.Clutter.ModifierType.CONTROL_MASK | f.Clutter.ModifierType.SHIFT_MASK));
    assert.deepEqual(f.calls, ['redo', 'refresh']);
});

test('notify::key-focus clears ctrlSelect only when focus leaves the overlay actor', () => {
    const { view, calls, stage, stageHandlers } = fixture({ timed: false });
    const inside = {};
    const outside = {};
    const actorHandlers = new Map();
    view.actor = {
        visible: true,
        connect: (name, cb) => actorHandlers.set(name, cb),
        contains: (node) => node === inside,
    };
    view.editor.ctrlSelect = true;
    view.editor.setCtrlSelect = (on) => {
        view.editor.ctrlSelect = on;
        calls.push(['ctrlSelect', on]);
    };
    view._bindEvents();
    const onFocus = stageHandlers.get('notify::key-focus');
    stage.key_focus = inside;
    onFocus();
    assert.equal(view.editor.ctrlSelect, true);
    assert.deepEqual(calls, []);
    stage.key_focus = outside;
    onFocus();
    assert.deepEqual(calls, [['ctrlSelect', false], 'refresh']);
    calls.length = 0;
    view.editor.ctrlSelect = true;
    stage.key_focus = null;
    onFocus();
    assert.deepEqual(calls, [['ctrlSelect', false], 'refresh']);
});
