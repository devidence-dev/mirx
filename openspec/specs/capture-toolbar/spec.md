# capture-toolbar Specification

## Purpose

Defines the editing toolbar shown beside the capture selection: its two-row layout, icons, tooltips, tool hotkeys, primary action, scaling and glass look, and its exclusion from exported images.

## Requirements

### Requirement: The toolbar has two rows of separated groups

While a selection exists, the toolbar SHALL show two separate bars. In the default parallel mode the bars SHALL be stacked and horizontally centred on each other. The horizontal main bar SHALL hold the tools in this order: select/move, arrow, rectangle, ellipse, numbered marker, highlighter, pixelate, text; then undo and redo; then the actions. The style bar SHALL hold seven colour swatches, then width decrease, the width value and width increase, then the gradient toggle. Adjacent groups SHALL be separated by a 1 px divider with 10 px on each side. Controls inside a group SHALL be 4 px apart.

#### Scenario: Row 1 content and order
- **GIVEN** a selection exists
- **WHEN** the toolbar is shown
- **THEN** the top bar lists select/move, arrow, rectangle, ellipse, numbered marker, highlighter, pixelate and text, then undo and redo, then the non-Enter action, Cancel and the Enter action
- **AND** a divider separates the tools from undo and redo, and undo and redo from the actions

#### Scenario: Row 2 content and order
- **GIVEN** a selection exists
- **WHEN** the toolbar is shown
- **THEN** the bottom bar lists seven colour swatches, width decrease, the width value, width increase and the gradient toggle, with a divider between each pair of adjacent groups

#### Scenario: Two separate bars
- **WHEN** the toolbar is shown in parallel mode
- **THEN** the two bars are separate rounded surfaces 10 px apart, each centred on the other, and the capture is visible through the gap between them

#### Scenario: Perpendicular color bar
- **GIVEN** the perpendicular color bar setting is enabled
- **WHEN** the toolbar is shown
- **THEN** the main bar remains horizontal and the style bar is vertical, aligned to its right end with a 10 px gap between them
- **AND** the width indicator keeps its dot and horizontal text, with the dot above the text
- **AND** all tools, swatches, width controls and actions retain their behavior

#### Scenario: Spacing
- **WHEN** the toolbar is shown
- **THEN** two controls of one group are 4 px apart and the last control of a group is 10 px from a 1 px divider that is 10 px from the first control of the next group

#### Scenario: No persistent tool label
- **WHEN** the pointer rests over no control
- **THEN** the toolbar shows no text line under the tools

### Requirement: Controls are large, round-cornered and show their state

Tool, undo, redo, width, gradient, Cancel and the non-Enter action buttons SHALL be 42 px circles with 21 px icons. Colour swatches SHALL be exact 30 px circles whose filled dot shows the annotation colour. The width value SHALL be shown as text, preceded by a dot in the current colour whose diameter follows the width up to 16 px, between its two buttons. A tool button SHALL look checked exactly when it is the editor's current tool, so none does when the capture opens. The current colour and an enabled gradient toggle SHALL look checked, and hover, pressed and disabled states SHALL differ from the normal state.

#### Scenario: Control sizes
- **WHEN** the toolbar is shown on a 100% monitor
- **THEN** each icon button measures 42 × 42 px with a 21 px icon and each swatch measures 30 × 30 px

#### Scenario: Active tool and colour are marked
- **GIVEN** the rectangle tool and the blue swatch are current
- **WHEN** the toolbar updates
- **THEN** the rectangle button has the translucent white checked fill with a 1px white border and a white icon, the blue swatch shows a coloured ring, and no other tool or swatch does

#### Scenario: Swatches are circles
- **WHEN** the toolbar is shown
- **THEN** each swatch has equal width and height of 30 px and is fully round, and its dot ends in the exact annotation colour of that swatch: Red `#ff0000`, Yellow `#ffcc00`, Green `#00cc66`, Blue `#0088ff`, Violet `#cc55ff`, White `#ffffff`, Black `#000000`

#### Scenario: Width value shows colour and size
- **GIVEN** the current colour is Blue and the width is 5
- **WHEN** the toolbar updates
- **THEN** the width value reads `5 px` and its dot is blue with a 5 px diameter
- **AND** at width 30 the dot is 16 px and the text reads `30 px`

