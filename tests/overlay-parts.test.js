// Minimal stubs required to instantiate the real `Overlay` in a Node `vm`:
// - St.Widget / St.Label (actor tree, `connect`, `grab_key_focus`, `destroy`, `clutter_text.set_line_wrap`)
// - Clutter.Actor (content/size holder for the capture actor)
// - Main (only `popModal` is exercised here; `layoutManager` / `pushModal` aren't needed unless `open()` is called)
// - global (`get_pointer`, `stage` with `width`/`height`/`connect`/`disconnect`, `focus_manager.remove_group`)
// All six child collaborators (`annotations`, `decorations`, `guides`, `tooltip`, `toolbar`, `magnifier`)
// are injected via `parts`, so none of their modules need to be stubbed or loaded.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import { ExportController } from '../src/ui/exportController.js';
import { isCtrlKey, resolveKey } from '../src/ui/keyboardShortcuts.js';
import { TextEditSession } from '../src/ui/textEditSession.js';
import { SelectionFrame } from '../src/ui/selectionFrame.js';

const source = `${readFileSync(new URL('../src/ui/overlay.js', import.meta.url), 'utf8')
    .replace(/^import [^;]*;\n/gm, '')
    .replace('export class Overlay', 'class Overlay')}\nthis.Overlay = Overlay;`;

function createActor(props = {}) {
    const handlers = new Map();
    return {
        ...props,
        children: [],
        destroyed: 0,
        focusGrabbed: 0,
        add_child(child) {
            this.children.push(child);
        },
        connect(signal, handler) {
            handlers.set(signal, handler);
            return handlers.size;
        },
        emit(signal, ...args) {
            return handlers.get(signal)?.(this, ...args);
        },
        grab_key_focus() {
            this.focusGrabbed += 1;
        },
        destroy() {
            this.destroyed += 1;
        },
    };
}

function createFixture() {
    const events = [];
    const stageHandlers = new Map();
    let nextStageId = 1;
    const stage = {
        width: 1920,
        height: 1080,
        connect(signal, handler) {
            const id = nextStageId++;
            stageHandlers.set(id, { signal, handler });
            return id;
        },
        disconnect(id) {
            events.push(['stage.disconnect', id]);
            stageHandlers.delete(id);
        },
    };
    const global = {
        get_pointer: () => [100, 200],
        stage,
        focus_manager: {
            remove_group(actor) {
                events.push(['focus_manager.remove_group', actor]);
            },
        },
    };
    const Main = {
        popModal(grab) {
            events.push(['Main.popModal', grab]);
        },
    };
    const St = {
        Widget: class {
            constructor(props) {
                Object.assign(this, createActor(props));
            }
        },
        Label: class {
            constructor(props) {
                Object.assign(
                    this,
                    createActor({
                        ...props,
                        clutter_text: { set_line_wrap() {} },
                    }),
                );
            }
        },
    };
    const Clutter = {
        Actor: class {
            constructor(props) {
                Object.assign(this, props);
            }
        },
    };

    const Overlay = vm.runInNewContext(source, {
        SelectionFrame,
        St,
        Clutter,
        Main,
        global,
        ExportController,
        TextEditSession,
        isCtrlKey,
        resolveKey,
    });

    const partCalls = [];
    const toolbarSignals = new Map();
    let tooltipDestroyed = 0;
    let toolbarDestroyed = 0;
    let tooltipInstance = null;
    let toolbarInstance = null;

    const parts = {
        annotations(options) {
            partCalls.push(['annotations', options]);
            return { actor: createActor({ name: 'annotations' }) };
        },
        decorations(options) {
            partCalls.push(['decorations', options]);
            return { actor: createActor({ name: 'decorations' }) };
        },
        guides(snapshot) {
            partCalls.push(['guides', snapshot]);
            return { actor: createActor({ name: 'guides' }) };
        },
        tooltip(options) {
            partCalls.push(['tooltip', options]);
            tooltipInstance = {
                actor: createActor({ name: 'tooltip' }),
                destroy() {
                    tooltipDestroyed += 1;
                    events.push(['tooltip.destroy']);
                },
            };
            return tooltipInstance;
        },
        toolbar(options) {
            partCalls.push(['toolbar', options]);
            toolbarInstance = {
                actor: createActor({ name: 'toolbar' }),
                connect(signal, handler) {
                    toolbarSignals.set(signal, handler);
                    return toolbarSignals.size;
                },
                emit(signal, ...args) {
                    return toolbarSignals.get(signal)?.(this, ...args);
                },
                hide() {},
                destroy() {
                    toolbarDestroyed += 1;
                    events.push(['toolbar.destroy']);
                },
            };
            return toolbarInstance;
        },
        magnifier(snapshot, width, height) {
            partCalls.push(['magnifier', snapshot, width, height]);
            return { actor: createActor({ name: 'magnifier' }) };
        },
    };

    const editor = {
        monitor: { x: 0, y: 0, width: 1920, height: 1080 },
        setTool(tool) {
            events.push(['editor.setTool', tool]);
        },
        setStyle(style) {
            events.push(['editor.setStyle', style]);
        },
        undo() {
            events.push(['editor.undo']);
        },
        redo() {
            events.push(['editor.redo']);
        },
    };
    const snapshot = { content: { tag: 'capture-content' }, monitors: [editor.monitor] };
    const iconDir = '/fake/icons';
    const overlay = new Overlay({
        snapshot,
        editor,
        onCancel: () => events.push(['onCancel']),
        onExport: () => events.push(['onExport']),
        enterAction: () => 'copy',
        iconDir,
        toolbarAppearance: {},
        parts,
    });
    overlay._refresh = () => events.push(['refresh']);

    return {
        overlay,
        snapshot,
        editor,
        iconDir,
        events,
        stageHandlers,
        partCalls,
        toolbarSignals,
        getTooltip: () => tooltipInstance,
        getToolbar: () => toolbarInstance,
        counts: () => ({ tooltipDestroyed, toolbarDestroyed }),
    };
}

