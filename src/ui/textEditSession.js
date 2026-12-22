import { snapToGrid } from '../core/geometry.js';

/** Manages the lifecycle of a single inline text-editing actor over the overlay. */
export class TextEditSession {
    constructor({
        editor,
        parent,
        scale,
        onRefresh,
        clearCtrlSelect,
        createText,
        createContainer,
        side,
        escapeKey,
        onFinish,
    }) {
        this._editor = editor;
        this._parent = parent;
        this._scale = scale;
        this._onRefresh = onRefresh;
        this._clearCtrlSelect = clearCtrlSelect;
        this._createText = createText;
        this._createContainer = createContainer;
        this._side = side;
        this._escapeKey = escapeKey;
        this._onFinish = onFinish ?? ((commit) => this.finish(commit));
        this.current = null;
    }

    start(point, id = null) {
        this._clearCtrlSelect();
        const annotation = this._editor.annotations.find((a) => a.id === id);
        const style = annotation ?? this._editor.style;
        const position = annotation ? { x: annotation.x1, y: annotation.y1 } : point;
        const text = this._createText(
            {
                text: annotation?.text ?? '',
                editable: true,
                selectable: true,
                reactive: true,
                single_line_mode: false,
                activatable: false,
            },
            style,
        );
        const container = this._createContainer({
            style_class: 'mirx-text-editor',
            child: text,
            reactive: true,
        });
        const selection = this._editor.selection;
        this.current = { actor: container, text, point: position, id };
        this._parent.add_child(container);
        const node = container.get_theme_node();
        const side = typeof this._side === 'function' ? this._side() : this._side;
        const insetX = node.get_border_width(side.left) + node.get_padding(side.left);
        const insetY = node.get_border_width(side.top) + node.get_padding(side.top);
        // Same physical-grid snap as the committed text actor, so the text does not shift on commit.
        const scale = this._scale();
        container.set_position(snapToGrid(position.x, scale) - insetX, snapToGrid(position.y, scale) - insetY);
        container.set_clip(
            0,
            0,
            Math.max(1, selection.x + selection.width - position.x + insetX),
            Math.max(1, selection.y + selection.height - position.y + insetY),
        );
        // Clutter.Text ignores CSS colour, so copy it from the theme node.
        text.set_color(node.get_foreground_color());
        text.grab_key_focus();
        text.set_cursor_position(-1);
    }

    finish(commit) {
        const edit = this.current;
        if (!edit) return;
        if (commit) {
            const value = edit.text.get_text();
            if (edit.id === null) this._editor.addText(edit.point, value);
            else this._editor.updateText(edit.id, value);
        }
        this.current = null;
        edit.actor.destroy();
        this._parent.grab_key_focus();
    }

    handleKey(symbol, enter, shift) {
        if (symbol === this._escapeKey || (enter && !shift)) {
            this._onFinish(symbol !== this._escapeKey);
            this._onRefresh();
            return true;
        }
        // Native Clutter.Text handles input methods, selection, clipboard and Shift+Enter.
        return false;
    }
}