#### Scenario: Width buttons stay within the width range
- **GIVEN** a drawing tool is current
- **WHEN** I press width increase at 30 or width decrease at 1
- **THEN** the width stays 30 or 1, and each press otherwise changes the width by exactly 1

#### Scenario: Width buttons disabled with nothing to size
- **GIVEN** no tool is chosen and no annotation is selected
- **WHEN** the toolbar updates
- **THEN** width decrease and increase look disabled, do not react to clicks and cannot take keyboard focus

#### Scenario: No tool highlighted at start
- **WHEN** a new capture opens and a selection exists
- **THEN** no tool button looks checked and the editor is idle: dragging inside the selection does nothing and annotations cannot be selected or moved, while the eight selection handles still resize the selection

#### Scenario: Select/move is checked only when chosen
- **GIVEN** no tool button looks checked
- **WHEN** I click select/move or press V
- **THEN** select/move looks checked, dragging inside the selection moves it, and annotations can be selected, moved and resized
- **AND** choosing arrow instead unchecks select/move and checks arrow

#### Scenario: Toolbar updates do not change editor state
- **GIVEN** an annotation is selected with the select/move tool
- **WHEN** the toolbar refreshes its checked tool, colour, width and gradient
- **THEN** the selection, tool, style and undo history are unchanged

#### Scenario: Hover and pressed feedback
- **WHEN** the pointer moves over a button and I press it
- **THEN** the button looks different when hovered and again when pressed

### Requirement: Idle and Select and move are different editor states

While idle (no tool), only the eight selection handles SHALL act inside a completed selection: they resize it. Moving the selection, and selecting, moving, resizing, restyling or deleting an annotation, SHALL require the Select and move tool. Drawing tools SHALL behave as before. Choosing any tool, including idle, SHALL clear the annotation selection.

#### Scenario: Idle drag inside does nothing
- **GIVEN** a selection with annotations exists and no tool is chosen
- **WHEN** I drag inside the selection or on an annotation
- **THEN** the selection does not move and no annotation is selected or moved

#### Scenario: Idle handle still resizes
- **GIVEN** no tool is chosen
- **WHEN** I drag a selection handle
- **THEN** the selection is resized

#### Scenario: Select and move enables editing
- **GIVEN** no tool is chosen
- **WHEN** I press V and drag inside the selection
- **THEN** the selection moves, and a click on an annotation selects it

#### Scenario: Keyboard nudge in idle
- **GIVEN** no tool is chosen and a selection exists
- **WHEN** I press an arrow key
- **THEN** the selection moves by one step

#### Scenario: Other shortcuts do not depend on the tool
- **WHEN** no tool is chosen, or any tool
- **THEN** choosing an area, window or monitor before a selection, Ctrl+A, undo, redo, Enter and Escape work as before, and Delete acts only on a selected annotation, which needs Select and move

### Requirement: Icons form one symbolic set with a clear select/move icon

Every tool, undo, redo, width, gradient, Copy, Save and Cancel icon SHALL come from one shipped set drawn on a 24 × 24 grid with filled shapes only, so the Shell recolours them like text. The select/move tool SHALL use a four-way move-arrows icon. The gradient toggle SHALL use a half-filled circle icon. No control SHALL use a text glyph or a theme icon as its icon.

#### Scenario: Select/move icon
- **WHEN** the toolbar is shown
- **THEN** the select/move button shows a four-way arrows icon and no ↖ glyph

#### Scenario: Icons follow the control colour
- **WHEN** a button is hovered, checked or disabled
- **THEN** its icon takes the foreground colour of that state

#### Scenario: Shipped icons only
- **WHEN** the extension package is inspected
- **THEN** every toolbar icon file is a filled symbolic SVG with a `0 0 24 24` view box, and no toolbar icon is looked up in the icon theme

### Requirement: Tooltips show the name and the shortcut

Hovering or keyboard-focusing a toolbar control for 300 ms SHALL show a tooltip formatted as `Name (Shortcut)`, for example `Rectangle (R)` or `Undo (Ctrl+Z)`. A control without a shortcut SHALL show its name only. The tooltip SHALL fade in over about 150 ms and out over about 100 ms, stay on the screen of the toolbar and never take input.

