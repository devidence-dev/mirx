## ADDED Requirements

### Requirement: Clipboard delivery respects copy order across extension lifecycle changes

A pending copy SHALL NOT overwrite a later copy started in the same Shell process, including when the extension is disabled and enabled between the two captures. A captured save SHALL be allowed to finish independently of later copies.

#### Scenario: Copy after enabling the extension again

- **GIVEN** a copy whose pixels have been captured but whose encoding is pending
- **WHEN** the extension is disabled, enabled, and another copy completes before the old copy
- **THEN** clipboard delivery retains the later image

### Requirement: File output leaves the Shell responsive

Folder preparation, unique file reservation, image encoding after GPU readback and file delivery SHALL use asynchronous operations for potentially blocking filesystem work and JPEG encoding. The selection and its annotations SHALL remain available until successful pixel capture. A failed preparation SHALL leave the active editor available to retry. Reserved incomplete files SHALL be removed when capture is cancelled or output fails, and an existing screenshot SHALL never be overwritten.

#### Scenario: Cancel during file preparation

- **GIVEN** file preparation is pending
- **WHEN** the user cancels, a monitor change occurs, or the extension is disabled
- **THEN** rendering does not use the destroyed view and any reserved file is removed

#### Scenario: Write an image to a slow folder

- **WHEN** the user saves a capture to slow storage
- **THEN** the Shell event loop can continue while filesystem and encoder work is pending
- **AND** the completion notification follows successful delivery

#### Scenario: A file operation fails

- **WHEN** file creation, encoding or delivery fails
- **THEN** the error is reported for the applicable session and any incomplete output is cleaned up
