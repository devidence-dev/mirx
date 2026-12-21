# Proposal

## Why

The whole-repository audit reproduced clipboard ordering, resize, hit-test, drawing and gradient-state errors. It also identified inconsistent monitor lookup, synchronous file output in the Shell process, and quadratic annotation-history storage.

## What Changes

- Preserve the latest copy across extension enable and disable cycles.
- Keep the pointer offset when resizing and make hit testing agree with the visible annotation geometry and crop.
- Use the same monitor lookup for selection and capture aids, including shared edges.
- Reject zero-area annotations where a two-dimensional shape is required.
- Move potentially blocking filesystem and JPEG encoding operations to asynchronous platform APIs.
- Reflect a selected annotation's actual gradient in the toolbar while preserving shared appearance memory.
- Store annotation changes efficiently and use the same hit targets for cursor feedback and input handling.

## Capabilities

### New Capabilities

- `annotation-editing`: shape validity, visible hit targets and gesture history.
- `capture-output`: ordered clipboard delivery and responsive file output with cleanup on failure.

### Modified Capabilities

- `capture-selection`: use consistent monitor membership at shared monitor edges.
- `capture-pointer-feedback`: preserve the pointer's grab offset during resize gestures.
- `annotation-gradients`: reflect the gradient of a selected supported annotation in the toolbar.

## Impact

Changes affect editor geometry and history, capture-session lifecycles, overlay and toolbar presentation, and the existing image-output adapter. Add focused regressions using existing Node test boundaries. Keep GNOME Shell 50 / Wayland, local output, GPU rendering and existing preference formats. New tools, visual redesigns, capture history, network services and packaging changes are outside the scope.
