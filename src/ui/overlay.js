import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';
import St from 'gi://St';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import { rectAt, handles, physicalRect } from '../core/geometry.js';
import { textFont } from '../rendering/annotations.js';
import { AlignmentGuides } from './alignmentGuides.js';
import { AnnotationActors } from './annotationActors.js';
import { cursorFor } from './cursorModel.js';
import { decorationRect, DecorationActors } from './decorations.js';
import { ExportController } from './exportController.js';
import { isCtrlKey, resolveKey } from './keyboardShortcuts.js';
import { Magnifier } from './magnifier.js';
import { GlassToolbar } from './glassToolbar.js';
import { TextEditSession } from './textEditSession.js';
import { toolbarState } from './toolbarModel.js';
import { Tooltip } from './tooltip.js';

function cursorType(name) {
    const cursors = Clutter.CursorType;
    return {
        pointer: cursors.POINTER,
        move: cursors.MOVE,
        crosshair: cursors.CROSSHAIR,
        text: cursors.TEXT,
        default: cursors.DEFAULT,
        'ns-resize': cursors.NS_RESIZE ?? cursors.N_RESIZE,
        'ew-resize': cursors.EW_RESIZE ?? cursors.E_RESIZE,
        'nwse-resize': cursors.NWSE_RESIZE ?? cursors.NW_RESIZE,
        'nesw-resize': cursors.NESW_RESIZE ?? cursors.NE_RESIZE,
    }[name];
}

/** Translates Shell events into editor actions, and presents the frozen session. */
export class Overlay {
    constructor({
        snapshot,
        editor,
        onCancel,
        onExport,
        enterAction,
        iconDir,
        toolbarAppearance,
        perfLog = () => false,
        parts = {},
    }) {
        const {
            annotations = (options) => new AnnotationActors(options),
            decorations = (options) => new DecorationActors(options),
            guides = (snap) => new AlignmentGuides(snap),
            tooltip = (options) => new Tooltip(options),
            toolbar = (options) => new GlassToolbar(options),
            magnifier = (snap, w, h) => new Magnifier(snap, w, h),
        } = parts;
        Object.assign(this, { snapshot, editor, onCancel, onExport, enterAction, toolbarAppearance, perfLog });
        this._busy = false;
        this._dragging = false;
        this._selectionDrag = false;
        this._textSessionInstance = null;
        this._pendingTextEdit = null;
        this._exportControllerInstance = null;
        this._grab = null;
        this._lastClick = null;
        this._control = null;
        const [x, y] = global.get_pointer();
        this._point = { x, y };
        const width = global.stage.width,
            height = global.stage.height;
        this.actor = new St.Widget({ name: 'mirx-overlay', reactive: true, can_focus: true, width, height });
        this._capture = new Clutter.Actor({ content: snapshot.content, width, height });
        this.actor.add_child(this._capture);
        this._shades = [0, 1, 2, 3].map(() => new St.Widget({ style_class: 'mirx-shade' }));
        this._shades.forEach((shade) => {
            this.actor.add_child(shade);
        });
        this._annotations = annotations({ snapshot, width, height });
        this.actor.add_child(this._annotations.actor);
        this._draft = annotations({ snapshot, width, height });
        this.actor.add_child(this._draft.actor);
        this._annotationDecorations = decorations({
            width,
            height,
            createActor: (options) => new St.Widget(options),
            createLabel: (options) => new St.Label(options),
        });
        this.actor.add_child(this._annotationDecorations.actor);
        this._guides = guides(snapshot);
        this.actor.add_child(this._guides.actor);
        // St draws box-shadow as a filled copy of the box, which would darken the whole selection,
        // so the dark outer ring is its own 1 px bordered widget just outside the blue frame.
        this._frameRing = new St.Widget({ style_class: 'mirx-frame-ring', visible: false });
        this.actor.add_child(this._frameRing);
        this._frame = new St.Widget({ style_class: 'mirx-frame', visible: false });
        this.actor.add_child(this._frame);
        this._handles = [0, 1, 2, 3, 4, 5, 6, 7].map(
            () => new St.Widget({ style_class: 'mirx-handle', width: 10, height: 10, visible: false }),
        );
        this._handles.forEach((handle) => {
            this.actor.add_child(handle);
        });

        this._dimensions = new St.Label({ style_class: 'mirx-dimensions', visible: false });
        this.actor.add_child(this._dimensions);
        this._hint = new St.Label({
            text: 'Drag an area · Click: window or monitor · Ctrl+A: monitor · Esc: cancel',
            style_class: 'mirx-hint',
        });
        this.actor.add_child(this._hint);
        this._error = new St.Label({ style_class: 'mirx-error', visible: false });
        this._error.clutter_text.set_line_wrap(true);
        this.actor.add_child(this._error);
        const change = (callback) => {
            if (this._busy) return;
            this._finishText(true);
            callback();
            this.actor.grab_key_focus();
            this._refresh();
        };
        this._tooltip = tooltip({ monitor: () => this.editor.monitor });
        this._toolbar = toolbar({ iconDir, tooltip: this._tooltip, capture: this._capture });
        this._toolbar.connect('tool-changed', (_toolbar, tool) => change(() => editor.setTool(tool)));
        this._toolbar.connect('ink-changed', (_toolbar, color) => change(() => editor.setStyle({ color })));
        this._toolbar.connect('size-changed', (_toolbar, width) => change(() => editor.setStyle({ width })));
        this._toolbar.connect('gradient-changed', (_toolbar, gradient) => change(() => editor.setStyle({ gradient })));
        this._toolbar.connect('undo', () => change(() => editor.undo()));
        this._toolbar.connect('redo', () => change(() => editor.redo()));
        this._toolbar.connect('copy', () => this._export('copy'));
        this._toolbar.connect('save', () => this._export('save'));
        this._toolbar.connect('close', onCancel);
        this._toolbar.hide();
        this.actor.add_child(this._toolbar);
        this.actor.add_child(this._tooltip.actor);
        this._magnifier = magnifier(snapshot, width, height);
        this.actor.add_child(this._magnifier.actor);
        this._bindEvents();
    }

