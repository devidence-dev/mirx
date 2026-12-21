# Tasks

## 1. Curved arrow geometry and editing

- [x] 1.1 Add the optional signed bend and shared quadratic geometry, including midpoint, tangent-aligned head, exact bounds and shaft distance. Verify straight compatibility, both bend directions, reversed and vertical arrows, steep and short curves, and stroke/head hit testing in geometry and core tests.
- [x] 1.2 Extend model handle hit targets, bend dragging, endpoint edits, translation and history. Verify grab offsets, no-op drags, overlapping handles, straightening, undo/redo, width/colour/gradient edits, deletion and selection clipping in core tests.
- [x] 1.3 Show the distinguishable midpoint handle and bend hint in the decoration layer, and use the shared arrow target for pointer feedback. Verify handle placement, hover, cursor persistence, and decoration exclusion in decoration, cursor and overlay tests. Update the arrow editing scenarios in `docs/mirx.feature`.

## 2. Curved arrow rendering

- [x] 2.1 Extend the GPU arrow effect, padded curve bounds and uniforms while keeping the existing straight branch and antialiasing. Verify matching geometry and effect updates in annotation actor tests and add shader probe cases for flat/gradient curves in both directions, mixed widths and scales, tight bends and crop clipping.
- [x] 2.2 Verify that committed curves use the same render path in PNG, JPG and clipboard output and that all curve UI decorations are excluded. Exercise the export adapter and existing overlay export tests and run the applicable shader render probes, recording any unavailable graphical tooling.

## 4. Integration verification

- [x] 4.1 Run `npm test`, `npm run check`, `npm run pack`, the applicable GLSL checks/probes and strict OpenSpec validation. Record outcomes and any environment limitations.
  Outcome: `npm test` 258 pass / 0 fail; `npm run check` pass; `npm run lint` clean; GLSL render probe (python:3.12-slim, llvmpipe) OVERALL PASS, 0 FAIL over 26 cases (some hairline/clipped checks SKIP for lack of qualifying pixels or endpoints inside the crop). `npm run pack` created the zip; `openspec validate --strict` reports the change valid.
- [x] 4.2 **Requires GNOME Shell 50 / Wayland and user interaction:** draw curved arrows in both directions, verify midpoint handle hover/drag cursor and "Drag to bend" hint, verify straightening, undo/redo, endpoint edits and translation, and compare clipped flat and gradient arrows in copied, PNG and JPG images with the overlay at 100%, 200% and fractional scale. Record actual results and keep any unavailable checks pending.
  Outcome: User verified curved arrows on GNOME Shell 50.1 / Wayland on 2026-12-21 and confirmed completion for archiving. (The rotary width control experiment was reverted to the original `−  N px  +` control.)
