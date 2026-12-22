# annotation-width-scroll Specification

## Purpose

Lets users adjust the width of a selected annotation with the mouse wheel, so fine size changes need no toolbar clicks, while keeping width within its existing range and undoable in sensible steps.

## Requirements

### Requirement: Scroll adjusts the selected annotation's width

While an annotation is selected and Select and move is active or Ctrl is held, a vertical scroll step SHALL change that annotation's width by one unit: scrolling up increases it and scrolling down decreases it. Horizontal scrolling SHALL NOT change width.

#### Scenario: Scroll up thickens a selected arrow
- **GIVEN** an arrow with width 3 px is selected with Select and move
- **WHEN** the user scrolls up by one wheel notch over the capture
- **THEN** the arrow width becomes 4 px and the arrow is redrawn at 4 px

#### Scenario: Scroll down thins a selected arrow with Ctrl held
- **GIVEN** an arrow with width 3 px is selected and Ctrl is held while a drawing tool is active
- **WHEN** the user scrolls down by one wheel notch
- **THEN** the arrow width becomes 2 px

#### Scenario: Horizontal scroll is ignored
- **GIVEN** a selected annotation with width 3 px
- **WHEN** the user scrolls horizontally
- **THEN** the width remains 3 px

### Requirement: Width stays within its valid range

Scrolling SHALL keep the selected annotation's width between 1 and 30 inclusive. A scroll step that would leave this range SHALL leave the width at the limit and SHALL NOT create an undo entry.

#### Scenario: Upper limit
- **GIVEN** a selected rectangle with width 30 px
- **WHEN** the user scrolls up
- **THEN** the width remains 30 px and the undo history is unchanged

#### Scenario: Lower limit
- **GIVEN** a selected marker with width 1 px
- **WHEN** the user scrolls down
- **THEN** the width remains 1 px and the undo history is unchanged

### Requirement: Smooth scrolling produces whole steps

Smooth or touchpad scrolling SHALL accumulate fractional scroll distance and apply one width step for each whole unit accumulated. Movement SHALL NOT be lost when it is smaller than one unit, and the accumulated remainder SHALL reset when the selection changes.

#### Scenario: Small touchpad movements accumulate
- **GIVEN** a selected ellipse with width 5 px
- **WHEN** the user produces several small upward touchpad movements that together make one full step
- **THEN** the width becomes 6 px exactly once for that combined movement

#### Scenario: Selection change discards remainder
- **GIVEN** a partial touchpad movement has been accumulated on a selected annotation
- **WHEN** the user selects a different annotation and scrolls
- **THEN** the leftover partial movement from the earlier annotation does not change the new annotation's width

### Requirement: Consecutive scroll steps form one undo action

Consecutive width steps applied to the same annotation SHALL form one undoable action. One undo SHALL restore the width the annotation had before the first step of that run, and one redo SHALL restore the final width. A width step on a different annotation, any other editing action, or an undo or redo SHALL start a new undo action. A pause between steps SHALL NOT. A run that returns to its starting width SHALL leave no undo action.

#### Scenario: Ten notches undo at once
- **GIVEN** a selected arrow with width 3 px
- **WHEN** the user scrolls up ten notches and then presses Undo once
- **THEN** the arrow returns to 3 px
- **AND** Redo restores 13 px

#### Scenario: Scrolling after another edit starts a new action
- **GIVEN** the user scrolled a selected arrow from 3 px to 5 px, moved it, and then scrolled it from 5 px to 6 px
- **WHEN** the user presses Undo once
- **THEN** the arrow returns to 5 px at its moved position
- **AND** a further Undo moves it back and restores 3 px

#### Scenario: Run that returns to its start
- **GIVEN** a selected arrow with width 3 px
- **WHEN** the user scrolls up one notch and down one notch
- **THEN** no undo action is added for the width

#### Scenario: Scrolling after undo
- **GIVEN** the user scrolled a selected arrow from 3 px to 5 px, moved it, and pressed Undo
- **WHEN** the user scrolls up one notch and presses Undo once
- **THEN** the arrow returns to 5 px

#### Scenario: Different annotation starts a new action
- **GIVEN** two rectangles A and B, where A was scrolled and then B is selected and scrolled
- **WHEN** the user presses Undo once
- **THEN** only B's width change is reverted

### Requirement: Scroll updates the remembered size

Each applied step SHALL update the remembered size for the annotation's type. Undo SHALL NOT revert that preference.

#### Scenario: Remembered size follows the wheel
- **GIVEN** a selected arrow with width 3 px
- **WHEN** the user scrolls up two notches
- **THEN** new arrows use 5 px

### Requirement: Scrolling has no effect without a selected annotation

When no annotation is selected, scrolling SHALL NOT change any annotation, any remembered size or the active tool's size, and SHALL NOT create an undo entry. Scrolling SHALL NOT change width while a drag, text edit or export is in progress.

#### Scenario: Idle or monitor-only selection
- **GIVEN** no annotation is selected, with or without a tool active
- **WHEN** the user scrolls over the capture
- **THEN** nothing changes and the undo history is unchanged

#### Scenario: Scroll during a drag
- **GIVEN** the user is dragging a selected annotation
- **WHEN** the user scrolls the wheel during the drag
- **THEN** the width is not changed and the drag completes unchanged

#### Scenario: Scroll during text editing
- **GIVEN** a text annotation is being edited
- **WHEN** the user scrolls the wheel
- **THEN** the text width is not changed and the typed text is kept

### Requirement: Toolbar size reflects the selection

After each applied width step, the toolbar size display SHALL show the selected annotation's new width. Its minus and plus controls SHALL continue to change that same width. Scroll events over the toolbar itself SHALL NOT change width.

#### Scenario: Size display follows scroll
- **GIVEN** a selected marker with width 5 px and the toolbar shows 5 px
- **WHEN** the user scrolls up one notch
- **THEN** the toolbar shows 6 px

#### Scenario: Toolbar scroll is not captured
- **WHEN** the user scrolls over the toolbar's size control
- **THEN** the selected annotation's width does not change from that event

### Requirement: Width scroll applies to every drawing annotation type

Scrolling SHALL adjust width for arrows, rectangles, ellipses, numbered markers, highlighters, pixelate regions and text. Where width is interpreted as a size (marker radius, text font size, pixelate block size), the annotation SHALL be redrawn at the new width using its existing size interpretation.

#### Scenario: Text grows with scroll
- **GIVEN** a selected text annotation with width 3 px
- **WHEN** the user scrolls up two notches
- **THEN** the text is redrawn at width 5 px and its bounds are recalculated

#### Scenario: Numbered marker radius follows width
- **GIVEN** a selected numbered marker with width 3 px
- **WHEN** the user scrolls up one notch
- **THEN** the marker is redrawn with the radius that width 4 produces, keeping its number and position
