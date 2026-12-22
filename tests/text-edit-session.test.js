import assert from 'node:assert/strict';
import test from 'node:test';
import { snapToGrid } from '../src/core/geometry.js';
import { TextEditSession } from '../src/ui/textEditSession.js';

const ESCAPE = 27;
const RETURN = 13;
const LETTER_A = 97;
const SIDE = { left: 0, top: 1 };

function createFixture({ annotations = [], style = { width: 3 }, scale = 4 / 3, selection = null } = {}) {
    const events = [];
    const editor = {
        annotations,
        style,
        selection: selection ?? { x: 0, y: 0, width: 200, height: 150 },
        addText(point, value) {
            events.push(['addText', point, value]);
        },
        updateText(id, value) {
            events.push(['updateText', id, value]);
        },
    };
    const parent = {
        children: [],
        add_child(child) {
            this.children.push(child);
            events.push(['parent.add_child', child]);
        },
        grab_key_focus() {
            events.push(['parent.grab_key_focus']);
        },
    };
    let createdText = null;
    let createdContainer = null;
    const session = new TextEditSession({
        editor,
        parent,
        scale: () => scale,
        onRefresh: () => events.push(['refresh']),
        clearCtrlSelect: () => events.push(['clearCtrlSelect']),
        createText(properties, textStyle) {
            events.push(['createText', properties, textStyle]);
            createdText = {
                ...properties,
                get_text() {
                    return this.text;
                },
                set_color(color) {
                    this.color = color;
                    events.push(['text.set_color', color]);
                },
                grab_key_focus() {
                    this.focused = true;
                    events.push(['text.grab_key_focus']);
                },
                set_cursor_position(pos) {
                    this.cursor = pos;
                    events.push(['text.set_cursor_position', pos]);
                },
            };
            return createdText;
        },
        createContainer(properties) {
            events.push(['createContainer', properties]);
            createdContainer = {
                ...properties,
                get_theme_node() {
                    return {
                        get_border_width: () => 1,
                        get_padding: () => 4,
                        get_foreground_color: () => '#fafafa',
                    };
                },
                set_position(x, y) {
                    this.position = [x, y];
                },
                set_clip(x, y, width, height) {
                    this.clip = [x, y, width, height];
                },
                destroy() {
                    this.destroyed = true;
                    events.push(['container.destroy']);
                },
            };
            return createdContainer;
        },
        side: SIDE,
        escapeKey: ESCAPE,
    });
    return {
        session,
        editor,
        parent,
        events,
        getText: () => createdText,
        getContainer: () => createdContainer,
    };
}

test('start new text clears ctrl-select, snaps container to physical grid, clips, colors, focuses', () => {
    const f = createFixture({ scale: 4 / 3, style: { width: 5 } });
    f.session.start({ x: 31, y: 41 });

    assert.equal(f.session.current.id, null);
    assert.deepEqual(f.session.current.point, { x: 31, y: 41 });
    assert.equal(f.events[0][0], 'clearCtrlSelect');
    assert.deepEqual(f.events[1][2], { width: 5 });
    assert.equal(f.events[1][1].text, '');

    const inset = 1 + 4;
    const container = f.getContainer();
    assert.ok(Math.abs(container.position[0] - (snapToGrid(31, 4 / 3) - inset)) < 1e-9);
    assert.ok(Math.abs(container.position[1] - (snapToGrid(41, 4 / 3) - inset)) < 1e-9);
    assert.deepEqual(container.clip, [0, 0, 200 - 31 + inset, 150 - 41 + inset]);

    const text = f.getText();
    assert.equal(text.color, '#fafafa');
    assert.equal(text.focused, true);
    assert.equal(text.cursor, -1);
    assert.equal(f.parent.children[0], container);
});

test('Enter without Shift commits new text, destroys actor, focuses parent, and refreshes', () => {
    const f = createFixture();
    f.session.start({ x: 10, y: 20 });
    f.getText().text = 'hello';
    const container = f.getContainer();

    const handled = f.session.handleKey(RETURN, true, false);
    assert.equal(handled, true);
    assert.equal(f.session.current, null);
    assert.equal(container.destroyed, true);
    assert.deepEqual(
        f.events.filter(([name]) =>
            ['addText', 'container.destroy', 'parent.grab_key_focus', 'refresh'].includes(name),
        ),
        [['addText', { x: 10, y: 20 }, 'hello'], ['container.destroy'], ['parent.grab_key_focus'], ['refresh']],
    );
});

test('Shift+Enter and regular keys propagate without finishing text edit', () => {
    const f = createFixture();
    f.session.start({ x: 10, y: 20 });

    assert.equal(f.session.handleKey(RETURN, true, true), false);
    assert.equal(f.session.handleKey(LETTER_A, false, false), false);
    assert.notEqual(f.session.current, null);
    assert.equal(
        f.events.some(([name]) => name === 'addText' || name === 'refresh'),
        false,
    );
});

test('Escape cancels editing without committing', () => {
    const f = createFixture();
    f.session.start({ x: 10, y: 20 });
    f.getText().text = 'discard me';
    const container = f.getContainer();

    const handled = f.session.handleKey(ESCAPE, false, false);
    assert.equal(handled, true);
    assert.equal(f.session.current, null);
    assert.equal(container.destroyed, true);
    assert.equal(
        f.events.some(([name]) => name === 'addText' || name === 'updateText'),
        false,
    );
    assert.equal(f.events.at(-1)[0], 'refresh');
});

test('editing an existing annotation by id uses its position, text, style, and calls updateText', () => {
    const existing = { id: 7, type: 'text', x1: 42, y1: 58, width: 6, text: 'old' };
    const f = createFixture({ annotations: [existing], scale: 1 });
    f.session.start(null, 7);

    assert.equal(f.session.current.id, 7);
    assert.deepEqual(f.session.current.point, { x: 42, y: 58 });
    assert.equal(f.getText().text, 'old');
    const createCall = f.events.find(([name]) => name === 'createText');
    assert.equal(createCall[2], existing);

    f.getText().text = 'updated';
    f.session.finish(true);
    assert.equal(f.session.current, null);
    assert.deepEqual(
        f.events.filter(([name]) => name === 'updateText'),
        [['updateText', 7, 'updated']],
    );
});

test('finish is a no-op when no text edit is active', () => {
    const f = createFixture();
    f.session.finish(true);
    f.session.finish(false);
    assert.deepEqual(f.events, []);
});
