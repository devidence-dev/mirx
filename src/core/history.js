/** Records changed annotations and selection rectangles, one entry per completed action. */
export class CommandHistory {
    constructor() {
        this.undoStack = [];
        this.redoStack = [];
    }

    get canUndo() {
        return this.undoStack.length > 0;
    }

    get canRedo() {
        return this.redoStack.length > 0;
    }

    snapshot(annotations) {
        return annotations.map((annotation) => ({ ...annotation }));
    }

    // Annotations are always inserted in creation order. Store their positions so
    // deletion, undo and redo also restore the original stacking and marker numbers.
    commit(before, value) {
        const oldById = new Map(before.map((annotation) => [annotation.id, annotation]));
        const newById = new Map(value.map((annotation) => [annotation.id, annotation]));
        const changed = new Set();
        for (const [id, annotation] of oldById) {
            if (JSON.stringify(annotation) !== JSON.stringify(newById.get(id))) changed.add(id);
        }
        for (const id of newById.keys()) {
            if (!oldById.has(id)) changed.add(id);
        }
        if (!changed.size) return false;
        const records = (annotations) =>
            annotations.flatMap((annotation, index) =>
                changed.has(annotation.id) ? [{ index, annotation: { ...annotation } }] : [],
            );
        this.undoStack.push({ changed, before: records(before), after: records(value) });
        this.redoStack = [];
        return true;
    }

    commitSelection(before, after) {
        if (JSON.stringify(before) === JSON.stringify(after)) return false;
        this.undoStack.push({ changed: new Set(), before: [], after: [], selection: { before, after } });
        this.redoStack = [];
        return true;
    }

    _restore(annotations, changed, records) {
        const restored = annotations.filter((annotation) => !changed.has(annotation.id));
        for (const { index, annotation } of records) restored.splice(index, 0, { ...annotation });
        return restored;
    }

    undo(annotations) {
        const command = this.undoStack.pop();
        if (!command) return null;
        this.redoStack.push(command);
        return {
            annotations: this._restore(annotations, command.changed, command.before),
            selection: command.selection?.before,
        };
    }

    redo(annotations) {
        const command = this.redoStack.pop();
        if (!command) return null;
        this.undoStack.push(command);
        return {
            annotations: this._restore(annotations, command.changed, command.after),
            selection: command.selection?.after,
        };
    }
}
