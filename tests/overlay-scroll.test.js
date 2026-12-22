import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import { rectAt, snapToGrid } from '../src/core/geometry.js';
import { cursorFor } from '../src/ui/cursorModel.js';
import { ExportController } from '../src/ui/exportController.js';
import { isCtrlKey, resolveKey } from '../src/ui/keyboardShortcuts.js';
import { SelectionFrame } from '../src/ui/selectionFrame.js';
import { TextEditSession } from '../src/ui/textEditSession.js';
import { toolbarState } from '../src/ui/toolbarModel.js';

const SCROLL_DIRECTIONS = Object.freeze({ UP: 0, DOWN: 1, LEFT: 2, RIGHT: 3, SMOOTH: 4 });

const source = `${readFileSync(new URL('../src/ui/overlay.js', import.meta.url), 'utf8')
    .replace(/^import [^;]*;\n/gm, '')
    .replace('export class Overlay', 'class Overlay')}\nthis.Overlay = Overlay;`;

function fixture({ selectedId = 1, scrollReturns = true } = {}) {
    const calls = [];
    const actorHandlers = new Map();
    const Clutter = {
        EVENT_STOP: 'stop',
        EVENT_PROPAGATE: 'propagate',
        EventType: { KEY_PRESS: 6, KEY_RELEASE: 7, SCROLL: 8, MOTION: 3, BUTTON_RELEASE: 5 },
        EventFlags: { FLAG_POINTER_EMULATED: 32 },
        ScrollDirection: { ...SCROLL_DIRECTIONS },
        PickMode: { REACTIVE: 1 },
        CursorType: { NONE: 0 },
    };
    const toolbarActor = { id: 'toolbar' };
    const stage = {
        key_focus: null,
        connect: () => 1,
        get_event_actor: (event) => event.source ?? null,
        get_actor_at_pos: () => null,
    };
    const Overlay = vm.runInNewContext(source, {
        SelectionFrame,
        Clutter,
        ExportController,
        TextEditSession,
        isCtrlKey,
        rectAt,
        resolveKey,
        cursorFor,
        toolbarState,
        snapToGrid,
        global: { stage, focus_manager: { navigate_from_event: () => false } },
        GLib: { get_monotonic_time: () => 0 },
        console: { debug() {} },
    });
    const view = Object.create(Overlay.prototype);
    const noop = () => {};
    Object.assign(view, {
        _busy: false,
        _dragging: false,
        _point: { x: 0, y: 0 },
        _scrollSelectedId: null,
        _scrollRemainder: 0,
        _controlAt: () => null,
        _toolbar: { contains: (node) => node === toolbarActor, hide: noop },
        _tooltip: { hideNow: noop },
        _hint: { hide: noop, set_position: noop },
        _magnifier: { update: noop },
        _guides: { update: noop },
        _selection: { update: noop, showDimensions: noop },
        _annotations: { update: noop },
        _draft: { update: noop },
        _annotationDecorations: { update: noop },
        snapshot: { monitors: [{ x: 0, y: 0, width: 100, height: 100 }] },
        actor: {
            visible: true,
            width: 100,
            height: 100,
            set_cursor_type: noop,
            connect: (name, cb) => actorHandlers.set(name, cb),
            contains: () => false,
        },
        editor: {
            selectedId,
            selection: null,
            draft: null,
            tool: null,
            selecting: false,
            hitTarget: () => null,
            scrollWidth(steps) {
                calls.push(['scrollWidth', steps]);
                return scrollReturns;
            },
        },
    });
    view._textSession = { current: null };
    view._bindEvents();
    const scrollEvent = ({ direction = SCROLL_DIRECTIONS.UP, dx = 0, dy = 0, flags = 0, source } = {}) => ({
        type: () => Clutter.EventType.SCROLL,
        get_scroll_direction: () => direction,
        get_scroll_delta: () => [dx, dy],
        get_flags: () => flags,
        source,
    });
    return {
        view,
        calls,
        Clutter,
        toolbarActor,
        captured: (event) => actorHandlers.get('captured-event')(view.actor, event),
        scrollEvent,
    };
}

test('overlay captured-event dispatches discrete UP/DOWN scroll and skips refresh on clamped no-op', () => {
    const f = fixture();
    const refreshes = [];
    f.view._refresh = () => refreshes.push(f.view.editor.selectedId);
    assert.equal(f.captured(f.scrollEvent({ direction: SCROLL_DIRECTIONS.UP })), f.Clutter.EVENT_STOP);
    assert.equal(f.captured(f.scrollEvent({ direction: SCROLL_DIRECTIONS.DOWN })), f.Clutter.EVENT_STOP);
    assert.deepEqual(f.calls, [
        ['scrollWidth', 1],
        ['scrollWidth', -1],
    ]);
    assert.equal(refreshes.length, 2);

    const clamped = fixture({ scrollReturns: false });
    clamped.view._refresh = () => clamped.calls.push('refresh');
    assert.equal(
        clamped.captured(clamped.scrollEvent({ direction: SCROLL_DIRECTIONS.UP })),
        clamped.Clutter.EVENT_STOP,
    );
    assert.deepEqual(clamped.calls, [['scrollWidth', 1]]);
});

