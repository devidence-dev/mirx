## ADDED Requirements

### Requirement: Annotation body hit targets follow the visible shape

Clicking an annotation with Select and move SHALL use the visible shape and selection clip, with the topmost matching annotation taking precedence. Cursor feedback and pointer actions SHALL use consistent hit targets.

#### Scenario: Click an arrowhead

- **GIVEN** a thick arrow with an exposed head wing inside the selection
- **WHEN** the user clicks the wing away from the shaft
- **THEN** the arrow is selected and may be moved

#### Scenario: Click outside a narrow ellipse

- **GIVEN** a wide, shallow ellipse and an empty point well outside its stroke
- **WHEN** the user clicks the empty point
- **THEN** the ellipse is not selected

#### Scenario: Click a clipped annotation

- **GIVEN** an annotation that extends beyond the selection after adjusting the crop
- **WHEN** the user clicks its clipped body outside the selection
- **THEN** the annotation is not selected by that body hit

### Requirement: Area annotations require positive dimensions

Creating an ellipse, rectangle, highlighter or pixelated area SHALL require positive dimensions in both axes. A gesture that creates no drawable area SHALL leave annotation history intact. Resizing an existing area annotation SHALL preserve a drawable area.

#### Scenario: Draw a horizontal or vertical line with an area tool

- **WHEN** the user completes a drag with an area tool that has zero width or height
- **THEN** no annotation is created and no undo entry is added

### Requirement: Undo and redo preserve editing state efficiently

Each completed annotation edit SHALL be undoable and redoable as one gesture, retaining annotation contents and stacking order. Stored history SHALL grow with the records changed by edits and avoid retaining a full independent copy of every annotation for each gesture.

#### Scenario: Undo and redo marker creation and deletion

- **GIVEN** multiple markers and other annotations
- **WHEN** the user deletes a marker, undoes the deletion and redoes it
- **THEN** the original marker order, visual style and derived numbering are restored by undo and the deletion is restored by redo