    _bindEvents() {
        this.actor.connect('button-press-event', (_actor, event) => this._press(event));
        this.actor.connect('button-release-event', (_actor, event) => this._release(event));
        this.actor.connect('motion-event', (_actor, event) => this._motion(event));
        // Clutter emits key-focus-out before replacing the stage's key focus.
        this._focusChangedId = global.stage.connect('notify::key-focus', () => {
            const focus = global.stage.key_focus;
            if (!focus || !this.actor.contains(focus)) this._clearCtrlSelect();
        });
        this.actor.connect('notify::visible', () => {
            if (!this.actor.visible) this._clearCtrlSelect();
        });
        this.actor.connect('captured-event', (_actor, event) => {
            const type = event.type();
            if (type === Clutter.EventType.KEY_PRESS) return this._key(event);
            if (type === Clutter.EventType.KEY_RELEASE) return this._keyRelease(event);
            if (this._dragging && type === Clutter.EventType.MOTION) return this._motion(event);
            if (this._dragging && type === Clutter.EventType.BUTTON_RELEASE) return this._release(event);
            return Clutter.EVENT_PROPAGATE;
        });
    }

    open() {
        const group = Main.layoutManager.screenshotUIGroup;
        this._group = group;
        this._previousSibling = group.get_previous_sibling();
        group.get_parent().set_child_above_sibling(group, null);
        group.add_child(this.actor);
        Main.layoutManager.emit('system-modal-opened');
        this._grab = Main.pushModal(this.actor, { actionMode: Shell.ActionMode.SYSTEM_MODAL });
        if (this._grab.is_revoked()) throw new Error('Could not get control of the keyboard and mouse');
        global.focus_manager.add_group(this.actor);
        this._focusGroup = true;
        this.editor.pointerMove(this._point);
        this._refresh();
    }

