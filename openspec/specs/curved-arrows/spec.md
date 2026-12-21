# curved-arrows Specification

## Purpose

Allow users to place and bend arrows around screenshot content with a single editable midpoint, while keeping fast straight-arrow creation and matching on-screen and exported shapes.

## Requirements

### Requirement: Arrows have one editable bend

The Arrow tool SHALL create a straight arrow by dragging from tail to tip. Selecting an arrow with Select and move SHALL reveal its two endpoints and a midpoint bend handle, distinguished by a blue centre and a "Drag to bend" hint. Dragging the bend handle perpendicular to the line between the endpoints SHALL curve the shaft smoothly in either direction. Returning the handle to the straight line SHALL straighten the arrow.

#### Scenario: Bend a straight arrow
- **GIVEN** a straight arrow is selected with Select and move
- **WHEN** the user drags its midpoint handle to either side of the line
- **THEN** the arrow bends toward the handle, follows its motion live and keeps both endpoints fixed
- **AND** the head points along the tangent at the tip

#### Scenario: Straighten a curved arrow
- **GIVEN** a curved arrow is selected
- **WHEN** the user brings the bend handle back to the line between its endpoints
- **THEN** the original straight shaft and head direction are restored

### Requirement: Curvature remains editable with the existing tool

Moving a curved arrow SHALL translate the whole shape. Dragging either endpoint SHALL keep the other endpoint fixed and preserve the bend relative to the new direction. Handle grabs SHALL preserve the initial offset. When hit areas overlap, the nearest handle SHALL be selected consistently. A resize SHALL NOT collapse both endpoints into the same point.

#### Scenario: Move and resize a curved arrow
- **GIVEN** an arrow with a bend to one side
- **WHEN** the user moves it and then drags an endpoint
- **THEN** the shaft, bend handle and head move together during translation
- **AND** the bend remains on the same relative side while resizing changes the head direction

#### Scenario: Click without dragging
- **WHEN** the user presses and releases a midpoint handle slightly off its centre without moving
- **THEN** the curve does not jump or add an undo entry

### Requirement: Curve edits follow annotation history and styling

A completed bend, move or endpoint edit SHALL be a single undoable change. Undo and redo SHALL reproduce the corresponding shape, style and stacking order. Curved arrows SHALL support the existing width, colour and gradient controls and deletion.

#### Scenario: Undo and redo bending
- **GIVEN** a previously straight arrow
- **WHEN** its midpoint is dragged through several positions and released, then Undo and Redo are used
- **THEN** Undo restores the straight arrow in one step
- **AND** Redo restores its final curve with the same width and colour

### Requirement: Curved arrow hit targets follow the visible shaft and head

Selecting a curved arrow SHALL use the visible shaft and head wings with existing stroke tolerance and selection clipping. Cursor feedback and press targets SHALL agree, and topmost matching annotations SHALL take precedence for body hits.

#### Scenario: Hit the curved shaft
- **GIVEN** a curved arrow whose shaft is well away from its straight chord
- **WHEN** the user clicks the shaft and then clicks the empty area near the chord
- **THEN** the shaft is selectable and the empty area does not count as an arrow body hit

### Requirement: Curved arrows render consistently on screen and in exports

Curved arrows SHALL be GPU rendered with smooth constant-width shafts, tangent-aligned heads and the existing tail-to-tip gradient when enabled. PNG, JPG and clipboard outputs SHALL match the overlay within the selection at integer and fractional display scales, including when the curve extends outside the crop. Editing handles and hints SHALL be excluded.

#### Scenario: Export a wide gradient curve at fractional scale
- **GIVEN** a thick gradient arrow whose curve and head extend beyond the original endpoint box on a fractional-scale monitor
- **WHEN** the user copies or saves the capture
- **THEN** the visible shaft and head have the same smooth edges, colours, position and thickness in the image as on screen
- **AND** only the portion inside the selection is exported, without editing decorations
