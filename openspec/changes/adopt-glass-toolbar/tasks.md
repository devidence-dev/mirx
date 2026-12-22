# Tasks

## 1. Assets and model

- [x] 1.1 Move the 16 Vidrio SVGs from `temp/mirx-vidrio/icons/` into `icons/tools/` under MIRX names (`contrast` → `gradient`, `counter` → `marker`, `marker` → `highlighter`, `move` → `select-move`, `rect` → `rectangle`, `pixel` → `pixelate`, plus `copy`, `save`, `close`, `undo`, `redo`, `minus`, `plus`, `arrow`, `text`, `ellipse`), delete the old 16 × 16 icons, update `TOOLS[].icon` and `ICON_FILES`, remove `ROW_GROUPS`; update `tests/icons.test.js` to expect `viewBox="0 0 24 24"` and verify `node --test tests/icons.test.js tests/toolbar-model.test.js` passes.
- [x] 1.2 Add `canUndo`/`canRedo` getters to `CommandHistory` with unit tests for empty, after commit, after undo and after redo; verify `node --test tests/core.test.js` (or the history test file) passes.

## 2. Glass surface

- [x] 2.1 Move the `RoundedMask` GLSL verbatim into `src/ui/shaders.js` as `ROUNDED_MASK_DECLARATIONS`/`ROUNDED_MASK_CODE`; verify `npm run glsl` lists `ROUNDED_MASK` as valid (or report that `glslangValidator` is unavailable).
- [x] 2.2 Create `src/ui/glassSurface.js` from the prototype using the shared shader, keep `BLUR_RADIUS = 30`, `BRIGHTNESS = 0.42`, `CORNER_RADIUS = 30`, and extend `sync()` to compensate an ancestor scale (backdrop scale `1/s`, translation `(capture − surface)/s + pad`); add a Node test for the offset/scale math with scale 1 and 0.5 and verify it passes.

## 3. Glass toolbar

- [x] 3.1 Create `src/ui/glassToolbar.js`: MIRX tool ids and names from `TOOLS`, the MIRX palette (hex + English names), width step 1 clamped to 1–30, `Gradient` toggle, two bars (top: tools | undo, redo | other action, Cancel, pill; bottom: swatches | −, dot + value, + | gradient), tooltips via the injected `Tooltip` (top `above`, bottom `below`), and `placeFor()` with below/above/inside, 12 px gap and uniform shrink; verify with the rewritten `tests/toolbar-layout.test.js`.
- [x] 3.2 Make all setters silent (`setTool(null|id)`, `setInk`, `setSize`, `setSizeSensitive`, `setGradient`, `setHistory`, `setPrimaryAction`) and emit only from clicks; cover in `tests/toolbar-layout.test.js`: no tool checked for `null`, setters emit nothing, clicks emit the payloads in design decision 3, `+` at 30 and `−` at 1 emit nothing, insensitive buttons are non-reactive and unfocusable, pill/icon visibility follows the primary action and tooltips read `Copy (Ctrl+C, Enter)` / `Save (Ctrl+S)`.
- [x] 3.3 Add placement tests: room below, no room below (above), whole monitor (inside, 12 px above the monitor bottom), left edge clamp, and shrink on a monitor narrower than the toolbar; verify they pass.

## 4. Styles

- [x] 4.1 Replace the old toolbar rules in `stylesheet.css` (`.mirx-toolbar` … `.mirx-swatch:checked`) with the Vidrio rules: swatch dot gradients ending at the MIRX hexes, `:insensitive` instead of `:disabled`, no other rules touched; rewrite `tests/stylesheet.test.js` to assert the Vidrio classes exist, forbidden constructs (`var(`, `--`, nested `{`, `calc(`, `linear-gradient(`, `backdrop-filter`, `hsl(`, `#rrggbbaa`, multi-value `box-shadow`) are absent, radii are 30 px / `999px`, and each dot ends in its MIRX hex; verify it passes.
- [x] 4.2 Verify `tests/actor-geometry.test.js` reads the palette from `src/ui/glassToolbar.js` and still finds seven colours; verify it passes.