    _pointOf(event) {
        const [x, y] = event.get_coords();
        // The magnifier needs the fractional position to address physical pixels on HiDPI.
        this._pointer = { x, y };
        return { x: Math.floor(x), y: Math.floor(y) };
    }

    _options(event) {
        return { shift: Boolean(event.get_state() & Clutter.ModifierType.SHIFT_MASK) };
    }

    _isControl(event) {
        const source = global.stage.get_event_actor(event);
        return this._toolbar.contains(source) || this._textEdit?.actor.contains(source);
    }

    _controlAt(source) {
        if (this._textEdit?.actor.contains(source)) return 'text';
        if (!this._toolbar.contains(source)) return null;
        for (let actor = source; actor && actor !== this._toolbar; actor = actor.get_parent()) {
            if (actor instanceof St.Button && actor.reactive && !actor.has_style_pseudo_class('insensitive'))
                return 'button';
        }
        return 'toolbar';
    }

    _press(event) {
        if (this._isControl(event)) return Clutter.EVENT_PROPAGATE;
        if (this._busy) return Clutter.EVENT_STOP;
        if (event.get_button() !== Clutter.BUTTON_PRIMARY) return Clutter.EVENT_PROPAGATE;
        this._finishText(true);
        this.actor.grab_key_focus();
        this._point = this._pointOf(event);
        const time = event.get_time();
        const previous = this._lastClick;
        const doubleClick =
            previous &&
            time >= previous.time &&
            time - previous.time < 400 &&
            Math.hypot(previous.x - this._point.x, previous.y - this._point.y) < 5;
        this._lastClick = { ...this._point, time };
        const result = this.editor.pointerDown(this._point, {
            ...this._options(event),
            clickCount: doubleClick ? 2 : 1,
        });
        this._selectionDrag = ['select', 'selection-resize'].includes(this.editor.interaction);
        this._dragging = Boolean(this.editor.interaction);
        if (result?.newText) this._startText(result.newText);
        else if (result?.editText !== undefined) this._startText(null, result.editText);
        this._refresh();
        return Clutter.EVENT_STOP;
    }

    _release(event) {
        if (!this._dragging || event.get_button() !== Clutter.BUTTON_PRIMARY) return Clutter.EVENT_PROPAGATE;
        this._point = this._pointOf(event);
        this._control = this._controlAt(global.stage.get_event_actor(event));
        this.editor.pointerUp(this._point, this._options(event));
        this._dragging = this._selectionDrag = false;
        this._refresh();
        return Clutter.EVENT_STOP;
    }

    _motion(event) {
        if (this._busy) return Clutter.EVENT_STOP;
        const timed = this.perfLog();
        const start = timed ? GLib.get_monotonic_time() : 0;
        this._point = this._pointOf(event);
        this._control = this._controlAt(global.stage.get_event_actor(event));
        if (!this._isControl(event) || this._dragging) this.editor.pointerMove(this._point, this._options(event));
        this._refresh();
        if (timed) console.debug(`mirx-perf motion ms=${(GLib.get_monotonic_time() - start) / 1000}`);
        return this._dragging ? Clutter.EVENT_STOP : Clutter.EVENT_PROPAGATE;
    }

