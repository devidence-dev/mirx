# Proposal

## Why

Straight arrows can obscure the content they point to. A midpoint bend handle lets users curve arrows around screenshot content while keeping fast straight-arrow creation and the existing capture toolbar unchanged.

## What Changes

- Keep drawing a straight arrow with the existing Arrow tool. In Select and move, expose a third handle at its midpoint that can bend the arrow in either direction or straighten it again.
- Render curved shafts and tangent-aligned arrowheads consistently in the editor and all image outputs, with existing colour, gradient, width and history behavior.
- Leave the toolbar's existing `−  N px  +` width control unchanged.
- Preserve per-tool size memory, tool shortcuts, monitor-aware toolbar placement and UI exclusion from exports.
- Out of scope: additional arrow tools, freehand arrows, multi-point paths, toolbar or width control redesign (the original `−  N px  +` width control is kept as-is), new size ranges, and preference schema changes.

## Capabilities

### New Capabilities

- `curved-arrows`: Bend, straighten, edit, render and export arrows through a single midpoint handle.

### Modified Capabilities

- `capture-pointer-feedback`: Reflect the arrow bend handle cursor and appearance in pointer feedback.

## Impact

The editor's geometry, gesture and hit-target logic, the annotation actor and GPU shader, selection decorations, overlay decoration label factory, styles for the bend handle/hint, tests and feature documentation are affected. The width control and toolbar layout remain unchanged. No new dependencies or settings keys are needed. The existing audit change remains independent, including its pending graphical verification.
