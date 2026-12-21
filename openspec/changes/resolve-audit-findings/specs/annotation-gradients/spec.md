## ADDED Requirements

### Requirement: The gradient toggle reflects a selected supported annotation

While a gradient-capable annotation is selected, the gradient control SHALL display that annotation's current gradient state. Clicking the control SHALL apply the opposite of the displayed state to the annotation and update the shared appearance preference as an explicit choice. Selecting, undoing or redoing alone SHALL preserve the remembered preference. With no selected supported annotation, the control SHALL display the shared preference.

#### Scenario: Undo a selected annotation's gradient edit

- **GIVEN** a flat rectangle is selected and the user enables its gradient
- **WHEN** the user undoes the edit
- **THEN** the rectangle and the gradient control are flat/off
- **AND** the shared preference remains enabled for new annotations
- **AND** the next click on the gradient control enables the selected rectangle's gradient
