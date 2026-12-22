# Design

## Context

- The overlay (`src/ui/overlay.js`) handles every Shell event in a `captured-event` handler that dispatches only key presses, key releases and drag motion/release. There is no scroll event handling anywhere in `src/`.
- `src/ui/glassToolbar.js` has no scroll handling. Its `_changeSize(delta)` (around line 175) is reached only from the minus/plus `step` buttons, and it emits `size-changed`, which the overlay routes to `editor.setStyle({ width })`. The overlay's `change()` wrapper then calls `_refresh()`, which re-syncs the toolbar through `toolbarState`. The toolbar's `setSize` does not emit, so syncing from editor state cannot loop.
- `src/core/editor.js`: `_editWidth` already writes the width of the selected annotation (or the active tool's memory via `sizeTarget`), validates with `validWidth` (1..30 integer), and reports a `toolWidth` patch to `onPreferenceChange`. `setStyle` wraps this with one `_snapshot`/`_commit` pair, so each call is one undo entry.
- `src/core/history.js`: `CommandHistory.commit(before, after)` diffs annotations by id and pushes one entry. Any new commit clears the redo stack.
- Width meaning per type (`src/core/annotationTypes.js`, `src/ui/annotationActors.js`): stroke width for arrow, rectangle and ellipse; marker radius is `max(10, 4 * width)`; text font size is `max(14, width * 5)`-based through `textFont`; highlighter and pixelate also use `width`. Every drawing type therefore has a width. Legacy annotations may lack one, and actors already use `annotation.width || 3`.
- `selecting` is true when the tool is `select` or `ctrlSelect` is set. `selectedId` is cleared when Ctrl is released and no gesture is in progress.

## Goals / Non-Goals

**Goals:**
- Wheel adjusts the selected annotation's width in whole steps, through the same validation and memory path as the existing size control.
- Consecutive wheel steps collapse into one undo entry.
- Keep editor state free of GNOME types. Only the overlay touches Clutter events.

**Non-Goals:**
- Wheel changes with no selection, zoom or pan, and new modifier combinations.
- Changing `WIDTH_RANGE`, marker or text size formulas, or the rendering path.

## Decisions

### D1. Where the wheel is handled: overlay captured-event, editor API for the change
The overlay receives `Clutter.EventType.SCROLL` in its existing `captured-event` callback. It ignores the event unless the editor has a selected annotation and the overlay is not busy, dragging or editing text. The overlay then calls a new `editor.scrollWidth(steps)`.
- Alternative: route through `GlassToolbar._changeSize` and its `size-changed` signal. Rejected: the toolbar is not necessarily visible or hovered, and it would make the wheel depend on the toolbar actor. The toolbar still syncs through `_refresh()`, so the reuse is limited to the clamp and the same `WIDTH_RANGE` constant.
- Alternative: have the overlay call `setStyle({ width })` with a computed width. Rejected: `setStyle` commits one undo entry per call and cannot coalesce.

### D2. Input mapping: discrete notches and smooth scroll
- `SCROLL_UP` / `SCROLL_DOWN` directions: one step per event.
- `SMOOTH` events: accumulate the vertical delta in the overlay, apply `trunc(accumulated)` steps and keep the remainder. Reset the accumulator when the selected annotation id changes. Positive vertical delta means scroll down (thinner). Natural-scroll inversion is left to the Shell setting.
- Horizontal scroll is ignored (`EVENT_PROPAGATE`).
- Clutter can deliver one physical notch as both a smooth event and an emulated discrete event. Ignore pointer-emulated events (event flags), as GNOME Shell's own scroll handlers do. Check the flag name against the GNOME Shell 50 GIR and confirm the count on real hardware.

### D3. Clamping
`scrollWidth` computes `next = clamp(current + steps, WIDTH_RANGE.min, WIDTH_RANGE.max)` and returns early when `next === current`. Nothing is written, no undo entry is created and no preference patch is emitted, so the limit is silent. `current` is `selected.width ?? style.width`, matching `toolbarModel`'s fallback.

### D4. Undo granularity: coalesce by annotation while the entry is on top
`CommandHistory.commit` gets an optional `coalesceKey`. When the top undo entry has the same key, the new commit keeps that entry's `before` records and takes the new `after`. Any other commit pushes an entry without that key and breaks the run.
- Key: `width:<annotation id>`.
- `undo` and `redo` delete the key from the entry left on top, so a later wheel step never merges into an older run.
- If the merged `before` equals `after`, pop the entry.
- Alternative: split runs after an idle pause. Rejected: it needs a timer and lifecycle cleanup for little gain.

### D5. Style memory: write on every applied step
`scrollWidth` reuses `_editWidth` and calls `onPreferenceChange` as `setStyle` does. Steps are whole units within 1..30, so writes are bounded per direction.
- Alternative: debounce to one write per gesture. Rejected: it adds a timer, a flush on destroy and a change to `annotation-style-memory`. Revisit only if real touchpad testing shows a cost.

### D6. Elements without a usable width
- Annotations with a missing or invalid `width` use `style.width` as the base, as `toolbarModel` already does. The first step then writes an explicit valid width.
- Text, numbered markers, highlighter and pixelate are not special-cased. Their width already drives size, so a step re-measures text (`_editWidth` already calls `_measure`) and recomputes marker radius at render time.
- Markers are `resizable: false` but their width still changes, which matches the existing size control.

### D7. Nothing selected
Scroll is a no-op with no selection, including with a drawing tool active and Ctrl held. The active tool's remembered size is not changed by the wheel. This keeps wheel behaviour narrower than the toolbar control and avoids surprising size changes while drawing.

### D8. Toolbar display sync
After a step the overlay calls `_refresh()`, which calls `toolbar.sync(toolbarState(...))`. `toolbarState` already reports `selected.width` while an annotation is selected, so the size label and dot update without toolbar changes. The minus/plus buttons keep working through `_changeSize`.

### D9. Style memory interaction
`_editWidth` already writes `toolWidths[selected.type]` when an annotation is selected, so the remembered size equals the last applied width. Colour and gradient memory are untouched.

## Risks / Trade-offs

- [Discrete plus smooth double counting on Wayland] → Measure with a real wheel on GNOME Shell 50 before fixing the mapping; record as a pending manual check.
- [Touchpad step rate too fast or slow] → Step threshold is one unit. Tune only after manual testing; keep it a single constant.
- [Undo merges a long run across pauses] → Accepted.
- [Coalesce key mismatch when the top entry is another annotation] → Covered by the top-entry check; covered by a node test.
- [Scroll over the toolbar still reaches the overlay] → The overlay ignores events whose source is inside the toolbar actor; verify on hardware.

## Migration Plan

No data migration. Existing preference keys are unchanged. Rollback is removing the scroll branch in the overlay and the new editor method; no stored state depends on the wheel.

## Open Questions

- Should Shift+wheel, which some devices send as horizontal scroll, adjust width? The first version ignores horizontal scroll.
- Should the wheel apply only while the pointer is over the selection, rather than anywhere on the capture? The first version applies anywhere except the toolbar.