## 5. Overlay wiring and cleanup

- [x] 5.1 In `src/ui/overlay.js`, keep a reference to the capture actor, build `GlassToolbar` with it, connect the signals per design decision 3, and replace `this._toolbar.actor` with `this._toolbar`; verify `tests/overlay-*.test.js` pass after updating their toolbar stubs.
- [x] 5.2 In `_refresh()`, sync tool, colour, width, size sensitivity, gradient (selected supported annotation or shared style), primary action and history on every refresh, call `placeFor()` when `[selection, monitor, primaryAction]` changes, and hide the toolbar without a selection; add an overlay test showing that refreshing with a selected annotation does not change `editor.tool`, `selectedId` or the history length, and that a selection change triggers `placeFor()`.
- [x] 5.3 Delete `src/ui/toolbar.js` and any unused imports, styles or constants; verify `grep -rn "toolbar.js\|GLASS_BLUR\|ROW_GROUPS\|mirx-button\|mirx-primary\|mirx-row\|mirx-group\|mirx-divider\|mirx-icon-button\|mirx-width-value\|mirx-toolbar-solid" src tests scripts stylesheet.css` returns nothing.
- [x] 5.4 Update `tests/MANUAL.md` toolbar checks for the two bars, pill, history state and placement; verify the file mentions each new manual check.

## 6. Integration validation

- [x] 6.1 Run `npm test`, `npm run lint`, `npm run check`, `npm run glsl` and `npm run pack`; verify all pass and the zip lists exactly the new icon set.
- [x] 6.2 **[Graphical session]** Run `dbus-run-session -- gnome-shell --devkit` with the extension installed, open a capture, and check: both bars render with blur clipped to round corners, swatches/tools/width/gradient/undo/redo/copy/save/cancel act as before, Enter and shortcuts unchanged, placement below/above/inside, toolbar absent from exported images. Record results; leave unavailable checks pending.
- [x] 6.3 **[Graphical session]** Review the nested-session journal for St, Clutter or JS warnings and errors originating from the extension; fix them and re-run 6.1.
- [x] 6.4 **[Graphical session, may be unavailable]** Check 200 % and fractional (125 %/150 %) scale, a small monitor (shrink path), multiple monitors and `perf-log` motion timings with the toolbar visible; record results or leave pending.
- [x] 6.5 Delete `temp/mirx-vidrio/` once 6.1–6.3 pass; verify the directory no longer exists and `npm run pack` still succeeds.

## 7. Configurable toolbar appearance

- [x] 7.1 Add persistent `toolbar-translucency` (0–100, default 80) and `toolbar-perpendicular` (default false). Wire the settings into the overlay and glass surfaces, preserving the original brightness at the default and keeping foreground controls fully visible. Verify schema, shared brightness mapping and silent refresh tests.
- [x] 7.2 Implement the perpendicular style bar using the existing buttons and glass surfaces. Align it at the right end of the main bar, choose the vertical direction that fits, preserve uniform shrink and blur alignment, and position tooltips at the side. Verify layout, event payloads, setting changes and monitor-edge tests.
- [x] 7.3 Add the Toolbar preferences page with a persistent slider, switch and live synthetic GTK preview using shared tool, palette and brightness data. Verify bidirectional setting updates and the preview in the real preferences window.
- [ ] 7.4 Run the complete automated suite, lint, schema and package checks, and validate the graphical toolbar at both slider extremes, with both layouts and reduced/fractional-scale monitors. Record results and review Shell warnings.

## 8. Interaction animations

- [x] 8.1 Implement staggered opacity entrance, hover and selection feedback for swatches and tools, button press recovery and smooth width-dot sizing using Clutter transitions and the system animation preference. Keep glass geometry stable and preserve synchronous actions.
- [x] 8.2 Verify animation state changes, repeated refreshes, rapid interaction, hidden/exported toolbar restoration and disabled animations with automated tests. Run the automated suite, lint, schema and package checks.
- [ ] 8.3 Verify animation timing, visual feedback, blur alignment, rapid input and disabled system animations in a GNOME Shell 50 graphical session. Review Shell warnings and record results, leaving unavailable checks pending.