test('Overlay invokes all six part factories with expected arguments', () => {
    const fx = createFixture();
    const names = fx.partCalls.map(([name]) => name);
    assert.deepEqual(names, ['annotations', 'annotations', 'decorations', 'guides', 'tooltip', 'toolbar', 'magnifier']);

    const [, firstAnnotations] = fx.partCalls[0];
    const [, secondAnnotations] = fx.partCalls[1];
    assert.equal(firstAnnotations.snapshot, fx.snapshot);
    assert.equal(firstAnnotations.width, 1920);
    assert.equal(firstAnnotations.height, 1080);
    assert.equal(secondAnnotations.snapshot, fx.snapshot);
    assert.equal(secondAnnotations.width, 1920);
    assert.equal(secondAnnotations.height, 1080);

    const [, decorationOpts] = fx.partCalls[2];
    assert.equal(decorationOpts.width, 1920);
    assert.equal(decorationOpts.height, 1080);
    assert.equal(typeof decorationOpts.createActor, 'function');
    assert.equal(typeof decorationOpts.createLabel, 'function');

    assert.equal(fx.partCalls[3][1], fx.snapshot);
    assert.equal(fx.partCalls[4][1].monitor(), fx.editor.monitor);

    const [, toolbarOpts] = fx.partCalls[5];
    assert.equal(toolbarOpts.iconDir, fx.iconDir);
    assert.equal(toolbarOpts.tooltip, fx.getTooltip());
    assert.equal(toolbarOpts.capture, fx.overlay._capture);

    assert.equal(fx.partCalls[6][1], fx.snapshot);
    assert.equal(fx.partCalls[6][2], 1920);
    assert.equal(fx.partCalls[6][3], 1080);
});

test('Overlay connects all toolbar signals and dispatches editor and cancel actions', () => {
    const fx = createFixture();
    assert.deepEqual([...fx.toolbarSignals.keys()].sort(), [
        'close',
        'copy',
        'gradient-changed',
        'ink-changed',
        'redo',
        'save',
        'size-changed',
        'tool-changed',
        'undo',
    ]);

    const toolbar = fx.getToolbar();
    toolbar.emit('tool-changed', 'arrow');
    toolbar.emit('undo');
    toolbar.emit('close');

    assert.deepEqual(fx.events, [['editor.setTool', 'arrow'], ['refresh'], ['editor.undo'], ['refresh'], ['onCancel']]);
    assert.equal(fx.overlay.actor.focusGrabbed, 2);
});

test('Overlay.destroy cleans up signals, modal, actors, sibling order and is idempotent', () => {
    const fx = createFixture();
    const { overlay, events, stageHandlers } = fx;
    const focusChangedId = overlay._focusChangedId;
    assert.ok(focusChangedId > 0);
    assert.equal(stageHandlers.size, 1);

    const grab = { tag: 'modal-grab' };
    const siblingOrder = [];
    const parent = {
        set_child_above_sibling(child, sibling) {
            siblingOrder.push([child, sibling]);
        },
    };
    const previousSibling = { get_parent: () => parent };
    const group = { get_parent: () => parent };
    overlay._grab = grab;
    overlay._focusGroup = true;
    overlay._group = group;
    overlay._previousSibling = previousSibling;

    overlay.destroy();
    assert.equal(stageHandlers.size, 0);
    assert.equal(overlay._focusChangedId, 0);
    assert.equal(overlay._focusGroup, false);
    assert.equal(overlay._grab, null);
    assert.equal(overlay.actor.destroyed, 1);
    assert.deepEqual(fx.counts(), { tooltipDestroyed: 1, toolbarDestroyed: 1 });
    assert.deepEqual(siblingOrder, [[group, previousSibling]]);
    assert.equal(overlay.snapshot, null);
    assert.equal(overlay.editor, null);
    assert.deepEqual(events, [
        ['stage.disconnect', focusChangedId],
        ['focus_manager.remove_group', overlay.actor],
        ['Main.popModal', grab],
        ['tooltip.destroy'],
        ['toolbar.destroy'],
    ]);

    overlay.destroy();
    assert.equal(overlay.actor.destroyed, 1);
    assert.deepEqual(fx.counts(), { tooltipDestroyed: 1, toolbarDestroyed: 1 });
    assert.equal(events.length, 5);
});
