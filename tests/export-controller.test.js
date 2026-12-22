import assert from 'node:assert/strict';
import test from 'node:test';
import { ExportController } from '../src/ui/exportController.js';

function actor(visible = true, opacity = 255) {
    return {
        visible,
        opacity,
        hide() {
            this.visible = false;
        },
        show() {
            this.visible = true;
        },
    };
}

function createFixture({ busy = false, timed = true } = {}) {
    let now = 1000;
    let complete = null;
    const calls = [];
    const chrome = [actor(true), actor(false), actor(true)];
    const tooltip = {
        actor: actor(true, 200),
        hideNow() {
            this.actor.hide();
            this.actor.opacity = 0;
            calls.push(['tooltip.hideNow']);
        },
    };
    const controller = new ExportController({
        isBusy: () => busy,
        perfLog: () => timed,
        monotonicTime() {
            calls.push(['clock']);
            return now;
        },
        finishText(commit) {
            calls.push(['finishText', commit]);
            now += 200;
        },
        refresh() {
            calls.push(['refresh']);
            now += 300;
        },
        onExport(action, callback) {
            calls.push(['onExport', action, typeof callback]);
            complete = callback;
        },
        prepareExport() {
            calls.push(['prepareExport']);
        },
        hiddenActors: () => [...chrome, null, tooltip.actor, undefined],
        getTooltip: () => tooltip,
    });
    return {
        controller,
        calls,
        chrome,
        tooltip,
        advance(delta) {
            now += delta;
        },
        complete() {
            complete?.();
        },
    };
}

test('run is a no-op when busy', () => {
    const f = createFixture({ busy: true });
    f.controller.run('copy');
    assert.deepEqual(f.calls, []);
});

test('run commits text, refreshes, forwards action and logs export timing when perfLog is enabled', () => {
    const f = createFixture({ timed: true });
    const logs = [];
    const originalDebug = console.debug;
    console.debug = (line) => logs.push(line);
    try {
        f.controller.run('save');
        f.advance(2000);
        f.complete();
    } finally {
        console.debug = originalDebug;
    }
    assert.deepEqual(f.calls, [
        ['clock'],
        ['finishText', true],
        ['refresh'],
        ['onExport', 'save', 'function'],
        ['clock'],
    ]);
    assert.deepEqual(logs, ['mirx-perf export ms=2.5']);
});

test('run uses explicit start timestamp and passes undefined callback when timing is disabled', () => {
    const timed = createFixture({ timed: false });
    const logs = [];
    const originalDebug = console.debug;
    console.debug = (line) => logs.push(line);
    try {
        timed.controller.run('copy', 500);
        timed.complete();
    } finally {
        console.debug = originalDebug;
    }
    assert.equal(timed.calls[0][0], 'finishText');
    assert.deepEqual(logs, ['mirx-perf export ms=1']);

    const untimed = createFixture({ timed: false });
    untimed.controller.run('copy');
    assert.deepEqual(untimed.calls, [['finishText', true], ['refresh'], ['onExport', 'copy', 'undefined']]);
});

test('withContent calls prepareExport, hides all UI actors and tooltip, and restores exact state on return', () => {
    const f = createFixture();
    const before = f.chrome.map((a) => a.visible);
    const result = f.controller.withContent(() => {
        assert.ok(f.chrome.every((a) => !a.visible));
        assert.equal(f.tooltip.actor.visible, false);
        f.calls.push(['callback']);
        return 'ok';
    });
    assert.equal(result, 'ok');
    assert.deepEqual(f.calls, [['prepareExport'], ['tooltip.hideNow'], ['callback']]);
    assert.deepEqual(
        f.chrome.map((a) => a.visible),
        before,
    );
    assert.equal(f.tooltip.actor.visible, true);
    assert.equal(f.tooltip.actor.opacity, 200);
});

test('withContent restores visibility and tooltip opacity even when callback throws', () => {
    const f = createFixture();
    f.tooltip.actor.visible = false;
    f.tooltip.actor.opacity = 123;
    const before = f.chrome.map((a) => a.visible);
    assert.throws(
        () =>
            f.controller.withContent(() => {
                assert.ok(f.chrome.every((a) => !a.visible));
                assert.equal(f.tooltip.actor.visible, false);
                throw new Error('boom');
            }),
        /boom/,
    );
    assert.deepEqual(
        f.chrome.map((a) => a.visible),
        before,
    );
    assert.equal(f.tooltip.actor.visible, false);
    assert.equal(f.tooltip.actor.opacity, 123);
});
