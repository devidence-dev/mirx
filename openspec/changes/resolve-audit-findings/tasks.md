## 1. Editing and pointer correctness

- [x] 1.1 Preserve resize grab offsets for selection, annotation handles and arrow endpoints; verify click and drag cases in core tests.
- [x] 1.2 Make hit testing agree with arrow/ellipse geometry and the selection clip; share hit target rules between feedback and pointer presses and verify overlapping objects.
- [x] 1.3 Share half-open monitor lookup and verify adjacent monitors at their shared boundary in model and overlay tests.
- [x] 1.4 Reject zero-area annotations and verify no-op gestures and resize validity.
- [x] 1.5 Store compact annotation history and verify undo, redo, new edits, style, marker numbering and memory growth.
- [x] 1.6 Reflect selected gradient state in the toolbar while preserving shared memory; verify selection, undo, redo and switching tools.

## 2. Background output

- [x] 2.1 Preserve copy ordering across disable/re-enable while keeping independent saves; verify controlled async delivery ordering.
- [x] 2.2 Use asynchronous file preparation, encoding, delivery and cleanup; verify cancellation between preparation and paint, retry after failure, unique names, PNG and JPEG output, and notification order.

## 3. Integration

- [x] 3.1 Validate tests, lint, schema, JavaScript syntax, GLSL and packaging; record unavailable tools or environment limitations. Passed 243/243 tests, lint, schema/syntax checks, package build and strict OpenSpec validation. GLSL compilation was attempted; the validator is unavailable.
- [x] 3.2 Independently review all ten audit cases against the final code and regression tests.
- [ ] 3.3 **Requires GNOME Shell 50 / Wayland and user interaction:** verify monitor seams at mixed scales, annotations and resize handles, undo/redo gradient display, copied/saved pixels, and responsiveness during slow file delivery; record actual results separately.
