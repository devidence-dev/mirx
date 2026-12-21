# Spec Delta

## MODIFIED Requirements

### Requirement: Movable things show the move cursor

With the select/move tool, the cursor SHALL be the move cross over an annotation that a press would select and move, and over the empty interior of the selection. Over the handle of a selected annotation it SHALL be that handle's resize cursor, or the move cross for an arrow endpoint or bend handle. Outside the selection it SHALL be the default arrow.

#### Scenario: Inside the selection
- **GIVEN** the select/move tool is active and no annotation is under the pointer
- **WHEN** the pointer is inside the selection
- **THEN** the cursor is the move cross

#### Scenario: Over an annotation
- **GIVEN** the select/move tool is active
- **WHEN** the pointer is over a rectangle outline, an arrow or a marker
- **THEN** the cursor is the move cross

#### Scenario: Inside a rectangle outline but not on it
- **GIVEN** the select/move tool is active and a rectangle outline is drawn
- **WHEN** the pointer is in the hollow middle of the rectangle
- **THEN** the cursor is the move cross because a press would move the selection

#### Scenario: Outside the selection
- **GIVEN** a selection exists
- **WHEN** the pointer is outside it, off every handle
- **THEN** the cursor is the default arrow

#### Scenario: Arrow endpoint
- **GIVEN** an arrow is selected
- **WHEN** the pointer is over its tail or head
- **THEN** the cursor is the move cross

#### Scenario: Arrow bend handle
- **GIVEN** an arrow is selected
- **WHEN** the pointer moves over its midpoint bend handle
- **THEN** the move cross appears and a drag adjusts the curvature

### Requirement: Handles are round, visible and easy to grab

Selection handles and annotation handles SHALL be 10 px white circles with a blue border and a soft shadow, centred on the point they control. The arrow bend handle SHALL use the same size and outline with a blue centre to distinguish it from endpoints. Every handle SHALL be grabbable within at least 16 px around its centre, and the cursor and the press SHALL use the same area.

#### Scenario: Handle look
- **GIVEN** a selection exists
- **WHEN** the handles are shown
- **THEN** each selection handle is a 10 px white circle with a blue border and a soft shadow, centred on a corner or edge midpoint

#### Scenario: Grab near the handle
- **WHEN** I press 7 px from a handle centre horizontally and vertically
- **THEN** the handle is grabbed

#### Scenario: Annotation handles
- **GIVEN** a rectangle is selected with the select tool
- **WHEN** its handles are shown
- **THEN** they look like the selection handles and have the same grab area

#### Scenario: Handles hidden in exports
- **WHEN** I export the capture
- **THEN** no handle appears in the image

#### Scenario: Overlapping handles on a tiny selection
- **GIVEN** the selection is smaller than 16 px wide
- **WHEN** the pointer is between two handle centres
- **THEN** the nearer handle is grabbed and shows its resize cursor

#### Scenario: Arrow midpoint handle
- **GIVEN** a straight or curved arrow is selected
- **WHEN** its handles are shown
- **THEN** the two endpoints retain the standard handle appearance and the midpoint handle has a blue centre and the same grab area