#### Scenario: Tool tooltip
- **WHEN** the pointer rests on the rectangle button for 300 ms
- **THEN** a tooltip reads `Rectangle (R)`

#### Scenario: Action tooltips
- **WHEN** the pointer rests on undo, redo and Cancel
- **THEN** the tooltips read `Undo (Ctrl+Z)`, `Redo (Ctrl+Shift+Z)` and `Cancel (Esc)`

#### Scenario: Control without a shortcut
- **WHEN** the pointer rests on a colour swatch for 300 ms
- **THEN** the tooltip shows only the colour name, such as `Red`

#### Scenario: No tooltip for a quick pass
- **WHEN** the pointer crosses a button and leaves within 300 ms
- **THEN** no tooltip appears

#### Scenario: Tooltip near a screen edge
- **GIVEN** the toolbar sits at the edge of the monitor
- **WHEN** a tooltip is shown for the nearest button
- **THEN** the tooltip lies fully inside that monitor

### Requirement: Tooltips end cleanly and are never exported

A tooltip SHALL hide when the pointer leaves its control, when a control is pressed, when a key is pressed, when the toolbar hides, when an export starts and when the capture closes. A pending tooltip timer SHALL NOT fire after any of these. The tooltip SHALL NOT appear in any exported image.

#### Scenario: Pointer leaves
- **GIVEN** a tooltip is visible
- **WHEN** the pointer leaves the button
- **THEN** the tooltip fades out and is hidden

#### Scenario: Click hides it
- **GIVEN** a tooltip is visible
- **WHEN** I click the button
- **THEN** the tooltip is hidden and does not reappear until the pointer re-enters

#### Scenario: Capture closes while a tooltip is pending
- **GIVEN** the pointer entered a button less than 300 ms ago
- **WHEN** the capture closes
- **THEN** no tooltip appears afterwards and no error is logged

#### Scenario: Export with a visible tooltip
- **GIVEN** a tooltip is visible
- **WHEN** I export the capture
- **THEN** neither the tooltip nor the toolbar appears in the image, and both are restored if the export fails

### Requirement: Single keys select tools

While a selection exists, pressing V, A, R, E, N, H, P or T without Ctrl, Alt or Super SHALL select, respectively, select/move, arrow, rectangle, ellipse, numbered marker, highlighter, pixelate or text. The letter SHALL match in either case. Each tooltip SHALL show its key.

#### Scenario: Select a tool by key
- **GIVEN** a selection exists and no text is being edited
- **WHEN** I press R
- **THEN** the rectangle tool becomes active and its button looks checked

#### Scenario: Case does not matter
- **GIVEN** a selection exists
- **WHEN** I press Shift+E or have Caps Lock on and press E
- **THEN** the ellipse tool becomes active

#### Scenario: Back to select/move
- **GIVEN** the arrow tool is active
- **WHEN** I press V
- **THEN** the select/move tool becomes active and its button looks checked

### Requirement: Tool keys never interfere with typing or other shortcuts

Tool keys SHALL do nothing while text is being edited, while there is no selection, during a drag, during an export, and when Ctrl, Alt or Super is held. Ctrl+A, Ctrl+C, Ctrl+S, Ctrl+Z, Ctrl+Shift+Z, Delete, Enter, Escape and the arrow keys SHALL keep their current meaning.

#### Scenario: Typing text
- **GIVEN** I am editing a text annotation
- **WHEN** I type `rectangle`
- **THEN** the characters enter the text and the tool does not change

#### Scenario: No selection
- **GIVEN** no selection exists
- **WHEN** I press R
- **THEN** nothing changes

#### Scenario: Ctrl+A still selects the monitor
- **GIVEN** the overlay is open
- **WHEN** I press Ctrl+A
- **THEN** the monitor under the pointer is selected and the arrow tool is not chosen

#### Scenario: Ctrl+Z still undoes
- **GIVEN** a selection exists
- **WHEN** I press Ctrl+Z
- **THEN** the last change is undone and the tool does not change

#### Scenario: During a drag
- **GIVEN** I am dragging an annotation
- **WHEN** I press A
- **THEN** the tool does not change

### Requirement: The Enter action is the one suggested action