## 9. Ctrl selection, capture-box undo and button highlight

- [x] 9.1 Ctrl select mode is an editor flag (`ctrlSelect`, `selecting` getter) cleared on release, focus loss, hide, text editing and busy; capture-box move and resize are one history step (`commitSelection`), arrow nudges are not; `toolbar-button-opacity` sets the inline fill of the width buttons, selected tool, gradient toggle and Copy/Save pill, with the Button highlight slider in Preferences > Toolbar.

## Workflow follow-up

- Do not commit until the user has reviewed the changes.
- Archive the change after review and once manual checks are recorded.

## Validation results (2026-12-21)

- Automated: 259 Node tests passed with no skips, Biome passed, metadata and JavaScript syntax checks passed, strict GSettings schema validation passed, and OpenSpec strict validation passed. The package contains exactly 16 toolbar SVGs and both glass modules.
- GLSL: the host has no system `glslangValidator`. The same `npm run glsl` script ran from a temporary project copy with its absolute validator path pointed at the extracted Debian glslang-tools package. All eight shaders passed, including `ROUNDED_MASK`. No system package or project script was changed.
- Graphical: Ubuntu 26.04.1, GNOME Shell 50.1, Wayland, private D-Bus and XDG directories, using the headless compositor with virtual monitors as the isolated graphical test environment. A temporary test-only helper enabled inspection of the isolated process and synthetic pointer and keyboard events. The installed desktop extension and login session were untouched.
- At 1280 × 800, inspected the two bars on the frozen desktop and a synthetic black-and-white background. Rounded corners, blur alignment, the gap, light border and shadow rendered correctly. White icon contrast over white content was 4.86:1. Verified placement below, above and inside the selection, all eight tool buttons and shortcuts, the colour and width controls, Gradient, undo/redo buttons and shortcuts, Copy and Save pills/icons, Ctrl+C, Ctrl+S, Enter, Cancel and Escape. Clipboard advertised `image/png`. Three unannotated full-monitor PNG exports matched the baseline pixel for pixel. The annotated PNG differed only within the arrow and shadow bounds (328, 248)–(655, 359).
- Display configurations verified on the final package: 600 × 480 at 100% (uniform shrink and counter-scaled backdrop), 1600 × 1000 at 125%, 1920 × 1080 at 150% and 200%, and a 1280 × 800 monitor beside an 800 × 600 monitor (toolbar on each monitor independently). The icons retained their logical size, both bars stayed aligned with the frozen capture, and the 150% text scaling test showed the complete `30 px` and Copy labels.
- The captured Shell logs from the final seven isolated sessions contained zero St, Clutter or JavaScript warnings or errors after MIRX reached ACTIVE. Startup messages about the accelerometer, NetworkManager and unallocated Shell actors preceded activation. `perf-log` recorded 23 pointer-motion samples at 100% (median 0.312 ms, maximum 0.623 ms). Median timings in the small, 125%, 150%, 200%, and two-monitor configurations ranged from 0.755 to 0.914 ms. These timings measure the motion handler and actor refresh.

### Animation verification (2026-12-21)

- All 269 Node tests passed, including four new animation regression tests. `npm run check` passed JavaScript syntax and strict schema validation. `npm run pack` produced the archive with the current animation code, both glass modules and exactly 16 toolbar icons. The eight GLSL shaders passed with the existing extracted validator, and strict OpenSpec validation passed.
- Biome passed for all tracked project files in a temporary copy. Running it directly in the working tree also scans the existing ignored `temp/mirx-vidrio` prototype and reports its pre-existing lint errors. The prototype was preserved.
- GNOME Shell and GJS executables are unavailable in the current execution environment. Live animation timing, actual rendering, compositor performance and Shell warning checks remain pending (8.3), as do the graphical portions of 7.4.
