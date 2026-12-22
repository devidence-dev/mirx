# Design

## Context

See proposal.md (Why). Today `src/ui/overlay.js` builds a plain `Toolbar` (`src/ui/toolbar.js`): one `St.BoxLayout` card with a `Shell.BlurEffect` in `BACKGROUND` mode, groups from `ROW_GROUPS`, and callbacks (`onTool`, `onStyle`, `onUndo`, `onRedo`, `onExport`, `onCancel`). `Overlay._refresh()` calls `toolbar.update(editor)` on every refresh and `toolbar.place()` when `[selection, tool, style, selectedId]` changes. The frozen screenshot is the first child of the overlay: an anonymous `Clutter.Actor({ content: snapshot.content })` at the stage origin, which is the case the Vidrio prototype was tested with.

The prototype (`glassSurface.js`, `glassToolbar.js`, CSS, 16 icons) is UI-only and emits signals. It differs from MIRX in tool ids, colour ids, width range (2–40), initial tool, the half-circle button ("contrast"), action placement and language. MIRX wins on all of these (proposal, What Changes).

## Goals / Non-Goals

**Goals:** adopt the prototype's surfaces, layout and CSS with minimal adaptation; keep `Editor`, `CommandHistory` semantics, shortcuts and export untouched; keep blur GPU-only.

**Non-Goals:** reworking focus navigation or the overlay's event routing; translating UI strings.

## Decisions

1. **Two modules under `src/ui/`.** `glassSurface.js` (shadow + blurred capture + rounded mask + content) and `glassToolbar.js` (the two bars). `GlassToolbar` is itself the actor (`St.BoxLayout` GObject); the overlay stores it as `this._toolbar` and uses it where it used `this._toolbar.actor`. Alternative: keep a wrapper with `.actor` to shrink the overlay diff — rejected as an extra layer with no behavior.

2. **Setters are silent; only clicks emit.** The prototype's `setTool`/`setInk`/… emit signals. Called from `_refresh()`, that would re-enter `editor.setTool()` (which clears the annotation selection) and `setStyle()` (which commits history and writes preferences). So `setTool(id|null)`, `setInk(hex)`, `setSize(n)`, `setSizeSensitive(bool)`, `setGradient(bool)`, `setHistory(canUndo, canRedo)` and `setPrimaryAction('copy'|'save')` only update visuals; button handlers emit.

3. **Signals map to existing overlay paths.**

   | Signal | Payload | Overlay handler |
   |---|---|---|
   | `tool-changed` | tool id (`select`…`text`) | `change(() => editor.setTool(id))` |
   | `ink-changed` | hex colour | `change(() => editor.setStyle({ color }))` |
   | `size-changed` | int, current ±1 clamped to 1–30 | `change(() => editor.setStyle({ width }))` |
   | `gradient-changed` | bool | `change(() => editor.setStyle({ gradient }))` |
   | `undo` / `redo` | — | `change(() => editor.undo()/redo())` |
   | `copy` / `save` | — | `this._export('copy'/'save')` |
   | `close` | — | `onCancel()` |

   Tool ids, palette hexes and names stay in MIRX (`TOOLS` in `toolbarModel.js`; the palette moves from `toolbar.js` into `toolbarModel.js` alongside the tool list, where the Shell toolbar, GTK preview and geometry tests read it).

4. **History availability from the model.** Add read-only `canUndo`/`canRedo` getters to `CommandHistory` (stack lengths). `_refresh()` calls `setHistory(editor.history.canUndo, editor.history.canRedo)` every time; it is idempotent and every history change already ends in `_refresh()`. Alternative: a history change event — rejected as new plumbing for no gain.

5. **Placement on every selection change.** `_refresh()` calls `placeFor(selection, monitor)` when `[selection, monitor, primaryAction, perpendicular]` changes (the pill label and orientation can change the toolbar geometry). In parallel mode, `placeFor` follows the prototype (below → above → inside, 12 px gap, centred, clamped to the monitor), plus the existing uniform shrink: `scale = min(1, (mw − 24)/w, (mh − 24)/h)`, pivot at (0, 0).