The action that Enter runs, set by the `enter-action` setting (copy by default), SHALL be a light glass pill (translucent white fill, 1px white border, white text and icon) with its icon and its name ("Copy" or "Save") as the last control of the top bar. The other action SHALL be a 42 px icon button before Cancel. Cancel SHALL be a ✕ icon button with the accessible name "Cancel". Each action SHALL keep its accessible name and tooltip. At most one action SHALL look suggested.

#### Scenario: Default
- **GIVEN** `enter-action` is `copy`
- **WHEN** the toolbar is shown
- **THEN** the top bar ends with a Save icon button, Cancel, and a light glass "Copy" pill

#### Scenario: Save configured
- **GIVEN** `enter-action` is `save`
- **WHEN** the toolbar is shown
- **THEN** the top bar ends with a Copy icon button, Cancel, and a light glass "Save" pill

#### Scenario: Setting changes while the editor is open
- **GIVEN** the editor is open with Copy suggested
- **WHEN** `enter-action` changes to `save`
- **THEN** the next toolbar update shows the "Save" pill and a Copy icon button

#### Scenario: Tooltips name the shortcut
- **WHEN** I hover the suggested action
- **THEN** its tooltip includes both its shortcut and Enter, such as `Copy (Ctrl+C, Enter)`, while the other action shows only its own shortcut

#### Scenario: Actions are icon buttons
- **WHEN** the toolbar is shown
- **THEN** the non-Enter action and Cancel are 42 × 42 px icon buttons with 21 px icons and no text, and the Enter action is a 42 px high light glass pill with an 18 px icon and its name

#### Scenario: Pill and icon buttons run the same actions
- **WHEN** I click the pill, the other action button or Cancel
- **THEN** the capture is copied, saved or closed exactly as with Ctrl+C, Ctrl+S, Enter or Escape

#### Scenario: Cancel
- **WHEN** I click the ✕ button
- **THEN** the capture closes without exporting

### Requirement: The toolbar scales with the display and the text size

All toolbar sizes SHALL be logical pixels, so they grow with the monitor scale. The toolbar SHALL be clipped to the monitor by shrinking uniformly, never by growing, and its blurred background SHALL stay aligned with the capture behind it when shrunk. Labels SHALL stay unclipped when the text scaling factor is raised.

#### Scenario: 100% and 200% monitors
- **WHEN** the toolbar is shown on a 100% monitor and on a 200% monitor
- **THEN** it has the same logical size on both and twice the physical size on the 200% monitor

#### Scenario: Fractional scale of about 133%
- **WHEN** the toolbar is shown at about 133%
- **THEN** icons, dividers and the bar borders look crisp and not doubled

#### Scenario: Large text
- **GIVEN** the text scaling factor is 1.5
- **WHEN** the toolbar is shown
- **THEN** the width value and the pill label are not clipped and the icons keep their size

#### Scenario: Small monitor
- **GIVEN** the toolbar is wider than the monitor minus 24 px
- **WHEN** it is placed
- **THEN** it shrinks uniformly to fit, stays fully on the monitor, and the blur behind each bar still matches the capture content under it

### Requirement: Controls are accessible

Every control SHALL be at least 24 × 24 px, SHALL keep an accessible name, and SHALL show a visible focus ring while focused with the keyboard. Icons SHALL keep a contrast of at least 3:1 against the toolbar background, whatever the captured content.

#### Scenario: Focus ring
- **WHEN** I tab to a toolbar button
- **THEN** a visible ring surrounds it and differs from the hover look

#### Scenario: Accessible names
- **WHEN** the toolbar is inspected with the accessibility tree
- **THEN** every button has a non-empty name, including icon-only buttons and swatches

#### Scenario: Bright capture behind the toolbar
- **GIVEN** the toolbar lies over a pure white area of the capture
- **WHEN** the toolbar is shown
- **THEN** its icons have a contrast of at least 3:1 with the toolbar background

### Requirement: The toolbar and its tooltip leave nothing behind and no pixels in exports

Exported images SHALL NOT include the toolbar, its dividers or its tooltip. When the capture closes, the toolbar, the tooltip, their timers and their signal connections SHALL be removed.

#### Scenario: Exported image
- **GIVEN** the toolbar is visible with a tooltip
- **WHEN** I copy or save the capture
- **THEN** the image holds only the selection and its annotations

