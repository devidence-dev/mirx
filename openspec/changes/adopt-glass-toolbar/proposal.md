# Proposal

## Why

The capture toolbar is one dark card whose blur samples the live stage, so it needs an opaque fallback and reads as heavy over the frozen screenshot. The "Vidrio" design (two floating glass bars that blur the frozen capture itself, with rounded-corner masking) was prototyped and tested on GNOME Shell 50 and gives a lighter, clearer toolbar. This change adopts that look while keeping MIRX's tools, palette, width model, shortcuts and export behavior.

## What Changes

- Replace the single toolbar card with two glass bars stacked and centred: the top bar holds the tools, undo/redo and the actions; the bottom bar holds the colours, the width control and the gradient toggle.
- Each bar blurs the frozen capture behind it (not the live stage) and clips the blur to its rounded corners. The opaque no-blur fallback is removed. **BREAKING** (visual only).
- The Enter action becomes a labelled light glass pill (translucent white fill, 1px white border, white text and icon; "Copy" or "Save", following `enter-action`); the other action and Cancel stay icon buttons.
- Undo and redo look disabled and ignore clicks when there is nothing to undo or redo. Ctrl+Z and Ctrl+Shift+Z are unchanged.
- The width value shows a dot in the current colour, sized by the width (capped).
- Add a staggered fade-in and subtle animated hover, selection, press and width feedback using Clutter transitions that follow the system animation preference.
- Larger controls: 42 px round buttons with 21 px icons, 30 px swatches.
- The toolbar is centred under the selection, then above it, then inside it, 12 px from the selection and the monitor edges, and still shrinks to fit a small monitor.
- A new 24 × 24 symbolic icon set replaces the 16 × 16 toolbar icons; Copy and Save no longer use theme icons.
- The half-circle button keeps its real name and behavior: **Gradient**.
- Add a Toolbar preferences page with a live synthetic preview, a 0–100% glass-translucency slider, and an optional perpendicular style bar. The main bar remains horizontal and the style bar forms a right angle at its right end.
- Holding Ctrl selects, moves and resizes annotations with any tool without changing it; moving or resizing the capture box by dragging is one undo step; a "Button highlight" setting (`toolbar-button-opacity`, default 28%) sets the fill of the width buttons, the selected tool, the active gradient toggle and the Copy/Save pill.
- The old toolbar module, its styles and unused icons are removed.

Unchanged: tool ids, order and hotkeys; the seven annotation colours and their names; width range 1–30 with step 1 and per-tool memory; disabled width buttons when nothing can be sized; tooltips; Enter, copy, save and cancel; exclusion of the toolbar from exports.

Out of scope: new tools, palette or width-range changes, Spanish UI strings, keyboard navigation redesign, unrelated preference changes, and any change to editor, history or export logic.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `capture-toolbar`: layout (two bars, actions on the top bar), control sizes, icon set, primary action as a labelled pill, history buttons reflect availability, placement rules, glass appearance, interaction animations, and configurable translucency and orientation with a preferences preview.

## Impact

- Code: new `src/ui/glassSurface.js` and `src/ui/glassToolbar.js`; `src/ui/overlay.js` wiring; `src/ui/shaders.js` (rounded mask shader); `src/ui/toolbarModel.js` (`ICON_FILES`, drop `ROW_GROUPS`); remove `src/ui/toolbar.js`.
- Assets: `icons/tools/` replaced by the Vidrio icon set; `stylesheet.css` merged.
- Tests: toolbar layout, stylesheet, icons, packaging, palette and overlay stubs.
- Preferences: add `toolbar-translucency` and `toolbar-perpendicular` to the schema, a Toolbar page in `prefs.js`, and a GTK preview using the existing symbolic icons. No new dependencies.