    _key(event) {
        this._tooltip.hideNow();
        if (this._busy) {
            const action = resolveKey({ symbol: event.get_key_symbol() }, { busy: true }, Clutter);
            if (action?.type === 'cancel') this.onCancel();
            return Clutter.EVENT_STOP;
        }
        const start = this.perfLog?.() ? GLib.get_monotonic_time() : null;
        const symbol = event.get_key_symbol();
        const modState = event.get_state();
        const shift = this._options(event).shift;
        const enter = [Clutter.KEY_Return, Clutter.KEY_KP_Enter].includes(symbol);
        const action = resolveKey(
            {
                symbol,
                ctrl: Boolean(modState & Clutter.ModifierType.CONTROL_MASK),
                alt: Boolean(
                    modState &
                        (Clutter.ModifierType.MOD1_MASK |
                            Clutter.ModifierType.SUPER_MASK |
                            Clutter.ModifierType.META_MASK),
                ),
                shift,
                enter,
                char: String.fromCodePoint(Clutter.keysym_to_unicode(symbol)),
            },
            {
                busy: this._busy,
                dragging: this._dragging,
                textEdit: Boolean(this._textEdit),
                hasSelection: Boolean(this.editor.selection),
                enterAction: enter && !this._textEdit ? this.enterAction() : undefined,
            },
            Clutter,
        );
        if (!action) {
            if (global.focus_manager.navigate_from_event(event)) return Clutter.EVENT_STOP;
            return Clutter.EVENT_PROPAGATE;
        }
        return this._applyKeyAction(action, { symbol, enter, shift, start });
    }

    _applyKeyAction(action, { symbol, enter, shift, start }) {
        if (action.type === 'block') return Clutter.EVENT_STOP;
        if (action.type === 'textKey') return this._textKey(symbol, enter, shift);
        if (action.type === 'cancel') {
            this.onCancel();
            return Clutter.EVENT_STOP;
        }
        if (action.type === 'escape' && this.editor.escape() === 'close') {
            this.onCancel();
            return Clutter.EVENT_STOP;
        }
        this._dispatchKeyAction(action, start);
        // An export shortcut may close the overlay before it returns.
        if (!this._destroyed) this._refresh();
        return Clutter.EVENT_STOP;
    }

    _dispatchKeyAction(action, start) {
        switch (action.type) {
            case 'ctrlSelect':
                this.editor.setCtrlSelect(action.on);
                return;
            case 'export':
                this._export(action.action, start);
                return;
            case 'selectMonitor':
                this.editor.selectMonitor(this._point);
                return;
            case 'undo':
                this.editor.undo();
                return;
            case 'redo':
                this.editor.redo();
                return;
            case 'delete':
                this.editor.deleteSelected();
                return;
            case 'nudge':
                this.editor.nudge(...action.delta, action.resize);
                return;
            case 'tool':
                this.editor.setTool(action.tool);
                this.actor.grab_key_focus();
                return;
            default:
                return;
        }
    }

    _keyRelease(event) {
        if (!isCtrlKey(event.get_key_symbol(), Clutter)) return Clutter.EVENT_PROPAGATE;
        this.editor.setCtrlSelect(false);
        if (!this._destroyed) this._refresh();
        return Clutter.EVENT_PROPAGATE;
    }

    _clearCtrlSelect() {
        if (this._destroyed || !this.editor?.ctrlSelect) return;
        this.editor.setCtrlSelect(false);
        this._refresh();
    }

    get _textEdit() {
        return this._textSessionInstance?.current ?? this._pendingTextEdit ?? null;
    }

    set _textEdit(value) {
        if (this._textSessionInstance) this._textSessionInstance.current = value;
        else this._pendingTextEdit = value;
    }

    _textSession() {
        if (!this._textSessionInstance) {
            this._textSessionInstance = new TextEditSession({
                editor: this.editor,
                parent: this.actor,
                scale: () => this.editor.monitor?.scale ?? 1,
                onRefresh: () => this._refresh(),
                clearCtrlSelect: () => this.editor.setCtrlSelect(false),
                createText: (properties, style) => {
                    const text = new Clutter.Text(properties);
                    text.set_font_description(textFont(style.width));
                    return text;
                },
                createContainer: (properties) => new St.Bin(properties),
                side: () => ({ left: St.Side.LEFT, top: St.Side.TOP }),
                escapeKey: Clutter.KEY_Escape,
                onFinish: (commit) => this._finishText(commit),
            });
            this._textSessionInstance.current = this._pendingTextEdit ?? null;
            this._pendingTextEdit = null;
        }
        return this._textSessionInstance;
    }