#### Scenario: Close and reopen
- **WHEN** I close the capture and open it again
- **THEN** exactly one toolbar and no tooltip exists, and no timer of the old toolbar fires

### Requirement: Each toolbar bar is glass over the frozen capture

Each bar SHALL be a fully rounded surface (30 px corner radius) with a thin light border, a soft shadow and a darkened blur of the frozen capture directly behind it, at a blur radius that scales with the display scale. The blur SHALL be clipped to the rounded corners. The blur SHALL show only the screenshot, never the dimming, frame, handles, annotations or other overlay UI.

#### Scenario: Glass look
- **WHEN** the toolbar is shown over the frozen screenshot
- **THEN** the capture behind each bar is blurred and darkened, and each bar has round ends, a light border and a shadow

#### Scenario: Corners stay clean
- **WHEN** a bar lies over a bright, high-contrast area of the capture
- **THEN** no blurred content shows outside the rounded corners

#### Scenario: Blur follows the selection
- **WHEN** I move or resize the selection and the toolbar moves
- **THEN** the blur behind each bar keeps showing the capture content currently under that bar

#### Scenario: Blur radius follows the scale
- **WHEN** the toolbar is built on a 200% display
- **THEN** its blur radius is twice that on a 100% display

#### Scenario: Legible over a white capture
- **GIVEN** a bar lies over a pure white area of the capture
- **WHEN** the toolbar is shown
- **THEN** its white icons keep a contrast of at least 3:1 with the bar background

### Requirement: Undo and redo show whether they can act

Undo SHALL look disabled, ignore clicks and refuse keyboard focus while there is nothing to undo; redo SHALL do the same while there is nothing to redo. Both SHALL update after every change to the history. Ctrl+Z and Ctrl+Shift+Z SHALL behave as before.

#### Scenario: New capture
- **WHEN** a capture opens and a selection exists
- **THEN** undo and redo both look disabled

#### Scenario: After drawing
- **GIVEN** no annotation exists
- **WHEN** I draw an arrow
- **THEN** undo looks enabled and redo looks disabled

#### Scenario: After undo and redo
- **GIVEN** I drew one arrow
- **WHEN** I click undo
- **THEN** undo looks disabled and redo looks enabled
- **AND** after Ctrl+Shift+Z undo looks enabled and redo looks disabled

#### Scenario: Disabled button ignores clicks
- **GIVEN** redo looks disabled
- **WHEN** I click redo
- **THEN** nothing changes and the pointer shows the default cursor, not the button cursor

### Requirement: The toolbar is placed beside the selection on its monitor

In parallel mode, the toolbar SHALL be horizontally centred on the selection and placed 12 px below it. If it does not fit, try 12 px above, then inside, 12 px above the selection or monitor bottom, whichever is higher. Both layouts SHALL stay at least 12 px from the monitor edges and be placed again when the selection or layout changes.

#### Scenario: Room below
- **GIVEN** parallel mode and a small selection in the middle of the monitor
- **WHEN** the toolbar is shown
- **THEN** it is centred on the selection, 12 px below it

#### Scenario: No room below
- **GIVEN** parallel mode and a selection that ends near the bottom of the monitor
- **WHEN** the toolbar is shown
- **THEN** it is centred on the selection, 12 px above it

#### Scenario: Whole monitor selected
- **WHEN** the selection covers the whole monitor
- **THEN** the toolbar is shown inside the selection, 12 px above the bottom edge of the monitor

#### Scenario: Selection near a side edge
- **GIVEN** a selection touching the left edge of the monitor
- **WHEN** the toolbar is shown
- **THEN** its left edge is 12 px from the monitor's left edge

#### Scenario: Selection changes
- **WHEN** I move, resize or replace the selection
- **THEN** the toolbar is placed again for the new selection in the same frame

#### Scenario: No selection
- **WHEN** no selection exists
- **THEN** the toolbar is hidden

### Requirement: Perpendicular placement fits the monitor

In perpendicular mode, the main bar SHALL be horizontally centred on the selection and prefer placement below, then above, then inside. The vertical style bar SHALL be placed beside the selection on its right edge, else its left edge, else inside the right edge, vertically centred on the selection and clamped to the monitor. Both bars SHALL share one uniform scale and SHALL NOT overlap when space allows.

