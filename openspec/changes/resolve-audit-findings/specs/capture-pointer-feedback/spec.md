## ADDED Requirements

### Requirement: Resizing preserves the pointer grab offset

Resizing a selection or annotation SHALL follow the displacement from the start of the gesture. The handle's hit area SHALL allow pressing away from its exact centre without changing the geometry until the pointer moves.

#### Scenario: Click off the centre of a handle

- **GIVEN** a selection or selected resizable annotation
- **WHEN** the user presses within a resize handle's hit area and releases without moving
- **THEN** its geometry and undo history stay unchanged

#### Scenario: Drag an off-centre resize handle

- **WHEN** the user drags from a point five pixels away from a handle's centre
- **THEN** the relevant edge or endpoint follows the pointer displacement while retaining the original offset, subject to existing geometry constraints