6. **Blur stays aligned when shrunk.** `GlassSurface.sync()` reads the accumulated scale from `get_transformed_extents()` vs allocation and sets the backdrop's `scale` to `1/s` and translation to `(capture − surface)/s + pad`. Without this, a shrunk toolbar would show a misaligned, magnified blur.

7. **Rounded mask shader in `shaders.js`.** The `RoundedMask` GLSL moves verbatim into `ROUNDED_MASK_DECLARATIONS`/`ROUNDED_MASK_CODE`, registered with `add_glsl_snippet(Cogl.SnippetHook.FRAGMENT, ROUNDED_MASK_DECLARATIONS, ROUNDED_MASK_CODE, false)`, so `npm run glsl` validates it like every other shader. The effect stays; without it the blur leaks past the corners (`Shell.BlurEffect` ignores `border-radius`).

8. **Actions as four widgets, two visible.** Copy and Save each exist as a pill and as an icon button; `setPrimaryAction()` toggles visibility so the top bar ends with *other icon, Cancel, pill*. No rebuild on setting changes; all four carry accessible names and tooltips (tooltip text keeps the existing `Ctrl+C, Enter` logic).

9. **Disabled state uses `:insensitive`.** Undo, redo and width buttons set `reactive = can_focus = false` plus the `insensitive` pseudo-class, which `_controlAt()` already treats as non-button (default cursor). The old `:disabled` pseudo-class goes away.

10. **Swatch dots keep MIRX colours.** Each `.mirx-dot-<name>` gradient ends at the exact annotation hex with a lighter start for the decorative sheen; checked rings use the same hue. The width dot sets `background-color` inline from the current hex and diameter `min(width, 16)`.

11. **Icons renamed to MIRX names.** The 16 SVGs move to `icons/tools/<name>-symbolic.svg` using MIRX naming (`select-move`, `rectangle`, `ellipse`, `marker` = numbered marker, `highlighter`, `pixelate`, `gradient` = prototype `contrast`, plus `copy`, `save`, `close`, `undo`, `redo`, `minus`, `plus`, `arrow`, `text`). The old 16 × 16 files are deleted; `ICON_FILES` lists exactly the new set; `ROW_GROUPS` is removed.

12. **CSS merge.** Lines 1–80 of `stylesheet.css` (old toolbar rules) are replaced by the prototype rules adapted to decision 10 and `:insensitive`; every other rule stays. No `var()`, nesting, `calc()`, `linear-gradient()`, `backdrop-filter`, `#rrggbbaa`, `hsl()` or multi-shadow `box-shadow`. Corner radius 30 px in `.mirx-glass`, `.mirx-glass-shadow` and `CORNER_RADIUS`.

13. **Adjustable glass.** Persist the integer `toolbar-translucency` (0–100, default 80). Both surfaces update their ACTOR-mode blur brightness from `0.42 × translucency / 80`. This is the contribution of the blurred screenshot against black, with the existing border, tint, shadow and foreground controls unchanged. The default preserves the original look and the maximum is constrained by the white-on-bright-background contrast requirement. Read the settings on each toolbar refresh.

14. **Perpendicular style bar.** Persist `toolbar-perpendicular` (false by default). Reorient the same style controls and their dividers into a vertical column, with the width dot above its label. The two glass surfaces are positioned independently inside a fixed-layout container, each with the same uniform scale. The main bar keeps the horizontal edge of the selection (below, else above, else inside near its lower edge). The vertical bar takes a vertical edge of the selection: right, else left, else inside the right edge, centred on the selection and clamped to the monitor. When both share a column the vertical bar stays clear of the main bar, which slides sideways if there is no vertical room. Tooltips face away from the selection (`right` for a right-hand bar, `left` for a left-hand one), flipping at the monitor boundary. All controls, callbacks, tool state and blur alignment are unchanged.