#### Scenario: Selection with room on the right
- **GIVEN** perpendicular mode and a selection with space to its right
- **THEN** the style bar is 12 px right of the selection, centred vertically, and the main bar is below the selection

#### Scenario: Selection against the right edge
- **GIVEN** perpendicular mode and no room right of the selection
- **THEN** the style bar is 12 px left of the selection

#### Scenario: Whole monitor in perpendicular mode
- **WHEN** the entire monitor is selected in perpendicular mode
- **THEN** the main bar is 12 px above the monitor bottom and the style bar is 12 px inside the right edge, clear of the main bar

### Requirement: Toolbar appearance is configurable

The Toolbar preferences page SHALL provide a perpendicular color bar switch and a 0–100% translucency slider. The settings SHALL persist locally, defaulting to parallel layout and 80% translucency. The slider SHALL control the contribution of the blurred frozen capture to both glass surfaces while keeping foreground controls fully visible and legible.

#### Scenario: Default appearance
- **GIVEN** an existing or new installation with no toolbar preferences set
- **WHEN** I open a capture and select an area
- **THEN** the toolbar shows two parallel bars with the original glass appearance

#### Scenario: Adjust translucency
- **WHEN** I move the translucency slider from 0% toward 100%
- **THEN** the preview background increasingly reveals its sample backdrop while the icons remain visible
- **AND** the next capture uses the same setting on both bars

#### Scenario: Choose the perpendicular layout
- **WHEN** I enable the perpendicular color bar switch
- **THEN** the preview shows a horizontal main bar with a vertical style bar at its right end
- **AND** the next capture uses that layout and fits both bars on the selection monitor
- **AND** disabling the switch restores the parallel layout

#### Scenario: Change appearance while editing
- **GIVEN** a selection and an annotation exist
- **WHEN** the translucency or perpendicular setting changes and the toolbar refreshes
- **THEN** both surfaces update without changing the annotation, selection, tool or undo history

### Requirement: Toolbar preferences show a live preview

The Toolbar preferences page SHALL show a read-only preview of both glass bars on a synthetic background that updates as the translucency slider, perpendicular switch or Enter action changes.

#### Scenario: Live preview
- **WHEN** I adjust the slider or toggle the perpendicular layout
- **THEN** the preview immediately depicts the selected translucency and layout using the bundled icons

### Requirement: Toolbar interaction animations respect system preferences

The capture toolbar SHALL use short Clutter actor animations for appearance and control feedback when system animations are enabled. The glass surfaces SHALL retain their computed position, scale and backdrop alignment throughout the transitions. Control actions SHALL take effect immediately.

#### Scenario: Toolbar appears
- **WHEN** a selection first makes the toolbar visible
- **THEN** the main bar fades in over 150 ms and the style bar fades in over 150 ms starting 30 ms later
- **AND** repeated refreshes and repositioning of the visible toolbar do not restart the entrance

#### Scenario: Control feedback
- **WHEN** I hover a colour swatch, choose a tool or colour, or press an enabled button
- **THEN** the swatch dot scales to 1.08 on hover and returns on leave over 120 ms, newly selected tool icons and colour dots give a subtle 150 ms pop, and button contents compress to 0.92 and recover over 100 ms
- **AND** button hit regions stay fixed and disabled controls remain stationary

#### Scenario: Width changes
- **WHEN** the displayed width changes
- **THEN** the dot transitions to the new capped diameter over 120 ms while the width text updates immediately and the toolbar geometry stays stable

#### Scenario: System animations disabled
- **GIVEN** the system animation preference is disabled
- **WHEN** the toolbar appears or an interactive state changes
- **THEN** all feedback immediately reaches its final state without a delayed entrance or animated scaling

### Requirement: Holding Ctrl selects annotations with any tool

While Control is held, pointer presses SHALL select, move and resize annotations whatever the active tool is, without changing the active tool. The cursor SHALL be the select cursor. A Ctrl+click on empty space inside the selection SHALL deselect and draw nothing. Releasing Control SHALL deselect and return drawing to the active tool, except when the Select and move tool is active, where the selection SHALL be kept. A drag in progress when Control is released SHALL finish first and deselect on pointer release. Clicking a toolbar button while Control is held SHALL NOT end the mode. The mode SHALL end when the overlay loses keyboard focus, hides, starts text editing or becomes busy.

