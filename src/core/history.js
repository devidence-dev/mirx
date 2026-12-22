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
    commit(before, value, { coalesceKey } = {}) {
        const oldById = new Map(before.map((annotation) => [annotation.id, annotation]));
        const newById = new Map(value.map((annotation) => [annotation.id, annotation]));
        const changed = new Set();
        for (const id of new Set([...oldById.keys(), ...newById.keys()])) {
            if (JSON.stringify(oldById.get(id)) !== JSON.stringify(newById.get(id))) changed.add(id);
        }
        if (!changed.size) return false;
        const records = (annotations, ids = changed) =>
            annotations.flatMap((annotation, index) =>
                ids.has(annotation.id) ? [{ index, annotation: { ...annotation } }] : [],
            );
        const top = this.undoStack.at(-1);
        if (coalesceKey && top?.coalesceKey === coalesceKey) {
            // The key names one annotation, so the run keeps its first `before` and only the final `after` changes.
            const after = records(value, top.changed);
            if (JSON.stringify(top.before) === JSON.stringify(after)) {
                this.undoStack.pop();
                const exposed = this.undoStack.at(-1);
                if (exposed) delete exposed.coalesceKey;
            } else {
                top.after = after;
            }
            this.redoStack = [];
            return true;
        }
        const entry = { changed, before: records(before), after: records(value) };
        if (coalesceKey) entry.coalesceKey = coalesceKey;
        this.undoStack.push(entry);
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
        delete command.coalesceKey;
        if (this.undoStack.length) delete this.undoStack.at(-1).coalesceKey;
        this.redoStack.push(command);
        return {
            annotations: this._restore(annotations, command.changed, command.before),
            selection: command.selection?.before,
        };
    }

    redo(annotations) {
        const command = this.redoStack.pop();
        if (!command) return null;
        delete command.coalesceKey;
        this.undoStack.push(command);
        return {
            annotations: this._restore(annotations, command.changed, command.after),
            selection: command.selection?.after,
        };
    }
}