15. **Preferences preview.** A Toolbar page contains the boolean switch, percentage slider and a live GTK drawing-area preview using the same tool list, colour palette, icon files and glass-brightness mapping. Draw a synthetic smooth-colour wallpaper, with two rounded sample bars, so the preview is available in the separate preferences process and requires no screen capture. View the currently selected Enter action and saved annotation style. The preview is read-only and re-renders when relevant settings change. CPU drawing is limited to this small preferences widget; the capture toolbar and export remain GPU-rendered.

16. **Interaction animations.** Use Clutter actor transitions for a 150 ms opacity fade when the toolbar appears, with the style bar starting 30 ms after the main bar. Keep both glass surfaces at their computed positions and scales. Animate the swatch dot to 1.08 scale over 120 ms on hover, newly selected tool icons and swatch dots with a subtle 150 ms pop, and enabled button contents (including action pills) with a press scale of 0.92 and a 100 ms recovery. The button hit regions stay fixed. Animate the capped width dot over 120 ms inside a fixed-size slot. Stable values and toolbar repositioning do not restart transitions. Apply final values immediately when `St.Settings.get().enable_animations` is false. Keep click and keyboard action dispatch synchronous and preserve the existing export visibility restoration.

17. **Button highlight is an inline style.** St CSS is static, so `glassToolbar.js` sets `background-color: rgba(255, 255, 255, a)` inline from `buttonFill(toolbar-button-opacity)` on the width buttons (when enabled), the selected tool, the active gradient toggle and the Copy/Save pill. The alpha is recomputed on hover and pressed changes (+8, +16; pressed pill −8) and when the tool, gradient, primary action or setting changes. Disabled width buttons get no inline fill and keep the CSS `:insensitive` look.

18. **Ctrl select is an editor flag, not a tool change.** `Editor.ctrlSelect` is set while Control is held and cleared on release, focus loss, hide, text editing and busy. The `selecting` getter is `tool === 'select' || ctrlSelect`, so pointer routing reads one value. The active tool is not changed because `setTool()` clears the annotation selection, and the active tool must apply again on release.

## Input, rendering, scaling, export

- **Input:** the bars are reactive; the gap between them is not, so a press there reaches the overlay like any capture area. `_isControl()`/`_controlAt()` keep using `contains()` on the toolbar.
- **Rendering cost:** per bar, one actor shares the existing snapshot `ClutterContent` (no copy, no CPU readback) and an `ACTOR`-mode blur of the bar plus `2 × pad` (pad = 60 logical px). The previous `BACKGROUND` blur re-read the stage each frame; the new one only blurs a clipped region.
- **Scaling:** blur radius and pad multiply by the St scale factor; all CSS sizes are logical.
- **Export:** `withExportContent()` still hides the whole toolbar, including the backdrops.
- **Lifecycle:** backdrops reference only `capture.content`; `Overlay.destroy()` destroys the toolbar with the overlay actor. No timers or global signals are added.

## Risks / Trade-offs

- [Blur re-rendered on every pointer-motion repaint] → measure with `perf-log` motion timings in the nested session; if costly, freeze the blur actor between toolbar moves.
- [Shrink path (decision 6) is new, not in the prototype] → unit-test the offset/scale math; verify on a small nested window.
- [Fractional scale, multiple monitors, GPU/4K untested by the prototype] → listed as manual checks in tasks; left pending if unavailable.
- [Larger controls make the toolbar wider (~760 px top bar)] → shrink-to-fit covers small monitors.

## Migration Plan

The two new settings default to parallel bars and 80% translucency, preserving the initial Vidrio appearance for existing installations. No migration of annotation settings or captured data is needed. Rollback restores the old icons and module from version control.
