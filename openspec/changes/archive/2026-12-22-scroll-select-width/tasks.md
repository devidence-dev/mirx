# Tasks

## 1. Editor width step and undo coalescing

- [x] 1.1 Add an optional `coalesceKey` to `CommandHistory.commit` in `src/core/history.js`: merge into the top entry with the same key, pop it when merged `before` equals `after`, and drop the top entry's key on `undo`/`redo`; verify with node tests in `tests/core.test.js` for merged undo/redo, intervening commit, net-zero run and scroll after undo.
- [x] 1.2 Add `Editor.scrollWidth(steps)` in `src/core/editor.js`: base width is `selected.width ?? style.width`, result clamped to `WIDTH_RANGE`, no-op (no history entry, no patch) when unchanged or nothing is selected; verify with node tests for upward, downward, lower limit 1, upper limit 30, no selection, and a missing `width` on a legacy annotation.
- [x] 1.3 Make `scrollWidth` reuse `_editWidth`, commit with `coalesceKey: 'width:<id>'` and call `onPreferenceChange` as `setStyle` does; verify that ten consecutive steps produce one undo entry and the remembered type size is the final width.
- [x] 1.4 Verify text, marker, highlighter and pixelate widths change through `scrollWidth` and that text re-measures (node test in `tests/annotation-actors.test.js` or `tests/core.test.js`).

## 2. Overlay wheel handling

- [x] 2.1 In `src/ui/overlay.js` `captured-event`, route `Clutter.EventType.SCROLL` to a new handler; ignore horizontal-only events, events from inside the toolbar actor, and events while busy, dragging, text editing or with no selected annotation (return `EVENT_PROPAGATE`); verify with the existing overlay test harness in `tests/overlay-key.test.js` or a new `tests/overlay-scroll.test.js` using a fake event.
- [x] 2.2 Map discrete `UP`/`DOWN` directions to one step each, and accumulate `SMOOTH` vertical deltas, applying whole steps and keeping the remainder; reset the accumulator on selection change; verify with node tests on the mapping function, implemented in `Overlay._scroll`, covered through the captured-event handler in `tests/overlay-scroll.test.js` for fractional totals and direction reversal.
- [x] 2.3 Skip pointer-emulated scroll events so one notch counts once; check the flag against the GNOME Shell 50 GIR; verify with `tests/overlay-scroll.test.js` using a fake event whose flags include `FLAG_POINTER_EMULATED`.
- [x] 2.4 Call `_refresh()` after each applied step so the toolbar size label and dot follow the selected width; verify with `tests/toolbar-model.test.js` that `toolbarState` returns the selected width after a scroll.
- [x] 2.5 Update `tests/MANUAL.md` with a new section "Selected annotation scroll width (pending; requires GNOME Shell 50 / Wayland)" listing the wheel, touchpad, Ctrl and undo checks from 3.2 and mark each pending.

## 3. Documentation and real-session checks

- [x] 3.1 Add scroll-width scenarios to `docs/mirx.feature`, covering selected-annotation wheel up/down, limits, no selection, and undo of a run; verify the feature file parses with the existing `tests/package.test.js` or the doc check in `npm run check`.
- [x] 3.2 Real GNOME Shell 50 / Wayland check (manual, pending until run): with a physical mouse wheel, confirm one notch equals one step (not two) with `V` and with Ctrl held; with a touchpad, confirm smooth movement produces whole steps; confirm scroll over the toolbar does not change width; record the result in `tests/MANUAL.md`.
- [x] 3.3 Real session check (manual, pending): confirm the size set by wheel is restored on the next capture at 100%, 200% and a fractional scale.

## 4. Integration validation

- [x] 4.1 Run `npm test`, `npm run check` and `npm run pack` after the code changes in groups 1 and 2; verify all pass, and report any graphical check from 3.2 and 3.3 that was not run as pending, not passed.
