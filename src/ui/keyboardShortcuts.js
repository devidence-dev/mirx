import { toolForKey } from './toolbarModel.js';

// X11 keysym values matching Clutter.KEY_*.
export const KEYS = {
    KEY_Return: 0xff0d,
    KEY_KP_Enter: 0xff8d,
    KEY_Escape: 0xff1b,
    KEY_Delete: 0xffff,
    KEY_Left: 0xff51,
    KEY_Up: 0xff52,
    KEY_Right: 0xff53,
    KEY_Down: 0xff54,
    KEY_Control_L: 0xffe3,
    KEY_Control_R: 0xffe4,
    KEY_a: 0x61,
    KEY_A: 0x41,
    KEY_c: 0x63,
    KEY_C: 0x43,
    KEY_s: 0x73,
    KEY_S: 0x53,
    KEY_z: 0x7a,
    KEY_Z: 0x5a,
};

export function isCtrlKey(symbol, keys = KEYS) {
    return symbol === keys.KEY_Control_L || symbol === keys.KEY_Control_R;
}

export function arrowDelta(symbol, keys = KEYS) {
    switch (symbol) {
        case keys.KEY_Left:
            return [-1, 0];
        case keys.KEY_Right:
            return [1, 0];
        case keys.KEY_Up:
            return [0, -1];
        case keys.KEY_Down:
            return [0, 1];
        default:
            return undefined;
    }
}

function resolveCtrlShortcut(symbol, shift, keys) {
    switch (symbol) {
        case keys.KEY_c:
        case keys.KEY_C:
            return { type: 'export', action: 'copy' };
        case keys.KEY_s:
        case keys.KEY_S:
            return { type: 'export', action: 'save' };
        case keys.KEY_a:
        case keys.KEY_A:
            return { type: 'selectMonitor' };
        case keys.KEY_z:
        case keys.KEY_Z:
            return { type: shift ? 'redo' : 'undo' };
        default:
            return null;
    }
}

function resolveChar(symbol, char) {
    if (char !== undefined) return char;
    return typeof symbol === 'number' && symbol > 0 && symbol < 256 ? String.fromCodePoint(symbol) : '';
}

function resolveToolShortcut(symbol, { ctrl, alt, char }, state) {
    if (ctrl || alt || !state.hasSelection || state.textEdit || state.dragging || state.busy) return null;
    const tool = toolForKey(resolveChar(symbol, char));
    return tool === undefined ? null : { type: 'tool', tool: tool.id };
}

function resolveBlockingState(symbol, state, keys) {
    if (state.busy) return symbol === keys.KEY_Escape ? { type: 'cancel' } : { type: 'block' };
    if (state.dragging && symbol !== keys.KEY_Escape) return { type: 'block' };
    if (state.textEdit) return { type: 'textKey' };
    return null;
}

/**
 * Resolve a key press event into a plain action descriptor, or null when the
 * key is not an editor shortcut (so the caller can fall back to focus navigation).
 */
export function resolveKey(
    { symbol, ctrl = false, alt = false, shift = false, enter, char } = {},
    state = {},
    keys = KEYS,
) {
    const blocked = resolveBlockingState(symbol, state, keys);
    if (blocked) return blocked;
    if (isCtrlKey(symbol, keys)) return { type: 'ctrlSelect', on: true };
    if (symbol === keys.KEY_Escape) return { type: 'escape' };

    if (ctrl) {
        const ctrlAction = resolveCtrlShortcut(symbol, shift, keys);
        if (ctrlAction) return ctrlAction;
    }
    if (symbol === keys.KEY_Delete) return { type: 'delete' };
    const isEnter = enter ?? (symbol === keys.KEY_Return || symbol === keys.KEY_KP_Enter);
    if (isEnter) return { type: 'export', action: state.enterAction };
    const delta = arrowDelta(symbol, keys);
    if (delta) return { type: 'nudge', delta, resize: Boolean(shift) };

    return resolveToolShortcut(symbol, { ctrl, alt, char }, state);
}