    _exportController() {
        if (!this._exportControllerInstance) {
            this._exportControllerInstance = new ExportController({
                isBusy: () => this._busy,
                perfLog: () => this.perfLog?.(),
                monotonicTime: () => GLib.get_monotonic_time(),
                finishText: (commit) => this._finishText(commit),
                refresh: () => this._refresh(),
                onExport: (action, done) => this.onExport(action, done),
                prepareExport: () => this._annotations.prepareExport(),
                hiddenActors: () => [
                    ...this._shades,
                    this._annotationDecorations.actor,
                    this._draft.actor,
                    this._guides.actor,
                    this._frameRing,
                    this._frame,
                    ...this._handles,
                    this._dimensions,
                    this._hint,
                    this._error,
                    this._toolbar,
                    this._tooltip.actor,
                    this._magnifier.actor,
                    this._textEdit?.actor,
                ],
                getTooltip: () => this._tooltip,
                log: (line) => console.debug(line),
            });
        }
        return this._exportControllerInstance;
    }

    _textKey(symbol, enter, shift) {
        return this._textSession().handleKey(symbol, enter, shift) ? Clutter.EVENT_STOP : Clutter.EVENT_PROPAGATE;
    }

    _startText(point, id = null) {
        this._textSession().start(point, id);
    }

    _finishText(commit) {
        this._textSession().finish(commit);
    }

    _export(action, start) {
        this._exportController().run(action, start);
    }

    _updateDecorations() {
        let rect = decorationRect(this.editor);
        if (rect && this.editor.monitor) {
            // Snap to the physical pixel grid so outline edges match the export crop and never sit mid-pixel.
            const scale = this.editor.monitor.scale ?? 1;
            const p = physicalRect(rect, scale);
            rect = { x: p.x / scale, y: p.y / scale, width: p.width / scale, height: p.height / scale };
        }
        const W = this.actor.width,
            H = this.actor.height;
        if (rect) {
            const { x, y, width, height } = rect;
            const bands = [
                [0, 0, W, y],
                [0, y + height, W, H - y - height],
                [0, y, x, height],
                [x + width, y, W - x - width, height],
            ];
            this._shades.forEach((shade, i) => {
                const [sx, sy, sw, sh] = bands[i];
                shade.set_position(sx, sy);
                shade.set_size(Math.max(0, sw), Math.max(0, sh));
                shade.show();
            });
            this._frame.set_position(x, y);
            this._frame.set_size(width, height);
            this._frame.show();
            this._frameRing.set_position(x - 1, y - 1);
            this._frameRing.set_size(width + 2, height + 2);
            this._frameRing.show();
        } else {
            this._shades[0].set_position(0, 0);
            this._shades[0].set_size(W, H);
            this._shades[0].show();
            this._shades.slice(1).forEach((shade) => {
                shade.hide();
            });
            this._frame.hide();
            this._frameRing.hide();
        }
        const selection = this.editor.selection;
        if (selection) {
            handles(selection).forEach(({ x, y }, i) => {
                this._handles[i].set_position(x - 5, y - 5);
                this._handles[i].show();
            });
        } else {
            this._handles.forEach((handle) => {
                handle.hide();
            });
        }
    }

    _refreshToolbar(selection, monitor) {
        const { editor, _toolbar: toolbar } = this;
        const primaryAction = this.enterAction();
        const appearance = this.toolbarAppearance?.();
        toolbar.sync(toolbarState(editor, appearance, primaryAction));
        const placement = JSON.stringify([
            selection,
            monitor,
            primaryAction,
            appearance?.perpendicular,
            appearance?.scale,
        ]);
        if (placement !== this._placedFor) {
            toolbar.placeFor(selection, monitor);
            this._placedFor = placement;
        }
    }

