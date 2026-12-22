# Proposal

## Why

Changing the width of an existing annotation currently means clicking the small minus/plus buttons in the toolbar, which is slow for fine adjustments. While an annotation is selected, the mouse wheel is the natural control for "thicker or thinner" and matches how users already adjust values in other tools.

## What Changes

- While an annotation is selected, the mouse scroll wheel changes that annotation's width by one step per wheel notch: scroll up makes it thicker, scroll down makes it thinner.
- Selection is active either through the Select and move tool (key `V`) or while Ctrl is held (temporary select).
- Smooth (touchpad) scrolling adjusts width in whole steps, with fractional movement accumulated rather than discarded.
- Width stays within the existing 1–30 range; at a limit, further scrolling in that direction does nothing.
- A run of consecutive scroll steps on the same annotation is one undoable action; a run that ends at its starting width leaves no undo entry.
- The toolbar size display reflects the selected annotation's width during and after scrolling.
- The remembered size for the annotation's type is updated, as for toolbar size edits.
- With nothing selected, the scroll wheel does nothing.

## Capabilities

### New Capabilities
- `annotation-width-scroll`: Mouse-wheel adjustment of the selected annotation's width, including smooth-scroll accumulation, clamping, and undo coalescing.

### Modified Capabilities
None. Wheel edits are explicit size edits and follow the existing `annotation-style-memory` rule.

## Out of Scope

- Changing the width of the active tool when no annotation is selected.
- Scroll-driven changes to colour, gradient, opacity, zoom or pan.
- Remapping the scroll wheel with modifiers other than the existing Ctrl temporary-select behaviour.
- Any change to rendering, export or the glass toolbar layout.

## Impact

- `src/core/editor.js` and `src/core/history.js`: width step on the selected annotation with clamping and undo coalescing.
- `src/ui/overlay.js`: scroll event handling in the captured-event path.
- `src/ui/glassToolbar.js`: no behavioural change planned; the toolbar's existing `setSize` sync displays the new value. The minus/plus buttons remain the only toolbar-side width control.
- Tests: Node tests for editor and history logic. Real GNOME Shell 50 / Wayland checks for mouse wheel and touchpad input are required and recorded separately as pending until run.