test('overlay accumulates fractional smooth deltas into whole steps and keeps the fraction', () => {
    const f = fixture();
    f.view._refresh = () => f.calls.push('refresh');
    // Three upward -0.4 deltas -> +1 with 0.2 remainder.
    const results = [];
    for (let i = 0; i < 3; i++) {
        results.push(f.captured(f.scrollEvent({ direction: SCROLL_DIRECTIONS.SMOOTH, dy: -0.4 })));
    }
    assert.deepEqual(results, [f.Clutter.EVENT_STOP, f.Clutter.EVENT_STOP, f.Clutter.EVENT_STOP]);
    assert.deepEqual(f.calls, [['scrollWidth', 1], 'refresh']);
    assert.ok(Math.abs(f.view._scrollRemainder - 0.2) < 1e-9);
});

test('overlay ignores float drift so ten -0.1 smooth deltas make exactly one step', () => {
    const f = fixture();
    f.view._refresh = () => f.calls.push('refresh');
    for (let i = 0; i < 10; i++) f.captured(f.scrollEvent({ direction: SCROLL_DIRECTIONS.SMOOTH, dy: -0.1 }));
    assert.deepEqual(f.calls, [['scrollWidth', 1], 'refresh']);
    assert.equal(f.view._scrollRemainder, 0);
});

test('overlay applies multi-step smooth scroll and keeps the remainder', () => {
    const f = fixture();
    f.view._refresh = () => f.calls.push('refresh');
    f.captured(f.scrollEvent({ direction: SCROLL_DIRECTIONS.SMOOTH, dy: -2.5 }));
    assert.deepEqual(f.calls, [['scrollWidth', 2], 'refresh']);
    assert.ok(Math.abs(f.view._scrollRemainder - 0.5) < 1e-9);
});

test('overlay handles direction reversal inside the smooth accumulator', () => {
    const f = fixture();
    f.view._refresh = () => f.calls.push('refresh');
    // +0.6, then -0.4 -> +0.2 total, then -1.5 -> -1 step with -0.3 remainder.
    f.captured(f.scrollEvent({ direction: SCROLL_DIRECTIONS.SMOOTH, dy: -0.6 }));
    f.captured(f.scrollEvent({ direction: SCROLL_DIRECTIONS.SMOOTH, dy: 0.4 }));
    assert.deepEqual(f.calls, []);
    assert.ok(Math.abs(f.view._scrollRemainder - 0.2) < 1e-9);
    f.captured(f.scrollEvent({ direction: SCROLL_DIRECTIONS.SMOOTH, dy: 1.5 }));
    assert.deepEqual(f.calls, [['scrollWidth', -1], 'refresh']);
    assert.ok(Math.abs(f.view._scrollRemainder + 0.3) < 1e-9);
});

test('overlay resets the smooth remainder when the selection changes through _refresh', () => {
    const f = fixture({ selectedId: 1 });
    f.view._refresh = Object.getPrototypeOf(f.view)._refresh;
    f.captured(f.scrollEvent({ direction: SCROLL_DIRECTIONS.SMOOTH, dy: -0.6 }));
    assert.deepEqual(f.calls, []);

    // The app reaches a selection change only through _refresh; the pending 0.6 must not carry over.
    f.view.editor.selectedId = 2;
    f.view._refresh();
    f.captured(f.scrollEvent({ direction: SCROLL_DIRECTIONS.SMOOTH, dy: -0.6 }));
    assert.deepEqual(f.calls, []);
    f.captured(f.scrollEvent({ direction: SCROLL_DIRECTIONS.SMOOTH, dy: -0.6 }));
    assert.deepEqual(f.calls, [['scrollWidth', 1]]);
});

test('overlay ignores horizontal and zero-delta smooth scroll', () => {
    const f = fixture();
    assert.equal(f.captured(f.scrollEvent({ direction: SCROLL_DIRECTIONS.LEFT })), f.Clutter.EVENT_PROPAGATE);
    assert.equal(f.captured(f.scrollEvent({ direction: SCROLL_DIRECTIONS.RIGHT })), f.Clutter.EVENT_PROPAGATE);
    assert.equal(
        f.captured(f.scrollEvent({ direction: SCROLL_DIRECTIONS.SMOOTH, dx: 1, dy: 0 })),
        f.Clutter.EVENT_PROPAGATE,
    );
    assert.deepEqual(f.calls, []);
});

test('overlay ignores pointer-emulated events by flag and gated scroll events', () => {
    const f = fixture();
    assert.equal(
        f.captured(
            f.scrollEvent({ direction: SCROLL_DIRECTIONS.UP, flags: f.Clutter.EventFlags.FLAG_POINTER_EMULATED }),
        ),
        f.Clutter.EVENT_PROPAGATE,
    );
    assert.equal(
        f.captured(f.scrollEvent({ direction: SCROLL_DIRECTIONS.UP, source: f.toolbarActor })),
        f.Clutter.EVENT_PROPAGATE,
    );

    f.view._busy = true;
    assert.equal(f.captured(f.scrollEvent({ direction: SCROLL_DIRECTIONS.UP })), f.Clutter.EVENT_PROPAGATE);
    f.view._busy = false;

    f.view._dragging = true;
    assert.equal(f.captured(f.scrollEvent({ direction: SCROLL_DIRECTIONS.UP })), f.Clutter.EVENT_PROPAGATE);
    f.view._dragging = false;

    f.view._textSession.current = {};
    assert.equal(f.captured(f.scrollEvent({ direction: SCROLL_DIRECTIONS.UP })), f.Clutter.EVENT_PROPAGATE);
    f.view._textSession.current = null;

    f.view.editor.selectedId = null;
    assert.equal(f.captured(f.scrollEvent({ direction: SCROLL_DIRECTIONS.UP })), f.Clutter.EVENT_PROPAGATE);

    assert.deepEqual(f.calls, []);
});