#### Scenario: Ctrl selects over another tool
- **GIVEN** the rectangle tool is active and an arrow exists
- **WHEN** I hold Ctrl and click the arrow
- **THEN** the arrow is selected, the rectangle button stays checked and the cursor is the select cursor

#### Scenario: Ctrl click on empty space draws nothing
- **GIVEN** Ctrl is held over the rectangle tool with an annotation selected
- **WHEN** I click empty space inside the selection
- **THEN** the annotation is deselected and no rectangle is drawn

#### Scenario: Releasing Ctrl returns to the active tool
- **GIVEN** an arrow is selected with Ctrl held over the rectangle tool
- **WHEN** I release Ctrl
- **THEN** the arrow is deselected and dragging draws a rectangle again

#### Scenario: Releasing Ctrl keeps the selection with Select
- **GIVEN** the Select and move tool is active and an arrow is selected
- **WHEN** I hold and then release Ctrl
- **THEN** the arrow stays selected

#### Scenario: Releasing Ctrl during a drag
- **GIVEN** I am dragging an annotation with Ctrl held
- **WHEN** I release Ctrl before releasing the pointer
- **THEN** the drag finishes and the annotation is deselected when the pointer is released

#### Scenario: Toolbar clicks keep the mode
- **GIVEN** Ctrl is held
- **WHEN** I click a toolbar button
- **THEN** the Ctrl mode stays active

#### Scenario: Mode ends on focus loss, hide, text editing or busy
- **GIVEN** Ctrl is held
- **WHEN** the overlay loses keyboard focus, is hidden, starts text editing or becomes busy
- **THEN** the Ctrl mode ends and the active tool applies again

### Requirement: Moving or resizing the capture box is one undo step

Moving or resizing the selection by dragging SHALL be one undo step. Ctrl+Z SHALL restore the previous rectangle and Ctrl+Shift+Z SHALL reapply it. Arrow-key nudges of the selection SHALL NOT be undoable.

#### Scenario: Undo a drag move
- **GIVEN** I moved the selection by dragging it
- **WHEN** I press Ctrl+Z
- **THEN** the selection returns to its previous rectangle
- **AND** Ctrl+Shift+Z moves it back

#### Scenario: Undo a drag resize
- **GIVEN** I resized the selection with a handle
- **WHEN** I press Ctrl+Z
- **THEN** the selection returns to its size before the drag in one step

#### Scenario: Arrow nudge is not undoable
- **GIVEN** I nudged the selection with the arrow keys
- **WHEN** I press Ctrl+Z
- **THEN** the nudge is not reverted and the previous recorded step is undone instead

### Requirement: Button highlight is configurable

The `toolbar-button-opacity` setting (integer 0–100, default 28) SHALL set the white fill opacity of the width decrease and increase buttons, the selected tool button, the active gradient toggle and the Copy or Save pill. Hover SHALL raise that fill by 8 points and pressed SHALL raise it by 16 points; a pressed Copy or Save pill SHALL lower it by 8 points instead. Disabled width buttons SHALL keep their disabled look. The Toolbar preferences page SHALL show a "Button highlight" slider below "Glass translucency", with a Default mark at 28 and a magnetic stop that snaps values within 2 points of 28 to 28, and its preview SHALL reflect the value.

#### Scenario: Default highlight
- **GIVEN** no button highlight value is saved
- **WHEN** a tool is selected and the width decrease button is enabled
- **THEN** their white fill is at 28% opacity

#### Scenario: Hover and pressed fill
- **WHEN** I hover and then press an enabled width decrease button
- **THEN** its fill is 36% on hover and 44% while pressed
- **AND** a pressed Copy or Save pill fills at 20%

#### Scenario: Disabled width buttons
- **GIVEN** no tool is chosen and no annotation is selected
- **WHEN** the toolbar updates
- **THEN** width decrease and increase keep their disabled look and show no highlight fill

#### Scenario: Magnetic default in preferences
- **WHEN** I move the Button highlight slider to any value from 26 to 30
- **THEN** the slider stops at 28

#### Scenario: Preview reflects the value
- **WHEN** I change the Button highlight slider
- **THEN** the preview buttons show the new fill opacity