    _refresh() {
        const { selection, monitor } = this.editor;
        if (selection) {
            this._refreshToolbar(selection, monitor);
            const physical = physicalRect(selection, monitor.scale);
            this._dimensions.text = `${physical.width} × ${physical.height}`;
            this._dimensions.show();
            const [, w] = this._dimensions.get_preferred_width(-1);
            const [, h] = this._dimensions.get_preferred_height(w);
            this._dimensions.set_position(
                Math.max(monitor.x, Math.min(selection.x, monitor.x + monitor.width - w)),
                Math.max(monitor.y, selection.y - h - 4),
            );
            this._hint.hide();
        } else {
            this._placedFor = null;
            this._toolbar.hide();
            this._tooltip.hideNow();
            const m = rectAt(this.snapshot.monitors, this._point) ?? this.snapshot.monitors[0];
            this._hint.set_position(m.x + 20, m.y + 20);
        }
        const pointerMonitor = rectAt(this.snapshot.monitors, this._point);
        // The guides and the magnifier share one point, monitor and visibility condition.
        const aidPoint = this._pointer ?? this._point;
        const aidVisible =
            !this._busy &&
            !this._textEdit &&
            (!this.editor.tool || this.editor.selecting || this._selectionDrag) &&
            (!selection || this._selectionDrag);
        this._magnifier.update(aidPoint, pointerMonitor, aidVisible);
        this._guides.update(aidPoint, pointerMonitor, aidVisible);
        // Re-pick after placement and key changes, even if the pointer has not moved.
        const source = global.stage.get_actor_at_pos(Clutter.PickMode.REACTIVE, this._point.x, this._point.y);
        this._control = this._controlAt(source);
        const cursor = cursorFor({
            target: this.editor.hitTarget(this._point),
            tool: this.editor.selecting ? 'select' : this.editor.tool,
            interaction: this.editor.interaction,
            interactionHandle: this.editor.interactionHandle,
            control: this._control,
        });
        // The GPU mark supplies the capture crosshair; keep normal control and gesture cursors.
        const customCrosshair = cursor === 'crosshair' && aidVisible && pointerMonitor;
        this.actor.set_cursor_type(customCrosshair ? Clutter.CursorType.NONE : cursorType(cursor));
        this._updateDecorations();
        // Each repaint is a software render plus a GPU upload of the whole canvas, so the canvases
        // cover only what they draw and the committed layer repaints only when its content changes.
        const { annotations, draft } = this.editor;
        this._annotations.update(annotations, selection, this._textEdit?.id ?? null);
        // The arrow head and the stroke reach past the draft's corner points.
        this._draft.update(draft?.type ? [draft] : [], selection);
        this._annotationDecorations.update(this.editor);
    }

    withExportContent(callback) {
        return this._exportController().withContent(callback);
    }

    setBusy(busy) {
        this._busy = busy;
        if (busy) {
            this._tooltip.hideNow();
            this.editor.setCtrlSelect(false);
        }
        this._refresh();
    }

    showError(message) {
        const monitor = this.editor.monitor ?? this.snapshot.monitors[0];
        this._error.text = `Could not export: ${message}`;
        this._error.width = Math.min(600, monitor.width - 40);
        this._error.set_position(monitor.x + 20, monitor.y + 20);
        this._error.show();
    }

    destroy() {
        if (this._destroyed) return;
        this._destroyed = true;
        if (this._focusChangedId) {
            global.stage.disconnect(this._focusChangedId);
            this._focusChangedId = 0;
        }
        if (this._focusGroup) {
            global.focus_manager.remove_group(this.actor);
            this._focusGroup = false;
        }
        if (this._grab) {
            Main.popModal(this._grab);
            this._grab = null;
        }
        this._tooltip.destroy();
        this._toolbar.destroy();
        this.actor.destroy();
        const parent = this._group?.get_parent();
        if (parent && (!this._previousSibling || this._previousSibling.get_parent() === parent))
            parent.set_child_above_sibling(this._group, this._previousSibling);
        this.snapshot = null;
        this.editor = null;
    }
}
